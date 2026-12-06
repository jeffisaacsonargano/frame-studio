/* Blueline layer: Time and jobs. Time as the fourth dimension of the exploded view: a 24-hour clock, the orchestration
   jobs that fire through the day (NetSuite, Fivetran, dbt, Pigment imports, Claude), data flowing from what each job reads
   to what it writes, a freshness tint on every block and a cautious marker on blocks that lag.
   Data: blueline-models/<model>-time.json (sample schedule). Animation is drawn from the layer's own clock on every frame,
   so it keeps moving while the host re-draws the whole drawing during tours. */
(function () {
  if (!window.BL) return;
  const DAY = 1440, BASE = 45, SLOW = 5; /* playback in day-minutes per second: about 40 s for the day, slower while a daily job runs */
  const TOOLS = { NetSuite: '--k-ext', 'File drop': '--k-ext', Fivetran: '--k-wh', dbt: '--k-wh', 'Pigment import': '--k-txn', Claude: '--k-ai' };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = document.createElement('style'); css.id = 'bl-time-css';
  css.textContent = '.blt-ctl{display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px}.blt-ctl input[type=range]{width:200px}' +
    '.blt-clock{font:500 14px/20px var(--font-mono,monospace);font-variant-numeric:tabular-nums;color:#020d23;min-width:44px}' +
    '.blt-run{display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center}.blt-run .small{white-space:nowrap}' +
    'button.blt-job{display:inline-flex;align-items:center;gap:6px;border:0;border-radius:5000px;padding:4px 8px;font:500 12px/16px var(--font-sans,sans-serif);background:rgba(2,13,35,.04);color:#020d23;cursor:pointer;white-space:nowrap}' +
    'button.blt-job:hover{box-shadow:inset 0 0 0 1px #0355f3}button.blt-job:focus-visible{outline:0;box-shadow:0 0 0 3px #95b9ff}' +
    '.blt-dot{width:8px;height:8px;border-radius:50%;background:var(--tc,#0355f3);flex-shrink:0;display:inline-block}' +
    '.blt-f,.blt-o{pointer-events:none}.blt-tag{pointer-events:auto;cursor:pointer}.blt-tag rect{fill:#fff;stroke:rgba(2,13,35,.14)}.blt-tag text{font-size:10px;fill:#020d23}.blt-tag .tm{fill:#5a657a;font-family:monospace}' +
    '.blt-tag:hover rect{stroke:#0355f3}.blt-lag circle{fill:#fff8e5;stroke:#f3b921;stroke-width:1.3}.blt-lag text{font-size:9px;font-weight:500;fill:#7a5d11}.blt-lag line{stroke:#f3b921;stroke-width:1}' +
    '.g.hl .blt-f,.g.proc .blt-f,.g.vw .blt-f{opacity:.35}' +
    '.blt-kv{display:grid;grid-template-columns:88px minmax(0,1fr);gap:4px 12px;font-size:13px;line-height:20px;margin:0}.blt-kv dt{color:#5a657a}.blt-kv dd{margin:0}' +
    '.blt-list{display:flex;flex-direction:column;border:1px solid rgba(2,13,35,.08);border-radius:4px}' +
    '.blt-row{display:grid;grid-template-columns:48px minmax(0,1fr) auto;gap:12px;align-items:center;padding:8px 12px;border:0;border-bottom:1px solid rgba(2,13,35,.08);background:none;text-align:left;font:400 13px/20px var(--font-sans,sans-serif);color:#020d23;cursor:pointer}' +
    '.blt-row:last-child{border-bottom:0}.blt-row:hover{background:rgba(2,13,35,.04)}.blt-row.on{background:#f0f5ff}.blt-row:focus-visible{outline:0;box-shadow:0 0 0 3px #95b9ff}' +
    '.blt-row .tm{font:400 12px/16px var(--font-mono,monospace);color:#5a657a}.blt-side{display:flex;flex-direction:column;gap:8px;border-top:1px solid rgba(2,13,35,.08);padding-top:12px}' +
    '.chip.ok{background:#eefdee;color:#094f09}.blt-title{font-size:22px;line-height:32px;font-weight:500;margin:0}';
  document.head.appendChild(css);

  const L = { id: 'time', name: 'Time and jobs', data: null, jobs: [], t: 6 * 60 + 5, playing: false, raf: 0, last: 0, stepAt: 0, runKey: '', card: '' };
  const esc = (s) => BL.esc(s);
  const hm = (m) => { m = Math.round(((m % DAY) + DAY) % DAY) % DAY; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const clock = (m) => m >= DAY ? '24:00' : hm(Math.floor(m));
  const toMin = (s) => { const p = String(s).split(':'); return (+p[0]) * 60 + (+p[1] || 0); };
  const ago = (d) => { d = Math.max(0, Math.round(d)); if (d < 1) return 'just now'; if (d < 60) return d + ' min ago'; if (d < DAY) return Math.floor(d / 60) + ' h ' + (d % 60 ? d % 60 + ' min ' : '') + 'ago'; const n = Math.round(d / DAY); return n + (n === 1 ? ' day' : ' days') + ' ago'; };
  const inn = (d) => { d = Math.max(0, Math.round(d)); if (d < 60) return 'in ' + d + ' min'; return 'in ' + Math.floor(d / 60) + ' h' + (d % 60 ? ' ' + d % 60 + ' min' : ''); };
  const toolChip = (tool) => '<span class="chip" style="--tc:var(' + (TOOLS[tool] || '--color-primary-50') + ')"><i class="blt-dot"></i>' + esc(tool) + '</span>';
  const frequent = (j) => !!(j.schedule.every && j.schedule.every <= 60);

  /* ---------- schedule: every job's runs from a week back to the end of the sample day, in minutes from today 00:00 ---------- */
  function build(data) {
    const by = BL.by, jobs = (data.jobs || []).map((j) => Object.assign({}, j, { reads: (j.reads || []).filter((id) => by[id]), writes: (j.writes || []).filter((id) => by[id]), runs: [], skipped: [] }));
    const byId = {}; jobs.forEach((j) => { byId[j.id] = j; });
    const add = (j, s) => j.runs.push({ s, e: s + (j.dur || 1) });
    jobs.forEach((j) => { const sc = j.schedule || {};
      if (j.prev) add(j, -j.prev.daysAgo * DAY + toMin(j.prev.at));
      if (sc.every) { const sk = (sc.skip || []).map(toMin); for (let s = (sc.offset || 0) - DAY; s < DAY; s += sc.every) { if (s >= 0 && sk.includes(s)) { j.skipped.push(s); continue; } add(j, s); } }
      if (sc.at && Array.isArray(sc.at)) sc.at.forEach((a) => { add(j, toMin(a) - DAY); add(j, toMin(a)); });
      if (sc.weekly) { j.expect = toMin(sc.at); add(j, toMin(sc.actual || sc.at)); } });
    for (let pass = 0; pass < 4; pass++) jobs.forEach((j) => { const sc = j.schedule || {}, tr = byId[sc.after]; if (!tr || j.done) return; if (tr.schedule.after && !tr.done) return;
      tr.runs.filter((r) => r.s >= 0).forEach((r) => add(j, r.e + (sc.delay || 0))); j.done = true; });
    jobs.forEach((j) => { j.runs.sort((a, b) => a.s - b.s); delete j.done;
      j.pairs = []; j.writes.forEach((w) => { let rs = j.reads.filter((r) => (by[w].deps || []).includes(r)); if (!rs.length) rs = j.reads; rs.forEach((r) => j.pairs.push([r, w])); }); });
    const writers = {}; jobs.forEach((j) => j.writes.forEach((w) => { (writers[w] = writers[w] || []).push(j); }));
    return { jobs, byId, writers };
  }
  const running = (j, t) => j.runs.find((r) => r.s <= t && t < r.e && r.s >= 0);
  const lastDone = (j, t) => { let r = null; j.runs.forEach((x) => { if (x.e <= t) r = x; }); return r; };
  const lastStart = (j, t) => { let r = null; j.runs.forEach((x) => { if (x.s <= t) r = x; }); return r; };
  const nextStart = (j, t) => j.runs.find((x) => x.s > t && x.s < DAY);
  const active = (t) => L.jobs.filter((j) => !j.schedule.live && running(j, t));

  /* freshness: minutes since a block was last written at time t (null when nothing refreshes it), and whether it lags */
  function state(t) {
    const W = L.S.writers, age = {}, lag = {}, by = BL.by;
    const own = (id) => { const ws = W[id]; if (!ws) return undefined; if (ws.every((j) => j.static)) return null; let a = Infinity;
      ws.forEach((j) => { if (j.schedule.live) { a = 0; return; } const r = lastDone(j, t); if (r) a = Math.min(a, t - r.e);
        if (j.lagAfter && r && t - r.e > j.lagAfter) lag[id] = j;
        if (j.expect != null && t >= j.expect + (j.grace || 0) && !(r && r.s >= 0)) lag[id] = j; });
      return a === Infinity ? null : a; };
    const get = (id, seen) => { if (id in age) return age[id]; let a = own(id);
      if (a === undefined) { a = null; if (!seen.has(id)) { seen.add(id); (by[id].deps || []).forEach((d) => { const x = get(d, seen); if (x != null) a = a == null ? x : Math.min(a, x); }); } }
      age[id] = a; return a; };
    BL.M.nodes.forEach((n) => get(n.id, new Set()));
    return { age, lag };
  }
  const strength = (a) => a == null ? 0 : Math.max(0, 1 - Math.log(1 + a / 5) / Math.log(1 + 10080 / 5));

  /* ---------- drawing ---------- */
  const f1 = (v) => v.toFixed(1);
  function ring(iso, cx, cy, z, r) { let d = ''; for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, q = iso(cx + r * Math.cos(a), cy + r * Math.sin(a), z); d += (i ? 'L' : 'M') + f1(q[0]) + ',' + f1(q[1]); } return d + 'Z'; }
  const bez = (p, u) => { const v = 1 - u; return [0, 1].map((k) => v * v * v * p[0][k] + 3 * v * v * u * p[1][k] + 3 * v * u * u * p[2][k] + u * u * u * p[3][k]); };
  function floorOp() { const op = {}, svg = BL.svg; if (svg) svg.querySelectorAll('.floor').forEach((g) => { const v = parseFloat(g.style.opacity); op[g.dataset.f] = isNaN(v) ? 1 : v; }); return op; }
  function draw(iso) {
    const out = { floors: {}, overlay: '' }; if (!L.S) return out;
    const P = BL.AXO.pos, H = BL.HEIGHT, by = BL.by, t = L.t, now = performance.now(), still = reduced(), st = state(t), op = floorOp();
    BL.AXO.floors.forEach((f, i) => { out.floors[i] = ''; });
    const top = (id) => { const p = P[id]; return iso(p.x + 7, p.y + 7, p.z + H[by[id].k]); };
    const face = (id) => { const p = P[id], z = p.z + H[by[id].k]; return [iso(p.x, p.y, z), iso(p.x + 14, p.y, z), iso(p.x + 14, p.y + 14, z), iso(p.x, p.y + 14, z)].map((q) => f1(q[0]) + ',' + f1(q[1])).join(' '); };
    /* freshness tint on the top face: fresh is strong blue, stale fades to nothing */
    BL.M.nodes.forEach((n) => { const p = P[n.id]; if (!p) return; const s = strength(st.age[n.id]); if (s < 0.03) return;
      out.floors[p.f] += '<polygon points="' + face(n.id) + '" style="fill:#0355f3;fill-opacity:' + (0.05 + 0.4 * s).toFixed(3) + ';stroke:#0355f3;stroke-opacity:' + (0.15 + 0.6 * s).toFixed(3) + ';stroke-width:.8;stroke-linejoin:round"/>'; });
    /* lagging blocks: a cautious pin above the box */
    Object.keys(st.lag).forEach((id) => { const p = P[id]; if (!p) return; const z = p.z + H[by[id].k], a = iso(p.x + 12, p.y + 2, z), b = iso(p.x + 12, p.y + 2, z + 16);
      out.floors[p.f] += '<g class="blt-lag"><line x1="' + f1(a[0]) + '" y1="' + f1(a[1]) + '" x2="' + f1(b[0]) + '" y2="' + f1(b[1] + 6) + '"/><circle cx="' + f1(b[0]) + '" cy="' + f1(b[1]) + '" r="6"/><text x="' + f1(b[0]) + '" y="' + f1(b[1] + 3) + '" text-anchor="middle">!</text></g>'; });
    /* running jobs: pulse what they write, flow along a curve from what they read */
    let tags = '';
    active(t).forEach((j, ji) => { const r = running(j, t), soft = frequent(j), prog = (t - r.s) / Math.max(0.5, r.e - r.s);
      j.writes.forEach((w) => { const p = P[w]; if (!p) return; const z = p.z + H[by[w].k], ph = still ? 0.5 : ((now / 1400) + ji * 0.23) % 1;
        out.floors[p.f] += '<polygon points="' + face(w) + '" style="fill:none;stroke:#0355f3;stroke-width:2;stroke-linejoin:round"/>' +
          '<path d="' + ring(iso, p.x + 7, p.y + 7, z, 9 + ph * 13) + '" style="fill:none;stroke:#0355f3;stroke-width:1.4;stroke-opacity:' + (still ? 0.5 : (1 - ph) * 0.9).toFixed(2) + '"/>'; });
      j.pairs.forEach(([a, b], k) => { const A = P[a], B = P[b]; if (!A || !B) return; const pa = top(a); let c1, c2, pb;
        if (A.f !== B.f) { pb = iso(B.x + 7, B.y + 7, B.z); const h = (pa[1] - pb[1]) * 0.5; c1 = [pa[0], pa[1] - h]; c2 = [pb[0], pb[1] + h]; }
        else { pb = top(b); const lift = 26 + Math.min(40, Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) * 0.35); c1 = [pa[0], pa[1] - lift]; c2 = [pb[0], pb[1] - lift]; }
        const o = Math.max(op[A.f] == null ? 1 : op[A.f], op[B.f] == null ? 1 : op[B.f]), pts = [pa, c1, c2, pb];
        const d = 'M' + f1(pa[0]) + ',' + f1(pa[1]) + 'C' + f1(c1[0]) + ',' + f1(c1[1]) + ' ' + f1(c2[0]) + ',' + f1(c2[1]) + ' ' + f1(pb[0]) + ',' + f1(pb[1]);
        out.overlay += '<path d="' + d + '" style="fill:none;stroke:#0355f3;stroke-linecap:round;stroke-width:' + (soft ? 1.1 : 1.6) + ';stroke-opacity:' + ((soft ? 0.3 : 0.5) * o).toFixed(2) + '"/>';
        if (still) { out.overlay += '<path d="' + d + '" style="fill:none;stroke:#0355f3;stroke-width:1.6;stroke-dasharray:4 6;stroke-opacity:' + (0.8 * o).toFixed(2) + '"/>'; return; }
        for (let q = 0; q < 3; q++) { const u = ((now / (soft ? 900 : 1300)) + q / 3 + k * 0.17) % 1, c = bez(pts, u), fade = Math.sin(Math.PI * u);
          out.overlay += '<circle cx="' + f1(c[0]) + '" cy="' + f1(c[1]) + '" r="' + (soft ? 1.8 : 2.4) + '" style="fill:#0355f3;fill-opacity:' + (fade * o).toFixed(2) + '"/>'; } });
      /* a small tag on the first written block for the jobs that do not run every few minutes */
      const w0 = j.writes.find((w) => P[w]); if (!soft && w0) { const q = top(w0), label = j.tool + ' · ' + j.name, wd = 14 + label.length * 5.1 + 40;
        const o = op[P[w0].f] == null ? 1 : Math.max(0.35, op[P[w0].f]);
        tags += '<g class="blt-tag" data-tjob="' + j.id + '" transform="translate(' + f1(q[0] + 8) + ',' + f1(q[1] - 24) + ')" style="opacity:' + o.toFixed(2) + '"><title>' + esc(j.name + ', ' + Math.round(prog * 100) + '% done') + '</title><rect width="' + f1(wd) + '" height="18" rx="4"/>' +
          '<circle cx="9" cy="9" r="3.5" style="fill:var(' + (TOOLS[j.tool] || '--color-primary-50') + ')"/><text x="17" y="12.5">' + esc(label) + '</text><text class="tm" x="' + f1(wd - 6) + '" y="12.5" text-anchor="end">' + hm(r.s) + '</text></g>'; } });
    out.overlay += tags;
    return out;
  }

  /* ---------- the clock ---------- */
  const live = () => BL.on('time') && BL.sheet === 'axo' && BL.svg && document.contains(BL.svg) && L.S;
  function refresh() {
    const svg = BL.svg; if (!svg || !L.S) return; const o = draw(BL.iso);
    svg.querySelectorAll('.blt-f').forEach((g) => { g.innerHTML = o.floors[g.dataset.f] || ''; }); const ov = svg.querySelector('.blt-o'); if (ov) ov.innerHTML = o.overlay;
    const rg = document.getElementById('blt-range'); if (rg && document.activeElement !== rg) rg.value = Math.round(L.t);
    const ck = document.getElementById('blt-clock'); if (ck) ck.textContent = clock(L.t);
    const pb = document.getElementById('blt-play'); if (pb) pb.textContent = L.playing ? 'Pause' : 'Play the day';
    const act = active(L.t), key = act.map((j) => j.id).join(','); if (key !== L.runKey) { L.runKey = key; const el = document.getElementById('blt-run'); if (el) el.innerHTML = runHtml(act); follow(act); } if (!L.playing && L.camOn) follow(act);
    if (L.card && performance.now() - (L.cardAt || 0) > 250) { L.cardAt = performance.now(); cardSide(L.S.byId[L.card], true); }
  }
  function stop() { cancelAnimationFrame(L.raf); L.raf = 0; }
  /* while the day plays, the camera glides to the blocks the running jobs write, and back when nothing runs */
  function follow(act) {
    if (!BL.camera) return; const ids = []; if (L.playing) act.forEach((j) => (j.writes || []).forEach((w) => { if (BL.by[w] && ids.indexOf(w) < 0) ids.push(w); }));
    if (ids.length) { BL.camera.follow(ids, { fresh: !L.camOn, pad: 90, minW: 560, dur: 1300 }); L.camOn = true; } else if (L.camOn) { L.camOn = false; BL.camera.release({ dur: 1200 }); }
  }
  function kick() { if (!L.raf && live()) { L.last = performance.now(); L.raf = requestAnimationFrame(tick); } }
  function tick(now) {
    L.raf = 0; if (!live()) { L.playing = false; return; }
    const dt = Math.min(100, now - L.last) / 1000; L.last = now;
    if (L.playing) {
      if (reduced()) { if (now - L.stepAt > 1800) { L.stepAt = now; if (!jump()) L.playing = false; } }
      else { const rare = active(L.t).some((j) => !frequent(j)); L.t += dt * (rare ? SLOW : BASE); if (L.t >= DAY) { L.t = DAY; L.playing = false; } }
    }
    refresh();
    if (L.playing || (!reduced() && active(L.t).length)) L.raf = requestAnimationFrame(tick);
  }
  function jump() { /* next start of any job that does not run every 15 minutes */
    let best = null; L.jobs.forEach((j) => { if (j.schedule.live || (j.schedule.every && j.schedule.every <= 15)) return; const r = nextStart(j, L.t + 0.01); if (r && (!best || r.s < best)) best = r.s; });
    if (best == null) return false; L.t = best + 0.5; return true;
  }

  /* ---------- controls and side panel ---------- */
  function runHtml(act) {
    if (!act.length) return '<span class="small">No jobs running</span>';
    return act.map((j) => '<button class="blt-job" data-tjob="' + j.id + '" title="' + esc(j.tool + ', ' + j.cadence) + '"><i class="blt-dot" style="--tc:var(' + (TOOLS[j.tool] || '--color-primary-50') + ')"></i>' + esc(j.name) + '</button>').join('');
  }
  L.ctl = () => {
    if (!L.S) return '<span class="small">No job schedule for this model</span>';
    L.runKey = active(L.t).map((j) => j.id).join(',');
    return '<span class="blt-ctl"><button class="button button-secondary" id="blt-play">' + (L.playing ? 'Pause' : 'Play the day') + '</button>' +
      '<input type="range" id="blt-range" min="0" max="' + DAY + '" step="1" value="' + Math.round(L.t) + '" aria-label="Time of day">' +
      '<span class="blt-clock" id="blt-clock" aria-live="off">' + clock(L.t) + '</span>' +
      '<button class="button button-ghost" id="blt-next" title="Jump to the next job start (skips the 15-minute syncs)">Next job</button>' +
      '<span class="blt-run" id="blt-run">' + runHtml(active(L.t)) + '</span>' +
      '<button class="button button-ghost" id="blt-all">All jobs</button><span class="small">Sample schedule</span></span>';
  };
  function lastText(j, t) {
    if (j.schedule.live) return 'Continuous';
    const r = running(j, t); if (r) return 'Running since ' + hm(r.s) + ', ' + Math.round((t - r.s) / Math.max(0.5, r.e - r.s) * 100) + '% done';
    const d = lastDone(j, t); if (!d) return 'Not yet';
    if (d.s < -DAY) return Math.round(-Math.floor(d.s / DAY)) + ' days ago, at ' + hm(d.s);
    return (d.s >= 0 ? 'Today ' : 'Yesterday ') + hm(d.s) + ' (' + ago(t - d.e) + ')';
  }
  function nextText(j, t) {
    if (j.schedule.live) return 'Continuous';
    const r = nextStart(j, t); if (r) return 'Today ' + hm(r.s) + ' (' + inn(r.s - t) + ')';
    if (j.schedule.every || Array.isArray(j.schedule.at)) { const f = j.runs.find((x) => x.s >= 0); return f ? 'Tomorrow ' + hm(f.s) : 'Tomorrow'; }
    if (j.schedule.weekly) return 'Next ' + ({ Mon: 'Monday' }[j.schedule.weekly] || j.schedule.weekly) + ' ' + j.schedule.at;
    return j.next || 'Not scheduled';
  }
  function statusChip(j, t) {
    if (j.schedule.live) return '<span class="chip ok">Live</span>';
    if (running(j, t)) return '<span class="chip ok">Running now</span>';
    if (j.skipped.some((s) => t >= s && t < s + j.schedule.every)) return '<span class="chip warn">Run skipped</span>';
    if (j.expect != null && t >= j.expect + (j.grace || 0) && !j.runs.some((x) => x.s >= 0 && x.e <= t)) return '<span class="chip warn">Late: expected ' + hm(j.expect) + '</span>';
    return '<span class="chip">Idle</span>';
  }
  const chips = (ids) => ids.length ? '<div class="chips">' + ids.map((id) => BL.bnBtn(BL.by[id])).join('') + '</div>' : '<p class="small" style="margin:0">Nothing: the job writes from outside the model</p>';
  function cardSide(j, quiet) {
    if (!j) return; L.card = j.id; const t = L.t;
    const html = '<div class="kind"><span class="chip">Job</span><span class="small">Time and jobs &middot; sample schedule</span></div><h3 class="blt-title" data-bltj="' + j.id + '">' + esc(j.name) + '</h3>' +
      '<div class="chips">' + toolChip(j.tool) + statusChip(j, t) + '</div>' + (j.says ? '<p style="margin:0">' + esc(j.says) + '</p>' : '') +
      '<dl class="blt-kv"><dt>Clock</dt><dd>' + clock(t) + '</dd><dt>Schedule</dt><dd>' + esc(j.cadence || '') + '</dd>' + (j.schedule.live ? '' : '<dt>Runs for</dt><dd>About ' + (j.dur || 1) + ' min</dd>') +
      '<dt>Last run</dt><dd>' + esc(lastText(j, t)) + '</dd><dt>Next run</dt><dd>' + esc(nextText(j, t)) + '</dd></dl>' +
      (j.note ? '<p class="small" style="margin:0">' + esc(j.note) + '</p>' : '') +
      '<div><div class="col-title">Reads</div><div style="margin-top:4px">' + chips(j.reads) + '</div></div><div><div class="col-title">Writes</div><div style="margin-top:4px">' + chips(j.writes) + '</div></div>' +
      '<div class="row"><button class="button button-ghost" id="blt-all2">All jobs</button>' + (nextStart(j, t) ? '<button class="button button-ghost" data-tjump="' + j.id + '">Go to its next run</button>' : '') + '</div>';
    const sd = document.getElementById('side'); if (quiet && !(sd && sd.querySelector('[data-bltj="' + j.id + '"]'))) return;
    BL.side(html);
  }
  function listSide() {
    L.card = ''; const t = L.t, first = (j) => { const r = j.runs.find((x) => x.s >= 0); return j.schedule.live ? -1 : r ? r.s : DAY + 1; };
    const rows = L.jobs.slice().sort((a, b) => first(a) - first(b)).map((j) => { const f = first(j);
      return '<button class="blt-row' + (running(j, t) ? ' on' : '') + '" data-tjob="' + j.id + '"><span class="tm">' + (f < 0 ? 'live' : f > DAY ? '&ndash;' : hm(f)) + '</span><span>' + esc(j.name) + '<br><span class="small">' + esc(j.cadence || '') + '</span></span>' + '<i class="blt-dot" title="' + esc(j.tool) + '" style="--tc:var(' + (TOOLS[j.tool] || '--color-primary-50') + ')"></i></button>'; }).join('');
    BL.side('<div class="kind"><span class="chip">Jobs</span><span class="small">' + esc(L.data.day || '') + '</span></div><h3 class="blt-title">The day&rsquo;s jobs</h3>' +
      '<p class="small" style="margin:0">' + esc(L.data.sample || 'Sample schedule.') + '</p>' +
      '<div class="chips">' + Object.keys(TOOLS).map(toolChip).join('') + '</div><div class="blt-list">' + rows + '</div>' +
      '<p class="small" style="margin:0">Blocks are tinted by how recently they were refreshed: strong blue is fresh, faint is stale. Pigment blocks recalculate as soon as an import lands. A yellow pin marks a block that is late.</p>');
  }
  /* a block opened while the layer is on gets a short timing section under the host's card */
  function blockNote(id) {
    const n = BL.by[id], sd = document.getElementById('side'); if (!n || !sd || !L.S) return;
    const st = state(L.t), a = st.age[id], ws = L.S.writers[id] || [], lag = st.lag[id];
    const fresh = a == null ? (ws.length ? 'Holds still for the planning cycle' : 'Not refreshed by a scheduled job') : a === 0 ? 'Current (live)' : 'Refreshed ' + ago(a) + (ws.length ? '' : ', recalculated from its inputs');
    sd.insertAdjacentHTML('beforeend', '<div class="blt-side"><div class="col-title">Time and jobs &middot; ' + clock(L.t) + ' (sample)</div><p style="margin:0">' + esc(fresh) + '</p>' +
      (lag ? '<div class="chips"><span class="chip warn">' + esc(lag.lagNote || ('Late: last refresh ' + ago(a))) + '</span></div>' : '') +
      (ws.length ? '<div class="row" style="gap:4px">' + ws.map((j) => '<button class="blt-job" data-tjob="' + j.id + '"><i class="blt-dot" style="--tc:var(' + (TOOLS[j.tool] || '--color-primary-50') + ')"></i>' + esc(j.name) + ' &middot; ' + esc(nextText(j, L.t)) + '</button>').join('') + '</div>' : '') + '</div>');
  }

  document.addEventListener('click', (e) => {
    if (!L.S || !BL.on('time') || BL.sheet !== 'axo') return; const tg = e.target;
    const job = tg.closest('[data-tjob]'); if (job && !job.closest('svg')) { cardSide(L.S.byId[job.dataset.tjob]); return; }
    if (tg.closest('#blt-play')) { if (!L.playing && L.t >= DAY) L.t = 0; L.playing = !L.playing; L.stepAt = 0; kick(); refresh(); return; }
    if (tg.closest('#blt-next')) { L.playing = false; if (!jump()) { L.t = 0; jump(); } refresh(); kick(); return; }
    if (tg.closest('#blt-all') || tg.closest('#blt-all2')) { listSide(); return; }
    const tj = tg.closest('[data-tjump]'); if (tj) { const j = L.S.byId[tj.dataset.tjump], r = j && nextStart(j, L.t); if (r) { L.playing = false; L.t = r.s + 0.5; refresh(); kick(); cardSide(j); } return; }
    const go = tg.closest('[data-go]'), box = tg.closest('svg .box'); const id = go ? go.dataset.go : box ? box.dataset.id : ''; if (id) { L.card = ''; blockNote(id); }
  });
  document.addEventListener('pointerdown', (e) => { const tg = e.target.closest && e.target.closest('.blt-tag'); if (!tg || !L.S) return; e.stopPropagation(); cardSide(L.S.byId[tg.dataset.tjob]); }, true);
  document.addEventListener('input', (e) => { if (e.target.id !== 'blt-range' || !L.S) return; L.t = +e.target.value; refresh(); kick(); });

  L.load = async (M) => {
    stop(); L.playing = false; L.data = null; L.S = null; L.jobs = []; L.card = '';
    try { const r = await fetch(BL.modelFile('time')); if (!r.ok) return; L.data = await r.json(); L.S = build(L.data); L.jobs = L.S.jobs; } catch (e) { L.data = null; L.S = null; }
  };
  L.drawAxo = ({ iso, floors }) => {
    if (!L.S) return {}; const o = draw(iso), fl = {};
    floors.forEach((f, i) => { fl[i] = '<g class="blt-f" data-f="' + i + '">' + (o.floors[i] || '') + '</g>'; });
    return { floors: fl, overlay: '<g class="blt-o">' + o.overlay + '</g>' };
  };
  L.bind = () => { if (!BL.on('time')) { stop(); L.playing = false; return; } kick(); };
  BL.add(L);
})();
