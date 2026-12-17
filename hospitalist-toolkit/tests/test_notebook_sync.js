/* node tests/test_notebook_sync.js : a Rounding notebook patient's pasted labs reach the chart tabs' lab fields (Electrolytes as the example),
   and the toolkit follows the notebook's open patient (test mode switches; a Cerner launch only offers). */
const ss = {}, ls = {};
global.sessionStorage = { getItem: (k) => (k in ss ? ss[k] : null), setItem: (k, v) => (ss[k] = String(v)), removeItem: (k) => delete ss[k] };
global.localStorage = { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => (ls[k] = String(v)) };
global.window = global;
let barShown = false;
global.document = { body: null, addEventListener() {}, querySelectorAll: () => [], getElementById: (id) => (id === "nboffer" && barShown ? { remove: () => (barShown = false) } : null),
  querySelector: (q) => (q === "header" ? { appendChild: () => (barShown = true) } : null), createElement: () => ({ style: {}, querySelector: () => ({}) }) };
require("../pdf-extract.js"); require("../pdf-overlay.js");
global.TOOLS = [{ key: "lytes" }, { key: "round" }, { key: "aki" }, { key: "plist" }]; global.OWN_PATIENTS = ["round", "plist"]; global.TAB_KEY = "toolkit-tab";
require("../notebook-open.js");
const C = require("../tools/lytes/chart.js"), T = window.__pdfOverlayTest;
let fail = 0; const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? " | " + JSON.stringify(x).slice(0, 300) : "")); };

// a made-up patient shaped like the user's screenshot: labs as the notebook stores them (Cerner names, "Level" suffix)
const L = (name, value, unit, flag) => ({ name, value, unit, flag: flag || "", date: "2026-11-23", time: "04:25" });
const pt = { id: "abc123", name: "Testpatient, Anna", age: "35", sex: "F", admitDate: "2026-11-23", status: "active",
  labs: [L("WBC", "2.6", "x10*9/L", "Low"), L("Hemoglobin", "131", "g/L", "Low"), L("Platelet Count", "117", "x10*9/L", "Low"), L("Sodium Level", "141", "mmol/L"),
    L("Potassium Level", "3.5", "mmol/L"), L("Chloride Level", "103", "mmol/L"), L("Carbon Dioxide Total", "31", "mmol/L"), L("Creatinine Level", "83", "umol/L"),
    L("C Reactive Protein", "32.5", "mg/L", "High"), Object.assign(L("Glucose Level Random", "5", "mmol/L"), { date: "2026-11-22", time: "10:06" })],
  admission: { meds: [{ name: "ondansetron", dose: "4 mg", route: "IV", freq: "q8h PRN", group: "Inpatient" }], raw: "Hyperemesis" }, notes: [] };
ls["rounding-notebook-v1"] = JSON.stringify({ cur: pt.id, patients: [pt] });

const NB = window.__nbTest;
ok("nbOpen finds the notebook's open patient", NB.nbOpen() && NB.nbOpen().id === "abc123");
const { id } = NB.build(pt);
ok("notebook patient id", id === "pdfpt-nb-abc123");
const st = JSON.parse(ss["pdfimport:" + id]);
const labs = st.items.filter((r) => r.resourceType === "Observation");
ok("all 10 notebook labs became chart lab results", labs.length === 10, labs.map((r) => r.code && r.code.text));

// what the Electrolytes tab gets when it searches the chart for labs
const res = T.localResult("Observation?patient=" + id + "&category=laboratory&date=ge2026-11-01", { flat: true }, st, id);
const f = C.parse({ patient: st.patient, obs: res, medreqs: st.items.filter((r) => r.resourceType === "MedicationRequest") }, { now: new Date("2026-11-29T09:00:00").getTime() });
const last = (k) => (f.c[k].length ? f.c[k][f.c[k].length - 1].v : null);
ok("Electrolytes: potassium 3.5", last("K") === 3.5, f.c.K);
ok("Electrolytes: creatinine 83 (for eGFR)", last("creatinine") === 83, f.c.creatinine);
ok("Electrolytes: total CO2 31", last("tCO2") === 31, f.c.tCO2);
ok("Electrolytes: sodium 141", last("Na") === 141);
ok("Electrolytes: glucose 5", last("glucose") === 5);
ok("Electrolytes: age 35 and female (eGFR)", f.age >= 34 && f.age <= 35 && f.sex === "female", [f.age, f.sex]);
ok("Electrolytes: no Mg / PO4 / Ca (not drawn)", !f.c.Mg.length && !f.c.phos.length && !f.c.Ca.length);
ok("Electrolytes: ondansetron in the med list", f.medNames.some((m) => /ondansetron/i.test(m)), f.medNames);

