const SOAP = require("../js/soap-scaffold.js");
let bad = 0;
const ok = (n, c, x) => { if (c) console.log("ok " + n); else { bad++; console.log("FAIL " + n + (x !== undefined ? " " + JSON.stringify(x) : "")); } };
const note = "Hospital day 2\n# CHF: diuresing\n  S: better\n  P: furosemide\n# AKI (Cr 180):\n  O: Cr 180\n# Social: lives alone\n# COPD: stable\n- puffers\n\nFamily meeting tomorrow.\nPending: echo";
const r = SOAP.reorder(note, ["COPD", "AKI", "CHF"]);
ok("blocks follow the list, unmatched block stays", r === "Hospital day 2\n# COPD: stable\n- puffers\n# AKI (Cr 180):\n  O: Cr 180\n# Social: lives alone\n# CHF: diuresing\n  S: better\n  P: furosemide\n\nFamily meeting tomorrow.\nPending: echo", r);
ok("already in order is unchanged", SOAP.reorder(note, ["CHF", "AKI", "COPD"]) === note);
ok("no headings is unchanged", SOAP.reorder("free text\n", ["CHF"]) === "free text\n");
ok("fuzzy match callback", SOAP.reorder("# AKI: a\n# Sepsis: b", ["Sepsis", "Acute kidney injury"], (h, t) => h === "aki" && /kidney/.test(t)) === "# Sepsis: b\n# AKI: a");
// the page's own probMove + daily-note sync, run against stubs
const html = require("fs").readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const cut = (a, b) => html.slice(html.indexOf(a), html.indexOf(b, html.indexOf(a)));
const P = { admission: { problems: [{ text: "CHF", status: "Active", plan: "", fold: true }, { text: "Old", status: "Resolved" }, { text: "AKI", status: "Active", plan: "", linkedMedIds: ["m1"] }] },
  noteDraft: { text: "# CHF: a\n# AKI: b" }, notes: [{ date: "2026-01-01", text: "# CHF: diuresing\n# AKI: fluids\n# Sepsis: antibiotics" }] };
let saved = 0;
const env = { SOAP, curP: () => P, save: () => saved++, pmClose() {}, pwClose() {}, renderMain() {}, opsEditIx: -1, window: { SOAP }, document: { querySelector: () => null }, trunc: (t) => t, fmt: (d) => d, tplStaticLine: () => false };
const code = cut("const cleanProbPlan=", "const probSyncText") + cut("function probNeighbour", "function probMinToggle");
const api = new Function(...Object.keys(env), code + ";return {probMove,probNeighbour,syncProblemsFromNotes};")(...Object.values(env));
const order = () => P.admission.problems.map((x) => x.text).join();
ok("ends of a section cannot move", api.probNeighbour(P.admission.problems, 0, -1) < 0 && api.probNeighbour(P.admission.problems, 2, 1) < 0);
api.probMove(2, -1);
ok("moves past the resolved one, with its state", order() === "AKI,Old,CHF" && P.admission.problems[0].linkedMedIds[0] === "m1" && P.admission.problems[2].fold && saved === 1, order());
ok("today's draft follows", P.noteDraft.text === "# AKI: b\n# CHF: a", P.noteDraft.text);
api.syncProblemsFromNotes(P);
ok("sync keeps the order, new ones go last", order() === "AKI,Old,CHF,Sepsis", order());
process.exit(bad ? 1 : 0);
