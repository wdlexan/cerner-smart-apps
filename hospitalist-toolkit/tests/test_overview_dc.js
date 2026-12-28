const assert=require('assert');const {build}=require('../js/overview-dc.js');
const ctx={overview:['Admitted Dec 15 for pneumonia'],status:['SpO2 94% RA'],
 problems:[{text:'Pneumonia',plan:'Continue ceftriaxone; if SpO2 < 90, then escalate O2'},{text:'AKI',plan:'Hold ACEi, recheck creatinine'}],
 abx:[{drug:'Ceftriaxone',route:'IV',day:3,days:5,last:'Dec 19',indication:'pneumonia'}],
 pending:[{test:'Blood cultures',expected:'Dec 20'},{test:'Creatinine repeat',expected:'Dec 20'}],
 watch:[],meds:['Stopped: lisinopril'],followup:['FP in 1 week'],target:'Dec 23'};
const t=build(ctx),L=t.split('\n');
assert.strictEqual(L[0],'Patient Overview & Course');
assert(L.includes('Current Status & Vitals')&&L.includes('Issues/Plan')&&L.includes('Medication Changes'));
assert(L.includes('Discharge & Follow-Up Plan (Target: Dec 23)'));
const i=L.indexOf('Issues/Plan'),j=L.indexOf('Medication Changes'),iss=L.slice(i+1,j);
// each problem: "- Title:" line, details on the next line, plain text
assert(iss.length>=4);
for(let k=0;k<iss.length;k+=2){assert(/^- .+:$/.test(iss[k]),iss[k]);assert(iss[k+1]&&!/^- /.test(iss[k+1]),iss[k+1]);}
assert.strictEqual(iss[0],'- Pneumonia:');
assert(/Ceftriaxone IV day 3 of 5/.test(iss[1])&&/If SpO2 < 90, then escalate/.test(iss[1]));
assert.strictEqual(iss[2],'- AKI:');assert(/Pending: Creatinine repeat/.test(iss[3]));
assert(/Pending tests:\nBlood cultures|Pending: Blood cultures/.test(t));
assert(!/\*/.test(build({problems:[{text:'**CHF**',plan:'**bold** plan'}]})));
assert(!/^\d+\./m.test(L.slice(0,i).join('\n')));
assert(/\(Target: TBD\)/.test(build({})));
assert(/^- \[__\]$/m.test(build({})));
// Gemini summary copies instructions + the textarea verbatim (numbering preserved) and opens Gemini without an opener
const fs=require('fs');const h=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8');
const k=h.indexOf('function hoGemini');const fn=h.slice(k,h.indexOf('function showHandover',k));
let copied='',opened=null;const el={value:t,textContent:''};
new Function('document','navigator','window','fillPrompt','AI_HO',fn+';hoGemini();')({getElementById:()=>el},{clipboard:{writeText:x=>{copied=x;return {then:f=>f()};}}},{open:(...a)=>{opened=a;}},(p,n)=>p+'\n\n'+n,'RULES');
assert.strictEqual(copied,'RULES\n\n'+t);assert(/^- Pneumonia:$/m.test(copied));
assert.deepStrictEqual(opened,['https://gemini.google.com/app','_blank','noopener,noreferrer']);
assert(!h.includes('id="hoCopy"')&&!h.includes('hoCopySummary'));
console.log('overview-dc ok');
