// js/return-pill.js helpers + wiring. Run: node tests/test_return_pill.js
const R = require("../js/return-pill.js"), fs = require("fs"), path = require("path"), assert = require("assert");
const o = "https://x.test";
assert.strictEqual(R.mode({ inFrame: true }), "shell");
assert.strictEqual(R.mode({ opener: { closed: false } }), "opener");
assert.strictEqual(R.mode({ opener: { closed: true }, referrer: o + "/hospitalist-toolkit/tools/round/index.html", origin: o, historyLength: 3 }), "back");
assert.strictEqual(R.mode({ referrer: o + "/hospitalist-toolkit/tools/round/index.html", origin: o, historyLength: 1 }), "direct");
assert.strictEqual(R.mode({ referrer: o + "/hospitalist-toolkit/tools/abx/index.html", origin: o }), "direct");
assert.strictEqual(R.LABEL.opener, "✕ Return to Notebook"); assert.strictEqual(R.LABEL.shell, "← Rounding Notebook");
const key = (k, x) => Object.assign({ key: k }, x);
assert(R.shortcut(key("b", { altKey: true })) && R.shortcut(key("Escape")) && !R.shortcut(key("b")) && !R.shortcut(key("Escape", { ctrlKey: true })));
["INPUT", "TEXTAREA", "SELECT"].forEach((t) => assert(R.inField({ tagName: t })));
assert(R.inField({ tagName: "DIV", isContentEditable: true }) && !R.inField({ tagName: "BUTTON" }) && !R.inField(null));
assert(R.pageIsNotebook("/hospitalist-toolkit/tools/round/index.html") && !R.pageIsNotebook("/hospitalist-toolkit/tools/abx/index.html"));
// wiring: every tool page except the notebook loads the script; deeplink injects it; shell handles the message; notebook restores
const root = path.join(__dirname, ".."), tools = fs.readdirSync(path.join(root, "tools")).filter((d) => fs.existsSync(path.join(root, "tools", d, "index.html")));
const missing = tools.filter((d) => d !== "round" && !/return-pill\.js/.test(fs.readFileSync(path.join(root, "tools", d, "index.html"), "utf8")));
assert.deepStrictEqual(missing, [], "tool pages without the pill");
assert(!/<script[^>]*return-pill/.test(fs.readFileSync(path.join(root, "tools/round/index.html"), "utf8")));
assert(/return-pill\.js/.test(fs.readFileSync(path.join(root, "js/deeplink.js"), "utf8")));
assert(/HT_GO_NOTEBOOK/.test(fs.readFileSync(path.join(root, "shell.js"), "utf8")) && /HT_NB_RESTORE/.test(fs.readFileSync(path.join(root, "tools/round/index.html"), "utf8")));
console.log("ok  return-pill (" + tools.length + " tool pages)");
