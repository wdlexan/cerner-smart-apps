/* node tests/test_round_contacts.js - Rounding notebook: pasted contact info */
const fs = require("fs");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const a = s.indexOf("const REL_RE="), b = s.indexOf("function addContactsFromBox");
const P = new Function(s.slice(a, b) + "; return {parseContacts};")();
let fail = 0;
const eq = (n, g, w) => { const o = JSON.stringify(g) === JSON.stringify(w); if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + (o ? "" : ", want " + JSON.stringify(w))); };
const L = t => P.parseContacts(t).map(c => c.line);
eq("PowerChart rows", L("SMITH, MARK   Spouse   Emergency Contact, NOK   Home (250) 555-0199   Mobile 250-555-0123\nJones, Amy  Daughter  Cell 250-555-0456"),
  ["Mark Smith (spouse, emergency contact, NOK) home (250) 555-0199 / cell 250-555-0123", "Amy Jones (daughter) cell 250-555-0456"]);
eq("labelled blocks", L("Name: Nordstrom, Mark\nRelationship: Husband\nContact Type: Substitute Decision Maker\nHome Phone: 250-555-0199\nName: Amy Nordstrom\nRelationship: Daughter\nMobile: 778-555-0123"),
  ["Mark Nordstrom (husband, SDM) home 250-555-0199", "Amy Nordstrom (daughter) cell 778-555-0123"]);
eq("one line, two people", L("Contacts: son David 604 555 1212 (SDM), friend Paula 250-555-7788"), ["David (son, SDM) 604 555 1212", "Paula (friend) 250-555-7788"]);
eq("note sentence", L("Emergency contact: Lisa Wong (sister) 250.555.0101"), ["Lisa Wong (sister, emergency contact) 250.555.0101"]);
eq("PowerChart card, copied as text", L("Name\tRelationship to Patient\nTaggart, Cheryl\tSister - EC\nPrimary Phone\tMobile Phone\n(250) 588-6565\t--"), ["Cheryl Taggart (sister, emergency contact) (250) 588-6565"]);
eq("PowerChart card, screenshot text (wrapped)", L("Name Relationship to\nTaggart, Cheryl Patient\nSister - EC\nPrimary Phone Mobile Phone\n(250) 588- --\n6565"), ["Cheryl Taggart (sister, emergency contact) (250) 588-6565"]);
eq("two cards", L("Name Relationship to Patient\nTaggart, Cheryl Sister - EC\nPrimary Phone Mobile Phone\n(250) 588-6565 --\nName Relationship to Patient\nTaggart, Bob Brother - NOK\nPrimary Phone Mobile Phone\n-- 778-555-0101"), ["Cheryl Taggart (sister, emergency contact) (250) 588-6565", "Bob Taggart (brother, NOK) 778-555-0101"]);
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
