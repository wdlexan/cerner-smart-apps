/* PE template: imaging search, sPESI, 2026 AHA/ACC category + R. Run: node tests/test_diagnosis_pe.js (from hospitalist-toolkit/) */
const D = require("../js/diagnosis-templates.js");
let fail = 0; const ok = (n, c, x) => { if (!c) { fail++; console.log("FAIL", n, x === undefined ? "" : x); } else console.log("ok  ", n); };
const T = D.DIAGNOSIS_TEMPLATES.find((t) => t.id === "pe");
ok("PE template exists, bullets, blanks", !!T && T.body.split("\n").every((l) => l.startsWith("- ")) && /\[Verify CTPA or V\/Q result\]/.test(T.body));
ok("each slot line's blank count equals its value list", D.PE_SLOTS.every((s) => { const l = T.body.split("\n").find((x) => s.re.test(x)); return l && D.countTemplateBlanks(l) === s.vals({}).length; }));
const fill = (ctx) => D.populateTemplate(T.body, Object.assign({ templateId: "pe", now: Date.parse("2026-12-03T12:00:00Z") }, ctx)).split("\n");
const line = (a, re) => a.find((l) => re.test(l));
// empty: nothing invented, default imaging placeholder stays
const e = fill({ admissionText: "" });
ok("empty ctx leaves body unchanged", e.join("\n") === T.body, e.join("\n"));
// C3 with R: 84 y/o, cancer, HR 112, SBP 98, SpO2 88% on 2 L, CTPA lobar + RV/LV>1, troponin elevated
const adm = "84 y/o F. PMHx: breast cancer, COPD. Presented with dyspnea and pleuritic chest pain.\nVitals: HR 112, BP 98/60, SpO2 88% on 2 L/min\nCTPA Dec 1: acute PE in right lower lobar and segmental arteries. RV/LV ratio > 1 with septal flattening.\nTroponin elevated. NT-proBNP 1200 pg/mL. Lactate 1.4. Echo: RV mildly dilated, reduced function.\nPlan: heparin.";
let a = fill({ admissionText: adm });
console.log(a.join("\n"));
ok("sPESI 5/5... age, cancer, copd, HR, SBP, SpO2 = 6", /Auto-sPESI 6/.test(line(a, /category/)), line(a, /category/));
ok("category C3 + R", /\[?C3/.test(line(a, /category/)) && /R modifier: R \(SpO2 88%/.test(line(a, /category/)), line(a, /category/));
ok("imaging parsed", /CTPA, Dec 1, main PA|CTPA, Dec 1, lobar \+ segmental, RV strain/.test(line(a, /Diagnostic imaging/)), line(a, /Diagnostic imaging/));
ok("biomarkers + echo", /NT-proBNP 1200/.test(line(a, /Biomarkers/)) && /echo RV function RV mildly dilated/.test(line(a, /Biomarkers/)) && /lactate 1.4 mmol\/L/.test(line(a, /Biomarkers/)), line(a, /Biomarkers/));
ok("disposition inpatient", /Inpatient \(ward/.test(line(a, /Disposition/)), line(a, /Disposition/));
// B1: young, subsegmental, no RV strain, normal vitals, room air
a = fill({ admissionText: "34 y/o M. No cancer. HR 82, BP 124/76, SpO2 98% on room air.\nCT pulmonary angiogram (Nov 30): single subsegmental PE right lower lobe. No RV strain.\nPost-op day 5 after knee surgery. Troponin 4 ng/L." });
ok("B1, no R, sPESI 0", /\bB1\b/.test(line(a, /category/)) && /R modifier: none/.test(line(a, /category/)) && /Auto-sPESI 0/.test(line(a, /category/)), line(a, /category/));
ok("imaging no RV strain", /CTPA, Nov 30, subsegmental, no RV strain/.test(line(a, /Diagnostic imaging/)), line(a, /Diagnostic imaging/));
ok("provoked: recent surgery", /recent surgery/.test(line(a, /Provoked/)), line(a, /Provoked/));
ok("disposition early discharge", /Early \/ outpatient discharge/.test(line(a, /Disposition/)));
// E1 via pressors, D2 via lactate, D1 via hypotension, A incidental
ok("E1 on norepinephrine", /\bE1\b/.test(line(fill({ admissionText: "70 y/o. PE on CTPA. Started norepinephrine. BP 80/50." }), /category/)));
ok("E2 arrest", /\bE2\b/.test(line(fill({ admissionText: "60 y/o. Massive PE with cardiac arrest, ROSC achieved." }), /category/)));
ok("D2 lactate 3.1", /\bD2\b/.test(line(fill({ admissionText: "65 y/o. BP 110/70 HR 100 SpO2 95%. Lactate 3.1. PE on CTPA." }), /category/)));
ok("D1 transient hypotension", /\bD1\b/.test(line(fill({ admissionText: "65 y/o. Transient hypotension in ED, resolved. HR 100, SpO2 95%." }), /category/)));
ok("A incidental", /\bA\b/.test(line(fill({ admissionText: "58 y/o. Incidental PE found on CT chest for staging. No symptoms. HR 70 BP 130/80 SpO2 97%." }), /category/)));
// negation: "no cancer", "no COPD"
a = fill({ admissionText: "40 y/o. No history of cancer. Denies COPD or heart failure. HR 90 BP 120/80 SpO2 96% on room air." });
ok("negation: sPESI inputs no", /cancer no, CHF \/ COPD \/ chronic lung disease no/.test(line(a, /sPESI inputs/)), line(a, /sPESI inputs/));
// not done: ordered / will get
ok("ordered CTPA is not a result", /\[Verify CTPA or V\/Q result\]/.test(line(fill({ admissionText: "Have ordered: CTPA. Will get V/Q if CTPA not possible. HR 90." }), /Diagnostic imaging/)));
// V/Q
a = fill({ admissionText: "V/Q scan Dec 2: high probability, multiple unmatched perfusion defects." });
ok("V/Q result", /V\/Q scan, Dec 2, high probability/.test(line(a, /Diagnostic imaging/)), line(a, /Diagnostic imaging/));
// FHIR: DiagnosticReport + observations; birthDate; newest wins
const obs = (loinc, v, unit, dt) => ({ resourceType: "Observation", status: "final", code: { coding: [{ code: loinc }] }, valueQuantity: { value: v, unit }, effectiveDateTime: dt });
a = fill({ admissionText: "PMHx: CHF.", fhirData: { birthDate: "1940-05-05", observations: [obs("8867-4", 115, "bpm", "2026-12-03T08:00:00Z"), obs("59408-5", 91, "%", "2026-12-03T08:00:00Z"), obs("6598-7", 80, "ng/L", "2026-12-03T06:00:00Z"),
  { resourceType: "Observation", status: "final", code: { coding: [{ code: "85354-9" }] }, component: [{ code: { coding: [{ code: "8480-6" }] }, valueQuantity: { value: 95 } }, { code: { coding: [{ code: "8462-4" }] }, valueQuantity: { value: 55 } }], effectiveDateTime: "2026-12-03T08:00:00Z" }].filter((o) => o.valueQuantity || o.component).map((o) => (o.component ? o : o)),
  reports: [{ kind: "DiagnosticReport", title: "CT Pulmonary Angiogram", date: "2026-12-02T14:00:00Z", text: "IMPRESSION: Segmental and subsegmental pulmonary emboli bilaterally. No evidence of right heart strain." }] } });
console.log(a.join("\n"));
ok("FHIR report picked up", /CTPA, Dec 2, segmental \+ subsegmental, no RV strain/.test(line(a, /Diagnostic imaging/)), line(a, /Diagnostic imaging/));
ok("age from birthDate (86 > 80), HR, SBP", /age 86 \(\+1\)/.test(line(a, /sPESI inputs/)) && /HR 115 \(\+1\)/.test(line(a, /sPESI inputs/)), line(a, /sPESI inputs/));
ok("troponin elevated FHIR => C2", /\bC2\b/.test(line(a, /category/)), line(a, /category/));
process.exit(fail ? 1 : 0);
