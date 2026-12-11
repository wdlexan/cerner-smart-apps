/* Chart reading for the Early deterioration tab. READ-ONLY. parse() turns raw FHIR resources into plain facts; gather() fetches them.
   Chart first (Observation, MedicationRequest, MedicationAdministration, Condition); anything missing is typed on the page. Matched by LOINC then by NAME (UNVERIFIED): a value not found may still be in the chart. */
(function (root) {
  const DAY = 864e5, HR = 36e5;
  const label = (cc) => (cc && (cc.text || (cc.coding || []).map((c) => c.display).find(Boolean))) || "";
  const codes = (cc) => ((cc && cc.coding) || []).map((c) => String(c.code || ""));
  const tOf = (r) => { const d = r.effectiveDateTime || (r.effectivePeriod && r.effectivePeriod.start) || r.issued || r.authoredOn || r.recordedDate || r.onsetDateTime || ""; const t = d ? new Date(d).getTime() : NaN; return isFinite(t) ? t : null; };
  const VITALS = [
    { id: "hr", loinc: ["8867-4"], re: /heart rate|pulse rate|^pulse$/i, not: /variab/i },
    { id: "sbp", loinc: ["8480-6"], re: /systolic/i }, { id: "dbp", loinc: ["8462-4"], re: /diastolic/i },
    { id: "spo2", loinc: ["59408-5", "2708-6"], re: /spo2|oxygen saturation|o2 sat/i },
    { id: "rr", loinc: ["9279-1"], re: /resp(iratory)? rate/i },
    { id: "temp", loinc: ["8310-5", "8331-1"], re: /temp/i },
    { id: "o2", loinc: ["3151-8"], re: /oxygen flow|o2 flow|inhaled oxygen flow|oxygen (delivery )?rate/i },
    { id: "gcs", loinc: ["9269-2"], re: /glasgow coma|\bgcs\b/i, not: /eye|verbal|motor/i },
    { id: "wt", loinc: ["29463-7", "3141-9"], re: /body weight|^weight/i }];
  const LABS = [{ id: "lactate", loinc: ["2524-7", "32693-4", "2519-7"], re: /lactate|lactic/i }];
  const MEDCLASS = {
    bb: /metoprolol|bisoprolol|carvedilol|atenolol|propranolol|labetalol|nadolol|nebivolol|sotalol|lopressor|betaloc/i,
    dilt: /diltiazem|verapamil|cardizem/i, dig: /digoxin|lanoxin|toloxin/i, amio: /amiodarone|cordarone|dronedarone/i,
    ivab: /ivabradine/i, opioid: /morphine|hydromorphone|oxycodone|fentanyl|codeine|tramadol|methadone/i, steroid: /prednisone|prednisolone|dexamethasone|hydrocortisone|methylprednisolone/i };
  const PROB = {
    copd: /copd|chronic obstructive|emphysema|J4[34]/i, afib: /atrial fibrillation|atrial flutter|I48/i, pacer: /pacemaker|Z95\.0|ICD in situ|Z95\.81/i,
    hf: /heart failure|I50|cardiomyopathy|I42/i, dementia: /dementia|F0[0-3]|G30|neurocognitive/i, sepsis: /sepsis|septic|A41|R65\.2/i, pneumonia: /pneumonia|J1[2-8]|J69/i,
    hip: /hip fracture|femoral neck|intertrochanteric|S72\./i, ckd: /chronic kidney|N18|dialysis/i, immune: /immunocomp|transplant|neutropeni|chemotherapy|leukemia|lymphoma|myeloma|D84|D70/i };
  const obsVal = (r) => { const q = r.valueQuantity; return q && q.value != null ? { v: +q.value, u: q.unit || q.code || "" } : null; };
  const medText = (m) => {
    let t = label(m.medicationCodeableConcept) || (m.medicationReference && m.medicationReference.display) || "";
    if (!t && m.medicationReference && m.contained) { const c = m.contained.find((x) => m.medicationReference.reference === "#" + x.id); if (c) t = label(c.code); }
    const di = m.dosageInstruction && m.dosageInstruction[0], d = m.dosage && m.dosage.dose;
    return [t, d && d.value != null ? d.value + " " + (d.unit || "") : "", di && di.text].filter(Boolean).join(" ").trim();
  };
  const pick = (defs, r) => { const c = codes(r.code), n = label(r.code); return defs.find((d) => c.some((x) => d.loinc.includes(x)) || (d.re.test(n) && !(d.not && d.not.test(n)))); };

  function parse(raw, opts) {
    const now = (opts && opts.now) || Date.now(), f = { v: {}, l: {}, meds: [], admins: [], cls: {}, prob: {}, probText: [], rate: {}, o2Seen: false };
    const p = raw.patient || {};
    f.sex = String(p.gender || "").toLowerCase();
    if (p.birthDate) f.age = Math.floor((now - new Date(p.birthDate).getTime()) / (365.25 * DAY));
    (raw.obs || []).forEach((r) => {
      if (r.status === "entered-in-error" || r.status === "cancelled") return;
      const t = tOf(r); if (t == null) return;
      const put = (d, q) => { let val = q.v; if (d.id === "temp" && /f/i.test(q.u) && !/c/i.test(q.u)) val = Math.round(((q.v - 32) * 5 / 9) * 10) / 10; (f.v[d.id] = f.v[d.id] || []).push({ t, v: val }); };
      if ((r.component || []).length) r.component.forEach((c) => { const d = pick(VITALS, c), q = obsVal(c); if (d && q) put(d, q); });
      const q = obsVal(r); if (!q) return;
      const vd = pick(VITALS, r); if (vd) { put(vd, q); return; }
      const ld = pick(LABS, r); if (ld) (f.l[ld.id] = f.l[ld.id] || []).push({ t, v: q.v, u: q.u });
    });
    Object.values(f.v).concat(Object.values(f.l)).forEach((a) => a.sort((x, y) => x.t - y.t));
    f.v.lactate = f.l.lactate || [];
    f.o2Seen = !!(f.v.o2 && f.v.o2.length);
    (raw.medreqs || []).forEach((m) => { if (["active", "on-hold", "draft"].includes(m.status) || !m.status) f.meds.push({ text: medText(m), status: m.status || "", t: tOf(m) }); });
    (raw.admins || []).forEach((m) => { if (m.status !== "not-done" && m.status !== "entered-in-error") f.admins.push({ text: medText(m), t: tOf(m) }); });
    const active = f.meds.filter((m) => m.status !== "on-hold").map((m) => m.text).concat(f.admins.filter((a) => now - a.t < 2 * DAY).map((a) => a.text));
    f.allMeds = active;
    Object.entries(MEDCLASS).forEach(([k, re]) => { f.cls[k] = active.filter((x) => re.test(x)); });
    ["bb", "dilt", "dig", "amio"].forEach((k) => { if (f.cls[k].length) f.rate[k] = f.cls[k][0]; });
    f.heldBB = f.meds.filter((m) => m.status === "on-hold" && MEDCLASS.bb.test(m.text)).map((m) => m.text);
    (raw.conditions || []).forEach((c) => {
      if (c.clinicalStatus && /resolved|inactive|remission/.test(codes(c.clinicalStatus).join(" "))) return;
      if (c.verificationStatus && /refuted|entered-in-error/.test(codes(c.verificationStatus).join(" "))) return;
      const n = label(c.code) + " " + codes(c.code).join(" "); f.probText.push(label(c.code));
      Object.entries(PROB).forEach(([k, re]) => { if (re.test(n)) f.prob[k] = (f.prob[k] || []).concat(label(c.code)); });
    });
    if (f.prob.pacer) f.rate.paced = true;
    if (f.v.wt && f.v.wt.length) f.kg = f.v.wt[f.v.wt.length - 1].v;
    return f;
  }

  async function gather(client, say) {
    const pid = client.patient.id, errors = [], tell = say || (() => {});
    const iso = (t) => new Date(t).toISOString().slice(0, 10), isoT = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z");
    async function get(url, name, pages) {
      const once = () => { let tm; return Promise.race([client.request(url, { pageLimit: pages || 1, flat: true }), new Promise((_, rej) => { tm = setTimeout(() => rej(new Error("timed out after 30 s")), 30000); })]).finally(() => clearTimeout(tm)); };
      const transient = (e) => /timed out|\b50[234]\b|Gateway|Failed to fetch|NetworkError/i.test(String((e && e.message) || e));
      try { const r = (await once().catch((e) => (transient(e) ? new Promise((ok) => setTimeout(ok, 1500)).then(once) : Promise.reject(e)))).filter((x) => x.resourceType && x.resourceType !== "OperationOutcome"); tell(`Loaded ${name} (${r.length})…`); return r; }
      catch (e) { errors.push(`${name}: ${e.message || e}`); return []; }
    }
    const s3 = iso(Date.now() - 4 * DAY), s2 = iso(Date.now() - 2 * DAY);
    const [patient, vitals, labs, medreqs, admins, conditions] = await Promise.all([
      (async () => { try { return await client.patient.read(); } catch (e) { errors.push("patient: " + (e.message || e)); return null; } })(),
      get(`Observation?patient=${pid}&category=vital-signs&date=ge${s3}&_count=200`, "vital signs (4 days)", 8),
      get(`Observation?patient=${pid}&category=laboratory&date=ge${s2}&_count=200`, "lab results (2 days)", 4),
      get(`MedicationRequest?patient=${pid}&_count=100`, "medication orders", 3),
      get(`MedicationAdministration?patient=${pid}&effective-time=ge${isoT(Date.now() - 3 * DAY)}&_count=100`, "medications given (3 days)", 4),
      get(`Condition?patient=${pid}&category=problem-list-item&_count=50`, "problem list", 2)]);
    return { raw: { patient, obs: vitals.concat(labs), medreqs, admins, conditions }, errors };
  }

  const api = { parse, gather, DAY, HR, MEDCLASS, PROB };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.DETChart = api;
})(typeof window !== "undefined" ? window : this);
