// Node test: js/dx-comparator.js against data/dx_checklists.json.
const assert = require('assert'), fs = require('fs'), path = require('path');
const D = require('../js/dx-comparator.js');
const cards = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'dx_checklists.json'), 'utf8'));
assert(D.valid(cards) && cards.length === 2);
const [chf, cap] = cards;
const run = (card, text, extra, dis) => D.evaluate(card, Object.assign({ parts: [text] }, extra), dis);
const states = (l) => l.map((x) => x.state[0]).join('');

let r = run(chf, 'CHF, EF 30%. CBC normal, Cr 110, Na 138. On bisoprolol and ramipril. BNP pending.');
assert(r.matched);
assert.strictEqual(states(r.tests), 'dmdddm'); assert.strictEqual(states(r.treatments), 'ddmm');
assert.strictEqual(D.badge(r), 'CHF / HFrEF — Tests: 4/6 · Treatments: 2/4');
assert.strictEqual(D.missingLine(r), 'CHF / HFrEF missing — Tests: BNP or NT-proBNP, Ferritin / TSAT; Treatments: MRA, SGLT2i.');

// ordered / planned / negated tests are not done
for (const t of ['CHF. Will order BNP, ferritin, CBC.', 'CHF. CBC, ferritin, BNP pending.', 'CHF. P: check ferritin and BNP and CBC', 'CHF. No BNP, no ferritin, no CBC.'])
  assert.strictEqual(run(chf, t).tests.filter((x) => [1, 2, 5].includes(chf.tests.findIndex((i) => i.label === x.label)) && x.state === 'done').length, 0, t);
// chart data, notebook labs, tests-to-review
r = run(chf, '', { conditions: [{ text: 'Chronic systolic heart failure' }], meds: [{ medicationCodeableConcept: { text: 'spironolactone 25 mg' } }],
  observations: [{ code: { text: 'NT-proBNP' }, valueQuantity: { value: 4200 }, effectiveDateTime: '2026-12-20' }], labs: [{ name: 'Ferritin', value: '40' }], pending: [{ test: 'Echocardiogram', status: 'Pending', result: '' }] });
assert(r.matched); assert.strictEqual(states(r.tests), 'mdmmmd'); assert.strictEqual(states(r.treatments), 'mmdm');
assert(/no result/.test(r.tests[0].evidence));
// held / allergy meds are not present
assert.strictEqual(run(chf, 'CHF. Ramipril held for AKI.').treatments[0].state, 'missing');
assert.strictEqual(run(cap, 'CAP. Allergies: amoxicillin').treatments[0].state, 'missing');
// diagnosis matching
for (const t of ['No pneumonia.', 'r/o CAP', 'amoxicillin 500 mg cap daily']) assert(!run(cap, t).matched, t);
assert(run(cap, 'Admitted with CAP').matched);
// dismissal
r = run(cap, 'CAP. CXR: RLL consolidation. SpO2 96% on room air.', {}, { 'cap|tx|Oxygen if SpO2 low': true });
assert.strictEqual(r.tests[0].state, 'done'); assert.strictEqual(r.treatments[2].state, 'dismissed'); assert.strictEqual(r.nTx.total, 2);
assert(!D.missingLine(r).includes('Oxygen'));
// editor round trip
assert.deepStrictEqual(D.fromLines(D.toLines(chf.tests)), chf.tests);
console.log('ok: dx comparator');
