const assert = require("assert");
const W = require("../js/work-notes.js");
const a = W.makeEntry("  Why no tele order set? ", "Question", "Open", new Date(2026, 11, 4, 9, 5));
assert.strictEqual(a.created, "2026-12-04 09:05"); assert.strictEqual(a.text, "Why no tele order set?");
assert.strictEqual(W.makeEntry("x", "bogus", "bogus").cat, "Improvement / QI");
const b = W.makeEntry("Idea\nline2", "Bug / Toolkit Idea", "Done", new Date(2026, 11, 5, 8, 0));
const list = [a, b];
assert.strictEqual(W.activeCount(list), 1);
assert.deepStrictEqual(W.filterList(list, "All", "").map(e => e.id), [b.id, a.id]); // newest first
assert.deepStrictEqual(W.filterList(list, "Open", "").map(e => e.id), [a.id]);
assert.deepStrictEqual(W.filterList(list, "Question", "").map(e => e.id), [a.id]);
assert.deepStrictEqual(W.filterList(list, "All", "LINE2").map(e => e.id), [b.id]);
const md = W.toMarkdown(list);
assert(md.includes("- [x] **2026-12-05 08:00** (Done) Idea\n  line2") && md.includes("## Question"));
const imp = W.normalizeImport({ entries: [{ id: a.id, text: "dup" }, { text: "new", cat: "Question" }, { text: " " }, null] }, list);
assert.strictEqual(imp.length, 1); assert.strictEqual(imp[0].text, "new");
assert.strictEqual(W.normalizeImport({ foo: 1 }, []), null);
console.log("work notes: ok");
