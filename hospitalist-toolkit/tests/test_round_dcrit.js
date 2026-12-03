const fs=require('fs'),a=require('assert');let assert;
const html=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8');const code=html.slice(html.indexOf('/* ---- Discharge criteria evaluator'),html.indexOf('let DR_OPEN'));assert=a;
const window={},fmt=d=>d,esc=s=>s;let PT=null;
const tplMatches=p=>p.__m||[],tplAll=()=>[{id:'pe',keywords:['pulmonary embolism']},{id:'chf',keywords:['chf']}],tplRes=t=>t.keywords.map(k=>new RegExp('\\b'+k+'\\b','i'));
const barrierEff=p=>({text:(p.discharge||{}).barriers||''});
eval(code+';globalThis.__t={drEvaluate};');
const E=globalThis.__t.drEvaluate;
const base=(notes,extra)=>Object.assign({notes:notes.map((t,i)=>({date:'2026-12-0'+(i+1),text:t})),tasks:[],basics:{lines:[]},discharge:{barriers:''},admission:{meds:[]},dcrit:{ov:{}},reason:''},extra||{});
let r=E(base(['Afebrile, HD stable. On RA, sats 95%. Tolerating PO diet, PO meds. Ambulating with PT.']));
console.log(r.items.map(i=>i.id+':'+i.met+' '+i.ev).join('\n'));
a.strictEqual(r.x,5);
r=E(base(['On RA.','Febrile 38.5, now on 2L NP O2. Still on IV abx. Not ambulating.']));
['o2','route','vitals','mobility'].forEach(id=>a.strictEqual(r.items.find(i=>i.id===id).met,false,id));
// later in note wins; negation
r=E(base(['Sats 91% on 2L NP this AM, weaned to room air by evening. No fever. Bedbound? no.']));
a.strictEqual(r.items.find(i=>i.id==='o2').met,true);a.strictEqual(r.items.find(i=>i.id==='vitals').auto,'none');
// barriers / todo / lines
r=E(base(['Afebrile'],{tasks:[{text:'Book home care',done:false}],basics:{lines:[{type:'Foley',inserted:'2026-12-01',plan:''}]},discharge:{barriers:'Needs SW assessment'}}));
let l=r.items.find(i=>i.id==='lines');a.strictEqual(l.met,false);console.log(l.ev);
r=E(base(['No remaining barriers. Foley removed.'],{tasks:[{text:'Book home care',done:false}],basics:{lines:[{type:'Foley',inserted:'2026-12-01',plan:''}]},discharge:{barriers:'Needs SW'}}));
a.strictEqual(r.items.find(i=>i.id==='lines').met,true);
// override
r=E(base(['quiet'],{dcrit:{ov:{o2:true}}}));a.strictEqual(r.items.find(i=>i.id==='o2').met,true);a.strictEqual(r.items.find(i=>i.id==='o2').manual,true);
// PE
let p=base(['Apixaban started, therapeutic. Hestia negative. On RA, afebrile.'],{__m:[{t:{id:'pe'},src:'problem list'}]});r=E(p);
['pe_ac','pe_hestia','pe_stab'].forEach(id=>a.strictEqual(r.items.find(i=>i.id===id).met,true,id));a.strictEqual(r.y,8);
// CHF
p=base(['Euvolemic. Cr stable. PO furosemide 40 mg started.'],{__m:[{t:{id:'chf'},src:'problem list'}]});r=E(p);
a.strictEqual(r.items.find(i=>i.id==='chf_po').met,false);a.strictEqual(r.items.find(i=>i.id==='chf_vol').met,true);
p=base(['PO furosemide 40 mg daily','Euvolemic. PO furosemide continues, Cr stable'],{__m:[{t:{id:'chf'},src:'problem list'}]});r=E(p);
a.strictEqual(r.items.find(i=>i.id==='chf_po').met,true);
console.log('ok');
