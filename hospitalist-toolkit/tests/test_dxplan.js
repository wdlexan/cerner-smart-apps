// Node test for js/dx-plan.js and data/guidelines.json. Run from hospitalist-toolkit/: node tests/test_dxplan.js
const assert = require("assert"), fs = require("fs"), path = require("path");
const DP = require("../js/dx-plan.js");
const G = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/guidelines.json"), "utf8"));
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

ok(G.length === 12, "12 guidelines");
G.forEach((g) => {
  ["id", "name", "aliases", "source", "last_reviewed", "severity_branches", "renal_notes", "workup", "monitoring", "discharge_criteria"].forEach((k) => ok(g[k] && g[k].length, g.id + " has " + k));
  g.severity_branches.forEach((b) => ok(["label", "first_line", "allergy_alternatives", "duration"].every((k) => b[k]), g.id + " branch fields"));
  const t = DP.planText(g, { allergy: DP.allergyCheck({ chart: ["Penicillin"], notebook: [] }), renal: DP.renal({ observations: [], notebook: { labs: [{ name: "eGFR", value: "30" }] } }) });
  ok(!/\*|\(|\)|Treat:/.test(t), g.id + " plan is plain text");
  ok(t.includes(DP.BADGE) && t.includes("Renal dosing:"), g.id + " plan has badge and renal note");
});

const ids = (q) => DP.search(G, q).map((g) => g.id);
ok(ids("CAP")[0] === "cap" && ids("copd")[0] === "aecopd" && ids("uti")[0] === "cuti" && ids("vte")[0] === "vte" && ids("AFib")[0] === "afrvr", "exact alias ranks first");
DP.CHIPS.forEach((c) => ok(ids(c).length, "chip " + c));
ok(ids("ceftriaxone").includes("cap") && ids("pneumonia vancomycin").includes("hap"), "drug and multi-word search");
ok(ids("zzzz").length === 0 && ids("").length === 12, "none / all");

const m = (t) => DP.match(G, [{ text: t, source: "notebook" }]).map((x) => x.id).join(",");
["no pulmonary embolus", "no pneumonia on CXR", "negative for DVT", "PE ruled out", "Ruled out PE", "without pneumonia", "resolved AKI", "AKI resolved", "no evidence of cellulitis",
  "DVT prophylaxis", "Chest pain, no PE", "no fever, cough or pneumonia", "history of DVT", "delirium precautions", "cap refill normal", "rule out UTI", "COPD without exacerbation", "r/o PE"]
  .forEach((t) => ok(m(t) === "", "no match: " + t + " -> " + m(t)));
ok(m("CAP") === "cap" && m("cap") === "cap" && m("Hospital-acquired pneumonia") === "hap" && m("Community acquired pneumonia") === "cap", "pneumonia kinds");
ok(m("AKI resolved, CAP") === "cap" && m("No PE but has DVT") === "vte", "negation stops at the clause");
ok(m("Acute PE") === "vte" && m("AECOPD") === "aecopd" && m("Afib with RVR") === "afrvr" && m("Upper GI bleed") === "ugib" && m("Hyponatremia") === "hyponatremia", "matches");

const cond = (text, st, v) => ({ resourceType: "Condition", code: { text }, clinicalStatus: { coding: [{ code: st }] }, verificationStatus: { coding: [{ code: v || "confirmed" }] } });
ok(DP.conditionsToProblems([cond("CAP", "active"), cond("AKI", "resolved"), cond("PE", "active", "refuted")]).map((p) => p.text).join() === "CAP", "only active conditions");

const al = (text, st) => ({ resourceType: "AllergyIntolerance", code: { text }, clinicalStatus: st ? { coding: [{ code: st }] } : undefined });
ok(DP.allergyCheck({ chart: DP.fhirAllergies([al("Amoxicillin")]), notebook: [] }).level === "warn", "amoxicillin warns");
ok(DP.allergyCheck({ chart: DP.fhirAllergies([al("Cefazolin"), al("Penicillin", "inactive")]), notebook: [] }).hits.join() === "Cefazolin", "cephalosporin warns, inactive ignored");
ok(DP.allergyCheck({ chart: [], notebook: ["NKDA"] }).level === "ok" && DP.allergyCheck({ chart: null, notebook: [] }).level === "unknown", "NKDA vs unknown");
ok(DP.notebookAllergies({ admission: { raw: "Allergies: penicillin (rash)\nMeds:\nx" } }).join() === "penicillin (rash)", "note fallback");

const ob = (name, value, when, unit) => ({ resourceType: "Observation", code: { text: name }, valueQuantity: { value, unit }, effectiveDateTime: when });
ok(DP.renal({ observations: [ob("eGFR", 80, "2026-12-01"), ob("eGFR", 42, "2026-12-03")] }).level === "warn", "latest eGFR wins");
ok(DP.renal({ observations: [ob("eGFR", 42, "2026-12-01"), ob("eGFR", 70, "2026-12-03")] }).level === "ok", "recovered");
ok(DP.renal({ observations: [ob("Creatinine", 220, "2026-12-03", "umol/L")], who: { age: 75, sex: "male" } }).value < 50, "calculated from creatinine");
ok(DP.renal({ observations: [], notebook: { admission: { raw: "eGFR 28" } } }).value === 28 && DP.renal({ observations: [] }).level === "unknown", "fallback / unknown");

