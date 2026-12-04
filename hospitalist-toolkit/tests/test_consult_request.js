/* Specialty-tailored consult requests: node tests/test_consult_request.js (from hospitalist-toolkit/) */
const CR = require("../js/consult-request.js"), CT = require("../js/consult-threads.js");
let bad = 0; const ok = (n, c) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) bad++; };
const L = (name, value, date, unit, flag) => ({ name, value, date, unit: unit || "", flag: flag || "" });
const ctx = {
  today: "2026-12-04", admitDate: "2026-12-01", age: 72, sex: "M", requester: "Dr. Me", dx: "Melena with acute anemia; cellulitis RLE", problems: ["GI bleed", "AKI"], pmhx: ["CAD", "CKD3", "Cirrhosis"],
  labs: [L("Hemoglobin", 142, "2026-12-01", "g/L"), L("Hemoglobin", 88, "2026-12-03", "g/L", "Low"), L("Hemoglobin", 91, "2026-12-04", "g/L", "Low"), L("Platelets", 210, "2026-12-04"), L("INR", 1.1, "2026-12-04"), L("Urea", 14.4, "2026-12-04", "mmol/L"),
    L("Creatinine", 90, "2026-12-01", "umol/L"), L("Creatinine", 210, "2026-12-03", "umol/L", "High"), L("Creatinine", 150, "2026-12-04", "umol/L", "High"), L("eGFR", 40, "2026-12-04"), L("ALT", 35, "2026-12-04"), L("Albumin", 28, "2026-12-04"), L("Bilirubin", 20, "2026-12-04"),
    L("WBC", 9, "2026-12-01"), L("WBC", 16, "2026-12-03", "", "High"), L("WBC", 13, "2026-12-04"), L("Lactate", 2.4, "2026-12-04"), L("CRP", 120, "2026-12-04"), L("Troponin", 20, "2026-12-03"), L("Troponin", 90, "2026-12-04"), L("BNP", 800, "2026-12-04"), L("Potassium", 5.4, "2026-12-04"), L("Magnesium", 0.7, "2026-12-04"),
    L("Blood culture", "E. coli 2/2 bottles", "2026-12-02"), L("Bicarbonate", 18, "2026-12-04"), L("Sodium", 133, "2026-12-04"), L("Phosphate", 1.9, "2026-12-04"), L("Urinalysis protein", "2+", "2026-12-03")],
  meds: [{ name: "apixaban 5 mg bid", held: true }, { name: "aspirin 81 mg daily" }, { name: "ibuprofen 400 mg prn", held: true }, { name: "pantoprazole 40 mg IV" }, { name: "metoprolol 25 mg bid" }, { name: "ramipril 5 mg", held: true }, { name: "furosemide 40 mg" }, { name: "empagliflozin 10 mg", held: true }, { name: "vancomycin 1 g q12h" }],
  abx: [{ drug: "ceftriaxone", route: "IV", indication: "cellulitis", start: "2026-12-02" }, { drug: "cloxacillin", route: "IV", start: "2026-12-01", stopped: true }],
  vitals: { sbp: 100, dbp: 60, map: 73, hr: 110, tmax: 38.2, rr: 20, spo2: 94, o2: { on: false } },
  imaging: [{ date: "2026-12-02", exam: "CT abdomen/pelvis", impression: "Mild gastric wall thickening. No free fluid." }, { date: "2026-12-03", exam: "TTE", impression: "LVEF 45%." }, { date: "2026-12-02", exam: "CXR", impression: "Right lower lobe consolidation." }, { date: "2026-12-03", exam: "Renal US", impression: "No hydronephrosis." }],
  notes: "Melena x3 yesterday. EGD not yet done. ECG: AF with RVR, QTc 470. Blood culture grew E. coli. Foley in situ. Baseline creatinine 85. Urinalysis: protein 2+, granular casts.",
  allergies: "Penicillin (rash)", code: "Full code", diet: "NPO after midnight", lines: [{ type: "Foley", inserted: "2026-12-02" }, { type: "PIV" }], sbar: "S: SBP 84"
};
const gi = CR.build("gi", ctx);
ok("GI: Hgb earliest -> lowest -> latest with dates", /Hgb 142 \(Dec 1\) → lowest 88 \(Dec 3\) → 91 \(Dec 4\) g\/L/.test(gi));
ok("GI: Plt/INR/Urea/Cr + urea:Cr ratio", /Plt 210.*INR 1\.1.*Urea 14\.4 mmol\/L.*Cr 150 umol\/L.*Urea:Cr 96/.test(gi));
ok("GI: LFTs / bili / albumin", /ALT 35.*Bili 20.*Albumin 28/.test(gi) && /AST \[__\]/.test(gi));
ok("GI: anticoag/antiplatelet/NSAID/PPI with HELD", /apixaban.*\(HELD\).*aspirin.*ibuprofen.*\(HELD\).*pantoprazole/.test(gi) && !/metoprolol/.test(gi));
ok("GI: vitals, NPO, endoscopy mention, imaging, placeholders", /BP 100\/60 \(MAP 73\) · HR 110/.test(gi) && /NPO after midnight/.test(gi) && /CT abdomen\/pelvis/.test(gi) && /EGD not yet done/.test(gi) && /PRBC transfused: \[__\] units/.test(gi) && /melena \/ hematochezia \/ hematemesis/.test(gi));
ok("GI: no cardiac imaging / vancomycin", !/TTE|CXR/.test(gi) && !/vancomycin/.test(gi));
const id = CR.build("id", ctx);
ok("ID: cultures (lab + note), abx with day count, stopped flag", /Blood culture: E\. coli 2\/2/.test(id) && /ceftriaxone IV \(cellulitis\), started Dec 2 — day 3/.test(id) && /cloxacillin.*\[STOPPED\]/.test(id) && /vancomycin.*start date \[__\]/.test(id));
ok("ID: Tmax, WBC trend, lactate, CRP, Cr/eGFR, allergies, devices", /Tmax: 38\.2/.test(id) && /WBC 9 \(Dec 1\) → peak 16 \(Dec 3\) → 13 \(Dec 4\)/.test(id) && /Lactate 2\.4/.test(id) && /CRP 120/.test(id) && /eGFR 40/.test(id) && /Drug allergies: Penicillin/.test(id) && /Foley \(since Dec 2\)/.test(id) && /Source control status: \[__\]/.test(id));
const ca = CR.build("cards", ctx);
ok("Cardiology: troponin trend, BNP, K, Mg, Cr, ECG/QTc, EF, meds", /Troponin 20 \(Dec 3\) → 90 \(Dec 4\)/.test(ca) && /BNP 800/.test(ca) && /K 5\.4/.test(ca) && /Mg 0\.7/.test(ca) && /QTc 470 ms/.test(ca) && /LVEF|EF/.test(ca) && /metoprolol/.test(ca) && /ramipril.*\(HELD\)/.test(ca) && /furosemide/.test(ca));
const ne = CR.build("neph", ctx);
ok("Nephrology: baseline -> peak -> latest, lytes, UA, nephrotoxins held/active", /Cr baseline 85 \(from note\) → .*210.*150/.test(ne) && /HCO3 18/.test(ne) && /PO4 1\.9/.test(ne) && /protein/.test(ne) && /ramipril.*\(HELD\).*empagliflozin.*\(HELD\)/.test(ne) && /vancomycin/.test(ne) && /Renal US/.test(ne));
const su = CR.build("surg", ctx);
ok("Surgery: abdominal imaging, labs, anticoag, NPO, code", /CT abdomen\/pelvis/.test(su) && /Lactate 2\.4/.test(su) && /apixaban/.test(su) && /NPO: yes/.test(su) && /Code status: Full code/.test(su));
ok("Resp / Neuro / ICU / Other build with their data", /CXR/.test(CR.build("resp", ctx)) && /Neurology/.test(CR.build("neuro", ctx)) && /SBAR escalation:\nS: SBP 84/.test(CR.build("icu", ctx)) && /CONSULT REQUEST — Dermatology/.test(CR.build("other", ctx, "Dermatology")));
const empty = ["gi", "id", "cards", "neph", "surg", "resp", "neuro", "icu", "other"].map((k) => CR.build(k, { today: "2026-12-04" }));
ok("empty chart: [__] everywhere, never null / undefined", empty.every((t) => /\[__\]/.test(t) && !/undefined|null|NaN/.test(t)));
ok("specId mapping", CR.specId("Gastroenterology") === "gi" && CR.specId("ICU / Critical Care") === "icu" && CR.specId("Dermatology") === "other" && CR.specId("Hepatology") === "gi");

