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
assert(iss.length>=3);iss.forEach((l,k)=>assert(l.startsWith((k+1)+'. '),l));
assert(/Ceftriaxone IV day 3 of 5/.test(iss[0])&&/if SpO2 < 90, then escalate/.test(iss[0]));
assert(/Pending: Creatinine repeat/.test(iss[1]));
assert(/Pending tests: Blood cultures|Pending: Blood cultures/.test(t));
L.forEach((l,k)=>{if(k<i||k>j)if(/^(\d+\.|-)\s/.test(l)&&k>j)assert(l.startsWith('- '),l);});
assert(!/^\d+\./m.test(L.slice(0,i).join('\n')));
assert(/\(Target: TBD\)/.test(build({})));
assert(/^1\. \[__\]$/m.test(build({})));
// Copy summary copies the textarea verbatim -> numbering preserved
const fs=require('fs');const h=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8');
const k=h.indexOf('function hoCopySummary');const fn=h.slice(k,h.indexOf('function showHandover',k));
let copied='';const el={value:t,textContent:''};
new Function('document','navigator',fn+';hoCopySummary();')({getElementById:()=>el},{clipboard:{writeText:x=>{copied=x;return {then:f=>f()};}}});
assert.strictEqual(copied,t);assert(/^1\. /m.test(copied)&&/^2\. /m.test(copied));
console.log('overview-dc ok');
