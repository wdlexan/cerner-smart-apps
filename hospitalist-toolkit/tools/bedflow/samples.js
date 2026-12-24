/* Made-up patients only. Dates are relative to today so the severity colours stay meaningful. */
(function (root) {
  "use strict";
  const iso = (now, days) => { const d = new Date(now - days * 864e5); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

  function census(now) {
    now = now || Date.now();
    const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
    const rows = [
      ["bed", "patient", "age", "sex", "admit", "diagnosis", "blocker", "since", "vitals", "home"],
      ["401A", "A.B.", 74, "M", iso(now, 4), "Community-acquired pneumonia", "IV ceftriaxone day 3 of 5", iso(now, 2), "T 37.1 HR 84 BP 128/74 RR 18 SpO2 94% RA", "lives with spouse, home confirmed"],
      ["401B", "C.D.", 81, "F", iso(now, 6), "Syncope", "awaiting echo", iso(now, 3), "T 36.7 HR 72 BP 134/80 RR 16 SpO2 96% RA", ""],
      ["402A", "E.F.", 68, "M", iso(now, 5), "Heart failure", "IV furosemide, ongoing diuresis", iso(now, 1), "T 36.6 HR 92 BP 112/70 RR 20 SpO2 92% 1 L NP", ""],
      ["403A", "G.H.", 59, "F", iso(now, 3), "Upper GI bleed", "GI consult pending; CT done", iso(now, 1), "T 36.9 HR 88 BP 118/72 RR 16 SpO2 97% RA", ""],
      ["404A", "J.K.", 86, "F", iso(now, 11), "Fall, deconditioning", "medically ready, awaiting walker and home support", iso(now, 4), "T 36.5 HR 70 BP 138/78 RR 16 SpO2 95% RA", "lives alone"],
      ["405A", "L.M.", 77, "M", iso(now, 2), "COPD exacerbation", "PT/OT assessment requested", iso(now, 0), "T 36.8 HR 96 BP 126/76 RR 22 SpO2 90% 2 L NP", ""],
      ["406A", "N.P.", 63, "M", iso(now, 8), "Cellulitis, resolved", "medically stable for discharge", iso(now, 2), "T 36.6 HR 76 BP 130/82 RR 14 SpO2 98% RA", ""],
      ["407A", "R.S.", 70, "F", iso(now, 1), "Sepsis, urinary source", "IV pip-tazo; cultures pending; ICU step-down transfer today", iso(now, 0), "T 38.6 HR 116 BP 96/58 RR 24 SpO2 93% 3 L NP", ""],
    ];
    return rows.map((r) => r.map(q).join(",")).join("\n");
  }

  function bundle(now) {
    now = now || Date.now();
    const at = (days) => new Date(now - days * 864e5).toISOString();
    const subject = { reference: "Patient/demo-1" };
    const vital = (code, value) => ({ resource: { resourceType: "Observation", status: "final", subject, effectiveDateTime: at(0), code: { coding: [{ system: "http://loinc.org", code }] }, valueQuantity: { value } } });
    return { resourceType: "Bundle", type: "collection", entry: [
      { resource: { resourceType: "Patient", id: "demo-1", name: [{ family: "Zephyr", given: ["Test"] }], gender: "female", birthDate: "1950-03-01" } },
      { resource: { resourceType: "Encounter", status: "in-progress", subject, period: { start: at(3) }, location: [{ location: { display: "408B" } }] } },
      { resource: { resourceType: "Condition", subject, clinicalStatus: { coding: [{ code: "active" }] }, code: { text: "Pyelonephritis" } } },
      { resource: { resourceType: "MedicationRequest", status: "active", subject, authoredOn: at(2), medicationCodeableConcept: { text: "ceftriaxone 1 g" }, dosageInstruction: [{ route: { text: "IV" } }] } },
      vital("8867-4", 82), vital("8480-6", 122), vital("9279-1", 16), vital("59408-5", 97), vital("8310-5", 37.0),
    ] };
  }

  root.BedFlowSamples = { census, bundle };
  if (typeof module !== "undefined" && module.exports) module.exports = root.BedFlowSamples;
})(typeof window !== "undefined" ? window : globalThis);
