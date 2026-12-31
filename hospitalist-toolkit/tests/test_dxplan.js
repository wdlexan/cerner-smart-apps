// Node test for js/dx-plan.js and data/guidelines.json. Run from hospitalist-toolkit/: node tests/test_dxplan.js
const assert = require("assert"), fs = require("fs"), path = require("path");
const DP = require("../js/dx-plan.js");
const G = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/guidelines.json"), "utf8"));
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

ok(G.length === 88, "88 guidelines");
G.forEach((g) => {
  (g.sections ? ["id", "name", "aliases", "source", "last_reviewed", "renal_notes", "sections"] : ["id", "name", "aliases", "source", "last_reviewed", "severity_branches", "renal_notes", "workup", "monitoring", "discharge_criteria"]).forEach((k) => ok(g[k] && g[k].length, g.id + " has " + k));
  (g.severity_branches || []).forEach((b) => ok(["label", "first_line", "allergy_alternatives", "duration"].every((k) => b[k]), g.id + " branch fields"));
  const t = DP.planText(g, { allergy: DP.allergyCheck({ chart: ["Penicillin"], notebook: [] }), renal: DP.renal({ observations: [], notebook: { labs: [{ name: "eGFR", value: "30" }] } }) });
  ok(!/\*|\(|\)|Treat:/.test(t), g.id + " plan is plain text");
  ok(t.includes(DP.BADGE) && t.includes("Renal dosing:"), g.id + " plan has badge and renal note");
});

const ids = (q) => DP.search(G, q).map((g) => g.id);
ok(ids("CAP")[0] === "cap" && ids("copd")[0] === "aecopd" && ids("uti")[0] === "cuti" && ids("vte")[0] === "vte" && ids("AFib")[0] === "afrvr", "exact alias ranks first");
DP.CHIPS.forEach((c) => ok(ids(c).length, "chip " + c));
ok(ids("ceftriaxone").length === 0 && ids("community pneumonia")[0] === "cap" && ids("cirrhosis")[0] === "cirrhosis", "title / alias search only");
ok(ids("zzzz").length === 0 && ids("").length === 88, "none / all");

const m = (t) => DP.match(G, [{ text: t, source: "notebook" }]).map((x) => x.id).join(",");
["no pulmonary embolus", "no pneumonia on CXR", "negative for DVT", "PE ruled out", "Ruled out PE", "without pneumonia", "resolved AKI", "AKI resolved", "no evidence of cellulitis",
  "DVT prophylaxis", "Chest pain, no PE", "no fever, cough or pneumonia", "history of DVT", "delirium precautions", "cap refill normal", "rule out UTI", "COPD without exacerbation", "r/o PE"]
  .forEach((t) => ok(m(t) === "", "no match: " + t + " -> " + m(t)));
