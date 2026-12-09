/* node tests/test_round_list_print.js - Patient List: acuity shown as one letter (full label in the tooltip) + print-only IV / Foley / To-Do / Tests row per patient.
   Runs the notebook's own listView() in a stub DOM (no browser). SYNTHETIC patients only. */
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "tools/round/index.html"), "utf8");
const scripts = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const srcs = [...html.matchAll(/<script[^>]*src="\.\.\/\.\.\/(js\/[^"?]+)/g)].map(m => m[1]);
const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => "" : (k === "length" ? 0 : (k === "then" ? undefined : stub())), apply: () => stub(), set: () => true, construct: () => stub() });
const ctx = { console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, document: stub(), navigator: stub(), location: { href: "", search: "", hash: "", pathname: "" }, history: stub(),
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, fetch: () => Promise.reject(new Error("x")), addEventListener() {},
  Promise, JSON, Math, Date, RegExp, Array, Object, String, Number, Set, Map, Error, URL, parseFloat, parseInt, isNaN, encodeURIComponent, decodeURIComponent, Intl, Symbol, Blob: function () {}, FileReader: function () {}, Image: function () {}, XMLHttpRequest: function () {}, requestAnimationFrame: () => 0, confirm: () => true, alert() {}, prompt: () => "" };
ctx.window = ctx; ctx.self = ctx; ctx.parent = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
srcs.forEach(f => { try { vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f }); } catch (e) {} });
vm.runInContext(scripts.join("\n;\n") + "\n;globalThis.__x={listView,acuBadge,get S(){return S},template};", ctx, { filename: "round" });
const X = ctx.__x;
let fail = 0;
const eq = (n, g, w) => { const o = JSON.stringify(g) === JSON.stringify(w); if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + (o ? "" : ", want " + JSON.stringify(w))); };
const mk = (o) => Object.assign(X.template(), { status: "active" }, o);

/* 1. acuity = first letter, full label in title, colour class kept */
const badge = (s) => X.acuBadge(mk({ acuity: { s, manual: true } }));
[["Stable", "S"], ["Watcher", "W"], ["Unstable", "U"], ["D/C Ready", "D"]].forEach(([s, l]) => {
  const h = badge(s); const txt = (/>([^<]*)<\/button>/.exec(h) || [])[1], title = (/title="([^"]*)"/.exec(h) || [])[1] || "";
  eq("acuity " + s, [txt, title.startsWith(s + " —"), new RegExp('class="acu ' + (s === "D/C Ready" ? "DC" : s) + '(?: |")').test(h)], [l, true, true]);
});
eq("auto-suggested keeps the 'auto' style and says so in the tooltip", (() => { const h = X.acuBadge(mk({})); return [/class="acu \w+ auto"/.test(h), /auto-suggested/.test(h), />\s*[A-Z]\s*<\/button>/.test(h)]; })(), [true, true, true]);

/* 2. list html: one <tbody> per patient, print-only row with IV / Foley / To-Do / Tests */
const full = mk({ name: "TEST, ARTHUR", room: "8N-12", age: "82", sex: "M",
  basics: { lines: [{ type: "PIV L forearm", inserted: "2026-12-01" }, { type: "Foley", inserted: "2026-11-29" }] },
  tasks: [{ text: "Repeat K at 1800", cat: "Labs", done: false, due: "2026-12-02" }, { text: "Call daughter", cat: "Other", done: false }, { text: "Already done", done: true }],
  pending: [{ test: "CT head", status: "Pending", expected: "2026-12-01" }, { test: "Troponin", status: "Resulted – needs review", expected: "2026-12-02", result: "12 ng/L" }, { test: "Old lab", status: "Reviewed" }] });
const empty = mk({ name: "EMPTY, PT", room: "8N-13" });
const render = (hide) => { X.S.patients = [full, empty]; X.S.listHide = hide || ""; return X.listView(); };
const strip = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
let h = render("");
const plp = h.match(/<tr class="plprint">[\s\S]*?<\/tr>/g) || [];
eq("one <tbody> and one print row per patient", [(h.match(/<tbody>/g) || []).length, plp.length], [2, 2]);
eq("print row labels", ["IV / O2:", "Foley:", "To-Do:", "Tests:"].every(l => plp[0].includes("<b>" + l + "</b>")), true);
const t0 = strip(plp[0]);
eq("IV and Foley text", [/IV \/ O2: PIV L forearm d\d+/.test(t0), /Foley: Foley d\d+/.test(t0)], [true, true]);
eq("open to-dos only (done one left out)", [t0.includes("Repeat K at 1800"), t0.includes("Call daughter"), t0.includes("Already done")], [true, true, false]);
eq("unreviewed tests only, result-back flagged", [t0.includes("CT head"), t0.includes("Troponin") && t0.includes("RESULT BACK") && t0.includes("12 ng/L"), t0.includes("Old lab")], [true, true, false]);
eq("empty patient shows a dash for each", strip(plp[1]), "IV / O2: — Foley: — To-Do: — Tests: —");
eq("the 4 wide columns are hidden in print (header and cells)", [(h.match(/<th class="pcol(?: liv-h)?">/g) || []).length, (h.match(/class="(?:liv|ltodo)? ?pcol"|<td class="pcol">/g) || []).length >= 4 * 2 - 2], [4, true]);
const hide = render("tr");   // "Hide both" on screen must not remove them from the printout
eq("print row still has To-Do and Tests when hidden on screen", [(hide.match(/<tr class="plprint">/g) || []).length, strip((hide.match(/<tr class="plprint">[\s\S]*?<\/tr>/) || [""])[0]).includes("Repeat K at 1800"), /<th class="pcol">To do/.test(hide)], [2, true, false]);
// colspan = number of columns that print (not no-print, not pcol)
const head = /<thead>([\s\S]*?)<\/thead>/.exec(h)[1], ths = head.match(/<th[^>]*>/g) || [];
eq("print row colspan = printed columns", +/colspan="(\d+)"/.exec(plp[0])[1], ths.filter(t => !/no-print|pcol/.test(t)).length);
eq("print legend for the letters", /Acuity:<\/b> S = Stable · W = Watcher · U = Unstable · D = D\/C Ready/.test(h), true);

/* 3. css / wiring */
eq("print css: landscape, hide pcol, show print row, no clipping, keep patient together", [/@page\{size:landscape/.test(html), /\.pcol\{display:none!important\}/.test(html), /\.plprint\{display:table-row!important\}/.test(html), /table\.plist \.cc,table\.plist\.compact \.cc\{max-height:none!important;overflow:visible!important\}/.test(html), /table\.plist tbody\{break-inside:avoid/.test(html)], [true, true, true, true, true]);
eq("striping per patient group; compactList skips the print row", [/table\.plist\.plgrp tbody:nth-of-type\(even\) td/.test(html), /tbody tr:not\(\.plprint\) td/.test(html)], [true, true]);
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
