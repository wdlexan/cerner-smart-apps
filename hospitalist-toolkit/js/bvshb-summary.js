/* B.V.S.H.B. summary: turns a pasted free-text clinical note (e.g. a Hospital at Home note, possibly pasted twice) into concise scannable bullets.
   Classic script: window.BVSHB + module.exports, no DOM. Sections: B - Background, V - Vitals / Volume & Labs, S - Subjective / Symptoms,
   H - Health Issues / Management (one group per problem), B - Big Picture / Plan (trajectory + dated checklist).
   API: summarize(text) -> {text, sections, oneLiner, empty}; dedupe(text); clean(sentence); boldHtml(html) (bold headers / problem groups for display).
   Keyword rules are unverified decision support: dates, drug names, doses, test names and "if X, then Y" contingencies are kept as written. */
(function (root) {
  "use strict";
  var MON = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";
  var DATE = new RegExp("\\b(?:(?:" + MON + ")[a-z]*\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:" + MON + ")[a-z]*\\.?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?|tomorrow|today|tonight|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\\b", "i");
  var MONS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  var TESTS = /\b(?:UCx|urine culture|BCx|blood cultures?|cultures?|U\/?A|urine dip|CBC|lytes|electrolytes|creatinine|Cr|eGFR|LFTs?|ALP|ALT|AST|GGT|bilirubin|INR|CRP|ferritin|Hgb|troponin|BNP|NT-?proBNP|lactate|urea|BUN|Mg|PO4|TSH|A1c)\b/gi;
  var ACTION = "review|reassess|re-assess|recheck|re-check|repeat|confirm|revisit|follow[- ]?up|f\\/u|discuss|arrange|book|call|ensure|check|send|obtain|order|assess|re-?evaluate|monitor|speak|visit|trial|stop|switch|continue|hold";

  var FILL = [
    [/\bthankfully,?\s*/gi, ""], [/\bunfortunately,?\s*/gi, ""], [/\bhopefully,?\s*/gi, ""], [/\bplease\s+/gi, ""],
    [/\bonce I (?:saw|examined|assessed|visited|reviewed|arrived)(?: (?:her|him|them|the patient|pt))?,?\s*/gi, "on review, "],
    [/\bI (?:do not|don't|dont) (?:have a good understanding of|understand|know) (?:why|how)\b/gi, "unclear why"],
    [/\bI am (?:still |very |quite |somewhat )?(?:concerned|worried)(?: that| about| regarding)?\s*/gi, "Concern: "],
    [/\bI (?:suspect|think|believe|feel)(?: that)?\s+(?:this is |it is |it's )?/gi, "?"],
    [/\bit (?:seems|appears)(?: that)?\s+/gi, "?"],
    [/\b(?:I|we) (?:will|would like to|plan to|want to|need to|am going to|are going to|should)\s+/gi, ""], [/\b(?:I|we)'ll\s+/gi, ""],
    [/\b(?:just|really|quite|very|basically|actually|currently|somewhat)\s+/gi, ""],
    [/\bwhich is why\b/gi, "so"], [/\bin terms of\b/gi, "re"],
    [/\b(?:the )?patient\b/gi, "pt"], [/\b(?:she|he|they)\b/gi, "pt"], [/\b(?:her|his|their)\b/gi, "pt's"],
    [/\burinary tract infection\b/gi, "UTI"], [/\bacute kidney injury\b/gi, "AKI"], [/\bblood pressure\b/gi, "BP"], [/\bby mouth\b/gi, "PO"],
    [/\boral intake\b/gi, "PO intake"], [/\btwice (?:a day|daily)\b/gi, "BID"], [/\b(?:once (?:a day|daily)|every day)\b/gi, "daily"],
    [/\bas needed\b/gi, "PRN"], [/\bintravenous(?:ly)?\b/gi, "IV"], [/\bmilliliters?\b/gi, "mL"], [/\bwithout\b/gi, "w/o"], [/\bapproximately\b/gi, "~"],
    [/\bpt pt\b/gi, "pt"], [/\bpt's pt's\b/gi, "pt's"]
  ];
  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function cap(s) { s = String(s || "").trim(); return s.charAt(0).toUpperCase() + s.slice(1); }

  /* the same paragraph pasted twice (or the whole note twice) is read once */
  function dedupe(text) {
    var seen = {}, out = [];
    String(text || "").replace(/\r/g, "").split(/\n\s*\n+/).forEach(function (p) {
      var k = norm(p); if (!k || seen[k]) return; seen[k] = 1; out.push(p.trim());
    });
    return out.join("\n\n");
  }
  var LABEL = /^\s*(?:[-•*–·▪]|\d{1,2}[.)])?\s*(background|subjective|objective|vitals?|labs?|assessment|a\/p|plan|health issues?|big picture|hpi|s|o|a|p)\s*[:\-–]\s*(.*)$/i;
  function sentences(text) {
    var out = [];
    String(text || "").split(/\n+/).forEach(function (line) {
      line = line.replace(/^\s*(?:[-•*–·▪]|\d{1,2}[.)])\s+/, "").trim(); if (!line) return;
      var hint = "", m = line.match(LABEL);
      if (m) { hint = m[1].toLowerCase(); line = m[2].trim(); if (!line) return; }
      line.replace(/\b(Dr|Mr|Mrs|Ms|St|vs|approx|e\.g|i\.e|etc)\./g, function (x) { return x.replace(".", "\u0001"); })
        .split(/(?<=[.!?;])\s+(?=[A-Z0-9(\[?])/).forEach(function (s) {
          s = s.replace(/\u0001/g, ".").replace(/[;]$/, "").trim(); if (!s) return;
          if (hint === "plan" || hint === "p") s.split(new RegExp(",\\s*(?:and\\s+)?(?=(?:" + ACTION + ")\\b)", "i")).forEach(function (x) { if (x.trim()) out.push({ t: x.trim(), hint: hint }); });
          else out.push({ t: s, hint: hint });
        });
    });
    // the same sentence pasted twice with different paragraph breaks
    var seen = {}; return out.filter(function (x) { var k = norm(x.t); if (!k || seen[k]) return false; seen[k] = 1; return true; });
  }
  function clean(s) {
    var t = String(s || "");
    FILL.forEach(function (r) { t = t.replace(r[0], r[1]); });
    t = t.replace(/\s+and\s+(unclear why)/i, "; $1").replace(/^(?:and|but|so|also|then)\s+/i, "").replace(/\s{2,}/g, " ").replace(/\s+([,.;:])/g, "$1").replace(/[.\s]+$/, "").trim();
    return cap(t);
  }
  /* "X if Y" / "If Y, will X" -> "If Y, then X" */
  function contingency(t) {
    var m = t.match(/^if\s+(.+?),\s*(?:then\s+)?(.+)$/i); if (m) return "If " + m[1] + ", then " + m[2];
    m = t.match(/^(.+?)\s+if\s+(.+)$/i); if (m) return "If " + m[2] + ", then " + m[1].charAt(0).toLowerCase() + m[1].slice(1);
    return t;
  }
  /* "Mrs. Tan is an 84F admitted ..." -> "admitted ...": drop the name / age / article already shown under Pt */
  function stripSubject(t) {
    return cap(String(t || "").replace(R_DEMO, " ").replace(/\s{2,}/g, " ").replace(/^[,;:\s-]+/, "")
      .replace(/^(?:(?:Mr|Mrs|Ms|Mx|Miss)\.?\s+[A-Z][a-z'-]+\s+)?(?:(?:is|was)\s+)?(?:(?:an?|the)\s+)?(?:pt\s+(?:is|was)\s+)?/i, "").replace(/[,;:\s-]+$/, "").trim());
  }
  function dateKey(s) {
    var m = String(s || "").match(DATE); if (!m) return { text: "", key: 99999 };
    var d = m[0], l = d.toLowerCase(), key = 9999, x;
    if (l === "today" || l === "tonight") key = -2; else if (l === "tomorrow") key = -1;
    else if ((x = l.match(new RegExp("^(" + MONS.join("|") + ")[a-z]*\\.?\\s+(\\d{1,2})")))) key = MONS.indexOf(x[1]) * 40 + (+x[2]);
    else if ((x = l.match(new RegExp("^(\\d{1,2})(?:st|nd|rd|th)?\\s+(" + MONS.join("|") + ")")))) key = MONS.indexOf(x[2]) * 40 + (+x[1]);
    return { text: d, key: key };
  }

  var R_DEMO = /\b\d{1,3}\s*(?:-|\s)?(?:yo|y\/o|y\.o\.|yrs?|years?)(?:[- ]old)?\b|\b\d{2,3}\s?[MF]\b|\b(?:male|female|gentleman|lady)\b/ig;
  var R = {
    contingency: /\b(?:if|should|in case|unless)\b[^.]{0,120}?(?:,|\bthen\b|\bwill\b|\bconsider\b|\bstart\b|\bstop\b|\bcall\b|\bsend\b|\bescalate\b|\btransfer\b|\bswitch\b|\bchange\b|\bgive\b|\bhold\b|\badd\b)/i,
    demo: /\b\d{1,3}\s*(?:-|\s)?(?:yo|y\/o|y\.o\.|yrs?|years?)(?:[- ]old)?\b|\b\d{2,3}\s?[MF]\b|\b(?:male|female|gentleman|lady)\b/i,
    admit: /\b(?:admitted|admission|HaH|hospital at home|transferred from|enrolled)\b/i,
    pmhx: /\b(?:PMHx|PMH|past medical history|history of|hx of|h\/o|known for|known to have|background of)\b\s*[:\-]?\s*/i,
    base: /\b(?:baseline|at baseline|independent|ambulat\w*|walker|4WW|2WW|cane|wheelchair|mobility|ADLs?|IADLs?|lives (?:alone|with)|functional)\b/i,
    goc: /\b(?:goals? of care|GOC|MOST|code status|full code|DNR|DNAR|comfort|palliative|advance care|ACP)\b/i,
    vol: /\b(?:fluids?|bolus(?:es)?|IVF|NS|normal saline|ringer|\d+\s?m[lL]\b|urine output|UOP|intake|I\/O|hydrat\w*|euvolemic|hypovol\w*|weights?|drink(?:ing)?|eating)\b/i,
    lab: /\b(?:labs?|bloods?|creatinine|Cr|eGFR|GFR|ALT|AST|ALP|GGT|bilirubin|LFTs?|CBC|Hgb|WBC|CRP|lytes|sodium|potassium|urea|U\/?A|urine dip|dipstick|cultures?|UCx|BCx|results?|pending|awaiting|INR|troponin|lactate)\b/i,
    subj: /\b(?:denies|denied|reports?|reported|states?|stated|complain\w*|feels?|felt|sleep|slept|insomnia|nausea|vomit\w*|pain|itch\w*|prurit\w*|dysuria|burning|appetite|energy|fatigue|dizz\w*|short of breath|SOB|cough|missed|forgot|refus\w*|adheren\w*|compliance|barriers?|caregiver)\b/i,
    treat: /\b(?:continue|started|start|stopped|stop|hold|held|d\/c|discontinue|increase|decrease|switch|encourage|abx|antibiotics?|nitrofurantoin|cephalexin|ceftriaxone|ciprofloxacin|TMP|fosfomycin|amoxicillin|cholestyramine|hydroxyzine|furosemide|until|course|\d+(?:\.\d+)?\s?(?:mg|mcg|g|units)\b(?!\s*\/))/i,
    plan: new RegExp("^(?:" + ACTION + ")\\b|\\bto (?:assess|review|reassess|see|follow|check)\\b", "i"),
    big: /\b(?:concern|trajectory|overall|disposition|not safe|unsafe|deteriorat\w*|worsen\w*|improv(?:ing|ed)|failing|may need|might need|transfer to|readmit|safe for|plateau|prognos\w*)\b/i
  };
  var PROBS = [
    ["Dysuria / ?UTI", /\b(?:dysuria|UTI|urinary|U\/?A|urine|UCx|nitrite|leuk\w*|abx|antibiotics?|nitrofurantoin|cephalexin|ceftriaxone|ciprofloxacin|fosfomycin|TMP)\b/i],
    ["Pruritus", /\b(?:prurit\w*|itch\w*|cholesta\w*|ALP|bilirubin|biliary|cholestyramine|hydroxyzine)\b/i],
    ["Medication adherence / OT", /\b(?:missed|adheren\w*|MAR|caregiver|morning meds|blister|dosette|OT|occupational|administration)\b/i],
    ["AKI / Poor PO intake", /\b(?:AKI|kidney|creatinine|Cr|eGFR|GFR|PO intake|poor intake|dehydrat\w*|fluids?|bolus|volume|drink\w*|eating)\b/i],
    ["Heart failure / volume", /\b(?:CHF|HF|heart failure|furosemide|edema)\b/i], ["COPD", /\b(?:COPD|wheez\w*|puffer)\b/i],
    ["Pneumonia", /\b(?:pneumonia|CAP)\b/i], ["Cellulitis", /\bcellulitis\b/i], ["Delirium", /\b(?:delirium|confus\w*)\b/i],
    ["Constipation", /\b(?:constipat\w*|bowel)\b/i], ["Falls / mobility", /\b(?:falls?|PT\b|physio\w*)/i]
  ];
  function problemOf(t) { for (var i = 0; i < PROBS.length; i++) if (PROBS[i][1].test(t)) return PROBS[i][0]; return "Other"; }
  function tests(t) { var o = [], seen = {}; (String(t).match(TESTS) || []).forEach(function (x) { var k = x.toLowerCase(); if (!seen[k]) { seen[k] = 1; o.push(x); } }); return o; }
  function push(arr, v) { var k = norm(v); if (!k) return; if (!arr.some(function (x) { return norm(x) === k; })) arr.push(v); }

  function summarize(text) {
    var S = { pt: [], admit: [], pmhx: [], base: [], present: [], goc: [], vol: [], lab: [], pending: [], nextlabs: [], subj: [], h: {}, order: [], big: [], plan: [] };
    var src = dedupe(text), all = src;
    var am = all.match(/\b(\d{1,3})\s*(?:-|\s)?(?:yo|y\/o|y\.o\.|yrs?|years?)(?:[- ]old)?\s*(male|female|man|woman|M|F)?\b|\b(\d{2,3})\s?([MF])\b/);
    var nm = all.match(/\b((?:Mr|Mrs|Ms|Mx|Miss)\.?\s+[A-Z][a-z'-]+)/) || all.match(/\b(?:Patient|Pt)\s*Name\s*[:#-]\s*([^\n,.]+)/i);
    var age = am ? (am[1] || am[3]) : "", sx = am ? String(am[2] || am[4] || "").toLowerCase() : "", sex = /^(m|male|man)$/.test(sx) ? "M" : /^(f|female|woman)$/.test(sx) ? "F" : "";
    if (age || nm) push(S.pt, [nm ? nm[1].trim() : "", age ? age + sex : ""].filter(Boolean).join(", "));
    function addH(prob, line) { if (!S.h[prob]) { S.h[prob] = []; S.order.push(prob); } push(S.h[prob], line); }

    sentences(src).forEach(function (x) {
      var raw = x.t, pm = raw.match(R.pmhx);
      if (pm) {   // "..., history of CHF, CKD3 and T2DM": the tail is PMHx, what is left is classified on its own
        var tail = raw.slice(pm.index + pm[0].length), head = raw.slice(0, pm.index).replace(/[,;:\-\s]+(?:with|and|a|an)?$/i, "");
        tail.split(/\s*(?:,|;|\band\b)\s*/i).forEach(function (i) { i = i.replace(/^(?:an?|the)\s+/i, "").replace(/[.\s]+$/, "").trim(); if (i.length > 1 && !/^(?:pt|none|nil)$/i.test(i)) push(S.pmhx, i); });
        raw = head; if (!raw.trim()) return;
      }
      var c = clean(raw); if (!c) return;
      if (/^concern:/i.test(c) && !R.contingency.test(c)) { push(S.big, c.replace(/^concern:\s*/i, "Concern: ")); return; }
      if (R.contingency.test(c) && /\bif\b/i.test(c)) { addH(problemOf(c), contingency(c)); return; }
      if (R.goc.test(c) && !R.plan.test(c)) { push(S.goc, c); return; }
      var wm = c.match(/\b(?:admitted|presented|presenting)\b[^.]*?\bwith\b\s*(.+)$/i);
      if (wm && (R.admit.test(c) || R.demo.test(c) || /presented|presenting/i.test(c))) {
        var a = stripSubject(c.slice(0, wm.index + c.slice(wm.index).search(/\bwith\b/i)));
        if (a) push(S.admit, a);
        push(S.present, cap(wm[1].replace(/[.\s]+$/, "")));
        return;
      }
      if (R.demo.test(c) || R.admit.test(c)) { var d = stripSubject(c); if (d.length > 3) push(S.admit, d); return; }
      if (R.base.test(c) && !R.plan.test(c) && !R.treat.test(c) && !R.lab.test(c)) { push(S.base, c); return; }
      var dt = dateKey(c), isPlan = R.plan.test(c) || x.hint === "plan" || x.hint === "p";
      if (R.treat.test(c) && !(isPlan && dt.text && !/\b(?:continue|stop|hold|switch)\b/i.test(c))) { addH(problemOf(c), c); return; }
      if (isPlan) {
        var pr = problemOf(c);
        if (!dt.text && pr !== "Other") { addH(pr, c); return; }
        var act = c.replace(new RegExp("\\s*(?:on|by|at|until|this)?\\s*" + dt.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), "").replace(/\s{2,}/g, " ").replace(/[\s,]+$/, "");
        if (dt.text && /\b(?:labs?|bloods?|repeat|recheck|re-check)\b/i.test(c) && tests(c).length) push(S.nextlabs, dt.text + " (" + tests(c).join(", ") + ")");
        S.plan.push({ key: dt.key, line: (dt.text ? cap(dt.text) + " – " : "") + cap(act || c) }); return;
      }
      if (R.subj.test(c)) { push(S.subj, c); return; }
      if (R.vol.test(c) && !R.lab.test(c)) { push(S.vol, c); return; }
      if (R.lab.test(c) || R.vol.test(c)) {
        if (/\b(?:pending|awaiting|outstanding|not yet back|to result)\b/i.test(c)) { var tn = tests(c); push(S.pending, tn.length ? tn.join(", ") : c); }
        else if (R.vol.test(c) && /\b(?:bolus|IVF|NS|\d+\s?mL|fluids?)\b/i.test(c)) push(S.vol, c);
        else push(S.lab, c);
        return;
      }
      if (R.big.test(c)) { push(S.big, c); return; }
      var pg = problemOf(c); if (x.hint === "background") push(S.base, c); else addH(pg, c);
    });

    var seenP = {}; S.plan = S.plan.filter(function (p) { var k = norm(p.line); if (seenP[k]) return false; seenP[k] = 1; return true; })
      .map(function (p, i) { p.i = i; return p; }).sort(function (a, b) { return a.key - b.key || a.i - b.i; });

    var out = [], sections = { B: [], V: [], S: [], H: [], P: [] };
    function head(h) { out.push(h); }
    function line(sec, s) { out.push(s); sections[sec].push(s); }
    function grp(sec, label, items) { if (!items.length) return; line(sec, "- " + label + ":"); items.forEach(function (i) { line(sec, "  - " + i); }); }
    function none(sec) { if (!sections[sec].length) line(sec, "- Not documented"); }
    head("B – Background");
    if (S.pt.length) line("B", "- Pt: " + S.pt.join("; "));
    grp("B", "Admission", S.admit); if (S.pmhx.length) line("B", "- PMHx: " + S.pmhx.join("; "));
    grp("B", "Baseline function", S.base); grp("B", "Presenting complaint", S.present); grp("B", "GOC", S.goc); none("B");
    head("V – Vitals / Volume & Labs");
    grp("V", "Volume / fluids", S.vol); grp("V", "Labs", S.lab);
    if (S.pending.length) line("V", "- Pending: " + S.pending.join("; ")); if (S.nextlabs.length) line("V", "- Next labs: " + S.nextlabs.join("; ")); none("V");
    head("S – Subjective / Symptoms"); S.subj.forEach(function (s) { line("S", "- " + s); }); none("S");
    head("H – Health Issues / Management"); S.order.forEach(function (p) { grp("H", p, S.h[p]); }); none("H");
    head("B – Big Picture / Plan");
    if (S.big.length) S.big.forEach(function (b) { line("P", "- " + b); });
    S.plan.forEach(function (p) { line("P", "- [ ] " + p.line); }); none("P");
    var first = (S.pt[0] || "") + (S.present.length ? " with " + S.present[0].toLowerCase() : S.admit.length ? " – " + S.admit[0] : "");
    var empty = !(S.admit.length || S.pmhx.length || S.base.length || S.present.length || S.goc.length || S.vol.length || S.lab.length || S.pending.length || S.subj.length || S.order.length || S.big.length || S.plan.length);
    return { text: empty ? "" : out.join("\n"), sections: sections, oneLiner: first.replace(/^[,;\s–-]+/, "").trim(), empty: empty };
  }
  /* display: bold the five headers and the problem / group labels of the saved plain text (the text itself stays plain) */
  function boldHtml(html) {
    return String(html || "").replace(/^([BVSH] – .*)$/gm, "<b>$1</b>").replace(/^(- [^\n:<]{2,60}:)$/gm, "<b>$1</b>");
  }
  var api = { summarize: summarize, dedupe: dedupe, clean: clean, sentences: sentences, boldHtml: boldHtml };
  root.BVSHB = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
