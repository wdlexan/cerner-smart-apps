/* MADE-UP patients for testing the COVID-19 tab. Times are relative to "now" (h = hours ago). None of these are real people.
   sit = the bedside boxes the chart cannot fill (symptoms, onset, oxygen cause, trajectory). */
(function () {
  const DAY = 864e5, YEAR = 365.25 * DAY;
  const iso = (now, h) => new Date(now - h * 36e5).toISOString();
  const ob = (cat) => (now, loinc, disp, val, unit, h) => ({ resourceType: "Observation", status: "final", category: [{ coding: [{ code: cat }] }],
    code: { coding: loinc ? [{ system: "http://loinc.org", code: loinc, display: disp }] : [], text: disp }, effectiveDateTime: iso(now, h), valueQuantity: { value: val, unit } });
  const lab = ob("laboratory"), vit = ob("vital-signs");
  const qual = (now, disp, text, h, cat) => ({ resourceType: "Observation", status: "final", category: [{ coding: [{ code: cat || "laboratory" }] }], code: { text: disp }, effectiveDateTime: iso(now, h), valueString: text });
  const req = (name, status) => ({ resourceType: "MedicationRequest", status: status || "active", medicationCodeableConcept: { text: name }, dosageInstruction: [{ text: name }] });
  const cond = (text, code) => ({ resourceType: "Condition", clinicalStatus: { coding: [{ code: "active" }] }, code: { coding: code ? [{ system: "http://hl7.org/fhir/sid/icd-10", code }] : [], text } });
  const pt = (age, gender) => ({ resourceType: "Patient", gender, birthDate: new Date(Date.now() - age * YEAR - 30 * DAY).toISOString().slice(0, 10) });
  const enc = (daysAgo) => ({ resourceType: "Encounter", period: { start: new Date(Date.now() - daysAgo * DAY).toISOString() } });
  const pcr = (now, h) => qual(now, "SARS-CoV-2 PCR", "Detected", h);
  const base = (now, o) => [vit(now, "59408-5", "SpO2", o.spo2, "%", 2), vit(now, "9279-1", "Respiratory rate", o.rr, "/min", 2), vit(now, "8867-4", "Heart rate", o.hr || 92, "/min", 2),
    vit(now, "8480-6", "Systolic BP", o.sbp || 128, "mm[Hg]", 2), vit(now, "8310-5", "Temperature", o.t || 37.8, "Cel", 2),
    lab(now, "2160-0", "Creatinine", o.cr, "umol/L", 8), lab(now, "777-3", "Platelets", o.plt || 210, "10*9/L", 8), lab(now, "751-8", "Neutrophils", o.neut || 5.2, "10*9/L", 8),
    lab(now, "731-0", "Lymphocytes", o.lymph || 0.8, "10*9/L", 8), lab(now, "1742-6", "ALT", o.alt || 28, "U/L", 8), lab(now, "1920-8", "AST", o.ast || 31, "U/L", 8)]
    .concat(o.crp != null ? [lab(now, "1988-5", "CRP", o.crp, "mg/L", 8)] : [], o.ferr != null ? [lab(now, "2276-4", "Ferritin", o.ferr, "ug/L", 8)] : [],
      o.flow != null ? [vit(now, "3151-8", "Oxygen flow rate", o.flow, "L/min", 1)] : [], o.fio2 != null ? [vit(now, "3150-0", "FiO2", o.fio2, "%", 1)] : [],
      o.device ? [qual(now, "Oxygen device", o.device, 1, "vital-signs")] : [], o.inr ? [lab(now, "6301-6", "INR", o.inr, "", 8)] : [], o.dd ? [lab(now, "48065-7", "D-dimer", o.dd, "mg/L FEU", 8)] : []);

  window.COVID_SAMPLES = [
    { label: "A: 84 F, hip fracture, admission swab positive, no symptoms (incidental)",
      sit: { symptomatic: "no", onsetDays: "", o2: "none", trajectory: "stable" },
      build: (now) => ({ patient: pt(84, "female"), encounter: enc(1),
        conditions: [cond("Fracture of neck of femur, left", "S72.0"), cond("Osteoporosis"), cond("COVID-19", "U07.1")],
        obs: base(now, { spo2: 96, rr: 16, cr: 74, crp: 22 }).concat([pcr(now, 20)]),
        medreqs: [req("Enoxaparin 40 mg subcut daily"), req("Hydromorphone 0.5 mg PO q4h PRN"), req("Acetaminophen 1 g PO q6h")] }) },
    { label: "B: 72 M, COPD and insulin-treated diabetes, cough and fever 3 days, room air; on atorvastatin, apixaban, amiodarone",
      sit: { symptomatic: "yes", onsetDays: 3, o2: "none", trajectory: "worse", moderate: true },
      build: (now) => ({ patient: pt(72, "male"), encounter: enc(0.5),
        conditions: [cond("Chronic obstructive pulmonary disease, severe", "J44.9"), cond("Type 2 diabetes mellitus", "E11.9"), cond("Atrial fibrillation", "I48.91"), cond("COVID-19", "U07.1")],
        obs: base(now, { spo2: 92, rr: 22, cr: 118, crp: 38 }).concat([pcr(now, 10)]),
        medreqs: [req("Insulin glargine 22 units subcut at bedtime"), req("Atorvastatin 40 mg PO daily"), req("Apixaban 5 mg PO BID"), req("Amiodarone 200 mg PO daily"), req("Tiotropium 18 mcg inhaled daily")] }) },
    { label: "C: 66 M, COVID pneumonia on 3 L nasal prongs, CRP 124, ferritin 1450, eGFR about 45",
      sit: { symptomatic: "yes", onsetDays: 8, o2: "lowflow", cause: "covid", trajectory: "stable" },
      build: (now) => ({ patient: pt(66, "male"), encounter: enc(1),
        conditions: [cond("COVID-19 pneumonia", "U07.1"), cond("Hypertension", "I10")],
        obs: base(now, { spo2: 91, rr: 26, cr: 140, crp: 124, ferr: 1450, flow: 3, device: "Nasal cannula", dd: 1.8 }).concat([pcr(now, 30)]),
        medreqs: [req("Enoxaparin 40 mg subcut daily"), req("Ramipril 5 mg PO daily")] }) },
    { label: "D: 58 F, critical: high-flow 60 L/min FiO2 70%, on dexamethasone day 3 and baricitinib, still worsening",
      sit: { symptomatic: "yes", onsetDays: 10, o2: "hfnc", cause: "covid", trajectory: "worse", worse48: true },
      build: (now) => ({ patient: pt(58, "female"), encounter: enc(3),
        conditions: [cond("COVID-19 pneumonia", "U07.1"), cond("Obesity")],
        obs: base(now, { spo2: 90, rr: 32, cr: 70, crp: 180, ferr: 2400, flow: 60, fio2: 70, device: "High flow nasal cannula (Optiflow)", neut: 9.1, lymph: 0.4 }).concat([pcr(now, 80)]),
        medreqs: [req("Dexamethasone 6 mg IV daily"), req("Baricitinib 4 mg PO daily"), req("Enoxaparin 40 mg subcut daily")] }) },
    { label: "E: 79 M on rituximab for lymphoma, severe on 4 L, platelets 45, eGFR about 25, worse at 48 h",
      sit: { symptomatic: "yes", onsetDays: 6, o2: "lowflow", cause: "covid", trajectory: "worse", worse48: true },
      build: (now) => ({ patient: pt(79, "male"), encounter: enc(2.5),
        conditions: [cond("Diffuse large B-cell lymphoma", "C83.3"), cond("Chronic kidney disease stage 4", "N18.4"), cond("COVID-19", "U07.1")],
        obs: base(now, { spo2: 89, rr: 28, cr: 210, plt: 45, crp: 96, ferr: 900, flow: 4, device: "Nasal cannula", neut: 1.6, lymph: 0.15 }).concat([pcr(now, 60)]),
        medreqs: [req("Rituximab 375 mg/m2 IV every 21 days", "completed"), req("Dexamethasone 6 mg PO daily"), req("Heparin 5,000 units subcut BID"), req("Acyclovir 400 mg PO BID")] }) },
    { label: "F: 70 F, heart failure on 2 L, swab positive, mild cough; O2 is for heart failure",
      sit: { symptomatic: "yes", onsetDays: 2, o2: "lowflow", cause: "other", trajectory: "better" },
      build: (now) => ({ patient: pt(70, "female"), encounter: enc(2),
        conditions: [cond("Heart failure with reduced ejection fraction", "I50.2"), cond("COVID-19", "U07.1")],
        obs: base(now, { spo2: 93, rr: 20, cr: 96, crp: 18, flow: 2, device: "Nasal cannula" }).concat([pcr(now, 40)]),
        medreqs: [req("Furosemide 40 mg IV BID"), req("Dexamethasone 6 mg PO daily"), req("Enoxaparin 40 mg subcut daily"), req("Bisoprolol 2.5 mg PO daily")] }) }];
})();
