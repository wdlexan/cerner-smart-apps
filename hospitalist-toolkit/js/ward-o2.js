/* Ward oxygenation + Respiratory Therapist (RT) logic. Classic script (no DOM): window.WardO2 + module.exports.
   Shared by the Rounding notebook (tools/round/index.html, TKSyncNotebook record rounding-notebook-v1), the End-of-Week Handover (js/eow-handover.js)
   and the COPD tool (tools/copd). State lives on the patient: p.basics.o2 = {mode, lpm, venturi, flow, fio2, ipap, epap, bfio2, bmode, trach, target, targetSet}
   and p.rt = {on, note}. Output text is plain: no "Treat:" prefix, no parentheses. Unverified decision support; check local protocols. */
(function (root) {
  "use strict";
  var MODES = [
    { key: "ra", label: "Room Air" },
    { key: "np", label: "Nasal Prongs" },
    { key: "venturi", label: "Venturi Mask" },
    { key: "simple", label: "Simple Mask" },
    { key: "nrb", label: "Non-Rebreather" },
    { key: "hfnc", label: "High-Flow Nasal Cannula" },
    { key: "bipap", label: "BiPAP / CPAP" },
    { key: "trach", label: "Tracheostomy" }
  ];
  var VENTURI = [24, 28, 31, 35, 40, 60];
  var TARGETS = { "88-92": "88–92%", "92-96": "92–96%" };
  var BLANK = "[__]";
  var RT_ESCALATE_NP = 6;           /* nasal prongs at or above this flow (L/min) suggests RT */

  function blank() { return { mode: "", lpm: "", venturi: "", flow: "", fio2: "", ipap: "", epap: "", bdev: "", bfio2: "", bmode: "Continuous", trach: "", target: "", targetSet: false }; }
  function num(v) { if (v === "" || v == null) return null; var n = parseFloat(v); return isNaN(n) ? null : n; }
  function val(v, unit) { var n = num(v); return n == null ? BLANK + (unit ? " " + unit : "") : n + (unit ? " " + unit : ""); }
  function clean(t) { t = String(t == null ? "" : t); for (var i = 0; i < 3; i++) t = t.replace(/\s*\([^()]*\)/g, ""); return t.replace(/(^|[;:.]\s+)treat(?:ment)?\s*:\s*/gi, "$1").replace(/[()]/g, "").replace(/\s{2,}/g, " ").trim(); }
  function modeLabel(k) { for (var i = 0; i < MODES.length; i++) if (MODES[i].key === k) return MODES[i].label; return ""; }
  function targetText(t) { return TARGETS[t] || ""; }
  function targetUpper(t) { return t === "92-96" ? 96 : t === "88-92" ? 92 : null; }

  /* the device text on its own, e.g. "High-flow nasal cannula 40 L/min, FiO2 50%" */
  function device(o) {
    o = o || {}; var m = o.mode;
    if (m === "ra") return "Room air";
    if (m === "np") return "Nasal prongs " + val(o.lpm, "L/min");
    if (m === "venturi") return "Venturi mask " + (num(o.venturi) == null ? BLANK : num(o.venturi)) + "%";
    if (m === "simple") return "Simple mask " + val(o.lpm, "L/min");
    if (m === "nrb") return "Non-rebreather " + val(o.lpm, "L/min");
    if (m === "hfnc") return "High-flow nasal cannula " + val(o.flow, "L/min") + ", FiO2 " + (num(o.fio2) == null ? BLANK : num(o.fio2)) + "%";
    if (m === "bipap") {
      var ip = num(o.ipap), ep = num(o.epap), s;
      if (o.bdev === "cpap" && !(ip != null && ep != null && ip !== ep)) s = "CPAP " + val(ep != null ? o.epap : o.ipap, "cm H2O");   /* the source said CPAP: never print BiPAP */
      else if (o.bdev === "bipap") s = "BiPAP IPAP " + val(o.ipap, "cm H2O").replace(" cm H2O", "") + " / EPAP " + val(o.epap, "cm H2O");
      else if (ip != null && ep != null && ip !== ep) s = "BiPAP IPAP " + ip + " / EPAP " + ep + " cm H2O";
      else if (ip == null && ep != null) s = "CPAP " + ep + " cm H2O";
      else if (ep == null && ip != null) s = "CPAP " + ip + " cm H2O";
      else if (ip != null && ip === ep) s = "CPAP " + ip + " cm H2O";
      else s = "BiPAP IPAP " + BLANK + " / EPAP " + BLANK + " cm H2O";
      return s + ", FiO2 " + (num(o.bfio2) == null ? BLANK : num(o.bfio2)) + "%, " + (o.bmode === "Nocturnal" ? "nocturnal" : "continuous");
    }
    if (m === "trach") { var n = clean(o.trach); return "Tracheostomy" + (n ? ", " + n : ""); }
    return "";
  }
  /* "High-flow nasal cannula 40 L/min, FiO2 50%, target SpO2 88–92%" (empty when nothing is chosen) */
  function format(o) {
    o = o || {}; var d = device(o); if (!d) return o.target ? "Target SpO2 " + targetText(o.target) : "";
    return d + (o.target ? ", target SpO2 " + targetText(o.target) : "");
  }
  function line(o) { var f = format(o); return f ? "Oxygen: " + f : ""; }
  function rtLine(rt) { rt = rt || {}; if (!rt.on) return ""; var n = clean(rt.note); return "Respiratory therapy: following" + (n ? ", " + n : ""); }

  /* does the current device alone warrant RT? */
  function escalated(o) {
    o = o || {}; if (o.mode === "venturi" || o.mode === "nrb" || o.mode === "hfnc" || o.mode === "bipap") return true;
    return o.mode === "np" && num(o.lpm) != null && num(o.lpm) >= RT_ESCALATE_NP;
  }

  /* ---------- negation filter (same idea as the Decline Watch guard) ---------- */
  var NEG = /\b(?:no|not|without|denies|denied|resolved|nil|w\/o|negative for|r\/o|rule[sd]? out|ruled out|free of|off|h\/o|hx of|history of|previous|prior|remote|reversed|decannulated|cleared|declin\w*|refus\w*)\b[^.\n;,]{0,18}$/i;
  function mentioned(text, re) {
    var t = String(text || ""), g = new RegExp(re.source, "ig"), m;
    while ((m = g.exec(t))) { if (!NEG.test(t.slice(Math.max(0, m.index - 40), m.index))) return m[0]; if (m.index === g.lastIndex) g.lastIndex++; }
    return "";
  }
  var RE_MUCUS = /\bmuc[o]?us[- ]plug\w*|\bmucous\s+plug\w*|\bmucus\s+plug\w*/;
  var RE_PHYSIO = /\bchest\s+physio(?:therapy)?\b|\bchest\s+PT\b|\bairway\s+clearance\b/;
  var RE_TRACH = /\btrach(?:eostomy|eotomy)?\b|\btracheostomy\b/;
  var RE_HOMEO2 = /\bhome\s+(?:O2|oxygen)\s+(?:assess\w*|test\w*|qualif\w*|eligib\w*|set\s*up|evaluat\w*)|\b(?:assess\w*|test\w*|qualif\w*|evaluat\w*)\s+(?:for\s+)?home\s+(?:O2|oxygen)|\bambulatory\s+(?:sats?|saturation\w*|oximetry)\b/;
  function reRT(re) { return new RegExp(re.source, "i"); }

  /* pH / pCO2 from a text block: named values (pH 7.29, pCO2 64) or a labelled positional gas (ABG 7.29 / 64 / 30). pH 6.80-7.80, pCO2 10-150 */
  function gasFromText(text) {
    var t = String(text || ""), best = null, m;
    var re = /\bp?H\b[^\d\n]{0,10}([67]\.\d{1,3})/ig;
    while ((m = re.exec(t))) { var ph = parseFloat(m[1]); if (ph < 6.8 || ph > 7.8) continue; var seg = t.slice(m.index, m.index + 160), c = seg.match(/\b(?:[pP][vaV]?\s?CO2|pCO2|PvCO2|PaCO2|CO2)\b[^\d\n]{0,12}(\d{2,3}(?:\.\d)?)/); if (c && +c[1] >= 10 && +c[1] <= 150) best = { ph: ph, pco2: parseFloat(c[1]) }; }
    var pos = /\b(?:vbg|abg|cbg|blood\s*gas|venous\s*gas|arterial\s*gas|gas|ph)\b\s*[:=\-–]?\s*([67]\.\d{1,3})\s*(?:\/|,|;|\s)\s*(\d{2,3}(?:\.\d)?)\s*(?:mmHg)?(?![\d.]*\s*(?:%|mg\b|mcg\b))/ig;
    while ((m = pos.exec(t))) { var p1 = parseFloat(m[1]), p2 = parseFloat(m[2]); if (p1 >= 6.8 && p1 <= 7.8 && p2 >= 10 && p2 <= 150) best = { ph: p1, pco2: p2 }; }
    return best;
  }
  /* newest pH + pCO2 from notebook labs [{name,value,date,time}] */
  function gasFromLabs(labs) {
    var bestPh = null, bestC = null;
    (labs || []).forEach(function (l) {
      if (!l || !l.name) return; var n = String(l.name).trim(), v = parseFloat(String(l.value).replace(/^[<>]=?/, "")); if (isNaN(v)) return; var t = (l.date || "") + (l.time || "");
      if (/^(?:[vap]\s*)?pH\b|\b(?:venous|arterial|capillary)\s+pH\b|^pH\b/i.test(n) && !/urine/i.test(n) && v > 6.5 && v < 8) { if (!bestPh || t >= bestPh.t) bestPh = { v: v, t: t, d: l.date }; }
      else if (/\b(?:p[vac]?\s?CO2|pCO2|PvCO2|PaCO2)\b|\bCO2\b.*\b(?:partial|venous|arterial)\b/i.test(n) && !/total|tco2|bicarb/i.test(n) && v > 10 && v < 200) { if (!bestC || t >= bestC.t) bestC = { v: v, t: t, d: l.date }; }
    });
    return bestPh && bestC ? { ph: bestPh.v, pco2: bestC.v, date: bestPh.d || bestC.d } : null;
  }
  function hypercapnic(g) { return !!g && g.ph != null && g.pco2 != null && g.ph < 7.35 && g.pco2 > 45; }

  /* ---------- deterministic CDS triggers ----------
     ctx: {text, gas:{ph,pco2}|null}. Returns [{id, why, actions[]}]; each carries the RT consult and the ward oxygenation actions for that reason.
     Suppressed per id when p.rtOff[id] is set; the RT consult line is dropped once p.rt.on. */
  function triggers(p, ctx) {
    p = p || {}; ctx = ctx || {}; var o = (p.basics && p.basics.o2) || {}, out = [], off = p.rtOff || {}, tgt = o.target ? targetText(o.target) : "88–92% or 92–96% per target";
    function add(id, why, acts) { if (off[id]) return; out.push({ id: id, why: why, actions: acts }); }
    var RT = "Consult Respiratory Therapy";
    if (escalated(o)) {
      var dev = device(o);
      add("device", dev + (o.mode === "np" ? " at or above " + RT_ESCALATE_NP + " L/min" : ""), [RT, "Titrate oxygen to target SpO2 " + tgt, "Reassess work of breathing and escalation plan every shift", o.mode === "bipap" ? "Daily review of NIV settings and mask fit" : "Check for a gas if drowsy or CO2 retention is possible"]);
    }
    var g = ctx.gas || gasFromText(ctx.text);
    if (hypercapnic(g)) add("hypercapnia", "acute hypercapnic acidosis, pH " + g.ph + " and pCO2 " + g.pco2, [RT, "Repeat gas in 1 to 2 hours", "Target SpO2 88–92% while hypercapnic", "Consider BiPAP titration and escalation level"]);
    var mm = mentioned(ctx.text, RE_MUCUS), mp = mentioned(ctx.text, RE_PHYSIO);
    if (mm || mp) add("secretions", clean(mm || mp), [RT, "Chest physiotherapy and airway clearance", "Humidified oxygen and suction as needed"]);
    var tm = mentioned(ctx.text, RE_TRACH);
    if (tm || o.mode === "trach") add("trach", "tracheostomy", [RT, "Tracheostomy care, humidification or mist and suction", "Spare tube and obturator at the bedside"]);
    var hm = mentioned(ctx.text, RE_HOMEO2);
    if (hm) add("homeo2", clean(hm), [RT, "Home oxygen assessment on room air with resting and walking saturations", "Arterial gas on room air if qualifying for funded home oxygen"]);
    return out;
  }
  function rtSuggested(p, ctx) { return !((p && p.rt && p.rt.on)) && triggers(p, ctx).length > 0; }
  /* one-line bullet text for the Daily Note, plain */
  function triggerBullets(list) { var seen = {}, b = []; (list || []).forEach(function (t) { t.actions.forEach(function (a) { if (!seen[a]) { seen[a] = 1; b.push(a); } }); }); return b; }

  /* set the target when the COPD tool syncs: never overrides a target the user picked by hand */
  function setTargetAuto(p, target) {
    p.basics = p.basics || {}; var o = p.basics.o2 = Object.assign(blank(), p.basics.o2 || {});
    if (!o.targetSet && o.target !== target) { o.target = target; return true; } return false;
  }


  /* ---------- shared UI builders (used by the notebook Basics card and the COPD tool); handlers are globals o2Mode(key), o2Set(k, v), o2Target(key) defined by each page ---------- */
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fields(o) {
    o = o || {}; var m = o.mode;
    function nm(k, ph, min, max, st) { return '<input type="number" min="' + min + '" max="' + max + '" step="' + (st || 1) + '" value="' + esc(o[k] || "") + '" placeholder="' + ph + '" style="width:84px" oninput="o2Set(\'' + k + '\',this.value)">'; }
    if (m === "np") return '<label class="mut">Flow ' + nm("lpm", "1–6", 1, 6, 0.5) + " L/min</label>";
    if (m === "venturi") return '<label class="mut">FiO2 <select onchange="o2Set(\'venturi\',this.value)"><option value="">Select</option>' + VENTURI.map(function (v) { return '<option value="' + v + '"' + (String(o.venturi) === String(v) ? " selected" : "") + ">" + v + "%</option>"; }).join("") + "</select></label>";
    if (m === "simple") return '<label class="mut">Flow ' + nm("lpm", "5–10", 5, 10, 0.5) + " L/min</label>";
    if (m === "nrb") return '<label class="mut">Flow ' + nm("lpm", "10–15", 10, 15, 1) + " L/min</label>";
    if (m === "hfnc") return '<label class="mut">Flow ' + nm("flow", "L/min", 5, 70) + ' L/min</label> <label class="mut">FiO2 ' + nm("fio2", "%", 21, 100) + " %</label>";
    if (m === "bipap") return '<label class="mut">IPAP ' + nm("ipap", "cmH2O", 4, 40) + '</label> <label class="mut">EPAP / CPAP ' + nm("epap", "cmH2O", 3, 25) + '</label> <label class="mut">FiO2 ' + nm("bfio2", "%", 21, 100) + ' %</label> <select onchange="o2Set(\'bmode\',this.value)">' + ["Continuous", "Nocturnal"].map(function (v) { return "<option" + (o.bmode === v ? " selected" : "") + ">" + v + "</option>"; }).join("") + "</select>";
    if (m === "trach") return '<input type="text" value="' + esc(o.trach || "") + '" placeholder="Settings / mist note, e.g. cuffed 7.0, mist 40%" style="min-width:280px" oninput="o2Set(\'trach\',this.value)">';
    return "";
  }
  function modesHtml(o) { return MODES.map(function (m) { return '<button type="button" class="chip o2p' + ((o || {}).mode === m.key ? " on" : "") + '" onclick="o2Mode(\'' + m.key + '\')">' + m.label + "</button>"; }).join(""); }
  function targetHtml(o) { return Object.keys(TARGETS).map(function (k) { return '<button type="button" class="chip o2p' + ((o || {}).target === k ? " on" : "") + '" onclick="o2Target(\'' + k + '\')">' + TARGETS[k] + "</button>"; }).join(""); }


  /* ---------- structured detail (RW.o2Detail in js/round-workflow.js) -> the p.basics.o2 record ---------- */
  function fromDetail(d) {
    if (!d || !d.mode) return null; var o = blank();
    Object.keys(d).forEach(function (k) { if (k in o && k !== "target" && k !== "targetSet") o[k] = d[k]; });
    if (d.mode === "bipap") { o.bfio2 = d.fio2 || d.bfio2 || ""; o.fio2 = ""; } else o.bfio2 = "";
    return o;
  }
  /* compact tab badge: "6L NP", "28% Venturi", "HFNC 40L", "BiPAP", "RA" ("" when nothing is chosen) */
  function badge(o) {
    o = o || {}; var m = o.mode, n = function (v) { return num(v); };
    if (m === "ra") return "RA";
    if (m === "np") return n(o.lpm) != null ? n(o.lpm) + "L NP" : "NP";
    if (m === "venturi") return n(o.venturi) != null ? n(o.venturi) + "% Venturi" : "Venturi";
    if (m === "simple") return n(o.lpm) != null ? "Mask " + n(o.lpm) + "L" : "Mask";
    if (m === "nrb") return "NRB";
    if (m === "hfnc") return n(o.flow) != null ? "HFNC " + n(o.flow) + "L" : "HFNC";
    if (m === "bipap") { var ip = n(o.ipap), ep = n(o.epap), two = ip != null && ep != null && ip !== ep; if (o.bdev === "cpap" && !two) return "CPAP"; if (o.bdev === "bipap") return "BiPAP"; return (ip != null && ep != null && ip !== ep) || (ip == null && ep == null) ? "BiPAP" : "CPAP"; }
    if (m === "trach") return "Trach";
    return "";
  }
  /* ---------- pasted Cerner RT note -> {o2, target, wean[], home[], status} (null when nothing useful) ----------
     Device and flow come from RW.o2Detail. Target SpO2 only when written as a range (88-92 or 92-96). Weaning and home O2 sentences are kept as short plain lines. */
  function detailFn() {
    if (root.RW && root.RW.o2Detail) return root.RW.o2Detail;
    try { var m = require("./round-workflow.js"); return (m.RW || m).o2Detail || null; } catch (e) { return null; }
  }
  var RE_WEAN = /\b(?:wean\w*|titrat\w+|trial (?:off|of)|decreas\w+|down to|turn(?:ed)? down|step(?:ped)? down|try(?:ing)? (?:RA|room air|off)|come off|taper\w*)\b/i;
  var RE_HOME = /\bhome (?:O2|oxygen)\b|\bambulatory (?:sat\w*|oximetry)|\bexertional (?:desat\w*|sat\w*)|\bwalk(?:ing)? (?:test|sat\w*)|\b6\s*MWT\b|\bqualif\w+ for (?:home )?(?:O2|oxygen)\b|\bO2 (?:assessment|testing)\b/i;
  function rtParse(text) {
    var t = String(text == null ? "" : text); if (!t.trim()) return null;
    var f = detailFn(), det = f ? f(t) : null, o2 = fromDetail(det), target = "";
    var m = /\b(?:target|goal|keep|maintain|aim)\b[^.\n]{0,28}?\b(88|92)\s*(?:-|–|—|to|and)\s*(92|96)\s*%?/i.exec(t) || /\bsats?\s*(?:range\s*)?(88|92)\s*(?:-|–|—)\s*(92|96)\b/i.exec(t);
    if (m && TARGETS[m[1] + "-" + m[2]]) target = m[1] + "-" + m[2];
    var sents = t.split(/(?<=[.!?])\s+|\n+/), wean = [], home = [], seen = {};
    sents.forEach(function (x) {
      var c = clean(x).replace(/^[-*•\s]+/, "").replace(/[.;\s]+$/, ""); if (!c || c.length < 6 || seen[c]) return; seen[c] = 1;
      if (c.length > 160) c = c.slice(0, 157).replace(/\s+\S*$/, "");
      if (RE_HOME.test(c)) home.push(c); else if (RE_WEAN.test(c)) wean.push(c);
    });
    wean = wean.slice(0, 2); home = home.slice(0, 2);
    var status = wean.concat(home).join("; ");
    if (!o2 && !target && !status) return null;
    return { o2: o2, detail: det, target: target, wean: wean, home: home, status: status };
  }

  var api = { MODES: MODES, VENTURI: VENTURI, TARGETS: TARGETS, BLANK: BLANK, RT_ESCALATE_NP: RT_ESCALATE_NP, blank: blank, device: device, format: format, line: line, rtLine: rtLine, fromDetail: fromDetail, badge: badge, rtParse: rtParse, modeLabel: modeLabel,
    targetText: targetText, targetUpper: targetUpper, escalated: escalated, triggers: triggers, rtSuggested: rtSuggested, triggerBullets: triggerBullets, gasFromText: gasFromText,
    gasFromLabs: gasFromLabs, fields: fields, modesHtml: modesHtml, targetHtml: targetHtml, esc: esc, hypercapnic: hypercapnic, mentioned: mentioned, setTargetAuto: setTargetAuto, clean: clean };
  root.WardO2 = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
