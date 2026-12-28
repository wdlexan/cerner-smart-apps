// node tests/test_pt_medsheet.js
const assert = require('assert');
const M = require('../js/pt-medsheet.js');
let n = 0; const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

eq(M.plain('Q 4 to 6hr PRN'), 'every 4 to 6 hours as needed');
eq(M.plain('q8h PRN pain'), 'every 8 hours as needed for pain');
eq(M.plain('BID ac'), '2 times a day before meals');
eq(M.plain('0.5 tab qhs'), '0.5 tablet at bedtime');
eq(M.plain('2 tabs daily'), '2 tablets once a day');
eq(M.plain('once daily'), 'once a day'); eq(M.plain('once weekly'), 'once a week'); eq(M.plain('twice daily'), '2 times a day');
eq(M.route('oral'), 'by mouth'); eq(M.route('PO/SC'), 'by mouth or injection under the skin');
eq(M.clean('<b>ramipril</b> [Documented] ⚠check'), 'ramipril');
eq(M.clean('furosemide - RANGE DOSE, Start: 12/01/2026'), 'furosemide');
assert(/<b>0\.5 tablet<\/b>/.test(M.bold('0.5 tablet with food')) && /<b>with food<\/b>/.test(M.bold('0.5 tablet with food'))); n++;
eq(M.bold('10.5 tablets'), '10.5 tablets');
assert(!/<img/.test(M.bold('<img src=x>'))); n++;

// made-up patient
const med = (name, dose, freq, extra) => Object.assign({ name, dose, route: 'oral', freq, group: 'Home', dc: 'Continue' }, extra);
const home = [med('alphadrug', '5 mg', 'daily'), med('betadrug', '10 mg', 'bid'), med('gammadrug', '20 mg', 'daily', { dc: 'Stopped' }),
  med('deltadrug', '1 tab', 'qhs', { dc: 'Held — restart later', why: 'low blood pressure' }), med('epsilondrug', '25 mg', 'daily')];
const inpt = [med('betadrug', '5 mg', 'bid', { group: 'Inpatient' }), med('zetadrug', '40 mg', 'daily', { group: 'Inpatient' }),
  med('etadrug', '500 mg', 'tid', { group: 'Inpatient', dc: 'New this admission' })];
const p = { admission: { meds: home.concat(inpt) }, discharge: { edd: '2026-12-28', medChanges: [] }, abx: [{ drug: 'etadrug' }] };
const cmp = { held: [home[4]], changed: [{ h: home[1], i: inpt[0], kind: 'lower' }], newIn: [inpt[1]] };
const opts = { cmp, abxLast: () => '2027-01-02', fmt: d => 'Jan 2' };
let sh = M.build(p, opts);
const names = a => a.map(x => x.name);
eq(names(sh.cont), ['alphadrug']);
eq(names(sh.neu), ['etadrug']);
eq(sh.neu[0].notes, ['Stop after Jan 2']);
eq(names(sh.stop), ['gammadrug', 'deltadrug']);
eq(sh.stop[0].why, 'Per hospital team');
// changed or not ordered in hospital: never assumed to continue
eq(names(sh.ask), ['betadrug', 'epsilondrug']);
eq(sh.decide.map(x => x.name), ['betadrug', 'epsilondrug', 'zetadrug']);
const h = M.html(sh, { name: 'Test Patient' });
for (const t of ['Patient Friendly Medication List', 'Personalized Clinical Medication Instructions', 'PATIENT COPY', M.NOTICE, 'New Medications to Start Taking', 'Home Medications — Continue Taking', 'Stop Taking the Following Home Medications', 'Check With Your Doctor']) { assert(h.includes(t), t); n++; }

p.discharge.msDecide = { betadrug: 'hosp', epsilondrug: 'stop', zetadrug: 'start' };
sh = M.build(p, opts);
eq(sh.ask, []); eq(sh.decide, []);
eq(sh.cont.find(x => x.name === 'betadrug').how, '5 mg');
eq(names(sh.stop), ['gammadrug', 'deltadrug', 'epsilondrug']);
eq(names(sh.neu), ['etadrug', 'zetadrug']);
assert(!M.html(sh, {}).includes('Check With Your Doctor')); n++;

