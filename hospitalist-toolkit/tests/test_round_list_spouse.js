/* node tests/test_round_list_spouse.js - printed Patient List: spouse / partner name under the patient name. SYNTHETIC people only. */
const html = require("fs").readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const line = (re) => html.match(re)[0];
const from = html.indexOf("const SPOUSE_SKIP="), code = [line(/const REL_RE=.*\n/), line(/const PH_ALL=.*\n/), html.slice(from, html.indexOf("function lsChip(p){", from))].join("");
const { spouseOf, spouseLine } = new Function("trunc", "esc", code + ";return {spouseOf,spouseLine};")((t) => t, (t) => t);
let bad = 0;
const is = (contacts, want, raw) => { const r = spouseOf({ basics: { contacts }, admission: { raw: raw || "" } }), g = r ? r.label + ": " + r.name : null;
  if (g !== want) bad++; console.log((g === want ? "ok " : "FAIL ") + JSON.stringify(contacts || raw) + (g === want ? "" : " got " + g)); };
is("Jane Smith (spouse, NOK) home 250-555-0101", "Spouse: Jane Smith");
is("Smith, Mark   Spouse   Emergency Contact, NOK   Home (250) 555-0199", "Spouse: Smith, Mark");
is("Daughter Ann Lee 250-555-0102\nWife: Mary Lee cell 250-555-0103", "Spouse: Mary Lee");
is("Wife (Mary Lee) 250-555-0103", "Spouse: Mary Lee");
is("Pat Roe (partner) 250-555-0104", "Partner: Pat Roe");
is("", "Spouse: Mary Lee", "Social: lives with wife.\nNOK: wife Mary Lee 250-555-0103");
is("Tom Lee (son) 250-555-0105", null);
is("Sue Lee (son's wife) 250-555-0106", null);
is("ex-wife Ann Roe 250-555-0107", null);
is("Husband (deceased) John Roe", null);
is("wife 250-555-0108", null);
is("", null, "Lives with wife, uses walker");
is("", null);
if (spouseLine({ basics: {}, admission: {} }) !== "") { bad++; console.log("FAIL empty line"); }
process.exit(bad ? 1 : 0);
