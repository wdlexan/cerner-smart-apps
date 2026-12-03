/* Cerner "Admission History Adult" (nursing) reader for the Rounding notebook's Baseline & Social card, section A (no DOM).
   Loaded by tools/round/index.html as <script src="../../js/nursing-hx.js">; sets window.NH and window.parseCernerAdmissionHistory, and under Node module.exports = NH.
   Needs BS (js/baseline-sdoh.js) for the dropdown option wording and its keyword reader.
   parseCernerAdmissionHistory(rawText) -> { found, fields:{living,home,care,aid,adl,meds,cog,falls,driving}, flags:{alc,unsafe,mood,poly}, adlYes:[], pharmacy:{name,phone,fax,location},
                                             pain, elimination:[], immun:{tetanus,flu}, procedures:[{dt,name,comments}] }
   NH.apply(p, parsed) writes the dropdown values it found to p.baseline and keeps the summary strip data in p.baseline.nhx (saved with the notebook: localStorage 'rounding-notebook-v1' + JSON export).
   Everything is keyword / "Question : Answer" reading (UNVERIFIED decision support): check each dropdown. A value is only set when the paste says something about it. */
(function (root) {
  "use strict";
  const BS = root.BS || (typeof require === "function" ? require("./baseline-sdoh.js") : null);
  const NH = {};
  const OPT = {}; if (BS) BS.FIELDS.forEach(([k, , o]) => (OPT[k] = o));

  /* ---- Cerner metadata noise ---- */
  const NOISE_LINE = /^(?:SNOMED\s*CT\b|Recorder\s*:|Contributor\s*System\s*:|Life\s*Cycle\b|Vocabulary\s*:|Anesthesia\s*Minutes\b)/i;
  const STAMP = /^[A-Za-z][A-Za-z'’.\- ]*,\s*[A-Za-z][A-Za-z'’.\- ]*\s+[-–—]\s+\d{1,2}[- ][A-Za-z]{3,9}[- ]\d{4}(?:[ ,]+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[A-Za-z]{2,4})?)?\s*$/;   // "Last, First - 02-Dec-2026 [09:15 PST]"
  const TAIL = /\s+(?:Recorder|Contributor\s*System|Vocabulary)\s*:.*$/i;

  /* "Question : Answer" lines -> [{q, a, k}]; a line with no colon continues the previous answer (detail blocks) */
  function entries(raw) {
    const out = [];
    String(raw || "").replace(/\r/g, "").split("\n").forEach((l0) => {
      let l = l0.replace(/ /g, " ").trim(); if (!l) return;
      l = l.replace(TAIL, "").replace(/\(?\bSNOMED\s*CT\b[^)\n]*\)?/gi, "").trim();
      if (!l || NOISE_LINE.test(l) || STAMP.test(l)) return;
      let m = /^([^:\n]{2,200}?)\s*:(?:\s+(.*))?$/.exec(l);
      if (!m && l.indexOf("\t") > 0) { const i = l.indexOf("\t"); m = [l, l.slice(0, i), l.slice(i + 1)]; }
      if (m && /[A-Za-z]{3}/.test(m[1])) out.push({ q: m[1].trim(), a: (m[2] || "").trim() });
      else if (out.length) out[out.length - 1].a = (out[out.length - 1].a + " " + l).trim();
    });
    out.forEach((e) => { e.k = e.q.toLowerCase().replace(/\?+/g, "").replace(/\s+/g, " ").trim(); });
    return out;
  }
  const yn = (a) => (/^\s*(?:yes|y)\b/i.test(a || "") ? true : /^\s*(?:no|n|none|nil)\b/i.test(a || "") ? false : null);
  const find = (es, re) => es.find((e) => re.test(e.k));
  const txt = (es, re) => es.filter((e) => re.test(e.k)).map((e) => e.q + ": " + e.a).join(" . ");
  const FAM = "spouse|wife|husband|partner|daughter|son|family|friend|neighbou?r|sister|brother|children";

  function parse(rawText) {
    const es = entries(rawText), f = {}, put = (k, v) => { if (v) f[k] = v; };
    const kw = (t) => (BS && t ? BS.extract(t).fields : {});
    const R = { found: 0, fields: f, flags: {}, adlYes: [], pharmacy: {}, pain: "", elimination: [], immun: {}, procedures: [] };
    if (!es.length || !BS) return R;

    /* A. functional baseline */
    // living situation
    const social = txt(es, /social|family|\blive|living|resid|home situation|who do you/);
    let living = kw(social).living;
    if (!living) { if (new RegExp("\\bwith (?:my |his |her |their )?(?:spouse|wife|husband|partner)\\b", "i").test(social)) living = OPT.living[1]; else if (new RegExp("\\bwith (?:my |his |her |their )?(?:daughter|son|family|children|parents?|sister|brother)\\b", "i").test(social)) living = OPT.living[2]; }
    put("living", living);
    // home environment / stairs
    const st = yn((find(es, /climbing stairs|\bstairs\b/) || {}).a);
    let home = kw(social).home;
    if (home === OPT.home[1] && !/rail/i.test(social)) home = "Stairs (railing not documented)";
    if (!home && st === true) home = "Stairs (railing not documented)";
    put("home", home);
    // reliance on others
    const rely = find(es, /rely on someone/), relyYes = rely ? yn(rely.a) === true || (yn(rely.a) === null && !!rely.a) : false;
    // mobility aid
    const mob = txt(es, /mobility/);
    let aid = kw(mob).aid;
    if (!aid) {
      const aq = find(es, /mobility aids?|walking aids?|\baids?\b/);
      if (aq && (yn(aq.a) === false || /^none\b/i.test(aq.a))) aid = OPT.aid[0];
      else if (/\bscooter\b/i.test(mob)) aid = OPT.aid[4];
      else if (/\bwalker\b/i.test(mob)) aid = "Walker (type not stated)";
    }
    if (aid === OPT.aid[1] && /\bwalker\b/i.test(mob)) aid = "Walker (type not stated)";   // cane + a walker of unstated type: the walker is the bigger aid
    put("aid", aid);
    // home care support (formal first, then informal / community supports)
    const sup = txt(es, /nutrition|mobility|social|home ?care|support|service|rely|assist/);
    let care = kw(sup).care;
    if (!care) {
      const parts = [];
      if (/meals on wheels/i.test(sup)) parts.push("Meals on Wheels");
      const mob2 = txt(es, /mobility/) + " " + (rely ? rely.q + " " + rely.a : "");
      if (new RegExp("\\b(?:" + FAM + ")\\b[^.]{0,40}\\b(?:assist\\w*|help\\w*|support\\w*|stand-?by|supervis\\w+)\\b|\\b(?:assist\\w*|help\\w*)\\b[^.]{0,30}\\b(?:" + FAM + ")\\b", "i").test(mob2)) parts.push("spouse/family assists");
      else if (relyYes) parts.push("relies on someone else");
      if (parts.length) care = "Informal: " + parts.join(" + ");
    }
    put("care", care);
    // ADLs / IADLs: "Yes" answers for bathing/dressing, meals, banking, bills, legal, transport (and shopping / housework)
    const PERS = [["bathing/dressing", /bath|dress|shower|toilet|groom|feeding|eating/], ];
    const IADL = [["meals", /\bmeals?\b|cook/], ["banking", /bank/], ["bills", /\bbills?\b|financ/], ["legal decisions", /legal/], ["transportation", /transport|\bdriv|\bride/], ["shopping", /shop|grocer/], ["housework", /housework|cleaning|laundry/]];
    const yes = new Set(), asked = new Set(), personal = new Set();
    es.forEach((e) => {
      PERS.concat(IADL).forEach(([lab, re]) => {
        const isP = PERS.some((x) => x[0] === lab);
        if (re.test(e.k)) { const v = yn(e.a); if (v !== null) { asked.add(lab); if (v) { yes.add(lab); if (isP) personal.add(lab); } } }
        else if (/rely on someone|need help|assistance with/.test(e.k) && e.a && yn(e.a) === null && !/^(?:none|nil)\b/i.test(e.a) && re.test(e.a.toLowerCase())) { asked.add(lab); yes.add(lab); if (isP) personal.add(lab); }
      });
    });
    R.adlYes = Array.from(yes);
    let adl = "";
    if (kw(txt(es, /rely|help|assist|adl|depend/)).adl === OPT.adl[3]) adl = OPT.adl[3];
    else if (personal.size) adl = OPT.adl[2]; else if (yes.size) adl = OPT.adl[1]; else if (asked.size) adl = OPT.adl[0];
    put("adl", adl);
    // medication management
    const medQ = es.filter((e) => /medication|prescri|blister|dosette|pill/.test(e.k) && !/pharmacy name/.test(e.k));
    const med = medQ.map((e) => e.q + ": " + e.a).join(" . ");
    let meds = kw(med).meds;
    const diff = yn((find(es, /difficulty taking (?:your )?medication/) || {}).a);
    if (diff === true && (!meds || meds === OPT.meds[0])) meds = "Needs help (difficulty taking meds)";
    else if (!meds && diff === false) meds = OPT.meds[0];
    put("meds", meds);
    R.flags.poly = yn((find(es, /more than 5 prescribed medications?/) || {}).a) === true;
    // baseline cognition
    const dem = es.some((e) => /dementia|alzheimer/.test(e.k) && yn(e.a) === true), mem = es.some((e) => /memory|forget|confus|cognit/.test(e.k) && yn(e.a) === true), del = es.some((e) => /delirium/.test(e.k) && yn(e.a) === true);
    const cogAsked = es.some((e) => /dementia|alzheimer|memory|forget|confus|cognit|delirium/.test(e.k) && yn(e.a) !== null);
    put("cog", dem ? OPT.cog[2] : mem ? OPT.cog[1] : del ? "History of delirium — screen cognition" : cogAsked ? OPT.cog[0] : "");
    R.flags.mood = yn((find(es, /sad or anxious|felt sad|depress/) || {}).a) === true;
    // falls in past 6 months
    const fe = find(es, /fallen in the last 6 months|have you fallen|falls? in the (?:last|past) 6 months/);
    if (fe) {
      const v = yn(fe.a), det = fe.q + " " + fe.a + " " + txt(es, /^falls? details/);
      if (v === false) put("falls", OPT.falls[0]);
      else if (v === true) { const n = /\b(?:twice|several|multiple|recurrent|many|repeated)\b/i.test(det) ? 2 : ((/\b(\d+)\s*(?:times|falls?|x)\b|\bx\s*(\d+)\b/i.exec(det) || [])[1] || (/\bx\s*(\d+)/i.exec(det) || [])[1] || 1); put("falls", +n >= 2 ? OPT.falls[2] : OPT.falls[1]); }
    }
    // driving
    const dq = find(es, /\bdrive|\bdriving/);
    if (dq) { const v = yn(dq.a); if (v === true) put("driving", OPT.driving[1]); else if (v === false) put("driving", OPT.driving[0]); }

    /* summary strip */
    R.flags.alc = yn((find(es, /potential for llos|llos or alc|\balc\b/) || {}).a) === true;
    R.flags.unsafe = yn((find(es, /things at home|worry.*unsafe|feel unsafe/) || {}).a) === true;
    const pi = es.findIndex((e) => /retail pharmacy name/.test(e.k));
    if (pi >= 0) {
      R.pharmacy.name = es[pi].a;
      es.slice(pi + 1, pi + 9).some((e) => {
        if (/^(?:phone|telephone|tel)\b/.test(e.k)) R.pharmacy.phone = R.pharmacy.phone || e.a;
        else if (/^fax\b/.test(e.k)) R.pharmacy.fax = R.pharmacy.fax || e.a;
        else if (/^(?:location|city|town)\b/.test(e.k)) R.pharmacy.location = R.pharmacy.location || e.a;
        return !!(R.pharmacy.phone && R.pharmacy.fax && R.pharmacy.location);
      });
    }
    const pain = find(es, /pain\/?\s*discomfort details|pain details/);
    R.pain = pain && pain.a && yn(pain.a) !== false ? pain.a : (find(es, /\bpain\b|discomfort/) && yn(find(es, /\bpain\b|discomfort/).a) === true ? "Pain reported" : "");
    es.forEach((e) => { if (/bladder|urin|incontinen|bowel|constipat|stool|diarrh|ostomy|catheter/.test(e.k) && yn(e.a) === true) R.elimination.push(e.q.replace(/\?+$/, "").trim()); });
    R.immun.tetanus = ((find(es, /last tetanus/) || {}).a) || "";
    R.immun.flu = ((find(es, /influenza vaccine status|flu vaccine/) || {}).a) || "";

    /* procedure history: Procedure Dt/Tm + Procedure Name + Comments, nothing else */
    let cur = null;
    const ok = (s) => s && !/^(?:--+|n\/?a|none|nil|no comments?)$/i.test(s.trim());
    es.forEach((e) => {
      if (/^procedure (?:dt\/?tm|date)/.test(e.k)) { if (!cur || cur.dt) { cur = { dt: "", name: "", comments: "" }; R.procedures.push(cur); } cur.dt = e.a; }
      else if (/^procedure name/.test(e.k)) { if (!cur || cur.name) { cur = { dt: "", name: "", comments: "" }; R.procedures.push(cur); } cur.name = e.a; }
      else if (/^comments?$/.test(e.k) && cur && !cur.comments && ok(e.a)) cur.comments = e.a;
    });
    R.procedures = R.procedures.filter((x) => x.name || x.dt);
    const key = (s) => { const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }; let m;
      if ((m = /(\d{1,2})[- ]([A-Za-z]{3})[a-z]*[- ](\d{4})/.exec(s || ""))) return Date.UTC(+m[3], MON[m[2].toLowerCase()] || 0, +m[1]);
      if ((m = /(\d{4})-(\d{2})-(\d{2})/.exec(s || ""))) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
      if ((m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s || ""))) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
      return Infinity; };
    R.procedures = R.procedures.map((x, i) => ({ x, i, t: key(x.dt) })).sort((a, b) => (a.t === b.t ? a.i - b.i : a.t < b.t ? -1 : 1)).map((o) => o.x);

    R.found = Object.keys(f).length + (R.flags.alc || R.flags.unsafe ? 1 : 0) + (R.pharmacy.name ? 1 : 0) + (R.pain ? 1 : 0) + R.elimination.length + (R.immun.tetanus || R.immun.flu ? 1 : 0) + R.procedures.length;
    return R;
  }
  NH.parse = parse;

  /* write the dropdown values found, and keep the strip data, on the patient (p.baseline) */
  NH.apply = function (p, r) {
    const b = BS.state(p); let n = 0;
    Object.keys(r.fields).forEach((k) => { if (r.fields[k] && b[k] !== r.fields[k]) { b[k] = r.fields[k]; n++; } });
    b.nhx = { at: (() => { const d = new Date(), z = (n) => (n < 10 ? "0" : "") + n; return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()); })(), flags: r.flags, adlYes: r.adlYes, pharmacy: r.pharmacy, pain: r.pain, elimination: r.elimination, immun: r.immun, procedures: r.procedures };
    BS.refresh(p); return n;
  };
  NH.clear = function (p) { const b = BS.state(p); b.nhxRaw = ""; b.nhx = null; };

  root.NH = NH; root.parseCernerAdmissionHistory = parse;
  if (typeof module !== "undefined" && module.exports) module.exports = NH;
})(typeof window !== "undefined" ? window : globalThis);
