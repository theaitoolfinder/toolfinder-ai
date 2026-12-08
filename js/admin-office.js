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
    { id: 'growth', dept: 'Growth', name: 'Growth Hacker', does: 'Guards the sign-up funnel every day and applies affiliate links', wf: 'funnel-check.yml', wf2: 'sync-affiliate-links.yml', next: { h: [2], m: 45 } },
    { id: 'data', dept: 'Growth', name: 'Analytics Reporter', does: 'Builds the daily audience and growth report', wf: 'sync-audience.yml', next: { h: [2], m: 15 } },
    { id: 'mail', dept: 'Growth', name: 'Email Strategist', does: 'Newsletter plan. No email sender yet' },
    { id: 'reddit', dept: 'Growth', name: 'Community Builder', does: 'Honest community posts, drafted for your approval', wf: 'social-drafts.yml', next: { h: [3], m: 0, days: [1] } },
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
    const files = STAFF.flatMap(s => [s.wf, s.wf2]).filter(Boolean);
    await Promise.all([
      ...files.map(async f => { const j = await safe(gh(`/actions/workflows/${f}/runs?per_page=5`)); if (j) out.wf[f] = j.workflow_runs.map(slim); }),
      (async () => { const j = await safe(gh('/actions/runs?per_page=40')); if (j) out.pages = j.workflow_runs.filter(r => /pages-build/.test(r.path)).map(slim); })(),
      (async () => { const j = await safe(gh('/commits?per_page=12')); if (j) out.commits = j.map(c => ({ at: c.commit.author.date, msg: c.commit.message.split('\n')[0], who: c.commit.author.name })); })(),
      (async () => { const j = await safe(gh('/commits?path=articles&per_page=20')); if (j) { const a = j.find(c => /^Auto-article/.test(c.commit.message)); out.article = a ? a.commit.author.date : (j.length ? '' : null); } })(),
      (async () => { out.health = await safe(raw('data/health.json')); })(),
      (async () => { out.funnel = await safe(raw('data/funnel.json')); })(),
      (async () => { out.drafts = await safe(raw('data/social_drafts.json')); })(),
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
      let v = from(d.wf[s.wf]);
      if (s.wf2) { /* a second duty: the worse of the two states wins */
        const w = from(d.wf[s.wf2]), rank = { problem: 3, unknown: 2, working: 1, done: 0 };
        if ((rank[w.state] ?? 0) > (rank[v.state] ?? 0)) v = Object.assign({}, w, { note: 'Affiliate links: ' + w.note });
      }
      if (s.id === 'reddit') {
        const n = d.drafts && d.drafts.drafts ? d.drafts.drafts.length : 0;
        if (v.state === 'done' || v.state === 'oncall') v.note += n ? ' ' + n + ' drafts are ready for you below.' : ' No drafts yet.';
      }
      if (s.id === 'growth' && d.funnel) {
        const bad = (d.funnel.checks || []).filter(c => !c.ok);
        if (bad.length) { v = { state: 'problem', note: 'Sign-up check failed: ' + bad[0].name + (bad.length > 1 ? ' (and ' + (bad.length - 1) + ' more)' : '') + '. Checked ' + ago(d.funnel.generated_at) + '.', url: v.url }; }
        else if (v.state === 'done') v.note += ' All ' + (d.funnel.checks || []).length + ' sign-up checks passed.';
        const sv = d.funnel.survey;
        if (v.state !== 'problem' && sv) {
          if (!sv.on) v.note += ' The reader survey is waiting for the Cloudflare update.';
          else if (sv.total) { const top = Object.entries(sv.themes).sort((a, b) => b[1] - a[1])[0]; v.note += ' Readers asked most for: ' + top[0] + ' (' + Math.round(top[1] / sv.total * 100) + '% of ' + sv.total + ' votes).'; }
          else v.note += ' The reader survey is on; no votes yet.';
        }
      }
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
        <div class="of-ctrl"><button class="btn" type="button" data-of="left" aria-label="Turn left">&#8630;</button><button class="btn" type="button" data-of="right" aria-label="Turn right">&#8631;</button><button class="btn" type="button" data-of="in" aria-label="Zoom in">+</button><button class="btn" type="button" data-of="out" aria-label="Zoom out">&minus;</button><button class="btn" type="button" data-of="refresh">Refresh</button></div>
      </div>
      <div class="of-rooms" role="group" aria-label="Jump to a room">${[['all', 'Whole office'], ['desks', 'Desks'], ['cafe', 'Cafe'], ['lounge', 'Lounge'], ['games', 'Game room'], ['gym', 'Gym'], ['library', 'Library'], ['garden', 'Garden']].map(r => `<button class="btn" type="button" data-of="${r[0]}" aria-pressed="${r[0] === 'all'}">${r[1]}</button>`).join('')}</div>
      <div id="of-card" class="hl-card" aria-live="polite"></div>
      <div class="hl-card"><h3>Staff directory</h3><div id="of-roster" class="of-roster"></div></div>
      <div class="hl-card"><h3>Latest work in the repository</h3><div id="of-log"></div></div>`;
    box.addEventListener('click', e => {
      const p = e.target.closest('[data-staff]'); if (p) { select(p.dataset.staff, true); return; }
      const c = e.target.closest('[data-of]'); if (!c) return;
      if (c.dataset.of === 'refresh') refresh(true);
      else if (scene3d) { scene3d.control(c.dataset.of); if (c.closest('.of-rooms')) pressRoom(c.dataset.of); }
    });
  }
  function pressRoom(id) { document.querySelectorAll('.of-rooms [data-of]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.of === id))); }
  function select(id, fromList) {
    pressRoom('');
    selected = id; paintCard(); if (scene3d) { scene3d.select(id); scene3d.focus(id); }
    document.querySelectorAll('#of-roster [data-staff]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.staff === id)));
    if (fromList) document.querySelector('.of-stage').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function draftsHtml(s) {
    if (s.id !== 'reddit' || !last || !last.drafts || !last.drafts.drafts) return '';
    return '<div style="margin-top:12px;border-top:1px solid var(--border,#ddd);padding-top:10px"><b style="font-size:13.5px">Drafts for you to review (never posted automatically)</b>' +
      last.drafts.drafts.map((x, i) => `<div style="margin-top:10px;font-size:13px"><div style="font-weight:600">${esc(x.channel)}: ${esc(x.article_title)}</div><div style="white-space:pre-wrap;margin:4px 0">${esc(x.post)}</div><div style="color:var(--text-dim);font-size:12px">${esc(x.rules_note)}</div><button type="button" class="btn" data-copy-draft="${i}" style="margin-top:6px">Copy post and link</button></div>`).join('') + '</div>';
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-copy-draft]'); if (!b || !last || !last.drafts) return;
    const x = last.drafts.drafts[+b.dataset.copyDraft];
    navigator.clipboard.writeText(x.post + '\n\n' + x.url).then(() => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy post and link'; }, 1800); });
  });
  function paintCard() {
    const s = view.find(v => v.id === selected); if (!s) return;
    const st = STATE[s.state];
    document.getElementById('of-card').innerHTML = `<div class="hl-top" style="margin:0 0 6px"><h3 style="margin:0">${esc(s.name)}</h3><span class="hl-badge ${st.cls}">${st.label}</span></div>
      <div style="font-size:13.5px">${esc(s.does)}. <span style="color:var(--text-dim)">${esc(s.dept)} department.</span></div>
      <div style="font-size:13.5px;margin-top:8px">${esc(s.note)}</div>
      <div id="of-where" style="font-size:13.5px;margin-top:6px;color:var(--accent);font-weight:600">${esc(scene3d ? scene3d.where(s.id) : '')}</div>
      <div style="font-size:12.5px;color:var(--text-dim);margin-top:6px">${esc(nextShift(s))}${s.url ? ` &middot; <a href="${esc(s.url)}" target="_blank" rel="noopener">See the run on GitHub</a>` : ''}</div>` + draftsHtml(s);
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
        scene3d = build(THREE, document.getElementById('of-3d'), id => select(id, false), id => { const w = document.getElementById('of-where'); if (w && scene3d && id === selected) w.textContent = scene3d.where(id); });
        scene3d.update(view); scene3d.select(selected); paintCard();
      } catch (e) {
        document.getElementById('of-3d').innerHTML = '<div class="of-loading">The 3D view could not start on this device. The staff directory below shows the same information.</div>';
        console.warn('office 3d', e);
      }
    } else { await refresh(false); if (scene3d) scene3d.resize(); }
  };

  /* ---------- 3D office ---------- */
  function build(THREE, host, onPick, onMove) {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.innerHTML = ''; host.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.setAttribute('aria-label', '3D office of AI staff with desks, cafe, lounge, game room, gym, library and garden. The staff directory below lists the same information as text.');
    const scene = new THREE.Scene(); /* the sky behind the building is a CSS gradient */
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
    scene.add(new THREE.HemisphereLight('#fff6ea', '#8f9ac4', 1.55));
    const sun = new THREE.DirectionalLight('#ffe9c7', 1.75); sun.position.set(22, 30, 20); sun.target.position.set(7, 0, 3); scene.add(sun.target); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 26, bottom: -26, far: 90 }); scene.add(sun);
    const fill = new THREE.DirectionalLight('#b9ccff', 0.45); fill.position.set(-20, 14, 8); scene.add(fill);

    const mats = {};
    const mat = c => mats[c] || (mats[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 }));
    function mesh(geo, c, x, y, z, parent) { const m = new THREE.Mesh(geo, typeof c === 'string' ? mat(c) : c); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; (parent || scene).add(m); return m; }
    /* box with softened edges, so furniture looks moulded rather than blocky */
    function rounded(w, h, d) {
      const r = Math.min(0.14, Math.min(w, h, d) * 0.4); if (r < 0.025) return new THREE.BoxGeometry(w, h, d);
      const n = 5, g = new THREE.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed(), P = g.attributes.position, N = g.attributes.normal;
      const v = new THREE.Vector3(), q = new THREE.Vector3(), half = 0.5 / n, core = [w / 2 - r, h / 2 - r, d / 2 - r];
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i); const sg = [Math.sign(v.x), Math.sign(v.y), Math.sign(v.z)];
        q.set(v.x - sg[0] * half, v.y - sg[1] * half, v.z - sg[2] * half).normalize();
        P.setXYZ(i, core[0] * sg[0] + q.x * r, core[1] * sg[1] + q.y * r, core[2] * sg[2] + q.z * r); N.setXYZ(i, q.x, q.y, q.z);
      }
      return g;
    }
    const box = (w, h, d, c, x, y, z, p) => mesh(rounded(w, h, d), c, x, y, z, p);
    const cyl = (a, b, h, c, x, y, z, p) => mesh(new THREE.CylinderGeometry(a, b, h, 20), c, x, y, z, p);
    const ball = (r, c, x, y, z, p) => mesh(new THREE.SphereGeometry(r, 24, 18), c, x, y, z, p);
    const capsule = (r, l, c, x, y, z, p) => mesh(new THREE.CapsuleGeometry(r, l, 4, 12), c, x, y, z, p);

    function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
    function textPlane(lines, w, h, bg, fg, size) {
      const tex = canvasTex(w * 128, h * 128, g => { g.fillStyle = bg; g.beginPath(); g.roundRect(2, 2, w * 128 - 4, h * 128 - 4, 22); g.fill(); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${size}px Poppins, system-ui, sans-serif`; lines.forEach((l, i) => g.fillText(l, w * 64, h * 128 * (i + 1) / (lines.length + 1))); });
      return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    }
    /* small repeatable random numbers, so the textures look the same on every visit */
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    function speckle(g, w, h, colours, count, size) { for (let i = 0; i < count; i++) { g.fillStyle = colours[i % colours.length]; g.fillRect(rnd() * w, rnd() * h, size * (0.5 + rnd()), size * (0.5 + rnd())); } }
    const PATTERN = {
      weave: (g, w, h) => speckle(g, w, h, ['rgba(255,255,255,.22)', 'rgba(40,50,90,.07)'], w * h / 90, 3),
      tile: (g, w, h) => { for (let x = 0; x < w; x += 48) for (let y = 0; y < h; y += 48) if ((x + y) % 96 === 0) { g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x, y, 48, 48); } },
      grass: (g, w, h) => speckle(g, w, h, ['#8cc47f', '#bfe2ae', '#74b06d'], w * h / 60, 4),
      rubber: (g, w, h) => speckle(g, w, h, ['rgba(255,255,255,.35)', 'rgba(80,30,40,.14)'], w * h / 120, 3),
      planks: (g, w, h) => { for (let y = 0; y < h; y += 40) { g.strokeStyle = 'rgba(110,70,35,.22)'; g.lineWidth = 2; g.strokeRect(-2, y, w + 4, 40); for (let x = rnd() * 200; x < w; x += 170 + rnd() * 90) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 40); g.stroke(); } } }
    };
    function rug(w, d, colour, pattern, x, y, z) {
      const W = Math.round(w * 64), H = Math.round(d * 64);
      const tex = canvasTex(W, H, g => {
        g.beginPath(); g.roundRect(0, 0, W, H, 40); g.clip(); g.fillStyle = colour; g.fillRect(0, 0, W, H); PATTERN[pattern](g, W, H);
        g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 7; g.beginPath(); g.roundRect(15, 15, W - 30, H - 30, 28); g.stroke();
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.95 }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m;
    }
    const signs = [];
    function pill(label, colour, x, y, z) {
      const tex = canvasTex(512, 120, g => {
        g.font = '700 44px Poppins, system-ui, sans-serif'; const w = Math.min(496, g.measureText(label).width + 112), left = (512 - w) / 2;
        g.shadowColor = 'rgba(30,40,80,.28)'; g.shadowBlur = 12; g.shadowOffsetY = 4; g.fillStyle = 'rgba(255,255,255,.96)'; g.beginPath(); g.roundRect(left, 20, w, 76, 38); g.fill(); g.shadowColor = 'transparent';
        g.fillStyle = colour; g.beginPath(); g.arc(left + 40, 58, 13, 0, 7); g.fill(); g.fillStyle = '#24304d'; g.textBaseline = 'middle'; g.fillText(label, left + 70, 61);
      });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); sp.scale.set(4.9, 1.15, 1); sp.position.set(x, y, z); sp.renderOrder = 5; scene.add(sp); signs.push(sp); return sp;
    }
    const ACCENT = { CONTENT: '#1a56db', GROWTH: '#7c5cd6', TECH: '#0f8b9d', SECURITY: '#c2643f', CAFE: '#a8743f', LOUNGE: '#3f8f5f', 'GAME ROOM': '#7c5cd6', GYM: '#c9453b', LIBRARY: '#8a5a3b', GARDEN: '#3f8f5f' };
    const TEXTURE = { CAFE: 'tile', GARDEN: 'grass', GYM: 'rubber' };
    function area(label, c, x, z, w, d, lift) {
      rug(w, d, c, TEXTURE[label] || 'weave', x, 0.025 + lift * 0.003, z);
      pill(label.charAt(0) + label.slice(1).toLowerCase(), ACCENT[label], x, 0.55, z + d / 2 - 0.15);
    }

    /* building: x -12.6..27, z -9.6..17.5, sitting on a rounded plot of lawn */
    box(43.4, 0.7, 30.8, '#8fbf86', 7.2, -0.72, 3.95); box(40.6, 0.34, 28, '#b99a73', 7.2, -0.26, 3.95);
    const planks = canvasTex(512, 480, g => { g.fillStyle = '#ddbd94'; g.fillRect(0, 0, 512, 480); for (let y = 0; y < 480; y += 40) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,240,215' : '150,100,55'},${0.08 + rnd() * 0.12})`; g.fillRect(0, y, 512, 40); } speckle(g, 512, 480, ['rgba(120,80,40,.12)'], 600, 6); PATTERN.planks(g, 512, 480); });
    planks.wrapS = planks.wrapT = THREE.RepeatWrapping; planks.repeat.set(4, 3);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 27.4), new THREE.MeshStandardMaterial({ map: planks, roughness: 0.7 })); floor.rotation.x = -Math.PI / 2; floor.position.set(7.2, 0.012, 3.95); floor.receiveShadow = true; scene.add(floor);
    box(40.4, 5, 0.34, '#f7ecdf', 7.2, 2.4, -9.8); box(0.34, 5, 27.6, '#f0e3d6', -12.8, 2.4, 3.95);
    box(40, 1.1, 0.12, '#7f93c9', 7.2, 0.56, -9.6); box(0.12, 1.1, 27.4, '#7589bf', -12.6, 0.56, 3.95);
    box(40, 0.12, 0.18, '#fffaf2', 7.2, 1.15, -9.58); box(0.18, 0.12, 27.4, '#fffaf2', -12.58, 1.15, 3.95);
    box(40.6, 0.24, 0.5, '#c79a6b', 7.2, 4.98, -9.8); box(0.5, 0.24, 27.8, '#c79a6b', -12.8, 4.98, 3.95);
    box(0.3, 0.8, 27.4, '#dcb68c', 27.3, 0.4, 3.95); box(0.42, 0.14, 27.6, '#fffaf2', 27.3, 0.86, 3.95);
    const sign = textPlane(['My AI Tools Finder', 'AI OFFICE'], 8, 1.8, '#1a56db', '#ffffff', 68); sign.position.set(0, 3.3, -9.55); scene.add(sign);
    const skyTex = canvasTex(256, 128, g => {
      const sky = g.createLinearGradient(0, 0, 0, 128); sky.addColorStop(0, '#6fa8f2'); sky.addColorStop(1, '#d9ecff'); g.fillStyle = sky; g.fillRect(0, 0, 256, 128);
      g.fillStyle = 'rgba(255,255,255,.9)'; [[50, 34], [180, 24]].forEach(([x, y]) => [[0, 0, 16], [18, 4, 12], [-18, 5, 11]].forEach(p => { g.beginPath(); g.arc(x + p[0], y + p[1], p[2], 0, 7); g.fill(); }));
      for (let x = 0; x < 256; x += 24) { const h = 22 + rnd() * 40; g.fillStyle = x % 48 ? '#8ea6d3' : '#a4b9e0'; g.fillRect(x, 128 - h, 22, h); }
    });
    const win = (x, w) => { box(w + 0.3, 2.3, 0.12, '#fffaf2', x, 2.95, -9.62); const v = new THREE.Mesh(new THREE.PlaneGeometry(w, 2), new THREE.MeshBasicMaterial({ map: skyTex })); v.position.set(x, 2.95, -9.54); scene.add(v); box(0.08, 2, 0.06, '#fffaf2', x, 2.95, -9.52); box(w + 0.6, 0.14, 0.34, '#c79a6b', x, 1.82, -9.5); };
    win(-8.8, 4.2); win(8.8, 4.2); win(24.5, 3.4);
    function art(w, h, colours, x, y, z, turn) {
      const g3 = new THREE.Group(); g3.position.set(x, y, z); g3.rotation.y = turn || 0; scene.add(g3); box(w + 0.18, h + 0.18, 0.08, '#6e4a30', 0, 0, 0, g3);
      const tex = canvasTex(128, 128, g => { g.fillStyle = colours[0]; g.fillRect(0, 0, 128, 128); g.fillStyle = colours[1]; g.beginPath(); g.arc(80, 46, 26, 0, 7); g.fill(); g.fillStyle = colours[2]; g.beginPath(); g.moveTo(0, 128); g.lineTo(46, 58); g.lineTo(92, 128); g.fill(); g.fillStyle = colours[3]; g.beginPath(); g.moveTo(50, 128); g.lineTo(94, 76); g.lineTo(128, 128); g.fill(); });
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })); pic.position.z = 0.05; g3.add(pic);
    }
    const A = ['#fbe3c5', '#e8784f', '#4a7bd0', '#274b8f'], B = ['#dcefe6', '#f2b84b', '#3f8f5f', '#256247'], C = ['#ece2fa', '#f08aa6', '#7c5cd6', '#4b358f'];
    art(1.5, 1.5, A, -5.4, 3.1, -9.55); art(1.5, 1.5, C, 5.4, 3.1, -9.55); art(1.7, 1.7, B, 12.9, 3.1, -9.55);
    [[-3.6, B], [3.4, A], [11.4, C]].forEach(([z, c]) => art(2, 1.6, c, -12.55, 3, z, Math.PI / 2));
    cyl(0.62, 0.62, 0.1, '#6e4a30', 15, 3.4, -9.55).rotation.x = Math.PI / 2; cyl(0.52, 0.52, 0.12, '#fffaf2', 15, 3.4, -9.53).rotation.x = Math.PI / 2; box(0.06, 0.34, 0.03, '#24304d', 15, 3.55, -9.45); box(0.28, 0.06, 0.03, '#24304d', 15.11, 3.4, -9.45);
    const leaf = c => mats['leaf' + c] || (mats['leaf' + c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true }));
    const bush = (r, c, x, y, z) => { const m = mesh(new THREE.IcosahedronGeometry(r, 1), leaf(c), x, y, z); m.rotation.set(x, z, y); return m; };
    function plant(x, z, s) { const k = s || 1; cyl(0.38 * k, 0.27 * k, 0.62 * k, '#d98b62', x, 0.31 * k, z); cyl(0.42 * k, 0.42 * k, 0.1 * k, '#e9a27a', x, 0.64 * k, z); bush(0.56 * k, '#3f9462', x, 1.12 * k, z); bush(0.4 * k, '#5cb57a', x + 0.28 * k, 1.5 * k, z - 0.1); bush(0.34 * k, '#82c983', x - 0.28 * k, 1.42 * k, z + 0.16); }
    [[-12, -9], [11.8, -8.8], [-12, 8.6], [26.4, -9], [26.4, 4], [13.9, 16.6], [-12, 16.6]].forEach(p => plant(p[0], p[1]));
    /* a few bushes and flowers on the lawn outside */
    for (let x = -13.4; x < 28; x += 3.4) { bush(0.36 + rnd() * 0.16, x % 2 > 0 ? '#4fa06a' : '#74bd77', x + rnd(), -0.12, 18.75); ball(0.1, ['#f08aa6', '#ffd36b', '#ffffff'][Math.floor(rnd() * 3)], x + 1.7, -0.3, 18.7 + rnd() * 0.4); }
    for (let z = -9; z < 18; z += 3.6) bush(0.34 + rnd() * 0.18, '#5cab70', 28.2, -0.12, z + rnd());

    /* department rugs */
    area('CONTENT', '#c3d4fb', -7, -4, 8.2, 7, 0); area('GROWTH', '#ded0fa', 4.8, -4, 12.4, 7, 1);
    area('TECH', '#c3e9ea', -6, 4, 11, 7.2, 2); area('SECURITY', '#fbdac8', 6.4, 4, 10.6, 7.2, 3);

    /* cafe */
    area('CAFE', '#f3e0bd', 20.4, -5.6, 12.6, 7.4, 4);
    box(5.2, 1.15, 0.9, '#8a5a3b', 18, 0.58, -8.7); box(5.4, 0.1, 1.05, '#f3ece0', 18, 1.2, -8.7);
    box(1, 0.8, 0.6, '#2c3342', 16.6, 1.65, -8.8); box(0.4, 0.3, 0.2, '#c9453b', 16.6, 1.75, -8.45);
    [17.8, 18.3, 18.8].forEach(x => cyl(0.12, 0.1, 0.22, '#ffffff', x, 1.36, -8.5));
    ['#e8b04b', '#d9784f', '#e8c98b'].forEach((c, i) => ball(0.14, c, 19.4 + i * 0.32, 1.35, -8.55));
    const menu = textPlane(['COFFEE  TEA', 'SNACKS'], 3.2, 1.2, '#2f3b34', '#f4efe2', 46); menu.position.set(18, 3.1, -9.55); scene.add(menu);
    box(1.3, 2.5, 0.9, '#dfe4ec', 22.4, 1.25, -9); box(0.05, 1.8, 0.05, '#8b93a6', 22, 1.4, -8.52);
    function table(x, z) { cyl(0.85, 0.85, 0.1, '#f7f3ea', x, 0.98, z); cyl(0.1, 0.3, 0.95, '#8b93a6', x, 0.48, z); cyl(0.1, 0.08, 0.18, '#c9453b', x + 0.2, 1.12, z + 0.1); }
    const stool = (x, z) => { cyl(0.34, 0.34, 0.14, '#8a5a3b', x, 0.66, z); cyl(0.08, 0.22, 0.62, '#4a5163', x, 0.31, z); };
    table(17, -5); table(22.6, -5);
    [[15.7, -5], [18.3, -5], [21.3, -5], [23.9, -5]].forEach(p => stool(p[0], p[1]));

    /* lounge */
    area('LOUNGE', '#cfe8d6', 20.4, 2, 12.6, 6.6, 5);
    function sofa(x, z, w, c) { box(w, 0.5, 1.1, c, x, 0.36, z); box(w, 0.9, 0.3, c, x, 0.9, z - 0.55); [-1, 1].forEach(s => box(0.3, 0.75, 1.1, c, x + s * (w / 2 + 0.1), 0.55, z)); }
    sofa(19, 0.4, 4.6, '#4a7bd0'); sofa(24.4, 2.6, 1.8, '#c2643f');
    box(2.4, 0.1, 1, '#f3ece0', 19, 0.55, 2.4); [[-1, -0.35], [1, -0.35], [-1, 0.35], [1, 0.35]].forEach(p => box(0.1, 0.5, 0.1, '#8b93a6', 19 + p[0], 0.28, 2.4 + p[1]));
    const tvMat = new THREE.MeshBasicMaterial({ color: '#4a8fe0' });
    const tv = new THREE.Group(); tv.position.set(15.1, 0, 3.2); tv.rotation.y = 1.15; scene.add(tv);
    box(2.5, 0.5, 0.65, '#4a5163', 0, 0.25, 0, tv); box(2.4, 1.2, 0.14, '#1c2130', 0, 1.1, 0, tv); box(2.2, 1.02, 0.02, tvMat, 0, 1.1, 0.08, tv);

    /* game room */
    area('GAME ROOM', '#d9d0f6', 20.4, 11.4, 12.6, 11.2, 6);
    box(4.4, 0.12, 2.3, '#1f6f8f', 19.4, 1, 9.2); box(0.06, 0.28, 2.4, '#ffffff', 19.4, 1.2, 9.2); box(4.4, 0.02, 0.05, '#ffffff', 19.4, 1.07, 9.2);
    [[-1.9, -0.9], [1.9, -0.9], [-1.9, 0.9], [1.9, 0.9]].forEach(p => box(0.12, 0.95, 0.12, '#39435a', 19.4 + p[0], 0.48, 9.2 + p[1]));
    const ping = ball(0.11, '#ffffff', 19.4, 1.4, 9.2);
    const arcadeScreens = [];
    [[15.7, '#7c5cd6'], [18.9, '#c2643f']].forEach(([x, c]) => { const cab = new THREE.Group(); cab.position.set(x, 0, 14.5); cab.rotation.y = 0.95; scene.add(cab); const m = new THREE.MeshBasicMaterial({ color: '#35d0e8' }); box(1.3, 2.3, 0.9, c, 0, 1.15, 0, cab); box(1, 0.75, 0.04, m, 0, 1.65, 0.47, cab); box(1.1, 0.12, 0.45, '#222838', 0, 1.08, 0.6, cab); arcadeScreens.push(m); });
    box(2.6, 0.5, 1.4, '#8a5a3b', 23.4, 0.9, 13.6); box(2.3, 0.04, 1.15, '#3f8f5f', 23.4, 1.17, 13.6);
    [[-1.1, -0.55], [1.1, -0.55], [-1.1, 0.55], [1.1, 0.55]].forEach(p => box(0.14, 0.65, 0.14, '#5a3825', 23.4 + p[0], 0.33, 13.6 + p[1]));
    [-0.7, 0, 0.7].forEach(dx => cyl(0.035, 0.035, 1.8, '#c7ccd8', 23.4 + dx, 1.32, 13.6).rotation.x = Math.PI / 2);

    /* gym */
    area('GYM', '#f6d3d5', -7.6, 13, 9.4, 8, 7);
    const belts = [];
    [-10.4, -7.8].forEach(x => { box(1.2, 0.25, 2.4, '#39435a', x, 0.13, 12.2); belts.push(box(0.9, 0.03, 2.2, '#151924', x, 0.27, 12.2)); [-0.55, 0.55].forEach(dx => box(0.08, 1.3, 0.08, '#8b93a6', x + dx, 0.9, 13.2)); box(1.18, 0.3, 0.12, '#222838', x, 1.55, 13.25); });
    box(1.1, 0.05, 2.2, '#7c5cd6', -5, 0.09, 13.4); box(1.1, 0.05, 2.2, '#0f8b9d', -3.8 - 0.1, 0.09, 15.2);
    [0, 1, 2].forEach(i => { const x = -11.4 + i * 0.9; cyl(0.05, 0.05, 0.7, '#8b93a6', x, 0.3, 15.8).rotation.z = Math.PI / 2; [-0.35, 0.35].forEach(d => ball(0.2, '#222838', x + d, 0.3, 15.8)); });

    /* library */
    area('LIBRARY', '#ecdfc4', 0.2, 13, 5.8, 8, 8);
    box(2.2, 2.4, 0.5, '#8a5a3b', 0.25, 1.2, 10.1); ['#1a56db', '#c2643f', '#0f8b9d', '#7c5cd6', '#e8b04b'].forEach((c, i) => { [0.55, 1.25, 1.95].forEach((y, j) => box(0.26, 0.5, 0.2, c, -0.55 + ((i + j) % 5) * 0.4, y, 10.34)); });
    const bean = (x, z, c) => { const b = ball(0.75, c, x, 0.3, z); b.scale.y = 0.55; };
    bean(-1.7, 12.4, '#e8b04b'); bean(2.2, 12.4, '#4a7bd0');
    cyl(0.55, 0.55, 0.1, '#f7f3ea', 0.25, 0.55, 13.6); cyl(0.08, 0.2, 0.5, '#8b93a6', 0.25, 0.27, 13.6); ['#c9453b', '#1a56db', '#0f8b9d'].forEach((c, i) => box(0.46, 0.09, 0.34, c, 0.25, 0.65 + i * 0.09, 13.6).rotation.y = i * 0.4);

    /* garden */
    area('GARDEN', '#a5d596', 8.2, 13, 9.2, 8, 9);
    const water = new THREE.MeshStandardMaterial({ color: '#5fb4d8', roughness: 0.2 });
    cyl(1.6, 1.6, 0.14, '#c9ced8', 8.4, 0.12, 14.6); cyl(1.35, 1.35, 0.16, water, 8.4, 0.14, 14.6);
    const fish = ball(0.14, '#d9784f', 8.4, 0.24, 14.6); fish.scale.z = 2;
    const tree = (x, z) => { cyl(0.18, 0.24, 1.5, '#7a5233', x, 0.75, z); bush(1.05, '#3f9462', x, 2.1, z); bush(0.72, '#5cb57a', x + 0.55, 2.65, z + 0.2); bush(0.55, '#86cc85', x - 0.55, 2.55, z + 0.25); };
    tree(4.6, 16.2); tree(12.2, 16.2);
    [[10.6, 10.8]].forEach(([x, z]) => { box(2.8, 0.14, 0.8, '#8a5a3b', x, 0.62, z); box(2.8, 0.6, 0.12, '#8a5a3b', x, 1.05, z - 0.42); [-1.2, 1.2].forEach(d => box(0.14, 0.6, 0.7, '#4a5163', x + d, 0.3, z)); });
    ['#c9453b', '#e8b04b', '#b67ad0', '#ffffff'].forEach((c, i) => { for (let k = 0; k < 4; k++) ball(0.11, c, 4.3 + k * 0.45 + i * 0.1, 0.2, 10 + i * 0.35); });

    /* warm lights: pendants in the cafe, a floor lamp in the lounge, string lights over the garden */
    const glow = new THREE.MeshBasicMaterial({ color: '#ffe3a1' });
    const halo = canvasTex(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,130,.75)'); r.addColorStop(1, 'rgba(255,214,130,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    const shine = (x, y, z, k) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false })); sp.scale.set(k, k, 1); sp.position.set(x, y, z); scene.add(sp); };
    [17, 22.6].forEach(x => { box(0.03, 1.5, 0.03, '#4a5163', x, 4.25, -5).castShadow = false; const shade = cyl(0.16, 0.5, 0.36, '#e8784f', x, 3.4, -5); shade.castShadow = false; ball(0.15, glow, x, 3.2, -5).castShadow = false; shine(x, 3.1, -5, 1.7); });
    cyl(0.3, 0.34, 0.08, '#4a5163', 25.9, 0.06, 0); cyl(0.04, 0.04, 2.3, '#4a5163', 25.9, 1.2, 0); cyl(0.28, 0.48, 0.5, '#fff0cf', 25.9, 2.45, 0); shine(25.9, 2.35, 0, 2);
    [3.9, 12.9].forEach(x => cyl(0.06, 0.08, 3, '#8a5a3b', x, 1.5, 9.5));
    for (let i = 1; i < 14; i++) { const u = i / 14, x = 3.9 + u * 9, y = 3 - Math.sin(u * Math.PI) * 0.55; ball(0.09, glow, x, y, 9.5).castShadow = false; shine(x, y, 9.5, 0.55); }

    /* break spots: where, which way to face, what they do there */
    const spot = (x, z, rot, pose, text, y) => ({ x, z, rot, pose, text, y: y || 0, by: null });
    const SPOTS = [
      spot(15.7, -5, Math.PI / 2, 'sip', 'having coffee in the cafe', -0.05), spot(18.3, -5, -Math.PI / 2, 'sip', 'having coffee in the cafe', -0.05),
      spot(21.3, -5, Math.PI / 2, 'sip', 'enjoying a snack in the cafe', -0.05), spot(23.9, -5, -Math.PI / 2, 'sip', 'chatting over tea', -0.05),
      spot(17.6, 0.55, -0.5, 'sit', 'watching TV on the sofa', -0.12), spot(19, 0.55, -0.35, 'sip', 'relaxing on the sofa', -0.12), spot(20.4, 0.55, -0.25, 'sit', 'laughing at a show', -0.12),
      spot(16.5, 9.2, Math.PI / 2, 'paddle', 'playing ping pong'), spot(22.3, 9.2, -Math.PI / 2, 'paddle', 'playing ping pong'),
      spot(16, 13.6, 0.01, 'arcade', 'playing an arcade game'), spot(23.4, 12.4, 0, 'foos', 'playing table football'),
      spot(-10.4, 12.2, 0, 'run', 'running on the treadmill', 0.28), spot(-7.8, 12.2, 0, 'run', 'jogging on the treadmill', 0.28), spot(-5, 13.4, 0, 'yoga', 'stretching on a yoga mat', 0.08),
      spot(-1.7, 12.4, 0, 'read', 'reading in the library', -0.2), spot(2.2, 12.4, 0, 'read', 'reading in a bean bag', -0.2),
      spot(9.9, 10.9, 0, 'sit', 'getting fresh air on the garden bench', -0.04), spot(11.3, 10.9, 0, 'sip', 'having a drink in the garden', -0.04),
      spot(6.2, 14, 0.6, 'stand', 'watching the fish pond')
    ];
    /* the arcade player stands in front of the angled cabinet, facing it */
    Object.assign(SPOTS[9], { x: 16.75, z: 15.25, rot: 0.95 - Math.PI });
    SPOTS[10].z = 12.5;

    /* faces: drawn on canvas, swapped for blinking */
    function face(skin, mood, shut, glasses) {
      return canvasTex(256, 256, g => {
        g.clearRect(0, 0, 256, 256); g.strokeStyle = g.fillStyle = '#242a38'; g.lineCap = 'round';
        [88, 168].forEach(x => {
          if (shut) { g.lineWidth = 8; g.beginPath(); g.moveTo(x - 17, 112); g.quadraticCurveTo(x, mood === 'happy' ? 98 : 122, x + 17, 112); g.stroke(); }
          else { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, 112, 21, 25, 0, 0, 7); g.fill(); g.fillStyle = '#242a38'; g.beginPath(); g.arc(x, mood === 'working' ? 119 : 113, 12, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 4, mood === 'working' ? 115 : 108, 4, 0, 7); g.fill(); }
        });
        g.strokeStyle = '#3a2b25'; g.lineWidth = 9;
        const tilt = mood === 'problem' ? 14 : 0;
        g.beginPath(); g.moveTo(66, 72 + tilt); g.lineTo(108, 72 - tilt / 2); g.moveTo(148, 72 - tilt / 2); g.lineTo(190, 72 + tilt); g.stroke();
        g.fillStyle = 'rgba(232,110,110,.35)'; [62, 194].forEach(x => { g.beginPath(); g.arc(x, 156, 15, 0, 7); g.fill(); });
        g.strokeStyle = '#8a3b3b'; g.lineWidth = 9; g.beginPath();
        if (mood === 'happy') { g.moveTo(88, 166); g.quadraticCurveTo(128, 224, 168, 166); g.closePath(); g.fillStyle = '#8a3b3b'; g.fill(); }
        else if (mood === 'problem') { g.moveTo(100, 196); g.quadraticCurveTo(128, 168, 156, 196); }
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
    const SEATS = {
      Content: [[-9, -5.8], [-5, -5.8], [-9, -2.2], [-5, -2.2]],
      Growth: [[0.8, -5.8], [4.8, -5.8], [8.8, -5.8], [2.8, -2.2], [6.8, -2.2]],
      Tech: [[-9.6, 2.2], [-6, 2.2], [-2.4, 2.2], [-7.8, 5.8], [-4.2, 5.8]],
      Security: [[3, 3.8], [6.4, 3.8], [9.8, 3.8]]
    };

    const people = {}; const pickables = [];
    const used = {};
    STAFF.forEach((s, i) => {
      const [x, z] = SEATS[s.dept][used[s.dept] = (used[s.dept] ?? -1) + 1];
      const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
      const skin = SKIN[i % SKIN.length], hair = HAIR[(i * 5 + 2) % HAIR.length], shirt = SHIRT[s.dept];
      box(0.9, 0.16, 0.8, SHIRT[s.dept], 0, 0.62, -0.55, g); box(0.9, 1.1, 0.18, SHIRT[s.dept], 0, 1.24, -0.97, g); cyl(0.08, 0.08, 0.57, '#222838', 0, 0.31, -0.55, g);
      const man = new THREE.Group(); man.position.set(x, 0, z - 0.45); scene.add(man);
      const body = new THREE.Group(); man.add(body);
      capsule(0.34, 0.5, shirt, 0, 1.22, 0, body);
      const head = new THREE.Group(); head.position.set(0, 2.08, 0); body.add(head);
      ball(0.45, skin, 0, 0, 0, head);
      const cap = mesh(new THREE.SphereGeometry(0.48, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.36), hair, 0, 0.02, -0.02, head); cap.rotation.x = -0.28;
      if (i % 3 === 1) ball(0.2, hair, 0, 0.3, -0.38, head);
      if (i % 4 === 2) [-0.4, 0.4].forEach(dx => capsule(0.11, 0.45, hair, dx, -0.15, -0.14, head));
      [-0.45, 0.45].forEach(dx => ball(0.09, skin, dx, -0.02, 0, head));
      ball(0.055, skin, 0, -0.06, 0.45, head);
      const faceMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
      head.add(new THREE.Mesh(new THREE.SphereGeometry(0.456, 32, 24, Math.PI / 2 - 0.85, 1.7, Math.PI / 2 - 0.8, 1.6), faceMat));
      const arms = [-1, 1].map(side => {
        const a = new THREE.Group(); a.position.set(side * 0.4, 1.5, 0); body.add(a);
        capsule(0.1, 0.34, shirt, 0, -0.24, 0.04, a);
        capsule(0.085, 0.32, shirt, 0, -0.44, 0.28, a).rotation.x = Math.PI / 2;
        ball(0.1, skin, 0, -0.44, 0.52, a); return a;
      });
      const legs = [-1, 1].map(side => {
        const hip = new THREE.Group(); hip.position.set(side * 0.17, 0.78, 0); man.add(hip);
        capsule(0.13, 0.22, '#2f3a55', 0, -0.2, 0, hip);
        const knee = new THREE.Group(); knee.position.set(0, -0.39, 0); hip.add(knee);
        capsule(0.11, 0.22, '#2f3a55', 0, -0.17, 0, knee); box(0.24, 0.12, 0.38, '#1c2130', 0, -0.35, 0.07, knee);
        return { hip, knee };
      });
      const cup = cyl(0.1, 0.085, 0.2, '#ffffff', 0, -0.36, 0.58, arms[1]);
      const paddle = cyl(0.22, 0.22, 0.05, '#c9453b', 0, -0.34, 0.68, arms[1]); paddle.rotation.x = Math.PI / 2;
      const book = new THREE.Group(); book.position.set(0, 1.28, 0.62); book.rotation.x = -0.6; body.add(book); box(0.62, 0.05, 0.42, '#c2643f', 0, 0, 0, book); box(0.56, 0.03, 0.38, '#fbf7ee', 0, 0.04, 0, book);
      box(2.1, 0.13, 1, '#f0d6ad', 0, 0.98, 0.45, g);
      [[-0.95, 0.05], [0.95, 0.05], [-0.95, 0.85], [0.95, 0.85]].forEach(p => box(0.1, 0.95, 0.1, '#fffaf2', p[0], 0.48, p[1], g));
      box(0.7, 0.04, 0.3, '#c7ccd8', 0, 1.06, 0.12, g);
      const screenMat = new THREE.MeshStandardMaterial({ color: '#222838', emissive: '#000000' });
      const mon = new THREE.Group(); mon.position.set(0.72, 1.05, 0.45); mon.rotation.y = -0.65; g.add(mon);
      box(0.62, 0.42, 0.05, '#222838', 0, 0.34, 0, mon); box(0.54, 0.34, 0.02, screenMat, 0, 0.34, -0.04, mon); box(0.54, 0.34, 0.02, screenMat, 0, 0.34, 0.032, mon); box(0.08, 0.14, 0.06, '#222838', 0, 0.07, 0, mon);
      cyl(0.09, 0.08, 0.19, shirt, -0.72, 1.14, 0.5, g);
      const lampMat = new THREE.MeshBasicMaterial({ color: '#8b95a7' });
      const lamp = mesh(new THREE.OctahedronGeometry(0.16), lampMat, 0, 3.0, 0, man); lamp.castShadow = false;
      const ring = mesh(new THREE.TorusGeometry(0.85, 0.055, 8, 48), new THREE.MeshBasicMaterial({ color: '#1a56db' }), 0, 0.11, 0, man); ring.rotation.x = Math.PI / 2; ring.visible = false; ring.castShadow = false;
      const words = s.name.split(' ');
      const tag = textPlane(words.length > 2 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : words, 2.1, 0.74, '#ffffff', '#1a2235', 33); tag.position.set(0, 0.55, 1.12); tag.rotation.x = -0.45; g.add(tag);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.9, 1.2), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, 1.45, 0); hit.userData.id = s.id; man.add(hit); pickables.push(hit);
      const deskHit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.4), hit.material); deskHit.position.set(0, 0.7, 0.55); deskHit.userData.id = s.id; g.add(deskHit); pickables.push(deskHit);
      people[s.id] = { id: s.id, group: g, home: { x, z: z - 0.45, deskZ: z }, skin, glasses: i % 5 === 3, man, body, head, arms, legs, cup, paddle, book, faceMat, screenMat, lamp, lampMat, ring,
        state: null, faces: null, mood: null, phase: i * 1.7, mode: 'desk', spot: null, path: [], trail: [], until: 0, order: i };
    });

    function setFace(p, mood) {
      if (p.mood === mood) return;
      p.mood = mood;
      if (p.faces) p.faces.forEach(t => t.dispose());
      p.faces = [face(p.skin, mood, false, p.glasses), face(p.skin, mood, true, p.glasses)];
      p.faceMat.map = p.faces[0]; p.faceMat.needsUpdate = true;
    }

    /* breaks: only staff with nothing running and nothing broken may leave the desk */
    const mayRest = p => p.state === 'done' || p.state === 'oncall';
    const restFor = p => (p.state === 'oncall' ? 70 : 35) + Math.random() * 30;
    const deskFor = p => (p.state === 'oncall' ? 12 : 30) + Math.random() * 30;
    function freeSpot() { const f = SPOTS.filter(s => !s.by); return f[Math.floor(Math.random() * f.length)]; }
    /* walk along the aisles: behind the chair, out to the corridor at x 12.6, then to the spot */
    function route(p, s) {
      const back = p.home.deskZ - 1.7, pts = [[p.home.x, back], [12.6, back]];
      if (s.z > 8) pts.push([12.6, 8], [s.x, 8]);
      else if (s.x > 13) pts.push([12.6, s.z > -2 ? s.z + 1.4 : s.z + 2], [s.x, s.z > -2 ? s.z + 1.4 : s.z + 2]);
      pts.push([s.x, s.z]); return pts;
    }
    function leave(p, instant) {
      const s = freeSpot(); if (!s) return;
      s.by = p.id; p.spot = s; p.trail = [[p.home.x, p.home.z], ...route(p, s)];
      if (instant || still) arrive(p); else { p.path = p.trail.slice(1); p.mode = 'go'; }
      onMove(p.id);
    }
    function arrive(p) { const s = p.spot; p.mode = 'break'; p.path = []; p.man.position.set(s.x, s.y, s.z); p.man.rotation.y = s.rot; p.until = now + restFor(p); setFace(p, s.pose === 'read' ? 'done' : 'happy'); }
    function goHome(p, instant) {
      if (p.mode === 'desk' || p.mode === 'back') return;
      const walked = p.trail.slice(0, p.trail.length - p.path.length);
      if (p.spot) { p.spot.by = null; p.spot = null; }
      if (instant || still) return sit(p);
      p.path = walked.reverse(); p.mode = 'back'; setFace(p, p.state); onMove(p.id);
    }
    function sit(p) { p.mode = 'desk'; p.path = []; p.man.position.set(p.home.x, 0, p.home.z); p.man.rotation.y = 0; p.until = now + deskFor(p); setFace(p, p.state); onMove(p.id); }

    let now = 0, placed = false;
    function setState(p, state) {
      p.state = state;
      p.lampMat.color.set(STATE[state].col);
      p.screenMat.emissive.set({ working: '#3d7bff', done: '#1f6f4a', problem: '#a32222', oncall: '#000000', unknown: '#4b3d80' }[state]);
      if (!mayRest(p)) goHome(p, !placed);
      if (p.mode === 'desk') setFace(p, state);
    }

    function pose(p, name, k) {
      const [l, r] = p.legs, [a, b] = p.arms;
      p.legs.forEach(g => { g.hip.rotation.set(0, 0, 0); g.knee.rotation.set(0, 0, 0); });
      a.rotation.set(0, 0, 0); b.rotation.set(0, 0, 0); p.body.position.set(0, Math.sin(k * 1.8) * 0.018, 0); p.body.rotation.set(0, 0, 0);
      p.head.rotation.set(0, Math.sin(k * 0.55) * 0.22, 0);
      p.cup.visible = name === 'sip'; p.paddle.visible = name === 'paddle'; p.book.visible = name === 'read';
      const seated = () => p.legs.forEach(g => { g.hip.rotation.x = -1.45; g.knee.rotation.x = 1.45; });
      const swing = (speed, amount) => { const v = Math.sin(k * speed) * amount; l.hip.rotation.x = v; r.hip.rotation.x = -v; l.knee.rotation.x = Math.max(0, -v); r.knee.rotation.x = Math.max(0, v); a.rotation.x = -v * 0.8; b.rotation.x = v * 0.8; p.body.position.y = Math.abs(Math.cos(k * speed)) * 0.07; };
      if (name === 'walk') swing(8, 0.6);
      else if (name === 'run') { swing(11, 0.85); p.body.rotation.x = 0.1; }
      else if (name === 'sit') { seated(); p.head.rotation.x = Math.sin(k * 2.4) > 0.9 ? -0.22 : 0; }
      else if (name === 'sip') { seated(); const sip = Math.max(0, Math.sin(k * 0.9) - 0.55) * 2.2; b.rotation.x = -sip * 0.95; b.rotation.z = -sip * 0.38; p.head.rotation.x = -sip * 0.12; }
      else if (name === 'read') { seated(); a.rotation.x = b.rotation.x = -0.25; p.head.rotation.set(0.3, Math.sin(k * 1.3) * 0.1, 0); }
      else if (name === 'paddle') { const h = Math.sin(k * 3.6); b.rotation.x = -0.35 - h * 0.55; b.rotation.y = h * 0.5; p.body.position.x = Math.sin(k * 1.8) * 0.2; p.head.rotation.y = 0; }
      else if (name === 'arcade' || name === 'foos') { a.rotation.x = -0.15 + Math.sin(k * 15) * 0.1; b.rotation.x = -0.15 + Math.cos(k * 13) * 0.1; p.body.position.x = Math.sin(k * 2.7) * 0.07; if (Math.sin(k * 0.7) > 0.93) { a.rotation.x = b.rotation.x = -2.5; } }
      else if (name === 'yoga') { const u = (Math.sin(k * 0.9) + 1) / 2; a.rotation.z = -u * 2.3; b.rotation.z = u * 2.3; a.rotation.x = b.rotation.x = -0.2; l.hip.rotation.z = -0.16; r.hip.rotation.z = 0.16; p.head.rotation.y = 0; }
      else if (name === 'stand') { p.head.rotation.x = 0.18; }
      else { /* at the desk */
        seated();
        if (p.state === 'working') { a.rotation.x = Math.sin(k * 13) * 0.12; b.rotation.x = -a.rotation.x; p.head.rotation.x = 0.12 + Math.sin(k * 3) * 0.03; }
        if (p.state === 'problem') { p.head.rotation.y = Math.sin(k * 5) * 0.2; a.rotation.x = -1.5 + Math.sin(k * 6) * 0.25; }
      }
    }

    /* camera: whole office, a room, or following one person */
    const VIEWS = { all: [7.2, 3.6, 1], desks: [0, 0, 0.6], cafe: [20, -5.4, 0.34], lounge: [20, 2.4, 0.34], games: [19.8, 11.4, 0.38], gym: [-7.6, 13.4, 0.34], library: [0.2, 13.4, 0.3], garden: [8.4, 13, 0.34] };
    let az = 0, zoom = 1, dirty = true, view = 'all', follow = null;
    const look = new THREE.Vector3(7, 0, 3.6), want = new THREE.Vector3(), eye = new THREE.Vector3();
    function aim(snap) {
      const a = camera.aspect, wide = Math.max(44, 66 / Math.max(a, 0.55));
      let r, ang = az, lift = 0.72, back = 0.72;
      if (follow) {
        const m = follow.man; want.set(m.position.x, 1.35, m.position.z);
        r = (a < 1 ? 9.5 : 7.5); lift = 0.38; back = 0.92; ang = az + (follow.mode === 'break' ? Math.max(-1.1, Math.min(1.1, follow.spot.rot * 0.65)) : 0);
      } else { const v = VIEWS[view]; want.set(v[0], view === 'all' ? 0.9 : 0.2, v[1]); r = view === 'all' ? wide : wide * v[2]; if (view !== 'all') { lift = 0.62; back = 0.8; } }
      r *= zoom;
      eye.set(want.x + Math.sin(ang) * r * back, want.y + r * lift, want.z + Math.cos(ang) * r * back);
      if (snap || still) { camera.position.copy(eye); look.copy(want); camera.lookAt(look); }
      dirty = true;
    }
    function glide() { camera.position.lerp(eye, 0.08); look.lerp(want, 0.08); camera.lookAt(look); }
    /* keep desk close-ups clear of colleagues sitting in front */
    function clearView() {
      signs.forEach(sp => { sp.visible = !follow; });
      const s = follow && follow.mode === 'desk' ? follow.home : null;
      Object.values(people).forEach(p => { const hide = s && p !== follow && p.mode === 'desk' && p.home.z > s.z + 0.5 && Math.abs(p.home.x - s.x) < 5; p.man.visible = !hide; p.group.visible = !(s && p.home.z > s.z + 0.5 && Math.abs(p.home.x - s.x) < 5); });
    }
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

    let prev = null;
    function frame(ms) {
      requestAnimationFrame(frame);
      if (!visible()) { prev = null; return; }
      const dt = prev === null ? 0 : Math.min(0.1, (ms - prev) / 1000); prev = ms; now += dt;
      if (still) { if (dirty) { Object.values(people).forEach(p => { if (p.faces) pose(p, p.mode === 'break' ? p.spot.pose : 'desk', 1.2 + p.phase); }); renderer.render(scene, camera); dirty = false; } return; }
      const t = ms / 1000;
      Object.values(people).forEach(p => {
        if (!p.faces) return;
        const k = t + p.phase;
        if (p.mode === 'desk' && mayRest(p) && now > p.until && follow !== p) leave(p);
        else if (p.mode === 'break' && now > p.until && follow !== p) goHome(p);
        if (p.mode === 'go' || p.mode === 'back') {
          let step = 3.2 * dt;
          while (p.path.length && step > 0) {
            const [tx, tz] = p.path[0], dx = tx - p.man.position.x, dz = tz - p.man.position.z, d = Math.hypot(dx, dz);
            if (d <= step) { p.man.position.x = tx; p.man.position.z = tz; step -= d; p.path.shift(); }
            else { p.man.position.x += dx / d * step; p.man.position.z += dz / d * step; p.man.rotation.y = Math.atan2(dx, dz); step = 0; }
          }
          p.man.position.y = 0;
          if (!p.path.length) { if (p.mode === 'go') arrive(p); else sit(p); if (follow === p) aim(); onMove(p.id); }
        }
        pose(p, p.mode === 'break' ? p.spot.pose : p.mode === 'desk' ? 'desk' : 'walk', k);
        const blink = (k % 4.3) < 0.14 ? 1 : 0;
        if (p.faceMat.map !== p.faces[blink]) p.faceMat.map = p.faces[blink];
        p.screenMat.emissiveIntensity = p.mode !== 'desk' ? 0.2 : p.state === 'working' ? 0.8 + Math.sin(k * 8) * 0.25 : 0.7;
        p.lamp.rotation.y = k * 1.5; p.lamp.position.y = 3.0 + Math.sin(k * 2.2) * 0.07;
        p.lamp.scale.setScalar(p.state === 'problem' ? 1.2 + Math.sin(k * 7) * 0.25 : 1);
      });
      /* living details */
      const rally = Math.sin(t * 1.8);
      ping.position.set(19.4 + rally * 2.1, 1.16 + Math.abs(Math.cos(t * 3.6)) * 0.55, 9.2 + Math.sin(t * 1.1) * 0.5);
      tvMat.color.setHSL((t * 0.04) % 1, 0.55, 0.55);
      arcadeScreens.forEach((m, i) => m.color.setHSL((t * 0.25 + i * 0.4) % 1, 0.7, 0.55));
      belts.forEach((b, i) => { b.position.y = 0.27 + Math.sin(t * 30 + i) * 0.004; });
      fish.position.set(8.4 + Math.cos(t * 0.6) * 0.85, 0.24, 14.6 + Math.sin(t * 0.6) * 0.85); fish.rotation.y = -t * 0.6;
      if (follow) aim(); glide();
      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);

    return {
      resize,
      update(list) {
        list.forEach(v => setState(people[v.id], v.state));
        if (!placed) { /* open the doors mid-day: some are already on break */
          placed = true;
          Object.values(people).forEach(p => { if (mayRest(p) && (p.state === 'oncall' || p.order % 2 === 0)) { leave(p, true); p.until = now + 10 + Math.random() * 60; } else p.until = now + 4 + Math.random() * 25; });
        }
        dirty = true;
      },
      focus(id) { const p = people[id]; if (p) { follow = p; zoom = 1; az = 0; if (p.mode === 'break') p.until = Math.max(p.until, now + 20); clearView(); aim(); } },
      select(id) { Object.entries(people).forEach(([k, p]) => { p.ring.visible = k === id; }); dirty = true; },
      where(id) { const p = people[id]; if (!p) return ''; return p.mode === 'break' ? 'Right now: ' + p.spot.text + '.' : p.mode === 'go' ? 'Right now: walking off for a break.' : p.mode === 'back' ? 'Right now: heading back to the desk.' : 'Right now: at the desk.'; },
      control(c) { if (VIEWS[c]) { view = c; follow = null; zoom = 1; az = 0; clearView(); } if (c === 'left') az = Math.max(-0.75, az - 0.25); if (c === 'right') az = Math.min(0.75, az + 0.25); if (c === 'in') zoom = Math.max(0.5, zoom - 0.12); if (c === 'out') zoom = Math.min(1.3, zoom + 0.12); aim(); }
    };
  }
})();