// an untouched "Compare / refresh" line decides nothing; a line a person wrote does
delete p.discharge.msDecide;
p.discharge.medChanges = [{ type: 'Stopped', med: 'epsilondrug 25 mg daily', reason: 'Home med not ordered in hospital — confirm stop vs restart', auto: true }];
eq(names(M.build(p, opts).ask), ['betadrug', 'epsilondrug']);
p.discharge.medChanges = [{ type: 'Stopped', med: 'epsilondrug', reason: 'no longer needed' }, { type: 'Started', med: 'thetadrug 2 mg po daily', reason: '' }];
sh = M.build(p, opts);
assert(names(sh.stop).includes('epsilondrug') && names(sh.neu).includes('thetadrug')); n++;
eq(sh.neu.find(x => x.name === 'thetadrug').how, '2 mg by mouth once a day');
// a hospital antibiotic is asked about, not assumed; "Dose changed" offers the hospital dose
const q = { admission: { meds: [med('iotadrug', '2 mg', 'daily', { dc: 'Dose changed' }), med('iotadrug', '4 mg', 'daily', { group: 'Inpatient' })] }, discharge: {}, abx: [{ drug: 'kappacillin' }] };
const c2 = { held: [], changed: [{ h: q.admission.meds[0], i: q.admission.meds[1], kind: 'higher' }], newIn: [] };
let s2 = M.build(q, { cmp: c2 });
eq(s2.neu, []); eq(s2.decide.map(x => x.name), ['iotadrug', 'kappacillin']);
eq(s2.decide[0].opts.map(x => x[0]), ['home', 'hosp', 'stop']);
q.discharge.msDecide = { kappacillin: 'omit', iotadrug: 'hosp' };
s2 = M.build(q, { cmp: c2 });
eq(s2.neu, []); eq(s2.decide, []); eq(s2.cont[0].how, '4 mg');
console.log('pt-medsheet: ' + n + ' checks passed');
// the notebook is one global scope: this feature's functions must not replace existing ones (msOpen did once)
const page = require('fs').readFileSync(require('path').join(__dirname, '../tools/round/index.html'), 'utf8');
for (const f of ['msOpen', 'pmlOpen', 'pmlData', 'dcSheetText']) assert.strictEqual(page.split(new RegExp('function ' + f + '\\(')).length - 1, 1, f);
assert(page.includes('onclick="pmlOpen()"'));
console.log('pt-medsheet: page wiring ok');

// 3-in-1: parser, two-line names, amber flags and the prompt
const ans = `# OUTPUT 1: Formal\nx\n\\pagebreak\n---\n# OUTPUT 2: Patient\ny\n---\n## OUTPUT 3: Meds\n| Medication | What It's For | How Much |\n|---|---|---|\n| **alphadrug**<br>5 mg tab | for heart protection | 5 mg |\n| betadrug | | 10 mg |\n| gammadrug | Ask your doctor to confirm | 1 |`;
const o = M.parseOutputs(ans);
assert(o.o1.trim() === 'x' && o.o2.trim() === 'y' && !/pagebreak|---\n#/.test(o.o1));
assert.deepStrictEqual(M.parseWhatFor(ans, x => x.toLowerCase()), { alphadrug: 'for heart protection' });
assert.deepStrictEqual(M.splitName('Mint-Furosemide 20 mg oral tab'), ['Mint-Furosemide', '20 mg oral tab']);
assert.deepStrictEqual(M.splitName('sennosides 8.6 mg-docusate 50 mg tab'), ['sennosides 8.6 mg-docusate 50 mg tab', '']);
assert.deepStrictEqual(M.splitName('vitamin B12'), ['vitamin B12', '']);
const r = M.build({ admission: { meds: [med('alphadrug 5 mg tab', '5 mg', 'daily'), med('painodrug', '500 mg', 'q6h PRN pain', { prn: true })] }, discharge: { aiText: ans }, abx: [] }, {});
assert.deepStrictEqual(r.cont.map(x => x.use), ['for heart protection', 'for pain']);
assert.strictEqual(M.plain('AM & SUPPER'), 'in the morning and at supper');
const page3 = M.html(sh, {});
for (const t of ['>START<', '>CONTINUE<', '>STOP<', 'What it’s for', 'Additional instructions', 'class="ms-amber"']) assert(page3.includes(t), t);
for (const t of ['Flagged Chart & Medication Discrepancies', 'Medication | What It\'s For | How Much | How | When | Additional Instructions', "'3-in-1'", 'Print / Save as PDF']) assert(page.includes(t), t);
console.log('pt-medsheet: 3-in-1 checks passed');