ok(m("CAP") === "cap" && m("cap") === "cap" && m("Hospital-acquired pneumonia") === "hap" && m("Community acquired pneumonia") === "cap", "pneumonia kinds");
ok(m("AKI resolved, CAP") === "cap" && m("No PE but has DVT") === "vte,dvt", "negation stops at the clause");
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
ok(DP.isOn() && DP.active(), "default on");
DP.setOn(true); ok(DP.active(), "on");
store.tk_assistant_level = "1"; ok(!DP.active(), "Assistant Off overrides");
store.tk_assistant_level = "3"; delete store.tk_assist_features; DP.setOn(false); ok(!DP.active(), "Full can switch it off"); 
delete global.localStorage;
ok(m("Decompensated cirrhosis") === "cirrhosis,cirrhosis-ascites" && m("SBP < 90") === "" && m("SBP 82") === "" && m("Malignant ascites") === "peritoneal-carcinomatosis" && m("he fell") === "" && m("48 hrs of fever") === "" && m("HE grade 2") === "cirrhosis,hepatic-encephalopathy", "cirrhosis matching");
ok(DP.mentions(G, "octreotide").map((g) => g.id).join() === "ugib,cirrhosis,peritoneal-carcinomatosis" && !DP.mentions(G, "cirrhosis").some((g) => g.id === "cirrhosis"), "mentions");
/* checkbox sync: CAP + AKI + penicillin allergy + eGFR 38 */
G.forEach((g) => {
  ok(!/\*|Treat:/.test(JSON.stringify(g)), g.id + " data is plain text");
  if (g.sections) return ok(g.sections.length === ({ cirrhosis: 6, "hfref-gdmt": 8 }[g.id] || 4) && g.sections.every((s) => s.title && s.items.length && (s.tests || []).every((t) => s.items.includes(t))), g.id + " sections");
  ok(g.workup_immediate.length && g.follow_up_tests.length, g.id + " test lists");
  g.severity_branches.forEach((b) => ok(b.first_line_options.length && (!("allergy_safe_options" in b) || b.allergy_safe_options.length), g.id + " option lists, none empty"));
  ok(!/\*|Treat:/.test(JSON.stringify(g)), g.id + " data is plain text");
});
/* order labels as the app sees them: the "|| Why:" rationale is split off when the data is loaded */
const label = (x) => x.split(" || Why: ")[0];
const asLoaded = (g) => { const c = JSON.parse(JSON.stringify(g)); ["workup_immediate", "follow_up_tests", "monitoring"].forEach((k) => { if (c[k]) c[k] = c[k].map(label); }); (c.severity_branches || []).forEach((b) => ["first_line_options", "allergy_safe_options"].forEach((k) => { if (b[k]) b[k] = b[k].map(label); })); return c; };
const cap = asLoaded(G.find((g) => g.id === "cap")), aki = asLoaded(G.find((g) => g.id === "aki")), CXR = "Repeat CXR in 6 weeks to confirm resolution", TODAY = "2026-12-26";
const levo = cap.severity_branches[0].allergy_safe_options[0], cef = cap.severity_branches[0].first_line_options[0];
const mk = (admitDate, notes, problems) => ({ admitDate, notes: notes || [], pending: [], tasks: [], admission: { problems: problems || [{ text: "Community-acquired pneumonia", status: "Active", plan: "Admit to medicine" }] }, noteDraft: { date: "", text: "", course: "" } });
const tick = (p, kind, item, on, g) => DP.setItem(p, { g: ((x) => ({ id: x.id, aliases: x.aliases }))(g || cap), kind, item, on, betaLactam: true, eGFR: 38 }, TODAY);
const plain = (p) => !/\*|Treat:/.test(JSON.stringify(p));
ok(DP.routeLabel(mk(TODAY), TODAY) === "Routing to: Problem List Plan (Day 1)", "day 1 pill");
ok(DP.route(mk("2026-12-24"), TODAY).day1 && /hospital day 3/.test(DP.routeLabel(mk("2026-12-24"), TODAY)), "no earlier note counts as day 1");
ok(DP.routeLabel(mk("2026-12-24", [{ date: "2026-12-25", text: "x" }]), TODAY) === "Routing to: Daily Note (Day 3)", "day 3 pill");

/* Day 1 */
let p = mk(TODAY);
ok(tick(p, "therapy", levo, true) === "added" && tick(p, "test", CXR, true) === "added", "day 1 ticks");
ok(p.admission.problems.length === 1 && p.admission.problems[0].plan === "Admit to medicine; " + levo + ", eGFR 38, confirm renal dose; " + CXR, "under CAP: " + p.admission.problems[0].plan);
ok(p.pending.length === 1 && p.pending[0].target === "problem-list" && p.dxPlan.every((r) => r.source === "dx-plan" && r.guidelineId === "cap" && r.target === "problem-list") && !p.noteDraft.text && !p.tasks.length, "tagged, note untouched");
ok(tick(p, "test", CXR, true) === "" && tick(p, "therapy", levo, true) === "" && p.pending.length === 1 && DP.itemState(p, cap, "therapy", levo) === "own" && plain(p), "no duplicates");
p.admission.problems[0].plan += "; typed by hand";
ok(tick(p, "therapy", levo, false) === "removed" && tick(p, "test", CXR, false) === "removed" && p.admission.problems[0].plan === "Admit to medicine; typed by hand" && !p.pending.length && !p.dxPlan.length, "removed cleanly: " + p.admission.problems[0].plan);

