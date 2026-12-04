const MC=require('../js/med-classes.js');let f=0;const eq=(a,b,m)=>{if(a!==b){f++;console.log('FAIL',m,'got',a,'want',b);}};
const g=n=>MC.classify(n).group;
const T={ac:['Apixaban 5 mg','Eliquis','warfarin','enoxaparin 40 mg','heparin 5000 units SC','ASA 81','clopidogrel','ticagrelor','Plavix'],
 cv:['metoprolol','bisoprolol','ramipril','lisinopril','valsartan','Entresto','amlodipine','furosemide','Lasix','spironolactone','hydrochlorothiazide','nitroglycerin SL','digoxin','amiodarone','atorvastatin','rosuvastatin'],
 en:['insulin glargine','Lantus','NovoRapid','empagliflozin','Jardiance','semaglutide','metformin','gliclazide','prednisone','dexamethasone','levothyroxine'],
 ai:['ceftriaxone','piperacillin-tazobactam','amoxicillin','vancomycin','azithromycin','TMP-SMX','metronidazole','acyclovir','oseltamivir','fluconazole','nystatin','Tazocin','cephalexin','cloxacillin'],
 cns:['hydromorphone','morphine','oxycodone','lorazepam','zopiclone','quetiapine','haloperidol','sertraline','trazodone','gabapentin','pregabalin','levetiracetam','acetaminophen','Tylenol'],
 resp:['salbutamol','ipratropium','tiotropium','Symbicort','budesonide','fluticasone'],
 gi:['pantoprazole','omeprazole','famotidine','ondansetron','metoclopramide','senna','lactulose','polyethylene glycol','potassium chloride','magnesium oxide','calcium carbonate','vitamin D3','ferrous gluconate','folic acid'],
 oth:['xyzzymab','Tamsulosin']};
for(const k in T)T[k].forEach(n=>eq(g(n),k,n));
eq(MC.classify('nystatin').sub,'Antifungal','nystatin not a statin');
eq(MC.classify('xyzzy',['xyzzy']).group,'ai','abx tab sync');
const mk=(n,dc,grp)=>({name:n,dc:dc||'Continue',group:grp||'Inpatient'});
let w=MC.dupWarnings([mk('apixaban'),mk('heparin 5000 units')]);eq(w.length,1,'2 anticoag');eq(w[0].cls,'anticoagulants','cls');
eq(MC.dupWarnings([mk('apixaban'),mk('heparin','Held')]).length,0,'held excluded');
eq(MC.dupWarnings([mk('metoprolol'),mk('bisoprolol')]).length,1,'2 BB');
eq(MC.dupWarnings([mk('metoprolol'),mk('metoprolol')]).length,0,'same drug twice');
eq(MC.dupWarnings([mk('metoprolol'),mk('atenolol','Continue','Home')],null,g=>/inpt|inpatient/i.test(g)).length,0,'home vs inpt ignored');
eq(MC.dupWarnings([mk('heparin flush 10 units/mL'),mk('apixaban')]).length,0,'flush ignored');
const ex=MC.exportLines([mk('apixaban 5 mg'),mk('metoprolol','Held'),mk('foo')]);eq(ex[0],'Anticoagulants & Antiplatelets (1):','hdr');eq(ex.some(l=>/metoprolol \[HELD\]/.test(l)),true,'held tag');eq(ex[ex.length-2],'Other / Unclassified (1):','other');
MC.GROUPS.forEach(x=>eq(/^<svg[^>]*width="16"[\s\S]*<\/svg>$/.test(MC.icon(x.id)),true,'icon '+x.id));
console.log(f?f+' failed':'all passed');process.exit(f?1:0);
