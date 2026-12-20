// Vitals screenshot parser. Run: node tests/test_vitals_parser.js
const VP = require("../js/vitals-parser.js");
let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; if (x !== undefined) console.log("     ", JSON.stringify(x)); } };
const eq = (t, want) => { const r = VP.parse(t).fields; return Object.keys(want).every(k => r[k] === want[k]) && Object.keys(r).every(k => k in want); };

let r = VP.parse("Temperature 37.2 °C\nHeart Rate 88 bpm\nBlood Pressure 124/72 mmHg\nResp Rate 18\nSpO2 96 %\nO2 Device Room Air");
ok("labeled rows", eq("Temperature 37.2 °C\nHeart Rate 88 bpm\nBlood Pressure 124/72 mmHg\nResp Rate 18\nSpO2 96 %\nO2 Device Room Air", { t: "37.2", hr: "88", sbp: "124", dbp: "72", rr: "18", spo2: "96", o2: "r/a" }), r);

const flow = "Vital Signs   12:30   08:00\nTemp   36.8   37.4\nHR   102   96\nBP   98/60   110/70\nRR   22   20\nSpO2   93   95\nO2 flow  2 L/min NC";
ok("flowsheet takes first column; O2 kept", eq(flow, { t: "36.8", hr: "102", sbp: "98", dbp: "60", rr: "22", spo2: "93", o2: "2L NC" }), VP.parse(flow));

ok("banner unlabeled", eq("37.2 88 120/70 18 97% RA", { t: "37.2", hr: "88", sbp: "120", dbp: "70", rr: "18", spo2: "97", o2: "r/a" }), VP.parse("37.2 88 120/70 18 97% RA"));
ok("labeled banner, r/a spellings", ["r/a", "R/A", "ra", "room air", "Room Air"].every(x => VP.parse("HR 80 BP 130/80 SpO2 95% " + x).fields.o2 === "r/a"));
ok("O2 flow with device", VP.parse("SpO2 92% on 3 L/min nasal cannula").fields.o2 === "3L NC");
ok("HFNC", VP.parse("SpO2 94% HFNC 40 L/min").fields.o2 === "40L HFNC");
ok("OCR: Sp02 and BP backslash", eq("Sp02 91 %\nBP 142\\88", { spo2: "91", sbp: "142", dbp: "88" }), VP.parse("Sp02 91 %\nBP 142\\88"));
ok("Temp: dropped decimal and Fahrenheit", VP.parse("Temp 372").fields.t === "37.2" && VP.parse("Temp 101.3 F").fields.t === "38.5");
ok("range validation rejects out-of-range", (() => { const x = VP.parse("HR 300\nRR 90\nSpO2 20\nTemp 12"); return x.count === 0 && x.warnings.length >= 4; })(), VP.parse("HR 300\nRR 90\nSpO2 20\nTemp 12"));
ok("SBP below DBP dropped", (() => { const x = VP.parse("BP 70/120"); return !x.fields.sbp && !x.fields.dbp; })());
ok("time stamps are not read as BP", eq("Dec 20 2026 14:35\nHR 77", { hr: "77" }), VP.parse("Dec 20 2026 14:35\nHR 77"));
ok("pulse ox is SpO2, not HR", eq("Pulse Ox 95\nPulse 70", { spo2: "95", hr: "70" }), VP.parse("Pulse Ox 95\nPulse 70"));
ok("separate SBP / DBP labels", eq("SBP 118\nDBP 66", { sbp: "118", dbp: "66" }));
ok("empty text", VP.parse("").count === 0 && VP.parse("hello").warnings.length === 1);
process.exit(bad ? 1 : 0);
