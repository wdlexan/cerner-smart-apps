/* MADE-UP patients for testing the red cell transfusion tab. Times are relative to "now" (h = hours ago). None of these are real people.
   sit = bedside boxes the chart cannot fill (symptoms, active bleeding). expect = what the rules should say (used by the tests). */
(function () {
  const DAY = 864e5, YEAR = 365.25 * DAY;
  const iso = (now, h) => new Date(now - h * 36e5).toISOString();
  const ob = (cat) => (now, loinc, disp, val, unit, h) => ({ resourceType: "Observation", status: "final", category: [{ coding: [{ code: cat }] }],
    code: { coding: loinc ? [{ system: "http://loinc.org", code: loinc, display: disp }] : [], text: disp }, effectiveDateTime: iso(now, h), valueQuantity: { value: val, unit } });
  const lab = ob("laboratory"), vit = ob("vital-signs");
  const req = (name, status, h) => Object.assign({ resourceType: "MedicationRequest", status: status || "active", medicationCodeableConcept: { text: name }, dosageInstruction: [{ text: name }] }, h != null ? { authoredOn: new Date(Date.now() - h * 36e5).toISOString() } : {});
  const cond = (text, code) => ({ resourceType: "Condition", clinicalStatus: { coding: [{ code: "active" }] }, code: { coding: code ? [{ system: "http://hl7.org/fhir/sid/icd-10", code }] : [], text } });
  const pt = (age, gender) => ({ resourceType: "Patient", gender, birthDate: new Date(Date.now() - age * YEAR - 30 * DAY).toISOString().slice(0, 10) });
  const enc = (d) => ({ resourceType: "Encounter", period: { start: new Date(Date.now() - d * DAY).toISOString() } });
  const hbs = (now, list) => list.map(([v, h]) => lab(now, "718-7", "Hemoglobin", v, "g/L", h));
  const vitals = (now, o) => [vit(now, "8867-4", "Heart rate", o.hr || 84, "/min", 1), vit(now, "8480-6", "Systolic BP", o.sbp || 128, "mm[Hg]", 1),
    vit(now, "59408-5", "SpO2", o.spo2 || 95, "%", 1), vit(now, "9279-1", "Respiratory rate", o.rr || 18, "/min", 1)].concat(o.flow ? [vit(now, "3151-8", "Oxygen flow rate", o.flow, "L/min", 1)] : []);
  const chem = (now, o) => [lab(now, "2160-0", "Creatinine", o.cr || 80, "umol/L", 6), lab(now, "787-2", "MCV", o.mcv || 90, "fL", 6), lab(now, "777-3", "Platelets", o.plt || 220, "10*9/L", 6)]
    .concat(o.ferr != null ? [lab(now, "2276-4", "Ferritin", o.ferr, "ug/L", 30)] : [], o.tsat != null ? [lab(now, "2502-3", "Transferrin saturation", o.tsat, "%", 30)] : [],
      o.retic != null ? [lab(now, "60474-4", "Reticulocytes", o.retic, "10*9/L", 30)] : [], o.b12 != null ? [lab(now, "2132-9", "Vitamin B12", o.b12, "pmol/L", 30)] : [],
      o.trop != null ? [lab(now, "89579-7", "Troponin I high sensitivity", o.trop, "ng/L", 10)] : [], o.ldh != null ? [lab(now, "2532-0", "LDH", o.ldh, "U/L", 10)] : [],
      o.hapto != null ? [lab(now, "4542-7", "Haptoglobin", o.hapto, "g/L", 10)] : []);

  window.RBC_SAMPLES = [
    { label: "A: 81 F, hip fracture day 1 after hemiarthroplasty, known CAD, Hb 76, no symptoms",
      sit: {}, expect: { thr: 80, level: "give" },
      build: (now) => ({ patient: pt(81, "female"), encounter: enc(2),
        conditions: [cond("Fracture of neck of femur, right", "S72.0"), cond("Coronary artery disease", "I25.1"), cond("Hypertension")],
        obs: hbs(now, [[112, 50], [94, 26], [76, 4]]).concat(vitals(now, { hr: 92 }), chem(now, { ferr: 210, tsat: 18 })),
        medreqs: [req("Enoxaparin 40 mg subcut daily"), req("Aspirin 81 mg PO daily"), req("Hydromorphone 0.5 mg PO q4h PRN")] }) },
    { label: "B: 64 M, pneumonia, no heart disease, Hb 74, room air, no symptoms: don't transfuse, treat iron",
      sit: {}, expect: { thr: 70, level: "watch" },
      build: (now) => ({ patient: pt(64, "male"), encounter: enc(3),
        conditions: [cond("Community-acquired pneumonia", "J18.9"), cond("Type 2 diabetes", "E11.9")],
        obs: hbs(now, [[82, 70], [78, 40], [74, 6]]).concat(vitals(now, { hr: 88 }), chem(now, { mcv: 76, ferr: 14, tsat: 6, retic: 38 })),
        medreqs: [req("Ceftriaxone 1 g IV daily"), req("Metformin 500 mg PO BID")] }) },
    { label: "C: 73 M, NSTEMI this admission, Hb 88 (troponin up), no chest pain now",
      sit: {}, expect: { thr: 100, level: "give" },
      build: (now) => ({ patient: pt(73, "male"), encounter: enc(1),
        conditions: [cond("NSTEMI", "I21.4"), cond("Chronic kidney disease stage 3", "N18.3")],
        obs: hbs(now, [[96, 30], [88, 5]]).concat(vitals(now, { hr: 78 }), chem(now, { cr: 150, trop: 2400, ferr: 60, tsat: 12 })),
        medreqs: [req("Aspirin 81 mg PO daily"), req("Ticagrelor 90 mg PO BID"), req("Heparin infusion per ACS nomogram"), req("Atorvastatin 80 mg PO daily")] }) },
    { label: "D: 58 M, upper GI bleed, melena, Hb 68 falling from 104, HR 118: actively bleeding",
      sit: { bleeding: true }, expect: { level: "urgent" },
      build: (now) => ({ patient: pt(58, "male"), encounter: enc(0.4),
        conditions: [cond("Upper gastrointestinal hemorrhage", "K92.2"), cond("Alcohol use disorder")],
        obs: hbs(now, [[104, 10], [86, 5], [68, 1]]).concat(vitals(now, { hr: 118, sbp: 94 }), chem(now, {})),
        medreqs: [req("Pantoprazole 80 mg IV bolus then 8 mg/h"), req("Apixaban 5 mg PO BID", "on-hold")] }) },
    { label: "E: 84 F, metastatic pancreatic cancer, comfort-focused care, Hb 66, no symptoms",
      sit: {}, expect: { level: "not" },
      build: (now) => ({ patient: pt(84, "female"), encounter: enc(5),
        conditions: [cond("Pancreatic adenocarcinoma, metastatic", "C25.9"), cond("Palliative care encounter", "Z51.5")],
        obs: hbs(now, [[72, 96], [66, 8]]).concat(vitals(now, {}), chem(now, {})),
        medreqs: [req("Hydromorphone 1 mg subcut q2h PRN"), req("Dexamethasone 4 mg PO daily")] }) },
    { label: "F: 70 M, CLL on bendamustine-rituximab, Hb 66, tired: needs irradiated cells",
      sit: {}, expect: { thr: 70, level: "give", irr: true },
      build: (now) => ({ patient: pt(70, "male"), encounter: enc(2),
        conditions: [cond("Chronic lymphocytic leukemia", "C91.1"), cond("Febrile neutropenia")],
        obs: hbs(now, [[74, 50], [66, 6]]).concat(vitals(now, {}), chem(now, { plt: 48, ldh: 310, hapto: 0.9 })),
        medreqs: [req("Bendamustine 70 mg/m2 IV days 1-2 q28 days"), req("Rituximab 375 mg/m2 IV q28 days"), req("Piperacillin-tazobactam 4.5 g IV q6h")] }) },
    { label: "G: 61 M, cirrhosis, variceal bleed banded yesterday, now stable, Hb 76",
      sit: {}, expect: { thr: 70, level: "not" },
      build: (now) => ({ patient: pt(61, "male"), encounter: enc(2),
        conditions: [cond("Esophageal varices with bleeding", "I85.11"), cond("Alcoholic cirrhosis of liver", "K70.30")],
        obs: hbs(now, [[70, 30], [78, 18], [76, 4]]).concat(vitals(now, { hr: 86, sbp: 108 }), chem(now, { plt: 74 })),
        medreqs: [req("Octreotide 50 mcg/h IV infusion"), req("Ceftriaxone 1 g IV daily"), req("Pantoprazole 40 mg IV BID")] }) },
    { label: "H: 86 F, heart failure (HFrEF) on 2 L O2, eGFR 25, Hb 74: transfuse slowly (TACO risk)",
      sit: {}, expect: { thr: 80, level: "give", taco: true },
      build: (now) => ({ patient: pt(86, "female"), encounter: enc(4),
        conditions: [cond("Heart failure with reduced ejection fraction", "I50.2"), cond("Chronic kidney disease stage 4", "N18.4"), cond("Atrial fibrillation")],
        obs: hbs(now, [[86, 90], [79, 40], [74, 5]]).concat(vitals(now, { flow: 2, spo2: 93 }), chem(now, { cr: 160, ferr: 45, tsat: 11 })),
        medreqs: [req("Furosemide 40 mg IV BID"), req("Apixaban 2.5 mg PO BID"), req("Bisoprolol 2.5 mg PO daily")] }) }];
})();
