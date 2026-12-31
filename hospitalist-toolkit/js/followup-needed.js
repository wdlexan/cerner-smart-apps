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
    const out = []; String(text || "").split(/\n/).forEach((line) => { const l = line.replace(/^\s*(?:[-•*#]|\d+[.)])\s*/, "").trim(); if (!l || (root.CVC && root.CVC.isVcare(l)) || /^(?:Overnight \/ 24h Changes|SIGN-OUT|If \/ Then)/i.test(l)) return;
      l.split(/(?<=[.;!?])\s+|;\s*/).forEach((f) => { f = f.replace(/^[A-Za-z /&-]{2,40}:\s+(?=F\/U|follow|refer|repeat|recheck)/i, "").trim(); if (f) out.push(f); }); });
    return out;
  }
  const tidy = (f) => { f = f.replace(/^F\/U\s*:\s*/i, "").replace(/^[\s,:\-–]+|[\s.,:;\-–]+$/g, "").replace(/\s+/g, " "); return f ? f.charAt(0).toUpperCase() + f.slice(1) : ""; };
  const isFU = (f) => f.length >= 6 && f.length <= 160 && PHRASE.some((re) => re.test(f)) && !NOT_FU.test(f) && !INPATIENT.test(f);

  /* ---- Palliative / hospice / EOL discharge checklist (South Island workflow). Structured, de-identified lines (no truncation), added by FU.scan only when a
     life-limiting / palliative context is in the chart. Unverified workflow rules from the user; check local practice. [__] = value not in the chart (e.g. the unit fax #). ---- */
  const PAL_RE = /\b(?:palliative(?: care)?|end[- ]of[- ]life|EOL|hospice|comfort (?:care|measures)|Plan P|MOST\s*:?\s*M[12])\b/gi;
  const PAL_NEG = /(?:^|[^a-z])(?:no|not|denies|without|ruled out|declined|n\/a)\s*(?:\w+\s+){0,2}$/i;
  const PAL_NEG_AFTER = /^\s*(?:not (?:indicated|needed|appropriate|required)|declined|refused)/i;
  const PAL_PATH = {
    prog: /\b(?:6\s*(?:[-–]|to)\s*12\s*(?:mo|months?)|prognosis\s*(?:of\s*)?(?:months|6\s*[-–]\s*12))/i,
    hosp: /\b(?:hospice|PCU|palliative care unit|MOST\s*:?\s*M[12]|prognosis\s*(?:of\s*)?(?:<|≤|less than|under|within)?\s*3\s*(?:mo|months?)|weeks to months|\bLTC\b)/i,
    home: /\b(?:home EOL|EOL at home|(?:die|death) at home|expected death in the home|final (?:hours|days|weeks)|actively dying|comfort (?:care|measures) at home|home with comfort)\b/i
  };
  const PAL_REGION = { sooke: /\bsooke\b/i, vic: /\b(?:victoria|saanich|sidney|oak bay|esquimalt|view royal|colwood|langford|westshore|metchosin|james bay|brentwood bay|royal oak)\b/i,
    rest: /\b(?:duncan|cowichan|nanaimo|courtenay|comox|campbell river|port alberni|ladysmith|chemainus|mill bay|cobble hill|salt spring|gulf islands?|up-?island)\b/i };
  const PAL_LINES = {
    prog: ["Palliative, prognosis 6–12 mo: submit Pharmacare Plan P with the unit fax # [__] (fax approval in 24h on business days)",
      "Palliative, prognosis 6–12 mo: CPOE Nursing Communication to CHS with diagnosis + follow-up timeframe",
      "Palliative, prognosis 6–12 mo: update MOST"],
    hosp: ["Hospice / PCU / LTC (prognosis ≤3 mo, MOST M1/M2): Hospice Bed Request package; MRP completes the Referral form only, CNL completes the rest",
      "Hospice beds: Victoria Hospice at RJH (18 beds; discharge summary + transfer med rec; no MD-to-MD handover required)",
      "Hospice beds: Ayre Manor Sooke (2 beds; Dr. Tracy Forsberg 250-642-6761)",
      "Hospice beds: Saanich Peninsula PCU (call PCU CNL via switchboard; after hours / weekend, CSO)",
      "Prognosis >3 months: early LTC liaison referral"],
    home: ["Home EOL: Community EOL Order Set (NUA faxes to the home care nurse + community pharmacy); still send a duplicate Rx to the pharmacy",
      "Home EOL: send Plan P + injectable Rx at least 24h before discharge, with the unit fax # [__] (urgent discharge: hospital pharmacy \"pass\" syringes + inpatient nurse SC line start)",
      "Home EOL: Expected Death in the Home form",
      "Home EOL: print MOST from PowerChart"],
    undecided: ["Palliative discharge: choose the pathway (prognosis 6–12 mo, hospice / PCU / LTC, or home EOL); see the South Island Palliative & EOL Guide template"],
    vic: "Greater Victoria & Peninsula (excl. Sooke): CPOE Nursing Communication for CHS in-home visit within 24h + Victoria Hospice referral / Consent to Contact 250-370-8715",
    sooke: "Sooke: CPOE Nursing Communication for CHS in-home visit within 24h + direct MD-to-MD referral to Sooke Family Physician Group via Dr. Tracy Forsberg 250-642-6761",
    rest: "Remainder of Island: contact South Island Inpatient On-Call Palliative Care"
  };
  const palText = (p) => { const a = p.admission || {}, parts = [p.reason, a.oneLiner, a.summary, a.raw];
    (a.problems || []).forEach((x) => { if (x && x.text && x.status !== "Resolved") parts.push(x.text, x.plan, x.course); });
    (p.notes || []).forEach((n) => parts.push(n && n.text)); parts.push(p.noteDraft && p.noteDraft.text); return parts.filter(Boolean).join("\n"); };
  /* { hit, paths:['prog'|'hosp'|'home'], region:'sooke'|'vic'|'rest'|null, lines:[...] } ; hit needs a non-negated palliative / hospice / EOL / Plan P / MOST M1-M2 term */
  FU.palliative = function (p) {
    const t = palText(p || {}); let hit = false, m; PAL_RE.lastIndex = 0;
    while ((m = PAL_RE.exec(t))) { if (!PAL_NEG.test(t.slice(Math.max(0, m.index - 28), m.index)) && !PAL_NEG_AFTER.test(t.slice(m.index + m[0].length, m.index + m[0].length + 24))) { hit = true; break; } }
    if (!hit) return { hit: false, paths: [], region: null, lines: [] };
    const paths = ["home", "hosp", "prog"].filter((k) => PAL_PATH[k].test(t));
    const region = ["sooke", "vic", "rest"].find((k) => PAL_REGION[k].test(t)) || null, lines = [];
    (paths.length ? paths : ["undecided"]).forEach((k) => PAL_LINES[k].forEach((l) => lines.push(l)));
    if (paths.includes("home") || paths.includes("prog")) { if (region) lines.push(PAL_LINES[region]); else ["vic", "sooke", "rest"].forEach((k) => lines.push(PAL_LINES[k])); }
    return { hit: true, paths, region, lines };
  };
  /* the one To-do the notebook adds (once per patient) for a palliative discharge */
  FU.palTodo = function (p) { const r = FU.palliative(p); if (!r.hit) return "";
    return r.paths.includes("home") ? "Palliative home EOL: send Plan P + injectable Rx at least 24h before discharge (unit fax # [__]); see Follow-Up Needed on the Discharge tab"
      : r.paths.includes("hosp") ? "Palliative hospice / PCU: MRP completes the Hospice Bed Request Referral form (CNL does the rest); see Follow-Up Needed on the Discharge tab"
      : r.paths.includes("prog") ? "Palliative (prognosis 6–12 mo): submit Plan P (unit fax # [__]), CPOE Nursing Communication to CHS, update MOST"
      : "Palliative / EOL: choose the discharge pathway; see Follow-Up Needed on the Discharge tab"; };

  /* [{ text, src, key }] in the order found, duplicates (same wording, or one contained in another) dropped */
  FU.scan = function (p, o) {
    o = o || {}; const items = [], add = (text, src) => { const t = tidy(text); if (t.length < 6) return; const key = norm(t); if (!key) return;
      if (items.some((x) => x.key === key || (key.length >= 14 && x.key.indexOf(key) >= 0) || (x.key.length >= 14 && key.indexOf(x.key) >= 0))) return; items.push({ text: clip(t, 140) + " (" + src + ")", src, key }); };
    const a = p.admission || {};
    (a.problems || []).filter((x) => x && x.text && !x.inc && x.status !== "Resolved").forEach((x) => { const src = "Problem: " + clip(x.text, 28); fragments((x.plan || "") + "\n" + (x.course || "")).filter(isFU).forEach((f) => add(f, src)); });
    (p.notes || []).slice().sort((x, y) => ((x.date || "") < (y.date || "") ? -1 : 1)).forEach((n) => fragments(n && n.text).filter(isFU).forEach((f) => add(f, "note " + dLabel(n.date))));
    fragments((p.noteDraft && p.noteDraft.text) || "").filter(isFU).forEach((f) => add(f, "today's note"));
    (p.tasks || []).forEach((t) => { if (!t || !(t.text || "").trim()) return; if (t.fu) add(t.text.trim(), "To-do"); else if (!t.done) fragments(t.text).filter(isFU).forEach((f) => add(f, "To-do")); });
    const ph = p.physio || {}; fragments(ph.note).filter(isFU).forEach((f) => add(f, "PT/OT"));
    if (ph.summary && /home with community PT/i.test(ph.summary.plan || "")) { if (!items.some((x) => /community (?:PT|OT|physio)/i.test(x.text))) add("Community PT/OT after discharge", "PT/OT"); }
    if (root.BS && p.baseline) root.BS.followLines(p).forEach((t) => add(t, "Baseline & Social"));   // js/baseline-sdoh.js
    FU.palliative(p).lines.forEach((l) => { const key = norm(l); if (key && !items.some((x) => x.key === key)) items.push({ text: l + " (Palliative)", src: "Palliative", key }); });   // full wording, never clipped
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
    items.forEach((it) => { const text = typeof it === "string" ? it : it.text, k = norm(text); if (!k || seen[k]) return; seen[k] = 1; by[(it && it.kind) || FU.groupOf(text)].push(text.replace(/\s*\((?:Problem: [^)]*|note [^)]*|today's note|To-do|PT\/OT|Palliative)\)\s*$/, "")); });
    const out = []; FU.GROUPS.forEach(([id, title]) => { if (by[id].length) { out.push(title + ":"); by[id].forEach((t) => out.push("- " + t)); } }); return out;
  };

  root.FU = FU;
  if (typeof module !== "undefined" && module.exports) module.exports = FU;
})(typeof window !== "undefined" ? window : globalThis);
