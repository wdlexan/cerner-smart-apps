/* Hospital-stay timeline (no DOM in build/text; html() returns a string). Classic script: window.STL + module.exports.
   Two lanes per day: "Meds & Interventions" (starts / holds / stops / dose changes of key treatments) and "Trajectory & Milestones"
   (lab inflections, weight / net fluid shifts, orthostatic status, imaging / consult / transfer / discharge milestones).
   Reads only the notebook patient record p (admitDate, notes, noteDraft, labs, abx, snaps, imaging, consults, discharge.edd, admission.raw).
   Resilient: undated, partial ("Dec 3", "12/03") or unparseable dates never throw; undated items go to a separate list and a sparse
   record gives { empty:true, message }. Wording / thresholds are unverified decision support. */
(function (root) {
  "use strict";
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], MI = {};
  MON.forEach(function (m, i) { MI[m.toLowerCase()] = i + 1; });
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  function valid(y, m, d) { if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return ""; var t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 ? y + "-" + pad(m) + "-" + pad(d) : ""; }
  function ms(iso) { return /^\d{4}-\d\d-\d\d$/.test(iso || "") ? Date.parse(iso + "T00:00:00Z") : NaN; }
  function dayDiff(a, b) { return Math.round((ms(b) - ms(a)) / 864e5); }

  /* parseDate("Dec 3", "2026-12-01") -> "2026-12-03"; "" when not a full day (month-only, garbage, empty) */
  function parseDate(s, ref) {
    s = String(s == null ? "" : s).trim(); if (!s) return "";
    var ry = +(/^(\d{4})/.exec(ref || "") || [0, new Date().getFullYear()])[1], m, y, mo, d;
    if ((m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?!\d)/.exec(s))) return valid(+m[1], +m[2], +m[3]);
    function yearFor(mo, d) {   // no year given: use the admission year, roll into the next year when that lands well before admission
      var iso = valid(ry, mo, d); if (iso && ref && ms(ref) === ms(ref) && dayDiff(iso, ref) > 45) iso = valid(ry + 1, mo, d); return iso;
    }
    if ((m = /^(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{2,4}))?(?!\d)/.exec(s))) {
      var a = +m[1], b = +m[2]; y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : 0; mo = a; d = b; if (a > 12 && b <= 12) { mo = b; d = a; }
      return y ? valid(y, mo, d) : yearFor(mo, d);
    }
    if ((m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?(?!\d)/.exec(s)) && MI[m[1].slice(0, 3).toLowerCase()]) { mo = MI[m[1].slice(0, 3).toLowerCase()]; return m[3] ? valid(+m[3], mo, +m[2]) : yearFor(mo, +m[2]); }
    if ((m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?(?:,?\s*(\d{4}))?(?!\d)/.exec(s)) && MI[m[2].slice(0, 3).toLowerCase()]) { mo = MI[m[2].slice(0, 3).toLowerCase()]; return m[3] ? valid(+m[3], mo, +m[1]) : yearFor(mo, +m[1]); }
    return "";
  }
  function dLabel(iso) { return MON[+iso.slice(5, 7) - 1] + " " + (+iso.slice(8, 10)); }

  /* plain text only: no Markdown symbols reach the UI */
  function clean(t) { return String(t == null ? "" : t).replace(/[*_`#>~|]+/g, "").replace(/^\s*[-•]\s+/, "").replace(/\s+/g, " ").trim(); }

  var KEY = new RegExp("\\b(?:furosemide|lasix|bumetanide|torsemide|diuretics?|hydrochlorothiazide|hctz|metolazone|spironolactone|amlodipine|nifedipine|metoprolol|bisoprolol|carvedilol|atenolol|ramipril|lisinopril|perindopril|enalapril|losartan|valsartan|candesartan|irbesartan|diltiazem|verapamil|hydralazine|antihypertensives?|ace ?i|arb|sglt2i?|empagliflozin|dapagliflozin|sacubitril|entresto|heparin|enoxaparin|dalteparin|tinzaparin|apixaban|rivaroxaban|dabigatran|edoxaban|warfarin|doacs?|anticoag\\w*|aspirin|clopidogrel|ticagrelor|antibiotics?|antimicrobials?|ceftriaxone|cefazolin|cefalexin|cephalexin|cefepime|ceftazidime|pip-?tazo|piperacillin|tazocin|meropenem|ertapenem|vancomycin|azithromycin|doxycycline|ciprofloxacin|levofloxacin|moxifloxacin|amoxicillin|clavulanate|ampicillin|cloxacillin|clindamycin|metronidazole|trimethoprim|bactrim|nitrofurantoin|gentamicin|tobramycin|linezolid|fluconazole|acyclovir|oseltamivir|remdesivir|insulin|metformin|gliclazide|prednisone|prednisolone|dexamethasone|hydrocortisone|methylprednisolone|steroids?|oxygen|o2|nasal prongs|bipap|cpap|hfno|high.flow|transfus\\w*|prbc|packed red|iron|ferric|venofer|potassium|kcl|magnesium|phosphate|bicarb\\w*|albumin|ivf|iv fluids?|bolus|saline|physio\\w*|physical therapy|pt|ot|hip protectors?|mobili[sz]\\w*|compression stockings?|walker)\\b", "i");
  var VERB = /\b(start(?:ed|ing)?|begin|began|initiat\w+|commenc\w+|restart(?:ed)?|resum\w+|hold|held|holding|withh[eo]ld|withheld|stop(?:ped)?|discontinu\w+|d\/c'?d?|dc'?d|increas\w+|decreas\w+|reduc\w+|up-?titrat\w+|down-?titrat\w+|switch(?:ed)?|convert(?:ed)?|chang(?:e|ed))\b/gi;
  var PLAN_BEFORE = /(?:\b(?:will|plan(?:s|ned)?\s+to|consider(?:ing)?|recommend\w*|to|if|not|no|never|can|may|should|unless|until|when|once|cannot|don'?t|do not|didn'?t)\s+(?:\w+\s+)?|n't\s+)$/i;
  var STOP_AT = /\b(?:because|due|for|given|with|as|until|if|after|pending|today|now|tonight|then|but|while|since|per|prn|x\s*\d)\b|[.;:()\n]/i;

  function kindOf(v) { v = v.toLowerCase(); if (/^(hold|held|holding|withh)/.test(v)) return "hold"; if (/^(stop|discontinu|d\/c|dc)/.test(v)) return "stop"; if (/^(start|begin|began|initiat|commenc|restart|resum)/.test(v)) return "start"; return "change"; }
  var LABEL = { start: "Started", hold: "Held", stop: "Stopped", change: "Changed" };

  /* medication / treatment events in one line of text */
  function lineMeds(line) {
    var out = [], m; VERB.lastIndex = 0;
    while ((m = VERB.exec(line))) {
      var before = line.slice(Math.max(0, m.index - 16), m.index); if (PLAN_BEFORE.test(before)) continue;
      var rest = line.slice(m.index + m[0].length).replace(/^\s*(?:the|his|her|their|on|of)?\s*/i, ""), cut = STOP_AT.exec(rest); if (cut) rest = rest.slice(0, cut.index);
      var items = rest.split(/\s*(?:,|\band\b|&|\/(?=\s))\s*/).map(clean).filter(function (x) { return x && KEY.test(x); }).map(function (x) { return x.split(" ").slice(0, 8).join(" "); });
      if (items.length) out.push({ kind: kindOf(m[1]), items: items });
    }
    return out;
  }

  var LABS = { cr: /^creatinine\b(?!.*\b(?:urine|random|clearance|ratio)\b)/i, hb: /^(?:h(?:a)?emoglobin|hgb|hb)$/i, k: /^potassium\b(?!.*\b(?:urine|random)\b)/i, na: /^sodium\b(?!.*\b(?:urine|random)\b)/i, lact: /^(?:lactate|lactic acid)\b/i };
  var LNAME = { cr: "Cr", hb: "Hb", k: "K", na: "Na", lact: "Lactate" };
  function labNum(key, l) {
    var v = parseFloat(String(l.value == null ? "" : l.value).replace(/[<>,]/g, "")); if (!(v === v)) return null; var u = String(l.unit || "").toLowerCase();
    if (key === "hb") return Math.round(/g\s*\/\s*dl/.test(u) || v < 30 ? v * 10 : v);
    if (key === "cr") return Math.round(/mg\s*\/\s*dl/.test(u) ? v * 88.4 : v);
    return v;
  }
  function labEvents(p, ref, push) {
    Object.keys(LABS).forEach(function (k) {
      var byDay = {}; (Array.isArray(p.labs) ? p.labs : []).forEach(function (l) {
        if (!l || !l.name || !LABS[k].test(String(l.name).trim())) return; var d = parseDate(l.date, ref), v = labNum(k, l); if (!d || v == null) return;
        var t = String(l.time || ""); if (!byDay[d] || t >= byDay[d].t) byDay[d] = { v: v, t: t };
      });
      var days = Object.keys(byDay).sort(), prev = null;
      days.forEach(function (d) {
        var v = byDay[d].v, text = "", w = 2;
        if (prev != null) {
          var dv = v - prev;
          if (k === "cr" && Math.abs(dv) >= 26.5) text = "Cr " + v + " µmol/L (" + (dv > 0 ? "up" : "down") + " from " + prev + ")";
          else if (k === "hb" && Math.abs(dv) >= 10) text = "Hb " + v + " g/L (" + (dv > 0 ? "up" : "down") + " from " + prev + ")";
          else if (k === "na" && (Math.abs(dv) >= 4 || ((v < 130) !== (prev < 130)) || ((v > 145) !== (prev > 145)))) text = "Na " + v + " (" + (dv > 0 ? "up" : "down") + " from " + prev + ")";
          else if (k === "k" && (Math.abs(dv) >= 0.8 || ((v < 3.5) !== (prev < 3.5)) || ((v > 5.5) !== (prev > 5.5)))) text = "K " + v + " (" + (dv > 0 ? "up" : "down") + " from " + prev + ")";
          else if (k === "lact" && ((v >= 2) !== (prev >= 2))) { text = v >= 2 ? "Lactate " + v + " (up from " + prev + ")" : "Lactate cleared: " + v + " (was " + prev + ")"; w = 3; }
        } else if ((k === "lact" && v >= 2) || (k === "na" && (v < 130 || v > 145)) || (k === "k" && (v < 3.5 || v > 5.5)) || (k === "hb" && v < 80)) text = LNAME[k] + " " + v + " on first result";
        if (text) push("traj", d, "lab", text, w);
        prev = v;
      });
    });
  }

  /* "Dec 3: …" at the start of a line gives that line its own date */
  var LEAD = /^\s*(?:[-•*]\s*)?((?:\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2}|(?:[A-Za-z]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?)|(?:\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}\.?(?:,?\s*\d{4})?)|\d{1,2}[\/.]\d{1,2}(?:[\/.]\d{2,4})?))\s*[:\-–—)]\s*(.*)$/;
  function splitLead(line, ref) { var m = LEAD.exec(line); if (!m) return { d: "", t: line }; var d = parseDate(m[1], ref); return d ? { d: d, t: m[2] } : { d: "", t: line }; }

  var ONCE = [
    ["icu", /\btransfer(?:red)?\s+(?:to|from)\s+(ICU|ward|step-?down|HAH|hospital at home)\b/i, function (m) { return "Transfer: " + m[1]; }],
    ["ra", /\b(?:weaned\s+(?:off|to)\s+(?:O2|oxygen|room air|RA)|on\s+room\s+air|off\s+(?:O2|oxygen))\b/i, function () { return "Off oxygen / room air"; }],
    ["rdy", /\b(?:medically\s+(?:ready|stable)\s+for\s+discharge|ready\s+for\s+discharge)\b/i, function () { return "Ready for discharge"; }],
    ["pt", /\b(?:seen\s+by|assessed\s+by)\s+(?:PT|OT|physio\w*)\b/i, function () { return "PT / OT assessed"; }]
  ];
  var NEG_ORTHO = /\b(?:not|no|neg\w*|without|resolved)\s+(?:\w+\s+){0,2}orthostatic|orthostatic\w*\s+(?:neg\w*|normal|ok|resolved|-)/i, POS_ORTHO = /orthostatic\w*\s+(?:pos\w*|drop|hypotens\w*|\+|drop)|positive\s+orthostatic|orthostatic\s+hypotension/i;

  function noteEvents(p, ref, push, undated) {
    var weights = [], once = {};
    var sources = [];
    (Array.isArray(p.notes) ? p.notes : []).forEach(function (n) { if (n && n.text) sources.push({ d: parseDate(n.date, ref), text: String(n.text), who: "note" }); });
    if (p.noteDraft && p.noteDraft.text) sources.push({ d: parseDate(p.noteDraft.date, ref), text: String(p.noteDraft.text), who: "note" });
    if (p.admission && p.admission.raw) sources.push({ d: "", text: String(p.admission.raw), who: "adm", leadOnly: true });   // admission note: only lines that start with their own date
    sources.sort(function (a, b) { return (a.d || "9") < (b.d || "9") ? -1 : 1; });
    sources.forEach(function (s) {
      push.src = s.who === "adm" ? "Admission note" : "Daily note" + (s.d ? " " + dLabel(s.d) : "");
      String(s.text).split(/\n/).forEach(function (raw) {
        var sp = splitLead(raw, ref), d = sp.d || s.d, line = sp.t; if (s.leadOnly && !sp.d) return; if (!line.trim()) return;
        var add = function (lane, kind, text, w) { if (d) push(lane, d, kind, text, w); else undated.push({ lane: lane, kind: kind, text: text, w: w, src: push.src || "" }); };
        lineMeds(line).forEach(function (e) { add("meds", e.kind, LABEL[e.kind] + " " + e.items.join(", "), e.kind === "change" ? 2 : 3); });
        var mw = /\b(?:weight|wt|wgt)\b[^0-9\n]{0,15}(\d{2,3}(?:\.\d)?)\s*kg/i.exec(line); if (mw && d) weights.push({ d: d, v: parseFloat(mw[1]) });
        var mn = /\b(?:net|balance|I\/O)\b[^0-9+\-−–\n]{0,12}([+\-−–]?\s?\d+(?:\.\d+)?)\s*(L|litres?|liters?|ml)\b/i.exec(line);
        if (mn) { var n = parseFloat(mn[1].replace(/[−–\s]/g, function (c) { return c === " " ? "" : "-"; })), litres = /^l/i.test(mn[2]) ? n : n / 1000; if (Math.abs(litres) >= 0.5) add("traj", "net", "Net fluid " + (litres > 0 ? "+" : "−") + Math.abs(+litres.toFixed(1)) + " L", 2); }
        if (/orthostatic/i.test(line) && !/precaution/i.test(line)) { if (NEG_ORTHO.test(line)) add("traj", "ortho", "Orthostatics negative", 2); else if (POS_ORTHO.test(line)) add("traj", "ortho", "Orthostatic positive", 3); }
        ONCE.forEach(function (o) { if (once[o[0]]) return; var m = o[1].exec(line); if (m) { once[o[0]] = 1; add("traj", "ms", o[2](m), 3); } });
      });
    });
    weights.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
    var byDay = {}; weights.forEach(function (w) { byDay[w.d] = w.v; }); var prev = null;
    Object.keys(byDay).sort().forEach(function (d) { var v = byDay[d]; if (prev != null && Math.abs(v - prev) >= 1) push("traj", d, "wt", "Weight " + v + " kg (" + (v < prev ? "down " : "up ") + Math.abs(+(v - prev).toFixed(1)) + ")", 2); prev = v; });
  }

  function snapEvents(p, ref, push) {
    var snaps = p.snaps && typeof p.snaps === "object" ? p.snaps : {}, ks = Object.keys(snaps).filter(function (k) { return parseDate(k, ref) === k; }).sort();
    for (var i = 1; i < ks.length; i++) {
      var a = snaps[ks[i - 1]] || {}, b = snaps[ks[i]] || {}, d = ks[i], key = function (x) { return KEY.test(x); };
      var pm = a.meds || [], cm = b.meds || [], ch = b.held || [];
      var st = cm.filter(function (x) { return pm.indexOf(x) < 0 && key(x); }), hd = pm.filter(function (x) { return ch.indexOf(x) >= 0 && key(x); }), sp = pm.filter(function (x) { return cm.indexOf(x) < 0 && ch.indexOf(x) < 0 && key(x); });
      if (st.length) push("meds", d, "start", "Started " + st.join(", "), 3); if (hd.length) push("meds", d, "hold", "Held " + hd.join(", "), 3); if (sp.length) push("meds", d, "stop", "Stopped " + sp.join(", "), 3);
      var po = a.o2 || {}, co = b.o2 || {}; if (co.on && po.known !== false && !po.on) push("traj", d, "o2", "New oxygen requirement", 3);
    }
  }

  function build(p, o) {
    o = o || {}; p = p || {};
    var admit = parseDate(p.admitDate, ""), ref = admit || parseDate(o.today, "") || "";
    var ev = [], seen = {}, undated = [], bad = 0;
    function push(lane, d, kind, text, w) {
      text = clean(text); if (!text || !d) return; var k = d + "|" + lane + "|" + text.toLowerCase(); if (seen[k]) return; seen[k] = 1; ev.push({ date: d, lane: lane, kind: kind, text: text, w: w || 1, src: push.src || "" });
    }
    function safe(fn) { try { fn(); } catch (e) { bad++; } }
    push.src = "Labs"; safe(function () { labEvents(p, ref, push); });
    safe(function () { noteEvents(p, ref, push, undated); });
    push.src = "Daily snapshots"; safe(function () { snapEvents(p, ref, push); });
    push.src = "Antibiotics"; safe(function () {
      (Array.isArray(p.abx) ? p.abx : []).forEach(function (a) {
        if (!a || !a.drug) return; var d = parseDate(a.start, ref), t = clean(a.drug) + (a.route ? " " + clean(a.route) : "");
        if (!d) { undated.push({ lane: "meds", kind: "start", text: "Started " + t, w: 3 }); return; }
        push("meds", d, "start", "Started " + t, 3);
        var n = parseInt(a.days, 10); if (n > 0 && n < 100) { var e = new Date(ms(d) + n * 864e5), iso = e.getUTCFullYear() + "-" + pad(e.getUTCMonth() + 1) + "-" + pad(e.getUTCDate()); push("meds", iso, "plan", "Planned end: " + clean(a.drug) + " (day " + n + ")", 1); }
      });
    });
    push.src = "Imaging / Consults"; safe(function () {
      (Array.isArray(p.imaging) ? p.imaging : []).forEach(function (x) { if (!x) return; var d = parseDate(x.date, ref), t = clean(x.type || x.modality || x.study || x.title || "Imaging"); if (d) push("traj", d, "img", "Imaging: " + t.split(" ").slice(0, 6).join(" "), 2); else undated.push({ lane: "traj", kind: "img", text: "Imaging: " + t.split(" ").slice(0, 6).join(" "), w: 2 }); });
      (Array.isArray(p.consults) ? p.consults : []).forEach(function (x) { if (!x || !x.service) return; var d = parseDate(x.date || x.added, ref), t = "Consult: " + clean(x.service) + (x.status ? " (" + clean(x.status) + ")" : ""); if (d) push("traj", d, "cons", t, 2); else undated.push({ lane: "traj", kind: "cons", text: t, w: 2 }); });
    });
    push.src = "Admission / discharge dates";
    var edd = parseDate(p.discharge && p.discharge.edd, ref);
    var real = ev.length;   // events from the chart itself, before the anchor milestones
    if (admit) push("traj", admit, "adm", "Admitted", 5);
    if (edd) push("traj", edd, "edd", "Target discharge", 4);
    ev.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : b.w - a.w; });
    var days = []; ev.forEach(function (e) { if (days.indexOf(e.date) < 0) days.push(e.date); });
    var cnt = function (a) { return Array.isArray(a) ? a.length : 0; };
    var inputs = [["Daily notes", cnt(p.notes) + (p.noteDraft && p.noteDraft.text ? 1 : 0)], ["Admission note", p.admission && p.admission.raw ? 1 : 0], ["Labs", cnt(p.labs)], ["Antibiotics", cnt(p.abx)], ["Imaging", cnt(p.imaging)], ["Consults", cnt(p.consults)], ["Daily snapshots", p.snaps && typeof p.snaps === "object" ? Object.keys(p.snaps).length : 0]].map(function (x) { return { name: x[0], count: x[1] }; });
    var m = { inputs: inputs, events: ev, days: days, undated: undated.filter(function (u, i, a) { return a.findIndex(function (z) { return z.text === u.text; }) === i; }), admit: admit, edd: edd, errors: bad, empty: false, message: "" };
    if (real < 2) { m.empty = true; m.message = "Not enough dated events yet. Add dates to daily notes (for example “Dec 3: started IV furosemide”), paste labs with dates, or add antibiotics, and the timeline fills in."; }
    return m;
  }

  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var MAXN = 4;
  function laneText(list, joiner) { var s = list.slice().sort(function (a, b) { return b.w - a.w; }); return { shown: s.slice(0, MAXN), more: Math.max(0, s.length - MAXN) }; }
  function dayTag(m, d) { return m.admit && ms(d) === ms(d) ? "D" + (dayDiff(m.admit, d) + 1) : ""; }

  /* compact HTML: one row per day with a Meds & Interventions column and a Trajectory & Milestones column */
  function html(m) {
    var out = ['<div class="stl">'];
    if (m.empty) out.push('<div class="stlEmpty">' + esc(m.message) + "</div>");
    if (m.days.length && !(m.empty && m.days.length < 2)) {
      out.push('<div class="stlHead"><span>Day</span><span>Meds &amp; Interventions</span><span>Trajectory &amp; Milestones</span></div>');
      m.days.forEach(function (d) {
        var cell = function (lane) { var l = laneText(m.events.filter(function (e) { return e.date === d && e.lane === lane; }));
          return l.shown.map(function (e) { return '<div class="stlEv ' + esc(e.kind) + '">' + esc(e.text) + "</div>"; }).join("") + (l.more ? '<div class="stlMore">+' + l.more + " more</div>" : ""); };
        out.push('<div class="stlRow"><span class="stlDay"><b>' + esc(dLabel(d)) + "</b>" + (dayTag(m, d) ? " <i>" + dayTag(m, d) + "</i>" : "") + '</span><span class="stlC">' + cell("meds") + '</span><span class="stlC">' + cell("traj") + "</span></div>");
      });
    }
    if (m.undated.length) out.push('<div class="stlUnd"><b>Date unknown</b>' + m.undated.slice(0, 8).map(function (u) { return '<div class="stlEv">' + esc(u.text) + "</div>"; }).join("") + "</div>");
    out.push("</div>"); return out.join("");
  }
  /* every input behind the timeline: record counts per source, then every extracted event in date order (nothing capped), then undated ones */
  function inputsHtml(m) {
    var o = ['<div class="stl"><div class="stlSrc">' + (m.inputs || []).map(function (i) { return '<span class="stlChip' + (i.count ? "" : " off") + '">' + esc(i.name) + " " + i.count + "</span>"; }).join("") + "</div>"];
    var row = function (d, e) { return '<div class="stlIn"><span class="stlDay">' + esc(d) + '</span><span class="stlLn">' + (e.lane === "meds" ? "Meds" : "Trajectory") + '</span><span>' + esc(e.text) + (e.src ? ' <i class="stlS">' + esc(e.src) + "</i>" : "") + "</span></div>"; };
    m.events.forEach(function (e) { o.push(row(dLabel(e.date), e)); });
    (m.undated || []).forEach(function (e) { o.push(row("No date", e)); });
    if (!m.events.length && !(m.undated || []).length) o.push('<div class="stlEmpty">No timeline inputs found in this record yet.</div>');
    o.push("</div>"); return o.join("");
  }
  /* plain-text copy for the handover / note */
  function text(m) {
    if (m.empty && !m.days.length && !m.undated.length) return m.message;
    var o = ["Hospital stay timeline"], lane = function (d, ln) { return m.events.filter(function (e) { return e.date === d && e.lane === ln; }).sort(function (a, b) { return b.w - a.w; }).slice(0, MAXN).map(function (e) { return e.text; }); };
    m.days.forEach(function (d) { var a = lane(d, "meds"), b = lane(d, "traj"); o.push(dLabel(d) + (dayTag(m, d) ? " (" + dayTag(m, d) + ")" : "") + (a.length ? " | Meds: " + a.join("; ") : "") + (b.length ? " | Trajectory: " + b.join("; ") : "")); });
    if (m.undated.length) o.push("Date unknown: " + m.undated.slice(0, 8).map(function (u) { return u.text; }).join("; "));
    return o.join("\n");
  }
  var CSS = ".stlSrc{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}.stlChip{font-size:11px;padding:1px 8px;border-radius:10px;background:#eef3fa;border:1px solid #4a6fa5;color:#27456f}.stlChip.off{opacity:.5}.stlIn{display:grid;grid-template-columns:52px 70px 1fr;gap:6px;padding:3px 0;border-bottom:1px solid #eee}.stlLn{color:#666;font-size:11px}.stlS{color:#777;font-size:11px;font-style:normal}.stlTabs{display:flex;gap:4px;margin-bottom:6px}.stlTabs button.on{background:#27456f;color:#fff;border-color:#27456f}.stl{font:13px/1.35 Arial,sans-serif;color:#111}.stlHead,.stlRow{display:grid;grid-template-columns:62px 1fr 1fr;gap:6px}.stlHead{font-weight:700;font-size:11px;color:#555;border-bottom:1px solid #ccc;padding-bottom:3px;position:sticky;top:0;background:#fff}.stlRow{padding:4px 0;border-bottom:1px solid #eee}.stlDay i{color:#777;font-style:normal;font-size:11px}.stlEv{margin:1px 0;padding:1px 6px;border-left:3px solid #4a6fa5;background:#f4f7fb;border-radius:3px}.stlEv.hold,.stlEv.stop{border-left-color:#b45309;background:#fff7ed}.stlEv.start{border-left-color:#1d6b3a;background:#f0faf3}.stlEv.plan{opacity:.65;border-left-style:dashed}.stlEv.adm,.stlEv.edd,.stlEv.ms{border-left-color:#6b46c1;background:#f5f0ff}.stlMore,.stlEmpty{color:#666;font-size:12px}.stlEmpty{padding:8px 0}.stlUnd{margin-top:8px;padding-top:6px;border-top:1px dashed #bbb}@media(max-width:380px){.stlHead,.stlRow{grid-template-columns:48px 1fr 1fr}}";
  var api = { build: build, html: html, inputsHtml: inputsHtml, text: text, parseDate: parseDate, clean: clean, lineMeds: lineMeds, CSS: CSS };
  root.STL = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
