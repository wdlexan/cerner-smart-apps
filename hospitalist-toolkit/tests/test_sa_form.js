// node tests/test_sa_form.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const SA = require('../js/sa-form.js');
let n = 0; const eq = (a, b) => { assert.deepStrictEqual(a, b); n++; };
eq(SA.ymd('1950-3-7'), '1950/03/07');
eq(SA.splitName('TEST, Jane Q'), { family: 'TEST', given: 'Jane Q' }); eq(SA.splitName('Jane Test'), { family: 'Test', given: 'Jane' });
eq(SA.splitMed('pantoprazole 40 mg PO daily'), { name: 'pantoprazole', regimen: '40 mg PO daily' });
eq(SA.regimenFor('Breztri', [{ name: 'Breztri', dose: '2 puffs', route: 'inh', freq: 'BID' }]), '2 puffs inh BID');
eq(SA.filename("O'Té st", 'budesonide/formoterol', '2026/12/24'), 'SA_O-Te-st_budesonide-formoterol_20261224.pdf');
const mem = { v: null, getItem() { return this.v; }, setItem(k, v) { this.v = v; } };
SA.saveProfile({ licenseNumber: '00000', mailConfirmation: true, other: 1 }, mem);
eq(SA.profile(mem).college, 'CPSBC'); eq(SA.profile(mem).licenseNumber, '00000'); eq(SA.profile(mem).mailConfirmation, true);
/* prescriber profile <-> Drive, against a pretend Drive */
const box = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
let file = null; const calls = []; global.GD_FOLDER = 'FOLDER';
global.gdApi = async (url, opt) => { calls.push((opt && opt.method) || 'GET');
  if (opt && opt.method === 'POST') { file = JSON.parse(opt.body.split('\r\n\r\n')[2].split('\r\n--')[0]); return { id: 'f1' }; }
  if (opt && opt.method === 'PATCH') { file = JSON.parse(opt.body); return { id: 'f1' }; }
  return url.includes('alt=media') ? file : { files: file ? [{ id: 'f1', name: SA.DRIVE_NAME }] : [] }; };
const driveChecks = (async () => {
  const here = box(), there = box();
  await assert.rejects(SA.driveSave(here), /empty/); await assert.rejects(SA.driveLoad(here), /no prescriber_profile/);
  SA.saveProfile({ prescriberNameAddress: 'Dr. Example', college: 'CRNBC', licenseNumber: '00000', phone: '1', fax: '2', mailConfirmation: true }, here);
  eq(SA.driveSynced(here), false); await SA.driveSave(here); await SA.driveSave(here); eq(calls.filter((c) => c !== 'GET'), ['POST', 'PATCH']); eq(SA.driveSynced(here), true);
  eq(await SA.driveLoad(there), SA.profile(here)); eq(SA.profile(there), SA.profile(here)); eq(SA.driveSynced(there), true);
  SA.saveProfile(Object.assign(SA.profile(there), { fax: '3' }), there); eq(SA.driveSynced(there), false);
  eq(await SA.driveLoad(there, () => false), null); eq(SA.profile(there).fax, '3');
  file = { app: 'something-else' }; await assert.rejects(SA.driveSave(here), /left alone/); eq(file, { app: 'something-else' });
})();
driveChecks.catch((e) => { console.error(e); process.exit(1); });
let PDFLib; for (const p of ['pdf-lib', '/opt/npm-tools/node_modules/pdf-lib', process.env.PDFLIB_PATH]) { try { PDFLib = require(p); break; } catch (e) {} }
(async () => {
  await driveChecks;
  if (!PDFLib) { console.log('sa-form: ' + n + ' checks passed (PDF fill skipped: pdf-lib not installed)'); return; }
  const blank = fs.readFileSync(path.join(__dirname, '../assets/forms/hlth-5328-sa.pdf'));
  const d = { family: 'TEST', given: 'Pat', dob: '1950-01-02', phn: '9000 000 000', date: '2026/12/24', med: 'rabeprazole', dose: '20 mg daily', renewal: true,
    diagnosis: 'GERD ≥ 1 year', tried: '', contra: '', hasDiagnosis: true, profile: { prescriberNameAddress: 'Dr. Example\n1 Test St', college: 'CRNBC', licenseNumber: '00000' } };
  const out = await SA.fill(PDFLib, blank, d); eq(out.pages, 1);
  eq((await PDFLib.PDFDocument.load(out.bytes)).getForm().getFields().length, 0);
  eq((await SA.fill(PDFLib, blank, Object.assign({}, d, { tried: 'Long history of therapy. '.repeat(120), hasTried: true }))).pages, 2);
  const c = SA.clinical5484({ meds: [{ name: 'bisoprolol' }, { name: 'Entresto (sacubitril/valsartan)' }], medsRaw: 'ramipril 5 mg daily\nallergy: losartan', note: 'HFrEF, LVEF 30-35% on echo',
    fhir: { meds: [], observations: [] } });
  eq(c.acei, ['ramipril']); eq(c.beta, ['bisoprolol']); eq(c.lvef, '30-35%');
  eq(SA.clinical5484({ note: 'EF 55%', fhir: { observations: [{ code: { text: 'LVEF' }, valueQuantity: { value: 28 }, effectiveDateTime: '2026-12-01' }] } }).lvef, '28%');
  const hf = fs.readFileSync(path.join(__dirname, '../assets/forms/hlth-5484-sacubitril-valsartan.pdf'));
  const o = await SA.fill5484(PDFLib, hf, Object.assign({}, d, { nyha: true, beta: true, aceiArb: true, combo: true, lvefBox: true, aceiName: 'ramipril', duration: '3 months', lvef: '30%' }));
  eq(o.pages, 1); eq((await PDFLib.PDFDocument.load(o.bytes)).getForm().getFields().length, 0);
  if (process.env.SA5484_OUT) fs.writeFileSync(process.env.SA5484_OUT, o.bytes);
  eq(['Presciber Name and Mailing Address', 'Prescriber College or MSP Number', 'Patient Given Names', 'PHN_2', 'Phone Number of Compounding Pharmacy', 'Name of ACEI or ARB trialed'].map(SA.roleOf),
    ['nameAddress', 'college', 'given', 'phn', '', '']);
  for (const code of Object.keys(SA.BUNDLED)) {
    const bytes = fs.readFileSync(path.join(__dirname, '../assets/forms', SA.BUNDLED[code]));
    const g = await SA.fillDemographics(PDFLib, bytes, Object.assign({}, d, { profile: { prescriberNameAddress: 'Dr. Example', licenseNumber: '00000', phone: '2500000000', fax: '2500000001' } }));
    eq([code, g.filled.length], [code, 9]);
    eq((await PDFLib.PDFDocument.load(g.bytes)).getForm().getFields().length > 0, true);
  }
  for (const [n, field, on] of [['5488', 'College or MSP Number', 'College'], ['5395', 'Certification Number', 'CPSBC']]) {
    const g = await SA.fillDemographics(PDFLib, fs.readFileSync(path.join(__dirname, '../assets/forms/hlth-' + n + '.pdf')), Object.assign({}, d, { profile: { licenseNumber: '00000' } }));
    eq(String((await PDFLib.PDFDocument.load(g.bytes)).getForm().getCheckBox(field).acroField.dict.get(PDFLib.PDFName.of('V'))), '/' + on);
  }
  if (process.env.SA_OUT) fs.writeFileSync(process.env.SA_OUT, out.bytes);
  console.log('sa-form: ' + n + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
