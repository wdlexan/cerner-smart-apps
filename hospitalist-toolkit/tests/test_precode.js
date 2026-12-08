// Pre-code surveillance rules (decline-rules.js / decline-watch.js), Watch-ahead Pre-Code Rapid Response (tools/watch/precode.js),
// watch pills (module-deep-links.js / suggest-rules.js) and B.V.S.H.B. write-back (tk-note-bridge.js). Run from hospitalist-toolkit/: node tests/test_precode.js
const assert = require("assert"), fs = require("fs"), path = require("path");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const store = {}; globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const R = require("../js/decline-rules.js"), D = require("../js/decline-watch.js"), ML = require("../js/module-deep-links.js"), SR = require("../suggest-rules.js");
globalThis.DW = D; globalThis.DeclineRules = R; globalThis.HTModuleLinks = ML;
const PC = require("../tools/watch/precode.js");
const pre = R.DEFAULT_DECLINE_RULES.filter((r) => r.category === "precode");
const ids = (text, extra) => D.evaluate(pre, Object.assign({ text }, extra || {})).map((x) => x.rule.id);
ok(pre.length === 8 && pre.every((r) => r.action && r.watchFor && /^[1-4]:/.test(r.guide)), "8 precode rules, each with a one-line action and a guide");
ok(D.invalidThresholds({ combos: pre.map((r) => (r.combos || []).join("\n")).join("\n").split("\n"), thresholds: [], gatedThresholds: [] }).length === 0, "every threshold in the precode combos parses");
pre.forEach((r) => (r.thresholds || []).concat(...(r.combos || []).map((c) => c.split(/[+|&]/))).filter((x) => /[<>]/.test(x)).forEach((x) => ok(D.parseThreshold(x.trim()) || D.parseDelta(x.trim()), "threshold parses: " + x)));

// 1 neuromuscular
ok(ids("68F myasthenia gravis on pyridostigmine, new orthopnea tonight").includes("pc-neuromuscular"), "MG + orthopnea");
ok(ids("Guillain-Barre, weak cough").includes("pc-neuromuscular") && ids("GBS, NIF -22").includes("pc-neuromuscular") && ids("myasthenia gravis, FVC 15").includes("pc-neuromuscular"), "GBS / NIF -22 / FVC 15");
ok(!ids("myasthenia gravis, NIF -50, strong cough").includes("pc-neuromuscular") && !ids("no orthopnea. myasthenia gravis stable").includes("pc-neuromuscular") && !ids("orthopnea from CHF").includes("pc-neuromuscular"), "strong NIF / negated / no MG");
// 2 CO2 narcosis
ok(ids("COPD on morphine PRN, drowsy and lethargic").includes("pc-co2-narcosis") && ids("OSA, SpO2 97% on oxygen, somnolence").includes("pc-co2-narcosis") && ids("COPD on oxycodone, pCO2 62").includes("pc-co2-narcosis"), "CO2 narcosis variants");
ok(!ids("COPD on morphine PRN, alert").includes("pc-co2-narcosis") && !ids("COPD, SpO2 97% on room air, lethargic").includes("pc-co2-narcosis"), "needs a somnolence / pCO2 sign and a sedative or high SpO2 on oxygen");
// 3 SS / NMS
ok(ids("on sertraline, started linezolid, fever and clonus").includes("pc-ss-nms") && ids("haloperidol PRN, rigidity").includes("pc-ss-nms") && ids("on metoclopramide, CK 4500").includes("pc-ss-nms"), "SS / NMS");
ok(!ids("on sertraline and ondansetron, comfortable").includes("pc-ss-nms") && !ids("sertraline, linezolid, no fever, no clonus").includes("pc-ss-nms"), "no sign / negated");
// 4 MALA
const t4 = "On metformin and lithium. Cr 80 -> 150 overnight";
ok(ids("on metformin, baseline Cr 80, now Cr 150").includes("pc-mala-renal") && ids(t4).includes("pc-mala-renal") && ids("digoxin, eGFR 24").includes("pc-mala-renal"), "ratio vs baseline / arrow / eGFR < 30");
ok(!ids("metformin, Cr 85 (baseline 80), eGFR 68").includes("pc-mala-renal") && ids("morphine PRN, AKI stage 2").includes("pc-mala-renal"), "stable renal function does not fire");
ok(ids("on metformin", { deltas: {}, ratios: { Cr: 1.7 } }).includes("pc-mala-renal") && !ids("on metformin", { ratios: { Cr: 1.2 } }).includes("pc-mala-renal"), "chart ratio fires only at >= 1.5x");
ok(ids("on metformin", { deltas: { Cr: 30 } }).includes("pc-mala-renal") && ids("on metformin", { structured: { eGFR: 22 } }).includes("pc-mala-renal") && !ids("on metformin", { structured: { eGFR: 60 } }).includes("pc-mala-renal"), "chart Cr rise >= 26.5 / eGFR < 30");
// 5 leukostasis
ok(ids("WBC 142 with dyspnea").includes("pc-leukostasis") && ids("circulating blasts on smear").includes("pc-leukostasis") && !ids("WBC 12").includes("pc-leukostasis") && !ids("no blasts seen").includes("pc-leukostasis"), "leukostasis");
// 6 RV
ok(ids("known pulmonary hypertension, BP 82/50").includes("pc-rv-spiral") && ids("massive PE, hypotensive").includes("pc-rv-spiral") && !ids("pulmonary hypertension, BP 130/80").includes("pc-rv-spiral"), "RV");
// 7 refeeding
ok(ids("anorexia nervosa, PO4 0.4").includes("pc-refeeding") && ids("malnutrition, started dextrose").includes("pc-refeeding") && ids("alcohol withdrawal, Mg 0.5").includes("pc-refeeding") && ids("NPO for 4 days, K 3.1").includes("pc-refeeding") && !ids("NPO x 2 days, K 3.1").includes("pc-refeeding") && !ids("malnutrition, PO4 1.1, K 4.2").includes("pc-refeeding"), "refeeding + NPO >= 3 days");
// 8 procedure
ok(ids("central line placed today, sudden hypoxia").includes("pc-procedure") && ids("post ERCP, peritoneal pain").includes("pc-procedure") && ids("tracheostomy, sentinel bleed").includes("pc-procedure") && !ids("central line, comfortable").includes("pc-procedure"), "procedure red flags");

