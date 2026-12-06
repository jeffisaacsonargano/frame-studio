/* Blueline layer: Decisions. What the data supports: decisions taken in the team's meetings, drawn as markers on the
   People floor, with declared links to their owner and participants and inferred links to the blocks they rest on or change.
   Data: blueline-models/<model>-decisions.json (sample). Nothing here is read from Pigment. */
(function () {
  if (!window.BL) return;
  const ST = {
    agreed: { n: 'Agreed', bg: '#eefdee', fg: '#094f09', ic: '#19b729' },
    open: { n: 'Open', bg: '#fff8e5', fg: '#7a5d11', ic: '#f3b921' },
    superseded: { n: 'Superseded', bg: '#f2f3f5', fg: '#5a657a', ic: '#949fb2' }
  };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const CHEV = '<svg class="chev" viewBox="0 0 16 16" fill="none"><path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const RM = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!document.getElementById('bl-decisions-css')) {
    const css = document.createElement('style'); css.id = 'bl-decisions-css';
    css.textContent =
      '.dcs-pl{fill:none;stroke-width:1;stroke-dasharray:3 3;stroke-linecap:round;opacity:.16;transition:opacity 200ms ease-in-out}.dcs-pl.own{stroke-width:1.4}' +
      '.dcs-bl{fill:none;stroke:#949fb2;stroke-width:.8;stroke-dasharray:1.5 3;stroke-linecap:round;opacity:.16;transition:opacity 200ms ease-in-out}.dcs-bl.chg{stroke-dasharray:4 3}' +
      '.dcs.dcs-sel .dcs-pl:not(.on),.dcs.dcs-sel .dcs-bl:not(.on){opacity:.03}' +
      '.dcs-pl.on{opacity:1;stroke-width:1.4}.dcs-pl.own.on{stroke-width:2.2}' +
      '.dcs-bl.on{opacity:.95;stroke:#0355f3;stroke-width:1.2;animation:run 1.2s linear infinite}.dcs-bl.chg.on{stroke-width:1.6}' +
      '.dcs-m{cursor:pointer;transition:opacity 200ms ease-in-out}.dcs-m path{stroke-width:1.4;stroke-linejoin:round}.dcs-m text{font-size:8px;font-weight:500;pointer-events:none}' +
      '.dcs-m:hover path{stroke-width:2}.dcs-m.on path{stroke-width:2.4}.dcs.dcs-sel .dcs-m:not(.on){opacity:.35}' +
      '.dcs-m .sh{fill:rgba(2,13,35,.12);stroke:none}.dcs-lab rect{fill:#fff;stroke:rgba(2,13,35,.12)}.dcs-lab text{font-size:11px;font-weight:500}' +
      '.dcs-mt{font-size:10px;fill:#5a657a!important;paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}.dcs.dcs-sel .dcs-mt{opacity:.4}' +
      '.g.dcs-hl .box:not(.dcs-on){opacity:.18}.box.dcs-on .t{stroke:#0355f3;stroke-width:2}.g.dcs-hl .av:not(.dcs-on){opacity:.3}.av.dcs-on circle{stroke-width:3}' +
      '.dcs-q{margin:0;padding:8px 12px;background:#f7f7f8;border-radius:4px;font-size:14px;line-height:20px;display:flex;flex-direction:column;gap:4px}' +
      '.dcs-who{display:inline-flex;align-items:center;gap:6px;font-size:12px;line-height:16px;margin:4px 12px 0 0}.dcs-who i{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;font-style:normal;font-size:9px;font-weight:500;flex-shrink:0}' +
      '.dcs-tag{text-transform:none;letter-spacing:0;font-size:11px;color:#5a657a;margin-left:4px}' +
      '.dcs-open{margin:4px 0 0;padding:8px 12px;border-radius:4px;background:#fff8e5;color:#7a5d11;font-size:13px;line-height:20px}' +
      '.dcs-list{display:flex;flex-direction:column;border:1px solid rgba(2,13,35,.08);border-radius:4px;margin-top:4px}' +
      '.dcs-row{display:grid;grid-template-columns:14px minmax(0,1fr) 20px;gap:8px;align-items:center;padding:8px 12px;border:0;border-bottom:1px solid rgba(2,13,35,.08);background:none;text-align:left;font:400 13px/18px sans-serif;color:#020d23;cursor:pointer}' +
      '.dcs-row:last-child{border-bottom:0}.dcs-row:hover{background:rgba(2,13,35,.04)}.dcs-row:focus-visible{outline:0;box-shadow:0 0 0 3px #95b9ff}' +
      '.dcs-row i{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;font-style:normal;font-size:9px;font-weight:500}' +
      '@media(prefers-reduced-motion:reduce){.dcs-bl.on{animation:none}.dcs-pl,.dcs-bl,.dcs-m{transition:none}}';
    document.head.appendChild(css);
  }

  const L = { id: 'decisions', name: 'Decisions', data: null, meet: [], note: '', sel: '', tour: null };
  const esc = (s) => BL.esc(s == null ? '' : String(s));
  const person = (id) => ((BL.M && BL.M.people) || []).find((p) => p.id === id);
  const dec = (id) => (L.data || []).find((d) => d.id === id);
  const num = (d) => L.data.indexOf(d) + 1;
  const meeting = (id) => L.meet.find((m) => m.id === id) || { id, n: id || 'Meeting', s: id || 'Meeting', date: '' };
  const fdate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? (+m[3]) + ' ' + MON[+m[2] - 1] + ' ' + m[1] : (s || ''); };
  const nodesOf = (d) => d.reads.concat(d.changes);
  const peopleOf = (d) => [d.owner].concat(d.participants).filter((x, i, a) => x && a.indexOf(x) === i);
  const diamond = (st, sz) => '<svg width="' + sz + '" height="' + sz + '" viewBox="-7 -7 14 14" aria-hidden="true" style="flex-shrink:0"><path d="M0 -6L6 0L0 6L-6 0Z" fill="' + st.bg + '" stroke="' + st.ic + '" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  const chip = (d) => { const st = ST[d.status] || ST.open; return '<span class="chip" style="background:' + st.bg + ';color:' + st.fg + '">' + diamond(st, 10) + esc(st.n) + '</span>'; };
  const who = (pid, extra) => { const p = person(pid); if (!p) return ''; return '<span class="dcs-who" title="' + esc(p.n + ', ' + p.t) + '"><i style="background:' + p.c[1] + ';color:' + p.c[0] + '">' + BL.initials(p.n) + '</i><span>' + esc(p.n) + (extra ? '<span class="small"> &middot; ' + esc(extra) + '</span>' : '') + '</span></span>'; };

  L.load = async () => {
    L.data = null; L.meet = []; L.sel = ''; stopTour();
    try {
      const r = await fetch(BL.modelFile('decisions')); if (!r.ok) return;
      const j = await r.json(), by = BL.by || {}, ppl = new Set(((BL.M && BL.M.people) || []).map((p) => p.id));
      L.note = j.note || 'Sample data.'; L.meet = j.meetings || [];
      L.data = (j.decisions || []).map((d) => Object.assign({}, d, {
        status: ST[d.status] ? d.status : 'open', when: d.when || {},
        participants: (d.participants || []).filter((x) => ppl.has(x) && x !== d.owner),
        reads: (d.reads || []).filter((x) => by[x]), changes: (d.changes || []).filter((x) => by[x]), related: (d.related || []).slice()
      }));
      const order = L.meet.map((m) => m.id); /* keep meetings together, in meeting order */
      L.data.sort((a, b) => { const x = order.indexOf(a.when.meeting), y = order.indexOf(b.when.meeting); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); });
    } catch (e) { L.data = null; }
  };

  /* Where each marker sits: a row along the front edge of the People floor (or the top floor when People is off), grouped by meeting */
  function layout(floors) {
    const pf = floors.length - 1, F = floors[pf]; if (!F || !L.data || !L.data.length) return null;
    const groups = []; L.data.forEach((d) => { const g = groups[groups.length - 1]; if (g && g.m === d.when.meeting) g.ds.push(d); else groups.push({ m: d.when.meeting, ds: [d] }); });
    const GAP = 0.8, units = L.data.length - 1 + (groups.length - 1) * GAP, x0 = 34, x1 = F.w - 34, step = units > 0 ? (x1 - x0) / units : 0;
    const pos = {}, labs = []; let u = 0;
    groups.forEach((g) => { const a = u; g.ds.forEach((d) => { pos[d.id] = { x: units > 0 ? x0 + u * step : F.w / 2, y: F.d - 24, z: F.z }; u += 1; }); labs.push({ m: meeting(g.m), x: x0 + ((a + u - 1) / 2) * step }); u += GAP; });
    return { pf, F, pos, labs };
  }

  L.drawAxo = ({ iso, pt, floors, ppl }) => {
    if (L.tour && document.getElementById('tcap')) stopTour(); /* a host tour started: step aside */
    const lay = layout(floors); if (!lay) return {};
    const P = BL.AXO.pos, by = BL.by, H = BL.HEIGHT, sel = L.sel;
    let links = '', marks = '', labs = '', top = '';
    L.data.forEach((d) => {
      const s = lay.pos[d.id], f = iso(s.x, s.y, s.z), c = [f[0], f[1] - 9], on = d.id === sel ? ' on' : '', st = ST[d.status];
      nodesOf(d).forEach((id) => { const B = P[id]; if (!B) return; const b = iso(B.x + 7, B.y + 7, B.z + H[by[id].k]), h = (b[1] - f[1]) * 0.5;
        links += '<path class="dcs-bl' + (d.changes.includes(id) ? ' chg' : '') + on + '" data-d="' + d.id + '" d="M' + pt(f) + 'C' + pt([f[0], f[1] + h]) + ' ' + pt([b[0], b[1] - h]) + ' ' + pt(b) + '"/>'; });
      if (ppl) peopleOf(d).forEach((pid) => { const q = ppl[pid], p = person(pid); if (!q || !p) return; const a = iso(q.x, q.y, q.z), s0 = [c[0], c[1] - 8], side = a[0] >= s0[0] ? -1 : 1, e = [a[0] + side * 13, a[1]];
        const dx = Math.abs(e[0] - s0[0]), dy = Math.abs(e[1] - s0[1]), c1 = [s0[0], s0[1] - Math.max(18, dy * 0.6)], c2 = [e[0] + side * Math.max(16, dx * 0.4), e[1]];
        links += '<path class="dcs-pl' + (pid === d.owner ? ' own' : '') + on + '" data-d="' + d.id + '" style="stroke:' + p.c[0] + '" d="M' + pt(s0) + 'C' + pt(c1) + ' ' + pt(c2) + ' ' + pt(e) + '"/>'; });
      const o = person(d.owner);
      marks += '<g class="dcs-m' + on + '" data-d="' + d.id + '" transform="translate(' + pt(c) + ')"><title>' + esc(d.title + ' (' + st.n + (o ? ', owner ' + o.n : '') + ')') + '</title>' +
        '<ellipse class="sh" cx="0" cy="9" rx="5" ry="2"/><path d="M0 -8L8 0L0 8L-8 0Z" fill="' + st.bg + '" stroke="' + st.ic + '"/><text y="3" text-anchor="middle" style="fill:' + st.fg + '">' + num(d) + '</text></g>';
      if (on) { const t = d.title.length > 46 ? d.title.slice(0, 45) + '...' : d.title, w = t.length * 5.5 + 20;
        top = '<g class="dcs-lab" transform="translate(' + pt([c[0], c[1] + 30]) + ')" pointer-events="none"><rect x="' + (-w / 2).toFixed(1) + '" y="-11" width="' + w.toFixed(1) + '" height="20" rx="4"/><text y="3" text-anchor="middle">' + esc(t) + '</text></g>'; }
    });
    lay.labs.forEach((l) => { const q = iso(l.x, lay.F.d, lay.F.z); labs += '<text class="dcs-mt" x="' + q[0].toFixed(1) + '" y="' + (q[1] + 16).toFixed(1) + '" text-anchor="middle">' + esc(l.m.s || l.m.n) + (l.m.date ? ' &middot; ' + esc(fdate(l.m.date).replace(/ \d{4}$/, '')) : '') + '</text>'; });
    const out = {}; out[lay.pf] = '<g class="dcs' + (sel ? ' dcs-sel' : '') + '">' + links + labs + marks + top + '</g>';
    return { floors: out };
  };

  /* Highlight the selected decision's blocks and people on the current drawing (no re-render) */
  function apply(svg) {
    if (!svg) return; const g = svg.querySelector('.g'); if (!g) return; const d = BL.on(L.id) ? dec(L.sel) : null;
    const ns = new Set(d ? nodesOf(d) : []), ps = new Set(d ? peopleOf(d) : []);
    g.classList.toggle('dcs-hl', !!d);
    svg.querySelectorAll('.box').forEach((el) => el.classList.toggle('dcs-on', ns.has(el.dataset.id)));
    svg.querySelectorAll('.av').forEach((el) => el.classList.toggle('dcs-on', ps.has(el.dataset.p)));
    const w = svg.querySelector('.dcs'); if (w) w.classList.toggle('dcs-sel', !!d);
    svg.querySelectorAll('.dcs-m,.dcs-pl,.dcs-bl').forEach((el) => el.classList.toggle('on', !!d && el.dataset.d === d.id));
    svg.querySelectorAll('.dcs-lab').forEach((el) => el.remove());
    if (d) { const m = svg.querySelector('.dcs-m.on'); if (m) { const tr = m.getAttribute('transform') || '', xy = /translate\(([-\d.]+),([-\d.]+)\)/.exec(tr);
      if (xy && w) { const t = d.title.length > 46 ? d.title.slice(0, 45) + '...' : d.title, wd = t.length * 5.5 + 20;
        w.insertAdjacentHTML('beforeend', '<g class="dcs-lab" transform="translate(' + xy[1] + ',' + (+xy[2] + 30).toFixed(1) + ')" pointer-events="none"><rect x="' + (-wd / 2).toFixed(1) + '" y="-11" width="' + wd.toFixed(1) + '" height="20" rx="4"/><text y="3" text-anchor="middle">' + esc(t) + '</text></g>'); } } }
  }

  function card(d) {
    const st = ST[d.status], m = meeting(d.when.meeting), sp = person(d.by), N = L.data.length, i = num(d);
    const rel = d.related.map(dec).filter(Boolean), sup = d.supersededBy && dec(d.supersededBy), supOf = L.data.filter((x) => x.supersededBy === d.id);
    const blocks = (ids) => '<div class="chips" style="margin-top:4px">' + ids.map((id) => BL.bnBtn(BL.by[id])).join('') + '</div>';
    const dbtn = (x) => '<button class="dchip" data-dsel="' + x.id + '">' + diamond(ST[x.status], 10) + esc(num(x) + '. ' + x.title) + '</button>';
    return '<div class="kind"><span class="chip">Decision ' + i + ' of ' + N + '</span><span class="small">Sample, from the team\'s meetings</span></div>' +
      '<div style="font-size:22px;line-height:32px;font-weight:500">' + esc(d.title) + '</div>' +
      '<div class="chips">' + chip(d) + '<span class="chip">' + esc(m.n) + '</span><span class="chip">' + esc(fdate(m.date)) + (d.when.at ? ', ' + esc(d.when.at) : '') + '</span></div>' +
      (d.when.note ? '<p class="small" style="margin:0">' + esc(d.when.note) + '.</p>' : '') +
      (d.quote ? '<blockquote class="dcs-q"><span>&ldquo;' + esc(d.quote) + '&rdquo;</span><span class="small">' + esc(sp ? sp.n : '') + (d.quoteAt ? ', ' + esc(d.quoteAt) : '') + '</span></blockquote>' : '') +
      '<div><div class="col-title">Owner<span class="dcs-tag">declared in the meeting</span></div>' + (who(d.owner, (person(d.owner) || {}).t) || '<p class="small" style="margin:4px 0 0">Not named</p>') + '</div>' +
      (d.participants.length ? '<div><div class="col-title">With<span class="dcs-tag">declared</span></div><div>' + d.participants.map((x) => who(x)).join('') + '</div></div>' : '') +
      (d.reads.length ? '<div><div class="col-title">Depends on<span class="dcs-tag">inferred from what was said</span></div>' + blocks(d.reads) + '</div>' : '') +
      (d.changes.length ? '<div><div class="col-title">Changes<span class="dcs-tag">inferred</span></div>' + blocks(d.changes) + '</div>' : '') +
      (d.next ? '<div><div class="col-title">Next step</div><p style="margin:4px 0 0">' + esc(d.next) + '</p></div>' : '') +
      (d.open ? '<div><div class="col-title">Still open</div><p class="dcs-open">' + esc(d.open) + '</p></div>' : '') +
      (sup ? '<div><div class="col-title">Superseded by</div><div class="chips" style="margin-top:4px">' + dbtn(sup) + '</div></div>' : '') +
      (supOf.length ? '<div><div class="col-title">Replaces</div><div class="chips" style="margin-top:4px">' + supOf.map(dbtn).join('') + '</div></div>' : '') +
      (rel.filter((x) => x !== sup && !supOf.includes(x)).length ? '<div><div class="col-title">Related</div><div class="chips" style="margin-top:4px">' + rel.filter((x) => x !== sup && !supOf.includes(x)).map(dbtn).join('') + '</div></div>' : '') +
      '<div class="row" style="gap:4px"><button class="button button-ghost" data-dsel="' + L.data[(i - 2 + N) % N].id + '">Previous</button><button class="button button-ghost" data-dsel="' + L.data[i % N].id + '">Next</button><button class="button button-ghost" data-dsel="">All decisions</button></div>' +
      '<p class="small" style="margin:0">' + esc(L.note) + '</p>';
  }

  function register() {
    const cnt = (s) => L.data.filter((d) => d.status === s).length;
    return '<div class="kind"><span class="chip">Decisions</span><span class="small">Sample, from the team\'s meetings</span></div>' +
      '<div style="font-size:22px;line-height:32px;font-weight:500">What the data supports</div>' +
      '<div class="chips">' + Object.keys(ST).map((s) => '<span class="chip" style="background:' + ST[s].bg + ';color:' + ST[s].fg + '">' + diamond(ST[s], 10) + cnt(s) + ' ' + ST[s].n.toLowerCase() + '</span>').join('') + '</div>' +
      L.meet.map((m) => { const ds = L.data.filter((d) => d.when.meeting === m.id); if (!ds.length) return '';
        return '<div><div class="col-title">' + esc(m.n) + ' &middot; ' + esc(fdate(m.date)) + '</div><div class="dcs-list">' + ds.map((d) => { const o = person(d.owner);
          return '<button class="dcs-row" data-dsel="' + d.id + '">' + diamond(ST[d.status], 12) + '<span>' + esc(num(d) + '. ' + d.title) + '</span>' + (o ? '<i title="' + esc('Owner: ' + o.n) + '" style="background:' + o.c[1] + ';color:' + o.c[0] + '">' + BL.initials(o.n) + '</i>' : '<span></span>') + '</button>'; }).join('') + '</div></div>'; }).join('') +
      '<p class="small" style="margin:0">' + esc(L.note) + ' Dashed lines to people are declared; dotted lines to blocks are inferred.</p>';
  }

  function setSel(id, fromTour) {
    if (!L.data) return; const d = dec(id); L.sel = d ? d.id : '';
    if (!fromTour && L.tour) stopTour();
    const pick = document.getElementById('dcs-pick'); if (pick) pick.value = L.sel;
    apply(BL.svg); BL.side(d ? card(d) : register());
  }

  /* ---------- the decisions tour ---------- */
  function stopTour() { if (!L.tour) return; clearTimeout(L.tour.t); L.tour = null; const c = document.getElementById('dcs-tcap'); if (c) c.remove(); }
  function startTour() {
    if (!L.data || !L.data.length) return;
    if (document.getElementById('tcap')) BL.redraw(); /* stop a host tour first */
    stopTour(); L.tour = { i: 0, pause: false, t: 0 }; tourGo(0);
  }
  function tourGo(i) {
    const T = L.tour; if (!T) return; clearTimeout(T.t); const n = L.data.length; i = Math.max(0, Math.min(n, i)); T.i = i;
    const fin = i >= n, d = fin ? null : L.data[i];
    setSel(d ? d.id : '', true); caption();
    if (!fin && !T.pause) { const words = (d.title + ' ' + d.quote + ' ' + (d.open || '')).split(' ').length; T.t = setTimeout(() => tourGo(i + 1), Math.max(5200, Math.min(10000, 1700 + words * 150))); }
  }
  function caption() {
    const T = L.tour, fig = BL.fig; if (!T || !fig) return; let c = document.getElementById('dcs-tcap');
    if (!c) { c = document.createElement('div'); c.className = 'tcap'; c.id = 'dcs-tcap'; c.setAttribute('aria-live', 'polite'); fig.appendChild(c); }
    const n = L.data.length, fin = T.i >= n, bar = '<div class="tbar">' + L.data.map((x, k) => '<i class="' + (fin || k <= T.i ? 'on' : '') + '"></i>').join('') + '</div>';
    const nav = fin ? '<div class="row"><button class="button button-secondary" data-dtour="replay">Play again</button><button class="button button-ghost" data-dtour="stop">Close</button></div>'
      : '<div class="row"><button class="button button-ghost" data-dtour="prev"' + (T.i ? '' : ' disabled') + '>Back</button><button class="button button-ghost" data-dtour="pause">' + (T.pause ? 'Play' : 'Pause') + '</button><button class="button button-secondary" data-dtour="next">Next</button><button class="button button-ghost" data-dtour="stop">Stop</button></div>';
    if (fin) { const cnt = (s) => L.data.filter((d) => d.status === s).length;
      c.innerHTML = bar + '<div class="col-title">Decisions &middot; all ' + n + '</div><div class="section-title">What the data supports</div><p style="margin:0">' + n + ' decisions from ' + L.meet.length + ' meetings: ' + cnt('agreed') + ' agreed, ' + cnt('open') + ' still open, ' + cnt('superseded') + ' superseded. Every one rests on blocks in the model, and most change one.</p><p class="small" style="margin:0">' + esc(L.note) + '</p>' + nav; return; }
    const d = L.data[T.i], m = meeting(d.when.meeting), o = person(d.owner), sp = person(d.by);
    c.innerHTML = bar + '<div class="col-title">Decisions &middot; ' + (T.i + 1) + ' of ' + n + ' &middot; ' + esc(m.s || m.n) + '</div><div class="section-title">' + esc(d.title) + '</div>' +
      '<div class="chips">' + chip(d) + (o ? '<span class="chip">Owner: ' + esc(o.n) + '</span>' : '') + '</div>' +
      (d.quote ? '<p style="margin:0">&ldquo;' + esc(d.quote) + '&rdquo; <span class="small">' + esc(sp ? sp.n.split(' ')[0] : '') + '</span></p>' : '') +
      (d.open ? '<p class="small" style="margin:0">Still open: ' + esc(d.open) + '</p>' : '') + nav;
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('[data-s],[data-model]')) { stopTour(); return; } /* leaving the sheet ends the tour */
    const s = e.target.closest && e.target.closest('[data-dsel]'); if (s) { setSel(s.dataset.dsel); return; }
    const b = e.target.closest && e.target.closest('[data-dtour]'); if (!b || !L.tour) return; const a = b.dataset.dtour;
    if (a === 'stop') { stopTour(); return; } if (a === 'replay') { startTour(); return; }
    if (a === 'pause') { L.tour.pause = !L.tour.pause; tourGo(L.tour.i); return; } tourGo(L.tour.i + (a === 'prev' ? -1 : 1));
  });

  L.ctl = () => {
    if (!L.data || !L.data.length) return '<span class="small">No decisions recorded for this model</span>';
    return '<div class="field"><label for="dcs-pick">Decision</label><span class="text-input"><select id="dcs-pick"><option value="">All decisions</option>' +
      L.meet.map((m) => { const ds = L.data.filter((d) => d.when.meeting === m.id); return ds.length ? '<optgroup label="' + esc(m.n) + '">' + ds.map((d) => '<option value="' + d.id + '"' + (d.id === L.sel ? ' selected' : '') + '>' + esc(num(d) + '. ' + d.title + (d.status !== 'agreed' ? ' (' + ST[d.status].n.toLowerCase() + ')' : '')) + '</option>').join('') + '</optgroup>' : ''; }).join('') +
      '</select>' + CHEV + '</span></div><button class="button button-secondary" id="dcs-tour">Play the decisions tour</button>';
  };

  L.bind = ({ svg }) => {
    if (!BL.on(L.id) || !L.data) { stopTour(); if (!BL.on(L.id)) L.sel = ''; return; }
    svg.addEventListener('pointerdown', (e) => { if (e.target.closest('.dcs-m')) e.stopPropagation(); }); /* keep the pan from taking the click */
    svg.addEventListener('click', (e) => { const m = e.target.closest('.dcs-m'); if (!m) return; e.stopPropagation();
      if (L.tour) { tourGo(L.data.findIndex((d) => d.id === m.dataset.d)); return; } setSel(m.dataset.d === L.sel ? '' : m.dataset.d); });
    const pick = document.getElementById('dcs-pick'); if (pick) pick.onchange = () => setSel(pick.value);
    const tb = document.getElementById('dcs-tour'); if (tb) tb.onclick = startTour;
    ['pl', 'ppt'].forEach((id) => { const b = document.getElementById(id); if (b) b.addEventListener('click', stopTour); });
    if (L.tour) caption();
    if (L.sel && dec(L.sel)) BL.side(card(dec(L.sel)));
  };
  L.paint = (svg) => apply(svg);

  BL.add(L);
})();
