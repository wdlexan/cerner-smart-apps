/* node tests/test_handover_mode.js - Handover Brief | Detailed: js/handover-mode.js (HM) + wiring in tools/round/index.html */
const HM=require('../js/handover-mode.js'),assert=require('assert'),fs=require('fs');
assert.strictEqual(HM.norm('brief'),'brief');assert.strictEqual(HM.norm('Brief'),'brief');assert.strictEqual(HM.norm(''),'detailed');assert.strictEqual(HM.norm('x'),'detailed');
assert(/BRIEF \(verbal sign-out\)/.test(HM.header('brief',{stamp:'2026-12-21 08:00'}))&&/DETAILED \(full chart-dated handover\)/.test(HM.header('detailed',{stamp:'x'})));
assert.strictEqual(HM.one('Continue ceftriaxone. Then switch to PO amoxicillin on day 5.',100),'Continue ceftriaxone');
assert(HM.one('a'.repeat(300),50).length<=50);
const p={admitDate:'2026-12-10',basics:{code:'DNR',allergies:'',familyLog:'Dec 18: spoke with daughter\nCalled son'},abx:[{drug:'Ceftriaxone',start:'',days:5},{drug:'Vanc',start:'2026-12-30',days:3}],
 imaging:[{exam:'CXR',date:'',reviewed:true},{exam:'CT chest',date:'2026-12-19',reviewed:false}],labs:[{name:'Na',date:''}],
 pending:[{test:'Blood cultures',status:'Pending',expected:'2026-12-19'},{test:'Echo',status:'Pending'}],notes:[{date:'2026-12-01'}],discharge:{edd:'2026-12-20'}};
const g=HM.gaps(p,{today:'2026-12-21',flags:['Code status differs between notes']}).join('\n');
['Allergies are blank','Ceftriaxone: start date missing','Vanc: start date 2026-12-30 is in the future','CXR: imaging has no date','CT chest (2026-12-19) not yet reviewed','1 lab result without a collection date','Blood cultures: overdue','Echo: pending, no expected date','before the admission date','1 family / GOC log line without a date','Target discharge date 2026-12-20 has passed','no confirmation date','Code status differs'].forEach(s=>assert(g.includes(s),s+'\n'+g));
assert.deepStrictEqual(HM.gaps({admitDate:'2026-12-10',basics:{code:'Full code',allergies:'NKDA'},abx:[],imaging:[],labs:[],pending:[],notes:[]},{today:'2026-12-21'}),[]);
const h=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8');
['js/handover-mode.js','id="hoM1"','id="hoM2"','function hoSetMode','function handoverBrief','function handoverDetailed','Discrepancies & Gaps','HM.header(m,{stamp})','act.map(x=>handoverText(x,hm))'].forEach(s=>assert(h.includes(s),'missing '+s));
console.log('handover mode ok');
