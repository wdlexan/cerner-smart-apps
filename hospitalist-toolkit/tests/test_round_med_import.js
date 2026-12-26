/* Admission note -> Medications: nothing is listed until Home / Inpatient is chosen, and re-reading does not double-add. Run: node tests/test_round_med_import.js */
const s = require("fs").readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const M = new Function("const isHomeG=g=>/home|documented|prescri|outpatient/i.test(g||''),isInptG=g=>!!g&&!isHomeG(g);const medKeys=n=>new Set([String(n).toLowerCase().split(' ')[0]]);const medFillStart=()=>{};const mxGroupName=(p,side)=>side;" +
  cut("let maS=null;", "function medImportAsk") + ";return {medImportPending,medImportAdd};")();
let n = 0; const ok = (c, m) => { if (!c) { console.error("FAIL " + m); process.exit(1); } n++; };
const note = (g) => [["Ramipril", "10 mg"], ["Hydrochlorothiazide", "25 mg"], ["Amlodipine", "5 mg"], ["Atorvastatin", "40 mg"]].map(([name, dose]) => ({ name, dose, route: "PO", group: g }));
["Home", "Inpatient"].forEach((side) => {
  const p = { admission: { meds: [] } }, rows = M.medImportPending(p, note(""));
  ok(rows.length === 4 && !p.admission.meds.length, "waiting, nothing listed");
  M.medImportAdd(p, rows, { 0: side, 1: side, 2: side, 3: side });
  ok(p.admission.meds.length === 4 && p.admission.meds.every((m) => m.group === side && m.listType === side.toLowerCase() && m.source === "admission-note"), side);
  ok(!M.medImportPending(p, note("")).length, "second read adds nothing");
});
const p = { admission: { meds: [] } };
M.medImportAdd(p, M.medImportPending(p, note("Home")), { 0: "Inpatient", 1: "Home", 2: "Home", 3: "Home" });
ok(p.admission.meds[0].group === "Inpatient" && !M.medImportPending(p, note("Home")).length, "a flipped row is not offered again");
ok(M.medImportPending(p, note("Inpatient")).length === 3, "the same drugs under an Inpatient heading are still offered");
p.admission.meds[1].route = "oral"; ok(!M.medImportPending(p, note("Home")).length, "PO and oral are the same route");
const abx = s.slice(s.indexOf("const ABX="), s.indexOf("\n", s.indexOf("];", s.indexOf("const ABX="))));
eval(require("fs").readFileSync(__dirname + "/test_round_admission_demo.js", "utf8").split("\n").find((l) => l.startsWith("const pre = ")).replace(/^const pre/, "var pre"));
const P = new Function(pre + abx + "\n" + cut("const HEAD=", "/* ============ actions") + cut("const PHONE_RE=", "function addContactsFromBox") + cut("function parseDemo", "function summarizeAdmission") + ";return {parseNote};")();
const two = "Home Medications:\n- Ramipril 10 mg PO daily\n- Amlodipine 5 mg PO daily\n\nPlan:\n- admit\n\nInpatient Medications:\n- Ceftriaxone 1 g IV q24h";
ok(P.parseNote(two, { fullFallback: true }).meds.map((m) => m.name + ":" + m.group).join() === "Ramipril:Home,Amlodipine:Home,Ceftriaxone:Inpatient", "both headings reach the rows");
console.log("test_round_med_import: " + n + " checks passed");
