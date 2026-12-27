// LifeLabs requisition: prefill, map integrity and PDF fill. Run: node tests/test_lifelabs_req.js (PDF checks need pdf-lib)
const assert = require('assert'), fs = require('fs'), path = require('path');
const L = require('../js/lifelabs-req.js');
const map = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/lifelabs_req_map.json')));
let n = 0; const eq = (a, b) => { assert.deepStrictEqual(a, b); n++; };

eq(L.splitName('TEST, Demo Q'), { surname: 'TEST', first: 'Demo Q' });
eq(L.splitAddress('123 Example St, Victoria, BC V8V 8V8'), { address: '123 Example St', city: 'Victoria', province: 'BC', postal: 'V8V 8V8' });
eq(L.splitAddress('123 Example St'), { address: '123 Example St', city: '', province: '', postal: '' });
const p = { name: 'TEST, Demo', dob: '1950-03-07', sex: 'F', phn: '9000000000', mrn: '0000000', reason: 'CHF', admission: { meds: [{ name: 'apixaban 5 mg' }] } };
const v = L.prefill(p, { orderingName: 'Dr. Example', copy: { name: 'Dr. Family', number: '00000' }, saved: { orderingMsp: '11111' }, now: new Date(2026, 0, 2) });
eq([v.dobDay, v.dobMonth, v.dobYear, v.sex, v.date], ['07', '03', '1950', 'F', '2026-01-02']);
eq([v.anticoagulant, v.anticoagSpecify, v.antibiotics, v.pregnant, v.fasting], ['Y', 'apixaban', '', '', '']);
eq([v.orderingName, v.orderingMsp, v.copyName, v.copyMsp], ['Dr. Example', '11111', 'Dr. Family', '00000']);
const c = L.compile(v, ['x']);
eq(c.checks, ['x', 'sexF', 'billMsp', 'anticoagulantYes']);
eq([c.text.surname, c.text.sex, c.text.time], ['TEST', undefined, undefined]);
eq([c.text.ordering, c.text.copy1], ['Dr. Example\nMSP # 11111', 'Dr. Family, MSP # 00000']);
eq([L.expiryTooLong('2026-01-02', '2028-01-02'), L.expiryTooLong('2026-01-02', '2028-01-03')], [false, true]);
const full = L.compile(Object.assign({}, v, { phone2: 'x', time: 'x', fastingHours: 'x', otherTests: 'x', standingFrequency: 'x', province: 'BC', pregnant: 'N', fasting: 'Y' }), []);
const known = L.entries(map);
eq(Object.keys(full.text).concat(full.checks).filter((k) => !known[k] && map.notOnForm.indexOf(k) < 0), []);
eq((map.tests || []).filter((t) => map.sections.indexOf(t.section) < 0), []);

let PDFLib; for (const q of ['pdf-lib', '/opt/npm-tools/node_modules/pdf-lib', process.env.PDFLIB_PATH]) { try { PDFLib = require(q); break; } catch (e) {} }
if (!PDFLib) { console.log('lifelabs-req: ' + n + ' checks passed (PDF fill skipped: pdf-lib not installed)'); process.exit(0); }
(async () => {
  const d = await PDFLib.PDFDocument.create(), pg = d.addPage([612, 792]), flat = await d.save();
  const m1 = { fields: { surname: { x: 50, y: 700, size: 9, maxWidth: 100 }, sexF: { x: 10, y: 10 }, phn: { x: null, y: null } }, tests: [] };
  const o = await L.fill(PDFLib, flat, m1, { text: { surname: 'Test ≥ 1', phn: '9000000000' }, checks: ['sexF', 'nope'] });
  eq(o.unmapped.map((u) => u.key), ['phn', 'nope']); eq(o.overflow, []);
  eq((await L.fill(PDFLib, flat, m1, { text: { surname: 'W'.repeat(60) }, checks: [] })).overflow, ['surname']);
  const form = d.getForm(); form.createTextField('Surname').addToPage(pg, { x: 50, y: 700, width: 100, height: 14 }); form.createCheckBox('cbc').addToPage(pg, { x: 20, y: 20, width: 10, height: 10 });
  const acro = await d.save();
  eq((await L.inspect(PDFLib, acro)).fields.map((f) => f.name), ['Surname', 'cbc']);
  const a = await L.fill(PDFLib, acro, { fields: { surname: { field: 'Surname' }, first: { field: 'Gone' } }, tests: [{ id: 'cbc', field: 'cbc' }] }, { text: { surname: 'Test', first: 'x' }, checks: ['cbc'] });
  eq(a.unmapped.map((u) => u.key), ['first']); eq((await PDFLib.PDFDocument.load(a.bytes)).getForm().getFields().length, 0);
  // the real form: every mapped name and option exists, and filling everything leaves nothing unmapped
  const blank = fs.readFileSync(path.join(__dirname, '..', map.pdf));
  const names = (await L.inspect(PDFLib, blank)).fields.map((f) => f.name), real = await PDFLib.PDFDocument.load(blank), ff = real.getForm();
  eq(Object.keys(known).filter((k) => names.indexOf(known[k].field) < 0), []);
  eq(Object.keys(known).filter((k) => known[k].option && !ff.getCheckBox(known[k].field).acroField.getWidgets().some((w) => w.getOnValue() === PDFLib.PDFName.of(known[k].option))), []);
  const r = await L.fill(PDFLib, blank, map, L.compile(v, ['cbc', 'na', 'lipidFull', 'apob']));
  eq(r.unmapped.map((u) => [u.key, u.reason]), [['apob', 'only one choice per group']]); eq(r.overflow, []);
  console.log('lifelabs-req: ' + n + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
