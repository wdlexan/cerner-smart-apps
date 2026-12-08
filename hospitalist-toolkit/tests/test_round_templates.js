/* node tests/test_round_templates.js - Rounding notebook diagnosis templates: data, whole-word matching, where the text is inserted */
const fs = require("fs");
const { DIAGNOSIS_TEMPLATES: T, templateMentioned } = require("../js/diagnosis-templates.js");
const html = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const line = (start) => html.slice(html.indexOf(start), html.indexOf("\n", html.indexOf(start)));
const grab = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
const src = line("function trunc(") + "\n" + line("function dnum(") + "\n" + line("function fmt(") + "\n"
  + grab("/* ---- Problems tab:", "/* ---- end Problems tab helpers ---- */")
  + grab("const tplAll=", "async function tplInsert(");
const W = { DIAGNOSIS_TEMPLATES: T, templateMentioned };
const P = new Function("window", "const pmhxList = (p) => p.pmhxList || [];\n" + src + "; return {tplMatches, tplPlace, tplHeadingEnd, tplLabel, notesProblems};")(W);
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? " | " + JSON.stringify(x).slice(0, 300) : "")); };
const pt = (o) => Object.assign({ reason: "", admission: { problems: [], oneLiner: "", summary: "", raw: "" }, notes: [] }, o);
const ids = (p) => P.tplMatches(p).map((m) => m.t.id);

ok("16 templates with id/title/keywords/category/body", T.length === 16 && T.every((t) => t.id && t.title && t.category && t.keywords.length && (t.planOnly || /\[__\]/.test(t.body)) && t.body.split("\n").every((l) => l.startsWith("- "))));
ok("ids are unique", new Set(T.map((t) => t.id)).size === 16);
ok("problem list CHF matches the CHF template", ids(pt({ admission: { problems: [{ text: "CHF exacerbation", status: "Active", plan: "" }], oneLiner: "", summary: "", raw: "" } })).join() === "chf");
ok("whole words only: 'capacity', 'mcap', 'pelvic' do not trigger cap / pe", ids(pt({ reason: "capacity intact, MCAP, upcap" })).length === 0);
ok("short acronym 'cap' as a whole word does match", ids(pt({ reason: "CAP, on ceftriaxone" })).join() === "cap");
ok("admission note text matches (heart failure)", ids(pt({ admission: { problems: [], oneLiner: "", summary: "", raw: "84M with acute on chronic heart failure and AKI" } })).sort().join() === "aki,chf");
ok("daily note text matches (melena)", ids(pt({ notes: [{ date: "2026-12-01", text: "Overnight melena x2, Hb 82" }] })).join() === "gib");
ok("problem-list matches sort before note-only matches", P.tplMatches(pt({ admission: { problems: [{ text: "Cellulitis left leg", status: "Active" }], oneLiner: "", summary: "", raw: "on admission also had delirium" } })).map((m) => m.t.id + ":" + m.src).join() === "cellulitis:problem list,delirium:notes");
ok("resolved problems do not count as problem-list matches", P.tplMatches(pt({ admission: { problems: [{ text: "DKA", status: "Resolved" }], oneLiner: "", summary: "", raw: "" } })).length === 0);
ok("multi-word and hyphenated keywords", ids(pt({ reason: "community-acquired pneumonia" })).join() === "cap" && ids(pt({ reason: "skin and soft tissue infection" })).join() === "cellulitis");
ok("each template matches its own keywords", T.every((t) => t.keywords.every((k) => P.tplMatches(pt({ reason: "history: " + k + "." })).some((m) => m.t.id === t.id))));

const chf = T.find((t) => t.id === "chf");
let r = P.tplPlace("S: ok\nA/P:\n# CHF: diuresing\n- wt down 1 kg\n\n# AKI: improving", chf, false, 0, 0);
ok("goes under the matching '# ...' heading and its plan lines", r.pos === "S: ok\nA/P:\n# CHF: diuresing\n- wt down 1 kg".length && r.ins.startsWith("\n- Type / trigger") && r.ins.endsWith("\n") === false, r);
r = P.tplPlace("S: ok\nO: stable", chf, false, 0, 0);
ok("no cursor and no heading: appended at the end with its own '# CHF:' heading", r.pos === 15 && r.ins.startsWith("\n# CHF:\n- Type / trigger"), r);
r = P.tplPlace("abc\ndef", chf, true, 3, 3);
ok("cursor at end of a line: body only, on a new line, with the following text kept on its own line", r.pos === 3 && r.ins.startsWith("\n- Type") && r.ins.endsWith("\n") === false || r.ins.endsWith("\n"), r);
r = P.tplPlace("", chf, true, 0, 0);
ok("empty editor: body only, no leading or trailing blank lines", r.ins === chf.body, r);
const v = "line one\nline two"; r = P.tplPlace(v, chf, true, 4, 4); const out = v.slice(0, r.pos) + r.ins + v.slice(r.end);
ok("mid-line cursor: bullets start and end on their own lines", out.startsWith("line\n- Type / trigger") && out.endsWith("\n one\nline two"), out.slice(0, 30) + " ... " + out.slice(-20));

