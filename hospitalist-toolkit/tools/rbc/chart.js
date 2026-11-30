/* Chart reading for the red cell transfusion tab. READ-ONLY. parse() turns FHIR resources into plain facts; gather() fetches them.
   Matched by LOINC code and then by NAME (UNVERIFIED): something not found here may still be in the chart. Hb in g/L. */
(function () {
  const DAY = 864e5;
  const label = (cc) => (cc && (cc.text || (cc.coding || []).map((c) => c.display).find(Boolean))) || "";
  const codes = (cc) => ((cc && cc.coding) || []).map((c) => String(c.code || ""));
  const tOf = (r) => { const d = r.effectiveDateTime || (r.effectivePeriod && r.effectivePeriod.start) || r.issued || r.authoredOn || r.recordedDate || r.onsetDateTime || ""; const t = d ? new Date(d).getTime() : null; return isFinite(t) ? t : null; };
  const NOT_URINE = /urine|\bur\b|csf|fluid|stool|occult/i;

  const VITALS = [
    { id: "hr", loinc: ["8867-4"], re: /heart rate|pulse/i, not: /oxim|spo2/i }, { id: "sbp", loinc: ["8480-6"], re: /systolic/i },
    { id: "spo2", loinc: ["59408-5", "2708-6"], re: /spo2|oxygen saturation|oximetry|o2 sat/i },
    { id: "rr", loinc: ["9279-1"], re: /resp(iratory)? rate/i },
    { id: "flow", loinc: ["3151-8", "19941-4"], re: /oxygen flow|o2 flow|inhaled oxygen flow/i },
    { id: "wt", loinc: ["29463-7", "3141-9"], re: /body weight|^weight/i, conv: (v, u) => (/lb/i.test(u || "") ? v * 0.4536 : v) }];
  const LABS = [
    { id: "hb", loinc: ["718-7", "30313-1", "20509-6", "30350-3", "59260-0"], re: /h(a)?emoglobin|\bhgb\b|\bhb\b/i, not: /a1c|glyc|plasma free|urine|electrophoresis|\bf\b|fetal|carboxy|met/i, conv: (v, u) => (/g\s*\/\s*dl/i.test(u || "") || v < 25 ? v * 10 : v) },
    { id: "mcv", loinc: ["787-2", "30428-7"], re: /\bmcv\b|mean corpuscular volume/i },
    { id: "plt", loinc: ["777-3", "26515-7"], re: /platelet/i, not: /volume|mpv/i },
    { id: "ferritin", loinc: ["2276-4"], re: /ferritin/i },
    { id: "tsat", loinc: ["2502-3"], re: /transferrin sat|iron sat|\btsat\b|% saturation/i },
    { id: "iron", loinc: ["2498-4"], re: /^iron\b|serum iron/i, not: /sat|binding/i },
    { id: "retic", loinc: ["60474-4", "14196-0", "17849-1"], re: /reticulocyte/i, not: /%|percent|hemoglobin|\bchr\b/i, conv: (v, u) => (/10\*12|10\^12|t\/l/i.test(u || "") || v < 1 ? v * 1000 : v) },
    { id: "b12", loinc: ["2132-9"], re: /\bb12\b|cobalamin/i },
    { id: "folate", loinc: ["2284-8"], re: /folate|folic/i },
    { id: "ldh", loinc: ["2532-0", "14804-9"], re: /\bldh\b|lactate dehydrogenase/i },
    { id: "hapto", loinc: ["4542-7"], re: /haptoglobin/i },
    { id: "bili", loinc: ["1975-2", "14631-6"], re: /total bilirubin|bilirubin,? total|^bilirubin$/i },
    { id: "cr", loinc: ["2160-0", "38483-4"], re: /creatinine/i, not: /ratio|kinase|clearance|urine/i, conv: (v, u) => (/mg\s*\/\s*dl/i.test(u || "") ? v * 88.4 : v) },
    { id: "egfr", loinc: ["33914-3", "48642-3", "48643-1", "62238-1", "88293-6", "88294-4", "98979-8"], re: /\begfr\b|glomerular filtration/i },
    { id: "trop", loinc: ["6598-7", "10839-9", "42757-5", "67151-1", "89579-7"], re: /troponin/i },
    { id: "lactate", loinc: ["2524-7", "32693-4"], re: /lactate|lactic/i, not: /dehydrogenase/i },
    { id: "inr", loinc: ["6301-6", "34714-6"], re: /\binr\b/i }];

  const MED = {
    anticoag: /apixaban|rivaroxaban|edoxaban|dabigatran|warfarin|heparin.*(infusion|drip|nomogram|units\s*\/\s*kg)|enoxaparin\s*(1\s*mg\s*\/\s*kg|[6-9]\d|1\d\d)\s*mg|dalteparin\s*(7500|1[0-9]\d{3})|tinzaparin\s*(175|[1-2]\d{4})/i,
    antiplatelet: /aspirin|\basa\b|acetylsalicylic|clopidogrel|ticagrelor|prasugrel/i,
    iron: /ferrous|iron sucrose|ferric|venofer|monoferric|derisomaltose|ferinject|carboxymaltose|iron dextran|polysaccharide.iron|feramax|heme iron/i,
    esa: /epoetin|darbepoetin|aranesp|eprex|mircera/i, b12: /cyanocobalamin|hydroxocobalamin|vitamin b12/i, folate: /folic acid|folate/i,
    diuretic: /furosemide|lasix|bumetanide|torsemide/i, o2: /oxygen|\bo2\b|high.?flow|bipap|cpap/i,
    chemo: /cyclophosphamide|doxorubicin|cytarabine|azacitidine|decitabine|venetoclax|carboplatin|cisplatin|paclitaxel|docetaxel|gemcitabine|oxaliplatin|fluorouracil|capecitabine|bendamustine|fludarabine|lenalidomide|bortezomib|daratumumab|etoposide|irinotecan|vincristine|rituximab/i,
    rbc: /red (blood )?cell|packed (red )?cells|\bprbc\b|\brbc\b.*(unit|transfus)|blood transfusion/i };
  const PROB = {
    acs: /acute myocardial|\bstemi\b|\bnstemi\b|acute coronary|unstable angina|I21|I22|I24/i,
    cad: /coronary artery disease|ischemic heart|ischaemic heart|\bcad\b|angina|old myocardial|prior mi|history of mi|cabg|coronary stent|\bpci\b|I25|I20/i,
    hf: /heart failure|\bchf\b|\bhfref\b|\bhfpef\b|cardiomyopathy|I50/i,
    stroke: /stroke|cerebral infarct|cva\b|\btia\b|transient ischemic|I63|I64|G45/i,
    pad: /peripheral arter|peripheral vascular|claudication|I70\.2|I73\.9/i,
    hip: /fracture.*(femur|hip|neck of femur|intertrochanteric)|hip fracture|S72|arthroplasty|hip replacement|knee replacement/i,
    cardsurg: /cabg|coronary artery bypass|valve replacement|\bavr\b|\bmvr\b|cardiac surgery|sternotomy/i,
    ugib: /gi bleed|gastrointestinal hemorrhage|gastrointestinal haemorrhage|upper gi bleed|melena|melaena|hematemesis|ulcer.*(bleed|hemorrh)|K92\.[012]|K25\.[0246]|K26\.[0246]|K27\.[0246]|K28\.[0246]/i,
    varices: /varice|variceal|I85|portal hypertension|K76\.6/i, cirrhosis: /cirrho|K74|K70\.3/i,
    brain: /traumatic brain|subarachnoid|intracerebral hemorrhage|intracerebral haemorrhage|subdural|\btbi\b|S06|I60|I61|I62/i,
    heme: /leukemia|leukaemia|lymphoma|myeloma|myelodysplas|\bmds\b|aplastic|myelofibrosis|marrow failure|C8[1-9]|C9[0-6]|D46|D61/i,
    cancer: /cancer|carcinoma|malignan|metasta|neoplasm|tumou?r|C[0-7]\d/i,
    palliative: /palliative|end of life|comfort care|hospice|Z51\.5/i,
    sickle: /sickle|D57/i, ckd: /chronic kidney|\bckd\b|dialysis|esrd|N18/i,
    pregnant: /pregnan|postpartum|post-partum|O[0-9]\d|Z3[34]/i,
    sepsis: /sepsis|septic shock|A41|R65\.2/i, jw: /jehovah/i };

  function obsVal(r) { const q = r.valueQuantity; return q && q.value != null ? { v: +q.value, u: q.unit || q.code || "" } : null; }
  function medText(m) {
    let t = label(m.medicationCodeableConcept) || (m.medicationReference && m.medicationReference.display) || "";
    const di = m.dosageInstruction && m.dosageInstruction[0], dt = di && di.text;
    if (dt && t && dt.toLowerCase().includes(t.toLowerCase())) return dt.trim();
    return [t, dt].filter(Boolean).join(" ").trim();
  }
  const pick = (defs, r) => { const c = codes(r.code), n = label(r.code); return defs.find((d) => (d.loinc.length && c.some((x) => d.loinc.includes(x))) || (d.re.test(n) && !(d.not && d.not.test(n)))); };

  function parse(raw, opts) {
    const now = (opts && opts.now) || Date.now();
    const f = { v: {}, l: {}, meds: [], cls: {}, prob: {}, probText: [] };
    const p = raw.patient || {};
    f.sex = String(p.gender || "").toLowerCase();
    if (p.birthDate) f.age = Math.floor((now - new Date(p.birthDate).getTime()) / (365.25 * DAY));
    (raw.obs || []).forEach((r) => {
      if (r.status === "entered-in-error" || r.status === "cancelled") return;
      const t = tOf(r); if (t == null) return;
      if ((r.component || []).length) r.component.forEach((c) => { const q = obsVal(c), d = q && pick(VITALS, c); if (d) (f.v[d.id] = f.v[d.id] || []).push({ t, v: d.conv ? d.conv(q.v, q.u) : q.v }); });
      const q = obsVal(r); if (!q) return;
      const vd = pick(VITALS, r); if (vd) { (f.v[vd.id] = f.v[vd.id] || []).push({ t, v: vd.conv ? vd.conv(q.v, q.u) : q.v }); return; }
      const ld = pick(LABS, r); if (!ld) return;
      if (ld.id === "hb" && NOT_URINE.test(label(r.code))) return;
      if (ld.id === "retic" && /%/.test(q.u)) return;
      (f.l[ld.id] = f.l[ld.id] || []).push({ t, v: Math.round((ld.conv ? ld.conv(q.v, q.u) : q.v) * 10) / 10 });
    });
    Object.values(f.v).concat(Object.values(f.l)).forEach((a) => a.sort((x, y) => x.t - y.t));
    if (f.l.hb) f.l.hb.forEach((x) => (x.v = Math.round(x.v)));
    (raw.medreqs || []).forEach((m) => {
      if (/entered-in-error|cancelled/.test(m.status || "")) return;
      const text = medText(m).replace(/\s{2,}/g, " ").trim(); if (!text) return;
      f.meds.push({ text, status: m.status || "", t: tOf(m) });
    });
    f.active = f.meds.filter((m) => !/stopped|completed|on-hold|revoked/.test(m.status)).map((m) => m.text);
    Object.entries(MED).forEach(([k, re]) => { f.cls[k] = [...new Set(f.active.filter((x) => re.test(x)))]; });
    f.allMeds = f.meds.map((m) => m.text);
    f.rbcOrders = f.meds.filter((m) => MED.rbc.test(m.text) && m.t && now - m.t < 7 * DAY);
    (raw.conditions || []).forEach((c) => {
      if (c.clinicalStatus && /resolved|inactive|remission/.test(codes(c.clinicalStatus).join(" "))) return;
      if (c.verificationStatus && /refuted|entered-in-error/.test(codes(c.verificationStatus).join(" "))) return;
      const n = label(c.code) + " " + codes(c.code).join(" "); f.probText.push(label(c.code));
      Object.entries(PROB).forEach(([k, re]) => { if (re.test(n)) f.prob[k] = (f.prob[k] || []).concat(label(c.code)); });
    });
    if (raw.encounter && raw.encounter.period && raw.encounter.period.start) f.admitT = new Date(raw.encounter.period.start).getTime();
    return f;
  }
  const latest = (a, within, now) => { if (!a || !a.length) return null; const x = a[a.length - 1]; return within && (now || Date.now()) - x.t > within ? null : x; };
  function ckdepi(age, sex, cr) {
    if (age == null || !cr || !sex) return null; const scr = cr / 88.4, fem = sex === "female", k = fem ? 0.7 : 0.9, a = fem ? -0.241 : -0.302;
    return Math.round(142 * Math.pow(Math.min(scr / k, 1), a) * Math.pow(Math.max(scr / k, 1), -1.2) * Math.pow(0.9938, age) * (fem ? 1.012 : 1));
  }

  async function gather(client, say) {
    const pid = client.patient.id, errors = [], tell = say || (() => {});
    const iso = (t) => new Date(t).toISOString().slice(0, 10);
    async function get(url, name, pages) {
      const once = () => { let tm; return Promise.race([client.request(url, { pageLimit: pages || 1, flat: true }), new Promise((_, rej) => { tm = setTimeout(() => rej(new Error("timed out after 30 s")), 30000); })]).finally(() => clearTimeout(tm)); };
      const transient = (e) => /timed out|\b50[234]\b|Gateway|Failed to fetch|NetworkError/i.test(String((e && e.message) || e));
      try { const r = (await once().catch((e) => (transient(e) ? new Promise((ok) => setTimeout(ok, 1500)).then(once) : Promise.reject(e)))).filter((x) => x.resourceType && x.resourceType !== "OperationOutcome"); tell(`Loaded ${name} (${r.length})…`); return r; }
      catch (e) { errors.push(`${name}: ${e.message || e}`); return []; }
    }
    const s2 = iso(Date.now() - 2 * DAY), s90 = iso(Date.now() - 90 * DAY);
    const [patient, vitals, labs, medreqs, conditions, encs] = await Promise.all([
      (async () => { try { return await client.patient.read(); } catch (e) { errors.push("patient: " + (e.message || e)); return null; } })(),
      get(`Observation?patient=${pid}&category=vital-signs&date=ge${s2}&_count=200`, "vital signs (2 days)", 4),
      get(`Observation?patient=${pid}&category=laboratory&date=ge${s90}&_count=200`, "lab results (90 days)", 8),
      get(`MedicationRequest?patient=${pid}&_count=100`, "medication orders", 3),
      get(`Condition?patient=${pid}&_count=100`, "problem list", 2),
      client.encounter && client.encounter.id ? get(`Encounter?_id=${client.encounter.id}`, "encounter", 1) : Promise.resolve([])]);
    return { raw: { patient, obs: vitals.concat(labs), medreqs, conditions, encounter: encs[0] || null }, errors };
  }

  const api = { parse, gather, latest, ckdepi, MED, PROB, DAY };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.RbcChart = api;
})();
