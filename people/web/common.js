/* 人物志 · 公共脚本 */

const api = {
  async state() {
    const r = await fetch('/api/state', { cache: 'no-store' });
    const d = await r.json();
    if (!d.ok) throw new Error(d.error || '读取失败');
    return d;
  },
  async post(path, body) {
    const r = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
    });
    const d = await r.json().catch(() => ({ ok: false, error: '返回内容无法解析' }));
    if (!d.ok) throw new Error(d.error || '操作失败');
    return d;
  },
};

/* ---------------------------------------------------------- 基础工具 */
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const photoSrc = (name) => name ? '/photos/' + encodeURIComponent(name) : '';

function fmtDate(value) {
  if (!value) return '';
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(value);
  return `${m[1]}年${Number(m[2])}月${Number(m[3])}日`;
}

function shortDate(value) {
  if (!value) return '';
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(value);
  return `${Number(m[2])}月${Number(m[3])}日`;
}

/* 2025-04-18 / 2025-04 / 2025-04-18 08:20 -> 2025.04.18 */
function dotDate(value) {
  const m = String(value || '').match(/(\d{4})(?:[-/年.](\d{1,2}))?(?:[-/月.](\d{1,2}))?/);
  if (!m) return String(value || '');
  const parts = [m[1]];
  if (m[2]) parts.push(String(m[2]).padStart(2, '0'));
  if (m[3]) parts.push(String(m[3]).padStart(2, '0'));
  return parts.join('.');
}

function metaOf(value) {
  const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]), date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) };
}

const ZODIAC_EDGES = [
  [1, 20, '水瓶座'], [2, 19, '双鱼座'], [3, 21, '白羊座'], [4, 20, '金牛座'],
  [5, 21, '双子座'], [6, 22, '巨蟹座'], [7, 23, '狮子座'], [8, 23, '处女座'],
  [9, 23, '天秤座'], [10, 24, '天蝎座'], [11, 23, '射手座'], [12, 22, '摩羯座'],
];

function zodiacOf(birthday) {
  const md = metaOf(birthday);
  if (!md) return '';
  let sign = '摩羯座';
  for (const [em, ed, name] of ZODIAC_EDGES) {
    if (md.m > em || (md.m === em && md.d >= ed)) sign = name;
  }
  return sign;
}

const CN_ZODIAC = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];

function cnZodiacOf(birthday) {
  const md = metaOf(birthday);
  if (!md) return '';
  return CN_ZODIAC[(((md.y - 4) % 12) + 12) % 12];
}

