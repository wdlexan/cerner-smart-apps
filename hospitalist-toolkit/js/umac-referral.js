/* UMAC referral suggester + PDF values (Island Health form 01-01-121662-0 V4 JUN 2026; fax 250-370-8186). Classic script, no DOM: window.UMACR + module.exports.
   evaluate(input) decides whether a patient qualifies for a UMAC referral and which urgency / Page 2 reason applies; pdfVals() builds the values the Forms tab (tools/forms, id "umac")
   writes into the fillable PDF. REASONS must stay identical to the option values of the "reason" field in tools/forms/forms.js (tests/test_round_umac.js checks this).
   The PDF itself is made by the existing Forms tab (same path as Form 4.1 / BC Cancer): this file only picks the values. Rules are unverified decision support. */
(function (root) {
  const REASONS = {
    cardioresp: "A: Decompensated cardiorespiratory disease (acute HF, rapid AF, pericarditis, severe valve disease, asthma/COPD exacerbation, severe HTN >180/110)",
    anemia: "A: Severe anemia (Hb <70) / severe thrombocytopenia (Plt <50)", cancer: "A: New metastatic disease or likely cancer for work-up", vasculitis: "A: Suspected vasculitis",
    diabetes: "A: Symptomatic diabetes", vte: "A: Venous thromboembolism (VTE)",
    weightloss: "B: Weight loss with B symptoms - diagnostic work-up", nyd: "B: Dyspnea / chest pain / palpitations / syncope NYD", autoimmune: "B: Suspected autoimmune disease / PMR",
    endocrine: "B: Poorly controlled endocrine disease", poorcr: "B: Poorly controlled cardiorespiratory disease (HTN, CAD, HF, asthma, COPD)", renal: "B: New or worsening renal / liver / hematological disorder" };
  const FAX = "250-370-8186";
  const LINESKIP = /\b(?:in\s+remission|history\s+of|hx\s+of|h\/o|past\s+medical|pmhx|prior|previous|remote)\b/i;
  const GUARD = /\b(?:no|not|denies|denied|negative\s+for|ruled\s+out|r\/o|rule\s+out|resolved|without|nil|free\s+of)\b[^.\n;]{0,22}$/i;
  /* an outpatient specialist already following the condition: that condition does not need a UMAC referral */
  const FOLLOWED = /\b(?:already\s+(?:being\s+)?followed|actively\s+followed|followed\s+(?:by|at)\b[^.\n]{0,50}(?:outpatient|clinic|specialist|cardiolog|respirolog|oncolog|nephrolog|hematolog|rheumatolog|endocrin|gastroenterolog|hepatolog)|(?:established|under\s+the\s+care|follows)\s+(?:with|of)\b[^.\n]{0,40}(?:outpatient|clinic|cardiolog|respirolog|oncolog|nephrolog|hematolog|rheumatolog|endocrin|gastroenterolog|hepatolog)|outpatient\s+(?:cardiolog|respirolog|oncolog|nephrolog|hematolog|rheumatolog|endocrin|gastroenterolog|hepatolog)\w*\s+(?:is|are)?\s*(?:following|involved)|(?:has|with)\s+(?:an?\s+)?(?:outpatient|community)\s+(?:cardiolog|respirolog|oncolog|nephrolog|hematolog|rheumatolog|endocrin)\w*)/i;
  /* urgency A rules first (in this order), then B */
  const RULES = [
    { u: "a", key: "cardioresp", re: [/\bADHF\b/, /\bacute\s+(?:on\s+chronic\s+)?(?:HF|heart\s+failure|CHF)\b/i, /\bdecompensated\s+(?:heart\s+failure|HF|CHF)\b/i, /\bacute\s+decompensated\b/i, /\bAF\s+(?:with|w\/)\s+RVR\b/i, /\brapid\s+(?:AF|a-?fib|atrial\s+fibrillation)\b/i, /\batrial\s+fibrillation\s+with\s+rapid\b/i, /\bpericarditis\b/i,
      /\bsevere\s+(?:aortic|mitral|tricuspid|valvular|valve)\b/i, /\bAECOPD\b/, /\bCOPD\s+exacerbation\b/i, /\bacute\s+exacerbation\s+of\s+COPD\b/i, /\bexacerbation\s+of\s+COPD\b/i, /\bsevere\s+asthma\b/i, /\basthma\s+exacerbation\b/i, /\bhypertensive\s+urgency\b/i, /\bsevere\s+hypertension\b/i, /\b(?:BP|blood\s+pressure)\s*[:=]?\s*>\s*180\s*\/\s*110\b/i] },
    { u: "a", key: "vte", re: [/\bPE\b(?!\s*:)/, /\bpulmonary\s+embol\w+/i, /\bDVT\b/, /\bdeep\s+(?:vein|venous)\s+thrombosis\b/i, /\bVTE\b/, /\bvenous\s+thromboembol\w+/i] },
    { u: "a", key: "cancer", re: [/\bnew\s+metastatic\b/i, /\bmetastatic\s+disease\b/i, /\bsuspected\s+(?:malignancy|cancer)\b/i, /\b(?:likely|probable|concerning\s+for)\s+(?:malignancy|cancer)\b/i, /\blikelihood\s+of\s+cancer\b/i] },
    { u: "a", key: "vasculitis", re: [/\b(?:suspected|possible|\?)\s*vasculitis\b/i, /\bvasculitis\s+(?:suspected|NYD)\b/i] },
    { u: "a", key: "diabetes", re: [/\bDKA\b/, /\bdiabetic\s+ketoacidosis\b/i, /\bsymptomatic\s+(?:diabetes|hyperglyc[a]?emia)\b/i, /\bHHS\b/] },
    { u: "b", key: "nyd", re: [/\b(?:syncope|dyspn(?:o)?ea|chest\s+pain|palpitations?|SOB)\s+(?:NYD|not\s+yet\s+diagnosed)\b/i, /\b(?:syncope|dyspn(?:o)?ea|chest\s+pain|palpitations?)\s+(?:of\s+)?(?:unknown|undetermined|unclear)\s+(?:etiology|cause)\b/i] },
    { u: "b", key: "autoimmune", re: [/\bPMR\b/, /\bpolymyalgia\b/i, /\bsuspected\s+(?:autoimmune|connective\s+tissue|rheumatolog)\w*/i, /\bsuspected\s+(?:lupus|sarcoid\w*)\b/i] },
    { u: "b", key: "renal", re: [/\bAKI\b/, /\bacute\s+kidney\s+injury\b/i, /\bworsening\s+(?:renal|kidney|liver)\b/i, /\bnew\s+(?:liver\s+disease|cirrhosis|CKD|renal\s+disease|liver\s+dysfunction)\b/i] },
    { u: "b", key: "poorcr", re: [/\bpoorly\s+controlled\s+(?:HTN|hypertension|CAD|HF|CHF|heart\s+failure|COPD|asthma|cardiorespiratory)\b/i, /\buncontrolled\s+(?:HTN|hypertension)\b/i] },
    { u: "b", key: "endocrine", re: [/\bpoorly\s+controlled\s+(?:diabetes|DM|T2DM|T1DM|thyroid|endocrine|hyperthyroid\w*|hypothyroid\w*)\b/i, /\buncontrolled\s+(?:diabetes|DM)\b/i] }];
  /* primary problem is one UMAC does not take, or comfort care: nothing is suggested */
  const NOT_ACCEPTED = /\b(?:dementia|cognitive\s+(?:decline|impairment)|alzheimer\w*|parkinson\w*|movement\s+disorder|stroke|transient\s+ischemic|seizures?|epilep\w+|neurolog\w+\s+(?:complaint|disorder))\b/i;
  const NOT_ACCEPTED_CS = /\b(?:TIA|CVA)\b/, notAccepted = (t) => NOT_ACCEPTED.test(t) || NOT_ACCEPTED_CS.test(t);
  const PALLIATIVE = /\b(?:comfort\s+care|palliative(?:\s+care)?|end[- ]of[- ]life|hospice|CCO|M3)\b/i;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dmon = (d) => { d = d || new Date(); return String(d.getDate()).padStart(2, "0") + "-" + MON[d.getMonth()] + "-" + d.getFullYear(); };

  /* input: {texts:[{src,text}], problems:[text...] (active, first = primary), reason, code (code status text), labs:{hb,plt} in g/L and x10^9/L}
     -> null, or {urgency:'a'|'b', key, reason, src, snip} */
  function evaluate(inp) {
    inp = inp || {}; const probs = (inp.problems || []).filter(Boolean), primary = [probs[0], inp.reason].filter(Boolean).join(" ");
    if (primary && notAccepted(primary)) return null;
    if (probs.some((x) => PALLIATIVE.test(x)) || (inp.code && /comfort|palliative|M3/i.test(inp.code))) return null;
    const hits = [];
    const lab = inp.labs || {};
    if ((lab.hb != null && lab.hb < 70) || (lab.plt != null && lab.plt < 50)) hits.push({ u: "a", key: "anemia", src: "Labs", snip: (lab.hb != null && lab.hb < 70 ? "Hb " + lab.hb + " g/L" : "") + (lab.plt != null && lab.plt < 50 ? (lab.hb != null && lab.hb < 70 ? ", " : "") + "Plt " + lab.plt : "") });
    (inp.texts || []).forEach((s) => String(s.text || "").split("\n").forEach((line) => {
      if (!line.trim() || LINESKIP.test(line)) return;
      const hb = line.match(/\b(?:Hb|Hgb|hemoglobin)\s*[:=]?\s*(\d{2,3})\b(?!\s*%)/i), pl = line.match(/\b(?:Plt|platelets?)\s*[:=]?\s*(\d{1,3})\b/i);
      if ((hb && +hb[1] < 70 && +hb[1] > 20) || (pl && +pl[1] < 50 && +pl[1] > 0)) { if (!FOLLOWED.test(line) && !GUARD.test(line.slice(0, (hb || pl).index))) hits.push({ u: "a", key: "anemia", src: s.src, snip: line.trim().slice(0, 110) }); }
      const bp = line.match(/\b(?:BP|blood\s+pressure)\b[^\d\n]{0,8}(\d{2,3})\s*\/\s*(\d{2,3})/i);
      if (bp && (+bp[1] > 180 || +bp[2] > 110) && +bp[1] < 300 && !FOLLOWED.test(line)) hits.push({ u: "a", key: "cardioresp", src: s.src, snip: line.trim().slice(0, 110) });
      RULES.forEach((r) => { for (const re of r.re) { const m = re.exec(line); if (!m) continue; if (GUARD.test(line.slice(Math.max(0, m.index - 26), m.index))) continue; if (FOLLOWED.test(line)) continue; hits.push({ u: r.u, key: r.key, src: s.src, snip: line.trim().slice(0, 110) }); return; } });
    }));
    const corpus = (inp.texts || []).map((s) => s.text).join("\n");     // weight loss + B symptoms anywhere in the chart text
    if (/\bweight\s+loss\b/i.test(corpus) && /\b(?:night\s+sweats?|drenching\s+sweats?|B[- ]symptoms?|fevers?)\b/i.test(corpus) && !/\b(?:no|denies)\s+(?:weight\s+loss)\b/i.test(corpus)) hits.push({ u: "b", key: "weightloss", src: "Notes", snip: "weight loss with B symptoms" });
    if (!hits.length) return null;
    const best = hits.find((h) => h.u === "a") || hits[0];
    return { urgency: best.u, key: best.key, reason: REASONS[best.key], src: best.src, snip: best.snip, all: hits.map((h) => h.key).filter((k, i, a) => a.indexOf(k) === i) };
  }
  /* alerts: only MRSA / VRE / C. diff from the isolation field; NONE otherwise */
  function alerts(isolation) {
    const t = String(isolation || ""), a = [];
    if (/\bMRSA\b/i.test(t)) a.push("mrsa"); if (/\bVRE\b/i.test(t)) a.push("vre"); if (/c\.?\s*diff|clostridi/i.test(t)) a.push("cdiff");
    return a.length ? a : ["none"];
  }
  /* values keyed by the Forms tab's UMAC field ids (tools/forms/forms.js) */
  function pdfVals(p, ev, ctx) {
    ctx = ctx || {}; const probs = ((p.admission && p.admission.problems) || []).filter((x) => x && x.text && x.status !== "Resolved").map((x) => String(x.text).split("\n")[0].trim());
    const pend = ((p.pending) || []).filter((t) => t && t.test && !/review/i.test(t.status || "")).map((t) => t.test + (t.status ? " (" + t.status + ")" : ""));
    const fu = String(ctx.followUp || "").split("\n").map((l) => l.replace(/^[-•*\s]+/, "").trim()).filter(Boolean);
    const details = [probs.length ? "Active problems: " + probs.slice(0, 6).join("; ") + "." : "", ev && ev.snip ? "Reason: " + ev.snip.replace(/\s+/g, " ") : "", pend.length ? "Pending: " + pend.join("; ") + "." : "", fu.length ? "Follow-up: " + fu.slice(0, 5).join("; ") + "." : ""].filter(Boolean).join("\n");
    const v = { urgency: ev.urgency, refType: "hospital", priority: "first", reason: ev.reason, details: details.slice(0, 900), alerts: alerts(p.basics && p.basics.isolation), docs: "attached", pmh: "attached", meds: "attached" };
    if (p.basics && p.basics.fp) v.pcp = String(p.basics.fp).split(/[,(\n]/)[0].trim();
    return v;
  }
  const api = { evaluate, pdfVals, alerts, REASONS, FAX, dmon, NOT_ACCEPTED, PALLIATIVE };
  root.UMACR = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
