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

  /* ---- free-text sentences ("Lives independently ... She mobilizes with a walker.") ----
     Used for the dropdowns / social lines the Question : Answer reader did not fill. Negated phrases ("does not use a walker") are skipped.
     Keyword reading only (UNVERIFIED): check each dropdown. */
  const NEGP = /\b(?:no|not|never|denies|denied|without|n't|nor|neither)\s+(?:\w+\s+){0,3}$/i;
  function hits(t, re) {   // every non-negated match of re
    const g = new RegExp(re.source, "gi"), out = []; let m;
    while ((m = g.exec(t))) { const s0 = t.slice(Math.max(0, m.index - 40), m.index), cut = Math.max(s0.lastIndexOf("."), s0.lastIndexOf("\n"), s0.lastIndexOf(";")); if (!NEGP.test(cut >= 0 ? s0.slice(cut + 1) : s0)) out.push(m); if (m[0] === "") g.lastIndex++; }
    return out;
  }
  const clause = (t, i) => { const a = Math.max(t.lastIndexOf(".", i - 1), t.lastIndexOf("\n", i - 1), t.lastIndexOf(";", i - 1)) + 1, e = t.slice(i).search(/[.;\n]/); return t.slice(i, e < 0 ? t.length : i + e).trim(); };
  function freeText(raw) {
    const t = String(raw || "").replace(/[‘’]/g, "'").replace(/ /g, " "), out = { fields: {}, social: {} };
    if (!t.trim() || !BS) return out;
    const F = out.fields, base = BS.extract(t).fields || {};
    // living situation: "lives alone / independently / by herself" = Lives alone; "lives with ..." comes from the shared keyword reader
    if (base.living) F.living = base.living;
    else if (hits(t, /\blives?\s+(?:alone|independently|on\s+(?:her|his|their)\s+own|by\s+(?:her|him|them|my)self)\b/).length) F.living = OPT.living[0];
    // home care support
    if (base.care) F.care = base.care;
    else if (hits(t, /\b(?:no|without)\s+(?:any\s+)?(?:home\s?care|community\s+supports?|formal\s+supports?)\b|\bdoes(?:\s+not|n't)\s+have\s+(?:any\s+)?(?:home\s?care|supports?)\b/).length || any0(t, /\b(?:no|without)\s+(?:any\s+)?home\s?care\b/)) F.care = OPT.care[0];
    // baseline mobility aid: the biggest aid mentioned wins (wheelchair > walker > cane); "independent / unaided" only when no aid is named
    const AID = /\b(?:mobili[sz]\w*|ambulat\w*|walk\w*|uses?|using|gets?\s+around|transfers?|with)\b[^.;\n]{0,25}?\b(rollator|(?:4|four)[- ]?wheel(?:ed|er)?(?:\s+walker)?|(?:2|two)[- ]?wheel(?:ed)?\s+walker|front[- ]wheel(?:ed)?\s+walker|walker|walking\s+frame|zimmer|cane|walking\s+stick|wheel\s?chair|power\s+chair|scooter|w\/c)\b/;
    const rank = { w: 5, r: 4, t: 3, x: 3, c: 1 }; let best = "", bestR = 0;
    hits(t, AID).forEach((m) => {
      const a = m[1].toLowerCase(); let k, r;
      if (/wheel\s?chair|power chair|scooter|w\/c/.test(a)) { k = OPT.aid[4]; r = 5; }
      else if (/rollator|^(?:4|four)/.test(a)) { k = OPT.aid[2]; r = 4; }
      else if (/^(?:2|two)|front/.test(a)) { k = OPT.aid[3]; r = 4; }
      else if (/walker|frame|zimmer/.test(a)) { k = "Walker (type not stated)"; r = 3; }
      else { k = OPT.aid[1]; r = 1; }
      if (r > bestR) { best = k; bestR = r; }
    });
    if (!best && hits(t, /\b(?:mobili[sz]es?|ambulat\w+|walks?|transfers?|gets?\s+around)\s+(?:independently|unaided|without\s+(?:an?\s+)?(?:aids?|assistance|help|walker|cane))\b|\bno\s+(?:mobility\s+|walking\s+)?aids?\b|\bindependent(?:ly)?\s+(?:with\s+)?(?:mobility|ambulation)\b/).length) best = OPT.aid[0];
    if (!best && /\bbed[- ]?bound\b/i.test(t)) best = OPT.aid[5];
    if (best) F.aid = best;
    else if (base.aid && !any0(t, /\b(?:no|not|never|without|denies|n't)\b[^.;\n]{0,40}\b(?:walker|rollator|cane|wheel\s?chair|scooter|aids?)\b/)) F.aid = base.aid;   // shared reader's guess, unless the sentence negates the aid
    // baseline ADLs / IADLs
    const adlInd = hits(t, /\bindependent(?:ly)?\s+(?:for|with|in|of)\s+(?:(?:all|her|his|their|fer|basic|personal|own)\s+)*(?:ADLs?|activities\s+of\s+daily\s+living|self[- ]care)\b/).length > 0;
    const iadlInd = hits(t, /\b(?:does|do|did|manages|handles)\s+(?:her|his|their)\s+own\s+(?:cooking|cleaning|shopping|housework|laundry|banking|finances|meals)\b/).length > 0;
    const iadlHelp = /\b(?:help|assist|support)\w*\b[^.;\n]{0,25}\b(?:cooking|cleaning|shopping|groceries|housework|laundry|banking|bills|meals)\b|\b(?:cooking|cleaning|shopping|groceries|housework|laundry|banking|bills|meals)\b[^.;\n]{0,25}\b(?:done|help\w*|assist\w*)\s+by\b/i.test(t);
    if (base.adl) F.adl = base.adl;
    else if (adlInd || iadlInd) F.adl = iadlHelp ? OPT.adl[1] : OPT.adl[0];
    // driving
    if (base.driving) F.driving = base.driving;
    else if (hits(t, /\b(?:no\s+longer|doesn't|does\s+not|not)\s+driv(?:e|es|ing)\b|\bstopped\s+driving\b|\bgave\s+up\s+(?:her|his|their)?\s*(?:driving|licen[cs]e)\b/i).length || any0(t, /\b(?:no longer|does not|doesn't) drive/)) F.driving = OPT.driving[0];
    else if (hits(t, /\b(?:still\s+)?drives\b(?!\s+(?:me|him|her|them))/).length) F.driving = OPT.driving[1];

    /* social: smoking, alcohol, family (kept in the summary strip data, never overwrites a dropdown) */
    const S = out.social;
    const pk = /\b(\d+(?:\.\d+)?)(\+)?\s*[- ]?\s*(?:pack[- ]?years?|pack[- ]?yrs?|pk[- ]?yrs?)\b/i.exec(t);
    let sm = "";
    if (/\b(?:ex|former|previous)[- ]\s*smoker\b|\bquit\s+smoking\b|\bstopped\s+smoking\b|\bsmoked\b/i.test(t)) sm = "Ex-smoker";
    else if (hits(t, /\b(?:current\s+smoker|currently\s+smokes|smokes\b|smoking\s+\d+)/).length) sm = "Current smoker";
    else if (/\b(?:never\s+smoked|non-?\s?smoker|lifelong\s+non-?\s?smoker)\b/i.test(t)) sm = "Never smoker";
    if (pk) sm = (sm || "Smoker") + ", " + pk[1] + (pk[2] || "") + " pack-years";
    if (sm) S.smoking = sm;
    const alc = /\b(?:alcohol|etoh|wine|beer|liquor|spirits|drinks?|drinker|drinking)\b/i.exec(t);
    if (alc) {
      const sent = t.slice(Math.max(t.lastIndexOf(".", alc.index) + 1, t.lastIndexOf("\n", alc.index) + 1), (function () { const e = t.slice(alc.index).search(/[.\n]/); return e < 0 ? t.length : alc.index + e; })()).trim();
      const dr = /\b((?:about\s+)?(?:maybe\s+)?(?:a|one|1|two|2|3|three)\s+(?:glass(?:es)?|drinks?|beers?)(?:\s+of\s+\w+)?(?:\s+(?:now\s+and\s+then|occasionally|on\s+weekends|with\s+dinner|a\s+(?:day|week)|daily|weekly))?)/i.exec(sent);
      if (/\b(?:no|denies|does\s+not\s+drink|doesn't\s+drink|teetotal|non-?drinker|abstain\w*|never\s+drinks?)\b/i.test(sent) && !dr) S.alcohol = "None";
      else if (/\b(?:occasional\w*|now\s+and\s+then|socially|rarely|special\s+occasions|once\s+in\s+a\s+while)\b/i.test(sent)) S.alcohol = "Occasional" + (dr ? " (" + dr[1].replace(/^about\s+/i, "").replace(/^maybe\s+/i, "") + ")" : "");
      else if (dr || /\b(?:drinks?|alcohol|etoh|wine|beer)\b/i.test(sent) && /\d/.test(sent)) S.alcohol = (dr ? dr[1] : sent).replace(/^(?:has|is|she|he)\s+/i, "").slice(0, 80);
    }
    const REL = "(?:[Ss]on|[Dd]aughter|[Ss]ister|[Bb]rother|[Ww]ife|[Hh]usband|[Ss]pouse|[Pp]artner|[Nn]iece|[Nn]ephew|[Ff]riend|[Nn]eighbou?r|[Gg]randson|[Gg]randdaughter)";
    const fam = [], fm = new RegExp("\\b" + REL + "(?:\\s+[A-Z][a-z]+)?\\s+(?:lives?\\s+(?:nearby|close|close\\s+by|in\\s+town|locally|next\\s+door|with)|is\\s+(?:nearby|local|close|involved|supportive)|visits?|helps?|calls?|checks?)\\b").exec(t);
    if (fm) fam.push(clause(t, fm.index).replace(/\s+/g, " ").slice(0, 90));
    const ch = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(adult\s+)?(children|kids|sons|daughters|siblings)\b/i.exec(t);
    if (ch) fam.push(ch[1] + " " + (ch[2] || "") + ch[3].toLowerCase());
    if (fam.length) S.family = fam.join("; ");
    return out;
  }
  function any0(t, re) { return new RegExp(re.source, "i").test(t); }
  function addFree(R, raw) {
    const ft = freeText(raw); R.free = [];
    Object.keys(ft.fields).forEach((k) => { if (ft.fields[k] && !R.fields[k]) { R.fields[k] = ft.fields[k]; R.free.push(k); } });
    R.social = ft.social;
    R.found += R.free.length + Object.keys(ft.social).length;
    return R;
  }

  function parse(rawText) {
    const es = entries(rawText), f = {}, put = (k, v) => { if (v) f[k] = v; };
    const kw = (t) => (BS && t ? BS.extract(t).fields : {});
    const R = { found: 0, fields: f, flags: {}, adlYes: [], pharmacy: {}, pain: "", elimination: [], immun: {}, procedures: [], social: {}, free: [] };
    if (!es.length || !BS) return BS ? addFree(R, rawText) : R;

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
    return addFree(R, rawText);
  }
  NH.parse = parse;

  /* write the dropdown values found, and keep the strip data, on the patient (p.baseline) */
  NH.apply = function (p, r) {
    const b = BS.state(p); let n = 0;
    const free = r.free || [];
    Object.keys(r.fields).forEach((k) => { if (r.fields[k] && b[k] !== r.fields[k] && !(free.indexOf(k) >= 0 && b[k])) { b[k] = r.fields[k]; n++; } });   // free-text guesses never replace a choice already made
    b.nhx = { at: (() => { const d = new Date(), z = (n) => (n < 10 ? "0" : "") + n; return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()); })(), flags: r.flags, adlYes: r.adlYes, pharmacy: r.pharmacy, pain: r.pain, elimination: r.elimination, immun: r.immun, procedures: r.procedures, social: Object.assign({}, (b.nhx && b.nhx.social) || {}, r.social || {}) };
    BS.refresh(p); return n;
  };
  NH.clear = function (p) { const b = BS.state(p); b.nhxRaw = ""; b.nhx = null; };

  root.NH = NH; root.parseCernerAdmissionHistory = parse;
  if (typeof module !== "undefined" && module.exports) module.exports = NH;
})(typeof window !== "undefined" ? window : globalThis);
