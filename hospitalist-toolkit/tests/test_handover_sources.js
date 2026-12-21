const HS=require('../js/handover-sources.js'),assert=require('assert');
const p={admitDate:'2026-12-10',basics:{code:'Full code'},admission:{raw:'72M CAP. Full code. Started ceftriaxone.'},
 notes:[{date:'2026-12-15',text:'Ceftriaxone day 5. Patient is DNR per family meeting.'},{date:'2026-12-14',text:'Improving'}],
 priorHandover:{rawText:'Ceftriaxone day 3. Full code. If SBP<90 call.',fromPhysician:'Dr X',handoverDate:'2026-12-12'},abx:[]};
const t=HS.lines(p,{abx:[{drug:'Ceftriaxone',day:6}]}).join('\n');
assert(/\[Admission note 2026-12-10\]/.test(t)&&/\[Daily note 2026-12-14\]/.test(t)&&/\[Handover note 2026-12-12, Dr X\]/.test(t));
assert(/Code status differs/.test(t)&&/older than the latest daily note/.test(t));
assert(/Ceftriaxone day count: Daily note 2026-12-15 says day 5/.test(t)&&/Handover note 2026-12-12 says day 3/.test(t));
assert(HS.code('not DNR, full code')==='Full code');
assert(HS.lines({admission:{raw:''},notes:[]}).length===0);
console.log('handover sources ok');
