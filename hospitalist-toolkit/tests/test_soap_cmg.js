const S=require("../js/soap-scaffold.js"),C=require("../js/cmg-proxy.js"),assert=require("assert");
// SOAP
assert.deepStrictEqual(S.split("Severe hypotonic hyponatremia (Na 119)"),{name:"Severe hypotonic hyponatremia",detail:"Na 119"});
const e=S.ensure("# Severe hypotonic hyponatremia (Na 119):\n- fluid restrict\n# AKI:\n  S: better\n  P: ");
assert(/  O: Na 119\n  A: Severe hypotonic hyponatremia \(POA\)\n  P: \n- fluid restrict/.test(e));
assert(/  S: better\n  O: \n  A: AKI \(POA\)\n  P: /.test(e));
assert.strictEqual(S.ensure(e),e,"idempotent");
const p=S.prune(e);assert(!/^\s*[SOAP]:\s*$/m.test(p));assert(/  S: better/.test(p));assert(/  O: Na 119/.test(p));
assert.strictEqual(S.prune("# X:\n  S: \n  O: \n  A: X (POA)\n  P: \n- b"),"# X:\n- b");
assert.strictEqual(S.prune("S: \nO: \n# Y:"),"# Y:");
assert(/A: AKI \(POA\)/.test(S.prune("# AKI:\n  S: x\n  A: AKI (POA)")));
// CMG
global.RW=require("../js/round-workflow.js");
const pt={age:"82",status:"active",admission:{raw:"Pneumonia, confused. No AKI documented. Required BiPAP; transfused pRBC.",problems:[{text:"Severe hypotonic hyponatremia (Na 119)",status:"Active",plan:"fluid restrict"}]},labs:[{name:"Creatinine",value:"180",unit:"umol/L",date:"2026-12-03"}]};
const est=C.estimate(pt);assert.strictEqual(est.ageTier,"80+");assert(est.comorbs.some(c=>c.id==="pna"));assert(!est.comorbs.some(c=>c.id==="aki"));
assert.deepStrictEqual(est.interventions.map(i=>i.id).sort(),["niv","prbc"]);
assert.deepStrictEqual(est.gaps.map(g=>g.id).sort(),["aki","delirium"]);
C.setPoa(pt,"pna",false);assert.strictEqual(C.estimate(pt).comorbs.find(c=>c.id==="pna").poa,false);
assert(/Post-Admit/.test(C.codableList(pt)));
const r=C.roster([pt,{age:50,admission:{raw:"x"}}]);assert(/Total patients: 2/.test(r));assert(!/MRN|Room/i.test(r));
assert.strictEqual(C.level(0),0);assert.strictEqual(C.level(9),4);
assert.strictEqual(C.refresh(pt,"d"),true);assert.strictEqual(C.refresh(pt,"d2"),false);
console.log("soap + cmg tests ok");
