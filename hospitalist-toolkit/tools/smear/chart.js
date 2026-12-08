/* FHIR reading for the smear tab. READ-ONLY. parse() turns FHIR resources into { labs, texts, probs, meds }; gather() fetches them. UNVERIFIED name matching. */
(function () {
  const DAY = 864e5;
  const R = window.SmearRules;
  const label = (cc) => (cc && (cc.text || (cc.coding || []).map((c) => c.display).find(Boolean))) || "";
  const tOf = (r) => { const d = r.effectiveDateTime || (r.effectivePeriod && r.effectivePeriod.start) || r.issued || r.recordedDate || r.onsetDateTime || ""; const t = d ? new Date(d).getTime() : null; return isFinite(t) ? t : null; };
  const LOINC = { hb: ["718-7", "30313-1", "20509-6"], mcv: ["787-2"], rdw: ["788-0", "30385-9"], wbc: ["6690-2", "26464-8"], plt: ["777-3", "26515-7"], ldh: ["2532-0", "14804-9"], hapto: ["4542-7"],
    tbili: ["1975-2"], dbili: ["1968-7", "29760-6"], retic: ["17849-1", "60474-4", "14196-0"], cr: ["2160-0", "38483-4"], inr: ["6301-6", "34714-6"] };
  const NOT = { hb: /a1c|glyc|urine|electrophoresis|fetal|carboxy|met/i, plt: /volume|mpv/i, cr: /ratio|kinase|clearance|urine/i };
  const SMEAR_NAME = /smear|blood film|morpholog|differential comment|lab comment|pathologist|interpretation|rbc comment|platelet comment|wbc comment/i;
  const MORPH = new RegExp(R.FINDINGS.map((f) => f.rx.source).join("|"), "i");

  function parse(raw) {
    const v = { labs: {}, when: {}, texts: [], probs: [], meds: [] };
    (raw.obs || []).forEach((r) => {
      if (/entered-in-error|cancelled/.test(r.status || "")) return;
      const t = tOf(r), name = label(r.code), codes = ((r.code && r.code.coding) || []).map((c) => String(c.code || ""));
      const q = r.valueQuantity;
      const id = q && Object.keys(LOINC).find((k) => codes.some((c) => LOINC[k].includes(c)) || (R.LABS[k].test(name) && !(NOT[k] && NOT[k].test(name))));
      if (id && q.value != null) {
        let x = R.norm(id, q.value, q.unit || q.code);
        if (id === "retic") { v.labs.reticPct = /%/.test(q.unit || "") || +q.value < 15; x = +q.value; }
        if (x != null && t != null && (!v.when[id] || t >= v.when[id])) { v.when[id] = t; v.labs[id] = Math.round(x * 100) / 100; if (id === "retic") v.labs.reticPct = /%/.test(q.unit || "") || +q.value < 15; }
      }
      const txt = [r.valueString, label(r.valueCodeableConcept), ...(r.note || []).map((n) => n.text), ...(r.component || []).map((c) => c.valueString || label(c.valueCodeableConcept))].filter(Boolean).join(" ");
      if (txt && (SMEAR_NAME.test(name) || MORPH.test(txt))) v.texts.push({ name: name || "Lab comment", text: txt, t });
    });
    (raw.reports || []).forEach((r) => { const txt = [r.conclusion, ...(r.presentedForm || []).map((p) => (p.data ? "" : p.title || ""))].filter(Boolean).join(" "); if (txt && MORPH.test(txt)) v.texts.push({ name: label(r.code) || "Lab report", text: txt, t: tOf(r) }); });
    (raw.conditions || []).forEach((c) => { if (c.clinicalStatus && /resolved|inactive|remission/.test(((c.clinicalStatus.coding || [])[0] || {}).code || "")) return; const n = label(c.code); if (n) v.probs.push(n); });
    (raw.medreqs || []).forEach((m) => { if (/stopped|completed|cancelled|entered-in-error/.test(m.status || "")) return; const n = label(m.medicationCodeableConcept) || (m.medicationReference && m.medicationReference.display); if (n) v.meds.push(n); });
    return v;
  }

  async function gather(client, say) {
    const pid = client.patient.id, errors = [], tell = say || (() => {});
    const iso = (t) => new Date(t).toISOString().slice(0, 10);
    async function get(url, name, pages) {
      try { const r = (await client.request(url, { pageLimit: pages || 1, flat: true })).filter((x) => x.resourceType && x.resourceType !== "OperationOutcome"); tell(`Loaded ${name} (${r.length})…`); return r; }
      catch (e) { errors.push(`${name}: ${e.message || e}`); return []; }
    }
    const s14 = iso(Date.now() - 14 * DAY);
    const [obs, reports, conditions, medreqs] = await Promise.all([
      get(`Observation?patient=${pid}&category=laboratory&date=ge${s14}&_count=200`, "lab results (14 days)", 6),
      get(`DiagnosticReport?patient=${pid}&category=LAB&date=ge${s14}&_count=50`, "lab reports", 2),
      get(`Condition?patient=${pid}&_count=100`, "problem list", 2),
      get(`MedicationRequest?patient=${pid}&_count=100`, "medication orders", 2)]);
    return { raw: { obs, reports, conditions, medreqs }, errors };
  }
  const api = { parse, gather, DAY };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.SmearChart = api;
})();
