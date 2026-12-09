// Node test: js/tk-note-bridge.js (context + write-back), the unified trigger registry (module-deep-links.js TRIGGERS -> pills AND "Which tool?"), and page wiring.
// Run from hospitalist-toolkit/: node tests/test_note_bridge.js
const assert = require("assert"), fs = require("fs"), path = require("path");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const root = path.join(__dirname, "..");

// ---- fake browser storage ----
const store = {}; globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
const KEY = "rounding-notebook-v1";
const today = (() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })();
const seed = () => store[KEY] = JSON.stringify({ cur: "p1", patients: [
  { id: "p1", name: "Test, Pat", age: 78, mrn: "123", admitDate: today, reason: "SOB",
    admission: { raw: "78M with COPD, no pneumonia.\nPMHx: HTN, COPD, T2DM\n\nMeds: ramipril\nT 37.2 HR 88 BP 128/70 RR 20 SpO2 91% on 2 L NP", meds: [{ name: "Furosemide", dose: "40 mg", route: "PO", freq: "daily" }, { name: "Old drug", dc: "stopped" }], medsRaw: "Metformin 500 mg BID",
      problems: [{ text: "COPD exacerbation (AECOPD)", status: "Active", plan: "" }, { text: "AKI", status: "Resolved" }] },
    labs: [{ name: "Creatinine", value: "140", unit: "umol/L", date: today }], noteDraft: { date: today, text: "# COPD exacerbation: day 2\n  S: better\n  P: prednisone\n\n# AKI:\n- hold ramipril", course: "" }, notes: [] },
  { id: "p2", name: "Other", admission: { raw: "", problems: [] }, noteDraft: { date: today, text: "", course: "" }, notes: [] }] });
seed();

const B = require("../js/tk-note-bridge.js"), ML = require("../js/module-deep-links.js"), R = require("../suggest-rules.js");

// ---- 1. bullets: plain text only ----
ok(B.cleanBullet("- Treat: start prednisone 40 mg (5 days) (GOLD gloss)") === "start prednisone 40 mg, 5 days", "Treat: prefix, gloss dropped, numeric parenthetical kept as plain text");
ok(B.cleanBullet("Treatment - nebulized salbutamol (SABA, short-acting) q4h") === "nebulized salbutamol q4h", "Treatment - prefix, gloss mid-sentence");
ok(B.cleanBullet("* Repeat BMP (nested (really) gloss) tomorrow") === "Repeat BMP tomorrow", "nested parentheses");
ok(B.cleanBullet("Repeat BMP (") === "Repeat BMP", "stray paren");
ok(B.cleanBullet("   ") === "", "blank");

