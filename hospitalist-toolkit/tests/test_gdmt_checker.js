// Node test: js/gdmt-checker.js logic against data/gdmt_rules.json.
const assert = require('assert'), fs = require('fs'), path = require('path');
const G = require('../js/gdmt-checker.js');
const data = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', f), 'utf8'));
const chf = data('gdmt_rules.json').conditions[0], handouts = data('patient_handouts.json');
const run = (text, extra) => G.evaluate(chf, Object.assign({ parts: [text] }, extra));
const st = (r) => r.pillars.map((p) => p.status);

// the requested mock case
let r = run('HFrEF EF 30%, on bisoprolol and ramipril, K+ 4.4, eGFR 52, prior angioedema none');
assert(r.detected && !r.preserved && r.ef.low === 30);
assert.deepStrictEqual(st(r), ['active', 'active', 'missing', 'missing']);
assert.strictEqual(r.active + '/' + r.total, '2/4');
assert(r.pillars.every((p) => !p.contra.length), 'negated angioedema does not flag');
assert.strictEqual(G.summary(r), 'CHF GDMT: 2/4 active (ramipril, bisoprolol). Missing: MRA, SGLT2i — review K+, eGFR, BP, and sick-day counseling before initiating.');
const html = G.pillarsHtml(r, { handouts, siteRoot: 'https://example.org/' });
for (const s of ['K+ 4.4', 'eGFR 52', 'Check K+ (&lt; 5.0 mmol/L)', 'Check eGFR (&gt;= 20', 'Patient Handout', 'bcrenal.ca']) assert(html.includes(s), 'card shows ' + s);

// contraindications and medication status
r = run('CHF. LVEF 25-30%. Angioedema on ramipril. On bisoprolol.');
assert.strictEqual(r.pillars[0].status, 'flagged'); assert.strictEqual(r.ef.high, 30);
r = run('CHF\nAllergies:\n- spironolactone (rash)\n\nMeds: bisoprolol 5 mg daily, hold if HR < 55');
assert.deepStrictEqual(st(r), ['missing', 'active', 'flagged', 'missing']);
for (const t of ['CHF. Ramipril held for AKI.', 'CHF. ramipril, held for AKI', 'CHF, stopped ACEi ramipril', 'CHF. Consider ramipril.', 'CHF. Will start ramipril.', 'CHF. Not on ramipril.'])
  assert.notStrictEqual(run(t).pillars[0].status, 'active', t);
assert.strictEqual(run('CHF. Ramipril held. Later: restarted ramipril.').pillars[0].status, 'active');
r = run('CHF on metoprolol tartrate 25 bid'); assert.strictEqual(r.pillars[1].status, 'missing'); assert(r.pillars[1].notes.length);
assert.strictEqual(run('CHF on metoprolol succinate 50').pillars[1].status, 'active');
assert.strictEqual(run('CHF. Monitor for hyperkalemia. No bradycardia.').pillars.filter((p) => p.contra.length).length, 0);
r = run('CHF, K 5.6, hyperkalemia'); assert.strictEqual(r.pillars[2].status, 'flagged');

// detection
for (const t of ['No heart failure.', 'r/o CHF', 'Family history of heart failure', 'Pneumonia, EF 60%']) assert(!run(t).detected, t);
assert(run('Echo: EF 30%').detected, 'reduced EF alone');
assert(run('Known HFpEF').preserved); assert(run('CHF, EF 60%').preserved);

// chart data wins over text; BP panel; missing values are [__]
const obs = (code, value, d) => ({ code: { coding: [{ code }] }, valueQuantity: { value }, effectiveDateTime: d });
r = run('K+ 3.9', { conditions: [{ text: 'Chronic systolic heart failure' }], meds: [{ medicationCodeableConcept: { text: 'Jardiance 10 mg tablet' } }],
  observations: [obs('2823-3', 4.0, '2026-12-01'), obs('2823-3', 5.3, '2026-12-20')], bp: [{ effectiveDateTime: '2026-12-20', component: [obs('8480-6', 88), obs('8462-4', 50)] }] });
assert(r.detected); assert.strictEqual(r.pillars[3].status, 'active');
assert.strictEqual(r.values.k.value, 5.3); assert.strictEqual(r.values.sbp.value, 88);
assert(r.pillars[2].values.find((v) => v.key === 'k').bad);
assert(G.pillarsHtml(r, {}).includes('eGFR [__]'));
console.log('ok: gdmt checker');
