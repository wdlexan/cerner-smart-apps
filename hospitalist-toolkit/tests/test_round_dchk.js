// Discharge checklist (6 hospitalist items) + lines auto-check. Run: node tests/test_round_dchk.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const i0 = html.indexOf("const DCHK=["), i1 = html.indexOf("function dchkRow(p,c)");
const body = html.slice(i0, i1);
const api = new Function("esc", body + "\nreturn {DCHK,dchkLinesScan,dchkOn};")((x) => String(x));
const P = (o) => Object.assign({ basics: { lines: [] }, admission: { raw: "" }, notes: [], discharge: { checklist: {} } }, o);
assert.deepStrictEqual(api.DCHK.map((c) => c[0]), ["medrec", "rx", "labreq", "fu", "pending", "lines"]);
assert.strictEqual(api.DCHK.length, 6); assert.strictEqual(api.DCHK[5][1], "Lines and catheters removed (or plan documented)");
const scan = (raw, extra) => api.dchkLinesScan(P(Object.assign({ admission: { raw } }, extra)));
assert.strictEqual(scan("Alert and oriented. Lungs clear."), ""); assert.strictEqual(api.dchkOn(P({ admission: { raw: "clear" } }), "lines"), true);
["PICC in right arm", "Has a Foley catheter", "left midline", "CVC placed", "Port-a-cath accessed", "JP drain output 30", "chest tube to suction", "piv in situ", "iv access x2", "central line day 3", "hemovac", "suprapubic tube"].forEach((t) => assert(scan(t), t));
["No lines. No foley.", "PIV removed", "lines removed", "foley was removed today", "Foley out", "denies central line", "without catheter"].forEach((t) => assert.strictEqual(scan(t), "", t));
assert.strictEqual(scan("Has PICC"), "picc"); assert.strictEqual(scan("catheterization lab", {}), "");   // whole words only
assert.strictEqual(api.dchkOn(P({ admission: { raw: "PICC in situ" } }), "lines"), false);
assert.strictEqual(api.dchkOn(P({ admission: { raw: "PICC in situ" }, discharge: { checklist: { lines: true } } }), "lines"), true);      // manual check wins
assert.strictEqual(api.dchkOn(P({ discharge: { checklist: { lines: false } } }), "lines"), false);                                       // manual uncheck wins over "none"
assert.strictEqual(api.dchkOn(P({ basics: { lines: [{ type: "Foley" }] } }), "lines"), false);                                           // lines slot
// stale keys from the old 13-item list are ignored
const old = P({ discharge: { checklist: { homecare: true, equip: true, family: true, transport: true, most: true, sidc: true, fp: true, medrec: true } } });
assert.strictEqual(api.DCHK.filter((c) => api.dchkOn(old, c[0])).length, 2);   // medrec + lines (auto: none), out of 6
assert(!/Home care \/ community referrals|South Island Discharge Clinic referral considered/.test(html.slice(html.indexOf("const DCHK="), html.indexOf("const DCHK=") + 900)));
console.log("ok  discharge checklist");
