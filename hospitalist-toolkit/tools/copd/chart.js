/* COPD tab: chart reading. READ-ONLY. Pulls the newest eosinophils, FEV1 / FEV1:FVC, blood gas, SpO2, BMI, smoking status and vaccines from FHIR
   (the real Cerner chart, or the notebook's own copy served by pdf-overlay.js). A value not found here can be typed in. UNVERIFIED name / LOINC matching. */
(function () {
  const label = (cc) => (cc && (cc.text || (cc.coding || []).map((c) => c.display).find(Boolean))) || "";
  const codes = (cc) => ((cc && cc.coding) || []).map((c) => String(c.code || ""));
  const tOf = (r) => { const d = r.effectiveDateTime || (r.effectivePeriod && r.effectivePeriod.start) || r.issued || r.occurrenceDateTime || ""; const t = d ? new Date(d).getTime() : NaN; return isNaN(t) ? 0 : t; };
  const RULES = [
    { id: "eos", loinc: ["711-2", "26449-9", "751-8x"], re: /eosinophil/i, not: /%|percent|urine/i, conv: (v, u) => (/10\*?\^?9|x10|e9|g\s*\/\s*l/i.test(u || "") || v < 20 ? v * 1000 : v) },
    { id: "fev1pct", re: /fev1.*(pred|%)|% pred.*fev1/i, not: /fvc/i }, { id: "ratio", loinc: ["19926-5", "19926-5"], re: /fev1\s*\/\s*fvc|fev1.fvc/i, conv: (v) => (v > 1.5 ? v / 100 : v) },
    { id: "ph", loinc: ["2744-1", "2746-6"], re: /^ph\b|\bph\b.*(venous|arterial|blood)/i, not: /urine|fluid/i },
    { id: "pco2", loinc: ["2019-8", "2021-5", "20617-1"], re: /p?v?co2|carbon dioxide.*partial/i, not: /total|bicarb|content/i },
    { id: "hco3", loinc: ["1960-4", "1959-6", "14627-4"], re: /bicarb|hco3/i }, { id: "lactate", loinc: ["2524-7", "32693-4"], re: /lactate|lactic/i, not: /dehydrog|ldh/i },
    { id: "pao2", loinc: ["2703-7"], re: /\bpao2\b|po2.*arter/i }, { id: "spo2", loinc: ["59408-5", "2708-6"], re: /spo2|oxygen saturation|oximetry/i },
    { id: "bmi", loinc: ["39156-5"], re: /body mass index|\bbmi\b/i }];
  async function gather(client, say) {
    const pid = client.patient.id, errors = [], out = { vals: {}, vax: [], smoking: "", dx: [] };
    const get = async (u, name) => { try { return (await client.request(u, { flat: true, pageLimit: 3 })).filter((x) => x.resourceType && x.resourceType !== "OperationOutcome"); } catch (e) { errors.push(name + ": " + (e.message || e)); return []; } };
    (say || (() => {}))("Reading labs, vitals and vaccines…");
    const d = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    try { const pt = await client.patient.read(); out.birth = (pt && pt.birthDate) || ""; } catch (e) { out.birth = ""; }
    const [labs, vit, imm, soc, cond] = await Promise.all([get(`Observation?patient=${pid}&category=laboratory&date=ge${d(365)}&_count=200`, "labs"), get(`Observation?patient=${pid}&category=vital-signs&date=ge${d(5)}&_count=100`, "vitals"),
      get(`Immunization?patient=${pid}&_count=100`, "vaccines"), get(`Observation?patient=${pid}&category=social-history&_count=20`, "smoking"), get(`Condition?patient=${pid}&_count=100`, "problems")]);
    labs.concat(vit).forEach((r) => {
      const q = r.valueQuantity; if (!q || q.value == null) return; const nm = label(r.code), cs = codes(r.code), t = tOf(r);
      RULES.forEach((rule) => { if (!(rule.loinc && rule.loinc.some((c) => cs.includes(c))) && !(rule.re && rule.re.test(nm))) return; if (rule.not && rule.not.test(nm + " " + (q.unit || ""))) return;
        const v = rule.conv ? rule.conv(+q.value, q.unit) : +q.value, cur = out.vals[rule.id]; if (!cur || t > cur.t) out.vals[rule.id] = { v, t, name: nm }; });
    });
    out.vax = imm.filter((r) => /completed|^$/i.test(r.status || "completed")).map((r) => ({ name: label(r.vaccineCode), t: tOf(r) }));
    const s = soc.find((r) => /smok|tobacco/i.test(label(r.code))); if (s) out.smoking = label(s.valueCodeableConcept) || s.valueString || "";
    out.dx = cond.map((c) => label(c.code)).filter(Boolean); out.errors = errors; return out;
  }
  window.CopdChart = { gather };
})();
