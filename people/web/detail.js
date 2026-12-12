/* 详情页 */

mountNav('home');

const personId = new URLSearchParams(location.search).get('id') || '';
let STATE = { people: [], groups: [] };
let groupMap = {};
let person = null;
let photoIndex = 0;
let editing = false;
let form = null;

function infoItem(k, v, wide = false) {
  const val = (v === 0 || v) ? String(v) : '';
  return `<div class="info-item ${wide ? 'wide' : ''}">
      <span class="k">${esc(k)}</span>
      <span class="v ${val ? '' : 'blank'}">${val ? esc(val) : '—'}</span>
    </div>`;
}

function photos() { return (person && person.photos) || []; }

function focusPrimaryPhoto() {
  const list = photos();
  const idx = list.indexOf(person.photo_primary);
  photoIndex = idx >= 0 ? idx : 0;
}

function renderGallery() {
  const list = photos();
  const primary = person.photo_primary;
  if (!list.length) photoIndex = 0;
  else if (photoIndex >= list.length) photoIndex = 0;
  const shown = list[photoIndex] || primary || '';
  const src = photoSrc(shown);

  return `
    <div class="gallery">
      <div class="stage" style="background:${ringBackground(person.groups, groupMap)};padding:6px">
        ${src ? `<img src="${esc(src)}" alt="${esc(person.name)}" id="stageImg">`
              : `<div style="aspect-ratio:1/1;display:grid;place-items:center;font-family:var(--serif);font-size:48px;color:#b7ab98">${esc((person.name || '?').slice(0, 1))}</div>`}
      </div>
      ${list.length > 1 ? `<div class="strip" id="strip">
        ${list.map((name, i) => `<div class="thumb ${i === photoIndex ? 'primary' : ''}" data-i="${i}">
            <img src="${esc(photoSrc(name))}" alt="">
            ${name === primary ? '<span class="flag">个人照片</span>' : ''}
          </div>`).join('')}
      </div>` : ''}
    </div>`;
}

function renderView() {
  const bd = person.birthday;
  const age = ageOf(bd);
  const meta = [];
  if (bd) meta.push(fmtDate(bd) + (age !== null ? ` · ${age} 岁` : ''));
  const z = zodiacOf(bd);
  const cz = cnZodiacOf(bd);

  return `
    <div class="detail-grid">
      ${renderGallery()}
      <div class="detail-main">
        <h1 class="detail-name">${esc(person.name)}</h1>
        <div class="tag-row">
          ${person.contacted ? '<span class="tag" style="border-color:#cfe0d8;background:#f1f7f4;color:#3f7a6b"><span class="dot" style="background:#3f7a6b"></span>有联系</span>' : ''}
          ${person.deleted ? '<span class="tag" style="border-color:#e3d5c9;background:#fbf4ee;color:#a8453c">在好友墓里</span>' : ''}
          ${groupTags(person.groups, groupMap)}
          ${person.relation ? `<span class="tag">${esc(person.relation)}</span>` : ''}
        </div>

        <div class="info-grid">
          ${infoItem('生日', meta.join(''))}
          ${infoItem('星座', z)}
          ${infoItem('属相', cz ? '属' + cz : '')}
          ${infoItem('认识时间', person.met_date ? fmtDate(person.met_date) : '')}
          ${infoItem('邮箱', person.email)}
          ${infoItem('电话', person.phoMBTIne)}
          ${infoItem('MBTI', person.idcard)}
          ${infoItem('来源', person.source)}
          ${infoItem('特点', person.traits, true)}
          ${infoItem('性格', person.personality, true)}
        </div>

        <div class="block">
          <h3>描述</h3>
          <div class="prose">${person.description ? esc(person.description) : '<span style="color:#c5bbaa">还没有写，点下面的「编辑」补上。</span>'}</div>
        </div>

        <div class="block">
          <h3>时间线</h3>
          ${(person.timeline || []).length ? `<ul class="tl-list">
            ${[...person.timeline].sort((a, b) => String(b.time).localeCompare(String(a.time))).map((t) => `
              <li class="tl-item">
                <span class="t">${esc(t.time ? dotDate(t.time) : '—')}</span>
                <span class="e">${esc(t.event)}${t.duration ? `<span class="dur">${esc(t.duration)}</span>` : ''}</span>
              </li>`).join('')}
          </ul>` : '<div class="prose" style="color:#c5bbaa">还没有记录时间线。</div>'}
        </div>

        ${person.revive_date || person.revive_note ? `
        <div class="block">
          <h3>复活记录</h3>
          <div class="prose">${person.revive_date ? '复活于 ' + esc(fmtDate(person.revive_date)) + '<br>' : ''}${esc(person.revive_note || '')}</div>
        </div>` : ''}

        <div class="detail-actions">
          <button class="btn btn-primary" id="btnEdit">编辑</button>
          ${person.deleted
            ? '<button class="btn" id="btnRevive">复活</button>'
            : '<button class="btn btn-danger" id="btnDelete">移入好友墓</button>'}
          <a class="btn btn-ghost" href="index.html">返回</a>
        </div>
      </div>
    </div>`;
}

