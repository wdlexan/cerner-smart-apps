/* node tests/test_mrp_agreements.js - MRP & Consultation Agreements rules engine (js/mrp-agreements.js) */
const M = require("../js/mrp-agreements.js");
let fail = 0;
const eq = (n, g, w) => { const o = JSON.stringify(g) === JSON.stringify(w); if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + (o ? "" : ", want " + JSON.stringify(w))); };
const THU = new Date("2026-12-10T12:00:00"), FRI = new Date("2026-12-11T12:00:00"), MON = new Date("2026-12-07T12:00:00");
const ev = (text, site, labs, now) => M.evaluate({ text, labs }, site || "VGH", now || MON).matches;
const one = (text, id, site, labs, now) => ev(text, site, labs, now).find(m => m.id === id);
const badge = (text, id, site, labs, now) => { const m = one(text, id, site, labs, now); return m ? m.badge : null; };

eq("9 agreements stored", M.AGREEMENTS.length, 9);
eq("nsx checklist has 10 numbered items", M.CHECKLISTS.nsx.items.filter(i => !i.startsWith("(")).length, 10);
eq("no keywords: nothing", ev("pneumonia, afebrile"), []);

// Oncology
eq("onc non-cancer-therapy = house", badge("Lung cancer, admitted with pneumonia", "onc"), "house");
eq("onc therapy needed = specialist", badge("Lymphoma, needs chemo tomorrow", "onc"), "specialist");
eq("onc immunotherapy = conditional", badge("on pembrolizumab with diarrhea", "onc"), "conditional");
eq("onc VGH->RJH alert only at VGH", [one("Lymphoma, direct admit from clinic", "onc", "VGH").alerts.length, one("Lymphoma, direct admit from clinic", "onc", "RJH").alerts.length], [1, 0]);
eq("onc BC Cancer line shows [__] placeholder", M.bannerHtml(M.evaluate({ text: "Lymphoma, direct admit" }, "VGH"), true).includes("[__]"), true);

// Ortho
eq("ortho operative = specialist", badge("hip fracture, ORIF tomorrow", "ortho"), "specialist");
eq("ortho hip co-managed alert", one("hip fracture, ORIF tomorrow", "ortho").alerts.some(a => /co-managed/.test(a)), true);
eq("ortho non-op = conditional", badge("pelvic ring fracture, non-operative", "ortho"), "conditional");
eq("ortho no *7 flagged", one("pelvic ring fracture, non-operative", "ortho").alerts[0].startsWith("No Ortho *7"), true);

// OB
eq("OB 28 wk bleeding VGH = redirect", badge("pregnant 28 weeks with vaginal bleeding", "ob", "VGH"), "redirect");
eq("OB 21 wk bleeding RJH = conditional", badge("pregnant 21 weeks with vaginal bleeding", "ob", "RJH"), "conditional");
eq("OB 21 wk bleeding VGH = redirect", badge("pregnant 21 weeks with vaginal bleeding", "ob", "VGH"), "redirect");
eq("OB 24 wk bleeding RJH = redirect", badge("pregnant 24 weeks with vaginal bleeding", "ob", "RJH"), "redirect");
eq("OB 30 wk medical = house", badge("G2P1 30 wks gestation, pneumonia", "ob"), "house");
eq("OB GA unknown = conditional", badge("pregnant, cellulitis", "ob"), "conditional");
eq("OB gyne pager", one("gynecology consult for ovarian torsion", "ob").reasons[0].includes("236-896-0508"), true);

// Neurosurgery
eq("nsx stable = conditional", badge("subdural hematoma, stable", "nsx"), "conditional");
eq("nsx DOAC + <72h = specialist", badge("subdural, on apixaban, discharge tomorrow", "nsx"), "specialist");
eq("nsx GCS declining flagged", one("subdural, GCS declining", "nsx").alerts[0].includes("deterioration"), true);

// Neurology
eq("neuro tPA = specialist", badge("stroke s/p tPA", "neuro"), "specialist");
eq("neuro young unstable = specialist", badge("45 yo stroke, worsening deficits", "neuro"), "specialist");
eq("neuro old unstable stays house", badge("80 yo stroke, worsening deficits", "neuro"), "house");
eq("neuro posterior fossa = specialist", badge("cerebellar infarct, posterior fossa", "neuro"), "specialist");
eq("neuro high-risk TIA ABCD2 5", badge("TIA ABCD2 5", "neuro"), "specialist");
eq("neuro CEA TIA = house", badge("TIA awaiting CEA", "neuro"), "house");
eq("neuro ICH = house", badge("spontaneous ICH", "neuro"), "house");
eq("neuro seizure = house", badge("new seizure", "neuro"), "house");
eq("neuro SRAU alert", one("TIA, SRAU direct admit", "neuro").alerts.length, 1);

