/* Tests for js/heidi-import.js (Paste Heidi Dictation). Run from hospitalist-toolkit/:  node tests/test_heidi_import.js */
const assert = require("assert");
const H = require("../js/heidi-import.js");
const SOAP = require("../js/soap-scaffold.js");

let n = 0;
const t = (name, fn) => { try { fn(); n++; console.log("ok   " + name); } catch (e) { console.error("FAIL " + name + "\n" + (e.stack || e)); process.exitCode = 1; } };

const RAW = [
  "## **Subjective / Interval History**",
  "- Patient reports feeling \u201Cbetter\u201D today; no chest pain.",
  "* Slept well __overnight__",
  "",
  "### Objective / Physical Exam",
  "**Vitals:** T 37.1, BP 118/70, HR 82, SpO2 94% RA",
  "- Chest: clear",
  "",
  "## Labs / Imaging",
  "Na 128 \u2192 131",
  "",
  "## Assessment & Plan",
  "**1. Hyponatremia**",
  "- Improving, likely SIADH.",
  "- Continue fluid restriction 1 L/day",
  "- Repeat Na in the morning",
  "**2. Community-acquired pneumonia**",
  "Plan:",
  "- Continue ceftriaxone day 3/5",
  "Code status: Full code",
  "",
  "## Disposition / Discharge",
  "Anticipate discharge Friday if Na stable.",
  "",
  "## Family meeting",
  "Daughter updated by phone.",
].join("\n");

const NOTE = [
  "Hospital day 3 | Abx: ceftriaxone day 3/5",
  "Code status: MOST M2",
  "Allergies: NKDA",
  "",
  "# Hyponatremia (Na 119):",
  "  S: ",
  "  O: Na 119",
  "  A: Hyponatremia (POA)",
  "  P: fluid restriction",
  "",
  "# CAP:",
  "  P: ceftriaxone",
  "",
  "- [high] Na < 125 -> repeat in 6 h",
].join("\n");

const BASE = ["Hospital day 3 | Abx: ceftriaxone day 3/5", "Code status: MOST M2", "Allergies: NKDA"];