function renderEdit() {
  return `
    <div class="detail-grid">
      ${renderGallery()}
      <div class="detail-main">
        <h1 class="detail-name">编辑 · ${esc(person.name)}</h1>
        <div id="editForm"></div>
        <div class="detail-actions">
          <button class="btn btn-primary" id="btnSave">保存</button>
          <button class="btn" id="btnCancel">取消</button>
        </div>
      </div>
    </div>`;
}

function changePhoto(step, host) {
  const list = photos();

  if (list.length <= 1) return;

  photoIndex =
    (photoIndex + step + list.length) %
    list.length;

  host.innerHTML = editing
    ? renderEdit()
    : renderView();

  bind(host);
}

function bind(host) {
  document.onkeydown = null;
  const strip = host.querySelector('#strip');
  if (strip) {
    strip.querySelectorAll('.thumb').forEach((t) => {
      t.addEventListener('click', () => {
        photoIndex = Number(t.dataset.i);
        host.innerHTML = editing ? renderEdit() : renderView();
        bind(host);
      });
    });
  }

  const btnEdit = host.querySelector('#btnEdit');
  if (btnEdit) btnEdit.addEventListener('click', () => {
    editing = true;
    focusPrimaryPhoto();
    host.innerHTML = renderEdit();
    bind(host);
    form = buildPersonForm(host.querySelector('#editForm'), person, STATE.groups, { photos: true });
  });

  const btnCancel = host.querySelector('#btnCancel');
  if (btnCancel) btnCancel.addEventListener('click', () => {
    editing = false;
    host.innerHTML = renderView();
    bind(host);
  });

  const btnSave = host.querySelector('#btnSave');
  if (btnSave) btnSave.addEventListener('click', async () => {
    const data = form.read();
    if (!data.name) { toast('姓名不能为空'); return; }
    if (form.picker.count === 0) { toast('至少保留一张照片'); return; }
    btnSave.disabled = true;
    btnSave.textContent = '保存中…';
    try {
      const d = await api.post('/api/person/save', { id: person.id, ...data, ...form.picker.read() });
      person = d.person;
      editing = false;
      focusPrimaryPhoto();
      toast('已保存');
      host.innerHTML = renderView();
      bind(host);
    } catch (err) {
      toast(err.message);
      btnSave.disabled = false;
      btnSave.textContent = '保存';
    }
  });

  const btnDelete = host.querySelector('#btnDelete');
  if (btnDelete) btnDelete.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: '移入好友墓',
      message: `确定把「${person.name}」移入好友墓吗？照片和资料都会保留，之后可以复活。`,
      confirmText: '移入好友墓', danger: true,
    });
    if (!ok) return;
    try {
      const d = await api.post('/api/person/delete', { id: person.id });
      person = d.person;
      toast('已移入好友墓');
      host.innerHTML = renderView();
      bind(host);
    } catch (err) { toast(err.message); }
  });

  const btnRevive = host.querySelector('#btnRevive');
  if (btnRevive) btnRevive.addEventListener('click', () => {
    openReviveDialog(person, async () => {
      await load();
    });
  });

  document.onkeydown = (e) => {
    const tag = document.activeElement?.tagName;

    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT'
    ) return;

    switch (e.key) {
      case 'ArrowLeft':
      case 'a':
      case 'A':
        changePhoto(-1, host);
        break;

      case 'ArrowRight':
      case 'd':
      case 'D':
        changePhoto(1, host);
        break;
    }
  };
}

async function load() {
  const host = document.getElementById('detail');
  try {
    const d = await api.state();
    STATE = d;
    groupMap = groupMapOf(d.groups);
    person = d.people.find((p) => p.id === personId);
    if (!person) {
      host.innerHTML = `<div class="empty" style="margin-top:40px">
        <strong>没有找到这个人</strong>可能已经被删除，或者链接不对。<br><br>
        <a class="btn" href="index.html">回首页</a></div>`;
      return;
    }
    document.title = person.name + ' · 人物志';
    focusPrimaryPhoto();
    host.innerHTML = renderView();
    bind(host);
  } catch (err) {
    host.innerHTML = `<div class="empty" style="margin-top:40px"><strong>读取失败</strong>${esc(err.message)}</div>`;
  }
}

load();
