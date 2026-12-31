// node tests/test_dx_ref_links.js
const assert = require("assert");
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
const L = require("../js/dx-ref-links.js");

const one = "onenote:https://d.docs.live.net/abc/Documents/Drugs/amantadine.one#Page%20One&section-id={1}&page-id={2}&end";
assert.strictEqual(L.cleanUrl(one), one);
assert.strictEqual(L.cleanUrl("  https://example.org/a  "), "https://example.org/a");
assert.strictEqual(L.cleanUrl("http://example.org"), "http://example.org/");
assert.strictEqual(L.cleanUrl("https://onedrive.live.com/x\n" + one), one);   // OneNote's two copied lines
for (const bad of ["javascript:alert(1)", "data:text/html,hi", "file:///C:/amantadine.one", "amantadine.one", "https://", "onenote:", ""])
  assert.strictEqual(L.cleanUrl(bad), "", bad);

assert.strictEqual(L.add("chf", "Amantadine notes (OneNote)", one), "");
assert.strictEqual(L.add("cap", "", "https://www.example.org/page"), "");
assert.match(L.add("chf", "x", "javascript:alert(1)"), /starts with/);
assert.deepStrictEqual(L.list("chf").map((x) => x.label), ["Amantadine notes (OneNote)"]);
assert.deepStrictEqual(L.list("cap").map((x) => x.label), ["example.org"]);
assert.ok(L.remove("chf", L.list("chf")[0].id));
assert.deepStrictEqual(L.list("chf"), []);
assert.strictEqual(L.list("cap").length, 1);

// a hand-edited store cannot put a script link on the page
mem[L.KEY] = JSON.stringify({ chf: [{ id: "a", label: "x", url: "javascript:alert(1)" }] });
assert.deepStrictEqual(L.list("chf"), []);
console.log("dx ref links: all tests passed");
