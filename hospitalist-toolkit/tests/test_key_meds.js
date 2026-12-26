/* node tests/test_key_meds.js - Key Med pins: star on Medications rows, Key Meds column pills on the Patient List, End-of-Week Handover line */
const fs=require('fs'),vm=require('vm');let f=0;const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b)){f++;console.log('FAIL',m,'got',JSON.stringify(a),'want',JSON.stringify(b));}};
const s=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8');
const a=s.indexOf('function keyMedText'),b=s.indexOf('function compactList(M)');
const fn=n=>{const m=s.match(new RegExp('^(?:const|function) '+n+'\\b.*$','m'));return m[0];};
const ctx={esc:x=>String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),trunc:(t,n)=>String(t).length>n?String(t).slice(0,n-1)+'…':String(t),window:{}};
ctx.window.MC=ctx.MC=require('../js/med-classes.js');vm.createContext(ctx);
const src=[];const i0=s.indexOf('const ABX=['),i1=s.indexOf('];',i0)+2;src.push(s.slice(i0,i1));
['abbrIVF','MEDCLASS','medClass','NOTMED','isHomeG','AMT','bare','routeOf','IVF_RE','isIVF','ivfLine'].forEach(n=>{
  if(n==='MEDCLASS'){const j=s.indexOf('const MEDCLASS=['),k=s.indexOf(']];',j)+3;src.push(s.slice(j,k));}else if(n==='ivfLine'){const j=s.indexOf('function ivfLine'),k=s.indexOf('\nfunction tidyMeds',j);src.push(s.slice(j,k));}else src.push(fn(n));});
src.push('const abxInfo=a=>a.start&&a.days?{day:2,left:Number(a.days)-2}:null;');
vm.runInContext(src.join('\n')+'\n'+s.slice(a,b),ctx);
const med=(name,o)=>Object.assign({name,dose:'',route:'',freq:'',group:'Inpatient'},o);
const txt=p=>ctx.keyMeds(p).map(e=>(e.cls?e.cls+': ':'')+e.txt);
const P=(meds,abx)=>({id:'x',abx:abx||[],admission:{meds}});
// clean-up
eq(ctx.kmPretty(med('Apo-Atorvastatin 10 mg oral tablet',{dose:'10 mg = 1 tab'})),'atorvastatin 10 mg PO','Cerner boilerplate');
eq(ctx.kmPretty(med('Teva-Pantoprazole 40 mg oral delayed release tablet',{dose:'40 mg = 1 tab',route:'oral'})),'pantoprazole 40 mg PO','delayed release');
eq(ctx.kmPretty(med('PMS-Furosemide 40 mg oral tablet',{dose:'2 tab',route:'PO'})),'furosemide 40 mg × 2 tab PO','tab count kept with strength');
// defaults
const auto=P([med('Apo-Atorvastatin 10 mg oral tablet',{dose:'10 mg'}),med('ferrous fumarate 300 mg oral capsule'),med('Vitamin D 1000 units'),med('docusate'),med('sennosides'),med('Pantoprazole',{dose:'40 mg'}),med('hydrocortisone 1% topical cream'),
  med('apixaban',{dose:'5 mg',route:'PO'}),med('predniSONE',{dose:'40 mg',route:'PO'}),med('furosemide',{dose:'40 mg',route:'IV'}),med('insulin glargine 100 units/mL subcutaneous pen',{dose:'10 units'}),med('amiodarone',{dose:'200 mg'}),med('pantoprazole infusion',{dose:'8 mg/h',route:'IV'}),med('warfarin',{dose:'2 mg',dc:'Held'})]);
