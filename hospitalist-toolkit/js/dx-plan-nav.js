/* Dx Plan selector (classic script, no DOM: window.DxPlanNav + module.exports). Needs js/dx-plan.js.
   System groups, the compact filter, and the Recent / Pinned row (stored in this browser only: ids, never patient data). */
(function (root) {
  "use strict";
  var DP = root.DxPlan || (typeof require === "function" ? require("./dx-plan.js") : null);
  var KEY = "dxplan_nav_v1", MAX = 6;
  var SYSTEMS = [["cp", "Cardiopulm"], ["id", "ID"], ["gi", "GI/Endo"], ["renal", "Renal/Lytes"], ["neuro", "Neuro"], ["heme", "Onc/Heme"], ["other", "Other"]];
  /* plans that name their toolkit tab (guidelines.json "tab") are listed under that tab's menu */
  var BY_TAB = {};
  [["cp", "ecg acls acs as echo ild"], ["renal", "lytes hypona acidbase ktx aki"], ["neuro", "neuro stroke dementia pd ae cryo"], ["gi", "liver ibd dm edr"],
    ["id", "abx abxmap hahabx inf covid fever fuo asplenia"], ["heme", "onc tox bsab pc rbc smear g6pd sero"]].forEach(function (m) { m[1].split(" ").forEach(function (k) { BY_TAB[k] = m[0]; }); });
  /* built-in ids; the first system is where the plan is listed under "All" */
  var BY_ID = { cap: "id cp", hap: "id cp", aecopd: "cp", cuti: "id renal", cellulitis: "id", adhf: "cp", afrvr: "cp", vte: "cp", aki: "renal", delirium: "neuro", ugib: "gi", hyponatremia: "renal",
    cirrhosis: "gi", cholecystitis: "gi id", diverticulitis: "gi id", cholangitis: "gi id", seizure: "neuro", asthma: "cp", sah: "neuro", pericarditis: "cp", "renal-colic": "renal",
    "febrile-neutropenia": "id", hypercalcemia: "renal", "hepatic-encephalopathy": "gi neuro", sbp: "gi id", meningitis: "id neuro", "sickle-cell": "other", gout: "id other", syncope: "cp neuro",
    "pleural-effusion": "cp id", adrenal: "other renal", "htn-emergency": "cp",
    cdiff: "id gi", pancreatitis: "gi", "bowel-obstruction": "gi", "alcohol-withdrawal": "neuro other", "dka-hhs": "renal other", "hip-fracture": "other", gbs: "neuro", "cirrhosis-ascites": "gi",
    typhlitis: "gi id", "post-renal-aki": "renal", choledocholithiasis: "gi", "cardiogenic-shock": "cp", "flash-pulmonary-edema": "cp", "drug-aki": "renal", dvt: "cp", palliative: "other" };
  /* pasted and drafted plans: by words in the title and keywords */
  var WORDS = [
    ["cp", /heart|cardi|coronar|stemi|nstemi|angina|arrhythm|fibrillation|flutter|syncope|hypertensi|aortic|copd|asthma|pneum|pleural|pulmonary|respiratory|embol|thrombo|hypox/i],
    ["id", /sepsis|septic|infection|bacter|itis\b.*infect|pneumonia|cellulitis|abscess|osteomyelitis|endocarditis|meningitis|uti\b|pyelo|febrile|difficile|covid|influenza|tubercul/i],
    ["gi", /liver|hepat|cirrho|gastr|bowel|colitis|pancreat|biliary|cholecyst|cholang|diverticul|ascites|crohn|\bgi\b|ileus|obstruction.*bowel/i],
    ["renal", /kidney|renal|aki\b|ckd|dialysis|natr|kal[ae]?emia|calc[ae]mia|magnes|phosph|electrolyte|acidosis|alkalosis|nephr/i],
    ["neuro", /stroke|tia\b|seizure|epilep|delirium|encephal|hemorrhage.*(?:brain|intracran|subarach)|parkinson|dementia|neuro|headache|guillain|myasthenia/i]];
  function systems(g) {
    if (BY_TAB[g.tab]) return [BY_TAB[g.tab]];
    if (BY_ID[g.id]) return BY_ID[g.id].split(" ");
    var text = [g.name].concat(g.aliases || [], g.keywords || []).join(" ");
    var hit = WORDS.filter(function (w) { return w[1].test(text); }).map(function (w) { return w[0]; });
    return hit.length ? hit : ["other"];
  }
  var byName = function (a, b) { return a.name.localeCompare(b.name); };
  /* -> [{ key, label, items }] for the filter text and pill. "All" lists each plan once; a system pill lists every plan that belongs to it. */
  function groups(list, q, pill) {
    var hits = DP.norm(q) ? DP.search(list, q) : (list || []).slice();
    return SYSTEMS.map(function (s) {
      var key = s[0];
      if (pill && pill !== "all" && pill !== key) return null;
      var items = hits.filter(function (g) { var m = systems(g); return pill && pill !== "all" ? m.indexOf(key) >= 0 : m[0] === key; }).sort(byName);
      return items.length ? { key: key, label: s[1], items: items } : null;
    }).filter(Boolean);
  }

  var ids = function (a) { return (Array.isArray(a) ? a : []).filter(function (x, i, all) { return typeof x === "string" && x && all.indexOf(x) === i; }); };
  function read() { var d = null; try { d = JSON.parse(root.localStorage.getItem(KEY) || "null"); } catch (e) {} return { pinned: ids(d && d.pinned).slice(0, MAX), recent: ids(d && d.recent).slice(0, MAX) }; }
  function write(d) { try { root.localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; } }
  /* pin or unpin -> false when the row is already full of pins */
  function togglePin(id) {
    var d = read(), at = d.pinned.indexOf(id);
    if (at >= 0) d.pinned.splice(at, 1); else if (d.pinned.length >= MAX) return false; else d.pinned.push(id);
    return write(d);
  }
  function touch(id) { var d = read(); d.recent = [id].concat(d.recent.filter(function (x) { return x !== id; })).slice(0, MAX); write(d); }
  /* pins first (in the order pinned), then the most recently used, six in all; plans that no longer exist are skipped */
  function row(list) {
    var d = read(), by = {}; (list || []).forEach(function (g) { by[g.id] = g; });
    return ids(d.pinned.concat(d.recent)).filter(function (id) { return by[id]; }).slice(0, MAX).map(function (id) { return { g: by[id], pinned: d.pinned.indexOf(id) >= 0 }; });
  }

  var api = { KEY: KEY, MAX: MAX, SYSTEMS: SYSTEMS, systems: systems, groups: groups, row: row, togglePin: togglePin, touch: touch, pinned: function () { return read().pinned; } };
  root.DxPlanNav = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