// GIM
eq("gim sepsis = specialist", badge("sepsis from pneumonia", "gim"), "specialist");
eq("gim DKA mild stays unmatched reason", one("DKA, pH 7.35, HCO3 18", "gim").reasons[0].startsWith("DKA: GIM MRP if beyond mild"), true);
eq("gim DKA moderate", one("DKA pH 7.1", "gim").reasons[0].startsWith("DKA beyond mild"), true);
eq("gim Thursday alert", one("sepsis", "gim", "VGH", null, THU).alerts.some(a => /Thursday/.test(a)), true);
eq("gim Friday alert", one("sepsis", "gim", "VGH", null, FRI).alerts.some(a => /Friday/.test(a)), true);
eq("gim instability only = conditional", badge("BP 80/40", "gim"), "conditional");
eq("gim lactate from chart labs", badge("fever", "gim", "VGH", [{ name: "Lactate", value: "5.1" }]), "conditional");

// GI
eq("GI unstable UGIB specialist", badge("melena, BP 82/50", "gi"), "specialist");
eq("GI stable UGIB house", badge("melena, BP 130/80, Hb 110", "gi"), "house");
eq("GI RJH label CTU", one("melena, BP 82/50", "gi", "RJH").mrp, "GI / CTU MRP");
eq("GI IBD flare specialist", badge("Crohn flare", "gi"), "specialist");
eq("GI EtOH hepatitis house", badge("EtOH hepatitis", "gi"), "house");
eq("GI severe pancreatitis specialist", badge("severe pancreatitis", "gi"), "specialist");
eq("GI cholangitis conditional", badge("cholangitis", "gi"), "conditional");
eq("GI severe C diff alert", one("C. diff, severe colitis", "gi").alerts.some(a => /Gen/.test(a)), true);

// Gen Surg
eq("surg likely OR specialist", badge("appendicitis, going to OR", "surg"), "specialist");
eq("surg non-op house", badge("diverticulitis, poor surgical candidate", "surg"), "house");
eq("surg trauma specialist", badge("polytrauma after MVC", "surg"), "specialist");
eq("surg undecided conditional", badge("small bowel obstruction", "surg"), "conditional");

// Eating disorder gates
const ed = one("anorexia nervosa, HR 38, QTc 470 ms, K 2.5, Na 130, glucose 3.5, temp 34.8, no syncope, PO4 0.6, HCO3 38", "ed");
eq("ED VGH GIM MRP", ed.mrp.startsWith("GIM MRP"), true);
eq("ED hits", ed.gates.filter(g => g.status === "hit").map(g => g.id), ["qtc", "brady", "k", "hco3", "glu", "temp"]);
eq("ED no syncope ignored", ed.gates.find(g => g.id === "syncope").status, "na");
eq("ED transfer blocked alert", ed.alerts[0].startsWith("House transfer (day 7-10) BLOCKED"), true);
const ed2 = one("anorexia, K 3.8, Na 138, QTc 420, HR 55, PO4 0.9, glucose 5.0, temp 36.5, HCO3 26", "ed", "RJH");
eq("ED RJH CTU", ed2.mrp.startsWith("CTU MRP"), true);
eq("ED clear gates", ed2.gates.filter(g => g.status === "hit").length, 0);
eq("ED chart labs beat note text", one("anorexia, K 3.0", "ed", "VGH", [{ name: "Potassium", value: "2.4" }]).gates.find(g => g.id === "k").value, "K 2.4");
eq("ED orthostatics", one("anorexia, orthostatic HR rise 45", "ed").gates.find(g => g.id === "orthostatic").status, "hit");
eq("ED temp Fahrenheit converted", one("anorexia, temp 94.0", "ed").gates.find(g => g.id === "temp").status, "hit");
eq("ED missing = [__]", one("anorexia", "ed").gates.find(g => g.id === "k").value, "[__]");

// Search / site filter / insert / render
eq("search cfau", M.search("cfau", "", "VGH").map(r => r.agreement.id), ["ob"]);
eq("search specialty + site rules", M.search("", "ed", "RJH")[0].rules.length, 3);
eq("search site VGH ed rules", M.search("", "ed", "VGH")[0].rules.length, 3);
eq("search Both keeps all", M.search("", "ed", "Both")[0].rules.length, 4);
eq("RJH hides VGH-only onc line", M.search("", "onc", "RJH")[0].rules.length, 3);
eq("insert nsx checklist", M.insertText("nsx", null, "VGH").includes("[ ] 10. Re-consult triggers documented"), true);
eq("insert ed includes gates", M.insertText("ed", ed, "VGH").includes("[X] K < 2.7: K 2.5"), true);
eq("banner escapes + button", M.bannerHtml(M.evaluate({ text: "anorexia K 2.4" }, "VGH"), true).includes("mrpInsert('ed')"), true);
eq("empty banner", M.bannerHtml({ site: "VGH", matches: [] }, false).includes("Paste an admission note"), true);
eq("no PHI fields in output keys", Object.keys(ed).sort(), ["alerts", "badge", "badgeInfo", "consult", "contacts", "gates", "id", "lists", "mrp", "name", "reasons"]);
console.log(fail ? fail + " FAILED" : "all passed");
process.exit(fail ? 1 : 0);
