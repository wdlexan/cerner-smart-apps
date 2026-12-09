/* Blood gas (VBG / ABG) extraction: node tests/test_blood_gas.js (from hospitalist-toolkit/) */
const fs = require("fs"), vm = require("vm"); let bad = 0;
const ok = (m, c) => { if (!c) { bad++; console.log("FAIL " + m); } };
const T = require("../js/lab-handoff.js"), W = require("../js/ward-o2.js");
const g = (t) => T.fromText(t), eq = (t, ph, pc, hc) => { const r = g(t); ok(JSON.stringify(t) + " -> " + JSON.stringify([r.ph, r.pco2, r.hco3]), r.ph === ph && r.pco2 === pc && r.hco3 === hc); };
eq("VBG: pH 7.42, pCO2 38, HCO3 24", 7.42, 38, 24);
eq("ABG 7.29 / 64 / 30", 7.29, 64, 30);
eq("ABG 7.29/64/30", 7.29, 64, 30);
eq("pH: 7.14, pCO2: 24 mmHg, HCO3: 9 mmol/L", 7.14, 24, 9);
eq("pH 7.14, pCO2 24 mmHg, HCO3 9 mmol/L", 7.14, 24, 9);
eq("VBG: 7.31, 58, 29", 7.31, 58, 29);
eq("Venous gas 7.22 / 71 / 29 lactate 3.1", 7.22, 71, 29);
eq("pH=6.85 pCO2=15 HCO3=3.5", 6.85, 15, 3.5);
eq("pH 7.8 pCO2 150 HCO3 60", 7.8, 150, 60);
eq("pH 7.81 pCO2 40 HCO3 24", undefined, 40, 24);       // pH out of range is dropped, the rest of the gas stays
eq("pH 6.79 pCO2 40 HCO3 24", undefined, 40, 24);
eq("pH 7.40 pCO2 5 HCO3 24", 7.4, 37.5, 24);   // a bare value of 12 or less is kPa
eq("pH 7.40 pCO2 151 HCO3 24", 7.4, undefined, 24);
eq("pH 7.40 pCO2 40 HCO3 2", 7.4, 40, undefined);
eq("pH 7.40 pCO2 40 HCO3 61", 7.4, 40, undefined);
eq("Plan: 7.5/12/20 tabs", undefined, undefined, undefined);   // no gas label: not a gas
ok("VBG slash pair", g("VBG 7.3/55").ph === 7.3 && g("VBG 7.3/55").pco2 === 55);
ok("specimen venous / arterial", g("VBG 7.29/64/30").specimen === "venous" && g("ABG 7.29/64/30").specimen === "arterial");
ok("core labs still read beside the gas", (() => { const r = g("ABG 7.29 / 64 / 30, Na 138, K 4.1, lactate 3.1, Cr 150"); return r.na === 138 && r.k === 4.1 && r.lactate === 3.1 && r.cr === 150; })());
// Labs box beats the notes
const p = { labsRaw: "VBG 7.31 / 58 / 29", admission: { raw: "ED: pH 7.10, pCO2 90, HCO3 28" }, noteDraft: { text: "" }, notes: [], labs: [] };
const m = T.fromPatient(p); ok("Labs box wins over admission note", m.ph === 7.31 && m.pco2 === 58 && m.hco3 === 29);
const p2 = { labsRaw: "", admission: { raw: "ED: ABG 7.10 / 90 / 28" }, noteDraft: { text: "" }, notes: [], labs: [] };
ok("admission note used when the box is empty", T.fromPatient(p2).ph === 7.1);
const p3 = { labsRaw: "", admission: { raw: "" }, noteDraft: { text: "" }, notes: [{ date: "2026-12-08", text: "VBG pH 7.29, pCO2 66, HCO3 31" }], labs: [] };
ok("daily note gas read", T.fromPatient(p3).pco2 === 66);
ok("acid-base params", (() => { const pr = T.paramsFor("acidbase", p3); return pr.ph === 7.29 && pr.pco2 === 66 && pr.hco3 === 31 && pr.specimen === "venous"; })());
// structured rows
const rows = T.gasLabRows("VBG: pH 7.42, pCO2 38, HCO3 24", "2026-12-09", "09:30");
ok("gas rows", rows.length === 3 && rows[0].name === "pH (venous)" && rows[1].name === "pCO2 (venous)" && rows[2].name === "HCO3 (venous)" && rows.every((r) => r.flag === "" || r.flag === "Low" || r.flag === "High") && rows[0].flag === "High");   // venous reference ranges, as in the COPD tool
ok("no rows without a gas", T.gasLabRows("Na 138 K 4.1", "2026-12-09").length === 0);
ok("abnormal flags", (() => { const r = T.gasLabRows("ABG 7.29 / 64 / 30", "d"); return r[0].flag === "Low" && r[1].flag === "High" && r[2].flag === "High"; })());
ok("gas rows round-trip through fromLabs", (() => { const f = T.fromLabs(rows); return f.ph === 7.42 && f.pco2 === 38 && f.hco3 === 24; })());
// RT trigger: pH < 7.35 and pCO2 > 45 from any source
const rtIds = (pt, gas) => W.triggers(pt, { text: "", gas }).map((x) => x.id).join(",");
const mk = (txt) => { const x = T.fromPatient({ labsRaw: txt, admission: { raw: "" }, notes: [], labs: [] }); return { ph: x.ph, pco2: x.pco2 }; };
ok("RT fires pH 7.29 pCO2 64", rtIds({ basics: {} }, mk("ABG 7.29 / 64 / 30")) === "hypercapnia");
ok("RT silent pH 7.36 pCO2 64", rtIds({ basics: {} }, mk("ABG 7.36 / 64 / 30")) === "");
ok("RT silent pH 7.29 pCO2 45", rtIds({ basics: {} }, mk("ABG 7.29 / 45 / 30")) === "");
ok("WardO2.gasFromText positional", (() => { const x = W.gasFromText("ABG 7.29 / 64 / 30"); return x && x.ph === 7.29 && x.pco2 === 64; })());
ok("WardO2.gasFromText named", (() => { const x = W.gasFromText("pH: 7.14, pCO2: 24 mmHg"); return x && x.ph === 7.14 && x.pco2 === 24; })());
// Acid-base pill on an abnormal pH written as the synthetic line the notebook adds
let L = null; try { L = require("../js/module-deep-links.js"); } catch (e) {}
if (L && L.scan) {
  const hit = (t) => L.scan(t).some((x) => x.link && x.link.tool === "acidbase");
  ok("acid-base pill: abnormal pH", hit("Blood gas: pH 7.29, pCO2 64, HCO3 30."));
  ok("acid-base pill: normal pH stays quiet", !hit("Blood gas: pH 7.40, pCO2 40, HCO3 24."));
} else console.log("skip module-deep-links (not loadable in node)");
// notebook wiring block
const html = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const a = html.indexOf("/* ---- Blood gas (VBG / ABG) into the structured Labs list"), b = html.indexOf("function readLabsBox(){");
ok("notebook block present", a > 0 && b > a);
const P = { labs: [], sex: "" }, merged = []; let saved = 0;
const ctx = { window: { TKLabHandoff: T }, TKLabHandoff: T, todayStr: () => "2026-12-09", mergeLabs: (pt, rows) => { rows.forEach((r) => { pt.labs.push(r); merged.push(r); }); return rows.length; }, save: () => saved++, Date };
vm.createContext(ctx); vm.runInContext(html.slice(a, b), ctx);
ok("note gas merged into labs", ctx.noteGasToLabs(P, "ABG 7.29 / 64 / 30", "2026-12-08") === 3 && P.labs.length === 3 && saved === 1);
ok("note gas skipped when the Labs list has a gas that day", ctx.noteGasToLabs(P, "VBG 7.10 / 90 / 20", "2026-12-08") === 0 && P.labs.length === 3);
ok("note gas on another day is added", ctx.noteGasToLabs(P, "VBG 7.31 / 55 / 28", "2026-12-09") === 3);
ok("Labs box rows are never skipped", ctx.gasRowsFor(P, "VBG 7.40 / 40 / 24", "2026-12-08", "09:00", true).length === 3);
ok("wired: readLabsBox, admission parse, addNote, module links, RT ctx", /gasRowsFor\(p,p\.labsRaw,todayStr\(\),nowHM\(\),true\)/.test(html) && /gasRowsFor\(cp,all,dt/.test(html) && /noteGasToLabs\(p,d\.text/.test(html) && /mdlGasLine\(p\)\]/.test(html) && /TKLabHandoff\.fromPatient\(p\):null;if\(g&&g\.ph!=null&&g\.pco2!=null\)/.test(html));
console.log(bad ? bad + " failed" : "blood gas: all passed"); process.exit(bad ? 1 : 0);
