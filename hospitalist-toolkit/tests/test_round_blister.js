// Blister pack reminder on the Discharge tab. Run: node tests/test_round_blister.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const body = html.slice(html.indexOf("const BP_STATUS="), html.indexOf("/* ---- end Blister pack ---- */"));
const api = new Function("todayStr", "esc", "VIEWS", body + "\nreturn {bpDue,bpRow};")(() => "2026-12-22", (x) => String(x), {});
const P = (status, edd, o) => Object.assign({ status: "active", blister: { status, note: "Shoppers" }, discharge: { edd } }, o);
assert(/discharge today/.test(api.bpDue(P("Considering", "2026-12-22"))));
assert(/requested.*tomorrow/.test(api.bpDue(P("Requested", "2026-12-23"))));
assert(/passed/.test(api.bpDue(P("Requested", "2026-12-20"))));
[P("Requested", "2026-12-24"), P("Requested", ""), P("Confirmed", "2026-12-22"), P("Not needed", "2026-12-22"), P("Requested", "2026-12-22", { status: "discharged" })]
  .forEach((p) => assert.strictEqual(api.bpDue(p), ""));
assert(!/bpNote/.test(api.bpRow(P("Not needed", ""))));
assert(!/bpNote/.test(api.bpRow({ discharge: {} })));
assert(/bpNote/.test(api.bpRow(P("Confirmed", ""))));
console.log("ok  blister pack");
