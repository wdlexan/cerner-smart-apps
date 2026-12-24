/* Dx Checklists: your own expected tests / treatments per diagnosis, compared against the chart and the notebook text.
   Defaults: /data/dx_checklists.json; your edits: localStorage tk_dx_checklists_v1. Needs js/gdmt-checker.js (clause and negation parsing).
   Top half is pure logic (window.DXC + module.exports, tests/test_dx_comparator.js); the bottom half adds a badge strip to the Rounding notebook's
   Problems tab and a side drawer. Keyword matching in this browser only; no external calls. A reminder list, not verified decision support. */
(function (root) {
  'use strict';
  const G = root.GDMT || (typeof require === 'function' ? require('./gdmt-checker.js') : null);
  const reEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /* whole words; up to 3 capitals ("CAP", "EF", "Na") must match case exactly so "cap" (capsule) never counts */
  const word = (t) => new RegExp('(?<![A-Za-z0-9])' + reEsc(t).replace(/[ -]+/g, '[\\s-]*') + '(?![A-Za-z0-9+])', /^(?:[A-Z]{2,3}|Na|Cr|Hb)$/.test(t) ? '' : 'i');
  const aliasesOf = (item) => (item.aliases && item.aliases.length ? item.aliases : [item.label]);
  const hit = (text, aliases) => aliases.find((a) => word(a).test(text)) || '';
  const short = (label) => String(label).replace(/\s*\((?!if\b).*?\)/gi, '').trim();

  const ORDER_START = /^(?:[-•*]\s*)?(?:(?:A\/P|P|Plan)\s*:\s*)?(?:will |please |plan(?:ned)?:? (?:to )?)?(?:order\w*|check|get|obtain|send|repeat|need\w*|arrange|request|add|pending|to do|have ordered|consider)\b/i;
  const PENDING = /\b(?:pending|ordered|awaited|awaiting|to be done|not (?:yet )?(?:done|performed|obtained|sent|drawn)|outstanding|will (?:get|order|check|obtain))\b|\b(?:order|check|obtain|send|repeat|need\w*|arrange|request|consider)\b/i;
  const NOT_BEFORE = /(?:\bno\b|\bnot\b|\bwithout\b|\bnever\b)(?:\s+(?:prior|previous|recent))?\s*$/i;
  /* Test mentions, one entry per comma piece: pending = ordered / planned / not done. "will order CBC, BNP" and "CBC, BNP pending" cover the whole list. */
  function testPieces(parts) {
    const out = [];
    parts.join('\n').split(/\r?\n|;|\.(?=\s|$)/).forEach((sentence) => {
      let carry = false; const pieces = [];
      sentence.split(/,|\bbut\b/i).map((x) => x.trim()).filter(Boolean).forEach((t) => {
        const bare = t.split(/\s+/).length <= 3 && !/\d|normal|neg|pos/i.test(t.replace(/SpO2|O2|T4|B12/gi, ''));
        if (ORDER_START.test(t)) carry = true; else if (!bare) carry = false;
        const own = PENDING.test(t);
        if (own && /(?:pending|ordered)\W*$/i.test(t)) for (let i = pieces.length - 1; i >= 0 && pieces[i].bare; i--) pieces[i].pending = true;
        pieces.push({ text: t, bare: bare, pending: carry || own });
      });
      out.push.apply(out, pieces);
    });
    return out;
  }

  const codeText = (c) => String((c && (c.text || ((c.coding || [])[0] || {}).display)) || '');
  const medName = (m) => codeText(m.medicationCodeableConcept) || String((m.medicationReference && m.medicationReference.display) || '') || (m.contained || []).map((c) => codeText(c.code)).filter(Boolean)[0] || '';
  const clip = (s) => (s.length > 90 ? s.slice(0, 89) + '…' : s);

  /* input: { parts:[text], meds, conditions:[{text}], observations, bp, labs:[{name,value,unit,date}], pending:[{test,status,result}] } */
  function matchTest(item, input, pieces) {
    const al = aliasesOf(item), found = [];
    (input.observations || []).forEach((o) => { const n = codeText(o.code); if (hit(n, al) && o.valueQuantity) found.push({ d: String(o.effectiveDateTime || o.issued || ''), t: n + ' ' + o.valueQuantity.value }); });
    (input.bp || []).forEach((o) => (o.component || []).forEach((c) => { const n = codeText(c.code); if (hit(n, al) && c.valueQuantity) found.push({ d: String(o.effectiveDateTime || ''), t: n + ' ' + c.valueQuantity.value }); }));
    (input.labs || []).forEach((l) => { if (hit(String(l.name || ''), al) && String(l.value || '').trim()) found.push({ d: String(l.date || ''), t: l.name + ' ' + l.value }); });
    if (found.length) { const x = found.sort((a, b) => a.d.localeCompare(b.d))[found.length - 1]; return { state: 'done', evidence: x.t + (x.d ? ' (' + x.d.slice(0, 10) + ')' : '') }; }
    let wait = '';
    for (const x of input.pending || []) {
      if (!hit(String(x.test || ''), al)) continue;
      if (String(x.result || '').trim()) return { state: 'done', evidence: clip(x.test + ': ' + x.result) };
      wait = x.test + ' on Tests to review, no result';
    }
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i], a = hit(p.text, al); if (!a) continue;
      const m = word(a).exec(p.text);
      if (NOT_BEFORE.test(p.text.slice(0, m.index))) continue;
      if (p.pending) { wait = wait || p.text; continue; }
      return { state: 'done', evidence: clip(p.text) };
    }
    return { state: 'missing', evidence: wait ? clip('Ordered / planned, no result: ' + wait) : '' };
  }

  function matchTreatment(item, input, cl) {
    const al = aliasesOf(item), chart = (input.meds || []).map(medName).filter((n) => n && hit(n, al));
    const last = {};
    cl.forEach((c) => { al.forEach((a) => { if (word(a).test(c.text)) last[a] = { s: G.clauseStatus(c, a), t: c.text }; }); });
    if (chart.length) {
      const odd = Object.keys(last).filter((a) => hit(chart[0], [a]) && last[a].s !== 'active' && last[a].s !== 'planned');
      return { state: 'done', evidence: clip('Chart: ' + chart[0] + (odd.length ? ' (notes say: "' + last[odd[0]].t + '")' : '')) };
    }
    const on = Object.keys(last).filter((a) => last[a].s === 'active')[0];
    if (on) return { state: 'done', evidence: clip(last[on].t) };
    const other = Object.keys(last)[0];
    return { state: 'missing', evidence: other ? clip('Not counted (' + last[other].s + '): "' + last[other].t + '"') : '' };
  }

  function matchDiagnosis(card, input) {
    const al = card.aliases && card.aliases.length ? card.aliases : [card.diagnosis];
    for (const c of input.conditions || []) if (hit(c.text || '', al)) return 'chart: ' + c.text;
    for (const c of G.clauses((input.parts || []).join('\n'))) for (const a of al) if (word(a).test(c.text) && G.affirmed(c.text, a)) return c.text;
    return '';
  }

  const key = (card, kind, item) => card.id + '|' + kind + '|' + item.label;
  function evaluate(card, input, dismissed) {
    const parts = (input.parts || []).filter(Boolean), cl = G.clauses(parts.join('\n')), pieces = testPieces(parts);
    const run = (kind, list, fn) => (list || []).map((item) => {
      const k = key(card, kind, item), r = dismissed && dismissed[k] ? { state: 'dismissed', evidence: '' } : fn(item);
      return { key: k, label: item.label, state: r.state, evidence: r.evidence };
    });
    const tests = run('test', card.tests, (i) => matchTest(i, input, pieces));
    const treatments = run('tx', card.treatments, (i) => matchTreatment(i, input, cl));
    const count = (l) => ({ done: l.filter((x) => x.state === 'done').length, total: l.filter((x) => x.state !== 'dismissed').length });
    return { id: card.id, diagnosis: card.diagnosis, matched: matchDiagnosis(card, input), tests: tests, treatments: treatments, nTests: count(tests), nTx: count(treatments) };
  }
  const badge = (r) => r.diagnosis + ' — Tests: ' + r.nTests.done + '/' + r.nTests.total + ' · Treatments: ' + r.nTx.done + '/' + r.nTx.total;
  function missingLine(r) {
    const m = (l) => l.filter((x) => x.state === 'missing').map((x) => short(x.label)).join(', ');
    const t = m(r.tests), x = m(r.treatments);
    if (!t && !x) return r.diagnosis + ': no missing checklist items.';
    return r.diagnosis + ' missing — ' + [t && 'Tests: ' + t, x && 'Treatments: ' + x].filter(Boolean).join('; ') + '.';
  }

  /* editor text: one item per line, "Label | alias, alias" */
  const toLines = (items) => (items || []).map((i) => i.label + (i.aliases && i.aliases.length ? ' | ' + i.aliases.join(', ') : '')).join('\n');
  const split = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
  const fromLines = (text) => String(text || '').split(/\r?\n/).map((l) => { const at = l.indexOf('|'), label = (at < 0 ? l : l.slice(0, at)).trim(); return { label: label, aliases: at < 0 ? [] : split(l.slice(at + 1)) }; }).filter((i) => i.label);
  const valid = (list) => Array.isArray(list) && list.every((c) => c && typeof c.id === 'string' && typeof c.diagnosis === 'string');

  const api = { evaluate, badge, missingLine, testPieces, toLines, fromLines, split, valid };
  root.DXC = api;
  if (typeof module !== 'undefined') module.exports = api;

  /* ---------------- UI: Rounding notebook ---------------- */
  if (typeof document === 'undefined' || typeof VIEWS === 'undefined') return;
  const STORE = 'tk_dx_checklists_v1';
  const siteRoot = new URL('../../../', location.href).href;
  let defaults = null, list = null, results = [], input = null, editing = '', seq = 0;
  const h = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function load() {
    if (list) return list;
    try { const s = JSON.parse(localStorage.getItem(STORE) || 'null'); if (valid(s)) return (list = s); } catch (e) {}
    const r = await fetch(siteRoot + 'data/dx_checklists.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('HTTP ' + r.status);
    defaults = await r.json(); return (list = JSON.parse(JSON.stringify(defaults)));
  }
  const store = () => { try { localStorage.setItem(STORE, JSON.stringify(list.filter((c) => !c.draft))); } catch (e) { toast('Could not save the checklists in this browser.'); } };
  async function chartData(p) {
    try { const w = window.parent; if (w && w !== window && typeof w.TKFhirData === 'function') return (await w.TKFhirData({ id: p.id, mrn: p.mrn, phn: p.phn })) || {}; } catch (e) {}
    return {};
  }
  function inputFor(p, fd) {
    const a = p.admission || {};
    const meds = (a.meds || []).filter((m) => m && m.name).map((m) => (/stop|discontinu|hold|held/i.test((m.dc || '') + ' ' + (m.group || '')) ? 'held ' : '') + [m.name, m.dose, m.freq].filter(Boolean).join(' '));
    const notes = (p.notes || []).slice().sort((x, y) => String(x.date).localeCompare(String(y.date))).map((n) => n.text);
    const problems = (a.problems || []).filter((x) => x && x.text && x.status !== 'Resolved').map((x) => x.text + (x.plan ? '\n' + x.plan : ''));
    const imaging = (p.imaging || []).map((x) => Object.keys(x).map((k) => (typeof x[k] === 'string' ? x[k] : '')).join(' '));
    const parts = [a.raw, a.medsRaw, meds.join('\n'), p.reason, (p.gdmt || {}).paste].concat(imaging, problems, notes, [(p.noteDraft || {}).text]);
    return { parts: parts.filter(Boolean), meds: fd.meds || [], conditions: fd.conditions || [], observations: fd.observations || [], bp: fd.bp || [], labs: p.labs || [], pending: p.pending || [] };
  }

  const st = document.createElement('style');
  st.textContent = '.dxcBar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 10px}' +
    '#dxcDrawer{position:fixed;top:0;right:0;bottom:0;width:min(520px,100%);background:var(--card);color:var(--ink);border-left:1px solid var(--line);box-shadow:-6px 0 24px rgba(0,0,0,.18);z-index:9000;overflow:auto;padding:10px 12px;box-sizing:border-box}' +
    '#dxcDrawer[hidden]{display:none}#dxcDrawer summary{cursor:pointer;font-weight:700;padding:6px 10px}#dxcDrawer .dxc-b{padding:0 10px 10px}#dxcDrawer h4{margin:8px 0 2px}' +
    '.dxc-i{display:flex;gap:6px;align-items:flex-start;border-top:1px solid var(--line);padding:4px 0}.dxc-i>div{flex:1}.dxc-missing{background:var(--ambbg)}.dxc-missing b{color:var(--amb)}.dxc-dismissed b{text-decoration:line-through;color:var(--mut)}' +
    '#dxcDrawer textarea,#dxcDrawer input[type=text]{width:100%;box-sizing:border-box}.dxc-notes{white-space:pre-wrap;font-size:12.5px;background:var(--acc2);border-radius:6px;padding:6px 8px;margin:6px 0}';
  document.head.appendChild(st);
  const drawer = document.createElement('aside'); drawer.id = 'dxcDrawer'; drawer.className = 'no-print'; drawer.hidden = true; drawer.setAttribute('aria-label', 'Dx Checklists');
  document.body.appendChild(drawer);

  const row = (x) => '<div class="dxc-i dxc-' + x.state + '"><span>' + { done: '✅', missing: '⚠️', dismissed: '➖' }[x.state] + '</span><div><b>' + h(x.label) + '</b>' + (x.evidence ? '<div class="mut">' + h(x.evidence) + '</div>' : '') +
    '</div>' + (x.state === 'done' ? '' : '<button type="button" class="sm" data-dxc="dismiss" data-k="' + h(x.key) + '">' + (x.state === 'dismissed' ? 'Restore' : 'N/A') + '</button>') + '</div>';
  function editor(c) {
    return '<label>Diagnosis<input type="text" id="dxcName" value="' + h(c.diagnosis) + '"></label><label>Match aliases (comma separated)<input type="text" id="dxcAl" value="' + h((c.aliases || []).join(', ')) + '"></label>' +
      '<div class="mut">Tests and treatments: one per line, written as <b>Label | alias, alias</b>. Add or delete lines.</div>' +
      '<label>Tests / Workup<textarea id="dxcTests" rows="7">' + h(toLines(c.tests)) + '</textarea></label><label>Treatments / Meds<textarea id="dxcTx" rows="6">' + h(toLines(c.treatments)) + '</textarea></label>' +
      '<label>Notes (clinical pearls; no patient identifiers, this is exported)<textarea id="dxcNotes" rows="5">' + h(c.notes || '') + '</textarea></label>' +
      '<button type="button" class="pri sm" data-dxc="save">Save</button> <button type="button" class="sm" data-dxc="cancel">Cancel</button> <button type="button" class="sm" data-dxc="del">Delete diagnosis</button>';
  }
  function cardHtml(c, r, open) {
    const body = editing === c.id ? editor(c) : (r.matched ? '<div class="mut">Matched on: ' + h(clip(r.matched)) + '</div>' : '') +
      (c.notes ? '<div class="dxc-notes">' + h(c.notes) + '</div>' : '') +
      '<h4>Tests / Workup</h4>' + (r.tests.map(row).join('') || '<div class="mut">None</div>') + '<h4>Treatments / Meds</h4>' + (r.treatments.map(row).join('') || '<div class="mut">None</div>') +
      '<div style="margin-top:8px"><button type="button" class="pri sm" data-dxc="copy" data-id="' + h(c.id) + '">Copy Missing Items</button> <button type="button" class="sm" data-dxc="edit" data-id="' + h(c.id) + '">Edit</button></div>';
    return '<details class="card" style="padding:0" data-card="' + h(c.id) + '"' + (open || editing === c.id ? ' open' : '') + '><summary>' + h(r.matched ? badge(r) : c.diagnosis) + '</summary><div class="dxc-b">' + body + '</div></details>';
  }
  const openSet = () => new Set(Array.from(drawer.querySelectorAll('details[data-card][open]')).map((d) => d.dataset.card));
  function drawDrawer(focusId) {
    if (drawer.hidden || !list) return;
    const open = openSet(); if (focusId) open.add(focusId);
    const all = list.map((c, i) => ({ c: c, r: results[i] })), on = all.filter((x) => x.r.matched), off = all.filter((x) => !x.r.matched);
    const top = drawer.scrollTop;
    const typed = Array.from(drawer.querySelectorAll('input, textarea')).map((el) => [el.id, el.value]), was = drawer.dataset.editing;   // a redraw must not wipe unsaved typing
    drawer.innerHTML = '<div class="dxcBar"><b style="flex:1">Dx Checklists</b><button type="button" class="sm" data-dxc="close">Close</button></div>' +
      (on.map((x) => cardHtml(x.c, x.r, open.has(x.c.id) || on.length === 1)).join('') || '<div class="mut">No checklist matches this patient.</div>') +
      (off.length ? '<h4>Other checklists</h4>' + off.map((x) => cardHtml(x.c, x.r, open.has(x.c.id))).join('') : '') +
      '<div class="dxcBar" style="margin-top:10px"><button type="button" class="sm" data-dxc="new">+ New diagnosis</button><button type="button" class="sm" data-dxc="export">Export dx_checklists.json</button><button type="button" class="sm" data-dxc="reset">Reset to repo defaults</button></div>' +
      '<div class="mut">Keyword matching: verify against the chart. Edits are saved in this browser only; export to back them up.</div>';
    drawer.scrollTop = top;
    if (editing && was === editing) typed.forEach(([id, v]) => { const el = drawer.querySelector('#' + id); if (el) el.value = v; });
    drawer.dataset.editing = editing;
  }
  async function refresh(focusId) {
    const p = curP(), my = ++seq; if (!p) return;
    try { await load(); } catch (e) { const b = document.querySelector('.dxcBox'); if (b) b.textContent = 'Dx Checklists could not be loaded.'; return; }
    const fd = await chartData(p);
    if (my !== seq || curP() !== p) return;
    input = inputFor(p, fd);
    results = list.map((c) => evaluate(c, input, (p.dxc || {}).dismissed));
    const box = document.querySelector('.dxcBox');
    if (box) box.innerHTML = results.filter((r) => r.matched).map((r) => '<button type="button" class="chip" data-dxc="show" data-id="' + h(r.id) + '">' + h(badge(r)) + '</button>').join('') +
      '<button type="button" class="chip" data-dxc="show">📋 Dx Checklists</button>';
    drawDrawer(focusId);
  }
  function download() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(list, null, 2) + '\n'], { type: 'application/json' }));
    a.download = 'dx_checklists.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-dxc]'); if (!b) return;
    const act = b.dataset.dxc, id = b.dataset.id, val = (x) => drawer.querySelector(x).value;
    if (act === 'show') { drawer.hidden = false; refresh(id); }
    else if (act === 'close') { drawer.hidden = true; editing = ''; list = list && list.filter((x) => !x.draft); }
    else if (act === 'dismiss') {
      const p = curP(); p.dxc = p.dxc || {}; const d = (p.dxc.dismissed = p.dxc.dismissed || {});
      if (d[b.dataset.k]) delete d[b.dataset.k]; else d[b.dataset.k] = true; save(); refresh();
    } else if (act === 'copy') {
      const t = missingLine(results[list.findIndex((c) => c.id === id)]);
      try { navigator.clipboard.writeText(t).then(() => toast('Copied the missing items.'), () => toast('Could not copy.')); } catch (x) { toast('Could not copy.'); }
    } else if (act === 'edit') { editing = id; drawDrawer(id); }
    else if (act === 'cancel') { const c = list.find((x) => x.id === editing); if (c && c.draft) list.splice(list.indexOf(c), 1); editing = ''; refresh(); }
    else if (act === 'save') {
      const c = list.find((x) => x.id === editing); if (!c) return;
      const name = val('#dxcName').trim(); if (!name) { toast('Give the diagnosis a name.'); return; }
      Object.assign(c, { diagnosis: name, aliases: split(val('#dxcAl')), tests: fromLines(val('#dxcTests')), treatments: fromLines(val('#dxcTx')), notes: val('#dxcNotes') });
      delete c.draft; editing = ''; store(); toast('Checklist saved.'); refresh(c.id);
    } else if (act === 'del') {
      const i = list.findIndex((x) => x.id === editing); if (i < 0 || !confirm('Delete the "' + list[i].diagnosis + '" checklist?')) return;
      list.splice(i, 1); editing = ''; store(); refresh();
    } else if (act === 'new') {
      list = list.filter((x) => !x.draft); editing = 'dx-' + Date.now().toString(36); list.push({ id: editing, diagnosis: 'New diagnosis', aliases: [], tests: [], treatments: [], notes: '', draft: true }); refresh(editing);
    } else if (act === 'export') { list = list.filter((x) => !x.draft); download(); }
    else if (act === 'reset') {
      if (!confirm('Replace your checklists in this browser with the repo defaults? Export first if you want to keep your edits.')) return;
      try { localStorage.removeItem(STORE); } catch (x) {} list = null; editing = ''; refresh();
    }
  });

  const pr = VIEWS.problems;
  VIEWS.problems = function (p) { setTimeout(refresh, 0); return '<div class="dxcBox dxcBar no-print"></div>' + pr.apply(this, arguments); };
  const rm = renderMain;   // switching patient or tab must never leave another patient's results in the open drawer
  let shown = curP() && curP().id;
  renderMain = function () {
    const out = rm.apply(this, arguments), id = curP() && curP().id;
    if (id !== shown) { shown = id; editing = ''; drawer.hidden = true; }
    return out;
  };
  try { render(); } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis);
