// Node test: patient handout data (data/patient_handouts.json) and search / copy logic (tools/handouts/rules.js).
const fs = require("fs"), path = require("path"), assert = require("assert");
const repo = path.join(__dirname, "..", "..");
const R = require("../tools/handouts/rules.js");
const list = JSON.parse(fs.readFileSync(path.join(repo, "data", "patient_handouts.json"), "utf8"));

assert(Array.isArray(list) && list.length, "flat array");
const ids = new Set();
for (const h of list) {
  for (const k of ["id", "title", "category", "source", "url"]) assert(typeof h[k] === "string" && h[k], `${h.id}: ${k}`);
  assert(!ids.has(h.id), "duplicate id " + h.id); ids.add(h.id);
  assert(Array.isArray(h.tags) && h.tags.every((t) => typeof t === "string"), h.id + ": tags");
  assert(h.last_verified === "" || /^\d{4}-\d{2}-\d{2}$/.test(h.last_verified), h.id + ": last_verified");
  assert(R.safeUrl(h.url), h.id + ": url");
  if (h.url.startsWith("handouts/")) assert(fs.existsSync(path.join(repo, decodeURIComponent(h.url))), h.id + ": missing file " + h.url);
}
const found = (q, c) => R.search(list, q, c).map((h) => h.id);
assert(found("jardiance").includes("bcrenal-sglt2i"), "brand search");
assert(found("sick day").includes("cfp-sick-day-sadmans"), "two words");
assert.deepStrictEqual(found("zzz"), []);
assert(found("", "Sick-Day / Discharge").every((id) => id === "cfp-sick-day-sadmans"), "category filter");
for (const bad of ["javascript:alert(1)", "handouts/../secret.pdf", "data:text/html,x", ""]) assert(!R.safeUrl(bad), "unsafe " + bad);
const text = R.copyText({ title: "T", summary_blurb: "- a", url: "handouts/x.pdf" }, "https://example.org/app/");
assert.strictEqual(text, "T\n- a\nFull handout: https://example.org/app/handouts/x.pdf");
console.log("ok: handouts,", list.length, "entries");
