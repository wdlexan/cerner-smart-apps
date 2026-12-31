/* Incidental Findings: radiology text scanner, guideline cards and notebook documentation (classic script, no DOM: window.Incidental + module.exports).
   parseIncidentalFindings(text) -> [{type, side, title, snippet, size, key}]   (negated mentions are skipped; nothing is written until the clinician applies)
   apply(patient, op, today)     -> writes one problem (src 'incidental'), its Tests to review items and, when ticked, a follow-up tracker row.
   Checkbox items use the "text || Why: rationale" syntax; the rationale is on-screen help only and never reaches the notebook.
   Unverified decision support: check thresholds against the current source guideline. */
(function (root) {
  "use strict";

  /* ---------- guideline cards ---------- */
  /* item: [id, text, opts]  opts.k = 'img' | 'lab' | 'ref' (goes to Tests to review), opts.m = months until due, opts.close = closes the finding out */
  function g(title, items, on) { return { title: title, items: items.map(function (x) { var o = x[2] || {}; return { id: x[0], text: x[1], k: o.k || "", m: o.m || 0, close: !!o.close }; }), on: on || null }; }
  var img = function (m) { return { k: "img", m: m }; }, REF = { k: "ref" }, LAB = { k: "lab" }, CLOSE = { close: true };
  var UNIVERSAL = g("Close the loop", [
    ["u-close", "Benign / No follow-up indicated, finding reviewed and closed out", CLOSE],
    ["u-defer", "Defer surveillance per patient goals of care / limited life expectancy"],
    ["u-notified", "Patient notified of finding and follow-up plan"],
    ["u-pcp", "Added to PCP discharge letter / outpatient follow-up tracker"]]);
  var GENERIC = [g("Plan (no guideline thresholds built in for this finding)", [
    ["gen-img", "Outpatient follow-up imaging as recommended in the radiology report", { k: "img" }],
    ["gen-ref", "Outpatient specialist referral for this finding", REF],
    ["gen-fp", "Family physician to review and decide on further follow-up"]])];

  var CARDS = {
    pancreas: { name: "Pancreatic cyst / IPMN", cite: "2024 Kyoto Guidelines; 2021 CAR", groups: [
      g("Exclusions / gatekeepers", [
        ["p-ns", "Not a surgical candidate / limited life expectancy under 10 years, no surveillance indicated, close out || Why: Surveillance only benefits patients who would be candidates for surgical resection if malignancy develops.", CLOSE],
        ["p-age", "Age over 75–80 years without high-risk stigmata, discuss goals of care before routine follow-up || Why: CAR/ACR generally advise against routine surveillance in advanced age without red flags."],
        ["p-tiny", "Simple cyst 5 mm or smaller with no duct communication, no follow-up required || Why: CAR 2021 deems tiny simple cysts without ductal communication benign.", CLOSE]]),
      g("High-risk stigmata (urgent HPB surgery / GI referral)", [
        ["p-h1", "Obstructive jaundice with cystic lesion in pancreatic head: urgent HPB surgery / GI referral || Why: High-risk stigmata per Kyoto 2024; mean malignancy rate about 62% in MD-IPMN and 31% in resected BD-IPMN.", REF],
        ["p-h2", "Enhancing mural nodule 5 mm or larger: urgent HPB surgery / GI referral", REF],
        ["p-h3", "Main pancreatic duct 10 mm or larger: urgent HPB surgery / GI referral", REF],
        ["p-h4", "Suspicious solid component or positive cytology: urgent HPB surgery / GI referral", REF]]),
      g("Worrisome features (GI referral for EUS ± FNA / closer surveillance)", [
        ["p-w1", "Cyst size 30 mm or larger: GI referral for EUS ± FNA", REF],
        ["p-w2", "Main pancreatic duct 5–9 mm: GI referral for EUS ± FNA", REF],
        ["p-w3", "Rapid cyst growth, 2.5 mm per year or more (5 mm or more over 2 years): GI referral for EUS ± FNA", REF],
        ["p-w4", "Thickened or enhancing cyst wall, or abrupt duct calibre change with distal atrophy: GI referral for EUS ± FNA", REF],
        ["p-w5", "New-onset or worsening diabetes, or acute pancreatitis attributed to the cyst: GI referral for EUS ± FNA", REF]]),
      g("Surveillance, presumed BD-IPMN without red flags (MRI/MRCP preferred)", [
        ["p-s1", "Under 20 mm: MRI/MRCP in 6 months, then every 18 months if stable; consider stopping at 5 years if unchanged", img(6)],
        ["p-s2", "20–29 mm: MRI/MRCP in 6 months, then annually if stable", img(6)],
        ["p-s3", "30 mm or larger: MRI/MRCP every 6 months and consider GI / EUS referral", img(6)]])] },

    renal: { name: "Renal cyst / mass (Bosniak)", cite: "Bosniak classification", groups: [
      g("By Bosniak category", [
        ["r-12", "Bosniak I / II: benign, no follow-up required || Why: Virtually 0% malignancy risk.", CLOSE],
        ["r-us", "Ultrasound-only finding, indeterminate: dedicated multiphase renal-protocol CT or MRI with and without contrast if clinically appropriate || Why: Bosniak criteria require contrast-enhanced CT or MRI for definitive classification.", { k: "img" }],
        ["r-2f", "Bosniak IIF: renal-protocol CT or MRI at 6 months, then 12 months, then annually for 5 years (or urology review) || Why: About 5% malignancy risk; surveillance detects interval growth or septal thickening.", img(6)],
        ["r-34", "Bosniak III / IV: outpatient Urology referral for surgical resection, biopsy or active surveillance || Why: Bosniak III (about 50%) and IV (about 85–90%) carry significant malignancy risk.", REF]])] },

    lung: { name: "Pulmonary nodule (chest CT)", cite: "2017 Fleischner Society", groups: [
      g("Exclusions (Fleischner does not apply)", [
        ["l-ex", "Age under 35, immunocompromised, or known / suspected primary malignancy: manage outside Fleischner, individualised follow-up", { k: "img" }]]),
      g("Solid nodule", [
        ["l-s6l", "Solid under 6 mm, low risk: no routine follow-up", CLOSE],
        ["l-s6h", "Solid under 6 mm, high risk: optional CT chest at 12 months", img(12)],
        ["l-s8l", "Solid 6–8 mm, low risk: CT chest at 6–12 months, consider again at 18–24 months", img(6)],
        ["l-s8h", "Solid 6–8 mm, high risk: CT chest at 6–12 months, then at 18–24 months", img(6)],
        ["l-s9", "Solid over 8 mm: consider CT at 3 months, PET/CT or tissue sampling", img(3)],
        ["l-s9r", "Solid over 8 mm: Pulmonology / Thoracic Surgery referral", REF]]),
      g("Subsolid nodule", [
        ["l-ggn", "Ground-glass 6 mm or larger: CT chest at 6–12 months, then every 2 years until 5 years", img(6)],
        ["l-ps", "Part-solid 6 mm or larger: CT chest at 3–6 months; if persistent and solid component under 6 mm, annual CT for 5 years", img(3)]])] },

    liver: { name: "Liver lesion", cite: "ACR Incidental Findings", groups: [
      g("By risk and size", [
        ["h-1", "Low-risk patient, under 1 cm, benign features: no follow-up required", CLOSE],
        ["h-2", "Low-risk patient, 1 cm or larger, flash-filling hemangioma or simple cyst: no follow-up required", CLOSE],
        ["h-3", "Indeterminate lesion, or high risk (cirrhosis, chronic HBV/HCV, known malignancy): dedicated multiphasic liver CT or MRI with contrast", { k: "img" }],
        ["h-4", "GI / Hepatology referral", REF]])] },

    aneurysm: { name: "Unruptured intracranial aneurysm", cite: "CT head / neuro", groups: [
      g("Intracranial aneurysm", [
        ["n-a1", "Small (under 5–7 mm), anterior circulation, low risk: CTA / MRA surveillance in 6–12 months", img(6)],
        ["n-a2", "7 mm or larger, posterior circulation, symptomatic, or smoker / hypertensive: Neurosurgery / Interventional Neuroradiology referral", REF]])] },
    meningioma: { name: "Meningioma", cite: "CT head / neuro", groups: [
      g("Asymptomatic small calcified meningioma", [
        ["n-m1", "MRI brain with contrast in 6–12 months", img(6)],
        ["n-m2", "No follow-up if stable / elderly", CLOSE]])] },
    pituitary: { name: "Pituitary lesion", cite: "CT head / neuro", groups: [
      g("Microadenoma (under 1 cm)", [
        ["n-p1", "Endocrine screening labs: prolactin, IGF-1, morning cortisol, TSH and free T4", LAB],
        ["n-p2", "Follow-up MRI pituitary in 12 months", img(12)]]),
      g("Macroadenoma (1 cm or larger)", [
        ["n-p3", "Formal visual field testing", { k: "img" }],
        ["n-p4", "Full pituitary panel", LAB],
        ["n-p5", "Endocrinology / Neurosurgery referral", REF]])] },
    intracyst: { name: "Arachnoid / pineal cyst", cite: "", groups: GENERIC },

    adrenal: { name: "Adrenal incidentaloma", cite: "adrenal incidentaloma pathway", groups: [
      g("Imaging", [
        ["a-1", "Under 10 HU (benign adenoma) and under 4 cm: no repeat imaging unless hormonally active", CLOSE],
        ["a-2", "Over 10 HU or 1–4 cm indeterminate: dedicated adrenal CT / MRI washout protocol", { k: "img" }],
        ["a-3", "Repeat adrenal imaging at 6–12 months", img(6)],
        ["a-4", "4 cm or larger: Endocrinology / Surgery referral", REF]]),
      g("Biochemical workup", [
        ["a-b1", "1 mg overnight dexamethasone suppression test (cortisol)", LAB],
        ["a-b2", "Plasma free metanephrines (if over 10 HU or symptomatic)", LAB],
        ["a-b3", "Aldosterone / renin ratio (if hypertensive or hypokalemic)", LAB]])] },

    thyroid: { name: "Thyroid nodule", cite: "ACR TI-RADS", groups: [
      g("By TI-RADS level", [
        ["t-12", "TR1 / TR2: no FNA or follow-up", CLOSE],
        ["t-3u", "TR3, 1.5 cm or larger: ultrasound follow-up", img(12)],
        ["t-3f", "TR3, 2.5 cm or larger: FNA", REF],
        ["t-4u", "TR4, 1.0 cm or larger: ultrasound follow-up", img(12)],
        ["t-4f", "TR4, 1.5 cm or larger: FNA", REF],
        ["t-5u", "TR5, 0.5 cm or larger: ultrasound follow-up", img(12)],
        ["t-5f", "TR5, 1.0 cm or larger: FNA", REF],
        ["t-us", "Not yet characterised: thyroid ultrasound with TI-RADS score", { k: "img" }]])] },

    aaa: { name: "Abdominal aortic aneurysm / ectasia", cite: "AAA surveillance", groups: [
      g("By diameter", [
        ["v-1", "3.0–3.9 cm: ultrasound every 3 years", img(36)],
        ["v-2", "4.0–4.9 cm: ultrasound annually", img(12)],
        ["v-3", "5.0–5.4 cm: ultrasound every 6 months", img(6)],
        ["v-3r", "5.0–5.4 cm: Vascular Surgery referral", REF],
        ["v-4", "5.5 cm or larger: urgent Vascular Surgery referral", REF]])] },

    adnexal: { name: "Adnexal / ovarian cyst", cite: "", groups: GENERIC },
    gallbladder: { name: "Gallbladder polyp / adenomyomatosis", cite: "", groups: GENERIC },
    spleen: { name: "Splenic cyst", cite: "", groups: GENERIC },
    coronary: { name: "Coronary artery calcification", cite: "", groups: GENERIC },
    avcalc: { name: "Aortic valve calcification", cite: "", groups: GENERIC }
  };
  var ORDER = ["pancreas", "renal", "lung", "liver", "aneurysm", "meningioma", "pituitary", "intracyst", "adrenal", "thyroid", "aaa", "adnexal", "gallbladder", "spleen", "coronary", "avcalc"];

  function split(item) { var m = /^([\s\S]*?)\s*\|\|\s*why\s*:\s*([\s\S]*)$/i.exec(item); return m ? { text: m[1].trim(), why: m[2].trim() } : { text: String(item).trim(), why: "" }; }
  function card(type) { var c = CARDS[type]; return c ? { type: type, name: c.name, cite: c.cite, groups: c.groups.concat(UNIVERSAL) } : null; }
  function itemsOf(type) { var c = card(type); return c ? [].concat.apply([], c.groups.map(function (x) { return x.items; })) : []; }

  /* ---------- scanner ---------- */
  var RULES = [
    ["pancreas", /\b(?:(?:bd|md)-?ipmn|ipmns?|intraductal papillary mucinous|pancrea\w* (?:\w+ )?cyst\w*|cyst\w* (?:\w+ ){0,3}pancrea\w+|branch[- ]duct|main[- ]duct (?:ipmn|type)|side[- ]branch|mpd dilat\w*)\b/i],
    ["renal", /\b(?:bosniak|(?:renal|kidney) (?:\w+ )?(?:cysts?|lesions?|mass(?:es)?)|complex cysts? (?:\w+ ){0,3}kidney|cysts? (?:in|of|arising from) the (?:\w+ ){0,3}kidney)\b/i],
    ["lung", /\b(?:(?:lung|pulmonary) (?:\w+ )?nodules?|ground[- ]?glass (?:\w+ )?(?:nodules?|opacit\w+ nodules?)|ggns?|part[- ]solid|sub[- ]?solid|solid (?:\w+ )?nodules?(?= (?:\w+ ){0,4}(?:(?:upper|middle|lower) lobe|lung|lingula))|nodules? (?:in|within) the (?:\w+ ){0,3}(?:(?:upper|middle|lower) lobe|lung|lingula))\b/i],
    ["liver", /\b(?:(?:liver|hepatic) (?:\w+ )?(?:lesions?|cysts?|hemangiomas?|haemangiomas?)|flash[- ]filling|h(?:a)?emangiomas?)\b/i],
    ["aneurysm", /\baneurysms?\b/i],
    ["meningioma", /\bmeningiomas?\b/i],
    ["pituitary", /\bpituitary (?:\w+ )?(?:micro|macro)?(?:adenoma|lesion|nodule|mass|incidentaloma)\w*|\bpituitary (?:micro|macro)adenoma\w*/i],
    ["intracyst", /\b(?:arachnoid|pineal) cysts?\b/i],
    ["adrenal", /\badrenal (?:\w+ )?(?:nodules?|lesions?|adenomas?|incidentalomas?|mass(?:es)?)\b/i],
    ["thyroid", /\b(?:thyroid (?:\w+ )?nodules?|ti-?rads)\b|\bnodules? (?:in|within) the (?:\w+ ){0,3}thyroid\b|\bthyroid\b(?:[^.;]|\.(?=\d)){0,40}?\bnodules?\b/i],
    ["aaa", /\b(?:aaa|(?:abdominal aort\w*|infrarenal aort\w*|aortic) (?:\w+ )?(?:aneurysm\w*|ectasia)|aneurysm\w* (?:of )?the (?:\w+ )?(?:abdominal )?aorta|ectatic (?:\w+ )?(?:abdominal )?aorta|ectasia of the (?:\w+ )?(?:abdominal )?aorta)\b/i],
    ["adnexal", /\b(?:(?:adnexal|ovarian) (?:\w+ )?cysts?|o-?rads)\b/i],
    ["gallbladder", /\b(?:gall ?bladder (?:\w+ )?polyps?|adenomyomatosis)\b/i],
    ["spleen", /\b(?:splenic (?:\w+ )?cysts?)\b/i],
    ["coronary", /\b(?:coronary (?:artery |arterial )?(?:\w+ )?calcifications?)\b/i],
    ["avcalc", /\b(?:aortic valv(?:e|ular) (?:\w+ )?calcifications?|calcified aortic valve)\b/i]];

  /* negation before the term in the same clause; "no change in the nodule" is not a negation */
  var PRE = /\b(?:no|without|negative for|free of|absence of|no evidence of|not|rather than|rule[sd]? out|r\/o)\b/i;
  var NOT_NEG = /\b(?:no|without)\s+(?:(?:significant|appreciable|interval|substantial|definite)\s+)*(?:change|interval|increase|growth|enlargement|difference)\b/ig;
  var POST = /^[^.;,]{0,40}?\b(?:(?:is|are|was|were|has|have)\s+(?:been\s+)?(?:not (?:seen|identified|present|visuali[sz]ed)|resolved|excluded|normal|unremarkable)|(?:is|are) not\b|unremarkable\b|not (?:seen|identified)\b)/i;
  function negated(s, at, end) {
    if (/\b(?:no|without)\b/i.test(s.slice(at, end).replace(NOT_NEG, " "))) return true;   // "Thyroid: no nodules"
    var pre = s.slice(0, at).replace(NOT_NEG, " "), cut = /(?:\b(?:but|however|although|except|though|with|there is|there are)\b|[:,])/ig, m, last = -1;
    while ((m = cut.exec(pre))) { if (/^,$/.test(m[0]) && /^\s*(?:or|nor)\b/i.test(pre.slice(m.index + 1))) continue; last = m.index + m[0].length; }
    var clause = last >= 0 ? pre.slice(last) : pre;
    var list = /\bno\b[^.;:]*,\s*(?:[^.;:]*\b(?:or|nor)\b)?[^,]*$/i.test(pre) && !/\b(?:but|however|there is|there are)\b/i.test(pre.slice(pre.search(/\bno\b/i)));   // "No mass, nodule or aneurysm"
    return PRE.test(clause.slice(-60)) || list && !/\d/.test(pre.slice(pre.search(/\bno\b/i))) || POST.test(s.slice(end));
  }
  function sentences(text) {
    return String(text || "").replace(/\r\n?/g, "\n").replace(/\n(?=\s*(?:\d{1,2}[.)]\s|[-•*]\s|[A-Z][A-Za-z /]{2,30}:))/g, "\n\n")
      .split(/\n\s*\n|(?<=[.!?;])\s+(?=[A-Z0-9\-•*(])/).map(function (s) { return s.replace(/\s+/g, " ").replace(/^\s*(?:\d{1,2}[.)]\s+|[-•*]\s+)/, "").trim(); }).filter(Boolean);
  }
  function sizeOf(s, at) {
    var re = /(\d+(?:\.\d+)?)(?:\s*[x×]\s*\d+(?:\.\d+)?){0,2}\s*(mm|cm)\b/ig, m, best = "", d = 1e9;
    while ((m = re.exec(s))) { var dist = Math.abs(m.index - at); if (dist < d) { d = dist; best = m[1] + " " + m[2].toLowerCase(); } }
    return best;
  }
  function bosniak(s) {
    var m = /\bbosniak\s*(?:class(?:ification)?|category|type|grade)?\s*[:\-]?\s*(IIF|2F|IV|III|II|I|[1-4])\b/i.exec(s); if (!m) return "";
    var v = m[1].toUpperCase(); return ({ "1": "I", "2": "II", "2F": "IIF", "3": "III", "4": "IV" })[v] || v;
  }
  function sideOf(type, s) {
    if (["renal", "adrenal", "adnexal"].indexOf(type) < 0) return "";
    if (/\bbilateral\b/i.test(s)) return "Bilateral"; var l = /\bleft\b/i.test(s), r = /\bright\b/i.test(s); return l === r ? "" : l ? "Left" : "Right";
  }
  function titleOf(type, side, s) {
    var sd = side ? side + " " : "", t;
    if (type === "pancreas") t = /\b(?:main[- ]duct|md-?ipmn)\b/i.test(s) ? "Main-Duct IPMN" : /\b(?:branch[- ]duct|side[- ]branch|bd-?ipmn)\b/i.test(s) ? "Branch-Duct IPMN" : /\bipmn|intraductal/i.test(s) ? "IPMN" : "Pancreatic Cyst";
    else if (type === "renal") { var b = bosniak(s); t = sd + (/\bmass\b/i.test(s) && !/\bcyst/i.test(s) ? "Renal Mass" : /\bcyst|bosniak/i.test(s) ? "Renal Cyst" : "Renal Lesion") + (b ? " – Bosniak " + b : ""); return "Incidental " + t; }
    else if (type === "lung") t = /part[- ]solid/i.test(s) ? "Part-Solid Pulmonary Nodule" : /ground[- ]?glass|\bggns?\b/i.test(s) ? "Ground-Glass Pulmonary Nodule" : "Pulmonary Nodule";
    else if (type === "liver") t = /h(?:a)?emangioma|flash/i.test(s) ? "Hepatic Hemangioma" : /\bcyst/i.test(s) ? "Hepatic Cyst" : "Liver Lesion";
    else if (type === "aneurysm") t = "Intracranial Aneurysm";
    else if (type === "intracyst") t = /pineal/i.test(s) ? "Pineal Cyst" : "Arachnoid Cyst";
    else if (type === "adrenal") t = sd + (/adenoma/i.test(s) ? "Adrenal Adenoma" : "Adrenal Nodule");
    else if (type === "thyroid") t = "Thyroid Nodule";
    else if (type === "aaa") t = /aneurysm|\baaa\b/i.test(s) ? "Abdominal Aortic Aneurysm" : "Aortic Ectasia";
    else if (type === "adnexal") t = sd + (/adnexal/i.test(s) ? "Adnexal Cyst" : "Ovarian Cyst");
    else if (type === "gallbladder") t = /adenomyomatosis/i.test(s) ? "Gallbladder Adenomyomatosis" : "Gallbladder Polyp";
    else t = CARDS[type].name.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    return "Incidental " + t;
  }
  /* other organs whose words would otherwise trip a rule */
  var SKIP = {
    lung: /\b(?:thyroid|liver|hepatic)\b(?![\s\S]*\b(?:lung|pulmonary)\b)/i,
    aneurysm: /\b(?:aort\w*|aaa|iliac|popliteal|femoral|splenic|renal|hepatic|visceral|coronary|ventric\w*|pseudo-?aneurysm|sinus of valsalva|thoracic)\b/i,
    liver: /\bvertebr\w*|\b(?:T|L)\d{1,2}\b|\bsplenic h/i,
    renal: /\badrenal\b/i };
  function parseIncidentalFindings(text) {
    var out = [], by = {};
    sentences(text).forEach(function (s) {
      RULES.forEach(function (r) {
        var type = r[0], re = new RegExp(r[1].source, "ig"), m;
        while ((m = re.exec(s))) {
          if (type === "liver" && /^h(?:a)?emangioma/i.test(m[0]) && !/\b(?:liver|hepatic|segment)\b/i.test(s)) continue;
          if (type === "renal" && /\badrenal\b/i.test(m[0])) continue;
          if (SKIP[type] && type !== "renal" && SKIP[type].test(s) && !(type === "aneurysm" && /intracranial|cerebral|communicating artery|\bMCA\b|\bACA\b|\bPCA\b|basilar|carotid terminus/i.test(s))) continue;
          if (negated(s, m.index, m.index + m[0].length)) continue;
          var side = sideOf(type, s), k = type + (side ? "-" + side.toLowerCase() : "");
          var f = { type: type, side: side, title: titleOf(type, side, s), snippet: s.length > 320 ? s.slice(0, 317) + "…" : s, size: sizeOf(s, m.index), key: k };
          var old = by[k];
          if (!old) { by[k] = f; out.push(f); }
          else if (f.title.length > old.title.length || !old.size && f.size) { old.title = f.title.length > old.title.length ? f.title : old.title; if (!old.size) { old.size = f.size; old.snippet = f.snippet; } }
          break;
        }
      });
    });
    return out;
  }

  /* ---------- notebook documentation ---------- */
  var norm = function (s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, ""); };
  function problemsOf(p) { p.admission = p.admission || {}; return (p.admission.problems = p.admission.problems || []); }
  function findProblem(p, f) {
    var pr = problemsOf(p);
    return pr.filter(function (x) { return x.inc && x.inc.key === f.key; })[0] || pr.filter(function (x) { return norm(x.text) === norm(f.title); })[0] || null;
  }
  function addMonths(iso, m) { var d = new Date(iso + "T12:00:00"); if (isNaN(d)) return ""; var day = d.getDate(); d.setMonth(d.getMonth() + m); if (d.getDate() !== day) d.setDate(0); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  /* close-out ticked together with follow-up imaging / referral -> message for the clinician to confirm */
  function conflicts(type, sel) {
    var on = itemsOf(type).filter(function (x) { return sel.indexOf(x.id) >= 0; });
    var shut = on.some(function (x) { return x.close || x.id === "u-defer"; }), more = on.some(function (x) { return x.k === "img" || x.k === "ref"; });
    return shut && more ? "You ticked a close-out / defer item AND follow-up imaging or referral. Check this is what you mean." : "";
  }
  function planLines(type, f, sel, today) {
    var c = card(type), on = itemsOf(type).filter(function (x) { return sel.indexOf(x.id) >= 0; });
    var head = "Incidental finding" + (f.size ? ", " + f.size : "") + ", reviewed " + today + (c.cite ? " (per " + c.cite + ")" : "") + ".";
    return [head].concat(on.map(function (x) { return "- " + split(x.text).text; }));
  }
  /* op: { finding:{type,side,title,snippet,size,key}, sel:[item ids] } */
  function apply(p, op, today) {
    var f = op.finding, sel = (op.sel || []).filter(function (id) { return itemsOf(f.type).some(function (x) { return x.id === id; }); });
    if (!p || !card(f.type) || !sel.length) return null;
    var x = findProblem(p, f), fresh = !x;
    if (!x) { x = { text: f.title, status: "Watching", plan: "", course: "", src: "incidental" }; problemsOf(p).push(x); }
    var prev = (x.inc && x.inc.lines) || [], gen = planLines(f.type, f, sel, today);
    /* lines the clinician typed in the plan stay */
    var hand = String(x.plan || "").split("\n").filter(function (l) { return l.trim() && prev.indexOf(l) < 0 && gen.indexOf(l) < 0; });
    x.plan = gen.concat(hand).join("\n");
    var on = itemsOf(f.type).filter(function (i) { return sel.indexOf(i.id) >= 0; });
    var follow = on.filter(function (i) { return i.k; });
    var closed = on.some(function (i) { return i.close; }) && !follow.some(function (i) { return i.k !== "lab"; });
    var date = (x.inc && x.inc.date) || today;
    x.src = "incidental";
    x.inc = { key: f.key, type: f.type, side: f.side || "", title: f.title, snippet: f.snippet || "", size: f.size || "", date: date, updated: today, sel: sel, lines: gen };
    if (closed) { if (x.status !== "Resolved") { x.status = "Resolved"; x.resolvedOn = today; x.incClosed = true; } }
    else if (fresh || x.incClosed) { x.status = "Watching"; delete x.resolvedOn; delete x.incClosed; }
    /* Tests to review: untouched rows from the last apply are replaced; a resulted or reviewed one is kept and not added twice */
    var label = x.text.replace(/^Incidental\s+/i, "incidental ");
    p.pending = (p.pending || []).filter(function (t) { return !(t.ikey && t.ikey.indexOf(f.key + ":") === 0 && t.status === "Pending" && !t.result); });
    follow.forEach(function (i) {
      var ik = f.key + ":" + i.id; if (p.pending.some(function (t) { return t.ikey === ik; })) return;
      p.pending.push({ test: split(i.text).text + " — " + label, ordered: today, expected: i.m ? addMonths(today, i.m) : "", status: "Pending", result: "", src: "incidental", ikey: ik });
    });
    var d = (p.discharge = p.discharge || {}), had = (d.followup || []).filter(function (r) { return r.ikey === f.key; })[0];
    d.followup = (d.followup || []).filter(function (r) { return r.ikey !== f.key; });
    if (sel.indexOf("u-pcp") >= 0) d.followup.push({ type: "Family physician", what: x.text + ": " + (follow.length ? follow.map(function (i) { return split(i.text).text; }).join("; ") : closed ? "no further follow-up, for information" : "review follow-up plan"),
      when: (had && had.when) || "", status: (had && had.status) || "To book", ikey: f.key });
    return { problem: x, added: fresh, tests: follow.length, closed: closed };
  }
  function dismiss(p, f) { p.incidental = p.incidental || {}; var a = (p.incidental.dismissed = p.incidental.dismissed || []), k = f.key + "|" + norm(f.snippet).slice(0, 80); if (a.indexOf(k) < 0) a.push(k); }
  function restore(p) { if (p.incidental) p.incidental.dismissed = []; }
  function isDismissed(p, f) { return !!(p && p.incidental && (p.incidental.dismissed || []).indexOf(f.key + "|" + norm(f.snippet).slice(0, 80)) >= 0); }
  /* findings in the notebook patient's imaging reports that are neither documented nor dismissed */
  function fromNotebook(p) {
    var t = ((p && p.imaging) || []).map(function (r) { return r.impression || r.text || ""; }).join("\n\n");
    return parseIncidentalFindings(t).filter(function (f) { return !isDismissed(p, f) && !findProblem(p, f); });
  }
  function isIncidental(x) { return !!(x && x.inc); }
  /* discharge summary section for the family physician */
  function dischargeLines(p) {
    var o = [];
    ((p && p.admission && p.admission.problems) || []).filter(isIncidental).forEach(function (x) {
      o.push("- " + x.text + (x.status === "Resolved" ? " [closed out]" : ""));
      if (x.inc.snippet) o.push('    Radiology: "' + x.inc.snippet + '"');
      String(x.plan || "").split("\n").map(function (l) { return l.trim(); }).filter(Boolean).forEach(function (l) { o.push("    " + l.replace(/^-\s*/, "• ")); });
      if ((x.inc.sel || []).indexOf("u-notified") < 0) o.push("    Patient notification of this finding is not documented.");
    });
    return o;
  }

  var api = { CARDS: CARDS, ORDER: ORDER, UNIVERSAL: UNIVERSAL, card: card, itemsOf: itemsOf, splitWhy: split, parseIncidentalFindings: parseIncidentalFindings, titleOf: titleOf,
    findProblem: findProblem, conflicts: conflicts, apply: apply, dismiss: dismiss, restore: restore, isDismissed: isDismissed, fromNotebook: fromNotebook, isIncidental: isIncidental, dischargeLines: dischargeLines, addMonths: addMonths };
  root.Incidental = api;
  root.parseIncidentalFindings = parseIncidentalFindings;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