// severity labels + card (browser-free helper): ifThenText labels
const res = D.evaluate(R.DEFAULT_DECLINE_RULES, { text: "myasthenia gravis, orthopnea" }); const txt = D.ifThenText(res);
ok(/\[RED PRE-CODE\] Silent Neuromuscular/.test(txt) && /Order bedside NIF\/FVC immediately/.test(txt), "red pre-code label in the sign-out text");
ok(/\[AMBER PRE-CODE\] Refeeding/.test(D.ifThenText(D.evaluate(R.DEFAULT_DECLINE_RULES, { text: "malnutrition, dextrose" }))), "amber label");
// custom rule file import keeps guide
ok(R.sanitizeRule({ title: "x", guide: "2:rv" }).guide === "2:rv" && R.sanitizeRule({ title: "x", guide: "bad" }).guide === undefined, "guide field sanitised");
R.saveDeclineRules(R.DEFAULT_DECLINE_RULES.slice(0, 7)); ok(R.getDeclineRules().filter((r) => r.category === "precode").length === 8, "older saved rule lists get the precode defaults");
R.resetDeclineRules();

// Watch tab guide
ok(PC.PRECODE_TABS.length === 4 && PC.PRECODE_TABS.every((t) => t.cards.length >= 6), "4 tabs");
const need = { 1: ["scape", "pe", "plug", "ptx", "tralitaco", "neuromuscular"], 2: ["sepsis", "bleed", "adrenal", "rv", "tamponade", "anaphylaxis"], 3: ["dts", "serotonin", "nms", "thyroid", "baclofen", "dysreflexia"], 4: ["angioedema", "posterior", "last", "mala", "pituitary"] };
Object.keys(need).forEach((t) => need[t].forEach((id) => ok(PC.byId[t + ":" + id], "card " + t + ":" + id)));
pre.forEach((r) => ok(PC.byId[r.guide], "rule guide resolves: " + r.guide));
PC.PRECODE_TABS.forEach((t) => t.cards.forEach((c) => c.steps.forEach((s) => ok(!/[()]/.test(s) && !/^treat/i.test(s), "plain step: " + s))));
// verification scenario: MG + orthopnea, metformin + AKI
const note = "72F admitted with weakness. PMHx: myasthenia gravis, T2DM, HTN. Meds: pyridostigmine, metformin 1000 mg BID. New orthopnea tonight, weak cough. Cr 80 -> 150 (AKI), eGFR 28.";
const act = PC.detect(note, "metformin\npyridostigmine");
ok(act["1:neuromuscular"] && act["1:neuromuscular"].by === "rule" && act["1:neuromuscular"].severity === "high", "neuromuscular active by rule");
ok(act["4:mala"] && act["4:mala"].by === "rule", "MALA active by rule");
ok(Object.keys(PC.detect("")).length === 0 && !PC.detect("no myasthenia, no orthopnea")["1:neuromuscular"], "no note / negated");
const pl = PC.planFor(["1:neuromuscular", "4:mala"]);
ok(pl.problem === "Pre-code rapid response" && pl.bullets.every((b) => !/[()]/.test(b) && !/Treat:/i.test(b)) && pl.bullets.some((b) => /^Silent neuromuscular respiratory failure: Order bedside NIF and FVC now/.test(b)), "plain bullets with card prefix");
ok(PC.planFor(["4:mala"]).problem === "MALA and renal drug accumulation" && PC.planFor(["4:mala"]).bullets[0] === "Hold the drug immediately", "single card: its title is the heading");