/* Day 1, no matching problem: a General plan entry, removed again with its last tick */
p = mk(TODAY, [], []); tick(p, "therapy", cef, true);
ok(p.admission.problems[0].text === "General plan" && /^CAP: Ceftriaxone .*beta-lactam allergy recorded/.test(p.admission.problems[0].plan), "general plan");
tick(p, "therapy", cef, false); ok(!p.admission.problems.length, "general plan removed");

/* Day 2+ */
p = mk("2026-12-24", [{ date: "2026-12-25", text: "# CAP: improving" }]);
p.noteDraft = { date: TODAY, text: "Seen on rounds.\n# CAP:\n- sats better\n\n# HTN:\n- hold", course: "" };
const before = p.noteDraft.text;
ok(tick(p, "therapy", levo, true) === "added" && tick(p, "test", CXR, true) === "added", "day 3 ticks");
ok(p.admission.problems[0].plan === "Admit to medicine", "admission plan untouched");
ok(p.noteDraft.text === "Seen on rounds.\n# CAP:\n- sats better\n- " + levo + ", eGFR 38, confirm renal dose\n- " + CXR + "\n\n# HTN:\n- hold", "under the CAP heading: " + p.noteDraft.text);
ok(p.pending.length === 1 && p.pending[0].target === "daily-note" && plain(p), "also in tests to review");
tick(p, "therapy", levo, false); tick(p, "test", CXR, false);
ok(p.noteDraft.text === before && !p.pending.length, "removed cleanly: " + JSON.stringify(p.noteDraft.text));
p.noteDraft.text = ""; tick(p, "test", "CBC and differential", true);
ok(p.noteDraft.text === "# Community-acquired pneumonia:\n- CBC and differential", "new heading"); tick(p, "test", "CBC and differential", false); ok(p.noteDraft.text === "", "heading removed with it");
p.pending = [{ test: "CXR", status: "Pending" }]; ok(DP.itemState(p, cap, "test", "CXR") === "listed" && tick(p, "test", "CXR", true) === "" && tick(p, "test", "CXR", false) === "" && p.pending.length === 1, "typed by hand: locked");
tick(p, "test", CXR, true); p.pending[1].result = "clear"; ok(tick(p, "test", CXR, false) === "" && p.noteDraft.text.includes(CXR), "a resulted test is kept");
tick(p, "therapy", levo, true); p.noteDraft.text = p.noteDraft.text.replace("confirm renal dose", "dose checked"); ok(DP.itemState(p, cap, "therapy", levo) === "listed" && tick(p, "therapy", levo, false) === "", "edited line is left alone");
p.noteDraft.editId = "n1"; ok(tick(p, "test", "Sputum culture", true) === "blocked", "not written into a saved note being edited");

/* ticked drugs reach the Medication list */
p = mk(TODAY); p.admission.meds = [{ name: "Ramipril", dose: "10 mg", group: "Home" }, { name: "Levofloxacin", dose: "750 mg", group: "Home" }];
tick(p, "therapy", levo, true);
const med = p.admission.meds[2];
ok(med && med.name === "Levofloxacin" && med.dose === "750 mg" && med.route === "PO or IV" && med.freq === "daily for 5 days, confirm renal dose" && med.group === "Inpatient", "med entry " + JSON.stringify(med));
ok(med.listType === "inpatient" && med.source === "dx-plan" && med.guidelineId === "cap" && med.isNew === true && med.prn === false && p.admission.problems[0].plan.includes("Levofloxacin"), "tagged, plan still written");
tick(p, "therapy", levo, false); ok(p.admission.meds.length === 2, "only its own med removed");
p.admission.meds.push({ name: "levofloxacin (Levaquin)", dose: "750mg", group: "Inpatient" }); tick(p, "therapy", levo, true); tick(p, "therapy", levo, false);
ok(p.admission.meds.length === 3, "same drug and dose typed by hand: not duplicated, not removed");
p = mk(TODAY); tick(p, "therapy", levo, true); p.admission.meds[0].edited = true; tick(p, "therapy", levo, false); ok(p.admission.meds.length === 1, "an edited med is kept");
G.forEach((g) => (g.severity_branches || []).forEach((b) => b.first_line_options.concat(b.allergy_safe_options || []).forEach((x) => { const d = DP.parseDrug(x); if (d) ok(d.name && d.dose && !/\d|\bif\b/.test(d.name), "drug name from " + x); })));
["BiPAP if pH under 7.35 with pCO2 over 45", "Isotonic fluid 500 mL IV bolus if hypovolemic, then reassess", "Transfuse if Hb under 70, or under 80 with cardiac disease"].forEach((x) => ok(!DP.parseDrug(x), "not a drug: " + x));

