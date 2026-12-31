// node tests/test_dxplan_module_tab.js - Dx Plan "Toolkit Tab": mapping, menus kept equal to shell.js, safe buttons, non-PHI window address
const assert = require("assert"), fs = require("fs"), path = require("path");
const M = require("../js/dx-plan-module-tab.js");
const root = path.join(__dirname, "..");
const shell = fs.readFileSync(path.join(root, "shell.js"), "utf8");
const tools = new Set([...shell.matchAll(/\{ key: "(\w+)",\s*label:/g)].map((x) => x[1]));
const groups = [...shell.matchAll(/\{ name: "([^"]+)", keys: \[([^\]]*)\] \}/g)].map((x) => [x[1], x[2].match(/\w+/g)]);
for (const d of M.DOMAINS) assert.deepStrictEqual(d.keys, (groups.find((g) => g[0] === d.name) || [])[1], d.name + " matches shell.js");

for (const g of require("../data/guidelines.json")) {
  const m = M.map(g), d = M.DOMAINS.find((x) => x.slug === m.slug);
  assert(d && d.name === m.domain, g.id + " has a menu");
  if (m.tool) assert(tools.has(m.tool) && d.keys.includes(m.tool) && m.label !== m.tool, g.id + " -> " + m.tool);
  if (g.tab) assert.strictEqual(m.tool, g.tab, g.id + " keeps its own tab");
}
const lim = M.map({ id: "custom-x", name: "Autoimmune / Limbic Encephalitis" });
assert.strictEqual(lim.domain + "/" + lim.tool, "Neuro/ae");
assert.strictEqual(M.map({ id: "vte", name: "VTE" }).tool, "");
assert.strictEqual(M.map({ id: "custom-y", name: "Something unlisted" }).domain, "Admit & discharge");

const html = M.tabs({ id: "vte", name: "VTE" }, "<p>plan</p>");
assert((html.match(/<button/g) || []).length === (html.match(/<button type="button"/g) || []).length, "never a submit button");
assert(html.includes('data-tool=""') && html.includes("Open Heart &#38; lung menu"), "fallback link to the menu");

const t = M.map({ id: "autoimmune-encephalitis", tab: "ae" });
assert.strictEqual(M.url(t), "../../index.html?complete=1&source=dxplan&tab=neuro&tool=ae");
assert.strictEqual(M.name(t), "toolkitTabWin_ae");
for (const p of ["tools/dxplan/index.html", "tools/dxplan/dx-plan-popout.html"]) assert(fs.readFileSync(path.join(root, p), "utf8").includes("js/dx-plan-module-tab.js"), p);
console.log("ok: dx plan module tab");
