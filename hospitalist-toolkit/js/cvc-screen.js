/* Community Virtual Care (CVC) screening aid, after Island Health's CVC Eligibility & Suitability Guide (Oct 2025).
   Keyword / lab-threshold rules, unverified: confirm against the current guide before referring. Classic script (no DOM): window.CVC + module.exports. */
(function (root) {
  "use strict";
  const BEFORE = /(?:\b(?:no|not|denies|denied|without|negative for|free of|rule[ds]? out|r\/o|unlikely|possible|query|screen(?:ing)? for|family history|fhx|risk (?:of|for))\b|\?)[^.;:\n]{0,40}$/i;
  const AFTER = /^[^,;.\n]{0,30}?\b(?:negative|ruled out|excluded|vaccin\w*|immuni[sz]\w*|shot|screen\w*|prophylaxis|exposure)\b/i;
  /* first match of re in text that is not negated / hypothetical / a vaccine */
  function hit(text, re, skip) {
    const t = String(text || ""), g = new RegExp(re.source, re.flags.replace("g", "") + "g");
    let m;
    while ((m = g.exec(t))) {
      const before = t.slice(0, m.index).split(/\bbut\b|\bhowever\b/i).pop(), after = t.slice(m.index + m[0].length);
      if (BEFORE.test(before) || AFTER.test(after) || (skip && skip.test(t))) continue;
      return m[0];
    }
    return "";
  }
  const RE = {
    ckd: /\b(?:CKD|chronic kidney(?: disease)?|chronic renal (?:disease|failure|insufficiency)|ES[RK]D|end[- ]stage (?:renal|kidney))\b/i,
    liverkidney: /\b(?:cirrhosis|cirrhotic|ESLD|end[- ]stage liver|chronic liver (?:disease|failure)|liver disease|liver failure|kidney disease|kidney failure)\b/i,
    copd: /\b(?:COPD|emphysema|chronic bronchitis|chronic obstructive)\b/i,
    copdSevere: /\b(?:severe|very severe|end[- ]stage|advanced)\b|GOLD\s*(?:stage\s*|grade\s*)?(?:3|4|III|IV)\b|home (?:O2|oxygen)/i,
    hf: /\b(?:CHF|HFrEF|HFpEF|HFmrEF|heart failure)\b/i,
    htn: /\b(?:HTN|hypertension|hypertensive)\b/i,
    htnOther: /\b(?:pulmonary|portal|intracranial|ocular) (?:arterial )?hypertension\b/ig,
    t2: /\b(?:T2DM|T2D|DM ?2|DM ?II|NIDDM)\b|\btype (?:2|II) (?:diabet\w*|DM)\b/i,
    dmAny: /(?<!pre[- ]?)\bdiabet(?:es|ic)\b(?! insipidus)|\bDM\b/i,
    notT2: /\b(?:T1DM|T1D|DM ?1|type (?:1|I) (?:diabet\w*|DM)|gestational|GDM|steroid[- ]induced)\b/i,
    t1: /\b(?:T1DM|T1D|type (?:1|I) (?:diabet\w*|DM))\b/i,
    predm: /\b(?:pre-? ?diabet\w*|impaired fasting glucose|impaired glucose tolerance)\b/i,
    cancer: /\b(?:cancer|carcinoma|carcinomatosis|malignan(?:cy|t)|metasta\w*|lymphoma|leuk(?:a)?emia|myeloma|sarcoma|melanoma|glioblastoma|mesothelioma)\b/i,
    cancerSkip: /\b(?:remission|cured|resected|survivor|history of|hx of|remote|basal cell|benign)\b/i,
    neurodeg: /\b(?:amyotrophic|motor neuron(?:e)? disease|multiple sclerosis)\b/i,
    als: /\bALS\b/,
    covid: /\b(?:COVID(?:-?19)?|SARS[- ]CoV[- ]?2)\b/i,
    flu: /\b(?:influenza(?! ?like)|flu [AB])\b/i,
    rsv: /\b(?:RSV|respiratory syncytial)\b/i,
    heat: /\b(?:heat[- ](?:exhaustion|cramps?|related|stress|illness|syncope|edema|rash))\b/i,
    smoke: /\b(?:wildfire smoke|smoke inhalation|smoke exposure)\b/i,
    acuteSkip: /\b(?:asymptomatic|history of|hx of|recovered|post[- ](?:COVID|viral)|long COVID|previous|prior|in (?:19|20)\d{2})\b/i,
    severe: /\b(?:severe|critical|heat ?stroke|intubat\w*|ICU)\b/i,
    immuno: /\b(?:immunocompromi\w*|immunosuppress\w*|transplant|chemotherapy|neutropeni\w*|HIV|asplenia)\b/i,
    kcc: /\b(?:KCC|kidney care clinic|home (?:h(?:a)?emo)?dialysis|home HD|peritoneal dialysis|CAPD|CCPD)\b/i,
    insulinNew: /\bnew(?:ly)?[- ](?:start(?:ed)? )?(?:on )?insulin\b|\b(?:start(?:ed|ing)?|initiat(?:ed|ing)) (?:on )?(?:basal )?insulin\b|\binsulin (?:new )?start\b/i,
    steroidDm: /\bsteroid[- ]induced (?:hyperglyc\w*|diabet\w*)/i,
    gdm: /\b(?:gestational diabetes|GDM)\b/i
  };
  const num = v => { const n = parseFloat(String(v == null ? "" : v).replace(/[^\d.]/g, "")); return isFinite(n) ? n : null; };
  /* newest lab whose name passes; on a tie the earlier entry wins (chart results are listed first) */
  function latest(labs, test) {
    let best = null;
    (labs || []).forEach(l => {
      if (!l || !test(String(l.name || "")) || num(l.value) == null) return;
      const k = String(l.date || "") + String(l.time || "");
      if (!best || k > best.k) best = { k: k, v: num(l.value), date: l.date || "" };
    });
    return best;
  }
  const PROGRAMS = {
    chronic: { name: "Chronic Disease", pri: "CA1" },
    dmed: { name: "Diabetes Education Classes", pri: "CA1", note: "Internal RN referral" },
    prediab: { name: "Prediabetes 4-Week Program", pri: "CA1" },
    vpsc: { name: "Virtual Palliative Supportive Care (VPSC)", pri: "CA1", note: "Confirm PPS ≥ 60%" },
    caregiver: { name: "Caregiver Program", pri: "CA1", note: "Caregiver for a person needing senior-type services; about 3 months of weekly check-ins" },
    acute: { name: "Acute / Seasonal", pri: "CA3" }
  };
  /* input {age, dx:[string | {text,resolved}], labs:[{name,value,date,time}], context:'note text read only for exclusions', checks:{}} */
  function evaluate(input) {
    const i = input || {}, c = i.checks || {}, age = num(i.age);
    const dx = (i.dx || []).map(d => typeof d === "string" ? { text: d } : d).filter(d => d && String(d.text || "").trim());
    const active = dx.filter(d => !d.resolved);
    const find = (re, list, skip, strip) => {
      for (const d of list || active) { const t = strip ? d.text.replace(strip, " ") : d.text; if (hit(t, re, skip)) return d.text.trim().slice(0, 80); }
      return "";
    };
    const context = String(i.context || "") + "\n" + active.map(d => d.text).join("\n");
    const out = { matches: [], excluded: [], age: age, hasCkd: false, kccFound: hit(context, RE.kcc) };
    const add = (id, why, flags) => out.matches.push(Object.assign({ id: id, why: why.filter(Boolean), flags: (flags || []).filter(Boolean) }, PROGRAMS[id]));

    const a1cLab = latest(i.labs, n => /a1c|hba1c/i.test(n));
    let a1c = a1cLab && (a1cLab.v < 1 ? Math.round(a1cLab.v * 1000) / 10 : a1cLab.v);
    if (a1c == null) { for (const d of dx) { const m = d.text.match(/\b(?:hb)?a1c\b\D{0,8}?(\d{1,2}(?:\.\d+)?)\s*%?/i); if (m) { a1c = +m[1]; break; } } }
    const fpgLab = latest(i.labs, n => /fasting|\bfpg\b|\bac\b/i.test(n) && /glucose|\bfpg\b/i.test(n) && !/non[- ]?fasting|random/i.test(n));
    const fpg = fpgLab && fpgLab.v;
    const a1cPre = a1c != null && a1c >= 6.0 && a1c < 6.5, fpgPre = fpg != null && fpg >= 6.1 && fpg < 7.0;

    const t1 = find(RE.t1, dx);
    let t2 = find(RE.t2, dx), t2Unsure = false;
    if (!t2 && !t1) { t2 = find(RE.dmAny, dx, RE.notT2); t2Unsure = !!t2; }
    const predm = !t2 && !t1 ? find(RE.predm) : "";
    const preLab = [a1cPre ? "A1C " + a1c.toFixed(1) + "%" : "", fpgPre ? "FPG " + fpg.toFixed(1) + " mmol/L" : ""].filter(Boolean).join(", ");
    const dmHigh = !t2 && !t1 && ((a1c != null && a1c >= 6.5) || (fpg != null && fpg >= 7.0));

    /* Chronic disease */
    const ckd = find(RE.ckd), copd = find(RE.copd), hf = find(RE.hf), htn = find(RE.htn, active, null, RE.htnOther);
    out.hasCkd = !!ckd;
    const onKcc = c.kcc === "on" || (c.kcc !== "off" && !!out.kccFound);
    const why = [ckd && !onKcc ? "CKD: " + ckd : "", copd && "COPD: " + copd, t2 && "Type 2 diabetes: " + t2, !t2 && (predm || preLab) && "Prediabetes: " + (predm || preLab), hf && "Heart failure: " + hf, htn && "Hypertension: " + htn];
    if (ckd && onKcc) out.excluded.push({ name: "CKD under Chronic Disease", why: "Followed by Kidney Care Clinic / Home Dialysis" + (c.kcc === "on" ? "" : " (“" + out.kccFound + "” in the chart)") });
    if (why.some(Boolean)) {
      if (age != null && age <= 19) out.excluded.push({ name: "Chronic Disease", why: "Age " + age + " (must be over 19)" });
      else add("chronic", why, [age == null && "Age not recorded: confirm over 19", t2Unsure && "Diabetes type not stated: confirm type 2"]);
    }

    if (t2 || predm || preLab) add("dmed", [t2 ? "Type 2 diabetes: " + t2 : "Prediabetes: " + (predm || preLab)], [t2Unsure && "Diabetes type not stated: confirm type 2"]);

    /* Prediabetes 4-week program: by A1C / FPG */
    if (preLab) {
      const no = [t2 && (t2Unsure ? "diabetes" : "type 2 diabetes"), t1 && "type 1 diabetes", hit(context, RE.gdm) && "gestational diabetes", hit(context, RE.steroidDm) && "steroid-induced", hit(context, RE.insulinNew) && "new insulin start"].filter(Boolean);
      if (no.length) out.excluded.push({ name: PROGRAMS.prediab.name, why: preLab + ", but " + no.join(", ") });
      else add("prediab", [preLab]);
    } else if (dmHigh) out.excluded.push({ name: PROGRAMS.prediab.name, why: "A1C / FPG in the diabetes range: confirm the diagnosis" });

    /* Palliative supportive care */
    const copdDx = find(RE.copd);
    const vp = [find(RE.cancer, active, RE.cancerSkip), copdDx && RE.copdSevere.test(copdDx) ? copdDx : "", ckd || "", find(RE.liverkidney), hf, find(RE.neurodeg) || find(RE.als)];
    const vpWhy = vp.filter((v, k) => v && vp.indexOf(v) === k);
    if (vpWhy.length) add("vpsc", vpWhy, [copdDx && !RE.copdSevere.test(copdDx) && "COPD severity not stated (counts only if severe)"]);

    if (c.caregiver) add("caregiver", ["Ticked by clinician"]);

    /* Acute / seasonal */
    const acute = [["COVID-19", RE.covid], ["Influenza", RE.flu], ["RSV", RE.rsv], ["Heat-related illness", RE.heat], ["Wildfire smoke", RE.smoke]]
      .map(x => { const t = find(x[1], active, RE.acuteSkip); return t ? { label: x[0], text: t } : null; }).filter(Boolean);
    if (acute.length) {
      add("acute", acute.map(x => x.label + ": " + x.text), [
        acute.some(x => RE.severe.test(x.text)) && "Wording suggests severe illness: program is for mild to moderate",
        find(RE.immuno, dx) && "Immunocompromised: " + find(RE.immuno, dx),
        (ckd || copd || hf || t2 || t1) && "Has chronic disease"]);
    }
    out.priorities = ["CA1", "CA3"].filter(p => out.matches.some(m => m.pri === p));
    return out;
  }
  const pill = r => r && r.priorities.length ? "CVC: " + r.priorities.join(" · ") : "";
  /* the suitability boxes that apply to this result: [key, label] */
  function criteria(r) {
    const has = id => r.matches.some(m => m.id === id);
    return [["chs", "CHS eligible"], ["phone", "Able to use a phone"], ["interest", "Interested in improving their health"]]
      .concat(has("prediab") ? [["predmOk", "Not gestational / steroid-induced, no new insulin start"]] : [])
      .concat(has("vpsc") ? [["pps", "PPS ≥ 60%"]] : [])
      .concat(has("acute") ? [["mild", "Symptomatic now, mild to moderate"]] : []);
  }
  /* "Will refer to community virtual care" tick (checks.vcare): the one line it adds to the Daily note, discharge summary and referral note */
  const VCARE = "Will refer to community virtual care: have entered into Powercharts";
  const isVcare = l => /^\s*(?:[-•*]\s*)?will refer to community virtual care: have entered into powercharts\s*\.?\s*$/i.test(String(l || ""));
  const hasVcare = t => String(t || "").split("\n").some(isVcare);
  const isBlank = t => !String(t || "").split("\n").some(l => l.trim() && !isVcare(l));
  /* on: the line is added once, after a blank line so it is not read as part of the last problem. off: it is removed with that blank line. */
  function withVcare(text, on) {
    const t = String(text || "");
    if (on) return hasVcare(t) ? t : (t.trim() ? t.replace(/\s+$/, "") + "\n\n" : "") + VCARE;
    if (!hasVcare(t)) return t;
    const out = [], lines = t.split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (!isVcare(lines[i])) { out.push(lines[i]); continue; }
      if (out.length && !out[out.length - 1].trim() && !String(lines[i + 1] || "").trim()) out.pop();
    }
    return out.join("\n").replace(/^\n+|\n+$/g, "");
  }
  /* no patient identifiers: the clinician pastes this into their own referral */
  function referralText(r, checks) {
    const c = checks || {}, o = ["Community Virtual Care (CVC) referral screen"];
    if (!r.matches.length) o.push("No matching program.");
    r.matches.forEach(m => { o.push("- " + m.name + " (" + m.pri + "): " + m.why.join("; ")); if (m.note) o.push("  " + m.note); });
    const crit = criteria(r).concat(r.hasCkd && c.kcc === "off" ? [["kccOk", "Not on Kidney Care Clinic / Home Dialysis"]] : []);
    const ok = k => k === "kccOk" || !!c[k];
    const yes = crit.filter(x => ok(x[0])).map(x => x[1]), no = crit.filter(x => !ok(x[0])).map(x => x[1]);
    o.push("Confirmed: " + (yes.join("; ") || "none"));
    if (no.length) o.push("Not yet confirmed: " + no.join("; "));
    if (c.vcare) o.push(VCARE);
    return o.join("\n");
  }
  const api = { evaluate: evaluate, pill: pill, criteria: criteria, referralText: referralText, VCARE: VCARE, isVcare: isVcare, hasVcare: hasVcare, isBlank: isBlank, withVcare: withVcare };
  root.CVC = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
