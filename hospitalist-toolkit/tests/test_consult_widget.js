/* node tests/test_consult_widget.js - shared consult message builder */
global.window = {};
require("../consult-widget.js");
const B = window.ConsultWidget.build;
let fail = 0; const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? " | " + JSON.stringify(x) : "")); };
let m = B({ dr: "Singh", service: "Nephrology", name: "Alma TEST", age: 81, sex: "female", mrn: "TEST0001", problem: "AKI on CKD 3b", hx: "Creatinine 150 to 410 over 3 days despite fluids, potassium 6.1", why: "possible need for dialysis" });
ok("format", /^Hello Dr\. Singh,\n\nThis is Wayne, hospitalist\. I have Alma TEST, 81, MRN TEST0001, a woman with AKI on CKD 3b\. Creatinine 150 to 410 over 3 days despite fluids, potassium 6\.1\. Could you see her to assess possible need for dialysis\?\n\nYour help is much appreciated\.\n\nThanks,\nWayne$/.test(m.text), m.text);
ok("about 50 words", m.words <= 60, m.words);
m = B({ service: "Infectious diseases", sex: "male", problem: "S. aureus bacteremia", why: "Duration and need for TEE" });
ok("ID phrasing: 'for advice on'", /Could you see him for advice on duration and need for TEE\?/.test(m.text), m.text);
ok("blanks", /Hello Dr\. ___/.test(m.text) && /I have ___, MRN ___/.test(m.text), m.text);
m = B({ service: "General surgery", sex: "female", problem: "possible ischemic bowel", why: "Assess for laparotomy" });
ok("no article before 'possible'; 'to assess'", /a woman with possible ischemic bowel\. Could you see her to assess for laparotomy\?/.test(m.text), m.text);
// labs
const W = window.ConsultWidget, now = Date.now();
const ob = (name, v, unit, h, flag) => ({ resourceType: "Observation", status: "final", code: { text: name }, valueQuantity: { value: v, unit }, effectiveDateTime: new Date(now - h * 36e5).toISOString(), interpretation: flag ? [{ coding: [{ code: flag }] }] : [] });
const L = W.summarizeLabs([ob("Creatinine", 150, "umol/L", 72), ob("Creatinine", 410, "umol/L", 4, "H"), ob("Potassium", 6.1, "mmol/L", 4, "H"), ob("Sodium", 138, "mmol/L", 4), ob("Hemoglobin", 102, "g/L", 4), ob("Creatinine, urine", 9000, "umol/L", 4), ob("Hemoglobin A1c", 0.07, "", 4)]);
ok("labs: latest with previous, urine excluded", L.find((l) => l.key === "Cr").v === 410 && L.find((l) => l.key === "Cr").prev === 150 && L.filter((l) => l.key === "Cr").length === 1);
ok("labs: A1c not read as Hb", L.find((l) => l.key === "Hb").v === 102 && L.find((l) => l.key === "A1c"));
ok("labs: high flag kept", L.find((l) => l.key === "K").flag === "H");
const neph = L.filter((l) => W.PERTINENT.Nephrology.includes(l.key));
ok("nephrology picks Cr, K, Na not Hb", neph.map((l) => l.key).sort().join(",") === "Cr,K,Na", neph.map((l) => l.key));
ok("lab line", W.labLine(neph.filter((l) => l.key !== "Na")) === "Labs: Cr 410 (prev 150), K 6.1." || W.labLine(neph.filter((l) => l.key !== "Na")) === "Labs: K 6.1, Cr 410 (prev 150).", W.labLine(neph));
m = B({ dr: "Singh", service: "Nephrology", name: "Alma TEST", age: 81, sex: "female", mrn: "TEST0001", problem: "AKI", hx: "Oliguric despite fluids", labs: "Labs: Cr 410 (prev 150), K 6.1", why: "possible need for dialysis" });
ok("labs in message before the ask", /Oliguric despite fluids\. Labs: Cr 410 \(prev 150\), K 6\.1\. Could you see her/.test(m.text), m.text);
ok("still ~50 words", m.words <= 60, m.words);
m = B({ dr: "Lee", problem: "AKI", sig: "Dr. Example Name · MSP 00000 · cell 000-000-0000" });
ok("sign-off line under Thanks, Wayne", /Thanks,\nWayne\nDr\. Example Name · MSP 00000 · cell 000-000-0000$/.test(m.text), m.text);
ok("no sign-off when blank", /Thanks,\nWayne$/.test(B({}).text));
// specialist list + text link
const C = W.parseContacts("Smith | Infectious | 250-555-1234\nDr. Lee | nephrology | (250) 555 9876\n\nPatel | 2505550000");
ok("contacts parsed", C.length === 3 && C[0].service === "Infectious diseases" && C[1].name === "Lee" && C[1].service === "Nephrology" && C[2].cell === "2505550000" && C[2].service === "", C);
ok("iPhone sms link", W.smsLink("250-555-1234", "Hello Dr. Smith,\n\nThanks & bye", true) === "sms:+12505551234&body=Hello%20Dr.%20Smith%2C%0A%0AThanks%20%26%20bye", W.smsLink("250-555-1234", "Hello Dr. Smith,\n\nThanks & bye", true));
ok("android sms link", W.smsLink("+1 250 555 1234", "Hi", false) === "sms:+12505551234?body=Hi");
const V = W.parseVcards("BEGIN:VCARD\r\nVERSION:3.0\r\nN:Smith;Jane;;Dr.;\r\nFN:Dr. Jane Smith\r\nORG:VGH Infectious Diseases\r\nTEL;type=WORK:250-555-0000\r\nTEL;type=CELL;type=pref:(250) 555-1234\r\nEND:VCARD\r\nBEGIN:VCARD\r\nFN:Raj Patel\r\nitem1.TEL:250 555 9999\r\nNOTE:nephro\r\nEND:VCARD\r\nBEGIN:VCARD\r\nFN:No Phone\r\nEND:VCARD");
ok("vcard import: surname, cell preferred, service guessed", V.length === 2 && V[0].name === "Smith" && V[0].cell === "(250) 555-1234" && V[0].service === "Infectious diseases" && V[1].name === "Patel" && V[1].service === "Nephrology", V);
ok("imported line round-trips", W.parseContacts(W.contactLine(V[0]))[0].cell === "(250) 555-1234" && W.parseContacts(W.contactLine(V[0]))[0].service === "Infectious diseases");
// patients from the VGH list Excel (shared strings, as Excel saves it, plus inline strings, as the toolkit writes it)
const sst = '<sst><si><t>room</t></si><si><t>age</t></si><si><t>Smith, Ann</t></si><si><t>Urosepsis</t></si><si><t>pmhx: CKD3, AF on apixaban</t></si><si><t>ESBL E. coli; Cr up</t></si><si><t>MRN</t></si><si><t>Sex</t></si></sst>';
const sheet = '<sheetData><row r="1"><c r="D1" t="s"><v>0</v></c><c r="E1" t="s"><v>1</v></c><c r="T1" t="s"><v>6</v></c><c r="U1" t="s"><v>7</v></c></row>' +
  '<row r="2"><c r="A2" t="inlineStr"><is><t>S7B</t></is></c></row>' +
  '<row r="3"><c r="D3" t="inlineStr"><is><t>S7B 12</t></is></c><c r="E3"><v>81</v></c><c r="F3" t="s"><v>2</v></c><c r="H3" t="s"><v>3</v></c><c r="O3" t="s"><v>5</v></c><c r="T3"><v>12345</v></c><c r="U3" t="inlineStr"><is><t>F</t></is></c></row>' +
  '<row r="4"><c r="F4" t="s"><v>4</v></c><c r="O4" t="inlineStr"><is><t>delirium &amp; falls</t></is></c></row><row r="5"><c r="F5"/></row>' +
  '<row r="7"><c r="D7" t="inlineStr"><is><t>S7B 14</t></is></c><c r="E7"><v>67</v></c><c r="F7" t="inlineStr"><is><t>Jones, Bob</t></is></c></row></sheetData>';
