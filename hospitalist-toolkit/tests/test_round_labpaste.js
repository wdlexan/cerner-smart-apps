/* node tests/test_round_labpaste.js : space-aligned, colon and shorthand lab pastes (spacedLabs) + Cerner rows unchanged. Made-up values only. */
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
// shared H/L helper (labAutoFlag / labApplyFlag / labReflag) lives outside the sliced region: prepend it
global.LabRef = require("../js/lab-reference.js"); global.window = { LabRef };
const _i = html.indexOf("function labReflag("), _fs = html.slice(_i, html.indexOf("\n", html.indexOf("note:''};}", _i)) + 1);
const _j = html.indexOf("function labAutoFlag("), _hs = html.slice(_j, html.indexOf("function mergeLabs(")).split("\n").filter((l) => /^function lab(AutoFlag|ApplyFlag)/.test(l)).join("\n");
const FLAGSRC = "let LAB_SEX='';" + _fs + "\n" + _hs + "\n";
const a = html.indexOf("let LAB_CTX=null"), b = html.indexOf("function mergeLabs(");
const { parseLabs, spacedLabs } = new Function(FLAGSRC + html.slice(a, b) + "; return { parseLabs, spacedLabs };")();
let fail = 0; const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? " | " + JSON.stringify(x).slice(0, 400) : "")); };
const S = (t) => spacedLabs(t, "2026-12-04", "09:30"), g = (L, n) => L.find((x) => x.name === n) || {};

// Cerner rows still read by parseLabs, untouched
const cer = parseLabs("Sodium 128 mmol/L Low 23/11/26 04:25:00\nPotassium 5.9 mmol/L Critical High 23/11/26 04:25:00");
ok("Cerner rows", cer.length === 2 && cer[0].value === "128" && cer[1].flag === "Critical High", cer);

// space / tab aligned rows
let L = S("WBC   2026-12-03 06:15   18.4   x10^9/L   4.0-11.0   H\nHemoglobin\t2026-12-03 06:15\t108\tg/L\t120-170\tL");
ok("aligned WBC", g(L, "WBC").value === "18.4" && g(L, "WBC").flag === "High" && g(L, "WBC").date === "2026-12-03" && g(L, "WBC").time === "06:15" && g(L, "WBC").unit === "x10^9/L", L);
ok("tab Hgb canonical + low", g(L, "Hemoglobin").value === "108" && g(L, "Hemoglobin").flag === "Low", L);
L = S("WBC   18.4 (H)   16.8 (H)");
ok("multi-value row", L.length === 2 && L[0].value === "18.4" && L[1].value === "16.8" && L.every((x) => x.flag === "High") && L.undated === 2, L);
L = S("Creatinine  310  umol/L  45-110");
ok("range gives flag", g(L, "Creatinine").flag === "High", L);

// colon lines + header stamp
L = S("Labs (2026-12-03 06:15)\nWBC: 18.4 H x10^9/L (4.0 - 11.0)\neGFR: 8 L mL/min\npH Venous: 7.24 L\nPotassium: >6.5 C mmol/L\nCreatinine: <16 umol/L");
ok("colon WBC", g(L, "WBC").value === "18.4" && g(L, "WBC").flag === "High" && g(L, "WBC").unit === "x10^9/L" && g(L, "WBC").date === "2026-12-03" && g(L, "WBC").time === "06:15", L);
ok("single digit eGFR", g(L, "eGFR").value === "8" && g(L, "eGFR").flag === "Low", L);
ok("pH Venous", g(L, "pH Venous").value === "7.24" && g(L, "pH Venous").flag === "Low", L);
ok("> prefix and C flag", g(L, "Potassium").value === ">6.5" && g(L, "Potassium").flag === "Critical", L);
ok("< prefix kept", g(L, "Creatinine").value === "<16", L);
ok("headed => nothing undated", L.undated === 0, L.undated);
L = S("Sodium: 131 L");
ok("no header => now", L[0].date === "2026-12-04" && L[0].time === "09:30" && L.undated === 1, L);
ok("vitals / header colons ignored", S("HR: 88\nBP: 120\nCollected: 2026-12-03 06:15").length === 0, S("HR: 88\nCollected: 2026-12-03 06:15"));

// inline shorthand
L = S("WBC 13.6, Hgb 108, Plt 210, Na 136, K 4.2, Cr 92, eGFR 68");
ok("shorthand 7 labs", L.length === 7 && g(L, "Hemoglobin").value === "108" && g(L, "Creatinine").value === "92" && g(L, "eGFR").value === "68" && g(L, "Hemoglobin").flag === "Low", L.map((x) => x.name + "=" + x.value));
ok("shorthand dated now", L.every((x) => x.date === "2026-12-04"), L);

console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
