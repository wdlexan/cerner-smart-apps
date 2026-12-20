/* HaH catchment lookup widget (logic: ../../js/hah-catchment.js). Pick a community or type a note ("Royal Oak east of Wilkinson"): shows VGH HaH (blue) / RJH HaH (red). */
(function () {
  var C = window.HahCatchment, host = document.getElementById("catch");
  if (!C || !host) return;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var COL = { VGH: ["#1d4ed8", "#dbeafe"], RJH: ["#b91c1c", "#fee2e2"], AMBIGUOUS: ["#92400e", "#fef3c7"], OUT_OF_AREA: ["#4b5563", "#e5e7eb"] };
  host.innerHTML = '<div class="card"><h2>HaH catchment checker <span class="note">VGH vs RJH · Island Health map, revised ' + C.REVISED + '</span></h2>' +
    '<div class="grid"><label>Pick a community<select id="catSel"><option value="">— choose —</option>' + C.OPTIONS.map(function (o) { return '<option value="' + esc(o.value) + '">' + esc(o.label) + "</option>"; }).join("") + '</select></label>' +
    '<label>…or type a community / street note<input type="text" id="catTxt" placeholder="e.g. Royal Oak east of Wilkinson, Esquimalt west of Lampson" autocomplete="off"></label></div>' +
    '<div id="catOut" aria-live="polite" style="margin-top:10px"></div>' +
    '<p class="note" style="margin:8px 0 0">Blue = VGH HaH, red = RJH HaH. Split areas need a side (Esquimalt at Lampson St, Royal Oak at Wilkinson Rd / Hwy 17, Saanichton at Island View Rd). No addresses or postal codes are looked up or stored. Confirm borderline homes with the HaH program.</p></div>';
  var sel = document.getElementById("catSel"), txt = document.getElementById("catTxt"), out = document.getElementById("catOut");
  function show(q) {
    if (!String(q).trim()) { out.innerHTML = ""; return; }
    var r = C.getHaHCatchment(q), c = COL[r.site];
    out.innerHTML = '<div style="border-left:6px solid ' + c[0] + ';background:' + c[1] + ';border-radius:6px;padding:10px 12px"><b style="font-size:20px;color:' + c[0] + '">' + esc(C.label(r.site)) + '</b><div style="margin-top:3px">' + esc(r.note) + "</div></div>";
  }
  sel.addEventListener("change", function () { txt.value = ""; show(sel.value); });
  txt.addEventListener("input", function () { sel.value = ""; show(txt.value); });
})();
