/* OpenEvidence hand-off helpers: zero-PHI question builder + admission note scrubber (window.HTOE + module.exports for Node tests).
   Pure text functions: they run in this browser only and never touch the network. The page that uses them shows the result for human
   review before anything is copied. Pattern-based scrubbing is NOT a guarantee: a person must read the text first.
   buildDeidentifiedOEQuery({ problem, labs, pmhx, meds, meta })  one short clinical question from a diagnosis title, rounded labs and generic tags only
   scrubAdmissionNoteForOE(rawText, meta, { stripSocial })        de-identified vignette; meta = { name, first, last, mrn, fin, phn, dob, room, phone, cell, address, extraNames[] } */
(function (root) {
  "use strict";
  var OE_URL = "https://www.openevidence.com/", RED = "[REDACTED]";
  var MON = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
  var esc = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  var cap = function (s) { return /^[A-Z]/.test(s || ""); };

  /* ---------- 1. generic clinical tags (whitelist: nothing patient-specific can come through) ---------- */
  var COMORB = [
    [/\b(ckd|chronic kidney|renal insufficiency|esrd|dialysis|hemodialysis)\b/i, "CKD"], [/\b(htn|hypertension)\b/i, "hypertension"],
    [/\b(t2dm|type 2 diab|niddm|diabetes)\b/i, "diabetes"], [/\b(chf|heart failure|hfref|hfpef|cardiomyopathy)\b/i, "heart failure"],
    [/\b(afib|a-?fib|atrial fibrillation|atrial flutter)\b/i, "atrial fibrillation"], [/\b(cad|coronary artery|ischemic heart|mi\b|myocardial infarction|cabg|pci)\b/i, "coronary artery disease"],
    [/\b(copd|emphysema|chronic bronchitis)\b/i, "COPD"], [/\basthma\b/i, "asthma"], [/\b(stroke|cva|tia)\b/i, "prior stroke/TIA"],
    [/\b(cirrhosis|esld|portal hypertension)\b/i, "cirrhosis"], [/\b(cancer|carcinoma|malignan|lymphoma|leuk[a]?emia|myeloma|metasta)/i, "cancer"],
    [/\bdementia|alzheimer/i, "dementia"], [/\b(obes|bmi\s*(?:>|≥)\s*3\d)/i, "obesity"], [/\b(osa|sleep apnea)\b/i, "sleep apnea"],
    [/\bhypothyroid/i, "hypothyroidism"], [/\b(pvd|pad|peripheral (?:arter|vascular))/i, "peripheral vascular disease"], [/\bgout\b/i, "gout"],
    [/\b(depress|anxiety|bipolar|schizophren)/i, "psychiatric illness"], [/\b(transplant)\b/i, "transplant"], [/\b(hiv)\b/i, "HIV"],
    [/\b(ibd|crohn|ulcerative colitis)\b/i, "IBD"], [/\b(anemia)\b/i, "anemia"], [/\b(osteoporosis)\b/i, "osteoporosis"], [/\b(seizure|epilepsy)\b/i, "seizure disorder"]
  ];
  var REGIMEN = [
    [/\b(apixaban|eliquis|rivaroxaban|xarelto|dabigatran|edoxaban|warfarin|coumadin)\b/i, "anticoagulant"], [/\b(aspirin|asa|clopidogrel|plavix|ticagrelor|prasugrel)\b/i, "antiplatelet"],
    [/\b\w*pril\b/i, "ACE inhibitor"], [/\b\w*sartan\b/i, "ARB"], [/\b(sacubitril|entresto)\b/i, "ARNI"], [/\b(metoprolol|bisoprolol|carvedilol|atenolol|nadolol|propranolol)\b/i, "beta-blocker"],
    [/\b(empagliflozin|dapagliflozin|canagliflozin|jardiance|forxiga)\b/i, "SGLT2 inhibitor"], [/\b(spironolactone|eplerenone|finerenone)\b/i, "MRA"],
    [/\b(furosemide|lasix|torsemide|bumetanide)\b/i, "loop diuretic"], [/\b(hydrochlorothiazide|hctz|chlorthalidone|indapamide|metolazone)\b/i, "thiazide diuretic"],
    [/\binsulin\b/i, "insulin"], [/\bmetformin\b/i, "metformin"], [/\b(gliclazide|glyburide|glimepiride)\b/i, "sulfonylurea"], [/\b(semaglutide|liraglutide|dulaglutide|ozempic)\b/i, "GLP-1 agonist"],
    [/\b(atorvastatin|rosuvastatin|simvastatin|pravastatin)\b/i, "statin"], [/\b(prednisone|prednisolone|dexamethasone|methylprednisolone|hydrocortisone)\b/i, "corticosteroid"],
    [/\b(amiodarone|digoxin|diltiazem|verapamil)\b/i, "rate/rhythm agent"], [/\b(amlodipine|nifedipine)\b/i, "calcium-channel blocker"],
    [/\b(oxycodone|morphine|hydromorphone|fentanyl|tramadol|codeine)\b/i, "opioid"], [/\b(lorazepam|diazepam|clonazepam|zopiclone|alprazolam)\b/i, "benzodiazepine/Z-drug"],
    [/\b(tacrolimus|mycophenolate|cyclosporine|azathioprine|methotrexate)\b/i, "immunosuppressant"], [/\b(pantoprazole|omeprazole|esomeprazole|lansoprazole)\b/i, "PPI"],
    [/\b(levothyroxine)\b/i, "thyroid replacement"], [/\b(nsaid|ibuprofen|naproxen|celecoxib)\b/i, "NSAID"]
  ];
  function tags(list, rules, max) {
    var out = [];
    (list || []).forEach(function (s) { rules.forEach(function (r) { if (r[0].test(String(s)) && out.indexOf(r[1]) < 0) out.push(r[1]); }); });
    return out.slice(0, max || 8);
  }
  var comorbidityTags = function (list) { return tags(list, COMORB, 8); };
  var regimenTags = function (list) { return tags(list, REGIMEN, 8); };

  /* ---------- 2. rounded labs ---------- */
  function roundTo(v, step) { return Math.round(v / step) * step; }
  function trim(n) { return String(Math.round(n * 100) / 100); }
  // labs: { eGFR, Cr, K, correctedCa, Na }, each a number or { value, unit }
  function roundLab(name, lab) {
    var v = lab && typeof lab === "object" ? parseFloat(lab.value) : parseFloat(lab), u = lab && typeof lab === "object" ? String(lab.unit || "") : "";
    if (!isFinite(v)) return "";
    switch (name) {
      case "eGFR": return "eGFR ~" + roundTo(v, 5) + " mL/min/1.73 m\u00b2";
      case "Cr": return /mg/i.test(u) ? "creatinine ~" + trim(roundTo(v, 0.1)) + " mg/dL" : "creatinine ~" + roundTo(v, 10) + " \u00b5mol/L";
      case "K": return "K " + (Math.round(v * 10) / 10).toFixed(1) + " mmol/L";
      case "correctedCa": return "corrected Ca ~" + trim(roundTo(v, 0.05)) + " mmol/L";
      case "Na": return "Na " + Math.round(v) + " mmol/L";
    }
    return "";
  }

  /* ---------- 3. text scrubber ---------- */
  var HOSPITAL = new RegExp("\\b(?:Royal Jubilee|RJH|Victoria General|VGH|Nanaimo Regional(?: General)?|NRGH|Cowichan District|Saanich Peninsula|Lady Minto|West Coast General|Comox Valley|Campbell River|Port Hardy|Island Health|Vancouver General|St\\.? Paul['\u2019]?s|Lions Gate|Surrey Memorial|Royal Columbian|Kelowna General|Vernon Jubilee|Penticton Regional|Royal Inland|Chilliwack General|Abbotsford Regional|BC Cancer(?: Agency)?|Vancouver Island Centre|Victoria Hospice|Mount St\\.? Joseph|Eagle Ridge|Peace Arch|Delta Hospital|Ridge Meadows|Burnaby Hospital)\\b|\\b[A-Z][A-Za-z'.\u2019-]*(?:\\s+[A-Z][A-Za-z'.\u2019-]*){0,3}\\s+(?:Hospital|Health Cent(?:re|er)|Medical Cent(?:re|er)|Health Unit|Care Home|Care Facility|Lodge|Manor|Villa)\\b", "g");
  var FAMILY = "wife|husband|spouse|partner|son|daughter|mother|father|mom|dad|sister|brother|niece|nephew|grandson|granddaughter|daughter-in-law|son-in-law|friend|neighbou?r|caregiver|care ?giver|NOK|SDM|next of kin|power of attorney|POA|representative|guardian|roommate|landlord|girlfriend|boyfriend|fianc[e\u00e9]e?";
  var CLIN = "RN|NP|MD|PA|RT|SW|MSW|RPh|PharmD|nurse|physician|pharmacist|resident|attending|hospitalist|cardiologist|nephrologist|surgeon|intensivist|PCP|GP|family doctor|family physician|therapist|physio|physiotherapist|social worker|case manager|doctor";
  var STOP = {}; "a an and are as at by for from has have he her his in is it its lives living of on or she that the their they to was were who with who's phone cell home work mobile contact emergency notes note plan assessment review exam signed orders consult consultant resident team service history hx present presented presents reports states denies wants would will can does did not no yes per via x".split(" ").forEach(function (w) { STOP[w] = 1; });

  function flexDigits(s) { var d = String(s).replace(/\D/g, ""); return d.length >= 4 ? new RegExp(d.split("").map(esc).join("[\\s\\-.]*"), "g") : null; }
  function ageText(n, sex) {
    n = parseInt(n, 10); var s = sex ? ", " + ({ man: "male", woman: "female", gentleman: "male", lady: "female", m: "male", f: "female" }[sex.toLowerCase()] || sex.toLowerCase()) : "";
    if (!isFinite(n)) return RED;
    if (n < 2) return "infant" + s;
    if (n < 18) return "pediatric patient" + s;
    return "adult in their " + Math.min(90, Math.floor(n / 10) * 10) + "s" + s;
  }
  function nameWords(meta) {
    var out = [];
    [meta.name, meta.first, meta.last].concat(meta.extraNames || []).forEach(function (x) {
      String(x || "").split(/[\s,;/()]+/).forEach(function (w) { w = w.replace(/^[^A-Za-z]+|[^A-Za-z'\u2019-]+$/g, ""); if (w.length >= 2 && !STOP[w.toLowerCase()] && out.indexOf(w.toLowerCase()) < 0) out.push(w.toLowerCase()); });
    });
    return out;
  }

  // Remove the Social History block: from its heading to the next recognised section heading
  var HEADING = /^\s*(?:#{1,6}\s*)?(?:hpi|history of present illness|presenting complaint|cc|chief complaint|reason for admission|pmh|pmhx|past medical(?: history)?|past surgical(?: history)?|psh|medications?|home medications?|meds|allerg(?:y|ies)|family (?:history|hx)|fhx|fh|ros|review of systems|physical exam(?:ination)?|exam|vitals?|labs?|investigations?|imaging|ecg|assessment|impression|plan|a\/p|problem list|code status|disposition|diagnosis|dx|hospital course|summary|one[- ]liner)\b[^\n]{0,40}$/i;
  var SOCIAL = /^\s*(?:#{1,6}\s*)?(?:social(?:\s+(?:history|hx|situation))?|sh|living situation|substance use|lifestyle)\b\s*[:\-–]?/i;
  function stripSocialSection(text) {
    var ls = String(text).split("\n"), out = [], skipping = false;
    ls.forEach(function (line) {
      if (SOCIAL.test(line) && !/^\s*sh\s+\w/i.test(line)) { skipping = true; return; }
      if (skipping && (HEADING.test(line) || /^\s*#{1,6}\s+\S/.test(line))) skipping = false;
      if (!skipping) out.push(line);
    });
    return out.join("\n");
  }

  function scrubText(text, meta, opts) {
    meta = meta || {}; opts = opts || {};
    var t = String(text == null ? "" : text), R = function (re, fn) { t = t.replace(re, fn || RED); };
    // identifiers of this patient (from the chart header)
    [meta.mrn, meta.fin, meta.phn].forEach(function (x) { var re = flexDigits(x); if (re) R(re); });
    if (meta.dob) { var rd = flexDigits(meta.dob); if (rd) R(rd); if (String(meta.dob).length >= 6) R(new RegExp(esc(String(meta.dob)), "g")); }
    [meta.phone, meta.cell].forEach(function (x) { var re = flexDigits(x); if (re) R(re); });
    if (meta.room && String(meta.room).trim().length >= 2) R(new RegExp("\\b" + esc(String(meta.room).trim()) + "\\b", "gi"));
    String(meta.address || "").split(/[,;\n]/).forEach(function (part) { part = part.trim(); if (part.length >= 5) R(new RegExp(esc(part), "gi")); });
    // names with a title or credential
    R(/\b(?:Drs?|Doctor|Prof(?:essor)?|Mr|Mrs|Ms|Miss|Mx)\.?\s+[A-Z][A-Za-z'\u2019-]+(?:\s+[A-Z][A-Za-z'\u2019-]+){0,2}/g);
    R(/\b[A-Z][a-z'\u2019-]+(?:\s+[A-Z][a-z'\u2019-]+)?,?\s+(?:MD|M\.D\.|RN|NP|PA-C|RT|PT|OT|LPN|MSW|RPh|PharmD|DO|FRCPC)\b/g);
    // role followed by a name: "wife Mary", "daughter: Jane Smith", "PCP is Dr..." ; "Mark's wife"
    R(new RegExp("\\b(" + FAMILY + "|" + CLIN + ")\\b(\\s*(?:is|was|named|called|name|:|-|\u2013|,|\\()\\s*|\\s+)([A-Za-z'\u2019-]+)(\\s+[A-Za-z'\u2019-]+)?", "gi"), function (m, role, sep, n1, n2) {
      if (!cap(n1) || STOP[n1.toLowerCase()]) return m;
      var second = n2 && cap(n2.trim()) && !STOP[n2.trim().toLowerCase()] ? "" : (n2 || "");
      return role + sep.replace(/\($/, "") + RED + second;
    });
    R(new RegExp("\\b([A-Z][a-z'\u2019-]+)['\u2019]s\\s+(?=(?:" + FAMILY + ")\\b)", "g"), RED + "'s ");
    // this patient's own name words and recorded family / contact names
    nameWords(meta).forEach(function (w) { R(new RegExp("\\b" + esc(w) + "(?:['\u2019]s)?\\b", "gi")); });
    // places
    R(HOSPITAL);
    R(/\b(?:room|rm|bed)\s*(?:#|no\.?|number)?\s*[:\-]?\s*[A-Za-z]?\d{1,4}[A-Za-z]?\b/gi);
    // contact details
    R(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g);
    R(/(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\b\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g);
    R(/\b\d{3}-\d{4}\b/g);
    R(/\b9\d{3}[\s-]?\d{3}[\s-]?\d{3}\b/g);
    R(/\b[A-Z]\d[A-Z][\s-]?\d[A-Z]\d\b/g);
    // exact dates
    R(/\b\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2}\b/g);
    R(new RegExp("\\b" + MON + "\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?\\b", "gi"));
    R(new RegExp("\\b\\d{1,2}(?:st|nd|rd|th)?\\s+" + MON + "\\.?(?:,?\\s+\\d{4})?\\b", "gi"));
    R(/\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/g);
    // exact ages -> decade
    R(/\b(\d{1,3})[\s-]*(?:yo|y\/o|y\.o\.?|yrs?[\s-]*old|years?[\s-]*old)\b(?:\s*,?\s*(male|female|man|woman|gentleman|lady|m|f)\b)?/gi, function (m, n, sx) { return ageText(n, sx); });
    R(/\b(\d{2})\s?(M|F)\b(?![a-z])/g, function (m, n, sx) { return ageText(n, sx); });
    R(/\bage[d]?\s*[:\-]?\s*(\d{1,3})\b/gi, function (m, n) { return ageText(n); });
    R(/(?:\[REDACTED\][\s,;]*){2,}/g, RED + " ");
    return t;
  }

  function scrubAdmissionNoteForOE(rawText, patientMeta, opts) {
    opts = opts || {}; var t = String(rawText == null ? "" : rawText);
    if (opts.stripSocial !== false) t = stripSocialSection(t);   // default on
    t = scrubText(t, patientMeta, opts);
    return t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  var countRedactions = function (t) { return (String(t).match(/\[REDACTED\]/g) || []).length; };

  /* ---------- 4. single-topic question ---------- */
  function buildDeidentifiedOEQuery(o) {
    o = o || {};
    var problem = scrubText(String(o.problem || "").replace(/\s+/g, " ").trim(), o.meta || {}).replace(/\b\d{4,}\b/g, "").replace(/\s*\[REDACTED\]\s*/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!problem) problem = "[diagnosis]";
    var labs = o.labs || {}, lab = ["eGFR", "Cr", "K", "correctedCa", "Na"].map(function (k) { return roundLab(k, labs[k]); }).filter(Boolean);
    var co = comorbidityTags(o.pmhx), rx = regimenTags(o.meds), L = [];
    L.push("Clinical question (adult inpatient, internal medicine): what is the current evidence-based management of " + problem + "?");
    if (lab.length) L.push("Relevant labs: " + lab.join(", ") + ".");
    if (co.length) L.push("Comorbidities: " + co.join(", ") + ".");
    if (rx.length) L.push("Current medication classes: " + rx.join(", ") + ".");
    L.push("Please include dose adjustments for the renal function and electrolytes above, important drug interactions, and cite the guidelines or trials.");
    return L.join("\n");
  }

  var api = { OE_URL: OE_URL, buildDeidentifiedOEQuery: buildDeidentifiedOEQuery, scrubAdmissionNoteForOE: scrubAdmissionNoteForOE, scrubText: scrubText, stripSocialSection: stripSocialSection,
    roundLab: roundLab, comorbidityTags: comorbidityTags, regimenTags: regimenTags, countRedactions: countRedactions, RED: RED };
  root.HTOE = api; root.buildDeidentifiedOEQuery = buildDeidentifiedOEQuery; root.scrubAdmissionNoteForOE = scrubAdmissionNoteForOE;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