// sync: test mode follows the notebook patient
let switched = null; window.TK = { patientId: "12724066", switchPatient: (x) => (switched = x) };
ss["toolkit-test"] = "1";
window.TKSyncNotebook("round"); ok("notebook tab itself never switches", switched === null);
window.TKSyncNotebook("lytes"); ok("test mode: opening Electrolytes switches to the notebook patient", switched === id);
ok("test mode: remembers Electrolytes as the tab to reopen", ls["toolkit-tab"] === "lytes");
switched = null; window.TKSyncNotebook("lytes"); ok("loop guard stops a repeat switch", switched === null);
// already on the notebook patient: nothing to do unless the notebook changed
window.TK.patientId = id; delete ss["nb-switch-guard"];
window.TKSyncNotebook("lytes"); ok("same patient, unchanged: no switch", switched === null);
const before = ss["nb-active-sig"];
pt.labs.push(L("Magnesium Level", "0.62", "mmol/L", "Low")); ls["rounding-notebook-v1"] = JSON.stringify({ cur: pt.id, patients: [pt] });
window.TKSyncNotebook("lytes");
ok("new Mg pasted in the notebook: copy refreshed", ss["nb-active-sig"] !== before && switched === null);
const st2 = JSON.parse(ss["pdfimport:" + id]);
const f2 = C.parse({ patient: st2.patient, obs: T.localResult("Observation?patient=" + id + "&category=laboratory", { flat: true }, st2, id) }, { now: new Date("2026-11-29T09:00:00").getTime() });
ok("Electrolytes now sees magnesium 0.62", f2.c.Mg.length === 1 && f2.c.Mg[0].v === 0.62, f2.c.Mg);
// a different notebook patient picked while already following the notebook: follow it
const pt2 = Object.assign({}, pt, { id: "zzz9", name: "Other, Person" }); ls["rounding-notebook-v1"] = JSON.stringify({ cur: "zzz9", patients: [pt, pt2] });
window.TKSyncNotebook("aki"); ok("following the notebook: new notebook patient is followed", switched === "pdfpt-nb-zzz9");

// real Cerner launch: never switch silently, offer instead
delete ss["toolkit-test"]; delete ss["nb-switch-guard"]; switched = null; window.TK.patientId = "12724066";
window.TKSyncNotebook("lytes"); ok("Cerner patient: no silent switch", switched === null);
ok("Cerner patient: offer bar shown", barShown === true);
window.TKSyncNotebook("plist"); ok("offer bar hidden on list tabs", barShown === false);
ss["nb-offer-dismissed"] = JSON.stringify(["zzz9"]); window.TKSyncNotebook("lytes"); ok("dismissed offer stays hidden for that patient", barShown === false);

// COVID tab on a notebook patient: labs, the PCR, oxygen and dialysis from the notebook reach it (made-up patient)
{ const CV = require("../tools/covid/chart.js"), CR = require("../tools/covid/rules.js");
  const hd = { id: "hd1", name: "Testperson, Dialysis", age: "60", sex: "F", admitDate: "2026-11-28", status: "active",
    labs: [L("C Reactive Protein", "96", "mg/L", "High"), L("Ferritin", "1200", "ug/L", "High"), L("Creatinine Level", "640", "umol/L", "High"), L("Lymphocytes", "0.6", "x10*9/L"), L("SARS-CoV-2 PCR", "Detected", "", "Abnormal")].map((l) => Object.assign(l, { date: "2026-11-28" })),
    admission: { raw: "60F with COVID-19 pneumonia.\nPast medical history:\nEnd stage renal disease on hemodialysis\nType 2 diabetes\n\nExam: SpO2 92% on 4 L NP. CXR bilateral infiltrates.", meds: [{ name: "Heparin", dose: "5000 units", route: "subcut", freq: "BID", group: "Inpatient" }] }, notes: [] };
  const { id: hid } = NB.build(hd), sth = JSON.parse(ss["pdfimport:" + hid]), q = (u) => T.localResult(u, { flat: true }, sth, hid);
  const fc = CV.parse({ patient: sth.patient, obs: q("Observation?patient=" + hid + "&category=vital-signs").concat(q("Observation?patient=" + hid + "&category=laboratory")), medreqs: q("MedicationRequest?patient=" + hid), conditions: q("Condition?patient=" + hid) }, { now: new Date("2026-11-29T09:00:00").getTime() });
  ok("COVID tab: CRP 96 and ferritin 1200", fc.l.crp && fc.l.crp[0].v === 96 && fc.l.ferritin && fc.l.ferritin[0].v === 1200, fc.l);
  ok("COVID tab: positive SARS-CoV-2 PCR", !!fc.firstPos, fc.tests);
  ok("COVID tab: O2 4 L/min from the admission note", fc.v.flow && fc.v.flow[0].v === 4, fc.v);
  ok("COVID tab: ESRD / dialysis on the problem list", !!fc.prob.esrd, fc.probText);
  ok("COVID tab: heparin prophylaxis seen", fc.cls.proph.length === 1, fc.cls);
  ok("COVID: 4 L for COVID -> severe, no remdesivir", CR.severity({ o2: "lowflow", flow: 4, symptomatic: true, cause: "covid" }).level === "severe"); }
