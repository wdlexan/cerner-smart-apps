/* Physiotherapy / mobility & disposition tracker logic for the Rounding notebook (no DOM).
   Loaded by tools/round/index.html as <script src="../../js/physio-tracker.js">; sets window.PT and, under Node, module.exports.
   State lives on the patient as p.physio = { note, summary:{mobility,gait,plan}, auto, override, short, updated, summarizedNote, todos:[] }
   (so it is saved in localStorage 'rounding-notebook-v1' and is part of the notebook's JSON export / import).
   The classifier is a keyword list, not a clinical judgment: the 4 colour pills let the physician override it. Keywords as specified by the user.
   Red = poor mobility, Yellow = improving / not ready, Blue = plateaued / disposition pivot, Green = mobile / not a barrier. Priority when several match: Red > Blue > Yellow > Green. */
(function (root) {
  "use strict";
  const PT = {};
  PT.ORDER = ["red", "yellow", "blue", "green"];
  PT.COLORS = {
    red: { key: "red", name: "Red", hex: "#dc2626", title: "Poor Mobility" },
    yellow: { key: "yellow", name: "Yellow", hex: "#d97706", title: "Improving / Not Ready" },
    blue: { key: "blue", name: "Blue", hex: "#2563eb", title: "Plateaued / Disposition Pivot" },
    green: { key: "green", name: "Green", hex: "#16a34a", title: "Mobile / Not a Barrier" }
  };
  /* mobility status icon per colour (none when no colour is set) */
  PT.ICONS = { red: "🛏️", yellow: "🚶", blue: "🧍", green: "💃" };
  PT.icon = function (f) {
    const v = PT.view(f), ch = v && PT.ICONS[v.key];
    return ch ? { ch, label: "Mobility: " + v.name + " — " + v.title } : null;
  };
  /* one tailored action item per colour (exact wording requested) */
  PT.TODO = {
    red: "PT/Falls: High fall risk — check orthostatics, review sedatives, repeat PT assessment",
    yellow: "PT/Mobility: Mobilize to chair TID; re-check PT discharge clearance tomorrow",
    blue: "Disposition/SW: Mobility plateaued — consult Social Work / Transition Services & hold family GOC meeting",
    green: "PT Cleared: Mobile / at baseline — no mobility barrier to discharge"
  };
  PT.TODO_CAT = { red: "Other", yellow: "Other", blue: "Discharge planning", green: "Discharge planning" };

  const KW = {
    red: /\b(?:(?:2|two)[- ]?person[- ]assist(?:ance)?|2PA|mechanical lift|hoyer|ceiling lift|sit[- ]to[- ]stand lift|bed[- ]?bound|non-?ambulatory|unsafe)\b/gi,
    blue: /\b(?:plateau(?:ed)?|no further gains?|not at baseline|unlikely to return home|LTC|long[- ]term care|assisted living|sub-?acute rehab|24[- ]?h(?:our)? care)\b/gi,
    yellow: /\b(?:(?:1|one)[- ]?person[- ]assist(?:ance)?|1PA|SBA|stand[- ]?by(?: assist(?:ance)?)?|improving|progressing|below baseline|continue (?:inpatient )?(?:PT|physio\w*))\b/gi,
    green: /\b(?:ambulates independently|independent(?:ly)?|at baseline|cleared for discharge|safe for home|no PT barrier)\b/gi
  };
  /* text just before a match (back to the last comma / full stop) that means it does not describe the patient now: negation, history ("was 2PA"), goals ("goal: independent", "until independent") */
  const NEG = /\b(?:not|no|never|isn't|wasn't|without|unable|unlikely)\s+(?:\w+\s+){0,3}$/i;
  const HIST = /\b(?:previously|prior to|prior|was|were|formerly|initially|on admission|before)\b[^.\n;]{0,28}$/i;
  const GOAL = /\b(?:goal|goals|aim|aiming|working (?:towards?|on)|to (?:be|become)|until|when|once|hopes? to)\b[^.\n;]{0,25}$/i;
  function live(text, re) {
    const out = [], g = new RegExp(re.source, "gi"); let m;
    while ((m = g.exec(text))) {
      const s = text.slice(Math.max(0, m.index - 40), m.index), cut = Math.max(s.lastIndexOf("."), s.lastIndexOf("\n"), s.lastIndexOf(";"), s.lastIndexOf(",")), pre = cut >= 0 ? s.slice(cut + 1) : s;
      if (NEG.test(pre) || HIST.test(pre) || GOAL.test(pre)) continue;
      out.push({ w: m[0], i: m.index });
    }
    return out;
  }
  const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);

  const ASSIST = [
    [/\b(?:(?:2|two)[- ]?person[- ]assist(?:ance)?|2PA|2 assist)\b/i, "2-person assist", "2PA"],
    [/\b(?:mechanical lift|hoyer|ceiling lift|sit[- ]to[- ]stand lift)\b/i, "mechanical lift", "Lift"],
    [/\b(?:(?:1|one)[- ]?person[- ]assist(?:ance)?|1PA)\b/i, "1-person assist", "1PA"],
    [/\b(?:SBA|stand[- ]?by assist(?:ance)?|standby)\b/i, "stand-by assist", "SBA"],
    [/\b(?:CGA|contact[- ]guard(?: assist(?:ance)?)?)\b/i, "contact-guard assist", "CGA"],
    [/\bmin(?:imal)?\.? assist(?:ance)?\b/i, "minimal assist", "Min A"],
    [/\bmod(?:erate)?\.? assist(?:ance)?\b/i, "moderate assist", "Mod A"],
    [/\bmax(?:imal)?\.? assist(?:ance)?\b/i, "maximal assist", "Max A"],
    [/\b(?:independent(?:ly)?|modified independent)\b/i, "independent", "Indep"],
    [/\bbed[- ]?bound\b/i, "bedbound", "Bedbound"],
    [/\bnon-?ambulatory\b/i, "non-ambulatory", "Non-amb"]
  ];
  const AIDS = [
    [/\b(?:4WW|4[- ]wheel(?:ed)? walker|four[- ]wheel(?:ed)? walker|rollator)\b/i, "4WW"],
    [/\b(?:FWW|front[- ]wheel(?:ed)? walker|2WW)\b/i, "FWW"],
    [/\bwalker\b/i, "walker"], [/\b(?:cane|SPC)\b/i, "cane"], [/\bcrutches\b/i, "crutches"], [/\bwheelchair\b/i, "wheelchair"],
    [/\b(?:no (?:gait )?aid|without (?:an? )?(?:gait )?aid)\b/i, "no aid"]
  ];
  const WB = [
    [/\b(?:WBAT|weight[- ]bearing as tolerated)\b/i, "WBAT"], [/\b(?:FWB|full weight[- ]bearing)\b/i, "FWB"], [/\b(?:PWB|partial weight[- ]bearing)\b/i, "PWB"],
    [/\b(?:TDWB|toe[- ]touch(?: weight[- ]bearing)?)\b/i, "TDWB"], [/\b(?:NWB|non[- ]?weight[- ]bearing)\b/i, "NWB"]
  ];
  const PLAN = [
    [/\b(?:cleared for discharge|safe (?:for|to go) (?:discharge|home)|no further PT (?:needs|required|input)|no PT barrier)\b/i, "Cleared for discharge from a PT standpoint"],
    [/\b(?:home with (?:community|outpatient|home) (?:PT|physio\w*)|community (?:PT|physio\w*)|outpatient (?:PT|physio\w*))\b/i, "Home with community PT"],
    [/\b(?:sub-?acute rehab|transitional care|geriatric rehab|inpatient rehab|rehab)\b/i, "Subacute rehab"],
    [/\b(?:LTC|long[- ]term care|assisted living|24[- ]?h(?:our)? care)\b/i, "LTC / assisted living / 24h care"],
    [/\b(?:continue (?:inpatient )?(?:PT|physio\w*)|PT (?:to )?(?:continue|follow)|will continue to follow|follow(?:ing)? daily)\b/i, "Continue inpatient PT"],
    [/\b(?:home with (?:supports|services|home ?care))\b/i, "Home with supports"]
  ];
  const found = (text, table) => { const out = []; table.forEach((r) => { const m = live(text, r[0]); if (m.length) out.push(r); }); return out; };
  const clip = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

  /* deterministic summary + colour of one pasted PT / OT note */
  PT.summarize = function (note) {
    const text = String(note || "").replace(/\r/g, ""), res = { mobility: "", gait: "", plan: "", color: "", short: "", hits: [], assist: [], aids: [] };
    if (!text.trim()) return res;
    const hits = {}; PT.ORDER.forEach((c) => (hits[c] = live(text, KW[c]).map((x) => x.w.toLowerCase())));
    res.color = hits.red.length ? "red" : hits.blue.length ? "blue" : hits.yellow.length ? "yellow" : hits.green.length ? "green" : "";
    res.hits = res.color ? uniq(hits[res.color]) : [];
    // 1. current mobility / transfers
    const as = found(text, ASSIST); res.assist = as.map((r) => r[1]);
    let aShort = as.length ? as[0][2] : "";
    if (as.length > 1) { const pri = as.find((r) => /2PA|Lift|Bedbound|Non-amb/.test(r[2])) || as[0]; aShort = pri[2]; }
    const tr = text.split(/(?<=[.!?])\s+|\n/).find((s) => /\b(?:transfers?|bed mobility|sit[- ]to[- ]stand|ambulat\w*|gait|mobili[sz]\w*)\b/i.test(s));
    res.mobility = as.length ? uniq(res.assist).join(", ") : tr ? clip(tr, 140) : "";
    // 2. gait aid + weight-bearing
    let aids = found(text, AIDS).map((r) => r[1]); if (aids.indexOf("4WW") >= 0 || aids.indexOf("FWW") >= 0) aids = aids.filter((x) => x !== "walker");
    const wb = found(text, WB).map((r) => r[1]); res.aids = aids;
    res.gait = [aids.join(", "), wb.length ? wb.join(", ") : ""].filter(Boolean).join("; ");
    // 3. PT plan / recommendation
    res.plan = uniq(found(text, PLAN).map((r) => r[1])).join("; ");
    res.short = [aShort, aids[0] ? (aShort ? "w/ " : "") + aids[0] : ""].filter(Boolean).join(" ") || (res.hits[0] ? res.hits[0] : "");
    return res;
  };

  /* ---------- state on the patient ---------- */
  const blank = () => ({ note: "", summary: null, auto: "", override: "", short: "", updated: "", summarizedNote: "", todos: [], fallManual: "" });
  PT.state = (p) => { if (!p.physio || typeof p.physio !== "object") p.physio = blank(); const s = p.physio; Object.keys(blank()).forEach((k) => { if (s[k] === undefined) s[k] = blank()[k]; }); return s; };
  PT.effective = (f) => (f && (f.override || f.auto)) || "";
  /* what the tab, header and list show: null until there is a note, a summary or a manual pick */
  PT.view = function (f) {
    if (!f || (!(f.note || "").trim() && !f.summary && !f.override)) return null;
    const k = PT.effective(f), c = PT.COLORS[k];
    return { key: k, name: c ? c.name : "?", hex: c ? c.hex : "#94a3b8", title: c ? c.title : "Not classified", short: f.short || "", auto: f.auto || "", manual: !!f.override, hasNote: !!(f.note || "").trim() };
  };
  PT.badgeText = (f) => { const v = PT.view(f); return v ? v.name + (v.short ? ": " + v.short : "") : ""; };
  PT.needsSummary = (f) => !!f && !!(f.note || "").trim() && (f.note !== f.summarizedNote);
  /* summarize the note on p.physio and store the result; a different note than last time clears a manual override */
  PT.apply = function (p, today) {
    const f = PT.state(p), changed = f.note !== f.summarizedNote, r = PT.summarize(f.note);
    f.summary = f.note.trim() ? { mobility: r.mobility, gait: r.gait, plan: r.plan } : null; f.auto = r.color; f.short = r.short; f.updated = today || ""; f.summarizedNote = f.note;
    if (changed && f.override && f.override !== r.color) f.override = "";
    return r;
  };
  PT.setOverride = function (p, color) { const f = PT.state(p); f.override = color && PT.COLORS[color] && f.override !== color ? color : ""; return f.override; };
  /* append the colour's To-do to p.tasks (once); returns { text, cat, color, dup } or null when there is no colour */
  PT.addTodo = function (p, today) {
    const f = PT.state(p), k = PT.effective(f); if (!k) return null; const text = PT.TODO[k], cat = PT.TODO_CAT[k];
    p.tasks = p.tasks || []; const dup = p.tasks.some((t) => t.text === text && !t.done);
    if (!dup) { p.tasks.push({ cat, text, due: today || "", done: false, src: "physio" }); f.todos.push({ date: today || "", color: k, text }); }
    return { text, cat, color: k, dup };
  };

  /* ---------- High Fall Risk: automatic from a Red physio status or fall-history words, with a manual on / off ---------- */
  const FALL_KW = /\b(?:fell at home|history of falls|recurrent falls|unwitnessed fall|mechanical fall|syncope)\b/gi;
  const FALL_NEG = /\b(?:no|not|never|denies|denied|without|negative for|nil)\s+(?:\w+\s+){0,3}$/i;
  PT.FALL_WORDS = ["fell at home", "history of falls", "recurrent falls", "unwitnessed fall", "mechanical fall", "syncope"];
  PT.FALL_ACTIONS = ["Check orthostatic vitals (lying and standing BP / HR)", "Avoid or deprescribe Beers-list sedatives and antihypertensives", "Verify non-skid footwear and hip protectors", "Confirm OT home-safety assessment before discharge"];
  PT.FALL_DISCHARGE = "Fall Prevention / OT Home Safety: high fall risk this admission — OT home-safety assessment, review of sedatives and antihypertensives, non-skid footwear / hip protectors, fall-prevention advice for patient and family";
  const fallText = (p) => { const a = p.admission || {}, b = p.basics || {}, parts = [a.raw, a.oneLiner, a.summary, p.reason]; Object.keys(b).forEach((k) => { if (typeof b[k] === "string") parts.push(b[k]); }); return parts.filter(Boolean).join("\n"); };
  /* fall-history words not preceded by a negation ("no syncope", "denies falls") */
  PT.fallWords = function (text) {
    const out = [], g = new RegExp(FALL_KW.source, "gi"); let m;
    while ((m = g.exec(String(text || "")))) { const s = text.slice(Math.max(0, m.index - 40), m.index), cut = Math.max(s.lastIndexOf("."), s.lastIndexOf("\n"), s.lastIndexOf(";"), s.lastIndexOf(",")), pre = cut >= 0 ? s.slice(cut + 1) : s; if (!FALL_NEG.test(pre)) out.push(m[0].toLowerCase()); }
    return uniq(out);
  };
  /* { on, auto, manual: ''|'on'|'off', reasons[] }: on = the manual choice if there is one, else auto */
  PT.fallRisk = function (p) {
    const f = PT.state(p), reasons = []; if (PT.effective(f) === "red") reasons.push("Physio status is Red");
    PT.fallWords(fallText(p)).forEach((w) => reasons.push("“" + w + "” in the admission / Basics text"));
    const bsr = root.BS && p.baseline ? root.BS.fallReason(p) : ""; if (bsr) reasons.push(bsr);   // Baseline & Social card: 1 fall / recurrent falls in the past 6 months
    const auto = reasons.length > 0, man = f.fallManual === "on" || f.fallManual === "off" ? f.fallManual : "";
    return { on: man === "on" ? true : man === "off" ? false : auto, auto, manual: man, reasons };
  };
  /* the checkbox: store a manual choice only when it differs from what the automatic rule says */
  PT.setFall = function (p, checked) { const f = PT.state(p), r = PT.fallRisk(p); f.fallManual = checked === null ? "" : checked === r.auto ? "" : checked ? "on" : "off"; return PT.fallRisk(p); };
  const SED = /\b(?:lorazepam|diazepam|clonazepam|alprazolam|temazepam|oxazepam|zopiclone|zolpidem|diphenhydramine|dimenhydrinate|hydroxyzine|amitriptyline|doxepin|trazodone|mirtazapine|quetiapine|olanzapine|haloperidol|risperidone|morphine|hydromorphone|oxycodone|codeine|tramadol|fentanyl|gabapentin|pregabalin)\b/i;
  const BPD = /\b(?:ramipril|perindopril|lisinopril|enalapril|candesartan|losartan|valsartan|amlodipine|nifedipine|diltiazem|verapamil|metoprolol|bisoprolol|carvedilol|atenolol|furosemide|hydrochlorothiazide|chlorthalidone|spironolactone|doxazosin|terazosin|tamsulosin|hydralazine|isosorbide|clonidine|labetalol)\b/i;
  /* sedatives / antihypertensives on the structured med list (not stopped or held) */
  PT.fallMeds = function (p) {
    const out = { sedatives: [], bp: [] };
    ((p.admission && p.admission.meds) || []).forEach((m) => { if (!m || !m.name || /stop|discontinu|hold/i.test((m.dc || "") + " " + (m.group || ""))) return; const n = String(m.name).toLowerCase().replace(/\(.*?\)/g, " ").trim().split(/\s+/)[0];
      if (SED.test(m.name)) out.sedatives.push(n); else if (BPD.test(m.name)) out.bp.push(n); });
    out.sedatives = uniq(out.sedatives); out.bp = uniq(out.bp); return out;
  };
  /* one line for the Plan: used by the Watch for card's Copy to Plan */
  PT.fallPlanLine = function (p) {
    const m = PT.fallMeds(p), on = m.sedatives.concat(m.bp);
    return "High fall risk: orthostatic vitals; avoid / deprescribe Beers sedatives and antihypertensives" + (on.length ? " (on " + on.join(", ") + ")" : "") + "; non-skid footwear / hip protectors; OT home-safety assessment before discharge.";
  };

  root.PT = PT;
  if (typeof module !== "undefined" && module.exports) module.exports = PT;
})(typeof window !== "undefined" ? window : globalThis);
