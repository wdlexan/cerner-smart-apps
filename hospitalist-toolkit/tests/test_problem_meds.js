const PM=require('../js/problem-meds.js');let f=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)f++;};
const meds=[{name:'Glyburide',dose:'2.5 mg',freq:'BID',group:'Inpatient'},{name:'Metformin (GLUCOPHAGE)',dose:'500 mg',freq:'BID',group:'Home',dc:'Held — restart later'},{name:'Semaglutide',group:'Home'},{name:'PEG 3350',dose:'17 g',freq:'daily',group:'Inpatient'},{name:'Lisinopril',dose:'10 mg',freq:'daily',group:'Inpatient',dc:'Stop'}];
ok(PM.ensureIds(meds)&&meds.every(m=>m.id),'ids assigned once');const id0=meds[0].id;PM.ensureIds(meds);ok(meds[0].id===id0,'ids stable');
ok(PM.status(meds[1])==='held'&&PM.status(meds[4])==='stopped'&&PM.status(meds[0])==='active','status');
const dm=PM.suggest('T2DM',meds).map(s=>s.med.name);ok(dm.includes('Glyburide')&&dm.includes('Semaglutide')&&!dm.includes('PEG 3350'),'DM suggestions');
const og=PM.suggest('Ogilvie syndrome',meds);ok(og[0].med.name==='PEG 3350'&&og.some(o=>o.med.name==='Semaglutide'&&o.review),'Ogilvie: laxative first, GLP-1 flagged for review');
const pr={text:'DM',linkedMedIds:[]};ok(PM.link(pr,meds[0])&&!PM.link(pr,meds[0]),'link once');PM.link(pr,meds[1]);
ok(PM.line(pr,meds)==='Meds: Glyburide 2.5 mg BID, Metformin 500 mg BID (held)','line');
ok(PM.problemsFor(meds[0],[pr])[0]===pr,'two-way lookup');
ok(PM.merge('a\nMeds: old\nb',PM.line(pr,meds))==='a\n'+PM.line(pr,meds)+'\nb','merge replaces');
ok(PM.lineFor(pr,meds,PM.line(pr,meds))==='','no duplicate');
ok(PM.unlink(pr,meds[0])&&PM.line(pr,meds)==='Meds: Metformin 500 mg BID (held)','unlink');
meds.splice(1,1);ok(PM.prune([pr],meds)&&pr.linkedMedIds.length===0,'prune deleted meds');
/* ---- Meds: block (top of the problem text, idempotent) ---- */
{ const pr2={linkedMedIds:['a','b','c']},ms2=[{id:'a',name:'polyethylene glycol 3350 - 17 g',dose:'17 g',freq:'1 pkt BID'},{id:'b',name:'sennosides A & B 12 mg tab',dose:'12 mg',freq:'1 tab DAILY'},{id:'c',name:'semaglutide 2 mg/1.5 mL subcutaneous solution',dose:'0.5 mg',freq:'Q1W'}];
  const want='Meds:\npolyethylene glycol 3350 - 17 g 17 g 1 pkt BID,\nsennosides A & B 12 mg tab 12 mg 1 tab DAILY,\nsemaglutide 2 mg/1.5 mL subcutaneous solution 0.5 mg Q1W';
  const b=PM.block(pr2,ms2);ok(b===want,'block exact layout');ok(!/[-–,]\s*$/.test(b),'no trailing comma / dash on last med');
  const t1=PM.mergeBlock('Poor control.\nPlan: titrate.',b);ok(t1===want+'\n\nPoor control.\nPlan: titrate.','inserted at top, one blank line');
  ok(PM.mergeBlock(t1,b)===t1,'idempotent');
  const t2=PM.mergeBlock(t1,PM.block({linkedMedIds:['a']},ms2));ok(t2==='Meds:\npolyethylene glycol 3350 - 17 g 17 g 1 pkt BID\n\nPoor control.\nPlan: titrate.','replaced in place, narrative kept');
  ok(PM.mergeBlock('Meds: old, list\nNarrative',b)===want+'\n\nNarrative','legacy one-line Meds replaced');
  ok(PM.mergeBlock('',b)===want,'empty text');ok(PM.lineFor(pr2,ms2,t1)==='','note builder does not repeat a Meds block'); }
console.log(f?'FAILED':'all passed');process.exit(f?1:0);
