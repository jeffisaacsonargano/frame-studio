/* Blueline layer: Explain a number. Plays a real number backwards through the model, one block at a time: the camera follows,
   each block shows its value, and a caption gives the formula with the numbers filled in, down to the source rows.
   Data: blueline-models/<model>-explain.json, written by blueline/build/pigment_to_blueline.py from values read in Pigment. */
(function () {
  if (!window.BL) return;
  const STEP_MS = 3400;
  const css = document.createElement('style'); css.id = 'bl-explain-css';
  css.textContent =
    '.g.xp-act .box,.g.xp-act .gbx{transition:opacity 200ms ease-in-out}.g.xp-act .box:not(.xp-on),.g.xp-act .gbx{opacity:.18}' +
    '.box.xp-on .t{stroke:#0355f3;stroke-width:1.8}.box.xp-cur .t{stroke:#0355f3;stroke-width:2.8}' +
    '.box.xp-cur{animation:xp-pulse 1.6s ease-in-out infinite}@keyframes xp-pulse{50%{filter:drop-shadow(0 0 6px rgba(3,85,243,.55))}}' +
    '.g.xp-act .edge,.g.xp-act .drop{opacity:.08}.g.xp-act .edge.xp-on,.g.xp-act .drop.xp-on{opacity:1;stroke:#0355f3}' +
    'svg .blk.xp-on rect{stroke:#0355f3;stroke-width:1.6}.xp-actp .blk:not(.xp-on){opacity:.25}' +
    '.xp-tag{cursor:pointer}.xp-tag rect{fill:#fff;stroke:rgba(3,85,243,.5);stroke-width:.8}.xp-tag text{font:500 8px sans-serif;fill:#020d23}' +
    '.xp-tag.cur rect{fill:#0355f3;stroke:#0355f3}.xp-tag.cur text{fill:#fff;font-size:10px}' +
    '.xp-next{fill:none;stroke:#0355f3;stroke-width:1.4;stroke-dasharray:3 5;animation:xp-dash 1s linear infinite}@keyframes xp-dash{to{stroke-dashoffset:-16}}' +
    '.xp-cap{position:absolute;left:12px;bottom:12px;width:min(360px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;background:#fff;border-radius:6px;padding:16px;display:flex;flex-direction:column;gap:8px;' +
    'box-shadow:0 1px 2px rgba(2,13,35,.08),0 8px 24px -8px rgba(2,13,35,.24);z-index:5;font-size:13px;line-height:20px;color:#020d23}' +
    '.xp-cap .xp-k{display:flex;justify-content:space-between;gap:8px;font-size:12px;line-height:16px;color:#5a657a}' +
    '.xp-cap .xp-v{font-size:20px;line-height:28px;font-weight:500;font-variant-numeric:tabular-nums}.xp-cap .xp-l{font-weight:500}' +
    '.xp-cap .xp-eq{font:400 12px/18px monospace;background:#f5f7fa;border-radius:4px;padding:8px 12px;overflow-wrap:anywhere}' +
    '.xp-cap .xp-b{display:flex;gap:8px;align-items:center}.xp-cap .xp-bar{height:2px;background:rgba(2,13,35,.08);border-radius:2px;overflow:hidden}' +
    '.xp-cap .xp-bar i{display:block;height:100%;background:#0355f3;transition:width 200ms ease-in-out}' +
    '.xp-list{display:flex;flex-direction:column;gap:8px}.xp-card{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;text-align:left;border:1px solid rgba(2,13,35,.08);' +
    'border-radius:4px;background:#fff;padding:12px 16px;cursor:pointer;font:inherit;color:inherit}.xp-card:hover{border-color:rgba(3,85,243,.4)}' +
    '.xp-card.on{border-color:#0355f3;box-shadow:inset 3px 0 0 #0355f3}.xp-card b{font-weight:500}.xp-card .v{font-weight:500;font-variant-numeric:tabular-nums}' +
    '.xp-card .s{grid-column:1/-1;color:#5a657a;font-size:12px;line-height:16px}.xp-card:focus-visible,.xp-st:focus-visible{outline:0;box-shadow:0 0 0 3px #95b9ff}' +
    '.xp-steps{display:flex;flex-direction:column;margin-top:8px;border-left:1px solid rgba(2,13,35,.12);margin-left:8px}' +
    '.xp-st{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:8px;align-items:baseline;border:0;background:none;text-align:left;padding:4px 8px;font:inherit;font-size:12px;line-height:16px;color:#5a657a;cursor:pointer}' +
    '.xp-st.done{color:#020d23}.xp-st.cur{color:#020d23;background:rgba(3,85,243,.06);border-radius:0 4px 4px 0;box-shadow:inset 2px 0 0 #0355f3}.xp-st .v{font-variant-numeric:tabular-nums}' +
    '.xp-rows{width:100%;border-collapse:collapse;font-size:12px;line-height:16px;margin-top:4px}.xp-rows th{text-align:left;font-weight:500;color:#5a657a;padding:4px 8px 4px 0;border-bottom:1px solid rgba(2,13,35,.08)}' +
    '.xp-rows td{padding:4px 8px 4px 0;border-bottom:1px solid rgba(2,13,35,.05);font-variant-numeric:tabular-nums}.xp-rows tr:last-child td{border-bottom:0}.xp-rows .n{text-align:right}' +
    '.xp-cap.narrow .xp-eq{display:none}.xp-cap{padding:12px 16px}' +
    '@media(prefers-reduced-motion:reduce){.box.xp-cur,.xp-next{animation:none}}';
  document.head.appendChild(css);

  const L = { id: 'explain', name: 'Explain a number', data: null, t: -1, i: -1, timer: 0, playing: false,
    icon: '<circle cx="7" cy="7" r="4.5"/><path d="M10.4 10.4L14 14"/><path d="M5.5 8.5V6M7 8.5V5M8.5 8.5V6.8"/>' };
  const esc = (s) => BL.esc(s == null ? '' : String(s));
  const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function fmt(v, f) {
    if (v == null || f === 'none') return '';
    const n = (x, d) => x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    switch (f) {
      case 'usd': return (v < 0 ? '−$' : '$') + n(Math.abs(v), 0);
      case 'usd2': return '$' + n(v, 2);
      case 'eur': return '€' + n(v, 0);
      case 'pct': return n(v * 100, 1) + '%';
      case 'rate': return n(v, 4);
      case 'rows': return n(v, 0) + (v === 1 ? ' row' : ' rows');
      case 'num': return n(v, Number.isInteger(v) ? 0 : 2);
      default: return String(v);
    }
  }
  const tr = () => (L.data && L.t >= 0 ? L.data.traces[L.t] : null);
  const active = () => !!tr() && L.i >= 0 && BL.on('explain');
  const known = (id) => id && BL.by[id];
  function seen() { const t = tr(), s = new Set(); if (!t) return s; t.steps.slice(0, L.i + 1).forEach((x) => { if (known(x.id)) s.add(x.id); }); return s; }

  L.load = async () => {
    stop(); L.data = null; L.t = -1; L.i = -1;
    try { const r = await fetch(BL.modelFile('explain')); if (!r.ok) return; L.data = await r.json(); } catch (e) { L.data = null; }
  };

  L.ctl = () => {
    if (!L.data || !L.data.traces.length) return '<span class="small">No numbers to explain for this model</span>';
    const t = tr();
    return '<span class="xp-ctl" style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap">' +
      '<button class="button button-secondary" id="xp-play">' + (L.playing ? 'Pause' : (t && L.i >= 0 && L.i < t.steps.length - 1 ? 'Resume' : 'Explain a number')) + '</button>' +
      (t ? '<button class="button button-ghost" id="xp-prev" aria-label="Previous step"' + (L.i <= 0 ? ' disabled' : '') + '>Back</button>' +
        '<button class="button button-ghost" id="xp-next" aria-label="Next step"' + (L.i >= t.steps.length - 1 ? ' disabled' : '') + '>Next</button>' +
        '<span class="small">' + (L.i + 1) + ' of ' + t.steps.length + '</span>' +
        '<button class="button button-ghost" id="xp-stop">Close</button>' : '') + '</span>';
  };

  L.pane = () => {
    if (!L.data || !L.data.traces.length) return '';
    const t = tr();
    const cards = L.data.traces.map((x, k) => '<button class="xp-card' + (k === L.t ? ' on' : '') + '" data-xp="' + k + '"><b>' + esc(x.title) + '</b><span class="v">' + esc(fmt(x.value, x.fmt)) + '</span>' +
      '<span class="s">' + esc(x.at) + '</span>' + (k === L.t ? '' : '<span class="s">' + esc(x.says) + '</span>') + '</button>' +
      (k === L.t && t ? '<div class="xp-steps">' + t.steps.map((s, j) => '<button class="xp-st' + (j < L.i ? ' done' : j === L.i ? ' cur' : '') + '" data-xs="' + j + '"><span>' + (j + 1) + '</span><span>' +
        esc(s.label) + (known(s.id) ? '<br><span class="small">' + esc(BL.by[s.id].n) + '</span>' : '') + '</span><span class="v">' + esc(fmt(s.value, s.fmt)) + '</span></button>').join('') + '</div>' : '')).join('');
    return BL.pane('explain', 'Explain a number', 'Real values read from Pigment, traced back to their sources', '<div class="xp-list">' + cards + '</div>' +
      '<p class="small" style="margin:8px 0 0">' + esc(L.data.note) + '</p>');
  };

  /* SVG: value tags on the blocks passed so far, a dashed lead to where the trace goes next */
  L.drawAxo = ({ P, iso, pt }) => {
    if (!active()) return {};
    const t = tr(), cur = t.steps[L.i], H = (id) => { const p = P[id]; return p.h != null ? p.h : BL.HEIGHT[BL.by[id].k]; };
    const top = (id, up) => { const p = P[id], w = p.w || 14, d = p.d || w; return iso(p.x + w / 2, p.y + d / 2, p.z + H(id) + (up || 0)); };
    let o = '';
    if (known(cur.id) && P[cur.id]) (cur.from || []).forEach((f) => { if (!known(f) || !P[f]) return; const a = top(cur.id), b = top(f), h = (b[1] - a[1]) * 0.5;
      o += '<path class="xp-next" d="M' + pt(a) + 'C' + pt([a[0], a[1] + h]) + ' ' + pt([b[0], b[1] - h]) + ' ' + pt(b) + '"/>'; });
    const done = new Set();
    t.steps.slice(0, L.i + 1).forEach((s, j) => {
      if (!known(s.id) || !P[s.id] || done.has(s.id + (j === L.i ? '*' : ''))) return; done.add(s.id + (j === L.i ? '*' : ''));
      const label = fmt(s.value, s.fmt) || (j === L.i ? s.label : ''); if (!label) return;
      const isCur = j === L.i, q = top(s.id, isCur ? 14 : 8), w = Math.max(28, label.length * (isCur ? 5.8 : 4.8) + 12), h = isCur ? 18 : 13;
      o += '<g class="xp-tag bl-hit' + (isCur ? ' cur' : '') + '" data-xid="' + s.id + '" transform="translate(' + pt(q) + ')"><title>' + esc(s.label + ': ' + BL.by[s.id].n) + '</title>' +
        '<rect x="' + (-w / 2).toFixed(1) + '" y="' + (-h).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h + '" rx="' + (h / 2) + '"/>' +
        '<text y="' + (-h / 2 + (isCur ? 3.5 : 3)).toFixed(1) + '" text-anchor="middle">' + esc(label) + '</text></g>';
    });
    return { overlay: o };
  };

  L.paint = (svg) => {
    if (!svg) return; const on = active(), g = svg.querySelector('.g'), s = on ? seen() : new Set(), t = tr(), cur = on ? t.steps[L.i].id : '';
    if (g) g.classList.toggle('xp-act', on); svg.classList.toggle('xp-actp', on && BL.sheet !== 'axo');
    svg.querySelectorAll('.box,.blk').forEach((el) => { const id = el.dataset.id; el.classList.toggle('xp-on', on && s.has(id)); el.classList.toggle('xp-cur', on && id === cur); });
    const em = (BL.DG && BL.DG.em) || {};
    svg.querySelectorAll('.edge,.drop').forEach((el) => { const e = em[el.dataset.e]; el.classList.toggle('xp-on', !!(on && e && (e.pairs || []).some((pr) => { const [a, b] = pr.split('>'); return s.has(a) && s.has(b); }))); });
  };

  function caption(fig) {
    const old = fig.querySelector('.xp-cap'); if (old) old.remove(); if (!active()) return;
    const t = tr(), s = t.steps[L.i], n = known(s.id) ? BL.by[s.id] : null, v = fmt(s.value, s.fmt);
    const d = document.createElement('div'); d.className = 'xp-cap' + (fig.clientWidth < 560 ? ' narrow' : ''); d.setAttribute('role', 'status'); d.setAttribute('aria-live', 'polite');
    d.innerHTML = '<div class="xp-k"><span>' + esc(t.title) + ' · ' + esc(t.at) + '</span><span>' + (L.i + 1) + ' / ' + t.steps.length + '</span></div>' +
      '<div class="xp-bar"><i style="width:' + ((L.i + 1) / t.steps.length * 100).toFixed(1) + '%"></i></div>' +
      '<div><span class="xp-l">' + esc(s.label) + '</span>' + (n ? ' <span class="small">' + BL.bn(n) + '</span>' : '') + '</div>' +
      (v ? '<div class="xp-v">' + esc(v) + '</div>' : '') + '<div class="xp-eq">' + esc(s.eq) + '</div>' +
      '<div class="xp-b"><button class="button button-ghost" data-xpc="prev"' + (L.i <= 0 ? ' disabled' : '') + '>Back</button>' +
      '<button class="button button-secondary" data-xpc="play">' + (L.playing ? 'Pause' : L.i >= t.steps.length - 1 ? 'Replay' : 'Play') + '</button>' +
      '<button class="button button-ghost" data-xpc="next"' + (L.i >= t.steps.length - 1 ? ' disabled' : '') + '>Next</button>' +
      '<span style="flex:1"></span><button class="button button-ghost" data-xpc="stop">Close</button></div>';
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-xpc]'); if (!b) return; e.stopPropagation();
      ({ prev: () => go(L.i - 1, false), next: () => go(L.i + 1, false), play: toggle, stop: close })[b.dataset.xpc](); });
    d.addEventListener('pointerdown', (e) => e.stopPropagation());
    fig.appendChild(d);
  }

  function side() {
    const t = tr(); if (!t) return; const s = t.steps[L.i], n = known(s.id) ? BL.by[s.id] : null, v = fmt(s.value, s.fmt);
    const rows = s.rows ? '<table class="xp-rows"><thead><tr>' + s.rows.cols.map((c, k) => '<th' + (k ? ' class="n"' : '') + '>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' +
      s.rows.data.map((r) => '<tr>' + r.map((c, k) => '<td' + (k ? ' class="n"' : '') + '>' + esc(typeof c === 'number' ? c.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: k > 1 ? 2 : 0 }) : c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>' : '';
    BL.side('<div class="kind"><span class="chip">Explain a number</span><span class="small">Step ' + (L.i + 1) + ' of ' + t.steps.length + '</span></div>' +
      '<div style="font-size:22px;line-height:32px;font-weight:500">' + esc(t.title) + ': ' + esc(fmt(t.value, t.fmt)) + '</div><p class="small" style="margin:0">' + esc(t.at) + '</p>' +
      '<p style="margin:0">' + esc(t.says) + '</p>' +
      '<div><div class="col-title">' + esc(s.label) + '</div>' + (n ? '<div style="margin-top:4px">' + BL.bnBtn(n) + '</div>' : '') +
      (v ? '<div style="font-size:18px;line-height:28px;font-weight:500;margin-top:4px">' + esc(v) + '</div>' : '') +
      '<div class="fx" style="margin-top:4px">' + esc(s.eq) + '</div>' + rows + '</div>' +
      (n && n.fx ? '<details class="pane side-pane"><summary>Formula in Pigment</summary><pre class="sql">' + esc(n.fx) + '</pre></details>' : ''));
  }

  function follow(first) {
    if (!BL.camera || BL.sheet !== 'axo') return; const t = tr(), s = t.steps[L.i];
    const ids = [s.id].concat(s.from || []).filter((x) => known(x) && BL.AXO.pos[x]);
    if (ids.length) BL.camera.follow(ids, { fresh: first, pad: 70, minW: 260, dur: reduce() ? 0 : 1200 });
  }
  function go(i, auto) {
    const t = tr(); if (!t) return; L.i = Math.max(0, Math.min(t.steps.length - 1, i));
    if (!auto) { L.playing = false; clearTimeout(L.timer); }
    follow(L.i === 0 && !!auto); BL.redraw(); side();
    if (L.playing) { clearTimeout(L.timer); if (L.i < t.steps.length - 1) L.timer = setTimeout(() => go(L.i + 1, true), STEP_MS); else { L.playing = false; L.timer = setTimeout(() => BL.redraw(), 50); } }
  }
  function start(k) { L.t = k; L.playing = true; clearTimeout(L.timer); go(0, true); }
  function toggle() { const t = tr(); if (!t) return start(0); if (L.playing) { L.playing = false; clearTimeout(L.timer); BL.redraw(); return; }
    L.playing = true; go(L.i >= t.steps.length - 1 ? 0 : L.i + (L.i < 0 ? 1 : 0), true); }
  function stop() { clearTimeout(L.timer); L.timer = 0; L.playing = false; }
  function close() { stop(); L.t = -1; L.i = -1; if (BL.camera) BL.camera.release(); BL.redraw(); }

  L.bind = ({ fig }) => {
    if (!BL.on('explain')) { if (L.t >= 0) { stop(); L.t = -1; L.i = -1; } return; }
    const $ = (id) => document.getElementById(id);
    if ($('xp-play')) $('xp-play').onclick = toggle;
    if ($('xp-prev')) $('xp-prev').onclick = () => go(L.i - 1, false);
    if ($('xp-next')) $('xp-next').onclick = () => go(L.i + 1, false);
    if ($('xp-stop')) $('xp-stop').onclick = close;
    document.querySelectorAll('[data-xp]').forEach((b) => { b.onclick = () => (+b.dataset.xp === L.t ? close() : start(+b.dataset.xp)); });
    document.querySelectorAll('[data-xs]').forEach((b) => { b.onclick = () => go(+b.dataset.xs, false); });
    if (fig) { caption(fig);
      if (!fig.__xp) { fig.__xp = true; fig.addEventListener('click', (e) => { const m = e.target.closest('.xp-tag'); if (!m || !active()) return; e.stopPropagation();
        const t = tr(), j = t.steps.findIndex((s, k) => s.id === m.dataset.xid && k <= L.i); if (j >= 0) go(j, false); }, true); } }
  };
  document.addEventListener('keydown', (e) => { if (!active() || e.target.closest('input,select,textarea')) return;
    if (e.key === 'Escape') { close(); e.stopPropagation(); } });
  BL.add(L);
})();
