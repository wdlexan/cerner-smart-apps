// Per-problem "Watch out for / Do not miss" popover: rules + Assistant Full gating. Run: node tests/test_problem_watch.js
const fs = require("fs"), path = require("path");
const PW = require("../js/problem-watch.js");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; if (x !== undefined) console.log("     ", JSON.stringify(x)); } };
const g = PW.generate("Ogilvie syndrome", { labs: [{ name: "Potassium", value: 3.1, flag: "Low", line: "K 3.1 L" }], meds: [{ name: "morphine", label: "morphine 5 mg q4h", status: "active" }] });
ok("ileus rule + abnormal K + opioid enrichment", g.rule === "ileus" && g.watch.some((s) => /K 3\.1 L/.test(s)) && g.watch.some((s) => /morphine/.test(s)) && g.miss.some((s) => /Hold or reconcile morphine/.test(s)), g);
ok("normal labs are not added", !PW.generate("AKI", { labs: [{ name: "Potassium", value: 4.1, flag: "" }] }).watch.some((s) => /Abnormal/.test(s)));
ok("no rule -> empty", PW.generate("dental pain").watch.length === 0);
ok("rules for the 8 required areas", ["ileus", "dm", "lytes", "sepsis", "hf", "copd", "aki", "delirium"].every((id) => PW.RULES.some((r) => r.id === id)));
ok("no markdown symbols in output", !/[*#`]/.test(JSON.stringify(PW.RULES.map((r) => r.watch.concat(r.miss)))));
const t = PW.insertText("Plan: diurese", ["**Bold** thing", "Second"]);
ok("insert is clean and deduped", t === "Plan: diurese\n- Bold thing\n- Second" && PW.insertText(t, ["Second"]) === t, t);
// gating
const body = html.match(/function pwPill[\s\S]*?(?=\nfunction pwCtx)/)[0];
const pill = new Function("alLevel", "window", "return (" + body.replace(/^function pwPill/, "function") + ")")(() => 3, { PW });
const pill2 = (lvl) => new Function("alLevel", "window", "return (" + body.replace(/^function pwPill/, "function") + ")")(() => lvl, { PW });
const x = { text: "AKI", status: "Active" };
ok("pill shown in Full", /Watch out \/ Don't miss/.test(pill({}, x, 0)));
ok("pill hidden in Off and Safety", pill2(1)({}, x, 0) === "" && pill2(2)({}, x, 0) === "");
ok("acknowledged pill is dimmed", /pw-pill no-print ack/.test(pill({}, { text: "AKI", status: "Active", watchAck: 1 }, 0)));
ok("alSet closes popover when not Full", /function alSet\(n\)\{[^\n]*if\(n!==3&&typeof pwClose==='function'\)pwClose\(\)/.test(html));
ok("pwOpen re-checks Full; wiring + wrapping CSS", /function pwOpen[^\n]*if\(alLevel\(\)!==3\)return/.test(html) && /pwPill\(p,x,i\)/.test(html) && /#pwPop label span\{[^}]*overflow-wrap:anywhere/.test(html) && /js\/problem-watch\.js/.test(html));
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