/* rows still appear from an older file without the structured lists */
G.filter((g) => !g.sections).forEach((g) => {
  const old = Object.assign({}, g); delete old.workup_immediate; delete old.follow_up_tests;
  ok(DP.options(old, "workup_immediate").length, g.id + " falls back to workup");
  g.severity_branches.forEach((b) => { const o = { first_line: b.first_line, allergy_alternatives: b.allergy_alternatives }; ok(DP.options(o, "first_line_options").length, g.id + " falls back to first_line"); });
});
const bare = (g) => ({ allergy_alternatives: g.severity_branches[0].allergy_alternatives }), byId = (i) => G.find((g) => g.id === i);
ok(DP.options(bare(byId("cap")), "allergy_safe_options").length && !DP.options(bare(byId("aki")), "allergy_safe_options").length && !DP.options(bare(byId("adhf")), "allergy_safe_options").length, "fallback only for beta-lactam alternatives");
ok(!/\*|Treat:/.test(JSON.stringify(G)), "plain text");

/* monitoring ticks: Day 1 -> problem plan, Day 2+ -> daily note; plain text, no label, no medication */
{ const item = cap.monitoring[0], line = DP.clean(item).replace(/\s*;\s*/g, ", ");
  p = mk(TODAY); tick(p, "monitor", item, true); tick(p, "monitor", item, true);
  ok(p.admission.problems[0].plan === "Admit to medicine; " + line && !(p.admission.meds || []).length && !p.noteDraft.text && !(p.pending || []).length, "day 1 plan " + p.admission.problems[0].plan);
  ok(DP.itemState(p, cap, "monitor", item) === "own", "stays ticked"); tick(p, "monitor", item, false); ok(p.admission.problems[0].plan === "Admit to medicine", "day 1 removed");
  p = mk("2000-01-01"); p.notes = [{ date: "2000-01-01", text: "x" }]; p.noteDraft.text = ""; tick(p, "monitor", item, true);
  ok(p.noteDraft.text === "# Community-acquired pneumonia:\n- " + line, "daily note " + p.noteDraft.text); tick(p, "monitor", item, false); ok(p.noteDraft.text === "", "daily removed");
  p = mk(TODAY); p.admission.problems = []; tick(p, "monitor", item, true); ok(p.admission.problems[0].plan === line, "no label without a matching problem"); }

