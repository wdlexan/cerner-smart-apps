/* Per-tab settings for the notebook bridge (window.NBModules + module.exports for Node tests). Needs js/nb-bridge.js first.
   For each tab: the problem heading its plan lines go under in today's Daily note, and the "From the Rounding notebook" factors it highlights (read straight from
   rounding-notebook-v1: admission note, problem list, PMHx, meds, labs). Highlights only: they are keyword reads of the note, not criteria. Thresholds are unverified.
   NBModules.mount(key, { onUpdate }) puts the card at the top of the tab; NBModules.button(key, getBullets) builds the "Insert Plan into Daily Note" button. */
(function (root) {
  "use strict";
  var NB = root.NBBridge || (typeof require === "function" ? require("./nb-bridge.js") : null);
  var F = function (id, label, rx, only) { return { id: id, label: label, rx: rx, only: only }; };
  var num = function (rx) { return rx; };
  /* labs chip: items = [label, lab-name regex, admission-text regex (1 capture), warn(v)] */
  function labsGet(items) {
    return function (ctx) {
      var parts = [], warn = false;
      items.forEach(function (it) { var r = NB.lab(ctx, it[1], it[2]); if (r) { parts.push(it[0] + " " + r.v + (r.unit ? " " + r.unit : "")); if (it[3] && it[3](r.v)) warn = true; } });
      return parts.length ? { text: parts.join(", "), warn: warn } : null;
    };
  }
  var lines = function (ctx, rx, keys, n) { var out = []; (keys || ["meds", "adm"]).forEach(function (k) { String(ctx.sec[k] || "").split("\n").forEach(function (l) { if (rx.test(l) && !NB.negatedAt(l, l.search(rx), l.search(rx) + 1)) { var s = l.trim().slice(0, 70); if (s && out.indexOf(s) < 0) out.push(s); } }); }); return out.slice(0, n || 3); };
  var present = function (ctx, names) { var have = [], miss = []; names.forEach(function (n) { (ctx.labs.some(function (l) { return n[1].test(l.name); }) || n[2] && n[2].test(ctx.sec.adm) ? have : miss).push(n[0]); }); return { have: have, miss: miss }; };

  /* Acute febrile / sepsis flag from the admission note and labs: T >= 38.0, HR > 100, SBP < 100, WBC > 12, lactate > 2.0, or pneumonia / sepsis / fever / rigors */
  function acuteFlag(ctx) {
    var why = [], t = ctx.sec.adm || "", m;
    if ((m = /\b(?:T(?:max|emp(?:erature)?)?|temp)\s*[:=]?\s*(3[89](?:\.\d)?|4[0-2](?:\.\d)?)\b/i.exec(t)) && +m[1] >= 38) why.push("T " + m[1]);
    if ((m = /\b(?:HR|heart rate|pulse)\s*[:=]?\s*(\d{2,3})\b/i.exec(t)) && +m[1] > 100) why.push("HR " + m[1]);
    if ((m = /\b(?:BP|SBP)\s*[:=]?\s*(\d{2,3})(?:\s*\/\s*\d{2,3})?/i.exec(t)) && +m[1] < 100 && +m[1] >= 40) why.push("SBP " + m[1]);
    var w = NB.lab(ctx, /^(?:wbc|white)/i, /\bWBC\s*[:=]?\s*(\d{1,3}(?:\.\d)?)/i); if (w && w.v > 12) why.push("WBC " + w.v);
    var l = NB.lab(ctx, /lact/i, /\blactate\s*[:=]?\s*(\d{1,2}(?:\.\d)?)/i); if (l && l.v > 2) why.push("lactate " + l.v);
    var k = NB.find(ctx, /\b(?:pneumonia|sepsis|septic|fever|febrile|rigors?)\b/i, ["probs", "adm", "today"]); if (k) why.push(k.match.toLowerCase());
    return why.length ? { text: "acute febrile / sepsis picture, " + why.join(", "), warn: true } : null;
  }
  /* stress scenario for the adrenal tab: id of the quick-selector chip, or "" */
  function stressScenario(ctx) {
    var known = NB.find(ctx, /\b(?:adrenal insufficiency|addison\w*|hypocortisolism|hypopituitarism|adrenalectomy)\b/i) || NB.find(ctx, /\b(?:prednisone|prednisolone|methylprednisolone|dexamethasone|hydrocortisone|fludrocortisone)\b/i, ["meds", "probs", "adm"]);
    if (!known) return "";
    var f = function (rx) { return NB.find(ctx, rx, ["probs", "adm", "today"]); };
    if (f(/\b(?:adrenal crisis|addisonian crisis|shock|hypotensi\w+|vasopressors?)\b/i) && !f(/\bseptic shock|sepsis\b/i)) return "crisis";
    if (f(/\b(?:septic shock|sepsis|bacteremia|bacteraemia)\b/i)) return "major";
    if (f(/\b(?:pneumonia|surgery|operative|ORIF|arthroplasty|hip fracture|laparotomy|resection|intubat\w+)\b/i)) return "moderate";
    if (f(/\b(?:fever|febrile|gastroenteritis|vomiting|diarrh\w+|infection|UTI|cellulitis)\b/i)) return "minor";
    return "";
  }
  var STRESS = { crisis: "adrenal crisis / shock", major: "major stress / sepsis", moderate: "moderate stress", minor: "minor stress" };

  var MODULES = {
    asplenia: { heading: "Asplenia", rx: /aspleni|splenect|spleen|OPSI|hyposplen/i, factors: [
      F("spleen", "No spleen documented", /\b(?:aspleni[ac]|splenectom\w*|no spleen|absent spleen|without a spleen|hyposplen\w*|howell[- ]?jolly\w*|sickle cell|HbSS)\b/i),
      F("pcv", "Pneumococcal vaccine", /\b(?:PCV\s?-?(?:13|15|20|21)|Prevnar\w*|Capvaxive|Pneumovax\w*|PPSV\s?-?23|PPV23)\b/i),
      F("acwy", "MenACWY vaccine", /\b(?:MenACWY|Menveo|MenQuadfi|Nimenrix)\b/i),
      F("menb", "MenB vaccine", /\b(?:MenB|Bexsero|Trumenba)\b/i),
      F("hib", "Hib vaccine", /\b(?:Hib|haemophilus influenzae type b)\b/i),
      F("standby", "Standby antibiotic", /\b(?:pill[- ]in[- ](?:the[- ])?pocket|standby (?:antibiotic|amoxicillin)|emergency (?:supply|antibiotic)|amoxicillin[- ]clavulan\w*|levofloxacin)\b/i),
      F("proph", "Daily penicillin", /\b(?:penicillin V|pen V|prophylactic (?:antibiotic|penicillin))\b/i),
      { id: "allergy", label: "Allergies", get: function (ctx) { var a = ctx.sec.allergy.trim() || ((/\ballerg\w*\s*[:\-]?\s*([^\n.]{3,70})/i.exec(ctx.sec.adm) || [])[1] || "").trim(); if (!a || /^(?:nkda|nka|none|no known)/i.test(a)) return null; return { text: a.slice(0, 70), warn: /penicillin|cephalosporin|ceftriaxone|sulfa|sulfonamide|quinolone|beta[- ]?lactam/i.test(a) }; } },
      { id: "acute", label: "Acute picture", get: acuteFlag }] },
    edr: { heading: "Eating disorder", rx: /eating disorder|anorexi|bulimi|ARFID|refeeding/i, factors: [
      F("dx", "Eating disorder documented", /\b(?:eating disorder|anorexia nervosa|bulimia(?: nervosa)?|ARFID|binge[- ]eating)\b/i),
      { id: "bmi", label: "BMI", get: function (ctx) { var m = /\bBMI\s*[:=]?\s*(\d{1,2}(?:\.\d)?)\b/i.exec(ctx.sec.adm); return m ? { text: m[1], warn: +m[1] < 15 } : null; } },
      { id: "lytes", label: "Refeeding electrolytes", get: labsGet([["K", /^(?:potassium|k)\b/i, /\b(?:K|potassium)\s*[:=]?\s*(\d\.\d)\b/, function (v) { return v < 3.5; }], ["Mg", /magnesium|^mg\b/i, /\b(?:Mg|magnesium)\s*[:=]?\s*(\d?\.\d{1,2})\b/, function (v) { return v < 0.7; }], ["PO4", /phosph/i, /\b(?:PO4|phos(?:phate)?)\s*[:=]?\s*(\d?\.\d{1,2})\b/, function (v) { return v < 0.8; }], ["glucose", /gluc/i, null, function (v) { return v < 3.5; }]]) },
      F("purge", "Purging or restriction", /\b(?:purg\w*|self[- ]induced vomiting|laxative\w*|diuretic (?:abuse|misuse)|restrict\w*|food refusal|poor (?:oral )?intake)\b/i),
      { id: "hr", label: "Heart rate", get: function (ctx) { var m = /\b(?:HR|heart rate|pulse)\s*[:=]?\s*(\d{2,3})\b/i.exec(ctx.sec.adm); return m ? { text: m[1], warn: +m[1] < 50 } : null; } },
      F("weight", "Weight loss", /\b(?:weight loss|lost \d+\s*(?:kg|lb|lbs|pounds)|wt loss)\b/i)] },
    dementia: { heading: "Cognitive impairment", rx: /dementia|cognitive|delirium|alzheimer|confusion|neurocognitive/i, factors: [
      F("dx", "Dementia or cognitive impairment", /\b(?:dementia|alzheimer\w*|lewy|frontotemporal|vascular cognitive|neurocognitive disorder|cognitive impairment|MCI)\b/i),
      F("delirium", "Delirium or acute confusion", /\b(?:delirium|acute confusion|encephalopathy)\b/i, ["probs", "adm", "today"]),
      { id: "moca", label: "Cognitive score", get: function (ctx) { var m = /\b(MoCA|MMSE)\s*[:=]?\s*(\d{1,2})\s*\/\s*(30)\b/i.exec(ctx.sec.adm + "\n" + ctx.sec.today); return m ? { text: m[1] + " " + m[2] + "/" + m[3] } : null; } },
      { id: "labs", label: "Workup labs", get: function (ctx) { var p = present(ctx, [["B12", /b12|cobalamin/i], ["TSH", /tsh|thyroid/i], ["folate", /folate/i], ["calcium", /calcium/i], ["glucose", /gluc/i], ["creatinine", /creat/i], ["sodium", /sodium|^na\b/i], ["Hgb", /h(?:a)?emoglobin|^hgb/i]]); return p.have.length ? { text: "have " + p.have.join(", ") + (p.miss.length ? "; missing " + p.miss.join(", ") : ""), warn: p.miss.length > 0 } : null; } },
      F("imaging", "Head imaging", /\b(?:CT head|head CT|CT brain|MRI brain|MR head|MRI head|neuroimaging)\b/i, ["imaging", "adm", "probs"]),
      F("meds", "Sedating or anticholinergic drugs", /\b(?:lorazepam|diazepam|clonazepam|alprazolam|zopiclone|zolpidem|oxybutynin|diphenhydramine|dimenhydrinate|amitriptyline|quetiapine|olanzapine|risperidone|haloperidol|hydroxyzine|gabapentin|morphine|hydromorphone|oxycodone|tramadol|codeine)\b/i, ["meds"])] },
    adrenal: { heading: "Adrenal insufficiency", rx: /adrenal|addison|steroid|hydrocortisone|cortisol/i, stress: stressScenario, factors: [
      F("dx", "Adrenal insufficiency documented", /\b(?:adrenal insufficiency|addison\w*|hypocortisolism|hypopituitarism|adrenalectomy|congenital adrenal hyperplasia)\b/i),
      { id: "home", label: "Steroid on the med list", get: function (ctx) { var l = lines(ctx, /\b(?:prednisone|prednisolone|methylprednisolone|dexamethasone|hydrocortisone|cortisone|fludrocortisone|budesonide)\b/i, ["meds"], 3); if (!l.length) { var f = NB.find(ctx, /\b(?:prednisone|prednisolone|dexamethasone|hydrocortisone|fludrocortisone)\b[^\n.]{0,40}/i, ["adm", "probs"]); if (f) l = [f.text]; } return l.length ? { text: l.join("; "), warn: true } : null; } },
      F("chronic", "Chronic steroid use", /\b(?:chronic steroids?|long[- ]term steroids?|steroid[- ]dependent|on prednisone)\b/i),
      { id: "stress", label: "Stress scenario", get: function (ctx) { var s = stressScenario(ctx); return s ? { text: STRESS[s], warn: s === "crisis" || s === "major" } : null; } },
      F("na", "Hyponatremia or hyperkalemia", /\b(?:hyponatr\w+|hyperkal\w+|hypoglyc\w+)\b/i)] },
    liver: { heading: "Cirrhosis", rx: /cirrho|liver|hepat|ascites|encephalopath|varic|MELD/i, factors: [
      F("dx", "Cirrhosis documented", /\b(?:cirrho\w*|decompensated liver|ESLD|end[- ]stage liver)\b/i),
      F("ascites", "Ascites", /(?<!malignant\s)\bascites\b/i),
      F("he", "Encephalopathy", /\b(?:hepatic encephalopathy|asterixis|lactulose|rifaximin)\b/i),
      F("varices", "Varices", /\b(?:varic\w*|variceal|banding|EVL)\b/i),
      F("sbp", "SBP", /\bspontaneous bacterial peritonitis\b|\bSBP\b(?!\s*[:=<>\d])/),
      F("etoh", "Alcohol", /\b(?:alcohol|etoh)\b/i),
      { id: "meld", label: "MELD inputs", get: labsGet([["bili", /bili/i, /\b(?:T\.?\s?bili|bilirubin)\s*[:=]?\s*(\d{1,3})\b/i, function (v) { return v > 50; }], ["INR", /\binr\b/i, /\bINR\s*[:=]?\s*(\d(?:\.\d{1,2})?)\b/i, function (v) { return v > 1.5; }], ["Cr", /creat/i, /\b(?:Cr|creat\w*)\s*[:=]?\s*(\d{2,4})\b/i, function (v) { return v > 133; }], ["Na", /^(?:sodium|na)\b/i, /\b(?:Na|sodium)\s*[:=]?\s*(\d{3})\b/, function (v) { return v < 130; }], ["albumin", /albumin/i, null, function (v) { return v < 28; }]]) }] },
    sbo: { heading: "Small bowel obstruction", rx: /obstruct|SBO|ileus|volvulus|small bowel/i, factors: [
      F("dx", "Obstruction documented", /\b(?:small[- ]bowel obstruction|SBO|bowel obstruction|ileus|volvulus|obstruct\w*)\b/i),
      F("surg", "Prior surgery or hernia", /\b(?:laparotomy|adhesi\w*|hernia|resection|colectomy|hysterectomy|appendectomy|abdominal surgery)\b/i),
      F("ng", "NG tube", /\b(?:NG tube|NGT|nasogastric)\b/i),
      F("vomit", "Vomiting", /\b(?:vomit\w*|emesis)\b/i),
      F("bowel", "Flatus / last bowel movement", /\b(?:obstipation|flatus|last BM|last bowel movement)\b/i),
      F("ct", "Worrying imaging words", /\b(?:transition point|closed[- ]loop|pneumatosis|free air|mesenteric (?:swirl|edema)|bowel wall (?:thickening|enhancement))\b/i, ["imaging", "adm", "probs", "today"]),
      { id: "labs", label: "Labs", get: labsGet([["lactate", /lact/i, /\blactate\s*[:=]?\s*(\d{1,2}(?:\.\d)?)\b/i, function (v) { return v > 2; }], ["WBC", /^(?:wbc|white)/i, /\bWBC\s*[:=]?\s*(\d{1,3}(?:\.\d)?)\b/i, function (v) { return v > 12; }], ["K", /^(?:potassium|k)\b/i, null, function (v) { return v < 3.5; }], ["Cr", /creat/i, null, function (v) { return v > 133; }]]) }] },
    ibd: { heading: "IBD", rx: /crohn|ulcerative colitis|\bIBD\b|\bUC\b|colitis/i, factors: [
      F("dx", "Crohn or ulcerative colitis", /\b(?:[Cc]rohn\w*|[Uu]lcerative colitis|IBD|UC)\b/),
      F("therapy", "IBD therapy", /\b(?:infliximab|adalimumab|vedolizumab|ustekinumab|risankizumab|mirikizumab|guselkumab|golimumab|certolizumab|tofacitinib|upadacitinib|ozanimod|etrasimod|azathioprine|6-?MP|mercaptopurine|methotrexate|mesalamine|5-?ASA|sulfasalazine|budesonide)\b/i, ["meds", "adm", "probs"]),
      F("steroid", "Steroid exposure", /\b(?:prednisone|methylprednisolone|hydrocortisone)\b/i, ["meds", "adm", "probs"]),
      F("stool", "Stool symptoms", /\b(?:bloody (?:stool|diarrh\w+)|hematochezia|\d+\s*(?:loose )?(?:stools|bowel movements|BMs)\b)/i),
      F("cdiff", "C. difficile mentioned", /\b(?:c\.? ?diff\w*|clostridi\w+)\b/i),
      { id: "labs", label: "Labs", get: labsGet([["CRP", /\bcrp\b|c.reactive/i, /\bCRP\s*[:=]?\s*(\d{1,3}(?:\.\d)?)\b/i, function (v) { return v > 10; }], ["Hgb", /h(?:a)?emoglobin|^hgb/i, /\b(?:Hgb|Hb)\s*[:=]?\s*(\d{2,3})\b/i, function (v) { return v < 100; }], ["albumin", /albumin/i, null, function (v) { return v < 30; }], ["calprotectin", /calpro/i, null, function (v) { return v > 250; }]]) }] }
  };

  /* put the card at the top of the tab; returns { card, cfg } */
  function mount(key, extra) {
    var cfg = MODULES[key], d = root.document; if (!cfg || !NB || !d) return null; extra = extra || {};
    var c = NB.card({ factors: cfg.factors, onUpdate: extra.onUpdate });
    var host = d.querySelector("main") || d.body; host.insertBefore(c.el, host.firstChild);
    return { card: c, cfg: cfg };
  }
  function button(key, getBullets, label) { var cfg = MODULES[key]; return NB.button({ heading: cfg.heading, rx: cfg.rx, getBullets: getBullets, label: label }); }
  var api = { MODULES: MODULES, mount: mount, button: button, acuteFlag: acuteFlag, stressScenario: stressScenario, STRESS: STRESS };
  root.NBModules = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
