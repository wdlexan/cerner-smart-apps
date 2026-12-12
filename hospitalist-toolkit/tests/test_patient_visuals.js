// node tests/test_patient_visuals.js (from hospitalist-toolkit/)
const PV = require('../js/patient-visuals.js'), a = require('assert');
a.strictEqual(PV.VISUALS.length, 15);
const ids = new Set(PV.VISUALS.map(v => v.id)); a.strictEqual(ids.size, 15);
PV.VISUALS.forEach(v => {
  a.ok(v.keywords.length && v.svg.startsWith('<svg') && v.svg.includes('<title>'), v.id);
  a.ok(v.explain.length >= 3 && v.redFlags.length >= 3, v.id);
  [...v.explain, ...v.redFlags].forEach(x => a.ok(!/[*_#`>]|^\s*-\s/.test(x), 'markdown symbol in ' + v.id + ': ' + x));
  const h = PV.handoutHtml(v); a.ok(/DRAFT/.test(h) && !/[*`]/.test(h.replace(/<svg[\s\S]*?<\/svg>/, '')), v.id);
});
const ids2 = t => PV.findMatchingVisuals(t).map(v => v.id);
a.deepStrictEqual(ids2('Acute on chronic CHF; COPD flare'), ['chf', 'copd']);
a.deepStrictEqual(ids2('No pneumonia on imaging'), []);
a.deepStrictEqual(ids2('aki, UTI'), ['uti']);              // "aki" lower-case is not the 3-letter exact-case keyword
a.deepStrictEqual(ids2('AKI on CKD'), ['aki']);
a.deepStrictEqual(ids2(''), []); a.deepStrictEqual(ids2(null), []);
a.ok(!PV.pillBar('stroke').includes('onclick="PV.open(\'stroke\')"') === false);
a.ok(/Visual: Stroke/.test(PV.pillBar('acute stroke')));
a.strictEqual(PV.pillBar('nothing relevant'), '');
console.log('patient visuals ok');
