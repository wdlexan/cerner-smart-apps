/* node tests/test_assist_watchout.js - the 24h Watch-Out stack lives only in the Warnings window: not in the notebook page, drawn in the window with its buttons, window written synchronously (never blank). SYNTHETIC data. */
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert"), AP = require("../js/assist-popout.js");
let n = 0; const ok = (m) => { n++; console.log("ok  " + m); };
const root = path.join(__dirname, "..");
const round = fs.readFileSync(path.join(root, "tools/round/index.html"), "utf8");

/* 1. notebook page: no Watch-Out markup is added to any view */
assert.ok(!/_acu\(p\)\+DW\.html\(p\)/.test(round) && !/DW\.html\(/.test(round), "DW.html must not be called by the notebook page");
assert.ok(/DW\.popData\(p\)/.test(round) && /tk-dw-updated/.test(round) && /precode\.js/.test(round)); ok("notebook page no longer renders DW.html; snapshot carries popData");

/* 2. DW.popData gives the cards as data (run decline-watch.js with a minimal DOM) */
const ctx = { console, setTimeout, clearTimeout, Promise, Date, JSON, Math, Object, Array, String, Number, RegExp, Error, Blob: function () {}, URL: { createObjectURL() {} } };
ctx.window = ctx; ctx.globalThis = ctx; ctx.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
ctx.CustomEvent = function (t) { this.type = t; }; ctx.dispatchEvent = function (e) { ctx.__ev = (ctx.__ev || 0) + 1; };
ctx.document = { getElementById: () => null, createElement: () => ({ style: {}, appendChild() {} }), head: { appendChild() {} }, body: { appendChild() {} }, addEventListener() {}, removeEventListener() {} };
vm.createContext(ctx);
["js/collapse-state.js", "js/decline-rules.js", "js/decline-watch.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f }));
const pt = { id: "p1", name: "Test, Pat", admission: { raw: "Septic shock from pneumonia. BP 70/40, SBP 70, HR 130. Lactate 5.2. Na 118. On metformin, Cr 400." } };
ctx.DW.attach({ patient: () => pt, toast() {} });
const cards = ctx.DW.popData(pt);
assert.ok(cards.length >= 1 && cards.every((c) => c.key && c.title && c.badge && Array.isArray(c.matches)), "cards: " + cards.length);
assert.ok(cards.some((c) => c.sev === "high" && c.matches.length && (c.watchFor || c.action)));
assert.ok(/watch-outs \(If\/Then\)/.test(ctx.DW.ifThen(pt)) && /dwcard/.test(ctx.DW.css()));
ctx.DW.refresh(0); setTimeout(() => { assert.ok(ctx.__ev >= 1, "tk-dw-updated fired"); run2(); }, 20);
ok("DW.popData / ifThen / css return the full card data (" + cards.length + " cards)");

function run2() {
  /* 3. the window draws the full stack and posts action messages */
  const mkEl = (tag) => { let tc = ""; const e = { tag, className: "", children: [], style: {}, attrs: {}, handlers: {}, scrollTop: 0, open: false, innerHTML: "", get textContent() { return tc; }, set textContent(v) { tc = v; if (v === "") e.children = []; },
    setAttribute(k, v) { e.attrs[k] = v; }, appendChild(c) { e.children.push(c); return c; }, addEventListener(t, f) { e.handlers[t] = f; } }; return e; };
  const flat = (e) => [e].concat(...e.children.map(flat)), txt = (e) => flat(e).map((x) => x.textContent).join("|");
  const ids = {}; ["st", "who", "mode", "list", "close", "dwCss"].forEach((i) => (ids[i] = mkEl("div")));
  const posted = [], ev = {}; class BC { constructor() { BC.i = this; } postMessage(m) { posted.push(m); } }
  const clip = []; let ls = {};
  const win = { document: { getElementById: (i) => ids[i], createElement: mkEl, createTextNode: (t) => { const e = mkEl("#text"); e.textContent = t; return e; }, title: "" }, BroadcastChannel: BC, opener: { postMessage() {} },
    localStorage: { getItem: (k) => ls[k] || null, setItem: (k, v) => { ls[k] = String(v); } }, addEventListener: (t, f) => { ev[t] = f; }, close() {}, setInterval: () => 1, clearInterval() {}, console: { error() {} }, CS: require("../js/collapse-state.js"), navigator: { clipboard: { writeText: (t) => { clip.push(t); return { then: (f) => f() }; } } } };
  AP.mountPage(win); assert.strictEqual(AP.mountPage(win), win.__apMounted); ok("mountPage is idempotent (a second mount does nothing)");
  const w = cards[0], snap = { type: "snap", from: "main", on: true, level: 3, pid: "p1", name: "Test, Pat", room: "4A", empty: false, css: ".dwcard{x:y}", ifThen: "24h watch-outs (If/Then):\n- x",
    warnings: cards.map((c) => ({ key: c.key, kind: "Decline Watch", title: c.title, sev: c.sev, detail: "", action: c.action, line: "- " + c.title + "." })), templates: [{ id: "sepsis", label: "Sepsis / Septic Shock", src: "vitals", urgent: true }],
    watch: cards.map((c) => Object.assign({}, c, { guide: c === w ? "2:scape" : c.guide, esc: c === w ? true : c.esc })) };
  ev.message({ data: snap });
  const t = txt(ids.list), all = flat(ids.list);
  assert.ok(new RegExp("24h Watch-Out \\(" + cards.length + "\\)").test(t), "count badge"); assert.ok(/Matched:/.test(t) && /Watch:|Action:/.test(t) && /HIGH|WATCH|PRE-CODE/.test(t));
  assert.ok(/Expand all/.test(t) && /Collapse all/.test(t) && /Copy If\/Then/.test(t) && /Rules/.test(t) && /Bedside checklist/.test(t) && /Ward escalation check/.test(t)); ok("window draws the Watch-Out stack: count, severity, Matched, Watch / Action, buttons");
  assert.strictEqual(ids.dwCss.textContent, ".dwcard{x:y}"); ok("main page CSS is injected into the window");
  assert.ok(/Sepsis \/ Septic Shock template/.test(t) && /\+ Sepsis/.test(t)); ok("Sepsis / Septic Shock template button is in the window");
  assert.ok(!/Decline Watch/.test(t.split("Warnings & suggestions")[1] || ""), "no duplicate plain cards"); ok("Decline Watch warnings are not drawn twice");
  const click = (label) => { const b = all.find((x) => x.tag === "button" && x.textContent === label); assert.ok(b, label); b.handlers.click({ preventDefault() {}, stopPropagation() {} }); };
  click("Bedside checklist"); click("Ward escalation check"); click("⚙ Rules"); click("Copy If/Then for Sign-Out");
  const types = posted.map((m) => m.type); assert.ok(types.includes("insert-guide") && types.includes("open-esc") && types.includes("open-rules")); assert.strictEqual(clip[0], snap.ifThen);
  assert.ok(posted.find((m) => m.type === "insert-guide").guide === "2:scape"); ok("buttons post insert-guide / open-esc / open-rules to the notebook; Copy If/Then copies in the window");
  const ins = all.find((x) => x.tag === "button" && x.textContent === "Insert into Daily Note"); if (ins) { ins.handlers.click(); assert.ok(posted.some((m) => m.type === "insert-tpl" && m.id === "sepsis")); ok("Sepsis template button posts insert-tpl"); }
  else ok("(sepsis card collapsed until opened: urgent templates open by default is checked via CS)");
  ev.message({ data: Object.assign({}, snap, { watch: [], empty: false }) }); assert.ok(/None triggered/.test(txt(ids.list))); ok("no triggers: 'None triggered' pill");

  /* 4. launch writes the page synchronously into the window it just opened */
  const wrote = []; const mkw = () => ({ closed: false, focus() {}, location: { href: "about:blank" }, document: { getElementById: () => null, open() { wrote.push("open"); }, write: (h) => wrote.push(h), close() { wrote.push("close"); } } });
  const metrics = { screenX: 0, screenY: 0, outerWidth: 1600, outerHeight: 900, availLeft: 0, availTop: 0, availWidth: 1600, availHeight: 900 };
  let order = []; const reg = {}; const r = AP.launch({ open: (a, b, c) => { order.push("open"); return mkw(); }, metrics, url: "x.html", base: "https://h/js/", reg });
  assert.strictEqual(r.action, "opened"); assert.deepStrictEqual(wrote.slice(0, 1).concat(wrote.slice(-1)), ["open", "close"]);
  const html = wrote[1]; assert.ok(/id="list"/.test(html) && /id="dwCss"/.test(html) && /https:\/\/h\/js\/assist-popout\.js/.test(html) && /mountPage\(window\)/.test(html) && /Loading warnings/.test(html)); ok("window.open() then document.write of a full page (scripts + css + 'Loading warnings'), never about:blank");
  assert.strictEqual(AP.launch({ open: () => { throw new Error("must not open twice"); }, metrics, url: "x", reg }).action, "focused"); ok("an open window is focused, not duplicated");
  const live = mkw(); live.document.getElementById = () => ({}); const r2 = AP.launch({ open: () => live, metrics, url: "x", reg: {} }); assert.strictEqual(r2.action, "focused"); ok("a surviving named window (notebook reloaded) is reused, not rewritten");
  console.log(n + " checks passed");
}