const P = W.listPatients(W.readSheet(sheet, sst));
ok("excel: 2 patients, floor row skipped", P.length === 2, P);
ok("excel: name flipped, age, room, reason, MRN, sex", P[0].name === "Ann Smith" && P[0].age === "81" && P[0].room === "S7B 12" && P[0].reason === "Urosepsis" && P[0].mrn === "12345" && P[0].sex === "female", P[0]);
ok("excel: issues and pmhx from rows under the name", P[0].issues.join("|") === "ESBL E. coli; Cr up|delirium & falls" && P[0].pmhx[0] === "CKD3, AF on apixaban", P[0]);
ok("excel: second patient", P[1].name === "Bob Jones" && P[1].age === "67" && P[1].mrn === "");
const P2 = W.listPatients(W.readSheet('<sheetData><row r="1"><c r="D1" t="inlineStr"><is><t>room</t></is></c></row>' +
  '<row r="3"><c r="D3" t="inlineStr"><is><t>HAH16 A</t></is></c><c r="E3"><v>78</v></c><c r="F3" t="inlineStr"><is><t>Barbara Lynn Gossman</t></is></c></row>' +
  '<row r="4"><c r="F4" t="inlineStr"><is><t>Thyroid carcinoma Hypothyroid</t></is></c></row><row r="5"><c r="F5" t="inlineStr"><is><t>itp htn ckd pvd rta cad</t></is></c><c r="E5"><v>3</v></c></row>' +
  '<row r="7"><c r="D7" t="inlineStr"><is><t>HAH17 A</t></is></c><c r="E7"><v>88</v></c><c r="F7" t="inlineStr"><is><t>Angelina Tokay</t></is></c></row><row r="8"><c r="F8" t="inlineStr"><is><t>ischemic colitis oct 2026</t></is></c></row></sheetData>', ""));
