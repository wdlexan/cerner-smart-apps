/* node tests/test_round_assist_popout.js - Warnings & Templates pop-out: on/off state, Assistant-mode filtering (Off | Safety Only | Full), patient sync, plain-text inserts,
   one reused window, and the wiring in tools/round/index.html. SYNTHETIC data only. */
const fs = require("fs"), path = require("path"), assert = require("assert");
const AP = require("../js/assist-popout.js");
let n = 0; const ok = (m) => { n++; console.log("ok  " + m); };
const mem = () => { const d = {}; return { getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); } }; };

/* 1. on / off state */
{ const st = mem(); assert.strictEqual(AP.isOn(st), false); AP.setOn(true, st); assert.strictEqual(AP.isOn(st), true); AP.setOn(false, st); assert.strictEqual(AP.isOn(st), false); ok("on/off flag"); }

/* 2. mode filtering */
const src = {
  dw: [{ id: "gi", title: "GI bleed risk", severity: "high", action: "Hold anticoagulant; recheck Hb" }],
  pearls: [{ id: "a", title: "Hyponatremia", severity: { level: "warn", label: "Warning" }, action: "Check urine osm" }, { id: "b", title: "Vaccine reminder", severity: "info", action: "Offer flu shot" }],
  tpls: [{ id: "chf", title: "CHF", src: "problem list" }, { id: "aki", title: "AKI", src: "notes" }],
};
const meta = { pid: "p1", name: "Test, Pat", room: "4A" };
{
  const off = AP.build(1, src, Object.assign({ on: true }, meta)); assert.strictEqual(off.mode, "off"); assert.deepStrictEqual([off.warnings.length, off.templates.length, off.empty], [0, 0, true], "Off: nothing");
  const safe = AP.build(2, src, Object.assign({ on: true }, meta)); assert.strictEqual(safe.mode, "safety"); assert.strictEqual(safe.templates.length, 0, "Safety Only: no templates");
  assert.deepStrictEqual(safe.warnings.map((w) => w.title), ["GI bleed risk", "Hyponatremia"], "Safety Only: info pearl dropped, high first");
  const full = AP.build(3, src, Object.assign({ on: true }, meta)); assert.strictEqual(full.mode, "full");
  assert.strictEqual(full.warnings.length, 3); assert.deepStrictEqual(full.templates.map((t) => t.id), ["chf", "aki"]);
  const toggled = AP.build(3, src, Object.assign({ on: false }, meta)); assert.deepStrictEqual([toggled.warnings.length, toggled.templates.length, toggled.on], [0, 0, false], "toggled off: nothing even in Full");
  ok("mode filtering Off | Safety Only | Full, and toggled off");
}

/* 3. patient sync: the snapshot carries the open patient */
{ const a = AP.build(3, src, { on: true, pid: "p1", name: "A", room: "1" }), b = AP.build(3, { dw: [], pearls: [], tpls: [] }, { on: true, pid: "p2", name: "B", room: "2" });
  assert.strictEqual(a.pid, "p1"); assert.strictEqual(b.pid, "p2"); assert.strictEqual(b.empty, true, "new patient with nothing to flag -> empty"); ok("snapshot follows the patient"); }

/* 4. plain text only */
{
  assert.strictEqual(AP.plain("## Heading\n**bold** and `code` *x*\n* item"), "Heading\nbold and code x\n- item");
  const w = AP.build(3, { dw: [{ id: "x", title: "**Risk** (high)", severity: "high", action: "`Hold` it" }] }, { on: true }).warnings[0];
  assert.ok(!/[#*`]/.test(w.line + w.title + w.action), "no markdown symbols"); assert.strictEqual(w.line, "- Risk (high): hold it.");
  assert.ok(!/[#*`]/.test(AP.templateText("## CHF", "# Plan\n- **Weight** [__] kg\n")));
  const p = { admission: { problems: [{ text: "CHF exacerbation", status: "Active", plan: "" }] } };
  assert.strictEqual(AP.addToProblems(p, "CHF", "- Diurese daily."), "added"); assert.strictEqual(p.admission.problems[0].plan, "Diurese daily.");
  assert.strictEqual(AP.addToProblems(p, "CHF", "- Diurese daily."), "exists"); assert.strictEqual(AP.addToProblems(p, "Hyponatremia", "- Fluid restrict."), "new"); assert.strictEqual(p.admission.problems.length, 2);
  ok("plain-text inserts (note, problems, template) without duplicates");
}

/* 5. one window: second launch focuses, closed window reopens */
{
  const mk = () => ({ closed: false, focused: 0, location: { href: "about:blank" }, focus() { this.focused++; }, close() { this.closed = true; } });
  const opens = []; let next = mk(); const open = (u, nm, f) => { opens.push(nm); return next; }, metrics = { screen: { availWidth: 1600, availHeight: 900 }, screenX: 0, outerWidth: 1600 }, reg = {};
  assert.strictEqual(AP.launch({ open, metrics, url: "x", reg }).action, "opened"); assert.strictEqual(AP.launch({ open, metrics, url: "x", reg }).action, "focused"); assert.strictEqual(opens.length, 1); assert.strictEqual(opens[0], "tkAssist");
  AP.close(reg); assert.strictEqual(next.closed, true); next = mk(); assert.strictEqual(AP.launch({ open, metrics, url: "x", reg }).action, "opened"); assert.strictEqual(opens.length, 2);
  assert.strictEqual(AP.launch({ open: () => null, metrics, url: "x", reg: {} }).action, "blocked"); ok("one reused window, reopen after close, blocked pop-up");
}

/* 6. wiring in the notebook page */
{
  const h = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
  ["assist-popout.js", 'id="apBtn"', "function apToggle", "function apSend(force)", "insert-guide", "open-esc", "function apMsg", "insert-note", "insert-problem", "insert-tpl", "body.ap-on #pearlStrip"].forEach((s) => assert.ok(h.includes(s), "index.html has " + s));
  assert.ok(/selectP=function[^}]*apSendSoon/.test(h), "patient change sends a snapshot"); assert.ok(/alRender=function[^}]*apSendSoon/.test(h), "level change sends a snapshot");
  assert.ok(fs.existsSync(path.join(__dirname, "../tools/round/assist-popout.html")));
  ok("notebook wiring (button, handlers, patient and level sync)");
}
console.log(n + " checks passed");
