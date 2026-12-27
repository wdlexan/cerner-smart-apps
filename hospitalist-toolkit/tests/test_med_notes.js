// node tests/test_med_notes.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const mem = {};
globalThis.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
const MN = require('../js/med-notes.js');
let n = 0; const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

eq(MN.normalize('Metoprolol tartrate 25 mg PO BID'), 'metoprolol tartrate');
eq(MN.normalize('sacubitril/valsartan 24 mg/26 mg tablet'), 'sacubitril valsartan');
eq(MN.normalize('Vitamin B12 1,000 mcg daily'), 'vitamin b12');

// made-up text: this test is about which copy wins, not about drugs
MN.setBase({ version: 1, medications: { Testdrug: { name: 'Testdrug', aliases: ['Brandx'], indication: 'base indication', start: 'base start' } } });
eq(MN.get('testdrug 5 mg PO daily').source, 'base');
eq(MN.get('Brandx').note.indication, 'base indication');
eq(MN.get('Brandy (testdrug)').source, 'base');

// custom override beats the base entry, also when saved from another spelling
MN.save('TESTDRUG 10 mg', { indication: 'my indication' });
eq(MN.get('testdrug').source, 'custom');
eq(MN.get('testdrug').note.indication, 'my indication');
eq(MN.get('testdrug').note.start, undefined, 'the override replaces the whole note');
eq(MN.get('Brandx').note.indication, 'my indication');
eq(MN.merged().medications.testdrug.indication, 'my indication');
eq(Object.keys(JSON.parse(mem.medNotesCustom)), ['testdrug']);
MN.reset('testdrug');
eq(MN.get('testdrug').note.indication, 'base indication');

// delete hides a base entry until reset; a custom-only note is just dropped
MN.remove('testdrug');
eq(MN.get('testdrug').note, null);
eq(MN.merged().medications, {});
MN.reset('testdrug');
eq(MN.get('testdrug').source, 'base');
MN.save('otherdrug 2 mg', { notes: '<b>x</b>' });
eq(Object.keys(JSON.parse(MN.exportText()).medications), ['otherdrug', 'testdrug']);
MN.remove('otherdrug');
eq(mem.medNotesCustom, '{}');
assert(/mnbtn[^"]* on"/.test(MN.button('testdrug')) && !/ on"/.test(MN.button('nothing'))); n++;
assert(!/<img/.test(MN.button('"><img src=x>'))); n++;

// Side effects / Monitor, and the export / Drive file format
const names = MN.fields.map(f => f[0]);
eq(names, ['indication', 'start', 'titration', 'reducedStart', 'avoid', 'preDose', 'sideEffects', 'monitor', 'notes', 'source']);
eq(MN.fields[6][1], 'Side effects / risks'); eq(MN.fields[7][1], 'Monitor');
MN.save('newdrug', { sideEffects: 'se text', monitor: 'mon text' });
MN.save('testdrug', { indication: 'mine', monitor: 'm2' });
const out = JSON.parse(MN.exportText());
eq(Object.keys(out), ['version', 'medications']);
eq(out.medications.newdrug, { name: 'newdrug', sideEffects: 'se text', monitor: 'mon text' });
eq(out.medications.testdrug.monitor, 'm2');
eq(JSON.parse(MN.driveText()), out, 'no "deleted" key when nothing was deleted');

// a saved file loads back into a fresh browser, deletions included
MN.remove('testdrug');
const saved = JSON.parse(MN.driveText());
eq(saved.deleted, ['testdrug']);
delete mem.medNotesCustom;
MN.save('localonly', { notes: 'kept' });
eq(MN.importData(saved), 1);
eq(MN.get('newdrug').note.monitor, 'mon text');
eq(MN.get('testdrug').note, null);
eq(MN.get('localonly').note.notes, 'kept', 'a load keeps notes that are only in this browser');
MN.importData({ version: 1, medications: { testdrug: { name: 'Testdrug', aliases: ['Brandx'], indication: 'base indication', start: 'base start' } } });
eq(MN.get('testdrug').source, 'base', 'a note equal to the built-in one is not kept as an override');
assert.throws(() => MN.importData({ patients: [] })); n++;

// Drive: create in the notebook's folder, overwrite it next time, load it back
(async () => {
  const calls = []; let file = null;
  globalThis.GD_FOLDER = (fs.readFileSync(path.join(__dirname, '../js/gdrive-core.js'), 'utf8').match(/GD_FOLDER='([^']+)'/) || [])[1];
  eq(GD_FOLDER, '1bzeFDmIMtNV9EsUMprliFqBcuWTpAvBv');
  globalThis.gdToken = async () => 'tok';
  globalThis.gdApi = async (url, opt = {}) => {
    calls.push({ method: opt.method || 'GET', url: decodeURIComponent(url), body: opt.body });
    if (opt.method === 'POST') { file = opt.body.split('\r\n\r\n')[2].split('\r\n--')[0]; return { id: 'f1' }; }
    if (opt.method === 'PATCH') { file = opt.body; return { id: 'f1' }; }
    if (/alt=media/.test(url)) return JSON.parse(file);
    return { files: file ? [{ id: 'f1', name: 'med_notes.json' }] : [] };
  };
  await assert.rejects(MN.driveLoad(), /no med_notes\.json/); n++;
  eq((await MN.driveSave()).created, true);
  assert(calls.some(c => c.method === 'POST' && c.body.includes('"parents":["' + GD_FOLDER + '"]'))); n++;
  eq(JSON.parse(file), JSON.parse(MN.driveText()));
  MN.save('newdrug', { monitor: 'changed' });
  eq((await MN.driveSave()).created, false);
  eq(JSON.parse(file).medications.newdrug.monitor, 'changed');
  delete mem.medNotesCustom;
  await MN.driveLoad();
  eq(MN.get('newdrug').note.monitor, 'changed');
  console.log('med-notes: ' + n + ' checks passed');
})().catch(e => { console.error(e); process.exit(1); });

const file = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/med_notes.json'), 'utf8'));
eq(typeof file.medications, 'object');
// the shipped file: keys match the matcher, no name or alias points at two drugs, only known fields, brand survives export
const known = ['name', 'brand', 'aliases'].concat(names), seen = {}, problems = [];
for (const [key, e] of Object.entries(file.medications)) {
  if (MN.normalize(key) !== key) problems.push('key ' + key);
  for (const a of [key].concat(e.aliases || [])) { const k = MN.normalize(a); if (seen[k] && seen[k] !== key) problems.push(k + ' is both ' + seen[k] + ' and ' + key); seen[k] = key; }
  for (const f of Object.keys(e)) if (!known.includes(f)) problems.push(key + ' field ' + f);
}
eq(problems, []);
const shipped = JSON.parse(JSON.stringify(file)); delete mem.medNotesCustom; MN.setBase(shipped);
eq(MN.merged().medications, shipped.medications, 'exporting with no local changes gives the file back');
for (const [typed, key] of [['metoprolol tartrate 25 mg PO BID', 'metoprolol'], ['Lasix (furosemide) 40 mg IV daily', 'furosemide'], ['Pip-Tazo 3.375 g IV q6h', 'piperacillin tazobactam'], ['ASA EC 81 mg', 'asa']])
  if (shipped.medications[key]) eq(MN.keyFor(typed), key, typed);
