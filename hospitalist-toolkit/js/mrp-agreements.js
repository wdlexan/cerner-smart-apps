/* Island Health (VGH & RJH) Specialist MRP & Consultation Agreements: structured, ZERO-PHI decision module.
   Classic script: window.MRP + module.exports (Node tests). No DOM access here: matching + string renderers only.
   Wiring (site toggle, banner host, MRP Rules drawer, insert button) is the block "MRP & Consult Guidance" in tools/round/index.html.

   Nothing patient-specific is stored: this file holds the agreement rules; the only saved setting is the site (localStorage 'tk_mrp_site_v1', set by the wiring).
   Data priority (CLAUDE.md): vitals/labs passed in `input.labs` (live FHIR Observations, else the notebook's pasted labs) win; the pasted admission note text is the fallback
   for any value the chart lacks. A value found nowhere is shown as [__], never guessed.
   Keywords inside a negation ("no syncope", "denies melena") are ignored.
   Rules text = the 10 Island Health agreements as supplied by the user. Detection keywords, and the "screening" thresholds in GIM_GATES / GI_GATES, are unverified decision support: check the source agreement. */
(function (root) {
  "use strict";

  var SITES = ["VGH", "RJH"];
  var BADGES = {
    house: { label: "House MRP", cls: "house", rank: 3 },
    specialist: { label: "Specialist MRP", cls: "spec", rank: 1 },
    conditional: { label: "Conditional / Check Criteria", cls: "cond", rank: 2 },
    redirect: { label: "Redirect VGH", cls: "redir", rank: 0 }
  };

  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  /* ---------------------------------------------------------------- checklists / consult questions */
  var CHECKLISTS = {
    "onc-q": { title: "Oncology MRP / consult questions", kind: "questions", items: [
      "Is cancer-directed therapy needed within 48 h (chemo / radiation / direct clinic admit)? If yes: Oncology MRP.",
      "Non-cancer problem or complication that does not need cancer therapy in < 48 h? If yes: Hospitalist / IMS MRP.",
      "On immunotherapy (checkpoint inhibitor)? Call Oncology first, before assigning MRP.",
      "VGH patient needing Oncology MRP: request VGH to RJH transfer when a bed is available.",
      "BC Cancer physician line called: [__]"] },
    "ortho-q": { title: "Orthopedics consult questions", kind: "questions", items: [
      "Operative or non-operative? Operating surgeon texted: [__]",
      "Operative: Ortho MRP; Ortho writes post-op orders; GIM / Anesthesia pre-op fitness assessment done? [__]",
      "Hip fracture: co-managed with Ortho (medical management intake consult sent)? [__]",
      "Non-operative: Ortho *7 dictated note present?"] },
    "ortho-nonop": { title: "Ortho non-operative *7 note checklist (House MRP only if all present)", kind: "checklist", items: [
      "Ortho *7 dictated note on the chart",
      "Weight-bearing status: [__]",
      "Repeat films: [__]",
      "Prognosis: [__]",
      "Follow-up (clinic / imaging): [__]"] },
    "ob-q": { title: "OB / MFM / Gyne questions", kind: "questions", items: [
      "Gestational age: [__] wks. Labour, bleeding or fluid leak? [__]",
      "> 20 wks (VGH) or > 22 wks (RJH without an RJH-specific service) with labour / bleeding / fluid leak: redirect to VGH LDR.",
      "Pregnant > 20 wks with a medical admission: House MRP with OB / GP-OB co-management; assess addictions / complexity.",
      "Non-urgent outpatient OB: fax CFAU 250-727-4441.",
      "MFM on-call text sent (Hayley Bos 778-350-2334 / James Hayward 778-870-5817 / Kim MacDonald 778-873-1937): [__]",
      "Gyne pager 236-896-0508 (RJH / VGH / San Pen): [__]"] },
    "nsx": { title: "Neurosurgery Transfer Checklist (House MRP only if all 10 met)", kind: "checklist", items: [
      "Neurosurgically stable (confirmed by Neurosurgery)",
      "Not at high risk of neurological deterioration",
      "Not on a DOAC with surgical risk",
      "Not being discharged or transferred in < 72 h",
      "Mobility plan dictated / charted",
      "Collar / brace plan dictated / charted",
      "DVT prophylaxis and anticoagulation resumption plan dictated / charted",
      "Follow-up imaging plan dictated / charted",
      "Prognosis documented",
      "Re-consult triggers documented",
      "(Plan must be dictated or charted: not acceptable via ERP verbal relay alone)"] },
    "neuro-q": { title: "Neurology consult questions", kind: "questions", items: [
      "Stroke Neurology MRP criteria met (post-tPA / EVT >= 24 h, unstable young stroke, large posterior fossa stroke, high-risk TIA)? [__]",
      "If Hospitalist MRP: Neurology consult requested, seen same day / next morning, Neurology enters specialized orders.",
      "SRAU direct admit: Neurology writes the admission orders? [__]"] },
    "gim-q": { title: "GIM MRP / transfer questions", kind: "questions", items: [
      "GIM MRP criteria met? [__]  (No double consults.)",
      "Stabilized for 48-72 h? House transfer: call Thursday for a Friday transfer; avoid Friday transfer requests.",
      "Consults already involved: [__] (avoid duplicate consults)"] },
    "gi-q": { title: "GI MRP / consult questions", kind: "questions", items: [
      "Stable or unstable (UGIB, pancreatitis, hepatitis)? [__]",
      "House MRP: GI consult requested, seen same day / next morning? [__]",
      "Case-by-case (cholangitis, CBD disease, decompensated liver / TIPS): discussed with GI / GIM? [__]",
      "C. diff severe: Gen Surg involved? [__]"] },
    "surg-q": { title: "General Surgery / Trauma questions", kind: "questions", items: [
      "Gen Surg called first for this surgical ED admit? [__]",
      "Likely surgery: Gen Surg MRP. Non-operative / poor surgical candidate: House MRP after surgeon review and dictated plan.",
      "Major / poly trauma: Gen Surg MRP x 48 h (or >= 72 h ICU stay) before transfer to House."] },
    "surg-trauma": { title: "Trauma transfer to House checklist", kind: "checklist", items: [
      "Stable after 48 h Gen Surg MRP (or >= 72 h ICU stay)",
      "All injuries documented",
      "Plan documented",
      "Verbal handover done"] },
    "ed-q": { title: "Eating disorder admission / transfer questions", kind: "questions", items: [
      "VGH: GIM MRP + Dietitian + Psych Liaison. RJH: CTU MRP + Psych (Dr. Blashko) + Dietitian (Crystal Frost).",
      "St. Paul's 24 h on-call Eating Disorder IM available for advice.",
      "Transfer to House at 7-10 days ONLY if clear of refeeding risk and none of the transfer exclusions in the past week."] }
  };

  /* ---------------------------------------------------------------- agreements (rules, contacts, keywords) */
  var AGREEMENTS = [
    { id: "onc", name: "Oncology", short: "Onc", sites: "VGH & RJH",
      words: ["cancer", "chemo", "immunotherapy", "bc cancer", "oncology", "pembrolizumab", "nivolumab", "malignancy", "metastatic"],
      rules: [
        { b: "house", t: "Non-cancer problem, or complication NOT needing cancer therapy within 48 h: Hospitalist / IMS MRP." },
        { b: "specialist", t: "Cancer therapy needed within 48 h, or direct clinic admit: Oncology MRP." },
        { b: "conditional", t: "Immunotherapy: call Oncology first." },
        { b: "specialist", site: "VGH", t: "VGH to RJH transfer when a bed is available (Oncology MRP patients)." }],
      contacts: [{ label: "BC Cancer physician line", value: null, kind: "phone" }],
      lists: ["onc-q"] },
    { id: "ortho", name: "Orthopedics", short: "Ortho", sites: "VGH & RJH",
      words: ["fracture", "hip fracture", "ortho", "orif", "arthroplasty", "pelvic", "scapular", "weight bearing", "*7"],
      rules: [
        { b: "specialist", t: "Operative: Ortho MRP. Overnight admits are assumed by Ortho at 0700; daytime = intake consult for medical management." },
        { b: "specialist", t: "Ortho writes post-op orders. GIM / Anesthesia does pre-op fitness. Hip fractures are co-managed. Text the operating surgeon." },
        { b: "conditional", t: "Non-operative (e.g. pelvic, scapular): House MRP only if Ortho dictates a *7 note with weight-bearing status, repeat films, prognosis and follow-up." }],
      contacts: [{ label: "Operating surgeon: text directly", value: "", kind: "person" }],
      lists: ["ortho-q", "ortho-nonop"] },
    { id: "ob", name: "OB / MFM & Gynecology", short: "OB/Gyne", sites: "VGH & RJH",
      words: ["pregnant", "pregnancy", "gestation", "labour", "labor", "obstetric", "mfm", "gyne", "gynecology", "pprom", "vaginal bleeding", "fluid leak", "cfau"],
      rules: [
        { b: "redirect", site: "VGH", t: "> 20 wks with labour / bleeding / fluid leak: redirect to VGH LDR." },
        { b: "redirect", site: "RJH", t: "> 22 wks (without an RJH-specific service) with labour / bleeding / fluid leak: redirect to VGH LDR." },
        { b: "house", t: "Pregnant > 20 wks with a medical admission: House MRP with OB or GP-OB co-management (assess addictions / complexity)." },
        { b: "conditional", t: "Non-urgent outpatient OB: fax CFAU 250-727-4441." }],
      contacts: [
        { label: "CFAU fax (non-urgent outpatient OB)", value: "250-727-4441", kind: "fax" },
        { label: "MFM on-call text: Hayley Bos", value: "778-350-2334", kind: "text" },
        { label: "MFM on-call text: James Hayward", value: "778-870-5817", kind: "text" },
        { label: "MFM on-call text: Kim MacDonald", value: "778-873-1937", kind: "text" },
        { label: "Gyne pager (RJH / VGH / San Pen)", value: "236-896-0508", kind: "pager" }],
      lists: ["ob-q"] },
    { id: "nsx", name: "Neurosurgery", short: "Nsx", sites: "VGH & RJH",
      words: ["neurosurgery", "subdural", "sdh", "spinal cord", "c-spine", "cervical fracture", "collar", "brace", "doac", "re-consult", "erp"],
      rules: [
        { b: "conditional", t: "Non-operative: House MRP ONLY if neurosurgically stable AND a dictated / charted plan covers mobility, collar / brace, DVT prophylaxis / anticoagulation resumption, follow-up imaging, prognosis and re-consult triggers. Not acceptable via ERP verbal relay alone." },
        { b: "specialist", t: "No transfer to House if: high risk of deterioration; on a DOAC with surgical risk; or discharging / transferring in < 72 h." }],
      contacts: [], lists: ["nsx"] },
    { id: "neuro", name: "Neurology", short: "Neuro", sites: "VGH & RJH",
      words: ["stroke", "tpa", "evt", "thrombectomy", "tia", "ich", "seizure", "srau", "posterior fossa", "cea"],
      rules: [
        { b: "specialist", t: "Stroke Neurology MRP: post-tPA / EVT (>= 24 h), unstable young stroke, large posterior fossa stroke, high-risk TIA." },
        { b: "house", t: "Non-stroke Neurology; completed non-interventional stroke; spontaneous ICH; CEA-awaiting TIA: Hospitalist MRP with Neurology consult (seen same day / next morning; Neurology enters specialized orders)." },
        { b: "conditional", t: "SRAU direct admits allowed if Neurology writes the admission orders." }],
      contacts: [], lists: ["neuro-q"] },
    { id: "gim", name: "General Internal Medicine (GIM)", short: "GIM", sites: "VGH & RJH",
      words: ["sepsis", "septic", "dka", "pancreatitis", "hepatitis", "nstemi", "acs", "arrhythmia", "transplant", "autoimmune", "withdrawal", "overdose", "esld", "cirrhosis", "new chf", "telemetry"],
      rules: [
        { b: "specialist", t: "GIM MRP: sick / septic / young / full-code patients; DKA (beyond mild); severe undifferentiated pancreatitis or hepatitis; severe symptomatic electrolyte / telemetry cases; ACS or arrhythmia needing telemetry; infected / dysfunctional transplant; new autoimmune disease; complex withdrawal / overdose; severe non-palliative ESLD; new CHF in young patients." },
        { b: "conditional", t: "No double consults." },
        { b: "house", t: "Transfer to House at 48-72 h once stabilized. Call Thursday for a Friday transfer; avoid Friday transfer requests." }],
      contacts: [], lists: ["gim-q"] },
    { id: "gi", name: "Gastroenterology (GI)", short: "GI", sites: "VGH & RJH",
      words: ["ugib", "gi bleed", "melena", "hematemesis", "pancreatitis", "hepatitis", "ibd", "crohn", "colitis", "c. diff", "c diff", "dysphagia", "gastroparesis", "cholangitis", "tips", "stent"],
      rules: [
        { b: "specialist", t: "GI / CTU / GIM MRP: unstable UGIB; severe or undifferentiated acute pancreatitis or hepatitis; deteriorating transfers; IBD flares; stent exchange / procedural admits." },
        { b: "house", t: "House MRP (+/- GI consult same day / next morning): stable UGIB; mild-moderate pancreatitis; EtOH hepatitis; dysphagia; C. diff (involve Gen Surg if severe); gastric mass NYD; gastroparesis; stable LGIB with timely consult." },
        { b: "conditional", t: "Case-by-case: cholangitis; CBD disease; decompensated liver / TIPS." }],
      contacts: [], lists: ["gi-q"] },
    { id: "surg", name: "General Surgery & Trauma", short: "Gen Surg", sites: "VGH & RJH",
      words: ["appendicitis", "cholecystitis", "bowel obstruction", "sbo", "perforat", "hernia", "diverticulitis", "trauma", "mvc", "polytrauma", "surgical"],
      rules: [
        { b: "conditional", t: "Gen Surg is the first call for surgical ED admits." },
        { b: "specialist", t: "Likely surgery: Gen Surg MRP." },
        { b: "house", t: "Non-operative / poor surgical candidate: House MRP after surgeon review and dictation." },
        { b: "specialist", t: "Major / poly trauma: Gen Surg MRP x 48 h (or >= 72 h ICU stay), then transfer to House if stable with documented injuries, plan and verbal handover." }],
      contacts: [], lists: ["surg-q", "surg-trauma"] },
    { id: "ed", name: "Eating Disorders", short: "ED", sites: "VGH & RJH",
      words: ["anorexia", "bulimia", "eating disorder", "arfid", "refeeding", "restrict", "qtc", "orthostatic"],
      rules: [
        { b: "specialist", site: "VGH", t: "VGH: GIM MRP (+ Dietitian & Psych Liaison)." },
        { b: "specialist", site: "RJH", t: "RJH: CTU MRP (+ Psych Dr. Blashko & Dietitian Crystal Frost)." },
        { b: "conditional", t: "St. Paul's 24 h on-call Eating Disorder IM is available." },
        { b: "house", t: "Transfer to House at 7-10 days ONLY if clear of refeeding risk and NONE present in the past week: syncope; dysrhythmia; QTc > 450 ms; symptomatic bradycardia < 40 bpm; symptomatic orthostatics (HR rise > 40 or SBP drop > 20); K < 2.7; HCO3 > 35; Na < 125; PO4 < 0.4; glucose < 4.0; temp < 35 C." }],
      contacts: [
        { label: "RJH Psych: Dr. Blashko", value: "", kind: "person", site: "RJH" },
        { label: "RJH Dietitian: Crystal Frost", value: "", kind: "person", site: "RJH" },
        { label: "St. Paul's 24 h on-call Eating Disorder IM", value: "", kind: "person" }],
      lists: ["ed-q"] }
  ];
  /* The user's list names 10 agreements but supplied text for 9 (Eating Disorders was item 9). Add the 10th here when its text is available. */

  var byId = {};
  AGREEMENTS.forEach(function (a) { byId[a.id] = a; });

  /* Screening thresholds used only to FLAG possible instability (editable, unverified). */
  var GIM_GATES = { sbpLow: 90, lactateHigh: 4, kLow: 2.8, kHigh: 6.5, naLow: 120, phLow: 7.3, hco3DkaLow: 15 };
  var GI_GATES = { sbpLow: 90, hrHigh: 120, hbLow: 70 };

  /* ---------------------------------------------------------------- value extraction */
  var VARS = {
    SBP: { re: "SBP|systolic(?: BP)?", r: [40, 300] },
    HR: { re: "HR|heart rate|pulse", r: [15, 250] },
    QTc: { re: "QTc?[FB]?", r: [250, 800] },
    K: { re: "K\\+?|potassium", r: [1, 10], lab: /^(potassium|k)\b/i },
    Na: { re: "Na\\+?|sodium", r: [90, 190], lab: /^(sodium|na)\b/i },
    HCO3: { re: "HCO3-?|bicarb(?:onate)?|total CO2|CO2 total", r: [3, 60], lab: /^(carbon dioxide|co2|bicarb|hco3)/i },
    PO4: { re: "PO4|phos(?:phate|phorus)?", r: [0.05, 6], lab: /^(phosph|po4)/i },
    Glu: { re: "glucose|gluc|BG|blood sugar", r: [0.5, 100], lab: /^glucose/i },
    Temp: { re: "temp(?:erature)?|Tmax", r: [30, 110] },
    Hb: { re: "Hb|Hgb|hemoglobin|haemoglobin", r: [20, 250], lab: /^(hemoglobin|haemoglobin|hgb|hb)\b/i },
    WBC: { re: "WBC|white count", r: [0.1, 500], lab: /^(wbc|white)/i },
    Lact: { re: "lactate|lactic acid", r: [0.1, 30], lab: /^lact/i },
    pH: { re: "pH", r: [6.5, 7.8], lab: /^ph\b/i }
  };

  function textVals(text, key) {
    var v = VARS[key], out = [];
    var re = new RegExp("(?:^|[^A-Za-z0-9])(?:" + v.re + ")(?![A-Za-z0-9])[\\s:=~(]*(?:was|is|of|at|to|down to|now)?[\\s:=~]*([<>]?)\\s*(\\d+(?:\\.\\d+)?)", "gi"), m;
    while ((m = re.exec(text))) { var n = parseFloat(m[2]); if (n >= v.r[0] && n <= v.r[1]) out.push(n); }
    if (key === "SBP") {
      var bp = /\bBP\b[\s:=~]*(\d{2,3})\s*\/\s*\d{2,3}/gi;
      while ((m = bp.exec(text))) { var s = parseFloat(m[1]); if (s >= 40 && s <= 300) out.push(s); }
    }
    if (key === "Temp") out = out.map(function (t) { return t > 50 ? Math.round((t - 32) * 5 / 9 * 10) / 10 : t; });
    return out;
  }

  function makeCtx(input, site, now) {
    var text = String((input && input.text) || ""), labs = (input && input.labs) || [];
    var cache = {};
    var ctx = {
      text: text, site: site, now: now,
      has: function (re) {
        var g = new RegExp(re.source, re.flags.indexOf("g") < 0 ? re.flags + "g" : re.flags), m;
        while ((m = g.exec(text))) {
          var pre = text.slice(Math.max(0, m.index - 40), m.index);
          if (!/\b(no|denies|denied|without|negative for|nil|not|ruled out|r\/o|resolved)\b[^.;\n]*$/i.test(pre)) return true;
          if (m[0].length === 0) g.lastIndex++;
        }
        return false;
      },
      vals: function (key) {
        if (cache[key]) return cache[key];
        var v = VARS[key], out = [];
        if (v.lab) labs.forEach(function (l) {
          if (!l || !v.lab.test(String(l.name || "").trim())) return;
          var n = parseFloat(String(l.value == null ? "" : l.value).replace(/[<>≤≥]/g, ""));
          if (isFinite(n) && n >= v.r[0] && n <= v.r[1]) out.push(n);
        });
        if (!out.length) out = textVals(text, key);   /* chart first; note text only as fallback */
        return (cache[key] = { v: out, min: out.length ? Math.min.apply(null, out) : null, max: out.length ? Math.max.apply(null, out) : null });
      },
      /* patient sex: input.sex first, then the note ("45 y/o female", "52M", "Sex: F"); null = unknown */
      sex: function () {
        var sx = String((input && input.sex) || "").trim();
        if (/^(?:m|male|man)$/i.test(sx)) return "M"; if (/^(?:f|female|woman)$/i.test(sx)) return "F";
        var m = /\b(?:sex|gender)\s*[:=]\s*(male|female|M|F)\b/i.exec(text) || /\b\d{1,3}\s*(?:-?\s*year[- ]old|y\.?o\.?|yr[- ]old|y\/o)\s*,?\s*(male|female|man|woman)\b/i.exec(text) || /\b\d{2,3}\s?(M|F)\b(?!\w)/.exec(text);
        if (!m) return null; return /^(?:m|male|man)$/i.test(m[1]) ? "M" : "F";
      },
      /* OB / Gyne matcher: whole-word match (give case-sensitive abbreviations their own non-/i regex), skipped when negated before or after ("no vaginal bleeding", "pregnancy test negative",
         "hCG neg", "not pregnant"), or historical (remote / prior / s/p / "years ago" with a surgery or birth word). Returns { text, snippet } for the first live match, else null. */
      obFind: function (res) {
        var list = res instanceof RegExp ? [res] : res;
        for (var i = 0; i < list.length; i++) {
          var re = list[i], g = new RegExp(re.source, re.flags.indexOf("g") < 0 ? re.flags + "g" : re.flags), m;
          while ((m = g.exec(text))) {
            var a = m.index, b = a + m[0].length;
            var ss = Math.max(text.lastIndexOf(".", a - 1), text.lastIndexOf("\n", a - 1), text.lastIndexOf(";", a - 1)) + 1, se = text.slice(b).search(/[.;\n]/); se = se < 0 ? text.length : b + se;
            var sent = text.slice(ss, se), pre = text.slice(Math.max(ss, a - 45), a), post = text.slice(b, Math.min(se, b + 45));
            var neg = /\b(no|denies|denied|without|negative for|negative|neg|nil|not|never|ruled out|r\/o|resolved|excluded)\b[^,]*$/i.test(pre) && !/\bbut\b/i.test(pre)
              || /^\s*[:=\-]?\s*(?:\(?\s*)(?:neg(?:ative)?|none|nil|absent|resolved|not (?:detected|present)|no\b)/i.test(post)
              || /\b(?:pregnancy|hcg|b-?hcg|β-?hcg|urine hcg)\b[^.;\n]{0,20}\b(?:neg(?:ative)?|not detected|-ve)\b/i.test(sent)
              || /\bnot\s+(?:currently\s+)?pregnant\b|\bnon-?pregnant\b|\bno\s+(?:known\s+)?pregnancy\b/i.test(sent);
            var hist = /\b(remote|prior|previous|previously|past|history of|hx of|h\/o|s\/p|status post|years? ago|yrs? ago|decades? ago|in (?:19|20)\d\d)\b/i.test(sent)
              && /\b(hysterectomy|TAH|BSO|TAH-?BSO|oophorectomy|salpingectomy|cesarean|caesarean|c-?section|D&C|tubal ligation|pregnan\w*|deliver\w*|postpartum|ectopic|gyn\w*|vaginal bleeding|PID)\b/i.test(sent)
              && !/\b(currently|now|today|presents? with|admitted with|active)\b/i.test(sent);
            if (/^\s*(?:history|hx)\b/i.test(post)) hist = true;   /* "gynecologic history ..." / "pregnancy history" is background, not an active problem */
            if (!neg && !hist) { var from = Math.max(0, a - 30), to = Math.min(text.length, b + 30);
              return { text: m[0], snippet: (from > 0 ? "..." : "") + text.slice(from, to).replace(/\s+/g, " ").trim() + (to < text.length ? "..." : "") }; }
            if (m[0].length === 0) g.lastIndex++;
          }
        }
        return null;
      },
      age: function () {
        var ia = input && parseFloat(input.age); if (isFinite(ia) && ia >= 0 && ia <= 120) return Math.floor(ia);
        var m = /\b(\d{1,3})\s*(?:-?\s*year[- ]old|y\.?o\.?\b|yr[- ]old|y\/o)/i.exec(text) || /\bage[\s:]+(\d{1,3})\b/i.exec(text) || /\b(\d{2})\s?(?:M|F)\b(?!\w)/.exec(text);
        var n = m ? parseInt(m[1], 10) : null;
        return n != null && n >= 0 && n <= 120 ? n : null;
      },
      ga: function () { var g = ctx.gaInfo(); return g ? g.n : null; },
      /* gestational age, only with a live pregnancy phrase in the note; "GA" must be upper case and followed by a number ("GA 28 wks", "GA: 28+3"), so "GA" = general anesthesia / blood gas never counts */
      gaInfo: function () {
        if (!ctx.obFind(/\b(?:pregnan\w*|gestation\w*|antepartum|obstetric\w*|intrauterine pregnancy)\b/i) && !ctx.obFind(/\b(?:MFM|IUP)\b/)) return null;
        var forms = [/\b(?:gestation(?:al age)?|pregnant)\b[^.\n]{0,25}?\b(\d{1,2})(?:\s*\+\s*\d)?\s*(?:wks?|weeks?)\b/i, /\b(\d{1,2})(?:\s*\+\s*\d)?\s*(?:wks?|weeks?)\s*(?:pregnant|gestation(?:al)?|GA)\b/i, /\bGA\b[\s:]*(?:of\s*)?(\d{1,2})(?:\s*\+\s*\d)?\b/, /\b(\d{1,2})(?:\s*\+\s*\d)?\s*(?:wks?|weeks?)\b/i];
        for (var i = 0; i < forms.length; i++) { var m = forms[i].exec(text); if (m) { var n = parseInt(m[1], 10); if (n >= 4 && n <= 44) { var f = Math.max(0, m.index - 20), t = Math.min(text.length, m.index + m[0].length + 20); return { n: n, snippet: "..." + text.slice(f, t).replace(/\s+/g, " ").trim() + "..." }; } }
        }
        return null;
      }
    };
    return ctx;
  }

  function mk(id, badge, mrp, consult) { return { id: id, name: byId[id].name, badge: badge, mrp: mrp, consult: consult || "", reasons: [], alerts: [], gates: [], lists: byId[id].lists.slice() }; }
  var PH = "[__]";
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  /* ---------------------------------------------------------------- per-specialty evaluators: return null (not relevant) or a match */
  var EVAL = {};

  EVAL.onc = function (c) {
    if (!c.has(/\b(cancer|carcinoma|malignan\w*|metasta\w*|lymphoma|leuk[ae]mia|myeloma|sarcoma|melanoma|neoplasm|chemo(?:therapy)?|BC Cancer|oncolog\w*|radiotherapy|immunotherapy|pembrolizumab|keytruda|nivolumab|opdivo|ipilimumab|atezolizumab|durvalumab|cemiplimab|checkpoint inhibitor|irAE)\b/i)) return null;
    var immuno = c.has(/\b(immunotherapy|pembrolizumab|keytruda|nivolumab|opdivo|ipilimumab|atezolizumab|durvalumab|cemiplimab|checkpoint inhibitor|irAE|immune[- ]related)\b/i);
    var therapy = c.has(/\b(chemo(?:therapy)?\s+(?:due|needed|required|tomorrow|today|this week)|needs?\s+(?:chemo(?:therapy)?|radiation|radiotherapy|cancer therapy)|(?:direct|clinic)\s+admit(?:ted)?|admitted from (?:the )?(?:BC Cancer|oncology clinic)|cancer therapy (?:in|within|needed)[^.\n]{0,20}48)/i);
    var m;
    if (therapy) {
      m = mk("onc", "specialist", "Oncology MRP", "");
      m.reasons.push("Cancer therapy needed within 48 h or direct clinic admit.");
      if (c.site === "VGH") m.alerts.push("VGH: transfer to RJH when a bed is available.");
    } else if (immuno) {
      m = mk("onc", "conditional", "Check with Oncology", "Oncology (call first)");
      m.reasons.push("Immunotherapy mentioned: call Oncology first before assigning MRP.");
    } else {
      m = mk("onc", "house", "Hospitalist / IMS MRP", "Oncology consult as needed");
      m.reasons.push("Cancer history without a documented need for cancer therapy within 48 h: non-cancer problem or complication = Hospitalist / IMS MRP (confirm).");
    }
    if (immuno && therapy) m.alerts.push("Immunotherapy: call Oncology first.");
    return m;
  };

  EVAL.ortho = function (c) {
    if (!c.has(/\b(fracture|fx|ORIF|arthroplasty|hemiarthroplasty|ortho(?:paedic|pedic)?s?|femoral neck|intertrochanteric|pelvic ring|acetabul\w+|scapula\w*|pubic ram\w+|hip fracture)\b/i)) return null;
    var nonop = c.has(/\b(non-?operative|non-?op\b|conservative(?:ly)? (?:managed|management)|managed conservatively|pelvic (?:ring )?fracture|pubic ram\w+|scapula\w* fracture|sacral fracture)/i);
    var op = c.has(/\b(operative(?! management not)|to OR\b|going to OR|OR (?:today|tomorrow)|surgery (?:planned|scheduled|today|tomorrow)|ORIF|hemiarthroplasty|IM nail|intramedullary|arthroplasty|fixation|pre-?op|post-?op|NPO for (?:OR|surgery)|booked for (?:OR|surgery))\b/i) && !c.has(/\bnon-?operative\b/i);
    var hip = c.has(/\b(hip fracture|femoral neck|intertrochanteric|neck of femur|NOF|subtrochanteric)\b/i);
    var m;
    if (op && !nonop) {
      m = mk("ortho", "specialist", "Ortho MRP", "Medicine intake consult (GIM / Hospitalist) for medical management");
      m.reasons.push("Operative fracture: Ortho MRP; Ortho writes post-op orders; GIM / Anesthesia does pre-op fitness.");
      if (hip) m.alerts.push("Hip fracture: co-managed (Ortho MRP + medicine).");
      m.alerts.push("Text the operating surgeon.");
    } else if (nonop) {
      m = mk("ortho", "conditional", "House MRP only if Ortho dictates *7 note", "Ortho");
      var star = c.has(/\*7|\bstar ?7\b/i);
      m.reasons.push("Non-operative (pelvic / scapular): House MRP only if the Ortho *7 note covers weight-bearing, repeat films, prognosis and follow-up.");
      m.alerts.push(star ? "*7 note mentioned: confirm WB status, repeat films, prognosis and follow-up are in it." : "No Ortho *7 note detected: do not accept House MRP until it is dictated.");
      m.lists = ["ortho-nonop", "ortho-q"];
    } else {
      m = mk("ortho", "conditional", "Check operative vs non-operative", "Ortho");
      m.reasons.push("Fracture mentioned but operative status not stated: operative = Ortho MRP; non-operative = House MRP only with an Ortho *7 note.");
    }
    return m;
  };

  EVAL.ob = function (c) {
    /* gates first: no OB / Gyne rule on a male patient; active pregnancy / OB triggers need an explicit active-pregnancy phrase when older than 55 */
    if (c.sex() === "M") return null;
    var age = c.age(), ACTIVE = /\b(?:currently pregnant|is pregnant|\d{1,2}\s*(?:wks?|weeks?)\s*(?:pregnant|gestation\w*)|gestational age|intrauterine pregnancy|positive (?:urine )?(?:pregnancy test|b-?hCG|hCG))\b|\bEDD\b|\bIUP\b|\bGA\b[\s:]*\d/;
    var gi = c.gaInfo(), ga = gi ? gi.n : null;
    var pregHit = c.obFind([/\b(?:pregnan\w*|gestation\w*|antepartum|postpartum|obstetric\w*|intrauterine pregnancy|ectopic pregnancy)\b/i, /\b(?:MFM|PPROM|IUP)\b/]);
    if (!pregHit && gi) pregHit = { text: "GA " + gi.n + " wks", snippet: gi.snippet };
    if (pregHit && age != null && age > 55 && !ACTIVE.test(c.text)) pregHit = null;   /* > 55 y: only an explicit active pregnancy / gestation phrase */
    var preg = !!pregHit;
    var gyneHit = c.obFind([/\b(?:gyn[ae]c(?:ology|ologic(?:al)?|ologist)|gyne|gyn|vaginal bleeding|ovarian torsion|pelvic inflammatory(?: disease)?)\b/i, /\bPID\b/]);
    var gyne = !!gyneHit;
    if (!preg && !gyne) return null;
    var snip = (preg ? pregHit : gyneHit), why = 'Matched "' + snip.text + '" in note: "' + snip.snippet + '"';
    var m;
    if (preg) {
      var prob = !!(c.obFind(/\b(?:labou?r|(?<!ventricular |atrial |premature |muscle )contractions|vaginal bleeding|bleeding PV|per vaginam|fluid leak\w*|leaking (?:of )?fluid|rupture of membranes|gush of fluid)\b/i) || c.obFind(/\b(?:PPROM|SROM|PROM)\b/));
      var thr = c.site === "RJH" ? 22 : 20;
      if (ga != null && ga > thr && prob) {
        m = mk("ob", "redirect", "Redirect to VGH LDR", "OB / MFM");
        m.reasons.push("GA " + ga + " wks (> " + thr + " wks" + (c.site === "RJH" ? ", RJH without an RJH-specific service" : "") + ") with labour / bleeding / fluid leak.");
        m.lists = ["ob-q"];
      } else if (c.site === "RJH" && ga != null && ga > 20 && ga <= 22 && prob) {
        m = mk("ob", "conditional", "Check RJH-specific OB service", "OB / MFM");
        m.reasons.push("GA " + ga + " wks at RJH with labour / bleeding / fluid leak: redirect to VGH LDR unless an RJH-specific service applies.");
      } else if (ga != null && ga > 20) {
        m = mk("ob", "house", "House MRP + OB / GP-OB co-management", "OB / GP-OB");
        m.reasons.push("Pregnant " + ga + " wks (> 20) with a medical admission. Assess addictions / complexity.");
      } else {
        m = mk("ob", "conditional", "Check criteria", "OB / MFM");
        m.reasons.push(ga == null ? "Pregnancy mentioned; gestational age " + PH + " (the > 20 wk rules need it)." : "GA " + ga + " wks (<= 20): no specific MRP rule in the agreement; call OB / MFM.");
      }
    } else {
      m = mk("ob", "conditional", "Gynecology consult", "Gyne (pager 236-896-0508)");
      m.reasons.push("Gynecology problem: Gyne pager 236-896-0508 (RJH / VGH / San Pen).");
    }
    m.reasons.push(why);   /* the exact note text that triggered this match */
    if (preg && gyne && gyneHit !== snip) m.reasons.push('Also matched "' + gyneHit.text + '" in note: "' + gyneHit.snippet + '"');
    if (c.has(/\b(outpatient|non-?urgent|clinic referral)\b/i)) m.alerts.push("Non-urgent outpatient OB: fax CFAU 250-727-4441.");
    return m;
  };

  EVAL.nsx = function (c) {
    if (!c.has(/\b(neurosurg\w*|subdural|SDH|epidural h[ae]matoma|subarachnoid|SAH|skull fracture|spinal cord injury|SCI\b|cervical (?:spine )?fracture|C[1-7] fracture|vertebral fracture|spine fracture|burst fracture|odontoid|c-?collar|cervical collar|brace|EVD|hydrocephalus|craniotomy|cauda equina)\b/i)) return null;
    var m = mk("nsx", "conditional", "House MRP only if neurosurgically stable + plan documented", "Neurosurgery");
    var det = c.has(/\b(deteriorat\w*|declining GCS|GCS (?:drop|declin\w*|falling)|worsening (?:neuro\w*|GCS|weakness)|expanding|enlarging|hemodynamically unstable|neurologically unstable)\b/i);
    var doac = c.has(/\b(apixaban|eliquis|rivaroxaban|xarelto|dabigatran|pradaxa|edoxaban|DOAC)\b/i);
    var short72 = c.has(/\b(discharg\w*|transfer\w*)\b[^.\n]{0,40}\b(today|tomorrow|< ?72|within 72|24 ?h|48 ?h)\b/i);
    if (det) m.alerts.push("High deterioration risk: do NOT transfer to House.");
    if (doac) m.alerts.push("On a DOAC: no transfer if there is surgical risk.");
    if (short72) m.alerts.push("Discharge / transfer in < 72 h: no transfer to House.");
    if (det || short72) m.badge = "specialist";
    if (m.badge === "specialist") m.mrp = "Neurosurgery MRP (no House transfer)";
    m.reasons.push("Non-operative neurosurgical patient: plan must be dictated / charted, not an ERP verbal relay alone.");
    return m;
  };

  EVAL.neuro = function (c) {
    var strokeRe = /\b(stroke|CVA|infarct\w*|TIA|transient ischemic|tPA|alteplase|tenecteplase|TNK|thrombolys\w*|thrombectomy|EVT|ICH|intracerebral h[ae]morrhage|basal ganglia h[ae]morrhage|CEA|carotid endarterectomy)\b/i;
    var nonStrokeRe = /\b(seizure|status epilepticus|epilep\w*|encephalitis|myasthenia|guillain|GBS|multiple sclerosis|demyelinat\w*|CIDP|myelitis|neuromyelitis)\b/i;
    var stroke = c.has(strokeRe), non = c.has(nonStrokeRe);
    if (!stroke && !non) return null;
    var m, age = c.age();
    if (stroke) {
      var lytic = c.has(/\b(tPA|alteplase|tenecteplase|TNK|thrombolys\w*|thrombectomy|EVT|endovascular (?:thrombectomy|treatment))\b/i);
      var tia = c.has(/\b(TIA|transient ischemic)\b/i);
      var unstable = c.has(/\b(unstable|worsening|fluctuat\w*|deteriorat\w*|crescendo|progress\w*|stuttering)\b/i);
      var posterior = c.has(/\b(posterior fossa|cerebell\w+|basilar)\b/i) && c.has(/\b(stroke|infarct\w*|CVA)\b/i);
      var abcd = /ABCD2[\s:=]*(\d)/i.exec(c.text), abcdN = abcd ? parseInt(abcd[1], 10) : null;
      var hiTia = tia && (c.has(/\b(crescendo|high[- ]risk TIA)\b/i) || (abcdN != null && abcdN >= 4));
      var cea = tia && c.has(/\b(CEA|endarterectomy)\b/i);
      var ich = c.has(/\b(ICH|intracerebral h[ae]morrhage|basal ganglia h[ae]morrhage)\b/i);
      if (lytic) { m = mk("neuro", "specialist", "Stroke Neurology MRP", ""); m.reasons.push("Post-tPA / EVT (agreement: Stroke Neurology MRP for the >= 24 h post-treatment period)."); }
      else if (posterior) { m = mk("neuro", "specialist", "Stroke Neurology MRP", ""); m.reasons.push("Large posterior fossa stroke."); }
      else if (age != null && age < 50 && unstable) { m = mk("neuro", "specialist", "Stroke Neurology MRP", ""); m.reasons.push("Unstable young stroke (age " + age + ")."); }
      else if (hiTia) { m = mk("neuro", "specialist", "Stroke Neurology MRP", ""); m.reasons.push("High-risk TIA" + (abcdN != null ? " (ABCD2 " + abcdN + ")" : "") + "."); }
      else if (cea) { m = mk("neuro", "house", "Hospitalist MRP", "Neurology consult (same day / next morning)"); m.reasons.push("CEA-awaiting TIA."); }
      else if (ich) { m = mk("neuro", "house", "Hospitalist MRP", "Neurology consult (same day / next morning)"); m.reasons.push("Spontaneous ICH: Hospitalist MRP with Neurology consult."); }
      else if (tia) { m = mk("neuro", "conditional", "Check TIA risk", "Neurology"); m.reasons.push("TIA: high-risk TIA = Stroke Neurology MRP (ABCD2 " + PH + "); CEA-awaiting TIA = Hospitalist MRP."); }
      else { m = mk("neuro", "house", "Hospitalist MRP", "Neurology consult (same day / next morning)"); m.reasons.push("Completed non-interventional stroke: Hospitalist MRP; Neurology enters specialized orders."); }
    } else {
      m = mk("neuro", "house", "Hospitalist MRP", "Neurology consult (same day / next morning)");
      m.reasons.push("Non-stroke Neurology problem: Hospitalist MRP; Neurology enters specialized orders.");
    }
    if (c.has(/\bSRAU\b/i)) m.alerts.push("SRAU direct admit: only if Neurology writes the admission orders.");
    return m;
  };

  EVAL.gim = function (c) {
    var why = [], age = c.age();
    var sbp = c.vals("SBP"), lact = c.vals("Lact"), kk = c.vals("K"), na = c.vals("Na"), ph = c.vals("pH"), hco3 = c.vals("HCO3");
    if (c.has(/\b(sepsis|septic|septic shock|bacteremia)\b/i)) why.push("Sepsis / septic.");
    if (c.has(/\b(DKA|diabetic ketoacidosis)\b/i)) {
      var mod = (ph.min != null && ph.min < GIM_GATES.phLow) || (hco3.min != null && hco3.min < GIM_GATES.hco3DkaLow) || c.has(/\b(moderate|severe) DKA\b/i);
      why.push(mod ? "DKA beyond mild (pH / HCO3 or documented moderate-severe)." : "DKA: GIM MRP if beyond mild (pH " + (ph.min != null ? ph.min : PH) + ", HCO3 " + (hco3.min != null ? hco3.min : PH) + ").");
    }
    if (c.has(/\b(pancreatitis|hepatitis)\b/i) && c.has(/\b(severe|undifferentiated)\b/i)) why.push("Severe / undifferentiated pancreatitis or hepatitis.");
    if (c.has(/\b(NSTEMI|STEMI|ACS|acute coronary|unstable angina)\b/i)) why.push("ACS needing telemetry.");
    if (c.has(/\b(arrhythmia|dysrhythmia|VT\b|ventricular tachycardia|AF with RVR|atrial fibrillation with rapid|SVT|complete heart block|torsades)\b/i)) why.push("Arrhythmia needing telemetry.");
    if (c.has(/\b(transplant\w*)\b/i) && c.has(/\b(infect\w*|rejection|dysfunction|graft failure|AKI)\b/i)) why.push("Infected / dysfunctional transplant.");
    if (c.has(/\b(new(?:ly)?[- ](?:diagnosed |onset )?(?:SLE|lupus|vasculitis|autoimmune|ANCA|myositis|scleroderma))\b/i)) why.push("New autoimmune disease.");
    if (c.has(/\b(complex withdrawal|severe withdrawal|alcohol withdrawal|delirium tremens|DTs\b|overdose|OD\b|intoxication)\b/i)) why.push("Complex withdrawal / overdose (confirm complexity).");
    if (c.has(/\b(ESLD|end[- ]stage liver|decompensated cirrhosis)\b/i) && !c.has(/\b(palliative|comfort care|comfort measures)\b/i)) why.push("Severe non-palliative ESLD.");
    if (c.has(/\b(new(?:ly)?[- ](?:diagnosed |onset )?(?:CHF|heart failure|cardiomyopathy))\b/i) && age != null && age < 50) why.push("New CHF in a young patient (age " + age + ").");
    var kHit = (kk.min != null && kk.min < GIM_GATES.kLow) || (kk.max != null && kk.max > GIM_GATES.kHigh), naHit = na.min != null && na.min < GIM_GATES.naLow;
    if ((kHit || naHit) && c.has(/\b(symptomatic|weak\w*|ECG changes|arrhythmia|seizure|confus\w*)\b/i)) why.push("Severe symptomatic electrolyte disturbance (" + (kHit ? "K " + (kk.min < GIM_GATES.kLow ? kk.min : kk.max) : "Na " + na.min) + ").");
    var unstable = [];
    if (sbp.min != null && sbp.min < GIM_GATES.sbpLow) unstable.push("SBP " + sbp.min + " < " + GIM_GATES.sbpLow);
    if (lact.max != null && lact.max > GIM_GATES.lactateHigh) unstable.push("lactate " + lact.max + " > " + GIM_GATES.lactateHigh);
    if (!why.length && !unstable.length) return null;
    var m = mk("gim", why.length ? "specialist" : "conditional", why.length ? "GIM MRP" : "Check GIM criteria", "No double consults");
    m.reasons = why;
    unstable.forEach(function (u) { m.alerts.push("Instability trigger: " + u + (why.length ? "" : " (consider GIM MRP)") + "."); });
    var d = c.now.getDay();
    if (d === 4) m.alerts.push("Thursday: call House today to book a Friday transfer once stabilized (48-72 h).");
    else if (d === 5) m.alerts.push("Friday: avoid transfer requests to House.");
    m.reasons.push("House transfer at 48-72 h once stabilized (call Thursday for Friday transfer; avoid Friday requests).");
    return m;
  };

  EVAL.gi = function (c) {
    var ugib = c.has(/\b(UGIB|upper GI bleed\w*|melena|hematemesis|variceal|coffee[- ]ground)\b/i);
    var lgib = c.has(/\b(LGIB|lower GI bleed\w*|hematochezia|rectal bleed\w*)\b/i);
    var panc = c.has(/\bpancreatitis\b/i), hep = c.has(/\bhepatitis\b/i), ibd = c.has(/\b(IBD|Crohn\w*|ulcerative colitis|UC flare)\b/i);
    var cdiff = c.has(/\b(C\.? ?diff\w*|clostridi\w+ difficile)\b/i), dys = c.has(/\bdysphagia\b/i), gp = c.has(/\bgastroparesis\b/i);
    var mass = c.has(/\bgastric mass\b/i), stent = c.has(/\b(stent exchange|biliary stent|stent change)\b/i);
    var cbd = c.has(/\b(cholangitis|choledocholithiasis|CBD (?:stone|disease|dilat\w*)|common bile duct)\b/i), liver = c.has(/\b(decompensated (?:liver|cirrhosis)|TIPS)\b/i);
    if (![ugib, lgib, panc, hep, ibd, cdiff, dys, gp, mass, stent, cbd, liver].some(Boolean)) return null;
    var sbp = c.vals("SBP"), hr = c.vals("HR"), hb = c.vals("Hb");
    var inst = [];
    if (sbp.min != null && sbp.min < GI_GATES.sbpLow) inst.push("SBP " + sbp.min);
    if (hr.max != null && hr.max > GI_GATES.hrHigh) inst.push("HR " + hr.max);
    if (hb.min != null && hb.min < GI_GATES.hbLow) inst.push("Hb " + hb.min);
    var hemoUnstable = c.has(/\b(hemodynamically unstable|unstable UGIB|hypotensi\w*|shock)\b/i);
    var sev = c.has(/\b(severe|undifferentiated|necrotizing|SIRS|organ failure)\b/i);
    var etoh = hep && c.has(/\b(EtOH|alcoholic?|alcohol[- ]related)\b/i);
    var spec = [], house = [], cond = [], m;
    if (ugib && (inst.length || hemoUnstable)) spec.push("Unstable UGIB" + (inst.length ? " (" + inst.join(", ") + ")" : "") + ".");
    else if (ugib) house.push("Stable UGIB.");
    if (lgib) house.push("LGIB (House MRP only with a timely GI consult).");
    if (panc) (sev ? spec : house).push(sev ? "Severe / undifferentiated acute pancreatitis." : "Mild-moderate pancreatitis.");
    if (hep) (etoh && !sev ? house : (sev ? spec : cond)).push(etoh && !sev ? "EtOH hepatitis." : sev ? "Severe / undifferentiated hepatitis." : "Hepatitis: GI MRP if severe / undifferentiated, House if EtOH.");
    if (ibd) spec.push("IBD flare.");
    if (stent) spec.push("Stent exchange / procedural admit.");
    if (dys) house.push("Dysphagia.");
    if (gp) house.push("Gastroparesis.");
    if (mass) house.push("Gastric mass NYD.");
    if (cdiff) house.push("C. diff.");
    if (cbd) cond.push("Cholangitis / CBD disease: case-by-case.");
    if (liver) cond.push("Decompensated liver / TIPS: case-by-case.");
    var mrpGi = c.site === "RJH" ? "GI / CTU MRP" : "GI / GIM MRP";
    if (spec.length) { m = mk("gi", "specialist", mrpGi, "GI"); m.reasons = spec.concat(house, cond); }
    else if (cond.length) { m = mk("gi", "conditional", "Case-by-case (GI / GIM)", "GI"); m.reasons = cond.concat(house); }
    else { m = mk("gi", "house", "House MRP", "GI consult same day / next morning"); m.reasons = house; }
    if (cdiff && (c.has(/\b(severe|fulminant|ileus|megacolon|toxic)\b/i) || (c.vals("WBC").max != null && c.vals("WBC").max >= 15))) m.alerts.push("Severe C. diff: involve General Surgery.");
    if (inst.length && !ugib) m.alerts.push("Instability trigger: " + inst.join(", ") + " (consider GI / GIM MRP).");
    if (spec.length && house.length) m.alerts.push("Mixed picture: GI / GIM MRP takes priority while any unstable criterion is present.");
    return m;
  };

  EVAL.surg = function (c) {
    var trauma = c.has(/\b(poly-?trauma|major trauma|MVC|motor vehicle|trauma (?:team|activation|code)|ISS\b|blunt trauma|penetrating trauma|stab(?:bing)?|gunshot)\b/i);
    var surgDx = c.has(/\b(appendicitis|cholecystitis|bowel obstruction|SBO|perforat\w*|incarcerated|strangulated|hernia|diverticulitis|peritonitis|abscess|acute abdomen|surgical)\b/i);
    if (!trauma && !surgDx) return null;
    var nonop = c.has(/\b(non-?operative|poor surgical candidate|not a (?:surgical )?candidate|no surgical (?:intervention|option)|conservative(?:ly)? (?:managed|management))\b/i);
    var likely = c.has(/\b(likely (?:OR|surgery|operative)|needs? (?:OR|surgery)|OR (?:today|tomorrow)|going to OR|booked for|laparotomy|laparoscop\w*|appendectomy|cholecystectomy|operative)\b/i);
    var m;
    if (trauma) {
      var icu = c.has(/\bICU\b[^.\n]{0,25}(?:7[2-9]|[89]\d|\d{3})\s*h|(?:3|three|[4-9])\s*days? (?:in )?ICU\b/i);
      m = mk("surg", "specialist", "Gen Surg MRP x 48 h (or >= 72 h ICU stay)", "Trauma / Gen Surg");
      m.reasons.push("Major / poly trauma: Gen Surg MRP x 48 h" + (icu ? " (>= 72 h ICU stay)" : "") + ", then transfer to House if stable with documented injuries, plan and verbal handover.");
      m.alerts.push("Before transfer to House: injuries documented, plan documented, verbal handover done.");
    } else if (nonop) {
      m = mk("surg", "house", "House MRP (after surgeon review)", "Gen Surg (dictated plan)");
      m.reasons.push("Non-operative / poor surgical candidate: House MRP after surgeon review and dictation.");
    } else if (likely) {
      m = mk("surg", "specialist", "Gen Surg MRP", "");
      m.reasons.push("Likely surgery: Gen Surg MRP.");
    } else {
      m = mk("surg", "conditional", "Gen Surg first call", "Gen Surg");
      m.reasons.push("Surgical ED admit: Gen Surg is the first call. Likely surgery = Gen Surg MRP; non-operative = House MRP after surgeon review and dictation.");
    }
    return m;
  };

  /* Eating disorder transfer-exclusion gates (any one present in the past week blocks House transfer). */
  var ED_GATES = [
    { id: "syncope", label: "Syncope", flag: /\b(syncop\w*|passed out|loss of consciousness)\b/i },
    { id: "dysrhythmia", label: "Dysrhythmia", flag: /\b(dysrhythmia|arrhythmia|torsades|ventricular tachy\w*|\bVT\b|\bVF\b|atrial fib\w*|\bAF\b|SVT|heart block|AV block|bradyarrhythmia)\b/i },
    { id: "qtc", label: "QTc > 450 ms", num: "QTc", test: function (x) { return x > 450; }, fmt: function (x) { return "QTc " + x + " ms"; } },
    { id: "brady", label: "Symptomatic bradycardia < 40 bpm", num: "HR", pick: "min", test: function (x) { return x < 40; }, fmt: function (x) { return "HR " + x + " (confirm symptomatic)"; } },
    { id: "orthostatic", label: "Symptomatic orthostatics (HR rise > 40 or SBP drop > 20)", special: "orthostatic" },
    { id: "k", label: "K < 2.7", num: "K", pick: "min", test: function (x) { return x < 2.7; }, fmt: function (x) { return "K " + x; } },
    { id: "hco3", label: "HCO3 > 35", num: "HCO3", pick: "max", test: function (x) { return x > 35; }, fmt: function (x) { return "HCO3 " + x; } },
    { id: "na", label: "Na < 125", num: "Na", pick: "min", test: function (x) { return x < 125; }, fmt: function (x) { return "Na " + x; } },
    { id: "po4", label: "PO4 < 0.4", num: "PO4", pick: "min", test: function (x) { return x < 0.4; }, fmt: function (x) { return "PO4 " + x; } },
    { id: "glu", label: "Glucose < 4.0", num: "Glu", pick: "min", test: function (x) { return x < 4.0; }, fmt: function (x) { return "glucose " + x; } },
    { id: "temp", label: "Temp < 35 C", num: "Temp", pick: "min", test: function (x) { return x < 35; }, fmt: function (x) { return "temp " + x + " C"; } }
  ];

  function edGates(c) {
    return ED_GATES.map(function (g) {
      var r = { id: g.id, label: g.label, status: "na", value: PH };
      if (g.flag) { if (c.has(g.flag)) { r.status = "hit"; r.value = "documented"; } return r; }
      if (g.special === "orthostatic") {
        var hr = /orthostat\w*[^.\n]{0,60}?(?:HR|heart rate|pulse)[^\d\n]{0,12}(\d{2,3})/i.exec(c.text), sb = /orthostat\w*[^.\n]{0,80}?(?:SBP|systolic|BP)[^\d\n]{0,18}(?:drop|decrease|down|fall)[^\d\n]{0,8}(\d{2,3})/i.exec(c.text) || /(?:SBP|systolic)[^\d\n]{0,6}(?:drop|decrease|fall)[^\d\n]{0,8}(\d{2,3})/i.exec(c.text);
        var dh = hr ? parseInt(hr[1], 10) : null, ds = sb ? parseInt(sb[1], 10) : null;
        if ((dh != null && dh > 40) || (ds != null && ds > 20)) { r.status = "hit"; r.value = (dh != null ? "HR +" + dh : "") + (dh != null && ds != null ? ", " : "") + (ds != null ? "SBP -" + ds : "") + " (confirm symptomatic)"; }
        else if (dh != null || ds != null) { r.status = "ok"; r.value = (dh != null ? "HR +" + dh : "") + (dh != null && ds != null ? ", " : "") + (ds != null ? "SBP -" + ds : ""); }
        else if (c.has(/\borthostatic (?:hypotension|symptoms|dizz\w*|presyncope)\b/i)) { r.status = "hit"; r.value = "documented"; }
        return r;
      }
      var v = c.vals(g.num);
      if (v.v.length) { var x = g.pick === "max" ? v.max : v.min; if (g.num === "QTc") x = v.max; r.status = g.test(x) ? "hit" : "ok"; r.value = g.fmt(x); }
      return r;
    });
  }

  EVAL.ed = function (c) {
    if (!c.has(/\b(anorexia|bulimi\w*|eating disorder|AN-?R\b|AN-?BP\b|ARFID|refeeding|restrictive eating)\b/i)) return null;
    var vgh = c.site !== "RJH";
    var m = mk("ed", "specialist", vgh ? "GIM MRP (+ Dietitian & Psych Liaison)" : "CTU MRP (+ Psych Dr. Blashko & Dietitian Crystal Frost)", "St. Paul's 24 h on-call Eating Disorder IM");
    m.gates = edGates(c);
    var hits = m.gates.filter(function (g) { return g.status === "hit"; });
    m.reasons.push("Eating disorder admission: " + (vgh ? "VGH = GIM MRP with Dietitian + Psych Liaison." : "RJH = CTU MRP with Psych (Dr. Blashko) + Dietitian (Crystal Frost)."));
    if (hits.length) m.alerts.push("House transfer (day 7-10) BLOCKED: " + hits.map(function (g) { return g.label + " [" + g.value + "]"; }).join("; ") + ".");
    else m.alerts.push("House transfer (day 7-10) only if clear of refeeding risk with NONE of the exclusions in the past week" + (m.gates.some(function (g) { return g.status === "na"; }) ? " (" + m.gates.filter(function (g) { return g.status === "na"; }).length + " gate values not found: " + PH + ")." : "."));
    return m;
  };

  /* ---------------------------------------------------------------- public API */
  function evaluate(input, site, now) {
    site = site === "RJH" ? "RJH" : "VGH";
    var c = makeCtx(input || {}, site, now || new Date()), out = [];
    AGREEMENTS.forEach(function (a) {
      var m = null;
      try { m = EVAL[a.id](c); } catch (e) { if (root.console) console.error("MRP " + a.id, e); }
      if (!m) return;
      m.badgeInfo = BADGES[m.badge];
      m.contacts = visibleContacts(a, site);
      out.push(m);
    });
    out.sort(function (x, y) { return BADGES[x.badge].rank - BADGES[y.badge].rank; });
    return { site: site, matches: out };
  }

  function visibleContacts(a, site) { return a.contacts.filter(function (k) { return !k.site || k.site === site; }); }
  function visibleRules(a, site) { return a.rules.filter(function (r) { return !r.site || !site || site === "Both" || r.site === site; }); }

  /* Text for the "+ Insert Transfer/Consult Questions" button: the match's checklists / questions. No identifiers. */
  function insertText(id, match, site) {
    var a = byId[id]; if (!a) return "";
    var lists = (match && match.lists) || a.lists, lines = ["MRP / consult - " + a.name + " (" + (site || "VGH") + ")"];
    if (match) lines.push("MRP: " + match.mrp + (match.consult ? " | Consult: " + match.consult : ""));
    lists.forEach(function (lid) {
      var l = CHECKLISTS[lid]; if (!l) return;
      lines.push("", l.title + ":");
      l.items.forEach(function (it, i) { lines.push(l.kind === "checklist" ? "[ ] " + (i + 1) + ". " + it : "- " + it); });
    });
    if (match && match.gates && match.gates.length) {
      lines.push("", "Transfer exclusions (past week):");
      match.gates.forEach(function (g) { lines.push("[" + (g.status === "hit" ? "X" : g.status === "ok" ? "ok" : " ") + "] " + g.label + ": " + g.value); });
    }
    return lines.join("\n");
  }

  function haystack(a) {
    return [a.name, a.short, a.words.join(" "), a.rules.map(function (r) { return r.t; }).join(" "), a.contacts.map(function (k) { return k.label + " " + (k.value || ""); }).join(" "),
      a.lists.map(function (l) { return CHECKLISTS[l] ? CHECKLISTS[l].title + " " + CHECKLISTS[l].items.join(" ") : ""; }).join(" ")].join(" ").toLowerCase();
  }
  /* Drawer search: query words must all appear (AND); specialty = id or ""; site = VGH | RJH | Both */
  function search(query, specialty, site) {
    var q = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
    return AGREEMENTS.filter(function (a) {
      if (specialty && a.id !== specialty) return false;
      var h = haystack(a);
      return q.every(function (w) { return h.indexOf(w) >= 0; });
    }).map(function (a) { return { agreement: a, rules: visibleRules(a, site), contacts: site === "Both" ? a.contacts : visibleContacts(a, site) }; });
  }

  /* ---------------------------------------------------------------- string renderers (no DOM) */
  var CSS = ".mrp-bn{border:1px solid #b9c7d6;border-radius:8px;margin:0 0 10px;background:#f6f9fc}.mrp-bn>summary{cursor:pointer;padding:6px 10px;font-weight:700;font-size:13px;color:#1f4e79}.mrp-body{padding:2px 10px 8px}"
    + ".mrp-row{border-left:4px solid #999;background:#fff;border-radius:4px;padding:5px 8px;margin:5px 0;font-size:12.5px}.mrp-row.house{border-color:#2e8b57}.mrp-row.spec{border-color:#1f6fb2}.mrp-row.cond{border-color:#d9a21b}.mrp-row.redir{border-color:#c0392b}"
    + ".mrp-badge{display:inline-block;border-radius:10px;padding:1px 8px;font-size:11px;font-weight:700;margin-right:6px;color:#fff;vertical-align:1px}.mrp-badge.house{background:#2e8b57}.mrp-badge.spec{background:#1f6fb2}.mrp-badge.cond{background:#b8860b}.mrp-badge.redir{background:#c0392b}"
    + ".mrp-alert{color:#9a3412;font-weight:600;margin:3px 0 0}.mrp-sub{margin:4px 0 0;border:0;background:transparent}.mrp-sub>summary{padding:1px 0;font-size:12px;font-weight:600;color:#1f4e79}.mrp-sub ul{margin:3px 0 3px 16px;padding:0}.mrp-ct{font-size:12px;margin:2px 0}"
    + ".mrp-btn{font-size:11.5px;padding:2px 9px;border:1px solid #1f6fb2;border-radius:10px;background:#fff;color:#1f4e79;cursor:pointer;margin:3px 4px 0 0}.mrp-site{display:inline-flex;border:1px solid rgba(255,255,255,.55);border-radius:6px;overflow:hidden}.mrp-site button{border:0;border-radius:0;background:transparent;color:inherit;padding:2px 8px;cursor:pointer}.mrp-site button.on{background:#fff;color:#1f4e79;font-weight:700}"
    + "#mrpDrawer{position:fixed;top:0;right:0;bottom:0;width:min(540px,100vw);background:#fff;color:#222;box-shadow:-4px 0 18px rgba(0,0,0,.25);z-index:9000;display:flex;flex-direction:column}#mrpDrawer.hidden{display:none}"
    + ".mrp-dh{display:flex;gap:8px;align-items:center;padding:8px 12px;background:#1f4e79;color:#fff;font-weight:700}.mrp-dh button{margin-left:auto;background:transparent;border:0;color:#fff;font-size:20px;cursor:pointer}.mrp-dc{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px;border-bottom:1px solid #ddd}.mrp-dc input{flex:1 1 180px;padding:4px 8px}.mrp-dl{overflow:auto;padding:8px 12px;flex:1}"
    + ".mrp-dl details{margin:0 0 8px;border:1px solid #cfd8e3;border-radius:6px;background:#fff}.mrp-dl summary{padding:6px 10px;font-weight:700;cursor:pointer}.mrp-db{padding:2px 10px 8px;font-size:12.5px}.mrp-rl{margin:4px 0}";

  function contactHtml(k) {
    var v = k.value;
    if (v === null) return '<div class="mrp-ct"><b>' + esc(k.label) + ":</b> " + PH + " (number not supplied)</div>";
    if (!v) return '<div class="mrp-ct"><b>' + esc(k.label) + "</b></div>";
    var link = k.kind === "fax" || k.kind === "pager" ? esc(v) : '<a href="tel:' + esc(v.replace(/[^\d+]/g, "")) + '">' + esc(v) + "</a>";
    return '<div class="mrp-ct"><b>' + esc(k.label) + ":</b> " + link + " <span style=\"color:#666\">(" + esc(k.kind) + ")</span></div>";
  }

  function bannerHtml(result, hasNote) {
    var site = result.site, n = result.matches.length;
    var h = '<details class="mrp-bn" open><summary>MRP &amp; Consult Guidance (' + esc(site) + ") " + (n ? "- " + n + " agreement" + (n > 1 ? "s" : "") + " flagged" : "") + "</summary><div class=\"mrp-body\">";
    if (!n) h += '<div style="font-size:12px;color:#666">' + (hasNote ? "No specialty agreement keywords detected in this note." : "Paste an admission note: matching MRP agreements will appear here.") + " Use <b>MRP Rules</b> in the toolbar to look up any agreement.</div>";
    result.matches.forEach(function (m) {
      var b = BADGES[m.badge];
      h += '<div class="mrp-row ' + b.cls + '"><span class="mrp-badge ' + b.cls + '">' + esc(b.label) + "</span><b>" + esc(m.name) + "</b>: MRP = " + esc(m.mrp) + (m.consult ? " &middot; Consult = " + esc(m.consult) : "");
      m.alerts.forEach(function (a) { h += '<div class="mrp-alert">&#9888; ' + esc(a) + "</div>"; });
      h += '<details class="mrp-sub"><summary>Why, gates &amp; contacts</summary><ul>' + m.reasons.map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("") + "</ul>";
      if (m.gates.length) h += '<div style="font-size:12px">' + m.gates.map(function (g) { return '<span style="margin-right:8px;color:' + (g.status === "hit" ? "#b91c1c" : g.status === "ok" ? "#166534" : "#666") + '">' + (g.status === "hit" ? "&#10007; " : g.status === "ok" ? "&#10003; " : "&middot; ") + esc(g.label) + ": " + esc(g.value) + "</span>"; }).join("") + "</div>";
      h += m.contacts.map(contactHtml).join("") + "</details>";
      h += '<button class="mrp-btn" type="button" onclick="mrpInsert(\'' + esc(m.id) + '\')" title="Insert the checklist / questions into today\'s note">+ Insert Transfer/Consult Questions</button>';
      h += '<button class="mrp-btn" type="button" onclick="mrpOpen(\'' + esc(m.id) + '\')">Open rules</button></div>';
    });
    return h + "</div></details>";
  }

  function drawerListHtml(query, specialty, site) {
    var res = search(query, specialty, site), open = res.length === 1 || !!String(query || "").trim();
    if (!res.length) return '<div style="color:#666;padding:8px">No agreement matches. Try another word, or clear the specialty filter.</div>';
    return res.map(function (r) {
      var a = r.agreement;
      var h = '<details' + (open ? " open" : "") + "><summary>" + esc(a.name) + ' <span style="font-weight:400;color:#666;font-size:12px">' + esc(a.sites) + "</span></summary><div class=\"mrp-db\">";
      r.rules.forEach(function (x) { var b = BADGES[x.b]; h += '<div class="mrp-rl"><span class="mrp-badge ' + b.cls + '">' + esc(b.label) + "</span>" + (x.site ? "<b>" + esc(x.site) + ":</b> " : "") + esc(x.t) + "</div>"; });
      if (r.contacts.length) h += "<details><summary>Phone / pager / fax</summary><div class=\"mrp-db\">" + r.contacts.map(contactHtml).join("") + "</div></details>";
      a.lists.forEach(function (lid) {
        var l = CHECKLISTS[lid]; if (!l) return;
        h += "<details><summary>" + esc(l.title) + "</summary><div class=\"mrp-db\"><ul style=\"margin:0 0 0 16px;padding:0\">" + l.items.map(function (it) { return "<li>" + esc(it) + "</li>"; }).join("") + "</ul></div></details>";
      });
      h += '<button class="mrp-btn" type="button" onclick="mrpInsert(\'' + esc(a.id) + "',true)\">+ Insert Transfer/Consult Questions</button></div></details>";
      return h;
    }).join("");
  }

  var API = {
    SITES: SITES, BADGES: BADGES, AGREEMENTS: AGREEMENTS, CHECKLISTS: CHECKLISTS, ED_GATES: ED_GATES, GIM_GATES: GIM_GATES, GI_GATES: GI_GATES, CSS: CSS,
    evaluate: evaluate, search: search, insertText: insertText, bannerHtml: bannerHtml, drawerListHtml: drawerListHtml, visibleRules: visibleRules, visibleContacts: visibleContacts, esc: esc,
    byId: function (id) { return byId[id]; }
  };
  root.MRP = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : this);
