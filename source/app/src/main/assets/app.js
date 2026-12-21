(function () {
  const B = window.Android;
  const I = window.ICON;
  const root = document.getElementById('app');
  const modalEl = document.getElementById('modal');
  const toastEl = document.getElementById('toast');
  const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const REPORT_TO = 'officer@example.org'; // filled in when a report is sent by email
  const REPORT_CC = 'repairs@example.org';
  const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- helpers ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const fmtDate = (d) => pad(d.getDate()) + '-' + pad(d.getMonth() + 1) + '-' + d.getFullYear();
  const fmtTime = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
  const formOf = (i) => window.FORMS[i.formId] || window.FORMS.block;
  // Checks the officer added on site count like any other. Inspections saved before this have no extras.
  const sectionsOf = (i) => formOf(i).sections.concat(i.extras && i.extras.length ? [{ name: 'Other', title: 'Other checks', items: i.extras }] : []);
  const allItems = (i) => sectionsOf(i).flatMap((s) => s.items.map((item) => ({ section: s.name, item })));
  const minutes = (i) => Math.max(0, Math.round((new Date(i.finishedAt) - new Date(i.startedAt)) / 60000));
  const haptic = () => { try { if (B.haptic) B.haptic(); } catch (e) { /* no vibration is fine */ } };
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  const FORM_ICON = { block: 'building', hostel: 'bed', general: 'home' };
  const FORM_TINT = { block: '', hostel: 'violet', general: 'teal' };

  function readJson(path) {
    try {
      const t = B.readText(path);
      return t ? JSON.parse(t) : null;
    } catch (e) {
      return null;
    }
  }
  const writeJson = (path, obj) => B.writeText(path, JSON.stringify(obj));

  function counts(i) {
    const c = { ok: 0, issue: 0, na: 0, blank: 0 };
    allItems(i).forEach(({ item }) => {
      const s = (i.answers[item.id] || {}).status;
      c[s === 'ok' || s === 'issue' || s === 'na' ? s : 'blank']++;
    });
    return c;
  }
  const issuesOf = (i) => allItems(i).map((x) => ({ ...x, a: i.answers[x.item.id] || {} })).filter((x) => x.a.status === 'issue');
  // Issues from the last visit, as noted when this inspection started. Answering the same check says what happened to them.
  const prevOf = (i, id) => (i.prev && i.prev.items[id]) || null;
  const followUps = (i) => allItems(i).filter((x) => prevOf(i, x.item.id)).map((x) => {
    const a = i.answers[x.item.id] || {};
    return { ...x, a, prev: prevOf(i, x.item.id), now: a.status === 'ok' ? 'fixed' : a.status === 'issue' ? 'still' : 'notchecked' };
  });
  const followUpText = (i) => {
    const f = followUps(i), n = (s) => f.filter((x) => x.now === s).length;
    return f.length ? 'From last visit: ' + n('fixed') + ' fixed, ' + n('still') + ' still there' + (n('notchecked') ? ', ' + n('notchecked') + ' not checked' : '') : '';
  };
  function photoList(i) {
    const out = [];
    issuesOf(i).forEach((x) => (x.a.photos || []).forEach((file) => {
      const where = x.a.location ? x.a.location + ': ' : '';
      out.push({ file, issue: true, title: where + (x.a.comment || x.item.text) });
    }));
    allItems(i).forEach((x) => {
      const a = i.answers[x.item.id] || {};
      if (a.status !== 'issue') (a.photos || []).forEach((file) => out.push({ file, title: x.item.text }));
    });
    (i.general || []).forEach((g) => out.push({ file: g.file, title: g.caption || 'General photo' }));
    return out;
  }
  const reportHelpers = {
    counts, fmtDate, fmtTime, minutes, photoList, formOf, sectionsOf, followUps, prevOf,
    issues: issuesOf,
    photoCount: (i) => photoList(i).length,
    readPhoto: (f) => B.readBase64(f)
  };

  function ring(pct, size, onLight) {
    return `<span class="ring${onLight ? ' on-light' : ''}" style="width:${size}px;height:${size}px" role="img" aria-label="${pct}% done"><svg width="${size}" height="${size}" viewBox="0 0 36 36"><circle class="bg" cx="18" cy="18" r="15.9"/><circle class="fg" cx="18" cy="18" r="15.9" pathLength="100" style="stroke-dashoffset:${100 - pct}"/></svg><b>${pct}%</b></span>`;
  }
  // Status always comes with an icon and a word, never colour alone
  function resultCard(c, photos) {
    const seg = (cls, n) => (n ? `<i class="${cls}" style="flex:${n}"></i>` : '');
    const stat = (n, label, icon, cls) => `<div><b${cls ? ` style="color:var(--${cls})"` : ''}>${n}</b><span>${icon ? I(icon) : ''}${label}</span></div>`;
    return `<div class="result"><div class="result-bar" role="img" aria-label="${c.ok} OK, ${c.issue} issues, ${c.na} not applicable">${seg('s-ok', c.ok)}${seg('s-issue', c.issue)}${seg('s-na', c.na)}</div>
      <div class="stats">${stat(c.ok, 'OK', 'check', 'ok')}${stat(c.issue, c.issue === 1 ? 'Issue' : 'Issues', 'alert', c.issue ? 'bad' : '')}${photos == null ? stat(c.na, 'N/A', 'minus') : stat(photos, 'Photos', 'camera')}</div></div>`;
  }
  function countUp() {
    if (calm) return;
    root.querySelectorAll('[data-count]').forEach((el) => {
      const end = +el.dataset.count;
      if (!end) return;
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / 650);
        el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }
  function confetti() {
    if (calm) return;
    const cv = document.createElement('canvas');
    cv.id = 'confetti';
    cv.width = window.innerWidth;
    cv.height = window.innerHeight;
    document.body.appendChild(cv);
    const x = cv.getContext('2d');
    const colours = ['#f2863f', '#2563eb', '#15803d', '#6d4ae8', '#0b1b33', '#ffc857'];
    const bits = Array.from({ length: 90 }, () => ({
      x: cv.width / 2, y: cv.height * 0.26, r: 3 + Math.random() * 4, c: colours[Math.floor(Math.random() * colours.length)],
      vx: (Math.random() - 0.5) * 13, vy: -4 - Math.random() * 9, spin: Math.random() * 6, vs: (Math.random() - 0.5) * 0.4
    }));
    const t0 = performance.now();
    (function frame(t) {
      const age = t - t0;
      x.clearRect(0, 0, cv.width, cv.height);
      x.globalAlpha = Math.max(0, 1 - age / 1900);
      bits.forEach((b) => {
        b.vy += 0.26; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.spin += b.vs;
        x.save(); x.translate(b.x, b.y); x.rotate(b.spin); x.fillStyle = b.c;
        x.fillRect(-b.r, -b.r / 2, b.r * 2, b.r); x.restore();
      });
      if (age < 1900) requestAnimationFrame(frame); else cv.remove();
    })(t0);
  }

  function toast(msg) {
    toastEl.innerHTML = '<span>' + esc(msg) + '</span>';
    toastEl.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }
  function confirmBox(title, text, yes, onYes, danger) {
    modalEl.innerHTML = `<div class="scrim"><div class="dialog" role="dialog" aria-modal="true"><h3>${esc(title)}</h3><p>${esc(text)}</p>
      <button class="btn ${danger ? 'danger' : ''}" id="m-yes">${esc(yes)}</button><button class="btn alt" id="m-no">Cancel</button></div></div>`;
    document.getElementById('m-yes').onclick = () => { modalEl.innerHTML = ''; onYes(); };
    document.getElementById('m-no').onclick = () => { modalEl.innerHTML = ''; };
  }
  function busy(text) {
    modalEl.innerHTML = `<div class="scrim" style="align-items:center"><div class="dialog" style="text-align:center"><div class="spinner"></div><p>${esc(text)}</p></div></div>`;
  }
  const paint = () => new Promise((r) => setTimeout(r, 60));

  function writeBase64Chunks(path, b64) {
    const size = 512 * 1024 * 4; // 2 MB of text; each chunk is a whole number of base64 groups
    for (let p = 0, first = true; p < b64.length; p += size, first = false) {
      if (!B.writeBase64(path, b64.slice(p, p + size), !first)) return false;
    }
    return true;
  }

  // ---------- data ----------
  const SETTINGS = 'settings.json';
  const DRAFT = 'draft.json';
  let settings = readJson(SETTINGS) || { officer: '' };
  if (!settings.extra) settings.extra = []; // addresses added on this device, on top of the Pyramid list
  let draft = readJson(DRAFT);
  let state = { screen: 'home' };
  let saveTimer = null;

  const saveSettings = () => writeJson(SETTINGS, settings);
  function saveDraft(now) {
    clearTimeout(saveTimer);
    if (now) { if (draft) writeJson(DRAFT, draft); return; }
    saveTimer = setTimeout(() => { if (draft) writeJson(DRAFT, draft); }, 400);
  }
  function finals() {
    return JSON.parse(B.list('inspections'))
      .map((n) => readJson('inspections/' + n)).filter(Boolean)
      .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  }
  function deletePhotos(i) {
    allItems(i).forEach(({ item }) => ((i.answers[item.id] || {}).photos || []).forEach((f) => B.remove(f)));
    (i.general || []).forEach((g) => B.remove(g.file));
  }

  // ---------- routing ----------
  function go(screen, extra) {
    state = Object.assign({ screen }, extra || {});
    root.className = calm ? '' : 'animate';
    render();
    window.scrollTo(0, 0);
    clearTimeout(go.t);
    go.t = setTimeout(() => { root.className = ''; }, 800);
  }
  window.onBack = function () {
    if (modalEl.innerHTML) { if (document.getElementById('m-no')) modalEl.innerHTML = ''; return; }
    const s = state.screen;
    if (s === 'home' || s === 'setup') B.exit();
    else if (s === 'finish') go('inspect');
    else if (s === 'report') go('history');
    else if (s === 'viewer') go(state.from, { id: state.id, again: true });
    else if (s === 'chooseForm') go('start', { others: state.others });
    else go('home');
  };

  // Called by Android when a photo is ready, and on startup in case the app was closed while the camera was open.
  window.onNative = function () {
    const raw = B.consumePhoto();
    if (!raw) return;
    const r = JSON.parse(raw);
    if (!draft) { B.remove(r.file); return; }
    if (r.tag === 'general') {
      draft.general.push({ file: r.file, caption: '' });
    } else {
      const a = draft.answers[r.tag] || (draft.answers[r.tag] = {});
      (a.photos || (a.photos = [])).push(r.file);
    }
    saveDraft(true);
    if (state.screen !== 'inspect') go('inspect'); // the app was closed behind the camera: return to the check
    else if (r.tag === 'general') renderKeep();
    else refreshCard(r.tag);
    const card = document.getElementById('card-' + r.tag);
    if (card && !calm) card.classList.add('pop');
    toast('Photo added');
    haptic();
  };

  function render() {
    ({ home, setup, start, chooseForm, inspect, finish, done, history, report, viewer, settingsScreen, guide, exportScreen })[state.screen]();
  }
  function renderKeep() {
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }
  function shell(title, sub, back, body, right) {
    root.innerHTML = `<header class="bar">${back ? `<button class="round" id="back" aria-label="Back">${I('back')}</button>` : '<span style="width:6px"></span>'}<h1>${esc(title)}${sub ? '<small id="barSub">' + esc(sub) + '</small>' : ''}</h1>${right || ''}</header>${body}`;
    if (back) document.getElementById('back').onclick = window.onBack;
  }
  const blobs = '<span class="blob b1"></span><span class="blob b2"></span><span class="blob b3"></span>';

  // ---------- home ----------
  function home() {
    if (!settings.officer) return go('setup');
    const list = finals();
    const week = Date.now() - 7 * 864e5;
    const recent = list.filter((i) => new Date(i.finishedAt).getTime() > week);
    const now = new Date();
    const hour = now.getHours();
    const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const today = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    const weekIssues = recent.reduce((n, i) => n + counts(i).issue, 0);
    const unsent = list.filter((i) => !i.shared).length;
    let main;
    if (draft) {
      const c = counts(draft);
      const total = allItems(draft).length, done_ = total - c.blank;
      main = `<div class="draft"><div class="draft-top">${ring(Math.round(done_ / total * 100), 62, true)}<div><div class="eyebrow">${esc(formOf(draft).name)} in progress</div><h3>${esc(draft.property)}</h3>
        <p class="muted">${done_} of ${total} checks done. Checked in ${fmtTime(new Date(draft.startedAt))}, ${fmtDate(new Date(draft.startedAt))}.</p></div></div>
        <button class="btn primary with-icon" id="resume">${I('play')}Continue inspection</button><button class="btn danger" id="discard" style="margin-bottom:0">Discard</button></div>`;
    } else {
      main = `<button class="cta" id="new"><span class="cta-icon">${I('plus')}</span><span class="cta-text"><b>Start inspection</b><small>Block, hostel or property visit</small></span><i>${I('chevron')}</i></button>`;
    }
    const rows = list.slice(0, 10).map((i) => { // phones show the first 4, tablets all 10
      const c = counts(i);
      return `<button class="list-btn" data-r="${esc(i.id)}"><i class="tint ${c.issue ? 'red' : 'green'}">${I(c.issue ? 'alert' : 'check')}</i><div><b>${esc(i.property)}</b><span>${esc(formOf(i).name)} · ${fmtDate(new Date(i.finishedAt))} · ${c.issue ? c.issue + (c.issue === 1 ? ' issue' : ' issues') : 'All OK'}</span></div><i class="chev">${I('chevron')}</i></button>`;
    }).join('');
    const tile = (id, icon, tint, label, sub) => `<button class="tile" id="${id}"><i class="tint ${tint}">${I(icon)}</i><b>${label}</b><span>${sub}</span></button>`;
    const glass = (n, label, flag) => `<div class="glass"><b data-count="${n}">${n}</b><span>${label}${flag ? '<i class="alert-dot"></i>' : ''}</span></div>`;
    root.innerHTML = `<div class="home-layout"><section class="hero">${blobs}
        <img class="hero-logo" src="logo-white.png" alt="Oakridge Housing">
        <p class="hello">${hello},</p><h1>${esc(settings.officer.split(' ')[0])}</h1><p class="date">${esc(today)}</p>
        <div class="glass-row">${glass(recent.length, 'Inspections this week')}${glass(weekIssues, 'Issues this week')}${glass(unsent, 'Not sent yet', unsent > 0)}</div>
      </section>
      <main class="home-main">
        ${main}
        <div class="bento">
          ${tile('hist', 'history', '', 'Past reports', list.length + ' saved')}
          ${tile('exp', 'sheet', 'teal', 'Weekly log', 'For Excel')}
          ${tile('guide', 'book', 'violet', 'Guidance', 'What to check')}
          ${tile('set', 'gear', 'orange', 'Settings', 'Name, addresses')}
        </div>
        <div class="section-head"><h2>Recent inspections</h2></div>
        <div class="grid-list recent">${rows || `<div class="empty"><i class="tint">${I('clip')}</i><b>Nothing here yet</b><span>Finished inspections show up here, ready to send.</span></div>`}</div>
      </main></div>`;
    countUp();
    root.querySelectorAll('[data-r]').forEach((b) => { b.onclick = () => go('report', { id: b.dataset.r }); });
    on('new', () => { haptic(); go('start'); });
    on('resume', () => { haptic(); go('inspect'); });
    on('discard', () => confirmBox('Discard this inspection?', 'The answers and photos for ' + draft.property + ' will be deleted. This cannot be undone.', 'Discard', () => {
      deletePhotos(draft);
      draft = null;
      B.remove(DRAFT);
      render();
    }, true));
    on('hist', () => go('history'));
    on('exp', () => go('exportScreen'));
    on('guide', () => go('guide'));
    on('set', () => go('settingsScreen'));
  }

  function setup() {
    root.innerHTML = `<div class="welcome">${blobs}<div class="welcome-in"><img src="logo-white.png" alt="Oakridge Housing">
      <h1>Inspections, finished on site.</h1><p>Tick, snap and sign. The report is ready before you leave.</p>
      <div class="welcome-card"><label for="name">Your name</label><input type="text" id="name" autocomplete="name" placeholder="Full name">
      <p class="muted" style="margin-top:8px">This goes on every report from this device.</p>
      <button class="btn primary" id="save" style="margin-bottom:0">Continue</button></div></div></div>`;
    on('save', () => {
      const v = document.getElementById('name').value.trim();
      if (!v) return toast('Please enter your name');
      settings.officer = v;
      saveSettings();
      go('home');
    });
  }

  // ---------- start ----------
  function start() {
    const all = window.PROPERTIES.concat(settings.extra.map((a) => ({ k: '', a, p: '', t: 'general' })));
    const row = (p, i) => {
      const sub = [p.p, p.k].filter(Boolean).join(' · ');
      const hay = (p.a + ' ' + p.p + ' ' + p.k).toLowerCase().replace(/\s+/g, '');
      return `<button class="list-btn" data-i="${i}" data-t="${p.t}" data-s="${esc(hay)}"${p.t === 'block' ? '' : ' hidden'}><i class="tint ${FORM_TINT[p.t]}">${I(FORM_ICON[p.t])}</i><div><b>${esc(p.n || p.a)}</b>${sub ? '<span>' + esc(sub) + '</span>' : ''}</div><i class="chev">${I('chevron')}</i></button>`;
    };
    const n = (t) => all.filter((p) => p.t === t).length;
    const chip = (t, label) => `<button class="chip${t === 'block' ? ' on' : ''}" data-kind="${t}">${label} <em>${n(t)}</em></button>`;
    shell('Choose property', 'Search, or browse the list', true, `<main>
      <div class="picker-tools">
        <div class="search">${I('search')}<input type="text" id="search" placeholder="Address, postcode or key" autocomplete="off" aria-label="Find a property"></div>
        <input type="text" id="others" value="${esc(state.others)}" placeholder="Also present (optional)" aria-label="Also present">
        <div class="chips">${chip('block', 'Blocks')}${chip('hostel', 'Hostel rooms')}${chip('general', 'Flats and houses')}</div>
      </div>
      <div><div id="listHead"></div><div class="grid-list triple" id="propList">${all.map(row).join('')}</div></div>
      <div class="card" style="margin-top:14px"><label for="other">Not on the list?</label><input type="text" id="other" placeholder="Address">
      <button class="btn alt" id="useOther" style="margin-bottom:0">Start with this address</button></div></main>`);
    const rows = [...root.querySelectorAll('#propList .list-btn')];
    const head = document.getElementById('listHead');
    let kind = 'block';
    const filter = () => {
      const q = document.getElementById('search').value.toLowerCase().replace(/\s+/g, '');
      let shown = 0;
      rows.forEach((b) => {
        const show = q ? b.dataset.s.includes(q) : b.dataset.t === kind;
        b.hidden = !show;
        if (show) shown++;
      });
      root.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', !q && c.dataset.kind === kind));
      head.textContent = q ? (shown === 1 ? '1 match' : shown + ' matches') : { block: 'Blocks and communal areas', hostel: 'Hostel rooms', general: 'Flats and houses' }[kind];
    };
    document.getElementById('search').oninput = filter;
    root.querySelectorAll('.chip').forEach((c) => {
      c.onclick = () => {
        kind = c.dataset.kind;
        document.getElementById('search').value = '';
        filter();
        haptic();
      };
    });
    filter();
    const begin = (p) => { haptic(); go('chooseForm', { prop: p, others: document.getElementById('others').value.trim() }); };
    rows.forEach((b) => { b.onclick = () => begin(all[+b.dataset.i]); });
    on('useOther', () => {
      const v = document.getElementById('other').value.trim();
      if (!v) return toast('Please enter the address');
      begin({ k: '', a: v, p: '' });
    });
  }

  // ---------- choose form ----------
  function chooseForm() {
    const p = state.prop, others = state.others;
    const ids = window.FORM_ORDER.slice().sort((a, b) => (b === p.t) - (a === p.t)); // suggested form first
    const rows = ids.map((id) => {
      const f = window.FORMS[id], best = id === p.t;
      const n = allItems({ formId: id }).length;
      return `<button class="form-card${best ? ' suggested' : ''}" data-form="${id}"><i class="tint ${best ? 'green' : FORM_TINT[id]}">${I(FORM_ICON[id])}</i><div>${best ? '<em>Suggested</em>' : ''}<b>${esc(f.name)}</b><span>${esc(f.about)}</span><strong>${n} checks</strong></div><i class="chev">${I('chevron')}</i></button>`;
    }).join('');
    const meta = [p.p, p.k].filter(Boolean).join(' · ');
    shell('Which form?', 'Then the inspection starts', true, `<main>
      <div class="place"><i class="tint">${I('pin')}</i><div><b>${esc(p.a)}</b>${meta ? '<span>' + esc(meta) + '</span>' : ''}</div></div>
      <div class="form-grid">${rows}</div>
      <p class="tip">${I('clock')}<span>Your check-in time is recorded as soon as you pick a form.</span></p></main>`);
    root.querySelectorAll('[data-form]').forEach((b) => {
      b.onclick = () => {
        const now = new Date();
        const form = window.FORMS[b.dataset.form];
        draft = {
          id: String(now.getTime()),
          ref: 'INS-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + pad(now.getHours()) + pad(now.getMinutes()),
          formId: form.id, formVersion: form.version,
          property: p.a, propertyKey: p.k, postcode: p.p, officer: settings.officer, others,
          startedAt: now.toISOString(), answers: {}, extras: [], general: [], notes: '', signature: ''
        };
        carryForward(draft);
        saveDraft(true);
        haptic();
        go('inspect');
      };
    });
  }

  // ---------- earlier visits ----------
  // Finished inspections at the same property on this device, newest first
  let priorCache = {};
  function priorsOf(d) {
    if (priorCache.id !== d.id) {
      const same = (i) => (d.propertyKey || i.propertyKey ? i.propertyKey === d.propertyKey : i.property === d.property);
      priorCache = { id: d.id, list: finals().filter(same) };
    }
    return priorCache.list;
  }
  // Notes the issues from the last visit using this form. Issues on checks added on site come back as checks.
  function carryForward(d) {
    const same = priorsOf(d).filter((i) => i.formId === d.formId);
    if (!same.length) return;
    const items = {};
    issuesOf(same[0]).forEach((x) => {
      let streak = 1;
      for (const older of same.slice(1)) {
        if ((older.answers[x.item.id] || {}).status !== 'issue') break;
        streak++;
      }
      items[x.item.id] = { severity: x.a.severity, location: x.a.location || '', comment: x.a.comment || '', streak };
      if (x.item.extra) d.extras.push({ id: x.item.id, text: x.item.text, extra: true });
    });
    if (Object.keys(items).length) d.prev = { ref: same[0].ref, date: same[0].startedAt, items };
  }

  const METERS = ['Electricity', 'Gas', 'Water'];
  const meterNum = (s) => { const t = String(s == null ? '' : s).replace(/[\s,]/g, ''); return /^\d+(\.\d+)?$/.test(t) ? +t : null; };
  function meterHistory(d, type) {
    return priorsOf(d).map((i) => {
      const log = allItems(i).flatMap((x) => (x.item.meter && (i.answers[x.item.id] || {}).meterLog) || []);
      const m = log.find((r) => r.type === type);
      return m ? { value: m.value, date: i.startedAt } : null;
    }).filter(Boolean);
  }
  // Only a warning: a new meter or a real leak can both look like this, so it never stops the inspection
  function meterFlag(hist, value, at) {
    if (!hist.length || value == null) return '';
    const last = hist[0], oldest = hist[hist.length - 1];
    if (value < last.value) return 'Lower than the last reading';
    if (hist.length > 1) {
      const days = (a, b) => Math.max(1, (new Date(a) - new Date(b)) / 864e5);
      const usual = (last.value - oldest.value) / days(last.date, oldest.date);
      if (usual > 0 && (value - last.value) / days(at, last.date) > usual * 3) return 'Much higher use than usual';
    }
    return '';
  }
  function meterNote(type, raw) {
    const hist = meterHistory(draft, type), value = meterNum(raw);
    const last = hist.length ? 'Last: ' + hist[0].value + ' on ' + fmtDate(new Date(hist[0].date)) + '.' : 'No earlier reading on this device.';
    const flag = String(raw || '').trim() && value == null ? 'Numbers only' : meterFlag(hist, value, draft.startedAt);
    return esc(last) + (flag ? ' <b>' + esc(flag) + '. Please check it.</b>' : '');
  }
  // Keeps what the reading was compared with, so reports stay the same if older ones are deleted
  function snapshotMeters(d) {
    allItems(d).forEach(({ item }) => {
      const a = d.answers[item.id];
      if (!item.meter || !a) return;
      a.meterLog = a.status === 'na' ? [] : METERS.filter((t) => meterNum((a.readings || {})[t]) != null).map((type) => {
        const hist = meterHistory(d, type), value = meterNum(a.readings[type]);
        return { type, value, prev: hist.length ? hist[0].value : null, prevDate: hist.length ? hist[0].date : null, flag: meterFlag(hist, value, d.startedAt) };
      });
    });
  }
  // Checks that can safely be answered together: unanswered, nothing needing its own look or wording
  const restable = (s) => s.items.filter((it) => !(draft.answers[it.id] || {}).status && !it.comment && !it.noPhoto && !it.alert && !it.meter && !prevOf(draft, it.id));

  // ---------- inspect ----------
  const openComments = new Set(); // checks where "Add comment" has been tapped
  const thumbs = new Map(); // photo file -> base64, so re-rendering doesn't re-read every photo
  function photoHtml(file, del) {
    if (!thumbs.has(file)) thumbs.set(file, B.readBase64(file));
    return `<div class="photo"><img alt="Inspection photo" src="data:image/jpeg;base64,${thumbs.get(file) || ''}"><button aria-label="Remove photo" data-del="${esc(del)}">&times;</button></div>`;
  }
  function cardHtml(item) {
    const a = draft.answers[item.id] || {};
    const segIcon = { ok: 'check', issue: 'alert', na: 'minus' };
    const seg = (v, l) => `<button data-set="${item.id}" data-v="${v}" class="${a.status === v ? 'on-' + v : ''}" aria-pressed="${a.status === v}">${I(segIcon[v])}${l}</button>`;
    const flagged = state.flag === item.id && problems().some((p) => p.id === item.id) ? ' flagged' : '';
    let extra = '';
    if (a.status === 'issue') {
      const sev = ['Low', 'Medium', 'High'].map((s) => `<button data-sev="${item.id}" data-v="${s}" class="${a.severity === s ? 'on-sev' : ''}" aria-pressed="${a.severity === s}">${s}</button>`).join('');
      extra = `<label style="margin-top:14px">Where exactly?</label><input type="text" data-f="location" data-id="${item.id}" value="${esc(a.location)}" placeholder="e.g. 3rd floor ladies' toilet">
        <label>What is wrong?</label><textarea data-f="comment" data-id="${item.id}" placeholder="Describe the issue">${esc(a.comment)}</textarea>
        <label>Severity</label><div class="seg">${sev}</div>`;
    } else if (a.status) {
      // Kept out of the way on OK and N/A so the form stays short to scroll
      extra = item.comment || a.comment || openComments.has(item.id)
        ? `<label style="margin-top:12px">Comment${item.comment ? '' : ' (optional)'}</label><input type="text" data-f="comment" data-id="${item.id}" value="${esc(a.comment)}">`
        : `<button class="link" data-addc="${item.id}">+ Add comment</button>`;
    }
    if (item.meter && a.status && a.status !== 'na') {
      extra = '<div class="meters">' + METERS.map((t) => `<div class="meter"><label for="mr-${t}">${t}</label><input type="text" inputmode="decimal" id="mr-${t}" data-read="${t}" data-id="${item.id}" value="${esc((a.readings || {})[t])}"><small id="mw-${t}">${meterNote(t, (a.readings || {})[t])}</small></div>`).join('') + '</div>' + extra;
    }
    const prev = prevOf(draft, item.id);
    const prevNote = prev ? `<p class="last-visit">${I('history')}<span><b>Last visit, ${fmtDate(new Date(draft.prev.date))}: ${esc(prev.severity)}.</b> ${esc(prev.location ? prev.location + ': ' : '')}${esc(prev.comment)}${prev.streak > 1 ? ` <b>Reported ${prev.streak} visits running.</b>` : ''} Choose OK if it has been fixed.</span></p>` : '';
    const hasPhotos = (a.photos || []).length > 0;
    const photos = (a.photos || []).map((f) => photoHtml(f, item.id + '|' + f)).join('');
    const camera = !item.noPhoto && (a.status === 'issue' || hasPhotos || (item.extra && a.status))
      ? `<div class="photos">${photos}</div><button class="btn small with-icon" data-photo="${item.id}">${I('camera')}Take photo</button>` : '';
    const title = item.extra && !prev
      ? `<div class="extra-head"><label for="xt-${item.id}">What are you checking?</label><button class="link" data-xdel="${item.id}">Remove</button></div><input type="text" class="extra-title" id="xt-${item.id}" data-xtext="${item.id}" value="${esc(item.text)}" placeholder="e.g. Side gate latch">`
      : `<h3>${esc(item.text)}</h3>`;
    return `<div class="card check${a.status ? ' is-' + a.status : ''}${hasPhotos ? ' has-photos' : ''}${prev ? ' has-prev' : ''}${item.meter && a.status && a.status !== 'na' ? ' has-meters' : ''}${flagged}" id="card-${item.id}">${title}${item.hint ? '<p class="hint">' + esc(item.hint) + '</p>' : ''}${prevNote}
      <div class="seg">${seg('ok', 'OK')}${seg('issue', 'Issue')}${seg('na', 'N/A')}</div>${extra}${camera}</div>`;
  }
  function navHtml() {
    const secs = formOf(draft).sections;
    const answered = (s) => s.items.filter((it) => (draft.answers[it.id] || {}).status).length;
    const chips = secs.length > 1 ? secs.map((s, i) => `<button class="chip${answered(s) === s.items.length ? ' complete' : ''}" data-jump="sec-${i}">${esc(s.name)} <em>${answered(s)}/${s.items.length}</em></button>`).join('') + '<button class="chip" data-jump="sec-gen">Anything else</button>' : '';
    const dot = { ok: 'check', issue: 'alert', na: 'minus' };
    const railItem = (it) => {
      const st = (draft.answers[it.id] || {}).status;
      return `<button data-jump="card-${it.id}"><i class="dot ${st || ''}">${st ? I(dot[st]) : ''}</i>${esc(it.text || 'New check')}</button>`;
    };
    const rail = secs.map((s) => `<h4>${esc(s.name)}</h4>` + s.items.map(railItem).join('')).join('')
      + `<h4>Anything else</h4>${(draft.extras || []).map(railItem).join('')}<button data-jump="sec-gen"><i class="dot">${draft.general.length || ''}</i>Photos and notes</button>`;
    return { chips, rail };
  }
  function updateProgress() {
    const c = counts(draft), total = allItems(draft).length, done_ = total - c.blank, pct = Math.round(done_ / total * 100);
    const sub = document.getElementById('barSub');
    if (sub) sub.textContent = 'Checked in ' + fmtTime(new Date(draft.startedAt)) + ' · ' + done_ + ' of ' + total + ' done';
    const fg = root.querySelector('header .ring .fg');
    if (fg) fg.style.strokeDashoffset = 100 - pct;
    const lbl = root.querySelector('header .ring b');
    if (lbl) lbl.textContent = pct + '%';
    const nav = navHtml();
    const chips = document.getElementById('secNav');
    if (chips) chips.innerHTML = '<div class="chips">' + nav.chips + '</div>';
    const rail = document.getElementById('rail');
    if (rail) { const top = rail.scrollTop; rail.innerHTML = nav.rail; rail.scrollTop = top; }
    formOf(draft).sections.forEach((s, i) => {
      const n = s.items.filter((it) => (draft.answers[it.id] || {}).status).length;
      const el = document.getElementById('count-' + i);
      if (el) { el.textContent = n + ' of ' + s.items.length; el.classList.toggle('done', n === s.items.length); }
      const rest = root.querySelector(`[data-rest="${i}"]`);
      if (rest) rest.hidden = !restable(s).length;
    });
  }
  // Replaces one card only, so the rest of the page doesn't flicker or lose its place
  function refreshCard(id) {
    const entry = allItems(draft).find((x) => x.item.id === id);
    const el = document.getElementById('card-' + id);
    if (!entry || !el) return;
    el.outerHTML = cardHtml(entry.item);
    wire(document.getElementById('card-' + id));
    updateProgress();
  }
  function scrollToCard(id) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: id.startsWith('card-') ? 'center' : 'start' });
  }
  function wire(scope) {
    scope.querySelectorAll('[data-set]').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.set;
        const a = draft.answers[id] || (draft.answers[id] = {});
        const first = !a.status;
        a.status = b.dataset.v;
        delete a.bulk; // answered on its own now
        if (a.status !== 'issue') { delete a.severity; delete a.location; }
        saveDraft(true);
        haptic();
        refreshCard(id);
        // Answering glides to the next unanswered check; an Issue stays put so it can be filled in
        if (first && a.status !== 'issue') {
          const items = allItems(draft).map((x) => x.item);
          const from = items.findIndex((it) => it.id === id);
          const next = items.slice(from + 1).find((it) => !(draft.answers[it.id] || {}).status);
          if (next) setTimeout(() => scrollToCard('card-' + next.id), 120);
        }
      };
    });
    scope.querySelectorAll('[data-sev]').forEach((b) => {
      b.onclick = () => {
        draft.answers[b.dataset.sev].severity = b.dataset.v;
        saveDraft(true);
        haptic();
        refreshCard(b.dataset.sev);
      };
    });
    scope.querySelectorAll('[data-addc]').forEach((b) => {
      b.onclick = () => {
        openComments.add(b.dataset.addc);
        refreshCard(b.dataset.addc);
        const box = root.querySelector(`[data-f="comment"][data-id="${b.dataset.addc}"]`);
        if (box) box.focus();
      };
    });
    scope.querySelectorAll('[data-f]').forEach((el) => {
      el.oninput = () => { draft.answers[el.dataset.id][el.dataset.f] = el.value; saveDraft(); };
    });
    scope.querySelectorAll('[data-read]').forEach((el) => {
      el.oninput = () => {
        const a = draft.answers[el.dataset.id];
        (a.readings || (a.readings = {}))[el.dataset.read] = el.value;
        document.getElementById('mw-' + el.dataset.read).innerHTML = meterNote(el.dataset.read, el.value);
        saveDraft();
      };
    });
    scope.querySelectorAll('[data-xtext]').forEach((el) => {
      const item = draft.extras.find((x) => x.id === el.dataset.xtext);
      el.oninput = () => { item.text = el.value; saveDraft(); };
      el.onchange = updateProgress; // the side list on tablets shows this wording
    });
    scope.querySelectorAll('[data-xdel]').forEach((b) => {
      b.onclick = () => confirmBox('Remove this check?', 'Its answer and photos will be deleted from this inspection.', 'Remove', () => {
        const id = b.dataset.xdel;
        ((draft.answers[id] || {}).photos || []).forEach((f) => B.remove(f));
        delete draft.answers[id];
        draft.extras = draft.extras.filter((x) => x.id !== id);
        saveDraft(true);
        renderKeep();
      }, true);
    });
    scope.querySelectorAll('[data-cap]').forEach((el) => {
      el.oninput = () => { draft.general[+el.dataset.cap].caption = el.value; saveDraft(); };
    });
    scope.querySelectorAll('[data-photo]').forEach((b) => {
      b.onclick = () => { saveDraft(true); haptic(); B.takePhoto(b.dataset.photo); };
    });
    scope.querySelectorAll('[data-del]').forEach((b) => {
      b.onclick = () => confirmBox('Remove this photo?', 'It will be deleted from this inspection.', 'Remove', () => {
        const [key, val] = b.dataset.del.split('|');
        if (key === 'general') {
          const [g] = draft.general.splice(+val, 1);
          if (g) B.remove(g.file);
          saveDraft(true);
          renderKeep();
        } else {
          const a = draft.answers[key];
          a.photos = (a.photos || []).filter((f) => f !== val);
          B.remove(val);
          saveDraft(true);
          refreshCard(key);
        }
      }, true);
    });
  }
  function inspect() {
    if (!draft) return go('home');
    const c = counts(draft), total = allItems(draft).length, done_ = total - c.blank;
    const secIcon = { External: 'tree', Internal: 'door', Hostel: 'bed', Property: 'home' };
    const sections = formOf(draft).sections.map((s, i) => {
      const n = s.items.filter((it) => (draft.answers[it.id] || {}).status).length;
      return `<div class="sec" id="sec-${i}"><i class="tint">${I(secIcon[s.name] || 'clip')}</i><h2>${esc(s.name)}</h2><span id="count-${i}" class="${n === s.items.length ? 'done' : ''}">${n} of ${s.items.length}</span></div><div class="cards">${s.items.map(cardHtml).join('')}</div>
        <button class="btn small alt with-icon rest-btn" data-rest="${i}"${restable(s).length ? '' : ' hidden'}>${I('check')}Mark the rest as OK</button>`;
    }).join('');
    const carried = followUps(draft);
    const prevBox = carried.length ? `<div class="notice prev-box" id="prevBox">${I('history')}<div><b>${carried.length} issue${carried.length > 1 ? 's' : ''} from the last visit, ${fmtDate(new Date(draft.prev.date))}</b><ul>${carried.map((x) => `<li><button class="link" data-jump="card-${x.item.id}">${esc(x.item.text)}</button></li>`).join('')}</ul></div></div>` : '';
    const general = draft.general.map((g, i) => `<div class="gen">${photoHtml(g.file, 'general|' + i)}<div><label>Caption</label><input type="text" data-cap="${i}" value="${esc(g.caption)}" placeholder="e.g. Overview"></div></div>`).join('');
    const nav = navHtml();
    shell(draft.property, 'Checked in ' + fmtTime(new Date(draft.startedAt)) + ' · ' + done_ + ' of ' + total + ' done', true,
      `${nav.chips ? `<nav class="sec-nav" id="secNav"><div class="chips">${nav.chips}</div></nav>` : ''}
      <div class="has-footer inspect-layout"><aside class="rail" id="rail">${nav.rail}</aside><main>${prevBox}${sections}
      <div class="sec" id="sec-gen"><i class="tint">${I('plus')}</i><h2>Anything else</h2><span>Optional</span></div>
      <div class="more">
        ${(draft.extras || []).length ? `<div class="cards">${draft.extras.map(cardHtml).join('')}</div>` : ''}
        <div class="card"><h3>Extra checks</h3><p class="muted" style="margin-bottom:12px">Something the form doesn't cover? Add it as a check, with its own answer and photos.</p><button class="btn small alt with-icon" id="addExtra" style="margin-top:0">${I('plus')}Add a check</button></div>
        <div class="card"><h3>General photos</h3><p class="muted" style="margin-bottom:12px">Anything else worth showing, such as an overview of the block.</p>${general}<button class="btn small with-icon" data-photo="general" style="margin-top:0">${I('camera')}Take photo</button></div>
        <div class="card"><label for="moreNotes">Notes</label><textarea id="moreNotes" placeholder="Resident feedback, follow-ups, anything else">${esc(draft.notes)}</textarea></div>
      </div></main></div>
      <div class="footer-bar"><button class="btn primary" id="toFinish">Review and finish</button></div>`,
      ring(Math.round(done_ / total * 100), 46));
    wire(root);
    document.getElementById('moreNotes').oninput = (e) => { draft.notes = e.target.value; saveDraft(); };
    on('addExtra', () => {
      const item = { id: 'x_' + Date.now(), text: '', extra: true };
      (draft.extras || (draft.extras = [])).push(item);
      saveDraft(true);
      haptic();
      renderKeep();
      document.getElementById('xt-' + item.id).focus();
      scrollToCard('card-' + item.id);
    });
    root.querySelectorAll('[data-rest]').forEach((b) => {
      b.onclick = () => {
        const s = formOf(draft).sections[+b.dataset.rest];
        const list = restable(s);
        confirmBox('Mark ' + list.length + ' check' + (list.length > 1 ? 's' : '') + ' as OK?', 'Only do this if you have checked them. The report will show they were marked together. Damp, tenant ID, meter readings, last visit\'s issues and checks needing a comment still need answering one by one.', 'Mark as OK', () => {
          list.forEach((it) => { const a = draft.answers[it.id] || (draft.answers[it.id] = {}); a.status = 'ok'; a.bulk = true; });
          saveDraft(true);
          haptic();
          renderKeep();
          toast(list.length + ' marked as OK');
        });
      };
    });
    [document.getElementById('secNav'), document.getElementById('rail'), document.getElementById('prevBox')].forEach((box) => {
      if (box) box.onclick = (e) => { const b = e.target.closest('[data-jump]'); if (b) { haptic(); scrollToCard(b.dataset.jump); } };
    });
    on('toFinish', () => {
      saveDraft(true);
      const p = problems();
      if (p.length) {
        const old = state.flag;
        state.flag = p[0].id;
        if (old && old !== p[0].id) refreshCard(old);
        refreshCard(p[0].id);
        scrollToCard('card-' + p[0].id);
        haptic();
        toast(p.length + ' check' + (p.length > 1 ? 's' : '') + ' still to complete: ' + p[0].why);
        return;
      }
      haptic();
      go('finish');
    });
  }
  function problems() {
    const out = [];
    allItems(draft).forEach(({ item }) => {
      const a = draft.answers[item.id] || {};
      if (item.extra && !item.text.trim()) out.push({ id: item.id, why: 'say what you are checking, or remove it' });
      else if (!a.status) out.push({ id: item.id, why: 'choose OK, Issue or N/A' });
      else if (item.meter && a.status !== 'na' && Object.values(a.readings || {}).some((v) => String(v).trim() && meterNum(v) == null)) out.push({ id: item.id, why: 'meter readings must be numbers' });
      else if (item.meter && a.status === 'ok' && !Object.values(a.readings || {}).some((v) => meterNum(v) != null)) out.push({ id: item.id, why: 'enter a meter reading, or choose N/A' });
      else if (a.status === 'issue') {
        if (!(a.comment || '').trim()) out.push({ id: item.id, why: 'say what is wrong' });
        else if (!a.severity) out.push({ id: item.id, why: 'choose a severity' });
        else if (!item.noPhoto && !(a.photos || []).length) out.push({ id: item.id, why: 'take a photo of the issue' });
      }
    });
    return out;
  }

  // ---------- finish ----------
  function finish() {
    const c = counts(draft);
    const urgent = issuesOf(draft).filter((x) => x.a.severity === 'High' || x.item.alert);
    shell('Review and finish', draft.property, true, `<div class="has-footer"><main><div class="finish-layout">
      <div>${resultCard(c)}
      ${followUpText(draft) ? `<p class="tip" style="margin-top:0">${I('history')}<span>${esc(followUpText(draft))}.</span></p>` : ''}
      ${urgent.length ? `<div class="notice">${I('alert')}<div><b>Tell the office today:</b><ul>${urgent.map((x) => '<li>' + esc(x.item.text) + (x.a.location ? ' (' + esc(x.a.location) + ')' : '') + '</li>').join('')}</ul></div></div>` : ''}
      <div class="card"><label for="notes">Extra notes (optional)</label><textarea id="notes" placeholder="Resident feedback, follow-ups, anything else">${esc(draft.notes)}</textarea></div></div>
      <div><div class="card"><label>Your signature</label><canvas class="sig" id="sig" width="1000" height="366" aria-label="Signature pad"></canvas>
      <button class="btn small alt" id="clearSig">Clear</button></div>
      <p class="tip">${I('clock')}<span>Finishing records the check-out time and locks the report.</span></p></div>
      </div></main></div>
      <div class="footer-bar"><button class="btn primary" id="complete">Finish and create report</button></div>`);
    document.getElementById('notes').oninput = (e) => { draft.notes = e.target.value; saveDraft(); };

    // Fixed drawing size with a matching screen shape, so rotating the device can't distort the signature
    const cv = document.getElementById('sig');
    const ctx = cv.getContext('2d');
    const blank = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); };
    blank();
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#102040';
    let drawing = false, signed = false;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.onpointerdown = (e) => { drawing = true; cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); };
    cv.onpointermove = (e) => { if (!drawing) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); signed = true; };
    cv.onpointerup = cv.onpointercancel = () => { drawing = false; };
    on('clearSig', () => { blank(); signed = false; });

    on('complete', async () => {
      if (!signed) { haptic(); return toast('Please sign before finishing'); }
      draft.signature = cv.toDataURL('image/png');
      draft.finishedAt = new Date().toISOString();
      snapshotMeters(draft);
      saveDraft(true);
      busy('Creating the report...');
      await paint();
      try {
        const insp = draft;
        const b64 = await window.buildReport(insp, reportHelpers);
        insp.pdf = 'reports/' + insp.id + '.pdf';
        if (!writeBase64Chunks(insp.pdf, b64)) throw new Error('save failed');
        // Written last, so a failure above leaves the draft safe to try again.
        if (!writeJson('inspections/' + insp.id + '.json', insp)) throw new Error('save failed');
        B.remove(DRAFT);
        draft = null;
        modalEl.innerHTML = '';
        go('done', { id: insp.id });
      } catch (e) {
        delete draft.finishedAt;
        draft.signature = '';
        saveDraft(true);
        modalEl.innerHTML = '';
        confirmBox('The report could not be created', 'Your answers and photos are safe. Please try again. (' + e.message + ')', 'OK', () => {});
      }
    });
  }

  const reportName = (i) => i.property.replace(/[\\/:*?"<>|]/g, '-') + ' ' + fmtDate(new Date(i.finishedAt)) + ' Inspection ' + fmtTime(new Date(i.startedAt)).replace(':', '') + '.pdf';
  // Details only: the full wording of each issue stays in the attached report.
  function emailBody(i) {
    const c = counts(i);
    const urgent = issuesOf(i).filter((x) => x.a.severity === 'High' || x.item.alert);
    const lines = [
      'Hi,', '',
      'Please find attached the ' + formOf(i).name.toLowerCase() + ' report for ' + i.property + (i.postcode ? ', ' + i.postcode : '') + '.', '',
      'Date: ' + fmtDate(new Date(i.startedAt)),
      'Inspected by: ' + i.officer,
      'Result: ' + c.ok + ' OK, ' + c.issue + (c.issue === 1 ? ' issue, ' : ' issues, ') + c.na + ' N/A',
      'Reference: ' + i.ref
    ];
    if (followUpText(i)) lines.push(followUpText(i));
    if (urgent.length) lines.push('', 'Urgent:', ...urgent.map((x) => '- ' + x.item.text + (x.a.location ? ' (' + x.a.location + ')' : '')));
    lines.push('', 'Thanks,', i.officer);
    return lines.join('\n');
  }
  function share(i) {
    haptic();
    const subject = 'Inspection report: ' + i.property + ' ' + fmtDate(new Date(i.startedAt)) + ' (' + i.ref + ')';
    B.emailFile(i.pdf, reportName(i), 'application/pdf', REPORT_TO, REPORT_CC, subject, emailBody(i));
    if (!i.shared) {
      i.shared = true;
      writeJson('inspections/' + i.id + '.json', i);
    }
  }

  function done() {
    const i = readJson('inspections/' + state.id + '.json');
    const c = counts(i);
    const urgent = issuesOf(i).filter((x) => x.a.severity === 'High' || x.item.alert);
    shell('Report ready', i.property, false, `<main><div class="done-wrap">
      <div class="success"><svg class="tick" viewBox="0 0 100 100" aria-hidden="true"><circle class="halo" cx="50" cy="50" r="50"/><circle cx="50" cy="50" r="38"/><path d="M33 52l12 12 23-26"/></svg>
      <h3>Inspection complete</h3><p>Checked in ${fmtTime(new Date(i.startedAt))}, out ${fmtTime(new Date(i.finishedAt))}. ${minutes(i)} minutes on site.</p></div>
      ${resultCard(c, photoList(i).length)}
      ${urgent.length ? `<div class="notice">${I('alert')}<div><b>Tell the office today</b> about the urgent issue${urgent.length > 1 ? 's' : ''} in this report.</div></div>` : ''}
      <button class="btn primary big with-icon" id="share">${I('send')}Send report</button><button class="btn alt with-icon" id="viewPdf">${I('clip')}View report</button><button class="btn alt" id="home">Back to home</button>
      <p class="tip">${I('clip')}<span>Choose your email app: the addresses and message are filled in, ready to check and send. The report also stays under Past reports.</span></p></div></main>`);
    on('share', () => { share(i); toast('Choose your email app'); });
    on('home', () => go('home'));
    on('viewPdf', () => go('viewer', { id: i.id, from: 'done' }));
    if (state.again) return; // back from viewing the report: no second celebration
    haptic();
    // Celebrate a clean inspection only: confetti would be wrong on a report with problems in it
    if (!c.issue) setTimeout(confetti, 350);
  }

  // ---------- report viewer ----------
  // Shows the actual PDF, a page at a time so the screen stays responsive on long reports
  function viewer() {
    const i = readJson('inspections/' + state.id + '.json');
    if (!i) return go('history');
    const n = B.pdfPageCount(i.pdf);
    const zooms = [100, 150, 200];
    shell(i.property, 'Report, ' + n + ' page' + (n === 1 ? '' : 's'), true, `<main class="viewer-main">
      ${n ? `<div class="chips zoom">${zooms.map((z) => `<button class="chip${z === 100 ? ' on' : ''}" data-zoom="${z}">${z}%</button>`).join('')}</div>
      <div class="pages" id="pages">${Array.from({ length: n }, (_, k) => `<div class="pdf-page" id="pg-${k}"><div class="spinner"></div></div>`).join('')}</div>`
      : `<div class="empty"><i class="tint red">${I('alert')}</i><b>The report could not be opened</b><span>Try sending it instead. If that fails too, the PDF is missing from this device.</span></div>`}</main>`);
    root.querySelectorAll('[data-zoom]').forEach((b) => {
      b.onclick = () => {
        root.querySelectorAll('[data-zoom]').forEach((x) => x.classList.toggle('on', x === b));
        document.getElementById('pages').style.setProperty('--zoom', b.dataset.zoom + '%');
        haptic();
      };
    });
    const pages = document.getElementById('pages');
    (async () => {
      for (let k = 0; k < n; k++) {
        await paint();
        if (document.getElementById('pages') !== pages) return; // left the screen
        const b64 = B.pdfPage(i.pdf, k, 1400);
        document.getElementById('pg-' + k).innerHTML = b64
          ? `<img alt="Page ${k + 1} of ${n}" src="data:image/jpeg;base64,${b64}">`
          : `<p class="muted" style="padding:24px">Page ${k + 1} could not be shown.</p>`;
      }
    })();
  }

  // ---------- history ----------
  function history() {
    const list = finals();
    const rows = list.map((i) => {
      const c = counts(i);
      const hay = [i.property, i.postcode, i.propertyKey, i.ref, i.officer, formOf(i).name, fmtDate(new Date(i.finishedAt))].join(' ').toLowerCase().replace(/\s+/g, '');
      return `<button class="list-btn" data-r="${esc(i.id)}" data-s="${esc(hay)}" data-issue="${c.issue ? 1 : 0}" data-sent="${i.shared ? 1 : 0}"><i class="tint ${c.issue ? 'red' : 'green'}">${I(c.issue ? 'alert' : 'check')}</i><div><b>${esc(i.property)}</b><span>${esc(formOf(i).name)} · ${fmtDate(new Date(i.finishedAt))} at ${fmtTime(new Date(i.startedAt))}${i.shared ? ' · Share opened' : ' · Not sent yet'}</span></div><i class="badge ${c.issue ? 'bad' : ''}">${c.issue ? c.issue + ' issue' + (c.issue > 1 ? 's' : '') : 'All OK'}</i></button>`;
    }).join('');
    const chip = (show, label) => `<button class="chip${show === 'all' ? ' on' : ''}" data-show="${show}">${label}</button>`;
    const tools = list.length ? `<div class="history-tools"><div class="search">${I('search')}<input type="text" id="search" placeholder="Address, date, reference or name" autocomplete="off" aria-label="Find a report"></div>
      <div class="chips">${chip('all', 'All')}${chip('issues', 'With issues')}${chip('unsent', 'Not sent yet')}</div></div>` : '';
    shell('Past reports', list.length + ' on this device', true, `<main>${tools}<div class="grid-list">${rows || `<div class="empty"><i class="tint">${I('history')}</i><b>No reports yet</b><span>Reports you finish on this device are kept here.</span></div>`}</div>
      <div class="empty" id="noMatch" hidden><b>No reports match</b><span>Try a different search or filter.</span></div></main>`);
    root.querySelectorAll('[data-r]').forEach((b) => { b.onclick = () => go('report', { id: b.dataset.r }); });
    if (!list.length) return;
    let show = 'all';
    const filter = () => {
      const q = document.getElementById('search').value.toLowerCase().replace(/\s+/g, '');
      let shown = 0;
      root.querySelectorAll('[data-r]').forEach((b) => {
        const ok = b.dataset.s.includes(q) && (show === 'all' || (show === 'issues' && b.dataset.issue === '1') || (show === 'unsent' && b.dataset.sent === '0'));
        b.hidden = !ok;
        if (ok) shown++;
      });
      document.getElementById('noMatch').hidden = shown > 0;
      document.getElementById('barSub').textContent = shown === list.length ? list.length + ' on this device' : shown + ' of ' + list.length + ' shown';
    };
    document.getElementById('search').oninput = filter;
    root.querySelectorAll('[data-show]').forEach((c) => {
      c.onclick = () => {
        show = c.dataset.show;
        root.querySelectorAll('[data-show]').forEach((x) => x.classList.toggle('on', x === c));
        haptic();
        filter();
      };
    });
  }
  function report() {
    const i = readJson('inspections/' + state.id + '.json');
    if (!i) return go('history');
    const issues = issuesOf(i).map((x) => `<li><b>${esc(x.a.severity)}:</b> ${esc(x.item.text)}${x.a.location ? ' (' + esc(x.a.location) + ')' : ''}. ${esc(x.a.comment)}</li>`).join('');
    shell(i.property, formOf(i).name + ' · ' + fmtDate(new Date(i.finishedAt)), true, `<main><div class="scroll-narrow">
      ${resultCard(counts(i))}
      <div class="card" style="margin-bottom:12px"><p>Inspected by <b>${esc(i.officer)}</b>${i.others ? ' with ' + esc(i.others) : ''}.</p><p class="muted">In ${fmtTime(new Date(i.startedAt))}, out ${fmtTime(new Date(i.finishedAt))} (${minutes(i)} min). Reference ${esc(i.ref)}.</p>
      ${issues ? '<ul class="issue-list">' + issues + '</ul>' : '<p style="margin-top:8px">No issues found.</p>'}</div>
      <button class="btn alt big with-icon" id="viewPdf">${I('clip')}View report</button>
      <button class="btn primary big with-icon" id="share">${I('send')}${i.shared ? 'Send report again' : 'Send report'}</button>
      <button class="btn danger" id="del">Delete from this device</button></div></main>`);
    on('share', () => { share(i); });
    on('viewPdf', () => go('viewer', { id: i.id, from: 'report' }));
    on('del', () => confirmBox('Delete this report?', 'The report and its photos will be removed from this device. Only do this if it has reached the office. This cannot be undone.', 'Delete', () => {
      deletePhotos(i);
      B.remove(i.pdf);
      B.remove('inspections/' + i.id + '.json');
      go('history');
    }, true));
  }

  // ---------- export ----------
  function exportScreen() {
    const all = finals();
    const within = (days) => all.filter((i) => !days || new Date(i.finishedAt).getTime() >= Date.now() - days * 864e5).length;
    const option = (d, icon, tint, label) => { const n = within(d); return `<button class="option" data-d="${d}"><i class="tint ${tint}">${I(icon)}</i><div><b>${label}</b><span>${n} inspection${n === 1 ? '' : 's'}</span></div><i class="chev">${I('chevron')}</i></button>`; };
    shell('Weekly log for Excel', 'Visits and issues from this device', true, `<main><div class="scroll-narrow">
      <p class="tip" style="margin-top:0">${I('sheet')}<span>Creates an Excel file with Visits, Issues and Meters sheets, ready to send.</span></p>
      ${option(7, 'clock', 'teal', 'Last 7 days')}${option(31, 'history', '', 'Last 31 days')}${option(0, 'clip', 'violet', 'Everything on this device')}</div></main>`);
    root.querySelectorAll('[data-d]').forEach((b) => {
      b.onclick = () => {
        const days = +b.dataset.d;
        const from = days ? Date.now() - days * 864e5 : 0;
        const list = finals().filter((i) => new Date(i.finishedAt).getTime() >= from).reverse();
        if (!list.length) return toast('No inspections in that period');
        const visits = list.map((i) => {
          const c = counts(i), s = new Date(i.startedAt), f = new Date(i.finishedAt);
          return [i.ref, fmtDate(s), formOf(i).name, i.propertyKey || '', i.property, i.postcode || '', i.officer, i.others || '', fmtTime(s), fmtTime(f), minutes(i), c.ok, c.issue, c.na, issuesOf(i).filter((x) => x.a.severity === 'High').length, reportName(i),
            followUps(i).filter((x) => x.now === 'fixed').length, allItems(i).filter((x) => (i.answers[x.item.id] || {}).bulk).length];
        });
        const issues = list.flatMap((i) => issuesOf(i).map((x) => [i.ref, fmtDate(new Date(i.startedAt)), formOf(i).name, i.propertyKey || '', i.property, x.section, x.item.text, x.a.location || '', x.a.severity || '', x.a.comment || '', (x.a.photos || []).length, i.officer, prevOf(i, x.item.id) ? prevOf(i, x.item.id).streak + 1 : 1]));
        const meters = list.flatMap((i) => allItems(i).flatMap((x) => (x.item.meter && (i.answers[x.item.id] || {}).meterLog) || []).map((m) => [i.ref, fmtDate(new Date(i.startedAt)), i.propertyKey || '', i.property, m.type, m.value, m.prev == null ? '' : m.prev, m.prevDate ? fmtDate(new Date(m.prevDate)) : '', m.prev == null ? '' : Math.round((m.value - m.prev) * 1000) / 1000, m.flag, i.officer]));
        const b64 = window.buildXlsx([
          { name: 'Visits', head: ['Reference', 'Date', 'Form', 'Property Key', 'Property', 'Postcode', 'Inspected by', 'Also present', 'Check in', 'Check out', 'Minutes', 'OK', 'Issues', 'N/A', 'High severity', 'Report file', 'Fixed since last visit', 'Marked together'], widths: [17, 11, 15, 12, 40, 10, 18, 18, 9, 9, 8, 6, 7, 6, 8, 44, 10, 10], rows: visits },
          { name: 'Issues', head: ['Reference', 'Date', 'Form', 'Property Key', 'Property', 'Area', 'Check', 'Where', 'Severity', 'What is wrong', 'Photos', 'Inspected by', 'Visits running'], widths: [17, 11, 15, 12, 40, 9, 34, 24, 9, 48, 7, 18, 8], rows: issues },
          { name: 'Meters', head: ['Reference', 'Date', 'Property Key', 'Property', 'Meter', 'Reading', 'Last reading', 'Last read on', 'Change', 'Check', 'Inspected by'], widths: [17, 11, 12, 40, 11, 10, 10, 11, 9, 26, 18], rows: meters }
        ]);
        const first = fmtDate(new Date(list[0].finishedAt)), last = fmtDate(new Date(list[list.length - 1].finishedAt));
        const path = 'exports/log.xlsx';
        haptic();
        if (writeBase64Chunks(path, b64)) B.shareFile(path, 'Inspection log ' + settings.officer + ' ' + first + ' to ' + last + '.xlsx', XLSX_MIME);
      };
    });
  }

  // ---------- settings and guide ----------
  function settingsScreen() {
    const props = settings.extra.map((p, i) => `<div class="list-btn"><i class="tint">${I('pin')}</i><div><b>${esc(p)}</b></div><button class="btn small danger" data-rm="${i}" style="margin:0">Remove</button></div>`).join('');
    const initials = settings.officer.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
    shell('Settings', '', true, `<main><div class="scroll-narrow">
      <div class="card" style="margin-bottom:12px"><div class="profile"><i class="avatar">${esc(initials)}</i><div><b>${esc(settings.officer)}</b><p class="muted">Name shown on reports</p></div></div>
      <label for="name">Change name</label><input type="text" id="name" value="${esc(settings.officer)}"></div>
      <div class="section-head"><h2>Extra addresses</h2></div>
      <p class="muted" style="margin:0 2px 10px">The app has ${window.PROPERTIES.length} properties from Pyramid. Add any others here.</p>
      <div class="grid-list" style="grid-template-columns:1fr;margin-bottom:10px">${props}</div>
      <div class="card"><label for="add">Add an address</label><input type="text" id="add"><button class="btn alt" id="addBtn" style="margin-bottom:0">Add</button></div>
      <p class="muted" style="text-align:center;margin-top:18px">Version ${esc(B.version())}. Everything stays on this device until you send it.</p></div></main>`);
    document.getElementById('name').onchange = (e) => {
      const v = e.target.value.trim();
      if (!v) { e.target.value = settings.officer; return toast('A name is needed for reports'); }
      settings.officer = v;
      saveSettings();
      toast('Name saved');
    };
    on('addBtn', () => {
      const v = document.getElementById('add').value.trim();
      if (!v) return;
      settings.extra.push(v);
      saveSettings();
      render();
    });
    root.querySelectorAll('[data-rm]').forEach((b) => {
      b.onclick = () => { settings.extra.splice(+b.dataset.rm, 1); saveSettings(); render(); };
    });
  }
  function guide() {
    const body = window.GUIDE.map(([h, rows], n) => `<div class="card guide-card"><h3><i>${n + 1}</i>${esc(h)}</h3><ul>${rows.map((r) => '<li>' + esc(r) + '</li>').join('')}</ul></div>`).join('');
    shell('Inspection guidance', 'From the warden block inspection', true, `<main><div class="guide-grid">${body}</div></main>`);
  }

  // ---------- launch ----------
  render();
  window.onNative();
  const splash = document.getElementById('splash');
  if (splash) setTimeout(() => splash.remove(), 1100);
})();
