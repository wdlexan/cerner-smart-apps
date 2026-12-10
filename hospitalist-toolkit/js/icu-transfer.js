/* ICU-to-Ward Transfer Reconciliation. Classic script: window.ICUT + module.exports. No DOM work here (the UI is in tools/round/index.html, block "ICU Transfer Reconciliation").
   detect(sources) -> {on, hits[]}: finds an ICU / HAU / CCU / step-down transfer in the admission, transfer, consult and daily note text. Negation-aware: "no ICU stay", "declined ICU", "ICU not required" never fire.
   evaluate(ctx)   -> categories [{id,title,prompt,items[{label,detail,tone,src}],state}] for the compound audit (stress-ulcer PPI/H2, ICU antipsychotics, shock steroids, lines/tubes, VTE / anticoagulation,
                      broad-spectrum antimicrobials, fluids / SSI / replacement protocols, held home meds, code status). Data priority: chart (FHIR MedicationRequest / MedicationStatement) first, then the notebook's
                      medication lists, then the pasted note text. Nothing is guessed: an empty category is "nothing found", an unknown value stays [__].
   Unverified decision support: check local protocols. */
(function (root) {
  "use strict";
  var rx = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  /* ---------- negation ---------- */
  // before the match, in the same sentence / line
  var NEG_BEFORE = /\b(?:no|not|never|denies|denied|without|negative for|neg for|nil|absent|ruled out|r\/o|declined|declines|refused|refuses|deferred|avoid(?:ed)?|didn'?t|did not|does not|doesn'?t|wasn'?t|was not|isn'?t|is not|unlikely|rather than|instead of|in lieu of|not a candidate for|not for)\b/i;
  // right after the match
  var NEG_AFTER = /^[\s,:;\-]*(?:was\s+|is\s+|were\s+)?(?:not\s+(?:required|needed|indicated|necessary|planned|used|placed|given)|declined|refused|deferred|unnecessary|n\/a|none|never|negative|not an option|not appropriate)\b/i;
  function sentenceBefore(t, idx) {
    var b = t.slice(Math.max(0, idx - 60), idx), cut = Math.max(b.lastIndexOf("."), b.lastIndexOf(";"), b.lastIndexOf("\n"), b.lastIndexOf("•"));
    return b.slice(cut + 1);
  }
  function negated(t, idx, len, extraAfter) {
    if (NEG_BEFORE.test(sentenceBefore(t, idx))) return true;
    var a = t.slice(idx + len, idx + len + 60).split(/[.;\n]/)[0];
    return NEG_AFTER.test(a) || !!(extraAfter && extraAfter.test(a));
  }
  /* first non-negated match of regex `re` (must be global) in text, or null */
  function find(text, re, extraAfter) {
    var t = String(text || ""), m; re.lastIndex = 0;
    while ((m = re.exec(t))) { if (!negated(t, m.index, m[0].length, extraAfter)) return { text: m[0].trim(), index: m.index }; if (m.index === re.lastIndex) re.lastIndex++; }
    return null;
  }

  /* ---------- 1. detection ---------- */
  var UNIT = "(?:ICU|CICU|MICU|SICU|NICU|CCU|CVICU|HAU|HDU|high[- ]acuity unit|high[- ]dependency(?: unit)?|intensive care(?: unit)?|critical care(?: unit)?|step[- ]?down(?: unit)?|intermediate care)";
  var DET = [
    { label: "Transferred from ICU / step-down", re: new RegExp("\\b(?:transfer(?:red|ring)?|transfers|down-?graded|downgraded|stepped[- ]down|moved|came|admitted|received|accepted|repatriated)\\b[^.;\\n]{0,40}?\\bfrom\\s+(?:the\\s+)?(?:[A-Za-z]+\\s+)?" + UNIT + "\\b", "gi") },
    { label: "ICU transfer", re: /\b(?:ICU|CICU|MICU|SICU|CCU|HAU|HDU)\s*(?:to\s+(?:ward|floor|medicine)\s+)?transfer(?:red)?\b/gi },
    { label: "Transfer out of ICU", re: new RegExp("\\b(?:transfer(?:red)?|move[ds]?|discharged|downgraded)\\s+out\\s+of\\s+(?:the\\s+)?" + UNIT + "\\b", "gi") },
    { label: "Post-ICU", re: /\b(?:post|s\/p|status post|following|after)[- ]?(?:ICU|CICU|MICU|SICU|CCU|HAU|HDU)\s*(?:stay|admission|course|care)?\b/gi },
    { label: "ICU stay / course", re: /\b(?:ICU|CICU|MICU|SICU|CCU|HAU|HDU)\s+(?:stay|course|admission|admit)\b/gi },
    { label: "Step-down", re: /\b(?:step[- ]?down|stepdown)(?:\s+unit)?\b/gi },
    { label: "HAU", re: /\bHAU\b/g },
    { label: "Extubated", re: /\b(?:extubated|extubation|self-extubated|weaned off (?:the )?(?:vent(?:ilator)?|ventilation))\b/gi },
    { label: "Off pressors", re: /\b(?:off|weaned off|weaned from|discontinued|stopped|no longer on|came off)\s+(?:the\s+)?(?:pressors?|vasopressors?|inotropes?|levophed|norepinephrine|norepi|vasopressin|phenylephrine|epinephrine drip)\b/gi }
  ];
  /* sources: array of strings or {text,src}. Returns {on, hits:[{label,text,src}]} */
  function detect(sources) {
    var hits = [], seen = {};
    (sources || []).forEach(function (s) {
      var txt = typeof s === "string" ? s : (s && s.text) || "", src = typeof s === "string" ? "" : (s && s.src) || "";
      if (!txt) return;
      DET.forEach(function (d) {
        var re = new RegExp(d.re.source, d.re.flags), m, t = String(txt);
        while ((m = re.exec(t))) {
          if (!negated(t, m.index, m[0].length) && !seen[d.label]) { seen[d.label] = 1; hits.push({ label: d.label, text: m[0].replace(/\s+/g, " ").trim(), src: src }); }
          if (m.index === re.lastIndex) re.lastIndex++;
        }
      });
    });
    return { on: hits.length > 0, hits: hits };
  }

  /* ---------- 2. audit categories ---------- */
  var SUP_DRUGS = ["pantoprazole", "omeprazole", "esomeprazole", "rabeprazole", "lansoprazole", "famotidine", "ranitidine", "pantoloc", "losec", "nexium", "pariet", "prevacid", "pepcid"];
  var SUP_INDICATION = /\b(?:GI bleed(?:ing)?|GIB|UGIB|upper GI bleed|melena|hematemesis|esophagitis|oesophagitis|erosive|Barrett'?s?|peptic ulcer(?: disease)?|PUD|gastric ulcer|duodenal ulcer|H\.? ?pylori|GERD|reflux|dyspepsia|chronic NSAIDs?|long[- ]term NSAIDs?|NSAID use|DAPT|dual antiplatelet|steroids? and (?:NSAID|anticoag))\b/gi;
  var ANTIPSY = ["quetiapine", "haloperidol", "olanzapine", "risperidone", "seroquel", "haldol", "zyprexa", "risperdal"];
  var STEROIDS = ["hydrocortisone", "fludrocortisone", "solu-cortef", "florinef"];
  var LINES = [
    { label: "Central line", re: /\b(?:central (?:venous )?(?:line|catheter|access)|CVC|CVL|triple[- ]lumen|quad[- ]lumen|Cordis|introducer)\b/gi },
    { label: "IJ line", re: /\b(?:IJ|internal jugular)(?:\s+(?:line|central line|CVC|catheter|CVL))?\b/g },
    { label: "Subclavian line", re: /\bsubclavian(?:\s+(?:line|CVC|catheter|CVL))?\b/gi },
    { label: "Femoral line", re: /\bfemoral\s+(?:line|CVC|catheter|CVL|central line|venous line|a-?line|arterial line)\b/gi },
    { label: "Arterial line", re: /\b(?:arterial line|art line|a-?line)\b/gi },
    { label: "Foley", re: /\b(?:Foley|indwelling (?:urinary )?catheter|IDC)\b/gi },
    { label: "Urinary catheter", re: /\b(?:urinary catheter|urethral catheter|bladder catheter)\b/gi },
    { label: "NG tube", re: /\b(?:NG tube|NGT|nasogastric(?: tube)?|NG-tube|Dobhoff|Dobbhoff|OG tube|OGT|orogastric)\b/gi }
  ];
  var LINE_REMOVED = /^[\s,:;\-()]*(?:was\s+|has been\s+|been\s+)?(?:removed|out|d\/c'?d|dc'?d|discontinued|pulled|taken out|not in place|no longer|resolved|dc\b)/i;
  var LINE_REMOVED_BEFORE = /\b(?:removed|remove[sd]?|pulled|discontinued|d\/c'?d|dc'?d|taken out|former|prior|previous|history of|hx of|s\/p removal of)\b/i;
  var HEPARIN = /\b(?:heparin|enoxaparin|lovenox|dalteparin|fragmin|tinzaparin|innohep|nadroparin|fondaparinux)\b/i;
  var ANTICOAG_HOME = /\b(?:apixaban|eliquis|rivaroxaban|xarelto|dabigatran|pradaxa|edoxaban|lixiana|warfarin|coumadin|clopidogrel|plavix|ticagrelor|brilinta|prasugrel|aspirin|ASA|acetylsalicylic acid)\b/i;
  var ABX = ["meropenem", "vancomycin", "piperacillin-tazobactam", "piperacillin/tazobactam", "pip-tazo", "pip/tazo", "piptazo", "tazocin", "zosyn", "cefepime", "linezolid", "merrem", "vanco"];
  var FLUIDS = [
    { label: "Maintenance IV fluids", re: /\b(?:maintenance (?:IV )?fluids?|mIVF|maint(?:enance)? IVF|NS (?:at|@)\s*\d+|normal saline (?:at|@)\s*\d+|ringer'?s? lactate (?:at|@)\s*\d+|RL (?:at|@)\s*\d+|D5(?:NS|W|1\/2NS|\s*1\/2\s*NS)[^.\n]{0,20}\d+\s*(?:mL|ml)\/h|plasmalyte|sodium chloride 0\.9\s*%[^.\n]{0,25}(?:mL|ml)\/h|IV fluids? (?:at|@|running))\b/gi },
    { label: "Sliding scale insulin", re: /\b(?:sliding[- ]scale(?: insulin)?|SSI|correction (?:scale|insulin)|insulin (?:infusion|drip)|insulin sliding)\b/gi },
    { label: "KCl replacement protocol", re: /\b(?:KCl|potassium chloride)(?:\s+(?:replacement|protocol|IV|per protocol|sliding))\b|\b(?:potassium|K) replacement protocol\b/gi },
    { label: "MgSO4 replacement protocol", re: /\b(?:MgSO4|magnesium sulfate|magnesium sulphate)(?:\s+(?:replacement|protocol|IV|per protocol|sliding))\b|\b(?:magnesium|Mg) replacement protocol\b/gi }
  ];
  var HELD = [
    { cls: "ACE inhibitor", re: /\b(?:ramipril|lisinopril|perindopril|enalapril|captopril|quinapril|fosinopril|trandolapril|benazepril|altace|zestril|coversyl|vasotec|accupril|ACE[- ]?i(?:nhibitors?)?)\b/i },
    { cls: "ARB", re: /\b(?:valsartan|losartan|candesartan|irbesartan|telmisartan|olmesartan|azilsartan|sacubitril|entresto|diovan|cozaar|atacand|avapro|micardis|ARBs?)\b/i },
    { cls: "Beta-blocker", re: /\b(?:metoprolol|bisoprolol|atenolol|carvedilol|propranolol|nadolol|labetalol|nebivolol|sotalol|lopressor|toprol|coreg|bisoprolol|beta[- ]?blockers?)\b/i },
    { cls: "SGLT2 inhibitor", re: /\b(?:empagliflozin|dapagliflozin|canagliflozin|ertugliflozin|jardiance|forxiga|farxiga|invokana|SGLT-?2(?: inhibitors?)?)\b/i },
    { cls: "Statin", re: /\b(?:atorvastatin|rosuvastatin|simvastatin|pravastatin|lovastatin|fluvastatin|pitavastatin|lipitor|crestor|zocor|statins?)\b/i },
    { cls: "Levothyroxine", re: /\b(?:levothyroxine|synthroid|eltroxin|euthyrox|L-thyroxine)\b/i },
    { cls: "Home antihypertensive", re: /\b(?:amlodipine|nifedipine|felodipine|diltiazem|verapamil|hydrochlorothiazide|HCTZ|chlorthalidone|indapamide|spironolactone|hydralazine|clonidine|doxazosin|terazosin|prazosin|isosorbide|norvasc|antihypertensives?)\b/i }
  ];

  var CATS = [
    { id: "sup", title: "Stress ulcer prophylaxis (PPI / H2 blocker)", prompt: "Stop unless a true chronic indication is documented (GI bleed, severe esophagitis, chronic NSAID + risk factors)." },
    { id: "psy", title: "ICU delirium antipsychotics", prompt: "Taper / stop if started solely for acute ICU agitation or delirium; do not continue on discharge by default." },
    { id: "ster", title: "Shock steroids (hydrocortisone / fludrocortisone)", prompt: "Patient is off vasopressors: verify the course is complete or write the taper and stop date." },
    { id: "line", title: "Lines, tubes and drains", prompt: "ICU monitoring is complete: remove each device, or document the indication and a review date." },
    { id: "vte", title: "VTE prophylaxis and anticoagulation", prompt: "Confirm renal-appropriate ward dosing and whether home DOAC / warfarin / antiplatelet needs to restart." },
    { id: "abx", title: "Broad-spectrum empiric antimicrobials", prompt: "De-escalate to culture and sensitivity results, or set an explicit stop date." },
    { id: "fluid", title: "ICU fluids, electrolytes and sliding-scale insulin", prompt: "Move to oral intake, basal-bolus insulin and PRN electrolyte orders; stop standing ICU protocols." },
    { id: "held", title: "Held home medications", prompt: "Re-introduce if hemodynamically stable and renal function has recovered; otherwise document the reason held." },
    { id: "code", title: "Code status and goals of care", prompt: "Confirm any temporary ICU code-status order still matches the patient's baseline wishes on the ward." }
  ];

  /* ---------- helpers on ctx ---------- */
  function nameRe(list) { return new RegExp("(?<![A-Za-z0-9])(?:" + list.map(function (n) { return n.split(/\s+/).map(rx).join("\\s+"); }).join("|") + ")(?![A-Za-z0-9])", "i"); }
  function lineHas(l, re) { return re.test(String(l || "")); }
  /* ctx: {text, inpt:[strings], home:[strings], lines:[strings], tether:{foley,ivf}, pmhx, code, codeConfirmed, fhirInpt:[strings], fhirHome:[strings], inptKnown:bool, homeKnown:bool} */
  function medsFrom(ctx) { return (ctx.fhirInpt || []).map(function (l) { return { l: l, src: "chart" }; }).concat((ctx.inpt || []).map(function (l) { return { l: l, src: "notebook" }; })); }
  function homeFrom(ctx) { return (ctx.fhirHome || []).map(function (l) { return { l: l, src: "chart" }; }).concat((ctx.home || []).map(function (l) { return { l: l, src: "home list" }; })); }
  var STOPPED = /\b(?:stopped|discontinued|d\/c'?d|dc'?d|held|on hold|completed|finished|weaned|tapered off|off)\b/i;
  function activeMeds(ctx, re) {
    var out = [], seen = {};
    medsFrom(ctx).forEach(function (m) {
      if (!re.test(m.l) || STOPPED.test(m.l)) return; var k = m.l.toLowerCase().replace(/\s+/g, " ").trim(); if (seen[k]) return; seen[k] = 1; out.push({ label: m.l.trim(), src: m.src });
    });
    return out;
  }
  /* mentions in free text (orders in the note) when no med list holds them; negation- and stopped-aware */
  function textMentions(ctx, re) {
    var t = String(ctx.text || ""), g = new RegExp(re.source, "gi"), m, out = [];
    while ((m = g.exec(t))) {
      var start = Math.max(t.lastIndexOf("\n", m.index) + 1, 0), end = t.indexOf("\n", m.index); end = end < 0 ? t.length : end; var line = t.slice(start, end).trim();
      if (negated(t, m.index, m[0].length, STOPPED) || STOPPED.test(t.slice(m.index, m.index + m[0].length + 40).split(/[.;\n]/)[0])) continue;
      out.push({ label: line.length > 140 ? line.slice(0, 137) + "..." : line, src: "note" });
      if (out.length >= 3) break;
    }
    return out;
  }
  function uniq(items) { var s = {}, o = []; items.forEach(function (i) { var k = i.label.toLowerCase(); if (!s[k]) { s[k] = 1; o.push(i); } }); return o; }
  function medMatches(ctx, list) { var re = nameRe(list); var a = activeMeds(ctx, re); return uniq(a.length ? a : textMentions(ctx, re)).map(function (i) { return { label: i.label, src: i.src, tone: "act" }; }); }
  function homeHas(ctx, re) { return homeFrom(ctx).some(function (m) { return re.test(m.l); }); }

  function evaluate(ctx) {
    ctx = ctx || {};
    var R = {}; CATS.forEach(function (c) { R[c.id] = { id: c.id, title: c.title, prompt: c.prompt, items: [], note: "" }; });

    // 1. SUP
    var supRe = nameRe(SUP_DRUGS), sup = medMatches(ctx, SUP_DRUGS), ind = find((ctx.text || "") + "\n" + (ctx.pmhx || ""), SUP_INDICATION), homePPI = homeHas(ctx, supRe);
    sup.forEach(function (i) {
      if (homePPI || ind) { i.tone = "info"; i.detail = homePPI ? "Also on the home list: likely a chronic indication. Confirm it and continue." : "Possible chronic indication documented (" + ind.text + "). Confirm it and continue."; }
      else i.detail = "No chronic indication found in the note: likely ICU stress-ulcer prophylaxis. Consider stopping.";
      R.sup.items.push(i);
    });

    // 2. antipsychotics
    medMatches(ctx, ANTIPSY).forEach(function (i) {
      var homeAp = homeHas(ctx, nameRe(ANTIPSY));
      i.detail = homeAp ? "Also on the home list: chronic use. Review dose only." : "Not on the home list: if started for ICU delirium / agitation, taper and stop; check QTc.";
      if (homeAp) i.tone = "info"; R.psy.items.push(i);
    });

    // 3. steroids
    medMatches(ctx, STEROIDS).forEach(function (i) {
      var homeSt = homeHas(ctx, nameRe(STEROIDS));
      i.detail = homeSt ? "Home steroid replacement (adrenal insufficiency?): continue; do not stop." : "Off vasopressors: confirm shock course is complete, or write the taper and stop date.";
      if (homeSt) i.tone = "info"; R.ster.items.push(i);
    });

    // 4. lines (patient lines list, tether flags, then note text)
    var seenL = {};
    function addLine(lbl, src, detail, key) { var k = String(key || lbl).toLowerCase(); if (/^(?:central line|ij line|subclavian line)$/.test(k)) k = "central"; if (seenL[k]) return; seenL[k] = 1; R.line.items.push({ label: lbl, src: src, tone: "act", detail: detail || "Remove now that ICU monitoring is complete, or document the indication." }); }
    (ctx.lines || []).forEach(function (l) {
      var s = String(l || ""); if (!s.trim() || LINE_REMOVED_BEFORE.test(s) || LINE_REMOVED.test(s.replace(/^[^:]*:/, ""))) return;
      LINES.forEach(function (d) { var m = find(s, new RegExp(d.re.source, d.re.flags)); if (m) addLine(d.label + ": " + s.trim(), "lines list", null, d.label); });
    });
    if (ctx.tether && ctx.tether.foley) addLine("Foley: marked on in Lines & Orders", "lines list", "Remove if no retention / strict I&O need (CAUTI risk).", "Foley");
    LINES.forEach(function (d) {
      var t = String(ctx.text || ""), re = new RegExp(d.re.source, d.re.flags), m;
      while ((m = re.exec(t))) {
        var before = sentenceBefore(t, m.index);
        if (!negated(t, m.index, m[0].length, LINE_REMOVED) && !LINE_REMOVED_BEFORE.test(before)) {
          addLine(d.label + " (in note: " + m[0].trim() + ")", "note", null, d.label); break;
        }
        if (m.index === re.lastIndex) re.lastIndex++;
      }
    });
    // 5. VTE / anticoagulation
    var hep = medMatches(ctx, ["heparin", "enoxaparin", "lovenox", "dalteparin", "fragmin", "tinzaparin", "fondaparinux"]);
    hep.forEach(function (i) {
      var infusion = /infusion|drip|bolus|units\/h|units\/hr|u\/h/i.test(i.label);
      i.detail = infusion ? "Therapeutic heparin infusion: confirm indication, aPTT / anti-Xa plan, and whether it converts to a DOAC / LMWH." : "Check renal-appropriate ward dosing (CrCl < 30: adjust enoxaparin / dalteparin) and weight; confirm the frequency fits ward routine.";
      R.vte.items.push(i);
    });
    var homeAC = homeFrom(ctx).filter(function (m) { return ANTICOAG_HOME.test(m.l); });
    homeAC.forEach(function (m) {
      var key = (m.l.match(ANTICOAG_HOME) || [""])[0], onNow = medsFrom(ctx).some(function (x) { return new RegExp(rx(key), "i").test(x.l) && !STOPPED.test(x.l); });
      if (!onNow) R.vte.items.push({ label: "Home: " + m.l.trim(), src: m.src, tone: "warn", detail: ctx.inptKnown ? "Not on active inpatient orders: decide resume vs hold (bleeding risk, procedures, renal function)." : "No inpatient order list loaded: check whether it was resumed." });
    });

    // 6. antimicrobials
    medMatches(ctx, ABX).forEach(function (i) { i.detail = "De-escalate to cultures / sensitivities, or set an explicit stop date today."; R.abx.items.push(i); });

    // 7. fluids / SSI / replacement protocols (note text; IV fluid list; tether)
    FLUIDS.forEach(function (d) {
      var hit = null, a = medsFrom(ctx).filter(function (m) { return new RegExp(d.re.source, "i").test(m.l) && !STOPPED.test(m.l); })[0];
      if (a) hit = { label: a.l.trim(), src: a.src }; else { var m = find(ctx.text || "", new RegExp(d.re.source, d.re.flags), STOPPED); if (m) hit = { label: d.label + ": " + m.text, src: "note" }; }
      if (hit) { hit.tone = "act"; hit.detail = d.label === "Sliding scale insulin" ? "Move to basal-bolus (or scheduled correction) once eating; stop insulin infusion / ICU protocol." : d.label === "Maintenance IV fluids" ? "Stop if eating and drinking, or reassess the volume plan today." : "Replace PRN by level on ward orders; stop the standing protocol."; R.fluid.items.push(hit); }
    });
    if (ctx.tether && ctx.tether.ivf && !R.fluid.items.some(function (i) { return /IV fluids/i.test(i.label); })) R.fluid.items.push({ label: "IV fluids (marked on in Lines & Orders)", src: "lines list", tone: "act", detail: "Stop if eating and drinking, or reassess the volume plan today." });

    // 8. held home meds: class on home list (or in note) with no active inpatient order of the same class
    HELD.forEach(function (h) {
      var homeM = homeFrom(ctx).filter(function (m) { return h.re.test(m.l); })[0], fromNote = false;
      if (!homeM && !ctx.homeKnown) { var tm = textMentions(ctx, new RegExp(h.re.source, "i")); if (tm.length) { homeM = { l: tm[0].label, src: "note" }; fromNote = true; } }
      if (!homeM) return;
      var onNow = medsFrom(ctx).some(function (m) { return h.re.test(m.l) && !STOPPED.test(m.l); });
      if (onNow) return;
      R.held.items.push({ label: h.cls + ": " + homeM.l.trim(), src: homeM.src, tone: "warn", detail: ctx.inptKnown ? "On the home list, no active inpatient order. Resume if SBP and renal function allow; else document why held." : "No inpatient order list loaded: check whether it was resumed." + (fromNote ? " (Found in note text only.)" : "") });
    });

    // 9. code status
    var code = String(ctx.code || "").trim(), cc = String(ctx.codeConfirmed || "").trim();
    R.code.items.push({ label: "Current code status: " + (code || "[__]"), src: code ? "Basics" : "", tone: code && cc ? "info" : "warn", detail: cc ? "Confirmed: " + cc : "Not confirmed on the ward yet: ask the patient / SDM and re-enter the order." });
    var gm = find(ctx.text || "", /\b(?:DNR|DNAR|no CPR|full code|MOST|goals of care|GOC|comfort (?:care|measures)|palliative)\b/gi);
    if (gm) R.code.items.push({ label: "Note mentions: " + gm.text, src: "note", tone: "info", detail: "Check it matches the current order." });

    var cats = CATS.map(function (c) { return R[c.id]; });
    var flagged = cats.reduce(function (n, c) { return n + c.items.filter(function (i) { return i.tone !== "info"; }).length; }, 0);
    return { categories: cats, flagged: flagged, matched: cats.filter(function (c) { return c.items.length; }).length };
  }

  /* plain bullets for today's note (no "Treat:", no parentheses) */
  function noteLines(res, done) {
    var out = [];
    (res.categories || []).forEach(function (c) {
      if (done && done[c.id]) return;
      c.items.forEach(function (i) { if (i.tone === "info" && c.id !== "code") return; out.push("- " + c.title.replace(/\s*\(.*?\)\s*/g, " ").trim() + ": " + String(i.label).replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+/g, " ").trim() + ", " + String(i.detail || c.prompt).split(/[.:]/)[0].trim().toLowerCase()); });
    });
    return out;
  }

  var api = { detect: detect, evaluate: evaluate, noteLines: noteLines, CATS: CATS, find: find, negated: negated, esc: esc };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ICUT = api;
})(typeof window !== "undefined" ? window : globalThis);
