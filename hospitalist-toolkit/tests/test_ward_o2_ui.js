/* Notebook wiring for ward oxygen + RT (tools/round/index.html block) and COPD target sync: node tests/test_ward_o2_ui.js (from hospitalist-toolkit/) */
const fs = require("fs"), vm = require("vm"); let bad = 0;
const ok = (m, c) => { if (!c) { bad++; console.log("FAIL " + m); } };
const html = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const a = html.indexOf("/* ---- Ward oxygenation + RT"), b = html.indexOf("/* ---- end Ward oxygenation + RT ---- */");
ok("block present", a > 0 && b > a);
const W = require("../js/ward-o2.js"), toasts = []; let saved = 0, appended = [];
const P = { basics: { lines: [] }, admission: { raw: "HPI: COPD flare." }, noteDraft: { text: "Hospital day 2" }, labs: [], notes: [] };
const ctx = { WardO2: W, window: { WardO2: W }, esc: (s) => String(s == null ? "" : s), sec: (t, b) => t + b, curP: () => P, save: () => saved++, toast: (m) => toasts.push(m), renderMain() {}, todayStr: () => "2026-12-09",
  document: { querySelector: () => null, getElementById: () => null }, htAppendTo: (p, t) => { p.noteDraft.text += "\n" + t; appended.push(t); return true; }, navigator: {} };
vm.createContext(ctx); vm.runInContext(html.slice(a, b), ctx);
ctx.o2Mode("hfnc"); ctx.o2Set("flow", "40"); ctx.o2Set("fio2", "50"); ctx.o2Target("88-92");
ok("line", ctx.o2Lines(P) === "Oxygen: High-flow nasal cannula 40 L/min, FiO2 50%, target SpO2 88–92%");
ctx.o2ToDaily(); ok("daily appended", P.noteDraft.text.endsWith("Oxygen: High-flow nasal cannula 40 L/min, FiO2 50%, target SpO2 88–92%"));
ctx.o2Set("flow", "50"); ctx.o2ToDaily(); ok("daily line replaced, not duplicated", (P.noteDraft.text.match(/Oxygen:/g) || []).length === 1 && /50 L\/min/.test(P.noteDraft.text));
ctx.o2ToAdmission(); ok("admission appended", /\nOxygen: High-flow nasal cannula 50 L\/min/.test(P.admission.raw) && P.admission.raw.startsWith("HPI: COPD flare."));
ctx.o2Mode("bipap"); ctx.o2Set("ipap", "14"); ctx.o2Set("epap", "6"); ctx.o2Set("bfio2", "40"); ctx.o2ToAdmission();
ok("admission line replaced", (P.admission.raw.match(/Oxygen:/g) || []).length === 1 && /BiPAP IPAP 14 \/ EPAP 6/.test(P.admission.raw));
ok("no parentheses or Treat in output", !/[()]|Treat:/.test(ctx.o2Lines(P) + P.noteDraft.text.split("\n").slice(-2).join("")));
ctx.rtToggle(true); P.rt.note = "BiPAP titration, home O2 testing";
ok("rt line", ctx.o2Lines(P).endsWith("Respiratory therapy: following, BiPAP titration, home O2 testing"));
ok("cds suggests actions for BiPAP", /Ward oxygenation actions/.test(ctx.o2Cds(P)) && /Daily note/.test(ctx.o2Cds(P)));
ctx.rtToggle(false); ok("cds suggests RT consult when off", /Consider: Consult Respiratory Therapy/.test(ctx.o2Cds(P)));
ctx.o2Clear(); ok("clear keeps target", P.basics.o2.mode === "" && P.basics.o2.target === "88-92");
ok("seed is the target alone when no device", ctx.o2Seed(P) === "Oxygen: Target SpO2 88–92%\n");
// handover + EOW wiring present
ok("handoverText uses o2Lines", /o2Lines\(p\)\.split/.test(html));
ok("EOW uses structured oxygen + RT row", /WardO2\.format\(b\.o2\)/.test(html) && /service:'Respiratory Therapy'/.test(html));
ok("consults view has RT strip", /return bar\+rtStrip\(p\)\+sec\(/.test(html));
ok("oxygen card moved from Basics to the RT tab", !/\+o2Card\(p\)\s*\n\s*\+sec\('Lines, tubes and catheters'/.test(html) && /\+o2Card\(p\)\s*\n\s*\+sec\('RT status/.test(html));
ok("daily template seeds oxygen", /o2Seed\(p\)\+p\.admission\.problems/.test(html));
// COPD sync
const R = require("../js/copd.js"), q = { basics: {}, admission: {}, discharge: {} };
const pl = { target: "88–92%", problemEntry: { title: "COPD", status: "yellow", summary: "x", todos: [] }, dischargeChecklist: { medChanges: "m", homeOxygen: "h", pendingLoops: [], warningSigns: "w" }, handoffNote: "n" };
R.applyToPatient(q, pl, "2026-12-09", {}); ok("COPD sync sets target 88-92", q.basics.o2.target === "88-92" && q.basics.o2.targetSet === false);
q.basics.o2.target = "92-96"; q.basics.o2.targetSet = true; R.applyToPatient(q, pl, "2026-12-09", {}); ok("COPD sync keeps hand-picked target", q.basics.o2.target === "92-96");
ok("COPD vbg uses chosen target", R.vbg({ ph: 7.28, pco2: 70, hco3: 30, spo2: 95 }, "92–96%").lines.join(" ").includes("target SpO2 92–96%"));
ok("COPD vbg default 88-92", R.vbg({ ph: 7.28, pco2: 70, hco3: 30, spo2: 95 }).lines.join(" ").includes("88–92%"));
console.log(bad ? bad + " failed" : "ward-o2 ui: all passed"); process.exit(bad ? 1 : 0);
