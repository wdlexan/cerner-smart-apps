/* Specialty-tailored consult request generator. Classic script (no DOM): window.CR + module.exports.
 *   CR.specId(service) -> 'gi'|'id'|'cards'|'neph'|'surg'|'resp'|'neuro'|'icu'|'other'
 *   CR.build(specId, ctx) -> the request text; only the data that service wants. Values missing from the chart stay [__] (never null / undefined).
 * ctx (built by tools/round/index.html crCtx, chart FHIR first then the pasted notebook data):
 *   {today, admitDate, age, sex, requester, dx, problems[], pmhx[], labs[{name,value,unit,date,flag}], meds[{name,held}], abx[{drug,route,indication,start,stopped}],
 *    vitals{tmax,hr,sbp,dbp,map,rr,spo2,o2}, imaging[{date,exam,mod,impression}], notes (admission + daily notes text), allergies, code, diet, lines[{type,inserted}], sbar}
 * Unverified decision support: check what is sent. */
(function (root, factory) { var api = factory(); if (typeof module === "object" && module.exports) module.exports = api; else root.CR = api; })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var SPECS = [["gi", "Gastroenterology"], ["id", "Infectious Diseases"], ["cards", "Cardiology"], ["neph", "Nephrology"], ["surg", "General Surgery"], ["resp", "Respirology"], ["neuro", "Neurology"], ["icu", "ICU / Outreach"], ["other", "Other"]];
  var MAP = { "gastroenterology": "gi", "hepatology": "gi", "infectious diseases": "id", "cardiology": "cards", "ccu": "cards", "cardiac surgery": "cards", "nephrology": "neph", "general surgery": "surg", "surgery": "surg", "vascular surgery": "surg", "thoracic surgery": "surg",
    "respirology": "resp", "neurology": "neuro", "stroke": "neuro", "neurosurgery": "neuro", "icu / outreach": "icu", "icu": "icu", "icu / critical care": "icu" };
  function specId(service) { return MAP[String(service || "").trim().toLowerCase()] || "other"; }
  var MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function md(d) { var m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? MONTH[+m[2] - 1] + " " + (+m[3]) : ""; }
  function num(x) { var v = parseFloat(String(x == null ? "" : x).replace(/[^\d.\-]/g, "")); return isFinite(v) ? v : null; }
  function trunc(t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; }
  function dayNum(a, b) { var x = Date.parse(a), y = Date.parse(b); return isFinite(x) && isFinite(y) ? Math.round((y - x) / 864e5) : null; }
  var R = {
    hgb: [/^(?:h(?:a)?emoglobin|hgb|hb)\b/i], plt: [/^(?:platelets?|plt)\b/i], inr: [/^(?:inr|international normali[sz]ed)/i], urea: [/^(?:urea|bun|blood urea)\b/i], cr: [/^creatinine\b/i, /urine|random|clearance|ratio/i], egfr: [/^e?gfr\b|\begfr\b/i],
    alt: [/^(?:alt|alanine)/i], ast: [/^(?:ast|aspartate)/i], alp: [/^(?:alp|alkaline phos)/i], bili: [/^(?:total )?bilirubin|^t\.? ?bili/i, /direct|conjugated/i], alb: [/^albumin\b/i, /urine/i],
    wbc: [/^(?:wbc|white (?:blood )?cell|leuko)/i], lact: [/^(?:lactate|lactic)/i], crp: [/^(?:crp|c-reactive)/i], trop: [/troponin/i], bnp: [/bnp|natriuretic/i], k: [/^(?:potassium|k)\b/i, /urine|random/i],
    mg: [/^(?:magnesium|mg)\b/i], na: [/^(?:sodium|na)\b/i, /urine|random/i], hco3: [/^(?:bicarbonate|hco3|co2|total co2)/i], ca: [/^(?:calcium|ca)\b/i, /ionized|urine/i], po4: [/^(?:phosph|po4)/i],
    ph: [/^ph\b/i, /urine/i], pco2: [/^pco2\b|^p?co2 \((?:art|ven)/i, /total|bicarb/i], po2: [/^po2\b/i], glu: [/^(?:glucose|gluc)\b/i, /urine/i]
  };
  function series(ctx, key) {
    var r = R[key], out = [], seen = {};
    (ctx.labs || []).forEach(function (l) { var n = String(l.name || "").trim(); if (!r[0].test(n) || (r[1] && r[1].test(n))) return; var v = num(l.value); if (v == null) return;
      var k = (l.date || "") + "|" + v; if (seen[k]) return; seen[k] = 1; out.push({ v: v, date: String(l.date || "").slice(0, 10), unit: l.unit || "", flag: l.flag || "" }); });
    return out.sort(function (a, b) { return (a.date || "") < (b.date || "") ? -1 : (a.date || "") > (b.date || "") ? 1 : 0; });
  }
  var at = function (x) { return x.v + (x.date ? " (" + md(x.date) + ")" : ""); };
  /* mode: 'nadir' (earliest -> lowest -> latest), 'peak' (earliest -> highest -> latest), '' (previous -> latest) */
  function trend(label, s, mode, unit) {
    if (!s.length) return label + " [__]";
    var last = s[s.length - 1], first = s[0], u = unit == null ? (last.unit ? " " + last.unit : "") : unit;
    if (s.length === 1) return label + " " + at(last) + u;
    var ex = null; if (mode) s.forEach(function (x) { if (!ex || (mode === "nadir" ? x.v < ex.v : x.v > ex.v)) ex = x; });
    var parts = [at(first)];
    if (ex && ex !== first && ex !== last) parts.push((mode === "nadir" ? "lowest " : "peak ") + at(ex));
    parts.push(at(last)); return label + " " + parts.join(" → ") + u;
  }
  function latest(label, ctx, key, unit) { var s = series(ctx, key); if (!s.length) return label + " [__]"; var x = s[s.length - 1]; return label + " " + x.v + (unit == null ? (x.unit ? " " + x.unit : "") : unit) + (x.date ? " (" + md(x.date) + ")" : ""); }
  function sents(text, re, max) {
    var out = [], seen = {}; String(text || "").split(/(?<=[.!?])\s+|\n+/).forEach(function (s) { s = s.trim(); if (s.length < 6 || !re.test(s)) return; var k = s.toLowerCase().slice(0, 60); if (seen[k]) return; seen[k] = 1; out.push(trunc(s.replace(/^[-•*#\d.)\s]+/, ""), 190)); });
    return out.slice(-(max || 3));
  }
  var CLS = {
    anticoag: /heparin|enoxaparin|dalteparin|tinzaparin|fondaparinux|apixaban|rivaroxaban|dabigatran|edoxaban|warfarin|argatroban|lovenox|eliquis|xarelto/i,
    antiplatelet: /aspirin|\basa\b|clopidogrel|ticagrelor|prasugrel|dipyridamole|plavix|brilinta/i,
    nsaid: /ibuprofen|naproxen|diclofenac|ketorolac|celecoxib|indomethacin|meloxicam|etodolac|advil|motrin|aleve/i,
    ppi: /prazole\b/i, bb: /olol\b|carvedilol|labetalol/i, raas: /pril\b|sartan\b|sacubitril|entresto/i, sglt2: /gliflozin|jardiance|forxiga/i,
    diuretic: /furosemide|bumetanide|torsemide|hydrochlorothiazide|\bhctz\b|chlorthalidone|spironolactone|eplerenone|metolazone|indapamide|lasix/i,
    antiarr: /amiodarone|digoxin|sotalol|flecainide|propafenone|diltiazem|verapamil|dronedarone/i, statin: /statin\b/i,
    nephrotox: /vancomycin|gentamicin|tobramycin|amikacin|amphotericin|piperacillin|cisplatin|tacrolimus|cyclosporin|lithium|metformin|contrast/i,
    inhaler: /salbutamol|albuterol|tiotropium|ipratropium|budesonide|formoterol|fluticasone|salmeterol|umeclidinium|indacaterol|glycopyrr/i, steroid: /prednisone|prednisolone|dexamethasone|methylprednisolone|hydrocortisone/i,
    sedative: /lorazepam|diazepam|zopiclone|midazolam|morphine|hydromorphone|oxycodone|fentanyl|quetiapine|haloperidol|olanzapine|propofol|dexmedetomidine/i,
    aed: /levetiracetam|keppra|phenytoin|valpro|carbamazepine|lamotrigine|lacosamide|topiramate|gabapentin|phenobarbital/i, pressor: /norepinephrine|noradrenaline|vasopressin|phenylephrine|epinephrine|dopamine|dobutamine/i,
    abx: /cillin|cef|ceph|penem\b|vancomycin|azithromycin|clarithromycin|doxycycline|floxacin|metronidazole|clindamycin|linezolid|gentamicin|tobramycin|amikacin|nitrofurantoin|trimethoprim|sulfamethoxazole|cotrimoxazole|daptomycin|tazobactam|clavulan|fluconazole|micafungin|acyclovir|rifampin|ceftriaxone/i
  };
  function medsOf(ctx, keys, label) {
    var hit = [], seen = {}; (ctx.meds || []).forEach(function (m) { var n = String(m.name || ""); if (!n) return; var k = keys.filter(function (c) { return CLS[c].test(n); }); if (!k.length) return; var b = n.toLowerCase().split(/\s+/)[0]; if (seen[b]) return; seen[b] = 1; hit.push(trunc(n, 50) + (m.held ? " (HELD)" : "")); });
    return label + ": " + (hit.length ? hit.join("; ") : (ctx.meds && ctx.meds.length ? "none on the medication list" : "[__] (no medication list)"));
  }
  function vit(ctx) {
    var v = ctx.vitals || {}, o = [];
    if (v.sbp != null) o.push("BP " + v.sbp + (v.dbp != null ? "/" + v.dbp : "") + (v.map != null ? " (MAP " + v.map + ")" : "")); if (v.hr != null) o.push("HR " + v.hr);
    if (v.tmax != null) o.push("Tmax " + v.tmax); if (v.rr != null) o.push("RR " + v.rr);
    if (v.spo2 != null) o.push("SpO2 " + v.spo2 + "%" + (v.o2 ? (v.o2.on ? " on " + (v.o2.flow != null ? v.o2.flow + " L " : "") + (v.o2.device || "O2") : " on RA") : ""));
    return o.length ? o.join(" · ") : "[__]";
  }
  function imgs(ctx, re, max) {
    var l = (ctx.imaging || []).filter(function (x) { return re.test((x.exam || "") + " " + (x.mod || "") + " " + (x.impression || "")); }).sort(function (a, b) { return (b.date || "") < (a.date || "") ? -1 : 1; }).slice(0, max || 3);
    return l.map(function (x) { return "- " + (x.date ? md(x.date) + " " : "") + (x.exam || x.mod || "Imaging") + ": " + trunc(x.impression || x.text, 230); });
  }
  function header(spec, ctx, extra) {
    var day = dayNum(ctx.admitDate, ctx.today), o = ["CONSULT REQUEST — " + spec];
    o.push("Patient: " + [ctx.age ? ctx.age + (ctx.sex || "") : "", ctx.admitDate ? "hospital day " + (day != null ? day + 1 : "[__]") + " (admitted " + md(ctx.admitDate) + ")" : ""].filter(Boolean).join(", ") + (ctx.requester ? " | Requested by: " + ctx.requester : ""));
    o.push("Reason for admission / main problem: " + (ctx.dx ? trunc(ctx.dx, 200) : "[__]"));
    return o.concat(extra || []);
  }
  function footer(ctx, o, opt) {
    opt = opt || {};
    if ((ctx.pmhx || []).length) o.push("Relevant PMHx: " + ctx.pmhx.slice(0, 8).map(function (x) { return trunc(x, 50); }).join("; "));
    if (opt.allergies !== false) o.push("Allergies: " + (ctx.allergies ? trunc(ctx.allergies, 160) : "[__]"));
    o.push("Code status: " + (ctx.code || "[__]")); o.push("Contact for call-back: [__] (pager / ext.)");
    return o.join("\n");
  }
  function section(o, title, lines) { lines = (lines || []).filter(Boolean); if (lines.length) { o.push(title + ":"); lines.forEach(function (l) { o.push(l); }); } }

  var B = {
    gi: function (ctx) {
      var o = header("Gastroenterology", ctx, ["Question for GI: [__] (e.g. inpatient EGD / colonoscopy, timing)"]);
      o.push("Bleeding details (melena / hematochezia / hematemesis; onset, volume, frequency): [__]");
      var u = series(ctx, "urea"), c = series(ctx, "cr"), ratio = "";
      if (u.length && c.length) { var uu = u[u.length - 1], cc = c[c.length - 1], r = cc.v > 20 ? uu.v * 1000 / cc.v : uu.v / cc.v; ratio = " · Urea:Cr " + Math.round(r) + (cc.v > 20 ? " (SI ×1000; > 100 favours an upper GI source)" : " (> 30 favours an upper GI source)"); }
      o.push(trend("Hgb", series(ctx, "hgb"), "nadir")); o.push("PRBC transfused: [__] units");
      o.push([latest("Plt", ctx, "plt"), latest("INR", ctx, "inr"), latest("Urea", ctx, "urea"), latest("Cr", ctx, "cr")].join(" · ") + ratio);
      o.push("LFTs: " + [latest("ALT", ctx, "alt"), latest("AST", ctx, "ast"), latest("ALP", ctx, "alp"), latest("Bili", ctx, "bili"), latest("Albumin", ctx, "alb")].join(" · "));
      o.push(medsOf(ctx, ["anticoag", "antiplatelet", "nsaid", "ppi"], "Anticoagulants / antiplatelets / NSAIDs / PPI"));
      o.push("Vitals: " + vit(ctx)); o.push("NPO status: " + (/npo|nil per os|n\.p\.o/i.test(ctx.diet || "") ? ctx.diet : (ctx.diet ? ctx.diet + " (confirm NPO)" : "[__]")));
      section(o, "GI imaging / endoscopy", imgs(ctx, /abdom|pelvis|liver|hepat|bili|pancrea|egd|endoscop|colonoscop|bowel|colon|colitis|gastr|varic|\bGI\b/i, 3).concat(sents(ctx.notes, /\b(?:EGD|endoscop\w*|colonoscop\w*|melena|hematemesis|hematochezia|varic\w*|ulcer|cirrhosis)\b/i, 3).map(function (s) { return "- note: " + s; })));
      return footer(ctx, o);
    },
    id: function (ctx) {
      var o = header("Infectious Diseases", ctx, ["Question for ID: [__] (e.g. antibiotic choice / narrowing, OPAT duration, endocarditis work-up)"]);
      var micro = (ctx.labs || []).filter(function (l) { return /cultur|gram stain|susceptib|organism|mrsa|vre|c\.? ?diff|pcr|sputum|resp(?:iratory)? (?:viral|pathogen)|covid|influenza/i.test(l.name || ""); }).map(function (l) { return "- " + (l.date ? md(l.date) + " " : "") + l.name + ": " + trunc(l.value, 140); });
      micro = micro.concat(sents(ctx.notes, /\b(?:blood|urine|sputum|wound|fluid|tissue|BAL|CSF|stool|pleural)\b[^.\n]{0,30}\bcultures?\b|\bgrew\b|growth of|isolated|bacter[a]?emia|positive for (?:MRSA|MSSA|E\.? coli|Klebsiella|Pseudomonas|Strep|Staph|Enterococc|Candida)|\bcultures? (?:negative|pending|positive)\b/i, 6).map(function (s) { return "- note: " + s; }));
      o.push("Cultures / microbiology:"); o.push.apply(o, micro.length ? micro.slice(0, 10) : ["- none found in the chart: [__] (blood / urine / respiratory / fluid / tissue, dates, organisms)"]);
      var ab = [], seen = {}; (ctx.abx || []).forEach(function (a) { if (!a || !a.drug) return; seen[a.drug.toLowerCase().split(/\s+/)[0]] = 1; var d = dayNum(a.start, ctx.today);
        ab.push("- " + a.drug + (a.route ? " " + a.route : "") + (a.indication ? " (" + trunc(a.indication, 50) + ")" : "") + (a.start ? ", started " + md(a.start) + (d != null ? " — day " + (d + 1) : "") : "") + (a.stopped ? " [STOPPED]" : "")); });
      (ctx.meds || []).forEach(function (m) { var b = String(m.name || "").toLowerCase().split(/\s+/)[0]; if (CLS.abx.test(m.name || "") && !seen[b] && !m.held) { seen[b] = 1; ab.push("- " + trunc(m.name, 60) + " [start date [__]]"); } });
      o.push("Antibiotics (active / recent):"); o.push.apply(o, ab.length ? ab : ["- none documented"]);
      o.push([trend("WBC", series(ctx, "wbc"), "peak"), latest("Lactate", ctx, "lact"), latest("CRP", ctx, "crp")].join(" · ")); o.push("Tmax: " + ((ctx.vitals || {}).tmax != null ? ctx.vitals.tmax + " °C" : "[__]") + " · Vitals: " + vit(ctx));
      o.push("Renal dosing: " + [latest("Cr", ctx, "cr"), latest("eGFR", ctx, "egfr")].join(" · "));
      o.push("Drug allergies: " + (ctx.allergies ? trunc(ctx.allergies, 160) : "[__]"));
      var dev = (ctx.lines || []).filter(function (x) { return x && x.type; }).map(function (x) { return x.type + (x.inserted ? " (since " + md(x.inserted) + ")" : ""); }).concat(sents(ctx.notes, /\b(?:foley|indwelling catheter|central line|picc|hardware|prosthe\w+|pacemaker|ICD\b|graft|implant)\b/i, 2));
      o.push("Indwelling devices / hardware: " + (dev.length ? dev.join("; ") : "none documented [__]"));
      o.push("Source control status: [__]"); o.push("Immune status (immunosuppression, neutropenia, transplant, HIV, steroids): [__]");
      section(o, "Relevant imaging", imgs(ctx, /abscess|collection|consolidat|pneumonia|osteomy|endocard|discitis|empyema|effusion|chest|abdom|pelvis/i, 3));
      return footer(ctx, o, { allergies: false });
    },
    cards: function (ctx) {
      var o = header("Cardiology", ctx, ["Question for Cardiology: [__]", "Symptoms / chest pain / onset: [__]"]);
      o.push(trend("Troponin", series(ctx, "trop"), "peak")); o.push([latest("BNP", ctx, "bnp"), latest("K", ctx, "k"), latest("Mg", ctx, "mg"), latest("Cr", ctx, "cr")].join(" · "));
      var q = String(ctx.notes || "").match(/\bQTc?\s*[:=]?\s*(\d{3})\b/i);
      o.push("ECG / rhythm / QTc: " + (sents(ctx.notes, /\b(?:ECG|EKG|sinus|atrial fibrillation|\bAF\b|flutter|RVR|ST[- ](?:elevation|depression)|T[- ]wave|LBBB|RBBB|heart block|tachycardia|bradycardia)\b/i, 2).join(" | ") || "[__]") + (q ? " · QTc " + q[1] + " ms" : ""));
      o.push("Echo / EF: " + (sents(ctx.notes, /\b(?:echo\w*|LVEF|EF\b|ejection fraction|TTE|TEE|valv\w+)\b/i, 2).join(" | ") || "[__]"));
      o.push(medsOf(ctx, ["anticoag", "antiplatelet", "bb", "raas", "diuretic", "antiarr", "statin"], "Cardiac meds (anticoagulant / antiplatelet / beta-blocker / ACEi-ARB / diuretic / other)"));
      o.push("Vitals: " + vit(ctx));
      section(o, "Cardiac / chest imaging", imgs(ctx, /echo|cardiac|coronary|chest|cxr|ctpa|heart|angio/i, 3));
      return footer(ctx, o);
    },
    neph: function (ctx) {
      var o = header("Nephrology", ctx, ["Question for Nephrology: [__]", "Urine output / volume status: [__]"]);
      var s = series(ctx, "cr"), bl = String(ctx.notes || "").match(/\bbaseline (?:creatinine|Cr)\D{0,8}(\d{2,4})/i), t = trend("Cr", s, "peak");
      if (bl && s.length) t = t.replace(/^Cr /, "Cr baseline " + bl[1] + " (from note) → "); else if (bl) t = "Cr baseline " + bl[1] + " (from note); latest [__]"; o.push(t);
      o.push(trend("eGFR", series(ctx, "egfr"), "nadir"));
      o.push([latest("K", ctx, "k"), latest("HCO3", ctx, "hco3"), latest("Na", ctx, "na"), latest("Ca", ctx, "ca"), latest("PO4", ctx, "po4")].join(" · "));
      var ua = (ctx.labs || []).filter(function (l) { return /urinalysis|urine (?:protein|blood|leuk|nitrite|glucose|sodium|creat|osm)|\bacr\b|\bpcr\b|albumin.?creat|hematuria|proteinuria/i.test(l.name || ""); }).map(function (l) { return l.name + " " + l.value + (l.date ? " (" + md(l.date) + ")" : ""); });
      ua = ua.concat(sents(ctx.notes, /\b(?:urinalysis|UA\b|casts?|proteinuria|hematuria|urine (?:lytes|sediment))\b/i, 2));
      o.push("Urinalysis: " + (ua.length ? ua.slice(0, 5).join("; ") : "[__]"));
      o.push(medsOf(ctx, ["raas", "sglt2", "nsaid", "diuretic", "nephrotox"], "Nephrotoxins / renal-active meds (HELD if marked)")); o.push("Vitals: " + vit(ctx));
      section(o, "Renal imaging", imgs(ctx, /renal|kidney|ureter|bladder|hydroneph|urinary|\bKUB\b|doppler/i, 2));
      return footer(ctx, o);
    },
    surg: function (ctx) {
      var o = header("General Surgery", ctx, ["Question for Surgery: [__] (e.g. operative candidacy, timing)", "Abdominal exam / pain: [__]"]);
      section(o, "Abdominal imaging", imgs(ctx, /abdom|pelvis|appendic|cholecyst|bowel|hernia|\bCT A\/P\b|ultrasound|\bUS\b|\bCT\b/i, 3)); if (!(o[o.length - 1] || "").startsWith("-")) o.push("Abdominal CT / US: [__]");
      o.push([trend("WBC", series(ctx, "wbc"), "peak"), latest("Lactate", ctx, "lact"), trend("Hgb", series(ctx, "hgb"), "nadir"), latest("Plt", ctx, "plt"), latest("INR", ctx, "inr")].join(" · "));
      o.push(medsOf(ctx, ["anticoag", "antiplatelet"], "Anticoagulants / antiplatelets")); o.push("Vitals: " + vit(ctx));
      o.push("NPO: " + (/npo|nil per os/i.test(ctx.diet || "") ? "yes — " + ctx.diet : (ctx.diet ? ctx.diet + " (confirm NPO)" : "[__]")));
      return footer(ctx, o);
    },
    resp: function (ctx) {
      var o = header("Respirology", ctx, ["Question for Respirology: [__]"]);
      o.push("O2 / ventilation support: " + vit(ctx)); o.push("Gas: " + [latest("pH", ctx, "ph", ""), latest("pCO2", ctx, "pco2"), latest("pO2", ctx, "po2")].join(" · ") + " · " + latest("HCO3", ctx, "hco3"));
      o.push([trend("WBC", series(ctx, "wbc"), "peak"), latest("CRP", ctx, "crp"), latest("BNP", ctx, "bnp")].join(" · "));
      section(o, "Chest imaging", imgs(ctx, /chest|cxr|lung|pleural|ctpa|v\/q|thorax|pulmonary/i, 3)); o.push(medsOf(ctx, ["inhaler", "steroid", "abx", "sedative"], "Resp meds / steroids / antibiotics / sedatives"));
      return footer(ctx, o);
    },
    neuro: function (ctx) {
      var o = header("Neurology", ctx, ["Question for Neurology: [__]", "Onset / last known well / deficits: [__]"]);
      var sc = sents(ctx.notes, /\b(?:GCS|NIHSS|seizure|last known well|\bLKW\b|aphasia|hemipar\w+|weakness|confus\w+|delirium|focal)\b/i, 3); o.push("Neuro exam / scores: " + (sc.length ? sc.join(" | ") : "[__]"));
      o.push([latest("Glucose", ctx, "glu"), latest("Na", ctx, "na"), latest("Ca", ctx, "ca"), latest("Plt", ctx, "plt"), latest("INR", ctx, "inr"), latest("Cr", ctx, "cr")].join(" · "));
      section(o, "Neuro imaging", imgs(ctx, /head|brain|neuro|stroke|spine|angio|carotid|eeg|\bMRI\b/i, 3)); o.push(medsOf(ctx, ["anticoag", "antiplatelet", "aed", "sedative"], "Anticoagulants / antiplatelets / anti-seizure / sedating meds")); o.push("Vitals: " + vit(ctx));
      return footer(ctx, o);
    },
    icu: function (ctx) {
      var o = header("ICU / Outreach", ctx, ["Reason for call: [__]"]);
      o.push("Vitals: " + vit(ctx)); o.push([latest("Lactate", ctx, "lact"), trend("WBC", series(ctx, "wbc"), "peak"), trend("Hgb", series(ctx, "hgb"), "nadir"), latest("K", ctx, "k"), latest("Cr", ctx, "cr")].join(" · "));
      o.push(medsOf(ctx, ["pressor", "abx", "anticoag", "sedative"], "Pressors / antibiotics / anticoagulants / sedatives")); section(o, "Recent imaging", imgs(ctx, /./, 2));
      if (ctx.sbar) { o.push(""); o.push("SBAR escalation:"); o.push(ctx.sbar); }
      return footer(ctx, o);
    },
    other: function (ctx) {
      var o = header("[service]", ctx, ["Question: [__]"]);
      var ab = (ctx.labs || []).filter(function (l) { return l.flag && !/^normal$/i.test(l.flag) && !/cultur/i.test(l.name || ""); }).sort(function (a, b) { return (b.date || "") < (a.date || "") ? -1 : 1; }), seen = {}, lines = [];
      ab.forEach(function (l) { var k = String(l.name).toLowerCase(); if (seen[k] || lines.length >= 10) return; seen[k] = 1; lines.push(l.name + " " + l.value + (l.unit ? " " + l.unit : "") + " " + String(l.flag)[0] + (l.date ? " (" + md(l.date) + ")" : "")); });
      o.push("Abnormal labs (latest): " + (lines.length ? lines.join("; ") : "[__]")); o.push("Vitals: " + vit(ctx));
      if ((ctx.problems || []).length) o.push("Active problems: " + ctx.problems.slice(0, 6).map(function (x) { return trunc(x, 60); }).join("; "));
      section(o, "Recent imaging", imgs(ctx, /./, 2)); o.push(medsOf(ctx, ["abx", "anticoag"], "Antibiotics / anticoagulants"));
      return footer(ctx, o);
    }
  };

  /* short pre-fill for the "Consult message" drawer (consult-widget.js): problem to name, 1-2 key facts, why you need them */
  var PROB = { gi: /bleed|melena|hematemesis|hematochezia|\bGI\b|hepat|cirrho|pancrea|bowel|colitis|crohn|varic|ulcer|jaundice|liver|biliary|cholang/i, id: /infect|pneumonia|sepsis|septic|cellulitis|abscess|\bUTI\b|pyelo|bacter|endocard|osteomy|fever|empyema|meningit|diverticulitis|c\.? ?diff/i,
    cards: /heart|\bCHF\b|\bAF\b|fibrillation|\bACS\b|NSTEMI|STEMI|\bMI\b|troponin|cardiac|chest pain|arrhythm|syncope|HFrEF|HFpEF|valv|aortic/i, neph: /\bAKI\b|kidney|renal|\bCKD\b|hyperkal|hypona|acidosis|dialysis|nephr|electrolyte/i,
    surg: /obstruction|appendic|cholecyst|perforat|hernia|abscess|ischemi|abdom|ulcer|trauma|fracture/i, resp: /COPD|asthma|pneumonia|respiratory|hypox|pleural|effusion|\bILD\b|\bPE\b|pulmonary|dyspnea/i,
    neuro: /stroke|seizure|\bCVA\b|\bTIA\b|neuro|delirium|encephal|headache|dementia|weakness|syncope/i, icu: /sepsis|shock|respiratory failure|hypotens|arrest|\bDKA\b/i };
  var WHY = { gi: "assessment and endoscopy", id: "antibiotic choice and duration", cards: "cardiac assessment and management", neph: "assessment and management", surg: "surgical assessment", resp: "respiratory assessment and management", neuro: "neurological assessment", icu: "assessment for a higher level of care", other: "" };
  function arrow(s, mode) { if (!s.length) return ""; var last = s[s.length - 1].v, first = s[0].v; if (s.length === 1) return String(last); var ex = null; if (mode) s.forEach(function (x) { if (!ex || (mode === "nadir" ? x.v < ex.v : x.v > ex.v)) ex = x; });
    return (ex && ex.v !== first && ex.v !== last) ? first + "→" + ex.v + "→" + last : first + "→" + last; }
  function brief(id, ctx) {
    ctx = ctx || {}; var re = PROB[id], pr = (ctx.problems || []).filter(Boolean), problem = (re && pr.find(function (x) { return re.test(x); })) || ctx.dx || pr[0] || "", f = [], v = ctx.vitals || {};
    var A = function (label, key, mode) { var a = arrow(series(ctx, key), mode); if (a) f.push(label + " " + a); };
    if (id === "gi") { A("Hgb", "hgb", "nadir"); var ac = (ctx.meds || []).filter(function (m) { return CLS.anticoag.test(m.name || "") || CLS.antiplatelet.test(m.name || ""); })[0]; if (ac) f.push("on " + trunc(ac.name, 30).split(" ")[0] + (ac.held ? " (held)" : "")); A("Plt", "plt"); A("INR", "inr"); }
    else if (id === "id") { var a0 = (ctx.abx || []).filter(function (x) { return !x.stopped; })[0]; if (a0) { var d = dayNum(a0.start, ctx.today); f.push("on " + a0.drug + (d != null ? " day " + (d + 1) : "")); } if (v.tmax != null) f.push("Tmax " + v.tmax); A("WBC", "wbc", "peak");
      var cu = sents(ctx.notes, /\bcultures?\b[^.\n]{0,40}\b(?:grew|positive|growth)|\bgrew\b|bacter[a]?emia/i, 1)[0]; if (cu) f.push(trunc(cu, 70)); }
    else if (id === "cards") { A("Trop", "trop", "peak"); A("BNP", "bnp"); if (v.hr != null) f.push("HR " + v.hr); }
    else if (id === "neph") { A("Cr", "cr", "peak"); A("K", "k"); A("HCO3", "hco3"); }
    else if (id === "surg") { A("WBC", "wbc", "peak"); A("Lactate", "lact"); var im = imgs(ctx, /abdom|pelvis|appendic|cholecyst|bowel|hernia|\bCT\b/i, 1)[0]; if (im) f.push(trunc(im.replace(/^- /, ""), 80)); }
    else if (id === "resp") { if (v.spo2 != null) f.push("SpO2 " + v.spo2 + "%" + (v.o2 && v.o2.on ? " on " + (v.o2.flow != null ? v.o2.flow + " L" : "O2") : "")); var cx = imgs(ctx, /chest|cxr|lung|pleural|ctpa/i, 1)[0]; if (cx) f.push(trunc(cx.replace(/^- /, ""), 80)); }
    else if (id === "neuro") { var n0 = sents(ctx.notes, /\b(?:GCS|NIHSS|seizure|last known well|\bLKW\b|aphasia|hemipar\w+|weakness|confus\w+)\b/i, 1)[0]; if (n0) f.push(trunc(n0, 90)); A("Na", "na"); }
    else if (id === "icu") { if (v.sbp != null) f.push("BP " + v.sbp + (v.dbp != null ? "/" + v.dbp : "")); if (v.hr != null) f.push("HR " + v.hr); A("Lactate", "lact"); }
    var hx = f.length ? f.join(", ") + "." : ""; return { problem: problem, hx: trunc(hx, 220), why: WHY[id] || "" };
  }

  /* Stage 1 request text -> the SMS drawer's fields. Empty [__] placeholders are stripped; chart data (ctx) fills what the text lacks. */
  function clr(t) { return String(t || "").replace(/\[__[^\]]*\]/g, "").replace(/\(\s*e\.g\.[^)]*\)/gi, "").replace(/\s{2,}/g, " ").replace(/\s+([,.;:])/g, "$1").trim(); }
  function extract(text, id, ctx) {
    var raw = String(text || ""), b = brief(id, ctx || {}), m;
    var problem = b.problem; if (!problem && (m = raw.match(/^Reason for admission \/ main problem:\s*(.+)$/im))) problem = clr(m[1]);
    var why = ""; if ((m = raw.match(/^(?:Question for [^:\n]+|Question|Reason for call):[ \t]*(.*)$/im))) why = clr(m[1]).replace(/^[\s:,\-–]+|[\s.]+$/g, "");
    if (why.length < 4) { m = raw.match(/\b(?:could you|would you|please|requesting|request for|advice (?:on|re)|need(?:s)? (?:your|help))[^.?\n]*[.?]?/i); why = m && !/^CONSULT REQUEST/.test(m[0]) ? clr(m[0]).replace(/[.?]+$/, "") : ""; }
    if (why.length < 4) why = b.why;
    var parts = []; if (b.hx) parts.push(b.hx.replace(/\.$/, ""));
    if ((m = raw.match(/^Relevant PMHx:\s*(.+)$/im))) { var px = clr(m[1]).split(/;\s*/).filter(Boolean).slice(0, 3); if (px.length) parts.push("PMHx " + px.join(", ")); }
    if (parts.length < 2 && (m = raw.match(/^Vitals:\s*(.+)$/im)) && !/\[__\]/.test(m[1])) parts.push(m[1].replace(/\s*·\s*/g, ", ").replace(/\.$/, ""));
    if (!parts.length) { var ss = []; raw.split(/\n/).map(clr).filter(function (l) { return l.length > 12 && !/:\s*$/.test(l) && !/^(?:Patient|Allergies|Code status|Contact|CONSULT REQUEST|Vitals|Question|Reason for)\b/i.test(l); }).forEach(function (l) { ss = ss.concat(l.split(/(?<=[.!?])\s+/)); }); parts = ss.filter(function (x) { return x.length > 12; }).slice(0, 2).map(function (x) { return x.replace(/[.]+$/, ""); }); }
    var hx = trunc(parts.slice(0, 3).join(". "), 230); if (hx) hx = hx.replace(/\.?$/, ".");
    var items = [], sec = false; raw.split(/\n/).forEach(function (l) {
      if (/^(?:cultures \/ microbiology|[A-Za-z \/-]*imaging[A-Za-z \/-]*|[A-Za-z \/-]*endoscopy|[A-Za-z \/]*microbiology):\s*$/i.test(l.trim())) { sec = true; return; }
      if (sec && /^\s*-\s+/.test(l)) { var x = l.replace(/^\s*-\s+/, "").replace(/^note:\s*/i, "").replace(/^[A-Z][a-z]{2} \d{1,2}\s+/, "").replace(/\bcultures?\b/ig, "cx"); if (!/none found|none documented|\[__\]|^\s*$/i.test(x)) items.push(trunc(x, 70)); return; }
      sec = false; });
    return { problem: problem || "", hx: hx, why: why || "", labx: items.slice(0, 3).join("; ") };
  }
  function build(id, ctx, service) { ctx = ctx || {}; var t = (B[id] || B.other)(ctx); if (id === "other" && service && service !== "Other") t = t.replace("[service]", service); else t = t.replace("— [service]", "— [service / specialty]"); return t.replace(/\bundefined\b|\bnull\b/g, "[__]"); }
  return { SPECS: SPECS, specId: specId, build: build, brief: brief, extract: extract, series: series, trend: trend, md: md };
});
