/* Hospital-stay timeline (no DOM in build/text; html() returns a string). Classic script: window.STL + module.exports.
   Two lanes per day: "Meds & Interventions" (starts / holds / stops / dose changes of key treatments) and "Trajectory & Milestones"
   (lab inflections, weight / net fluid shifts, orthostatic status, imaging / consult / transfer / discharge milestones).
   Reads only the notebook patient record p (admitDate, notes, noteDraft, labs, abx, snaps, imaging, consults, discharge.edd, admission.raw).
   Also returns antimicrobial course spans (therapies) and medication holds; html() filters are CSS-only radios so they work in the
   drawer and in the static "Pop out" window.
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

  function addDays(iso, n) { var e = new Date(ms(iso) + n * 864e5); return e.getUTCFullYear() + "-" + pad(e.getUTCMonth() + 1) + "-" + pad(e.getUTCDate()); }
  /* dates shown to people are month-day only: drop years and clock times from free text */
  function monthDay(t) {
    return String(t == null ? "" : t)
      .replace(/\b(?:19|20)\d\d[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[T ]\d{1,2}:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+\-]\d\d:?\d\d)?)?/g, function (x, m, d) { return +m >= 1 && +m <= 12 ? MON[+m - 1] + " " + +d : x; })
      .replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)([a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?),?\s+(?:19|20)\d\d\b/gi, "$1$2")
      .replace(/\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2})(?:\s+at)?\s+\d{1,2}:\d\d(?::\d\d)?/gi, "$1");
  }
  function cut(t, n) { t = String(t || ""); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; }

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

  var ABXRE = /\b(?:antibiotics?|antimicrobials?|ceftriaxone|cefazolin|cefalexin|cephalexin|cefepime|ceftazidime|cefuroxime|cefixime|pip-?tazo|piperacillin|tazocin|meropenem|ertapenem|vancomycin|vanco|daptomycin|azithromycin|clarithromycin|doxycycline|ciprofloxacin|cipro|levofloxacin|moxifloxacin|amoxicillin|amox-?clav|clavulin|clavulanate|ampicillin|cloxacillin|penicillin|clindamycin|metronidazole|flagyl|trimethoprim|tmp.?smx|septra|bactrim|nitrofurantoin|fosfomycin|gentamicin|tobramycin|linezolid|rifampin|fluconazole|acyclovir|valacyclovir|oseltamivir|remdesivir)\b/i;
  var ALIAS = [["piperacillin", "piperacillin|pip-?tazo|tazocin"], ["amoxicillin-clav", "amoxicillin[- ]?clavulan\\w*|amox[- ]?clav|clavulin"], ["vancomycin", "vancomycin|vanco"], ["ciprofloxacin", "ciprofloxacin|cipro"], ["tmp", "tmp.?smx|septra|bactrim|cotrimoxazole"], ["cephalexin", "cephalexin|cefalexin|keflex"], ["metronidazole", "metronidazole|flagyl"]];
  function drugRe(drug) {
    var d = String(drug || "").toLowerCase().trim(), i;
    for (i = 0; i < ALIAS.length; i++) if (d.indexOf(ALIAS[i][0]) === 0) return "\\b(?:" + ALIAS[i][1] + ")\\b";
    return "\\b" + (d.split(/[\s(]+/)[0] || d).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b";
  }

  /* "why" for a hold, only when the source line says it: "held X for AKI", "due to low BP", "(AKI)" */
  function holdWhy(line) {
    var t = clean(line), v = /\b(?:hold(?:ing)?|held|withh[eo]ld\w*)\b/i.exec(t); if (!v) return "";
    var rest = t.slice(v.index), m = /(?:\b(?:due to|because of|because|secondary to|2\/2|given|in (?:the )?(?:setting|context) of|for)\s+|\s[-–—]\s)([^.;,()]+)/i.exec(rest) || /\(([^)]{2,40})\)/.exec(rest);
    if (!m) return "";
    var w = m[1].trim(); if (/^(?:now|today|tonight|the moment|time being|\d)/i.test(w)) return "";
    return cut(w.split(/\s+(?:and|but|until|will|then)\s+/i)[0].split(" ").slice(0, 5).join(" "), 40);
  }

  /* imaging: short study name + first line of the impression; never "Imaging: Imaging" */
  var PARTS = [["Head", /\b(?:head|brain)\b/i], ["Chest", /\b(?:chest|thorax|lungs?)\b/i], ["Abdo/Pelvis", /\b(?:abd\w*)\b.*\bpelvi\w*|\bA\/P\b/i], ["Abdomen", /\babd\w*/i], ["Pelvis", /\bpelvi\w*/i], ["C-spine", /\b(?:c-?spine|cervical)\b/i], ["Spine", /\b(?:spine|lumbar|thoracic)\b/i], ["Hip", /\bhips?\b/i], ["Knee", /\bknees?\b/i], ["Renal", /\b(?:renal|kidneys?|KUB)\b/i], ["Legs", /\b(?:leg|lower (?:limb|extremity)|venous)\b/i], ["Neck", /\bneck\b/i]];
  function studyName(x) {
    var raw = clean(x.exam || x.study || x.title || x.type || x.modality || ""), mod = clean(x.mod || x.modality || ""), all = raw + " " + mod;
    var bare = raw.replace(/\b(?:imaging|radiology|report|study|exam(?:ination)?|result|diagnostic|other)\b/gi, "").replace(/\b(?:with(?:out)?|w\/o|w\/)\s*(?:and without\s*)?(?:iv\s*)?contrast\b.*$/i, "").replace(/[\s:,\-]+$/, "").replace(/^[\s:,\-]+/, "").replace(/\s+/g, " ").trim();
    var part = ""; PARTS.some(function (p) { if (p[1].test(all)) { part = p[0]; return true; } return false; });
    if (/\bCXR\b/i.test(all) || (part === "Chest" && /\b(?:x-?ray|XR|radiograph|film)\b/i.test(all))) return "CXR";
    var m = /\bCTPA\b|\bCTA\b|\bCT\b|\bMRCP\b|\bMRA\b|\bMRI\b/i.exec(all); if (m) { var t = m[0].toUpperCase(); return part && t !== "CTPA" && t !== "MRCP" ? t + " " + part : t; }
    if (/\b(?:ultrasound|US|sonograph\w*|doppler|duplex)\b/.test(all)) return part ? part + " US" : "US";
    if (/\b(?:TTE|TEE|echo\w*)\b/i.test(all)) return /\bTEE\b/i.test(all) ? "TEE" : "Echo";
    if (/\b(?:x-?ray|XR|radiograph)\b/i.test(all)) return part ? part + " X-ray" : "X-ray";
    if (bare) return bare.split(" ").slice(0, 5).join(" ");
    return /^(?:|other|imaging)$/i.test(mod) ? "" : mod;
  }
  function finding(x) {
    var t = String(x.impression || x.finding || x.findings || x.result || "").replace(/^\s*(?:impression|conclusion|interpretation)\s*:?\s*/i, "").replace(/^\s*(?:\d+[.)]\s*|[-•*]\s*)/, "");
    t = t.split(/\n|;|\.(?=\s|$)|\s\d[.)]\s/)[0];
    return cut(monthDay(clean(t)).replace(/[.:,]+$/, ""), 60);
  }
  function imgLabel(x) {
    var name = studyName(x), f = finding(x);
    if (!f && /pending|ordered|booked|requested|await/i.test(String(x.status || ""))) f = "pending";
    if (f && name && f.toLowerCase() === name.toLowerCase()) f = "";
    if (name) return f ? name + ": " + f : name;
    return f && !/^imaging$/i.test(f) ? "Imaging: " + f : "Imaging (unspecified)";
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
        var t = String(l.time || ""); if (!byDay[d] || t >= byDay[d].t) byDay[d] = { v: v, t: t, raw: clean(l.name) + " " + l.value + (l.unit ? " " + l.unit : "") };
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
        push.src = "Lab entry " + dLabel(d); push.snip = byDay[d].raw; push.tag = "lab";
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
      var srcName = s.who === "adm" ? "Admission note" : "Daily note" + (s.d ? " " + dLabel(s.d) : ""), tag = s.who === "adm" ? "adm note" : "note";
      String(s.text).split(/\n/).forEach(function (raw) {
        var sp = splitLead(raw, ref), d = sp.d || s.d, line = sp.t; if (s.leadOnly && !sp.d) return; if (!line.trim()) return;
        push.src = srcName; push.snip = line; push.tag = tag;
        var add = function (lane, kind, text, w, why) {
          if (d) return push(lane, d, kind, text, w, why ? { why: why } : null);
          undated.push({ lane: lane, kind: kind, text: monthDay(clean(text)), w: w, src: srcName, snip: cut(monthDay(clean(line)), 160), tag: tag, why: why || "" });
        };
        lineMeds(line).forEach(function (e) { add("meds", e.kind, LABEL[e.kind] + " " + e.items.join(", "), e.kind === "change" ? 2 : 3, e.kind === "hold" ? holdWhy(line) : ""); });
        var mw = /\b(?:weight|wt|wgt)\b[^0-9\n]{0,15}(\d{2,3}(?:\.\d)?)\s*kg/i.exec(line); if (mw && d) weights.push({ d: d, v: parseFloat(mw[1]) });
        var mn = /\b(?:net|balance|I\/O)\b[^0-9+\-−–\n]{0,12}([+\-−–]?\s?\d+(?:\.\d+)?)\s*(L|litres?|liters?|ml)\b/i.exec(line);
        if (mn) { var n = parseFloat(mn[1].replace(/[−–\s]/g, function (c) { return c === " " ? "" : "-"; })), litres = /^l/i.test(mn[2]) ? n : n / 1000; if (Math.abs(litres) >= 0.5) add("traj", "net", "Net fluid " + (litres > 0 ? "+" : "−") + Math.abs(+litres.toFixed(1)) + " L", 2); }
        if (/orthostatic/i.test(line) && !/precaution/i.test(line)) { if (NEG_ORTHO.test(line)) add("traj", "ortho", "Orthostatics negative", 2); else if (POS_ORTHO.test(line)) add("traj", "ortho", "Orthostatic positive", 3); }
        ONCE.forEach(function (o) { if (once[o[0]]) return; var m = o[1].exec(line); if (m) { once[o[0]] = 1; add("traj", "ms", o[2](m), 3); } });
      });
    });
    weights.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
    var byDay = {}; weights.forEach(function (w) { byDay[w.d] = w.v; }); var prev = null;
    Object.keys(byDay).sort().forEach(function (d) { var v = byDay[d]; push.src = "Daily note " + dLabel(d); push.snip = "Weight " + v + " kg"; push.tag = "note"; if (prev != null && Math.abs(v - prev) >= 1) push("traj", d, "wt", "Weight " + v + " kg (" + (v < prev ? "down " : "up ") + Math.abs(+(v - prev).toFixed(1)) + ")", 2); prev = v; });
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

  /* antimicrobial courses from the tracker. Last day = start + days - 1 (same as the notebook countdown). Past the planned end and not
     recorded as stopped: "due" (STOP DUE), or "extended" when a later note says it is continued / extended. */
  function courses(p, ref, today, admit) {
    var notes = (Array.isArray(p.notes) ? p.notes : []).concat(p.noteDraft && p.noteDraft.text ? [p.noteDraft] : []).filter(function (n) { return n && n.text; });
    var lines = []; notes.forEach(function (n) { var nd = parseDate(n.date, ref); String(n.text).split(/\n/).forEach(function (raw) { var sp = splitLead(raw, ref), d = sp.d || nd; if (d && sp.t.trim()) lines.push({ d: d, t: clean(sp.t) }); }); });
    var out = [];
    (Array.isArray(p.abx) ? p.abx : []).forEach(function (a) {
      if (!a || !a.drug) return;
      var start = parseDate(a.start, ref), n = parseInt(a.days, 10); n = n > 0 && n < 100 ? n : 0;
      var c = { drug: clean(a.drug), name: clean(a.drug) + (a.route ? " " + clean(a.route) : ""), start: start, days: n, end: start && n ? addDays(start, n - 1) : "", day: 0, status: "active", stopOn: "", src: "Antibiotics tracker", snip: "" };
      c.name = c.name.charAt(0).toUpperCase() + c.name.slice(1);
      c.snip = cut(monthDay(c.name + (start ? " from " + dLabel(start) : "") + (n ? " for " + n + " days" : "") + (a.note ? " · " + clean(a.note) : "")), 160);
      var re = drugRe(a.drug), has = new RegExp(re, "i");
      var doneRe = new RegExp("(?:\\b(?:stopped|discontinued|completed|finished|d\/c'?d)\\b[^.;]{0,30}" + re + "|" + re + "[^.;]{0,30}\\b(?:stopped|discontinued|completed|finished|course complete|d\/c'?d)\\b)", "i");
      var planned = /\b(?:will|plan\w*|to be|should|once|until|when|if|not)\b/i, extended = false;
      lines.forEach(function (l) {
        if (!has.test(l.t) || (start && l.d < start)) return;
        if (doneRe.test(l.t) && !planned.test(l.t)) { if (!c.stopOn || l.d < c.stopOn) c.stopOn = l.d; }
        else if (/\bextend\w*|\bprolong\w*/i.test(l.t) || (c.end && l.d > c.end && /\bcontinu\w*/i.test(l.t))) extended = true;
      });
      if (a.stopped && !c.stopOn) c.stopOn = parseDate(a.stopped, ref) || parseDate(a.stopDate, ref) || "";
      if (start && today) c.day = dayDiff(start, today) + 1;
      if (a.stopped || (c.stopOn && (!today || c.stopOn <= today))) c.status = "done";
      else if (!start) c.status = "unknown";
      else if (today && start > today) c.status = "planned";
      else if (c.end && today && today > c.end) c.status = extended ? "extended" : "due";
      c.d1 = start && admit ? dayDiff(admit, start) + 1 : 0; c.d2 = c.end && admit ? dayDiff(admit, c.end) + 1 : 0;
      out.push(c);
    });
    return out.sort(function (a, b) { return (a.start || "9") < (b.start || "9") ? -1 : (a.start || "9") > (b.start || "9") ? 1 : 0; });
  }

  function medKey(t) { return String(t || "").toLowerCase().replace(/^(?:started|held|stopped|changed)\s+/, "").replace(/\b(?:iv|po|oral|home)\b/g, "").trim().split(/[\s,]+/)[0] || ""; }
  /* one entry per held medication; "resumed" when a later start of the same drug is recorded */
  function holdList(ev, undated) {
    var out = [], byKey = {};
    ev.filter(function (e) { return e.lane === "meds"; }).concat(undated.filter(function (e) { return e.lane === "meds"; })).forEach(function (e) {
      var items = e.text.replace(/^(?:Started|Held|Stopped|Changed)\s+/, "").split(/,\s*/);
      items.forEach(function (it) {
        var k = medKey(it); if (!k) return; var h = byKey[k];
        if (e.kind === "hold") { if (h && !h.resumed && !h.stopped) { if (!h.why) h.why = e.why || ""; return; } h = byKey[k] = { drug: it, date: e.date || "", why: e.why || "", src: e.src, snip: e.snip, resumed: "", stopped: "" }; out.push(h); }
        else if (h && (!e.date || !h.date || e.date >= h.date)) { if (e.kind === "start") h.resumed = e.date || "yes"; else if (e.kind === "stop") h.stopped = e.date || "yes"; }
      });
    });
    return out;
  }

  function build(p, o) {
    o = o || {}; p = p || {};
    var admit = parseDate(p.admitDate, ""), ref = admit || parseDate(o.today, "") || "";
    var today = parseDate(o.today, ref), left = p.status && p.status !== "active" ? parseDate(p.dischargedDate, ref) : "";
    if (today && left && left < today) today = left;
    var ev = [], seen = {}, undated = [], bad = 0;
    function push(lane, d, kind, text, w, extra) {
      text = monthDay(clean(text)); if (!text || !d) return; var k = d + "|" + lane + "|" + text.toLowerCase();
      if (seen[k]) { if (extra && extra.why && !seen[k].why) seen[k].why = extra.why; return; }
      var e = seen[k] = { date: d, lane: lane, kind: kind, text: text, w: w || 1, src: push.src || "", snip: cut(monthDay(clean(push.snip)), 160), tag: push.tag || "", why: (extra && extra.why) || "" };
      ev.push(e);
    }
    function safe(fn) { try { fn(); } catch (e) { bad++; } }
    function from(src, snip, tag) { push.src = src; push.snip = snip; push.tag = tag; }
    var therapies = [];
    safe(function () { therapies = courses(p, ref, today, admit); });
    safe(function () { labEvents(p, ref, push); });
    safe(function () { noteEvents(p, ref, push, undated); });
    safe(function () { from("Daily snapshot", "Medication / oxygen change between daily snapshots", "snapshot"); snapEvents(p, ref, push); });
    safe(function () {
      therapies.forEach(function (c) {
        /* the tracker's own start replaces a note's "Started <same drug>" on the same day */
        var re = new RegExp(drugRe(c.drug), "i");
        ev = ev.filter(function (e) { return !(c.start && e.date === c.start && e.lane === "meds" && e.kind === "start" && e.text.indexOf(",") < 0 && re.test(e.text)); });
        from(c.src, c.snip, "order");
        if (c.start) push("meds", c.start, "start", "Started " + c.name, 3);
        else undated.push({ lane: "meds", kind: "start", text: "Started " + c.name, w: 3, src: c.src, snip: c.snip, tag: "order" });
      });
    });
    safe(function () {
      (Array.isArray(p.imaging) ? p.imaging : []).forEach(function (x) {
        if (!x) return; var d = parseDate(x.date, ref), t = imgLabel(x);
        var src = "Imaging report" + (d ? " " + dLabel(d) : ""), snip = clean([x.exam || x.type || x.modality || x.mod, x.impression].filter(Boolean).join(": "));
        from(src, snip, "imaging");
        if (d) push("traj", d, "img", t, 2); else undated.push({ lane: "traj", kind: "img", text: t, w: 2, src: src, snip: cut(monthDay(snip), 160), tag: "imaging" });
      });
      (Array.isArray(p.consults) ? p.consults : []).forEach(function (x) {
        if (!x || !x.service) return; var d = parseDate(x.date || x.added, ref), svc = clean(x.service).replace(/^consults?\b\s*:?\s*|\s*\bconsults?$/gi, "") || "service not named";
        var t = "Consult: " + svc + (x.status ? " (" + clean(x.status) + ")" : ""), src = "Consults list" + (d ? " " + dLabel(d) : ""), snip = clean(x.question || t);
        from(src, snip, "consult");
        if (d) push("traj", d, "cons", t, 2); else undated.push({ lane: "traj", kind: "cons", text: t, w: 2, src: src, snip: cut(monthDay(snip), 160), tag: "consult" });
      });
    });
    var edd = parseDate(p.discharge && p.discharge.edd, ref);
    var real = ev.length;   // events from the chart itself, before the anchor milestones
    from("Admission date", "", "record"); if (admit) push("traj", admit, "adm", "Admitted", 5);
    from("Discharge tab target date", "", "record"); if (edd) push("traj", edd, "edd", "Target discharge", 4);
    ev.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : b.w - a.w; });
    var days = []; ev.forEach(function (e) { if (days.indexOf(e.date) < 0) days.push(e.date); });
    var cnt = function (a) { return Array.isArray(a) ? a.length : 0; };
    var inputs = [["Daily notes", cnt(p.notes) + (p.noteDraft && p.noteDraft.text ? 1 : 0)], ["Admission note", p.admission && p.admission.raw ? 1 : 0], ["Labs", cnt(p.labs)], ["Antibiotics", cnt(p.abx)], ["Imaging", cnt(p.imaging)], ["Consults", cnt(p.consults)], ["Daily snapshots", p.snaps && typeof p.snaps === "object" ? Object.keys(p.snaps).length : 0]].map(function (x) { return { name: x[0], count: x[1] }; });
    var und = undated.filter(function (u, i, a) { return a.findIndex(function (z) { return z.text === u.text; }) === i; });
    var m = { inputs: inputs, events: ev, days: days, undated: und, therapies: therapies, holds: [], today: today, admit: admit, edd: edd, errors: bad, empty: false, message: "" };
    safe(function () { m.holds = holdList(ev, und); });
    if (real < 2) { m.empty = true; m.message = "Not enough dated events yet. Add dates to daily notes (for example “Dec 3: started IV furosemide”), paste labs with dates, or add antibiotics, and the timeline fills in."; }
    return m;
  }

  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var MAXN = 4;
  function laneText(list, joiner) { var s = list.slice().sort(function (a, b) { return b.w - a.w; }); return { shown: s.slice(0, MAXN), more: Math.max(0, s.length - MAXN) }; }
  function dayTag(m, d) { return m.admit && ms(d) === ms(d) ? "D" + (dayDiff(m.admit, d) + 1) : ""; }

  var FILTERS = [["all", "All"], ["abx", "Abx"], ["hold", "Holds"], ["img", "Imaging"], ["cons", "Consults"]];
  var INFO = "Built from daily notes, labs, antibiotics, imaging and consults in this notebook. High-signal events only; unverified decision support.";
  function titleHtml() { return '<b class="stlTitle">Stay timeline <span class="stlI" tabindex="0" role="note" title="' + esc(INFO) + '" aria-label="' + esc(INFO) + '">i<span class="stlITip">' + esc(INFO) + "</span></span></b>"; }
  function cats(e) { var c = []; if (e.lane === "meds" && ABXRE.test(e.text)) c.push("abx"); if (e.kind === "hold") c.push("hold"); if (e.kind === "img") c.push("img"); if (e.kind === "cons") c.push("cons"); return c; }
  /* one event chip: hover (title) or click / focus shows where it came from */
  function chip(e, extraClass) {
    var prov = (e.src || "Source not recorded") + (e.snip ? ": " + e.snip : "");
    return '<div class="stlEv ' + esc(e.kind) + (extraClass || "") + cats(e).map(function (c) { return " f-" + c; }).join("") + '" tabindex="0" title="' + esc(prov) + '">' + esc(e.text)
      + (e.why ? ' <span class="stlWhy">' + esc(e.why) + "</span>" : "") + (e.tag ? ' <span class="stlSB">' + esc(e.tag) + "</span>" : "") + '<span class="stlTip">' + esc(prov) + "</span></div>";
  }
  var BADGE = { due: "STOP DUE", extended: "EXTENDED", planned: "PLANNED", done: "ENDED", unknown: "NO START DATE" };
  function pill(c) {
    if (c.status === "planned") return c.days ? c.days + " days" : "not started";
    if (c.status === "done") return c.stopOn ? "stopped " + dLabel(c.stopOn) : "stopped";
    return c.day > 0 ? "Day " + c.day + (c.days ? " of " + c.days : "") : c.days ? c.days + " days" : "";
  }
  function span(c) { return c.d1 >= 1 ? "D" + c.d1 + (c.d2 ? "–D" + c.d2 : "+") : c.start ? dLabel(c.start) + (c.end ? "–" + dLabel(c.end) : "+") : ""; }
  function holdState(h) { return h.stopped ? "stopped" : h.resumed ? "resumed" + (h.resumed !== "yes" ? " " + dLabel(h.resumed) : "") : ""; }
  function therapyHtml(m) {
    var open = m.holds.filter(function (h) { return !h.resumed && !h.stopped; });
    if (!m.therapies.length && !open.length) return "";
    var ends = [], starts = [];
    m.therapies.forEach(function (c) { if (!c.start) return; var last = c.status === "done" ? c.stopOn || c.end || c.start : c.status === "due" || c.status === "extended" ? m.today : c.end || m.today || c.start; starts.push(c.start); ends.push(last < c.start ? c.start : last); c.barEnd = last < c.start ? c.start : last; });
    var lo = starts.concat(m.admit ? [m.admit] : []).sort()[0], hi = ends.concat(m.today ? [m.today] : []).sort().pop(), total = lo && hi ? dayDiff(lo, hi) + 1 : 0;
    var pct = function (n) { return (Math.max(0, Math.min(1, n / total)) * 100).toFixed(1) + "%"; };
    var o = ['<details class="stlSec stlTher" open><summary>Active &amp; Planned Therapies</summary>'];
    m.therapies.forEach(function (c) {
      var prov = c.src + ": " + c.snip, bar = "";
      if (c.start && total) {
        var planEnd = c.end && c.end < c.barEnd ? c.end : c.barEnd;
        bar = '<div class="stlTrack"><span class="stlFill" style="left:' + pct(dayDiff(lo, c.start)) + ";width:" + pct(dayDiff(c.start, planEnd) + 1) + '"></span>'
          + (planEnd < c.barEnd ? '<span class="stlOver" style="left:' + pct(dayDiff(lo, planEnd) + 1) + ";width:" + pct(dayDiff(planEnd, c.barEnd)) + '"></span>' : "")
          + (m.today && m.today >= lo ? '<span class="stlNow" style="left:' + pct(dayDiff(lo, m.today) + 0.5) + '"></span>' : "") + "</div>";
      }
      o.push('<div class="stlTx ' + c.status + ' f-abx" tabindex="0" title="' + esc(prov) + '"><div class="stlTxTop"><span class="stlTxName">' + esc(c.name) + (span(c) ? " · " + esc(span(c)) : "") + "</span>"
        + (pill(c) ? '<span class="stlPill">' + esc(pill(c)) + "</span>" : "") + (BADGE[c.status] ? '<span class="stlBadge ' + c.status + '">' + BADGE[c.status] + "</span>" : "") + "</div>" + bar + '<span class="stlTip">' + esc(prov) + "</span></div>");
    });
    open.forEach(function (h) {
      var since = h.date ? "since " + (m.admit && dayDiff(m.admit, h.date) >= 0 ? "D" + (dayDiff(m.admit, h.date) + 1) : dLabel(h.date)) : "date unknown";
      o.push(chip({ kind: "hold", text: "Held " + h.drug + " · " + since, why: h.why, src: h.src, snip: h.snip }, " stlHold"));
    });
    o.push("</details>"); return o.join("");
  }

  /* compact HTML: filter chips, therapy strip, then one row per day (Meds & Interventions, Trajectory & Milestones) split at Today */
  function html(m) {
    var out = ['<div class="stl">'];
    FILTERS.forEach(function (f, i) { out.push('<input type="radio" name="stlF" class="stlR" id="stlF-' + f[0] + '"' + (i ? "" : " checked") + '><label for="stlF-' + f[0] + '">' + f[1] + "</label>"); });
    out.push('<div class="stlBody">');
    if (m.empty) out.push('<div class="stlEmpty">' + esc(m.message) + "</div>");
    out.push(therapyHtml(m));
    var has = {};
    var note = function (list) { list.forEach(function (e) { cats(e).forEach(function (c) { has[c] = 1; }); }); };
    if (m.therapies.length) has.abx = 1; note(m.events); note(m.undated);
    if (m.days.length && !(m.empty && m.days.length < 2)) {
      out.push('<details class="stlSec stlDays" open><summary>Day by day</summary><div class="stlHead"><span>Day</span><span>Meds &amp; Interventions</span><span>Trajectory &amp; Milestones</span></div>');
      var divided = false, tag = m.today ? dayTag(m, m.today) : "";
      var divider = function () { divided = true; out.push('<div class="stlToday"><span>Today · ' + esc(tag && tag.charAt(1) !== "-" && tag !== "D0" ? tag : dLabel(m.today)) + "</span></div>"); };
      m.days.forEach(function (d) {
        if (m.today && !divided && d > m.today) divider();
        var all = m.events.filter(function (e) { return e.date === d; }), rc = {};
        var cell = function (lane) { var l = laneText(all.filter(function (e) { return e.lane === lane; }));
          var h = l.shown.map(function (e) { cats(e).forEach(function (c) { rc[c] = 1; }); return chip(e); }).join("");
          return h + (l.more ? '<div class="stlMore">+' + l.more + " more</div>" : ""); };
        /* events hidden by the 4-per-lane cap still show when their filter is on */
        var rest = function (lane) { return all.filter(function (e) { return e.lane === lane; }).sort(function (a, b) { return b.w - a.w; }).slice(MAXN).filter(function (e) { return cats(e).length; }).map(function (e) { cats(e).forEach(function (c) { rc[c] = 1; }); return chip(e, " stlExtra"); }).join(""); };
        var a = cell("meds") + rest("meds"), b = cell("traj") + rest("traj"), day = dayTag(m, d);
        out.push('<div class="stlRow' + (d === m.today ? " now" : m.today && d > m.today ? " future" : "") + Object.keys(rc).map(function (c) { return " has-" + c; }).join("") + '"><span class="stlDay"><b>' + esc(dLabel(d)) + "</b>" + (day ? " <i>" + day + "</i>" : "") + "</span>"
          + (a ? '<span class="stlC stlM' + (b ? "" : " wide") + '">' + a + "</span>" : "") + (b ? '<span class="stlC stlT">' + b + "</span>" : "") + "</div>");
      });
      if (m.today && !divided) divider();
      out.push("</details>");
    }
    if (m.undated.length) out.push('<details class="stlSec stlUnd' + Object.keys(m.undated.slice(0, 8).reduce(function (a, e) { cats(e).forEach(function (c) { a[c] = 1; }); return a; }, {})).map(function (c) { return " has-" + c; }).join("") + '" open><summary>Date unknown</summary>' + m.undated.slice(0, 8).map(function (u) { return chip(u); }).join("") + "</details>");
    FILTERS.slice(1).forEach(function (f) { if (!has[f[0]] && !(f[0] === "hold" && m.holds.length)) out.push('<div class="stlNone n-' + f[0] + '">Nothing under ' + f[1] + " for this stay.</div>"); });
    out.push("</div></div>"); return out.join("");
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
  /* handover-ready plain text: antibiotics, then holds / changes, then one short line per day. Month-day dates only. */
  function text(m) {
    if (m.empty && !m.days.length && !m.undated.length && !m.therapies.length) return m.message;
    var dt = function (d) { var t = dayTag(m, d); return dLabel(d) + (t && t !== "D0" && t.charAt(1) !== "-" ? " (" + t + ")" : ""); };
    var o = ["Stay timeline" + (m.today ? " - today " + dt(m.today) : "")];
    var sec = function (title, rows) { o.push("", title + ":"); (rows.length ? rows : ["none recorded"]).forEach(function (r) { o.push("- " + r); }); };
    sec("Antibiotics (active / planned)", m.therapies.filter(function (c) { return c.status !== "done"; }).map(function (c) {
      var flag = c.status === "due" ? " - STOP DUE" : c.status === "extended" ? " - EXTENDED" : "";
      var when = c.start ? dLabel(c.start) + (c.end ? " to " + dLabel(c.end) : " onward") : "start date unknown";
      return c.name + ": " + (c.status === "planned" ? "planned" : pill(c) || "active") + " (" + when + ")" + flag;
    }));
    var rows = m.holds.map(function (h) { return { d: h.date, t: "Held " + h.drug + (h.why ? " (" + h.why + ")" : "") + (holdState(h) ? " - " + holdState(h) : "") }; });
    var isAbxStart = function (e) { return e.kind === "start" && ABXRE.test(e.text); };
    m.events.concat(m.undated).forEach(function (e) { if (e.lane === "meds" && e.kind !== "hold" && !isAbxStart(e)) rows.push({ d: e.date || "", t: e.text }); });
    rows.sort(function (a, b) { return (a.d || "9") < (b.d || "9") ? -1 : (a.d || "9") > (b.d || "9") ? 1 : 0; });
    sec("Holds / changes", rows.map(function (r) { return (r.d ? dLabel(r.d) : "Date unknown") + ": " + r.t; }));
    var miles = [];
    m.days.forEach(function (d) {
      var t = m.events.filter(function (e) { return e.date === d && e.lane === "traj"; }).sort(function (a, b) { return b.w - a.w; }).slice(0, MAXN).map(function (e) { return e.text; });
      if (t.length) miles.push(dt(d) + (m.today && d > m.today ? " [projected]" : "") + ": " + t.join("; "));
    });
    var und = m.undated.filter(function (u) { return u.lane === "traj"; }).slice(0, 8).map(function (u) { return u.text; });
    if (und.length) miles.push("Date unknown: " + und.join("; "));
    sec("Milestones", miles);
    return o.join("\n");
  }
  var CSS = ".stlSrc{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}.stlChip{font-size:11px;padding:1px 8px;border-radius:10px;background:#eef3fa;border:1px solid #4a6fa5;color:#27456f}.stlChip.off{opacity:.5}.stlIn{display:grid;grid-template-columns:52px 70px 1fr;gap:6px;padding:3px 0;border-bottom:1px solid #eee}.stlLn{color:#666;font-size:11px}.stlS{color:#777;font-size:11px;font-style:normal}.stlTabs{display:flex;gap:4px;margin-bottom:6px}.stlTabs button.on{background:#27456f;color:#fff;border-color:#27456f}.stl{font:13px/1.35 Arial,sans-serif;color:#111}.stlTitle{font-size:15px}.stlI{display:inline-block;position:relative;width:15px;height:15px;line-height:15px;border-radius:50%;border:1px solid #4a6fa5;color:#27456f;font:italic 700 11px/15px Georgia,serif;text-align:center;cursor:help;vertical-align:1px}.stlITip{display:none;position:absolute;left:-70px;top:20px;width:230px;padding:6px 8px;background:#fff;border:1px solid #4a6fa5;border-radius:4px;box-shadow:0 3px 10px rgba(0,0,0,.2);font:400 12px/1.35 Arial,sans-serif;color:#333;text-align:left;z-index:5}.stlI:hover .stlITip,.stlI:focus .stlITip{display:block}.stl .stlR{position:absolute;opacity:0;width:1px;height:1px}.stl .stlR+label{display:inline-block;margin:0 3px 6px 0;padding:2px 10px;border-radius:12px;border:1px solid #c5d2e4;background:#fff;color:#27456f;font-size:12px;cursor:pointer}.stl .stlR:checked+label{background:#27456f;border-color:#27456f;color:#fff}.stl .stlR:focus-visible+label{outline:2px solid #f59e0b}.stlSec{margin-bottom:6px}.stlSec>summary{cursor:pointer;font-weight:700;font-size:12px;color:#27456f;padding:2px 0}.stlTx{padding:3px 0}.stlTxTop{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.stlTxName{flex:1 1 140px;font-weight:600}.stlPill,.stlBadge{font-size:11px;padding:0 7px;border-radius:10px;border:1px solid #c5d2e4;background:#eef3fa;white-space:nowrap}.stlBadge.due{background:#fef3c7;border-color:#b45309;color:#92400e;font-weight:700}.stlBadge.extended{background:#fee2e2;border-color:#b91c1c;color:#991b1b;font-weight:700}.stlTrack{position:relative;height:7px;margin-top:2px;background:#eef1f5;border-radius:4px;overflow:hidden}.stlTrack span{position:absolute;top:0;bottom:0}.stlFill{background:#1d6b3a}.stlOver{background:#b91c1c}.stlTx.due .stlOver{background:#d97706}.stlTx.planned .stlFill{background:#9ab8a5}.stlTx.done .stlFill{background:#9ca3af}.stlTx.done .stlTxName{color:#666;font-weight:400}.stlTrack .stlNow{width:2px;background:#111}.stlHead,.stlRow{display:grid;grid-template-columns:62px minmax(0,1fr) minmax(0,1fr);column-gap:6px}.stlHead{font-weight:700;font-size:11px;color:#555;border-bottom:1px solid #ccc;padding-bottom:3px}.stlRow{padding:4px 0;border-bottom:1px solid #eee}.stlRow.now{background:#fffbea}.stlRow.future{opacity:.7}.stlDay{grid-column:1}.stlDay i{color:#777;font-style:normal;font-size:11px;font-weight:700}.stlM{grid-column:2}.stlM.wide{grid-column:2/4}.stlT{grid-column:3}.stlToday{display:flex;align-items:center;gap:6px;margin:4px 0;font-size:12px;font-weight:700;color:#27456f}.stlToday:before,.stlToday:after{content:\"\";flex:1;border-top:2px solid #27456f}.stlEv{margin:1px 0;padding:1px 6px;border-left:3px solid #4a6fa5;background:#f4f7fb;border-radius:3px;overflow-wrap:anywhere;cursor:help}.stlEv.hold,.stlEv.stop{border-left-color:#d97706;background:#fff7ed}.stlEv.start{border-left-color:#1d6b3a;background:#f0faf3}.stlEv.adm,.stlEv.edd,.stlEv.ms{border-left-color:#6b46c1;background:#f5f0ff}.stlWhy{font-size:10px;padding:0 5px;border-radius:8px;background:#fde68a;color:#7c2d12}.stlSB{font-size:9px;color:#778;border:1px solid #d5dbe5;border-radius:3px;padding:0 3px;text-transform:uppercase;white-space:nowrap}.stlTip{display:none;font-size:11px;color:#444;background:#fff;border:1px solid #c5d2e4;border-radius:3px;padding:3px 6px;margin-top:2px;font-weight:400}.stlEv:focus .stlTip,.stlTx:focus .stlTip{display:block}.stlExtra{display:none}.stlMore,.stlEmpty,.stlNone{color:#666;font-size:12px}.stlEmpty{padding:8px 0}.stlNone{display:none;padding:8px 0}.stlUnd{margin-top:8px;padding-top:6px;border-top:1px dashed #bbb}#stlF-abx:checked~.stlBody .stlEv:not(.f-abx),#stlF-abx:checked~.stlBody .stlRow:not(.has-abx),#stlF-abx:checked~.stlBody .stlUnd:not(.has-abx),#stlF-abx:checked~.stlBody .stlMore,#stlF-abx:checked~.stlBody .stlToday{display:none}#stlF-abx:checked~.stlBody .stlEv.f-abx{display:block}#stlF-abx:checked~.stlBody .n-abx{display:block}#stlF-hold:checked~.stlBody .stlEv:not(.f-hold),#stlF-hold:checked~.stlBody .stlRow:not(.has-hold),#stlF-hold:checked~.stlBody .stlUnd:not(.has-hold),#stlF-hold:checked~.stlBody .stlMore,#stlF-hold:checked~.stlBody .stlToday{display:none}#stlF-hold:checked~.stlBody .stlEv.f-hold{display:block}#stlF-hold:checked~.stlBody .n-hold{display:block}#stlF-hold:checked~.stlBody .stlTx{display:none}#stlF-img:checked~.stlBody .stlEv:not(.f-img),#stlF-img:checked~.stlBody .stlRow:not(.has-img),#stlF-img:checked~.stlBody .stlUnd:not(.has-img),#stlF-img:checked~.stlBody .stlMore,#stlF-img:checked~.stlBody .stlToday{display:none}#stlF-img:checked~.stlBody .stlEv.f-img{display:block}#stlF-img:checked~.stlBody .n-img{display:block}#stlF-img:checked~.stlBody .stlTx{display:none}#stlF-img:checked~.stlBody .stlTher{display:none}#stlF-cons:checked~.stlBody .stlEv:not(.f-cons),#stlF-cons:checked~.stlBody .stlRow:not(.has-cons),#stlF-cons:checked~.stlBody .stlUnd:not(.has-cons),#stlF-cons:checked~.stlBody .stlMore,#stlF-cons:checked~.stlBody .stlToday{display:none}#stlF-cons:checked~.stlBody .stlEv.f-cons{display:block}#stlF-cons:checked~.stlBody .n-cons{display:block}#stlF-cons:checked~.stlBody .stlTx{display:none}#stlF-cons:checked~.stlBody .stlTher{display:none}@media(max-width:420px){.stlHead{display:none}.stlRow{grid-template-columns:52px minmax(0,1fr)}.stlM,.stlM.wide,.stlT{grid-column:2}}";
  var api = { build: build, html: html, inputsHtml: inputsHtml, text: text, titleHtml: titleHtml, parseDate: parseDate, clean: clean, lineMeds: lineMeds, holdWhy: holdWhy, imgLabel: imgLabel, INFO: INFO, CSS: CSS };
  root.STL = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
