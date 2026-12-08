// Notebook bridge (js/nb-bridge.js, js/nb-modules.js). Run from hospitalist-toolkit/: node tests/test_nb_bridge.js
const assert = require('assert'), NB = require('../js/nb-bridge.js'), M = require('../js/nb-modules.js');
/* bullet cleaning: no Treat: prefix, no markdown, parenthetical glosses dropped, doses in parentheses kept */
assert.strictEqual(NB.clean('- Treat: start ceftriaxone 2 g IV (covers encapsulated organisms)'), 'start ceftriaxone 2 g IV');
assert.strictEqual(NB.clean('**Treat 1:** hold lactulose (rifaximin 550 mg BID)'), 'hold lactulose, rifaximin 550 mg BID');
assert.strictEqual(NB.clean('Asplenia - Treat: give MenACWY'), 'give MenACWY');
assert.strictEqual(NB.clean('- [your decision]'), ''); assert.strictEqual(NB.clean('PLAN'), '');
const bad = NB.bullets(['- Treat: a (note)', '- A', '**b**']).join('|'); assert.ok(!/Treat|\(|\*/.test(bad));
/* insertion */
const note = '# AKI: Cr 140\n- hold ramipril\nA: AKI\n\n# Hypertension:\n- continue amlodipine\n';
let r = NB.insertPlan(note, { heading: 'Asplenia', rx: /aspleni|splenect/i, bullets: ['Treat: give PCV20 today', 'Counsel on standby antibiotic (pill in pocket)'] });
assert.strictEqual(r.mode, 'new'); assert.ok(/# Asplenia:\n- give PCV20 today\n- Counsel on standby antibiotic\n$/.test(r.text)); assert.ok(r.text.startsWith(note.trimEnd()));
const again = NB.insertPlan(r.text, { heading: 'Asplenia', rx: /aspleni/i, bullets: ['give PCV20 today', 'Counsel on standby antibiotic'] });
assert.strictEqual(again.added.length, 0); assert.strictEqual(again.text, r.text); assert.strictEqual(again.skipped.length, 2);   // idempotent
const third = NB.insertPlan(r.text, { heading: 'Asplenia', rx: /aspleni/i, bullets: ['give PCV20 today', 'check MenB status'] });
assert.deepStrictEqual(third.added, ['check MenB status']); assert.strictEqual(third.mode, 'existing');
assert.strictEqual((third.text.match(/give PCV20 today/g) || []).length, 1);
/* existing heading: bullets go under it, before its S:/O:/A:/P: lines, other problems untouched */
r = NB.insertPlan(note, { heading: 'AKI', rx: /^AKI/i, bullets: ['recheck Cr in 24 h'] });
assert.ok(/# AKI: Cr 140\n- hold ramipril\n- recheck Cr in 24 h\nA: AKI/.test(r.text)); assert.ok(/# Hypertension:\n- continue amlodipine/.test(r.text));
assert.strictEqual(NB.insertPlan('', { heading: 'Cirrhosis', bullets: ['x'] }).text, '# Cirrhosis:\n- x\n');
/* test admission note -> context, using a fake patient */
const p = { id: 'a1', name: 'Test', age: 58, sex: 'M', pmhxList: ['cirrhosis, alcohol related', 'splenectomy 2015 after trauma', 'Crohn disease'],
  admission: { raw: 'Admitted with fever 38.9, HR 112, BP 92/50, possible pneumonia. Known asplenia. Has ascites and hepatic encephalopathy on lactulose. No history of variceal bleed. Denies bloody stool. Spleen intact? No. Takes prednisone 5 mg daily for adrenal insufficiency. NG tube placed, vomiting, small bowel obstruction on CT with transition point. Allergic to penicillin. WBC 15 INR 1.8 Na 128',
    oneLiner: '', summary: '', problems: [{ text: 'Pneumonia', status: 'Active' }], medsRaw: 'Lactulose 30 mL BID\nPrednisone 5 mg daily\nInfliximab q8w', meds: [{ name: 'Lactulose', dose: '30 mL', freq: 'BID' }] },
  labs: [{ name: 'Bilirubin', value: '60', unit: 'umol/L', date: '2026-12-06' }, { name: 'INR', value: '1.8', unit: '', date: '2026-12-06' }, { name: 'Creatinine', value: '150', unit: 'umol/L', date: '2026-12-06' }, { name: 'Sodium', value: '128', unit: 'mmol/L', date: '2026-12-06' }, { name: 'Lactate', value: '3.1', unit: '', date: '2026-12-06' },
    { name: 'Potassium', value: '3.1', unit: '', date: '2026-12-06' }], noteDraft: { date: '2026-12-07', text: '# Pneumonia:\n- ceftriaxone day 2\n', course: '' } };
const ctx = NB.contextOf(p), got = (k, id) => { const c = M.MODULES[k].factors.find((f) => (f.id || f.label) === id); return c.get ? c.get(ctx) : NB.find(ctx, c.rx, c.only); };
assert.ok(got('asplenia', 'spleen')); assert.ok(got('asplenia', 'allergy').warn); assert.ok(/sepsis|fever|pneumonia/.test(got('asplenia', 'acute').text));
assert.strictEqual(got('asplenia', 'pcv'), null);
assert.ok(got('liver', 'ascites')); assert.ok(got('liver', 'he')); assert.strictEqual(got('liver', 'varices'), null);    // "No history of variceal bleed" is negated
assert.ok(/bili 60/.test(got('liver', 'meld').text) && got('liver', 'meld').warn);
assert.ok(/prednisone/i.test(got('adrenal', 'home').text)); assert.ok(['moderate', 'major', 'minor'].includes(M.stressScenario(ctx)));
assert.ok(got('sbo', 'ng') && got('sbo', 'ct')); assert.ok(got('sbo', 'labs').warn);
assert.ok(got('ibd', 'dx') && got('ibd', 'therapy')); assert.strictEqual(got('ibd', 'stool'), null);                     // "Denies bloody stool"
assert.ok(got('edr', 'lytes').warn);                                                                                    // K 3.1
assert.strictEqual(M.stressScenario(NB.contextOf({ admission: { raw: 'Pneumonia. No history of adrenal insufficiency.' }, labs: [] })), '');
/* write path through a fake notebook store (the localStorage fallback) */
const store = { cur: 'a1', patients: [p] }, mem = { 'rounding-notebook-v1': JSON.stringify(store) };
const win = { localStorage: { getItem: (k) => mem[k] || null, setItem: (k, v) => { mem[k] = v; } }, parent: {} };
let res = NB.apply({ heading: 'Pneumonia', rx: /pneumonia/i, bullets: ['Treat: blood cultures x2', 'ceftriaxone day 2', 'consider PCV20 (asplenia)'] }, win);
assert.ok(res.ok); assert.deepStrictEqual(res.added, ['blood cultures x2', 'consider PCV20']); assert.deepStrictEqual(res.skipped, ['ceftriaxone day 2']);
const saved = JSON.parse(mem['rounding-notebook-v1']).patients[0].noteDraft.text;
assert.ok(/# Pneumonia:\n- ceftriaxone day 2\n- blood cultures x2\n- consider PCV20\n/.test(saved)); assert.ok(!/Treat|\(|\*/.test(saved));
res = NB.apply({ heading: 'Pneumonia', rx: /pneumonia/i, bullets: ['blood cultures x2', 'consider PCV20'] }, win); assert.strictEqual(res.added.length, 0);
assert.strictEqual(JSON.parse(mem['rounding-notebook-v1']).patients[0].noteDraft.text, saved);
p.noteDraft.editId = 5; mem['rounding-notebook-v1'] = JSON.stringify(store); assert.ok(!NB.apply({ heading: 'X', bullets: ['y'] }, win).ok);
console.log('nb-bridge OK');
