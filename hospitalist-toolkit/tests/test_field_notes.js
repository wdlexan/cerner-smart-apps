const FN=require('../js/field-notes.js'),assert=require('assert');
const pts=[{name:'SMITH, John',mrn:'1234567',phn:'9876543210',room:'7B-12',admission:{problems:[{text:'Acute decompensated CHF',status:'active'},{text:'AKI',status:'active'},{text:'DM',status:'active'}]},discharge:{barriers:'ALC, housing'}}];
pts[0].__lab=FN.ctxLabel(pts[0]);
assert.strictEqual(pts[0].__lab,'decompensated CHF admission'.replace('decompensated ','decompensated '));
const ctx=FN.caseContext(pts[0],pts);assert(/CHF/.test(ctx)&&!/SMITH|1234567/.test(ctx),ctx);assert(/ALC barriers/.test(ctx));
const d=FN.blank();let t=1e12;
[['Dr A','PGY1 (Months 1–6)','Strength / Keep Doing','Good H&P on John Smith, MRN 1234567 phn 9876543210',['FM Expert']],['Dr A','PGY1 (Months 7–12)','Next Step / Coaching','Work on dosing',['FM Expert','Communicator']],['Dr A','PGY1 (Months 7–12)','Stage Red Flag Check','Late DC planning',[]],['Dr B','Medical Student / Clerk','Strength / Keep Doing','Warm rapport',['Communicator']]]
.forEach((x,i)=>d.entries.push({id:'i'+i,ts:t+i*864e5,learner:x[0],stage:x[1],type:x[2],text:x[3],roles:x[4],ctx:''}));
const s=FN.summary(d,'Dr A',pts);console.log(s);
assert(!/Smith|John|1234567|9876543210/.test(s));assert(/STRENGTHS/.test(s)&&/AREAS FOR GROWTH/.test(s)&&/TRAJECTORY/.test(s));
assert(/\(also Communicator\)/.test(s)&&/Red flag/.test(s));
assert(!/Dr B|rapport/.test(s));
assert.strictEqual(FN.chips(4,['Communicator']).length,9);assert.strictEqual(FN.chips(1,[]).length,9);   // 8 observations + 1 coaching prompt per role
FN.ROLES.forEach(r=>{const b=FN.BANK[r];assert(b.obs.length>=6&&b.obs.length<=8&&/^Next step:/.test(b.next),r);});
assert.strictEqual(FN.chipItems(['Scholar','Professional']).filter(c=>c.coach).length,2);
assert.strictEqual(FN.addChip('x','x').added,false);assert.strictEqual(FN.addChip('x','y').text,'x; y');assert.strictEqual(FN.addChip('','y').text,'y');
assert.deepStrictEqual(FN.ROLES.map(r=>FN.ROLE_LABEL[r]),['Family Medicine Expert','Communicator','Collaborator','Health Advocate','Scholar','Leader','Professional']);
assert(FN.sanitize({entries:[{id:1,learner:'x'},{bad:1}]}).entries.length===1);
console.log('ok');