eq(ctx.keyMeds(auto).map(e=>e.cls),['Anticoag','Insulin','Steroid','Loop','Rate','IV'],'auto categories only');
// overrides
const p=P([med('Apo-Atorvastatin 10 mg oral tablet',{dose:'10 mg = 1 tab',isKeyMed:true}),med('apixaban',{dose:'5 mg',isKeyMed:false}),med('apixaban',{dose:'5 mg',group:'Home'}),med('warfarin',{dose:'2 mg',dc:'Held',isKeyMed:true})]);
eq(txt(p).sort(),['atorvastatin 10 mg PO','warfarin 2 mg'],'pin shows, hide wins over auto');
const h=ctx.keyMedPills(p);eq((h.match(/class="kmpill/g)||[]).length,2,'2 meds');eq(/kmpill held/.test(h)&&/warfarin 2 mg \(held\)/.test(h)&&!/badge/.test(h)&&h.includes('</span> · <span class="kmrow">'),true,'plain text, held marked, dot separated');eq((h.match(/class="kmx/g)||[]).length,2,'× on each');
eq(p.admission.meds[0].name,'Apo-Atorvastatin 10 mg oral tablet','stored text untouched');
// antibiotics: day count, one pill, hideable
const ab=P([med('cefTRIAXone',{dose:'2 g',route:'IV'})],[{drug:'Ceftriaxone',route:'IV',start:'2026-12-20',days:7}]);
eq(txt(ab),['Abx: cefTRIAXone 2 g IV d2/7'],'abx day count, not duplicated');
ctx.S={patients:[ab]};ctx.save=()=>{};ctx.renderMain=()=>{};ctx.keyMedSet('x',ctx.keyMeds(ab)[0].key,false);
eq([txt(ab),ab.abx[0].isKeyMed,ab.admission.meds.length],[[],false,1],'× hides, nothing deleted');
ctx.keyMedSet('x','ceftriaxone',null);eq(txt(ab).length,1,'back to automatic');
// Home meds: no star, never a key med (even with an old pin), untouched by the star / ×
const hm=P([med('warfarin',{dose:'2 mg',group:'Home',isKeyMed:true}),med('apixaban',{dose:'5 mg',group:'Home',prn:true}),med('furosemide',{dose:'40 mg'})]);
eq([txt(hm),ctx.pinnedMeds(hm)],[['Loop: furosemide 40 mg'],[]],'home meds never listed or handed over');
eq(/<button|onclick/.test(ctx.keyMedStar(hm,hm.admission.meds[0],0,new Set(['warfarin']))),false,'no star button on home meds');
ctx.S={patients:[hm]};ctx.keyMedSet('x','apixaban',true);eq(hm.admission.meds[1].isKeyMed,undefined,'home med cannot be pinned');
eq(/<button/.test(ctx.keyMedStar(hm,med('furosemide',{prn:true}),2,new Set())),true,'inpatient PRN keeps the star');
// wiring
eq(/<td class="mkc">\$\{keyMedStar\(p,m,i,kmShown\)\}<\/td>/.test(s),true,'star left of each row');
eq(/<td class="lmed">\$\{keyMedPills\(p\)\|\|/.test(s)&&/<th>Key Meds<\/th>/.test(s),true,'Key Meds column');
eq(/keyMeds:pinnedMeds\(p\)\.map\(keyMedText\)/.test(s),true,'handover facts');
eq([/medImportPending\(p,r\.meds\)/.test(s),/p\.admission\.meds=r\.meds/.test(s)],[true,false],'pins and hides survive re-summarize: the list is never replaced');
// handover
const E=require('../js/eow-handover.js');const base={name:'T',problems:[],abx:[],anticoag:['apixaban 5 mg BID'],vte:'',lines:[],keyMeds:['Apixaban 5 mg BID','Ceftriaxone 2 g IV']};
const out=E.format?E.format(base,{}):'';eq(/- Key meds pinned: Apixaban 5 mg BID; Ceftriaxone 2 g IV/.test(out),true,'handover line');
eq(/Key meds pinned/.test(E.format(Object.assign({},base,{keyMeds:[]}),{})),false,'no line when none pinned');
console.log(f?f+' failed':'all passed');process.exit(f?1:0);
