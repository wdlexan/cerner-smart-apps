const SLP=require('../js/slp-summary.js');const assert=require('assert');
const s=SLP.summarize('Diet: minced and moist, mildly thick liquids. Wet voice and coughing with thin fluids. Sit upright 90 degrees, small sips, 1:1 supervision. Meds crushed in puree. Repeat VFSS in 1 week. Mild dysarthria; uses slow rate strategy.');
const k=s.map(c=>c.key);
['diet','swallow','precautions','meds','pending','comm'].forEach(x=>assert(k.includes(x),x));
assert.deepStrictEqual(SLP.summarize('Patient seen today.').map(c=>c.key),[]);
assert(!SLP.summarize('Regular diet, thin liquids.').some(c=>c.key==='meds'));
console.log('slp ok');
