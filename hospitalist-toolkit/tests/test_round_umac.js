// UMAC referral suggester (js/umac-referral.js). Run: node tests/test_round_umac.js
const assert = require('assert'), fs = require('fs'), path = require('path'), U = require('../js/umac-referral.js');
global.window = {}; eval(fs.readFileSync(path.join(__dirname, '../tools/forms/config.js'), 'utf8')); eval(fs.readFileSync(path.join(__dirname, '../tools/forms/forms.js'), 'utf8'));
const form = window.FORMS.find((f) => f.id === 'umac'), opts = form.sections.flatMap((s) => s.fields).find((f) => f.id === 'reason').options.map((o) => o.value);
Object.keys(U.REASONS).forEach((k) => assert.ok(opts.includes(U.REASONS[k]), 'reason matches the form: ' + k));
const ids = form.sections.flatMap((s) => s.fields).map((f) => f.id); ['urgency', 'refType', 'reason', 'details', 'alerts', 'docs', 'pmh', 'meds'].forEach((i) => assert.ok(ids.includes(i), 'form field ' + i));
const ev = (texts, extra) => U.evaluate(Object.assign({ texts: [{ src: 'Admission', text: texts }], problems: [] }, extra || {}));
let r = ev('Admitted with ADHF, BNP 2400.'); assert.strictEqual(r.urgency, 'a'); assert.strictEqual(r.reason, U.REASONS.cardioresp);
assert.strictEqual(ev('AF with RVR, rate 150').urgency, 'a'); assert.strictEqual(ev('AECOPD on steroids').key, 'cardioresp'); assert.strictEqual(ev('BP 195/115 in ED').key, 'cardioresp');
assert.strictEqual(ev('New PE on CT, starting apixaban').key, 'vte'); assert.strictEqual(ev('Provisional DVT right leg').key, 'vte'); assert.strictEqual(ev('PE: lungs clear'), null);
assert.strictEqual(ev('Suspected malignancy, mass on CT').key, 'cancer'); assert.strictEqual(ev('Presented in DKA').key, 'diabetes'); assert.strictEqual(ev('Hb 65 on arrival').key, 'anemia'); assert.strictEqual(ev('', { labs: { plt: 40 } }).key, 'anemia'); assert.strictEqual(ev('', { labs: { hb: 95, plt: 150 } }), null);
r = ev('Syncope NYD, echo pending'); assert.ok(r.urgency === 'b' && r.reason === U.REASONS.nyd);
assert.strictEqual(ev('Chest pain NYD').urgency, 'b'); assert.strictEqual(ev('AKI on CKD3, Cr up').key, 'renal'); assert.strictEqual(ev('? PMR, ESR high').key, 'autoimmune'); assert.strictEqual(ev('Poorly controlled hypertension on 3 agents').key, 'poorcr');
assert.strictEqual(ev('Weight loss 10 kg. Drenching night sweats.').key, 'weightloss'); assert.strictEqual(ev('A: ADHF\nB: syncope NYD').urgency, 'a');      // A beats B
// suppression
assert.strictEqual(ev('ADHF', { problems: ['Dementia, advanced'] }), null); assert.strictEqual(ev('ADHF', { problems: ['Parkinson disease'] }), null); assert.strictEqual(ev('PE', { problems: ['Acute stroke'] }), null);
assert.strictEqual(ev('ADHF', { problems: ['Comfort care'] }), null); assert.strictEqual(ev('ADHF', { code: 'M3 comfort' }), null);
assert.strictEqual(ev('ADHF, followed by outpatient cardiology'), null); assert.strictEqual(ev('AKI. Already followed by nephrology clinic.'), null);
assert.strictEqual(ev('No evidence of PE'), null); assert.strictEqual(ev('History of DVT in 2019'), null);
assert.deepStrictEqual(U.alerts('Contact plus (C. diff)'), ['cdiff']); assert.deepStrictEqual(U.alerts('MRSA contact, VRE'), ['mrsa', 'vre']); assert.deepStrictEqual(U.alerts('Standard'), ['none']); assert.deepStrictEqual(U.alerts(''), ['none']);
const p = { admission: { problems: [{ text: 'ADHF', status: 'Active' }, { text: 'AKI', status: 'Resolved' }] }, pending: [{ test: 'Echo', status: 'Pending' }], basics: { isolation: 'Standard', fp: 'Dr. Smith, Fairfield' } };
const v = U.pdfVals(p, U.evaluate({ texts: [{ src: 'Admission', text: 'ADHF' }] }), { followUp: '- HF clinic in 2 weeks' });
assert.strictEqual(v.urgency, 'a'); assert.strictEqual(v.refType, 'hospital'); assert.deepStrictEqual(v.alerts, ['none']); assert.ok(/Active problems: ADHF\./.test(v.details) && /Pending: Echo/.test(v.details) && /HF clinic/.test(v.details) && !/AKI/.test(v.details));
assert.strictEqual(v.docs, 'attached'); assert.strictEqual(v.pcp, 'Dr. Smith'); assert.strictEqual(U.dmon(new Date(2026, 11, 3)), '03-Dec-2026');
const cfg = window.APP_CONFIG.physician; assert.ok(cfg.msp === '26301' && cfg.phone === '250-819-0168' && /Wayne A\. Dong/.test(cfg.shortName) && /1 Hospital Way, Victoria, BC V8Z 6R5/.test(cfg.clinicAddress));
console.log('ok');
