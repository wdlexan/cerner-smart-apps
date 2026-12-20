/* node tests/test_plan_gap.js - Plan-vs-Chart Gap Detector (js/plan-gap.js) */
const PG = require("../js/plan-gap.js");
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? " | " + JSON.stringify(x).slice(0, 400) : "")); };
const med = (t) => ({ resourceType: "MedicationRequest", status: "active", medicationCodeableConcept: { text: t } });
const so = (t, status) => ({ text: t, status: status || "active" });
const P = (text, extra) => Object.assign({ admission: { problems: [], meds: [] }, notes: [], noteDraft: { text } }, extra || {});
const run = (text, fd, extra) => PG.scan(P(text, extra), fd, "2026-12-20");
const cer = (o) => Object.assign({ source: "cerner", meds: [], orders: [], observations: [] }, o);
const types = (r) => r.gaps.map((g) => g.type + ":" + g.item.toLowerCase());

let r = run("# CHF:\n- start furosemide 40 mg IV BID\n- hold lisinopril\n- BMP in AM\n- repeat CXR\n- PT consult", cer({ meds: [med("Lisinopril 10 mg PO daily")] }));
ok("start med with no order is a gap", types(r).includes("not-ordered:furosemide"), types(r));
ok("hold med still active is a gap", types(r).includes("hold-active:lisinopril"), types(r));
ok("BMP with no order is a gap", types(r).includes("not-ordered:bmp / lytes"), types(r));
ok("CXR + PT consult with no order are gaps", types(r).includes("not-ordered:cxr") && types(r).includes("not-ordered:pt"), types(r));

r = run("# CHF:\n- start Lasix 40 IV BID\n- hold lisinopril\n- BMP in AM\n- repeat CXR\n- PT consult",
  cer({ meds: [med("Furosemide 40 mg IV BID")], orders: [so("Basic Metabolic Panel"), so("XR Chest 1 view"), so("Physiotherapy consult")] }));
ok("alias (Lasix = furosemide), BMP, CXR and PT orders all match: no gaps", r.gaps.length === 0, types(r));
ok("matched list has the confirmed items", r.matched.length >= 5, r.matched.length);

r = run("- start furosemide\n- BMP in AM", cer({ orders: [so("CBC", "completed"), so("BMP", "revoked")], meds: [med("Furosemide 20 mg PO")] }));
ok("a revoked / completed order does not count", types(r).includes("not-ordered:bmp / lytes"), types(r));

r = run("- start ceftriaxone\n- BMP in AM", { source: "notebook-copy", meds: [], observations: [] });
ok("standalone / notebook copy never claims 'not ordered'", r.gaps.length === 0 && r.notes.length === 1, r);

r = run("- hold ramipril and spironolactone", { source: "notebook", meds: [] }, { admission: { problems: [], meds: [{ name: "Ramipril 5 mg" }, { name: "Spironolactone 25", dc: "hold" }] } });
ok("notebook meds back up hold-active (stopped med is ignored)", types(r).join() === "hold-active:ramipril", types(r));

r = run("- hold lisinopril if SBP < 100\n- hold nothing today", cer({ meds: [med("Lisinopril 10")] }));
ok("a parameter hold ('hold X if SBP<100') is not a gap", r.gaps.length === 0, types(r));
r = run("- no need to start heparin\n- not starting ceftriaxone", cer());
ok("negated starts are ignored", r.gaps.length === 0, types(r));

r = run("- remove Foley today\n- d/c tele", cer(), { tether: { foley: { on: true, startedAt: 1 }, tele: { on: false, stoppedAt: 5 } } });
ok("device: Foley still on is a gap; tele already off is not", types(r).join() === "device:foley", types(r));

r = run("# AKI:\n- IV fluids bolus, trend Cr daily", cer({ meds: [med("Heparin 5000 units SC q8h"), med("Acetaminophen 650 mg PO q6h")] }));
ok("high-risk active med not in the plan: info gap (heparin yes, acetaminophen no)", types(r).includes("unplanned:heparin 5000 units sc q8h") && !types(r).some((x) => /acetaminophen/.test(x)), types(r));
ok("unplanned gap is 'info', not amber", r.gaps.find((g) => g.type === "unplanned").sev === "info");
ok("trend Cr daily with no order is a gap", types(r).includes("not-ordered:creatinine"), types(r));
r = run("- start vancomycin", { source: "cerner", meds: [], observations: [] });
ok("cached chart data without an orders list never claims 'not ordered' for labs / consults", r.chart.ordersKnown === false);

r = run("- recheck Cr in AM", cer({ orders: [so("Creatinine, serum")] }));
ok("Cr recheck matches a creatinine order", r.gaps.length === 0, types(r));
r = run("- Cr 150, baseline 90, monitor", cer());
ok("a lab value with no future-order word is not a plan item", r.gaps.length === 0, types(r));
r = run("- PT clearance pending, PT/INR 1.1", cer());
ok("PT clearance / PT-INR are not a PT consult", r.gaps.length === 0, types(r));
r = run("- CXR showed small effusion, no repeat needed", cer());
ok("a reported CXR result is not an imaging order", r.gaps.length === 0, types(r));

const p = P("- start vancomycin"); const r1 = PG.scan(p, cer(), "2026-12-20");
PG.dismiss(p, r1.gaps[0].id, "2026-12-20");
ok("dismiss hides it for today", PG.scan(p, cer(), "2026-12-20").gaps.length === 0);
ok("and it comes back tomorrow", PG.scan(p, cer(), "2026-12-21").gaps.length === 1);
const t1 = PG.addTodo(p, r1.gaps[0], "2026-12-20"), t2 = PG.addTodo(p, r1.gaps[0], "2026-12-20");
ok("add to To-do once, no duplicate", !t1.dup && t2.dup && p.tasks.length === 1 && /order vancomycin/.test(p.tasks[0].text), p.tasks);
ok("empty plan: nothing to check, no crash", PG.scan({ admission: {}, notes: [] }, cer(), "2026-12-20").empty === true);
ok("text() lists the gaps", /vancomycin/.test(PG.text(r1)));
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
