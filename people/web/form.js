
/* ---------------------------------------------------------- 照片选择器 */
function initPhotoPicker(root, { existing = [], primary = '', allowEmpty = false } = {}) {
  const model = existing.map((name) => ({ kind: 'old', name }));
  let primaryKey = primary ? 'old:' + primary : (model[0] ? 'old:' + model[0].name : '');

  const drop = root.querySelector('[data-drop]');
  const input = root.querySelector('[data-file]');
  const thumbs = root.querySelector('[data-thumbs]');
  const hint = root.querySelector('[data-photo-hint]');

  const keyOf = (item, idx) => item.kind === 'old' ? 'old:' + item.name : 'new:' + item.key;

  const render = () => {
    thumbs.innerHTML = model.map((item, idx) => {
      const k = keyOf(item, idx);
      const src = item.kind === 'old' ? photoSrc(item.name) : item.dataUrl;
      return `<div class="thumb ${k === primaryKey ? 'primary' : ''}" data-idx="${idx}">
          <img src="${src}" alt="">
          <button class="x" data-x title="移除">×</button>
          ${k === primaryKey ? '<span class="flag">个人照片</span>' : '<button class="flag" data-set style="border:none;cursor:pointer" title="设为个人照片">设为主照片</button>'}
        </div>`;
    }).join('');
    if (hint) hint.textContent = model.length ? `共 ${model.length} 张，首页显示标为「个人照片」的那张` : '至少上传一张照片';
  };

  const addFiles = async (files) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    for (const file of list) {
      try {
        const dataUrl = await compressImage(file);
        const item = { kind: 'new', key: Math.random().toString(36).slice(2), dataUrl };
        model.push(item);
        if (!primaryKey) primaryKey = keyOf(item);
      } catch (e) { toast('有图片读取失败：' + file.name); }
    }
    render();
  };

  drop.addEventListener('click', () => input.click());
  input.addEventListener('change', (e) => { addFiles(e.target.files); input.value = ''; });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('hot'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('hot'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('hot');
    addFiles(e.dataTransfer.files);
  });

  thumbs.addEventListener('click', (e) => {
    const thumb = e.target.closest('.thumb');
    if (!thumb) return;
    const idx = Number(thumb.dataset.idx);
    if (e.target.closest('[data-x]')) {
      const removed = model.splice(idx, 1)[0];
      if (primaryKey === keyOf(removed)) primaryKey = model[0] ? keyOf(model[0]) : '';
      render();
      return;
    }
    if (e.target.closest('[data-set]')) {
      primaryKey = keyOf(model[idx]);
      render();
    }
  });

  render();

  return {
    get count() { return model.length; },
    read() {
      const photos = model.filter((m) => m.kind === 'old').map((m) => m.name);
      const newPhotos = model.filter((m) => m.kind === 'new').map((m) => m.dataUrl);
      let photoPrimary = '';
      let primaryNew = -1;
      if (primaryKey.startsWith('old:')) photoPrimary = primaryKey.slice(4);
      else if (primaryKey.startsWith('new:')) {
        const k = primaryKey.slice(4);
        primaryNew = model.filter((m) => m.kind === 'new').findIndex((m) => m.key === k);
      }
      return { photos, new_photos: newPhotos, photo_primary: photoPrimary, primary_new: primaryNew };
    },
  };
}

/* ---------------------------------------------------------- 人物表单 */
const RELATION_SUGGEST = ['家人', '亲戚', '朋友', '同学', '同事', '老师', '学生', '客户', '邻居', '网友', '其他'];

