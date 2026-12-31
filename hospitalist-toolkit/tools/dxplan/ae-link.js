/* Dx Plan pop-out side of the Autoimmune tool link: the "Open Autoimmune Tool" button and the incoming sync.
   app.js calls AELink.render(host) after each draw and AELink.paraHtml() inside a section.
   What arrives is held in this window only, for the notebook patient it was sent for. It is never saved into the guideline,
   and it never touches the "Chart: / Notebook:" line. Logic is in ../../js/ae-dxplan.js. */
(function () {
  "use strict";
  var AE = window.AEDx, DP = window.DxPlan;
  var host = null, win = null, openedFor;   // openedFor: notebook patient id when the tool window was last (re)loaded from here
  var data = null, dataFor = null, waiting = null, ticked = {}, lastId = "";
  var btn = null, bar = null;
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  function pid() { var p = host && host.patient(); return p ? p.id : null; }
  function guide() {
    var list = host.list();
    return list.filter(function (g) { return g.id === AE.GUIDE; })[0] || list.filter(function (g) { return AE.matches(g.name); })[0] || null;
  }

  /* ---------- open ---------- */
  function open(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }   // nothing else on the page reacts to this button
    var id = pid(), url = AE.url("../ae/index.html");
    // same patient and still open: just focus, so ticks made in the tool are kept. Another patient: reload it blank.
    if (win && !win.closed && openedFor === id) { try { win.focus(); return; } catch (e) {} }
    win = window.open(url, AE.WIN, AE.FEATURES);
    if (!win) { document.querySelector("#notice").textContent = "Pop-up blocked \u2014 allow pop-ups for this site, then press Open Autoimmune Tool again."; return; }
    openedFor = id;
    try { win.focus(); } catch (e) {}
  }

  /* ---------- incoming ---------- */
  function receive(raw) {
    var d = AE.clean(raw);
    if (!d || !host || (d.id && d.id === lastId)) return;   // the same send arrives by message and by storage
    lastId = d.id;
    var id = pid();
    // apply by itself only when the patient is the one the tool was opened for and nothing is being edited
    if (id && openedFor === id && !host.busy()) { apply(d); return; }
    waiting = d; host.render();
  }
  function apply(d) {
    var g = guide(), id = pid();
    waiting = null; data = d; dataFor = id;
    if (!g) { host.render(); return; }
    host.openCard(g.id);
    var found = AE.lines(g, d.picks), keep = {};
    found.lines.forEach(function (l) { keep[l.kind + "\n" + l.item] = l; });
    if (id && DP.active()) {
      Object.keys(ticked).forEach(function (k) {   // unpicked since the last send: untick only what this link ticked
        var t = ticked[k];
        if (!keep[k] && t.pid === id) { host.apply(g, t.kind, [t.item], false); delete ticked[k]; }
      });
      found.lines.forEach(function (l) {
        if (DP.itemState(host.patient(), g, l.kind, l.item)) return;   // already ticked or listed: not ours to remove later
        host.apply(g, l.kind, [l.item], true);
        if (DP.itemState(host.patient(), g, l.kind, l.item) === "own") ticked[l.kind + "\n" + l.item] = { pid: id, kind: l.kind, item: l.item };
      });
    }
    host.render();
  }

  /* ---------- drawing ---------- */
  function draw() {
    var add = document.querySelector('.meta.head [data-add]');
    if (!btn && add) {
      btn = document.createElement("button"); btn.type = "button"; btn.id = "aeOpen"; btn.className = "addBtn"; btn.hidden = true;
      btn.textContent = "Open Autoimmune Tool \u2197"; btn.addEventListener("click", open);
      add.insertAdjacentElement("afterend", btn);
      bar = document.createElement("div"); bar.id = "aeBar"; bar.className = "chk unknown"; bar.setAttribute("role", "status"); bar.hidden = true;
      bar.addEventListener("click", function (e) {
        var b = e.target.closest("[data-ae]"); if (!b) return;
        if (b.getAttribute("data-ae") === "apply" && waiting) { if (!host.busy()) apply(waiting); }
        else { waiting = data = null; host.render(); }
      });
      document.querySelector("#notice").insertAdjacentElement("afterend", bar);
    }
    if (!btn) return;
    var id = pid();
    if (data && dataFor !== id) data = null;   // another patient: nothing carries over
    var g = guide();
    btn.hidden = !(AE.matches(host.query()) || AE.matches(host.current()) || (g && host.shows(g.id)));
    var html = "";
    if (waiting) html = "Selections received from the Autoimmune Tool. " + (host.busy() ? "Finish or cancel your edit, then apply." : id
      ? "Check they belong to the patient shown here before applying." : "No notebook patient is open here, so nothing can be ticked.") +
      ' <button type="button" class="mini" data-ae="apply">' + (id ? "Apply to this patient" : "Show notes only") + '</button> <button type="button" class="mini" data-ae="dismiss">Dismiss</button>';
    else if (data) {
      var found = g ? AE.lines(g, data.picks) : { lines: [], unmatched: data.picks };
      html = "From the Autoimmune Tool: " + (id && DP.active() ? found.lines.length + " checklist line(s) matched" : "notes only, nothing ticked") +
        (found.unmatched.length ? ", " + found.unmatched.length + " item(s) in the paragraph notes only" : "") +
        '. <button type="button" class="mini" data-ae="dismiss">Hide notes</button>';
    }
    bar.hidden = !html; bar.innerHTML = html;
  }

  window.addEventListener("storage", function (e) {
    if (e.key !== AE.KEY || !e.newValue) return;
    try { receive(JSON.parse(e.newValue)); } catch (err) {}
  });
  window.addEventListener("message", function (e) {
    if (e.origin !== window.location.origin || !e.data || e.data.type !== AE.TYPE) return;
    receive(e.data);
  });

  window.AELink = {
    render: function (h) { host = h; draw(); },
    lines: function (g, sectionId) { return data && host && dataFor === pid() && guide() && g.id === guide().id ? AE.paragraph(g, data, sectionId) : []; },
    paraHtml: function (g, s) {
      var a = window.AELink.lines(g, s.id);
      return a.length ? '<div class="para" data-ae-para="1"><b>From Autoimmune Tool (this patient only, not saved to the guideline)</b>\n' + esc(a.join("\n")) + "</div>" : "";
    }
  };
})();
