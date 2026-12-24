/* Transition & Safety rules (window.TransitionSafety + module.exports for Node tests). Deterministic, no DOM, no network.
   Module 1: medRec(input)      -> med-rec and safety flags (red = high risk, amber = reconcile).
   Module 2: openResults(input) -> pending reports / open diagnostic orders / final reports with abnormal wording (negation-aware).
   packet(run, state)           -> plain-text discharge packet for copy and paste.
   QT classes come from tools/ddi/rules.js (passed in as input.ddi). Drug lists and keywords are curated, not exhaustive.
   UNVERIFIED decision support. */
(function (root) {
  "use strict";
  var sq = function (s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); };

  /* ---------------- drug dictionary: ingredient -> class ---------------- */
  var CLASSES = {
    anticoagulant: "apixaban|eliquis;rivaroxaban|xarelto;edoxaban|lixiana;dabigatran|pradaxa|pradax;warfarin|coumadin;heparin;enoxaparin|lovenox;dalteparin|fragmin;tinzaparin|innohep;fondaparinux|arixtra;argatroban;bivalirudin",
    antiplatelet: "aspirin|asa|acetylsalicylic acid;clopidogrel|plavix;ticagrelor|brilinta;prasugrel|effient;dipyridamole|aggrenox",
    "NSAID": "ibuprofen|advil|motrin;naproxen|aleve|naprosyn;diclofenac|voltaren;ketorolac|toradol;celecoxib|celebrex;meloxicam;indomethacin",
    "ACE / ARB / ARNI": "ramipril|altace;perindopril|coversyl;lisinopril;enalapril;captopril;fosinopril;trandolapril;quinapril;candesartan|atacand;valsartan|diovan;losartan|cozaar;irbesartan|avapro;telmisartan|micardis;olmesartan;sacubitril|entresto",
    "beta-blocker": "metoprolol|lopressor;bisoprolol|monocor;carvedilol|coreg;atenolol;propranolol;nadolol;labetalol;nebivolol;timolol",
    "calcium-channel blocker": "amlodipine|norvasc;nifedipine|adalat;felodipine;diltiazem|cardizem|tiazac;verapamil|isoptin",
    "loop diuretic": "furosemide|lasix;bumetanide|burinex;torsemide|torasemide;ethacrynic acid",
    "thiazide diuretic": "hydrochlorothiazide|hctz;chlorthalidone;indapamide|lozide;metolazone|zaroxolyn",
    "potassium-sparing diuretic": "spironolactone|aldactone;eplerenone;amiloride",
    statin: "atorvastatin|lipitor;rosuvastatin|crestor;simvastatin;pravastatin",
    "PPI": "pantoprazole|pantoloc|tecta;omeprazole|losec;esomeprazole|nexium;lansoprazole|prevacid;rabeprazole|pariet;dexlansoprazole|dexilant",
    "H2 blocker": "famotidine|pepcid;ranitidine",
    "SSRI / SNRI": "citalopram|celexa;escitalopram|cipralex;sertraline|zoloft;fluoxetine|prozac;paroxetine|paxil;fluvoxamine;venlafaxine|effexor;desvenlafaxine|pristiq;duloxetine|cymbalta",
    "antipsychotic": "quetiapine|seroquel;olanzapine|zyprexa;risperidone|risperdal;haloperidol|haldol;aripiprazole|abilify;loxapine;methotrimeprazine|nozinan;clozapine",
    "benzodiazepine / Z-drug": "lorazepam|ativan;clonazepam|rivotril;diazepam|valium;oxazepam;temazepam;alprazolam|xanax;midazolam;zopiclone|imovane;zolpidem",
    opioid: "hydromorphone|dilaudid;morphine|statex;oxycodone|oxycontin;fentanyl;methadone;tramadol;codeine;tapentadol",
    "sulfonylurea": "gliclazide|diamicron;glyburide;glimepiride",
    "SGLT2 inhibitor": "empagliflozin|jardiance;dapagliflozin|forxiga;canagliflozin|invokana",
    "DPP-4 inhibitor": "sitagliptin|januvia;linagliptin|trajenta;saxagliptin",
    "other": "metformin|glucophage;insulin;levothyroxine|synthroid;digoxin|toloxin;amiodarone;allopurinol;tamsulosin|flomax;finasteride;acetaminophen|tylenol|paracetamol;gabapentin|neurontin;pregabalin|lyrica;mirtazapine|remeron;trazodone;donepezil|aricept;levetiracetam|keppra;phenytoin;valproate|divalproex|valproic acid;prednisone;tiotropium|spiriva;salbutamol|ventolin;potassium chloride|k-dur|slow-k;magnesium;vitamin d|cholecalciferol;calcium carbonate"
  };
  var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "[\\s-]+"); };
  var DRUGS = [];
  Object.keys(CLASSES).forEach(function (cls) {
    CLASSES[cls].split(";").forEach(function (g) {
      var names = g.split("|");
      DRUGS.push({ name: names[0], cls: cls, re: new RegExp("(^|[^a-z])(" + names.map(esc).join("|") + ")(?![a-z])", "i") });
    });
  });
  var NONSYSTEMIC = /\b(?:ophth\w*|eye|otic|ear drops?|drops?\b.*\beye|topical|gel|cream|ointment|nasal|inhal\w*|mouthwash)\b/i;
  var FLUSH = /\bflush\b|line[- ]?lock|\block solution\b|heparin[^,]{0,30}\b(?:10|100)\s*units?\s*\/\s*mL/i;
  function ingredients(text) {
    var t = String(text || "");
    return DRUGS.filter(function (d) { return d.re.test(t); });
  }

  /* ---------------- dose and schedule ---------------- */
  var FREQ = [[/\b(?:q\s*4\s*h)\b/i, 6], [/\b(?:q\s*6\s*h)\b/i, 4], [/\b(?:q\s*8\s*h)\b/i, 3], [/\b(?:q\s*12\s*h)\b/i, 2], [/\b(?:q\s*24\s*h)\b/i, 1],
    [/\b(?:qid|four times (?:a )?da(?:y|ily))\b/i, 4], [/\b(?:tid|three times (?:a )?da(?:y|ily))\b/i, 3], [/\b(?:bid|twice (?:a )?da(?:y|ily)|q\s*am (?:and|&) (?:q\s*)?(?:hs|pm))\b/i, 2],
    [/\b(?:weekly|once a week|q\s*week)\b/i, 1 / 7], [/\b(?:every other day|q\s*2\s*days?|q48\s*h)\b/i, 0.5],
    [/\b(?:daily|once a day|od|qd|qday|q\s*am|qhs|q\s*hs|at bedtime|nightly|q\s*pm)\b/i, 1]];
  function perDay(s) { for (var i = 0; i < FREQ.length; i++) if (FREQ[i][0].test(s)) return FREQ[i][1]; return null; }
  function doseOf(s) {
    var m = /(\d+(?:[.,]\d+)?)(\s*-\s*\d+(?:\.\d+)?)?\s*(mg|mcg|g|units?)\b(?!\s*\/)/i.exec(String(s || ""));
    if (!m || m[2]) return null;                                    // range doses cannot be compared
    var v = parseFloat(m[1].replace(",", "")), u = m[3].toLowerCase().replace(/s$/, "");
    if (/,\d{3}/.test(m[1])) v = parseFloat(m[1].replace(/,/g, ""));
    if (u === "g") { v *= 1000; u = "mg"; } else if (u === "mcg") { v /= 1000; u = "mg"; }
    return { v: v, u: u };
  }
  /* med: {name, dose, route, freq, prn, held} -> parsed */
  function parseMed(m) {
    var line = sq([m.name, m.dose, m.route, m.freq].filter(Boolean).join(" "));
    var ing = ingredients(line), nonsys = NONSYSTEMIC.test(line);
    return { line: line, name: sq(m.name), ing: ing, keys: ing.length ? ing.map(function (d) { return d.name; }) : [sq(m.name).toLowerCase().split(/[\s,]+/)[0]],
      nonsys: nonsys, flush: FLUSH.test(line), prn: !!m.prn || /\bprn\b|as needed/i.test(line), held: m.held || "",
      dose: doseOf([m.dose, m.name].filter(Boolean).join(" ")), perDay: perDay([m.freq, m.dose, m.name].filter(Boolean).join(" ")) };
  }
  /* pasted home-med lines: drop negated / stopped / allergy lines */
  var NOT_TAKING = /\b(?:stopped|discontinued|no longer|not taking|d\/c(?:'d|ed)?|allerg\w*|intoleran\w*|previously on|former(?:ly)?)\b/i;
  function medsFromLines(text) {
    var out = [];
    String(text || "").split(/\n|;\s+(?=[A-Za-z])/).forEach(function (raw) {
      var l = sq(raw.replace(/^\s*(?:[-•*]|\d{1,2}[.)])\s*/, ""));
      if (!l || NOT_TAKING.test(l) || !ingredients(l).length) return;
      out.push({ name: l, held: /\bheld\b|\bon hold\b/i.test(l) ? "held" : "" });
    });
    return out;
  }

  /* ---------------- labs ---------------- */
  var LAB = { k: { loinc: ["2823-3", "6298-4", "75940-7", "32713-0"], re: /^(?:potassium|k\+?)(?![a-z])/i }, mg: { loinc: ["19123-9", "2601-3"], re: /^(?:magnesium|mg)(?![a-z])/i } };
  function latestLab(list, key) {
    var rule = LAB[key], best = null;
    (list || []).forEach(function (l) {
      var codes = l.codes || [], nm = sq(l.name);
      if (/urine|fluid|stool|24\s*h|rbc|clearance|excretion/i.test(nm)) return;
      if (!(codes.some(function (c) { return rule.loinc.indexOf(c) >= 0; }) || rule.re.test(nm))) return;
      var v = parseFloat(l.value); if (!isFinite(v)) return;
      if (key === "mg" && /mg\s*\/\s*dl/i.test(l.unit || "")) v = Math.round(v / 2.43 * 100) / 100;
      var t = Date.parse(l.date) || 0;
      if (!best || t > best.t) best = { v: v, t: t, date: l.date || "" };
    });
    return best;
  }
  function labTxt(x, label, now) {
    if (!x) return label + " not found";
    var old = x.t && now - x.t > 48 * 36e5 ? ", OLDER THAN 48 h" : "";
    return label + " " + x.v + (x.date ? " (" + String(x.date).slice(0, 10) + old + ")" : "");
  }

  /* ---------------- Module 1 ---------------- */
  var DUP_OK = /^(?:insulin|potassium chloride|magnesium|salbutamol)$/;          // several orders of these are routine
  var SINGLE_CLASS = ["anticoagulant", "ACE / ARB / ARNI", "beta-blocker", "PPI", "H2 blocker", "statin", "SSRI / SNRI", "NSAID", "sulfonylurea", "SGLT2 inhibitor", "DPP-4 inhibitor",
    "loop diuretic", "thiazide diuretic", "antipsychotic", "benzodiazepine / Z-drug", "opioid", "antiplatelet", "calcium-channel blocker"];
  var HIGH_DUP = ["anticoagulant", "ACE / ARB / ARNI", "NSAID"];
  function medRec(input) {
    input = input || {};
    var now = input.now || Date.now(), flags = [];
    var inpt = (input.inpatient || []).map(parseMed).filter(function (m) { return m.name && !m.flush; });
    var home = (input.home || []).map(parseMed).filter(function (m) { return m.name && !m.flush; });
    var sys = inpt.filter(function (m) { return !m.nonsys; });
    var k = latestLab(input.labs, "k"), mg = latestLab(input.labs, "mg"), lowK = !!k && k.v < 3.5, lowMg = !!mg && mg.v < 0.7;
    var lytes = labTxt(k, "K", now) + "; " + labTxt(mg, "Mg", now);
    function add(level, type, title, why, meds) {
      var id = type + "|" + meds.map(function (m) { return m.line.toLowerCase(); }).sort().join("+") + "|" + title.toLowerCase();
      if (!flags.some(function (f) { return f.id === id; })) flags.push({ id: id, level: level, type: type, title: title, why: why, meds: meds.map(function (m) { return m.line; }) });
    }
    /* same drug ordered twice */
    var byDrug = {};
    sys.forEach(function (m) { m.keys.forEach(function (key) { (byDrug[key] = byDrug[key] || []).push(m); }); });
    Object.keys(byDrug).forEach(function (key) {
      var list = byDrug[key]; if (list.length < 2 || DUP_OK.test(key)) return;
      var scheduled = list.filter(function (m) { return !m.prn; }).length;
      var anticoag = list.some(function (m) { return m.ing.some(function (d) { return d.name === key && d.cls === "anticoagulant"; }); });
      add(scheduled >= 2 || anticoag ? "red" : "amber", "duplicate", "Duplicate orders: " + key,
        list.length + " active orders contain " + key + " (" + scheduled + " scheduled, " + (list.length - scheduled) + " PRN). Check the combined daily dose and whether both are intended.", list);
    });
    /* two different drugs of one class */
    SINGLE_CLASS.forEach(function (cls) {
      var names = {}, list = [];
      sys.forEach(function (m) { m.ing.forEach(function (d) { if (d.cls !== cls) return; names[d.name] = 1; if (list.indexOf(m) < 0) list.push(m); }); });
      var n = Object.keys(names); if (n.length < 2) return;
      var level = HIGH_DUP.indexOf(cls) >= 0 ? "red" : "amber";
      var why = cls === "anticoagulant" ? "Two anticoagulants are active. Confirm whether this is intended bridging; otherwise stop one (bleeding risk)."
        : cls === "antiplatelet" ? "Two antiplatelets are active. Confirm a dual antiplatelet indication and stop date."
          : "Two different drugs of the same class are active. Confirm both are intended.";
      add(level, "class", "Overlapping " + cls + ": " + n.join(" + "), why, list);
    });
    var has = function (cls) { return sys.filter(function (m) { return m.ing.some(function (d) { return d.cls === cls; }); }); };
    var ac = has("anticoagulant"), ap = has("antiplatelet").concat(has("NSAID"));
    if (ac.length && ap.length) add("red", "bleed", "Anticoagulant with antiplatelet or NSAID", "Additive bleeding risk. Confirm the indication for both.", ac.concat(ap));
    /* QT and electrolytes */
    var qt = [], seenQt = {};
    if (input.ddi) sys.forEach(function (m) {
      var parts = m.ing.length ? m.ing.map(function (d) { return d.name; }) : [m.line];
      parts.concat(m.line).forEach(function (p) { var d = input.ddi.matchDrug(p); if (d && d.qt && !seenQt[d.name]) { seenQt[d.name] = 1; qt.push({ m: m, d: d }); } });
    });
    var wasting = has("loop diuretic").concat(has("thiazide diuretic"));
    var names = qt.map(function (x) { return x.d.name; }).join(" + "), qtMeds = qt.map(function (x) { return x.m; });
    var known = qt.some(function (x) { return x.d.qt === "known"; });
    if (qt.length >= 2) add(known || lowK || lowMg ? "red" : "amber", "qt", "Combined QT-prolonging drugs: " + names, (known ? "Includes a known torsades-risk drug. " : "Possible-risk drugs only. ") + lytes + ". Check the QTc and keep K at 4.0 or above and Mg at 0.8 or above.", qtMeds);
    else if (qt.length === 1 && (lowK || lowMg)) add("red", "qt", "QT drug with low electrolytes: " + names, lytes + ". Replace electrolytes and check the QTc.", qtMeds);
    if (wasting.length && (lowK || lowMg)) add("red", "lytes", "Electrolyte-wasting diuretic with low " + [lowK ? "K" : "", lowMg ? "Mg" : ""].filter(Boolean).join(" and "), lytes + ". Replace and recheck; review the diuretic.", wasting);
    if (qt.length && wasting.length && !(lowK || lowMg)) add("amber", "qt-diuretic", "QT drug with an electrolyte-wasting diuretic", lytes + ". Monitor K, Mg and QTc.", qtMeds.concat(wasting));
    if (!(k && mg) && (qt.length || wasting.length)) add("amber", "no-lytes", "K or Mg missing for a high-risk drug", lytes + ". Order the missing level.", qtMeds.concat(wasting));
    var dig = sys.filter(function (m) { return m.keys.indexOf("digoxin") >= 0; });
    if (dig.length && (lowK || lowMg)) add("red", "digoxin", "Digoxin with low K or Mg", lytes + ". Low levels increase digoxin toxicity.", dig);
    /* home vs inpatient */
    var compared = home.length > 0 && inpt.length > 0, seenHome = {};
    if (compared) home.forEach(function (h) {
      var key = h.keys.join("+"); if (seenHome[key]) return; seenHome[key] = 1;
      var hit = inpt.filter(function (m) { return m.keys.some(function (x) { return h.keys.indexOf(x) >= 0; }); });
      if (!hit.length) {
        var classes = h.ing.map(function (d) { return d.cls; }).filter(function (c) { return c !== "other"; });
        var sub = inpt.filter(function (m) { return m.ing.some(function (d) { return classes.indexOf(d.cls) >= 0; }); });
        add("amber", "unrestarted", (h.prn ? "Home PRN not ordered: " : "Home med not restarted: ") + h.keys.join(" + "),
          (sub.length ? "Possible substitute ordered: " + sub.map(function (m) { return m.line; }).join("; ") + ". Confirm the substitution and the discharge plan." : "No active inpatient order matches this home medication. Restart it, or record why it is held or stopped.") + (h.held ? " Recorded as " + h.held + "." : ""), [h]);
        return;
      }
      var same = hit.some(function (m) { return m.dose && h.dose && m.perDay && h.perDay && m.dose.u === h.dose.u && m.dose.v === h.dose.v && m.perDay === h.perDay; });
      if (same) return;
      var i = hit.filter(function (m) { return !m.prn; })[0] || hit[0];
      var full = h.dose && h.perDay && i.dose && i.perDay && h.dose.u === i.dose.u;
      var daily = function (m) { return Math.round(m.dose.v * m.perDay * 1000) / 1000 + " " + m.dose.u; };
      var title = !full ? "Dose or schedule to verify: " : daily(h) !== daily(i) ? "Daily dose changed: " : "Schedule changed: ";
      add("amber", "dose", title + h.keys.join(" + "), "Home: " + h.line + ". Inpatient: " + i.line + "." + (full ? " Daily total " + daily(h) + " to " + daily(i) + "." : " Could not compare automatically."), [h, i]);
    });
    var rank = { red: 0, amber: 1 };
    flags.sort(function (a, b) { return rank[a.level] - rank[b.level]; });
    var unknown = inpt.concat(home).filter(function (m) { return !m.ing.length; }).map(function (m) { return m.line; });
    var changes = { started: [], changed: [], stopped: [], notRestarted: [] };
    if (compared) {
      var homeKeys = home.reduce(function (a, h) { return a.concat(h.keys); }, []);
      inpt.forEach(function (m) { if (!m.keys.some(function (x) { return homeKeys.indexOf(x) >= 0; }) && changes.started.indexOf(m.line) < 0) changes.started.push(m.line); });
      flags.forEach(function (f) { if (f.type === "dose") changes.changed.push(f.title.replace(/:.*$/, "") + " - " + f.why.replace(/ Could not compare automatically\./, "")); });
      var seenC = {};
      home.forEach(function (h) {
        var key = h.keys.join("+"); if (seenC[key]) return; seenC[key] = 1;
        var on = inpt.some(function (m) { return m.keys.some(function (x) { return h.keys.indexOf(x) >= 0; }); });
        if (/stop|discontinu/i.test(h.held)) changes.stopped.push(h.line); else if (!on) changes.notRestarted.push(h.line + (h.held ? " (" + h.held + ")" : ""));
      });
    }
    return { changes: changes, flags: flags, counts: { inpatient: inpt.length, home: home.length }, compared: compared, unknown: unknown.filter(function (x, i) { return unknown.indexOf(x) === i; }), lytes: lytes };
  }

  /* ---------------- negation-aware text screen ---------------- */
  var TERMS = [
    ["growth / organism", /\b(?:heavy |moderate |light |scant )?growth\b|\bgrew\b|\bisolated\b|\bgram[- ](?:positive|negative) (?:cocci|bacilli|rods|organisms)\b/gi],
    ["positive result", /\b(?:positive for|detected|reactive)\b/gi],
    ["malignancy", /\b(?:malignan\w+|carcinoma|adenocarcinoma|neoplas\w+|metasta\w+|lymphoma)\b/gi],
    ["mass / nodule / lesion", /\b(?:mass(?:es)?|nodules?|lesions?|suspicious)\b/gi],
    ["clot", /\b(?:pulmonary embol\w+|embol\w+|thrombos[ie]s|thrombus|DVT)\b/gi],
    ["acute finding", /\b(?:fractures?|ha?emorrhage|abscess|pneumothorax|consolidation|effusion|perforation|obstruction|free air)\b/gi],
    ["follow-up advised", /\b(?:recommend\w*[^.]{0,40}(?:follow[- ]?up|repeat|further|CT|MRI|ultrasound)|follow[- ]?up (?:is )?(?:recommended|advised|suggested))\b/gi],
    ["critical / abnormal", /\b(?:critical(?:ly)?(?! care)|abnormal)\b/gi]];
  var PSEUDO = /\b(?:no (?:significant |interval )?change|not only|not (?:be )?(?:excluded|ruled out)|cannot (?:be )?(?:exclude[d]?|rule[d]? out)|can't (?:exclude|rule out))\b/gi;
  var BREAK = /\b(?:but|however|although|except|apart from|other than|aside from)\b|:/i;
  var NEG_BEFORE = /(?:\b(?:no|not|without|nil|neither|nor|negative for|free of|absence of|absent|ruled? out|r\/o|rule out|evaluate for|assess for|query)\b|\?)(?:[\s,\/-]+[\w'-]+){0,8}[\s,\/-]*$/i;
  var NEG_AFTER = /^[\s,]*(?:(?:is|are|was|were|has been|have been)\s+)?(?:not (?:seen|identified|detected|demonstrated|present|isolated)|ruled out|excluded|negative\b|absent|unlikely|resolved)/i;
  var HISTORY_LINE = /^\s*(?:clinical (?:history|information|indication)|indications?|history|reason for (?:exam|study|test)|question)\s*[:\-]/i;
  function screen(text) {
    var found = [], seen = {};
    String(text || "").split(/\r?\n/).filter(function (l) { return !HISTORY_LINE.test(l); }).join("\n")
      .split(/(?<=[.!?;])\s+|\n+/).forEach(function (sentence) {
        var s = sq(sentence); if (!s) return;
        var clean = s.replace(PSEUDO, function (m) { return "~".repeat(m.length); });
        TERMS.forEach(function (t) {
          var re = new RegExp(t[1].source, t[1].flags), m;
          while ((m = re.exec(clean))) {
            var before = clean.slice(0, m.index).split(BREAK).pop(), after = clean.slice(m.index + m[0].length).split(BREAK)[0];
            if (NEG_BEFORE.test(before) || NEG_AFTER.test(after)) continue;
            if (!seen[s]) { seen[s] = 1; found.push({ kind: t[0], sentence: s.slice(0, 240) }); }
            break;
          }
        });
      });
    return found;
  }

  /* ---------------- Module 2 ---------------- */
  var KIND = [["microbiology", /micro|culture|gram stain|\bPCR\b|serology|\bMRSA\b|c\.? ?diff|\bMB\b/i], ["pathology", /patholog|biopsy|cytolog|histolog|flow cytometry|\bSP\b|\bPAT\b/i],
    ["imaging", /radiolog|imaging|\bRAD\b|x-?ray|\bXR\b|\bCT\b|\bMRI?\b|ultrasound|\bUS\b|echo|doppler|nuclear|\bscan\b|angio|mammo|fluoro|LP29684/i],
    ["lab", /\blab|chemistry|h[ae]matology|coag|\bCBC\b|panel|level|blood|urin|serum|plasma|\bHM\b|\bCH\b|108252007/i],
    ["cardiac / other test", /\bECG\b|\bEKG\b|holter|endoscop|colonoscop|bronchoscop|spirometr|\bEEG\b|\bEMG\b/i]];
  function kindOf(name, category) {
    var s = sq(category) + " " + sq(name);
    if (/nursing|diet|nutrition|consult|referral|physio|occupational|social work|activity|code status/i.test(s)) return "";
    for (var i = 0; i < KIND.length; i++) if (KIND[i][1].test(s)) return KIND[i][0];
    return "";
  }
  var key = function (s) { return sq(s).toLowerCase().replace(/[^a-z0-9]+/g, ""); };
  var PENDING = { preliminary: 1, partial: 1, registered: 1 }, FINAL = { final: 1, amended: 1, corrected: 1, appended: 1 };
  /* reports: {id, status, name, category, date, text, basedOn[]}; orders: {id, status, name, category, date}; tracked: notebook Tests to review {test, ordered, status} */
  function openResults(input) {
    input = input || {};
    var items = [], reviewed = [], reports = input.reports || [], otherOrders = 0, seen = {};
    var push = function (it) { var k = it.source + "|" + key(it.name) + "|" + String(it.date).slice(0, 10); if (!seen[k]) { seen[k] = 1; items.push(it); } };
    reports.forEach(function (r) {
      var st = String(r.status || "").toLowerCase(), kind = kindOf(r.name, r.category) || "report", findings = screen(r.text);
      var base = { id: "dr|" + (r.id || key(r.name) + r.date) + "|" + st, source: "report", kind: kind, name: sq(r.name) || "Unnamed report", status: st, date: r.date || "", findings: findings };
      if (PENDING[st]) push(Object.assign(base, { group: "pending" }));
      else if (FINAL[st] && findings.length) push(Object.assign(base, { group: "flagged" }));
      else if (FINAL[st]) reviewed.push(base);
    });
    (input.orders || []).forEach(function (o) {
      var st = String(o.status || "").toLowerCase(); if (st !== "active" && st !== "on-hold" && st !== "draft") return;
      var kind = kindOf(o.name, o.category); if (!kind) { otherOrders++; return; }
      var t = Date.parse(o.date) || 0;
      var done = reports.some(function (r) {
        if (!FINAL[String(r.status || "").toLowerCase()]) return false;
        if (o.id && (r.basedOn || []).indexOf(o.id) >= 0) return true;
        return key(r.name) === key(o.name) && t > 0 && (Date.parse(r.date) || 0) >= t;
      });
      if (done || items.some(function (x) { return x.group === "pending" && key(x.name) === key(o.name); })) return;
      push({ id: "sr|" + (o.id || key(o.name) + o.date), source: "order", kind: kind, name: sq(o.name), status: "ordered, no final report found", date: o.date || "", findings: [], group: "pending" });
    });
    (input.tracked || []).forEach(function (p) {
      if (!p || !p.test || p.status === "Reviewed") return;
      if (items.some(function (x) { return key(x.name) === key(p.test); })) return;
      push({ id: "nb|" + key(p.test) + "|" + (p.ordered || ""), source: "notebook", kind: "tracked test", name: sq(p.test), status: p.status || "open in Tests to review", date: p.ordered || "", findings: [], group: "pending" });
    });
    items.sort(function (a, b) { return (a.group === b.group ? 0 : a.group === "flagged" ? -1 : 1) || String(a.date).localeCompare(String(b.date)); });
    return { items: items, finalNoWording: reviewed.length, otherOrders: otherOrders };
  }

  /* ---------------- packet ---------------- */
  function itemLine(it) {
    return "[ ] " + it.name + " (" + it.kind + ", " + it.status + (it.date ? ", " + String(it.date).slice(0, 10) : "") + ")" +
      (it.findings.length ? " - report wording: " + it.findings.map(function (f) { return f.sentence; }).join(" / ") : "") + " - follow-up by: [__]";
  }
  /* run: {rec, results (null unless Full), errors[], at}; state: {ack:{id:1}, skip:{id:1}} */
  function packet(run, state) {
    state = state || {}; var ack = state.ack || {}, skip = state.skip || {}, o = ["TRANSITION & SAFETY (draft, verify before use)", "Generated " + run.at];
    if (run.errors && run.errors.length) o.push("INCOMPLETE: could not read " + run.errors.join("; "));
    var rec = run.rec, open = rec.flags.filter(function (f) { return !ack[f.id]; });
    o.push("", "MEDICATION RECONCILIATION AND SAFETY");
    if (!rec.compared) o.push("Home vs inpatient comparison NOT done (" + rec.counts.home + " home, " + rec.counts.inpatient + " inpatient medications found).");
    if (open.length) open.forEach(function (f) { o.push("- [" + (f.level === "red" ? "HIGH RISK" : "RECONCILE") + "] " + f.title + ". " + f.why); });
    else o.push("- No open flags from the rules run.");
    var done = rec.flags.filter(function (f) { return ack[f.id]; });
    if (done.length) o.push("Acknowledged by clinician: " + done.map(function (f) { return f.title; }).join("; "));
    if (rec.unknown.length) o.push("Not recognised, check by hand: " + rec.unknown.join("; "));
    if (run.results) {
      var items = run.results.items.filter(function (i) { return !skip[i.id]; });
      o.push("", "PENDING RESULTS AND OPEN LOOPS");
      if (items.length) items.forEach(function (i) { o.push(itemLine(i)); }); else o.push("- No items selected or found.");
    }
    return o.join("\n");
  }

  var api = { NEG_BEFORE: NEG_BEFORE, ingredients: ingredients, parseMed: parseMed, medsFromLines: medsFromLines, latestLab: latestLab, medRec: medRec, screen: screen, kindOf: kindOf, openResults: openResults, itemLine: itemLine, packet: packet };
  root.TransitionSafety = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
