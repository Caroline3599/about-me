/* 首页 */

const STATE = { people: [], groups: [] };
const filters = emptyFilters();
let groupMap = {};

mountNav('home');

function sortByMetDesc(list) {
  return [...list].sort((a, b) => {
    const am = a.met_date || '';
    const bm = b.met_date || '';
    if (am && bm && am !== bm) return am < bm ? 1 : -1;
    if (am && !bm) return -1;
    if (!am && bm) return 1;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

function cardHtml(p) {
  const src = photoSrc(p.photo_primary);
  const ring = ringBackground(p.groups, groupMap);
  const link = `detail.html?id=${encodeURIComponent(p.id)}`;
  return `
    <div class="pcard" data-id="${esc(p.id)}">
      <a class="frame" href="${link}" style="background:${ring}" title="${esc(p.name)}">
        ${src ? `<img src="${esc(src)}" alt="${esc(p.name)}" loading="lazy">` : `<span class="placeholder">${esc((p.name || '?').slice(0, 1))}</span>`}
      </a>
      <div class="card-tools">
        <button class="tool ${p.contacted ? 'on' : ''}" data-act="contact" title="${p.contacted ? '取消「有联系」' : '标记为有联系'}">✳</button>
        <button class="tool warn" data-act="del" title="移入好友墓">×</button>
      </div>
      <a class="pname" href="${link}">
        ${p.contacted ? '<span class="mark"></span>' : ''}<span>${esc(p.name)}</span>
      </a>
    </div>`;
}

function render() {
  const active = STATE.people.filter((p) => !p.deleted);
  const tombCount = STATE.people.length - active.length;
  const nowMonth = new Date().getMonth() + 1;
  const birthdayCount = active.filter((p) => birthdayMonth(p.birthday) === nowMonth).length;

  document.getElementById('statbar').innerHTML = `
    <div class="stat"><span class="num">${active.length}</span><span class="label">当前好友</span></div>
    <div class="stat"><span class="num">${tombCount}</span><span class="label">好友墓里</span></div>
    <div class="stat"><span class="num">${birthdayCount}</span><span class="label">本月生日</span></div>`;

  buildFilterBar(document.getElementById('filterbar'), {
    groups: STATE.groups,
    people: active,
    filters,
    onChange: render,
  });

  const filtered = applyFilters(active, filters);
  const contacted = sortByMetDesc(filtered.filter((p) => p.contacted));
  const others = sortByMetDesc(filtered.filter((p) => !p.contacted));

  const host = document.getElementById('content');

  if (!active.length) {
    host.innerHTML = `<div class="empty">
      <strong>还没有记录任何人</strong>
      点右上角「添加人物」，上传一张照片，写下你们怎么认识的。
    </div>`;
    bindCards(host);
    return;
  }

  const noResult = filtered.length === 0;
  const filteredOut = Boolean(filters.groups.length || filters.relation || filters.month || filters.age || (filters.q || '').trim());

  if (noResult) {
    host.innerHTML = `<div class="empty">
      <strong>没有找到符合条件的人</strong>
      试试清除筛选，或者换一个关键词。
    </div>`;
    return;
  }

  host.innerHTML = `
    ${contacted.length ? `
      <div class="section-head">
        <h2>有联系</h2><span class="count">${contacted.length} 人</span><span class="rule"></span>
      </div>
      <div class="grid">${contacted.map(cardHtml).join('')}</div>` : ''}

    <div class="section-head">
      <h2>${contacted.length ? '其余的人' : '所有人'}</h2>
      <span class="count">${others.length} 人 · 按认识时间倒序</span><span class="rule"></span>
    </div>
    ${others.length ? `<div class="grid">${others.map(cardHtml).join('')}</div>`
      : `<div class="empty">${filteredOut ? '其余的人里没有符合筛选条件的。' : '除了上面有联系的，暂时没有其他人。'}</div>`}`;

  bindCards(host);
}

function bindCards(host) {
  host.querySelectorAll('.pcard').forEach((card) => {
    const id = card.dataset.id;
    card.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const person = STATE.people.find((p) => p.id === id);
        if (!person) return;
        if (btn.dataset.act === 'contact') {
          try {
            await api.post('/api/person/contacted', { id, contacted: !person.contacted });
            person.contacted = !person.contacted;
            toast(person.contacted ? `${person.name} 已标记为有联系` : `${person.name} 已取消标记`);
            render();
          } catch (err) { toast(err.message); }
        } else if (btn.dataset.act === 'del') {
          const ok = await confirmDialog({
            title: '移入好友墓',
            message: `确定把「${person.name}」移入好友墓吗？照片和资料都会保留，之后可以复活。`,
            confirmText: '移入好友墓', danger: true,
          });
          if (!ok) return;
          try {
            await api.post('/api/person/delete', { id });
            toast('已移入好友墓');
            await load();
          } catch (err) { toast(err.message); }
        }
      });
    });
  });
}

/* ---------------------------------------------------------- 添加人物 */
function openAddPerson() {
  let form = null;
  openModal({
    title: '添加一个人',
    html: `<div id="addForm"></div>`,
    footer: `<button class="btn" data-close>取消</button>
             <button class="btn btn-primary" id="addSave">保存</button>`,
    onMount(root, close) {
      form = buildPersonForm(root.querySelector('#addForm'), { groups: [] }, STATE.groups, { photos: true });
      const saveBtn = root.querySelector('#addSave');
      saveBtn.addEventListener('click', async () => {
        const data = form.read();
        if (!data.name) { toast('请填写姓名'); return; }
        if (form.picker.count === 0) { toast('至少上传一张照片'); return; }
        saveBtn.disabled = true;
        saveBtn.textContent = '保存中…';
        try {
          await api.post('/api/person/save', { ...data, ...form.picker.read() });
          toast('已添加到人物志');
          close();
          await load();
        } catch (err) {
          toast(err.message);
          saveBtn.disabled = false;
          saveBtn.textContent = '保存';
        }
      });
    },
  });
}

/* ---------------------------------------------------------- 启动 */
async function load() {
  try {
    const d = await api.state();
    STATE.people = d.people;
    STATE.groups = d.groups;
    groupMap = groupMapOf(d.groups);
    render();
  } catch (err) {
    document.getElementById('content').innerHTML =
      `<div class="empty"><strong>读取数据失败</strong>${esc(err.message)}<br>请确认 server.py 还在运行。</div>`;
  }
}

document.getElementById('btnAdd').addEventListener('click', openAddPerson);
document.getElementById('btnGroups').addEventListener('click', () => {
  openGroupManager(STATE.groups, async (next) => {
    STATE.groups = next;
    groupMap = groupMapOf(next);
    await load();
  });
});

load();
