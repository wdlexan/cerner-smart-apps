/* node tests/test_diagnosis_populate.js - js/diagnosis-templates.js: GDMT extraction and populateTemplate (CHF auto-fill from the admission note + FHIR data) */
const { DIAGNOSIS_TEMPLATES: T, GDMT_CLASSES, extractGdmtFromMeds: X, populateTemplate: P, countTemplateBlanks: N, CHF_SLOTS } = require("../js/diagnosis-templates.js");
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? " | " + JSON.stringify(x).slice(0, 500) : "")); };
const chf = T.find((t) => t.id === "chf"), line = (txt, key) => txt.split("\n").find((l) => l.startsWith("- " + key));
const NOW = Date.parse("2026-12-02T12:00:00Z");

// ---- GDMT classes + extraction
ok("GDMT_CLASSES has the four classes and the listed drugs", Object.keys(GDMT_CLASSES).join() === "aceiArbArni,betaBlocker,mra,sglt2i" && GDMT_CLASSES.aceiArbArni.includes("sacubitril/valsartan") && GDMT_CLASSES.betaBlocker.includes("metoprolol succinate") && GDMT_CLASSES.sglt2i.includes("forxiga"));
const medReq = (name, dose, status = "active") => ({ resourceType: "MedicationRequest", status, medicationCodeableConcept: { text: name }, dosageInstruction: [{ text: dose }] });
const fhirMeds = [
  medReq("ramipril 5 mg oral capsule", "5 mg, PO, daily, start: 12/01/2026 08:00, stop: 12/31/2026"),
  { resourceType: "MedicationStatement", status: "active", medicationCodeableConcept: { coding: [{ display: "Carvedilol 6.25 mg tablet" }] }, dosage: [{ doseAndRate: [{ doseQuantity: { value: 6.25, unit: "mg" } }], route: { text: "PO" }, timing: { repeat: { frequency: 2, period: 1, periodUnit: "d" } } }] },
  { resourceType: "MedicationRequest", status: "active", medicationReference: { reference: "#m1" }, contained: [{ resourceType: "Medication", id: "m1", code: { text: "Jardiance" } }], dosageInstruction: [{ text: "10 mg PO once daily" }] },
  medReq("spironolactone 25 mg tablet", "25 mg PO daily", "stopped"),
  medReq("lisinopril 10 mg", "10 mg PO daily", "draft")];
let g = X(fhirMeds, "");
ok("FHIR: ACEi with dose / route / frequency (active order text containing 'stop:' is kept)", g.aceiArbArni === "ramipril 5 mg PO daily", g);
ok("FHIR: structured dosage -> carvedilol 6.25 mg PO BID", g.betaBlocker === "carvedilol 6.25 mg PO BID", g);
ok("FHIR: SGLT2i from a contained Medication", g.sglt2i === "jardiance 10 mg PO daily", g);
ok("FHIR: stopped MRA and draft lisinopril ignored -> none (a list exists)", g.mra === "none" && !/lisinopril/.test(g.aceiArbArni), g);
ok("hold slot is always filled", g.hold === "SBP < 95, K > 5.2, or Cr > 30% rise");
const note = "Home medications:\nRamipril 5 mg PO daily\nMetoprolol succinate 50 mg daily\nEntresto 49/51 mg BID\nFurosemide 40 mg PO daily\nDiscontinued:\nSpironolactone 25 mg daily\nPlan: hold ramipril while AKI; start dapagliflozin 10 mg when stable";
g = X([], note);
ok("note: metoprolol succinate with dose", g.betaBlocker === "metoprolol succinate 50 mg daily", g);
ok("note: ARNI and ACEi both listed", /ramipril 5 mg PO daily/.test(g.aceiArbArni) && /entresto 49\/51 mg BID/.test(g.aceiArbArni), g);
ok("note: 'Discontinued' section and 'plan to start' are not active -> MRA / SGLT2i none", g.mra === "none" && g.sglt2i === "none", g);
g = X([], "Plan: hold ramipril, continue bisoprolol 2.5 mg PO daily");
ok("note: 'hold ramipril' skips only that drug; bisoprolol kept; no real med list so the ACEi slot stays [__]", g.betaBlocker === "bisoprolol 2.5 mg PO daily" && g.aceiArbArni === "[__]", g);
g = X([], "");
ok("no med list at all -> [__] for every class", g.aceiArbArni === "[__]" && g.betaBlocker === "[__]" && g.mra === "[__]" && g.sglt2i === "[__]", g);
g = X([], "Medications: furosemide 40 mg daily, pantoprazole 40 mg daily");
ok("a med list with no GDMT drug -> none", g.aceiArbArni === "none" && g.sglt2i === "none", g);
g = X(fhirMeds.slice(0, 1), "Home meds:\nBisoprolol 2.5 mg PO daily\nRamipril 10 mg PO daily");
ok("FHIR first, note fills the classes FHIR lacks", g.aceiArbArni === "ramipril 5 mg PO daily" && g.betaBlocker === "bisoprolol 2.5 mg PO daily" && g.source.aceiArbArni === "fhir" && g.source.betaBlocker === "note", g);

