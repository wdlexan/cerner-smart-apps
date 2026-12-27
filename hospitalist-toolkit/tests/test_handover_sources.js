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
const long='Day note '+'word '.repeat(400)+'END';
const many={admitDate:'2026-12-01',admission:{raw:''},abx:[],notes:[6,2,5,1,4,3].map(d=>({date:'2026-12-0'+d,text:'Ceftriaxone day '+d+'\n- -1.2 L balance\n'+long}))};
const m=HS.lines(many,{abx:[{drug:'Ceftriaxone',day:6}]}),daily=m.filter(l=>l.startsWith('[Daily note'));
assert.deepStrictEqual(daily.map(l=>l.slice(12,22)),[1,2,3,4,5,6].map(d=>'2026-12-0'+d));
assert(daily.every(l=>l.endsWith('END')&&!l.includes('…')&&l.includes('-1.2 L balance')));
assert(!/says day [123],/.test(m.join('\n'))&&/says day 4,/.test(m.join('\n')));
console.log('handover sources ok');
