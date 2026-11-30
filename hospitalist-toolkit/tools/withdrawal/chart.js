/* Chart reading for the Withdrawal tab. READ-ONLY. parse() turns raw FHIR resources into plain facts; gather() fetches them.
   Labs found by LOINC then by name (UNVERIFIED for Island Health's Cerner build): anything missed can be typed in on the page. */
(function () {
  const DAY = 864e5, HR = 36e5;
  const label = (cc) => (cc && (cc.text || (cc.coding || []).map((c) => c.display).find(Boolean))) || "";
  const codes = (cc) => ((cc && cc.coding) || []).map((c) => String(c.code || ""));
  const tOf = (r) => { const d = r.effectiveDateTime || (r.effectivePeriod && r.effectivePeriod.start) || r.issued || r.authoredOn || r.recordedDate || r.onsetDateTime || ""; const t = d ? new Date(d).getTime() : NaN; return isNaN(t) ? null : t; };
  const mgdl = (f) => (v, u) => (/mg\s*\/\s*dl/i.test(u || "") ? v * f : v);
  const VITALS = [{ id: "hr", loinc: ["8867-4"], re: /heart rate|pulse/i, not: /oxim/i }, { id: "sbp", loinc: ["8480-6"], re: /systolic/i },
    { id: "temp", loinc: ["8310-5", "8331-1"], re: /temp/i, conv: (v) => (v > 50 ? Math.round(((v - 32) * 5 / 9) * 10) / 10 : v) },
    { id: "rr", loinc: ["9279-1"], re: /resp(iratory)? rate/i }, { id: "spo2", loinc: ["59408-5", "2708-6"], re: /spo2|oxygen saturation|oximetry/i }];
  const LABS = [
    { id: "ethanol", loinc: ["5640-2", "5643-6", "15120-9"], re: /ethanol|alcohol,? (serum|blood|plasma)|\betoh\b/i, not: /urine|breath/i, conv: mgdl(0.217) },
    { id: "na", loinc: ["2951-2", "2947-0"], re: /sodium/i, not: /urine/i }, { id: "k", loinc: ["2823-3", "6298-4"], re: /potassium/i, not: /urine/i },
    { id: "mg", loinc: ["19123-9", "2601-3"], re: /magnesium/i, not: /urine/i, conv: mgdl(0.411) },
    { id: "po4", loinc: ["2777-1"], re: /phosph/i, not: /alkaline|urine/i, conv: mgdl(0.323) },
    { id: "glu", loinc: ["2345-7", "2339-0"], re: /glucose/i, not: /urine|fluid/i, conv: mgdl(0.0555) },
    { id: "cr", loinc: ["2160-0", "38483-4"], re: /creatinine/i, not: /ratio|kinase|clearance|urine/i, conv: mgdl(88.4) },
    { id: "ck", loinc: ["2157-6"], re: /creatine kinase|\bck\b|\bcpk\b/i, not: /mb\b/i }, { id: "plt", loinc: ["777-3", "26515-7"], re: /platelet/i, not: /volume|mpv/i },
    { id: "inr", loinc: ["6301-6", "34714-6"], re: /\binr\b/i }, { id: "alt", loinc: ["1742-6"], re: /\balt\b|alanine/i }, { id: "ast", loinc: ["1920-8"], re: /\bast\b|aspartate/i },
    { id: "lactate", loinc: ["2524-7", "32693-4"], re: /lactate|lactic/i, not: /dehydrogenase|ldh/i }, { id: "qtc", loinc: ["8636-3", "8634-8"], re: /\bqtc\b|qt\s*corr|corrected\s*qt/i }];
  // urine drug screen: positive results by name
  const UDS = { opioid: /opiat|morphine|heroin|6-?mam|oxycod|hydromorph/i, fentanyl: /fentanyl|norfentanyl/i, methadone: /methadone|eddp/i, bup: /buprenorph/i,
    benzo: /benzodiaz/i, stim: /cocaine|benzoylecgonine|amphetamine|methamphet|mdma/i, cannabis: /cannabin|\bthc\b/i, xylazine: /xylazine/i };
  const POS = /positive|detected|\bpos\b|presumptive/i, NEG = /negative|not detected|\bneg\b|none detected/i;
  const PROB = { etoh: /alcohol (use|depend|abuse|withdrawal)|alcoholism|alcoholic|delirium tremens|F10/i, opioid: /opioid (use|depend|abuse|withdrawal)|heroin|F11/i,
    cannabis: /cannabis|marijuana|cannabinoid hyperemesis|F12/i, benzo: /sedative|benzodiazepine (use|depend)|hypnotic|F13/i, stim: /cocaine|methamphetamine|amphetamine|stimulant use|F1[45]/i,
    nicotine: /tobacco|nicotine|smok|F17/i, ghb: /\bghb\b|gamma.?hydroxy|\bgbl\b/i,
    prevSz: /withdrawal seizure|alcohol.*seizure/i, prevDt: /delirium tremens|F10\.(231|4)/i, cirrhosis: /cirrhosis|K70\.3|K74/i, osa: /sleep apnea|\bosa\b|G47\.3/i, copd: /copd|emphysema|chronic obstructive|J44/i, epilepsy: /epilep|G40/i };
  const MED = { oat: /buprenorph|suboxone|sublocade|methadone|metadol|kadian|slow.?release oral morphine/i, benzo: /diazepam|lorazepam|alprazolam|clonazepam|oxazepam|temazepam|chlordiazepoxide|zopiclone|zolpidem/i,
    gaba: /gabapentin|pregabalin/i, baclofen: /baclofen/i, nrt: /nicotine|varenicline/i, naltrexone: /naltrexone|acamprosate/i, thiamine: /thiamine/i };

  function obsVal(r) { const q = r.valueQuantity; return q && q.value != null ? { v: +q.value, u: q.unit || q.code || "" } : null; }
  function medText(m) {
    const t = label(m.medicationCodeableConcept) || (m.medicationReference && m.medicationReference.display) || "";
    const di = m.dosageInstruction && m.dosageInstruction[0], dt = di && di.text;
    return dt && t && dt.toLowerCase().includes(t.toLowerCase()) ? dt.trim() : [t, dt].filter(Boolean).join(" ").trim();
  }
  const pick = (defs, r) => { const c = codes(r.code), nm = label(r.code); return defs.find((d) => (d.loinc && c.some((x) => d.loinc.includes(x)) && !(d.not && d.not.test(nm))) || (d.re.test(nm) && !(d.not && d.not.test(nm)))); };

  function parse(raw, opts) {
    const now = (opts && opts.now) || Date.now(), f = { v: {}, l: {}, uds: {}, udsText: [], meds: [], cls: {}, prob: {} };
    const p = raw.patient || {};
    f.sex = String(p.gender || "").toLowerCase();
    if (p.birthDate) f.age = Math.floor((now - new Date(p.birthDate).getTime()) / (365.25 * DAY));
    (raw.obs || []).forEach((r) => {
      if (/entered-in-error|cancelled/.test(r.status || "")) return;
      const t = tOf(r), name = label(r.code); if (t == null) return;
      const txt = r.valueString || label(r.valueCodeableConcept) || (r.interpretation && r.interpretation.map(label).join(" ")) || "";
      if (/urine|drug screen|\buds\b|tox/i.test(name) || (txt && Object.values(UDS).some((re) => re.test(name)))) {
        if (now - t <= 7 * DAY) Object.entries(UDS).forEach(([k, re]) => { if (re.test(name) && POS.test(txt) && !NEG.test(txt)) { f.uds[k] = true; f.udsText.push(name + ": " + txt); } });
        return;
      }
      const q = obsVal(r); if (!q) return;
      const vd = pick(VITALS, r); if (vd) { (f.v[vd.id] = f.v[vd.id] || []).push({ t, v: vd.conv ? vd.conv(q.v, q.u) : q.v }); return; }
      const ld = pick(LABS, r); if (ld) (f.l[ld.id] = f.l[ld.id] || []).push({ t, v: Math.round((ld.conv ? ld.conv(q.v, q.u) : q.v) * 100) / 100 });
    });
    [f.v, f.l].forEach((o) => Object.values(o).forEach((a) => a.sort((x, y) => x.t - y.t)));
    (raw.medreqs || []).forEach((m) => { if (/entered-in-error|cancelled|stopped|completed/.test(m.status || "")) return; const text = medText(m); if (text) f.meds.push(text); });
    Object.entries(MED).forEach(([k, re]) => { f.cls[k] = [...new Set(f.meds.filter((x) => re.test(x)))]; });
    (raw.conditions || []).forEach((c) => {
      const nm = label(c.code) + " " + codes(c.code).join(" ");
      Object.entries(PROB).forEach(([k, re]) => { if (re.test(nm)) f.prob[k] = (f.prob[k] || []).concat(label(c.code)); });
    });
    return f;
  }
  const latest = (a, within, now) => { if (!a || !a.length) return null; const x = a[a.length - 1]; return within && (now || Date.now()) - x.t > within ? null : x; };

  async function gather(client, say) {
    const pid = client.patient.id, errors = [], tell = say || (() => {});
    const iso = (t) => new Date(t).toISOString().slice(0, 10);
    async function get(url, name, pages) {
      try { const r = (await client.request(url, { pageLimit: pages || 1, flat: true })).filter((x) => x.resourceType && x.resourceType !== "OperationOutcome"); tell(`Loaded ${name} (${r.length})…`); return r; }
      catch (e) { errors.push(`${name}: ${e.message || e}`); return []; }
    }
    const s3 = iso(Date.now() - 3 * DAY), s30 = iso(Date.now() - 30 * DAY);
    const [patient, vitals, labs, medreqs, conditions] = await Promise.all([
      (async () => { try { return await client.patient.read(); } catch (e) { errors.push("patient: " + (e.message || e)); return null; } })(),
      get(`Observation?patient=${pid}&category=vital-signs&date=ge${s3}&_count=200`, "vital signs (3 days)", 6),
      get(`Observation?patient=${pid}&category=laboratory&date=ge${s30}&_count=200`, "lab results (30 days)", 8),
      get(`MedicationRequest?patient=${pid}&_count=100`, "medication orders", 3),
      get(`Condition?patient=${pid}&_count=100`, "problem list", 2)]);
    return { raw: { patient, obs: vitals.concat(labs), medreqs, conditions }, errors };
  }

  const api = { parse, gather, latest, DAY, HR };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.WdChart = api;
})();