ok("excel: only names with a room are patients; lines under are pmhx", P2.map((p) => p.name).join("|") === "Barbara Lynn Gossman|Angelina Tokay" && P2[0].pmhx.join("; ") === "Thyroid carcinoma Hypothyroid; itp htn ckd pvd rta cad", P2);
ok("comment lines skipped in list", W.parseContacts("# header\n# sign-off: Dr X\nSmith | Cardiology | 250-555-1234").length === 1);
// consult suggestions
const lab = (name, vals, unit, flag) => vals.map((v, i) => ({ resourceType: "Observation", status: "final", code: { text: name }, valueQuantity: { value: v, unit: unit || "" }, effectiveDateTime: new Date(Date.UTC(2026, 10, 15 + i)).toISOString(), interpretation: flag ? [{ coding: [{ code: flag }] }] : [] }));
const obsAll = [].concat(lab("Potassium", [4.1, 6.8], "mmol/L"), lab("Creatinine", [80, 310], "umol/L"), lab("Hemoglobin", [112, 84], "g/L"), lab("Platelets", [140, 32], "10*9/L"), lab("Troponin I hs", [40, 160], "ng/L", "H"), lab("Lactate", [1.2, 4.6], "mmol/L"),
  [{ resourceType: "Observation", status: "final", code: { text: "Blood Culture" }, valueString: "Staphylococcus aureus (MSSA) isolated 2/2 sets", effectiveDateTime: "2026-11-16T10:00:00Z" },
   { resourceType: "Observation", status: "final", code: { text: "Blood Culture" }, valueString: "No growth at 5 days", effectiveDateTime: "2026-11-16T10:00:00Z" }]);
