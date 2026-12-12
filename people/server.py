# -*- coding: utf-8 -*-
"""
人物志 · 本地服务
------------------------------------------------------------
只使用 Python 标准库，无需安装任何依赖。
运行：双击 start.bat，或在命令行执行 python server.py
数据：data/people.csv、data/groups.csv      照片：photos/
"""
import base64
import csv
import json
import mimetypes
import os
import re
import socket
import threading
import uuid
import webbrowser
from datetime import datetime
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB_DIR = os.path.join(ROOT, "web")
DATA_DIR = os.path.join(ROOT, "data")
PHOTO_DIR = os.path.join(ROOT, "photos")
PEOPLE_CSV = os.path.join(DATA_DIR, "people.csv")
GROUPS_CSV = os.path.join(DATA_DIR, "groups.csv")

PEOPLE_FIELDS = [
    "id", "name", "photo_primary", "photos", "groups", "contacted",
    "birthday", "relation", "traits", "email", "phone", "personality",
    "mbti", "source", "met_date", "description", "timeline",
    "deleted", "deleted_at", "revive_date", "revive_note",
    "created_at", "updated_at",
]
GROUP_FIELDS = ["id", "name", "color", "created_at"]

MAX_IMAGE_BYTES = 20 * 1024 * 1024

DEFAULT_GROUPS = [
    {"name": "高中同学", "color": "#C2703D"},
    {"name": "大学同学", "color": "#3F7A6B"},
    {"name": "同事", "color": "#4A6FA5"},
    {"name": "爱好", "color": "#9B5B8E"},
    {"name": "家人", "color": "#B24A4A"},
]


# ---------------------------------------------------------------- 文件基础
def ensure_dirs():
    for d in (WEB_DIR, DATA_DIR, PHOTO_DIR):
        os.makedirs(d, exist_ok=True)


