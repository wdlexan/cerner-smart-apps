/* Sepsis / septic shock screen: node tests/test_sepsis_watch.js (from hospitalist-toolkit/) */
const SW = require("../js/sepsis-watch.js"), DX = require("../tools/dx/dx.js"), RW = require("../js/round-workflow.js");
let bad = 0; const ok = (n, c) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) bad++; };
const P = (o) => Object.assign({ id: "p1", admission: { raw: "", problems: [], meds: [] }, notes: [], noteDraft: { text: "" }, abx: [] }, o);

// 1. inline vitals
let v = SW.parseVitals("T 36.4 HR 108 BP 84/48 RR 22 SpO2 94% on RA");
ok("parses T/HR/BP/RR/SpO2/RA", v.t === 36.4 && v.hr === 108 && v.sbp === 84 && v.dbp === 48 && v.rr === 22 && v.spo2 === 94 && v.o2 && v.o2.on === false);
ok("MAP computed from BP", v.map === 60);
v = SW.parseVitals("SBP 84, MAP 58, SpO2 91% on 4L NP");
ok("SBP / MAP / O2 flow", v.sbp === 84 && v.map === 58 && v.o2.on && v.o2.flow === 4);
ok("last reading wins", SW.parseVitals("BP 130/80 earlier. Now BP 84/50").sbp === 84);
ok("RW.vitalsFromText reads SBP + MAP", RW.vitalsFromText("SBP 84 MAP 58").sbp === 84 && RW.vitalsFromText("SBP 84 MAP 58").map === 58);

// 2. record on p.vitals
const p = P({}); ok("record stores p.vitals", SW.record(p, "vitals: BP 84/48 HR 108") && p.vitals.sbp === 84 && p.vitals.hr === 108 && p.vitals.src === "note");
ok("record no-op without vitals", !SW.record(P({}), "no numbers here"));
ok("record update newer value", SW.record(p, "BP 110/70") && p.vitals.sbp === 110 && p.vitals.hr === 108);

// 3. assess
const A = SW.assess;
ok("SBP 84 + pneumonia = shock", A({ sbp: 84, infection: ["pneumonia"] }).flag === "shock");
ok("MAP 60 + UTI = shock", A({ map: 60, infection: true }).flag === "shock");
ok("SBP 95 + infection = sepsis (not shock)", A({ sbp: 95, infection: true }).flag === "sepsis");
ok("SBP 100 + infection = sepsis", A({ sbp: 100, infection: true }).flag === "sepsis");
ok("SBP 101 + infection = nothing", A({ sbp: 101, infection: true }).flag === null);
ok("SBP 95 + RR 24 (qSOFA 2) no infection = sepsis", A({ sbp: 95, rr: 24 }).flag === "sepsis");
ok("SBP 84 + qSOFA but no infection is sepsis, not shock", A({ sbp: 84, rr: 24 }).flag === "sepsis");
ok("SBP 95 + confusion + RR 18 (qSOFA 2)", A({ sbp: 95, rr: 18, mentation: true }).flag === "sepsis");
ok("SBP 95 alone = nothing", A({ sbp: 95 }).flag === null);
ok("SIRS 2 + infection + SBP 98", A({ sbp: 98, hr: 105, temp: 38.5, infection: true }).sirs === 2);
ok("normotensive febrile infection = nothing", A({ sbp: 125, hr: 105, temp: 38.5, rr: 24, infection: true }).flag === null);

