/* Made-up patients for the Withdrawal tab (no real data). build(now) returns raw FHIR-like resources for WdChart.parse. */
(function () {
  const H = 36e5;
  const obs = (now, name, v, unit, hAgo, cat) => ({ resourceType: "Observation", status: "final", code: { text: name }, valueQuantity: { value: v, unit }, effectiveDateTime: new Date(now - hAgo * H).toISOString(), category: [{ text: cat || "laboratory" }] });
  const txt = (now, name, s, hAgo) => ({ resourceType: "Observation", status: "final", code: { text: name }, valueString: s, effectiveDateTime: new Date(now - hAgo * H).toISOString() });
  const med = (t) => ({ resourceType: "MedicationRequest", status: "active", medicationCodeableConcept: { text: t } });
  const cond = (t) => ({ resourceType: "Condition", code: { text: t } });
  const pt = (now, age, sex) => ({ resourceType: "Patient", gender: sex, birthDate: new Date(now - age * 365.25 * 864e5).toISOString().slice(0, 10), name: [{ text: "Test Patient" }] });
  const S = [
    { label: "58M, heavy drinker, prior DTs, admitted with pneumonia (alcohol)", sit: { used: { etoh: true, nicotine: true }, hours: { etoh: 30 }, pawss: { prevWd: true, prevDt: true, blackout: true, autonomic: true }, ciwa: { nv: 2, tremor: 4, sweat: 3, anx: 3, agit: 2, tact: 1, aud: 0, vis: 1, head: 2, orient: 0 } },
      build: (now) => ({ patient: pt(now, 58, "male"), obs: [obs(now, "Ethanol", 12, "mmol/L", 26), obs(now, "Magnesium", 0.58, "mmol/L", 6), obs(now, "Potassium", 3.2, "mmol/L", 6), obs(now, "Phosphate", 0.62, "mmol/L", 6), obs(now, "Glucose", 6.1, "mmol/L", 6), obs(now, "Platelets", 88, "10*9/L", 6), obs(now, "Heart rate", 118, "/min", 1, "vital-signs")],
        medreqs: [med("thiamine 100 mg PO daily"), med("ceftriaxone 1 g IV q24h")], conditions: [cond("Alcohol use disorder, severe"), cond("Delirium tremens 2023"), cond("Tobacco use")] }) },
    { label: "34F, fentanyl smoker, not on OAT, cellulitis (opioids + xylazine)", sit: { used: { opioid: true, xylazine: true, stim: true }, hours: { opioid: 14, xylazine: 14, stim: 30 }, cows: { hr: 1, sweat: 2, restless: 3, pupil: 2, ache: 2, nose: 2, gi: 2, tremor: 1, yawn: 2, anx: 2, goose: 3 } },
      build: (now) => ({ patient: pt(now, 34, "female"), obs: [txt(now, "Fentanyl, urine", "Positive", 10), txt(now, "Amphetamine screen, urine", "Positive", 10), txt(now, "Benzodiazepine screen, urine", "Negative", 10), obs(now, "Creatine kinase", 1200, "U/L", 8), obs(now, "QTc interval", 448, "ms", 9)],
        medreqs: [med("cefazolin 2 g IV q8h")], conditions: [cond("Opioid use disorder"), cond("Methamphetamine use")] }) },
    { label: "41M, GHB every 2 h around the clock, last dose 5 h ago (GHB)", sit: { used: { ghb: true, stim: true }, hours: { ghb: 5, stim: 20 } },
      build: (now) => ({ patient: pt(now, 41, "male"), obs: [obs(now, "Creatine kinase", 6400, "U/L", 2), obs(now, "Temperature", 38.4, "Cel", 1, "vital-signs"), obs(now, "Heart rate", 126, "/min", 1, "vital-signs")], medreqs: [], conditions: [cond("GHB dependence")] }) },
    { label: "72F, on methadone and clonazepam, hip fracture (OAT + benzo)", sit: { used: { opioid: true, benzo: true }, hours: { opioid: 20, benzo: 36 } },
      build: (now) => ({ patient: pt(now, 72, "female"), obs: [obs(now, "QTc", 512, "ms", 12), obs(now, "Magnesium", 0.74, "mmol/L", 8)],
        medreqs: [med("methadone 60 mg PO daily (witnessed)"), med("clonazepam 1 mg PO BID")], conditions: [cond("Opioid use disorder on methadone"), cond("Obstructive sleep apnea"), cond("COPD")] }) }
  ];
  if (typeof module !== "undefined" && module.exports) module.exports = S; else window.WD_SAMPLES = S;
})();