/* ---- sanitizer ---- */
t("sanitize strips ** ## bullets, _ and backticks and counts them", () => {
  const r = H.sanitize("## **Plan**\n- `hold` __warfarin__ and _aspirin_\n* item two");
  assert.strictEqual(r.text, "Plan\nhold warfarin and aspirin\nitem two");
  assert.ok(r.stripped >= 12, "stripped " + r.stripped);
  assert.ok(!/[*#`]|__|^\s*[-*] /m.test(r.text));
});
t("sanitize makes smart quotes, dashes and odd spaces plain", () => {
  const r = H.sanitize("It\u2019s \u201Cok\u201D \u2013 Na\u00A0131\u200B \u2265 130");
  assert.strictEqual(r.text, "It's \"ok\" - Na 131 >= 130");
});
t("sanitize keeps # Problem: headers, indented S:/O:/A:/P: lines, [__] blanks and Day _/_", () => {
  const src = "# Hyponatremia (Na 119):\n  S: tired\n  O: Na 119\n  A: SIADH\n  P: restrict fluids [__]\n[ ] PPI [Stop Date: ___ | Day _/_]";
  assert.strictEqual(H.sanitize(src).text, src);
});
t("sanitize keeps negative numbers and drops table separators", () => {
  const r = H.sanitize("| Test | Value |\n|---|---|\n| Na | -5 |");
  assert.strictEqual(r.text, "Test | Value\nNa | -5");
});

/* ---- parser ---- */
t("parse finds the standard sections and problems", () => {
  const P = H.parse(RAW);
  assert.deepStrictEqual(P.order, ["subjective", "objective", "labs", "assessment", "disposition"]);
  assert.strictEqual(P.sections.subjective.length, 2);
  assert.ok(/^T 37\.1/.test(P.sections.objective[0]));
  assert.strictEqual(P.sections.labs[0], "Na 128 -> 131");
  assert.strictEqual(P.problems.length, 2);
  assert.strictEqual(P.problems[0].title, "Hyponatremia");
  assert.deepStrictEqual(P.problems[0].p, ["Continue fluid restriction 1 L/day", "Repeat Na in the morning"]);
  assert.deepStrictEqual(P.problems[1].p, ["Continue ceftriaxone day 3/5"]);
  assert.deepStrictEqual(P.sections.disposition, ["Anticipate discharge Friday if Na stable."]);
});
t("parse is case-insensitive and reads inline headings and aliases", () => {
  const P = H.parse("SUBJECTIVE: feels well\nphysical exam\nlungs clear\nLABS AND IMAGING:\nCXR clear\nA/P\n# AKI: hold ramipril\nDischarge: home Friday");
  assert.deepStrictEqual(P.sections.subjective, ["feels well"]);
  assert.deepStrictEqual(P.sections.objective, ["lungs clear"]);
  assert.deepStrictEqual(P.sections.labs, ["CXR clear"]);
  assert.strictEqual(P.problems[0].title, "AKI");
  assert.deepStrictEqual(P.problems[0].p, ["hold ramipril"]);
  assert.deepStrictEqual(P.sections.disposition, ["home Friday"]);
});
t("parse keeps unmatched headings and drops baseline lines from the Heidi text", () => {
  const P = H.parse(RAW);
  assert.deepStrictEqual(P.unmatched, [{ title: "Family meeting", lines: ["Daughter updated by phone."] }]);
  assert.deepStrictEqual(P.skipped, ["Code status: Full code"]);
  assert.ok(P.problems.every((p) => !p.a.concat(p.p).some((l) => /code status/i.test(l))));
});
t("parse treats text with no headings as an interval update", () => {
  const P = H.parse("Feels better, eating well.");
  assert.ok(P.freeText);
  assert.deepStrictEqual(P.sections.subjective, ["Feels better, eating well."]);
});

t("parsing the sanitized text gives the same sections, problems and headings as parsing the raw export", () => {
  const a = H.parse(RAW), b = H.parse(H.sanitize(RAW).text);
  assert.deepStrictEqual(b.sections, a.sections); assert.deepStrictEqual(b.problems, a.problems); assert.deepStrictEqual(b.unmatched, a.unmatched); assert.deepStrictEqual(b.skipped, a.skipped);
  assert.ok(!/[*#]{2}|^\s*[-*] /m.test(H.sanitize(RAW).text));
});

/* ---- merge ---- */
t("merge never changes baseline lines and keeps their order", () => {
  const r = H.merge(NOTE, RAW, { stamp: "Dec 11 13:15" });
  const out = r.text.split("\n");
  BASE.forEach((b) => assert.ok(out.includes(b), "missing baseline line: " + b));
  assert.deepStrictEqual(out.filter((l) => H.isBaseline(l)), BASE);
  assert.ok(!/Full code/.test(r.text));
  assert.deepStrictEqual(r.skipped, ["Code status: Full code"]);
});
t("merge adds an interval block above the first problem block", () => {
  const r = H.merge(NOTE, RAW, { stamp: "Dec 11 13:15" });
  const i = r.text.indexOf("Interval update (Heidi Dec 11 13:15):"), j = r.text.indexOf("# Hyponatremia");
  assert.ok(i > 0 && i < j);
  assert.ok(/Subjective: Patient reports feeling "better" today; no chest pain\.\n  Slept well overnight/.test(r.text));
  assert.ok(/Labs \/ Imaging: Na 128 -> 131/.test(r.text));
  assert.ok(/Disposition: Anticipate discharge Friday/.test(r.text));
});
t("merge updates matching problem blocks without overwriting what is there", () => {
  const r = H.merge(NOTE, RAW, {});
  assert.ok(/  O: Na 119\n/.test(r.text) && /  P: fluid restriction\n     Continue fluid restriction 1 L\/day\n     Repeat Na in the morning/.test(r.text));
  assert.ok(/  A: Hyponatremia \(POA\); Improving, likely SIADH\./.test(r.text));
  assert.ok(/# CAP:\n  P: ceftriaxone\n     Continue ceftriaxone day 3\/5/.test(r.text));   // "CAP" matches "Community-acquired pneumonia"
  assert.deepStrictEqual(r.updated.sort(), ["Community-acquired pneumonia", "Hyponatremia"]);
  assert.strictEqual((r.text.match(/^# /gm) || []).length, 3);                                   // 2 existing + Family meeting
});
t("merge keeps an unmatched Heidi heading as a # block above trailing watch lines", () => {
  const r = H.merge(NOTE, RAW, {});
  assert.ok(/# Family meeting:\n  Daughter updated by phone\./.test(r.text));
  const lines = r.text.split("\n");
  assert.strictEqual(lines[lines.length - 1], "- [high] Na < 125 -> repeat in 6 h");
  assert.ok(r.text.indexOf("# Family meeting:") < r.text.indexOf("- [high]"));
});
t("merge adds a new # block for a problem the note does not have", () => {
  const r = H.merge(NOTE, "## Assessment and Plan\n1. Delirium\n- Reorient, avoid benzodiazepines\n- Check delirium screen daily", {});
  assert.ok(/# Delirium:\n  A: Reorient, avoid benzodiazepines/.test(r.text) || /# Delirium:\n  P: Reorient/.test(r.text));
  assert.deepStrictEqual(r.created, ["Delirium"]);
});
t("merge is idempotent: pasting the same Heidi text twice adds nothing the second time", () => {
  const a = H.merge(NOTE, RAW, { stamp: "x" }), b = H.merge(a.text, RAW, { stamp: "y" });
  assert.strictEqual(b.changed, false);
  assert.strictEqual(b.text, a.text);
});
t("merge into an empty note builds the blocks", () => {
  const r = H.merge("", RAW, { stamp: "s" });
  assert.ok(/^Interval update \(Heidi s\):\nSubjective:/.test(r.text));
  assert.ok(/# Hyponatremia:\n  A: Improving, likely SIADH\.\n  P: Continue fluid restriction/.test(r.text));
});
t("merge result works with SOAP.ensure and SOAP.prune", () => {
  const r = H.merge(NOTE, RAW, {});
  const e = SOAP.ensure(r.text);
  assert.ok(/# Community-acquired pneumonia:|# CAP:/.test(e) && /# Family meeting:\n {2}S: \n/.test(e));
  const p = SOAP.prune(e);
  assert.ok(/  P: fluid restriction\n     Continue fluid restriction/.test(p));
  BASE.forEach((b) => assert.ok(p.split("\n").includes(b)));
  assert.ok(/Interval update \(Heidi/.test(p));
});

/* ---- replace ---- */
t("replace rebuilds the body from Heidi and keeps baseline and watch lines", () => {
  const r = H.replace(NOTE, RAW, {});
  const out = r.text.split("\n");
  assert.deepStrictEqual(out.slice(0, 3), BASE);
  assert.ok(!/# CAP:|Hyponatremia \(Na 119\)|fluid restriction\n/.test(r.text.replace(/Continue fluid restriction/g, "")));
  assert.ok(/# Hyponatremia:\n  A: Improving, likely SIADH\.\n  P: Continue fluid restriction 1 L\/day\n     Repeat Na in the morning/.test(r.text));
  assert.ok(/# Family meeting:/.test(r.text));
  assert.ok(r.text.indexOf("Disposition:") > r.text.indexOf("# Community-acquired pneumonia:"));
  assert.strictEqual(out[out.length - 1], "- [high] Na < 125 -> repeat in 6 h");
  assert.deepStrictEqual(r.kept.slice(0, 3), BASE);
  assert.ok(!/Full code/.test(r.text));
});
t("replace leaves the note alone when Heidi text has nothing usable", () => {
  const r = H.replace(NOTE, "   \n\n", {});
  assert.strictEqual(r.text, NOTE); assert.strictEqual(r.changed, false);
});

/* ---- plainText (Copy All) ---- */
t("plainText keeps layout: headings, indents, blanks, [__] and baseline lines", () => {
  const note = ["Hospital day 3", "Code status: MOST M2", "Allergies: penicillin", "", "# CHF:", "  S: no orthopnea", "  O: wt [__] kg  Cr 120", "  A: CHF (POA)", "  P: Furosemide 40 mg IV BID", "     Daily weights", "", "# Delirium:", "  S:", "  P: [__]"].join("\n");
  assert.strictEqual(H.plainText(note), note);
});
t("plainText strips markdown, bullets, backticks and normalises quotes / spaces", () => {
  const r = H.plainText("## **Plan**\n- **Hold** `lisinopril` for AKI\n* \u201CBetter\u201D\u00A0today \u2192 home\n  - nested bullet\n__bold__ and _it_ and [link](http://x.y)\n---");
  assert.strictEqual(r, ["Plan", "Hold lisinopril for AKI", "\"Better\" today -> home", "  nested bullet", "bold and it and link"].join("\n"));
  assert.ok(!/[*`#]|\u201C|\u00A0|\]\(/.test(r));
});
t("plainText keeps '# Problem:' hashes, inner spacing and a leading >= sign", () => {
  assert.strictEqual(H.plainText("# **AKI**:\n  O: Cr 150    (was 90)\n>= 2 episodes\n> 48 h"), "# AKI:\n  O: Cr 150    (was 90)\n>= 2 episodes\n> 48 h");
});
t("plainText of empty / blank text is empty and trims outer blank lines only", () => {
  assert.strictEqual(H.plainText(""), ""); assert.strictEqual(H.plainText(null), ""); assert.strictEqual(H.plainText("  \n\t\n \n"), "");
  assert.strictEqual(H.plainText("\n\nA\n\n\nB\n\n"), "A\n\n\nB");
  assert.strictEqual(H.plainText("a\r\nb\rc"), "a\nb\nc");
});
t("plainText is stable on a sanitised note and on SOAP.ensure output", () => {
  const note = SOAP.ensure("# CAP (day 3):\n  P: Ceftriaxone");
  assert.strictEqual(H.plainText(note), note.replace(/[ \t]+(?=\n|$)/g, "").replace(/\s+$/, ""));   // only trailing blanks are trimmed
  assert.strictEqual(H.plainText(H.plainText(RAW)), H.plainText(RAW));
});

/* ---- diff ---- */
t("diff pairs changed lines and flags baseline lines", () => {
  const rows = H.diff("Code status: MOST M2\nA\nB", "Code status: MOST M2\nA\nC\nD");
  assert.strictEqual(rows[0].l.kind, "same"); assert.ok(rows[0].l.prot && rows[0].r.prot);
  const ch = rows.filter((x) => x.l && x.l.kind === "del" || x.r && x.r.kind === "add");
  assert.ok(ch.some((x) => x.l && x.l.text === "B" && x.r && x.r.text === "C"));
  assert.ok(ch.some((x) => !x.l && x.r.text === "D"));
});

console.log(n + " tests passed");
