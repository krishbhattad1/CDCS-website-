(() => {
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const NS = 'http://www.w3.org/2000/svg';
const svg = (t, a = {}, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.append(e); return e; };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- content ---------- */
const FEATURES = [
  ['01', 'Raft Consensus', 'Five active nodes and two standby nodes keep an odd-sized quorum. The cluster agrees on every write before it is committed, which rules out split-brain.', 'hashicorp/raft'],
  ['02', 'Reed-Solomon Erasure Coding', 'Data is split into 4 data shards and 2 parity shards, each verified with a checksum. The cluster survives node failures without the storage cost of full replication.', '4+2 shards'],
  ['03', 'PebbleDB + 2Q Eviction', 'Each node stores data on disk with PebbleDB and evicts entries with a 2Q policy. Moving from BadgerDB lowered read latency.', 'PebbleDB'],
  ['04', 'gRPC with Leader-Following', 'Clients follow the Raft leader automatically using NOT_LEADER hints, and retry with backoff when a request fails.', 'gRPC'],
  ['05', 'Singleflight + TTL', 'A custom hybrid cache with sharding, TTL jitter, retry with backoff, negative caching, and circuit breaking. Singleflight collapses duplicate requests into one, which prevents cache stampedes under load.', 'singleflight'],
];
const METRICS = [
  ['5-node', 'Raft Quorum', 'An odd-sized quorum rules out split-brain.'],
  ['4+2', 'Erasure Coding', 'Survives the loss of up to 2 nodes without losing data.'],
  ['0', 'Single Points of Failure', 'Leader failover is automatic, so the cluster stays available.'],
  ['2', 'Staleness Policies', 'Choose StrictNoStale or ToleratesStale for each key.'],
  ['TBD', 'Read Latency (P99)', 'How quickly reads complete at the 99th percentile under sustained load.', 1],
  ['TBD', 'Throughput', 'Operations per second the cluster can sustain.', 1],
  ['TBD', 'Leader Election Time', 'How long the cluster takes to recover after a leader failure.', 1],
  ['TBD', 'Cache Hit Ratio', 'Hit ratio under singleflight stampede tests.', 1],
];
const SHOTS = [
  ['dashboard-1.png', 'CDCS Cluster Dashboard showing Raft control plane nodes and metrics'],
  ['dashboard-2.png', 'CDCS dashboard showing the Live 2Q Cache Inspector and stored files'],
  ['dashboard-3.png', 'CDCS dashboard showing physical storage plane status and consensus log ledger'],
];
if ($('#feat')) $('#feat').innerHTML = FEATURES.map(f => `<article class="feat rv" tabindex="0"><div class="ic">${f[0]}</div><h3>${f[1]}</h3><p>${f[2]}</p><span class="pill">${f[3]}</span></article>`).join('');
if ($('#metrics')) $('#metrics').innerHTML = METRICS.map(m => `<article class="m rv${m[3] ? ' pending' : ''}"><div class="mt"><span class="ms">${m[0]}</span>${m[3] ? '<span class="mp">to be<br>measured</span>' : '<span style="color:var(--blue)">&#10003;</span>'}</div><h3>${m[1]}</h3><p>${m[2]}</p></article>`).join('');
$$('.pad h2, .sub, .doccard, .arch, .carousel, .lede, .pager a').forEach(e => e.classList.add('rv'));

/* ---------- isometric cluster ---------- */
(() => {
  if (!$('#iso')) return;
  const TW = 52, TH = 26, P = (x, y, z = 0) => [(x - y) * TW, (x + y) * TH - z];
  const pts = a => a.map(p => p.join(',')).join(' ');
  const NODES = [
    { id: 'T', at: [0, 0], s: 1.5, h: 78, tone: 'lime', label: 'Node 1' },
    { id: 'S1', at: [3, -2], s: 1, h: 52, tone: 'navy', sb: 1, label: 'Standby node 1' },
    { id: 'S2', at: [-2, 3], s: 1, h: 52, tone: 'violet', sb: 1, label: 'Standby node 2' },
    { id: 'C', at: [3, 3], s: 1.5, h: 78, tone: 'blue-n', label: 'Node 3' },
    { id: 'R', at: [6, 0], s: 1.5, h: 78, tone: 'teal', label: 'Node 2' },
    { id: 'L', at: [0, 6], s: 1.5, h: 78, tone: 'purple', label: 'Node 4' },
    { id: 'B', at: [6, 6], s: 1.5, h: 78, tone: 'sun', label: 'Node 5' },
  ];
  const PADC = { lime: '#d9eb7a', teal: '#9fe9cf', 'blue-n': '#a9c3ff', purple: '#cdb6f5', sun: '#ffe39a', navy: '#b7c6f0', violet: '#d6c5f2' };
  const ACTIVE = ['T', 'R', 'C', 'L', 'B'], ELECTION = ['C', 'T', 'R', 'B', 'L'];
  const V = { T: [0, 0], R: [6, 0], B: [6, 6], L: [0, 6], C: [3, 3], S1: [3, -2], S2: [-2, 3], M1: [3, 0], M2: [6, 3], M3: [3, 6], M4: [0, 3] };
  const E = [['T', 'M1'], ['M1', 'R'], ['R', 'M2'], ['M2', 'B'], ['B', 'M3'], ['M3', 'L'], ['L', 'M4'], ['M4', 'T'], ['C', 'M1'], ['C', 'M2'], ['C', 'M3'], ['C', 'M4'], ['S1', 'M1'], ['S2', 'M4']];
  const alive = Object.fromEntries(NODES.map(n => [n.id, true]));
  const up = v => !(v in alive) || alive[v];
  let leader = 'C', healT, electT, lastUser = 0;

  const route = (from, to) => {
    if (!up(from) || !up(to)) return null;
    const q = [[from]], seen = new Set([from]);
    while (q.length) {
      const path = q.shift(), last = path.at(-1);
      if (last === to) return path;
      for (const [a, b] of E) { const n = a === last ? b : b === last ? a : null; if (n && !seen.has(n) && up(n)) { seen.add(n); q.push([...path, n]); } }
    }
    return null;
  };
  const pathD = ids => ids.map((id, i) => (i ? 'L' : 'M') + P(...V[id]).join(' ')).join(' ');

  const root = $('#iso');
  const defs = svg('defs', {}, root);
  const rg = svg('radialGradient', { id: 'fade', cx: 0, cy: 150, r: 400, gradientUnits: 'userSpaceOnUse' }, defs);
  svg('stop', { offset: 0, 'stop-color': '#fff' }, rg); svg('stop', { offset: 1, 'stop-color': '#fff', 'stop-opacity': 0 }, rg);
  const mask = svg('mask', { id: 'mk', maskUnits: 'userSpaceOnUse', x: -420, y: -175, width: 840, height: 555 }, defs);
  svg('rect', { x: -420, y: -175, width: 840, height: 555, fill: 'url(#fade)' }, mask);
  const grid = svg('g', { mask: 'url(#mk)' }, root);
  for (let k = -4; k <= 10; k++) {
    let a = P(k, -4), b = P(k, 10); svg('line', { class: 'g', x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, grid);
    a = P(-4, k); b = P(10, k); svg('line', { class: 'g', x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, grid);
  }
  const pads = {};
  for (const n of NODES) {
    const [gx, gy] = n.at, r = n.s / 2 + .7;
    pads[n.id] = svg('polygon', { class: 'pad-p', style: `--p:${PADC[n.tone]}`, points: pts([P(gx - r, gy - r), P(gx + r, gy - r), P(gx + r, gy + r), P(gx - r, gy + r)]) }, root);
  }
  const cores = E.map(([a, b]) => {
    const [ax, ay] = P(...V[a]), [bx, by] = P(...V[b]), at = { x1: ax, y1: ay, x2: bx, y2: by };
    svg('line', { class: 'cond', ...at }, root);
    return { a, b, el: svg('line', { class: 'core', ...at }, root) };
  });
  const dyn = svg('g', {}, root);
  const cubes = {};
  for (const n of NODES) {
    const [gx, gy] = n.at, h = n.h, hs = n.s / 2, x0 = gx - hs, x1 = gx + hs, y0 = gy - hs, y1 = gy + hs;
    const g = svg('g', { class: `node ${n.tone}${n.sb ? ' standby' : ''}`, role: 'button', tabindex: 0, 'aria-pressed': 'false' }, root);
    const b = svg('g', { class: 'body' }, g);
    svg('polygon', { class: 'lf', points: pts([P(x0, y1), P(x1, y1), P(x1, y1, h), P(x0, y1, h)].map((p, i) => i < 2 ? P([x0, x1][i], y1, 0) : P([x1, x0][i - 2], y1, h))) }, b);
    svg('polygon', { class: 'rt', points: pts([P(x1, y0, 0), P(x1, y1, 0), P(x1, y1, h), P(x1, y0, h)]) }, b);
    const nb = n.sb ? 2 : 3;
    for (let k = 1; k <= nb; k++) { const zc = h * k / (nb + 1), bh = h * .07, m = n.s * .1; svg('polygon', { class: 'band', points: pts([P(x0 + m, y1, zc - bh), P(x1 - m, y1, zc - bh), P(x1 - m, y1, zc + bh), P(x0 + m, y1, zc + bh)]) }, b); }
    const c = n.sb ? 2 : 4, mx = n.s * .14, cw = (n.s - mx * 2) / c, rh = h * .74 / c;
    for (let i = 0; i < c; i++) for (let j = 0; j < c; j++) {
      const ya = y0 + mx + i * cw + cw * .16, yb = y0 + mx + (i + 1) * cw - cw * .16, za = h * .13 + j * rh + rh * .16, zb = h * .13 + (j + 1) * rh - rh * .16;
      svg('polygon', { class: 'win', points: pts([P(x1, ya, za), P(x1, yb, za), P(x1, yb, zb), P(x1, ya, zb)]) }, b);
    }
    svg('polygon', { class: 'top', points: pts([P(x0, y0, h), P(x1, y0, h), P(x1, y1, h), P(x0, y1, h)]) }, b);
    const q = hs * .32;
    svg('polygon', { class: 'chip', points: pts([P(gx - q, gy - q, h), P(gx + q, gy - q, h), P(gx + q, gy + q, h), P(gx - q, gy + q, h)]) }, b);
    const t = () => toggle(n.id);
    g.addEventListener('click', t);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t(); } });
    g.style.setProperty('--d', (NODES.indexOf(n) * .12) + 's');
    cubes[n.id] = g;
  }

  const toggle = id => {
    alive[id] = !alive[id];
    clearTimeout(healT);
    lastUser = Date.now();
    healT = setTimeout(() => { NODES.forEach(n => alive[n.id] = true); update(); }, 7000);
    update();
  };
  const quorum = () => ACTIVE.filter(i => alive[i]).length >= 3;
  const update = () => {
    clearTimeout(electT);
    if (!(leader && alive[leader] && quorum())) {
      leader = null;
      electT = setTimeout(() => { leader = quorum() ? ELECTION.find(i => alive[i]) || null : null; draw(); }, 700);
    }
    draw();
  };
  const draw = () => {
    NODES.forEach(n => {
      const g = cubes[n.id];
      g.classList.toggle('down', !alive[n.id]); g.classList.toggle('leader', leader === n.id);
      pads[n.id].classList.toggle('down', !alive[n.id]);
      g.setAttribute('aria-pressed', String(!alive[n.id]));
      g.setAttribute('aria-label', `${n.label}${leader === n.id ? ', leader' : ''}${!alive[n.id] ? ', down' : ''}. Press to ${alive[n.id] ? 'take down' : 'bring back'}.`);
    });
    cores.forEach(c => c.el.classList.toggle('off', !up(c.a) || !up(c.b)));
    dyn.replaceChildren();
    if (leader && !reduced) {
      const ld = NODES.find(n => n.id === leader), [rx, ry] = P(...ld.at);
      svg('ellipse', { class: 'ring', cx: rx, cy: ry, rx: 150, ry: 75 }, dyn);
      NODES.filter(n => n.id !== leader).forEach((n, i) => {
        const p = route(leader, n.id); if (!p) return;
        const c = svg('circle', { class: 'pulse', r: 3.6, opacity: 0 }, dyn), begin = (i * .17).toFixed(2) + 's';
        svg('animateMotion', { dur: '2.4s', begin, repeatCount: 'indefinite', path: pathD(p) }, c);
        svg('animate', { attributeName: 'opacity', values: '0;1;1;0', keyTimes: '0;.1;.85;1', dur: '2.4s', begin, repeatCount: 'indefinite' }, c);
      });
    }
  };
  draw();
  // ambient show: a node drops out now and then, the leader moves, everything heals
  if (!reduced) setInterval(() => {
    if (document.hidden || Date.now() - lastUser < 9000) return;
    const c = ACTIVE.filter(i => alive[i]); if (c.length < 5) return;
    const v = Math.random() < .5 ? leader || c[0] : c[Math.random() * c.length | 0];
    alive[v] = false; update();
    setTimeout(() => { alive[v] = true; update(); }, 2400);
  }, 5200);
})();

/* ---------- architecture diagram ---------- */
(() => {
  if (!$('#arch')) return;
  const COL = { client: '#5b8cff', control: '#9b82ff', backend: '#1fae6a', consensus: '#e75150', storage: '#e08a1e' };
  const LBL = { client: 'Client', control: 'Control plane', backend: 'Backend / RPC', consensus: 'Consensus & encoding', storage: 'Storage nodes' };
  const N = [
    ['dashboard', 40, 40, 200, 'Dashboard', 'Browser dashboard UI', 'client'], ['main', 40, 150, 200, 'Main', 'Boots backend + nodes', 'control'],
    ['backend', 470, 150, 200, 'Backend', 'HTTP handling', 'backend'], ['cdcs', 740, 150, 200, 'CDCS Client', 'gRPC client', 'backend'], ['proto', 740, 40, 200, 'Proto', 'gRPC service contract', 'backend'],
    ['raft', 780, 340, 210, 'Raft', 'Raft consensus', 'consensus'], ['rs', 490, 340, 230, 'Reed-Solomon', 'Encode / reconstruct 4+2', 'consensus'], ['cs', 490, 450, 230, 'Singleflight', 'First 4 of 6 shards win', 'consensus'],
    ['nodes', 40, 340, 200, 'Nodes', 'Storage nodes (×8)', 'storage'], ['server', 40, 450, 200, 'Server', 'Get / Put / Delete', 'storage'], ['engine', 40, 560, 200, 'PebbleDB', '2Q cache + disk storage', 'storage'],
  ];
  const by = Object.fromEntries(N.map(n => [n[0], n]));
  const Ed = [['dashboard', 'main'], ['main', 'backend'], ['main', 'nodes'], ['backend', 'cdcs'], ['cdcs', 'proto'], ['cdcs', 'rs'], ['rs', 'raft'], ['rs', 'cs'], ['cs', 'server', 'gRPC · Get/Put/Delete', 1], ['nodes', 'server'], ['server', 'engine']];
  const ctr = n => [n[1] + n[3] / 2, n[2] + 30];
  const root = $('#arch');
  root.innerHTML = '<div class="scroll"></div><div class="legend"></div>';
  const s = svg('svg', { viewBox: '0 0 1050 640', role: 'img', 'aria-label': 'CDCS system architecture diagram' }, $('.scroll', root));
  s.innerHTML = '<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5 0 10z" fill="#7a859c"/></marker></defs>' +
    '<rect class="zone" x="20" y="320" width="260" height="300" rx="16"/><text class="zl" x="34" y="312">STORAGE NODE PLANE</text>' +
    '<rect class="zone" x="470" y="320" width="560" height="220" rx="16"/><text class="zl" x="484" y="312">BACKEND, CONSENSUS &amp; ENCODING</text>';
  Ed.forEach(([f, t, label, bi], i) => {
    const [x1, y1] = ctr(by[f]), [x2, y2] = ctr(by[t]), mx = (x1 + x2) / 2, d = `M${x1} ${y1}C${mx} ${y1},${mx} ${y2},${x2} ${y2}`;
    svg('path', { class: 'edge', d, 'marker-end': 'url(#ar)', ...(bi ? { 'marker-start': 'url(#ar)' } : {}) }, s);
    const dur = 2.6 + (i % 4) * .4, begin = (i % 5) * .5 + 's', c = svg('circle', { class: 'pd', r: 3.5 }, s);
    if (!reduced) {
      svg('animateMotion', { dur: dur + 's', begin, repeatCount: 'indefinite', path: d }, c);
      svg('animate', { attributeName: 'opacity', values: '0;1;1;0', keyTimes: '0;.08;.92;1', dur: dur + 's', begin, repeatCount: 'indefinite' }, c);
    } else c.remove();
    if (label) { const t = svg('text', { class: 'el', x: mx, y: (y1 + y2) / 2 - 18, 'text-anchor': 'middle' }, s); t.textContent = label; }
  });
  N.forEach(([, x, y, w, title, sub, g]) => {
    const e = svg('g', { transform: `translate(${x},${y})` }, s);
    svg('rect', { class: 'nrect', width: w, height: 60, rx: 12, stroke: COL[g] }, e);
    svg('rect', { width: 6, height: 60, rx: 3, fill: COL[g] }, e);
    svg('text', { class: 'nt', x: 18, y: 25 }, e).textContent = title;
    svg('text', { class: 'ns', x: 18, y: 45 }, e).textContent = sub;
  });
  $('.legend', root).innerHTML = Object.keys(COL).map(g => `<span><i style="background:${COL[g]}"></i>${LBL[g]}</span>`).join('');
})();

/* ---------- carousel ---------- */
(() => {
  if (!$('#vp')) return;
  const vp = $('#vp'), car = $('#car');
  SHOTS.forEach(([src, alt], i) => { const im = new Image(); im.src = src; im.alt = alt; im.loading = i ? 'lazy' : 'eager'; vp.prepend(im); });
  const imgs = $$('img', vp).reverse(), dots = $('#dots');
  let cur = 0, hover = false, x0 = null;
  dots.innerHTML = imgs.map((_, i) => `<button aria-label="Show image ${i + 1}"></button>`).join('');
  const go = i => {
    cur = (i + imgs.length) % imgs.length;
    imgs.forEach((im, k) => im.classList.toggle('on', k === cur));
    $$('button', dots).forEach((b, k) => b.classList.toggle('on', k === cur));
    $('#count').textContent = `${String(cur + 1).padStart(2, '0')} / ${String(imgs.length).padStart(2, '0')}`;
  };
  $('.prev').onclick = () => go(cur - 1); $('.next').onclick = () => go(cur + 1);
  $$('button', dots).forEach((b, i) => b.onclick = () => go(i));
  car.onmouseenter = car.onfocusin = () => hover = true; car.onmouseleave = car.onfocusout = () => hover = false;
  vp.addEventListener('pointerdown', e => x0 = e.clientX);
  vp.addEventListener('pointerup', e => { if (x0 !== null && Math.abs(e.clientX - x0) > 40) go(cur + (e.clientX < x0 ? 1 : -1)); x0 = null; });
  car.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') go(cur - 1); if (e.key === 'ArrowRight') go(cur + 1); });
  if (!reduced) setInterval(() => !hover && !document.hidden && go(cur + 1), 5000);
  go(0);
})();

/* ---------- nav, reveal, scroll ---------- */
(() => {
  const nav = $('#nav'), bar = $('.progress'), top = $('#top'), menu = $('#menu'), mob = $('#mobile');
  const onScroll = () => {
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    nav.classList.toggle('scrolled', y > 24); top.classList.toggle('show', y > innerHeight * .7);
    bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  top.onclick = () => scrollTo({ top: 0, behavior: 'smooth' });
  menu.onclick = () => { const o = mob.classList.toggle('open'); menu.setAttribute('aria-expanded', o); };
  $$('a', mob).forEach(a => a.addEventListener('click', () => { mob.classList.remove('open'); menu.setAttribute('aria-expanded', false); }));
  const rv = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); rv.unobserve(e.target); } }), { threshold: .12 });
  $$('.rv').forEach((e, i) => { e.style.transitionDelay = (e.matches('.feat,.m,.xcard') ? (i % 4) * 70 : 0) + 'ms'; rv.observe(e); });
})();

})();
