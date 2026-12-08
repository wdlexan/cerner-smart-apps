/* node tests/test_pc_admission_link.js - pasted admission note with peritoneal carcinomatosis -> template pill, app launch link, suggested workup */
const fs = require("fs"), assert = require("assert");
const ML = require("../js/module-deep-links.js"), DT = require("../js/diagnosis-templates.js");
global.window = global; global.DIAGNOSIS_TEMPLATES = DT.DIAGNOSIS_TEMPLATES; global.templateMentioned = DT.templateMentioned;
const TS = require("../js/test-suggest.js");
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("ok   " + m); };
const html = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const note = [
  "CC: abdominal distension and early satiety", "HPI: 62F with ovarian cancer, 3 weeks of progressive abdominal distension.",
  "PMHx: ovarian cancer 2024; peritoneal carcinomatosis diagnosed on staging CT; HTN",
  "Investigations: CT A/P: omental caking and moderate ascites. No bowel obstruction.",
  "A&P: 1. Peritoneal carcinomatosis with malignant ascites - therapeutic paracentesis, oncology input", "2. HTN - continue home meds"].join("\n");
// 1. template pill (notebook tplMatches logic: templateMentioned on the template)
const tpl = DT.DIAGNOSIS_TEMPLATES.find((t) => t.id === "peritoneal_carcinomatosis");
ok(DT.templateMentioned(tpl, note), "template matches the pasted note (PMHx + A&P + imaging)");
["Plan: rule out peritoneal carcinomatosis", "No peritoneal carcinomatosis", "r/o omental caking", "without malignant ascites"].forEach((x) => ok(!DT.templateMentioned(tpl, x), "template ignores: " + x));
// 2. app-launch link in the notebook's 'Open:' bar
const hits = ML.scan(note).filter((x) => x.link.id === "tool-pc");
ok(hits.length === 1 && hits[0].link.tool === "pc" && hits[0].link.tpl === "peritoneal_carcinomatosis", "🧭 Open: Peritoneal Carcinomatosis link detected, opens tool pc and names the template");
ok(!ML.scan("PMHx: no peritoneal carcinomatosis\nA&P: rule out peritoneal carcinomatosis").some((x) => x.link.id === "tool-pc"), "negated / rule-out mentions give no link");
// 3. template pill also has the app launch button
const tt = global.TEMPLATE_TOOLS && global.TEMPLATE_TOOLS.peritoneal_carcinomatosis;
ok(tt && tt.tool === "pc" && /Peritoneal/.test(tt.label), "TEMPLATE_TOOLS maps peritoneal_carcinomatosis -> pc");
const shell = fs.readFileSync(__dirname + "/../shell.js", "utf8");
ok(/key: "pc"/.test(shell), "shell.js has the pc tab the link opens");
// 4. suggested workup loads from the same note
const keys = TS.suggest({ text: note, pmhx: "", labs: [], vitals: {}, meds: [], abx: [] }).map((x) => x.key);
ok(["pcParacentesis", "pcSaag", "pcCtAbdPelvis", "pcBloodwork", "pcTumourMarkers"].every((k) => keys.includes(k)), "suggested workup items present: " + keys.filter((k) => /^pc/.test(k)).join(", "));
ok(!TS.suggest({ text: "Plan: rule out peritoneal carcinomatosis", labs: [] }).some((x) => /^pc/.test(x.key)), "no workup for a rule-out mention");
// 5. notebook wiring present
ok(/function mdlLoadTemplate\(/.test(html) && /if\(l\.tpl&&typeof mdlLoadTemplate/.test(html), "mdlOpen loads the template for links that carry one");
ok(/\$\{x\.icon\|\|'🫁'\}/.test(html), "template tool button icon is configurable");
// 6. mdlLoadTemplate from the notebook source: appends once to the note draft when the Daily notes editor is not open
const a = html.indexOf("async function mdlLoadTemplate("), b = html.indexOf("function mdlOpen(");
const loader = new Function("tplAll", "curP", "tplBodyFor", "tplInsert", "tplLabel", "todayStr", "save", "toast", "document", html.slice(a, b) + "; return mdlLoadTemplate;");
const p = { noteDraft: { text: "" } }; let saves = 0, inserted = 0;
const load = loader(() => DT.DIAGNOSIS_TEMPLATES, () => p, async (t) => ({ body: t.body }), async () => { inserted++; }, (t) => t.label, () => "2026-12-07", () => { saves++; }, () => {}, { querySelector: () => null });
(async () => {
  await load("peritoneal_carcinomatosis");
  ok(p.noteDraft.text.startsWith("# Peritoneal Carcinomatosis:\n- Perform diagnostic and therapeutic paracentesis") && saves === 1, "template appended to today's note draft and saved");
  await load("peritoneal_carcinomatosis");
  ok(p.noteDraft.text.split("Perform diagnostic and therapeutic paracentesis").length === 2 && saves === 1, "second click does not duplicate it");
  const ta = { isConnected: true, value: "" }; const load2 = loader(() => DT.DIAGNOSIS_TEMPLATES, () => p, async (t) => ({ body: t.body }), async () => { inserted++; }, (t) => t.label, () => "x", () => {}, () => {}, { querySelector: () => ta });
  p.noteDraft.text = ""; await load2("peritoneal_carcinomatosis");
  ok(inserted === 1, "with the Daily notes editor open it uses the normal template insert");
  console.log("test_pc_admission_link.js: " + n + " checks passed");
})();
//: " + n + " checks passed");
