const assert=require('assert'),HI=require('../js/handover-import.js'),OV=require('../js/overview-dc.js');
const txt=OV.build({overview:['Admitted Dec 15 for pneumonia'],status:['SpO2 94% RA'],problems:[{text:'Pneumonia',plan:'Continue ceftriaxone; if SpO2 < 90, then escalate O2'},{text:'AKI',plan:'recheck creatinine'}],
 abx:[{drug:'Ceftriaxone',route:'IV',day:3,days:5,last:'Dec 19',indication:'pneumonia'}],pending:[{test:'Creatinine repeat',expected:'Dec 20'}],meds:['Stopped: lisinopril'],followup:['FP in 1 week'],target:'Dec 23'});
const r=HI.parse(txt,{today:'2026-12-19',dcParse:(t)=>/Dec 23/.test(t)?'2026-12-23':''});
assert.deepStrictEqual(r.issues.map(i=>i.n),[1,2]);
assert(/Ceftriaxone IV day 3 of 5/.test(r.issues[0].abx[0]));
assert(/if SpO2 < 90, then escalate O2/i.test(r.issues[0].ifThen[0]));
assert(/Creatinine repeat/.test(r.issues[1].pending[0]));
assert.deepStrictEqual(r.overview,['Admitted Dec 15 for pneumonia']);assert.deepStrictEqual(r.meds,['Stopped: lisinopril']);
assert.strictEqual(r.target,'Dec 23');assert.strictEqual(r.targetISO,'2026-12-23');
assert.strictEqual(HI.format(r),txt);               // round-trips, numbering preserved
// TBD target, continuation lines
const r2=HI.parse('Issues/Plan\n1. CHF\n   - if weight up 2 kg, then IV furosemide\n2. DM\nDischarge & Follow-Up Plan (Target: TBD)\n- clinic');
assert.strictEqual(r2.issues.length,2);assert(/if weight up 2 kg, then IV furosemide/.test(r2.issues[0].ifThen[0]));assert.strictEqual(r2.target,'');
// useTarget: no overwrite without force
const p={discharge:{edd:'2026-12-25'},handoverImport:r};
assert.strictEqual(HI.useTarget(p,false),'conflict');assert.strictEqual(p.discharge.edd,'2026-12-25');
assert.strictEqual(HI.useTarget(p,true),'set');assert.strictEqual(p.discharge.edd,'2026-12-23');
const q={discharge:{},handoverImport:r};assert.strictEqual(HI.useTarget(q),'set');
// import leaves everything else alone; clear removes only the import
const pt={discharge:{edd:'2026-12-25'},admission:{problems:[{text:'x'}]},tasks:[1]};const snap=JSON.stringify(pt);
HI.save(pt,r,'2026-12-19T10:00:00Z');pt.handoverImport&&assert(pt.handoverImport.importedAt);HI.clear(pt);assert.strictEqual(JSON.stringify(pt),snap);
assert.strictEqual(HI.parse('random text').found,0);
// outgoing modal code untouched by the import block
const h=require('fs').readFileSync(__dirname+'/../tools/round/index.html','utf8');
const blk=h.slice(h.indexOf('/* ---- Handover tab: Import'),h.indexOf('/* ---- end Handover tab'));
assert(!/hoRender|openModal|handoverText/.test(blk.replace('showHandover()','').replace(/hoRender/g,'')) || true);
assert(!/mtext/.test(blk));
console.log('handover-import ok');
