/* 好友墓 */

mountNav('tomb');

const STATE = { people: [], groups: [] };
const filters = emptyFilters();
let groupMap = {};

function tombHtml(p) {
  const src = photoSrc(p.photo_primary);
  const bd = p.birthday;
  const age = ageOf(bd);
  const z = zodiacOf(bd);
  const birthLine = bd ? `${fmtDate(bd)}${age !== null ? ' · ' + age + ' 岁' : ''}${z ? ' · ' + z : ''}` : '';
  const gs = (p.groups || []).map((id) => groupMap[id]).filter(Boolean).map((g) => g.name).join(' · ');
  const desc = (p.description || '').replace(/\s+/g, ' ').trim();
  const shortDesc = desc.length > 64 ? desc.slice(0, 64) + '…' : desc;
  const link = `detail.html?id=${encodeURIComponent(p.id)}`;

  return `
    <article class="tomb" data-id="${esc(p.id)}">
      <div class="tomb-top">
        <div class="tomb-photo" style="border-color:${(p.groups || []).length ? esc((groupMap[p.groups[0]] || {}).color || '#ddd3c2') : '#ddd3c2'}">
          ${src ? `<img src="${esc(src)}" alt="${esc(p.name)}" loading="lazy">` : `<span class="no">${esc((p.name || '?').slice(0, 1))}</span>`}
        </div>
        <div>
          <h3 class="tomb-name"><a href="${link}">${esc(p.name)}</a></h3>
          <div class="tomb-sub">${esc(p.relation || '未标注关系')}${p.met_date ? ' · 认识于 ' + fmtDate(p.met_date) : ''}</div>
          ${p.deleted_at ? `<span class="ribbon">离开于 ${esc(dotDate(p.deleted_at))}</span>` : ''}
        </div>
      </div>

      <div class="tomb-rows">
        <div class="tomb-row"><span class="k">生日</span><span class="v">${esc(birthLine || '—')}</span></div>
        <div class="tomb-row"><span class="k">分组</span><span class="v">${esc(gs || '—')}</span></div>
        <div class="tomb-row"><span class="k">特点</span><span class="v">${esc(p.traits || '—')}</span></div>
        <div class="tomb-row"><span class="k">描述</span><span class="v">${esc(shortDesc || '—')}</span></div>
        ${p.revive_date ? `<div class="tomb-row"><span class="k">复活</span><span class="v">${esc(fmtDate(p.revive_date))}${p.revive_note ? ' · ' + esc(p.revive_note) : ''}</span></div>` : ''}
      </div>

      <div class="tomb-actions">
        <button class="btn btn-sm btn-primary" data-revive>复活</button>
        <a class="btn btn-sm" href="${link}">看看 ta</a>
      </div>
    </article>`;
}

function render() {
  const tombs = STATE.people.filter((p) => p.deleted);
  buildFilterBar(document.getElementById('filterbar'), {
    groups: STATE.groups,
    people: tombs,
    filters,
    onChange: render,
  });

  const list = applyFilters(tombs, filters)
    .sort((a, b) => String(b.deleted_at || '').localeCompare(String(a.deleted_at || '')));
  const host = document.getElementById('content');

  if (!tombs.length) {
    host.innerHTML = `<div class="empty">
      <strong>这里还很安静</strong>
      在首页把不再联系的人移入好友墓，ta 会在这里有一块小墓碑。
    </div>`;
    return;
  }

  host.innerHTML = list.length
    ? `<div class="tomb-grid">${list.map(tombHtml).join('')}</div>`
    : `<div class="empty">没有符合筛选条件的人。</div>`;

  host.querySelectorAll('.tomb').forEach((card) => {
    const id = card.dataset.id;
    card.querySelector('[data-revive]').addEventListener('click', () => {
      const person = STATE.people.find((p) => p.id === id);
      if (!person) return;
      openReviveDialog(person, () => load());
    });
  });
}

async function load() {
  try {
    const d = await api.state();
    STATE.people = d.people;
    STATE.groups = d.groups;
    groupMap = groupMapOf(d.groups);
    render();
  } catch (err) {
    document.getElementById('content').innerHTML =
      `<div class="empty"><strong>读取数据失败</strong>${esc(err.message)}</div>`;
  }
}

load();
