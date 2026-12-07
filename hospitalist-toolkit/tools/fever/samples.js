/* MADE-UP patients for testing the fever tab. Times are relative to "now". None of these are real people. */
(function () {
  const iso = (now, h) => new Date(now - h * 36e5).toISOString();
  const vit = (now, loinc, disp, v, unit, h) => ({ resourceType: "Observation", status: "final", category: [{ coding: [{ code: "vital-signs" }] }], code: { coding: [{ system: "http://loinc.org", code: loinc, display: disp }], text: disp }, effectiveDateTime: iso(now, h), valueQuantity: { value: v, unit } });
  const lab = (now, loinc, disp, v, unit, h) => ({ resourceType: "Observation", status: "final", category: [{ coding: [{ code: "laboratory" }] }], code: { coding: [{ system: "http://loinc.org", code: loinc, display: disp }], text: disp }, effectiveDateTime: iso(now, h), valueQuantity: { value: v, unit } });
  const med = (now, text, daysAgo) => ({ resourceType: "MedicationRequest", status: "active", medicationCodeableConcept: { text }, authoredOn: iso(now, daysAgo * 24), dosageInstruction: [{ text }] });
  const base = (now, o) => ({ patient: { gender: o.sex, birthDate: new Date(now - o.age * 365.25 * 864e5).toISOString().slice(0, 10) },
    obs: [vit(now, "8310-5", "Body temperature", o.temp, "Cel", 1), vit(now, "8867-4", "Heart rate", o.hr, "/min", 1), vit(now, "8480-6", "Systolic blood pressure", o.sbp, "mm[Hg]", 1), vit(now, "9279-1", "Respiratory rate", o.rr, "/min", 1), vit(now, "59408-5", "Oxygen saturation", o.spo2, "%", 1)]
      .concat(Object.entries(o.labs || {}).map(([k, v]) => lab(now, k, v[0], v[1], v[2], 3))),
    reports: [], medreqs: o.meds.map(([t, d]) => med(now, t, d)), admins: [], conditions: [], encounter: { period: { start: iso(now, o.admitDays * 24) } } });
  window.FEVER_SAMPLES = [
    { label: "Day 7, central line + Foley, hypotensive, lactate 3.4 (sepsis red flags)",
      sit: { n: { admitDays: 6 }, site: "oral", c: { dev_cvc: true, dev_foley: true, e_line: true, w_unwell: true }, admitDx: "Perforated diverticulitis, post-op" },
      build: (now) => base(now, { sex: "male", age: 71, temp: 39.1, hr: 118, sbp: 84, rr: 26, spo2: 93, admitDays: 6, labs: { "6690-2": ["WBC", 17.2, "10*9/L"], "2524-7": ["Lactate", 3.4, "mmol/L"], "2160-0": ["Creatinine", 182, "umol/L"], "751-8": ["Neutrophils", 15.1, "10*9/L"] }, meds: [["piperacillin-tazobactam 4.5 g IV q6h", 6], ["pantoprazole 40 mg IV daily", 6]] }) },
    { label: "POD 4 hip fracture, stable, rash, phenytoin and cefazolin (likely noninfectious)",
      sit: { n: { admitDays: 5, pod: 4 }, site: "oral", c: { e_rash: true, h_brady: true, f_stable: true }, admitDx: "Hip fracture" },
      build: (now) => base(now, { sex: "female", age: 82, temp: 38.6, hr: 74, sbp: 128, rr: 16, spo2: 96, admitDays: 5, labs: { "6690-2": ["WBC", 11.8, "10*9/L"], "711-2": ["Eosinophils", 0.9, "10*9/L"], "751-8": ["Neutrophils", 7.9, "10*9/L"] }, meds: [["phenytoin 100 mg PO TID", 4], ["cefazolin 2 g IV q8h", 4], ["enoxaparin 40 mg SC daily", 4]] }) },
    { label: "Psychiatric admission, 40.6 deg C, rigidity, haloperidol + linezolid (emergency)",
      sit: { n: { admitDays: 3 }, site: "rectal", c: { e_rigid: true, e_clonus: true, e_auto: true, e_ams: true }, admitDx: "Psychosis with MRSA cellulitis" },
      build: (now) => base(now, { sex: "male", age: 44, temp: 40.6, hr: 134, sbp: 168, rr: 24, spo2: 95, admitDays: 3, labs: { "6690-2": ["WBC", 14.0, "10*9/L"], "2157-6": ["Creatine kinase", 4200, "U/L"] }, meds: [["haloperidol 5 mg IM", 2], ["linezolid 600 mg PO BID", 2], ["sertraline 100 mg PO daily", 20]] }) }];
})();
