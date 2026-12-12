// node tests/test_patient_visuals.js (from hospitalist-toolkit/)
const PV = require('../js/patient-visuals.js'), a = require('assert');
a.strictEqual(PV.VISUALS.length, 16);
const ids = new Set(PV.VISUALS.map(v => v.id)); a.strictEqual(ids.size, 16);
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
// teaching diagrams: 2-panel 640x300 SVGs, self-contained (no external URLs), no PHI words
['chf', 'copd', 'pneumonia', 'aki', 'orthostatic'].forEach(id => {
  const s = PV.get(id).svg;
  a.ok(s.startsWith('<svg viewBox="0 0 640 300"'), id + ' viewBox');
  a.ok(/WHAT IS HAPPENING/.test(s) && /HOW TREATMENT HELPS/.test(s), id + ' two panels');
  a.ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)|href=|<image|<script|xlink|@import|url\((?!#)/i.test(s), id + ' self-contained');
  a.ok(!/\b(MRN|PHN|DOB)\b/.test(s), id + ' no identifiers');
});
a.ok(/Fluid backs up/.test(PV.get('chf').svg) && /Water pill removes/.test(PV.get('chf').svg) && /Daily/.test(PV.get('chf').svg) && /Less/.test(PV.get('chf').svg) && /Heart/.test(PV.get('chf').svg), 'chf callouts and tracking strip');
a.ok(/Infection &amp; fluid/.test(PV.get('pneumonia').svg) && /Incentive spirometer/.test(PV.get('pneumonia').svg), 'pneumonia callouts');
a.ok(/Hip protector pad/.test(PV.get('orthostatic').svg) && /Standing too fast/.test(PV.get('orthostatic').svg), 'orthostatic callouts');
a.deepStrictEqual(ids2('orthostatic hypotension, recurrent falls'), ['orthostatic']);
console.log('patient visuals diagrams ok');
