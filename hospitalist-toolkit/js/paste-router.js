/* Cerner paste classifier for the Rounding notebook's auto-router (window.PasteRouter + module.exports for Node tests). Classic script, no DOM.
   PasteRouter.classify(text) -> { kind: "labs" | "vitals" | "meds" | "admission", why } or null when the text is too short / not recognised.
   Signatures: labs = rows of a lab name + number (TSV or "Sodium 128 mmol/L L"); vitals = BP / HR / RR / SpO2 / Temp readings in a short block;
   meds = lines with drug + dose + route / frequency (home med list or MAR); admission = long clinical / nursing note (section headings, or a long multi-line text).
   The wiring (paste listener, toast, Undo) is in tools/round/index.html ("Cerner paste auto-router"). Rules are unverified decision support. */
(function (root) {
  "use strict";
  var LAB = /\b(?:sodium|potassium|chloride|bicarbonate|bicarb|co2|creatinine|urea|bun|egfr|glucose|calcium|magnesium|phosphate|phos|albumin|bilirubin|bili|alt|ast|alp|ggt|lipase|wbc|hemoglobin|haemoglobin|hgb|hb|hematocrit|hct|platelets?|plt|neutrophils?|lymphocytes?|inr|ptt|aptt|lactate|troponin|bnp|nt-?pro-?bnp|crp|esr|procalcitonin|tsh|ferritin|a1c|hba1c|ph|pco2|po2|na|k|cl|ca|cr|mcv)\b/i;
  var NUM = /(?:^|[\s\t:=])[<>]?-?\d+(?:\.\d+)?(?:\s*(?:[HLhl*]{1,2}|crit(?:ical)?))?(?=\s|\t|$|[a-zA-Zµ%\/*(])/;
  var DOSE = /\b\d+(?:\.\d+)?\s*(?:mg|mcg|µg|ug|g|units?|iu|ml|meq|mmol)\b/i;
  var FREQ = /\b(?:po|iv|sc|sq|subcut\w*|im|inh|sl|pr|top\w*|daily|od|bid|tid|qid|qhs|qam|qpm|hs|prn|stat|q\s?\d+\s?h(?:r|rs|ours?)?|once|twice|weekly|every\s+\d+)\b/i;
  var HEAD = /^\s*(?:hpi|history of (?:the )?present(?:ing)? illness|reason for admission|chief complaint|cc|pmhx?|past medical history|psh|pshx|past surgical history|medications?|home meds|allergies|social history|shx|family history|fhx|review of systems|ros|physical exam(?:ination)?|exam|assessment(?: (?:and|&) plan)?|a\/p|a&p|plan|impression|code status|goals of care|nursing (?:assessment|history|admission)|braden|adl|functional (?:status|history)|admission (?:note|assessment)|discharge planning)\b\s*[:\-]?/i;
  var BP = /\b(?:bp|blood pressure)?\s*:?\s*\d{2,3}\s*\/\s*\d{2,3}\b/i, HR = /\b(?:hr|heart rate|pulse)\s*:?\s*\d{2,3}\b/i, RR = /\b(?:rr|resp(?:iratory)? rate)\s*:?\s*\d{1,2}\b/i,
    SPO2 = /\b(?:spo2|sp02|o2 sat(?:uration)?s?|sat(?:s|uration)?)\s*:?\s*\d{2,3}\s*%?|\b\d{2,3}\s*%\s*(?:on|ra|room air)/i, TEMP = /\b(?:temp(?:erature)?|t)\s*:?\s*(?:3[4-9]|4[0-2])(?:\.\d)?\b/i;

  function lines(t) { return String(t || "").split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean); }
  function classify(text) {
    var t = String(text == null ? "" : text).trim(); if (t.length < 20) return null;
    var ls = lines(t), n = ls.length; if (!n) return null;
    var heads = ls.filter(function (l) { return HEAD.test(l) && l.length < 90; }).length;
    if (heads >= 3 && t.length >= 400) return { kind: "admission", why: heads + " section headings" };
    var lab = ls.filter(function (l) { return LAB.test(l) && NUM.test(l) && !(DOSE.test(l) && FREQ.test(l)); }).length;   // a dose + route line is a medication, not a lab
    var med = ls.filter(function (l) { return DOSE.test(l) && FREQ.test(l); }).length;
    var sig = [BP, HR, RR, SPO2, TEMP].filter(function (re) { return re.test(t); }).length;
    if (lab >= 3 && lab / n >= 0.4 && lab >= med) return { kind: "labs", why: lab + " lab rows" };
    if (med >= 3 && med / n >= 0.4) return { kind: "meds", why: med + " medication lines" };
    if (sig >= 3 || (sig >= 2 && n <= 12 && t.length < 700)) return { kind: "vitals", why: sig + " vital signs" };
    if (lab >= 3 && lab / n >= 0.25) return { kind: "labs", why: lab + " lab rows" };
    if (med >= 3 && med / n >= 0.25) return { kind: "meds", why: med + " medication lines" };
    if (t.length >= 600 && n >= 6) return { kind: "admission", why: "long clinical note" };
    return null;
  }
  var api = { classify: classify };
  root.PasteRouter = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
