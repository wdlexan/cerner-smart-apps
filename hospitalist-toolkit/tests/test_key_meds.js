/* node tests/test_key_meds.js - Key Med pins: checkbox on Medications rows, Key Meds column pills on the Patient List, End-of-Week Handover line */
const fs=require('fs'),vm=require('vm');let f=0;const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b)){f++;console.log('FAIL',m,'got',JSON.stringify(a),'want',JSON.stringify(b));}};
const s=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8');
const a=s.indexOf('function keyMedText'),b=s.indexOf('function keyMeds(p)');
const ctx={esc:x=>String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),trunc:(t,n)=>String(t).length>n?String(t).slice(0,n-1)+'…':String(t),window:{}};
ctx.window.MC=ctx.MC=require('../js/med-classes.js');vm.createContext(ctx);vm.runInContext(s.slice(a,b),ctx);
const p={admission:{meds:[{name:'Apixaban',dose:'5 mg',freq:'BID',group:'Inpatient',isKeyMed:true},{name:'Ceftriaxone (Rocephin)',dose:'2 g',route:'IV',isKeyMed:true},{name:'Pantoprazole',dose:'40 mg'},{name:'Metoprolol',dose:'25 mg',isKeyMed:false},{name:'Hydromorphone',dose:'1 mg',route:'PO',prn:true,isKeyMed:true},{name:'Warfarin',dose:'2 mg',dc:'Held',isKeyMed:true}]}};
eq(ctx.pinnedMeds(p).map(ctx.keyMedText),['Apixaban 5 mg BID','Ceftriaxone 2 g IV','Hydromorphone 1 mg PO PRN','Warfarin 2 mg'],'pill text: name dose route freq');
const h=ctx.keyMedPills(p);eq((h.match(/class="kmpill/g)||[]).length,4,'4 pills');eq(/kmpill held/.test(h)&&/Warfarin 2 mg · held/.test(h),true,'held styled');
eq(ctx.keyMedPills({admission:{meds:[{name:'X',isKeyMed:false}]}}),'','none pinned = empty (list falls back / dash)');
// wiring
eq(/<td class="mkc"><input type="checkbox" data-l="admission\.meds" data-i="\$\{i\}" data-k="isKeyMed"[^>]*title="Pin to Patient List Key Meds"/.test(s),true,'checkbox left of each row with tooltip');
eq(/<td class="lmed">\$\{keyMedPills\(p\)\|\|/.test(s)&&/<th>Key Meds<\/th>/.test(s),true,'Key Meds column');
eq(/keyMeds:pinnedMeds\(p\)\.map\(keyMedText\)/.test(s),true,'handover facts');
eq(/if\(m\.isKeyMed\)return;const k=old\.find/.test(s),true,'pins survive re-summarize');
// handover
const E=require('../js/eow-handover.js');const base={name:'T',problems:[],abx:[],anticoag:['apixaban 5 mg BID'],vte:'',lines:[],keyMeds:['Apixaban 5 mg BID','Ceftriaxone 2 g IV']};
const out=E.format?E.format(base,{}):'';eq(/- Key meds pinned: Apixaban 5 mg BID; Ceftriaxone 2 g IV/.test(out),true,'handover line');
eq(/Key meds pinned/.test(E.format(Object.assign({},base,{keyMeds:[]}),{})),false,'no line when none pinned');
console.log(f?f+' failed':'all passed');process.exit(f?1:0);
