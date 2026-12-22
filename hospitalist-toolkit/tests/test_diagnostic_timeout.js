// Diagnostic Time-Out logic (js/diagnostic-timeout.js). Run from hospitalist-toolkit/: node tests/test_diagnostic_timeout.js
const assert = require("assert"), D = require("../js/diagnostic-timeout.js");
const today = "2026-12-04", mk = (admit, dto) => ({ admitDate: admit, dto });
// LOS trigger: day 3+ (>= 3 days since admit) and not discharge-ready
assert.strictEqual(D.status(mk("2026-12-02"), { today }).show, false, "2 d");
assert.ok(D.status(mk("2026-12-01"), { today }).show); assert.ok(/Day 4/.test(D.status(mk("2026-12-01"), { today }).why));
assert.strictEqual(D.status(mk("2026-12-01"), { today, dcReady: true }).show, false, "discharge-ready clears LOS");
assert.strictEqual(D.status({}, { today }).show, false, "no admit date");
// decline watch trigger even on day 0
let s = D.status(mk(today), { today, declineTitles: ["Rising O2"], dcReady: true }); assert.ok(s.show && /Decline watch: Rising O2/.test(s.why));
// manual trigger only today
assert.ok(D.status(mk(today, { manual: today }), { today }).show); assert.strictEqual(D.status(mk(today, { manual: "2026-12-03" }), { today }).show, false);
// completed today / snoozed today hide; tomorrow they return
const p = mk("2026-12-01", { done: today }); assert.strictEqual(D.status(p, { today }).show, false); assert.ok(D.status(p, { today: "2026-12-05" }).show);
assert.strictEqual(D.status(mk("2026-12-01", { snooze: today }), { today }).show, false);
assert.ok(D.status(mk("2026-12-01", { done: today, manual: today }), { today }).done);
// mimics by keyword
const L = (t) => D.mimics(t).map(g => g.label);
assert.deepStrictEqual(L("Pneumonia"), ["Pneumonia / COPD", "Always consider"]);
assert.ok(D.mimics("COPD exacerbation")[0].items.includes("Empyema / parapneumonic effusion") && D.mimics("COPD")[0].items.includes("Pulmonary embolism"));
assert.ok(D.mimics("UTI with delirium")[0].items.includes("Urinary retention / fecal impaction"));
assert.ok(D.mimics("cellulitis")[0].items.includes("Necrotizing soft-tissue infection") && D.mimics("AKI on CKD")[0].items.includes("Obstruction (bladder scan / renal US)"));
assert.deepStrictEqual(D.mimics("hypertension").map(g => g.label), ["Always consider"]); assert.ok(D.mimics("")[0].items.includes("Adrenal insufficiency"));
// summary wording
const c = { disc: ["Persistent fever >48h", "Rising O2 requirement"], mimics: ["Pulmonary embolism", "Drug fever"], actions: ["Order imaging/consult", "Repeat targeted physical exam"], reframe: "PE or empyema", note: "" };
assert.strictEqual(D.summary(c), "Diagnostic Time-Out: Re-assessed working diagnosis due to persistent fever >48h, rising O2 requirement; evaluated mimics (Pulmonary embolism, Drug fever); plan: order imaging/consult, repeat targeted physical exam. Fresh-eyes re-frame: PE or empyema.");
assert.ok(/routine review/.test(D.summary({})) && /continue current plan/.test(D.summary({})));
// merge placement + replacement
const line = D.summary(c);
let n = D.merge("S: x\nA/P:\n# CHF: plan", line); assert.strictEqual(n.split("\n")[2], line);
n = D.merge(n, D.summary({ disc: ["Unexplained tachycardia"] })); assert.strictEqual((n.match(/Diagnostic Time-Out/g) || []).length, 1); assert.ok(n.includes("unexplained tachycardia") && n.includes("# CHF: plan"));
assert.ok(D.merge("Hospital day 3\n# AKI: x", line).indexOf("A/P:") < D.merge("Hospital day 3\n# AKI: x", line).indexOf("# AKI"));
assert.ok(D.merge("", line).startsWith("A/P:\nDiagnostic")); assert.ok(D.merge("free", line).startsWith("free\n\nA/P:"));
// ---- Cognitive Bias Review (renders directly after Fresh Eyes; persists per patient) ----
const B = D.BIASES; assert.strictEqual(B.length, 8, "8 biases");
assert.deepStrictEqual(B.map(b => b.name), ["Anchoring", "Premature Closure", "Search Satisficing", "Zebra Retreat", "Bandwagon Effect", "Attribution Error", "Authority Bias", "Availability Heuristic"]);
assert.ok(B.every(b => b.desc.length > 20), "every bias has a description");
assert.deepStrictEqual(D.blank().biases, [], "blank state has an empty biases list");
const noBias = D.summary(c); assert.ok(!/bias/i.test(noBias), "nothing flagged: summary unchanged");
const sb = D.summary(Object.assign({}, c, { biases: ["Anchoring", "Premature Closure"] }));
assert.ok(sb.includes("Cognitive bias review: flagged anchoring, premature closure for reconsideration."), sb);
assert.ok(!/[*_#`>|]/.test(sb.replace(/^Diagnostic/, "")) || !/[*_`|]/.test(sb), "plain text, no Markdown symbols");
assert.ok(!/bias/i.test(D.summary({ biases: ["Anchoring"], biasNote: false })), "checkbox off: no note sentence");
// html: heading, subtitle, 8 toggles, flagged state, open/closed
const html = D.biasHtml({ biases: ["Zebra Retreat"] }, true);
assert.ok(html.includes("Cognitive Bias Review (1 flagged)") && html.includes("Pause before locking in the working diagnosis:"));
assert.strictEqual((html.match(/data-dto="biases"/g) || []).length, 8); assert.strictEqual((html.match(/dtoBiasRow on/g) || []).length, 1);
assert.ok(/<details[^>]* open /.test(html) && !/<details[^>]* open /.test(D.biasHtml({}, false)));
assert.ok(html.indexOf("Zebra Retreat") > 0 && D.biasHtml({}, true).includes("Cognitive Bias Review</summary>"));
// per patient: flags live on p.dto.cur.biases, survive the JSON store round trip and do not leak between patients (same merge dtoOpen uses)
const store = JSON.parse(JSON.stringify([{ id: "a", dto: { cur: Object.assign(D.blank(), { biases: ["Anchoring"] }) } }, { id: "b", dto: { cur: D.blank() } }, { id: "old", dto: { cur: { reframe: "x", disc: [], mimics: [], actions: [], note: "" } } }]));
const open = p => Object.assign(D.blank(), p.dto.cur);
assert.deepStrictEqual(open(store[0]).biases, ["Anchoring"]); assert.deepStrictEqual(open(store[1]).biases, []); assert.deepStrictEqual(open(store[2]).biases, [], "older saved Time-Outs get an empty list");
// wiring in tools/round/index.html: block comes right after Fresh Eyes, only on step 1, hidden when assistant is Off (alLevel 1)
const fs = require("fs"), src = fs.readFileSync(require("path").join(__dirname, "../tools/round/index.html"), "utf8");
const i1 = src.indexOf("<h4>Fresh-Eyes Re-Frame</h4>"), i2 = src.indexOf("${dtoBiasBlock(c)}", i1), i3 = src.indexOf("else if(DTO_STEP===1)", i1);
assert.ok(i1 > 0 && i2 > i1 && i2 < i3, "dtoBiasBlock is inside step 1, after the Fresh Eyes content");
assert.ok(/function dtoBiasBlock\(c\)\{if\(alLevel\(\)===1/.test(src), "hidden when assistant mode is Off");
assert.strictEqual((src.match(/\$\{dtoBiasBlock\(c\)\}/g) || []).length, 1, "rendered once");
assert.ok(/DTO\.summary\(alLevel\(\)===1\?Object\.assign\(\{\},c,\{biases:\[\]\}\):c\)/.test(src), "Off mode keeps flags out of the note line");
assert.ok(/js\/diagnostic-timeout\.js\?v=\w+/.test(src), "logic script is loaded with a cache-bust ?v=");
// patient-list badge is Full only (1 Off, 2 Safety, 3 Full); hiding it never touches p.dto, and switching level redraws the list
{ const line = src.split("\n").find(l => l.startsWith("function dtoSide(p)")); let lvl;
  const side = new Function("alLevel", "dtoStatus", "esc", "return " + line)(() => lvl, () => ({ show: true, why: "Day 4" }), t => t);
  const pt = { id: "a", dto: { manual: today, log: [{ date: today }] } }, before = JSON.stringify(pt);
  for (const [n, shown] of [[1, false], [2, false], [3, true], [2, false], [3, true]]) { lvl = n; assert.strictEqual(side(pt).includes("Time-Out</span>"), shown, "side badge at level " + n); }
  assert.strictEqual(JSON.stringify(pt), before, "saved Time-Out state untouched");
  assert.ok(/^function alSet\(n\)\{.*renderSide\(\);/m.test(src), "level switch redraws the patient list"); }
console.log("test_diagnostic_timeout: all passed");
