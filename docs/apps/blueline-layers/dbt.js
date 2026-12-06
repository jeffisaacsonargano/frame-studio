/* Blueline layer: dbt build. Real output of a dbt build (run_results.json): test badges on every warehouse table and a replay
   of the build in its real order and timing, slowed down so it can be watched. Data: blueline-models/<model>-dbt.json,
   written by blueline/stack/dbt_to_blueline.py. */
(function () {
  if (!window.BL) return;
  const SLOW = 10; /* replay at a tenth of real speed */
  const ST = { pass: ['#eefdee', '#094f09', '#19b729'], warn: ['#fff8e5', '#7a5d11', '#f3b921'], fail: ['#fff0f2', '#740c19', '#d02b41'] };
  const css = document.createElement('style'); css.id = 'bl-dbt-css';
  css.textContent = '.g.dbt-on .box.dbt-q{opacity:.22}.box.dbt-run .t{stroke:#0355f3;stroke-width:2.6;stroke-dasharray:4 3;animation:run .6s linear infinite}' +
    '.box.dbt-ok .t{stroke:#19b729;stroke-width:2}.box.dbt-wn .t{stroke:#f3b921;stroke-width:2.4}.box.dbt-er .t{stroke:#d02b41;stroke-width:2.6}' +
    '.dbtb{cursor:pointer}.dbtb text{font-size:8px;font-weight:500}.g.dbt-on .dbtb{opacity:.25}.g.dbt-on .dbtb.on{opacity:1}' +
    '.dbt-ctl{display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px}.dbt-clock{font:500 13px/20px monospace;min-width:56px;font-variant-numeric:tabular-nums}' +
    '.dbt-gantt{display:flex;flex-direction:column;gap:2px;margin-top:8px}.dbt-g{display:grid;grid-template-columns:120px minmax(0,1fr);gap:8px;align-items:center;font-size:12px;line-height:16px;border:0;background:none;padding:2px 0;text-align:left;color:#020d23;cursor:pointer}' +
    '.dbt-g:hover{background:rgba(2,13,35,.04)}.dbt-g span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dbt-bar{position:relative;height:12px;background:rgba(2,13,35,.04);border-radius:2px}' +
    '.dbt-bar i{position:absolute;top:2px;height:8px;border-radius:2px;min-width:2px}.dbt-g:focus-visible{outline:0;box-shadow:0 0 0 3px #95b9ff}' +
    '@media(prefers-reduced-motion:reduce){.box.dbt-run .t{animation:none}}';
  document.head.appendChild(css);
  const L = { id: 'dbt', name: 'dbt build', data: null, t: -1, raf: 0, t0: 0 };
  const esc = (s) => BL.esc(s == null ? '' : String(s));
  const testState = (d) => d.tests.some((x) => x[1] === 'fail' || x[1] === 'error') ? 'fail' : d.tests.some((x) => x[1] === 'warn') ? 'warn' : 'pass';
  L.load = async () => {
    L.data = null; L.t = -1;
    try { const r = await fetch(BL.modelFile('dbt')); if (!r.ok) return; const j = await r.json(); const ns = {};
      Object.keys(j.nodes || {}).forEach((id) => { if (BL.by[id]) ns[id] = j.nodes[id]; }); j.nodes = ns; L.data = j; } catch (e) { L.data = null; }
  };
  const ids = () => Object.keys(L.data.nodes).filter((id) => L.data.nodes[id].s != null).sort((a, b) => L.data.nodes[a].s - L.data.nodes[b].s);
  L.ctl = () => {
    if (!L.data || !Object.keys(L.data.nodes).length) return '<span class="small">No dbt build for this model</span>';
    const s = L.data.run.status || {}, built = (s.success || 0), n = Object.keys(L.data.nodes).length;
    return '<span class="dbt-ctl"><button class="button button-secondary" id="dbt-play">' + (L.raf ? 'Stop' : 'Replay the dbt build') + '</button>' +
      '<span class="dbt-clock" id="dbt-clock">' + (L.t >= 0 ? L.t.toFixed(2) + ' s' : '') + '</span>' +
      '<span class="small">' + esc(L.data.run.cmd) + ' &middot; ' + L.data.run.len + ' s &middot; ' + built + ' built &middot; ' + (s.pass || 0) + ' tests pass' + (s.warn ? ' &middot; ' + s.warn + ' warn' : '') + (s.fail || s.error ? ' &middot; ' + ((s.fail || 0) + (s.error || 0)) + ' fail' : '') + (n < built ? ' (' + n + ' in this model)' : '') + '</span>' +
      '<button class="button button-ghost" id="dbt-gantt">Run timeline</button></span>';
  };
  L.drawAxo = ({ P, iso, pt }) => {
    if (!L.data) return {}; const floors = {};
    Object.keys(L.data.nodes).forEach((id) => { const p = P[id], d = L.data.nodes[id]; if (!p || !d.tests.length) return; const v = ST[testState(d)], q = iso(p.x + 12, p.y + 2, p.z + BL.HEIGHT[BL.by[id].k] + 8);
      floors[p.f] = (floors[p.f] || '') + '<g class="dbtb bl-hit" data-dbt="' + id + '" transform="translate(' + pt(q) + ')"><title>' + esc(BL.by[id].n + ': ' + d.tests.length + ' tests, ' + d.tests.filter((x) => x[1] === 'pass').length + ' pass') + '</title><circle r="6" fill="' + v[0] + '" stroke="' + v[2] + '" stroke-width="1.2"/><text y="3" text-anchor="middle" fill="' + v[1] + '">' + d.tests.length + '</text></g>'; });
    return { floors };
  };
  function apply(svg) {
    if (!svg || !L.data) return; const g = svg.querySelector('.g'), on = L.t >= 0; if (g) g.classList.toggle('dbt-on', on);
    svg.querySelectorAll('.box').forEach((el) => { const d = L.data.nodes[el.dataset.id]; const q = on && d && d.s != null && L.t < d.s, r = on && d && d.s != null && L.t >= d.s && L.t < d.e, k = on && d && d.e != null && L.t >= d.e;
      const w = k && d.tests.length && L.t >= d.e + 0.02 ? testState(d) : '';
      el.classList.toggle('dbt-q', !!(on && (!d || q))); el.classList.toggle('dbt-run', !!r); el.classList.toggle('dbt-ok', !!k && w !== 'warn' && w !== 'fail'); el.classList.toggle('dbt-wn', w === 'warn'); el.classList.toggle('dbt-er', w === 'fail'); });
    svg.querySelectorAll('.dbtb').forEach((el) => { const d = L.data.nodes[el.dataset.dbt]; el.classList.toggle('on', on && d.e != null && L.t >= d.e); });
    const c = document.getElementById('dbt-clock'); if (c) c.textContent = on ? Math.min(L.t, L.data.run.len).toFixed(2) + ' s' : '';
  }
  function stop() { cancelAnimationFrame(L.raf); if (L.raf && BL.camera) BL.camera.release(); L.raf = 0; L.camAt = 0; L.camKey = ''; const b = document.getElementById('dbt-play'); if (b) b.textContent = 'Replay the dbt build'; }
  function tick(now) {
    if (!BL.on('dbt') || BL.sheet !== 'axo' || !BL.svg) { stop(); return; }
    L.t = (now - L.t0) / 1000 / SLOW; apply(BL.svg); follow(now);
    if (L.t > L.data.run.len + 0.15) { stop(); setTimeout(() => { if (!L.raf) { L.t = -1; apply(BL.svg); } }, 2500); return; }
    L.raf = requestAnimationFrame(tick);
  }
  /* the camera follows the tables being built: at most one move every 1.4 s so it glides instead of twitching */
  function follow(now) {
    if (!BL.camera || now - (L.camAt || 0) < 1400) return; const run = ids().filter((id) => { const d = L.data.nodes[id]; return L.t >= d.s - 0.02 && L.t < d.e + 0.03; }); if (!run.length) return;
    const key = run.join(','); if (key === L.camKey) return; const first = !L.camAt; L.camKey = key; L.camAt = now; BL.camera.follow(run, { fresh: first, pad: 90, minW: 520, dur: 1300 });
  }
  function play() { if (L.raf) { stop(); L.t = -1; apply(BL.svg); return; } L.t0 = performance.now(); L.t = 0; L.raf = requestAnimationFrame(tick); const b = document.getElementById('dbt-play'); if (b) b.textContent = 'Stop'; }
  function gantt() {
    const len = L.data.run.len || 1, list = ids();
    BL.side('<div class="kind"><span class="chip">dbt build</span><span class="small">' + esc(new Date(L.data.run.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</span></div>' +
      '<div style="font-size:22px;line-height:32px;font-weight:500">Run timeline</div><p style="margin:0">' + list.length + ' tables built in ' + len + ' s, in dependency order: seeds first, then staging views, then the marts Pigment imports.</p>' +
      '<div class="dbt-gantt">' + list.map((id) => { const d = L.data.nodes[id], v = ST[d.tests.length ? testState(d) : 'pass'], x = d.s / len * 100, w = Math.max(0.6, (d.e - d.s) / len * 100);
        return '<button class="dbt-g" data-go="' + id + '"><span>' + esc(BL.by[id].n) + '</span><span class="dbt-bar"><i style="left:' + x.toFixed(2) + '%;width:' + w.toFixed(2) + '%;background:' + (d.layer === 'seed' || d.layer === 'ref' ? '#2a8fb5' : d.layer === 'marts' ? '#0355f3' : '#95b9ff') + ';box-shadow:inset 0 -2px 0 ' + v[2] + '"></i></span></button>'; }).join('') + '</div>' +
      '<p class="small" style="margin:0">Bar colour: seeds, staging views, marts. The line under a bar is its test result. ' + esc(L.data.note) + '</p>' +
      (L.data.exposures && L.data.exposures.length ? '<div><div class="col-title">Read by Pigment (dbt exposures)</div>' + L.data.exposures.map((x) => '<p style="margin:4px 0 0">' + esc(x.n) + (x.id && BL.by[x.id] ? ' &rarr; ' + BL.bnBtn(BL.by[x.id]) : '') + '<br><span class="small">' + x.from.filter((f) => BL.by[f]).map((f) => esc(BL.by[f].n)).join(', ') + '</span></p>').join('') + '</div>' : ''));
  }
  L.bind = ({ fig }) => {
    if (!L.data || !BL.on('dbt')) { stop(); L.t = -1; return; }
    const b = document.getElementById('dbt-play'); if (b) b.onclick = play;
    const g = document.getElementById('dbt-gantt'); if (g) g.onclick = gantt;
    if (fig) fig.addEventListener('click', (e) => { const m = e.target.closest('.dbtb'); if (m) { e.stopPropagation(); BL.select(m.dataset.dbt); } }, true);
    if (L.raf) { const pb = document.getElementById('dbt-play'); if (pb) pb.textContent = 'Stop'; }
  };
  L.paint = (svg) => apply(svg);
  BL.add(L);
})();