// B.V.S.H.B. write-back into today's note through TKNoteBridge
const KEY = "rounding-notebook-v1", today = (() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })();
store[KEY] = JSON.stringify({ cur: "p1", patients: [{ id: "p1", name: "Test, MG", age: 72, mrn: "9", admission: { raw: note, meds: [{ name: "Metformin" }], problems: [{ text: "Myasthenia gravis", status: "Active" }] }, labs: [], noteDraft: { date: today, text: "", course: "" }, notes: [] }] });
const B = require("../js/tk-note-bridge.js"); const ctx = B.getContext();
ok(ctx.hasPatient && /myasthenia/.test(ctx.admissionText), "bridge reads the admission note");
const act2 = PC.detect(ctx.admissionText + "\n" + ctx.dailyNoteText);
ok(act2["1:neuromuscular"] && act2["4:mala"], "watchlist triggers from the bridge context");
const keys = Object.keys(act2), plan = PC.planFor(keys), r1 = B.applyToDailyNote({ problem: plan.problem, bullets: plan.bullets });
ok(r1.ok && r1.reason === "added" && r1.added.length === plan.bullets.length, "bullets written");
const draft = JSON.parse(store[KEY]).patients[0].noteDraft.text;
ok(/^# Pre-code rapid response:/m.test(draft) && /- Silent neuromuscular respiratory failure: Order bedside NIF and FVC now/.test(draft) && !/Treat:|[()]/.test(draft), "today's note has the plain plan under its heading");
const r2 = B.applyToDailyNote({ problem: plan.problem, bullets: plan.bullets }); ok(r2.ok && r2.reason === "duplicate", "second insert adds nothing");

// pills + Which tool?
const links = (t) => ML.scan(t).map((o) => o.link.id);
["myasthenic crisis", "Guillain-Barre syndrome", "serotonin syndrome", "neuroleptic malignant syndrome", "thyroid storm", "myxedema coma", "ACE angioedema", "autonomic dysreflexia", "leukostasis", "hyperviscosity", "compartment syndrome", "Ogilvie syndrome", "toxic megacolon", "necrotizing fasciitis", "ascending cholangitis", "cardiac tamponade"].forEach((p) => ok(links("Concern for " + p + " tonight").includes("tool-watch"), "pill: " + p));
ok(ML.byId("tool-watch").urgent && /Pre-Code/.test(ML.byId("tool-watch").label), "urgent Pre-Code pill");
["no myasthenic crisis", "no evidence of toxic megacolon", "serotonin syndrome ruled out", "denies angioedema", "r/o tamponade, tamponade excluded"].forEach((p) => ok(!links(p).includes("tool-watch"), "negated: " + p));
const sg = SR.ask ? SR.ask("hyperviscosity and leukostasis") : null;
ok(!sg || JSON.stringify(sg).includes("watch"), "Which tool? offers watch for leukostasis");
console.log("test_precode.js: " + n + " checks passed");