// ---- populateTemplate
const admission = [
  "84M admitted with acute decompensated HFrEF. LVEF 30-35% on echo. Precipitant: missed furosemide doses and high sodium diet.",
  "Dry weight 78 kg. Admission weight 83.4 kg. SpO2 91% on 2 L NP. Exam: JVP elevated to jaw, 2+ pitting edema bilaterally, bibasilar crackles.",
  "ECG: AF with RVR 118, LBBB. Echo: LVEF 30%, moderate MR. Net negative 1-2 L. Fluid restriction 1.5 L.",
  "Home medications:", "Ramipril 5 mg PO daily", "Bisoprolol 2.5 mg PO daily", "Furosemide 40 mg PO daily"].join("\n");
const obs = (code, name, v, u, t) => ({ resourceType: "Observation", status: "final", code: { coding: [{ system: "http://loinc.org", code, display: name }], text: name }, valueQuantity: { value: v, unit: u }, effectiveDateTime: t });
const fhir = { observations: [
  obs("29463-7", "Body weight", 181.2, "lb", "2026-12-02T06:00:00Z"), obs("29463-7", "Body weight", 90, "kg", "2026-11-20T06:00:00Z"),
  obs("59408-5", "Oxygen saturation in Arterial blood by Pulse oximetry", 93, "%", "2026-12-02T08:00:00Z"), obs("3151-8", "Inhaled oxygen flow rate", 3, "L/min", "2026-12-02T08:00:00Z"),
  obs("2823-3", "Potassium [Moles/volume] in Serum or Plasma", 4.1, "mmol/L", "2026-12-02T05:00:00Z"), obs("19123-9", "Magnesium", 0.82, "mmol/L", "2026-12-02T05:00:00Z"),
  obs("2160-0", "Creatinine", 112, "umol/L", "2026-11-28T05:00:00Z"), obs("33914-3", "eGFR", 48, "mL/min", "2026-12-02T05:00:00Z"),
  obs("89579-7", "Troponin I.cardiac [Mass/volume] in Serum or Plasma by High sensitivity method", 45, "ng/L", "2026-12-02T04:00:00Z"), obs("33762-6", "NT-proBNP", 4200, "pg/mL", "2026-12-02T04:00:00Z")],
  meds: [medReq("furosemide 40 mg injection", "40 mg, IV push, BID"), medReq("empagliflozin 10 mg tablet", "10 mg PO daily")] };
