/* CIHI CMG+ comorbidity & coding-capture PROXY (classic script, no DOM: window.CMG + module.exports).
   An unverified documentation aid, NOT the official CIHI grouper: weights and level cut-offs below are approximations. Output is stored on the patient
   (p.cmgEstimate; POA/Post-Admit choices in p.cmgPoa) inside rounding-notebook-v1, the record TKSyncNotebook reads. */
(function (root) {
  "use strict";
  const CMG = {};
  /* id, label, weight, diagnosis wording, pattern (whole-word; negation-aware), problem-list title to add */
  CMG.COMORB = [
    { id: "sepsis", label: "Sepsis", w: 3, re: /\b(?:sepsis|septic shock|urosepsis|bacteremia)\b/ },
    { id: "resp", label: "Acute respiratory failure", w: 3, re: /\b(?:(?:acute )?(?:hypox[a-z]*|hypercapnic|respiratory) (?:resp(?:iratory)? )?failure|respiratory failure|type [12] resp(?:iratory)? failure)\b/ },
    { id: "hf", label: "Decompensated heart failure", w: 2, re: /\b(?:(?:acute|decompensated|acute on chronic) (?:heart failure|chf|hfref|hfpef)|(?:heart failure|chf|hfref|hfpef) exacerbation|adhf|acute pulmonary edema)\b/ },
    { id: "gib", label: "GI bleed", w: 2, re: /\b(?:gi bleed\w*|gib|(?:upper|lower) gi (?:bleed\w*|hemorrhage)|melena|hematemesis|hematochezia|gastrointestinal (?:bleed\w*|hemorrhage)|variceal bleed\w*)\b/ },
    { id: "delirium", label: "Delirium", w: 2, re: /\bdelirium\b/ },
    { id: "malnut", label: "Malnutrition", w: 2, re: /\b(?:(?:severe |moderate |protein[- ]calorie )?malnutrition|malnourished|cachexia)\b/ },
    { id: "aki", label: "Acute kidney injury", w: 2, re: /\b(?:acute kidney injury|aki|acute renal failure|arf|acute on chronic kidney|aoc?kd)\b/ },
    { id: "pna", label: "Pneumonia", w: 2, re: /\b(?:pneumonia|cap|hap|vap|aspiration pneumonitis)\b/ },
    { id: "cirr", label: "Cirrhosis", w: 2, re: /\b(?:cirrhosis|cirrhotic|decompensated liver)\b/ },
    { id: "coag", label: "Coagulopathy / thrombocytopenia", w: 1, re: /\b(?:coagulopathy|thrombocytopenia|dic|hit)\b/ },
    { id: "dem", label: "Dementia", w: 1, re: /\b(?:dementia|alzheimer\w*|major neurocognitive disorder)\b/ },
    { id: "hypona", label: "Hyponatremia", w: 1, re: /\b(?:hypo-?natr[a]?emia)\b/ },
    { id: "afib", label: "Atrial fibrillation", w: 1, re: /\b(?:a-?fib|atrial fibrillation|atrial flutter|afib)\b/ }
  ];
  CMG.INTERV = [
    { id: "niv", label: "BiPAP / NIV", re: /\b(?:bipap|bi-pap|bpap|bi-?level|niv|non-?invasive ventilation)\b/ },
    { id: "prbc", label: "Transfusion / pRBC", re: /\b(?:prbcs?|transfus\w+|units? of (?:red cells|blood)|red cell transfusion)\b/ },
    { id: "hd", label: "Dialysis / CRRT", re: /\b(?:dialysis|hemodialysis|crrt|cvvh\w*|hemodiafiltration|\bhd\b started)\b/ },
    { id: "endo", label: "Endoscopy", re: /\b(?:egd|endoscopy|colonoscopy|gastroscopy|esophagogastroduodenoscopy|ercp|sigmoidoscopy)\b/ },
    { id: "tpn", label: "TPN", re: /\b(?:tpn|total parenteral nutrition|ppn)\b/ },
    { id: "centesis", label: "Thoracentesis / paracentesis", re: /\b(?:thoracentesis|paracentesis|chest tube|pleural tap)\b/ }
  ];
  const NEG = /\b(?:no|not|never|denies|denied|without|negative for|nil|r\/o|rule[- ]?out|ruled out|if|consider|considering|vs|versus|history of|hx of|prior|previous|family history|declined|cancel\w*|hold|held|may need|might need|would need|plan for)\b[^.\n;]{0,30}$/i;
  /* matches not negated / conditional */
  function found(text, re) {
    const g = new RegExp(re.source, "gi"); let m; while ((m = g.exec(text))) { const pre = text.slice(Math.max(0, m.index - 40), m.index), cut = Math.max(pre.lastIndexOf("."), pre.lastIndexOf("\n"), pre.lastIndexOf(";"));
      if (!NEG.test(cut >= 0 ? pre.slice(cut + 1) : pre)) return m[0]; if (!m[0].length) g.lastIndex++; }
    return "";
  }
  CMG.ageTier = (a) => { a = parseInt(a, 10); if (!isFinite(a)) return ""; return a >= 80 ? "80+" : a >= 60 ? "60–79" : a >= 18 ? "18–59" : "<18"; };
  CMG.level = (score) => (score <= 0 ? 0 : score <= 2 ? 1 : score <= 5 ? 2 : score <= 8 ? 3 : 4);
  /* everything documented about the patient */
  CMG.corpus = function (p) {
    const a = p.admission || {}, parts = [a.raw, a.oneLiner, a.summary, p.reason, p.noteDraft && p.noteDraft.text, p.discharge && p.discharge.diagnosis, p.physio && p.physio.note];
    (a.problems || []).forEach((x) => { if (x && x.text && x.status !== "Resolved") parts.push(x.text + " " + (x.plan || "") + " " + (x.course || "")); });
    (p.notes || []).forEach((n) => { if (n) parts.push((n.text || "") + " " + (n.course || "")); });
    (p.abx || []).length; return parts.filter(Boolean).join("\n");
  };
  /* lines that carry the documented diagnosis: problem titles + SOAP A: lines */
  CMG.diagText = function (p) {
    const a = p.admission || {}, parts = (a.problems || []).filter((x) => x && x.text && x.status !== "Resolved").map((x) => x.text);
    const add = (t) => String(t || "").split("\n").forEach((l) => { const m = /^\s*(?:A|A\/P)\s*:\s*(.+)$/.exec(l) || /^\s*#\s*(.+?):?\s*$/.exec(l); if (m) parts.push(m[1]); });
    (p.notes || []).forEach((n) => add(n && n.text)); add(p.noteDraft && p.noteDraft.text); parts.push(a.oneLiner || "", p.reason || "", p.discharge && p.discharge.diagnosis || "");
    return parts.filter(Boolean).join("\n");
  };
  function labs(p) { const R = root.RW; if (R && R.latestLabs) { const L = R.latestLabs(p.labs || []), o = {}; Object.keys(L).forEach((k) => (o[k] = L[k].v)); return o; } return {}; }
  /* gaps: lab / clinical evidence without the diagnostic word a coder needs */
  CMG.GAPS = [
    { id: "aki", dx: "Acute kidney injury", say: /\b(?:acute kidney injury|aki|acute renal failure|arf|acute on chronic kidney)\b/i, test: (L) => L.cr != null && L.cr > 150, why: (L) => "Cr " + L.cr + " µmol/L" },
    { id: "hypona", dx: "Hyponatremia", say: /\bhypo-?natr[a]?emia\b/i, test: (L) => L.na != null && L.na < 130, why: (L) => "Na " + L.na },
    { id: "anemia", dx: "Anemia", say: /\bana?emi[ac]\b|\bblood loss\b/i, test: (L) => L.hb != null && L.hb < 85, why: (L) => "Hb " + L.hb + " g/L" },
    { id: "sepsis", dx: "Sepsis", say: /\b(?:sepsis|septic|lactic acidosis)\b/i, test: (L) => L.lact != null && L.lact > 2.0, why: (L) => "Lactate " + L.lact },
    { id: "delirium", dx: "Delirium", say: /\bdelirium\b/i, cue: /\b(?:confus\w+|disorient\w+|agitat\w+|altered mental status|\bAMS\b|CAM[- ]positive|hallucinat\w+|sundown\w*)\b/i, why: () => "confusion / agitation documented" }
  ];
  CMG.gaps = function (p) {
    const corp = CMG.corpus(p), L = labs(p), out = [];
    CMG.GAPS.forEach((g) => { let ev = ""; if (g.test && g.test(L)) ev = g.why(L); else if (g.cue) { const c = found(corp, g.cue); if (c) ev = g.why() + ' ("' + c + '")'; }
      if (ev && !found(CMG.diagText(p) + "\n" + corp, g.say)) out.push({ id: g.id, dx: g.dx, evidence: ev }); });
    return out;
  };
  CMG.estimate = function (p, now) {
    const corp = CMG.corpus(p), poa = p.cmgPoa || {}, comorbs = [], inter = [];
    CMG.COMORB.forEach((c) => { const ev = found(corp, c.re); if (ev) comorbs.push({ id: c.id, label: c.label, w: c.w, poa: poa[c.id] !== false, evidence: ev }); });
    CMG.INTERV.forEach((c) => { const ev = found(corp, c.re); if (ev) inter.push({ id: c.id, label: c.label, evidence: ev }); });
    const score = comorbs.reduce((n, c) => n + c.w, 0), gaps = CMG.gaps(p);
    return { age: parseInt(p.age, 10) || null, ageTier: CMG.ageTier(p.age), score, level: CMG.level(score), comorbs, interventions: inter, gaps, updated: now || "" };
  };
  /* recompute + store on the patient; returns true when it changed (so the caller saves) */
  CMG.refresh = function (p, now) {
    const e = CMG.estimate(p, now), old = p.cmgEstimate, k = (x) => JSON.stringify(Object.assign({}, x, { updated: "" }));
    if (old && k(old) === k(e)) return false; p.cmgEstimate = e; return true;
  };
  CMG.setPoa = function (p, id, poa) { p.cmgPoa = p.cmgPoa || {}; if (poa) delete p.cmgPoa[id]; else p.cmgPoa[id] = false; };
  CMG.pill = (e) => e ? "CMG+ Est: Comorb Lvl " + e.level + " · " + e.interventions.length + " Intervention" + (e.interventions.length === 1 ? "" : "s") : "";
  /* A:/P: lines under a "# diagnosis" heading in the notes, else phrases from the problem plan */
  CMG.mgmt = function (p, label) {
    const re = new RegExp("\\b" + String(label).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+") + "\\b", "i"), a = p.admission || {}, out = [];
    const texts = [(p.noteDraft && p.noteDraft.text) || ""].concat((p.notes || []).slice().sort((x, y) => (x.date || "") < (y.date || "") ? 1 : -1).map((n) => n.text || ""));
    for (const t of texts) { const ls = t.split("\n"); for (let i = 0; i < ls.length; i++) { if (!/^\s*#/.test(ls[i]) || !re.test(ls[i])) continue;
      for (let j = i + 1; j < ls.length && !/^\s*#/.test(ls[j]); j++) { const m = /^\s*([AP])\s*:\s*(.+)$/.exec(ls[j]) || /^\s*-\s+(.+)$/.exec(ls[j]); let v = m ? (m[2] || m[1]).trim() : ""; if (m && m[2] && m[1] === "A") { v = v.replace(/\s*\((?:POA|post[- ]?admit)\)\s*$/i, "").trim(); if (v.toLowerCase() === String(label).toLowerCase() || (root.SOAP && root.SOAP.split(v).name.toLowerCase() === String(label).toLowerCase())) v = ""; } if (v && !/\[__\]/.test(v) && out.indexOf(v) < 0) out.push(v); }
      if (out.length) return out; } }
    const pr = (a.problems || []).find((x) => x && re.test(x.text || "")); if (pr && String(pr.plan || "").trim()) return [String(pr.plan).split("\n")[0].trim()];
    return [];
  };
  /* numbered, paste-ready list: every confirmed diagnosis with its POA tag and management */
  CMG.codableList = function (p) {
    const poa = p.cmgPoa || {}, a = p.admission || {}, rows = [], seen = {};
    const add = (title, id) => { if (id) { if (seen["#" + id]) return; seen["#" + id] = 1; } const name = (root.SOAP ? root.SOAP.split(title).name : String(title).replace(/\s*\(.*?\)/g, "").trim()) || title, k = name.toLowerCase(); if (seen[k]) return; seen[k] = 1;
      const isPoa = id ? poa[id] !== false : (a.problems || []).some((x) => x && x.text === title) ? !(p.cmgPoa && p.cmgPoa["p:" + k] === false) : true;
      const m = CMG.mgmt(p, name); rows.push({ name, poa: isPoa, mgmt: m.length ? m.join("; ") : "[__] (document active management)" }); };
    (a.problems || []).filter((x) => x && x.text && x.text.trim() && x.status !== "Resolved").forEach((x) => { const c = CMG.COMORB.find((q) => new RegExp(q.re.source, "i").test(x.text)); add(x.text, c && c.id); });
    ((p.cmgEstimate && p.cmgEstimate.comorbs) || CMG.estimate(p).comorbs).forEach((c) => add(c.label, c.id));
    return rows.map((r, i) => (i + 1) + ". " + r.name + " (" + (r.poa ? "Present on Admission" : "Post-Admit") + ") — " + r.mgmt).join("\n");
  };
  /* de-identified roster summary: counts only; no names, MRNs or rooms */
  CMG.roster = function (patients, now) {
    const pts = (patients || []).filter((p) => p && p.status !== "discharged" && p.status !== "Discharged"), lv = [0, 0, 0, 0, 0]; let cm = 0, iv = 0;
    pts.forEach((p) => { const e = CMG.estimate(p, now); lv[e.level]++; cm += e.comorbs.length; iv += e.interventions.length; });
    const n = pts.length;
    return ["ROSTER ACUITY REPORT (de-identified)", "Total patients: " + n, "Comorbidity level distribution: " + lv.map((c, i) => "Lvl " + i + ": " + c).join(" | "),
      "Average documented comorbidities per patient: " + (n ? (cm / n).toFixed(1) : "0.0"), "Total flagged interventions: " + iv, "(CMG+ proxy estimate; not an official CIHI grouping)"].join("\n");
  };
  root.CMG = CMG;
  if (typeof module !== "undefined" && module.exports) module.exports = CMG;
})(typeof window !== "undefined" ? window : globalThis);