// multiple separate consults per patient
const p = { consults: [] };
["gi", "id", "cards"].forEach((k, i) => CT.request(p, { service: ["Gastroenterology", "Infectious Diseases", "Cardiology"][i], text: CR.build(k, ctx), at: "2026-12-04 1" + i + ":00" }));
CT.request(p, { service: "Gastroenterology", text: "second GI ask", at: "2026-12-04 18:00" });
ok("several consults incl. two to the same service", p.consults.length === 4 && p.consults.filter((c) => c.service === "Gastroenterology").length === 2 && CT.counts(p).awaiting === 4);
CT.reply(p, 0, { consultant: "Dr. Gut", status: "Following", recs: [], followup: "GI clinic 6 weeks" }, "note", "2026-12-04 20:00");
ok("handover/discharge lines carry specialists + clinic follow-up", CT.lines(p, false).some((l) => /Gastroenterology \(Dr\. Gut\).*GI clinic 6 weeks/.test(l)) && JSON.parse(JSON.stringify(p)).consults[1].request.text.startsWith("CONSULT REQUEST — Infectious Diseases"));
const bGi = CR.brief("gi", ctx), bId = CR.brief("id", ctx), bNe = CR.brief("neph", ctx);
ok("brief(): service-specific problem / key facts / why", /bleed|Melena/i.test(bGi.problem) && /Hgb 142→88→91/.test(bGi.hx) && /apixaban \(held\)/.test(bGi.hx) && /endoscopy/.test(bGi.why));
ok("brief(): ID and Nephrology differ", /ceftriaxone day 3/.test(bId.hx) && /antibiotic/.test(bId.why) && /Cr 90→210→150/.test(bNe.hx) && /AKI/.test(bNe.problem));
ok("brief(): other has no why, never undefined", CR.brief("other", {}).why === "" && !/undefined|null/.test(JSON.stringify(CR.brief("cards", {}))));

