/* node tests/test_round_discharged.js - Rounding notebook "Discharged" checkbox: reversible, dated, leaves the active census */
const fs = require("fs");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const a = s.indexOf("function dcNorm"), b = s.indexOf("let DC_OPEN");
const out = { saves: 0 };
const P = new Function("S", "out", "esc", "fmt", "todayStr",
  "const save=()=>{S.patients.forEach(dcNorm);out.saves++;},render=()=>{},toast=()=>{},dcModalSync=()=>{};" + s.slice(a, b) + ";return {setDischarged,dcLists,dcNorm,dcRecentRow};");
const S = { cur: "a", view: "", patients: [{ id: "a", name: "Aa", room: "7B-1", status: "active" }, { id: "b", name: "Bb", room: "7B-2", status: "active" }, { id: "c", name: "Cc", room: "7B-3", status: "active" }] };
const T = (() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })();
const D = P(S, out, (x) => String(x), (x) => x, () => T);
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? "  " + JSON.stringify(x) : "")); };
const nm = (l) => l.map((p) => p.name).join(",");

ok("template defaults discharged:false, dischargedDate:null", /reason:'',status:'active',discharged:false,dischargedDate:null,/.test(s));
ok("active census starts at 3, nothing in Discharged / Recent", D.dcLists().act.length === 3 && D.dcLists().dc.length === 0);
D.setDischarged("b", true);
const b1 = S.patients[1];
ok("check: status, discharged and today's dischargedDate set", b1.status === "discharged" && b1.discharged === true && b1.dischargedDate === T, b1);
ok("check: saved immediately", out.saves >= 1);
ok("check: moves to Discharged / Recent, leaves the active census", nm(D.dcLists().dc) === "Bb" && nm(D.dcLists().act) === "Aa,Cc" && D.dcLists().act.length === 2, D.dcLists());
ok("recent row shows name and date and is clickable", /Bb/.test(D.dcRecentRow(b1)) && D.dcRecentRow(b1).indexOf(T) >= 0 && /selectP\('b'\)/.test(D.dcRecentRow(b1)));
D.setDischarged("b", false);
ok("uncheck restores: active, discharged false, date null, data kept", b1.status === "active" && b1.discharged === false && b1.dischargedDate === null && b1.name === "Bb" && b1.room === "7B-2", b1);
ok("uncheck: back in the active census, Recent empty", D.dcLists().act.length === 3 && D.dcLists().dc.length === 0);
// JSON that only says discharged:true (hand-edited / older export) is honoured, and stale dates are cleared
const j = { id: "z", status: "active", discharged: true, dischargedDate: "2026-12-01" }; D.dcNorm(j);
ok("discharged:true in JSON moves to status discharged", j.status === "discharged" && j.discharged === true && j.dischargedDate === "2026-12-01", j);
const k = { id: "y", status: "active", discharged: false, dischargedDate: "2026-12-01" }; D.dcNorm(k);
ok("active patient never keeps a dischargedDate", k.dischargedDate === null, k);
const l = { id: "x", status: "discharged" }; D.dcNorm(l);
ok("legacy discharged patient (no date) gets discharged:true, date null", l.discharged === true && l.dischargedDate === null, l);
ok("Handover — all patients uses the active census", /function handoverAll\(\)\{const act=dcLists\(\)\.act;/.test(s));
ok("checkbox in side list, patient-list table and handover modal", (s.match(/\$\{dcChk\(p\)\}/g) || []).length >= 3 && /id="hoDc"/.test(s));
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