ok(DP.samePatient({ id: "a", mrn: "1234567" }, "99", { identifier: [{ value: "1234567" }] }) && !DP.samePatient({ id: "a", mrn: "1234567" }, "99", { identifier: [{ value: "7654321" }] }), "patient guard");

const q = DP.oePrompt({ term: "pneumonia for John Smith MRN 1234567 DOB 1950-02-03 admitted Dec 5 2026", meta: { name: "John Smith", mrn: "1234567", dob: "1950-02-03" }, age: 76, eGFR: 33, betaLactam: true });
ok(!/John|Smith|1234567|1950|Dec 5|2026|REDACTED|\*/.test(q), "no identifiers: " + q);
ok(/in their 70s/.test(q) && /eGFR about 35/.test(q) && /beta-lactam/.test(q), "coarse context kept");

const store = {}; global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
ok(!DP.isOn() && !DP.active(), "default off");
DP.setOn(true); ok(DP.active(), "on");
store.tk_assistant_level = "1"; ok(!DP.active(), "Assistant Off overrides");
store.tk_assistant_level = "3"; delete store.tk_assist_features; DP.setOn(false); ok(!DP.active(), "Full can switch it off"); 
delete global.localStorage;
/* checkbox sync: CAP + AKI + penicillin allergy + eGFR 38 */
G.forEach((g) => {
  ok(g.workup_immediate.length && g.follow_up_tests.length, g.id + " test lists");
  g.severity_branches.forEach((b) => ok(b.first_line_options.length && (!("allergy_safe_options" in b) || b.allergy_safe_options.length), g.id + " option lists, none empty"));
  ok(!/\*|Treat:/.test(JSON.stringify(g)), g.id + " data is plain text");
});
const cap = G.find((g) => g.id === "cap"), aki = G.find((g) => g.id === "aki"), CXR = "Repeat CXR in 6 weeks to confirm resolution";
const pt = { pending: [{ test: "blood cultures X2", status: "Pending" }], tasks: [{ text: "call family", done: false }] };
const op = (kind, item, on, g) => DP.setItem(pt, { g: g || cap, kind, item, on, betaLactam: true, eGFR: 38 }, "2026-12-26");
ok(cap.follow_up_tests.includes(CXR) && cap.severity_branches[0].allergy_safe_options.some((x) => /^Levofloxacin/.test(x)), "CAP options");
ok(op("test", CXR, true) === "added" && op("test", CXR, true) === "" && pt.pending.filter((x) => x.test === CXR).length === 1, "added once");
ok(pt.pending[1].source === "dx-plan" && pt.pending[1].guidelineId === "cap" && DP.itemState(pt, cap, "test", CXR) === "own", "tagged");
ok(DP.itemState(pt, cap, "test", "Blood cultures x2") === "listed" && op("test", "Blood cultures x2", true) === "" && op("test", "Blood cultures x2", false) === "" && pt.pending.length === 2, "typed by hand: pre-checked, kept");
ok(op("test", CXR, false) === "removed" && pt.pending.length === 1, "removed cleanly");
op("test", "CBC", true); ok(DP.itemState(pt, aki, "test", "CBC") === "listed" && op("test", "CBC", false, aki) === "", "another card cannot remove it");
pt.pending[1].result = "WBC 14"; ok(op("test", "CBC", false) === "" && pt.pending.length === 2, "a resulted test is kept");
const levo = cap.severity_branches[0].allergy_safe_options[0];
ok(op("therapy", levo, true) === "added" && pt.tasks[1].text === "CAP plan: " + levo + "; eGFR 38, confirm renal dose" && op("therapy", levo, true) === "", "therapy to-do: " + pt.tasks[1].text);
const cef = cap.severity_branches[0].first_line_options[0]; op("therapy", cef, true);
ok(/beta-lactam allergy recorded/.test(pt.tasks[2].text), "beta-lactam flagged");
ok(op("therapy", levo, false) === "removed" && pt.tasks.map((t) => t.text)[0] === "call family" && pt.tasks.length === 2, "only its own to-do removed");
pt.tasks[1].text += " edited"; ok(op("therapy", cef, false) === "" && pt.tasks.length === 2, "edited entry is left alone");

/* rows still appear from an older file without the structured lists */
G.forEach((g) => {
  const old = Object.assign({}, g); delete old.workup_immediate; delete old.follow_up_tests;
  ok(DP.options(old, "workup_immediate").length, g.id + " falls back to workup");
  g.severity_branches.forEach((b) => { const o = { first_line: b.first_line, allergy_alternatives: b.allergy_alternatives }; ok(DP.options(o, "first_line_options").length, g.id + " falls back to first_line"); });
});
const bare = (g) => ({ allergy_alternatives: g.severity_branches[0].allergy_alternatives }), byId = (i) => G.find((g) => g.id === i);
ok(DP.options(bare(byId("cap")), "allergy_safe_options").length && !DP.options(bare(byId("aki")), "allergy_safe_options").length && !DP.options(bare(byId("adhf")), "allergy_safe_options").length, "fallback only for beta-lactam alternatives");
ok(!/\*|Treat:/.test(JSON.stringify(G)), "plain text");

console.log("test_dxplan: " + n + " checks passed");
