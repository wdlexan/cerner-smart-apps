/* HaH admission note: turns the Admission summary text into a structured Hospital at Home note.
   Classic script: window.HAHNote + module.exports, no DOM. Runs in the browser only, nothing is sent anywhere.
   API: build(input) -> {text, bold:[heading lines]}
   input = {summary, raw, age, sex, names:[patient name], dob, labs:[{name,value,date}], abx:[{drug,dose,route,freq,start}], problems:[{text,plan,status}], abxRe:[[name,RegExp]], admitDate}
   The Summary is the source. Labs tab rows, the pasted note (ER / hospital course, a cut-off HPI) and antibiotic start dates only fill what it lacks.
   Rewording is rule-based: unverified, review before use. */
(function (root) {
  "use strict";
  var H1 = "history of present illness", H2 = "Course in ER", H3 = "Course in hospital", H4 = "Issues/plan:";
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MW = "(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\b\\.?";
  var FALLBACK_ABX = [["piperacillin-tazobactam", /pip(?:eracillin)?\s*[-\/]\s*tazo\w*|pip\/tax|tazocin|zosyn/i], ["ceftriaxone", /ceftriaxone/i], ["cefazolin", /cefazolin/i], ["vancomycin", /vancomycin/i], ["azithromycin", /azithromycin/i], ["doxycycline", /doxycycline/i], ["meropenem", /meropenem/i], ["ciprofloxacin", /ciprofloxacin/i], ["metronidazole", /metronidazole/i], ["cephalexin", /cephalexin/i], ["nitrofurantoin", /nitrofurantoin/i], ["amoxicillin-clavulanate", /amox\w*[-\/ ]?clav\w*|clavulin/i]];

  var LAB_ABBR = [["hg", "ha?emoglobin|hgb|hb"], ["plts", "platelets?(?: count)?|plts?"], ["Na", "sodium"], ["K", "potassium"], ["cr", "creatinine"], ["vit b12", "vitamin\\s*b[- ]?12|b12"], ["leuks", "leu[ck]ocyte esterase|leuks"]];
  var OTHER_LABS = "hg|na|k|cr|wbc|neutrophils|anc|inr|crp|lactate|urea|glucose|chloride|bicarb(?:onate)?|hco3|magnesium|mg|phosphate|po4|calcium|albumin|bilirubin|alt|ast|alp|ggt|lipase|troponin|bnp|nt-?pro-?bnp|egfr|gfr|tsh|a1c|ferritin|mcv|vit b12|leuks";
  var UNIT = "(?:\\s*(?:[x×*]\\s*10\\s*(?:\\^?\\s*(?:9|12)|[⁹]|¹²)\\s*\\/\\s*L|10\\s*(?:\\^\\s*(?:9|12)|⁹|¹²)\\s*\\/\\s*L|(?:m|u|µ|μ|n|p)?mol\\s*\\/\\s*L|(?:m|u|µ|μ|n)?g\\s*\\/\\s*[dm]?L|m?IU\\s*\\/\\s*[mL]+|U\\s*\\/\\s*L|mL\\s*\\/\\s*min(?:\\s*\\/\\s*1\\.73\\s*m(?:\\^?2|²))?|fL\\b))";

  function labAbbr(name) {
    var n = String(name || "").trim().replace(/\s+level$/i, "");
    for (var i = 0; i < LAB_ABBR.length; i++) if (new RegExp("^(?:" + LAB_ABBR[i][1] + ")$", "i").test(n)) return LAB_ABBR[i][0];
    return n;
  }
  function mon(s) { return MON.indexOf(s.charAt(0).toUpperCase() + s.slice(1, 3).toLowerCase()); }
  function md(m, d) { return m >= 0 && m < 12 && d >= 1 && d <= 31 ? MON[m] + " " + d : null; }
  function shortDate(iso) { var x = String(iso || "").match(/^(\d{4})-(\d\d)-(\d\d)/); return (x && md(+x[2] - 1, +x[3])) || ""; }

  /* every date -> "Mon d" (no year), inside brackets */
  function dates(s) {
    var keep = function (all, v) { return v || all; };
    s = s.replace(/\b(20\d\d)-(\d\d)-(\d\d)\b/g, function (a, y, m, d) { return keep(a, md(+m - 1, +d)); });
    s = s.replace(/\b(\d{1,2})\/(\d{1,2})\/(?:20)?\d\d\b/g, function (a, x, y) { var d = +x, m = +y; if (m > 12) { d = +y; m = +x; } return keep(a, md(m - 1, d)); });
    s = s.replace(new RegExp("\\b(\\d{1,2})(?:st|nd|rd|th)?[- ]" + MW + "(?:[-, ]+(?:20)?\\d\\d\\b)?", "g"), function (a, d, m) { return keep(a, md(mon(m), +d)); });
    s = s.replace(new RegExp("\\b" + MW + "[- ]?(\\d{1,2})(?:st|nd|rd|th)?\\b(?![.\\/]?\\d)(?:,?[- ]20\\d\\d\\b)?", "g"), function (a, m, d) { return keep(a, md(mon(m), +d)); });
    /* bracket the ones that are not already inside brackets */
    var re = new RegExp("\\b(?:" + MON.join("|") + ") \\d{1,2}\\b", "g");
    return s.replace(re, function (a, at, all) {
      var before = all.slice(0, at);
      return before.split("(").length > before.split(")").length ? a : "(" + a + ")";
    });
  }

  function abbreviate(s) {
    s = s.replace(/\b(\d{1,3})\s*[- ]?\s*(?:years?[- ]?old|year[- ]old|yrs?[- ]old|y\.?\/?o\.?|yo)(?![a-z])\s*(male\b|female\b|man\b|woman\b|gentleman\b|lady\b|M\b|F\b)?/gi, function (a, n, g) {
      return n + " YO" + (g ? " " + (/^(?:m|male|man|gentleman)$/i.test(g) ? "M" : "F") : "");
    });
    s = s.replace(/\b(\d{2,3})\s?([MF])\b(?=\s+(?:with|w\/|who|presenting|admitted|from)\b)/g, "$1 YO $2");
    [[/\bheart rate\b/gi, "HR"], [/\brespiratory rate\b/gi, "RR"], [/\bblood pressure\b/gi, "BP"], [/\b(?:oxygen|O2) sat(?:uration)?s?\b|\bSpO2\b/gi, "O2 sat"],
      [/\bshortness of breath\b/gi, "SOB"], [/\bvomiting\b/gi, "V"], [/\bdiarrh(?:o)?ea\b/gi, "D"], [/\burinary tract infections?\b|\bUTI\b/g, "uti"], [/\bUrinary tract infections?\b/g, "uti"], [/\bmetastatic\b/gi, "met"],
      [/\bblood cultures?\b/gi, "BC"], [/\burine cultures?\b|\bUCx\b/gi, "UC"], [/\bBCx\b/g, "BC"], [/\burinalysis\b/gi, "U/A"],
      [/\b(?:IV )?pip(?:eracillin)?\s*(?:[-\/]|and\s)\s*tazo(?:bactam)?\b|\bpip[- ]?tazo\b|\btazocin\b|\bzosyn\b/gi, "Pip/Tax"],
      [/\b(?:lactated ringer'?s?|ringer'?s lactate)(?: solution)?\b/gi, "LR"], [/\bevery\s+(\d+)\s*(?:hours?|hrs?|h)\b/gi, "q$1h"], [/\bfollow[- ]?up\b|\bf\/u\b/gi, "F/U"]
    ].forEach(function (r) { s = s.replace(r[0], r[1]); });
    LAB_ABBR.forEach(function (l) { s = s.replace(new RegExp("\\b(?:" + l[1] + ")\\b(?!\\s*(?:chloride|citrate|bicarbonate|phosphate|gluconate|supplement|replacement|tab))", "gi"), l[0]); });
    /* lab values: drop "of / is / =" and units, only after a lab name (drug doses keep their units) */
    s = s.replace(new RegExp("\\b(" + OTHER_LABS + "|plts)\\b(?:\\s*(?:of|is|was|at|=|:))?\\s*([<>]?\\s?\\d+(?:\\.\\d+)?)(?![\\d.])(" + UNIT + ")?(?!\\s*(?:mg|g|mcg|mL|mmol|mEq|units?|IV|PO)\\b)", "gi"), function (a, n, v) { return n + " " + v.replace(/\s/g, ""); });
    return s;
  }

  function scrub(s, d) {
    s = s.replace(/\b(?:DOB|D\.O\.B\.?|Date of Birth|Birth ?date)\s*[:#-]?\s*(?:\d{4}-\d\d-\d\d|\d{1,2}[-\/ .](?:\d{1,2}|[A-Za-z]{3,9})[-\/ .,]+\d{2,4}|[A-Za-z]{3,9}\.? \d{1,2},? \d{4})/gi, "");
    s = s.replace(/\b(?:PHN|MRN|Personal Health Number)\s*[:#-]?\s*[A-Z]{0,4}-?\d[\d -]{4,13}\d/gi, "");
    var words = [];
    (d.names || []).forEach(function (n) { String(n || "").split(/[\s,()]+/).forEach(function (w) { if (w.replace(/\./g, "").length > 2 && !/^(mrs?|ms|dr)\.?$/i.test(w)) words.push(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")); }); });
    if (words.length) {
      var W = "(?:" + words.join("|") + ")";
      s = s.replace(new RegExp("\\b(?:(?:Mr|Mrs|Ms|Miss)\\.? )?" + W + "(?:,? " + W + ")*\\b('s)?", "gi"), function (a, poss) { return poss ? "the patient's" : "the patient"; });
    }
    if (d.dob && shortDate(d.dob)) s = s.split(d.dob).join("");
    return s.replace(/\bPatient( Name)?\s*:\s*(?:the patient)?/gi, "").replace(/\(\s*\)/g, "");
  }

  function tidy(s) { return dates(abbreviate(s)).replace(/[ \t]{2,}/g, " ").replace(/\s+([,.;:])/g, "$1").trim(); }
  function sentence(s) {
    s = String(s || "").replace(/^\s*(?:[-•*▪·]|\d{1,2}[.)])\s+/, "").replace(/[\s;,:]+$/, "").trim();
    if (!s) return "";
    if (!/^(?:uti|hg|plts|cr|vit b12|leuks|q\d)/.test(s)) s = s.charAt(0).toUpperCase() + s.slice(1);
    return /[.!?…]$/.test(s) ? s : s + ".";
  }
  function sentences(s) {
    return String(s || "").replace(/\b(Dr|Mr|Mrs|Ms|St|vs|approx|e\.g|i\.e|pt|Pt|wt|No)\./g, "$1\u0001")
      .split(/(?<=[.!?])\s+(?=[A-Z0-9(])|\s*;\s+/).map(function (x) { return x.replace(/\u0001/g, ".").trim(); }).filter(Boolean);
  }

  /* signature blocks and forwarding boilerplate are not clinical content */
  var SIGN = /\b(?:this (?:document|note|report|message|fax) (?:is being|has been|was|will be) (?:forwarded|sent|faxed|copied)|(?:electronically |digitally )?signed (?:by|on)|dictated (?:by|but not)|transcribed by)\b|^\s*(?:[-•*]\s*)?(?:(?:family|internal|emergency) medicine\s*,?\s*(?:R\s?\d|PGY[- ]?\d|resident)\b[^.]{0,40}|(?:R|PGY[- ]?)\d\b[^.]{0,40}(?:medicine|resident)|(?:cc|copies to|copy to)\s*:.*|Dr\.? [A-Z][\w'-]+(?: [A-Z][\w'-]+)?(?:,? (?:MD|CCFP|FRCPC))?)\.?\s*$/i;
  /* "WBC 6.1": a bare lab result (never a diagnosis) */
  var LAB_ITEM = new RegExp("^(?:wbc|wcc|ha?emoglobin|hgb|hb|hg|platelets?|plts?|sodium|na|potassium|k|creatinine|cr|urea|crp|inr|lactate|glucose|egfr)\\s*[:=]?\\s*[<>]?\\d+(?:\\.\\d+)?(?:\\s*[LH])?" + "(?:" + UNIT + ")?\\s*(?:\\([^)]*\\))?\\.?$", "i");
  function unsign(text) {
    return String(text || "").replace(/(?<!\d)(?:'{2,}|"{2,})|[‘’]{2,}|[“”]{2,}/g, "").split("\n").map(function (line) {
      return line.split(/;\s*/).filter(function (x) { return !SIGN.test(x.replace(/\bDr\./g, "Dr")); }).join("; ");
    }).join("\n");
  }
  /* "No Known Allergies No Known Allergies" -> once */
  function once(v) { return String(v).replace(/\b(no known (?:drug )?allergies|nkda|nka)\b(?:[\s,;.]*\1\b)+/gi, "$1").replace(/^(.{3,}?)(?:[\s,;.]+\1)+[\s.]*$/i, "$1"); }

  var LABELS = [["cc", /^reason for admission|^chief complaint|^cc$/i], ["hpi", /^hpi|^history of present(?:ing)? illness/i], ["pmhx", /^pmhx|^past (?:medical )?history/i], ["meds", /^medications(?: \(\d+\))?$|^home meds/i], ["allergies", /^allerg/i], ["social", /^social/i], ["results", /^abnormal results|^key results|^labs?$|^results$|^investigations$/i], ["code", /^code status/i], ["ap", /^impression ?\/ ?plan|^impression|^assessment(?: and plan| ?\/ ?plan| & plan)?|^a\/p$|^issues ?\/ ?plan|^plan$/i], ["dispo", /^disposition/i], ["imaging", /^imaging/i], ["er", /^(?:course in (?:the )?(?:er|ed|emergency(?: department)?)|e[dr] course|emergency (?:department )?course)/i], ["hosp", /^(?:course in (?:the )?hospital|hospital course|(?:course )?since admission|interval history)/i]];
  function sections(text) {
    var out = {}, cur = "hpi";
    String(text || "").replace(/\r/g, "").split("\n").forEach(function (line) {
      var t = line.trim(); if (!t) return;
      var m = t.match(/^\**#*\s*([A-Za-z][A-Za-z0-9 \/&()]{0,45}?)\**\s*(?::\s*\**\s*(.*))?$/);
      if (m) for (var i = 0; i < LABELS.length; i++) if (LABELS[i][1].test(m[1].trim())) {
        cur = LABELS[i][0]; out[cur] = out[cur] || []; if (m[2]) out[cur].push(m[2]);
        if (m[2] && "cc pmhx meds allergies social code".indexOf(cur) >= 0) cur = "hpi";
        return;
      }
      (out[cur] = out[cur] || []).push(line.replace(/\s+$/, ""));
    });
    return out;
  }
  /* the ER / hospital course written in the pasted note itself */
  function rawSection(raw, key) {
    var re = LABELS.filter(function (l) { return l[0] === key; })[0][1], out = [], on = false, blank = false;
    String(raw || "").replace(/\r/g, "").split("\n").forEach(function (line) {
      var t = line.trim().replace(/^[#*\s]+|\*+/g, ""); if (!t) { blank = out.length > 0; return; }
      var m = t.match(/^([A-Za-z][A-Za-z \/&()]{1,45}?)\s*(?::\s*(.*))?$/);
      if (m && re.test(m[1])) { on = true; blank = false; if (m[2]) out.push(m[2]); return; }
      if (on && (blank || /^(?:[A-Z][A-Za-z \/&()]{1,40}:|assessment|impression|plan|physical exam|medications|allergies|labs?|investigations|imaging|social|PMHx|HPI)\b/i.test(t) && /:|^\S+(?: \S+){0,3}$/.test(t))) { on = false; return; }
      if (on) out.push(t);
    });
    return out;
  }

  function abxList(d) { return (d.abxRe && d.abxRe.length ? d.abxRe.map(function (a) { return [a[0], a[1]]; }) : []).concat(FALLBACK_ABX); }
  function abxStart(d, hit) {
    var list = abxList(d), match = list.filter(function (a) { return a[1].test(hit); }).map(function (a) { return a[1]; });
    var found = (d.abx || []).filter(function (a) {
      var n = String(a.drug || ""); return n && (n.toLowerCase() === hit.toLowerCase() || match.some(function (re) { return re.test(n); }) || (/^pip\/tax$/i.test(hit) && /pip|tazo|zosyn/i.test(n)));
    }).filter(function (a) { return shortDate(a.start); });
    found.sort(function (a, b) { return a.start.localeCompare(b.start); });
    return found.length ? shortDate(found[0].start) : "";
  }
  var DONE = /\b(?:complet\w*|finish\w*|outpatient|as an? out-?patient|prior to (?:admission|arrival)|previous(?:ly)?|recent(?:ly)?|was (?:on|given|prescribed|treated)|had been|treated with|failed)\b/i;
  function finished(line, at, hit, d) {
    var clause = function (s) { return String(s).split(/[.;]\s+|\bnow\b|\bthen\b|\bswitched to\b/i); };
    var here = clause(line.slice(0, at + hit.length)).pop() + clause(line.slice(at + hit.length))[0];
    if (DONE.test(here)) return true;
    var drug = abxList(d).filter(function (a) { return a[1].test(hit); }).map(function (a) { return a[1]; });
    return clause(String(d.raw || "").replace(/\n+/g, ". ")).some(function (c) { return drug.some(function (re) { return re.test(c); }) && /\b(?:complet\w*|finish\w*|outpatient)\b/i.test(c); });
  }
  /* "(Start: Mon d)" after the drug and its dose / route / frequency; used = drugs already dated in this note */
  function antibiotics(line, d, seen) {
    if (/allerg/i.test(line)) return line;
    var src = abxList(d).map(function (a) { return a[1].source; }).concat(["Pip\\/Tax"]);
    var re = new RegExp("\\b(?:" + src.join("|") + ")(?![A-Za-z])((?:\\s+\\d+(?:\\.\\d+)?\\s*(?:mg|g|mcg|million units|units)(?:\\s*\\/\\s*kg)?)?(?:\\s+(?:IV|PO|IM)\\b)?(?:\\s+(?:q\\s?\\d+\\s?h|daily|once daily|BID|TID|QID)\\b)?(?:\\s+(?:IV|PO|IM)\\b)?)", "gi");
    return line.replace(re, function (a, tail, at, all) {
      var after = all.slice(at + a.length), name = a.slice(0, a.length - tail.length);
      var m = after.match(/^\s*(?:\(\s*start(?:ed)?\s*:?|[,(]?\s*(?:was )?(?:started|since|from)(?: on)?)\s*\(?/i);
      if (m) return a;
      var st = abxStart(d, name), key = name.toLowerCase();
      if (!st) { var inl = all.match(/(?:start(?:ed)?|since)(?: on)?\s*:?\s*\((\w{3} \d{1,2})\)/i); st = inl ? inl[1] : ""; }
      if (seen[key]) return a;
      if (!st && finished(all, at, a, d)) return a;
      seen[key] = 1;
      return a + " (Start: " + (st || "[__]") + ")";
    });
  }

  function labBullets(d, sec) {
    var admit = d.admitDate || "", groups = { er: {}, hosp: {} }, order = { er: [], hosp: [] };
    (d.labs || []).slice().sort(function (a, b) { return String((a.date || "") + (a.time || "")).localeCompare((b.date || "") + (b.time || "")); }).forEach(function (l) {
      if (!l || !l.name || l.value == null || l.value === "") return;
      var w = admit && l.date && l.date > admit ? "hosp" : "er", n = labAbbr(l.name), v = String(l.value) + (l.date && shortDate(l.date) ? " (" + shortDate(l.date) + ")" : "");
      if (!groups[w][n]) { groups[w][n] = []; order[w].push(n); }
      if (groups[w][n].indexOf(v) < 0) groups[w][n].push(v);
    });
    var line = function (w) { return order[w].length ? ["Laboratory results show " + order[w].map(function (n) { return n + " " + groups[w][n].join(", "); }).join("; ") + "."] : []; };
    var res = (sec.results || []).join(" ").replace(/\(full table on Labs tab\)/i, "").replace(UNIT ? new RegExp("(\\d)" + UNIT, "g") : "", "$1").trim();
    /* no Labs tab rows: the summary's own results line is the only source */
    if (!order.er.length && !order.hosp.length && res && !/^none flagged$/i.test(res)) return { er: ["Laboratory results show " + res + "."], hosp: [] };
    return { er: line("er"), hosp: line("hosp") };
  }

  function issues(sec, d) {
    var out = [];
    (sec.ap || []).forEach(function (l) {
      var t = l.trim(), sub = /^\s{2,}|^\s*[•▪◦]/.test(l) && out.length;
      var bare = t.replace(/^(?:[-•*▪◦]|\d{1,2}[.)]|#\s*\d*[.)]?)\s*/, "");
      if (sub) { out[out.length - 1].plan.push(bare); return; }
      var k = bare.match(/^(.*?)(?:\s+[—–]\s+|\s+-\s+|:\s+|:$)(.*)$/);
      out.push({ t: k ? k[1] : bare, plan: k && k[2] ? [k[2]] : [] });
    });
    if (!out.length) (d.problems || []).filter(function (x) { return x && x.text && x.status !== "Resolved"; }).forEach(function (x) { out.push({ t: x.text, plan: x.plan ? [x.plan] : [] }); });
    return out.filter(function (x) { return x.t; });
  }

  function build(d) {
    d = d || {};
    var clean = function (s) { return unsign(scrub(String(s || ""), d)); };
    var sec = sections(clean(d.summary)), raw = clean(d.raw), seen = {};
    var join = function (k) { return (sec[k] || []).join(" ").replace(/\s+/g, " ").trim(); };
    var hpi = join("hpi");
    /* the Summary cuts a long HPI off with "…": take the whole paragraph from the pasted note when it starts the same way */
    var cut = hpi.match(/^([\s\S]*?)…/);
    if (cut && cut[1].length > 100) {
      var flat = raw.replace(/\s+/g, " "), at = flat.indexOf(cut[1].slice(0, 80));
      if (at >= 0) { var rest = flat.slice(at).split(/\s(?=(?:PMHx?|Past (?:Medical )?History|Medications|Home Meds|Allergies|Social(?: History)?|Physical Exam|Assessment|Impression|ROS|ED Course|Course in)\b\s*:?)/)[0]; hpi = rest + hpi.slice(cut[0].length); }
    }
    var er = (sec.er || []).slice(), hosp = (sec.hosp || []).slice();
    if (!er.length) er = rawSection(raw, "er");
    if (!hosp.length) hosp = rawSection(raw, "hosp");
    var story = sentences(hpi);
    if (!er.length) { var inEr = /\b(?:in (?:the )?(?:ED|ER|emergency(?: department| room)?)|(?:ED|ER) (?:course|team|physician)|on arrival to (?:the )?(?:ED|ER|emergency))\b/i; er = story.filter(function (s) { return inEr.test(s); }); story = story.filter(function (s) { return er.indexOf(s) < 0; }); }

    /* a PMHx list that ran on into the lab lines: keep the conditions, move the results to the labs */
    var strayLabs = [];
    var pm = join("pmhx").replace(/\.$/, "").split(/;\s*/).reduce(function (keep, item) {
      var at = item.search(/\s(?=(?:WBC|Hgb|Hb|Plt|Na|K|Cr|CRP)\s*[:=]?\s*\d)/i);
      (at > 0 && LAB_ITEM.test(item.slice(at + 1).trim()) ? [item.slice(0, at), item.slice(at + 1)] : [item]).forEach(function (x) {
        x = x.trim(); if (x) (LAB_ITEM.test(x) ? strayLabs : keep).push(x);
      });
      return keep;
    }, []).join("; ");
    var age = String(d.age || "").trim(), sex = /^f/i.test(d.sex || "") ? "F" : /^m/i.test(d.sex || "") ? "M" : "";
    var one = [];
    if (!/\b\d{1,3} YO\b/.test(abbreviate(story.join(" "))) && age) one.push("The patient is a " + age + " YO" + (sex ? " " + sex : ""));
    if (join("cc")) one.push("The reason for admission is " + join("cc").replace(/\.$/, ""));
    var tail = [["pmhx", "The past medical history includes "], ["meds", "Medications include "], ["allergies", "Allergies: "], ["social", "Social and functional history: "], ["code", "Code status is "]]
      .map(function (x) { var v = (x[0] === "pmhx" ? pm : x[0] === "allergies" ? once(join(x[0])) : join(x[0])).replace(/\.$/, ""); return v ? x[1] + v : ""; }).filter(Boolean);
    var history = one.concat(story, tail);

    var labs = labBullets(d, sec);
    var each = function (arr) { var o = []; arr.forEach(function (l) { sentences(l.replace(/^\s*[-•*▪]\s*/, "")).forEach(function (s) { o.push(s); }); }); return o; };
    var erOut = each(er), hospOut = each(hosp);
    /* stray results the Labs tab does not already hold */
    if (strayLabs.length && !labs.er.length && !labs.hosp.length) labs.er = ["Laboratory results show " + strayLabs.join("; ") + "."];
    var img = each(sec.imaging || []).map(function (s) { return s.replace(/^(.+?\([^)]*\))\s*:\s*/, "$1 showed "); });
    erOut = erOut.concat(labs.er, img);
    hospOut = hospOut.concat(labs.hosp);

    var lines = [], bold = [];
    var head = function (t) { if (lines.length) lines.push(""); lines.push(t); bold.push(t); };
    var bullets = function (arr) {
      var got = arr.map(function (s) { return sentence(antibiotics(tidy(s), d, seen)); }).filter(Boolean);
      (got.length ? got : ["[__]"]).forEach(function (s) { lines.push("- " + s); });
    };
    head(H1); bullets(history);
    head(H2); bullets(erOut);
    head(H3); bullets(hospOut);
    head(H4);
    var list = issues(sec, d);
    var dispo = each(sec.dispo || []);
    if (dispo.length) list.push({ t: "Disposition", plan: dispo });
    if (!list.length) list.push({ t: "[__]", plan: [] });
    var planSeen = {};   /* each issue's plan carries its own start date */
    list.forEach(function (x) {
      var t = tidy(x.t).replace(/[.:]$/, ""); if (!/^(?:uti|hg|cr)\b/.test(t)) t = t.charAt(0).toUpperCase() + t.slice(1);
      lines.push(""); lines.push(t); bold.push(t);
      seen = planSeen = {}; bullets(each(x.plan));
    });
    return { text: lines.join("\n"), bold: bold };
  }

  /* the prompt copied for "Summarize in Gemini": the same rules the local note follows, then the Summary (name, DOB, PHN, MRN removed) */
  var PROMPT = [
    "Summarize the clinical note below as a Hospital at Home (HaH) admission summary. Follow these rules strictly.",
    "",
    "1. Structure & Formatting Rules",
    "- Tone & style: Write in full sentences using point form throughout.",
    "- Required headings (use these exact titles):",
    "  - " + H1,
    "  - " + H2,
    "  - " + H3,
    "  - " + H4,
    "- Issues/plan layout: Give each issue its own bold heading, with the plan listed as full-sentence bullet points underneath it.",
    "",
    "2. Content & Date Rules",
    "- Patient identifiers: Omit the patient's name and date of birth (DOB) from the history.",
    "- Age/sex format: Abbreviate age and sex (e.g., 78 YO M, 78 YO F).",
    "- Lab results: Include all provided laboratory values, and omit units (e.g., plts 110 instead of platelets of 110 × 10⁹/L).",
    "- Dates: Omit the year; use abbreviated months inside brackets (e.g., CXR (Dec 22), hg 107 (Dec 25)).",
    "- Antibiotics: Include the start date in brackets beside any antibiotic (e.g., Pip/Tax 3.375 g IV q6h (Start: Dec 22)).",
    "",
    "3. Approved Abbreviations (apply consistently)",
    "- Demographics: YO (year old), M (male), F (female)",
    "- Vitals: HR (heart rate), RR (respiratory rate), BP (blood pressure), O2 sat (oxygen saturation)",
    "- Symptoms & Conditions: SOB (shortness of breath), V (vomiting), D (diarrhea), uti (urinary tract infection), met (metastatic)",
    "- Labs & Studies: hg (hemoglobin), plts (platelets), Na (sodium), K (potassium), cr (creatinine), vit b12 (vitamin B12), leuks (leukocyte esterase), U/A (urinalysis), UC (urine cultures), BC (blood cultures)",
    "- Medications & Fluids: Pip/Tax (piperacillin-tazobactam), LR (lactated Ringer's)",
    "- Frequency & Workflow: q6h (every 6 hours), F/U (follow up)",
    "",
    "Use only facts in the note. Write [__] where something is not given; do not guess.",
    "The note is the raw pasted chart text: merge duplicated or repeated text so each fact appears once, and leave out signatures, forwarding lines, author titles and other non-clinical boilerplate.",
    "Do not add a start date placeholder to an outpatient antibiotic course that is already completed.",
    "",
    "NOTE:"
  ].join("\n");
  /* d.note = the full pasted admission note; nothing is shortened, only patient identifiers are removed */
  function geminiPrompt(d) {
    d = d || {};
    var note = scrub(String(d.note || ""), d)
      .replace(/^[ \t]*(?:home )?address\s*:.*$/gim, "").replace(/\b[A-Z]\d[A-Z][ -]?\d[A-Z]\d\b/g, "")
      .replace(/(?:\+?1[ .-]?)?(?:\(\d{3}\)\s?|\b\d{3}[ .-])\d{3}[ .-]\d{4}\b/g, "").replace(/\b9\d{3}[ -]?\d{3}[ -]?\d{3}\b/g, "");
    return PROMPT + "\n" + note.trim();
  }

  var API = { geminiPrompt: geminiPrompt, build: build, abbreviate: abbreviate, dates: dates, sections: sections, headings: [H1, H2, H3, H4] };
  root.HAHNote = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