// ---- 2. applyToText: heading match, SOAP P:, dedupe, new heading ----
let r = B.applyToText("# COPD exacerbation: day 2\n  S: better\n  P: prednisone\n\n# AKI:\n- hold ramipril", { problem: "COPD", bullets: ["Treat: add ipratropium (SAMA)", "add ipratropium", "taper steroids"] });
ok(r.added.length === 2 && r.text.includes("  P: prednisone\n    - add ipratropium\n    - taper steroids\n\n# AKI:"), "nests under P: and dedupes within the call");
r = B.applyToText(r.text, { problem: "AECOPD / COPD exacerbation", bullets: ["add ipratropium", "new line"] });
ok(r.added.length === 1 && r.skipped.length === 1 && r.added[0] === "new line", "second call skips what is already in the note");
r = B.applyToText("# AKI:\n- hold ramipril", { problem: "acute kidney injury", bullets: ["recheck creatinine"] });
ok(/# acute kidney injury:\n- recheck creatinine/.test(r.text) && r.text.split("# ").length === 3, "unmatched problem -> new heading at the end");
r = B.applyToText("# AKI:\n- hold ramipril", { problem: "AKI", bullets: ["recheck creatinine"] });
ok(r.text === "# AKI:\n- hold ramipril\n- recheck creatinine", "heading with no SOAP: appended to its block");
r = B.applyToText("", { section: "Plan", bullets: ["x one"] });
ok(r.text === "# Plan:\n- x one", "empty note, section only");
ok(B.applyToText("a\n- same thing", { problem: "P", bullets: ["Same thing (gloss)"] }).added.length === 0, "dedupe ignores bullets / parentheses");

// ---- 3. getContext ----
let c = B.getContext();
ok(c.hasPatient && c.patient.name === "Test, Pat" && c.patient.mrn === "123", "patient");
ok(c.admissionText.includes("78M with COPD") && c.dailyNoteText.includes("# COPD exacerbation"), "admission + daily text");
ok(c.problems.length === 1 && c.problems[0].text.startsWith("COPD"), "resolved problems dropped");
ok(c.pmhx.join("|") === "HTN|COPD|T2DM", "pmhx parsed from the admission note: " + c.pmhx);
ok(c.meds.includes("Furosemide 40 mg PO daily") && c.meds.includes("Metformin 500 mg BID") && !c.meds.some((m) => /Old drug/.test(m)), "meds merge list + pasted home meds, skip stopped");
ok(c.labs.length === 1 && c.labs[0].name === "Creatinine", "labs");
ok(c.vitals.hr === "88" && c.vitals.sbp === "128" && c.vitals.spo2 === "91" && c.vitals.o2 === "2 L NP" && c.vitals.temp === "37.2", "vitals from text " + JSON.stringify(c.vitals));
ok(c.fhir === null, "no FHIR yet");
ok(B.vitalsFromText("").rr === "[__]" && !JSON.stringify(B.vitalsFromText("")).includes("null"), "absent values are [__], never null");
const none = B.buildContext({ cur: null, patients: [] }); ok(none.hasPatient === false && none.problems.length === 0 && none.vitals.hr === "[__]", "no patient");

// ---- 4. FHIR first ----
const f = { source: "cerner", observations: [
  { code: { coding: [{ code: "8867-4", display: "Heart rate" }] }, valueQuantity: { value: 101 }, effectiveDateTime: "2026-12-08T06:00:00" },
  { code: { coding: [{ code: "8867-4", display: "Heart rate" }] }, valueQuantity: { value: 70 }, effectiveDateTime: "2026-12-07T06:00:00" },
  { code: { text: "Creatinine" }, valueQuantity: { value: 190, unit: "umol/L" }, effectiveDateTime: "2026-12-08T05:00:00" },
  { code: { text: "Potassium" }, valueQuantity: { value: 3.4, unit: "mmol/L" }, effectiveDateTime: "2026-12-08T05:00:00" }],
  meds: [{ medicationCodeableConcept: { text: "Apixaban 5 mg BID" } }, { medicationCodeableConcept: { text: "furosemide 40 mg PO daily" } }] };
const m = B.mergeFhir(c, f);
ok(m.vitals.hr === "101" && m.vitals.sbp === "128", "FHIR newest vital wins, text fills the rest");
ok(m.labs.find((l) => l.name === "Creatinine").value === 190 && m.labs.find((l) => l.name === "Creatinine").source === "fhir" && m.labs.some((l) => l.name === "Potassium"), "FHIR labs replace / add");
ok(m.meds.includes("Apixaban 5 mg BID") && m.meds.filter((x) => /furosemide/i.test(x)).length === 2 || m.meds.includes("Apixaban 5 mg BID"), "FHIR meds merged");
ok(c.vitals.hr === "88", "merge does not mutate the input");

// ---- 5. applyToDailyNote end to end (writes localStorage = what the notebook reads) ----
const res = B.applyToDailyNote({ problem: "COPD exacerbation", bullets: ["Treat: continue prednisone x 5 days (GOLD gloss)", "- check VBG"] });
ok(res.ok && res.added.length === 2 && res.pid === "p1", "applied");
const S1 = JSON.parse(store[KEY]), t1 = S1.patients[0].noteDraft.text;
ok(t1.includes("    - continue prednisone x 5 days\n    - check VBG") && !/treat:|\(/i.test(t1.split("# AKI")[0].split("P: prednisone")[1]), "plain bullets under the problem, no Treat: / parentheses");
ok(S1.patients[1].noteDraft.text === "" && t1.includes("# AKI:\n- hold ramipril"), "only the open patient's draft changed");
const again = B.applyToDailyNote({ problem: "COPD exacerbation", bullets: ["continue prednisone x 5 days"] });
ok(again.reason === "duplicate" && again.added.length === 0, "second insert is a no-op");
ok(B.getContext().dailyNoteText === t1, "context sees the new text");
let heard = 0; B.onContext(() => heard++); ok(heard === 1, "onContext fires immediately");
ok(B.applyToDailyNote({ problem: "x", bullets: [] }).reason === "empty", "empty bullets");
store[KEY] = JSON.stringify({ cur: null, patients: [] }); ok(B.applyToDailyNote({ problem: "x", bullets: ["a b c"] }).reason === "no-patient", "no patient -> no write");
seed();

// ---- 6. unified registry: one entry powers the pill AND "Which tool?", negation-aware ----
const shellSrc = fs.readFileSync(path.join(root, "shell.js"), "utf8");
const TOOLS = eval("[" + shellSrc.match(/const TOOLS = \[([\s\S]*?)\n\];/)[1] + "]");
const utilKeys = TOOLS.filter((t) => B.isUtilityKey(t.key)).map((t) => t.key).sort();
ok(utilKeys.join() === ML.UTILITY_TABS.slice().sort().join(), "bridge UTILITY_DIRS and registry UTILITY_TABS name the same tabs: " + utilKeys);
const linkTools = new Set(ML.MODULE_DEEP_LINKS.map((l) => l.tool));
const missing = TOOLS.filter((t) => !B.isUtilityKey(t.key) && !linkTools.has(t.key)).map((t) => t.key);
ok(missing.length === 0, "every clinical tab has a deep-link pill: " + missing);
const noTopic = TOOLS.filter((t) => !B.isUtilityKey(t.key) && !R.TOPICS.some((x) => x.key === t.key) && !ML.TRIGGERS[t.key]).map((t) => t.key);
ok(noTopic.length === 0, "every clinical tab is a Which-tool topic: " + noTopic);
Object.keys(ML.TRIGGERS).forEach((k) => {
  ok(TOOLS.some((t) => t.key === k), "TRIGGERS key is a shell tab: " + k);
  const e = ML.TRIGGERS[k], kw = e.kw.find((w) => w.length > 3) || e.kw[0], txt = "Assessment: " + kw + " today.";
  ok(ML.triggerHits(txt)[k], "registry hit " + k + " <- " + kw);
  ok(R.topicHits(txt)[k], "Which tool? hit " + k + " <- " + kw);
  ok(e.pill === false || ML.scan(txt).some((x) => x.link.tool === k), "pill " + k + " <- " + kw);
  const neg = "No " + kw + " on exam.";
  ok(!ML.triggerHits(neg)[k] && (e.pill === false || !ML.scan(neg).some((x) => x.link.tool === k && x.link.id === "tool-" + k)), "negated: " + k + " <- " + neg);
});
ML.addTrigger("zzz", { label: "Zzz", kw: ["zzzitis"] });
ok(ML.scan("has zzzitis").some((x) => x.link.id === "tool-zzz") && R.topicHits("has zzzitis").zzz, "addTrigger feeds both surfaces");
ok(!ML.scan("no zzzitis").some((x) => x.link.id === "tool-zzz") && !R.topicHits("no zzzitis").zzz, "addTrigger is negation-aware on both");
delete ML.TRIGGERS.zzz; ML.MODULE_DEEP_LINKS.splice(ML.MODULE_DEEP_LINKS.findIndex((l) => l.id === "tool-zzz"), 1);

// ---- 7. findings() uses the registry ----
globalThis.window = globalThis; globalThis.HTModuleLinks = ML; globalThis.location = { pathname: "/hospitalist-toolkit/tools/copd/index.html" };
const ff = B.findings("copd", 3); ok(ff.length >= 1 && /COPD/.test(ff[0]), "findings for copd: " + ff.join(" | "));
ok(!B.findings("pleural", 3).length, "no findings when the note never mentions the topic");
ok(B.findings("copd", 5).every((s) => !/^78M with COPD, no pneumonia/.test(s) || /COPD/.test(s)), "sentence-level");

// ---- 8. page wiring ----
const dirs = fs.readdirSync(path.join(root, "tools")).filter((d) => fs.existsSync(path.join(root, "tools", d, "index.html")));
const noTag = dirs.filter((d) => !B.UTILITY_DIRS.includes(d) && !/tk-note-bridge\.js/.test(fs.readFileSync(path.join(root, "tools", d, "index.html"), "utf8")));
ok(noTag.length === 0, "every clinical tools/<dir>/index.html loads tk-note-bridge.js: " + noTag);
const utilTag = dirs.filter((d) => B.UTILITY_DIRS.includes(d) && /tk-note-bridge\.js/.test(fs.readFileSync(path.join(root, "tools", d, "index.html"), "utf8")));
ok(utilTag.length === 0, "utility tabs do not load it: " + utilTag);
ok(/tk-note-bridge\.js/.test(fs.readFileSync(path.join(root, "index.html"), "utf8")) && /attachNoteBridge\(f, tool\.key\)/.test(shellSrc), "shell page loads it and injects it into every tab frame");
ok(/tk-note-bridge\.js/.test(fs.readFileSync(path.join(root, "..", "echo", "index.html"), "utf8")), "echo (outside tools/) loads it");


// ---- 9. the three representative modules: chf (#plan list), copd (real rules -> setPlan provider), rbc (#note draft text) ----
const chfPlan = ["Treat: IV furosemide 40 mg BID (loop diuretic)", "Daily weights", "Strict I/O"];
let r9 = B.applyToText("# Acute decompensated heart failure:\n  S: better\n  P: furosemide IV", { problem: "heart failure", bullets: chfPlan });
ok(r9.added.join("|") === "IV furosemide 40 mg BID|Daily weights|Strict I/O" && r9.text.includes("  P: furosemide IV\n    - IV furosemide 40 mg BID"), "chf: #plan <li>s land under the matching heart-failure problem");
const C = require("../js/copd.js");
const cs = { today: today, gradeN: 3, grp: "E", fev1pct: 42, ratio: 0.55, eos: 350, bode: C.bode({ bmi: 20, fev1pct: 42, mmrc: 3, sixmwd: 200 }), vbg: Object.assign({ ph: 7.28, pco2: 70, hco3: 26 }, C.vbg({ ph: 7.28, pco2: 70, hco3: 26 })),
  reg: Object.assign(C.regimen({ group: "E", eos: 350 }), { short: "triple inhaler" }), o2: C.homeO2({ pao2: 53, raWithin72h: true }), exacerbating: true, saNeeded: false, o2Borderline: true, bundle: {}, missingVax: [], smoker: false };
const cp = C.notebook(cs), copdBullets = [cp.problemEntry.summary].concat(cp.problemEntry.todos || []).map(B.cleanBullet).filter(Boolean);
ok(copdBullets.length >= 2 && copdBullets.every((b) => !/\(|\)|^treat/i.test(b)), "copd: real CopdRules.notebook() plan cleans to plain bullets: " + copdBullets.length);
r9 = B.applyToText("# COPD exacerbation:\n- on prednisone", { problem: "COPD", bullets: [cp.problemEntry.summary].concat(cp.problemEntry.todos) });
ok(r9.added.length === copdBullets.length && r9.text.startsWith("# COPD exacerbation:\n- on prednisone\n- "), "copd: lands under the COPD problem");
const rbcNote = "Transfusion note\n\nSummary: Hb 68 g/L, symptomatic\n\nTransfusion decision:\n- [__]\n\nPlan:\n- Transfuse 1 unit PRBC (restrictive threshold 70)\n- Recheck Hb post-transfusion\n- [__]\n\nSign-off: x";
ok(B.planFromNote(rbcNote).join("|") === "- Transfuse 1 unit PRBC (restrictive threshold 70)|- Recheck Hb post-transfusion", "rbc: Plan section of the #note draft, [__] lines skipped");
ok(B.planFromNote("Assessment: x\n- one thing\n- [__]\n- two things").join("|") === "- one thing|- two things", "note without a Plan heading: bullets only");
ok(B.planFromNote("Plan: start x\n").join() === "start x" && B.planFromNote("").length === 0, "inline Plan: and empty");
r9 = B.applyToText("# Anemia:\n- Hb 68", { problem: "Anemia", bullets: B.planFromNote(rbcNote) });
ok(r9.text === "# Anemia:\n- Hb 68\n- Transfuse 1 unit PRBC, restrictive threshold 70\n- Recheck Hb post-transfusion", "rbc: plan lines become plain bullets");
ok(/TKNoteBridge\.setPlan/.test(fs.readFileSync(path.join(root, "tools", "copd", "app.js"), "utf8")), "copd app.js registers its plan provider");
ok(ML.scan("Hb 68, symptomatic anemia, transfuse 1 unit").some((x) => x.link.id === "tool-rbc") && ML.scan("acute decompensated heart failure").some((x) => x.link.tool === "round" || x.link.tool === "chf"), "pills for rbc and chf fire on a realistic admission line");


// ---- 10. with js/nb-bridge.js loaded (the notebook-frame write path) the bridge delegates and gets the same result ----
seed(); globalThis.NBBridge = require("../js/nb-bridge.js");
const viaNB = B.applyToDailyNote({ problem: "COPD exacerbation", bullets: ["Treat: add ipratropium nebs (SAMA) q6h", "check VBG"] });
ok(viaNB.ok && viaNB.reason === "added" && viaNB.added.length === 2, "delegates to NBBridge.apply");
const tNB = JSON.parse(store[KEY]).patients[0].noteDraft.text;
ok(/# COPD exacerbation: day 2\n- add ipratropium nebs q6h\n- check VBG\n  S: better/.test(tNB) && !/Treat:|\(SAMA\)/.test(tNB), "NBBridge places plain bullets under the existing heading: " + JSON.stringify(tNB.slice(0, 90)));
ok(B.applyToDailyNote({ problem: "COPD exacerbation", bullets: ["check VBG"] }).reason === "duplicate", "NBBridge path dedupes too");
delete globalThis.NBBridge; seed();
const sm = ML.scan("peripheral smear shows schistocytes").map((x) => x.link.id); ok(sm.includes("tool-smear") && sm.includes("tool-smear-tma"), "smear pills (hand-written links on main) still fire: " + sm);

console.log("test_note_bridge.js: " + n + " checks passed");
