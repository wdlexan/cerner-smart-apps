/* node tests/test_palliative_eol.js  (from hospitalist-toolkit/) - palliative / EOL pearl, Follow-Up Needed lines, To-do text, reference template */
const CP = require("../js/clinical-pearls.js"), FU = require("../js/followup-needed.js"), T = require("../js/diagnosis-templates.js");
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (c || !x ? "" : "  -> " + x)); };
CP._reset();
const P = t => CP.evaluateText(t).find(x => x.id === "palliative_eol_workflow");
["Metastatic pancreatic ca, palliative approach", "Plan P submitted", "MOST M1 on file", "MOST M2", "going to hospice", "end-of-life care", "End of life, comfort care", "EOL discussion"].forEach(t => ok("fires: " + t, !!P(t)));
["CHF, diuresing", "no palliative care needed", "hospice not indicated", "Full code, MOST M3", "eolian"].forEach(t => ok("silent: " + t, !P(t)));
const r = P("palliative, hospice planning");
ok("severity set (shows in Safety only and Full)", r && r.severity && r.severity.level === "base");
ok("pearl: life-limiting only, RJH/VGH/SPH switchboard, CPOE at RJH & VGH, PORT + barriers",
  /life-limiting/.test(r.pearl) && /RJH \/ VGH \/ SPH via switchboard/.test(r.pearl) && /CPOE referral at RJH and VGH/.test(r.pearl) && /PORT/.test(r.pearl) && /isolation, poverty, housing insecurity, substance use, mental health/.test(r.pearl));
ok("action: Plan P + unit fax, 24h, Discharge tab / template", /unit fax/.test(r.action) && /at least 24h before discharge/.test(r.action) && /Discharge tab/.test(r.action) && /South Island Palliative & EOL Guide/.test(r.action));
ok("29 built-in pearls", CP.BUILTIN_PEARLS.length === 29);

const pt = o => Object.assign({ admission: { problems: [], oneLiner: "", summary: "", raw: "" }, notes: [], tasks: [] }, o);
const lines = p => FU.scan(p).items.map(x => x.text);
ok("no palliative context -> no lines", FU.palliative(pt({ reason: "CHF" })).hit === false && lines(pt({ reason: "CHF" })).length === 0);
ok("negated -> no lines", !FU.palliative(pt({ reason: "no palliative care needed" })).hit);
const home = FU.palliative(pt({ reason: "End of life, expected death at home, lives in Sooke" }));
ok("home EOL + Sooke: 4 home lines + Sooke routing only", home.paths.join() === "home" && home.region === "sooke" && home.lines.length === 5 && /^Sooke:/.test(home.lines[4]) && /250-642-6761/.test(home.lines[4]));
ok("home lines: order set, duplicate Rx, >=24h, pass syringes, death form, MOST", /Community EOL Order Set/.test(home.lines[0]) && /duplicate Rx/.test(home.lines[0]) && /at least 24h/.test(home.lines[1]) && /pass/.test(home.lines[1]) && /SC line start/.test(home.lines[1]) && /Expected Death in the Home/.test(home.lines[2]) && /print MOST/.test(home.lines[3]));
const vic = FU.palliative(pt({ reason: "Hospice referral, MOST M2, from Saanich" }));
ok("hospice: 5 lines, no regional routing", vic.paths.join() === "hosp" && vic.lines.length === 5 && /MRP completes the Referral form only/.test(vic.lines[0]) && vic.lines.some(l => /18 beds/.test(l) && /no MD-to-MD/.test(l)) && vic.lines.some(l => /Ayre Manor Sooke \(2 beds/.test(l)) && vic.lines.some(l => /Saanich Peninsula PCU/.test(l)) && vic.lines.some(l => /LTC liaison/.test(l)));
const prog = FU.palliative(pt({ reason: "Palliative, prognosis 6-12 months, Victoria" }));
ok("6-12 mo: Plan P, CHS, MOST + Victoria routing", prog.paths.join() === "prog" && prog.lines.length === 4 && /Plan P/.test(prog.lines[0]) && /unit fax # \[__\]/.test(prog.lines[0]) && /CHS/.test(prog.lines[1]) && /update MOST/.test(prog.lines[2]) && /250-370-8715/.test(prog.lines[3]));
const home2 = FU.palliative(pt({ reason: "Palliative, die at home" }));
ok("region unknown -> all three routings", home2.lines.length === 7 && /Remainder of Island/.test(home2.lines[6]));
ok("undecided pathway -> one line", FU.palliative(pt({ reason: "palliative care involved" })).lines.length === 1);
const full = FU.scan(pt({ reason: "Hospice referral" })).items.find(x => /Ayre Manor/.test(x.text));
ok("scan keeps full wording (no clip) and tags Palliative", full && !/…/.test(full.text) && /\(Palliative\)$/.test(full.text));
ok("format strips the source tag", FU.format(FU.scan(pt({ reason: "Hospice referral" })).items).every(l => !/\(Palliative\)/.test(l)));
ok("no patient identifiers in lines", !FU.palliative(pt({ reason: "John Smith MRN 123, hospice" })).lines.some(l => /John|Smith|123/.test(l)));
ok("To-do text by pathway", /^Palliative home EOL/.test(FU.palTodo(pt({ reason: "end of life, die at home" }))) && /Hospice Bed Request/.test(FU.palTodo(pt({ reason: "hospice" }))) && /prognosis 6–12/.test(FU.palTodo(pt({ reason: "palliative 6-12 months" }))) && FU.palTodo(pt({ reason: "CHF" })) === "");

const t = T.DIAGNOSIS_TEMPLATES.find(x => x.id === "palliative_eol_guide");
ok("template exists, planOnly, bullets only", t && t.planOnly && t.body.split("\n").every(l => l.startsWith("- ")) && !/\[__\]/.test(t.body));
ok("template: PRT details", /PRT \(Palliative Response Team\): 24\/7 nurse \+ counsellor \+ drug kit \+ MD on call; MOST M3 or less/.test(t.body) && /Saanich Peninsula to the bottom of the Malahat to Westshore, excluding Sooke/.test(t.body) && /3-5 day crisis stabilization/.test(t.body));
ok("template: community can / cannot", /continuous SC infusions, home O2/.test(t.body) && /1 week/.test(t.body) && /IV fluids, IV meds or central lines \(Hospital at Home is the exception/.test(t.body) && /MOST C2 acute care/.test(t.body) && /24\/7 in-home nursing/.test(t.body));
ok("template keywords valid", t.keywords.every(k => /^[A-Za-z0-9]/.test(k) && /[A-Za-z0-9]$/.test(k)));
process.exit(fail ? 1 : 0);
