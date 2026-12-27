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

const file = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/med_notes.json'), 'utf8'));
eq(typeof file.medications, 'object');
console.log('med-notes: ' + n + ' checks passed');
