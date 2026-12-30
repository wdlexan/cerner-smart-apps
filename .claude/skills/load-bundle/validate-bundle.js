#!/usr/bin/env node
/* Checks a TKSync bundle with the app's own rules. Usage: node validate-bundle.js [file|folder] [--fix] [--out merged.json]
   Prints counts, positions and labels only, never patient content. Source files change only with --fix (Why formatting). */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.resolve(__dirname, "../../.."), KIT = path.join(ROOT, "hospitalist-toolkit");
const B = require(path.join(KIT, "js/bundle-loader.js"));
const PARTS = { patients: "patients", specialists: "specialists", "dx-plans": "dxPlans", "saved-notes": "savedNotes" };

/* the notebook's blank patient, read from the app so the types cannot drift */
function template() {
  const html = fs.readFileSync(path.join(KIT, "tools/round/index.html"), "utf8");
  const a = html.indexOf("function template(){"), z = html.indexOf("\nfunction ensure(", a);
  if (a < 0 || z < 0) throw new Error("template() was not found in tools/round/index.html");
  return vm.runInNewContext(html.slice(a, z) + "\ntemplate()", { uid: () => "new", todayStr: () => "2000-01-01" });
}
function locate(arg) {
  const dir = path.resolve("local-bundle");
  if (arg) return path.resolve(arg);
  const def = path.join(dir, "tksync-bundle.json");
  if (fs.existsSync(def) || !fs.existsSync(dir)) return def;
  const found = fs.readdirSync(dir).filter((f) => /\.bundle\.json$/.test(f) && !/sample/i.test(f)).map((f) => path.join(dir, f)).sort((x, y) => fs.statSync(y).mtimeMs - fs.statSync(x).mtimeMs);
  return found[0] || dir;
}
/* -> { bundle, sources: [{ file, data, key }] } : one file, plus patients/ specialists/ dx-plans/ saved-notes/ beside it (or inside the folder) */
function gather(target) {
  const isDir = fs.existsSync(target) && fs.statSync(target).isDirectory();
  const read = (file) => { try { return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch (e) { throw new Error(path.relative(process.cwd(), file) + " is not readable JSON"); } };
  const sources = [], dir = isDir ? target : path.dirname(target);
  let bundle = { schemaVersion: 1, exportedAt: new Date().toISOString() };
  if (!isDir && fs.existsSync(target)) { bundle = B.parse(fs.readFileSync(target, "utf8")); sources.push({ file: target, data: bundle }); }
  if (isDir || path.basename(target) === "tksync-bundle.json") Object.keys(PARTS).forEach((sub) => {
    const d = path.join(dir, sub), key = PARTS[sub];
    if (!fs.existsSync(d)) return;
    fs.readdirSync(d).filter((f) => f.endsWith(".json")).sort().forEach((f) => {
      const data = read(path.join(d, f));
      sources.push({ file: path.join(d, f), data, key });
      bundle[key] = [].concat(bundle[key] || [], data);
    });
  });
  if (!sources.length) throw new Error("No bundle found at " + path.relative(process.cwd(), target));
  return { bundle, sources };
}
function fix(src) {
  const plans = src.key ? (src.key === "dxPlans" ? [].concat(src.data) : []) : src.data.dxPlans;
  let n = 0;
  B.planItems(plans).forEach((x) => { const v = x.arr[x.i]; if (typeof v !== "string" || !B.whyProblem(v, x.title)) return; const to = B.fixWhy(v, x.title); if (to !== v) { x.arr[x.i] = to; n++; } });
  if (n) fs.writeFileSync(src.file, JSON.stringify(src.data, null, 2) + "\n");
  return n;
}
function run(argv) {
  const args = argv.slice(), doFix = args.includes("--fix"), at = args.indexOf("--out"), out = at >= 0 ? args.splice(at, 2)[1] : "";
  const target = locate(args.filter((a) => !a.startsWith("--"))[0]);
  let got = gather(target), fixed = 0;
  if (doFix) { got.sources.forEach((s) => { fixed += fix(s); }); got = gather(target); }
  const r = B.check(got.bundle, { template: template(), existing: undefined });
  const s = r.summary, groups = Object.keys(s.specialistGroups).map((k) => k + " " + s.specialistGroups[k]).join(", ");
  const lines = ["Bundle: " + path.relative(process.cwd(), target) + " (" + got.sources.length + " file(s))", "Counts: " + B.label(r.counts),
    "Active census: " + s.census, "Specialist groups: " + (groups || "none"), "Dx plan keys: " + (s.dxPlanKeys.join(", ") || "none"), "Saved notes: " + s.savedNotes,
    "Errors: " + r.errors.length, ...r.errors.map((e) => "  - " + e), "Warnings: " + r.warnings.length, ...r.warnings.map((w) => "  - " + w),
    "Why formatting: " + r.why.length, ...r.why.map((w) => "  - " + w.at + " " + w.problem + (w.fixable ? " (--fix can repair)" : ""))];
  if (doFix) lines.push("Fixed lines: " + fixed);
  if (out && !r.errors.length) { fs.writeFileSync(out, JSON.stringify(got.bundle, null, 2) + "\n"); lines.push("Wrote one loadable file: " + out); }
  return { code: r.errors.length ? 1 : 0, text: lines.join("\n") };
}
module.exports = { run, gather, template };
if (require.main === module) {
  try { const r = run(process.argv.slice(2)); console.log(r.text); process.exit(r.code); }
  catch (e) { console.error(e.message); process.exit(2); }
}
