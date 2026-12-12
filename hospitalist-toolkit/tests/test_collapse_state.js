/* node tests/test_collapse_state.js - collapsible warnings: red open / rest collapsed, per-patient state, new red item opens itself, Expand / Collapse all */
const assert = require("assert"), CS = require("../js/collapse-state.js"), AP = require("../js/assist-popout.js"), fs = require("fs");
let n = 0; const ok = (m) => { n++; console.log("ok  " + m); };
const items = (red) => [{ key: "a", sec: "S", red: true }, { key: "b", sec: "S", red: false }, { key: "t", sec: "T", red: false }].concat(red ? [{ key: "c", sec: "T", red: true }] : []);
{
  const st = CS.create(); CS.sync(st, "p1", items());
  assert.deepStrictEqual([CS.isOpen(st, "a"), CS.isOpen(st, "b"), CS.isOpen(st, "t"), CS.isOpen(st, "S"), CS.isOpen(st, "T")], [true, false, false, true, false]);
  ok("red card + its section open; amber / info / template cards and red-free sections collapsed");
  CS.toggle(st, "b"); CS.toggle(st, "a"); CS.sync(st, "p1", items());
  assert.deepStrictEqual([CS.isOpen(st, "a"), CS.isOpen(st, "b")], [false, true]); ok("manual toggles kept on the same patient");
  CS.sync(st, "p1", items(true)); assert.ok(CS.isOpen(st, "c") && CS.isOpen(st, "T") && !CS.isOpen(st, "t") && CS.isOpen(st, "b")); ok("a new red item opens itself and its section, other state untouched");
  CS.sync(st, "p2", items()); assert.deepStrictEqual([CS.isOpen(st, "a"), CS.isOpen(st, "b")], [true, false]); ok("switching patient resets to the defaults");
  CS.setAll(st, ["a", "b", "t", "S", "T"], true); assert.ok(["a", "b", "t", "S", "T"].every((k) => CS.isOpen(st, k)));
  CS.setAll(st, ["a", "b", "t", "S", "T"], false); assert.ok(["a", "b", "t", "S", "T"].every((k) => !CS.isOpen(st, k))); ok("Expand all / Collapse all");
  assert.ok(CS.isRed("critical") && CS.isRed("danger") && CS.isRed("high") && CS.isRed({ level: "high" }) && !CS.isRed("watch") && !CS.isRed("info") && CS.chev(true) === "▼" && CS.chev(false) === "▶"); ok("severity test + chevrons");
}
{ /* pop-out page: first render all collapsed except red; counts stay on headers */
  const mkEl = (tag) => { let tc = ""; const e = { tag, className: "", children: [], get textContent() { return tc; }, set textContent(v) { tc = v; if (v === "") e.children = []; }, attrs: {}, handlers: {}, scrollTop: 0, setAttribute(k, v) { e.attrs[k] = v; }, appendChild(c) { e.children.push(c); return c; }, addEventListener(t, f) { e.handlers[t] = f; } }; return e; };
  const ids = {}; ["st", "who", "mode", "list", "close"].forEach((i) => (ids[i] = mkEl("div")));
  const posted = []; class BC { constructor() { this.onmessage = null; BC.i = this; } postMessage(m) { posted.push(m); } }
  const win = { document: { getElementById: (i) => ids[i], createElement: mkEl }, BroadcastChannel: BC, addEventListener() {}, close() {} };
  AP.mountPage(win);
  const snap = { type: "snap", from: "main", on: true, level: 3, pid: "p1", name: "T", room: "1", empty: false,
    warnings: [{ key: "dw:x", kind: "Decline Watch", title: "Hypotension", sev: "high", detail: "d", action: "a", line: "- l" }, { key: "pl:y", kind: "Pearl", title: "Pearl", sev: "watch", detail: "d", action: "a", line: "- l" }], templates: [{ id: "chf", label: "CHF", src: "notes" }] };
  BC.i.onmessage({ data: snap });
  const flat = (e) => [e].concat(...e.children.map(flat)), all = flat(ids.list);
  const text = (e) => flat(e).map((x) => x.textContent).join("|");
  const hds = all.filter((e) => e.className.indexOf("hd ") === 0);
  const byTitle = (t) => hds.find((h) => text(h).indexOf(t) >= 0);
  assert.strictEqual(byTitle("Hypotension").attrs["aria-expanded"], "true"); assert.strictEqual(byTitle("Pearl").attrs["aria-expanded"], "false"); assert.strictEqual(byTitle("Diagnosis templates").attrs["aria-expanded"], "false"); assert.ok(!byTitle("CHF template"), "collapsed template section hides its cards");
  assert.ok(/▶/.test(text(byTitle("Pearl"))) && /▼/.test(text(byTitle("Hypotension"))) && /\(2\)/.test(text(byTitle("Warnings"))) && /\(1\)/.test(text(byTitle("Diagnosis templates")))); ok("pop-out first render: red open, rest collapsed, chevrons and counts visible");
  assert.ok(!all.some((e) => e.textContent === "Insert into Daily Note")); ok("collapsed template section hides its cards and buttons");
  const bulk = all.find((e) => e.className === "bulk"); bulk.children[0].handlers.click();
  const all2 = flat(ids.list); assert.ok(all2.some((e) => e.textContent === "Insert into Daily Note") && all2.filter((e) => e.attrs["aria-expanded"] === "false").length === 0); ok("Expand all opens every section and card");
  flat(ids.list).find((e) => e.className === "bulk").children[1].handlers.click();
  assert.ok(flat(ids.list).filter((e) => e.className.indexOf("hd ") === 0 && e.attrs["aria-expanded"] === "true").length === 0); ok("Collapse all closes every section and card");
}
{ const dw = fs.readFileSync(__dirname + "/../js/decline-watch.js", "utf8"); assert.ok(/<details class="dwcard/.test(dw) && /DW\.setOpen/.test(dw) && /expandAll/.test(dw)); ok("Decline Watch cards are collapsible details with Expand / Collapse all"); }
console.log(n + " checks passed");