/* problem plan: one line per section heading */
{ const put = (p, kind, item, on) => DP.setItem(p, { g: { id: cap.id, aliases: cap.aliases }, kind, item, section: DP.sectionOf(cap, item, kind), on }, TODAY);
  const lab = cap.workup_immediate[0], lab2 = cap.workup_immediate[1], mon = cap.monitoring[0], one = (x) => DP.clean(x).replace(/\s*;\s*/g, ", ");
  ok(DP.sectionOf(cap, lab, "test") === "Workup" && DP.sectionOf(cap, CXR, "test") === "Follow-up" && DP.sectionOf(cap, levo, "therapy") === "Therapy" && DP.sectionOf(cap, mon, "monitor") === "Monitoring", "built-in headings");
  ok(DP.sectionOf({ doc: { sections: [{ title: "Consults:", items: ["ID consult"], safe: [] }] } }, "ID consult", "therapy") === "Consults", "own heading");
  p = mk(TODAY); put(p, "test", lab, true); put(p, "therapy", levo, true); put(p, "test", lab2, true); put(p, "monitor", mon, true);
  const want = "Admit to medicine\nWorkup: " + one(lab) + "; " + one(lab2) + "\nTherapy: " + levo + "\nMonitoring: " + one(mon);
  ok(p.admission.problems[0].plan === want && plain(p), "sectioned plan: " + p.admission.problems[0].plan);
  ok([lab, lab2].every((x) => DP.itemState(p, cap, "test", x) === "own") && DP.itemState(p, cap, "therapy", levo) === "own", "stays ticked");
  put(p, "test", lab, false); ok(p.admission.problems[0].plan.includes("\nWorkup: " + one(lab2) + "\n"), "first item of a line removed");
  put(p, "test", lab2, false); put(p, "therapy", levo, false); put(p, "monitor", mon, false);
  ok(p.admission.problems[0].plan === "Admit to medicine", "empty headings removed: " + p.admission.problems[0].plan);
  p = mk(TODAY, [], []); put(p, "therapy", cef, true); ok(/^Therapy: CAP: Ceftriaxone/.test(p.admission.problems[0].plan) && DP.itemState(p, cap, "therapy", cef) === "own", "general plan heading");
  put(p, "therapy", cef, false); ok(!p.admission.problems.length, "general plan removed");
  p = mk(TODAY, [], [{ text: "CAP", status: "Active", plan: "Workup: " + one(lab) + " \u2014 Why: source; typed" }]);
  p.admission.problems[0].plan = "Monitoring: " + one(mon) + " \u2014 Why: source"; ok(DP.itemState(p, cap, "monitor", mon) === "listed", "pasted why suffix still recognised");
  p.admission.problems[0].plan = "Workup: " + one(lab) + " \u2014 Why: source; typed";
  put(p, "test", lab2, true); ok(p.admission.problems[0].plan === "Workup: " + one(lab) + " \u2014 Why: source; typed; " + one(lab2), "joins a pasted heading, why kept");
  tick(p, "monitor", mon, true); ok(p.admission.problems[0].plan.endsWith("\n" + one(mon)), "no heading: own line, not under Workup");
  tick(p, "monitor", mon, false); put(p, "test", lab2, false); ok(p.admission.problems[0].plan === "Workup: " + one(lab) + " \u2014 Why: source; typed", "removed cleanly"); }

console.log("test_dxplan: " + n + " checks passed");

/* clinician-provided plans: symptom keywords search but never auto-match; a why never reaches a note; ranged doses and slash routes reach the Meds list */
{ const CU = require("../js/dx-plan-custom.js"), M = CU.merge(G);
  ["chest pain", "sepsis", "ACS", "HCM", "AI", "RUQ pain", "malignancy"].forEach((t) => ok(!/pericarditis|febrile-neutropenia|sickle-cell|hypercalcemia|adrenal|cholecystitis/.test(m(t)), "symptom keyword does not auto-match: " + t));
  ok(DP.search(G, "chest pain").some((g) => g.id === "pericarditis") && m("Acute cholecystitis") === "cholecystitis", "keyword search and title match");
  const g = M.find((x) => x.id === "diverticulitis"), item = g.doc.sections[1].items.find((x) => /^Clear liquid/.test(x)), q = { admitDate: TODAY, notes: [], pending: [], tasks: [], admission: { problems: [{ text: "Acute diverticulitis", status: "Active", plan: "" }] } };
  ok(item && !/why/i.test(item) && /Bowel rest/.test(CU.rationale(g.id, item)), "why is split from the order");
  DP.setItem(q, { g, kind: "therapy", item, section: g.doc.sections[1].title, on: true }, TODAY);
  ok(/NPO if perforation or ileus/.test(q.admission.problems[0].plan) && !/Why|Bowel rest without/.test(q.admission.problems[0].plan), "bracketed caveat kept, why left out: " + q.admission.problems[0].plan);
  const d = DP.parseDrug("Ceftriaxone 1-2 g IV q24h"), r = DP.parseDrug("Metronidazole 500 mg IV/PO q8h");
  ok(d.dose === "1-2 g" && d.route === "IV" && d.freq === "q24h" && r.route === "IV/PO" && r.freq === "q8h", "range and slash route"); }

