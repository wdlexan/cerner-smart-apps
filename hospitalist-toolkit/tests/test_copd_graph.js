const assert = require("assert"), G = require("../tools/copd/graph.js");
assert.strictEqual(G.model("", 40), null);
const m = G.model(60, 45, 1.1);
assert.ok(Math.abs(G.ref(25) - 100) < 1e-9 && Math.abs(G.ref(85) - 79) < 1e-9);
assert.ok(Math.abs(G.quit(m, 85) - (45 - 0.35 * 25)) < 1e-9);        // 36.25% at 85
assert.strictEqual(G.crossAge(m, 30, 0.35), null);                    // quitter never below 30% by 85
const c = G.crossAge(m, 30, 1.1); assert.ok(c > 73 && c < 74);        // smoker: ~73.6
assert.ok(/below 30% about age 74/.test(G.summary(m).lines[0]) && /not before 85/.test(G.summary(m).lines[1]));
assert.strictEqual(G.model(95, 40).age, 85);
const svg = G.svgTrajectory(m);
["If you quit today", "If you continue smoking", "stroke-dasharray=\"9 7\"", "Normal / GOLD 1", "Very Severe", "id=\"ghv\""].forEach((t) => assert.ok(svg.includes(t.replace("Normal / GOLD 1", "Normal").replace("Very Severe", "Very Severe")) || svg.includes(t), t));
assert.ok(G.svgTrajectory(null).includes("Enter age"));
// serial
const r = G.parseSerial("2022-03-01 1.85 L\n2023-03-01  1.78\nMar 1, 2024 1700 mL\nnonsense\n2025-03-01 FEV1 1.62");
assert.strictEqual(r.pts.length, 4); assert.deepStrictEqual(r.skipped, ["nonsense"]); assert.strictEqual(r.pts[2].L, 1.7);
const t = G.trend(r.pts); assert.ok(t.mlYr < -50 && t.mlYr > -90 && t.rapid && !t.short);
assert.ok(/Rapid Decliner \(> 50 mL\/yr\)/.test(G.trendText(t)));
const slow = G.trend(G.parseSerial("2020-01-01 2.00\n2022-01-01 1.96").pts); assert.ok(slow.mlYr === -20 && !slow.rapid && !/Rapid/.test(G.trendText(slow)));
assert.strictEqual(G.trend(G.parseSerial("2020-01-01 2.0").pts), null);
assert.ok(G.svgSerial(r.pts).includes("<polyline"));
console.log("ok");
