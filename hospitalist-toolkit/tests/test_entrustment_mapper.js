/* node tests/test_entrustment_mapper.js */
const EM = require("../js/entrustment-mapper.js"), FN = require("../js/field-notes.js");
let fail = 0;
const eq = (n, g, w) => { const o = JSON.stringify(g) === JSON.stringify(w); if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + (o ? "" : ": got " + JSON.stringify(g) + ", want " + JSON.stringify(w))); };
const ids = (r) => r.findings.map((f) => f.id);
const L = (name, value, flag, date, unit) => ({ name, value, flag: flag || "", date: date || "2026-12-07", unit });
const base = "John Smith MRN 1234567 room 8N-12. # CHF: diurese, daily weights.";

eq("empty note -> error", !!EM.scan({ text: "  " }).error, true);
// 1. VTE
eq("VTE missing", ids(EM.scan({ text: base })), ["vte"]);
for (const w of ["enoxaparin 40 mg daily", "SCDs", "VTE ppx held, bleeding risk", "ambulating TID", "heparin SC", "contraindication: active GI bleed"])
  eq("VTE ok: " + w, ids(EM.scan({ text: base + " " + w })).includes("vte"), false);
let r = EM.scan({ text: base, meds: ["enoxaparin 40 mg SC daily"] });
eq("VTE on med list but not documented", /on the active medication list/.test(r.findings[0].trigger), true);
eq("VTE roles", r.findings[0].roles, ["FM Expert", "Leader/Manager"]);
// 2. labs
const vteOk = base + " SCDs. ";
r = EM.scan({ text: vteOk, labs: [L("Sodium", 128), L("Potassium", 4.1), L("Creatinine", 90, "", "2026-12-05"), L("Creatinine", 156, "", "2026-12-07")] });
eq("labs flagged", ids(r), ["labs"]);
eq("labs text lists Na and Cr", /Na 128 mmol\/L \(low\)/.test(r.findings[0].prompt) && /Cr 156 umol\/L \(elevated\), \+73%/.test(r.findings[0].prompt), true);
eq("K normal not listed", /K /.test(r.findings[0].prompt), false);
eq("labs addressed in A/P", ids(EM.scan({ text: vteOk + "# Hyponatremia: SIADH, fluid restrict. # AKI on CKD: hold nephrotoxins", labs: [L("Sodium", 128), L("Creatinine", 156)] })).includes("labs"), false);
eq("mention in S: only (before A/P) does not count", ids(EM.scan({ text: "S: Na low per labs.\nSCDs\n# CHF: diurese", labs: [L("Sodium", 128)] })).includes("labs"), true);
eq("Cr mg/dL converted", EM.evalLabs([L("Creatinine", 1.0, "", "2026-12-05"), L("Creatinine", 1.6, "", "2026-12-07")])[0].text.startsWith("Cr 141.4 umol/L"), true);
eq("Hgb g/dL converted + low", EM.evalLabs([L("Hemoglobin", 8.8)])[0].text, "Hgb 88 g/L (low)");
eq("WBC high", EM.evalLabs([L("WBC", 15.2)])[0].key, "wbc");
eq("lactate 2.0 not flagged", EM.evalLabs([L("Lactate", 2.0)]).length, 0);
eq("troponin flagged only with abnormal flag", EM.evalLabs([L("Troponin I", 80, "H")]).length + EM.evalLabs([L("Troponin I", 80, "")]).length, 1);
eq("boundary Na 132 / K 3.4 / 5.2 normal", EM.evalLabs([L("Sodium", 132), L("Potassium", 5.2)]).length, 0);
// 3. meds
const labsAki = [L("Creatinine", 90, "", "2026-12-05"), L("Creatinine", 160)];
const noteAki = vteOk + "# AKI: monitor. # CHF: diurese. ";
r = EM.scan({ text: noteAki, labs: labsAki, meds: ["lisinopril 10 mg daily", "ibuprofen 400 mg tid", "metformin 500 mg bid", "empagliflozin 10 mg"] });
const med = r.findings.find((f) => f.id === "meds");
eq("meds flagged", !!med, true);
eq("meds prompt classes", /ACE inhibitor \(lisinopril\), NSAID \(ibuprofen\), metformin, and SGLT2 inhibitor \(empagliflozin\)/.test(med.prompt), true);
r = EM.scan({ text: noteAki + "Hold lisinopril, ibuprofen, metformin and empagliflozin for AKI.", labs: labsAki, meds: ["lisinopril 10 mg", "ibuprofen 400 mg", "metformin 500 mg", "empagliflozin 10 mg"] });
eq("meds held in note -> no finding", ids(r).includes("meds"), false);
r = EM.scan({ text: noteAki + "ACEi held.", labs: labsAki, meds: ["lisinopril 10 mg", "apixaban 5 mg bid"] });
eq("only unheld class remains", /DOAC/.test(r.findings.find((f) => f.id === "meds").prompt) && !/ACE/.test(r.findings.find((f) => f.id === "meds").prompt), true);
eq("no trigger -> no meds finding", ids(EM.scan({ text: vteOk, labs: [L("Creatinine", 80)], meds: ["lisinopril 10 mg"] })).includes("meds"), false);
eq("SBP<100 triggers", ids(EM.scan({ text: vteOk + "# HTN", vitals: { sbp: 92 }, meds: ["ramipril 5 mg"] })).includes("meds"), true);
eq("K>5.2 triggers", ids(EM.scan({ text: vteOk + "# HF: hyperkalemia", labs: [L("Potassium", 5.8)], meds: ["spironolactone 25 mg"] })).includes("meds"), true);
eq("held med line ignored", ids(EM.scan({ text: vteOk, vitals: { sbp: 90 }, meds: ["lisinopril 10 mg - held"] })).includes("meds"), false);
eq("prophylactic enoxaparin not a trigger", EM.medHits(["enoxaparin 40 mg SC daily"]).length, 0);
eq("therapeutic enoxaparin is", EM.medHits(["enoxaparin 80 mg SC q12h"]).length, 1);
eq("April is not an ACEi", EM.medHits(["follow up in April"]).length, 0);
// 4. vitals (provisional)
r = EM.scan({ text: vteOk + "Vitals stable, afebrile. # CHF", vitals: { sbp: 94, hr: 118 } });
const vf = r.findings.find((f) => f.id === "vitals");
eq("vitals discrepancy", vf && /SBP 94, HR 118/.test(vf.prompt) && /describes vitals as stable/.test(vf.prompt), true);
eq("vitals provisional flag", vf.provisional, true);
eq("vitals mentioned -> none", ids(EM.scan({ text: vteOk + "# Hypotension: BP 94 systolic, fluids. tachycardic HR 118", vitals: { sbp: 94, hr: 118 } })).includes("vitals"), false);
eq("normal vitals -> none", ids(EM.scan({ text: vteOk, vitals: { sbp: 120, hr: 80, rr: 16, spo2: 96, tmax: 37.1 } })).includes("vitals"), false);
// de-identification + isolation
r = EM.scan({ text: base, labs: [L("Sodium", 120)], vitals: { sbp: 90 }, meds: ["lisinopril 10 mg"] });
const pts = [{ name: "John Smith", mrn: "1234567", room: "8N-12", __lab: "CHF admission" }];
const ents = EM.toEntries(r.findings, { learner: "Dr. A", stage: FN.STAGES[1], scrub: (t) => FN.deid(t, pts), ctx: "CHF admission" });
const all = JSON.stringify(ents);
eq("entries created", ents.length, r.findings.length);
eq("no identifiers in entries", /John|Smith|1234567|8N-12/.test(all), false);
eq("entry shape", [ents[0].src, ents[0].type, ents[0].roles[0], !!ents[0].epa], ["em", "Next Step / Coaching", "FM Expert", true]);
eq("entries survive FN.sanitize", FN.sanitize({ entries: ents.map((e, i) => Object.assign({ id: "x" + i, ts: 1 }, e)) }).entries.length, ents.length);
eq("ids filter", EM.toEntries(r.findings, { learner: "A", stage: "s", ids: ["vte"] }).length, 1);
eq("fhirMedName active", EM.fhirMedName({ status: "active", medicationCodeableConcept: { text: "Lisinopril 10 mg" } }), "Lisinopril 10 mg");
eq("fhirMedName stopped", EM.fhirMedName({ status: "stopped", medicationCodeableConcept: { text: "Lisinopril" } }), "");
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
