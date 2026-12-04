/* ECG Interpreter & Killer Patterns UI. Logic: rules.js (EcgRules), drawings + content: patterns.js (EcgPatterns), Daily Note hand-off: ../../js/exam-bridge.js (EB). */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); }, R = window.EcgRules, EP = window.EcgPatterns;
  var RHYTHMS = ["Sinus rhythm", "Sinus tachycardia", "Sinus bradycardia", "Atrial fibrillation", "Atrial flutter", "SVT", "Junctional", "Paced", "VT / Wide-complex"];
  var FLAGS = [["rbbb", "RBBB"], ["lbbb", "LBBB"], ["lafb", "LAFB"], ["lpfb", "LPFB"], ["lvh", "LVH (Sokolow-Lyon / Cornell)"], ["rvh", "RVH"], ["nrwp", "Normal R-wave progression"], ["prwp", "Poor R-wave progression"], ["nost", "No acute ST-T changes"]];
  var TERRS = [["ant", "Anterior V1–V4"], ["lat", "Lateral I, aVL, V5–V6"], ["inf", "Inferior II, III, aVF"], ["post", "Posterior V1–V3"], ["avr", "aVR"], ["dif", "Diffuse"]];
  var KINDS = [["ste", "ST elevation"], ["std", "ST depression"], ["twi", "T-wave inversion"]];
  var HINTS = { "VT / Wide-complex": [["Wide-complex tachycardia: treat as VT until proven otherwise; ACLS tab. Pre-excited AF: see WPW.", "wpw"]], "Atrial fibrillation": [["AF with a very fast irregular wide rhythm? Check WPW before AV-nodal blockers.", "wpw"]], "Sinus tachycardia": [["Persistent sinus tachycardia with TWI V1–V4 + inferior? Think PE.", "pe"]], "Paced": [["Paced: use the modified Sgarbossa criteria for ischemia.", "sgarbossa"]] };
  var S = { hr: "", rhythm: "", I: "", aVF: "", pr: "", qrs: "", qt: "", wide: true, flags: {}, ste: {}, std: {}, twi: {}, other: "", edited: false, out: "" };
  var KEY = "tk_ecg_state_v1:";
  function toast(m) { var t = $("#toast"); t.textContent = m; t.classList.add("show"); setTimeout(function () { t.classList.remove("show"); }, 1700); }
  function bridgePid() {
    var pid = "";
    try { var tk = window.parent !== window && window.parent.TK; if (tk && /^pdfpt-nb-/.test(tk.patientId || "")) pid = tk.patientId.replace(/^pdfpt-nb-/, ""); } catch (e) {}
    if (!pid) try { var c = JSON.parse(sessionStorage.getItem(EB.CTX_KEY) || "null"); if (c && c.pid && Date.now() - c.at < 12 * 3600e3) pid = c.pid; } catch (e) {}
    return pid;
  }
  var persist = function () { try { sessionStorage.setItem(KEY + (bridgePid() || "demo"), JSON.stringify(S)); } catch (e) {} };
  function restore() { try { var d = JSON.parse(sessionStorage.getItem(KEY + (bridgePid() || "demo")) || "null"); if (d) Object.assign(S, d); } catch (e) {} }
  var stamp = function () { var d = new Date(); return d.toLocaleDateString("en-CA") + " " + d.toTimeString().slice(0, 5); };
  function noteText() { return R.note(Object.assign({}, S, { flagLabels: Object.fromEntries(FLAGS) }), stamp()); }

  function renderChips() {
    $("#rhythm").innerHTML = RHYTHMS.map(function (r) { return "<button type=button class='chip" + (S.rhythm === r ? " on" : "") + "' data-r=\"" + r + "\">" + r + "</button>"; }).join("");
    $("#rhythm").querySelectorAll("[data-r]").forEach(function (b) { b.onclick = function () { S.rhythm = S.rhythm === b.dataset.r ? "" : b.dataset.r; renderChips(); update(); }; });
    var h = HINTS[S.rhythm] || []; $("#rhHint").innerHTML = h.map(function (x) { return "⚠ " + x[0] + " <a data-go='" + x[1] + "'>Open pattern</a>"; }).join("<br>");
    ["I", "aVF"].forEach(function (k) {
      var el = $(k === "I" ? "#segI" : "#segF"); el.innerHTML = [["+", "+"], ["iso", "Iso"], ["-", "−"]].map(function (o) { return "<button type=button class='" + (S[k] === o[0] ? "on" : "") + "' data-v='" + o[0] + "'>" + o[1] + "</button>"; }).join("");
      el.querySelectorAll("button").forEach(function (b) { b.onclick = function () { S[k] = S[k] === b.dataset.v ? "" : b.dataset.v; renderChips(); update(); }; });
    });
    var ax = R.axis(S.I, S.aVF); $("#axout").textContent = ax ? "→ " + ax.label : ""; $("#axout").style.color = ax && ax.short !== "Normal" ? "var(--ab)" : "var(--ok)";
    $("#flags").innerHTML = FLAGS.map(function (f) { return "<label><input type=checkbox data-f='" + f[0] + "'" + (S.flags[f[0]] ? " checked" : "") + "> " + f[1] + "</label>"; }).join("");
    $("#flags").querySelectorAll("[data-f]").forEach(function (c) { c.onchange = function () { S.flags[c.dataset.f] = c.checked; if (c.checked && c.dataset.f === "nost") { S.ste = {}; S.std = {}; S.twi = {}; renderChips(); } if (c.checked && c.dataset.f === "lbbb") S.flags.rbbb = false; if (c.checked && c.dataset.f === "rbbb") S.flags.lbbb = false; if (c.checked && c.dataset.f === "nrwp") S.flags.prwp = false; if (c.checked && c.dataset.f === "prwp") S.flags.nrwp = false; renderChips(); update(); }; });
    $("#terr").innerHTML = KINDS.map(function (k) { return "<div class='row'><span class='lab' style='min-width:110px'>" + k[1] + "</span>" + TERRS.map(function (t) { return "<button type=button class='chip " + k[0] + (S[k[0]][t[0]] ? " on" : "") + "' data-k='" + k[0] + "' data-t='" + t[0] + "'>" + t[1] + "</button>"; }).join("") + "</div>"; }).join("") +
      "<div class='hint' id='stHint'></div>";
    $("#terr").querySelectorAll("[data-k]").forEach(function (b) { b.onclick = function () { var m = S[b.dataset.k]; m[b.dataset.t] = !m[b.dataset.t]; if (m[b.dataset.t]) S.flags.nost = false; renderChips(); update(); }; });
    var sh = [], any = function (o) { return Object.keys(o).some(function (k) { return o[k]; }); };
    if (S.ste.ant) sh.push(["Anterior ST elevation: STEMI criteria? Also check Wellens / De Winter and Sgarbossa.", "dewinter"]);
    if (S.std.post || S.std.ant && !S.ste.ant) sh.push(["V1–V3 ST depression: record V7–V9 for posterior MI.", "lm"]);
    if (S.ste.avr && (S.std.dif || S.std.lat)) sh.push(["aVR elevation + diffuse depression: left main / multivessel pattern.", "lm"]);
    if (S.twi.ant && S.twi.inf) sh.push(["TWI anterior + inferior: PE strain?", "pe"]); else if (S.twi.ant) sh.push(["Anterior TWI: Wellens (pain-free)? avoid stress testing.", "wellens"]);
    if (S.ste.dif) sh.push(["Diffuse ST elevation: pericarditis (PR depression) vs STEMI.", "pe"]);
    if (S.flags.lbbb) sh.push(["LBBB: apply modified Sgarbossa.", "sgarbossa"]);
    $("#stHint").innerHTML = sh.map(function (x) { return "⚠ " + x[0] + " <a data-go='" + x[1] + "'>Open pattern</a>"; }).join("<br>");
    document.querySelectorAll("[data-go]").forEach(function (a) { a.onclick = function () { setView("ref", a.dataset.go); }; });
  }
  function renderQt() {
    var q = R.qtc(S.qt, S.hr, S.qrs, S.wide), o = $("#qtout");
    if (!q) { o.innerHTML = "<div class='note'>Enter heart rate and QT to see Bazett, Fridericia and Framingham QTc.</div>"; return; }
    var cell = function (v) { return "<td class='v" + (v >= R.QT_LIMIT ? " hi" : "") + "'>" + v + " ms</td>"; };
    var rows = "<tr><th>Formula</th><th>QTc</th>" + (q.adj ? "<th>Wide-QRS adjusted</th>" : "") + "</tr>" +
      [["Bazett", "bazett"], ["Fridericia", "fridericia"], ["Framingham", "framingham"]].map(function (f) { return "<tr><td>" + f[0] + "</td>" + cell(q[f[1]]) + (q.adj ? cell(q.adj[f[1]]) : "") + "</tr>"; }).join("");
    o.innerHTML = "<table class='qt'>" + rows + "</table><div class='note'>RR " + q.rr + " s." + (q.bazettCaution ? " Bazett over- or under-corrects at this rate: prefer Fridericia." : "") + (q.adj ? " Wide-QRS adjusted: QT − ½ × (QRS − 90) = " + q.qtAdj + " ms, then corrected (approximation, verify)." : "") + "</div>" +
      (q.flag ? "<div class='alert'><b>QTc ≥ 500 ms</b> (" + q.flagWhich.join(", ") + "): Torsades risk. Stop or avoid QT-prolonging drugs (macrolides, fluoroquinolones, ondansetron, haloperidol, methadone, citalopram…), keep K ≥ 4.5 and Mg ≥ 2 (Mg 2 g IV if long QT with ectopy), treat bradycardia, telemetry. See the Drug interactions tab. <a data-go='kcl' style='cursor:pointer;text-decoration:underline'>Open pattern</a></div>" : "");
    o.querySelectorAll("[data-go]").forEach(function (a) { a.onclick = function () { setView("ref", a.dataset.go); }; });
  }
  function update() { renderQt(); if (!S.edited) { S.out = noteText(); $("#out").value = S.out; } $("#edited").style.display = S.edited ? "block" : "none"; persist(); }

  function setView(v, id) {
    $("#interp").style.display = v === "int" ? "" : "none"; $("#ref").style.display = v === "ref" ? "block" : "none";
    $("#vInt").classList.toggle("on", v === "int"); $("#vRef").classList.toggle("on", v === "ref");
    if (v === "ref") { renderRef(id); }
  }
  var refSel = "brugada";
  function renderRef(id) {
    if (id) refSel = id;
    var q = ($("#refq") && $("#refq").value || "").toLowerCase(), list = EP.PATTERNS.filter(function (p) { return !q || (p.title + " " + p.tags).toLowerCase().indexOf(q) >= 0; });
    $("#toc").innerHTML = "<input id='refq' type='search' placeholder='Filter patterns…' value=\"" + q.replace(/"/g, "") + "\">" + list.map(function (p) { return "<button type=button data-p='" + p.id + "' class='" + (p.id === refSel ? "on" : "") + "'>" + p.title.replace(/\s*\(.*\)$/, "") + "</button>"; }).join("");
    $("#pats").innerHTML = list.length ? list.map(EP.render).join("") : "<div class='note'>No pattern matches.</div>";
    var sel = document.getElementById("pat-" + refSel); if (sel) { sel.classList.add("hit"); if (id) sel.scrollIntoView({ block: "start" }); }
    $("#toc").querySelectorAll("[data-p]").forEach(function (b) { b.onclick = function () { refSel = b.dataset.p; renderRef(refSel); }; });
    $("#refq").oninput = function () { var pos = this.selectionStart; renderRef(); var r = $("#refq"); r.focus(); r.setSelectionRange(pos, pos); };
  }
  function init() {
    restore();
    $("#hr").value = S.hr; $("#pr").value = S.pr; $("#qrs").value = S.qrs; $("#qt").value = S.qt; $("#other").value = S.other; $("#wide").checked = S.wide !== false;
    [["#hr", "hr"], ["#pr", "pr"], ["#qrs", "qrs"], ["#qt", "qt"]].forEach(function (x) { $(x[0]).oninput = function () { S[x[1]] = this.value; update(); }; });
    $("#other").oninput = function () { S.other = this.value; update(); };
    $("#wide").onchange = function () { S.wide = this.checked; update(); };
    $("#vInt").onclick = function () { setView("int"); }; $("#vRef").onclick = function () { setView("ref"); };
    $("#out").oninput = function () { S.edited = true; S.out = this.value; $("#edited").style.display = "block"; persist(); };
    $("#rebuild").onclick = function (e) { e.preventDefault(); S.edited = false; update(); };
    $("#clear").onclick = function () { S = { hr: "", rhythm: "", I: "", aVF: "", pr: "", qrs: "", qt: "", wide: true, flags: {}, ste: {}, std: {}, twi: {}, other: "", edited: false, out: "" }; ["#hr", "#pr", "#qrs", "#qt", "#other"].forEach(function (s) { $(s).value = ""; }); $("#wide").checked = true; renderChips(); update(); };
    $("#copy").onclick = function () { var t = $("#out").value; if (!t.trim()) { toast("Nothing to copy yet"); return; } (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).catch(function () { var a = document.createElement("textarea"); a.value = t; document.body.appendChild(a); a.select(); document.execCommand("copy"); a.remove(); }).then(function () { toast("Copied — paste into your PowerChart note"); }, function () {}); };
    var pid = bridgePid(); $("#ins").style.display = pid ? "" : "none";
    $("#ins").onclick = function () {
      var t = $("#out").value.trim(), p = bridgePid(); if (!t) { toast("Nothing to insert yet"); return; } if (!p) { toast("No Daily Note patient is linked to this tab"); return; }
      persist();
      try { sessionStorage.setItem(EB.PENDING_KEY, JSON.stringify({ pid: p, text: t, kind: "ecg", at: Date.now() })); } catch (e) { toast("Could not hand the ECG to the Daily Note: " + e.message); return; }
      if (window.HTReturn && HTReturn.go) HTReturn.go(); else { try { window.parent.postMessage({ type: "HT_GO_NOTEBOOK" }, location.origin); } catch (e) {} }
    };
    $("#pt").textContent = pid ? "Linked to the Rounding notebook patient" : "Not linked to a notebook patient (copy only)";
    renderChips(); update(); setView("int");
  }
  document.addEventListener("DOMContentLoaded", init);
})();
