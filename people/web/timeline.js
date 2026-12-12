/* 我的时间线 */

mountNav('timeline');

let RAW = { people: [], groups: [] };
let entries = [];
let mode = 'list';
let leftYear = '';
let rightYear = '';
let includeTomb = false;

function timeKey(value) {
  const m = String(value || '').match(/(\d{4})(?:[-/年.](\d{1,2}))?(?:[-/月.](\d{1,2}))?/);
  if (!m) return '0000-00-00';
  return `${m[1]}-${String(m[2] || 0).padStart(2, '0')}-${String(m[3] || 0).padStart(2, '0')}`;
}

function yearOf(key) { return key.slice(0, 4); }

function niceDate(value, key) {
  const [, y, m, d] = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (y === '0000') return String(value || '—');
  if (m === '00') return `${Number(y)}年`;
  if (d === '00') return `${Number(m)}月`;
  return `${Number(m)}月${Number(d)}日`;
}

function build() {
  const out = [];
  RAW.people.forEach((p) => {
    if (p.deleted && !includeTomb) return;
    (p.timeline || []).forEach((t) => {
      if (!t.event && !t.time) return;
      out.push({
        time: t.time,
        event: t.event,
        duration: t.duration,
        person: p.name,
        pid: p.id,
        deleted: p.deleted,
        key: timeKey(t.time),
      });
    });
  });
  out.sort((a, b) => (a.key === b.key ? String(a.person).localeCompare(String(b.person)) : (a.key < b.key ? 1 : -1)));
  entries = out;
}

function entryHtml(e) {
  return `<div class="entry">
      <span class="d">${esc(niceDate(e.time, e.key))}</span>
      <div class="body">
        ${esc(e.event || '（未填写事件）')}${e.duration ? `<span class="tag" style="margin-left:8px;font-size:11px">${esc(e.duration)}</span>` : ''}
        <div class="who"><a href="detail.html?id=${encodeURIComponent(e.pid)}">${esc(e.person)}</a>${e.deleted ? ' · 好友墓' : ''}</div>
      </div>
    </div>`;
}

function yearsList() {
  const set = new Set(entries.map((e) => yearOf(e.key)).filter((y) => y !== '0000'));
  return Array.from(set).sort().reverse();
}

function renderList() {
  if (!entries.length) {
    return `<div class="empty"><strong>时间线还是空的</strong>在每个人的详情页里点「编辑」，就能给 ta 加上时间线。</div>`;
  }
  const groups = [];
  entries.forEach((e) => {
    const y = yearOf(e.key);
    const last = groups[groups.length - 1];
    if (last && last.year === y) last.items.push(e);
    else groups.push({ year: y, items: [e] });
  });

  return groups.map((g) => `
    <section class="year-block">
      <h2 class="year-label">${g.year === '0000' ? '未标年份' : g.year}<span class="n">${g.items.length} 条</span><span class="ln"></span></h2>
      ${g.items.map(entryHtml).join('')}
    </section>`).join('');
}

function renderCompare() {
  const years = yearsList();
  if (years.length < 1) {
    return `<div class="empty"><strong>还没有可比的时间线</strong>先给几个人加上带年份的时间线吧。</div>`;
  }
  if (!leftYear || !years.includes(leftYear)) leftYear = years[0];
  if (!rightYear || !years.includes(rightYear)) rightYear = years[1] || years[0];

  const opts = (cur) => years.map((y) => `<option value="${y}" ${y === cur ? 'selected' : ''}>${y} 年</option>`).join('');
  const col = (side, year) => {
    const items = entries.filter((e) => yearOf(e.key) === year);
    return `<section class="compare-col">
      <div class="sel-wrap" style="display:flex;align-items:center;gap:10px;margin-bottom:16px">
        <select class="select" data-side="${side}" style="font-family:var(--serif);font-size:17px;letter-spacing:.08em">${opts(year)}</select>
        <span style="font-size:12px;color:var(--muted)">${items.length} 条</span>
      </div>
      ${items.length ? items.map(entryHtml).join('') : '<div class="prose" style="color:#c5bbaa">这一年还没有记录。</div>'}
    </section>`;
  };

  return `<div class="compare-grid">
    ${col('left', leftYear)}
    ${col('right', rightYear)}
  </div>`;
}

function render() {
  build();
  const host = document.getElementById('content');
  const years = yearsList();
  const btn = document.getElementById('btnCompare');
  if (btn) btn.textContent = mode === 'list' ? '对比两年' : '返回汇总';

  host.innerHTML = `
    <div class="tl-toolbar">
      <span style="font-size:13px;color:var(--muted);letter-spacing:.06em">
        共 ${entries.length} 条记录${years.length ? ' · ' + years.length + ' 个年份' : ''}${includeTomb ? ' · 含好友墓' : ''}
      </span>
    </div>
    ${mode === 'list' ? renderList() : renderCompare()}`;

  host.querySelectorAll('select[data-side]').forEach((sel) => {
    sel.addEventListener('change', () => {
      if (sel.dataset.side === 'left') leftYear = sel.value;
      else rightYear = sel.value;
      render();
    });
  });
}

async function load() {
  try {
    const d = await api.state();
    RAW = d;
    render();
  } catch (err) {
    document.getElementById('content').innerHTML =
      `<div class="empty"><strong>读取数据失败</strong>${esc(err.message)}</div>`;
  }
}

document.getElementById('incTomb').addEventListener('change', (e) => {
  includeTomb = e.target.checked;
  render();
});

document.getElementById('btnCompare').addEventListener('click', () => {
  mode = mode === 'list' ? 'compare' : 'list';
  render();
});

load();