def read_csv(path, fields):
    if not os.path.exists(path):
        return []
    with open(path, "r", newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        rows = []
        for raw in reader:
            rows.append({k: (raw.get(k) or "").strip() if isinstance(raw.get(k), str) else "" for k in fields})
    return rows


def write_csv(path, fields, rows):
    tmp = path + ".tmp"
    with open(tmp, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        for row in rows:
            writer.writerow({k: ("" if row.get(k) is None else row.get(k)) for k in fields})
    os.replace(tmp, path)


def split_list(value):
    return [v for v in (value or "").split("|") if v]


def join_list(items):
    return "|".join([i for i in items if i])


def decouple(row):
    """CSV 行 -> 前端对象"""
    photos = split_list(row.get("photos"))
    primary = row.get("photo_primary") or (photos[0] if photos else "")
    if primary and primary not in photos:
        photos.insert(0, primary)
    try:
        timeline = json.loads(row.get("timeline") or "[]")
        if not isinstance(timeline, list):
            timeline = []
    except Exception:
        timeline = []
    cleaned_timeline = []
    for item in timeline:
        if not isinstance(item, dict):
            continue
        cleaned_timeline.append({
            "time": str(item.get("time") or ""),
            "event": str(item.get("event") or ""),
            "duration": str(item.get("duration") or ""),
        })
    return {
        "id": row.get("id", ""),
        "name": row.get("name", ""),
        "photo_primary": primary,
        "photos": photos,
        "groups": split_list(row.get("groups")),
        "contacted": row.get("contacted") == "1",
        "birthday": row.get("birthday", ""),
        "relation": row.get("relation", ""),
        "traits": row.get("traits", ""),
        "email": row.get("email", ""),
        "phone": row.get("phone", ""),
        "personality": row.get("personality", ""),
        "mbti": row.get("mbti", ""),
        "source": row.get("source", ""),
        "met_date": row.get("met_date", ""),
        "description": row.get("description", ""),
        "timeline": cleaned_timeline,
        "deleted": row.get("deleted") == "1",
        "deleted_at": row.get("deleted_at", ""),
        "revive_date": row.get("revive_date", ""),
        "revive_note": row.get("revive_note", ""),
        "created_at": row.get("created_at", ""),
        "updated_at": row.get("updated_at", ""),
    }


def couple(person):
    """前端对象 -> CSV 行"""
    return {
        "id": person.get("id", ""),
        "name": person.get("name", ""),
        "photo_primary": person.get("photo_primary", ""),
        "photos": join_list(person.get("photos") or []),
        "groups": join_list(person.get("groups") or []),
        "contacted": "1" if person.get("contacted") else "0",
        "birthday": person.get("birthday", ""),
        "relation": person.get("relation", ""),
        "traits": person.get("traits", ""),
        "email": person.get("email", ""),
        "phone": person.get("phone", ""),
        "personality": person.get("personality", ""),
        "mbti": person.get("mbti", ""),
        "source": person.get("source", ""),
        "met_date": person.get("met_date", ""),
        "description": person.get("description", ""),
        "timeline": json.dumps(person.get("timeline") or [], ensure_ascii=False),
        "deleted": "1" if person.get("deleted") else "0",
        "deleted_at": person.get("deleted_at", ""),
        "revive_date": person.get("revive_date", ""),
        "revive_note": person.get("revive_note", ""),
        "created_at": person.get("created_at", ""),
        "updated_at": person.get("updated_at", ""),
    }


def load_people():
    return [decouple(r) for r in read_csv(PEOPLE_CSV, PEOPLE_FIELDS)]


def save_people(people):
    write_csv(PEOPLE_CSV, PEOPLE_FIELDS, [couple(p) for p in people])


def load_groups():
    rows = read_csv(GROUPS_CSV, GROUP_FIELDS)
    return [{"id": r["id"], "name": r["name"], "color": r["color"] or "#8A8279"} for r in rows if r["id"]]


def save_groups(groups):
    write_csv(GROUPS_CSV, GROUP_FIELDS, groups)


def migrate_idcard_to_mbti():
    """旧版「身份证号」列升级为「MBTI」列，旧文件先备份"""
    if not os.path.exists(PEOPLE_CSV):
        return
    with open(PEOPLE_CSV, "r", newline="", encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        rows = list(reader)
    if not rows:
        return
    header = [h.strip() for h in rows[0]]
    if "idcard" not in header:
        return
    idx = header.index("idcard")
    backup = os.path.join(DATA_DIR, "people-before-mbti.csv")
    if not os.path.exists(backup):
        shutil.copyfile(PEOPLE_CSV, backup)
    header[idx] = "mbti"
    for row in rows[1:]:
        if len(row) > idx:
            row[idx] = ""
    with open(PEOPLE_CSV + ".tmp", "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        for row in rows[1:]:
            writer.writerow([row[header.index(k)] if header.index(k) < len(row) else "" if k in header else ""
                             for k in PEOPLE_FIELDS])
    os.replace(PEOPLE_CSV + ".tmp", PEOPLE_CSV)
    print("已把「身份证号」字段升级为「MBTI」，原文件备份在 data/people-before-mbti.csv")


def seed():
    ensure_dirs()
    migrate_idcard_to_mbti()
    if not os.path.exists(GROUPS_CSV):
        groups = []
        for g in DEFAULT_GROUPS:
            groups.append({
                "id": uuid.uuid4().hex[:10],
                "name": g["name"],
                "color": g["color"],
                "created_at": datetime.now().isoformat(timespec="seconds"),
            })
        save_groups(groups)
    if not os.path.exists(PEOPLE_CSV):
        save_people([])


# ---------------------------------------------------------------- 照片
DATA_URL_RE = re.compile(r"^data:image/([a-zA-Z0-9.+-]+);base64,(.+)$", re.S)


def save_photo(data_url, person_id):
    m = DATA_URL_RE.match((data_url or "").strip())
    if not m:
        return None
    ext = m.group(1).lower()
    ext = {"jpeg": "jpg", "svg+xml": "svg"}.get(ext, ext)
    if ext not in ("jpg", "png", "webp", "gif", "bmp"):
        ext = "jpg"
    try:
        blob = base64.b64decode(m.group(2), validate=False)
    except Exception:
        return None
    if not blob or len(blob) > MAX_IMAGE_BYTES:
        return None
    name = "%s-%s-%s.%s" % (person_id, datetime.now().strftime("%Y%m%d%H%M%S"), uuid.uuid4().hex[:6], ext)
    with open(os.path.join(PHOTO_DIR, name), "wb") as f:
        f.write(blob)
    return name


def delete_photo_file(name):
    if not name or "/" in name or "\\" in name or ".." in name:
        return
    path = os.path.join(PHOTO_DIR, name)
    if os.path.isfile(path):
        try:
            os.remove(path)
        except OSError:
            pass


# ---------------------------------------------------------------- 接口逻辑
def api_state():
    groups = load_groups()
    people = load_people()
    return {"ok": True, "groups": groups, "people": people}


def clean_text(value, limit=20000):
    if value is None:
        return ""
    return str(value).strip()[:limit]


def api_save_person(body):
    people = load_people()
    pid = clean_text(body.get("id"), 40) or uuid.uuid4().hex[:10]
    existing = next((p for p in people if p["id"] == pid), None)
    now = datetime.now().isoformat(timespec="seconds")

    person = existing or {
        "id": pid,
        "photo_primary": "",
        "photos": [],
        "contacted": False,
        "deleted": False,
        "deleted_at": "",
        "revive_date": "",
        "revive_note": "",
        "created_at": now,
    }
    before_photos = list(person.get("photos") or [])

    name = clean_text(body.get("name"), 80) or (existing["name"] if existing else "")
    if not name:
        return {"ok": False, "error": "名字不能为空"}

    person["name"] = name
    for key in ("birthday", "relation", "traits", "email", "phone", "personality",
                "mbti", "source", "met_date", "description", "revive_date", "revive_note"):
        if key in body:
            person[key] = clean_text(body.get(key), 5000)

    if "groups" in body:
        valid_ids = {g["id"] for g in load_groups()}
        person["groups"] = [g for g in body.get("groups") or [] if g in valid_ids]
    if "contacted" in body:
        person["contacted"] = bool(body.get("contacted"))

    if "timeline" in body:
        items = []
        for item in body.get("timeline") or []:
            if not isinstance(item, dict):
                continue
            t = clean_text(item.get("time"), 40)
            e = clean_text(item.get("event"), 500)
            d = clean_text(item.get("duration"), 80)
            if t or e:
                items.append({"time": t, "event": e, "duration": d})
        person["timeline"] = items

    # 新增照片
    kept = []
    if "photos" in body:
        for name_in in body.get("photos") or []:
            if isinstance(name_in, str) and not name_in.startswith("data:"):
                if name_in in before_photos:
                    kept.append(name_in)
    else:
        kept = before_photos

    removed = [p for p in before_photos if p not in kept]
    for old in removed:
        delete_photo_file(old)

    new_photos = []
    for data_url in body.get("new_photos") or []:
        saved = save_photo(data_url, pid)
        if saved:
            new_photos.append(saved)
    person["photos"] = kept + new_photos

    primary = clean_text(body.get("photo_primary"), 200) or person.get("photo_primary", "")
    try:
        primary_new = int(body.get("primary_new", -1))
    except (TypeError, ValueError):
        primary_new = -1
    if 0 <= primary_new < len(new_photos):
        primary = new_photos[primary_new]
    if primary not in person["photos"]:
        primary = person["photos"][0] if person["photos"] else ""
    person["photo_primary"] = primary
    person["updated_at"] = now

    if existing:
        people = [person if p["id"] == pid else p for p in people]
    else:
        people.append(person)
    save_people(people)
    return {"ok": True, "person": person}


def find_person(people, pid):
    return next((p for p in people if p["id"] == pid), None)


def api_delete_person(body):
    people = load_people()
    p = find_person(people, clean_text(body.get("id"), 40))
    if not p:
        return {"ok": False, "error": "没有找到这个人"}
    p["deleted"] = True
    p["deleted_at"] = datetime.now().isoformat(timespec="seconds")
    save_people(people)
    return {"ok": True, "person": p}


def api_revive_person(body):
    people = load_people()
    p = find_person(people, clean_text(body.get("id"), 40))
    if not p:
        return {"ok": False, "error": "没有找到这个人"}
    p["deleted"] = False
    p["revive_date"] = clean_text(body.get("revive_date"), 40) or datetime.now().strftime("%Y-%m-%d")
    p["revive_note"] = clean_text(body.get("revive_note"), 500)
    p["deleted_at"] = ""
    save_people(people)
    return {"ok": True, "person": p}


def api_toggle_contacted(body):
    people = load_people()
    p = find_person(people, clean_text(body.get("id"), 40))
    if not p:
        return {"ok": False, "error": "没有找到这个人"}
    p["contacted"] = bool(body.get("contacted"))
    save_people(people)
    return {"ok": True, "person": p}


def api_save_group(body):
    groups = load_groups()
    gid = clean_text(body.get("id"), 40) or uuid.uuid4().hex[:10]
    name = clean_text(body.get("name"), 30)
    if not name:
        return {"ok": False, "error": "分组名称不能为空"}
    color = clean_text(body.get("color"), 20) or "#8A8279"
    target = next((g for g in groups if g["id"] == gid), None)
    if target:
        target["name"] = name
        target["color"] = color
    else:
        groups.append({"id": gid, "name": name, "color": color,
                       "created_at": datetime.now().isoformat(timespec="seconds")})
    save_groups(groups)
    return {"ok": True, "groups": groups}


def api_delete_group(body):
    gid = clean_text(body.get("id"), 40)
    groups = [g for g in load_groups() if g["id"] != gid]
    save_groups(groups)
    people = load_people()
    changed = False
    for p in people:
        if gid in p["groups"]:
            p["groups"] = [g for g in p["groups"] if g != gid]
            changed = True
    if changed:
        save_people(people)
    return {"ok": True, "groups": groups}


ROUTES = {
    "/api/state": lambda body: api_state(),
    "/api/person/save": api_save_person,
    "/api/person/delete": api_delete_person,
    "/api/person/revive": api_revive_person,
    "/api/person/contacted": api_toggle_contacted,
    "/api/group/save": api_save_group,
    "/api/group/delete": api_delete_group,
}


# ---------------------------------------------------------------- HTTP
class Handler(SimpleHTTPRequestHandler):
    server_version = "RenwuZhi/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_DIR, **kwargs)

    def log_message(self, fmt, *args):
        pass

    def _json(self, data, status=200):
        payload = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def _serve_photo(self, filename):
        safe = os.path.basename(filename)
        path = os.path.join(PHOTO_DIR, safe)
        if not safe or not os.path.isfile(path):
            self.send_error(404, "photo not found")
            return
        with open(path, "rb") as f:
            blob = f.read()
        ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(blob)))
        self.send_header("Cache-Control", "max-age=86400")
        self.end_headers()
        self.wfile.write(blob)

    def end_headers(self):
        if self.path.endswith((".html", ".js", ".css")) or self.path in ("/", ""):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        if path in ("/", "/index.html"):
            self.path = "/index.html"
            return super().do_GET()
        if path.startswith("/photos/"):
            return self._serve_photo(path[len("/photos/"):])
        if path == "/api/state":
            try:
                return self._json(api_state())
            except Exception as exc:  # noqa: BLE001
                return self._json({"ok": False, "error": str(exc)}, 500)
        if path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        handler = ROUTES.get(parsed.path)
        if not handler:
            return self._json({"ok": False, "error": "未知接口"}, 404)
        try:
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length) if length else b"{}"
            body = json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            return self._json({"ok": False, "error": "请求内容无法解析"}, 400)
        try:
            result = handler(body if isinstance(body, dict) else {})
        except Exception as exc:  # noqa: BLE001
            return self._json({"ok": False, "error": str(exc)}, 500)
        status = 200 if result.get("ok") else 400
        return self._json(result, status)


def pick_port(preferred=8765):
    for port in range(preferred, preferred + 30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    return preferred


def main():
    seed()
    port = pick_port(8765)
    url = "http://127.0.0.1:%d/" % port
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print("=" * 52)
    print("  人物志 已启动")
    print("  请在浏览器打开：%s" % url)
    print("  数据目录：%s" % DATA_DIR)
    print("  照片目录：%s" % PHOTO_DIR)
    print("  关闭此窗口即停止服务")
    print("=" * 52)
    try:
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    except Exception:
        pass
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止。")


if __name__ == "__main__":
    main()