// unfilled [__] blanks must not leak into the Problems sync
const np = P.notesProblems("A/P:\n# CHF:\n" + chf.body + "\n- Volume: wt 82 kg, euvolemic\n# AKI: improving");
ok("unfilled template lines are ignored by Problems sync, filled ones are kept", np[0].text === "CHF" && np[0].plan === "Volume: wt 82 kg, euvolemic" && np[1].plan === "improving", np);
ok("PMHx tab items feed the template matcher", ids({ admission: { problems: [], oneLiner: "", summary: "", raw: "" }, pmhxList: ["HFrEF", "T2DM"], notes: [] }).includes("chf") || P.tplMatches({ admission: { problems: [], oneLiner: "", summary: "", raw: "" }, pmhxList: ["Congestive heart failure"], notes: [] }).length > 0);

// ---- Peritoneal carcinomatosis template: triggers, negation, suggested tests, insertion ----
const pc = T.find((t) => t.id === "peritoneal_carcinomatosis");
ok("peritoneal_carcinomatosis: label, category, four keywords", pc && pc.label === "Peritoneal Carcinomatosis" && pc.category === "Oncology / Palliative" && pc.keywords.join("|") === "peritoneal carcinomatosis|peritoneal metastases|omental caking|malignant ascites");
const note = (raw) => pt({ admission: { problems: [], oneLiner: "", summary: "", raw } });
ok("pasted admission note with 'peritoneal carcinomatosis' surfaces the template (HPI / PMHx / Investigations / A&P)",
  ["HPI: 62F with known peritoneal carcinomatosis", "Investigations: CT shows omental caking", "A&P: malignant ascites, for paracentesis", "PMHx: ovarian cancer with peritoneal metastases"].every((x) => ids(note(x)).includes("peritoneal_carcinomatosis")));
ok("also found in PMHx list and problem list", ids(pt({ pmhxList: ["Peritoneal carcinomatosis"] })).includes("peritoneal_carcinomatosis") && ids(pt({ admission: { problems: [{ text: "Malignant ascites", status: "Active", plan: "" }], oneLiner: "", summary: "", raw: "" } })).includes("peritoneal_carcinomatosis"));
ok("negated mentions do not trigger: 'rule out ...', 'no ...', 'r/o', 'without', 'no evidence of'",
  ["Plan: rule out peritoneal carcinomatosis", "No peritoneal carcinomatosis on CT", "r/o omental caking", "without malignant ascites", "no evidence of peritoneal metastases"].every((x) => !ids(note(x)).includes("peritoneal_carcinomatosis")));
ok("a negation in another clause does not hide a real mention", ids(note("Denies pain, has omental caking.")).includes("peritoneal_carcinomatosis") && ids(note("No fever. CT: peritoneal carcinomatosis.")).includes("peritoneal_carcinomatosis"));
ok("'peritoneal' / 'carcinoma' / 'ascites' alone do not trigger", !ids(note("peritoneal dialysis, ascites from cirrhosis, basal cell carcinoma")).includes("peritoneal_carcinomatosis"));
ok("plan text: 8 clean bullets, no 'Treat:' and no parentheses", pc.body.split("\n").length === 8 && !/Treat:|[()]/.test(pc.body) && pc.body.split("\n")[0] === "- Perform diagnostic and therapeutic paracentesis; infuse IV albumin 6-8 g per liter removed if greater than 5 L drained");
r = P.tplPlace("S: eating poorly\nO: abdomen distended", pc, false, 0, 0);
ok("inserted under its own '# Peritoneal Carcinomatosis:' heading as plain bullets", r.ins.startsWith("\n# Peritoneal Carcinomatosis:\n") && r.ins.endsWith(pc.body) && !/\[__\]/.test(r.ins), r);
const TSm = require("../js/test-suggest.js");
const sug = TSm.suggest({ text: "HPI: 62F ovarian ca. Investigations: CT showed peritoneal carcinomatosis and large ascites.", labs: [] }).filter((i) => i.group === "Peritoneal Carcinomatosis");
ok("workup: the 5 suggested tests appear (paracentesis, SAAG, CT A/P, bloodwork, tumor markers)", sug.map((i) => i.key).join() === "pcParacentesis,pcSaag,pcCtAbdPelvis,pcBloodwork,pcTumourMarkers" && /^CT Abdomen\/Pelvis with contrast to evaluate disease burden and rule out malignant bowel obstruction$/.test(sug[2].name), sug.map((i) => i.key));
ok("workup: nothing suggested for a negated mention", TSm.suggest({ text: "rule out peritoneal carcinomatosis", labs: [] }).every((i) => i.group !== "Peritoneal Carcinomatosis"));
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
