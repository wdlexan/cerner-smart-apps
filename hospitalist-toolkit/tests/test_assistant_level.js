// Assistant Level gating in tools/round/index.html (source checks). Run from hospitalist-toolkit/: node tests/test_assistant_level.js
const assert = require("assert"), fs = require("fs"), s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
assert.ok(/tk_assistant_level/.test(s) && /return v===1\|\|v===3\?v:2/.test(s), "default level 2");
assert.ok(/data-al="1"[^>]*>Off<[\s\S]*data-al="2"[^>]*>Safety<[\s\S]*data-al="3"[^>]*>Full</.test(s), "segmented toggle");
assert.ok(/l===1\?\[\]:l===3\?a:a\.filter\(x=>pearlSev\(x\)!=='info'\)/.test(s), "pearl gating");
assert.ok(/m=alLevel\(\)===3\?mAll:\[\]/.test(s), "template pills only in Full");
assert.ok(/p\.pearlsOff\[id\]=dx\?pearlSig\(dx\):true/.test(s), "dismissal keeps trigger signature");
assert.ok(/function tsPanel\(p\)\{if\(alLevel\(\)<3\)\{TS_CUR=\[\];TS_GRP=\[\];return pearlStrip\(p\);\}/.test(s), "tests panel / pills / interpretation only in Full");
assert.ok(/function txPanel\(p\)\{if\(alLevel\(\)<3\|\|/.test(s), "treatment panel only in Full");
assert.ok(/if\(alLevel\(\)<3\)return h\.replace\('<div class="tplbar" id="tplbar">'/.test(s), "no Templates (n) header below Full");
assert.ok(/acuBar=function\(p\)\{if\(alLevel\(\)===1\)return _acu\(p\);/.test(s), "24h Watch-Out hidden when Off");
assert.ok(/aOff\?'Auto':'Auto \(suggested'/.test(s), "no suggested stability when Off");
console.log("test_assistant_level: all passed");
