const MC=require('../js/med-classes.js');let f=0;const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b)){f++;console.log('FAIL',m,'got',JSON.stringify(a),'want',JSON.stringify(b));}};
const mk=(n,o)=>Object.assign({name:n,group:'Inpt',dc:'Continue'},o||{});
const inpt=g=>/inpt|inpatient/i.test(g||'');
const ids=l=>MC.dupDetect(l,{isInpt:inpt}).groups.map(g=>g.title);
// rescue SABA + controller LABA/ICS/LAMA must NOT trigger
eq(ids([mk('salbutamol',{prn:true}),mk('Symbicort')]),[],'SABA + Symbicort');
eq(ids([mk('albuterol',{prn:true}),mk('Trelegy')]),[],'SABA + Trelegy');
eq(ids([mk('Anoro'),mk('budesonide',{route:'INH'})]),[],'LAMA/LABA combo + ICS');
eq(ids([mk('Symbicort')]),[],'single combo is not a duplicate of itself');
// duplicates
eq(ids([mk('Symbicort'),mk('Advair Diskus')]),['Duplicate LABA','Duplicate ICS'],'LABA+ICS combos');
eq(ids([mk('Anoro'),mk('tiotropium')]).includes('Duplicate LAMA'),true,'LAMA');
eq(ids([mk('ipratropium'),mk('tiotropium')]).includes('Duplicate LAMA / SAMA'),true,'SAMA+LAMA');
eq(ids([mk('Combivent'),mk('salbutamol',{prn:true})]),['Duplicate SABA'],'SABA in Combivent');
eq(ids([mk('ipratropium'),mk('Atrovent')]),['Duplicate SAMA'],'SAMA brand+generic');
eq(ids([mk('budesonide',{route:'PO'}),mk('fluticasone',{route:'IN'})]),[],'oral budesonide / nasal fluticasone are not ICS');
eq(ids([mk('Trelegy'),mk('Spiriva')]).sort(),['Duplicate LAMA'],'Trelegy + Spiriva');
// anticoagulants, RAAS
const a=MC.dupDetect([mk('apixaban'),mk('enoxaparin'),mk('warfarin')],{isInpt:inpt}).groups;eq(a.length,1,'ac 1 group');eq(a[0].sev,'red','ac red');eq(a[0].members.length,3,'ac 3 members');
eq(ids([mk('heparin flush'),mk('apixaban')]),[],'heparin flush ignored');
eq(ids([mk('apixaban'),mk('ASA')]),[],'antiplatelet is not an anticoagulant');
eq(ids([mk('ramipril'),mk('losartan')]),['Duplicate RAAS blocker'],'ACEi+ARB');
eq(ids([mk('lisinopril'),mk('Entresto')]),['Duplicate RAAS blocker'],'ACEi+ARNI');
eq(ids([mk('Entresto')]),[],'Entresto alone');
// NSAID / PPI / statin / SSRI+SNRI / identical generics
eq(ids([mk('ibuprofen'),mk('ketorolac')]),['Duplicate NSAID'],'NSAIDs');
eq(ids([mk('ibuprofen'),mk('diclofenac gel')]),[],'topical NSAID ignored');
eq(ids([mk('pantoprazole'),mk('Nexium')]),['Duplicate PPI'],'PPIs');
eq(ids([mk('atorvastatin'),mk('Crestor')]),['Duplicate statin'],'statins');
eq(ids([mk('sertraline'),mk('venlafaxine')]),['Duplicate SSRI / SNRI'],'SSRI+SNRI');
eq(ids([mk('metoprolol'),mk('metoprolol')]),['Duplicate metoprolol'],'identical generic');
eq(ids([mk('hydromorphone',{prn:true}),mk('hydromorphone')]),[],'scheduled + PRN of same drug is not flagged');
eq(ids([mk('acetaminophen'),mk('Tylenol #3',{prn:true})]),['Duplicate acetaminophen'],'hidden acetaminophen');
eq(ids([mk('insulin glargine'),mk('insulin aspart')]),[],'insulins not flagged');
// scope: active Inpt only
eq(ids([mk('pantoprazole'),mk('omeprazole','',{})].map((m,i)=>i?Object.assign(m,{group:'Home'}):m)),[],'home med ignored');
eq(ids([mk('pantoprazole'),mk('omeprazole',{dc:'Held'})]),[],'held ignored');
// badge lookup
const d=MC.dupDetect([mk('ramipril'),mk('losartan'),mk('amlodipine')],{isInpt:inpt});
eq(d.byMed(d.groups[0].members[0].med).length,1,'byMed hit');eq(d.byMed({name:'x'}).length,0,'byMed miss');
// UI wiring present
const src=require('fs').readFileSync(__dirname+'/../tools/round/index.html','utf8');
eq(/dupBadge\(m\)/.test(src)&&/dupBanner\(/.test(src)&&/class=\\?"dupban/.test(src)&&/Duplicate<\/span>/.test(src),true,'wired into Medications panel');
console.log(f?f+' failed':'all passed');process.exit(f?1:0);
