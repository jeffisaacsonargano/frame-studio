/* Blueline: Simulate. Scheme B is a draft branch of the model next to Scheme A, the model as it stands.
   Every change is an entry in a list (add a block, connect, disconnect, remove, rename, change a formula); Scheme B is Scheme A
   with the list applied, so Scheme A is never touched and any change can be undone on its own. Nothing is written to Pigment or dbt.
   Kept schemes live in BL.store.schemes[modelId]. The host calls BL.sim.ctl / pane / side / bind / click / paint / rev / load. */
(function () {
  if (!window.BL) return;
  const BL = window.BL, $ = BL.$, esc = BL.esc, STEP_MS = 170;
  const css = document.createElement('style'); css.id = 'bl-sim-css';
  css.textContent = '@keyframes simrip{0%,100%{}30%{stroke:#f3b921;stroke-width:3.2;fill:#fff8e5}}@keyframes simript{0%,100%{}30%{stroke:#f3b921;stroke-width:3.4}}' +
    '.blk.sim-rip rect.b,.grp.sim-rip rect.b{animation:simrip 1.1s ease-out both}.box.sim-rip .t,.gbx.sim-rip .t{animation:simript 1.1s ease-out both}' +
    '@keyframes simin{0%{opacity:0;transform:scale(.3)}70%{transform:scale(1.12)}}.sim-in{animation:simin .6s cubic-bezier(.3,.1,.2,1) both;transform-box:fill-box;transform-origin:center}' +
    '@keyframes simout{0%{opacity:1}100%{}}.sim-out{animation:simout .7s ease-out both}' +
    '@keyframes simdraw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}.sim-draw{stroke-dasharray:1!important;animation:simdraw .8s ease-out both!important;opacity:1!important;stroke:#0355f3!important}' +
    '@keyframes simflow{0%,100%{}30%{stroke:#f3b921;opacity:1;stroke-width:2.6}}.edge.sim-flow,.drop.sim-flow{animation:simflow 1.1s ease-out both}' +
    '.sim-box{display:flex;flex-direction:column;gap:10px;margin-top:8px}.sim-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center}' +
    '.sim-tools .button[aria-pressed=true]{background:#0355f3;color:#fff}' +
    '.sim-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px 16px;padding:12px;border:1px dashed rgba(3,85,243,.5);border-radius:4px;background:rgba(3,85,243,.02)}' +
    '.sim-form label{display:flex;flex-direction:column;gap:4px;font-size:12px;line-height:16px;color:#5a657a}.sim-form .text-input{width:100%}.sim-form .text-input input,.sim-form .text-input select{width:100%}.sim-form .full{grid-column:1/-1}' +
    '.sim-list{border:1px solid rgba(2,13,35,.08);border-radius:4px;background:#fff}.sim-row{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:12px;align-items:center;padding:8px 12px;border-bottom:1px solid rgba(2,13,35,.08);font-size:13px;line-height:20px}' +
    '.sim-row:last-child{border-bottom:0}.sim-row .no{font:400 12px/16px monospace;color:#5a657a}.sim-row.bad{color:#5a657a}.sim-row.now{background:#f0f5ff}.sim-row .chips{margin-top:2px}' +
    '.sim-blast{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13px;line-height:20px;color:#5a657a}.sim-blast b{font-weight:500;color:#020d23}' +
    '.sim-side{display:flex;flex-direction:column;gap:8px;padding:12px;border:1px dashed rgba(3,85,243,.5);border-radius:4px;background:rgba(3,85,243,.02)}.sim-side .text-input{width:100%}.sim-side .text-input input,.sim-side .text-input select{width:100%;font-weight:400}' +
    '.sim-side textarea{width:100%;min-height:72px;border:0;outline:0;resize:vertical;border-radius:4px;padding:8px;font:400 12px/18px monospace;color:#020d23;background:#fff;box-shadow:inset 0 0 0 1px #e8eaed}.sim-side textarea:focus{box-shadow:inset 0 0 0 1px #2684ff,0 0 0 3px #95b9ff}' +
    '.sim-x{display:inline-flex;align-items:center;gap:4px;border:0;border-radius:4px;padding:4px 6px 4px 8px;font:500 12px/16px sans-serif;background:rgba(2,13,35,.04);color:#020d23;cursor:pointer}.sim-x:hover{background:#fff0f2;color:#740c19}.sim-x:focus-visible{outline:0;box-shadow:0 0 0 3px #95b9ff}.sim-x i{font-style:normal;font-size:14px;line-height:12px}' +
    '.fig.sim-tool{cursor:crosshair}.fig.sim-tool .blk,.fig.sim-tool .box{cursor:crosshair}.blk.sim-from rect.b{stroke:#0355f3;stroke-width:2.5;stroke-dasharray:4 3}.box.sim-from .t{stroke:#0355f3;stroke-width:2.5;stroke-dasharray:3 2}' +
    '@media(prefers-reduced-motion:reduce){.sim-rip rect.b,.sim-rip .t,.sim-in,.sim-out,.sim-draw,.sim-flow{animation:none!important}}';
  document.head.appendChild(css);

  const S = BL.sim = { on: false, show: 'A', ops: [], kept: false, tool: '', from: '', form: null, fx: null, rp: null, upTo: null };
  const clean = (op) => { const o = {}; ['t', 'id', 'n', 'k', 'st', 'f', 'deps', 'fx', 'a', 'b', 'field', 'v'].forEach((k) => { if (op[k] != null) o[k] = op[k]; }); return o; };
  const kindName = (k) => (BL.KIND[k] || ['Block'])[0];
  const TOOLS = { connect: ['Connect', 'Click the block to read from, then the block that should read it.'], disconnect: ['Disconnect', 'Click the block that is read, then the block that should stop reading it.'], remove: ['Remove a block', 'Click the block to remove.'] };

  /* Scheme B = Scheme A with the change list applied. Each change also records what it touches (its blast radius). */
  function build(upTo) {
    const m = BL.raw(), id = {}, drNew = new Set(), gone = []; m.nodes.forEach((n) => { n.deps = (n.deps || []).filter((d) => d !== n.id); id[n.id] = n; });
    const live = (x) => id[x] && id[x].dr !== 'del';
    const users = () => { const u = {}; m.nodes.forEach((n) => n.deps.forEach((d) => { (u[d] = u[d] || []).push(n.id); })); return u; };
    const levels = (roots) => { const u = users(), lv = {}; let fr = roots.filter((r) => id[r]), d = 0; fr.forEach((r) => { lv[r] = 0; }); while (fr.length) { const nx = []; d++; fr.forEach((x) => (u[x] || []).forEach((y) => { if (lv[y] == null) { lv[y] = d; nx.push(y); } })); fr = nx; } return lv; };
    const upstream = (x, out) => { (id[x] ? id[x].deps : []).forEach((d) => { if (!out.has(d)) { out.add(d); upstream(d, out); } }); return out; };
    const mark = (n) => { if (!n.dr) n.dr = 'chg'; };
    const link = (a, b) => { id[b].deps.push(a); const k = a + '>' + b, gi = gone.findIndex((g) => g[0] === a && g[1] === b); if (gi >= 0) gone.splice(gi, 1); else drNew.add(k); };
    const unlink = (a, b) => { id[b].deps = id[b].deps.filter((d) => d !== a); const k = a + '>' + b; if (drNew.has(k)) drNew.delete(k); else gone.push([a, b]); };
    const all = {};
    S.ops.slice(0, upTo == null ? S.ops.length : upTo).forEach((op) => {
      op.bad = ''; op.lv = {}; op.roots = []; op.newE = []; const A = id[op.a], B = id[op.b], N = id[op.id]; let pre = null;
      if (op.t === 'add') { if (N) { op.bad = 'a block with this id already exists'; return; } const st = m.stages.find((s) => s.id === op.st) || m.stages[0];
        const n = { id: op.id, n: op.n, k: BL.KIND[op.k] ? op.k : 'metric', st: st.id, f: op.f || 'Scheme B drafts', dims: [], deps: [], fx: op.fx || '', says: 'A draft block that exists only in Scheme B.', sub: 'Scheme B draft', cols: [], dr: 'add' };
        m.nodes.push(n); id[n.id] = n; (op.deps || []).filter(live).forEach((d) => { link(d, n.id); op.newE.push(d + '>' + n.id); }); op.roots = [n.id];
        op.desc = 'Add ' + kindName(n.k).toLowerCase() + ' “' + n.n + '” to ' + st.n + (n.deps.length ? ', reading ' + n.deps.map((d) => id[d].n).join(', ') : ''); }
      else if (op.t === 'link') { if (!live(op.a) || !live(op.b)) { op.bad = 'one of the two blocks is no longer in the scheme'; return; } op.desc = '“' + B.n + '” now reads “' + A.n + '”';
        if (op.a === op.b) { op.bad = 'a block cannot read itself'; return; } if (B.deps.includes(op.a)) { op.bad = 'it already reads that block'; return; } if (upstream(op.a, new Set()).has(op.b)) { op.bad = 'that would make a loop: “' + A.n + '” already depends on “' + B.n + '”'; return; }
        link(op.a, op.b); mark(B); op.roots = [op.b]; op.newE.push(op.a + '>' + op.b); }
      else if (op.t === 'unlink') { if (!live(op.a) || !live(op.b)) { op.bad = 'one of the two blocks is no longer in the scheme'; return; } op.desc = '“' + B.n + '” no longer reads “' + A.n + '”';
        if (!B.deps.includes(op.a)) { op.bad = 'it does not read that block'; return; } pre = levels([op.b]); unlink(op.a, op.b); mark(B); op.roots = [op.b]; }
      else if (op.t === 'del') { if (!live(op.id)) { op.bad = 'the block is no longer in the scheme'; return; } op.desc = 'Remove “' + N.n + '”'; pre = levels([op.id]); op.roots = [op.id];
        m.nodes.forEach((x) => { if (x.deps.includes(op.id)) { unlink(op.id, x.id); mark(x); } }); N.deps.slice().forEach((d) => unlink(d, op.id));
        if (N.dr === 'add') { m.nodes = m.nodes.filter((x) => x !== N); delete id[op.id]; for (let i = gone.length - 1; i >= 0; i--) if (gone[i][0] === op.id || gone[i][1] === op.id) gone.splice(i, 1); } else N.dr = 'del'; }
      else if (op.t === 'ren') { if (!live(op.id)) { op.bad = 'the block is no longer in the scheme'; return; } const old = N.n; op.desc = 'Rename “' + old + '” to “' + op.n + '”'; if (m.nodes.some((x) => x !== N && x.n === op.n)) { op.bad = 'another block already has that name'; return; }
        N.n = op.n; mark(N); op.roots = [op.id]; m.nodes.forEach((x) => { if (x.fx && x.fx.indexOf("'" + old + "'") >= 0) x.fx = x.fx.split("'" + old + "'").join("'" + op.n + "'"); }); }
      else if (op.t === 'fx') { if (!live(op.id)) { op.bad = 'the block is no longer in the scheme'; return; } const f = op.field === 'sql' ? 'sql' : 'fx', had = new Set((N[f] || '').match(/'[^']+'/g) || []); N[f] = op.v; mark(N); op.roots = [op.id]; const added = [];
        (op.v.match(/'[^']+'/g) || []).forEach((q) => { if (had.has(q)) return; const r = m.nodes.find((x) => x.n === q.slice(1, -1)); if (r && live(r.id) && r.id !== N.id && !N.deps.includes(r.id) && !upstream(r.id, new Set()).has(N.id)) { link(r.id, N.id); op.newE.push(r.id + '>' + N.id); added.push(r.n); } });
        op.desc = 'Change the ' + (f === 'sql' ? 'SQL' : 'formula') + ' of “' + N.n + '”' + (added.length ? ' (it now also reads ' + added.join(', ') + ')' : ''); }
      else { op.bad = 'unknown change'; return; }
      op.lv = pre || levels(op.roots); if (pre) { const post = levels(op.roots); Object.keys(post).forEach((k) => { if (op.lv[k] == null) op.lv[k] = post[k]; }); }
      Object.keys(op.lv).forEach((k) => { all[k] = 1; });
    });
    m.nodes.forEach((n) => { if (!n.dr && all[n.id]) n.dr = 'hit'; });
    m.drNew = drNew; m.drGone = gone; S.all = all; return m;
  }
  /* the blast radius of a set of blocks: who and what sits on them */
  function stats(ids) {
    const M = BL.M, by = BL.by, set = new Set(ids.filter((x) => by[x])), top = (M.floors || ['x']).length - 1; let tests = 0, ends = 0;
    set.forEach((x) => { const n = by[x]; if (n.tbl && n.tbl.tests) tests += n.tbl.tests.length; if (BL.floorOf(n) === top && n.dr !== 'del') ends++; });
    const people = (M.people || []).filter((p) => (p.uses || []).some((u) => set.has(u)));
    const dl = BL.layers.find((L) => L.id === 'decisions'), il = BL.layers.find((L) => L.id === 'issues');
    const decs = dl && Array.isArray(dl.data) ? dl.data.filter((d) => (d.reads || []).concat(d.changes || []).some((x) => set.has(x))) : null;
    const iss = il && il.data && Array.isArray(il.data.issues) ? il.data.issues.filter((i) => set.has(i.src)) : null;
    return { blocks: set.size, people, ends, tests, decs, iss };
  }
  const statHtml = (s) => '<span><b>' + s.blocks + '</b> block' + (s.blocks === 1 ? '' : 's') + '</span>' + ((BL.M.people || []).length ? '<span><b>' + s.people.length + '</b> ' + (s.people.length === 1 ? 'person' : 'people') + '</span>' : '') +
    '<span><b>' + s.ends + '</b> end use' + (s.ends === 1 ? '' : 's') + '</span><span><b>' + s.tests + '</b> dbt test' + (s.tests === 1 ? '' : 's') + '</span>' +
    (s.decs ? '<span><b>' + s.decs.length + '</b> decision' + (s.decs.length === 1 ? '' : 's') + '</span>' : '') + (s.iss && s.iss.length ? '<span><b>' + s.iss.length + '</b> open issue' + (s.iss.length === 1 ? '' : 's') + '</span>' : '');
  const statText = (s) => s.blocks + ' block' + (s.blocks === 1 ? '' : 's') + ((BL.M.people || []).length ? ', ' + s.people.length + (s.people.length === 1 ? ' person' : ' people') : '') + ', ' + s.ends + ' end use' + (s.ends === 1 ? '' : 's') + ', ' + s.tests + ' test' + (s.tests === 1 ? '' : 's') + (s.decs ? ', ' + s.decs.length + ' decision' + (s.decs.length === 1 ? '' : 's') : '');
  const good = () => S.ops.filter((o) => !o.bad);

  function stopFx() { if (S.fx) { clearTimeout(S.fx.t); S.fx = null; if (BL.svg) { BL.svg.querySelectorAll('[pathLength]').forEach((el) => el.removeAttribute('pathLength')); BL.svg.querySelectorAll('.sim-rip,.sim-in,.sim-draw,.sim-flow').forEach((el) => { el.classList.remove('sim-rip', 'sim-in', 'sim-draw', 'sim-flow'); el.style.animationDelay = ''; const t = el.querySelector('rect.b,.t'); if (t) t.style.animationDelay = ''; }); } } }
  function stopReplay() { if (S.rp) { clearTimeout(S.rp.t); S.rp = null; S.upTo = null; } }
  S.quiet = () => { stopFx(); if (S.rp) { stopReplay(); } };
  function apply(o) { o = o || {}; stopFx(); const m = S.show === 'B' ? build(S.upTo) : (build(S.upTo), BL.raw()); BL.use(m, { anim: o.anim, sel: o.sel }); }
  /* animate one change: the new block grows in, new links draw on, and the impact ripples downstream one step at a time */
  function ripple(op, done) {
    if (!op || op.bad) { if (done) done(); return; } const lv = op.lv || {}, ids = Object.keys(lv), max = ids.reduce((a, k) => Math.max(a, lv[k]), 0), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const total = still ? 300 : 500 + max * STEP_MS + 1200;
    S.fx = { op, t0: performance.now() + (still ? 0 : 450), lv, newE: new Set(op.newE || []), t: setTimeout(() => { stopFx(); BL.repaint(); BL.camera.release(); if (done) done(); }, total) };
    BL.camera.follow(ids, { fresh: true, pad: 100, minW: BL.sheet === 'plan' ? 1100 : 480, dur: 800 }); BL.repaint();
  }
  S.paint = (svg) => {
    const f = S.fig(); if (f) f.classList.toggle('sim-tool', !!S.tool);
    svg.querySelectorAll('.sim-from').forEach((el) => el.classList.remove('sim-from')); if (S.from) svg.querySelectorAll('[data-id="' + S.from + '"]').forEach((el) => el.classList.add('sim-from'));
    const fx = S.fx; if (!fx) return; const el0 = performance.now() - fx.t0;
    svg.querySelectorAll('.blk,.box,.grp,.gbx').forEach((el) => { let l = null; BL.mem(el.dataset.id).forEach((n) => { if (fx.lv[n.id] != null && (l == null || fx.lv[n.id] < l)) l = fx.lv[n.id]; }); if (l == null) return;
      const isNew = fx.op.t === 'add' && el.dataset.id === fx.op.id; el.classList.add(isNew ? 'sim-in' : 'sim-rip'); el.style.animationDelay = (l * STEP_MS - el0).toFixed(0) + 'ms';
      const t = el.querySelector('rect.b,.t'); if (t && !isNew) t.style.animationDelay = (l * STEP_MS - el0).toFixed(0) + 'ms'; });
    svg.querySelectorAll('.edge,.drop').forEach((el) => { const e = BL.DG.em[el.dataset.e]; if (!e || e.gone) return; let l = null, nw = false;
      e.pairs.forEach((p) => { const i = p.indexOf('>'), a = p.slice(0, i), b = p.slice(i + 1); if (fx.newE.has(p)) nw = true; if (fx.lv[a] != null && fx.lv[b] != null && fx.lv[b] > fx.lv[a] && (l == null || fx.lv[a] < l)) l = fx.lv[a]; });
      if (nw) { el.setAttribute('pathLength', '1'); el.classList.add('sim-draw'); el.style.animationDelay = (-el0).toFixed(0) + 'ms'; } else if (l != null) { el.classList.add('sim-flow'); el.style.animationDelay = (l * STEP_MS + 80 - el0).toFixed(0) + 'ms'; } });
  };
  S.fig = () => BL.fig;

  function push(op, sel) {
    stopReplay(); S.ops.push(op); S.show = 'B'; build(); if (op.bad) { S.ops.pop(); build(); BL.status('<b>Not added to Scheme B</b>: ' + esc(op.bad) + '.'); if (BL.svg) BL.repaint(); return false; }
    S.kept = false; S.tool = S.tool; S.from = ''; apply({ anim: true, sel: sel || (op.t === 'add' ? op.id : null) });
    const st = stats(Object.keys(op.lv)); BL.status('<b>Scheme B, change ' + S.ops.length + '</b>: ' + esc(op.desc) + '. Blast radius: ' + esc(statText(st)) + '.'); ripple(op); return true;
  }
  function undo(i) { stopReplay(); const op = S.ops[i]; S.ops.splice(i, 1); S.kept = false; if (!S.ops.length) S.show = 'A'; apply({ anim: true }); BL.status('<b>Undone</b>: ' + esc(op.desc || 'the change') + '.'); }
  function keep() { const st = BL.store; st.schemes = st.schemes || {}; st.schemes[BL.modelId] = { ops: S.ops.map(clean), on: true }; BL.save(); S.kept = true; BL.redraw(); BL.status('<b>Scheme B kept</b> in this browser for this model. Nothing was written to Pigment or dbt.'); }
  function discard() { stopReplay(); S.ops = []; S.kept = false; S.show = 'A'; S.tool = ''; S.from = ''; S.form = null; if (BL.store.schemes) { delete BL.store.schemes[BL.modelId]; BL.save(); } apply({ anim: true }); BL.status('<b>Scheme B discarded.</b> The drawing shows the model as it stands.'); }
  function replay() {
    stopReplay(); stopFx(); const n = S.ops.length; if (!n) return; S.show = 'B'; S.rp = { i: 0, t: 0 }; S.upTo = 0; apply({ anim: true }); BL.status('<b>Replaying Scheme B</b>: starting from the model as it stands.');
    const step = () => { if (!S.rp) return; const i = S.rp.i; if (i >= n) { S.rp = null; S.upTo = null; apply({}); const st = stats(Object.keys(S.all || {})); BL.status('<b>Scheme B, all ' + n + ' change' + (n === 1 ? '' : 's') + '</b>. Blast radius: ' + esc(statText(st)) + '.'); return; }
      S.upTo = i + 1; apply({ anim: true }); const op = S.ops[i]; S.rp.i = i + 1;
      if (op.bad) { BL.status('<b>Change ' + (i + 1) + ' of ' + n + ' skipped</b>: ' + esc(op.bad) + '.'); S.rp.t = setTimeout(step, 900); return; }
      const st = stats(Object.keys(op.lv)); BL.status('<b>Change ' + (i + 1) + ' of ' + n + '</b>: ' + esc(op.desc) + '. Blast radius: ' + esc(statText(st)) + '.');
      const row = document.querySelector('.sim-row[data-i="' + i + '"]'); if (row) row.classList.add('now');
      ripple(op, () => { if (S.rp) S.rp.t = setTimeout(step, 500); }); };
    S.rp.t = setTimeout(step, 900);
  }

  S.load = () => { stopReplay(); stopFx(); const k = (BL.store.schemes || {})[BL.modelId]; S.ops = k && Array.isArray(k.ops) ? k.ops.map(clean) : []; S.kept = !!S.ops.length; S.on = !!(k && k.on && S.ops.length); S.show = S.on ? 'B' : 'A'; S.tool = ''; S.from = ''; S.form = null; apply({}); };
  S.esc = () => { if (S.tool || S.from) { S.tool = ''; S.from = ''; BL.redraw(); return true; } return false; };
  S.rev = () => { const g = good(); if (!g.length && !S.on) return ''; if (!g.length) return '<tr class="plan"><td>1</td><td>Scheme B, a draft branch: no changes yet</td><td>B, draft</td></tr>';
    const c = {}; g.forEach((o) => { c[o.t] = (c[o.t] || 0) + 1; }); const W = { add: 'added', del: 'removed', link: 'connected', unlink: 'disconnected', ren: 'renamed', fx: 'formula changed' };
    return '<tr><td>1</td><td>Scheme B: ' + g.length + ' change' + (g.length === 1 ? '' : 's') + ' (' + Object.keys(c).map((k) => c[k] + ' ' + W[k]).join(', ') + '), touching ' + Object.keys(S.all || {}).length + ' blocks. Simulation only.</td><td>B, ' + (S.kept ? 'kept' : 'draft') + (S.show === 'B' ? ', shown' : '') + '</td></tr>'; };
  S.ctl = () => '<button class="button button-secondary" data-sim="toggle" aria-pressed="' + S.on + '" title="Try a change on a draft branch of the model">' + (S.on ? 'Close simulate' : 'Simulate') + '</button>' +
    (S.on || S.ops.length ? '<span class="seg" role="group" aria-label="Scheme shown"><button data-sim="showA" aria-pressed="' + (S.show === 'A') + '">Scheme A, as it stands</button><button data-sim="showB" aria-pressed="' + (S.show === 'B') + '">Scheme B, draft' + (S.ops.length ? ' · ' + S.ops.length : '') + '</button></span>' : '');
  const sel = (id, opts, cur) => '<span class="text-input"><select id="' + id + '">' + opts.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select><svg class="chev" viewBox="0 0 16 16" fill="none"><path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  const nodeOpts = (skip) => [['', 'Pick a block...']].concat(BL.M.nodes.filter((n) => n.dr !== 'del' && !skip.includes(n.id)).map((n) => [n.id, n.n + ' (' + (BL.M.stages.find((s) => s.id === n.st) || {}).n + ')']));
  function formHtml() { const F = S.form, M = BL.M; if (!F) return '';
    const fs = [...new Set(M.nodes.filter((n) => n.st === F.st).map((n) => n.f))]; if (!fs.includes('Scheme B drafts')) fs.push('Scheme B drafts'); if (!fs.includes(F.f)) F.f = fs[0];
    return '<div class="sim-form" id="sim-form"><label>Name<span class="text-input"><input id="sb-n" type="text" value="' + esc(F.n) + '" placeholder="Name of the new block"></span></label>' +
      '<label>Kind' + sel('sb-k', Object.keys(BL.KIND).map((k) => [k, BL.KIND[k][0]]), F.k) + '</label><label>Stage' + sel('sb-st', M.stages.map((s) => [s.id, s.n]), F.st) + '</label><label>Group' + sel('sb-f', fs.map((f) => [f, f]), F.f) + '</label>' +
      '<label class="full">Inputs: the blocks it reads<div class="row" style="gap:4px">' + F.deps.filter((d) => BL.by[d]).map((d) => '<button class="sim-x" data-sim="fdel" data-id="' + d + '" title="Remove this input">' + esc(BL.by[d].n) + '<i>&times;</i></button>').join('') + sel('sb-in', nodeOpts(F.deps), '') +
      (BL.pins.length ? '<button class="button button-ghost" data-sim="fpins">Use the traced blocks</button>' : '') + '</div></label>' +
      '<label class="full">Formula (optional)<span class="text-input"><input id="sb-fx" type="text" class="mono" value="' + esc(F.fx) + '" placeholder="\'Block A\' - \'Block B\'" style="font-family:monospace;font-weight:400"></span></label>' +
      '<div class="row full"><button class="button button-secondary" data-sim="fadd">Add to Scheme B</button><button class="button button-ghost" data-sim="fcancel">Cancel</button></div></div>'; }
  S.pane = () => { if (!S.on) return ''; const g = good(), tot = g.length ? stats(Object.keys(S.all || {})) : null;
    const tools = '<div class="sim-tools"><button class="button button-secondary" data-sim="form" aria-pressed="' + !!S.form + '">Add a block</button>' + Object.keys(TOOLS).map((k) => '<button class="button button-secondary" data-sim="tool" data-v="' + k + '" aria-pressed="' + (S.tool === k) + '">' + TOOLS[k][0] + '</button>').join('') +
      '<span class="small">' + (S.tool ? esc(S.from && BL.by[S.from] ? 'From “' + BL.by[S.from].n + '”: now click the other block. Escape cancels.' : TOOLS[S.tool][1] + ' Escape cancels.') : 'Rename a block, change its formula or its inputs in the panel on the right.') + '</span></div>';
    const list = S.ops.length ? '<div class="sim-list" role="list" aria-label="Changes in Scheme B">' + S.ops.map((op, i) => { const st = op.bad ? null : stats(Object.keys(op.lv || {}));
      return '<div class="sim-row' + (op.bad ? ' bad' : '') + '" role="listitem" data-i="' + i + '"><span class="no">' + (i + 1) + '</span><span>' + esc(op.desc || 'Change') + (op.bad ? '<br><span class="small">Skipped: ' + esc(op.bad) + '</span>' : '<div class="sim-blast">' + statHtml(st) + '</div>') + '</span><button class="button button-ghost" data-sim="undo" data-i="' + i + '">Undo</button></div>'; }).join('') + '</div>'
      : '<p class="small" style="margin:0">No changes yet. Add a block, connect two blocks, or pick a block and change it in the panel on the right. Each change is drawn in and its impact ripples downstream.</p>';
    return BL.pane('sim', 'Scheme B, draft', (g.length ? g.length + ' change' + (g.length === 1 ? '' : 's') + (S.kept ? ', kept' : ', not kept yet') : 'a branch of the model to try changes on') + '. Simulation only: nothing is written to Pigment or dbt.',
      '<div class="sim-box">' + tools + formHtml() + (tot ? '<div><div class="col-title">Blast radius of Scheme B</div><div class="sim-blast" style="margin-top:4px">' + statHtml(tot) + (tot.people.length ? '<span>' + tot.people.map((p) => esc(p.n)).join(', ') + '</span>' : '') + '</div></div>' : '') + list +
      '<div class="row"><button class="button button-secondary" data-sim="replay"' + (S.ops.length ? '' : ' disabled') + '>Replay changes</button><button class="button button-secondary" data-sim="keep"' + (S.ops.length && !S.kept ? '' : ' disabled') + '>' + (S.kept ? 'Scheme kept' : 'Keep scheme') + '</button><button class="button button-ghost" data-sim="discard"' + (S.ops.length || S.kept ? '' : ' disabled') + '>Discard</button>' +
      '<span class="small">Dashed blue: new or changed. Dashed red: removed. Yellow dot: affected downstream.</span></div></div>'); };
  S.side = (n) => { if (!S.on) return ''; if (S.show !== 'B' && S.ops.length) return '<div class="sim-side"><span class="small">Showing Scheme A. Switch to Scheme B to change this block.</span></div>';
    if (n.dr === 'del') { const i = S.ops.findIndex((o) => o.t === 'del' && o.id === n.id && !o.bad); return '<div class="sim-side"><div class="col-title">Scheme B</div><span class="small">Removed in Scheme B.</span>' + (i >= 0 ? '<div class="row"><button class="button button-secondary" data-sim="undo" data-i="' + i + '">Put it back</button></div>' : '') + '</div>'; }
    const f = n.sql && !n.fx ? 'sql' : 'fx';
    return '<div class="sim-side"><div class="col-title">Change it in Scheme B</div>' +
      '<div class="row" style="gap:8px;flex-wrap:nowrap"><span class="text-input" style="flex:1"><input id="ss-n" type="text" value="' + esc(n.n) + '" aria-label="Block name"></span><button class="button button-secondary" data-sim="ren" data-id="' + n.id + '">Rename</button></div>' +
      '<textarea id="ss-fx" aria-label="' + (f === 'sql' ? 'SQL' : 'Formula') + '" placeholder="' + (f === 'sql' ? 'SQL' : 'Formula, e.g. \'Block A\' - \'Block B\'') + '">' + esc(n[f] || '') + '</textarea>' +
      '<div class="row" style="gap:8px"><button class="button button-secondary" data-sim="fx" data-id="' + n.id + '" data-f="' + f + '">Apply the ' + (f === 'sql' ? 'SQL' : 'formula') + '</button></div>' +
      '<div class="small">Inputs (click one to disconnect it)</div><div class="row" style="gap:4px">' + (n.deps.length ? n.deps.map((d) => '<button class="sim-x" data-sim="unlink" data-a="' + d + '" data-b="' + n.id + '" title="Stop reading this block">' + esc(BL.by[d].n) + '<i>&times;</i></button>').join('') : '<span class="small">None</span>') + '</div>' +
      '<div class="row" style="gap:8px;flex-wrap:nowrap">' + sel('ss-in', nodeOpts(n.deps.concat([n.id])), '') + '<button class="button button-secondary" data-sim="link" data-b="' + n.id + '">Add input</button></div>' +
      '<div class="row"><button class="button button-ghost" data-sim="del" data-id="' + n.id + '" style="color:#740c19">Remove this block</button></div></div>'; };
  S.bind = () => {};
  /* a tool is active: clicks in the drawing build the change */
  S.click = (id) => { if (!S.on || !S.tool) return false; const n = BL.by[id];
    if (!n) { BL.status('<b>Open the group first</b> (double-click it) to pick a block inside.'); return true; }
    if (S.tool === 'remove') { push({ t: 'del', id }, id); return true; }
    if (!S.from) { S.from = id; refreshPane(); BL.repaint(); return true; }
    const a = S.from; S.from = ''; push({ t: S.tool === 'connect' ? 'link' : 'unlink', a, b: id }, id); refreshPane(); return true; };
  function refreshPane() { const p = document.querySelector('[data-pane="sim"]'); if (!p) return; const d = document.createElement('div'); d.innerHTML = S.pane(); const np = d.firstChild; if (np) { np.open = p.open; p.innerHTML = np.innerHTML; } }
  function readForm() { const F = S.form; if (!F) return; const g = (i) => document.getElementById(i); if (g('sb-n')) { F.n = g('sb-n').value; F.k = g('sb-k').value; F.st = g('sb-st').value; F.f = g('sb-f').value; F.fx = g('sb-fx').value; } }
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'block';
  document.addEventListener('change', (e) => { const t = e.target; if (!S.form || !t || !t.id) return;
    if (t.id === 'sb-in' && t.value) { readForm(); S.form.deps.push(t.value); if (S.form.auto && BL.by[t.value]) { const si = BL.M.stages.findIndex((x) => x.id === BL.by[t.value].st), ci = BL.M.stages.findIndex((x) => x.id === S.form.st); if (si > ci || S.form.deps.length === 1) { S.form.st = BL.by[t.value].st; S.form.f = BL.by[t.value].f; } } refreshPane(); } else if (t.id === 'sb-st') { readForm(); S.form.auto = false; refreshPane(); } });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-sim]'); if (!b) return; const a = b.dataset.sim, M = BL.M; e.preventDefault();
    if (a === 'toggle') { S.on = !S.on; S.tool = ''; S.from = ''; S.form = null; stopReplay(); if (!S.on && !S.ops.length) S.show = 'A'; if (S.on && S.ops.length && S.show !== 'B') { S.show = 'B'; apply({ anim: true }); } else BL.redraw();
      if (S.on) { BL.store.panes = BL.store.panes || {}; BL.store.panes.sim = true; const p = document.querySelector('[data-pane="sim"]'); if (p) p.open = true; } return; }
    if (a === 'showA' || a === 'showB') { stopReplay(); const w = a === 'showA' ? 'A' : 'B'; if (S.show === w) return; S.show = w; S.tool = ''; S.from = ''; apply({ anim: true }); BL.status(w === 'A' ? '<b>Scheme A</b>: the model as it stands.' : '<b>Scheme B</b>: the draft, with ' + good().length + ' change' + (good().length === 1 ? '' : 's') + '.'); return; }
    if (a === 'form') { S.tool = ''; S.from = ''; const cur = BL.by[BL.store.sel] || M.nodes[0]; S.form = S.form ? null : { n: '', k: 'metric', st: cur.st, f: cur.f, deps: [], fx: '', auto: true }; refreshPane(); BL.repaint(); const i = document.getElementById('sb-n'); if (i) i.focus(); return; }
    if (a === 'tool') { S.form = null; S.from = ''; S.tool = S.tool === b.dataset.v ? '' : b.dataset.v; if (S.tool && S.show !== 'B') { S.show = 'B'; apply({}); } else { refreshPane(); BL.repaint(); } return; }
    if (a === 'fdel') { readForm(); S.form.deps = S.form.deps.filter((d) => d !== b.dataset.id); refreshPane(); return; }
    if (a === 'fpins') { readForm(); BL.pins.forEach((p) => p.ids.forEach((id) => { if (!S.form.deps.includes(id) && BL.by[id] && BL.by[id].dr !== 'del') S.form.deps.push(id); })); refreshPane(); return; }
    if (a === 'fcancel') { S.form = null; refreshPane(); return; }
    if (a === 'fadd') { readForm(); const F = S.form, name = F.n.trim(); if (!name) { BL.status('<b>Give the new block a name.</b>'); const i = document.getElementById('sb-n'); if (i) i.focus(); return; }
      if (M.nodes.some((n) => n.n === name)) { BL.status('<b>Not added</b>: another block is already called “' + esc(name) + '”.'); return; }
      let id = 'sb_' + slug(name), k = 2; while (BL.by[id] || S.ops.some((o) => o.id === id && o.t === 'add')) id = 'sb_' + slug(name) + '_' + k++;
      S.form = null; push({ t: 'add', id, n: name, k: F.k, st: F.st, f: F.f, deps: F.deps.slice(), fx: F.fx.trim() }); return; }
    if (a === 'undo') { undo(+b.dataset.i); return; } if (a === 'keep') { keep(); return; } if (a === 'discard') { discard(); return; } if (a === 'replay') { replay(); return; }
    if (a === 'ren') { const v = (document.getElementById('ss-n') || {}).value || '', n = BL.by[b.dataset.id]; if (!v.trim() || !n || v.trim() === n.n) return; push({ t: 'ren', id: n.id, n: v.trim() }, n.id); return; }
    if (a === 'fx') { const v = (document.getElementById('ss-fx') || {}).value || '', n = BL.by[b.dataset.id]; if (!n || v === (n[b.dataset.f] || '')) return; push({ t: 'fx', id: n.id, field: b.dataset.f, v }, n.id); return; }
    if (a === 'unlink') { push({ t: 'unlink', a: b.dataset.a, b: b.dataset.b }, b.dataset.b); return; }
    if (a === 'link') { const v = (document.getElementById('ss-in') || {}).value; if (!v) { BL.status('<b>Pick the block to read</b> in the list first.'); return; } push({ t: 'link', a: v, b: b.dataset.b }, b.dataset.b); return; }
    if (a === 'del') { push({ t: 'del', id: b.dataset.id }, b.dataset.id); return; }
  });
})();
