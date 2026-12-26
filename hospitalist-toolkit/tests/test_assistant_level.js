// Assistant Level gating in tools/round/index.html (source checks). Run from hospitalist-toolkit/: node tests/test_assistant_level.js
const assert = require("assert"), fs = require("fs"), s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
assert.ok(/tk_assistant_level/.test(s) && /return v===1\|\|v===3\?v:2/.test(s), "default level 2");
assert.ok(/data-al="1"[^>]*>Off<[\s\S]*data-al="2"[^>]*>Safety<[\s\S]*data-al="3"[^>]*>Full</.test(s), "segmented toggle");
assert.ok(/l===1\?\[\]:l===3\?a:a\.filter\(x=>pearlSev\(x\)!=='info'\)/.test(s), "pearl gating");
assert.ok(/on=alHas\('templates'\),m=on\?mAll:\[\]/.test(s), "template pills follow the Templates switch");
assert.ok(/p\.pearlsOff\[id\]=dx\?pearlSig\(dx\):true/.test(s), "dismissal keeps trigger signature");
assert.ok(/return \(full\?interpCard\(p\)\+sugBar\(\):''\)\+\(inv\?tsPanelBody\(p\):''\)\+pearlStrip\(p\);/.test(s), "pills / interpretation only in Full; tests panel on its own switch");
assert.ok(/if\(k==='inv'\)return alHas\('suggestedTests'\)/.test(s) && !/tk_suggest_investigations/.test(s), "one switch for suggested tests");
{ const line = s.split("\n").find(l => l.startsWith("  if(!inv){TS_CUR=[]")), head = s.split("\n").find(l => l.startsWith("function tsPanel(p)"));
  const run = (lvl, inv) => new Function("alLevel", "sugOn", "interpCard", "sugBar", "tsPanelBody", "pearlStrip", "let TS_CUR, TS_GRP; " + head + "\n" + line + " return tsPanel({});")(() => lvl, () => inv, () => "I ", () => "B ", () => "T ", () => "P");
  assert.strictEqual(run(2, true), "T P", "Safety + switch on: tests only"); assert.strictEqual(run(2, false), "P");
  assert.strictEqual(run(3, true), "I B T P"); assert.strictEqual(run(3, false), "I B P", "Full + switch off: no tests"); }
assert.ok(/if\(!alHas\('templates'\)\)return h\.replace\('<div class="tplbar" id="tplbar">'/.test(s), "no Templates (n) header with Templates off");
assert.ok(/acuBar=function\(p\)\{if\(alLevel\(\)===1\)return _acu\(p\);/.test(s), "24h Watch-Out hidden when Off");
assert.ok(/aOff\?'Auto':'Auto \(suggested'/.test(s), "no suggested stability when Off");
assert.ok(/function txPanel\(p\)\{if\(alLevel\(\)===1\|\|\(alLevel\(\)===3&&!sugOn\('tx'\)\)\)/.test(s), "treatments: none Off, safety groups at Safety");
assert.ok(/if\(alLevel\(\)===2\)items=items\.filter\(it=>TX_SAFE_GROUPS\.includes\(it\.group\)\)/.test(s), "safety treatment filter");
assert.ok(/function neMin\(p\)\{return NE_MIN&&!\(p&&p\.noteDraft&&p\.noteDraft\.editId\);\}/.test(s) && !/function neMin.*alLevel/.test(s), "note editor open in every mode (no Assistant Level or stored collapse in neMin)");
assert.ok(/function dtoBadge\(p\)\{if\(!alHas\('timeOut'\)\)return ''/.test(s) && /function dtoSide\(p\)\{if\(!alHas\('timeOut'\)\)return ''/.test(s), "Time-Out badges follow the Time-Out switch");
assert.ok(/function shBar\(\)\{if\(alLevel\(\)<3\)return ''/.test(s) && /\|\|alLevel\(\)<3\)return;/.test(s), "highlight toolbar + auto-highlight only in Full");
assert.ok(/\+\(alLevel\(\)<3\?'':sec\('Found in the note'/.test(s), "Found in the note only in Full");
assert.ok(/body\.al-nohl \.sh-ed mark\{background:transparent!important\}/.test(s), "inline highlights drawn only in Full");
assert.ok(/\$\{alHas\('quiz'\)\?`<button[^`]*quizOpen\('pearl'/.test(s), "pearl Quiz button follows the Quiz switch");
assert.ok(/\$\{alHas\('quiz'\)\?`<button[^`]*quizOpen\('bedside'\)/.test(s), "Quick Bedside Question follows the Quiz switch");
assert.ok(/function quizOpen\(kind,id\)\{if\(!alHas\('quiz'\)\)/.test(s) && /if\(!alHas\('quiz'\)&&window\.QG\)QG\.close\(\)/.test(s), "quiz drawer blocked / closed with Quiz off");
{ const D = require("../js/diagnostic-timeout.js");
  global.TKAssist = { has: () => false }; assert.ok(!/Test Bias/.test(D.biasHtml({}, true)), "no Test Bias with Quiz off");
  global.TKAssist = { has: () => true }; assert.ok(/Test Bias/.test(D.biasHtml({}, true))); delete global.TKAssist; }
assert.ok(!/alLevel\(\)[^;]*tsPanelBody/.test(s), "tests panel is not tied to the level");
console.log("test_assistant_level: all passed");
