// Dermatome map: data coverage, SVG generation and note sentences (stub DOM, no browser).
const fs = require("fs"), vm = require("vm"), assert = require("assert"), path = require("path");
const dir = path.join(__dirname, "../tools/exam");
const D = require(path.join(dir, "dermatome-data.js"));
assert.strictEqual(D.LEVELS.length, 29); // C2-C8, T1-T12, L1-L5, S1-S5
const drawn = new Set(); ["anterior", "posterior"].forEach(v => Object.keys(D.GEOM[v]).forEach(k => drawn.add(k)));
D.LEVELS.forEach(l => { assert(drawn.has(l.lvl), l.lvl + " not drawn"); assert(l.landmark && D.REGION_HUE[l.region], l.lvl); });
Object.keys(D.GEOM.anterior).concat(Object.keys(D.GEOM.posterior)).forEach(k => assert(D.LEVELS.some(l => l.lvl === k), "geometry for unknown level " + k));
const get = (l) => D.LEVELS.find(x => x.lvl === l);
assert(/clavicle/i.test(get("C4").landmark) && /thumb/i.test(get("C6").landmark) && /middle/i.test(get("C7").landmark) && /little/i.test(get("C8").landmark));
assert(/nipple/i.test(get("T4").landmark) && /umbilicus/i.test(get("T10").landmark) && /inguinal/i.test(get("L1").landmark) && /malleolus/i.test(get("L4").landmark));
const sb = { window: { addEventListener() {} }, document: { querySelector: () => ({ checked: false }), addEventListener() {} }, console };
sb.window = Object.assign(sb, { addEventListener() {} }); vm.createContext(sb);
["dermatome-data.js", "stigmata-data.js", "app.js", "dermatome-ui.js"].forEach(f => vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), sb));
vm.runInContext("this.api={state,noteLines,dermatomeParts,dmSvg};", sb);
const { state, noteLines, dermatomeParts, dmSvg } = sb.api;
["anterior", "posterior"].forEach(v => { const s = dmSvg(v); const n = (s.match(/class="dm-seg"/g) || []).length; const shapes = Object.values(D.GEOM[v]).reduce((a, x) => a + x.length, 0); assert.strictEqual(n, shapes * 2, v + " segment count"); assert(!/https?:|<image/.test(s), "no external images"); });
assert.strictEqual(JSON.stringify(dermatomeParts()), JSON.stringify([]));
state.derm.def["L5.L"] = true;
assert.strictEqual(JSON.stringify(dermatomeParts()), JSON.stringify(["Sensory: Decreased pinprick/light touch in left L5 dermatome"]));
state.derm.def["L4.L"] = true; state.derm.def["C6.R"] = true; state.derm.level = "T10";
assert.strictEqual(JSON.stringify(dermatomeParts()), JSON.stringify(["Sensory: Decreased pinprick/light touch in left L4–L5 and right C6 dermatomes", "Sensory level at T10"]));
state.derm.def["L4.R"] = true; state.derm.def["L5.R"] = true; delete state.derm.def["C6.R"]; state.derm.level = "";
assert.strictEqual(JSON.stringify(dermatomeParts()), JSON.stringify(["Sensory: Decreased pinprick/light touch in bilateral L4–L5 dermatomes"]));
const t = noteLines(false).lines.join("\n");
assert(/Neurological:.*Sensory: Decreased pinprick\/light touch in bilateral L4–L5 dermatomes/.test(t), t);
state.shown.delete("neuro"); // hidden section still reports charted sensory findings
assert(/Neurological:.*bilateral L4–L5/.test(noteLines(false).lines.join("\n")));
console.log("exam dermatome: ok");
