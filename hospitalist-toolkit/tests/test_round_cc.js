// Discharge CC Physician Tracker (js/cc-physicians.js). Run: node tests/test_round_cc.js
const assert = require('assert'), C = require('../js/cc-physicians.js');
const p = { admission: { raw: 'PCP: Dr. Smith (family physician). Consulted: Cardiology (Dr. Lee). MRP: Wayne Dong. Follow up with Dr. A. Patel in 2 weeks, GI. Dr. Wayne A. Dong attending.', problems: [{ text: 'CHF', plan: 'Cards Dr Lee to review' }] },
  notes: [{ date: '2026-12-02', text: 'Plan d/c tomorrow. Seen by Dr. Kumar nephrology.' }], tasks: [{ text: 'Discharge summary', done: false }], consults: [{ service: 'Neurology', consultant: 'Dr. Wong' }], basics: { fp: 'Dr. Smith, Fairfield Clinic', consultants: 'Ortho — Chan' }, discharge: {} };
C.refresh(p, { fhir: [{ name: 'Dr. Lee', role: 'Cardiology', source: 'FHIR CareTeam' }, { name: 'Wayne A. Dong' }] });
const names = p.ccDoctors.map((d) => d.name);
assert.deepStrictEqual(names, ['Lee', 'Smith', 'A. Patel', 'Kumar', 'Wong', 'Chan']);       // deduped, user excluded
assert.strictEqual(p.ccDoctors.find((d) => d.name === 'Smith').role, 'Family Physician');
assert.strictEqual(C.format(p.ccDoctors), 'CC: Dr. Lee (Cardiology), Dr. Smith (Family Physician), Dr. A. Patel (GI), Dr. Kumar (Nephrology), Dr. Wong (Neurology), Dr. Chan (Orthopedics)');
p.ccDoctors[0].selected = false; assert.ok(!/Lee/.test(C.format(p.ccDoctors)));
C.remove(p, 1); C.refresh(p); assert.ok(!p.ccDoctors.some((d) => d.name === 'Smith'));      // removed by hand: not re-added
assert.ok(C.add(p, 'Dr. Gill', 'Surgery') && !C.add(p, 'Gill'));
assert.strictEqual(C.stripCC('Text\n\nCC: Dr. X'), 'Text'); assert.strictEqual(C.format([]), '');
assert.ok(C.dischargeSoon(p)); assert.ok(!C.dischargeSoon({ tasks: [{ text: 'Check K', done: false }], notes: [] }));
console.log('ok');
