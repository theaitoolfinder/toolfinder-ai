/* Admin -> AI Office
 * A 3D office whose staff mirror REAL activity. Employees wired to an automation show that
 * automation's true state (GitHub Actions, the daily health report, the private subscriber
 * service). Everyone else is shown "on call": a role guide with nothing running. No made-up work.
 * Read-only: this file never starts, changes or publishes anything.
 */
(function () {
  'use strict';
  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
  const WORKER = 'https://admin-auth.info-myaitoolbox.workers.dev';
  const CACHE = 'myai_office_cache_v1';
  const TTL = 10 * 60 * 1000;

  /* dept, name, what they do, source of truth */
  const STAFF = [
    { id: 'writer', dept: 'Content', name: 'Content Creator', does: 'Writes the daily article', wf: 'generate-articles.yml', next: { h: [0], m: 0 } },
    { id: 'tutor', dept: 'Content', name: 'Technical Writer', does: 'Builds new tutorials', wf: 'generate-tutorial.yml' },
    { id: 'eval', dept: 'Content', name: 'Tool Evaluator', does: 'Builds and refreshes tool pages', wf: 'generate-tool-pages.yml', next: { h: [1], m: 30 } },
    { id: 'scout', dept: 'Content', name: 'Trend Researcher', does: 'Finds new AI tools to list', wf: 'discover-tools.yml', next: { h: [6], m: 0, days: [3, 6] } },
    { id: 'seo', dept: 'Growth', name: 'SEO Specialist', does: 'Keeps the RSS feed fresh', wf: 'update-feed.yml', next: { h: [0], m: 0 } },
    { id: 'growth', dept: 'Growth', name: 'Growth Hacker', does: 'Applies affiliate links', wf: 'sync-affiliate-links.yml', trigger: 'Starts when the affiliate list changes' },
    { id: 'data', dept: 'Growth', name: 'Analytics Reporter', does: 'Builds the daily audience and growth report', wf: 'sync-audience.yml', next: { h: [2], m: 15 } },
    { id: 'mail', dept: 'Growth', name: 'Email Strategist', does: 'Newsletter plan. No email sender yet' },
    { id: 'reddit', dept: 'Growth', name: 'Community Builder', does: 'Honest community posts, drafted for your approval' },
    { id: 'dev', dept: 'Tech', name: 'Frontend Developer', does: 'Publishes the live website', pages: true, trigger: 'Starts after every change to the site' },
    { id: 'speed', dept: 'Tech', name: 'Performance Benchmarker', does: 'Checks that live pages answer, and how fast', health: 'live', next: { h: [2], m: 15 } },
    { id: 'access', dept: 'Tech', name: 'Accessibility Auditor', does: 'Screen-reader and keyboard checks' },
    { id: 'cite', dept: 'Tech', name: 'AI Citation Strategist', does: 'Helps AI assistants cite the site' },
    { id: 'agentic', dept: 'Tech', name: 'Search Optimizer', does: 'Structured data for AI search' },
    { id: 'sec', dept: 'Security', name: 'Security Auditor', does: 'Looks for intruders and leaked keys', health: 'security', next: { h: [2], m: 15 } },
    { id: 'privacy', dept: 'Security', name: 'Privacy Engineer', does: 'Watches the private subscriber service', worker: true, trigger: 'Checked every time you open this office' },
    { id: 'legal', dept: 'Security', name: 'Compliance Checker', does: 'Privacy, terms and affiliate disclosures' }
  ];
  const STATE = {
    working: { label: 'Working now', cls: 'hl-info', col: '#1a56db' },
    done:    { label: 'On duty', cls: 'hl-ok', col: '#16a34a' },
    problem: { label: 'Needs help', cls: 'hl-bad', col: '#dc2626' },
    oncall:  { label: 'On call', cls: 'of-grey', col: '#8b95a7' },
    unknown: { label: 'Status unknown', cls: 'hl-warn', col: '#a78bfa' }
  };

  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const repo = () => localStorage.getItem('myai_gh_repo') || 'theaitoolfinder/toolfinder-ai';
  const ago = iso => {
    if (!iso) return '';
    const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
    return m < 60 ? m + ' min ago' : m < 2880 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago';
  };
  function nextShift(s) {
    if (!s.next) return s.trigger || (s.wf ? 'Started on demand' : 'Works when you ask for it in a chat');
    const now = new Date();
    for (let d = 0; d < 9; d++) for (const h of s.next.h) {
      const t = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + d, h, s.next.m));
      if (t > now && (!s.next.days || s.next.days.includes(t.getUTCDay())))
        return 'Next shift ' + t.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    }
    return '';
  }

  /* ---------- real data ---------- */
  async function gh(path) {
    const token = localStorage.getItem('myai_gh_token');
    const url = 'https://api.github.com/repos/' + repo() + path;
    let r = await fetch(url, token ? { headers: { Authorization: 'Bearer ' + token } } : {});
    if (r.status === 401 && token) r = await fetch(url);
    if (!r.ok) throw new Error('GitHub ' + r.status);
    return r.json();
  }
  const raw = async f => { const r = await fetch(`https://raw.githubusercontent.com/${repo()}/main/${f}?_=${Date.now()}`); if (!r.ok) throw new Error(r.status); return r.json(); };

  async function collect(force) {
    if (!force) {
      try { const c = JSON.parse(sessionStorage.getItem(CACHE)); if (c && Date.now() - c.at < TTL) return c; } catch (e) {}
    }
    const out = { at: Date.now(), wf: {}, pages: null, commits: [], article: null, health: null, worker: null, limited: false };
    const safe = p => p.catch(e => { if (/403|429/.test(e.message)) out.limited = true; return null; });
    const files = STAFF.filter(s => s.wf).map(s => s.wf);
    await Promise.all([
      ...files.map(async f => { const j = await safe(gh(`/actions/workflows/${f}/runs?per_page=5`)); if (j) out.wf[f] = j.workflow_runs.map(slim); }),
      (async () => { const j = await safe(gh('/actions/runs?per_page=40')); if (j) out.pages = j.workflow_runs.filter(r => /pages-build/.test(r.path)).map(slim); })(),
      (async () => { const j = await safe(gh('/commits?per_page=12')); if (j) out.commits = j.map(c => ({ at: c.commit.author.date, msg: c.commit.message.split('\n')[0], who: c.commit.author.name })); })(),
      (async () => { const j = await safe(gh('/commits?path=articles&per_page=20')); if (j) { const a = j.find(c => /^Auto-article/.test(c.commit.message)); out.article = a ? a.commit.author.date : (j.length ? '' : null); } })(),
      (async () => { out.health = await safe(raw('data/health.json')); })(),
      (async () => { try { const j = await (await fetch(WORKER)).json(); out.worker = !!(j.ok && j.subscribers); } catch (e) { out.worker = null; } })()
    ]);
    if (!out.limited) { try { sessionStorage.setItem(CACHE, JSON.stringify(out)); } catch (e) {} }
    return out;
  }
  const slim = r => ({ status: r.status, result: r.conclusion, at: r.updated_at, url: r.html_url });

  function judge(s, d) {
    const from = runs => {
      if (!runs) return { state: 'unknown', note: 'GitHub did not answer. Try again in a few minutes.' };
      if (!runs.length) return { state: 'done', note: 'No recent shift on record.' };
      if (runs[0].status !== 'completed') return { state: 'working', note: 'A run is in progress right now.', url: runs[0].url };
      const last = runs.find(r => r.result === 'success' || r.result === 'failure');
      if (!last) return { state: 'done', note: 'Latest runs were skipped or cancelled.', url: runs[0].url };
      return last.result === 'failure'
        ? { state: 'problem', note: 'The last shift failed, ' + ago(last.at) + '.', url: last.url }
        : { state: 'done', note: 'Last shift finished fine, ' + ago(last.at) + '.', url: last.url };
    };
    if (s.wf) {
      const v = from(d.wf[s.wf]);
      /* a green run is not proof: the article job once "succeeded" for days while publishing nothing */
      if (s.id === 'writer' && d.article) {
        const stale = Date.now() - new Date(d.article) > 36 * 36e5;
        if (stale && v.state !== 'working') return { state: 'problem', note: 'No new article since ' + new Date(d.article).toLocaleDateString() + ', even though runs may look green.', url: v.url };
        v.note += ' Last article published ' + ago(d.article) + '.';
      }
      return v;
    }
    if (s.pages) return from(d.pages);
    if (s.worker) return d.worker === null ? { state: 'unknown', note: 'Could not reach the subscriber service from this browser.' }
      : d.worker ? { state: 'done', note: 'The private subscriber service is answering.' }
      : { state: 'problem', note: 'The subscriber service is not storing sign-ups correctly.' };
    if (s.health) {
      const h = d.health;
      if (!h) return { state: 'unknown', note: 'No health report yet.' };
      const bad = s.health === 'live'
        ? (h.live || []).filter(l => !l.ok).map(l => l.name + ' is not answering')
        : (h.findings || []).filter(f => f.level === 'bad' && f.area !== 'Bugs').map(f => f.title);
      const when = ' Checked ' + ago(h.generated_at) + '.';
      if (bad.length) return { state: 'problem', note: bad.slice(0, 2).join('; ') + '.' + when };
      if (s.health === 'live') {
        const ms = (h.live || []).map(l => l.ms);
        return { state: 'done', note: 'All live checks answered, slowest ' + Math.max(0, ...ms) + ' ms.' + when };
      }
      return { state: 'done', note: 'No intruders or leaked keys detected.' + when };
    }
    return { state: 'oncall', note: 'Nothing runs automatically for this role. Ask for it in a chat and the work is shown to you for approval.' };
  }

  /* ---------- page ---------- */
  let view = [], selected = 'writer', scene3d = null, timer = null, last = null;

  function shell(box) {
    box.innerHTML = `
      <div id="of-summary" class="hl-grid"></div>
      <div class="of-stage"><div id="of-3d"><div class="of-loading">Opening the office…</div></div>
        <div class="of-ctrl"><button class="btn" type="button" data-of="left" aria-label="Turn left">&#8630;</button><button class="btn" type="button" data-of="right" aria-label="Turn right">&#8631;</button><button class="btn" type="button" data-of="in" aria-label="Zoom in">+</button><button class="btn" type="button" data-of="out" aria-label="Zoom out">&minus;</button><button class="btn" type="button" data-of="all">Whole office</button><button class="btn" type="button" data-of="refresh">Refresh</button></div>
      </div>
      <div id="of-card" class="hl-card" aria-live="polite"></div>
      <div class="hl-card"><h3>Staff directory</h3><div id="of-roster" class="of-roster"></div></div>
      <div class="hl-card"><h3>Latest work in the repository</h3><div id="of-log"></div></div>`;
    box.addEventListener('click', e => {
      const p = e.target.closest('[data-staff]'); if (p) { select(p.dataset.staff, true); return; }
      const c = e.target.closest('[data-of]'); if (!c) return;
      if (c.dataset.of === 'refresh') refresh(true);
      else if (scene3d) scene3d.control(c.dataset.of);
    });
  }
  function select(id, fromList) {
    selected = id; paintCard(); if (scene3d) { scene3d.select(id); scene3d.focus(id); }
    document.querySelectorAll('#of-roster [data-staff]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.staff === id)));
    if (fromList) document.querySelector('.of-stage').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function paintCard() {
    const s = view.find(v => v.id === selected); if (!s) return;
    const st = STATE[s.state];
    document.getElementById('of-card').innerHTML = `<div class="hl-top" style="margin:0 0 6px"><h3 style="margin:0">${esc(s.name)}</h3><span class="hl-badge ${st.cls}">${st.label}</span></div>
      <div style="font-size:13.5px">${esc(s.does)}. <span style="color:var(--text-dim)">${esc(s.dept)} department.</span></div>
      <div style="font-size:13.5px;margin-top:8px">${esc(s.note)}</div>
      <div style="font-size:12.5px;color:var(--text-dim);margin-top:6px">${esc(nextShift(s))}${s.url ? ` &middot; <a href="${esc(s.url)}" target="_blank" rel="noopener">See the run on GitHub</a>` : ''}</div>`;
  }
  function paint(d) {
    view = STAFF.map(s => Object.assign({}, s, judge(s, d)));
    const n = k => view.filter(v => v.state === k).length;
    const tile = (v, l) => `<div class="hl-tile"><b>${v}</b><span>${l}</span></div>`;
    document.getElementById('of-summary').innerHTML = tile(n('working'), 'Working now') + tile(n('done'), 'On duty') + tile(n('problem'), 'Need help') + tile(n('oncall'), 'On call') + (n('unknown') ? tile(n('unknown'), 'Unknown') : '');
    document.getElementById('of-roster').innerHTML = view.map(v => `<button type="button" class="of-person" data-staff="${v.id}" aria-pressed="${v.id === selected}"><span class="of-dot" style="background:${STATE[v.state].col}"></span><span><b>${esc(v.name)}</b><small>${STATE[v.state].label} &middot; ${esc(v.dept)}</small></span></button>`).join('');
    document.getElementById('of-log').innerHTML = (d.limited ? '<div class="info-banner">GitHub limited the number of requests. Connect your token in GitHub Sync, or try again in an hour.</div>' : '') +
      (d.commits.length ? d.commits.map(c => `<div class="hl-row"><div style="flex:none;min-width:80px;color:var(--text-dim);font-size:12px">${ago(c.at)}</div><div>${esc(c.msg)}<div style="color:var(--text-dim);font-size:12px">${esc(c.who)}</div></div></div>`).join('') : '<div style="font-size:13px;color:var(--text-dim)">No activity loaded.</div>');
    if (!view.some(v => v.id === selected)) selected = view[0].id;
    const trouble = view.find(v => v.state === 'problem');
    if (!last && trouble) selected = trouble.id;
    last = d; paintCard(); if (scene3d) { scene3d.update(view); scene3d.select(selected); }
  }
  async function refresh(force) { paint(await collect(force)); }

  const visible = () => { const el = document.getElementById('tab-office'); return !document.hidden && el && el.offsetParent !== null; };

  window.loadOffice = async function () {
    const box = document.getElementById('office-box');
    if (!box.dataset.ready) {
      box.dataset.ready = '1'; shell(box);
      timer = setInterval(() => { if (visible()) refresh(false); }, 60 * 1000);
      await refresh(false);
      try {
        const THREE = await import(THREE_URL);
        scene3d = build(THREE, document.getElementById('of-3d'), id => select(id, false));
        scene3d.update(view); scene3d.select(selected);
      } catch (e) {
        document.getElementById('of-3d').innerHTML = '<div class="of-loading">The 3D view could not start on this device. The staff directory below shows the same information.</div>';
        console.warn('office 3d', e);
      }
    } else { await refresh(false); if (scene3d) scene3d.resize(); }
  };

  /* ---------- 3D office ---------- */
  function build(THREE, host, onPick) {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.innerHTML = ''; host.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.setAttribute('aria-label', '3D office of AI staff. The staff directory below lists the same information as text.');
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#dfe8f7');
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
    scene.add(new THREE.HemisphereLight('#ffffff', '#8d99b5', 1.5));
    const sun = new THREE.DirectionalLight('#fff4e0', 1.6); sun.position.set(8, 16, 10); sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536); Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 16, bottom: -16 }); scene.add(sun);

    const mats = {};
    const mat = c => mats[c] || (mats[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 }));
    function mesh(geo, c, x, y, z, parent) { const m = new THREE.Mesh(geo, typeof c === 'string' ? mat(c) : c); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; (parent || scene).add(m); return m; }
    const box = (w, h, d, c, x, y, z, p) => mesh(new THREE.BoxGeometry(w, h, d), c, x, y, z, p);
    const cyl = (a, b, h, c, x, y, z, p) => mesh(new THREE.CylinderGeometry(a, b, h, 20), c, x, y, z, p);
    const ball = (r, c, x, y, z, p) => mesh(new THREE.SphereGeometry(r, 24, 18), c, x, y, z, p);

    function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
    function textPlane(lines, w, h, bg, fg, size) {
      const tex = canvasTex(w * 128, h * 128, g => { g.fillStyle = bg; g.fillRect(0, 0, w * 128, h * 128); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${size}px Poppins, system-ui, sans-serif`; lines.forEach((l, i) => g.fillText(l, w * 64, h * 128 * (i + 1) / (lines.length + 1))); });
      return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
    }

    /* room */
    box(25, 0.3, 19, '#c9b79c', 0, -0.15, 0);
    box(25, 4.6, 0.3, '#eef2fb', 0, 2.3, -9.6); box(0.3, 4.6, 19, '#e4eaf7', -12.6, 2.3, 0);
    const sign = textPlane(['My AI Tools Finder', 'AI OFFICE'], 8, 1.8, '#1a56db', '#ffffff', 68); sign.position.set(0, 3.2, -9.43); scene.add(sign);
    [-8.8, 8.8].forEach(x => { box(4.2, 2, 0.08, '#9fc4f5', x, 2.7, -9.42); box(0.08, 2, 0.1, '#ffffff', x, 2.7, -9.38); box(4.2, 0.08, 0.1, '#ffffff', x, 2.7, -9.38); });
    function plant(x, z) { cyl(0.35, 0.28, 0.6, '#b9764f', x, 0.3, z); ball(0.55, '#3f8f5f', x, 1.05, z); ball(0.4, '#4fa772', x + 0.25, 1.45, z - 0.1); }
    plant(-11.6, -8.6); plant(11.6, -8.6); plant(-11.6, 8.4); plant(11.6, 8.4);
    box(1.6, 1.2, 0.8, '#5b6475', 5.8, 0.6, -8.8); box(0.7, 0.8, 0.6, '#2c3342', 5.6, 1.6, -8.8); cyl(0.12, 0.1, 0.2, '#ffffff', 6.3, 1.3, -8.55);

    /* department rugs and floor signs */
    const ZONES = { Content: { c: '#b7c9f2', x: -6.2, z: -4.4 }, Growth: { c: '#d6c8f4', x: 4.2, z: -4.4 }, Tech: { c: '#bfe0e6', x: -6.2, z: 3.4 }, Security: { c: '#f1d3c4', x: 5.6, z: 3.4 } };
    const SEATS = {
      Content: [[-9, -5.8], [-5, -5.8], [-9, -2.2], [-5, -2.2]],
      Growth: [[0.8, -5.8], [4.8, -5.8], [8.8, -5.8], [2.8, -2.2], [6.8, -2.2]],
      Tech: [[-9.6, 2.2], [-6, 2.2], [-2.4, 2.2], [-7.8, 5.8], [-4.2, 5.8]],
      Security: [[3, 3.8], [6.4, 3.8], [9.8, 3.8]]
    };
    const RUG = { Content: [-7, -4, 8.2, 7], Growth: [4.8, -4, 12.4, 7], Tech: [-6, 4, 11, 7.2], Security: [6.4, 4, 10.6, 7.2] };
    Object.keys(RUG).forEach((k, i) => {
      const [x, z, w, d] = RUG[k]; const r = box(w, 0.04, d, ZONES[k].c, x, 0.02 + i * 0.001, z); r.castShadow = false;
      const t = textPlane([k.toUpperCase()], 3, 0.6, ZONES[k].c, '#2b3550', 46); t.rotation.x = -Math.PI / 2; t.position.set(x, 0.06, z + d / 2 - 0.45); scene.add(t);
    });

    /* faces: drawn on canvas, swapped for blinking */
    function face(skin, mood, shut, glasses) {
      return canvasTex(256, 256, g => {
        g.clearRect(0, 0, 256, 256); g.strokeStyle = g.fillStyle = '#242a38'; g.lineCap = 'round';
        [88, 168].forEach(x => {
          if (shut) { g.lineWidth = 8; g.beginPath(); g.moveTo(x - 17, 112); g.quadraticCurveTo(x, 122, x + 17, 112); g.stroke(); }
          else { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, 112, 21, 25, 0, 0, 7); g.fill(); g.fillStyle = '#242a38'; g.beginPath(); g.arc(x, mood === 'working' ? 119 : 113, 12, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 4, mood === 'working' ? 115 : 108, 4, 0, 7); g.fill(); }
        });
        g.strokeStyle = '#3a2b25'; g.lineWidth = 9;
        const tilt = mood === 'problem' ? 14 : 0;
        g.beginPath(); g.moveTo(66, 72 + tilt); g.lineTo(108, 72 - tilt / 2); g.moveTo(148, 72 - tilt / 2); g.lineTo(190, 72 + tilt); g.stroke();
        g.fillStyle = 'rgba(232,110,110,.35)'; [62, 194].forEach(x => { g.beginPath(); g.arc(x, 156, 15, 0, 7); g.fill(); });
        g.strokeStyle = '#8a3b3b'; g.lineWidth = 9; g.beginPath();
        if (mood === 'problem') { g.moveTo(100, 196); g.quadraticCurveTo(128, 168, 156, 196); }
        else if (mood === 'working') { g.moveTo(108, 180); g.lineTo(148, 180); }
        else if (mood === 'done') { g.moveTo(94, 168); g.quadraticCurveTo(128, 210, 162, 168); }
        else { g.moveTo(104, 176); g.quadraticCurveTo(128, 192, 152, 176); }
        g.stroke();
        if (glasses) { g.strokeStyle = '#1f2430'; g.lineWidth = 6; [88, 168].forEach(x => { g.beginPath(); g.arc(x, 113, 31, 0, 7); g.stroke(); }); g.beginPath(); g.moveTo(119, 113); g.lineTo(137, 113); g.stroke(); }
      });
    }
    const SKIN = ['#f2c9a5', '#d99f74', '#a86b47', '#f6d7bb', '#c58660', '#8a5436'];
    const HAIR = ['#2b1d16', '#5a3825', '#111318', '#b9803f', '#6b6f7b', '#7a2e22'];
    const SHIRT = { Content: '#1a56db', Growth: '#7c5cd6', Tech: '#0f8b9d', Security: '#c2643f' };

    const people = {}; const pickables = [];
    const used = {};
    STAFF.forEach((s, i) => {
      const [x, z] = SEATS[s.dept][used[s.dept] = (used[s.dept] ?? -1) + 1];
      const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
      const skin = SKIN[i % SKIN.length], hair = HAIR[(i * 5 + 2) % HAIR.length], shirt = SHIRT[s.dept];
      box(0.9, 0.12, 0.8, '#353d50', 0, 0.7, -0.55, g); box(0.9, 1.1, 0.14, '#353d50', 0, 1.3, -0.95, g); cyl(0.08, 0.08, 0.65, '#222838', 0, 0.35, -0.55, g);
      const man = new THREE.Group(); man.position.set(0, 0, -0.45); g.add(man);
      mesh(new THREE.CapsuleGeometry(0.34, 0.5, 6, 16), shirt, 0, 1.22, 0, man);
      const head = new THREE.Group(); head.position.set(0, 2.08, 0); man.add(head);
      ball(0.45, skin, 0, 0, 0, head);
      const cap = mesh(new THREE.SphereGeometry(0.48, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.36), hair, 0, 0.02, -0.02, head); cap.rotation.x = -0.28;
      if (i % 3 === 1) { ball(0.2, hair, 0, 0.3, -0.38, head); }
      if (i % 4 === 2) { [-0.4, 0.4].forEach(dx => mesh(new THREE.CapsuleGeometry(0.11, 0.45, 4, 10), hair, dx, -0.15, -0.14, head)); }
      [-0.45, 0.45].forEach(dx => ball(0.09, skin, dx, -0.02, 0, head));
      ball(0.055, skin, 0, -0.06, 0.45, head);
      const faceMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.456, 32, 24, Math.PI / 2 - 0.85, 1.7, Math.PI / 2 - 0.8, 1.6), faceMat); head.add(shell);
      const arms = [-1, 1].map(side => {
        const a = new THREE.Group(); a.position.set(side * 0.4, 1.5, 0); man.add(a);
        mesh(new THREE.CapsuleGeometry(0.1, 0.34, 4, 10), shirt, 0, -0.24, 0.04, a);
        const fore = mesh(new THREE.CapsuleGeometry(0.085, 0.32, 4, 10), shirt, 0, -0.44, 0.28, a); fore.rotation.x = Math.PI / 2;
        ball(0.1, skin, 0, -0.44, 0.52, a); return a;
      });
      box(2.1, 0.12, 1, '#f7f3ea', 0, 0.98, 0.45, g);
      [[-0.95, 0.05], [0.95, 0.05], [-0.95, 0.85], [0.95, 0.85]].forEach(p => box(0.1, 0.95, 0.1, '#8b93a6', p[0], 0.48, p[1], g));
      box(0.7, 0.04, 0.3, '#c7ccd8', 0, 1.06, 0.12, g);
      const screenMat = new THREE.MeshStandardMaterial({ color: '#222838', emissive: '#000000' });
      const mon = new THREE.Group(); mon.position.set(0.72, 1.05, 0.45); mon.rotation.y = -0.65; g.add(mon);
      box(0.62, 0.42, 0.05, '#222838', 0, 0.34, 0, mon); box(0.54, 0.34, 0.02, screenMat, 0, 0.34, -0.04, mon); box(0.54, 0.34, 0.02, screenMat, 0, 0.34, 0.032, mon); box(0.08, 0.14, 0.06, '#222838', 0, 0.07, 0, mon);
      const mug = cyl(0.09, 0.08, 0.19, shirt, -0.72, 1.14, 0.5, g);
      const lampMat = new THREE.MeshBasicMaterial({ color: '#8b95a7' });
      const lamp = mesh(new THREE.OctahedronGeometry(0.16), lampMat, 0, 3.05, -0.45, g); lamp.castShadow = false;
      const ring = mesh(new THREE.TorusGeometry(1.35, 0.055, 8, 48), new THREE.MeshBasicMaterial({ color: '#1a56db' }), 0, 0.09, 0, g); ring.rotation.x = Math.PI / 2; ring.visible = false; ring.castShadow = false;
      const words = s.name.split(' ');
      const tag = textPlane(words.length > 2 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : words, 2.1, 0.74, '#ffffff', '#1a2235', 33); tag.position.set(0, 0.55, 1.12); tag.rotation.x = -0.45; g.add(tag);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.9, 1.9), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, 1.45, 0); hit.userData.id = s.id; g.add(hit); pickables.push(hit);
      people[s.id] = { group: g, spot: { x, z }, skin, glasses: i % 5 === 3, head, man, arms, faceMat, screenMat, lamp, lampMat, ring, mug, state: null, faces: null, phase: i * 1.7 };
    });

    function setState(p, state) {
      if (p.state === state) return;
      p.state = state;
      if (p.faces) p.faces.forEach(t => t.dispose());
      p.faces = [face(p.skin, state, false, p.glasses), face(p.skin, state, true, p.glasses)];
      p.faceMat.map = p.faces[0]; p.faceMat.needsUpdate = true;
      p.lampMat.color.set(STATE[state].col);
      const glow = { working: '#3d7bff', done: '#1f6f4a', problem: '#a32222', oncall: '#000000', unknown: '#4b3d80' }[state];
      p.screenMat.emissive.set(glow);
    }

    /* camera: overview, or close-up on one person */
    let az = 0, zoom = 1, dirty = true, close = null;
    const look = new THREE.Vector3(0, 0.4, 0), want = new THREE.Vector3(), eye = new THREE.Vector3();
    function aim(snap) {
      const a = camera.aspect, wide = Math.max(26, 39 / Math.max(a, 0.55));
      const r = (close ? (a < 1 ? 9.5 : 7.5) : wide) * zoom;
      const lift = close ? 0.36 : 0.7, back = close ? 0.93 : 0.74;
      want.set(close ? close.x : 0, close ? 1.35 : 0.2, close ? close.z : 0.1);
      eye.set(want.x + Math.sin(az) * r * back, want.y + r * lift, want.z + Math.cos(az) * r * back);
      if (snap || still) { camera.position.copy(eye); look.copy(want); camera.lookAt(look); }
      dirty = true;
    }
    function glide() { camera.position.lerp(eye, 0.09); look.lerp(want, 0.09); camera.lookAt(look); }
    /* during a close-up, move colleagues sitting between the camera and that desk out of sight */
    function clearView() { Object.values(people).forEach(p => { p.group.visible = !close || !(p.spot.z > close.z + 0.5 && Math.abs(p.spot.x - close.x) < 5); }); }
    function resize() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); aim(true); }
    new ResizeObserver(resize).observe(host); resize();

    const ray = new THREE.Raycaster(), pt = new THREE.Vector2(); let down = null;
    const el = renderer.domElement;
    el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, az }; });
    el.addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - down.x; if (Math.abs(dx) > 6) { az = Math.max(-0.75, Math.min(0.75, down.az - dx / 300)); aim(); } });
    el.addEventListener('pointercancel', () => { down = null; });
    el.addEventListener('pointerup', e => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) {
        const b = el.getBoundingClientRect(); pt.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1);
        ray.setFromCamera(pt, camera); const h = ray.intersectObjects(pickables)[0]; if (h) onPick(h.object.userData.id);
      }
      down = null;
    });

    function frame(ms) {
      requestAnimationFrame(frame);
      if (!visible()) return;
      if (still) { if (dirty) { renderer.render(scene, camera); dirty = false; } return; }
      const t = ms / 1000;
      glide();
      Object.values(people).forEach(p => {
        if (!p.faces) return;
        const k = t + p.phase, blink = (k % 4.3) < 0.14 ? 1 : 0;
        if (p.faceMat.map !== p.faces[blink]) p.faceMat.map = p.faces[blink];
        p.man.position.y = Math.sin(k * 1.8) * 0.018;
        p.head.rotation.set(0, Math.sin(k * 0.55) * 0.22, 0);
        p.arms.forEach((a, i) => { a.rotation.x = 0; });
        p.mug.position.set(-0.72, 1.14, 0.5);
        if (p.state === 'working') { p.arms.forEach((a, i) => { a.rotation.x = Math.sin(k * 13 + i * Math.PI) * 0.12; }); p.head.rotation.x = 0.12 + Math.sin(k * 3) * 0.03; p.screenMat.emissiveIntensity = 0.8 + Math.sin(k * 8) * 0.25; }
        else p.screenMat.emissiveIntensity = 0.7;
        if (p.state === 'problem') { p.head.rotation.y = Math.sin(k * 5) * 0.2; p.arms[0].rotation.x = -1.5 + Math.sin(k * 6) * 0.25; }
        if (p.state === 'oncall') { const sip = Math.max(0, Math.sin(k * 0.45) - 0.8) * 5; p.arms[0].rotation.x = -sip * 0.85; p.mug.position.set(-0.72 + sip * 0.32, 1.14 + sip * 0.62, 0.5 - sip * 0.4); }
        p.lamp.rotation.y = k * 1.5; p.lamp.position.y = 3.05 + Math.sin(k * 2.2) * 0.07;
        p.lamp.scale.setScalar(p.state === 'problem' ? 1.2 + Math.sin(k * 7) * 0.25 : 1);
      });
      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);

    return {
      resize,
      update(list) { list.forEach(v => setState(people[v.id], v.state)); dirty = true; },
      focus(id) { const p = people[id]; if (p) { close = p.spot; zoom = 1; az = 0; clearView(); aim(); } },
      select(id) { Object.entries(people).forEach(([k, p]) => { p.ring.visible = k === id; }); dirty = true; },
      control(c) { if (c === 'all') { close = null; zoom = 1; az = 0; clearView(); } if (c === 'left') az = Math.max(-0.75, az - 0.25); if (c === 'right') az = Math.min(0.75, az + 0.25); if (c === 'in') zoom = Math.max(0.5, zoom - 0.12); if (c === 'out') zoom = Math.min(1.3, zoom + 0.12); aim(); }
    };
  }
})();
