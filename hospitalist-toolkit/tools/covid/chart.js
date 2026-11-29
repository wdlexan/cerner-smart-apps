/* Chart reading for the COVID-19 tab. READ-ONLY. parse() turns FHIR resources into plain facts; gather() fetches them.
   Matched by code and then by NAME (UNVERIFIED): something not found here may still be in the chart. Oxygen flow / FiO2 / device
   are read from flowsheet observations when Cerner exposes them; otherwise tick the oxygen box by hand. */
(function () {
  const DAY = 864e5;
  const label = (cc) => (cc && (cc.text || (cc.coding || []).map((c) => c.display).find(Boolean))) || "";
  const codes = (cc) => ((cc && cc.coding) || []).map((c) => String(c.code || ""));
  const tOf = (r) => { const d = r.effectiveDateTime || (r.effectivePeriod && r.effectivePeriod.start) || r.issued || r.authoredOn || r.recordedDate || r.onsetDateTime || ""; const t = d ? new Date(d).getTime() : null; return isFinite(t) ? t : null; };
  const mgdl = (f) => (v, u) => (/mg\s*\/\s*dl/i.test(u || "") ? v * f : v);
  const NOT_URINE = /urine|\bur\b|csf|fluid/i;

  const VITALS = [
    { id: "spo2", loinc: ["59408-5", "2708-6"], re: /spo2|oxygen saturation|oximetry|o2 sat/i },
    { id: "rr", loinc: ["9279-1"], re: /resp(iratory)? rate/i },
    { id: "hr", loinc: ["8867-4"], re: /heart rate|pulse/i, not: /oxim|spo2/i }, { id: "sbp", loinc: ["8480-6"], re: /systolic/i },
    { id: "temp", loinc: ["8310-5", "8331-1", "8332-9"], re: /temp/i, conv: (v, u) => (/f/i.test(u || "") || v > 50 ? Math.round(((v - 32) * 5 / 9) * 10) / 10 : v) },
    { id: "flow", loinc: ["3151-8", "19941-4"], re: /oxygen flow|o2 flow|flow rate.*(o2|oxygen)|inhaled oxygen flow/i },
    { id: "fio2", loinc: ["3150-0", "19996-8"], re: /fio2|inspired oxygen|oxygen concentration/i, conv: (v) => (v > 1 ? Math.round(v) / 100 : v) },
    { id: "wt", loinc: ["29463-7", "3141-9"], re: /body weight|^weight/i, conv: (v, u) => (/lb/i.test(u || "") ? v * 0.4536 : v) }];
  const LABS = [
    { id: "crp", loinc: ["1988-5", "30522-7"], re: /\bcrp\b|c.reactive/i, conv: (v, u) => (/mg\s*\/\s*dl/i.test(u || "") ? v * 10 : v) },
    { id: "ferritin", loinc: ["2276-4"], re: /ferritin/i },
    { id: "neut", loinc: ["751-8", "753-4", "26499-4"], re: /neutrophil|\bneut|\banc\b|granulocyte/i, not: /%|percent|band/i },
    { id: "lymph", loinc: ["731-0", "732-8", "26474-7"], re: /lymphocyte/i, not: /%|percent|atypical|reactive/i },
    { id: "wbc", loinc: ["6690-2", "26464-8"], re: /\bwbc\b|white blood|leukocyte/i, not: NOT_URINE },
    { id: "plt", loinc: ["777-3", "26515-7"], re: /platelet/i, not: /volume|mpv/i },
    { id: "cr", loinc: ["2160-0", "38483-4"], re: /creatinine/i, not: /ratio|kinase|clearance|urine/i, conv: mgdl(88.4) },
    { id: "egfr", loinc: ["33914-3", "48642-3", "48643-1", "62238-1", "88293-6", "88294-4", "98979-8"], re: /\begfr\b|glomerular filtration/i },
    { id: "alt", loinc: ["1742-6", "1743-4"], re: /\balt\b|alanine amino/i }, { id: "ast", loinc: ["1920-8"], re: /\bast\b|aspartate amino/i },
    { id: "inr", loinc: ["6301-6", "34714-6"], re: /\binr\b/i },
    { id: "ddimer", loinc: ["48065-7", "48066-5", "7799-0"], re: /d.?dimer/i }];
  const COVID = /sars.?cov.?2|covid|coronavirus.*2019|2019.?ncov/i;
  const POS = /positive|detected|reactive|\bpos\b/i, NEG = /negative|not detected|non.?reactive|\bneg\b/i;

  const MED = {
    dex: /dexamethasone/i, bari: /baricitinib|olumiant/i, toci: /tocilizumab|actemra/i, sarilumab: /sarilumab/i,
    pax: /nirmatrelvir|paxlovid/i, rdv: /remdesivir|veklury/i,
    therAC: /enoxaparin\s*(1\s*mg\s*\/\s*kg|[6-9]\d|1\d\d)\s*mg|enoxaparin.*(q12|bid|twice)|dalteparin\s*(7500|1[0-9]\d{3}|200\s*(unit|iu)\s*\/\s*kg)|tinzaparin\s*(175\s*(unit|iu)\s*\/\s*kg|[1-2]\d{4})|heparin.*(infusion|drip|nomogram|units\s*\/\s*kg\s*\/\s*h)|apixaban|rivaroxaban|edoxaban|dabigatran|warfarin/i,
    doac: /apixaban|rivaroxaban|edoxaban|dabigatran|warfarin/i,
    proph: /enoxaparin\s*(30|40)\s*mg|dalteparin\s*(2500|5000)|tinzaparin\s*(3500|4500)|heparin\s*5[\s,]?000|fondaparinux\s*2\.5/i,
    antiplatelet: /aspirin|asa\b|acetylsalicylic|clopidogrel|ticagrelor|prasugrel/i,
    p2y12: /clopidogrel|ticagrelor|prasugrel/i,
    insulin: /insulin|glargine|detemir|degludec|aspart|lispro|humulin|novolin|lantus|levemir|tresiba|toujeo|novorapid|humalog/i,
    immuno: /rituximab|obinutuzumab|ocrelizumab|ofatumumab|cyclophosphamide|mycophenolate|tacrolimus|cyclosporine|sirolimus|everolimus|azathioprine|methotrexate|infliximab|adalimumab|etanercept|abatacept|tofacitinib|upadacitinib|alemtuzumab|fludarabine|bendamustine|ibrutinib|venetoclax|prednisone\s*([2-9]\d|1\d\d)\s*mg/i,
    cd20: /rituximab|obinutuzumab|ocrelizumab|ofatumumab|ublituximab/i,
    pressor: /norepinephrine|noradrenaline|epinephrine|vasopressin|phenylephrine|dopamine|dobutamine|milrinone/i,
    o2: /oxygen|\bo2\b|high.?flow|optiflow|airvo|bipap|cpap/i };
  const PROB = {
    lung: /copd|chronic obstructive|emphysema|interstitial lung|pulmonary fibrosis|\bild\b|bronchiectasis|asthma|J4[0-7]|J8[4-9]|home oxygen/i,
    esrd: /end.?stage renal|esrd|dialysis|hemodialysis|peritoneal dialysis|N18\.[56]|Z99\.2/i,
    dm: /diabetes|E1[01]/i, transplant: /transplant|Z94/i, hiv: /\bhiv\b|B20|Z21/i,
    heme: /lymphoma|leukemia|leukaemia|myeloma|myelodysplas|C8[1-9]|C9[0-6]/i, chemo: /chemotherapy|on chemo/i,
    disability: /intellectual disab|developmental disab|down syndrome|cerebral palsy|F7[0-9]|Q90/i,
    rareBlood: /sickle cell|thalass|hemophilia|haemophilia|porphyri|gaucher|fabry|D57|D56|D66|D67/i,
    esld: /end.?stage liver|decompensated cirrho|cirrhosis|child.?pugh c|hepatic failure|K72|K74\.6/i,
    pregnant: /pregnan|gestation|O0\d|O[1-9]\d|Z33|Z34/i,
    gi: /gi bleed|gastrointestinal hemorrhage|upper gi bleed|melena|hematemesis|K92\.[012]|K25\.[0-246]|K26\.[0-246]/i,
    intracranial: /stroke|intracerebral|subarachnoid|subdural|cerebral aneurysm|brain tumou?r|glioma|glioblastoma|brain metast|craniotomy|I6[0-4]|C71|C79\.3/i,
    coag: /coagulopathy|dic\b|disseminated intravascular|von willebrand|hemophilia|D6[5-8]/i };

  function obsVal(r) { const q = r.valueQuantity; return q && q.value != null ? { v: +q.value, u: q.unit || q.code || "" } : null; }
  function obsText(r) { return r.valueString || label(r.valueCodeableConcept) || ""; }
  function medText(m) {
    let t = label(m.medicationCodeableConcept) || (m.medicationReference && m.medicationReference.display) || "";
    const di = m.dosageInstruction && m.dosageInstruction[0], dt = di && di.text;
    if (dt && t && dt.toLowerCase().includes(t.toLowerCase())) return dt.trim();
    return [t, dt].filter(Boolean).join(" ").trim();
  }
  const pick = (defs, r) => { const c = codes(r.code), n = label(r.code); return defs.find((d) => (d.loinc.length && c.some((x) => d.loinc.includes(x))) || (d.re.test(n) && !(d.not && d.not.test(n)))); };

  function parse(raw, opts) {
    const now = (opts && opts.now) || Date.now();
    const f = { v: {}, l: {}, meds: [], cls: {}, prob: {}, probText: [], tests: [], device: [], allergies: [] };
    const p = raw.patient || {};
    f.sex = String(p.gender || "").toLowerCase();
    if (p.birthDate) f.age = Math.floor((now - new Date(p.birthDate).getTime()) / (365.25 * DAY));
    (raw.obs || []).forEach((r) => {
      if (r.status === "entered-in-error" || r.status === "cancelled") return;
      const t = tOf(r); if (t == null) return;
      const name = label(r.code), txt = obsText(r);
      if (COVID.test(name) && (txt || r.interpretation)) { const pos = POS.test(txt) && !NEG.test(txt); f.tests.push({ t, name, text: txt, pos, neg: NEG.test(txt) }); }
      if (/oxygen (device|delivery|therapy|mode)|o2 (device|delivery)|respiratory support|ventilat(or|ion) mode/i.test(name) && txt) f.device.push({ t, text: txt });
      if ((r.component || []).length) r.component.forEach((c) => { const q = obsVal(c), d = q && pick(VITALS, c); if (d) (f.v[d.id] = f.v[d.id] || []).push({ t, v: d.conv ? d.conv(q.v, q.u) : q.v }); });
      const q = obsVal(r); if (!q) return;
      const vd = pick(VITALS, r); if (vd) { (f.v[vd.id] = f.v[vd.id] || []).push({ t, v: vd.conv ? vd.conv(q.v, q.u) : q.v }); return; }
      const ld = pick(LABS, r); if (!ld) return;
      if (ld.id === "neut" || ld.id === "lymph") { if (/%/.test(q.u)) return; }
      (f.l[ld.id] = f.l[ld.id] || []).push({ t, v: Math.round((ld.conv ? ld.conv(q.v, q.u) : q.v) * 100) / 100 });
    });
    Object.values(f.v).concat(Object.values(f.l)).forEach((a) => a.sort((x, y) => x.t - y.t));
    f.tests.sort((a, b) => a.t - b.t); f.device.sort((a, b) => a.t - b.t);
    const posT = f.tests.filter((x) => x.pos); f.firstPos = posT.length ? posT[0] : null; f.lastTest = f.tests.length ? f.tests[f.tests.length - 1] : null;
    (raw.medreqs || []).forEach((m) => {
      if (/entered-in-error|cancelled/.test(m.status || "")) return;
      const text = medText(m).replace(/,(?!\d{3})\s*/g, " ").replace(/\s{2,}/g, " ").trim(); if (!text) return; // "Heparin, 5000 units, subcut" (pasted lists) reads like an order
      f.meds.push({ text, status: m.status || "", t: tOf(m) });
    });
    const active = f.meds.filter((m) => !/stopped|completed|on-hold|revoked/.test(m.status)).map((m) => m.text);
    f.active = active;
    Object.entries(MED).forEach(([k, re]) => { f.cls[k] = [...new Set(active.filter((x) => re.test(x)))]; });
    f.cls.therAC = f.cls.therAC.filter((x) => !MED.proph.test(x));
    f.dapt = f.cls.antiplatelet.length >= 2 || (f.cls.p2y12.length > 0 && f.cls.antiplatelet.some((x) => /aspirin|asa\b|acetylsalicylic/i.test(x)));
    f.recentCd20 = [...new Set(f.meds.filter((m) => MED.cd20.test(m.text) && (!m.t || now - m.t < 365 * DAY)).map((m) => m.text.split(" ")[0]))];
    (raw.conditions || []).forEach((c) => {
      if (c.clinicalStatus && /resolved|inactive|remission/.test(codes(c.clinicalStatus).join(" "))) return;
      if (c.verificationStatus && /refuted|entered-in-error/.test(codes(c.verificationStatus).join(" "))) return;
      const n = label(c.code) + " " + codes(c.code).join(" "); f.probText.push(n.trim());
      Object.entries(PROB).forEach(([k, re]) => { if (re.test(n)) f.prob[k] = (f.prob[k] || []).concat(label(c.code)); });
      if (COVID.test(n) || /U07\.1/.test(n)) f.covidProblem = { t: tOf(c), text: label(c.code) };
    });
    if (f.prob.dm && !f.cls.insulin.length) f.prob.dm = null;
    if (raw.encounter && raw.encounter.period && raw.encounter.period.start) f.admitT = new Date(raw.encounter.period.start).getTime();
    return f;
  }
  const latest = (a, within, now) => { if (!a || !a.length) return null; const x = a[a.length - 1]; return within && (now || Date.now()) - x.t > within ? null : x; };
  /* CKD-EPI 2021 (race-free), creatinine in µmol/L */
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
    const s3 = iso(Date.now() - 3 * DAY), s30 = iso(Date.now() - 30 * DAY);
    const [patient, vitals, labs, medreqs, conditions, encs] = await Promise.all([
      (async () => { try { return await client.patient.read(); } catch (e) { errors.push("patient: " + (e.message || e)); return null; } })(),
      get(`Observation?patient=${pid}&category=vital-signs&date=ge${s3}&_count=200`, "vital signs and oxygen (3 days)", 6),
      get(`Observation?patient=${pid}&category=laboratory&date=ge${s30}&_count=200`, "lab results and COVID tests (30 days)", 8),
      get(`MedicationRequest?patient=${pid}&_count=100`, "medication orders", 3),
      get(`Condition?patient=${pid}&_count=100`, "problem list", 2),
      client.encounter && client.encounter.id ? get(`Encounter?_id=${client.encounter.id}`, "encounter", 1) : Promise.resolve([])]);
    return { raw: { patient, obs: vitals.concat(labs), medreqs, conditions, encounter: encs[0] || null }, errors };
  }

  const api = { parse, gather, latest, ckdepi, MED, PROB, DAY };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.CovidChart = api;
})();