// Echo report pasted in the notebook's Imaging tab reaches the chart copy as a document the Aortic stenosis tab can find
{ const ep = { id: "echo1", name: "Testperson, Echo", age: "80", sex: "M", admitDate: "2026-11-28", status: "active", labs: [], admission: { raw: "", meds: [] }, notes: [],
    imaging: [{ date: "2026-11-27", exam: "Echocardiogram TTE", mod: "Echo", impression: "Severe aortic stenosis, Vmax 4.4 m/s, mean gradient 46 mmHg, AVA 0.72 cm2.", text: "Echo report\nVmax 4.4 m/s MG 46 mmHg AVA 0.72 cm2" },
      { date: "2026-11-26", exam: "CT Chest", mod: "CT", impression: "Clear.", text: "CT chest clear" }] };
  const { id: eid } = NB.build(ep), est = JSON.parse(ss["pdfimport:" + eid]), docs = est.items.filter((r) => r.resourceType === "DocumentReference");
  const ed = docs.find((d) => /echo/i.test((d.type && d.type.text || "") + " " + (d.description || "")));
  ok("imaging echo copied as an Echo report document", !!ed, docs.map((d) => d.description));
  ok("echo document text has the AVA", ed && Buffer.from(ed.content[0].attachment.data, "base64").toString().includes("0.72"), ed);
  ok("non-echo imaging (CT) not copied as an echo document", docs.filter((d) => /echo/i.test(d.description || "")).length === 1);
  const s1 = NB.sig(ep); ep.imaging[0].text += " edited"; ok("editing the echo in Imaging changes the sync fingerprint", NB.sig(ep) !== s1);
}
// TKFhirData (diagnosis-template auto-fill): only this notebook patient's own chart data is ever returned
(async () => {
  const okAsync = ok;
  const resp = (u) => /^Observation.*category=laboratory/.test(u) ? [{ resourceType: "Observation", status: "final", code: { coding: [{ code: "2823-3" }] }, valueQuantity: { value: 4.1, unit: "mmol/L" }, effectiveDateTime: "2026-12-02T05:00:00Z" }, { resourceType: "Observation", code: { text: "x" }, valueString: "skip me" }]
    : /^MedicationRequest/.test(u) ? [{ resourceType: "MedicationRequest", status: "active", medicationCodeableConcept: { text: "ramipril 5 mg" } }, { resourceType: "MedicationRequest", status: "stopped", medicationCodeableConcept: { text: "old" } }]
    : /^Condition/.test(u) ? [{ resourceType: "Condition", category: [{ coding: [{ code: "problem-list-item" }] }], clinicalStatus: { coding: [{ code: "active" }] }, code: { text: "Paroxysmal AF" } },
      { resourceType: "Condition", category: [{ coding: [{ code: "problem-list-item" }] }], clinicalStatus: { coding: [{ code: "resolved" }] }, code: { text: "Old pneumonia" } },
      { resourceType: "Condition", category: [{ coding: [{ code: "encounter-diagnosis" }] }], code: { text: "Encounter dx" } }] : [];
  const client = (id, ident) => { let calls = 0; return { calls: () => calls, patient: { id, read: async () => ({ identifier: ident || [] }) }, request: async (u) => { calls++; return resp(u); } }; };
  let c = client("pdfpt-nb-abc123"); window.CONSULT_CTX = { client: c };
  let d = await window.TKFhirData({ id: "abc123" });
  okAsync("TKFhirData: the notebook patient's own copy returns observations (quantities only) and active meds", d.observations.length === 1 && d.meds.length === 1 && d.meds[0].medicationCodeableConcept.text === "ramipril 5 mg", d);
  okAsync("TKFhirData: active problem-list Conditions only (resolved / encounter diagnoses skipped)", d.conditions && d.conditions.length === 1 && d.conditions[0].text === "Paroxysmal AF", d.conditions);
  window.CONSULT_CTX = { client: client("pdfpt-nb-other") }; d = await window.TKFhirData({ id: "abc123" });
  okAsync("TKFhirData: a different notebook patient's copy returns nothing", d.observations.length === 0 && d.meds.length === 0 && d.source === "none", d);
  c = client("12345", [{ value: "9876543210" }]); window.CONSULT_CTX = { client: c };
  d = await window.TKFhirData({ id: "abc123", mrn: "", phn: "9876 543 210" });
  okAsync("TKFhirData: a Cerner chart with the same PHN is returned", d.observations.length === 1 && d.source === "cerner", d);
  const n = c.calls(); await window.TKFhirData({ id: "abc123", phn: "9876543210" });
  okAsync("TKFhirData: a Cerner chart is cached (no new requests)", c.calls() === n, [n, c.calls()]);
  window.CONSULT_CTX = { client: client("67890", [{ value: "1111111111" }]) }; d = await window.TKFhirData({ id: "abc123", phn: "9876543210" });
  okAsync("TKFhirData: a Cerner chart for another person returns nothing", d.observations.length === 0 && d.source === "none", d);
  d = await window.TKFhirData({ id: "abc123" });
  okAsync("TKFhirData: a notebook patient with no MRN / PHN cannot be matched to a Cerner chart", d.source === "none", d);
  // Add / Switch to Cerner Patient: TKCernerPatient demographics + fhirPatientId link
  const nancy = { id: "nancy-1", gender: "female", birthDate: "1950-03-04", name: [{ use: "official", given: ["Nancy"], family: "Patch" }], identifier: [{ type: { coding: [{ code: "MR" }] }, value: "700123" }] };
  window.CONSULT_CTX = { client: { patient: { id: "nancy-1", read: async () => nancy }, request: async (u) => (/^Observation/.test(u) ? [{ resourceType: "Observation", code: { coding: [{ code: "2132-9" }] }, valueQuantity: { value: 300, unit: "pg/mL" }, effectiveDateTime: "2026-12-01T09:00:00Z" }] : []) } };
  const cp = await window.TKCernerPatient();
  okAsync("TKCernerPatient: name, DOB, MRN, sex from client.patient.read()", cp && cp.id === "nancy-1" && cp.name === "Nancy Patch" && cp.dob === "1950-03-04" && cp.mrn === "700123" && cp.sex === "F", cp);
  okAsync("TKCernerPatient: a local notebook copy is not a Cerner patient", (window.CONSULT_CTX = { client: client("pdfpt-nb-abc123") }, (await window.TKCernerPatient()) === null));
  window.CONSULT_CTX = { client: { patient: { id: "nancy-1", read: async () => nancy }, request: async () => [] } };
  d = await window.TKFhirData({ id: "np1" });
  okAsync("TKFhirData: unlinked patient without MRN / PHN still returns nothing", d.source === "none", d);
  ls["rounding-notebook-v1"] = JSON.stringify({ cur: "np1", patients: [{ id: "np1", name: "Patch, Nancy", fhirPatientId: "nancy-1" }] });
  d = await window.TKFhirData({ id: "np1" });
  okAsync("TKFhirData: a patient linked by fhirPatientId matches the live chart (no MRN needed)", d.source === "cerner", d);
  const lk = await window.TKFhirLabLookup({ id: "np1" }, [{ key: "b12", loinc: ["2132-9"] }]);
  okAsync("TKFhirLabLookup: linked patient gets live Observations", !!lk && Array.isArray(lk.b12));
  ls["rounding-notebook-v1"] = JSON.stringify({ cur: "np2", patients: [{ id: "np2", name: "Other", fhirPatientId: "someone-else" }] });
  okAsync("TKFhirLabLookup: a patient linked to a different chart gets null", (await window.TKFhirLabLookup({ id: "np2" }, [{ key: "b12", loinc: ["2132-9"] }])) === null);
  // batched prior-lab query: one request, date filter, bounded size, cache, chunked parallel fallback
  const reqs = []; let reject = false, fullPage = false;
  const mk = (id) => ({ patient: { id, read: async () => ({ identifier: [] }) }, request: async (u, o) => { reqs.push({ u, o }); if (reject && /code=([^&]*,){6,}/.test(u)) throw new Error("414");
    const m = /code=([^&]*)/.exec(u), codes = decodeURIComponent(m[1]).split(",").map((x) => x.split("|")[1]);
    const mkO = (c, v, dt) => ({ resourceType: "Observation", status: "final", code: { coding: [{ system: "http://loinc.org", code: c }] }, valueQuantity: { value: v, unit: "u" }, effectiveDateTime: dt });
    const out = []; if (codes.indexOf("2132-9") >= 0) { out.push(mkO("2132-9", 250, "2026-11-01T08:00:00Z"), mkO("2132-9", 300, "2026-12-10T08:00:00Z")); }
    if (!fullPage && codes.indexOf("3016-3") >= 0) out.push(mkO("3016-3", 2.1, "2026-12-12T08:00:00Z")); if (fullPage && codes.length > 6) while (out.length < 50) out.push(mkO("2132-9", 1, "2026-12-01T00:00:00Z")); return out; } });
  ls["rounding-notebook-v1"] = JSON.stringify({ cur: "np3", patients: [{ id: "np3", fhirPatientId: "lb-1" }] });
  const T3 = [{ key: "b12", loinc: ["2132-9"] }, { key: "tsh", loinc: ["3016-3", "11580-8"] }, { key: "ferritin", loinc: ["2276-4"] }];
  window.CONSULT_CTX = { client: mk("lb-1") }; let lb = await window.TKFhirLabLookup({ id: "np3" }, T3, { days: 90 });
  const q0 = reqs[0] && reqs[0].u;
  okAsync("lookback: 3 tests = ONE batched request (comma codes, date >=, sort, count, 2-page cap)", reqs.length === 1 && /code=[^&]*%7C2132-9,[^&]*3016-3,[^&]*11580-8,[^&]*2276-4/.test(q0) && /&date=ge\d{4}-\d{2}-\d{2}/.test(q0) && /_sort=-date&_count=50$/.test(q0) && reqs[0].o.pageLimit === 2, reqs);
  okAsync("lookback: results grouped per test, newest first", lb.b12.length === 2 && lb.b12[0].valueQuantity.value === 300 && lb.tsh.length === 1 && lb.ferritin.length === 0, lb);
  lb = await window.TKFhirLabLookup({ id: "np3" }, T3, { days: 90 });
  okAsync("lookback: repeat check on the same patient = 0 network requests", reqs.length === 1 && lb.b12.length === 2, reqs.length);
  await window.TKFhirLabLookup({ id: "np3" }, T3, { days: 90, force: true });
  okAsync("lookback: Re-check chart (force) asks again", reqs.length === 2, reqs.length);
  await window.TKFhirLabLookup({ id: "np3" }, T3, { days: 30 });
  okAsync("lookback: a different window is its own cache entry", reqs.length === 3 && /date=ge/.test(reqs[2].u));
  reqs.length = 0; reject = true; window.CONSULT_CTX = { client: mk("lb-1") }; window.__lbQuery.cache = {};
  const many = Array.from({ length: 9 }, (_, i) => ({ key: "t" + i, loinc: ["L" + i + "a", "L" + i + "b"] })).concat(T3);
  lb = await window.TKFhirLabLookup({ id: "np3" }, many, { days: 90 });
  okAsync("lookback: rejected long list falls back to parallel chunks of <= 6 codes", reqs.length >= 3 && reqs.slice(1).every((r) => (decodeURIComponent(r.u).match(/loinc\.org\|/g) || []).length <= 6) && lb.b12.length === 2, reqs.length);
  reject = false; reqs.length = 0; fullPage = true; window.__lbQuery.cache = {};
  await window.TKFhirLabLookup({ id: "np3" }, T3.concat(many), { days: 90 });
  okAsync("lookback: a full page re-asks only the empty tests' codes", reqs.length >= 2 && !/2132-9/.test(decodeURIComponent(reqs[1].u)), reqs.map((r) => r.u.length));
  fullPage = false; reqs.length = 0; window.CONSULT_CTX = { client: mk("lb-2") };
  ls["rounding-notebook-v1"] = JSON.stringify({ cur: "np3", patients: [{ id: "np3", fhirPatientId: "lb-2" }] });
  await window.TKFhirLabLookup({ id: "np3" }, T3, { days: 90 });
  okAsync("lookback: patient switch clears the cache", reqs.length === 1 && Object.keys(window.__lbQuery.cache).every((k) => k.indexOf("lb-2|") === 0), Object.keys(window.__lbQuery.cache));
  window.CONSULT_CTX = undefined; d = await window.TKFhirData({ id: "abc123" });
  okAsync("TKFhirData: no toolkit client returns nothing", d.source === "none");
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();

