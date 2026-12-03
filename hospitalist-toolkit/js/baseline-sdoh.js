/* "Baseline & Social (SDOH)" logic for the Rounding notebook's Basics tab (no DOM).
   Loaded by tools/round/index.html as <script src="../../js/baseline-sdoh.js">; sets window.BS and, under Node, module.exports.
   State is p.baseline = { raw, nhxRaw (pasted nursing admission Hx), nhx (its summary-strip data, see nursing-hx.js), living, home, care, aid, adl, meds, cog, falls, driving, sdoh:{housing,food,transport,cost,lang,literacy,safety}, lang, summary }
   (saved in localStorage 'rounding-notebook-v1' and in its JSON export; summary is the "Baseline & Social:" line, kept up to date so notebook-open.js / TKSyncNotebook can copy it).
   extract(text) reads a pasted social / baseline / SW note by keywords (negated phrases like "no food insecurity" are ignored). Everything is keyword-based decision support (UNVERIFIED):
   check the dropdowns and chips by hand. Other modules read this through fallReason / barrierLines / followLines / summary / physioLine. */
(function (root) {
  "use strict";
  const BS = {};
  /* [key, label, options] in display order */
  BS.FIELDS = [
    ["living", "Living situation", ["Lives alone", "With spouse/partner", "With family", "Assisted living", "Long-term care (LTC)", "Unhoused / Shelter"]],
    ["home", "Home environment / stairs", ["Single-level / Elevator", "Stairs (has railing)", "Stairs (no railing / hazard)", "Unsafe / Utilities issue"]],
    ["care", "Home care support", ["None", "Pending / Waitlisted", "1–3x/week", "Daily (OD)", "Twice daily (BID)", "3–4x/day (TID/QID)", "24/7 private/family care"]],
    ["aid", "Baseline mobility aid", ["None (Independent)", "Cane", "4-Wheeled Walker (4WW)", "2-Wheeled Walker", "Wheelchair / Scooter", "Bedbound"]],
    ["adl", "Baseline ADLs / IADLs", ["Fully independent", "Independent ADLs / Family helps IADLs", "Needs bathing/dressing assist", "Dependent"]],
    ["meds", "Medication management", ["Self-manages", "Blister pack / Dosette", "Family manages", "Home care nurse administers"]],
    ["cog", "Baseline cognition", ["Intact", "Mild cognitive impairment", "Dementia", "Unclear / Needs screen"]],
    ["falls", "Falls in past 6 months", ["None", "1 fall", "Recurrent falls (≥ 2)"]],
    ["driving", "Driving status", ["Does not drive", "Drives (no concerns)", "Drives — needs fitness-to-drive review"]]
  ];
  BS.CHIPS = [
    ["housing", "Housing / Utilities Risk"], ["food", "Food Insecurity"], ["transport", "Transportation Barrier"], ["cost", "Med Cost / PharmaCare SA Needed"],
    ["lang", "Language / Interpreter Needed"], ["literacy", "Low Health Literacy / Teach-Back"], ["safety", "Personal / Home Safety Risk"]
  ];
  const OPT = {}; BS.FIELDS.forEach(([k, , o]) => (OPT[k] = o));
  BS.blank = () => ({ raw: "", living: "", home: "", care: "", aid: "", adl: "", meds: "", cog: "", falls: "", driving: "", sdoh: {}, lang: "", summary: "", nhxRaw: "", nhx: null });
  BS.state = (p) => { const b = p.baseline && typeof p.baseline === "object" ? p.baseline : (p.baseline = BS.blank()); if (!b.sdoh || typeof b.sdoh !== "object") b.sdoh = {}; return b; };
  const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);

  /* ---------- extraction ---------- */
  const NEG = /\b(?:no|not|never|denies|denied|without|negative for|nil|r\/o|rule out|declined)\s+(?:\w+\s+){0,3}$/i;
  /* first match of re in text that is not negated ("no food insecurity"); null if none */
  function hit(text, re) {
    const g = new RegExp(re.source, "gi"); let m;
    while ((m = g.exec(text))) { const s = text.slice(Math.max(0, m.index - 40), m.index), cut = Math.max(s.lastIndexOf("."), s.lastIndexOf("\n"), s.lastIndexOf(";")), pre = cut >= 0 ? s.slice(cut + 1) : s; if (!NEG.test(pre)) return m; }
    return null;
  }
  const any = (text, re) => !!new RegExp(re.source, "i").exec(text);   // pattern already contains its own "no ..." wording: no negation check
  const WORDN = { one: 1, a: 1, two: 2, three: 3, four: 4, five: 5, six: 6, several: 2, multiple: 2, many: 2, recurrent: 2 };
  const LANGS = "Punjabi|Cantonese|Mandarin|Tagalog|Filipino|Hindi|Urdu|Korean|Vietnamese|Farsi|Persian|Arabic|Spanish|Russian|Ukrainian|Polish|Portuguese|Italian|Greek|German|French|Japanese|Tamil|Gujarati|Cree|Somali|Amharic|Tigrinya|Dari|Pashto|Bengali|Nepali|Swahili|Turkish|Hebrew|Hungarian|Romanian|Serbian|Croatian|Chinese|ASL";
  const LANG_RE = new RegExp("\\b(" + LANGS + ")(?:[- ](?:speaking|speaker|interpreter|only))|(?:speaks|speaking|primary language|preferred language|first language|language)\\s*(?:is|:)?\\s*(" + LANGS + ")\\b", "i");

  const L = OPT.living, H = OPT.home, C = OPT.care, A = OPT.aid, D = OPT.adl, M = OPT.meds, G = OPT.cog, F = OPT.falls, V = OPT.driving;
  function fieldsFrom(t) {
    const f = {}, set = (k, v) => { if (v && f[k] === undefined) f[k] = v; };
    // living
    if (hit(t, /\b(?:long[- ]term care|LTC|care home|nursing home|residential care)\b(?! (?:placement|bed|being considered|referral|application|pending))/)) set("living", L[4]);
    else if (hit(t, /\bassisted living\b/)) set("living", L[3]);
    else if (hit(t, /\b(?:homeless|unhoused|no fixed address|living in (?:a )?(?:shelter|car|tent)|lives? in (?:a )?(?:shelter|car|tent)|staying in (?:a )?shelter)\b/)) set("living", L[5]);
    else if (hit(t, /\b(?:lives?|living|resides?) (?:alone|by (?:him|her|them)sel(?:f|ves))\b/)) set("living", L[0]);
    else if (hit(t, /\b(?:lives?|living|resides?) with (?:his |her |their |a )?(?:spouse|wife|husband|partner|significant other)\b/)) set("living", L[1]);
    else if (hit(t, /\b(?:lives?|living|resides?) with (?:his |her |their |a )?(?:daughter|son|family|children|kids|sister|brother|mother|father|parents?|grand\w+|niece|nephew|roommate|friend|caregiver)\b/)) set("living", L[2]);
    // home / stairs
    if (hit(t, /\b(?:eviction|uninhabitable|unsafe (?:home|housing|living)|utilit\w+ (?:cut|disconnect\w*|shut ?off)|no (?:heat|hydro|electricity|running water|power)|hoarding|infest\w+)\b/)) set("home", H[3]);
    else if (any(t, /\bstairs?\b[^.\n]{0,40}\bno (?:hand)?rail|\bno (?:hand)?rail[^.\n]{0,30}\bstairs?\b|\bstairs?\b[^.\n]{0,25}\b(?:unsafe|hazard\w*|steep)\b|\bunsafe stairs\b/)) set("home", H[2]);
    else if (hit(t, /\bstairs?\b[^.\n]{0,40}\b(?:hand)?rail|\b(?:hand)?rail\w*[^.\n]{0,30}\bstairs?\b|\b\d+ (?:steps|stairs)\b|\bsplit[- ]level\b|\bmulti[- ]?level\b|\btwo[- ]storey\b|\bbasement\b|\bsecond floor\b/)) set("home", H[1]);
    else if (hit(t, /\b(?:single|one)[- ](?:level|storey|story|floor)\b|\bbungalow\b|\brancher\b|\bground floor\b|\belevator\b|\blift in (?:the )?building\b|\bno stairs\b|\bwheelchair accessible\b/)) set("home", H[0]);
    // home care
    const sent = t.split(/(?<=[.;!?])\s+|\n+/).filter((s) => /\bhome ?care\b|\bhome support\b|\bPSW\b|\bcare ?aide\b|\bcaregivers?\b|\bnurse visits?\b|\bcommunity (?:nursing|care)\b|\bHCC\b|\bHome and Community Care\b|\bprivate care\b|\bpaid care\b/i.test(s));
    const cs = sent.join(" . ");
    if (any(t, /\bno (?:formal |regular |paid |ongoing |current )?(?:home ?care|home support|services|community (?:supports?|services?|care)|formal supports?|caregiver)\b|\bdeclined home ?care\b|\bnot (?:receiving|getting|on) home ?care\b|\bno care at home\b/)) set("care", C[0]);
    else if (cs) {
      if (any(cs, /\b(?:referral|pending|waitlist\w*|wait list|awaiting|applied|application|requested|not yet started|to start)\b/) && !any(cs, /\b(?:already|currently|receives?|receiving|in place)\b/)) set("care", C[1]);
      else if (any(cs, /\b24\s*\/\s*7\b|\b24[- ]hours?\b|\blive[- ]in\b|\baround the clock\b|\bround[- ]the[- ]clock\b/)) set("care", C[6]);
      else if (any(cs, /\b(?:3|4|three|four)\s*(?:x|×|times)\s*(?:\/|a|per)?\s*(?:day|daily)\b|\bTID\b|\bQID\b|\bthree times (?:a |per )?day\b/)) set("care", C[5]);
      else if (any(cs, /\btwice (?:a |per )?day\b|\bBID\b|\b2\s*(?:x|×)\s*(?:\/|a|per)?\s*(?:day|daily)\b|\bAM and PM\b/)) set("care", C[4]);
      else if (any(cs, /\b(?:daily|once (?:a |per )?day|OD|every day|1\s*(?:x|×)\s*(?:\/|a|per)?\s*day)\b/)) set("care", C[3]);
      else if (any(cs, /\b(?:[1-3](?:\s*[-–]\s*[1-3])?|one|two|three)\s*(?:x|×|times)\s*(?:\/|a|per)?\s*(?:week|wk)\b|\bweekly\b|\bonce (?:a |per )?week\b|\btwice (?:a |per )?week\b|\bevery (?:other|few) days?\b/)) set("care", C[2]);
    }
    // mobility aid
    if (hit(t, /\bbed-?bound\b/)) set("aid", A[5]);
    else if (hit(t, /\b(?:wheelchair|w\/c|scooter|power ?chair|mobility scooter)\b/)) set("aid", A[4]);
    else if (hit(t, /\b(?:4[- ]?ww|4[- ]wheel(?:ed)? walker|four[- ]wheel(?:ed)? walker|rollator)\b/)) set("aid", A[2]);
    else if (hit(t, /\b(?:2[- ]?ww|2[- ]wheel(?:ed)? walker|two[- ]wheel(?:ed)? walker|front[- ]wheel(?:ed)? walker|FWW)\b/)) set("aid", A[3]);
    else if (hit(t, /\b(?:cane|walking stick)\b/)) set("aid", A[1]);
    else if (any(t, /\b(?:independent(?:ly)? (?:with )?(?:mobility|ambulat\w+|walking)|ambulat\w+ independently|walks? independently|no (?:walking |mobility )?aids?|without (?:a )?(?:walking |mobility )?aids?|no walker or cane)\b/)) set("aid", A[0]);
    // ADLs / IADLs
    if (hit(t, /\b(?:fully dependent|total care|dependent (?:for|with|in) (?:all |most )?(?:ADLs?|care|personal care)|requires? total assist\w*)\b/)) set("adl", D[3]);
    else if (any(t, /\b(?:needs?|requires?|receives?|assist\w*|help\w*|supervis\w+)\b[^.\n]{0,30}\b(?:bath\w*|showers?|dress\w*|personal care|toilet\w*|grooming)\b|\b(?:bath\w*|showers?|dress\w*|personal care)\b[^.\n]{0,25}\b(?:assist\w*|help|supervis\w+)\b/) && !any(t, /\bindependent (?:with|in|for) (?:all )?(?:bath\w*|dress\w*|personal care)/)) set("adl", D[2]);
    else if (any(t, /\b(?:fully independent|independent (?:with|in|for) (?:all )?(?:ADLs?\s*(?:and|&|\/|,)\s*IADLs?|ADLs and IADLs|activities of daily living and instrumental)|independent in all (?:ADLs?|activities))\b/)) set("adl", D[0]);
    else if (any(t, /\b(?:independent (?:with|in|for) (?:basic |personal )?ADLs?|ADLs? independent)\b|\b(?:family|daughter|son|spouse|wife|husband|partner|neighbour|neighbor|friend)\b[^.\n]{0,50}\b(?:IADLs?|shopp\w+|groceries|meals?|cook\w*|clean\w*|housekeep\w*|financ\w*|bills|laundry|transport\w*|drives? (?:him|her|them))\b|\bhelp(?:s|ed)? with IADLs?\b/)) set("adl", D[1]);
    // medication management
    if (any(t, /\b(?:home ?care |community )?(?:nurse|nursing|PSW|care ?aide|staff|caregiver)\b[^.\n]{0,35}\b(?:administer\w*|gives?|dispens\w*|manages?|supervis\w+|sets? up)\b[^.\n]{0,20}\b(?:meds?|medications?|pills)\b|\b(?:meds?|medications?) (?:are )?(?:administered|given|dispensed) by (?:the )?(?:home ?care |facility |nursing )?(?:nurse|staff|PSW)\b|\bnursing staff (?:gives?|administers?)\b|\bfacility (?:staff )?(?:administers?|gives?) (?:meds?|medications?)\b/)) set("meds", M[3]);
    else if (any(t, /\b(?:daughter|son|wife|husband|spouse|family|sister|brother|partner|niece|nephew|friend)\b[^.\n]{0,30}\b(?:manages?|gives?|sets? up|administers?|dispenses?|helps?(?: (?:him|her|them))? with|fills?)\b[^.\n]{0,20}\b(?:meds?|medications?|pills|pillbox|dosette)\b|\b(?:meds?|medications?) (?:are )?(?:managed|given|administered|set up) by (?:his |her |their )?(?:daughter|son|wife|husband|spouse|family|sister|brother|partner)\b|\bfamily manages? (?:the )?(?:meds?|medications?)\b/)) set("meds", M[2]);
    else if (hit(t, /\b(?:blister ?pack\w*|dosette|compliance pack\w*|multi-?dose pack\w*|pharmacy pack\w*|pill ?organi[sz]er|pillbox|webster ?pack\w*)\b/)) set("meds", M[1]);
    else if (hit(t, /\b(?:self[- ]?manages?|manages (?:his|her|their) own (?:meds?|medications?)|independent (?:with|for|in) (?:meds?|medications?)|takes (?:his|her|their) own (?:meds?|medications?)|medications? (?:independent|self))\b/)) set("meds", M[0]);
    // baseline cognition
    if (hit(t, /\b(?:dementia|alzheimer\w*|major neurocognitive disorder|vascular cognitive impairment)\b/)) set("cog", G[2]);
    else if (hit(t, /\b(?:MCI|mild cognitive impairment|mild neurocognitive\w*|memory (?:concerns?|issues?|problems?|loss|impairment)|forgetful\w*|short[- ]term memory (?:loss|issues?|problems?))\b/)) set("cog", G[1]);
    else if (any(t, /\b(?:cognition (?:is )?(?:intact|normal)|(?:cognitively|mentally) (?:intact|normal|sharp)|no cognitive (?:concerns?|impairment|issues?|decline)|no memory (?:concerns?|issues?|problems?)|baseline cognition (?:is )?(?:intact|normal))\b/)) set("cog", G[0]);
    else if (any(t, /\b(?:needs? (?:a )?(?:cognitive |memory )?screen\w*|cognition (?:is )?unclear|unclear (?:baseline )?cognition|baseline cognition unclear|cognitive screen (?:pending|needed)|MoCA (?:pending|needed|to be done)|collateral needed)\b/)) set("cog", G[3]);
    // falls in past 6 months
    if (any(t, /\b(?:no (?:recent |known |prior |previous )?falls?|denies (?:any |recent )?falls?|no falls? (?:in|over|within|at home|reported)|falls?\s*[:=]\s*(?:none|nil|no|0)\b|0 falls?|zero falls?)\b/)) set("falls", F[0]);
    else {
      const m1 = /\b(\d+|one|two|three|four|five|six|several|multiple|many)\s+(?:(?!(?:days?|weeks?|months?|years?|hours?|ago|since|after)\b)[a-z-]+\s+){0,2}falls?\b/i.exec(t), m2 = /\bfalls?\s*(?:x|×)\s*(\d+)\b/i.exec(t);
      let n = 0;
      if (m1 && !NEG.test(t.slice(Math.max(0, m1.index - 30), m1.index))) n = /^\d+$/.test(m1[1]) ? +m1[1] : (WORDN[m1[1].toLowerCase()] || 0);
      else if (m2) n = +m2[1];
      else if (hit(t, /\b(?:recurrent|repeated|frequent|multiple) falls?\b|\bfallen (?:twice|several times|multiple times|repeatedly)\b|\bfell (?:twice|several times|multiple times|repeatedly)\b|\bhistory of falls\b/)) n = 2;
      else if (hit(t, /\b(?:fell|had a fall|a fall|one fall|single fall|mechanical fall|fall at home|fall last)\b/)) n = 1;
      if (n >= 2) set("falls", F[2]); else if (n === 1) set("falls", F[1]);
    }
    // driving
    if (any(t, /\b(?:fitness[- ]to[- ]drive|driving (?:concerns?|safety|assessment)|unsafe to drive|should not (?:be )?driv\w+|needs? (?:a )?driv\w+ (?:assessment|review)|driver'?s? (?:medical|assessment)|MV2351|DriveABLE)\b/)) set("driving", V[2]);
    else if (any(t, /\b(?:does(?:n't| not) drive|no longer drives?|stopped driving|gave up (?:his |her |their )?(?:licen[cs]e|driving)|non-?driver|no (?:car|vehicle|driver'?s licen[cs]e)|doesn'?t have a (?:car|licen[cs]e))\b/)) set("driving", V[0]);
    else if (hit(t, /\b(?:still driv(?:es?|ing)|drives (?:independently|locally|himself|herself|themselves)?|is driving|currently driving|continues? to drive|active driver|driving (?:short|local) distances?|has a (?:car|vehicle|driver'?s licen[cs]e))\b/)) {
      /* drives, and the same line gives a reason to check: concern, "despite" cognitive decline / falls, an accident */
      const dl = t.split(/\n+/).filter((x) => /driv/i.test(x)).join(" ");
      set("driving", hit(dl, /\b(?:despite|safety concerns?|concerns? (?:about|regarding|re|for) (?:his |her |their )?(?:driving|safety)|unsafe|cognitive decline|dementia|MCI|recent falls?|seizures?|collisions?|accidents?|near[- ]miss\w*)\b/) ? V[2] : V[1]);
    }
    return f;
  }
  function chipsFrom(t) {
    const c = {}, lang = LANG_RE.exec(t);
    if (hit(t, /\b(?:homeless|unhoused|eviction|evicted|rent arrears|unstable housing|housing (?:insecurity|instability|concerns?|issues?|crisis)|behind on rent|utilit\w+ (?:cut|disconnect\w*|shut ?off)|no (?:heat|hydro|electricity|running water)|precarious(?:ly)? housed|couch[- ]surfing|(?:in|at) (?:a )?shelter)\b/)) c.housing = true;
    if (hit(t, /\b(?:food insecurity|food[- ]insecure|food bank|can'?t afford (?:food|groceries)|unable to afford (?:food|groceries)|skips? meals|not enough (?:food|to eat)|goes hungry|no groceries|no food at home|meals on wheels)\b/)) c.food = true;
    if (hit(t, /\b(?:transport\w* (?:barriers?|issues?|problems?|concerns?|difficult\w*)|no (?:transport\w*|car|ride|way to get)|can'?t get to (?:appointments?|clinic)|unable to get to (?:appointments?|clinic)|relies on (?:the )?(?:bus|handydart|taxi|rides|others for rides)|handydart|missed appointments? (?:due to|because of) transport\w*|no vehicle)\b/)) c.transport = true;
    if (hit(t, /\b(?:can'?t afford (?:his |her |their )?(?:meds?|medications?|prescriptions?)|unable to afford (?:meds?|medications?|prescriptions?)|medication costs?|cost of (?:meds?|medications?)|no (?:drug|medication|extended health|pharma\w*) (?:coverage|plan|benefits)|uninsured|PharmaCare|pharma care|special authority|fair pharmacare|(?:skips?|stopped|rationing) (?:meds?|medications?|doses|pills) (?:due to|because of) cost|no (?:private )?insurance)\b/)) c.cost = true;
    if (lang || hit(t, /\b(?:interpreter|limited English|(?:does(?:n't| not)|doesn'?t) speak (?:any )?English|non-English|language barrier|English (?:as a )?second language|ESL|speaks little English|no English)\b/)) { c.lang = true; if (lang) c.langName = (lang[1] || lang[2] || "").replace(/^./, (x) => x.toUpperCase()); }
    if (hit(t, /\b(?:low (?:health )?literacy|poor (?:health )?literacy|limited (?:health )?literacy|illiterate|cannot read|can'?t read|unable to read|difficulty (?:reading|understanding (?:instructions|written))|teach[- ]?back|health literacy)\b/)) c.literacy = true;
    if (hit(t, /\b(?:domestic (?:violence|abuse)|intimate partner violence|IPV|elder (?:abuse|neglect)|(?<!substance |alcohol |drug |opioid )abus(?:e|ed|ive)|(?:self[- ])?neglect\w*|unsafe (?:at )?home|not safe (?:at|in) (?:the )?home|safety concerns? (?:at|in) (?:the )?home|firearms?|(?:financial )?exploitation|caregiver (?:burnout|stress|unable)|home (?:is )?unsafe|hoarding|fears? (?:for|of) (?:his|her|their) safety)\b/)) c.safety = true;
    return c;
  }
  /* { fields:{key:value}, chips:{key:true}, lang } from pasted text */
  BS.extract = function (text) {
    const t = String(text || "").replace(/[‘’]/g, "'").replace(/ /g, " "), ch = chipsFrom(t);
    const lang = ch.langName || ""; delete ch.langName;
    return { fields: t.trim() ? fieldsFrom(t) : {}, chips: ch, lang };
  };
  /* write an extraction into p.baseline: parsed dropdowns replace the old choice, chips are only ever switched on; returns how many things changed */
  /* Isolation precautions from note text: "Isolation Precautions: Droplet / Contact (pending viral panel)", "on contact precautions for C. diff",
     "neutropenic precautions". Returns "" when none is stated (or it says none / standard). Never reads "social isolation". */
  BS.isolation = function (text) {
    const t = String(text || ""); if (!t.trim()) return "";
    let seg = ""; const lab = /(?<!social )\bisolation(?:\s+(?:precautions?|status|type))?\s*[:=\-–]\s*([^\n]*)/i.exec(t);
    if (lab) { seg = lab[1]; if (/^\s*(?:none|nil|no\b|not required|standard|routine|n\/?a|negative|not on)/i.test(seg)) return ""; }
    const kw = hit(t, /\b(?:airborne|droplet|contact|neutropenic|protective|reverse)\b[^.\n]{0,25}?\b(?:isolation|precautions?)\b/);
    const tail = kw ? t.slice(kw.index, kw.index + kw[0].length + 30).split(/[\n;]/)[0] : "";   // a little after the match, so "contact precautions for C. diff" is seen
    const c = (seg + " " + tail).trim(); if (!c) return "";
    const f = [];
    if (/\bairborne\b|\bTB\b|tubercul|negative[- ]pressure|\bN95\b/i.test(c)) f.push("Airborne");
    if (/\bdroplet\b/i.test(c)) f.push("Droplet");
    const cdiff = /\bc\.?\s?diff|clostrid/i.test(c);
    if (/\bcontact\b|\bMRSA\b|\bVRE\b|\bESBL\b|\bCPE\b|\bCRE\b/i.test(c) || cdiff) f.push("Contact");
    if (/neutropeni|\bprotective\b|\breverse\b/i.test(c)) f.push("Neutropenic");
    if (!f.length) return "";
    if (f.length === 1 && f[0] === "Contact" && cdiff) return "Contact plus (C. diff)";
    return f.map((x, i) => (i ? x.toLowerCase() : x)).join("/");
  };
  /* Isolation from organism / diagnosis keywords anywhere in the notes (admission + daily notes): "covid", "MRSA", "TB" ... with no word "isolation" needed.
     Returns { iso, off } : iso is one of the Basics → Isolation options ("" when nothing is triggered), off = true when a later
     "off isolation / isolation discontinued" statement follows the last trigger. Negated mentions ("no covid", "covid negative", "r/o covid ruled out",
     vaccine / history-of mentions) are skipped. Keyword rules are unverified decision support: check against local IPAC policy. */
  const ISO_DROP = /\b(?:covid(?:-?19)?|sars-?cov-?2|influenza|flu\s*[ab]|rsv|pertussis|meningitis|acute\s+respiratory\s+illness)\b/gi;
  const ISO_CONT = /\b(?:mrsa|vre|esbl|cpe|cre|c\.?\s*diff(?:icile)?|candida\s+auris|c\.?\s*auris|norovirus|scabies)\b/gi;
  const ISO_AIR = /\b(?:(?:active|r\/o|rule\s*out)\s+)?(?:tb|tuberculosis|afb\s*\+)(?![a-z])|\bmeasles\b|\bvaricella\b|\bchickenpox\b|\bdisseminated\s+zoster\b/gi;
  const ISO_PRE_NEG = /\b(?:no|not|never|denies|denied|without|nil|neg(?:ative)?\s+for|negative|r\/o\s+ruled\s+out|history\s+of|hx\s+of|h\/o|prior|previous|past|recovered\s+from|resolved|vaccin\w+\s+(?:for|against)|immuni[sz]\w*\s+(?:for|against))\s+(?:\w+\s+){0,2}$/i;
  const ISO_SUF_NEG = /^\s*[:\-–=(]?\s*(?:(?:test|pcr|rat|nat|swab|screen|result|resp(?:iratory)?\s+panel|was|is|now|came\s+back|x\s*\d)\s*[:\-–=]?\s*){0,3}[(-]?\s*(?:neg(?:ative)?|not\s+detected|ruled\s+out|excluded|\(-\)|-ve|resolved|cleared|vaccin\w+|shot|immuni[sz]\w*)\b/i;
  const ISO_OFF = /\b(?:off\s+isolation|no\s+(?:further\s+|longer\s+)?isolation(?:\s+(?:needed|required))?|isolation\s+(?:discontinued|d\/c'?d|lifted|removed|stopped|cleared|not\s+(?:needed|required))|(?:discontinued|d\/c'?d|lifted|removed|stopped)\s+(?:contact\s+|droplet\s+|airborne\s+)?(?:isolation|precautions))\b/gi;
  BS.isolationFromText = function (text) {
    const t = String(text || "").replace(/[‘’]/g, "'");
    if (!t.trim()) return { iso: "", off: false };
    const got = { air: false, drop: false, cont: false, cdiff: false }; let last = -1;
    const scan = (re, kind) => {
      const g = new RegExp(re.source, "gi"); let m;
      while ((m = g.exec(t))) {
        const i = m.index, ls = Math.max(t.lastIndexOf(".", i - 1), t.lastIndexOf("\n", i - 1), t.lastIndexOf(";", i - 1)) + 1;
        const pre = t.slice(Math.max(ls, i - 45), i), rest = t.slice(i + m[0].length), e = rest.search(/[.;\n]/), tail = e < 0 ? rest : rest.slice(0, e);
        if (ISO_PRE_NEG.test(pre) || ISO_SUF_NEG.test(tail) || /\bruled\s+out\b/i.test(t.slice(ls, i + m[0].length + (e < 0 ? rest.length : e)))) continue;
        got[kind] = true; if (kind === "cont" && /c\.?\s*diff|clostrid/i.test(m[0])) got.cdiff = true;
        last = Math.max(last, i);
      }
    };
    scan(ISO_AIR, "air"); scan(ISO_DROP, "drop"); scan(ISO_CONT, "cont");
    let off = false; const og = new RegExp(ISO_OFF.source, "gi"); let om;
    while ((om = og.exec(t))) { if (om.index > last) off = true; }
    if (off || !(got.air || got.drop || got.cont)) return { iso: "", off };
    let iso;
    if (got.air) iso = got.cont || got.drop ? "Airborne/contact" : "Airborne";
    else if (got.drop) iso = "Droplet/contact";
    else iso = got.cdiff && !/\b(?:mrsa|vre|esbl|cpe|cre|auris|norovirus|scabies)\b/i.test(t) ? "Contact plus (C. diff)" : "Contact";
    return { iso, off: false };
  };
  BS.apply = function (p, text) {
    const b = BS.state(p), r = BS.extract(text); let n = 0;
    Object.keys(r.fields).forEach((k) => { if (b[k] !== r.fields[k]) { b[k] = r.fields[k]; n++; } });
    Object.keys(r.chips).forEach((k) => { if (!b.sdoh[k]) { b.sdoh[k] = true; n++; } });
    if (r.lang && !b.lang) { b.lang = r.lang; n++; }
    const iso = BS.isolation(text); if (iso) { p.basics = p.basics || {}; if (!p.basics.isolation) { p.basics.isolation = iso; n++; } }   // Basics → Isolation, only filled when empty
    BS.refresh(p); return { changed: n, fields: Object.keys(r.fields).length, chips: Object.keys(r.chips).length };
  };
  BS.toggle = function (p, key, on) { const b = BS.state(p); b.sdoh[key] = on === undefined ? !b.sdoh[key] : !!on; if (key === "lang" && !b.sdoh.lang) b.lang = ""; BS.refresh(p); return b.sdoh[key]; };

  /* ---------- derived facts ---------- */
  const needsAssist = (b) => b.adl === D[2] || b.adl === D[3];
  BS.highRisk = (p) => { const b = BS.state(p); return b.living === L[0] && needsAssist(b) && b.care === C[0]; };
  BS.chipsOn = (p) => { const b = BS.state(p); return BS.CHIPS.filter(([k]) => b.sdoh[k]).map(([k, label]) => (k === "lang" && b.lang ? "Interpreter: " + b.lang : label)); };
  BS.any = (p) => { const b = BS.state(p); return BS.FIELDS.some(([k]) => b[k]) || BS.CHIPS.some(([k]) => b.sdoh[k]); };
  /* reason text for the High Fall Risk rule ("" when there is no fall in the past 6 months) */
  BS.fallReason = (p) => { const b = p && p.baseline; if (!b) return ""; return b.falls === F[1] ? "1 fall in the past 6 months (Baseline & Social)" : b.falls === F[2] ? "Recurrent falls (≥ 2) in the past 6 months (Baseline & Social)" : ""; };

  /* barrier lines for the Discharge tab: { func:[], soc:[] } */
  BS.barrierLines = function (p) {
    const b = BS.state(p), func = [], soc = [], s = b.sdoh;
    if (b.home === H[3]) func.push("Unsafe home / utilities issue — Social Work and OT home-safety review before discharge");
    if (b.home === H[2]) func.push("Stairs at home without a railing / hazard — OT home assessment, railing or equipment");
    if (b.adl === D[2]) func.push("Baseline: needs bathing / dressing assistance — home care / OT plan for personal care");
    if (b.adl === D[3]) func.push("Baseline: dependent for ADLs — confirm care level (home care, 24/7 care or LTC)");
    if (BS.highRisk(p)) soc.push("Lives alone, needs ADL assistance and has no home care — Social Work consult and home care referral before discharge");
    if (b.living === L[5]) soc.push("Unhoused / shelter — Social Work consult for housing and discharge destination");
    if (b.care === C[1]) soc.push("Home care pending / waitlisted — confirm start date before discharge");
    if (b.cog === G[2]) soc.push("Dementia at baseline — supervision plan, capacity and SDM / family involvement");
    if (b.cog === G[3]) soc.push("Baseline cognition unclear — cognitive screen (MoCA / 4AT) and collateral history");
    if (s.housing) soc.push("Housing / utilities risk — Social Work consult");
    if (s.food) soc.push("Food insecurity — Dietitian referral and Meals on Wheels / food-bank resources");
    if (s.transport) soc.push("Transportation barrier — handyDART / ride for discharge and follow-up visits");
    if (s.cost) soc.push("Medication cost — BC PharmaCare Special Authority / Fair PharmaCare check before discharge");
    if (s.lang) soc.push("Interpreter needed" + (b.lang ? " (" + b.lang + ")" : "") + " — use a medical interpreter for discharge instructions");
    if (s.literacy) soc.push("Low health literacy — use teach-back for medications and instructions");
    if (s.safety) soc.push("Personal / home safety risk — Social Work consult; confirm a safe discharge destination");
    return { func, soc };
  };
  /* follow-up lines for the Discharge tab ("Follow-Up Needed") */
  BS.followLines = function (p) {
    const b = BS.state(p), s = b.sdoh, o = [];
    if (BS.highRisk(p) || b.living === L[5] || s.housing || s.safety) o.push("Social Work consult / follow-up for discharge plan and community supports");
    if (b.care === C[1] || BS.highRisk(p)) o.push("Home care (Home and Community Care) referral — confirm start date");
    if (s.cost) o.push("BC PharmaCare Special Authority / Fair PharmaCare registration check");
    if (s.transport) o.push("handyDART / transportation arranged for follow-up appointments");
    if (s.food) o.push("Meals on Wheels / dietitian referral");
    if (s.lang) o.push("Medical interpreter" + (b.lang ? " (" + b.lang + ")" : "") + " for discharge teaching and follow-up appointments");
    if (s.literacy) o.push("Teach-back of discharge instructions at follow-up");
    if (b.driving === V[2]) o.push("Fitness-to-drive review (MV2351) with family physician");
    if (b.cog === G[3]) o.push("Cognitive screen (MoCA) as an outpatient if not done in hospital");
    return uniq(o);
  };
  /* "Baseline & Social: ..." line for the discharge note ("" when nothing is set) */
  BS.summary = function (p) {
    const b = BS.state(p), parts = [];
    if (b.living) parts.push(b.living);
    if (b.home) parts.push("home: " + b.home);
    if (b.care) parts.push("home care: " + b.care);
    if (b.aid) parts.push("mobility aid: " + b.aid);
    if (b.adl) parts.push("ADLs/IADLs: " + b.adl);
    if (b.meds) parts.push("meds: " + b.meds);
    if (b.cog) parts.push("cognition: " + b.cog);
    if (b.falls) parts.push("falls (6 mo): " + b.falls);
    if (b.driving) parts.push("driving: " + b.driving);
    const ch = BS.chipsOn(p); if (ch.length) parts.push("SDOH: " + ch.join(", "));
    return parts.length ? "Baseline & Social: " + parts.join("; ") : "";
  };
  BS.refresh = (p) => { BS.state(p).summary = BS.summary(p); return p.baseline.summary; };
  /* short baseline line for the Physio tab */
  BS.physioLine = function (p) {
    const b = BS.state(p), a = [];
    if (b.aid) a.push("aid: " + b.aid); if (b.adl) a.push(b.adl); if (b.home) a.push(b.home); if (b.living) a.push(b.living); if (b.care) a.push("home care: " + b.care); if (b.falls) a.push("falls: " + b.falls);
    return a.join(" · ");
  };
  /* what to do about it, for the Watch for tab (empty when nothing is flagged) */
  BS.watchItems = function (p) {
    const b = BS.state(p), o = []; if (BS.highRisk(p)) o.push("Lives alone + needs ADL help + no home care: Social Work consult early"); BS.chipsOn(p).forEach((c) => o.push(c));
    if (b.falls === F[1] || b.falls === F[2]) o.push("Fall history: orthostatic vitals, sedative / antihypertensive review"); return o;
  };

  root.BS = BS;
  if (typeof module !== "undefined" && module.exports) module.exports = BS;
})(typeof window !== "undefined" ? window : globalThis);
