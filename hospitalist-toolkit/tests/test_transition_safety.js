// Transition safety: 24h high-risk med changes -> [Verify/Recheck]; held sick-day meds -> "Held Medications to Reassess:". Run: node tests/test_transition_safety.js
const assert = require("assert"), RW = require("../js/round-workflow.js"), AM = require("../js/acuity-matrix.js");
const now = "2026-12-04";
const base = () => ({ name: "A", labs: [], admission: { raw: "", meds: [], problems: [] }, notes: [], noteDraft: { text: "" }, discharge: { medChanges: [] }, snaps: {} });
// started / held since yesterday's snapshot
let p = base(); p.admission.meds = [{ name: "furosemide", dose: "40 mg", group: "Inpatient", dc: "Continue" }, { name: "ramipril", group: "Inpatient", dc: "Held — restart later" }];
p.snaps["2026-12-03"] = { date: "2026-12-03", meds: ["ramipril"], held: [] };
let g = RW.medChanges24(p, { now }); const ids = g.map((x) => x.id);
assert(ids.includes("diuretic") && ids.includes("raas"), JSON.stringify(g));
assert(RW.verifyLines(p, { now }).some((l) => /^\[Verify\/Recheck\] Recheck BMP\/K\+ post-diuretic change \(furosemide started\)/.test(l)));
// note text: anticoagulant held -> restart timing; "hold if SBP" parameters are ignored; old notes are ignored
p = base(); p.noteDraft.text = "Apixaban held today for procedure.\nRamipril: hold if SBP < 100.\n"; p.notes = [{ date: "2026-12-01", text: "Started insulin glargine" }];
g = RW.medChanges24(p, { now }); assert.deepStrictEqual(g.map((x) => x.id), ["anticoag"]); assert(/restart timing/.test(g[0].prompt));
p.noteDraft.text = "Increased insulin glargine to 18 units. Reduced furosemide to 20 mg daily."; assert.deepStrictEqual(RW.medChanges24(p, { now }).map((x) => x.id).sort(), ["diuretic", "insulin"]);
assert.deepStrictEqual(RW.medChanges24(base(), { now }), []);
// sign-out gets the section
p = base(); p.noteDraft.text = "Restarted apixaban."; assert(/Medication changes, last 24 h:\n- \[Verify\/Recheck\] Recheck CBC\/Cr post-anticoagulant/.test(RW.signout(p, { now })));
assert(!/Medication changes, last 24 h/.test(RW.signout(base(), { now })));
// matrix badge
assert(/⟳ Verify/.test(AM.html([{ id: "1", room: "1", name: "A B", info: { stability: "Stable", verify: 2, verifyTip: "x" } }])) && !/⟳ Verify/.test(AM.html([{ id: "1", room: "1", name: "A B", info: { stability: "Stable" } }])));
// held sick-day meds at discharge
p = base(); p.admission.meds = [{ name: "empagliflozin", group: "Home", dc: "Held — restart later" }, { name: "metformin", group: "Home", dc: "Held — restart later" }, { name: "lisinopril", group: "Home", dc: "Stopped" }];
p.discharge.medChanges = [{ type: "Held — restart later", med: "ibuprofen 400 mg" }];
p.notes = [{ date: "2026-12-02", text: "Held furosemide for AKI." }, { date: "2026-12-03", text: "Held apixaban pre-procedure." }, { date: "2026-12-04", text: "Restarted apixaban." }];
let line = RW.heldReassessLine(p, { now });
assert(/^Held Medications to Reassess: /.test(line) && /empagliflozin \(SGLT2i\)/.test(line) && /furosemide \(diuretic\)/.test(line) && /ibuprofen \(NSAID\)/.test(line), line);
assert(!/metformin|lisinopril|apixaban/.test(line), line);   // not a sick-day class / consciously stopped / restarted
p.admission.meds.push({ name: "furosemide", group: "Inpatient", dc: "Continue" }); assert(!/furosemide/.test(RW.heldReassessLine(p, { now })));   // back on the list
assert.strictEqual(RW.heldReassessLine(base(), { now }), "");
console.log("ok  transition safety");
