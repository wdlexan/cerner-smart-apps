/* "Follow-Up Needed" collector for the Rounding notebook's Discharge tab (no DOM).
   Loaded by tools/round/index.html as <script src="../../js/followup-needed.js">; sets window.FU and, under Node, module.exports.
   scan(p) collects outpatient follow-up items from Problems (plan + course lines), Daily notes (saved notes + today's draft), To-do (open items with a follow-up
   phrase, plus any item ticked "F/U") and Physio (PT/OT note + PT plan). The page shows them in an editable box stored in p.discharge (fuText, fuEdited, fuAuto),
   so they are saved in localStorage 'rounding-notebook-v1' and in its JSON export. Keyword rules are decision support (UNVERIFIED): edit the list by hand. */
(function (root) {
  "use strict";
  const FU = {};
  const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);
  const dLabel = (iso) => { const a = String(iso || "").split("-").map(Number); return a.length === 3 && a[0] ? new Date(Date.UTC(a[0], a[1] - 1, a[2])).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" }) : ""; };
  const clip = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  const norm = FU.norm = (l) => String(l || "").replace(/(?:\s*\([^()]*\))+\s*$/, "").replace(/^\s*[-•*]\s*/, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

  /* a sentence is a follow-up item when it has one of these */
  const PHRASE = [
    /\bF\/U\s*:/i, /\bfollow[- ]?up\b/i, /\bre-?check\b/i,
    /\brepeat (?:CBC|Cr|creatinine|labs?|lytes|electrolytes?|INR|A1c|HbA1c|BNP|echo|CXR|chest x-?ray|imaging|CT|MRI|ultrasound)\b/i,
    /\bin \d+(?:\s*[-–]\s*\d+)?\s*(?:days?|weeks?|wks?|months?)\b/i, /\brefer(?:ral)? to\b/i, /\bcommunity (?:PT|OT|physio\w*)(?:\s*\/\s*OT)?\b/i,
    /\boutpatient\b[^.;\n]{0,25}(?:follow|clinic|labs?|imaging|PT\b|OT\b|physio|referral|appointment|CT\b|MRI|ultrasound|echo|ECG|colonoscopy|endoscopy|biopsy|work-?up|test(?:ing|s)?|cardiology|oncology|specialist)|\b(?:as|arrange|arranged|needs?)\s+(?:an? )?outpatient\b/i
  ];
  const NOT_FU = /\b(?:no|not|nil|none|without)\s+(?:\w+\s+){0,2}(?:follow[- ]?up|outpatient|referral)\b|follow[- ]?up\s+(?:is\s+)?not\s+(?:needed|required)|\[__\]|→/i;
  /* inpatient timing: "re-check PT clearance tomorrow", "repeat CBC in AM" are not outpatient follow-up */
  const INPATIENT = /\b(?:tomorrow|today|tonight|this (?:morning|afternoon|evening)|overnight|daily|TID|BID|QID|q\d+h|in \d+\s*(?:hours?|hrs?|h)\b|in (?:the )?(?:AM|morning)|am labs?)\b/i;

  function fragments(text) {
    const out = []; String(text || "").split(/\n/).forEach((line) => { const l = line.replace(/^\s*(?:[-•*#]|\d+[.)])\s*/, "").trim(); if (!l || /^(?:Overnight \/ 24h Changes|SIGN-OUT|If \/ Then)/i.test(l)) return;
      l.split(/(?<=[.;!?])\s+|;\s*/).forEach((f) => { f = f.replace(/^[A-Za-z /&-]{2,40}:\s+(?=F\/U|follow|refer|repeat|recheck)/i, "").trim(); if (f) out.push(f); }); });
    return out;
  }
  const tidy = (f) => { f = f.replace(/^F\/U\s*:\s*/i, "").replace(/^[\s,:\-–]+|[\s.,:;\-–]+$/g, "").replace(/\s+/g, " "); return f ? f.charAt(0).toUpperCase() + f.slice(1) : ""; };
  const isFU = (f) => f.length >= 6 && f.length <= 160 && PHRASE.some((re) => re.test(f)) && !NOT_FU.test(f) && !INPATIENT.test(f);

  /* [{ text, src, key }] in the order found, duplicates (same wording, or one contained in another) dropped */
  FU.scan = function (p, o) {
    o = o || {}; const items = [], add = (text, src) => { const t = tidy(text); if (t.length < 6) return; const key = norm(t); if (!key) return;
      if (items.some((x) => x.key === key || (key.length >= 14 && x.key.indexOf(key) >= 0) || (x.key.length >= 14 && key.indexOf(x.key) >= 0))) return; items.push({ text: clip(t, 140) + " (" + src + ")", src, key }); };
    const a = p.admission || {};
    (a.problems || []).filter((x) => x && x.text && x.status !== "Resolved").forEach((x) => { const src = "Problem: " + clip(x.text, 28); fragments((x.plan || "") + "\n" + (x.course || "")).filter(isFU).forEach((f) => add(f, src)); });
    (p.notes || []).slice().sort((x, y) => ((x.date || "") < (y.date || "") ? -1 : 1)).forEach((n) => fragments(n && n.text).filter(isFU).forEach((f) => add(f, "note " + dLabel(n.date))));
    fragments((p.noteDraft && p.noteDraft.text) || "").filter(isFU).forEach((f) => add(f, "today's note"));
    (p.tasks || []).forEach((t) => { if (!t || !(t.text || "").trim()) return; if (t.fu) add(t.text.trim(), "To-do"); else if (!t.done) fragments(t.text).filter(isFU).forEach((f) => add(f, "To-do")); });
    const ph = p.physio || {}; fragments(ph.note).filter(isFU).forEach((f) => add(f, "PT/OT"));
    if (ph.summary && /home with community PT/i.test(ph.summary.plan || "")) { if (!items.some((x) => /community (?:PT|OT|physio)/i.test(x.text))) add("Community PT/OT after discharge", "PT/OT"); }
    if (root.BS && p.baseline) root.BS.followLines(p).forEach((t) => add(t, "Baseline & Social"));   // js/baseline-sdoh.js
    return { items };
  };
  FU.text = (scan) => scan.items.map((x) => "- " + x.text).join("\n");
  FU.autoLines = (scan) => scan.items.map((x) => x.key);
  FU.lines = (text) => String(text || "").split(/\n/).map((l) => l.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);
  FU.count = (text) => FU.lines(text).length;
  /* Refresh Follow-Ups: the new scan, then the lines you added by hand (anything the last scan did not write) */
  FU.merge = function (currentText, lastAuto, scan) {
    const auto = {}; (lastAuto || []).forEach((k) => (auto[k] = 1)); const fresh = {}; scan.items.forEach((x) => (fresh[x.key] = 1));
    const user = FU.lines(currentText).filter((l) => !auto[norm(l)] && !fresh[norm(l)]);
    return { text: FU.text(scan) + (user.length ? (scan.items.length ? "\n" : "") + user.map((l) => "- " + l).join("\n") : ""), user };
  };
  /* does the text already have this item? */
  FU.has = (text, item) => { const k = norm(item); return FU.lines(text).some((l) => norm(l) === k); };
  FU.CHIPS = [
    { label: "GP in 5–7 days", text: "GP (family physician) follow-up in 5–7 days" },
    { label: "Repeat Labs in 1 wk", text: "Repeat labs in 1 week (CBC, creatinine, electrolytes)" },
    { label: "Outpatient Specialist", text: "Outpatient specialist follow-up: [__]" },
    { label: "Community PT/OT", text: "Community PT/OT referral" }
  ];
  /* sort a follow-up line into the summary's groups: GP, referrals / services, outpatient labs / imaging, other */
  FU.groupOf = (t) => /\b(?:GP|family (?:physician|doctor)|FP)\b|primary care/i.test(t) ? "gp"
    : /\b(?:refer(?:ral)?|clinic|specialist|cardiology|nephrology|oncology|neurology|gastro\w*|respirology|hematology|PT\b|OT\b|physio\w*|home care|community|rehab|social work|dietitian|speech)\b/i.test(t) ? "ref"
    : /\b(?:labs?|CBC|creatinine|Cr\b|lytes|electrolytes?|INR|A1c|HbA1c|BNP|imaging|x-?ray|CXR|CT\b|MRI|ultrasound|echo|ECG|colonoscopy|endoscopy|biopsy|recheck|re-?check)\b/i.test(t) ? "labs" : "other";
  FU.GROUPS = [["gp", "General practitioner"], ["labs", "Outpatient labs / imaging"], ["ref", "Referrals / services"], ["other", "Other"]];
  /* lines for the discharge summary: [{ text, kind }] -> grouped with sub-headings; kind forces a group (e.g. from a structured follow-up row) */
  FU.format = function (items) {
    const by = { gp: [], labs: [], ref: [], other: [] }, seen = {};
    items.forEach((it) => { const text = typeof it === "string" ? it : it.text, k = norm(text); if (!k || seen[k]) return; seen[k] = 1; by[(it && it.kind) || FU.groupOf(text)].push(text.replace(/\s*\((?:Problem: [^)]*|note [^)]*|today's note|To-do|PT\/OT)\)\s*$/, "")); });
    const out = []; FU.GROUPS.forEach(([id, title]) => { if (by[id].length) { out.push(title + ":"); by[id].forEach((t) => out.push("- " + t)); } }); return out;
  };

  root.FU = FU;
  if (typeof module !== "undefined" && module.exports) module.exports = FU;
})(typeof window !== "undefined" ? window : globalThis);
