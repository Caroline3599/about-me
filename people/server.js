/**
 * 人物志 · 本地服务（Node.js 版，无第三方依赖）
 * 运行：双击 start.bat，或在本目录执行 node server.js
 * 数据：data/people.csv、data/groups.csv     照片：photos/
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const ROOT = __dirname;
const WEB_DIR = path.join(ROOT, 'web');
const DATA_DIR = path.join(ROOT, 'data');
const PHOTO_DIR = path.join(ROOT, 'photos');
const PEOPLE_CSV = path.join(DATA_DIR, 'people.csv');
const GROUPS_CSV = path.join(DATA_DIR, 'groups.csv');

const PEOPLE_FIELDS = [
  'id', 'name', 'photo_primary', 'photos', 'groups', 'contacted',
  'birthday', 'relation', 'traits', 'email', 'phone', 'personality',
  'mbti', 'source', 'met_date', 'description', 'timeline',
  'deleted', 'deleted_at', 'revive_date', 'revive_note',
  'created_at', 'updated_at',
];
const GROUP_FIELDS = ['id', 'name', 'color', 'created_at'];

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

const DEFAULT_GROUPS = [
  { name: '高中同学', color: '#C2703D' },
  { name: '大学同学', color: '#3F7A6B' },
  { name: '同事', color: '#4A6FA5' },
  { name: '爱好', color: '#9B5B8E' },
  { name: '家人', color: '#B24A4A' },
];

/* ------------------------------------------------------------ CSV */
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 1; } else { inQuotes = false; }
      } else field += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field); field = '';
    } else if (c === '\r') {
      /* skip */
    } else if (c === '\n') {
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function csvCell(value) {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function readCSV(file, fields) {
  if (!fs.existsSync(file)) return [];
  let text = fs.readFileSync(file, 'utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = parseCSV(text);
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim());
  const out = [];
  for (let i = 1; i < rows.length; i += 1) {
    const raw = rows[i];
    if (!raw.length || (raw.length === 1 && !raw[0].trim())) continue;
    const item = {};
    fields.forEach((f) => {
      const idx = header.indexOf(f);
      item[f] = idx >= 0 && raw[idx] !== undefined ? String(raw[idx]).trim() : '';
    });
    out.push(item);
  }
  return out;
}

function writeCSV(file, fields, rows) {
  const lines = [fields.join(',')];
  rows.forEach((r) => {
    lines.push(fields.map((f) => csvCell(r[f])).join(','));
  });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, '\ufeff' + lines.join('\r\n') + '\r\n', 'utf8');
  fs.renameSync(tmp, file);
}

/* ------------------------------------------------------------ 模型 */
const splitList = (v) => String(v || '').split('|').filter((x) => x !== '');
const joinList = (arr) => (arr || []).filter(Boolean).join('|');
const nowISO = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
const todayISO = () => nowISO().slice(0, 10);
const newId = () => crypto.randomBytes(5).toString('hex');

function decouple(row) {
  const photos = splitList(row.photos);
  let primary = row.photo_primary || (photos[0] || '');
  if (primary && !photos.includes(primary)) photos.unshift(primary);
  let timeline = [];
  try {
    const parsed = JSON.parse(row.timeline || '[]');
    if (Array.isArray(parsed)) {
      timeline = parsed
        .filter((x) => x && typeof x === 'object')
        .map((x) => ({
          time: String(x.time || ''),
          event: String(x.event || ''),
          duration: String(x.duration || ''),
        }));
    }
  } catch (e) { timeline = []; }
  return {
    id: row.id,
    name: row.name,
    photo_primary: primary,
    photos,
    groups: splitList(row.groups),
    contacted: row.contacted === '1',
    birthday: row.birthday,
    relation: row.relation,
    traits: row.traits,
    email: row.email,
    phone: row.phone,
    personality: row.personality,
    mbti: row.mbti,
    source: row.source,
    met_date: row.met_date,
    description: row.description,
    timeline,
    deleted: row.deleted === '1',
    deleted_at: row.deleted_at,
    revive_date: row.revive_date,
    revive_note: row.revive_note,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function couple(p) {
  return {
    id: p.id || '',
    name: p.name || '',
    photo_primary: p.photo_primary || '',
    photos: joinList(p.photos),
    groups: joinList(p.groups),
    contacted: p.contacted ? '1' : '0',
    birthday: p.birthday || '',
    relation: p.relation || '',
    traits: p.traits || '',
    email: p.email || '',
    phone: p.phone || '',
    personality: p.personality || '',
    mbti: p.mbti || '',
    source: p.source || '',
    met_date: p.met_date || '',
    description: p.description || '',
    timeline: JSON.stringify(p.timeline || []),
    deleted: p.deleted ? '1' : '0',
    deleted_at: p.deleted_at || '',
    revive_date: p.revive_date || '',
    revive_note: p.revive_note || '',
    created_at: p.created_at || '',
    updated_at: p.updated_at || '',
  };
}

const loadPeople = () => readCSV(PEOPLE_CSV, PEOPLE_FIELDS).map(decouple);
const savePeople = (list) => writeCSV(PEOPLE_CSV, PEOPLE_FIELDS, list.map(couple));
const loadGroups = () => readCSV(GROUPS_CSV, GROUP_FIELDS)
  .filter((g) => g.id)
  .map((g) => ({ id: g.id, name: g.name, color: g.color || '#8A8279' }));
const saveGroups = (list) => writeCSV(GROUPS_CSV, GROUP_FIELDS, list);

/* 旧版本用的「身份证号」列，升级为「MBTI」列；旧文件先备份 */
function migrateIdcardToMbti() {
  if (!fs.existsSync(PEOPLE_CSV)) return;
  let text = fs.readFileSync(PEOPLE_CSV, 'utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = parseCSV(text);
  if (!rows.length) return;
  const header = rows[0].map((h) => h.trim());
  const idx = header.indexOf('idcard');
  if (idx < 0) return;

  const backup = path.join(DATA_DIR, 'people-before-mbti.csv');
  if (!fs.existsSync(backup)) fs.copyFileSync(PEOPLE_CSV, backup);

  header[idx] = 'mbti';
  for (let i = 1; i < rows.length; i += 1) {
    if (rows[i] && rows[i].length > idx) rows[i][idx] = '';
  }
  const lines = [header.map(csvCell).join(',')];
  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i] || [];
    lines.push(PEOPLE_FIELDS.map((f) => {
      const h = header.indexOf(f);
      return csvCell(h >= 0 ? (r[h] || '') : '');
    }).join(','));
  }
  const tmp = PEOPLE_CSV + '.tmp';
  fs.writeFileSync(tmp, '\ufeff' + lines.join('\r\n') + '\r\n', 'utf8');
  fs.renameSync(tmp, PEOPLE_CSV);
  console.log('已把「身份证号」字段升级为「MBTI」，原文件备份在 data/people-before-mbti.csv');
}

function seed() {
  [WEB_DIR, DATA_DIR, PHOTO_DIR].forEach((d) => fs.mkdirSync(d, { recursive: true }));
  migrateIdcardToMbti();
  if (!fs.existsSync(GROUPS_CSV)) {
    saveGroups(DEFAULT_GROUPS.map((g) => ({ id: newId(), name: g.name, color: g.color, created_at: nowISO() })));
  }
  if (!fs.existsSync(PEOPLE_CSV)) savePeople([]);
}

/* ------------------------------------------------------------ 照片 */
function savePhoto(dataUrl, personId) {
  const m = /^data:image\/([a-zA-Z0-9.+-]+);base64,([\s\S]+)$/.exec(String(dataUrl || '').trim());
  if (!m) return null;
  let ext = m[1].toLowerCase();
  if (ext === 'jpeg') ext = 'jpg';
  if (!['jpg', 'png', 'webp', 'gif', 'bmp'].includes(ext)) ext = 'jpg';
  let buf;
  try { buf = Buffer.from(m[2], 'base64'); } catch (e) { return null; }
  if (!buf || !buf.length || buf.length > MAX_IMAGE_BYTES) return null;
  const stamp = nowISO().replace(/[-:T]/g, '').slice(0, 14);
  const name = `${personId}-${stamp}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(PHOTO_DIR, name), buf);
  return name;
}

function deletePhotoFile(name) {
  if (!name || /[\\/]/.test(name) || name.includes('..')) return;
  const p = path.join(PHOTO_DIR, name);
  try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch (e) { /* ignore */ }
}

/* ------------------------------------------------------------ 接口 */
const clean = (v, limit = 20000) => (v === null || v === undefined ? '' : String(v).trim().slice(0, limit));
const findPerson = (list, id) => list.find((p) => p.id === id);

function apiState() {
  return { ok: true, groups: loadGroups(), people: loadPeople() };
}

function apiSavePerson(body) {
  const people = loadPeople();
  const pid = clean(body.id, 40) || newId();
  const existing = findPerson(people, pid);
  const now = nowISO();

  const person = existing || {
    id: pid,
    photo_primary: '',
    photos: [],
    groups: [],
    contacted: false,
    birthday: '',
    relation: '',
    traits: '',
    email: '',
    phone: '',
    personality: '',
    mbti: '',
    source: '',
    met_date: '',
    description: '',
    timeline: [],
    deleted: false,
    deleted_at: '',
    revive_date: '',
    revive_note: '',
    created_at: now,
    updated_at: now,
  };

  const beforePhotos = (person.photos || []).slice();
  const name = clean(body.name, 80) || (existing ? existing.name : '');
  if (!name) return { ok: false, error: '名字不能为空' };
  person.name = name;

  ['birthday', 'relation', 'traits', 'email', 'phone', 'personality',
    'mbti', 'source', 'met_date', 'description', 'revive_date', 'revive_note'].forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(body, key)) person[key] = clean(body[key], 5000);
  });

  if (Array.isArray(body.groups)) {
    const valid = new Set(loadGroups().map((g) => g.id));
    person.groups = body.groups.filter((g) => valid.has(g));
  }
  if (Object.prototype.hasOwnProperty.call(body, 'contacted')) {
    person.contacted = Boolean(body.contacted);
  }
  if (Array.isArray(body.timeline)) {
    person.timeline = body.timeline
      .filter((x) => x && typeof x === 'object')
      .map((x) => ({
        time: clean(x.time, 40),
        event: clean(x.event, 500),
        duration: clean(x.duration, 80),
      }))
      .filter((x) => x.time || x.event);
  }

  let kept;
  if (Array.isArray(body.photos)) {
    kept = body.photos.filter((p) => typeof p === 'string' && !p.startsWith('data:') && beforePhotos.includes(p));
  } else {
    kept = beforePhotos;
  }
  beforePhotos.filter((p) => !kept.includes(p)).forEach(deletePhotoFile);

  const newPhotos = [];
  (Array.isArray(body.new_photos) ? body.new_photos : []).forEach((d) => {
    const saved = savePhoto(d, pid);
    if (saved) newPhotos.push(saved);
  });
  person.photos = kept.concat(newPhotos);

  let primary = clean(body.photo_primary, 200) || person.photo_primary || '';
  const primaryNew = Number.parseInt(body.primary_new, 10);
  if (Number.isInteger(primaryNew) && primaryNew >= 0 && primaryNew < newPhotos.length) {
    primary = newPhotos[primaryNew];
  }
  if (!person.photos.includes(primary)) primary = person.photos[0] || '';
  person.photo_primary = primary;
  person.updated_at = now;

  if (existing) {
    const idx = people.findIndex((p) => p.id === pid);
    people[idx] = person;
  } else {
    people.push(person);
  }
  savePeople(people);
  return { ok: true, person };
}

function apiDeletePerson(body) {
  const people = loadPeople();
  const p = findPerson(people, clean(body.id, 40));
  if (!p) return { ok: false, error: '没有找到这个人' };
  p.deleted = true;
  p.deleted_at = nowISO();
  savePeople(people);
  return { ok: true, person: p };
}

function apiRevivePerson(body) {
  const people = loadPeople();
  const p = findPerson(people, clean(body.id, 40));
  if (!p) return { ok: false, error: '没有找到这个人' };
  p.deleted = false;
  p.revive_date = clean(body.revive_date, 40) || todayISO();
  p.revive_note = clean(body.revive_note, 500);
  p.deleted_at = '';
  savePeople(people);
  return { ok: true, person: p };
}

function apiToggleContacted(body) {
  const people = loadPeople();
  const p = findPerson(people, clean(body.id, 40));
  if (!p) return { ok: false, error: '没有找到这个人' };
  p.contacted = Boolean(body.contacted);
  savePeople(people);
  return { ok: true, person: p };
}

function apiSaveGroup(body) {
  const groups = loadGroups();
  const gid = clean(body.id, 40) || newId();
  const name = clean(body.name, 30);
  if (!name) return { ok: false, error: '分组名称不能为空' };
  const color = clean(body.color, 20) || '#8A8279';
  const target = groups.find((g) => g.id === gid);
  if (target) {
    target.name = name;
    target.color = color;
  } else {
    groups.push({ id: gid, name, color, created_at: nowISO() });
  }
  saveGroups(groups);
  return { ok: true, groups };
}

function apiDeleteGroup(body) {
  const gid = clean(body.id, 40);
  const groups = loadGroups().filter((g) => g.id !== gid);
  saveGroups(groups);
  const people = loadPeople();
  let changed = false;
  people.forEach((p) => {
    if (p.groups.includes(gid)) {
      p.groups = p.groups.filter((g) => g !== gid);
      changed = true;
    }
  });
  if (changed) savePeople(people);
  return { ok: true, groups };
}

const ROUTES = {
  '/api/state': () => apiState(),
  '/api/person/save': apiSavePerson,
  '/api/person/delete': apiDeletePerson,
  '/api/person/revive': apiRevivePerson,
  '/api/person/contacted': apiToggleContacted,
  '/api/group/save': apiSaveGroup,
  '/api/group/delete': apiDeleteGroup,
};

/* ------------------------------------------------------------ HTTP */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJSON(res, data, status = 200) {
  const body = Buffer.from(JSON.stringify(data), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendFile(res, filePath, cache = false) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': cache ? 'max-age=86400' : 'no-store',
    });
    res.end(data);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 80 * 1024 * 1024) { reject(new Error('请求内容过大')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const pathname = decodeURIComponent(url.pathname);

  if (req.method === 'GET') {
    if (pathname.startsWith('/photos/')) {
      const name = path.basename(pathname.slice('/photos/'.length));
      if (!name) { res.writeHead(404); res.end(); return; }
      sendFile(res, path.join(PHOTO_DIR, name), true);
      return;
    }
    if (pathname === '/api/state') {
      try { sendJSON(res, apiState()); } catch (e) { sendJSON(res, { ok: false, error: e.message }, 500); }
      return;
    }
    if (pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const target = path.join(WEB_DIR, rel);
    if (!target.startsWith(WEB_DIR)) { res.writeHead(403); res.end(); return; }
    sendFile(res, target);
    return;
  }

  if (req.method === 'POST') {
    const handler = ROUTES[pathname];
    if (!handler) { sendJSON(res, { ok: false, error: '未知接口' }, 404); return; }
    let body = {};
    try {
      const raw = await readBody(req);
      body = raw ? JSON.parse(raw) : {};
    } catch (e) {
      sendJSON(res, { ok: false, error: '请求内容无法解析' }, 400);
      return;
    }
    try {
      const result = handler(body && typeof body === 'object' ? body : {});
      sendJSON(res, result, result.ok ? 200 : 400);
    } catch (e) {
      sendJSON(res, { ok: false, error: e.message }, 500);
    }
    return;
  }

  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Method Not Allowed');
});

function openBrowser(target) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', target], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [target], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [target], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch (e) { /* 打不开浏览器就让用户手动访问 */ }
}

function listen(port, attempt = 0) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && attempt < 30) {
      listen(port + 1, attempt + 1);
      return;
    }
    console.error('启动失败：' + err.message);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    const address = `http://127.0.0.1:${server.address().port}/`;
    console.log('='.repeat(52));
    console.log('  人物志 已启动');
    console.log('  浏览器地址：' + address);
    console.log('  数据目录：' + DATA_DIR);
    console.log('  照片目录：' + PHOTO_DIR);
    console.log('  关闭这个窗口即停止服务（数据已保存）');
    console.log('='.repeat(52));
    openBrowser(address);
  });
}

seed();
listen(8765);
