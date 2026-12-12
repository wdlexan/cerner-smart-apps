/* node tests/test_dx_sections.js - Diagnosis check: collapsible numbered sections, action counts, tighter spacing */
const fs = require("fs"), DX = require("../tools/dx/dx.js");
let fail = 0;
const ok = (n, c) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n); };
const it = (status, title) => ({ status, title: title || "x", summary: "s", evidence: [] });
ok("action count = items to review", DX.countActions([it("review"), it("review"), it("ok"), it("na")]) === 2);
ok("0 actions when only Not applicable", DX.countActions([it("na")]) === 0);
ok("labels: 0 actions / 1 action / 2 actions", DX.actionLabel(0) === "0 actions" && DX.actionLabel(1) === "1 action" && DX.actionLabel(2) === "2 actions");
const secs = [{ id: "improving", title: "1. Not improving", items: [it("na", "Not improving")] },
  { id: "bundles", title: "2. Can’t-miss checks", items: [it("review", "Review Possible septic shock"), it("review", "Review Persistent low blood pressure")] },
  { id: "fit", title: "3. Fit", items: [], detected: {} }, { id: "unexplained", title: "4", items: [] }, { id: "imaging", title: "5", items: [] }, { id: "review", title: "6", items: [] }];
const result = { ctx: { hospitalDay: 4, lookbackDays: 7, day0Source: "", chosenDx: [] }, sections: secs, counts: { review: 2 }, failed: [], pending: [], reasons: {} };
let html = DX.render(result, {});
const head = id => (html.match(new RegExp('<button[^>]*data-sec="' + id + '"[\\s\\S]*?</button>')) || [""])[0];
ok("1. Not improving shows (0 actions)", /1\. Not improving[\s\S]*\(0 actions\)/.test(head("improving")));
ok("2. Can’t-miss checks shows (2 actions)", /Can’t-miss checks[\s\S]*\(2 actions\)/.test(head("bundles")));
ok("every section has a toggle with a chevron", (html.match(/class="dx-tog"/g) || []).length === 6 && (html.match(/class="dx-chev"/g) || []).length === 6);
ok("expanded by default (aria-expanded true, body not hidden)", /aria-expanded="true"/.test(head("bundles")) && !/<div class="dx-secbody" hidden>/.test(html));
html = DX.render(result, { bundles: true });
ok("collapsed section: body hidden, chevron closed", /<section class="dx-section dx-collapsed" data-sec="bundles"/.test(html) && /aria-expanded="false"/.test(head("bundles")) && /▸/.test(head("bundles")));
ok("count stays visible when collapsed", /\(2 actions\)/.test(head("bundles")));
ok("only the collapsed section is hidden", (html.match(/<div class="dx-secbody" hidden>/g) || []).length === 1);
// mount(): click toggles, persists through setCollapsed, and getCollapsed restores it
const css = fs.readFileSync(__dirname + "/../tools/dx/dx.css", "utf8"), px = (re) => parseInt((css.match(re) || [0, 99])[1], 10);
ok("tighter spacing: item padding 5px, line-height 1.35, section gap 8px",
  /\.dx-item \{[^}]*padding: 5px 0/.test(css) && /font: 14px\/1\.35/.test(css) && /\.dx-section \{[^}]*margin-bottom: 8px/.test(css));
ok("tighter spacing: evidence / checklist gaps", /\.dx-evidence li \{ margin: 0;/.test(css) && /\.dx-checklist li \{[^}]*padding: 1px 0/.test(css));
const page = fs.readFileSync(__dirname + "/../tools/dx/index.html", "utf8");
ok("page persists collapsed state on the notebook patient", /p\.dxCollapsed = map/.test(page) && /getCollapsed, setCollapsed/.test(page));
process.exit(fail ? 1 : 0);
