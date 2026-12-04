/* Diagnostic Time-Out (cognitive debiasing). Classic script (no DOM), window.DTO + module.exports. Loaded by tools/round/index.html.
   State per patient: p.dto = {done, snooze, manual, cur:{reframe,disc[],mimics[],actions[],note,at}, log:[...]} (kept in localStorage 'rounding-notebook-v1', so also in the JSON export).
   DTO.triggers(p,{today,dcReady,declineTitles}) -> reasons; DTO.status(...) -> {show, reasons, why}; DTO.mimics(text) -> suggested mimic groups;
   DTO.summary(cur) -> the one-line Daily Note text; DTO.merge(note, line) -> note with that line placed under the Assessment/Plan (an earlier Time-Out line is replaced).
   Prompts, mimic lists and the 3-day trigger are unverified decision support: adjust to local practice. */
(function (root) {
  "use strict";
  var LOS_DAYS = 3;
  var DISC = ["Persistent fever >48h", "Unexplained tachycardia", "Rising O2 requirement", "Non-resolving WBC / CRP", "Worsening Cr / lactate", "Unexplained delirium / weakness", "Pain out of proportion"];
  var ACTIONS = ["Broaden/narrow workup", "Repeat targeted physical exam", "Hold suspected offending med", "Order imaging/consult", "Reviewed differential with student/resident"];
  var GENERAL = { label: "Always consider", items: ["Occult malignancy", "Drug fever", "Adrenal insufficiency"] };
  var RULES = [
    { label: "Pneumonia / COPD", re: /\b(pneumonia|cap|hap|copd|aspiration|exacerbation|lung|bronchitis|hypoxi[ac])\b/i, items: ["Pulmonary embolism", "Heart failure / pulmonary edema", "Empyema / parapneumonic effusion"] },
    { label: "UTI / Delirium", re: /\b(uti|urinary tract|urosepsis|cystitis|pyelo\w*|delirium|confusion|encephalopathy|agitation)\b/i, items: ["Medication toxicity", "Urinary retention / fecal impaction", "Occult sepsis", "CNS event (stroke, bleed, seizure)"] },
    { label: "Cellulitis", re: /\b(cellulitis|erysipelas|skin infection|soft tissue)\b/i, items: ["DVT", "Venous stasis dermatitis", "Crystal arthropathy (gout / pseudogout)", "Necrotizing soft-tissue infection"] },
    { label: "AKI", re: /\b(aki|acute kidney injury|renal failure|creatinine|oliguria)\b/i, items: ["Obstruction (bladder scan / renal US)", "Cardiorenal", "AIN / nephrotoxins (NSAID, contrast, antibiotics, PPI)"] },
    { label: "Heart failure", re: /\b(chf|heart failure|hfref|hfpef|volume overload)\b/i, items: ["Ischemia / ACS", "Pulmonary embolism", "Arrhythmia, thyroid, anemia as the driver"] },
    { label: "Fever / sepsis", re: /\b(fever|febrile|sepsis|bacteremia)\b/i, items: ["Endocarditis / line infection", "Undrained abscess", "C. difficile"] }
  ];
  var dnum = function (s) { var a = String(s || "").split("-").map(Number); return a[0] && a[1] && a[2] ? Date.UTC(a[0], a[1] - 1, a[2]) / 864e5 : null; };
  function losDays(p, today) { var a = dnum(p && p.admitDate), b = dnum(today); return a == null || b == null ? null : b - a; }
  function triggers(p, o) {
    o = o || {}; var r = [], d = (p && p.dto) || {}, n = losDays(p, o.today);
    if (n != null && n >= LOS_DAYS && !o.dcReady) r.push({ kind: "los", text: "Day " + (n + 1) + " (LOS " + n + " d) and not marked discharge-ready" });
    (o.declineTitles || []).forEach(function (t) { r.push({ kind: "decline", text: "Decline watch: " + t }); });
    if (d.manual && d.manual === o.today) r.push({ kind: "manual", text: "Opened manually today" });
    return r;
  }
  /* completed today or snoozed today => hidden (reappears tomorrow if a trigger still applies) */
  function status(p, o) {
    o = o || {}; var d = (p && p.dto) || {}, r = triggers(p, o), today = o.today;
    var done = d.done === today, snz = d.snooze === today;
    return { show: r.length > 0 && !done && !snz, done: done, snoozed: snz, reasons: r, why: r.map(function (x) { return x.text; }).join("; ") };
  }
  function mimics(text) {
    var t = String(text || ""), out = [];
    RULES.forEach(function (g) { if (g.re.test(t)) out.push({ label: g.label, items: g.items.slice() }); });
    out.push({ label: GENERAL.label, items: GENERAL.items.slice() });
    return out;
  }
  function blank() { return { reframe: "", disc: [], mimics: [], actions: [], note: "" }; }
  var low = function (s) { return String(s || "").replace(/^\s+|\s+$/g, ""); };
  function summary(c) {
    c = c || {}; var dis = (c.disc || []).map(function (x) { return x.charAt(0).toLowerCase() + x.slice(1); }), parts = [];
    parts.push("Diagnostic Time-Out: Re-assessed working diagnosis" + (dis.length ? " due to " + dis.join(", ") : " (routine review)") + ";");
    parts.push("evaluated mimics" + ((c.mimics || []).length ? " (" + c.mimics.join(", ") + ")" : " (none flagged)") + ";");
    parts.push("plan: " + ((c.actions || []).length ? c.actions.map(function (x) { return x.charAt(0).toLowerCase() + x.slice(1); }).join(", ") : "continue current plan") + ".");
    var s = parts.join(" ");
    if (low(c.reframe)) s += " Fresh-eyes re-frame: " + low(c.reframe).replace(/\s*\n+\s*/g, " ").replace(/\.?$/, ".");
    if (low(c.note)) s += " Note: " + low(c.note).replace(/\s*\n+\s*/g, " ").replace(/\.?$/, ".");
    return s;
  }
  var TO = /^\s*Diagnostic Time-Out\s*:/i, AP = /^(A\/P|A&P|Assessment(?:\s*(?:and|&|\/)\s*Plan)?|Plan)\s*:?\s*(.*)$/i;
  function merge(note, line) {
    line = low(line); note = String(note || ""); if (!line) return note;
    var lines = note.split("\n"), i;
    for (i = 0; i < lines.length; i++) if (TO.test(lines[i])) { lines[i] = line; return lines.join("\n"); }
    for (i = 0; i < lines.length; i++) if (AP.test(lines[i]) && !/^\s/.test(lines[i])) { lines.splice(i + 1, 0, line); return lines.join("\n"); }
    for (i = 0; i < lines.length; i++) if (/^#\s*\S/.test(lines[i])) { lines.splice(i, 0, "A/P:", line, ""); return lines.join("\n"); }
    var base = note.replace(/\s+$/, ""); return (base ? base + "\n\n" : "") + "A/P:\n" + line + "\n";
  }
  var api = { LOS_DAYS: LOS_DAYS, DISC: DISC, ACTIONS: ACTIONS, GENERAL: GENERAL, losDays: losDays, triggers: triggers, status: status, mimics: mimics, blank: blank, summary: summary, merge: merge };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DTO = api;
})(typeof window !== "undefined" ? window : globalThis);