let out = P(chf.body, { templateId: "chf", admissionText: admission, problemListText: "CHF exacerbation", fhirData: fhir, now: NOW });
ok("type, EF and trigger from the note", line(out, "Type / trigger") === "- Type / trigger: HFrEF, EF 30-35%; trigger missed furosemide doses and high sodium diet", line(out, "Type / trigger"));
ok("weight from FHIR (lb converted, newest), dry weight from the note, exam + O2", line(out, "Volume").startsWith("- Volume: wt 82.2 kg (dry 78 kg), I/O [__], JVP / edema / crackles JVP elevated to jaw; 2+ pitting edema bilaterally; bibasilar crackles, O2 SpO2 93% on 3 L/min"), line(out, "Volume"));
ok("IV loop diuretic from FHIR fills dose + frequency; net target from the note; switch-to-PO stays [__]", line(out, "Diuresis") === "- Diuresis: furosemide 40 mg IV BID; target net -1 to -2 L/day; switch to PO when [__]", line(out, "Diuresis"));
ok("K / Mg / Cr from FHIR; the older creatinine is date-flagged and eGFR is not mistaken for it", line(out, "Monitor") === "- Monitor: daily weights, strict I/O, lytes + Cr daily: K 4.1 mmol/L, Mg 0.82 mmol/L, Cr 112 umol/L (Nov 28)", line(out, "Monitor"));
ok("GDMT: SGLT2i from FHIR, ACEi + beta-blocker from the note, MRA none, hold slot filled", line(out, "GDMT") === "- GDMT: ACEi/ARB/ARNI ramipril 5 mg PO daily, beta-blocker bisoprolol 2.5 mg PO daily, MRA none, SGLT2i empagliflozin 10 mg PO daily; hold if SBP < 95, K > 5.2, or Cr > 30% rise", line(out, "GDMT"));
ok("troponin, NT-proBNP, ECG and echo", line(out, "Tests") === "- Tests: troponin 45 ng/L, BNP / NT-proBNP NT-proBNP 4200 pg/mL, ECG AF with RVR 118, LBBB, echo LVEF 30%, moderate MR", line(out, "Tests"));
ok("plan line: fluid limit + dry weight; follow-up stays [__]", line(out, "Plan") === "- Plan: 2 g Na diet, fluid limit 1.5 L; dry weight 78 kg; HF clinic follow-up [__]", line(out, "Plan"));
ok("blanks left are only the ones with no data (I/O, switch-to-PO, follow-up)", N(out) === 3, N(out));

// nothing known: every blank except the GDMT hold slot stays
out = P(chf.body, { templateId: "chf", admissionText: "", fhirData: { observations: [], meds: [] } });
ok("no data: the body is unchanged except the GDMT hold slot", out === chf.body.replace("hold if [__]", "hold if SBP < 95, K > 5.2, or Cr > 30% rise") && N(out) === N(chf.body) - 1, out);
// only a note: missing values stay [__]
out = P(chf.body, { templateId: "chf", admissionText: "HFpEF. EF 55%.", fhirData: null });
ok("partial: EF and type filled, weight / labs / ECG stay [__]", /HFpEF, EF 55%; trigger \[__\]/.test(out) && /wt \[__\] kg \(dry \[__\]\)/.test(out) && /K \[__\], Mg \[__\], Cr \[__\]/.test(out) && /ECG \[__\], echo \[__\]/.test(out), out);
out = P(chf.body, { templateId: "chf", admissionText: "Echo ordered. ECG pending. EF 25%." });
ok("'echo ordered' / 'ECG pending' are not treated as results; type derived from EF 25%", /ECG \[__\], echo \[__\]/.test(out) && /HFrEF, EF 25%/.test(out), out);
out = P(chf.body, { templateId: "chf", admissionText: "Furosemide 40 mg PO daily at home. Weight 80 kg." });
ok("a PO home diuretic does not fill the IV line", /furosemide \[__\] mg IV \[__\]/.test(line(out, "Diuresis")), line(out, "Diuresis"));
const cop = T.find((t) => t.id === "copd");
ok("other templates are returned unchanged", P(cop.body, { templateId: "copd", admissionText: "SpO2 90%" }) === cop.body);
ok("every CHF slot line's blank count matches its value list", CHF_SLOTS.filter((s) => s.vals).every((s) => { const l = chf.body.split("\n").find((x) => s.re.test(x)); return l && N(l) === s.vals({}).length; }));
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