function buildPersonForm(container, person, groups, { photos = true } = {}) {
  const p = person || {};
  container.innerHTML = `
    <div class="form-grid">
      <div class="field"><label>姓名</label><input class="input" data-f="name" value="${esc(p.name)}" placeholder="怎么称呼 ta" maxlength="40"></div>
      <div class="field"><label>关系</label><input class="input" data-f="relation" value="${esc(p.relation)}" list="relList" placeholder="例如 大学室友">
        <datalist id="relList">${RELATION_SUGGEST.map((r) => `<option value="${r}">`).join('')}</datalist>
      </div>
      <div class="field"><label>生日</label><input class="input" type="date" data-f="birthday" value="${esc(p.birthday)}"></div>
      <div class="field"><label>星座 / 属相</label>
        <input class="input" data-zodiac value="" readonly placeholder="填生日后自动计算" style="color:var(--muted);background:#f7f3ec">
      </div>
      <div class="field"><label>认识时间</label><input class="input" type="date" data-f="met_date" value="${esc(p.met_date)}"></div>
      <div class="field"><label>邮箱</label><input class="input" type="email" data-f="email" value="${esc(p.email)}"></div>
      <div class="field"><label>电话</label><input class="input" data-f="phone" value="${esc(p.phone)}"></div>
      <div class="field"><label>MBTI</label><input class="input" data-f="idcard" maxlength="4" value="${esc(p.idcard)}" placeholder="18 位"><span class="hint">选填，18 位字符</span></div>
      <div class="field full"><label>特点</label><input class="input" data-f="traits" value="${esc(p.traits)}" placeholder="一句话记住 ta 的地方"></div>
      <div class="field full"><label>性格</label><input class="input" data-f="personality" value="${esc(p.personality)}" placeholder="例如 慢热、话少但很稳"></div>
      <div class="field full"><label>来源</label><input class="input" data-f="source" value="${esc(p.source)}" placeholder="你们是怎么认识的"></div>
      <div class="field full"><label>描述</label><textarea class="textarea" data-f="description" placeholder="想对 ta 说的话、你们之间的故事">${esc(p.description)}</textarea></div>
      <div class="field full"><label>分组</label>
        <div class="group-pick" style="display:flex;flex-wrap:wrap;gap:8px">
          ${(groups || []).map((g) => `<button type="button" class="chip ${(p.groups || []).includes(g.id) ? 'on' : ''}" data-pick="${esc(g.id)}">
            <span class="dot" style="background:${esc(g.color)}"></span>${esc(g.name)}</button>`).join('') || '<span class="hint">还没有分组，可以在首页「分组」里创建</span>'}
        </div>
      </div>
      <div class="field full"><label>时间线</label><div data-tl></div>
        <button type="button" class="btn btn-sm" data-tl-add style="align-self:flex-start;margin-top:8px">+ 添加一条</button>
        <span class="hint">第一条填时间，第二条填事件，第三条持续时间选填</span>
      </div>
      ${photos ? `<div class="field full"><label>照片</label>
        <div class="dropzone" data-drop>点击选择照片，或拖拽图片到这里 · 可多张 · <span data-photo-hint>至少一张</span></div>
        <input type="file" accept="image/*" multiple hidden data-file>
        <div class="thumbs" data-thumbs></div>
      </div>` : ''}
    </div>`;

  // 星座 / 属相自动
  const birthdayEl = container.querySelector('[data-f="birthday"]');
  const zodiacEl = container.querySelector('[data-zodiac]');
  const syncZodiac = () => {
    const bd = birthdayEl.value;
    const z = zodiacOf(bd);
    const c = cnZodiacOf(bd);
    zodiacEl.value = z ? `${z} · 属${c}` : '';
  };
  birthdayEl.addEventListener('change', syncZodiac);
  birthdayEl.addEventListener('input', syncZodiac);
  syncZodiac();

  // 分组选择
  const pickedGroups = new Set(p.groups || []);
  container.querySelectorAll('[data-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.pick;
      if (pickedGroups.has(id)) { pickedGroups.delete(id); btn.classList.remove('on'); }
      else { pickedGroups.add(id); btn.classList.add('on'); }
    });
  });

  // 时间线编辑
  const tlHost = container.querySelector('[data-tl]');
  const tlItems = (p.timeline || []).map((x) => ({ ...x }));
  const renderTL = () => {
    tlHost.innerHTML = tlItems.map((item, i) => `
      <div class="tl-edit-row" data-tl-row="${i}">
        <input class="input" data-tl-time value="${esc(item.time)}" placeholder="时间">
        <input class="input" data-tl-event value="${esc(item.event)}" placeholder="发生了什么事">
        <input class="input" data-tl-dur value="${esc(item.duration)}" placeholder="持续（选填）">
        <button type="button" class="icon-btn" data-tl-del title="删除这条">×</button>
      </div>`).join('') || '<div class="hint">还没有时间线记录</div>';

    tlHost.querySelectorAll('[data-tl-row]').forEach((row) => {
      const i = Number(row.dataset.tlRow);
      row.querySelector('[data-tl-time]').addEventListener('input', (e) => { tlItems[i].time = e.target.value; });
      row.querySelector('[data-tl-event]').addEventListener('input', (e) => { tlItems[i].event = e.target.value; });
      row.querySelector('[data-tl-dur]').addEventListener('input', (e) => { tlItems[i].duration = e.target.value; });
      row.querySelector('[data-tl-del]').addEventListener('click', () => {
        tlItems.splice(i, 1);
        renderTL();
      });
    });
  };
  renderTL();

  container.querySelector('[data-tl-add]').addEventListener('click', () => {
    tlItems.push({ time: '', event: '', duration: '' });
    renderTL();
    const rows = tlHost.querySelectorAll('[data-tl-row]');
    const last = rows[rows.length - 1];
    if (last) last.querySelector('[data-tl-time]').focus();
  });

  const picker = photos ? initPhotoPicker(container, {
    existing: p.photos || [],
    primary: p.photo_primary || '',
  }) : null;

  return {
    picker,
    read() {
      const val = (key) => {
        const el = container.querySelector(`[data-f="${key}"]`);
        return el ? el.value.trim() : '';
      };
      return {
        name: val('name'),
        relation: val('relation'),
        birthday: val('birthday'),
        met_date: val('met_date'),
        email: val('email'),
        phone: val('phone'),
        idcard: val('idcard'),
        traits: val('traits'),
        personality: val('personality'),
        source: val('source'),
        description: val('description'),
        groups: Array.from(pickedGroups),
        timeline: tlItems.filter((x) => (x.time || '').trim() || (x.event || '').trim()),
      };
    },
  };
}
