/* node tests/test_round_problem_sync.js - Rounding notebook Problems tab: sync from daily notes, and the discharge "Course by problem" */
const fs = require("fs");
const html = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const line = (start) => html.slice(html.indexOf(start), html.indexOf("\n", html.indexOf(start)));
const grab = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
const src = line("const todayStr") + "\n" + line("function dnum(") + "\n" + line("function trunc(") + "\n" + line("function fmt(") + "\n"
  + grab("/* ---- Problems tab:", "/* ---- end Problems tab helpers ---- */");
const P = new Function("window", src + "; return {syncProblemsFromNotes, probCourseLines, notesProblems, probMatch, probResolvedText};")({});
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? " | " + JSON.stringify(x).slice(0, 400) : "")); };

ok("negated 'not resolved' is not resolved", !P.probResolvedText("Pneumonia: not resolved, continue ceftriaxone"));
ok("'unresolved' and 'not yet resolved' are not resolved", !P.probResolvedText("unresolved") && !P.probResolvedText("improving, not yet resolved"));
ok("'resolved' is resolved", P.probResolvedText("AKI: creatinine at baseline, resolved"));
ok("problem names match loosely", P.probMatch("Acute kidney injury", "kidney injury") && P.probMatch("CHF exacerbation", "CHF") && !P.probMatch("CHF", "COPD"));
const np = P.notesProblems("Hospital day 3\nS: better\nA/P:\n# CHF: improving, weight down 1 kg\n# AKI - resolved\n# Delirium\nhaloperidol 0.5 mg PRN\n- avoid benzos\nPending: echo\n# Gout: __");
ok("reads '# Problem: plan' lines, multi-line plans, '— resolved', blank placeholders", JSON.stringify(np.map((x) => [x.text, x.plan])) === JSON.stringify([["CHF", "improving, weight down 1 kg"], ["AKI", "resolved"], ["Delirium", "haloperidol 0.5 mg PRN; avoid benzos"], ["Gout", ""]]), np);

const pt = { notes: [
  { date: "2026-11-30", text: "A/P:\n# CHF: improving, weight down 1 kg\n# AKI: creatinine back to baseline, resolved\n# Delirium: new overnight, haloperidol 0.5 mg PRN" },
  { date: "2026-12-01", text: "A/P:\n# CHF: euvolemic, switch to oral furosemide\n# Pneumonia: not resolved, continue ceftriaxone\n# Gout: __" }],
  admission: { problems: [{ text: "CHF", status: "Active", plan: "IV furosemide, daily weights" }, { text: "Acute kidney injury", status: "Active", plan: "hold ramipril" },
    { text: "Pneumonia", status: "Active", plan: "ceftriaxone + azithromycin" }, { text: "Hypertension", status: "Active", plan: "continue amlodipine" }] } };
let r = P.syncProblemsFromNotes(pt); const by = (t) => pt.admission.problems.find((x) => x.text === t);
ok("first sync reports changes", r.changed && r.resolved === 1 && r.added === 1, r);
ok("admission plan is not replaced by a daily note", by("CHF").plan === "IV furosemide, daily weights" && by("CHF").admPlan === "IV furosemide, daily weights", by("CHF"));
ok("a problem first filled by a note follows that note", /haloperidol/.test(by("Delirium").plan));
ok("CHF course has one dated line per note", by("CHF").course.split("\n").length === 2 && /^Nov 30: improving/.test(by("CHF").course), by("CHF").course);
ok("AKI marked Resolved with the date", by("Acute kidney injury").status === "Resolved" && by("Acute kidney injury").resolvedOn === "2026-11-30");
ok("Pneumonia 'not resolved' stays Active", by("Pneumonia").status === "Active" && /continue ceftriaxone/.test(by("Pneumonia").course) && by("Pneumonia").plan === "ceftriaxone + azithromycin");
ok("new problem from the note appended as Active", by("Delirium") && by("Delirium").status === "Active" && by("Delirium").src === "daily");
ok("untouched problem unchanged; blank placeholder adds nothing", by("Hypertension").plan === "continue amlodipine" && !by("Gout"));
r = P.syncProblemsFromNotes(pt);
ok("second sync changes nothing", !r.changed && r.updated === 0 && r.added === 0, r);

by("CHF").plan = "MY OWN PLAN"; pt.notes.push({ date: "2026-12-02", text: "# CHF: stable on oral furosemide\n# Acute kidney injury: creatinine rising again 140, hold fluids" });
r = P.syncProblemsFromNotes(pt);
ok("hand-edited plan is kept, course still grows", by("CHF").plan === "MY OWN PLAN" && r.kept >= 1 && /Dec 2: stable/.test(by("CHF").course), by("CHF"));
ok("a later note on an auto-resolved problem reopens it", by("Acute kidney injury").status === "Active" && r.reopened === 1, by("Acute kidney injury"));
by("Delirium").status = "Resolved"; by("Delirium").autoResolved = false; pt.notes.push({ date: "2026-12-03", text: "# Delirium: still confused" });
P.syncProblemsFromNotes(pt);
ok("a problem the user resolved by hand stays resolved", by("Delirium").status === "Resolved");

pt.admission.problems.push({ text: "Anemia", status: "Resolved", resolvedOn: "2026-12-01", plan: "iron started", course: "Nov 30: Hb 98, iron started" });
const dl = P.probCourseLines(pt).join("\n");
ok("discharge course splits active vs resolved", dl.indexOf("Active problems at discharge:") >= 0 && dl.indexOf("Resolved during admission:") > dl.indexOf("Active problems at discharge:"), dl);
ok("discharge course carries each problem's dated course lines", /- CHF \[active\][\s\S]*Nov 30: improving[\s\S]*Dec 2: stable/.test(dl) && /- Anemia \[resolved Dec 1\][\s\S]*Hb 98/.test(dl), dl);
ok("discharge lists admission plan", /On admission: IV furosemide/.test(dl));
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