function ageOf(birthday) {
  const md = metaOf(birthday);
  if (!md) return null;
  const now = new Date();
  let age = now.getFullYear() - md.y;
  const passed = (now.getMonth() + 1) > md.m || ((now.getMonth() + 1) === md.m && now.getDate() >= md.d);
  if (!passed) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

function birthdayMonth(birthday) {
  const md = metaOf(birthday);
  return md ? md.m : null;
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const CN_MONTH = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];

/* ---------------------------------------------------------- 分组与圆环 */
function groupMapOf(groups) {
  const map = {};
  (groups || []).forEach((g) => { map[g.id] = g; });
  return map;
}

function ringBackground(groupIds, groupMap) {
  const list = (groupIds || []).map((id) => groupMap[id]).filter(Boolean);
  if (!list.length) return '#e2d9ca';
  if (list.length === 1) return list[0].color;
  const step = 100 / list.length;
  const stops = list.map((g, i) => `${g.color} ${(i * step).toFixed(2)}% ${((i + 1) * step).toFixed(2)}%`).join(', ');
  return `conic-gradient(from 45deg, ${stops})`;
}

function groupTags(groupIds, groupMap) {
  const list = (groupIds || []).map((id) => groupMap[id]).filter(Boolean);
  if (!list.length) return '';
  return list.map((g) => `<span class="tag"><span class="dot" style="background:${esc(g.color)}"></span>${esc(g.name)}</span>`).join('');
}

/* ---------------------------------------------------------- 导航 */
function mountNav(active) {
  const host = document.querySelector('.nav');
  if (!host) return;
  const items = [
    ['index.html', '首页', 'home'],
    ['graveyard.html', '好友墓', 'tomb'],
    ['timeline.html', '我的时间线', 'timeline'],
  ];
  host.innerHTML = items.map(([href, label, key]) =>
    `<a href="${href}" class="${key === active ? 'active' : ''}">${label}</a>`).join('');
}

/* ---------------------------------------------------------- 提示 / 弹层 */
let toastTimer = null;
function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function openModal({ title, html, narrow = false, footer = '', onMount, onClose }) {  const mask = document.createElement('div');
  mask.className = 'modal-mask';
  mask.innerHTML = `
    <div class="modal ${narrow ? 'narrow' : ''}">
      <div class="modal-head">
        <h3>${esc(title)}</h3>
        <button class="close" data-close aria-label="关闭">×</button>
      </div>
      <div class="modal-body">${html}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
    </div>`;

  const close = () => {
    mask.remove();
    document.removeEventListener('keydown', onKey);
    if (onClose) onClose();
  };
  function onKey(e) { if (e.key === 'Escape') close(); }

  mask.addEventListener('click', (e) => {
    if (e.target === mask || e.target.closest('[data-close]')) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(mask);

  if (onMount) onMount(mask.querySelector('.modal'), close);
  const bodyEl = mask.querySelector('.modal-body');
  const first = mask.querySelector('input:not([type="file"]):not([readonly]), textarea, select');
  if (first && window.innerWidth > 720) {
    setTimeout(() => {
      try { first.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      if (bodyEl) bodyEl.scrollTop = 0;
    }, 60);
  }
  return close;
}

function confirmDialog({ title, message, confirmText = '确定', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const close = openModal({
      title, narrow: true,
      html: `<div class="prose">${esc(message)}</div>`,
      footer: `<button class="btn" data-close>取消</button>
               <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(confirmText)}</button>`,
      onMount(root) {
        root.querySelector('[data-ok]').addEventListener('click', () => { settled = true; resolve(true); close(); });
      },
      onClose() { if (!settled) resolve(false); },
    });
  });
}

/* ---------------------------------------------------------- 图片压缩 */
function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function compressImage(file, maxSide = 1500, quality = 0.86) {
  const dataUrl = await readAsDataURL(file);
  try {
    const img = await loadImage(dataUrl);
    let { width, height } = img;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    width = Math.round(width * scale);
    height = Math.round(height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  } catch (e) {
    return dataUrl;
  }
}

/* ---------------------------------------------------------- 筛选 */
const FILTER_MONTHS = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
const AGE_BANDS = [
  ['0-17', '18 岁以下'], ['18-24', '18–24 岁'], ['25-29', '25–29 岁'],
  ['30-34', '30–34 岁'], ['35-39', '35–39 岁'], ['40-49', '40–49 岁'], ['50+', '50 岁以上'],
];

function emptyFilters() {
  return { groups: [], relation: '', month: '', age: '', q: '' };
}

function matchesAge(age, band) {
  if (age === null) return false;
  if (band === '50+') return age >= 50;
  const [a, b] = band.split('-').map(Number);
  return age >= a && age <= b;
}

function applyFilters(people, filters) {
  const q = (filters.q || '').trim().toLowerCase();
  return people.filter((p) => {
    if (filters.groups.length && !filters.groups.some((g) => (p.groups || []).includes(g))) return false;
    if (filters.relation && p.relation !== filters.relation) return false;
    if (filters.month && birthdayMonth(p.birthday) !== Number(filters.month)) return false;
    if (filters.age && !matchesAge(ageOf(p.birthday), filters.age)) return false;
    if (q) {
      const hay = [p.name, p.relation, p.description, p.traits, p.personality, p.source, p.email, p.phone].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function buildFilterBar(host, { groups, people, filters, onChange, extraHtml = '', onExtraMount }) {
  const relations = Array.from(new Set((people || []).map((p) => p.relation).filter(Boolean))).sort();
  host.innerHTML = `
    ${(groups || []).map((g) => `<button class="chip ${filters.groups.includes(g.id) ? 'on' : ''}" data-group="${esc(g.id)}">
        <span class="dot" style="background:${esc(g.color)}"></span>${esc(g.name)}</button>`).join('')}
    <span class="filter-sep"></span>
    <select class="select" data-rel>
      <option value="">全部关系</option>
      ${relations.map((r) => `<option value="${esc(r)}" ${filters.relation === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
    </select>
    <select class="select" data-month>
      <option value="">全部生日月份</option>
      ${FILTER_MONTHS.map((m, i) => `<option value="${i + 1}" ${String(filters.month) === String(i + 1) ? 'selected' : ''}>${m}</option>`).join('')}
    </select>
    <select class="select" data-age>
      <option value="">全部年龄</option>
      ${AGE_BANDS.map(([v, label]) => `<option value="${v}" ${filters.age === v ? 'selected' : ''}>${label}</option>`).join('')}
    </select>
    <input class="input search" data-q placeholder="搜索名字、描述、来源" value="${esc(filters.q)}">
    ${extraHtml}
    <button class="btn btn-ghost btn-sm" data-clear>清除筛选</button>
  `;

  host.querySelectorAll('[data-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const gid = btn.dataset.group;
      filters.groups = filters.groups.includes(gid) ? filters.groups.filter((g) => g !== gid) : filters.groups.concat(gid);
      onChange();
    });
  });
  host.querySelector('[data-rel]').addEventListener('change', (e) => { filters.relation = e.target.value; onChange(); });
  host.querySelector('[data-month]').addEventListener('change', (e) => { filters.month = e.target.value; onChange(); });
  host.querySelector('[data-age]').addEventListener('change', (e) => { filters.age = e.target.value; onChange(); });
  let qTimer = null;
  host.querySelector('[data-q]').addEventListener('input', (e) => {
    clearTimeout(qTimer);
    const v = e.target.value;
    qTimer = setTimeout(() => { filters.q = v; onChange(); }, 180);
  });
  host.querySelector('[data-clear]').addEventListener('click', () => {
    Object.assign(filters, emptyFilters());
    onChange();
  });
  if (onExtraMount) onExtraMount(host);
}

/* ---------------------------------------------------------- 复活 */
function openReviveDialog(person, onDone) {
  openModal({
    title: '让 ta 回来',
    narrow: true,
    html: `
      <div class="field"><label>复活日期</label><input class="input" type="date" id="rvDate" value="${esc(person.revive_date || todayISO())}"></div>
      <div class="field"><label>复活描述</label><textarea class="textarea" id="rvNote" placeholder="为什么又联系上了？">${esc(person.revive_note || '')}</textarea></div>
      <p style="font-size:12px;color:var(--muted);margin:4px 0 0">复活后 ta 会回到首页，同时保留这条复活记录。</p>`,
    footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="rvOk">确认复活</button>',
    onMount(root, close) {
      const btn = root.querySelector('#rvOk');
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          await api.post('/api/person/revive', {
            id: person.id,
            revive_date: root.querySelector('#rvDate').value,
            revive_note: root.querySelector('#rvNote').value.trim(),
          });
          toast(`${person.name} 回来了`);
          close();
          if (onDone) onDone();
        } catch (err) {
          toast(err.message);
          btn.disabled = false;
        }
      });
    },
  });
}

function openGroupManager(groups, onSaved) {
  const palette = ['#C2703D', '#3F7A6B', '#4A6FA5', '#9B5B8E', '#B24A4A', '#7A6A4F', '#3E7C8C', '#A67C2E', '#5E5AA8', '#4F7A3A'];

  const rowsHtml = (list) => list.map((g) => `
      <div class="tl-edit-row" style="grid-template-columns:26px 1fr 44px 30px" data-grow="${esc(g.id)}">
        <input type="color" value="${esc(g.color)}" data-color style="width:26px;height:26px;border:none;background:none;padding:0;cursor:pointer">
        <input class="input" value="${esc(g.name)}" data-name maxlength="30">
        <button class="btn btn-sm" data-saveg>保存</button>
        <button class="icon-btn" data-delg title="删除分组">×</button>
      </div>`).join('') || '<div class="prose" style="color:var(--muted)">还没有分组，先建一个吧。</div>';

  const addRow = `
    <div class="tl-edit-row" style="grid-template-columns:26px 1fr 44px 30px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line-soft)">
      <input type="color" value="${palette[0]}" id="newColor" style="width:26px;height:26px;border:none;background:none;padding:0;cursor:pointer">
      <input class="input" id="newName" placeholder="新分组名称，例如 高中同学 / 爱好">
      <button class="btn btn-sm btn-primary" id="addGroup">添加</button>
      <span></span>
    </div>
    <p style="font-size:12px;color:var(--muted);margin-top:12px">分组颜色决定首页照片外圈的圆环颜色；一个人可以属于多个分组，圆环会按颜色分段显示。</p>`;

  openModal({
    title: '分组管理',
    html: `<div id="glist">${rowsHtml(groups)}</div>${addRow}`,
    footer: '<button class="btn" data-close>完成</button>',
    onMount(root) {
      const listEl = root.querySelector('#glist');
      const colorEl = root.querySelector('#newColor');

      const setGroups = (next) => {
        groups = next;
        listEl.innerHTML = rowsHtml(next);
        bindRows();
        if (onSaved) onSaved(next);
      };

      const bindRows = () => {
        listEl.querySelectorAll('[data-grow]').forEach((row) => {
          const gid = row.dataset.grow;
          row.querySelector('[data-saveg]').addEventListener('click', async () => {
            try {
              const d = await api.post('/api/group/save', {
                id: gid,
                name: row.querySelector('[data-name]').value,
                color: row.querySelector('[data-color]').value,
              });
              toast('分组已更新');
              setGroups(d.groups);
            } catch (err) { toast(err.message); }
          });
          row.querySelector('[data-delg]').addEventListener('click', async () => {
            const ok = await confirmDialog({
              title: '删除分组',
              message: '删除后，这个分组会从所有好友身上移除，照片不会丢失。确定删除？',
              confirmText: '删除', danger: true,
            });
            if (!ok) return;
            try {
              const d = await api.post('/api/group/delete', { id: gid });
              toast('分组已删除');
              setGroups(d.groups);
            } catch (err) { toast(err.message); }
          });
        });
      };
      bindRows();

      root.querySelector('#addGroup').addEventListener('click', async () => {
        const nameEl = root.querySelector('#newName');
        if (!nameEl.value.trim()) { toast('请填写分组名称'); nameEl.focus(); return; }
        try {
          const d = await api.post('/api/group/save', { name: nameEl.value.trim(), color: colorEl.value });
          toast('分组已创建');
          setGroups(d.groups);
          colorEl.value = palette[(d.groups.length) % palette.length];
        } catch (err) { toast(err.message); }
      });
    },
  });
}
