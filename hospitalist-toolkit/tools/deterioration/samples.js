/* MADE-UP patients for testing the Early deterioration tab. Times are relative to "now" (h = hours ago). None of these are real people. */
(function (root) {
  const iso = (now, h) => new Date(now - h * 36e5).toISOString();
  const vit = (now, loinc, disp, val, unit, h) => ({ resourceType: "Observation", status: "final", category: [{ coding: [{ code: "vital-signs" }] }],
    code: { coding: [{ system: "http://loinc.org", code: loinc, display: disp }], text: disp }, effectiveDateTime: iso(now, h), valueQuantity: { value: val, unit } });
  const lab = (now, loinc, disp, val, unit, h) => Object.assign(vit(now, loinc, disp, val, unit, h), { category: [{ coding: [{ code: "laboratory" }] }] });
  /* rows: [hoursAgo, hr, sbp, dbp, rr, spo2, o2 L/min (0 = room air), temp C, gcs] */
  const series = (now, rows) => [].concat(...rows.map(([h, hr, s, d, rr, sat, o2, t, g]) => [
    vit(now, "8867-4", "Heart rate", hr, "/min", h), vit(now, "8480-6", "Systolic BP", s, "mm[Hg]", h), vit(now, "8462-4", "Diastolic BP", d, "mm[Hg]", h),
    vit(now, "9279-1", "Respiratory rate", rr, "/min", h), vit(now, "59408-5", "Oxygen saturation", sat, "%", h), vit(now, "3151-8", "Inhaled oxygen flow rate", o2, "L/min", h),
    vit(now, "8310-5", "Body temperature", t, "Cel", h), vit(now, "9269-2", "Glasgow coma score", g, "{score}", h)]));
  const req = (name, status) => ({ resourceType: "MedicationRequest", status: status || "active", medicationCodeableConcept: { text: name } });
  const cond = (text, code) => ({ resourceType: "Condition", clinicalStatus: { coding: [{ code: "active" }] }, code: { coding: [{ system: "http://hl7.org/fhir/sid/icd-10", code }], text } });
  const pt = (age, gender) => ({ resourceType: "Patient", gender, birthDate: new Date(Date.now() - age * 365.25 * 864e5 - 30 * 864e5).toISOString().slice(0, 10) });

  root.DET_SAMPLES = [
    { label: "A: 72 F, post-op day 3, steady (should show no flag)", sit: {},
      build: (now) => ({ patient: pt(72, "female"), conditions: [cond("Total knee arthroplasty", "Z96.65"), cond("Hypertension", "I10")],
        obs: series(now, [[66, 74, 128, 72, 16, 97, 0, 36.8, 15], [54, 72, 126, 70, 16, 97, 0, 36.7, 15], [42, 76, 130, 74, 17, 96, 0, 36.9, 15], [30, 73, 124, 70, 16, 97, 0, 36.8, 15], [18, 75, 127, 72, 16, 97, 0, 36.8, 15], [8, 72, 125, 70, 16, 97, 0, 36.7, 15], [2, 74, 126, 71, 17, 97, 0, 36.9, 15]]),
        medreqs: [req("enoxaparin 40 mg subcut daily"), req("acetaminophen 1 g PO q6h"), req("amlodipine 5 mg PO daily")], admins: [] }) },
    { label: "B: 81 M, hip fracture day 2, on metoprolol: HR still 'normal' but breathing and BP drifting", sit: { concern: true, concernWhy: "breathing faster, more restless" },
      build: (now) => ({ patient: pt(81, "male"), conditions: [cond("Hip fracture (femoral neck)", "S72.0"), cond("Hypertension", "I10"), cond("Atrial fibrillation", "I48.91")],
        obs: series(now, [[66, 62, 140, 78, 16, 97, 0, 36.8, 15], [54, 64, 138, 76, 16, 97, 0, 36.9, 15], [42, 60, 142, 80, 15, 97, 0, 36.7, 15], [30, 62, 139, 78, 16, 96, 0, 36.8, 15], [18, 66, 136, 76, 17, 96, 0, 36.9, 15],
          [10, 72, 128, 74, 19, 96, 0, 37.0, 15], [6, 78, 124, 72, 20, 95, 0, 37.2, 15], [2, 84, 116, 70, 22, 94, 0, 37.3, 15]]),
        medreqs: [req("metoprolol 50 mg PO BID"), req("enoxaparin 40 mg subcut daily"), req("oxycodone 5 mg PO q4h PRN"), req("acetaminophen 1 g PO q6h")], admins: [] }) },
    { label: "C: 76 M, COPD with a lower oxygen target (SpO2 90% on 1 L is his usual)", sit: { scale2: true },
      build: (now) => ({ patient: pt(76, "male"), conditions: [cond("COPD", "J44.1"), cond("Community acquired pneumonia", "J18.9")],
        obs: series(now, [[60, 82, 132, 76, 20, 90, 1, 36.9, 15], [44, 80, 130, 74, 20, 91, 1, 37.0, 15], [28, 84, 128, 74, 21, 90, 1, 37.1, 15], [16, 80, 130, 76, 20, 90, 1, 36.9, 15], [6, 82, 129, 75, 20, 91, 1, 37.0, 15], [2, 81, 131, 76, 20, 90, 1, 36.9, 15]]),
        medreqs: [req("ceftriaxone 1 g IV daily"), req("salbutamol 2.5 mg neb q4h PRN"), req("prednisone 40 mg PO daily")], admins: [] }) },
    { label: "D: 68 F, pneumonia, rapid decline in the last hours (should be Urgent)", sit: { concern: true, concernWhy: "looks grey, not making sense" },
      build: (now) => ({ patient: pt(68, "female"), conditions: [cond("Pneumonia", "J18.9"), cond("Type 2 diabetes", "E11.9")],
        obs: series(now, [[60, 82, 126, 70, 18, 96, 0, 37.2, 15], [44, 84, 124, 70, 18, 96, 0, 37.3, 15], [28, 86, 122, 68, 19, 95, 0, 37.4, 15], [14, 92, 118, 66, 20, 95, 0, 37.8, 15], [6, 104, 106, 60, 24, 93, 2, 38.4, 15], [1, 118, 86, 50, 28, 90, 4, 38.9, 14]]).concat([lab(now, "2524-7", "Lactate", 3.1, "mmol/L", 1)]),
        medreqs: [req("piperacillin-tazobactam 4.5 g IV q8h"), req("insulin glargine 20 units subcut nightly")], admins: [] }) }
  ];
  if (typeof module !== "undefined" && module.exports) module.exports = root.DET_SAMPLES;
})(typeof window !== "undefined" ? window : global);