const S1 = W.suggest({ labs: W.summarizeLabs(obsAll), probs: ["Upper GI bleed", "Hypertension"], micro: W.microText(obsAll) });
const svcs = S1.map((x) => x.service);
ok("suggest: ID for S. aureus, nephro for K 6.8 + AKI3, GI for Hb fall with GI bleed, cardiology for rising trop, heme for plt 32, ICU for lactate", ["Infectious diseases", "Nephrology", "Gastroenterology", "Cardiology", "Hematology", "ICU"].every((x) => svcs.includes(x)), S1.map((x) => x.service + ": " + x.problem));
ok("suggest: one card per service, merged", S1.filter((x) => x.service === "Nephrology").length === 1 && /hyperkalemia.* and AKI/.test(S1.find((x) => x.service === "Nephrology").problem));
ok("suggest: urgent first", S1[0].urgent === true && S1[S1.length - 1].urgent === false || S1.every((x) => x.urgent));
const S0 = W.suggest({ labs: W.summarizeLabs([].concat(lab("Potassium", [4.1, 4.4]), lab("Creatinine", [80, 95]), lab("Hemoglobin", [112, 84], "g/L"), lab("Troponin I hs", [4, 6], "ng/L"))), probs: ["Pneumonia"], micro: W.microText(obsAll.slice(-1)) });
ok("suggest: nothing for a stable patient (Hb fall alone, normal trop rise, negative culture)", S0.length === 0, S0);
ok("suggest: g/dL and mg/dL converted", W.suggest({ labs: W.summarizeLabs([].concat(lab("Creatinine", [0.9, 3.2], "mg/dL"))), probs: [] }).some((x) => /AKI/.test(x.problem)));
ok("suggest: problem-list triggers", ["Cauda equina syndrome", "Myasthenia gravis", "Small bowel obstruction"].map((p) => W.suggest({ labs: [], probs: [p] })[0].service).join() === "Neurosurgery,Neurology,General surgery");
const req = "CONSULT REQUEST — Cardiology\nQuestion: rate control?\nContact for call-back: [__]";
const g = W.setGreeting(req, "Dr. Singh");
ok("draft: greeting added above the Stage 1 text", g === "Hello Dr. Singh,\n\n" + req, g);
ok("draft: blank greeting filled, not doubled", W.setGreeting("Hello Dr. ___, please see.", "Lee") === "Hello Dr. Lee, please see.");
const l1 = W.setLabsLine(g, "Labs: K 5.1.", "");
ok("draft: Labs line inserted before call-back, rest untouched", l1 === g.replace("Contact", "Labs: K 5.1.\nContact"), l1);
const l2 = W.setLabsLine(l1, "Labs: K 5.1, Cr 150.", "Labs: K 5.1.");
ok("draft: Labs line updated in place", l2 === l1.replace("K 5.1.", "K 5.1, Cr 150."), l2);
ok("draft: Labs line removed cleanly", W.setLabsLine(l2, "", "Labs: K 5.1, Cr 150.") === g);
ok("edited template: inline Labs replaced, typed text kept", W.setLabsLine("a man with AKI. Labs: pH 7.3. MY NOTE. Could you see him?", "Labs: K 4.", "") === "a man with AKI. Labs: K 4. MY NOTE. Could you see him?");
const cl = W.summarizeLabs([{ code: { text: "Chloride" }, valueQuantity: { value: 101 }, effectiveDateTime: "2026-12-01" }], true);
ok("unrecognised labs kept when listing all", cl.length === 1 && cl[0].key === "Chloride");
// specialist workbook detection
const tab = (name, ...r) => ({ name, rows: Object.fromEntries(r.map((v, i) => [i + 1, Object.fromEntries(v.map((x, j) => ["ABCDEF"[j], x]).filter((c) => c[1]))])) });
const hdr = ["Name", "Specialty", "Phone Number", "Email Address", "Site"];
const sp = W.workbookContacts([tab("Sheet1", hdr, ["Doe, Jane", "Hospitalist", "250-555-0001"], ["Roe", "", "250-555-0001"], ["Poe", "Dermatology"], ["", "Hospitalist on call", "250-555-0002"])]);
ok("workbook: hospitalist, blank service, unknown specialty, shared number and no-phone rows all kept", sp.length === 4 && sp[0].service === "Hospitalist" && sp[1].service === "" && sp[2].service === "Dermatology" && sp[3].cell === "250-555-0002", sp);
ok("workbook: unknown specialty survives a save and reload", W.parseContacts(W.contactLine(sp[2]))[0].service === "Dermatology");
ok("workbook: cell preferred, phone as fallback", W.workbookContacts([tab("x", ["Name", "Phone Number", "Cell"], ["A", "1", "2"], ["B", "3", ""])]).map((c) => c.cell).join() === "2,3");
ok("workbook: patient list with MRN is not a specialist list", W.workbookContacts([tab("List", ["Name", "Service", "MRN"], ["A", "Medicine", "1"]), tab("Pagers", hdr, ["B", "ICU", "2"])]).length === 0);
ok("workbook: patient list without MRN (room / age) is not one either", W.workbookContacts([tab("List", ["Room", "Age", "Name", "Service"], ["1", "80", "A", "Medicine"])]).length === 0);
ok("workbook: Specialists sheet wins", W.workbookContacts([tab("List", ["Name", "MRN", "Phone"], ["A", "1", "9"]), tab("Specialists", hdr, ["B", "ICU", "2"])]).map((c) => c.name).join() === "B");
ok("workbook: tab names", W.sheetNames('<sheets><sheet name="Specialists" sheetId="1" r:id="rId1"/></sheets>', '<Relationship Target="worksheets/sheet1.xml" Id="rId1"/>')["xl/worksheets/sheet1.xml"] === "Specialists");
ok("HaH text", W.hahMessage("female") === "Hey\n\nDo you think she is a good fit for HaH?\nThanks for reviewing.\n\nCheers\nWayne" && /think he is a good/.test(W.hahMessage("male")) && /think they are a good/.test(W.hahMessage("")));
ok("HaH pronoun follows Sex, hand edits kept", W.hahPronoun(W.hahMessage("") + " PS", "male") === W.hahMessage("male") + " PS");
const ph = (heads, vals) => W.sheetContacts({ 1: Object.fromEntries(heads.map((h, i) => ["ABCDEF"[i], h])), 2: Object.fromEntries(vals.map((v, i) => ["ABCDEF"[i], v])) })[0];
const nums = (c) => `${c.cell}/${c.pager}`;
ok("Cell and Pager kept apart, Cell wins over Phone Number", nums(ph(["Name", "Specialty", "Cell", "Pager", "", "Phone Number"], ["A", "ICU", "111-1111", "222-2222", "", "250-555-1234"])) === "111-1111/222-2222");
ok("Phone Number -> Cell when there is no Cell column", nums(ph(["Name", "Specialty", "Phone Number", "Pager"], ["A", "ICU", "250-555-1234", "222-2222"])) === "250-555-1234/222-2222");
ok("(pager) number goes to Pager", nums(ph(["Name", "Specialty", "Phone Number"], ["A", "ICU", "250-413-1234 (Pager)"])) === "/250-413-1234");
ok("only (pager) label: pager column used, cell blank", nums(ph(["Name", "Specialty", "Pager", "Phone Number"], ["A", "ICU", "250-413-9999", "(pager)"])) === "/250-413-9999");
ok("pager-only sheet is still a specialist list", nums(ph(["Name", "Pager"], ["A", "12345"])) === "/12345");
const two = [{ name: "Smith", service: "ICU", cell: "250-555-1111", pager: "12345" }, { name: "Lee", service: "ICU", cell: "", pager: "250-555-2222" }, { name: "Roe", service: "", cell: "250-555-3333", pager: "" }];
ok("list lines round-trip both numbers", JSON.stringify(W.parseContacts(two.map(W.contactLine).join("\n"))) === JSON.stringify(two), W.parseContacts(two.map(W.contactLine).join("\n")));
ok("single-number lines unchanged", W.contactLine(two[2]) === "Roe |  | 250-555-3333" && nums(W.parseContacts("Roe | 250-555-3333")[0]) === "250-555-3333/");
ok("extra non-number column is not a pager", W.parseContacts("Roe\tICU\t250-555-3333\tr@x123.ca")[0].pager === "" && W.parseContacts("Roe\tICU\t250-555-3333\tMain site")[0].pager === "");
ok("pasted header row decides the columns", nums(W.parseContacts("Name\tPager\tCell\nRoe\t12345\t250-555-3333")[0]) === "250-555-3333/12345");
const xml = W.xlsxParts(two)["xl/worksheets/sheet1.xml"], back = W.sheetContacts(W.readSheet(xml, ""));
ok("saved specialists.xlsx reloads with Cell and Pager", /Cell[\s\S]*Pager/.test(xml) && back.map(nums).join() === two.map(nums).join(), back);
const mg = W.mergeContacts([two[2]], [{ name: "Roe", service: "", cell: "250-555-3333", pager: "999-99" }, two[0]]);
ok("merge: missing pager filled, no double", mg.added === 1 && mg.filled === 1 && mg.list.length === 2 && mg.list[0].pager === "999-99", mg);
const vp = W.parseVcards("BEGIN:VCARD\r\nFN:Raj Patel\r\nTEL;type=PAGER:250-555-7777\r\nEND:VCARD")[0];
ok("vcard pager goes to Pager", nums(vp) === "/250-555-7777", vp);
ok("HaH Regards line", W.hahMessage("male", "Ann Lee", "123").startsWith("Hey\n\nRegards to: Ann Lee (MRN: 123)\nDo you think he is"));
ok("HaH blanks omitted", W.hahRegards("Ann", "") === "Regards to: Ann" && W.hahRegards(undefined, "123") === "Regards to: (MRN: 123)" && !/Regards|undefined/.test(W.hahMessage("", "", undefined)));
ok("HaH Regards follows Patient / MRN", ["", "Regards to: A", ""].reduce((x, now) => ({ t: W.hahSetRegards(x.t, x.was, now), was: now }), { t: W.hahMessage("", "B"), was: "Regards to: B" }).t === W.hahMessage(""));
const rep = W.describeSheets([{ name: "Specialists", rows: { 1: { A: "Name", F: "Phone Number" }, 2: { A: "Zed Person", F: "250-555-0000" } } }]);
ok("sheet report: name, headers, rows, no data", /"Specialists": 2 rows, 1 contacts/.test(rep) && rep.includes("F: Phone Number") && !/Zed|0000/.test(rep));
const book = "# mine\nSmith | ICU | 250-555-1111\nLee | Cardiology | 250-555-2222 | 12345";
const u1 = W.setNumber(book, W.parseContacts(book)[0], "pager", "999-888");
ok("edit: pager added to that line only, comment kept", u1.text === "# mine\nSmith | ICU | 250-555-1111 | 999-888\nLee | Cardiology | 250-555-2222 | 12345" && u1.contact.pager === "999-888", u1);
const typed = ["2", "25", "250-555-3333"].reduce((x, v) => W.setNumber(x.text, x.contact, "cell", v), { text: book, contact: W.parseContacts(book)[1] });
ok("edit: typing key by key keeps hitting the same specialist", typed.text === "# mine\nSmith | ICU | 250-555-1111\nLee | Cardiology | 250-555-3333 | 12345", typed);
const gone = W.setNumber(typed.text, typed.contact, "cell", "");
ok("edit: cleared cell stays cleared, pager kept", nums(W.parseContacts(gone.text)[1]) === "/12345", gone);
const driveXml = W.xlsxParts(W.parseContacts(u1.text))["xl/worksheets/sheet1.xml"];
ok("edit: Save to Drive sheet carries the new number", nums(W.sheetContacts(W.readSheet(driveXml, ""))[0]) === "250-555-1111/999-888");
ok("edit: header-row list is rewritten with the new number", W.setNumber("Name\tCell\nRoe\t250-555-3333", { name: "Roe", service: "", cell: "250-555-3333", pager: "" }, "cell", "250-555-4444").text === "Roe |  | 250-555-4444");
ok("edit: specialist no longer in the list changes nothing", W.setNumber(book, { name: "Nobody", service: "", cell: "", pager: "" }, "cell", "1") === null);
console.log(fail ? `\n${fail} FAILED` : "\nall passed"); process.exit(fail ? 1 : 0);
