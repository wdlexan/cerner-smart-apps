/* Plan-vs-Chart Gap Detector for the Rounding notebook (no DOM).
   Loaded by tools/round/index.html as <script src="../../js/plan-gap.js">; sets window.PG and, under Node, module.exports.
   Reads the plan you wrote (today's note draft, the latest saved note, active Problems) and compares it with the chart:
     FHIR first (active MedicationRequest / MedicationStatement, ServiceRequest orders via TKFhirData), then the notebook's own meds and Tether bar (Foley / tele / IVF).
   Gap types: 'not-ordered' (plan says start / repeat / get / consult, nothing active in the chart), 'hold-active' (plan says hold / stop, still active),
   'device' (plan says remove Foley / tele / IVF, Tether bar still on), 'unplanned' (high-risk active med the plan never mentions).
   Order-based checks only run when chart orders are really known (source 'cerner'): a standalone / notebook copy has no ServiceRequests, so it never claims "not ordered".
   Keyword rules are decision support (UNVERIFIED): every gap can be dismissed for today. Unknown values are never guessed. */
(function (root) {
  "use strict";
  const PG = {};
  const clip = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);

  /* ---------- drug dictionary: alias groups (generic first) ---------- */
  const GROUPS = [
    ["furosemide", "lasix"], ["bumetanide", "bumex"], ["metolazone", "zaroxolyn"], ["spironolactone", "aldactone"], ["hydrochlorothiazide", "hctz"],
    ["acetaminophen", "tylenol", "paracetamol"], ["hydromorphone", "dilaudid"], ["morphine"], ["fentanyl"], ["oxycodone", "percocet", "oxycontin"], ["tramadol"], ["codeine"],
    ["enoxaparin", "lovenox"], ["heparin"], ["dalteparin", "fragmin"], ["warfarin", "coumadin"], ["apixaban", "eliquis"], ["rivaroxaban", "xarelto"], ["dabigatran", "pradaxa"],
    ["pantoprazole", "pantoloc", "protonix"], ["omeprazole", "losec"], ["ramipril", "altace"], ["lisinopril"], ["perindopril"], ["enalapril"], ["candesartan"], ["losartan"], ["valsartan"],
    ["sacubitril", "entresto"], ["metoprolol", "lopressor"], ["bisoprolol"], ["carvedilol"], ["amiodarone"], ["digoxin"], ["diltiazem"], ["amlodipine"],
    ["dapagliflozin", "forxiga", "empagliflozin", "jardiance"], ["metformin"], ["gliclazide", "diamicron"],
    ["insulin", "lantus", "glargine", "toujeo", "levemir", "detemir", "humalog", "lispro", "novorapid", "aspart", "humulin", "novolin", "basaglar"],
    ["ceftriaxone", "rocephin"], ["cefazolin", "ancef"], ["piperacillin", "tazobactam", "tazocin", "zosyn"], ["meropenem"], ["vancomycin"], ["azithromycin"], ["doxycycline"],
    ["ciprofloxacin", "cipro"], ["levofloxacin"], ["metronidazole", "flagyl"], ["cefalexin", "cephalexin", "keflex"], ["amoxicillin", "clavulin", "augmentin"], ["trimethoprim", "bactrim"], ["acyclovir"],
    ["prednisone"], ["dexamethasone"], ["methylprednisolone", "solumedrol"], ["hydrocortisone"], ["levothyroxine", "synthroid"],
    ["lorazepam", "ativan"], ["diazepam", "valium"], ["clonazepam", "rivotril"], ["haloperidol", "haldol"], ["quetiapine", "seroquel"], ["olanzapine", "zyprexa"],
    ["gabapentin", "neurontin"], ["levetiracetam", "keppra"], ["phenytoin"], ["atorvastatin", "lipitor"], ["rosuvastatin", "crestor"], ["aspirin", "asa"], ["clopidogrel", "plavix"], ["ticagrelor", "brilinta"],
    ["potassium chloride", "kcl", "slow-k"], ["magnesium sulfate"], ["sennosides", "senna"], ["lactulose"], ["ondansetron", "zofran"], ["salbutamol", "ventolin"], ["ipratropium", "atrovent"],
    ["tiotropium", "spiriva"], ["norepinephrine", "levophed"], ["vasopressin"], ["nitroglycerin", "ntg"], ["octreotide"], ["thiamine"], ["bicarbonate"]
  ];
  const SKIP = new Set(["asa", "iv", "po", "sc", "sq"]);   // too short / generic to be searched for on their own
  const DRUG_SUFFIX = /(?:mycin|cillin|pril|sartan|olol|statin|azole|zepam|parin|oxaban|gliflozin|prazole|floxacin|cycline|xime|penem|dipine|thiazide|semide|tide|setron|terol|tropium|navir|cef\w{3,})$/i;
  const ALIAS = {}; GROUPS.forEach((g, i) => g.forEach((n) => { ALIAS[n.toLowerCase()] = i; }));
  const drugWord = (w) => { w = String(w || "").toLowerCase().replace(/[^a-z-]/g, ""); if (w.length < 4 && w !== "asa" && w !== "kcl" && w !== "ntg") return null; return ALIAS.hasOwnProperty(w) ? { w, g: ALIAS[w] } : (DRUG_SUFFIX.test(w) ? { w, g: "s:" + w } : null); };
  const medGroups = (name) => { const out = []; String(name || "").toLowerCase().split(/[^a-z-]+/).forEach((t) => { if (!t || SKIP.has(t)) return; const d = drugWord(t); if (d) out.push(d.g); }); return uniq(out); };
  const medNames = (m) => { if (typeof m === "string") return m; if (!m) return ""; const c = m.medicationCodeableConcept, ref = m.medicationReference || {};
    const cont = (m.contained || []).filter((x) => x && x.resourceType === "Medication").map((x) => (x.code && (x.code.text || ((x.code.coding || [])[0] || {}).display)) || "").join(" ");
    return [m.name, c && (c.text || ((c.coding || [])[0] || {}).display), (c && c.coding || []).map((x) => x.display).join(" "), ref.display, cont].filter(Boolean).join(" "); };

  /* ---------- labs / imaging / services (say = how a plan names it, have = how an order is titled in the chart) ---------- */
  const LABS = [
    { name: "BMP / lytes", say: /\b(?:bmp|basic metabolic|lytes?|electrolytes?|renal panel|chem[ -]?7)\b/i, have: /bmp|basic metabolic|electrolyte|lyte|renal|chem ?7|metabolic panel|cmp|comprehensive metabolic/i },
    { name: "creatinine", say: /\b(?:creatinine|cr(?![a-z]))\b/i, have: /creat|bmp|basic metabolic|renal|cmp|metabolic panel|chem ?7/i },
    { name: "potassium", say: /\b(?:potassium|K\+)\b/, have: /potassium|bmp|basic metabolic|electrolyte|lyte|renal|cmp|metabolic panel|chem ?7/i },
    { name: "sodium", say: /\b(?:sodium|Na)\b/, have: /sodium|bmp|basic metabolic|electrolyte|lyte|renal|cmp|metabolic panel|chem ?7|osmol/i },
    { name: "CBC", say: /\b(?:cbc|hemoglobin|haemoglobin|hgb|Hb|wbc|platelets?)\b/i, have: /cbc|blood count|hemoglobin|haemoglobin|hgb|wbc|platelet/i },
    { name: "magnesium", say: /\b(?:magnesium|Mg)\b/, have: /magnesium|\bmg\b|electrolyte|lyte/i },
    { name: "phosphate", say: /\b(?:phosph(?:ate|orus)|PO4)\b/i, have: /phosph|po4|electrolyte|lyte/i },
    { name: "INR", say: /\b(?:INR|PT\/INR)\b/, have: /\binr\b|prothrombin|coag/i },
    { name: "troponin", say: /\b(?:troponin|hs-?trop\w*)\b/i, have: /tropon/i },
    { name: "lactate", say: /\b(?:lactate|lactic acid)\b/i, have: /lactate|lactic/i },
    { name: "LFTs", say: /\b(?:LFTs?|liver (?:enzymes|panel|tests?)|ALT|AST)\b/, have: /lft|liver|alt\b|ast\b|hepatic|bilirubin/i },
    { name: "BNP", say: /\b(?:nt-?pro-?bnp|bnp)\b/i, have: /bnp/i },
    { name: "A1c", say: /\b(?:a1c|hba1c)\b/i, have: /a1c|glycated|glycosylated/i },
    { name: "CRP / procalcitonin", say: /\b(?:crp|procalcitonin)\b/i, have: /crp|c-?reactive|procalcitonin/i },
    { name: "blood gas", say: /\b(?:vbg|abg|blood gas)\b/i, have: /gas|vbg|abg/i },
    { name: "blood cultures", say: /\b(?:blood cultures?|BCx)\b/i, have: /culture/i }
  ];
  const IMAGING = [
    { name: "CXR", say: /\b(?:cxr|chest x-?ray|chest radiograph)\b/i, have: /chest|cxr|thorax.*x-?ray|radiograph.*chest/i },
    { name: "CT head", say: /\bCT\s*(?:of\s*the\s*)?head\b/i, have: /ct.*head|head.*ct|brain.*ct/i },
    { name: "CT chest / CTPA", say: /\b(?:CTPA|CT\s*(?:of\s*the\s*)?(?:chest|thorax|PE))\b/i, have: /ct.*(?:chest|thorax|pulmonary)|ctpa|pulmonary.*angi/i },
    { name: "CT abdomen / pelvis", say: /\bCT\s*(?:of\s*the\s*)?(?:abd\w*|pelvis|A\/P|KUB)\b/i, have: /ct.*(?:abd|pelvis)|abd.*ct/i },
    { name: "MRI", say: /\bMRI\b/, have: /mri|magnetic/i },
    { name: "ultrasound", say: /\b(?:ultrasound|U\/S|POCUS|doppler)\b|\bUS\s+(?:abd\w*|kidney|renal|leg|RUQ|liver|pelvis)\b/i, have: /ultrasound|sonogra|doppler|\bus\b/i },
    { name: "echo", say: /\b(?:echo(?:cardiogram)?|TTE|TEE)\b/i, have: /echo|\btte\b|\btee\b/i },
    { name: "ECG", say: /\b(?:ecg|ekg)\b/i, have: /ecg|ekg|electrocardio/i },
    { name: "CT (unspecified)", say: /\bCT\b(?!\s*(?:of\s*the\s*)?(?:head|chest|thorax|PE|abd|pelvis|A\/P|KUB))/, have: /\bct\b|computed tomog/i }
  ];
  const SERVICES = [
    { name: "PT", say: /\b(?:PT|physio(?:therapy)?)\b/, have: /\bpt\b|physio/i },
    { name: "OT", say: /\bOT\b|occupational therap/, have: /\bot\b|occupational/i },
    { name: "Social work", say: /\b(?:SW|social work(?:er)?|MSW)\b/, have: /social work|\bsw\b/i },
    { name: "Dietitian", say: /\b(?:RD|dietitian|dietician|nutrition)\b/i, have: /diet|nutrition|\brd\b/i },
    { name: "SLP", say: /\b(?:SLP|speech[- ]language|speech therapy|swallow(?:ing)? (?:assessment|eval\w*))\b/i, have: /slp|speech|swallow/i },
    { name: "Palliative care", say: /\bpalliative\b/i, have: /palliative|hospice/i },
    { name: "GI", say: /\bGI\b|gastroenterolog/i, have: /\bgi\b|gastro/i },
    { name: "Cardiology", say: /\bcardiology\b/i, have: /cardiolog/i },
    { name: "Nephrology", say: /\b(?:nephrology|renal service)\b/i, have: /nephrolog|renal/i },
    { name: "ID", say: /\bID\b|infectious disease/i, have: /\bid\b|infectious/i },
    { name: "Neurology", say: /\bneurology\b/i, have: /neurolog/i },
    { name: "Surgery", say: /\b(?:general surgery|surgery|surgical)\b/i, have: /surg/i },
    { name: "Orthopedics", say: /\b(?:ortho(?:pedics?)?)\b/i, have: /ortho/i },
    { name: "Psychiatry", say: /\bpsychiatry\b/i, have: /psychiatr/i },
    { name: "Respirology", say: /\b(?:respirology|pulmonology|resp(?:iratory)? medicine)\b/i, have: /respirolog|pulmon/i },
    { name: "Hematology", say: /\bhematology|haematology\b/i, have: /h(?:a)?ematolog/i },
    { name: "Oncology", say: /\boncology\b/i, have: /oncolog/i },
    { name: "Geriatrics", say: /\bgeriatric(?:s|ian)?\b/i, have: /geriatr/i },
    { name: "Urology", say: /\burology\b/i, have: /urolog/i },
    { name: "Pharmacy", say: /\bpharmacy|pharmacist\b/i, have: /pharmac/i }
  ];
  const DEVICES = [
    { key: "foley", name: "Foley", say: /\b(?:foley|urinary catheter|indwelling catheter|IDC)\b/i },
    { key: "tele", name: "telemetry", say: /\b(?:tele(?:metry)?)\b/i },
    { key: "ivf", name: "IV fluids", say: /\b(?:IV ?fluids?|IVF|maintenance fluids?|NS at|RL at|normal saline infusion)\b/i }
  ];

  /* ---------- plan text ---------- */
  const START = /\b(?:start(?:ed)?|begin|initiate|add|resume|restart|commence|order|trial(?: of)?|switch(?:ed)? to|change(?:d)? to|transition(?:ed)? to|uptitrate|increase)\b/i;
  const HOLD = /\b(?:hold(?:ing)?|held|stop(?:ped)?|d\/c|dc|discontinue[d]?|withhold|cease|discontinuing)\b/i;
  const REMOVE = /\b(?:remove|removal|d\/c|dc|discontinue[d]?|stop|take out|pull|off)\b/i;
  const ORDER_LAB = /\b(?:repeat|re-?check|check|send|order|obtain|get|trend|serial|daily|tomorrow|q\d+h)\b|\b(?:in|for) (?:the )?(?:AM|morning)\b|\bAM (?:labs?|bloods?)\b|\bin \d+\s*(?:h|hrs?|hours?)\b/i;
  const ORDER_IMG = /\b(?:repeat|get|order|obtain|arrange|needs?|will (?:get|have|need)|schedule[d]?|request(?:ed)?|plan(?:ned)?|for|to rule out|r\/o|re-?image)\b/i;
  const ORDER_SVC = /\b(?:consult(?:ation)?s?|refer(?:ral|red)? (?:to|for)|referral|re?quest(?:ed)?|involve|ask|call|to (?:see|assess|eval\w*)|needs?)\b/i;
  const NEG = /\b(?:no|not|nil|without|don'?t|do not|cancel(?:led)?|declined|unnecessary|no need)\b(?:\s+\w+){0,3}\s*$/i;
  const COND = /\b(?:if|unless|when|while|once|until)\b/i;

  function fragments(text) {
    const out = [];
    String(text || "").split(/\n/).forEach((line) => {
      const l = line.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").replace(/^\s*(?:S|O|A|P)\s*:\s*/, "").trim();
      if (!l || /^#/.test(l) && l.length < 60 && !/[:,]/.test(l.replace(/^#[^:]*:?/, ""))) return;
      l.split(/(?<=[.!?])\s+|;\s*|\s+\|\s+/).forEach((f) => { f = f.replace(/^#\s*[^:]{2,60}:\s*/, "").trim(); if (f.length >= 4) out.push(f); });
    });
    return out;
  }
  const negated = (f, idx) => NEG.test(f.slice(Math.max(0, idx - 40), idx));

  /* ---------- extract plan items ---------- */
  PG.extract = function (text) {
    const items = [], seen = new Set();
    const add = (it) => { const k = it.kind + "|" + it.key; if (seen.has(k)) return; seen.add(k); items.push(it); };
    fragments(text).forEach((f) => {
      /* medications: start / hold */
      let m = START.exec(f);
      if (m && !negated(f, m.index)) {
        const rest = f.slice(m.index + m[0].length), toks = rest.split(/[^A-Za-z0-9/.+-]+/).filter(Boolean).slice(0, 7);
        for (let i = 0; i < toks.length; i++) { const d = drugWord(toks[i]); if (d && !(i + 1 < toks.length && /^(?:if|when|unless)$/i.test(toks[i + 1]) && false)) { add({ kind: "start", key: "g" + d.g, groups: [d.g], label: d.w, line: f }); break; } }
      }
      m = HOLD.exec(f);
      if (m && !negated(f, m.index)) {
        const rest = f.slice(m.index + m[0].length), cut = rest.search(/\b(?:then|and start|start)\b|[.;]/i), seg = cut > 0 ? rest.slice(0, cut) : rest;
        const toks = seg.split(/[^A-Za-z0-9/.+-]+/).filter(Boolean).slice(0, 10);
        toks.forEach((t, i) => { const d = drugWord(t); if (!d) return; const after = toks.slice(i + 1, i + 4).join(" "); if (/^(?:if|unless|when|while|until)\b/i.test(after) || COND.test(toks.slice(i + 1, i + 3).join(" "))) return; add({ kind: "hold", key: "g" + d.g, groups: [d.g], label: d.w, line: f }); });
      }
      /* devices: remove / d/c */
      DEVICES.forEach((dv) => { const dm = dv.say.exec(f); if (!dm) return; const around = f.slice(Math.max(0, dm.index - 25), dm.index + dm[0].length + 20); const rm = REMOVE.exec(around);
        if (rm && !negated(f, dm.index) && !/\b(?:continue|cont|keep|monitor on)\b/i.test(around) && !COND.test(f.slice(dm.index + dm[0].length, dm.index + dm[0].length + 12))) add({ kind: "device", key: dv.key, deviceKey: dv.key, label: dv.name, line: f }); });
      /* labs */
      if (ORDER_LAB.test(f)) LABS.forEach((L) => { const lm = L.say.exec(f); if (lm && !negated(f, lm.index)) add({ kind: "lab", key: L.name, label: L.name, have: L.have, line: f }); });
      /* imaging */
      if (ORDER_IMG.test(f)) IMAGING.forEach((L) => { const lm = L.say.exec(f); if (lm && !negated(f, lm.index) && !/\b(?:showed|shows|revealed|demonstrat\w+|negative|unremarkable|report(?:ed)?)\b/i.test(f.slice(lm.index, lm.index + 60))) add({ kind: "imaging", key: L.name, label: L.name, have: L.have, line: f }); });
      /* consults */
      if (ORDER_SVC.test(f)) SERVICES.forEach((L) => { const lm = L.say.exec(f); if (!lm || negated(f, lm.index)) return; if (L.name === "PT" && /\bPT clearance|PT\/INR|\bPT\s+\d/i.test(f)) return;
        const w = f.slice(Math.max(0, lm.index - 40), lm.index + lm[0].length + 40); if (!/(?:consult|refer|request|involve|ask|call|to (?:see|assess|eval)|needs?)/i.test(w)) return; add({ kind: "consult", key: L.name, label: L.name, have: L.have, line: f }); });
    });
    return items;
  };

  /* ---------- sources ---------- */
  PG.planText = function (p) {
    p = p || {}; const a = p.admission || {}, parts = [];
    const draft = p.noteDraft && p.noteDraft.text; if (draft && draft.trim()) parts.push(draft);
    const notes = (p.notes || []).filter((n) => n && (n.text || "").trim()).slice().sort((x, y) => String(x.date || "").localeCompare(String(y.date || "")));
    if (notes.length) parts.push(notes[notes.length - 1].text);
    (a.problems || []).filter((x) => x && x.text && x.status !== "Resolved").forEach((x) => { parts.push("# " + x.text + ": " + (x.plan || "")); });
    return parts.join("\n");
  };
  PG.chartFrom = function (fd, p) {
    fd = fd || {}; p = p || {}; const a = p.admission || {};
    const known = fd.source === "cerner";
    const fhirMeds = (fd.meds || []).map(medNames).filter(Boolean);
    const nb = (a.meds || []).filter((m) => m && m.name && !/stop|discontinu|hold|held/i.test((m.dc || "") + " " + (m.group || ""))).map((m) => m.name);
    const orders = (fd.orders || []).filter((o) => o && !/^(?:revoked|completed|entered-in-error|cancelled|unknown)$/i.test(o.status || "active")).map((o) => ({ text: String(o.text || ""), status: o.status || "active", category: o.category || "" }));
    return { known, medsKnown: known && fhirMeds.length > 0, ordersKnown: known && Array.isArray(fd.orders), fhirMeds, notebookMeds: nb, orders, tether: p.tether || {} };
  };

  /* ---------- compare ---------- */
  const HIGH_RISK = ["heparin", "enoxaparin", "dalteparin", "warfarin", "apixaban", "rivaroxaban", "dabigatran", "insulin", "hydromorphone", "morphine", "fentanyl", "oxycodone",
    "amiodarone", "norepinephrine", "vasopressin", "ceftriaxone", "piperacillin", "meropenem", "vancomycin", "cefazolin", "azithromycin", "ciprofloxacin", "levofloxacin", "lorazepam", "diazepam", "haloperidol", "prednisone", "dexamethasone", "methylprednisolone", "furosemide", "potassium chloride"];
  const HR_GROUPS = uniq(HIGH_RISK.map((n) => ALIAS[n]));
  const medWord = (name, g) => String(name).toLowerCase().split(/[^a-z-]+/).find((t) => medGroups(t).indexOf(g) >= 0) || String(name);
  const gid = (type, key) => type + "|" + String(key).toLowerCase();
  const hasGroup = (names, g) => names.some((n) => medGroups(n).indexOf(g) >= 0);

  PG.compare = function (items, chart, planText) {
    const gaps = [], matched = [], notes = [];
    chart = chart || {}; const all = (chart.fhirMeds || []).concat(chart.notebookMeds || []);
    if (!chart.ordersKnown) notes.push("Chart orders (labs, imaging, consults) are not available here, so only medication, line and Tether checks ran.");
    (items || []).forEach((it) => {
      if (it.kind === "start") {
        if (hasGroup(all, it.groups[0])) { matched.push({ item: it, what: "active in the chart" }); return; }
        if (chart.medsKnown || chart.ordersKnown) gaps.push({ id: gid("not-ordered", "med:" + it.key), type: "not-ordered", sev: "amber", item: it.label, groups: it.groups, med: it.label, plan: clip(it.line, 140), found: "no active order or medication found for " + it.label, action: "Place the order, or change the plan if you decided against it." });
      } else if (it.kind === "hold") {
        const hit = all.find((n) => medGroups(n).indexOf(it.groups[0]) >= 0);
        if (hit) gaps.push({ id: gid("hold-active", it.key), type: "hold-active", sev: "amber", item: it.label, groups: it.groups, med: it.label, plan: clip(it.line, 140), found: "still active: " + clip(hit, 70), action: "Hold / discontinue the order, or reword the plan." });
        else matched.push({ item: it, what: "not active" });
      } else if (it.kind === "device") {
        const t = (chart.tether || {})[it.deviceKey];
        if (t && t.on && !t.stoppedAt) gaps.push({ id: gid("device", it.key), type: "device", sev: "amber", item: it.label, plan: clip(it.line, 140), found: "Tether bar still shows " + it.label + " on", action: "Remove / stop it and turn it off in the Tether bar, or reword the plan." });
        else if (t) matched.push({ item: it, what: "off in the Tether bar" });
      } else if (chart.ordersKnown) {
        const hit = (chart.orders || []).find((o) => it.have.test(o.text));
        if (hit) matched.push({ item: it, what: "ordered: " + clip(hit.text, 60) });
        else gaps.push({ id: gid("not-ordered", it.kind + ":" + it.key), type: "not-ordered", sev: "amber", item: it.label, plan: clip(it.line, 140), found: "no pending " + (it.kind === "consult" ? "consult / referral" : it.kind === "imaging" ? "imaging order" : "lab order") + " for " + it.label, action: "Order it, or change the plan." });
      }
    });
    /* high-risk active meds the plan never mentions */
    const pt = String(planText || ""); const planGroups = medGroups(pt.replace(/[^A-Za-z -]+/g, " "));
    if (chart.medsKnown && pt.trim().length > 20) {
      const seen = new Set();
      (chart.fhirMeds || []).forEach((n) => medGroups(n).forEach((g) => { if (HR_GROUPS.indexOf(g) < 0 || planGroups.indexOf(g) >= 0 || seen.has(g)) return; seen.add(g);
        gaps.push({ id: gid("unplanned", "g" + g), type: "unplanned", sev: "info", item: clip(n, 50), groups: [g], med: medWord(n, g), plan: "", found: "active in the chart but not mentioned in today's note, last note or Problems", action: "Add a plan line (dose, duration, stop date) or stop it if no longer needed." }); }));
    }
    return { gaps, matched, notes };
  };

  /* full scan: visible gaps exclude today's dismissals (p.planGap.dismissed[id] = 'YYYY-MM-DD') */
  PG.scan = function (p, fd, today) {
    const chart = PG.chartFrom(fd, p), text = PG.planText(p);
    if (!text.trim()) return { gaps: [], all: [], matched: [], notes: ["Nothing to check yet: write today's plan or add Problem plans first."], empty: true, chart };
    const r = PG.compare(PG.extract(text), chart, text), d = ((p && p.planGap) || {}).dismissed || {};
    const h = handledSplit(p, chart, r.gaps, today);
    return { gaps: h.gaps.filter((g) => d[g.id] !== today), all: h.gaps, matched: r.matched, notes: r.notes, reminders: h.reminders, empty: false, chart };
  };
  /* Meds you held / stopped / removed / increased with the buttons (p.planGap.handled, js/med-actions.js) clear their gap. A hold / stop / remove only
     counts while the notebook has no active entry for the drug; an increase only clears "not mentioned" for that day. A button cannot change a Cerner
     order, so each handled drug still active in the chart comes back as a reminder. */
  function handledSplit(p, chart, gaps, today) {
    const h = ((p && p.planGap) || {}).handled || {}, reminders = [];
    const covers = (g) => (g.groups || []).map(String).map((k) => h[k]).find(Boolean);
    const out = gaps.filter((g) => {
      const x = covers(g); if (!x || (g.type !== "hold-active" && g.type !== "unplanned")) return true;
      if (x.action === "increase") return !(g.type === "unplanned" && x.date === today);
      return g.groups.some((k) => hasGroup(chart.notebookMeds, k));
    });
    Object.keys(h).forEach((k) => { const x = h[k]; if (!x || !(chart.fhirMeds || []).some((n) => medGroups(n).map(String).indexOf(k) >= 0)) return;
      if (x.action === "increase" ? x.date !== today : (chart.notebookMeds || []).some((n) => medGroups(n).map(String).indexOf(k) >= 0)) return;
      if (!reminders.some((y) => y.name === x.name)) reminders.push({ name: x.name, action: x.action, date: x.date }); });
    return { gaps: out, reminders };
  }
  PG.dismiss = function (p, id, today) { p.planGap = p.planGap || {}; p.planGap.dismissed = p.planGap.dismissed || {}; p.planGap.dismissed[id] = today || ""; };
  PG.reset = function (p) { if (p && p.planGap) p.planGap.dismissed = {}; };
  PG.todoText = (g) => ({ "not-ordered": "Plan check: order " + g.item, "hold-active": "Plan check: hold / stop " + g.item, device: "Plan check: remove " + g.item, unplanned: "Plan check: add a plan for " + g.item })[g.type] || "Plan check: " + g.item;
  PG.addTodo = function (p, g, today) { p.tasks = p.tasks || []; const text = PG.todoText(g); if (p.tasks.some((t) => t && t.text === text && !t.done)) return { text, dup: true };
    p.tasks.push({ cat: "Other", text, due: today || "", done: false, src: "plangap" }); return { text, dup: false }; };
  PG.text = function (res) { const L = ["Plan vs chart check:"]; (res.gaps || []).forEach((g) => L.push("- " + g.item + (g.plan ? " (plan: " + g.plan + ")" : "") + ": " + g.found)); if (L.length === 1) L.push("- No gaps found."); return L.join("\n"); };

  PG._internal = { medGroups, drugWord, fragments };
  root.PG = PG; if (typeof module !== "undefined" && module.exports) module.exports = PG;
})(typeof window !== "undefined" ? window : globalThis);
