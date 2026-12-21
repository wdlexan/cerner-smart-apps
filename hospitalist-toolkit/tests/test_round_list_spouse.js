/* node tests/test_round_list_spouse.js - printed Patient List: spouse / partner and contact person under the patient name. SYNTHETIC people only. */
const html = require("fs").readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const line = (re) => html.match(re)[0];
const from = html.indexOf("const SPOUSE_SKIP="), code = [line(/const REL_RE=.*\n/), line(/const ROLE_RE=.*\n/), line(/const PH_ALL=.*\n/), html.slice(from, html.indexOf("function lsChip(p){", from))].join("");
const { familyOf, spouseLine } = new Function("trunc", "esc", code + ";return {familyOf,spouseLine};")((t) => t, (t) => t);
let bad = 0;
const is = (contacts, want, raw) => { const g = familyOf({ basics: { contacts }, admission: { raw: raw || "" } }).map((c) => c.label + ": " + c.name + (c.phone ? " " + c.phone : "")).join(" | ");
  if (g !== want) bad++; console.log((g === want ? "ok " : "FAIL ") + JSON.stringify(contacts || raw || "") + (g === want ? "" : " got " + JSON.stringify(g))); };
is("Jane Smith (spouse, NOK) home 250-555-0101", "Spouse: Jane Smith 250-555-0101");
is("Smith, Mark   Spouse   Emergency Contact, NOK", "Spouse: Smith, Mark");
is("Daughter Ann Lee 250-555-0102\nWife: Mary Lee cell 250-555-0103", "Spouse: Mary Lee 250-555-0103 | Contact: Ann Lee 250-555-0102");
is("Bob Lee (friend)\nAnn Lee (daughter, SDM) 250-555-0102", "Contact: Ann Lee 250-555-0102");
is("Pat Roe (partner)", "Partner: Pat Roe");
is("Tom Lee (son) (250) 555-0105", "Contact: Tom Lee (250) 555-0105");
is("Sue Lee (son's wife) 250-555-0106", "Contact: Sue Lee 250-555-0106");
is("ex-wife Ann Roe 250-555-0107", "Contact: Ann Roe 250-555-0107");
is("Contact person: Lou Park 250-555-0109", "Contact: Lou Park 250-555-0109");
is("Dr. Test GP 250-555-0110\nPharmacy Plus 250-555-0111", "");
is("Husband (deceased) John Roe", "");
is("wife 250-555-0108", "");
is("", "Spouse: Mary Lee 250-555-0103", "Social: lives with wife.\nNOK: wife Mary Lee 250-555-0103");
is("", "", "Lives with wife, uses walker");
is("", "");
if (spouseLine({ basics: {}, admission: {} }) !== "") { bad++; console.log("FAIL empty line"); }
process.exit(bad ? 1 : 0);
