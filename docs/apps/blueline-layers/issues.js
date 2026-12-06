/* Blueline layer: Issues and ownership. Issue markers on their source blocks, the downstream impact of a selected issue
   (blocks, people, decisions at risk), and an owner for every block (colour by owner). Data: blueline-models/<model>-issues.json */
(function () {
  if (!window.BL) return;
  const SEV = { high: ['#d02b41', '#fff0f2', '#740c19', 'High'], medium: ['#f3b921', '#fff8e5', '#7a5d11', 'Medium'], low: ['#949fb2', '#f7f7f8', '#5a657a', 'Low'] };
  const css = document.createElement('style'); css.id = 'bl-issues-css';
  css.textContent = '.iss .box:not(.ihit):not(.isrc){opacity:.12}.box.ihit .t{stroke:#f3b921;stroke-width:1.8}.box.isrc .t{stroke:#d02b41;stroke-width:2.6}' +
    '.drop.iflow{opacity:1!important;stroke:#d02b41;stroke-width:1.6;stroke-dasharray:4 5;animation:run 1s linear infinite}.iss .drop:not(.iflow){opacity:.05}' +
    '.av.ihit circle{stroke:#d02b41!important;stroke-width:3}.iss .av:not(.ihit){opacity:.3}.imark{cursor:pointer}.imark text{font-size:9px;font-weight:500}' +
    '.iss-list{display:flex;flex-direction:column;border:1px solid rgba(2,13,35,.08);border-radius:4px;background:#fff;width:100%}' +
    '.iss-row{display:grid;grid-template-columns:72px minmax(0,1fr) 120px 96px;gap:24px;align-items:center;padding:8px 12px;border:0;border-bottom:1px solid rgba(2,13,35,.08);background:none;text-align:left;font:400 13px/20px sans-serif;color:#020d23;cursor:pointer}' +
    '.iss-row>span{min-width:0}.iss-row .trunc{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.iss-row:last-child{border-bottom:0}.iss-row:hover{background:rgba(2,13,35,.04)}.iss-row.on{background:#f0f5ff}.iss-row:focus-visible{outline:0;box-shadow:0 0 0 3px #95b9ff}' +
    '.sev{display:inline-flex;align-items:center;gap:4px;font-size:12px;line-height:12px;padding:6px 8px;border-radius:5000px}.own{display:inline-flex;align-items:center;gap:6px;font-size:12px}' +
    '.own i{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;font-style:normal;font-size:9px;font-weight:500}' +
    '@media(max-width:700px){.iss-row{grid-template-columns:64px minmax(0,1fr);gap:8px}.iss-row .hide{display:none}}@media(prefers-reduced-motion:reduce){.drop.iflow{animation:none}}';
  document.head.appendChild(css);
  const L = { id: 'issues', name: 'Issues and ownership', data: null, sel: '', owners: {}, step: 0 };
  const person = (id) => (BL.M.people || []).find((p) => p.id === id);
  const avatar = (p) => p ? '<span class="own"><i style="background:' + p.c[1] + ';color:' + p.c[0] + '">' + BL.initials(p.n) + '</i>' + BL.esc(p.n) + '</span>' : '';
  const sevChip = (s) => { const v = SEV[s] || SEV.low; return '<span class="sev" style="background:' + v[1] + ';color:' + v[2] + '">' + v[3] + '</span>'; };
  function impact(is) { const hit = BL.walk(is.src, 'users', new Set()); hit.add(is.src); const people = (BL.M.people || []).filter((p) => (p.uses || []).some((u) => hit.has(u))); return { hit, people }; }
  L.load = async (M) => {
    L.data = null; L.sel = ''; L.owners = {};
    try { const r = await fetch(BL.modelFile('issues')); if (r.ok) L.data = await r.json(); } catch (e) { L.data = null; }
    if (!L.data) return; const o = L.data.owners || {};
    M.nodes.forEach((n) => { L.owners[n.id] = (o.byId || {})[n.id] || (o.byStage || {})[n.st] || ''; });
    L.data.issues = (L.data.issues || []).filter((is) => BL.by[is.src]);
  };
  L.ctl = () => {
    if (!L.data) return '<span class="small">No issues file for this model.</span>';
    return '<label class="field small" style="gap:8px"><input type="checkbox" id="iss-own"' + (BL.store.issOwn ? ' checked' : '') + '> Colour by owner</label>' +
      '<button class="button button-ghost" id="iss-step">' + (L.timer ? 'Stop' : 'Step through issues') + '</button>';
  };
  L.pane = () => {
    if (!L.data) return '';
    return (BL.pane || ((i, t, u, h) => h))('iss', 'Issues', L.data.issues.length + ' open. Click one to trace its impact.', '<div class="iss-list" role="list" aria-label="Issues">' + L.data.issues.map((is) => { const im = impact(is);
        return '<button class="iss-row' + (is.id === L.sel ? ' on' : '') + '" role="listitem" data-iss="' + is.id + '">' + sevChip(is.sev) + '<span><b style="font-weight:500">' + BL.esc(is.title) + '</b><br><span class="small">' + BL.esc(is.type) + ' &middot; ' + im.hit.size + ' blocks and ' + im.people.length + ' people affected</span></span><span class="hide">' + avatar(person(is.owner)) + '</span><span class="hide small trunc" title="' + BL.esc(BL.by[is.src].n) + '">' + BL.esc(BL.by[is.src].n) + '</span></button>'; }).join('') + '</div>') +
      '<span class="small">' + BL.esc(L.data.note || '') + '</span>';
  };
  function card(is) {
    const im = impact(is), owner = person(is.owner), rep = person(is.reported), hit = [...im.hit].map((id) => BL.by[id]).filter(Boolean);
    BL.side('<div class="kind"><span class="chip">Issue</span>' + sevChip(is.sev) + '<span class="small">' + BL.esc(is.type) + '</span></div>' +
      '<div style="font-size:22px;line-height:32px;font-weight:500">' + BL.esc(is.title) + '</div><p style="margin:0">' + BL.esc(is.detail) + '</p>' +
      '<div><div class="col-title">Starts at</div><div class="chips" style="margin-top:4px">' + BL.bnBtn(BL.by[is.src]) + '</div></div>' +
      '<div><div class="col-title">Owner (who fixes it)</div><div style="margin-top:4px">' + (avatar(owner) || '<span class="small">Unassigned</span>') + '</div></div>' +
      (is.quote ? '<div><div class="col-title">Raised in the meetings</div><p style="margin:4px 0 0">' + avatar(rep) + ': "' + BL.esc(is.quote) + '"</p></div>' : '') +
      '<div><div class="col-title">Affects ' + hit.length + ' blocks</div><div class="chips" style="margin-top:4px">' + hit.slice(0, 12).map(BL.bnBtn).join('') + (hit.length > 12 ? '<span class="chip">+' + (hit.length - 12) + ' more</span>' : '') + '</div></div>' +
      '<div><div class="col-title">People and decisions at risk</div>' + (im.people.length ? im.people.map((p) => '<p style="margin:6px 0 0">' + avatar(p) + '<br><span class="small">' + BL.esc(p.decides || '') + '</span></p>').join('') : '<p class="small" style="margin:4px 0 0">Nobody uses an affected block directly.</p>') + '</div>' +
      '<div><div class="col-title">Next step</div><p style="margin:4px 0 0">' + BL.esc(is.next || '') + '</p></div><p class="small" style="margin:0">' + BL.esc(L.data.note || '') + '</p>');
  }
  L.drawAxo = ({ P, iso, pt }) => {
    if (!L.data) return {}; const floors = {};
    L.data.issues.forEach((is) => { const p = P[is.src]; if (!p) return; const v = SEV[is.sev] || SEV.low, q = iso(p.x + 7, p.y + 7, p.z + BL.HEIGHT[BL.by[is.src].k] + 16);
      floors[p.f] = (floors[p.f] || '') + '<g class="imark" data-iss="' + is.id + '" transform="translate(' + pt(q) + ')"><title>' + BL.esc(is.title) + '</title><path d="M0 -8L8 6H-8Z" fill="' + v[1] + '" stroke="' + v[0] + '" stroke-width="1.4" stroke-linejoin="round"/><text y="4" text-anchor="middle" fill="' + v[2] + '">!</text></g>'; });
    return { floors };
  };
  L.paint = (svg) => {
    if (!L.data) return; const g = svg.querySelector('.g'), is = L.data.issues.find((x) => x.id === L.sel), im = is ? impact(is) : null;
    g.classList.toggle('iss', !!im);
    svg.querySelectorAll('.box').forEach((el) => { const id = el.dataset.id; el.classList.toggle('ihit', !!im && im.hit.has(id) && id !== is.src); el.classList.toggle('isrc', !!im && id === is.src);
      const o = BL.store.issOwn && person(L.owners[id]); if (o) { el.style.setProperty('--kt', o.c[1]); el.style.setProperty('--ks', o.c[1]); el.style.setProperty('--k', o.c[0]); } });
    svg.querySelectorAll('.drop').forEach((el) => el.classList.toggle('iflow', !!im && im.hit.has(el.dataset.a) && im.hit.has(el.dataset.b)));
    svg.querySelectorAll('.av').forEach((el) => el.classList.toggle('ihit', !!im && im.people.some((p) => p.id === el.dataset.p)));
  };
  function choose(id) { L.sel = L.sel === id ? '' : id; document.querySelectorAll('.iss-row').forEach((b) => b.classList.toggle('on', b.dataset.iss === L.sel)); const is = L.data.issues.find((x) => x.id === L.sel); if (is) card(is); if (BL.svg) L.paint(BL.svg); }
  L.bind = ({ fig }) => {
    if (!L.data || !BL.on('issues')) { clearInterval(L.timer); L.timer = 0; return; }
    document.querySelectorAll('.iss-row').forEach((b) => { b.onclick = () => choose(b.dataset.iss); });
    if (fig) fig.addEventListener('click', (e) => { const m = e.target.closest('.imark'); if (m) { e.stopPropagation(); choose(m.dataset.iss); } }, true);
    const own = document.getElementById('iss-own'); if (own) own.onchange = () => { BL.store.issOwn = own.checked; BL.save(); BL.redraw(); };
    const st = document.getElementById('iss-step'); if (st) st.onclick = () => {
      if (L.timer) { clearInterval(L.timer); L.timer = 0; st.textContent = 'Step through issues'; return; }
      const ids = L.data.issues.map((x) => x.id); L.step = 0; const go = () => { if (!BL.svg || BL.sheet !== 'axo' || !BL.on('issues')) { clearInterval(L.timer); L.timer = 0; return; } L.sel = ''; choose(ids[L.step % ids.length]); L.step++; };
      go(); L.timer = setInterval(go, 6000); st.textContent = 'Stop'; };
    if (L.sel) { const is = L.data.issues.find((x) => x.id === L.sel); if (is) card(is); }
  };
  BL.add(L);
})();
