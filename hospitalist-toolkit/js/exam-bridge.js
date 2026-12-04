/* Daily Note <-> Physical Exam bridge. Classic script (no DOM), window.EB + module.exports. Loaded by tools/round/index.html and tools/exam/index.html.
   EB.scan(text)  -> exam system ids (tools/exam/app.js SYSTEMS ids) suggested by keywords in the problem list / note (negation-aware)
   EB.merge(note, exam) -> note with the exam block inserted under the top-level "O:" line (else before the first "# Problem" heading, else appended);
                           an existing "PHYSICAL EXAMINATION" / "REVIEW OF SYSTEMS" block is replaced, never duplicated.
   Hand-off keys (sessionStorage): CTX_KEY = {pid, systems[], at} written by the notebook before opening the exam tab;
   PENDING_KEY = {pid, text, at} written by the exam tab and consumed (once) by the notebook. Keyword lists are unverified decision support. */
(function (root) {
  "use strict";
  var CTX_KEY = "tk_exam_ctx_v1", PENDING_KEY = "tk_exam_pending_v1";
  var RULES = [
    ["cvs",   /\b(chf|hfref|hfpef|heart failure|edema|oedema|volume overload|fluid overload|jvp|afib|atrial fibrillation|nstemi|stemi|acs|endocarditis|murmur)\b/i],
    ["skin",  /\b(cellulitis|rash|ulcers?|wounds?|pressure (?:injury|injuries|ulcer)|abscess|skin|erysipelas|necrotizing|dermatitis|petechiae|purpura)\b/i],
    ["neuro", /\b(stroke|cva|tia|weakness|hemiparesis|delirium|seizures?|encephalopathy|neuropathy|facial droop|aphasia)\b/i],
    ["psych", /\b(delirium|confusion|agitation|psychosis|depression)\b/i],
    ["resp",  /\b(copd|pneumonia|cap|hap|asthma|pleural effusion|pneumothorax|hypoxi[ac]|pe|pulmonary embolism|ild|respiratory failure)\b/i],
    ["abdo",  /\b(sbo|bowel obstruction|gi bleed|gib|cirrhosis|ascites|pancreatitis|cholecystitis|abdominal pain|diverticulitis|colitis|hepatic)\b/i],
    ["msk",   /\b(hip fracture|fracture|gout|septic joint|osteomyelitis|arthritis)\b/i],
    ["lines", /\b(picc|central line|foley|catheter|clabsi)\b/i]
  ];
  var NEG = /\b(no|not|denies|without|negative for|nil|r\/o|rule out|ruled out|resolved|history of|hx of)\s+(?:\w+\s+){0,2}$/i;
  function scan(text) {
    text = String(text || ""); var out = [];
    RULES.forEach(function (r) {
      var re = new RegExp(r[1].source, "gi"), m;
      while ((m = re.exec(text))) {
        var before = text.slice(Math.max(0, m.index - 40), m.index).split(/[\n.;]/).pop();
        if (NEG.test(before)) continue;
        if (out.indexOf(r[0]) < 0) out.push(r[0]);
        break;
      }
    });
    return out;
  }
  var HDR = /^\s*(PHYSICAL EXAM(?:INATION)?|REVIEW OF SYSTEMS)\b/i, PE = /^\s*PHYSICAL EXAM(?:INATION)?\b/i, ROS = /^\s*REVIEW OF SYSTEMS\b/i;
  var BOUNDARY = /^\s*(#|[SOAP]:|S\/O|A\/P|Assessment\b|Plan\b|Hospital day\b)/i;
  function normalizeExam(exam) {
    exam = String(exam || "").replace(/\s+$/, "").replace(/^\s+/, "");
    if (!exam) return "";
    if (!HDR.test(exam.split("\n")[0])) exam = "PHYSICAL EXAMINATION\n" + exam;   // header off in the exam app: add one so a later insert can find and replace this block
    return exam;
  }
  function blockRange(lines) {
    var s = -1, i;
    for (i = 0; i < lines.length; i++) if (HDR.test(lines[i]) && !/^\s{2,}/.test(lines[i])) { s = i; break; }
    if (s < 0) return null;
    var j = s, seenPE = PE.test(lines[s]);
    while (j < lines.length) {
      var l = lines[j];
      if (j > s && (BOUNDARY.test(l) || /^\s*ECG INTERPRETATION\b/i.test(l))) break;
      if (!l.trim()) {
        var k = j + 1; while (k < lines.length && !lines[k].trim()) k++;
        if (!seenPE && k < lines.length && PE.test(lines[k])) { j = k; continue; }
        break;
      }
      if (PE.test(l)) seenPE = true;
      j++;
    }
    return [s, j];
  }
  function merge(note, exam) {
    var block = normalizeExam(exam); note = String(note || "");
    if (!block) return note;
    var lines = note.split("\n"), r = blockRange(lines);
    if (r) { lines.splice.apply(lines, [r[0], r[1] - r[0]].concat(block.split("\n"))); return lines.join("\n"); }
    var oi = -1, i;
    for (i = 0; i < lines.length; i++) if (/^(O|Objective)\s*:?\s*$/i.test(lines[i])) { oi = i; break; }
    if (oi >= 0) { lines.splice.apply(lines, [oi + 1, 0].concat(block.split("\n"))); return lines.join("\n"); }
    var hi = -1; for (i = 0; i < lines.length; i++) if (/^#\s*\S/.test(lines[i])) { hi = i; break; }
    if (hi >= 0) { lines.splice.apply(lines, [hi, 0].concat(block.split("\n"), [""])); return lines.join("\n"); }
    var base = note.replace(/\s+$/, ""); return (base ? base + "\n\n" : "") + block + "\n";
  }
  /* ECG block ("ECG INTERPRETATION (stamp)" + lines): replaced in place if already in the note, else placed like the exam block (under O:, before the first # problem, or at the end) */
  var ECGH = /^\s*ECG INTERPRETATION\b/i;
  function mergeEcg(note, ecg) {
    var block = String(ecg || "").replace(/^\s+|\s+$/g, ""); note = String(note || "");
    if (!block) return note;
    if (!ECGH.test(block.split("\n")[0])) block = "ECG INTERPRETATION\n" + block;
    var lines = note.split("\n"), i, s = -1;
    for (i = 0; i < lines.length; i++) if (ECGH.test(lines[i]) && !/^\s{2,}/.test(lines[i])) { s = i; break; }
    if (s >= 0) { var j = s + 1; while (j < lines.length && lines[j].trim() && !BOUNDARY.test(lines[j]) && !HDR.test(lines[j]) && !ECGH.test(lines[j])) j++; lines.splice.apply(lines, [s, j - s].concat(block.split("\n"))); return lines.join("\n"); }
    var oi = -1; for (i = 0; i < lines.length; i++) if (/^(O|Objective)\s*:?\s*$/i.test(lines[i])) { oi = i; break; }
    if (oi >= 0) { lines.splice.apply(lines, [oi + 1, 0].concat(block.split("\n"))); return lines.join("\n"); }
    var hi = -1; for (i = 0; i < lines.length; i++) if (/^#\s*\S/.test(lines[i])) { hi = i; break; }
    if (hi >= 0) { lines.splice.apply(lines, [hi, 0].concat(block.split("\n"), [""])); return lines.join("\n"); }
    var base = note.replace(/\s+$/, ""); return (base ? base + "\n\n" : "") + block + "\n";
  }
  /* ---- skin lesion / wound sentence (used by the exam app's builder) ---- */
  function lesionSentence(L) {
    L = L || {}; var f = L.features || [], c = L.config || [];
    var prim = L.primary ? String(L.primary).replace(/\s*\(.*\)$/, "").toLowerCase() : "", pi = L.pressure ? String(L.pressure) : "";
    var col = [], sec = [], warm = [], other = [];
    f.forEach(function (x) {
      var t = String(x).replace(/\s*\(.*\)$/, "").toLowerCase();
      if (/^erythematous$|^non-blanching$|^violaceous$|^hyper\/hypopigmented$/.test(t)) col.push(/^erythematous$/.test(t) && /blanching/.test(String(x)) ? "blanching erythematous" : t);
      else if (/^(warm|tender|indurated|fluctuant)$/.test(t)) warm.push(t);
      else sec.push(t);
    });
    var border = [], pattern = [], marked = false;
    c.forEach(function (x) {
      var t = String(x).toLowerCase();
      if (/pen/.test(t)) marked = true;
      else if (/well-demarcated|ill-defined/.test(t)) border.push(t.replace(/ \/ spreading/, ", spreading") + " borders");
      else pattern.push(t);
    });
    var noun = pi ? (pi.toLowerCase() === "dtpi" ? "deep tissue pressure injury (DTPI)" : (/^stage/i.test(pi) ? "pressure injury, " + pi.toLowerCase() : pi.toLowerCase() + " pressure injury")) : (prim || (sec.length || col.length ? "lesion" : "skin lesion"));
    var size = (L.size || "").trim(), loc = (L.loc || []).join(", ").toLowerCase(), detail = L.detail || "";
    if (size && !/\d/.test(size)) { detail = detail ? size + ", " + detail : size; size = ""; }   // free text without a number is a detail ("anterior"), not a size
    var parts = [];
    if (size) parts.push(size);
    var adj = warm.concat(col, pattern.filter(function (p) { return !/^(discrete|confluent)$/.test(p) ? true : false; }));
    var dis = pattern.filter(function (p) { return /^(discrete|confluent)$/.test(p); });
    parts.push(adj.concat(dis).join(", "));
    var s = parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
    s = (s ? s + " " : "") + noun;
    var w = []; if (sec.length) w.push(sec.join(", ")); if (border.length) w.push(border.join(", "));
    if (w.length) s += " with " + w.join(" and ");
    if (loc) s += " over the " + loc;
    if (detail) s += ", " + String(detail).trim().replace(/^,\s*/, "");
    if (marked) s += " (borders marked)";
    s = s.replace(/\s+,/g, ",").trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
  }
  var api = { CTX_KEY: CTX_KEY, PENDING_KEY: PENDING_KEY, scan: scan, merge: merge, mergeEcg: mergeEcg, normalizeExam: normalizeExam, blockRange: blockRange, lesionSentence: lesionSentence };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.EB = api;
})(typeof window !== "undefined" ? window : globalThis);
