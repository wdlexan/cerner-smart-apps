const C=require('../js/elos.js'),assert=require('assert');
const e=C.estimate({problems:['CHF exacerbation'],age:80,text:'PMH: DM2, CKD',admitDate:'2026-12-01',today:'2026-12-03'});
assert(e.dx==='CHF'&&e.level===3&&e.day===3&&e.cls==='ok'&&/^D3 \/ /.test(e.pill),JSON.stringify(e));
assert(/Est\. ELOS: .*d \| Projected EDD: Dec \d+ \| CMG\+ Comorb Lvl 3/.test(e.tip),e.tip);
assert.strictEqual(C.estimate({problems:['UTI'],admitDate:'2026-12-01',today:'2026-12-03'}).cls,'amb');   // D4 / 3.5
assert.strictEqual(C.estimate({problems:['UTI'],admitDate:'2026-11-20',today:'2026-12-04'}).cls,'red');
assert.strictEqual(C.estimate({problems:['UTI'],admitDate:'2026-12-01',today:'2026-12-01',edd:'2026-12-09'}).projectedFrom,'edd');
assert.strictEqual(C.estimate({problems:[]}),null);
console.log('elos ok');
assert.strictEqual(C.estimate({level:4,problems:['UTI'],admitDate:'2026-12-01',today:'2026-12-01'}).level,4);
console.log('level override ok');