// Stage 1 text -> Consult message drawer fields
const stage1 = `CONSULT REQUEST — Infectious Diseases
Reason for admission / main problem: MRSA bacteremia r/o endocarditis
Question for ID: antibiotic choice/duration, source control, endocarditis work-up
Cultures / microbiology:
- Dec 2 Blood culture: MRSA 2/2
- note: TTE pending.
Relevant PMHx: CKD3; DM2; HTN; CAD
Source control status: [__]`;
const ex = CR.extract(stage1, "id", { problems: ["MRSA bacteremia"], abx: [{ drug: "vancomycin", start: "2026-12-02" }], today: "2026-12-04", vitals: { tmax: 38.4 } });
ok("extract: problem / why / hx / other results from Stage 1", ex.problem === "MRSA bacteremia" && /endocarditis work-up/.test(ex.why) && /vancomycin day 3/.test(ex.hx) && /PMHx CKD3, DM2, HTN/.test(ex.hx) && /Blood cx: MRSA 2\/2; TTE pending/.test(ex.labx));
ok("extract: [__] placeholders stripped, never undefined", !/\[__\]|undefined|null/.test(JSON.stringify(ex)) && CR.extract("CONSULT REQUEST — GI\nQuestion for GI: [__] (e.g. EGD)", "gi", { problems: ["Upper GI bleed"] }).why === "assessment and endoscopy");
ok("extract: free-text SBAR still gives a question", /assess for ICU/.test(CR.extract("S: SBP 84. B: pneumonia. Please assess for ICU transfer.", "icu", {}).why));
// labs keep latest / prev in the right order in the drawer
{ const h = require("fs").readFileSync(__dirname + "/../tools/round/index.html", "utf8"), a = h.indexOf("function crLabObs"), b = h.indexOf("window.consultPatient=function");
  const crLabObs = new Function(h.slice(a, b) + ";return crLabObs;")(); global.window = {}; require("../consult-widget.js"); const CW = global.window.ConsultWidget;
  const show = (labs) => CW.labLine(CW.summarizeLabs(crLabObs(labs)).filter((x) => x.key === "Cr"));
  ok("drawer labs: Cr 310 (prev 140), not inverted", show([{ name: "Creatinine", value: 310, date: "2026-12-04" }, { name: "Creatinine", value: 140, date: "2026-12-03" }]) === "Labs: Cr 310 (prev 140)." && show([{ name: "Creatinine", value: 140, date: "2026-12-01" }, { name: "Creatinine", value: 310, date: "2026-12-04" }, { name: "Creatinine", value: 310, date: "2026-12-04", at: "2026-12-04T05:00:00Z" }]) === "Labs: Cr 310 (prev 140)."); }
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
