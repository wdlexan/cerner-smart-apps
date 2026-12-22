// Febrile neutropenia: MASCC auto-fill, Daily Note block, med-section boundaries. Run: node tests/test_round_fn.js
const fs = require("fs"), path = require("path");
const D = require("../js/diagnosis-templates.js");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; if (x !== undefined) console.log("     ", JSON.stringify(x)); } };
const fn = D.DIAGNOSIS_TEMPLATES.find((t) => t.id === "fn");
const a = D.masccAuto("62 yo F, breast cancer (solid tumor) on chemo, admitted from ED. Well-appearing. BP 114/68. Moist mucous membranes. PMHx: HTN.");
ok("auto: mild, SBP>90, no COPD, solid, hydrated, outpatient, age 62 not <60", a.burden === "mild" && a.nohypo && a.nocopd && a.solid && a.nodehyd && a.outpt && a.age60 === false, a);
ok("score 24 low risk", D.masccScore(a).score === 24 && D.masccScore(a).low);
ok("severe/septic overrides mild", D.masccAuto("well-appearing but septic").burden === "severe");
ok("COPD in PMHx unchecks No COPD; 'no COPD' checks it", D.masccAuto("PMHx: COPD").nocopd === false && D.masccAuto("PMHx: COPD, no COPD exacerbation. no COPD").nocopd === true);
ok("SBP 85 = hypotension", D.masccAuto("SBP 85").nohypo === false);
ok("age < 60", D.masccAuto("45 year old male").age60 === true);
ok("explicit MASCC score parsed, no fields", D.masccScore(D.masccAuto("MASCC Score: 19"), {}).score === 19 && D.masccScore(D.masccAuto("MASCC: 19")).low === false);
ok("heme malignancy, no fungal mention -> solid/fungal item on", D.masccAuto("AML on induction").solid === true && D.masccAuto("AML, prior aspergillosis").solid === null);
const out = D.populateTemplate(fn.body, { templateId: "fn", admissionText: "62 yo F breast cancer solid tumor. Tmax 38.6. ANC 0.2. Allergies: penicillin (rash). Well-appearing. BP 114/68. admitted from ED. no dehydration." });
ok("Daily Note: ANC/Tmax/score/risk filled", /ANC: 0\.2, Tmax: 38\.6\): MASCC Score \d+\/26 \((Low Risk ≥21|High Risk <21)\)\./.test(out), out);
ok("PCN allergy -> cefepime or meropenem", /\(Cefepime 2 g IV q8h or Meropenem 1 g IV q8h\)/.test(out), out);
ok("no allergy -> pip-tazo", /\(Piperacillin-tazobactam 4\.5 g IV q6h\)/.test(D.populateTemplate(fn.body, { templateId: "fn", admissionText: "NKDA. ANC 0.3" })));
ok("nothing known -> placeholders stay [__]", D.populateTemplate(fn.body, { templateId: "fn", admissionText: "" }) === fn.body);
ok("guide has banner, 7 bullets, BC Cancer url", D.FN_GUIDE.bullets.length === 7 && /Antibiotics within 60 minutes/.test(D.FN_GUIDE.banner) && /bccancer\.bc\.ca/.test(D.FN_GUIDE.url) && fn.referenceUrl === D.FN_GUIDE.url);
// medication section boundaries (the parseNote section loop)
ok("parseNote: meds section ends at bold/bulleted headers", /hb=L\.replace\(\/\^\[\\s\*\\-•\]\+\|\\\*\+\/g/.test(html));
const m = html.match(/function parseNote\(text,opts\)\{[\s\S]*?\n\}\n/);
const stub = (n) => n; // run parseNote with just enough helpers
try {
  const src = html.match(/const HEAD=[\s\S]*?const HMAP=\{\};[^\n]*\n/)[0] + html.match(/const MEDGROUP=[\s\S]*?\nfunction parseMeds[\s\S]*?\n  return out;\}\n/)[0] + "\nreturn {HMAP,parseMeds,medHdr,cernerMedHdr,cernerMedEnd};";
  const api = new Function("medClass", "NOTMED", src)(() => [], /^$/ );
  // simulate the section loop only
  const loop = html.match(/function parseNote\(text,opts\)\{\n(?:  text=normNoteWs\(text\);\n)?  const sec=\{\};[\s\S]*?\n  \}\);\n/)[0].replace("function parseNote(text,opts){", "function secSplit(text){").replace(/\n  \}\);\n$/, "\n  });\n  return sec;}\n");
  const REP_HEAD = /^$/ , IMG = null;
  const split = new Function("HMAP", "REP_HEAD", "medHdr", "normNoteWs", "cernerMedHdr", "cernerMedEnd", loop + "\nreturn secSplit;")(api.HMAP, /^\u0000$/, api.medHdr, (t) => String(t), api.cernerMedHdr, api.cernerMedEnd);
  const sec = split("Medications:\nmetoprolol 25 mg PO BID\n**Physical Exam:**\nBP 114/68");
  ok("meds contains only metoprolol", (sec.meds || []).join("|") === "metoprolol 25 mg PO BID", sec.meds);
  ok("bold Physical Exam header ends meds", (sec.exam || []).includes("BP 114/68"), sec);
  const s2 = split("Meds:\nmetoprolol 25 mg PO BID\n- **Labs:**\nANC 0.2"), s3 = split("Meds:\nmetoprolol 25 mg PO BID\nMicrobiology: pending"), s4 = split("Meds:\nmetoprolol 25 mg PO BID\n**Clinical Scores:** MASCC 22\nPlan: x");
  ok("bulleted Labs header ends meds", (s2.meds || []).length === 1 && (s2.inv || []).includes("ANC 0.2"), s2);
  ok("Microbiology / Clinical Scores end meds", (s3.meds || []).length === 1 && (s4.meds || []).length === 1, [s3, s4]);
} catch (e) { ok("parseNote section loop harness", false, e.message); }
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
