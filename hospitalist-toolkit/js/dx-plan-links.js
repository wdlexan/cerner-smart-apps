/* "Dx Plan" button on every active problem card of the Rounding notebook's Problems tab. Shown only while the Assistant "Dx Plan Agent" switch is on.
   Needs js/dx-plan.js. Clicking one opens the Dx Plan pop-out window (js/dx-plan-popout.js) with the matching guideline searched,
   or with the problem title searched when none matches. */
(function () {
  "use strict";
  var VER = String((document.currentScript || {}).src || "").split("?")[1] || "";   // data file versioned with this script
  var DP = window.DxPlan, list = null, timer = 0;
  if (!DP || !document.body) return;
  function open(text, g) {
    var S = null; try { S = JSON.parse(localStorage.getItem("rounding-notebook-v1")); } catch (e) {}
    var pid = (typeof curP === "function" && curP() && curP().id) || (S && S.cur) || "";   // a problems pop-out shows its own patient
    // a problem title is free text, so it travels in the #fragment (never sent to the server), not in ?q=
    window.DxPop.open({ base: "../../", q: g ? g.name : "", term: g ? "" : text, pid: pid });
  }
  /* One button per active problem, beside "+ Link meds" / "Paste meds" (that row wraps, so it is never clipped). Shown whether or not a guideline matches. */
  function decorate() {
    var on = DP.active();
    [].forEach.call(document.querySelectorAll(".dxplink"), function (b) { if (!on) b.remove(); });
    if (!on) return;
    [].forEach.call(document.querySelectorAll(".probcard.act"), function (card) {
      var input = card.querySelector(".ptitle"), strip = card.querySelector(".pmstrip"); if (!input || !strip) return;
      var text = String(input.value != null ? input.value : input.textContent).trim(), hits = list ? DP.match(list, [{ text: text, source: "notebook" }]) : [];
      var want = hits.map(function (h) { return h.id; }).join(",") + "|" + text;
      if (strip.getAttribute("data-dxp") === want && strip.querySelector(".dxplink")) return;
      strip.setAttribute("data-dxp", want);
      [].forEach.call(strip.querySelectorAll(".dxplink"), function (b) { b.remove(); });
      var before = strip.querySelectorAll(":scope > button")[1], ref = before ? before.nextSibling : null;
      (hits.length ? hits : [null]).forEach(function (h) {
        var g = h && list.filter(function (x) { return x.id === h.id; })[0], b = document.createElement("button");
        b.type = "button"; b.className = "sm dxplink no-print";
        b.textContent = hits.length > 1 ? "Dx Plan: " + g.aliases[0].toUpperCase() : "Dx Plan";   // two conditions in one title: one button each
        b.title = g ? "Open the suggested plan for " + g.name : "No matching guideline: open the Dx Plan drawer to search, paste or draft one";
        b.onclick = function () { open(text, g); };
        strip.insertBefore(b, ref);
      });
    });
  }
  function later() { clearTimeout(timer); timer = setTimeout(decorate, 250); }
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("input", later);
  window.addEventListener("storage", function (e) { if (/^tk_assist/.test(e.key || "")) later(); });
  fetch("../../data/guidelines.json?" + VER).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) { list = d; later(); }, function () {});
})();