/* sectioned guidelines: only real drug lines become medication orders, and the copied text carries every section */
{ const c = G.find((g) => g.id === "cirrhosis"), items = [].concat(...c.sections.map((s) => s.items.concat(s.safe || [])));
  assert(items.map(DP.parseDrug).filter(Boolean).every((d) => /^(Cefotaxime|Ceftriaxone|Spironolactone|Furosemide|Ciprofloxacin|Rifaximin|Carvedilol|Octreotide)$/.test(d.name)), "cirrhosis drug names");
  const t = DP.planText(c, null); assert(c.sections.every((s) => t.includes(s.title)) && !/\*|\(/.test(t), "cirrhosis copy text"); }

/* second batch of clinician-provided plans: titles match, "C. diff" is one term, combination lines are not one medication */
ok(m("C. diff colitis") === "cdiff" && m("Delirium tremens") === "alcohol-withdrawal" && m("Post-renal AKI") === "post-renal-aki" && m("DKA") === "dka-hhs", "new plan matching");
ok(DP.parseDrug("Spironolactone 100 mg PO daily + Furosemide 40 mg PO daily") === null && DP.parseDrug("Haloperidol 0.5-1 mg PO/SC PRN").route === "PO/SC", "combination line and PO/SC route");
console.log("test_dxplan batch 2: " + n + " checks passed");

/* plans attached to a toolkit tab: the tab is a real menu key, four sections, every line has a why that never reaches the note */
{ const shell = fs.readFileSync(path.join(__dirname, "../shell.js"), "utf8"), tabbed = G.filter((g) => g.tab);
  ok(tabbed.length === 39, "39 tab plans");
  tabbed.forEach((g) => ok(shell.includes('key: "' + g.tab + '"') && g.sections.length === 4 && g.sections.every((s) => s.items.every((x) => x.split(" || Why: ").length === 2)), g.id + " tab, sections and whys"));
  const have = tabbed.map((g) => g.tab);
  "ecg acls acs as echo ild lytes hypona acidbase ktx neuro stroke dementia pd ae cryo ibd dm edr abx abxmap hahabx inf covid fever fuo asplenia onc tox bsab pc rbc smear g6pd sero".split(" ").forEach((k) => ok(have.includes(k), "plan for tab " + k));
  ok(m("Heat stroke") === "" && m("Ischemic stroke") === "stroke-followup", "heat stroke is not a stroke"); }
console.log("test_dxplan tab plans: " + n + " checks passed");

/* "|| Why:" evidence: on screen only, never in a note, a to-do or copied text; every checkable order line carries one */
{ const why = " || Why: ZZTRIAL (J 2000) \u2014 benefit, NNT 9. https://pubmed.ncbi.nlm.nih.gov/1/";
  ok(DP.clean("Drug A 5 mg" + why) === "Drug A 5 mg" && DP.keepText("Drug A, oral" + why) === "Drug A, oral" && DP.noWhy("x" + why + "\ny") === "x\ny", "why stripped from copied text");
  ok(DP.briefWhy("ZZTRIAL (J 2000) \u2014 benefit") === "ZZTRIAL (J 2000)" && DP.briefWhy("[Guideline/Consensus] Airway threat.") === "Airway threat.", "short why on a consult");
  G.forEach((g) => [].concat(...(g.sections || []).map((s) => [].concat(s.items, s.safe || [])), ...(g.severity_branches || []).map((b) => [].concat(b.first_line_options, b.allergy_safe_options || [])), g.sections ? [] : [].concat(g.workup_immediate || [], g.follow_up_tests || [], g.monitoring || []))
    .forEach((x) => ok(x.split(" || Why: ").length === 2 && x.split(" || Why: ")[1].trim(), g.id + " line has one why: " + x))); }
ok(DP.hasTrial("ZZTRIAL (J 2000) \u2014 benefit") && DP.hasTrial("[Guideline/Consensus] then added https://pubmed.ncbi.nlm.nih.gov/1/"), "[i] for a trial");
ok(!["", "[Guideline/Consensus]", "[Guideline/Consensus] Airway threat.", "[Guideline/Consensus] No landmark trial attached to this line."].some(DP.hasTrial), "G/C otherwise");
console.log("test_dxplan why: passed");
