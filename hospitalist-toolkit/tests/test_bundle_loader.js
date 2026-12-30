// Node test for js/bundle-loader.js, the load-bundle validator and local-bundle/sample.bundle.json. Run from hospitalist-toolkit/: node tests/test_bundle_loader.js
const assert = require("assert"), fs = require("fs"), path = require("path"), os = require("os");
const mem = () => { const m = {}; return { m, fail: null, getItem(k) { return k in m ? m[k] : null; }, setItem(k, v) { if (this.fail === k) throw new Error("quota"); m[k] = String(v); }, removeItem(k) { delete m[k]; } }; };
global.localStorage = mem();
const B = require("../js/bundle-loader.js"), CU = require("../js/dx-plan-custom.js"), WN = require("../js/work-notes.js");
const V = require("../../.claude/skills/load-bundle/validate-bundle.js");
const SAMPLE = path.join(__dirname, "../../local-bundle/sample.bundle.json"), sample = () => B.parse(fs.readFileSync(SAMPLE, "utf8"));
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
let id = 0; const template = () => Object.assign(V.template(), { id: "gen" + (++id) });
const opts = (state) => ({ storage: global.localStorage, state, template, now: new Date(2026, 11, 30, 9, 5) });
const snap = () => JSON.stringify(global.localStorage.m);

let r = B.check(sample(), { template: template() });
ok(!r.errors.length && !r.why.length && !r.warnings.length, "sample is clean: " + JSON.stringify(r));
ok(B.label(r.counts) === "3 pts · 3 spec · 2 Dx · 2 saved" && r.summary.census === 3 && r.summary.specialistGroups.Cardiology === 1, "summary");
ok(V.run([SAMPLE]).code === 0, "validator passes the sample");

/* round trip */
const first = B.load(sample(), opts({ patients: [] }));
const nb = JSON.parse(localStorage.getItem(B.NB_KEY));
ok(first.added === 3 && nb.patients.length === 3 && nb.patients[0].admission && nb.patients[0].notes.length === 1, "patients and their note");
ok(localStorage.getItem(B.SP_KEY).split("\n").length === 3 && /Sample Nephrologist \| Nephrology \| 250-555-0102 \| 250-555-0112/.test(localStorage.getItem(B.SP_KEY)), "specialist lines");
ok(CU.custom().length === 2 && !/why/i.test(JSON.stringify(CU.custom())) && CU.rationale("custom-sample-pneumonia", "CXR") === "Synthetic example only.", "plans, why kept apart");
ok(WN.normalizeImport(JSON.parse(localStorage.getItem(B.WN_KEY)), []).length === 1, "work note has the Work Notes shape");
const again = B.load(sample(), opts(first.state));
ok(again.added === 0 && again.updated === 3 && again.state.patients.length === 3 && again.state.patients[0].notes.length === 1 && CU.custom().length === 2 && localStorage.getItem(B.SP_KEY).split("\n").length === 3 && JSON.parse(localStorage.getItem(B.WN_KEY)).length === 1, "reload does not duplicate");

/* blanks never erase; local patients stay */
again.state.patients[0].basics.code = "Full code"; again.state.patients.push(Object.assign(template(), { name: "Local only" }));
const third = B.load({ schemaVersion: 1, patients: [{ id: "sample-pt-1", name: "Sample, Patient A", room: "T9", reason: "", basics: { code: "" } }] }, opts(again.state));
ok(third.state.patients.length === 4 && third.state.patients[0].room === "T9" && third.state.patients[0].basics.code === "Full code" && third.state.patients[0].reason, "merge keeps local values");

/* nothing is written for a bad bundle, or when storage fails part way */
const before = snap();
const bad = sample(); bad.patients[1].name = ""; bad.patients[2].labs = "x";
assert.throws(() => B.load(bad, opts(third.state)), /Nothing was loaded/); n++;
assert.throws(() => B.parse("{oops"), /not valid JSON/); n++;
ok(snap() === before, "untouched after a rejected bundle");
const changed = sample(); changed.specialists[0].cell = "250-555-0999"; changed.patients[0].room = "Z1";
localStorage.fail = CU.CKEY;
assert.throws(() => B.load(changed, opts(third.state)), /Nothing was loaded/); n++;
localStorage.fail = null;
const after = JSON.parse(snap()), was = JSON.parse(before);
delete after[B.NB_KEY + "-before-bundle"]; delete was[B.NB_KEY + "-before-bundle"];
assert.deepStrictEqual(after, was); n++;

/* Why formatting: reported without changing the file, repaired only with --fix */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bundle-")), file = path.join(dir, "x.bundle.json");
const messy = sample(); messy.dxPlans[0].sections[0].items = ["[ ] CBC | why: x", "Sample Pneumonia Plan: CXR || Why: y", "Sputum culture"];
fs.writeFileSync(file, JSON.stringify(messy));
const text = fs.readFileSync(file, "utf8"), rep = V.run([file]);
ok(/Why formatting: 3/.test(rep.text) && fs.readFileSync(file, "utf8") === text, "report only");
ok(!/Sample, Patient|TEST000/.test(rep.text), "no patient content in the report");
ok(/Fixed lines: 2/.test(V.run([file, "--fix"]).text), "fix");
assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, "utf8")).dxPlans[0].sections[0].items, ["CBC || Why: x", "CXR || Why: y", "Sputum culture"]); n++;

/* parts in subfolders */
fs.mkdirSync(path.join(dir, "p/specialists"), { recursive: true });
fs.writeFileSync(path.join(dir, "p/specialists/a.json"), JSON.stringify(sample().specialists));
ok(/0 pts · 3 spec/.test(V.run([path.join(dir, "p")]).text), "folder of parts");
fs.rmSync(dir, { recursive: true, force: true });
console.log("test_bundle_loader: " + n + " checks passed");
