/* node tests/test_round_problems_popout.js - Active problems: stacked plan text, half-width pop-out window, two-way sync */
const fs = require("fs");
const html = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
let fail = 0;
const ok = (n, c) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n); };
const view = html.slice(html.indexOf("VIEWS.problems=function"), html.indexOf("/* ---- Rounding workflow features: UI wiring"));
const rowEnd = view.indexOf("${X('admission.problems',i)}</div>");
const planAt = view.indexOf("'plan',x.plan");
const courseAt = view.indexOf("'course',x.course");
ok("plan input is no longer inside the title row", planAt > rowEnd && rowEnd > 0);
ok("plan sits in its own full-width block above the Course box", /class="probplan"/.test(view) && planAt < courseAt);
ok("title row keeps status, problem, PMHx and remove controls", /'status'/.test(view.slice(0, rowEnd)) && /'text',x\.text/.test(view.slice(0, rowEnd)) && /pmhxPromote/.test(view.slice(0, rowEnd)));
ok("plan block is full width in CSS", /\.probplan input\{width:100%\}/.test(html));
ok("header has a Pop out button that does not toggle the section", /class=\\"sm probpop|class="sm probpop/.test(view) && /event\.preventDefault\(\);event\.stopPropagation\(\);probPopOpen\(\)/.test(view));
// window features: run the real function with the real NotePop module and a fake top window
const NotePop = require("../js/note-popout.js");
const fn = html.slice(html.indexOf("function probPopFeatures"), html.indexOf("function probPopOpen"));
const feat = (aw, ah) => { const top = { screen: { availWidth: aw, availHeight: ah, availLeft: 0, availTop: 0 }, innerWidth: 1, innerHeight: 1 };
  return new Function("noteTopWin", "window", fn + "; return probPopFeatures();")(() => top, { NotePop }); };
ok("half the screen width, 92% height", /width=960,height=994,/.test(feat(1920, 1080)));
ok("never narrower than 480", /width=480,/.test(feat(600, 800)));
ok("resizable + scrollbars", /resizable=yes,scrollbars=yes$/.test(feat(1920, 1080)));
ok("one shared bottom-right window (named, re-pointed per patient)", /hospitalist_problems_popout/.test(html) && /NotePop\.launchShared\(/.test(html));
ok("pop-out URL carries patient id", /\?pop=problems&pid=/.test(html) && /const curP=\(\)=>S\.patients\.find\(p=>p\.id===\(POP\|\|S\.cur\)\)/.test(html));
ok("pop-out window renders only the problems view", /if\(POP\)\{probPopRender\(\);return;\}/.test(html));
ok("storage event reloads the notebook in both windows", /window\.addEventListener\('storage'[\s\S]*stoApply/.test(html) && /function stoApply\(\)\{load\(\)/.test(html));
ok("no redraw while typing", /stoTyping\(\)\)\{stoPend=true/.test(html));
process.exit(fail ? 1 : 0);