// 4. evaluate on a notebook patient (pasted text)
let r = SW.evaluate(P({ admission: { raw: "HPI: pneumonia. Vitals: T 38.6 HR 112 BP 84/48 RR 24 SpO2 90% on 2L", problems: [], meds: [] } }));
ok("pasted note with pneumonia + BP 84/48 = shock", r.flag === "shock" && r.vitals.sbp === 84);
r = SW.evaluate(P({ admission: { raw: "Reason: cellulitis. BP 90/50", problems: [], meds: [] }, noteDraft: { text: "SBP 84" } }));
ok("today's draft SBP 84 beats admission BP 90/50", r.vitals.sbp === 84 && r.flag === "shock");
r = SW.evaluate(P({ admission: { raw: "SBP 84 after sedation", problems: [], meds: [{ name: "ceftriaxone 1 g", group: "Inpatient" }] } }));
ok("antibiotic order counts as suspected infection", r.flag === "shock" && /antibiotic/.test(r.infection[0]));
r = SW.evaluate(P({ admission: { raw: "SBP 84 on admission, no infection, history of pneumonia", problems: [], meds: [{ name: "doxycycline", group: "Home meds" }] } }));
ok("negated / historic / home abx: no infection", r.flag === null);
r = SW.evaluate(P({ admission: { raw: "SBP 84", problems: [], meds: [] }, abx: [{ drug: "vancomycin", stopped: true }] }));
ok("stopped abx tracker entry ignored", r.flag === null);
r = SW.evaluate(P({ admission: { raw: "UTI. SBP 80", problems: [], meds: [] } }), { fhirVitals: { sbp: 120, dbp: 70 } });
ok("chart vitals win over note text", r.vitals.sbp === 120 && r.flag === null);
r = SW.evaluate(P({ admission: { raw: "UTI", problems: [], meds: [] } }), { values: { SBP: 86 } });
ok("structured SBP value used", r.flag === "shock");

// 5. Diagnosis check bundle
const now = Date.now(), h = 36e5, iso = (t) => new Date(t).toISOString();
const ob = (loinc, name, val, unit, ago) => ({ resourceType: "Observation", status: "final", code: { coding: [{ system: "http://loinc.org", code: loinc, display: name }], text: name }, valueQuantity: { value: val, unit }, effectiveDateTime: iso(now - ago * h) });
const cond = (t) => ({ resourceType: "Condition", clinicalStatus: { coding: [{ code: "active" }] }, code: { text: t } });
const med = (n) => ({ resourceType: "MedicationRequest", status: "active", intent: "order", authoredOn: iso(now - 6 * h), medicationCodeableConcept: { text: n }, dosageInstruction: [{ text: "q24h" }] });
const run = (res) => JSON.stringify(DX.evaluate(DX.buildContext(Object.assign({ encounters: [{ resourceType: "Encounter", status: "in-progress", period: { start: iso(now - 72 * h) } }], observations: [], medRequests: [], reports: [], orders: [], conditions: [], notes: [], failed: [], pending: [] }, res), { now })));
const sbp = (v, ago) => ob("8480-6", "Systolic blood pressure", v, "mmHg", ago);
ok("DX: SBP 84 + pneumonia condition -> septic shock", /Possible septic shock/.test(run({ observations: [sbp(84, 1)], conditions: [cond("Pneumonia")] })));
ok("DX: SBP 84 + ceftriaxone -> septic shock", /Possible septic shock/.test(run({ observations: [sbp(84, 1)], medRequests: [med("ceftriaxone 1 g")] })));
ok("DX: SBP 95 + RR 24 -> possible sepsis", /Possible sepsis/.test(run({ observations: [sbp(95, 1), ob("9279-1", "Respiratory rate", 24, "/min", 1)] })));
ok("DX: SBP 84 alone -> no sepsis card", !/Possible sep/.test(run({ observations: [sbp(84, 1)] })));
ok("DX: SBP 120 + pneumonia -> no sepsis card", !/Possible sep/.test(run({ observations: [sbp(120, 1)], conditions: [cond("Pneumonia")] })));

// 6. template exists
const T = require("../js/diagnosis-templates.js").DIAGNOSIS_TEMPLATES.find((t) => t.id === "sepsis");
ok("sepsis template present with label + blanks", T && T.label === "Sepsis / Septic Shock" && /\[__\]/.test(T.body) && T.body.split("\n").every((l) => l.startsWith("- ")));
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
