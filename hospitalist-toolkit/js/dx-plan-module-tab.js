/* The "Toolkit Tab" inside every Dx Plan card (classic script, window.DxModTab + module.exports). Needs js/dx-plan-nav.js.
   map(guideline) -> the clinical menu and, when there is one, the tool for that condition. open(target) shows it: in the toolkit window that is already open
   (the frame's parent, the opener, or a BroadcastChannel reply), else in one named window per tool. Only tool keys and menu names travel: no patient data,
   no guideline text, and nothing is written to localStorage. */
(function (root) {
  "use strict";
  var NAV = root.DxPlanNav || (typeof require === "function" ? require("./dx-plan-nav.js") : null);
  var CHANNEL = "tk-toolkit-tab", WIN = "toolkitTabWin", FEATURES = "width=1240,height=880,resizable=yes,scrollbars=yes";

  /* the clinical menus and their tool keys (as GROUPS in shell.js; tests/test_dxplan_module_tab.js keeps them equal) */
  var DOMAINS = [
    ["Heart & lung", "ecg acls acs chf as echo af ild pleural copd"],
    ["Kidney", "aki lytes hypona acidbase ktx"],
    ["Neuro", "neuro stroke seizure dementia pd ae cryo"],
    ["GI & endo", "liver sbo ibd dm adrenal edr"],
    ["Infection", "abx abxmap hahabx inf covid fever fuo asplenia"],
    ["Onc & heme", "onc tox bsab pc rbc smear g6pd sero"],
    ["Safety", "det ddi supp deprx meds opioid withdrawal pain risk wound cw dx"],
    ["Admit & discharge", "bedflow ed hah hip consult mobility discharge transition dcclinic handouts forms"]
  ].map(function (d) { return { name: d[0], slug: d[0].toLowerCase().replace(/[^a-z]+/g, "-"), keys: d[1].split(" ") }; });

  var LABELS = { ecg: "ECG interpreter", acls: "ACLS", acs: "NSTEMI (ACS)", chf: "Heart failure", as: "Aortic stenosis", echo: "Echo compare", af: "AF (acute illness)", ild: "ILD", pleural: "Pleural effusion", copd: "COPD",
    aki: "AKI", lytes: "Electrolytes", hypona: "Sodium (hypo / hyper)", acidbase: "Acid-base", ktx: "Kidney transplant",
    neuro: "Neuro (non-stroke)", stroke: "Stroke follow-up", seizure: "Seizure", dementia: "Dementia workup", pd: "Parkinson disease", ae: "Autoimmune encephalitis", cryo: "Cryoneurolysis",
    liver: "Liver (cirrhosis)", sbo: "Small bowel obstruction", ibd: "IBD flowsheet", dm: "Diabetes (inpatient)", adrenal: "Adrenal insufficiency", edr: "Eating disorder",
    abx: "Antibiotics", abxmap: "Antibiotic chooser", hahabx: "HaH antibiotics", inf: "Infections by site", covid: "COVID-19", fever: "New fever", fuo: "Fever of unknown origin", asplenia: "Asplenia",
    onc: "Oncology", tox: "Oncology toxicity", bsab: "CRS/ICANS", pc: "Peritoneal carcinomatosis", rbc: "Red cell transfusion", smear: "Peripheral smear", g6pd: "G6PD check", sero: "Autoimmune serology",
    withdrawal: "Withdrawal", hip: "Hip fracture" };

  /* built-in guidelines that do not name a tool in guidelines.json ("tab"): a tool key, or "" plus the menu */
  var BY_ID = { cap: "inf", hap: "inf", aecopd: "copd", cuti: "inf", cellulitis: "inf", adhf: "chf", afrvr: "af", aki: "aki", delirium: "neuro", hyponatremia: "hypona", cirrhosis: "liver",
    seizure: "seizure", sah: "neuro", hypercalcemia: "lytes", "hepatic-encephalopathy": "liver", sbp: "liver", meningitis: "inf", syncope: "ecg", "pleural-effusion": "pleural", adrenal: "adrenal",
    cdiff: "inf", "bowel-obstruction": "sbo", "alcohol-withdrawal": "withdrawal", "dka-hhs": "dm", "hip-fracture": "hip", gbs: "neuro", "cirrhosis-ascites": "liver", "post-renal-aki": "aki",
    "flash-pulmonary-edema": "chf", "drug-aki": "aki" };
  var DOMAIN_BY_ID = { vte: "Heart & lung", dvt: "Heart & lung", asthma: "Heart & lung", pericarditis: "Heart & lung", "htn-emergency": "Heart & lung", "cardiogenic-shock": "Heart & lung",
    "renal-colic": "Kidney", ugib: "GI & endo", cholecystitis: "GI & endo", diverticulitis: "GI & endo", cholangitis: "GI & endo", pancreatitis: "GI & endo", typhlitis: "GI & endo", choledocholithiasis: "GI & endo",
    "febrile-neutropenia": "Infection", gout: "Infection", "sickle-cell": "Onc & heme", palliative: "Admit & discharge" };
  /* pasted and drafted plans: a tool named by words in the title or keywords */
  var WORDS = [["ae", /autoimmune[^,]*encephalitis|limbic|nmda/i], ["stroke", /\bstroke\b|\btia\b/i], ["seizure", /seizure|epilep/i], ["pd", /parkinson/i], ["dementia", /dementia/i],
    ["chf", /heart failure|\bchf\b/i], ["af", /atrial (?:fibrillation|flutter)/i], ["acs", /nstemi|stemi|acute coronary/i], ["copd", /\bcopd\b/i], ["pleural", /pleural/i], ["ild", /interstitial lung/i],
    ["aki", /acute kidney|\baki\b/i], ["hypona", /natr[ae]?emia/i], ["lytes", /kal[ae]?emia|calc[ae]?emia|magnes|phosphat/i], ["liver", /cirrho|hepatic/i], ["ibd", /crohn|ulcerative colitis/i],
    ["sbo", /bowel obstruction/i], ["dm", /diabet|ketoacidosis/i], ["covid", /covid/i], ["fuo", /unknown origin/i], ["asplenia", /asplen/i], ["withdrawal", /withdrawal/i], ["hip", /hip fracture/i]];
  var BY_SYSTEM = { cp: "Heart & lung", renal: "Kidney", neuro: "Neuro", gi: "GI & endo", id: "Infection", heme: "Onc & heme", other: "Admit & discharge" };

  function domainOf(key) { return DOMAINS.filter(function (d) { return d.keys.indexOf(key) >= 0; })[0] || null; }
  function byName(name) { return DOMAINS.filter(function (d) { return d.name === name; })[0]; }
  /* -> { domain, slug, tool ("" when the menu has no tool for it), label } */
  function map(g) {
    var id = String((g && g.id) || ""), tool = "", domain = "";
    if (g && domainOf(g.tab)) tool = g.tab;
    else if (BY_ID.hasOwnProperty(id)) tool = BY_ID[id];
    else if (DOMAIN_BY_ID.hasOwnProperty(id)) domain = DOMAIN_BY_ID[id];
    else {
      var text = [g && g.name].concat((g && g.aliases) || [], (g && g.keywords) || []).join(", ");
      var hit = WORDS.filter(function (w) { return w[1].test(text); })[0];
      if (hit) tool = hit[0];
    }
    var d = tool ? domainOf(tool) : byName(domain || BY_SYSTEM[NAV.systems(g || {})[0]] || "Admit & discharge");
    return { domain: d.name, slug: d.slug, tool: tool, label: tool ? LABELS[tool] || tool : "" };
  }

  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  /* the card body: the guideline and the toolkit tab as two tabs */
  function tabs(g, planHtml, toolkit) {
    var m = map(g), id = esc(g.id);
    var tab = function (key, label, on) { return '<button type="button" role="tab" data-modtab="' + key + '" aria-selected="' + on + '">' + esc(label) + "</button>"; };
    var go = function (tool, label, main) { return '<button type="button"' + (main ? ' class="act"' : "") + ' data-openmod="' + id + '" data-domain="' + m.slug + '" data-tool="' + tool + '">' + esc(label) + "</button>"; };
    return '<div class="modTabs" role="tablist">' + tab("plan", "Guideline", !toolkit) + tab("tool", "Toolkit Tab \u00b7 " + m.domain, !!toolkit) + "</div>" +
      '<div data-modpane="plan" role="tabpanel"' + (toolkit ? " hidden" : "") + ">" + planHtml + "</div>" +
      '<div data-modpane="tool" role="tabpanel"' + (toolkit ? "" : " hidden") + ' data-export="false">' +
      '<div class="modPath">' + esc(m.domain) + (m.tool ? " \u203a " + esc(m.label) : "") + "</div>" +
      (m.tool ? "" : '<div class="src">No dedicated tool for this guideline. Open the ' + esc(m.domain) + " menu to choose one.</div>") +
      '<div class="actions">' + (m.tool ? go(m.tool, "Open " + m.label, true) : "") + go("", "Open " + m.domain + " menu", !m.tool) + "</div>" +
      '<div class="modMsg" role="status"></div></div>';
  }

  /* ---------- showing the tool ---------- */
  function query(t) { return "?complete=1&source=dxplan&tab=" + encodeURIComponent(t.slug) + (t.tool ? "&tool=" + encodeURIComponent(t.tool) : ""); }   // complete=1: without it fhirclient takes the pop-up for its sign-in window and closes it
  function url(t) { return "../../index.html" + query(t); }
  function name(t) { return WIN + "_" + (t.tool || t.slug); }

  var channel = null, shell = "", waiting = {}, seq = 0;
  function listen() {
    if (channel || !root.BroadcastChannel || !root.document) return;
    channel = new root.BroadcastChannel(CHANNEL);
    channel.onmessage = function (e) {
      var m = e.data || {};
      if (m.t === "here") shell = m.id;
      else if (m.t === "bye" && shell === m.id) { shell = ""; channel.postMessage({ t: "ping" }); }
      else if (m.t === "done" && waiting[m.req]) { var f = waiting[m.req]; delete waiting[m.req]; f(!!m.ok); }
    };
    channel.postMessage({ t: "ping" });
  }
  /* a toolkit window this page can call directly: the frame's parent, the window that opened the pop-out, or theirs */
  function directShell() {
    var seen = [], add = function (get) { try { var w = get(); if (w && w !== root && !w.closed && seen.indexOf(w) < 0) seen.push(w); } catch (e) {} };
    add(function () { return root.parent; }); add(function () { return root.opener; }); add(function () { return root.opener.parent; }); add(function () { return root.opener.opener; });
    for (var i = 0; i < seen.length; i++) { try { if (typeof seen[i].tkShowTool === "function") return seen[i]; } catch (e) {} }
    return null;
  }
  function patientOf(w) { try { var s = w.sessionStorage; return (JSON.parse(s.getItem(JSON.parse(s.getItem("SMART_KEY")))) || {}).tokenResponse.patient || ""; } catch (e) { return ""; } }
  function openWindow(t, say) {
    var w = root.open("", name(t), FEATURES);
    if (!w) { say("Pop-up blocked \u2014 allow pop-ups for this site, then press the button again."); return; }
    try {
      var mine = patientOf(root), shown = w.location.href !== "about:blank" && typeof w.show === "function" && (!t.tool || w.__tkTab === t.tool);
      if (!shown || (mine && patientOf(w) !== mine)) {   // same tool and patient already there: only focus, so nothing typed in it is lost
        if (mine) { w.sessionStorage.clear(); for (var i = 0; i < root.sessionStorage.length; i++) { var k = root.sessionStorage.key(i); w.sessionStorage.setItem(k, root.sessionStorage.getItem(k)); } }
        w.location.replace(new root.URL(url(t), root.location.href).href);
      } else if (!t.tool && typeof w.tkShowTool === "function") w.tkShowTool("", t.slug);
    } catch (e) { root.open(url(t), name(t), FEATURES); }
    try { w.focus(); } catch (e) {}
    say("Opened in its own window.");
  }
  function open(t, say) {
    say = say || function () {};
    var done = "Switched the open Toolkit window to " + (t.tool ? LABELS[t.tool] || t.tool : "the " + t.domain + " menu") + ".";
    var direct = directShell();
    if (direct) {
      try { if (direct.tkShowTool(t.tool, t.slug)) { try { direct.focus(); } catch (e) {} say(done); return; } } catch (e) {}
    }
    if (channel && shell) {
      var req = Date.now().toString(36) + "-" + (++seq), to = shell;
      var timer = root.setTimeout(function () { delete waiting[req]; if (shell === to) shell = ""; openWindow(t, say); }, 500);   // closed without saying so
      waiting[req] = function (ok) { root.clearTimeout(timer); if (ok) say(done + " Bring that window forward."); else openWindow(t, say); };
      channel.postMessage({ t: "show", to: to, req: req, tool: t.tool, domain: t.slug });
      return;
    }
    openWindow(t, say);
  }

  var api = { CHANNEL: CHANNEL, WIN: WIN, FEATURES: FEATURES, DOMAINS: DOMAINS, map: map, tabs: tabs, url: url, name: name, open: open };
  root.DxModTab = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else listen();
})(typeof window !== "undefined" ? window : globalThis);
