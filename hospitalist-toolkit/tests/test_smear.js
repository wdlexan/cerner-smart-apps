// Peripheral smear tab (tools/smear/rules.js) + wiring. Run from hospitalist-toolkit/: node tests/test_smear.js
const assert = require('assert'), R = require('../tools/smear/rules.js'), NB = require('../js/nb-bridge.js'), DL = require('../js/module-deep-links.js'), SR = require('../suggest-rules.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const NOTE = 'CC: fatigue, dark urine.\nLabs: Hgb 74, MCV 88, Plt 22, WBC 9.8, LDH 1450, haptoglobin <0.1, total bili 58, direct bili 8, retic 6.2%, Cr 245, INR 1.1.\nPeripheral smear shows numerous schistocytes and polychromasia. No blasts seen. No spherocytes.\nAKI on admission.';
/* detection: found, negated, sources */
const d = R.detect([{ name: 'admission note', text: NOTE }]);
ok(d.schisto && d.schisto.src === 'admission note', 'schistocytes detected'); ok(d.nrbc, 'polychromasia detected');
ok(!d.blasts, '"No blasts seen" is negated'); ok(!d.sphero, '"No spherocytes" is negated');
ok(!R.detect([{ name: 'x', text: 'osteoblasts and erythroblasts' }]).blasts, 'blasts is a whole word');
ok(R.detect([{ name: 'x', text: 'Smear: blasts 12%' }]).blasts, 'blasts 12% found'); ok(!R.detect([{ name: 'x', text: 'blasts 0%' }]).blasts, 'blasts 0% negated');
ok(R.detect([{ name: 'x', text: 'Howell-Jolly bodies, teardrop cells, rouleaux, smudge cells, platelet clumping, bite cells' }]).clump, 'clump');
['hj', 'tear', 'rouleaux', 'smudge', 'clump', 'bite'].forEach((k) => ok(R.detect([{ name: 'x', text: 'Howell-Jolly bodies, teardrop cells, rouleaux, smudge cells, platelet clumping, bite cells' }])[k], k));
/* labs from the notebook */
const ctx = NB.contextOf({ id: 'p1', name: 'Test, Pat', admission: { raw: NOTE, problems: [{ text: 'AKI' }] }, labs: [{ name: 'Hgb', value: '74', unit: 'g/L', date: '2026-12-08' }, { name: 'Platelets', value: '22', unit: '10*9/L', date: '2026-12-08' }, { name: 'Creatinine', value: '245', unit: 'umol/L', date: '2026-12-08' }] });
const plt = NB.lab(ctx, R.LABS.plt), hb = NB.lab(ctx, R.LABS.hb), cr = NB.lab(ctx, R.LABS.cr);
ok(plt.v === 22 && hb.v === 74 && cr.v === 245, 'labs read from the notebook list');
/* TMA scenario */
const labs = { hb: 74, mcv: 88, plt: 22, wbc: 9.8, ldh: 1450, hapto: 0.05, tbili: 58, dbili: 8, retic: 6.2, reticPct: true, cr: 245, inr: 1.1 };
const res = R.analyse({ schisto: true, nrbc: true }, labs, { cancer: false, transplant: false });
ok(res.alerts[0].level === 'urgent' && res.alerts[0].id === 'tma', 'urgent TMA banner first');
ok(/ADAMTS13/.test(res.alerts[0].text) && /platelet/i.test(res.alerts[0].text), 'banner mentions ADAMTS13 and no platelets');
ok(res.plasmic.score === 6 && res.plasmic.tier === 'high', 'PLASMIC 6 high (Cr 245 loses its point): ' + JSON.stringify(res.plasmic.score));
ok(res.ddx[0].title.indexOf('Thrombotic microangiopathy') === 0 && /renal involvement/.test(res.ddx[0].why), 'AKI favours HUS note');
ok(res.links.some((l) => l.tool === 'rbc'), 'rbc link'); ok(res.work.some((w) => /ADAMTS13/.test(w)), 'work-up has ADAMTS13');
ok(res.derived.hemolysis.length >= 3, 'hemolysis markers');
/* schistocytes with normal platelets: not the TMA banner */
const r2 = R.analyse({ schisto: true }, { plt: 210 }, {}); ok(!r2.alerts.some((a) => a.id === 'tma') && r2.alerts[0].level === 'action', 'no TMA banner at plt 210');
ok(R.analyse({ schisto: true }, {}, {}).alerts[0].id === 'schisto-plt', 'schistocytes without platelets asks for the count');
/* blasts */
const rb = R.analyse({ blasts: true }, { wbc: 120 }, {}); ok(rb.alerts[0].level === 'urgent' && rb.alerts[0].id === 'blasts' && /leukostasis/.test(rb.alerts[0].text), 'blasts urgent + leukostasis');
ok(rb.links.some((l) => l.tool === 'g6pd'), 'g6pd before rasburicase');
/* cross-links and clumping */
ok(R.analyse({ hj: true }, {}, {}).links.some((l) => l.tool === 'asplenia'), 'HJ -> asplenia');
ok(R.analyse({ bite: true }, {}, {}).links.some((l) => l.tool === 'g6pd'), 'bite -> g6pd');
ok(R.analyse({ sphero: true }, { hb: 70 }, {}).links.some((l) => l.tool === 'rbc'), 'spherocytes + Hb 70 -> rbc');
const rc = R.analyse({ clump: true }, { plt: 40 }, {}); ok(rc.alerts[0].id === 'clump' && /citrate/.test(rc.alerts[0].text), 'clumping -> citrate redraw');
ok(R.analyse({}, labs, {}).any === false, 'nothing ticked = nothing shown');
/* bullets: clean */
const b = R.bullets(res, labs); ok(b.length >= 5, 'bullets: ' + b.length);
b.forEach((l) => { ok(!/\btreat(?:ment)?\s*\d*\s*:/i.test(l) && !/[()]/.test(l) && !/\*/.test(l), 'clean bullet: ' + l); });
ok(NB.bullets(b).length === b.length, 'bridge keeps every bullet');
const ins = NB.insertPlan('# AKI: Cr 245\n- hold ramipril\n', { heading: 'Peripheral smear', rx: /smear|schistocyt|\bTMA\b|\bTTP\b/i, bullets: b });
ok(/\n# Peripheral smear:\n- Peripheral smear: schistocytes/.test(ins.text) && ins.mode === 'new', 'new heading in the daily note');
ok(NB.insertPlan(ins.text, { heading: 'Peripheral smear', rx: /smear/i, bullets: b }).added.length === 0, 'second insert adds nothing');
/* end to end on a fake localStorage: notebook patient with schistocytes + thrombocytopenia + AKI -> auto-select -> bullets -> write into today's note (NBBridge.apply, same path as the button) */
{
  const mem = {}, win = { localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } }, parent: {} };
  const p = { id: 'p1', name: 'Test, Pat', admission: { raw: NOTE + '\nThrombocytopenia.', problems: [{ text: 'AKI', status: 'Active' }, { text: 'Thrombocytopenia', status: 'Active' }] }, noteDraft: { date: '2026-12-08', text: '# AKI: Cr 245\n- hold ramipril\n', course: '' }, notes: [],
    labs: [{ name: 'Platelets', value: '22', unit: '10*9/L', date: '2026-12-08' }, { name: 'Hgb', value: '74', unit: 'g/L', date: '2026-12-08' }, { name: 'Creatinine', value: '245', unit: 'umol/L', date: '2026-12-08' }] };
  win.localStorage.setItem('rounding-notebook-v1', JSON.stringify({ cur: 'p1', patients: [p] }));
  const tg = NB.current(win); ok(tg && tg.p.id === 'p1', 'notebook patient found');
  const c = NB.contextOf(tg.p), sel = {}; const det = R.detect([{ name: 'problem list', text: c.sec.probs }, { name: 'admission note', text: c.sec.adm }]);
  R.FINDINGS.forEach((f) => { sel[f.id] = !!det[f.id]; });
  ok(sel.schisto && sel.nrbc && !sel.blasts && !sel.sphero, 'auto-selection from the admission note: ' + Object.keys(sel).filter((k) => sel[k]));
  const L = { plt: NB.lab(c, R.LABS.plt).v, hb: NB.lab(c, R.LABS.hb).v, cr: NB.lab(c, R.LABS.cr).v, mcv: NB.lab(c, R.LABS.mcv, /\bMCV\s*[:=]?\s*(\d{2,3})/i).v };
  const a = R.analyse(sel, Object.assign({ ldh: 1450, hapto: 0.05, tbili: 58, dbili: 8, inr: 1.1, retic: 6.2, reticPct: true }, L), { cancer: false, transplant: false });
  ok(a.alerts[0].id === 'tma', 'red TMA banner for the notebook patient');
  const w = NB.apply({ heading: 'Peripheral smear', rx: /smear|schistocyt|\bTMA\b|\bTTP\b/i, bullets: R.bullets(a, L) }, win);
  ok(w.ok && w.added.length >= 5 && w.mode === 'new', 'written to today\'s note: ' + JSON.stringify([w.ok, w.added.length, w.mode]));
  const text = JSON.parse(mem['rounding-notebook-v1']).patients[0].noteDraft.text;
  ok(/^# AKI: Cr 245\n- hold ramipril/.test(text) && /\n# Peripheral smear:\n- Peripheral smear: schistocytes, polychromasia, platelets 22, Hb 74\n/.test(text), 'existing note kept, new heading added');
  ok(!/Treat|[()]/.test(text.split('# Peripheral smear:')[1]), 'no Treat: prefixes or parentheses in the inserted block');
  ok(NB.apply({ heading: 'Peripheral smear', rx: /smear/i, bullets: R.bullets(a, L) }, win).added.length === 0, 'second insert adds nothing');
  console.log('--- today\'s note after insert ---\n' + text);
}
/* wiring */
const hits = DL.scan(NOTE).map((h) => h.link.id); ok(hits.indexOf('tool-smear-tma') >= 0, 'deep link pill for schistocytes: ' + hits);
ok(DL.byId('tool-smear-tma').urgent && DL.byId('tool-smear-blasts').urgent && !DL.byId('tool-smear').urgent, 'tma + blasts urgent, general not');
ok(DL.scan(NOTE).filter((h) => h.link.id === 'tool-smear-blasts').length === 0, '"No blasts seen" gives no blasts pill');
ok(DL.scan('Peripheral smear: blasts 15%').some((h) => h.link.id === 'tool-smear-blasts'), 'blasts pill');
ok(DL.scan('No schistocytes on film. Smudge cells noted.').map((h) => h.link.id).join() === 'tool-smear', 'negated schistocytes, general pill only');
['peripheral smear', 'blood film', 'schistocytes', 'spherocytes', 'bite cells', 'Howell-Jolly bodies', 'teardrop cells', 'dacrocytes', 'rouleaux', 'circulating blasts', 'smudge cells', 'platelet clumping', 'leukoerythroblastic picture']
  .forEach((w) => ok(SR.ask(w).some((s) => s.key === 'smear'), 'Which tool? ' + w));
const shell = require('fs').readFileSync(__dirname + '/../shell.js', 'utf8'); ok(/key: "smear", label: "Peripheral smear"/.test(shell) && /"rbc", "smear", "g6pd"/.test(shell), 'registered in shell.js');
console.log('test_smear: ' + n + ' checks passed');
