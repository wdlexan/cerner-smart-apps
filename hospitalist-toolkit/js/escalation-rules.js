/* Shared escalation / service-appropriateness rule engine: used by the ED Screen (admission triage: "should this consult go to ICU, CCU, Surgery or Psychiatry instead of Hospitalist?")
   and by the Rounding notebook's Ward Escalation Check (an admitted patient who has become too unstable or inappropriate for a general ward). Classic script: window.ESC + module.exports. No DOM.
   Four pathways: icu (ICU / Outreach), ccu (CCU), surg (Surgery), psych (Psychiatry). A trigger is either a threshold on a value (chart value first, else the LAST value written in the text) or a negation-aware phrase.
   Stale-data rule: callers pass ONLY current text (ward mode: recent notes + today's draft; ED mode: the ED / admission note) so an old ED hypotension never alarms a stable ward patient.
   Unverified decision support: check local escalation criteria. It orders and calls nothing. */
(function (root) {
  "use strict";
  var PATHS = { icu: { dest: "ICU / Outreach", title: "ICU / HDU escalation" }, ccu: { dest: "CCU", title: "CCU / Cardiology escalation" }, surg: { dest: "Surgery", title: "Surgical / procedural transfer" }, psych: { dest: "Psychiatry", title: "Psychiatry / specialized unit transfer" } };
  var ORDER = ["icu", "ccu", "surg", "psych"];
  var HOME_O2 = "home|chronic|nocturnal|at night|overnight|OSA|sleep apnea|baseline|his own|her own";
  // kw: phrase regex source; ign: extra "ignore when this is just before the match" regex source; v: threshold {k,op,n}; combo: kw + (kw2 or value)
  var T = [
    { id: "icu-hypo", path: "icu", label: "Hypotension: SBP < 90 or MAP < 65 (refractory to fluids)", v: [{ k: "SBP", op: "<", n: 90 }, { k: "MAP", op: "<", n: 65 }] },
    { id: "icu-press", path: "icu", label: "Vasopressor need", kw: "vasopressors?|norepinephrine|noradrenaline|levophed|vasopressin|phenylephrine infusion|neosynephrine|on pressors?|needs? pressors?|pressor requirement|starting pressors?", ign: "off|weaned off|wean(?:ing)? off|no|without", sent: "weaned off|off (?:the )?(?:vasopressors?|pressors?)|no longer|discontinued|stopped|came off" },
    { id: "icu-o2", path: "icu", label: "Escalating oxygen: HFNC, BiPAP / NIV, FiO2 >= 50% or RR > 30", kw: "HFNC|high[- ]flow(?: nasal| oxygen| O2)?|optiflow|BiPAP|bi-level|non-?invasive ventilation|\\bNIV\\b", ign: HOME_O2 + "|home|off|weaned off|weaned from|weaning|came off|discontinued|stopped",
      v: [{ k: "FiO2", op: ">=", n: 50 }, { k: "RR", op: ">", n: 30 }] },
    { id: "icu-acid", path: "icu", label: "Severe acidosis: pH < 7.25 or lactate > 4.0", v: [{ k: "pH", op: "<", n: 7.25 }, { k: "Lactate", op: ">", n: 4 }] },
    { id: "icu-airway", path: "icu", label: "Airway threat or GCS <= 8 (or fall >= 2)", kw: "airway compromise|airway threat|impending (?:respiratory )?(?:failure|arrest)|stridor|unable to protect (?:his|her|their|the) airway|cannot protect (?:his|her|their|the) airway|needs? intubation|obtunded|unresponsive",
      v: [{ k: "GCS", op: "<=", n: 8 }, { k: "GCSdrop", op: ">=", n: 2 }] },
    { id: "icu-sz", path: "icu", label: "Status epilepticus", kw: "status epilepticus|continuous seizures?|refractory seizures?|recurrent seizures without return to baseline" },
    { id: "ccu-stemi", path: "ccu", label: "STEMI / killer ECG pattern (ST elevation, new LBBB, Wellens, de Winter, posterior MI)", kw: "STEMI|ST[- ]elevations?|new LBBB|posterior (?:MI|infarct\\w*)|Wellens|de Winter|hyperacute T|occlusion MI|killer ECG" },
    { id: "ccu-block", path: "ccu", label: "High-grade AV block (Mobitz II / third degree)", kw: "Mobitz (?:type )?(?:II|2)|third[- ]degree (?:AV )?block|3rd[- ]degree (?:AV )?block|complete heart block|\\bCHB\\b|high[- ]grade AV block|2:1 AV block" },
    { id: "ccu-vt", path: "ccu", label: "Sustained VT / VF", kw: "sustained (?:VT|ventricular tachycardia)|ventricular fibrillation|\\bV[- ]?fib\\b|pulseless VT|torsades|VT storm|monomorphic VT|polymorphic VT", ign: "non-?sustained|NSVT" },
    { id: "ccu-cs", path: "ccu", label: "Cardiogenic shock", kw: "cardiogenic shock|low[- ]output (?:state|syndrome)" },
    { id: "surg-abd", path: "surg", label: "Acute surgical abdomen / perforation / mesenteric ischemia", kw: "acute abdomen|surgical abdomen|peritonitis|peritoneal signs|rigid abdomen|perforat(?:ion|ed)|free (?:intraperitoneal )?air|pneumoperitoneum|mesenteric ischemia|ischemic bowel|bowel ischemia|pneumatosis|portal venous gas", ign: "tympanic|eardrum|TM " },
    { id: "surg-gib", path: "surg", label: "Hemodynamically unstable GI bleed", combo: { a: "GI bleed|GIB|melena|hematemesis|hematochezia|variceal|rectal bleeding|upper GI bleed", b: "hemodynamically unstable|hypotensive|ongoing bleeding|massive (?:bleed|transfusion)|\\bMTP\\b|transfus(?:ed|ion) (?:of )?\\d|persistent bleeding", v: [{ k: "SBP", op: "<", n: 90 }, { k: "MAP", op: "<", n: 65 }] } },
    { id: "surg-nsti", path: "surg", label: "Necrotizing soft tissue infection", kw: "necrotizing (?:fasciitis|soft[- ]tissue infection|infection)|\\bNSTI\\b|Fournier|gas gangrene|crepitus" },
    { id: "surg-limb", path: "surg", label: "Acute limb ischemia", kw: "acute limb ischemia|cold pulseless|pulseless (?:cold )?(?:leg|foot|limb|extremity)|six P'?s|6 P'?s" },
    { id: "surg-comp", path: "surg", label: "Compartment syndrome", kw: "compartment syndrome" },
    { id: "psych-acute", path: "psych", label: "Acute psychiatric emergency / active suicidality (confirm medical clearance)", kw: "(?:active|current) suicidal(?: ideation)?|suicidal ideation with (?:a )?plan|suicidal(?:ity)? with (?:intent|plan)|suicide attempt|attempted suicide|intentional overdose|intent to (?:harm|kill) (?:self|himself|herself|themselves)|acute psychosis|acutely psychotic|command hallucinations|acute mania|manic episode|psychiatric emergency", ign: "passive" }
  ];
  var NEG_BEFORE = /\b(?:no|not|denies|denied|without|negative for|neg for|never|ruled out|rule out|r\/o|resolved|history(?: of)?|hx(?: of)?|h\/o|family history|prior|previous|remote|s\/p|status post|weaned off|discontinued|d\/c'?d|stopped|no longer|nil|query|\?)\b/i;
  var NEG_AFTER = /^\W{0,3}(?:was |were |has been |is |now )?(?:ruled out|resolved|negative|absent|not present|discontinued|stopped|weaned|off|excluded)\b/i;
  var snip = function (t, i, n) { return String(t).slice(Math.max(0, i - 15), i + n + 20).replace(/\s+/g, " ").trim(); };
  function findPhrase(text, src, ign, sent) {
    var re = new RegExp("(?<![A-Za-z0-9])(?:" + src + ")(?![A-Za-z0-9])", "gi"), m, t = String(text || ""), ignRe = ign ? new RegExp("(?:" + ign + ")\\W*(?:\\w+\\W+){0,2}$", "i") : null;
    while ((m = re.exec(t))) {
      var pre = t.slice(Math.max(0, m.index - 45), m.index), cut = Math.max(pre.lastIndexOf("."), pre.lastIndexOf(";"), pre.lastIndexOf("\n")); pre = pre.slice(cut + 1);
      var post = t.slice(m.index + m[0].length, m.index + m[0].length + 25);
      if (sent) { var a = Math.max(t.lastIndexOf(".", m.index), t.lastIndexOf("\n", m.index)) + 1, bI = t.slice(m.index).search(/[.\n]/), sentence = t.slice(a, bI < 0 ? t.length : m.index + bI); if (new RegExp(sent, "i").test(sentence)) { continue; } }
      if (NEG_BEFORE.test(pre) || NEG_AFTER.test(post) || (ignRe && ignRe.test(pre))) { if (m.index === re.lastIndex) re.lastIndex++; continue; }
      return m[0].replace(/\s+/g, " ");
    }
    return "";
  }
  /* last value written in the text for each variable (newest at the end of the text) */
  var VALRE = {
    SBP: [/\b(?:SBP|systolic(?: BP)?)\s*[:=]?\s*(\d{2,3})\b/gi, /\bBP\s*[:=]?\s*(\d{2,3})\s*\/\s*\d{2,3}\b/gi], MAP: [/\bMAP\s*[:=]?\s*(\d{2,3})\b/gi],
    RR: [/\b(?:RR|resp(?:iratory)? rate)\s*[:=]?\s*(\d{1,2})\b/gi], FiO2: [/\bFiO2\s*[:=]?\s*(\d{1,3}(?:\.\d+)?)\s*%?/gi],
    pH: [/\bpH\s*[:=]?\s*([67]\.\d{1,2})\b/gi], Lactate: [/\b(?:lactate|lactic acid)\s*[:=]?\s*(\d{1,2}(?:\.\d)?)\b/gi]
  };
  var RANGE = { SBP: [40, 300], MAP: [20, 200], RR: [4, 70], FiO2: [21, 100], pH: [6.5, 7.8], Lactate: [0.1, 30], GCS: [3, 15] };
  var inR = function (k, n) { return isFinite(n) && n >= RANGE[k][0] && n <= RANGE[k][1]; };
  function textValues(text) {
    var t = String(text || ""), out = {};
    Object.keys(VALRE).forEach(function (k) { var best = null; VALRE[k].forEach(function (re) { var m; re.lastIndex = 0; while ((m = re.exec(t))) { var n = parseFloat(m[1]); if (k === "FiO2" && n > 0 && n <= 1) n *= 100; if (inR(k, n) && (!best || m.index > best.i)) best = { i: m.index, n: n }; if (m.index === re.lastIndex) re.lastIndex++; } }); if (best) out[k] = best.n; });
    var g = [], gm, gre = /\bGCS\s*[:=]?\s*(\d{1,2})(?:\s*(?:→|->|to)\s*(\d{1,2}))?/gi;
    while ((gm = gre.exec(t))) { [gm[1], gm[2]].forEach(function (x) { if (x != null && inR("GCS", +x)) g.push(+x); }); }
    if (g.length) { out.GCS = g[g.length - 1]; if (g.length > 1) out.GCSdrop = Math.max.apply(null, g.slice(0, -1)) - g[g.length - 1]; }
    return out;
  }
  /* chart values: FHIR Observations (newest within 24 h; labs / gases 48 h) */
  var LOINC = { SBP: ["8480-6"], MAP: ["8478-0"], RR: ["9279-1"], FiO2: ["3150-0"], pH: ["2744-1", "11558-4", "2746-6"], Lactate: ["2524-7", "32693-4"], GCS: ["9269-2"] };
  function valuesFromObs(obs, now) {
    now = now || Date.now(); var best = {}, gcs = [];
    (obs || []).forEach(function (o) {
      var q = o && o.valueQuantity, t = Date.parse(o && (o.effectiveDateTime || (o.effectivePeriod && o.effectivePeriod.start) || o.issued)); if (!q || !isFinite(q.value) || !isFinite(t)) return;
      var codes = ((o.code && o.code.coding) || []).map(function (c) { return String(c.code || ""); });
      Object.keys(LOINC).forEach(function (k) {
        if (!LOINC[k].some(function (c) { return codes.indexOf(c) >= 0; })) return; var v = +q.value; if (k === "FiO2" && v > 0 && v <= 1) v *= 100;
        if (!inR(k, v) || now - t > ((k === "pH" || k === "Lactate") ? 48 : 24) * 36e5) return;
        if (k === "GCS") gcs.push({ t: t, v: v }); if (!best[k] || t > best[k].t) best[k] = { t: t, v: v };
      });
    });
    var out = {}; Object.keys(best).forEach(function (k) { out[k] = best[k].v; });
    if (gcs.length > 1) { gcs.sort(function (a, b) { return a.t - b.t; }); out.GCSdrop = Math.max.apply(null, gcs.slice(0, -1).map(function (x) { return x.v; })) - gcs[gcs.length - 1].v; }
    return out;
  }
  /* pasted lab rows [{name,value,unit,date,time}] for lactate / pH within 48 h */
  function valuesFromLabs(labs, now) {
    now = now || Date.now(); var best = {};
    (labs || []).forEach(function (l) {
      var v = parseFloat(l && l.value), t = l && l.date ? Date.parse(l.date + "T" + (l.time || "12:00")) : NaN; if (!isFinite(v) || !isFinite(t) || now - t > 48 * 36e5) return;
      var k = /lactate|lactic/i.test(l.name || "") ? "Lactate" : /^\s*(?:blood |venous |arterial )?ph\s*(?:\(|$)|^\s*ph\b/i.test(l.name || "") ? "pH" : ""; if (!k || !inR(k, v)) return; if (!best[k] || t > best[k].t) best[k] = { t: t, v: v };
    });
    var out = {}; Object.keys(best).forEach(function (k) { out[k] = best[k].v; }); return out;
  }
  var OPS = { "<": function (a, b) { return a < b; }, "<=": function (a, b) { return a <= b; }, ">": function (a, b) { return a > b; }, ">=": function (a, b) { return a >= b; } };
  var VLAB = { SBP: "SBP", MAP: "MAP", RR: "RR", FiO2: "FiO2", pH: "pH", Lactate: "lactate", GCS: "GCS", GCSdrop: "GCS drop" };
  var fmt = function (k, n) { return VLAB[k] + " " + (k === "FiO2" ? n + "%" : String(+(+n).toFixed(2))); };
  function vHit(list, V) { for (var i = 0; i < (list || []).length; i++) { var c = list[i]; if (V[c.k] != null && OPS[c.op](V[c.k], c.n)) return fmt(c.k, V[c.k]); } return ""; }

  /* o = {text, values (chart values, win over text), mode:'ward'|'ed'} -> {hits:[{id,path,dest,label,ev,check}], byPath, paths, values} */
  function evaluate(o) {
    o = o || {}; var text = String(o.text || ""), V = textValues(text), cv = o.values || {};
    Object.keys(cv).forEach(function (k) { if (cv[k] != null && isFinite(cv[k])) V[k] = +cv[k]; });
    var refractory = /refractory|despite (?:\d|fluid|bolus|resuscitation|adequate)|fluid[- ]refractory|failed (?:a )?fluid|persistent(?:ly)? hypotens|no response to fluids?/i.test(text);
    var hits = [];
    T.forEach(function (d) {
      var ev = [];
      if (d.kw) { var p = findPhrase(text, d.kw, d.ign, d.sent); if (p) ev.push("“" + p.toLowerCase() + "”"); }
      if (d.v && !d.combo) { var h = vHit(d.v, V); if (h) ev.push(h); }
      if (d.combo) { var a = findPhrase(text, d.combo.a), b = findPhrase(text, d.combo.b), vv = vHit(d.combo.v, V); if (a && (b || vv)) ev.push("“" + a.toLowerCase() + "”" + (vv ? ", " + vv : b ? ", “" + b.toLowerCase() + "”" : "")); }
      if (ev.length) hits.push({ id: d.id, path: d.path, dest: PATHS[d.path].dest, label: d.label, ev: ev, check: d.id === "icu-hypo" && !refractory });
    });
    var byPath = {}; ORDER.forEach(function (k) { byPath[k] = hits.filter(function (h) { return h.path === k; }); });
    return { hits: hits, byPath: byPath, paths: ORDER.filter(function (k) { return byPath[k].length; }), values: V, mode: o.mode || "ward" };
  }
  /* interventions already tried, found in the text */
  var TRIED = [["IV fluid bolus", "bolus(?:es)?|fluid resuscitation|IV fluids?|\\d{3,4}\\s*mL (?:NS|LR)"], ["Oxygen / HFNC / BiPAP", "HFNC|high[- ]flow|optiflow|BiPAP|\\bNIV\\b|non-?rebreather|\\bNRB\\b|supplemental O2|nasal prongs"], ["Vasopressor", "norepinephrine|levophed|vasopressin|phenylephrine|vasopressors?|pressors?"],
    ["Antibiotics", "antibiotics?|piperacillin|tazobactam|ceftriaxone|meropenem|vancomycin|cefazolin"], ["Transfusion", "transfus\\w+|PRBC|packed red"], ["Naloxone", "naloxone|narcan"], ["Insulin / dextrose", "insulin infusion|D50|dextrose"], ["Anticonvulsant", "lorazepam|midazolam|levetiracetam|phenytoin|valproate"], ["Diuretic", "furosemide|lasix"], ["Cultures / imaging done", "blood cultures?|CT (?:abdo\\w*|head|chest|angio\\w*)|CTA|ultrasound|echo"]];
  function interventions(text) { return TRIED.filter(function (x) { return findPhrase(text, x[1]); }).map(function (x) { return x[0]; }); }
  function severeDecline(dwResults) { return (dwResults || []).filter(function (x) { return x && x.rule && x.rule.severity === "high"; }).map(function (x) { return x.rule.title; }); }
  function sbar(c) {
    var r = c.res || { hits: [], values: {}, paths: [] }, V = r.values || {}, pa = r.paths || [], dests = pa.map(function (k) { return PATHS[k].dest; });
    var PH = "[__]", vals = ["SBP", "MAP", "RR", "FiO2", "pH", "Lactate", "GCS"].filter(function (k) { return V[k] != null; }).map(function (k) { return fmt(k, V[k]); });
    var tried = c.tried && c.tried.length ? c.tried.join(", ") : PH;
    return ["SBAR Escalation Note", "",
      "S: " + (c.age || PH) + (c.sex || "") + " on the medical ward: " + (r.hits.length ? r.hits.map(function (h) { return h.label.split(":")[0] + " (" + h.ev.join(", ") + ")"; }).join("; ") : "clinical deterioration") + ". Requesting " + (dests.join(" / ") || PH) + " assessment.",
      "B: Working diagnosis: " + (c.dx || PH) + (c.day ? " | hospital day " + c.day : "") + ". Code status / GOC: " + (c.code || PH) + (c.code ? "" : " (confirm before calling)") + ".",
      "A: Triggering vitals / labs: " + (vals.join(", ") || PH) + ". Interventions already tried: " + tried + ".",
      "R: Urgent " + (dests.join(" / ") || PH) + " review / transfer; goals of care confirmed: " + PH + "."].join("\n");
  }
  var api = { PATHS: PATHS, ORDER: ORDER, TRIGGERS: T, evaluate: evaluate, textValues: textValues, valuesFromObs: valuesFromObs, valuesFromLabs: valuesFromLabs, interventions: interventions, severeDecline: severeDecline, sbar: sbar, findPhrase: findPhrase };
  root.ESC = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
