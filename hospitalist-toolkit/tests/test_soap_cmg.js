const S=require("../js/soap-scaffold.js"),C=require("../js/cmg-proxy.js"),assert=require("assert");
// SOAP
assert.deepStrictEqual(S.split("Severe hypotonic hyponatremia (Na 119)"),{name:"Severe hypotonic hyponatremia",detail:"Na 119"});
const e=S.ensure("# Severe hypotonic hyponatremia (Na 119):\n- fluid restrict\n# AKI:\n  S: better\n  P: ");
assert(/  O: Na 119\n  A: \n  P: \n- fluid restrict/.test(e),"new SOAP block: A: is blank");
assert(/  S: better\n  O: \n  A: \n  P: /.test(e)&&!/\(POA\)/.test(e),"A: not pre-filled with the problem");
assert.strictEqual(S.ensure(e),e,"idempotent");
const p=S.prune(e);assert(!/^\s*[SOAP]:\s*$/m.test(p));assert(/  S: better/.test(p));assert(/  O: Na 119/.test(p));
assert.strictEqual(S.prune("# X:\n  S: \n  O: \n  A: X (POA)\n  P: \n- b"),"# X:\n- b");
assert.strictEqual(S.prune("S: \nO: \n# Y:"),"# Y:");
assert(/A: AKI \(POA\)/.test(S.prune("# AKI:\n  S: x\n  A: AKI (POA)")),"an existing A: line is kept");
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

// POA Type 1 auto-tag + stewardship prompt pruning
{
  const assert2 = require("assert"), S2 = require("../js/soap-scaffold.js"), T2 = require("../js/diagnosis-templates.js");
  assert2.strictEqual(S2.tagPoa("Hyponatremia (Na 119)"), "Hyponatremia (Na 119) [POA - Type 1]");
  assert2.strictEqual(S2.tagPoa(S2.tagPoa("AKI")), "AKI [POA - Type 1]");
  assert2.strictEqual(S2.tagPoa("Chronic anemia"), "Chronic anemia [POA - Type 1]");
  assert2.strictEqual(S2.tagPoa("Hospital-acquired pneumonia"), "Hospital-acquired pneumonia");
  assert2.strictEqual(S2.tagPoa("Disposition planning"), "Disposition planning");
  assert2.strictEqual(S2.lines("AKI (Cr 190)"), "  S: \n  O: Cr 190\n  A: \n  P: ");   // A: blank, O: keeps the parenthetical detail, no Markdown symbols
  assert2.strictEqual(S2.lines("AKI", { poa: false }), S2.lines("AKI"));
  assert2.deepStrictEqual(S2.split("AKI [POA - Type 1]"), { name: "AKI", detail: "", poa1: true });
  assert2.strictEqual(S2.prune("# AKI [POA - Type 1]:\n  S: \n  O: \n  A: AKI (POA) [POA - Type 1]\n  P: "), "# AKI [POA - Type 1]:");   // untouched default A with the tag still prunes
  // every stewardship prompt line in the stock templates is pruned when untouched, kept when ticked or filled in
  ["delirium", "falls", "cap", "uti", "cellulitis", "fn", "chf", "aki"].forEach((id) => {
    const body = T2.getAllTemplates().find((t) => t.id === id).body, pr = body.split("\n").filter((l) => /^- \[ \]/.test(l));
    assert2(pr.length >= 1, id + " has prompt lines");
    const out = S2.prune("# X:\n  S: x\n" + body); pr.forEach((l) => assert2(!out.includes(l), id + " pruned: " + l));
    assert2(S2.prune("- [x] Orthostatic vitals").includes("[x] Orthostatic vitals"));
  });
  assert2.strictEqual(S2.prune("- Antibiotics: ceftriaxone day 2/5 [Stop Date: ___ | Day _/_]"), "- Antibiotics: ceftriaxone day 2/5");
  assert2(S2.prune("- Antibiotics: ceftriaxone day 2/5 [Stop Date: Dec 9 | Day 2/5]").includes("Dec 9"));
  // PPI flag
  const cap = T2.getAllTemplates().find((t) => t.id === "cap"), pop = (ctx) => T2.populateTemplate(cap.body, Object.assign({ templateId: "cap" }, ctx));
  assert2(/⚠ PPI listed \(pantoprazole\) without GI bleed/.test(pop({ admissionText: "Meds: pantoprazole 40 mg daily, ramipril" })));
  assert2(!/PPI/.test(pop({ admissionText: "Meds: pantoprazole 40 mg daily. Hx peptic ulcer disease" })) && !/PPI/.test(pop({ admissionText: "Meds: ramipril 5 mg daily" })));
  assert2(/PPI check:/.test(pop({})));
  console.log("ok  POA Type 1 + stewardship prompts");
}
// ---- A: stays blank on new SOAP blocks; text the clinician already typed in A: is never touched ----
{
  const A2 = require("assert"), Sx = require("../js/soap-scaffold.js");
  const blk = Sx.ensure("# Hyponatremia (Na 119) [POA - Type 1]:\n- fluid restrict");
  A2.strictEqual(blk, "# Hyponatremia (Na 119) [POA - Type 1]:\n  S: \n  O: Na 119\n  A: \n  P: \n- fluid restrict", "new block: S/O/P as before, A: blank, plain text only");
  A2.ok(!/[*_`>|]/.test(blk.replace(/\[POA - Type 1\]/, "")), "no Markdown symbols");
  A2.strictEqual(Sx.ensure(blk), blk, "idempotent: a blank A: is not re-filled on the next pass");
  A2.strictEqual(Sx.ensure(Sx.prune(blk)), blk, "prune then ensure (save / copy / refresh cycle) still gives a blank A:");
  const mine = "# AKI [POA - Type 1]:\n  S: \n  O: \n  A: Prerenal, improving with fluids\n  P: ";   // typed by the clinician
  A2.strictEqual(Sx.ensure(mine), mine, "ensure keeps typed A:");
  A2.ok(/  A: Prerenal, improving with fluids/.test(Sx.prune(mine)) && !/^\s*S: *$/m.test(Sx.prune(mine)), "prune keeps typed A:, drops the empty lines");
  const mine2 = "# AKI:\n  S: x\n  A: AKI (POA); my own words\n  P: ";   // typed text that starts like the old default
  A2.ok(Sx.prune(mine2).includes("A: AKI (POA); my own words") && Sx.ensure(mine2).includes("A: AKI (POA); my own words"));
  A2.strictEqual(Sx.ensure("# X:\n  A: only mine"), "# X:\n  S: \n  O: \n  A: only mine\n  P: ", "missing lines are added around a typed A:");
  A2.strictEqual(Sx.lines("Heart failure (EF 25%)"), "  S: \n  O: EF 25%\n  A: \n  P: ");
  A2.strictEqual(Sx.prune(blk), "# Hyponatremia (Na 119) [POA - Type 1]:\n  O: Na 119\n- fluid restrict", "blank A: is pruned like any empty line");
  console.log("ok  A: stays blank, typed A: kept");
}
