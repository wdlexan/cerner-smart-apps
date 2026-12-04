/* 24-Hour Clinical Decline Watchlist: matching, banner and rules editor. Classic script: window.DW + module.exports (matching helpers only under Node).
   Rules come from js/decline-rules.js (localStorage 'tk_decline_watch_rules_v1'). Wiring is in tools/round/index.html (block "24h Decline Watch").
   Data priority: a vital / lab from the chart (FHIR Observations, then the notebook's pasted labs) is used first; the pasted admission note is the fallback for any value the chart lacks.
   Keywords inside a negation ("no melena", "denies hematemesis") are ignored. A threshold fires when ANY value of that kind found in the admission note meets it (worst case).
   Unverified decision support: check local protocols. */
(function (root) {
  "use strict";
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var rx = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  // canonical variable -> aliases (text), plausible range (junk is ignored), chart (LOINC codes + display-name regex)
  var VARS = {
    SBP: { alias: ["SBP", "systolic"], r: [40, 300], loinc: ["8480-6"], name: /systolic/i },
    MAP: { alias: ["MAP", "mean arterial pressure"], r: [30, 200], loinc: ["8478-0"], name: /mean (?:arterial|blood) pressure|\bMAP\b/i },
    HR: { alias: ["HR", "heart rate", "pulse"], r: [20, 250], loinc: ["8867-4"], name: /heart rate|pulse rate/i },
    RR: { alias: ["RR", "resp rate", "respiratory rate"], r: [4, 70], loinc: ["9279-1"], name: /respiratory rate|resp rate/i },
    SpO2: { alias: ["SpO2", "O2 sat", "O2 saturation", "oxygen saturation", "sats"], r: [50, 100], loinc: ["59408-5", "2708-6"], name: /spo2|oxygen saturation|o2 sat/i },
    Na: { alias: ["Na", "sodium"], r: [90, 190], loinc: ["2951-2", "2947-0"], name: /^\s*(?:sodium|na)\b/i },
    K: { alias: ["K", "potassium"], r: [1.5, 10], loinc: ["2823-3", "6298-4"], name: /^\s*(?:potassium|k)\b/i },
    Cr: { alias: ["Cr", "creatinine"], r: [20, 2000], loinc: ["2160-0", "38483-4"], name: /^\s*(?:creatinine|cr)\b(?!.*(?:clearance|ratio|urine))/i },
    Hb: { alias: ["Hb", "Hgb", "hemoglobin", "haemoglobin"], r: [20, 250], loinc: ["718-7", "20509-6"], name: /^\s*(?:hemoglobin|haemoglobin|hgb|hb)\b/i },
    Lactate: { alias: ["Lactate", "lactic acid"], r: [0.1, 30], loinc: ["2524-7", "32693-4"], name: /lactate|lactic/i },
    pCO2: { alias: ["pCO2", "PaCO2", "PCO2"], r: [10, 150], loinc: ["2019-8", "11558-4"], name: /\bp?a?co2\b.*(?:blood|arterial|venous)?|pco2/i },
    Temp: { alias: ["Temp", "temperature", "Tmax"], r: [33, 43], loinc: ["8310-5", "8331-1"], name: /body temperature|^\s*temp/i },
    WBC: { alias: ["WBC", "white count"], r: [0.1, 500], loinc: ["6690-2", "26464-8"], name: /\bwbc\b|white (?:blood )?cell/i },
    Plt: { alias: ["Plt", "platelets", "platelet count"], r: [1, 2000], loinc: ["777-3", "26515-7"], name: /platelet|^\s*plt\b/i },
    Glucose: { alias: ["Glucose", "BG", "blood sugar"], r: [0.5, 100], loinc: ["2345-7", "2339-0", "15074-8"], name: /glucose/i }
  };
  var ALIAS = {}; Object.keys(VARS).forEach(function (k) { ALIAS[k.toLowerCase()] = k; VARS[k].alias.forEach(function (a) { ALIAS[a.toLowerCase()] = k; }); });
  ALIAS["bp"] = "SBP"; ALIAS["pco2"] = "pCO2";
  var OPS = { "<": function (a, b) { return a < b; }, "<=": function (a, b) { return a <= b; }, ">": function (a, b) { return a > b; }, ">=": function (a, b) { return a >= b; } };
  var OPN = { "≤": "<=", "≥": ">=" };

  /* "SBP < 100" -> { v:'SBP', op:'<', n:100, raw } or null */
  function parseThreshold(s) {
    var m = String(s || "").match(/^\s*([A-Za-z][A-Za-z0-9 ]*?)\s*(<=|>=|≤|≥|<|>)\s*(\d+(?:\.\d+)?)\s*$/);
    if (!m) return null; var v = ALIAS[m[1].trim().toLowerCase().replace(/\s+/g, " ")]; if (!v) return null;
    return { v: v, op: OPN[m[2]] || m[2], n: parseFloat(m[3]), raw: String(s).trim() };
  }
  /* numeric vitals / labs written in the note: { SBP:[94,...], MAP:[61], ... } (every plausible occurrence) */
  function extractValues(text) {
    var t = String(text || ""), out = {}, add = function (k, n) { var r = VARS[k].r; if (isFinite(n) && n >= r[0] && n <= r[1]) (out[k] = out[k] || []).push(n); };
    var m, bp = /(?<![A-Za-z0-9])(?:BP|blood pressure)\s*[:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})(?!\d)/gi; while ((m = bp.exec(t))) add("SBP", +m[1]);
    Object.keys(VARS).forEach(function (k) {
      var names = VARS[k].alias.map(rx).join("|"), re = new RegExp("(?<![A-Za-z0-9])(?:" + names + ")\\+?(?![A-Za-z0-9])\\s*(?:[:=]|\\bis\\b|\\bwas\\b|\\bof\\b|\\bat\\b)?\\s*(?:<|>|≤|≥|~|approx\\.?)?\\s*(\\d+(?:\\.\\d+)?)(?!\\s*\\/\\s*\\d)", "gi");
      while ((m = re.exec(t))) add(k, parseFloat(m[1]));
    });
    return out;
  }
  var NEG = /\b(?:no|denies|denied|without|negative for|neg for|nil|absent|ruled out|no evidence of|not|never|free of|resolved)\b/i;
  /* whole-word / phrase match, case-insensitive; occurrences inside a negation are skipped. returns the matched text or null */
  function matchKeyword(text, kw) {
    kw = String(kw || "").trim(); if (!kw) return null;
    var re = new RegExp("(?<![A-Za-z0-9])" + kw.split(/\s+/).map(rx).join("\\s+") + "(?![A-Za-z0-9])", "gi"), t = String(text || ""), m;
    while ((m = re.exec(t))) {
      var before = t.slice(Math.max(0, m.index - 45), m.index), cut = Math.max(before.lastIndexOf("."), before.lastIndexOf(";"), before.lastIndexOf("\n"));
      if (!NEG.test(before.slice(cut + 1))) return m[0];
    }
    return null;
  }
  /* chart values: the latest per variable, from FHIR Observations or the notebook's pasted labs [{name,value,date}] */
  var AGE_MS = 3 * 864e5;
  function conv(k, v, unit) {
    unit = String(unit || "");
    if (k === "Hb" && /g\/dl/i.test(unit)) return v * 10; if (k === "Cr" && /mg\/dl/i.test(unit)) return v * 88.4;
    if (k === "pCO2" && /kpa/i.test(unit)) return v * 7.5006; if (k === "Temp" && /f/i.test(unit) && v > 50) return (v - 32) * 5 / 9;
    return v;
  }
  function valuesFromObs(obs, now) {
    now = now || Date.now(); var best = {};
    (obs || []).forEach(function (o) {
      if (!o || !o.valueQuantity || o.valueQuantity.value == null || /entered-in-error|cancelled/i.test(o.status || "")) return;
      var t = Date.parse(o.effectiveDateTime || o.issued || (o.meta && o.meta.lastUpdated) || "") || 0; if (t && now - t > AGE_MS) return;
      var nm = [(o.code && o.code.text) || ""].concat(((o.code && o.code.coding) || []).map(function (c) { return c.display || ""; })).join(" "), codes = ((o.code && o.code.coding) || []).map(function (c) { return String(c.code); });
      Object.keys(VARS).forEach(function (k) {
        var V = VARS[k], hit = codes.some(function (c) { return V.loinc.indexOf(c) >= 0; }) || (k !== "pCO2" && V.name.test(nm)); if (!hit) return;
        var q = o.valueQuantity, v = conv(k, +q.value, q.unit || q.code), r = V.r; if (!isFinite(v) || v < r[0] || v > r[1]) return;
        if (!best[k] || t > best[k].t) best[k] = { t: t, v: v };
      });
    });
    var out = {}; Object.keys(best).forEach(function (k) { out[k] = best[k].v; }); return out;
  }
  function valuesFromLabs(labs, now) {
    now = now || Date.now(); var best = {};
    (labs || []).forEach(function (l) {
      if (!l || l.value == null) return; var v0 = parseFloat(l.value); if (!isFinite(v0)) return;
      var t = Date.parse((l.date || "") + "T" + (l.time || "12:00")) || 0; if (t && now - t > AGE_MS) return;
      Object.keys(VARS).forEach(function (k) {
        if (k === "SBP" || k === "MAP" || k === "HR" || k === "RR" || k === "SpO2" || k === "Temp") return;
        var nm = String(l.name || ""); if (!(k === "pCO2" ? /pco2/i.test(nm) : VARS[k].name.test(nm))) return;
        var v = conv(k, v0, l.unit), r = VARS[k].r; if (v < r[0] || v > r[1]) return; if (!best[k] || t > best[k].t) best[k] = { t: t, v: v };
      });
    });
    var out = {}; Object.keys(best).forEach(function (k) { out[k] = best[k].v; }); return out;
  }
  var fmtN = function (n) { return String(+(+n).toFixed(2)); };
  /* evaluate(rules, { text, structured:{VAR:number} }) -> [{ rule, matches:[{kind,label}] }] for enabled rules with a match, high first */
  function evaluate(rules, ctx) {
    ctx = ctx || {}; var text = String(ctx.text || ""), st = ctx.structured || {}, tv = extractValues(text), out = [];
    (rules || []).forEach(function (r, idx) {
      if (!r || r.enabled === false) return; var ms = [];
      (r.keywords || []).forEach(function (kw) { var m = matchKeyword(text, kw); if (m) ms.push({ kind: "keyword", label: "“" + m.toLowerCase() + "”" }); });
      (r.thresholds || []).forEach(function (s) {
        var th = parseThreshold(s); if (!th) return; var fromChart = st[th.v] != null, vals = fromChart ? [st[th.v]] : (tv[th.v] || []);
        for (var i = 0; i < vals.length; i++) if (OPS[th.op](vals[i], th.n)) { ms.push({ kind: "threshold", label: th.v + " " + fmtN(vals[i]) + (fromChart ? " (chart)" : "") }); break; }
      });
      if (ms.length) out.push({ rule: r, matches: ms, idx: idx });
    });
    return out.sort(function (a, b) { return (a.rule.severity === "high" ? 0 : 1) - (b.rule.severity === "high" ? 0 : 1) || a.idx - b.idx; });
  }
  var lc1 = function (s) { s = String(s || ""); return s ? s.charAt(0).toLowerCase() + s.slice(1) : s; };
  function ifThenText(res) {
    if (!res.length) return "";
    return "24h watch-outs (If/Then):\n" + res.map(function (x) {
      var r = x.rule; return "- " + (r.severity === "high" ? "[HIGH] " : "") + r.title + " (" + x.matches.map(function (m) { return m.label; }).join(", ") + "): if " + (lc1(r.watchFor) || "worsening") + " → " + (r.action || "reassess") + ".";
    }).join("\n");
  }
  var invalidThresholds = function (r) { return (r.thresholds || []).filter(function (s) { return !parseThreshold(s); }); };

  var api = { VARS: VARS, parseThreshold: parseThreshold, extractValues: extractValues, matchKeyword: matchKeyword, valuesFromObs: valuesFromObs, valuesFromLabs: valuesFromLabs, evaluate: evaluate, ifThenText: ifThenText, invalidThresholds: invalidThresholds };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  /* ---------------- banner + editor (browser only) ---------------- */
  var CSS = ".dwb{margin:0 0 8px}.dwb summary{cursor:pointer;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-weight:600}.dwb summary .sp{flex:1}" +
    ".dwcard{border:1px solid;border-left-width:5px;border-radius:8px;padding:6px 10px;margin:5px 0;font-size:13px}.dwcard.high{background:#fef2f2;border-color:#fecaca;border-left-color:#dc2626}.dwcard.watch{background:#fffbeb;border-color:#fde68a;border-left-color:#d97706}" +
    ".dwbadge{display:inline-block;border-radius:10px;padding:0 7px;font-size:11px;font-weight:700;margin-left:6px}.high .dwbadge{background:#dc2626;color:#fff}.watch .dwbadge{background:#d97706;color:#fff}" +
    ".dwchip{display:inline-block;border:1px solid #d1d5db;background:#fff;border-radius:10px;padding:0 7px;font-size:11.5px;margin:2px 4px 0 0}" +
    ".dwpill{display:inline-flex;gap:6px;align-items:center;border:1px solid #d1d5db;background:#f3f4f6;color:#6b7280;border-radius:12px;padding:1px 4px 1px 10px;font-size:12px;margin:0 0 8px}" +
    "#dwModal{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:13;display:flex;align-items:flex-start;justify-content:center;padding:14px;overflow:auto}" +
    "#dwModal .dwbox{background:#fff;border-radius:10px;width:min(760px,100%);padding:12px 14px;box-shadow:0 8px 30px rgba(0,0,0,.3)}#dwModal .dwr{border:1px solid #d1d5db;border-radius:8px;padding:8px;margin:8px 0}#dwModal .dwr.off{opacity:.6}" +
    "#dwModal label{display:block;font-size:12px;color:#4b5563;margin-top:4px}#dwModal input[type=text],#dwModal textarea,#dwModal select{width:100%;box-sizing:border-box;font:inherit;font-size:13px}#dwModal .dwrow{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#dwModal .bad{color:#b91c1c;font-size:11.5px}";
  var T = null, cache = {}, last = null, collapsed = false, W = null;
  try { collapsed = localStorage.getItem("tk_decline_watch_collapsed") === "1"; } catch (e) {}
  var host = { patient: function () { return null; }, fhir: null, toast: function () {} };
  var rules = function () { return root.DeclineRules ? root.DeclineRules.getDeclineRules() : []; };
  function compute(p) {
    if (!p) return { pid: "", text: "", results: [] };
    var text = (p.admission && p.admission.raw) || "", chart = valuesFromLabs(p.labs), c = cache[p.id];
    if (c) { var o = c.vals; Object.keys(o).forEach(function (k) { chart[k] = o[k]; }); }   // FHIR Observations win over pasted labs
    return { pid: p.id, text: text, results: evaluate(rules(), { text: text, structured: chart }) };
  }
  function cardHtml(x) {
    var r = x.rule;
    return '<div class="dwcard ' + (r.severity === "high" ? "high" : "watch") + '"><b>' + esc(r.title) + '</b><span class="dwbadge">' + (r.severity === "high" ? "HIGH" : "WATCH") + "</span>" + (root.CIHI ? root.CIHI.rulePill(r) : "") + "<div>" +
      x.matches.map(function (m) { return '<span class="dwchip">Matched: ' + esc(m.label) + "</span>"; }).join("") + "</div>" +
      (r.watchFor ? "<div><b>Watch:</b> " + esc(r.watchFor) + "</div>" : "") + (r.action ? "<div><b>Action:</b> " + esc(r.action) + "</div>" : "") + "</div>";
  }
  function html(p) {
    var cur = last && p && last.pid === p.id && last.text === ((p.admission && p.admission.raw) || "") ? last : (last = compute(p)), res = cur.results;
    if (!p) return "";
    if (!res.length) return '<div id="dwBanner"><span class="dwpill no-print">24h Watch: None triggered <button class="sm" onclick="DW.openEditor()">⚙ Rules</button></span></div>';
    var high = res.filter(function (x) { return x.rule.severity === "high"; }).length;
    return '<div id="dwBanner" class="dwb"><details ' + (collapsed ? "" : "open") + ' ontoggle="DW.setCollapsed(!this.open)"><summary><span style="color:' + (high ? "#991b1b" : "#92400e") + '">⚠ 24h Watch-Out (' + res.length + ")</span><span class=\"sp\"></span>" +
      '<button class="sm no-print" onclick="event.preventDefault();DW.copy()">Copy If/Then for Sign-Out</button><button class="sm no-print" onclick="event.preventDefault();DW.openEditor()">⚙ Rules</button></summary>' + res.map(cardHtml).join("") + "</details></div>";
  }
  function paint() { var el = document.getElementById("dwBanner"), p = host.patient(); if (el && p) { el.outerHTML = html(p); } }
  function run() {
    var p = host.patient(); last = compute(p); paint(); if (!p || !host.fhir) return;
    var c = cache[p.id]; if (c && Date.now() - c.at < 60000) return;
    Promise.resolve(host.fhir(p)).then(function (obs) { if (!obs) return; cache[p.id] = { at: Date.now(), vals: valuesFromObs(obs) }; if (host.patient() === p) { last = compute(p); paint(); if (host.changed) host.changed(); } }).catch(function () {});
  }
  function refresh(delay) { clearTimeout(T); T = setTimeout(run, delay == null ? 300 : delay); }
  function copy() {
    var t = ifThenText((last && last.results) || []); if (!t) { host.toast("Nothing to copy."); return; }
    var done = function () { host.toast("If/Then watch-outs copied."); };
    try { navigator.clipboard.writeText(t).then(done, function () { fb(t); done(); }); } catch (e) { fb(t); done(); }
  }
  function fb(t) { var ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (e) {} ta.remove(); }
  function setCollapsed(v) { collapsed = !!v; try { localStorage.setItem("tk_decline_watch_collapsed", v ? "1" : "0"); } catch (e) {} }

  /* ---- rules editor modal ---- */
  function ruleHtml(r, i) {
    var bad = invalidThresholds(r), DR = root.DeclineRules, custom = !(DR && DR.isDefaultId(r.id));
    return '<div class="dwr' + (r.enabled ? "" : " off") + '" data-i="' + i + '"><div class="dwrow"><label style="display:inline-flex;gap:4px;align-items:center;margin:0"><input type="checkbox" data-f="enabled" ' + (r.enabled ? "checked" : "") + "> Enabled</label>" +
      '<select data-f="severity" style="width:auto"><option value="high"' + (r.severity === "high" ? " selected" : "") + '>High (red)</option><option value="watch"' + (r.severity === "watch" ? " selected" : "") + ">Watch (amber)</option></select>" +
      (custom ? '<button class="sm" data-act="del" style="margin-left:auto">Delete</button>' : '<span class="mut" style="margin-left:auto;font-size:11px">built-in (can be turned off)</span>') + "</div>" +
      '<label>Title<input type="text" data-f="title" value="' + esc(r.title) + '"></label>' +
      '<label>Keywords (comma-separated, whole words / phrases in the admission note)<input type="text" data-f="keywords" value="' + esc((r.keywords || []).join(", ")) + '"></label>' +
      '<label>Thresholds (comma-separated, e.g. SBP &lt; 100, Na &lt; 125; vitals/labs: ' + esc(Object.keys(VARS).join(", ")) + ')<input type="text" data-f="thresholds" value="' + esc((r.thresholds || []).join(", ")) + '"></label><div class="bad" data-bad>' + (bad.length ? "Not understood (ignored): " + esc(bad.join(", ")) : "") + "</div>" +
      '<label>Watch for<textarea rows="2" data-f="watchFor">' + esc(r.watchFor) + '</textarea></label><label>Action<textarea rows="2" data-f="action">' + esc(r.action) + "</textarea></label></div>";
  }
  function editorBody() {
    return '<div class="dwrow"><b style="flex:1;font-size:15px">⚙ 24h Watch rules</b><button data-act="x" title="Close without saving">✕</button></div>' +
      '<div class="mut" style="font-size:12px">Rules run on the pasted admission note and the chart / pasted labs. Edits apply when you press Save. Decision support only: check local protocols.</div>' +
      W.map(ruleHtml).join("") +
      '<div class="dwrow"><button data-act="add">+ Add New Rule</button><button data-act="export">Export JSON</button><label style="display:inline-flex;margin:0">Import JSON <input type="file" accept=".json,application/json" data-act="import" style="width:auto"></label><button data-act="reset">Reset to Defaults</button><span style="flex:1"></span><button data-act="x">Cancel</button><button class="pri" data-act="save">Save</button></div><div class="mut" id="dwMsg" style="font-size:12px;margin-top:4px"></div>';
  }
  function closeEditor() { var m = document.getElementById("dwModal"); if (m) m.remove(); W = null; document.removeEventListener("keydown", escKey, true); }
  function escKey(e) { if (e.key === "Escape") { e.stopPropagation(); closeEditor(); } }
  function openEditor() {
    if (document.getElementById("dwModal")) return; var DR = root.DeclineRules; if (!DR) return;
    if (!document.getElementById("dwCss")) { var st = document.createElement("style"); st.id = "dwCss"; st.textContent = CSS; document.head.appendChild(st); }
    W = JSON.parse(JSON.stringify(rules()));
    var m = document.createElement("div"); m.id = "dwModal"; m.innerHTML = '<div class="dwbox">' + editorBody() + "</div>"; document.body.appendChild(m);
    document.addEventListener("keydown", escKey, true);
    var box = m.firstChild, msg = function (t) { var e = document.getElementById("dwMsg"); if (e) e.textContent = t; }, redraw = function () { box.innerHTML = editorBody(); };
    m.addEventListener("mousedown", function (e) { if (e.target === m) closeEditor(); });
    var edit = function (e) {
      var row = e.target.closest && e.target.closest(".dwr"), f = e.target.dataset && e.target.dataset.f; if (!row || !f) return; var r = W[+row.dataset.i];
      if (f === "enabled") { r.enabled = e.target.checked; row.classList.toggle("off", !r.enabled); }
      else if (f === "keywords" || f === "thresholds") { r[f] = e.target.value.split(",").map(function (x) { return x.trim(); }).filter(Boolean); if (f === "thresholds") { var b = invalidThresholds(r), el = row.querySelector("[data-bad]"); el.textContent = b.length ? "Not understood (ignored): " + b.join(", ") : ""; } }
      else r[f] = e.target.value;
    };
    box.addEventListener("input", edit); box.addEventListener("change", function (e) { if (e.target.dataset.act === "import") return; edit(e); });
    box.addEventListener("change", function (e) {
      if (e.target.dataset.act !== "import") return; var f = e.target.files[0]; if (!f) return; var rd = new FileReader();
      rd.onload = function () { var r = DR.parseImport(rd.result); if (!r.ok) { msg(r.error); return; } if (!confirm("Replace the " + W.length + " rules in the editor with the " + r.rules.length + " in the file? (Nothing is saved until you press Save.)")) return; W = r.rules; redraw(); msg("Imported " + W.length + " rules. Press Save to keep them."); };
      rd.readAsText(f); e.target.value = "";
    });
    box.addEventListener("click", function (e) {
      var a = e.target.dataset && e.target.dataset.act; if (!a || a === "import") return;
      if (a === "x") closeEditor();
      else if (a === "add") { W.push(DR.sanitizeRule({ id: "custom-" + Date.now().toString(36), title: "New rule", severity: "watch", keywords: [], thresholds: [], watchFor: "", action: "" }, W.length)); redraw(); var rs = box.querySelectorAll(".dwr"), l = rs[rs.length - 1]; if (l) { l.scrollIntoView({ block: "center" }); var t = l.querySelector('[data-f="title"]'); t.focus(); t.select(); } }
      else if (a === "del") { var i = +e.target.closest(".dwr").dataset.i; W.splice(i, 1); redraw(); }
      else if (a === "export") { var blob = new Blob([DR.exportJson(W)], { type: "application/json" }), l2 = document.createElement("a"); l2.href = URL.createObjectURL(blob); l2.download = "decline-watch-rules.json"; l2.click(); setTimeout(function () { URL.revokeObjectURL(l2.href); }, 2000); }
      else if (a === "reset") { if (!confirm("Reset to the 7 default rules? Your custom rules and edits will be lost (after you press Save).")) return; W = JSON.parse(JSON.stringify(DR.DEFAULT_DECLINE_RULES)); redraw(); msg("Defaults loaded. Press Save to keep them."); }
      else if (a === "save") { var r2 = DR.saveDeclineRules(W); if (!r2.ok) { msg(r2.error); return; } closeEditor(); last = null; refresh(0); if (host.changed) host.changed(); host.toast("Watch rules saved (" + r2.rules.length + ")."); }
    });
  }
  function attach(h) { host = Object.assign(host, h || {}); if (!document.getElementById("dwCss")) { var st = document.createElement("style"); st.id = "dwCss"; st.textContent = CSS; document.head.appendChild(st); } }
  Object.assign(api, { results: function (p) { return compute(p).results; }, attach: attach, html: html, refresh: refresh, copy: copy, openEditor: openEditor, setCollapsed: setCollapsed, closeEditor: closeEditor });
  root.DW = api;
})(typeof window !== "undefined" ? window : globalThis);
