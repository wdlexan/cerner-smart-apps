/* Patient handouts tab: list, search, open, print, copy. No patient data is read or stored. */
(function () {
  const R = window.HandoutRules, $ = (id) => document.getElementById(id);
  const siteRoot = new URL("../../../", location.href).href;
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const closed = new Set();
  let ALL = [];

  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(t._h); t._h = setTimeout(() => (t.hidden = true), 3500);
  }
  function copy(text, done) {
    const old = () => {
      const a = document.createElement("textarea"); a.value = text; document.body.appendChild(a); a.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (e) {}
      a.remove(); toast(ok ? done : "Could not copy. Select the text and press Ctrl+C.");
    };
    try { navigator.clipboard.writeText(text).then(() => toast(done), old); } catch (e) { old(); }
  }
  function card(h) {
    const url = R.resolve(h.url, siteRoot), blurb = String(h.summary_blurb || "").trim();
    return `<article data-id="${esc(h.id)}"><h3>${esc(h.title)}</h3>
      <div class="meta">${esc(h.source)} · ${h.last_verified ? "Verified " + esc(h.last_verified) : '<span class="warn">Not yet verified</span>'}</div>
      ${blurb ? `<pre>${esc(blurb)}</pre>` : ""}
      <div class="row">${url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open</a><button data-a="print">Print PDF</button>` : '<span class="warn">Bad link</span>'}
      ${blurb ? '<button data-a="copy">Copy blurb</button><button data-a="printblurb">Print blurb</button>' : ""}<button data-a="link">Copy link</button></div></article>`;
  }
  function render() {
    const hits = R.search(ALL, $("q").value, $("cat").value);
    $("count").textContent = hits.length + " of " + ALL.length;
    $("list").innerHTML = R.categories(hits).map((c) => `<details data-c="${esc(c)}"${closed.has(c) ? "" : " open"}><summary>${esc(c)}</summary>${hits.filter((h) => h.category === c).map(card).join("")}</details>`).join("")
      || '<p class="meta">No handout matches.</p>';
    $("list").querySelectorAll("details").forEach((d) => (d.ontoggle = () => (d.open ? closed.delete(d.dataset.c) : closed.add(d.dataset.c))));
  }
  // Same-site PDFs can be sent straight to the printer; another site's PDF can only be opened (browser rule).
  function printPdf(url) {
    if (new URL(url).origin !== location.origin) { window.open(url, "_blank", "noopener,noreferrer"); toast("Opened in a new tab. Press Ctrl+P to print."); return; }
    const old = $("printframe"); if (old) old.remove();
    const f = document.createElement("iframe"); f.id = "printframe"; f.style.cssText = "position:fixed;width:0;height:0;border:0";
    f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { window.open(url, "_blank", "noopener"); } };
    f.src = url; document.body.appendChild(f);
  }
  $("list").onclick = (e) => {
    const b = e.target.closest("button[data-a]"); if (!b) return;
    const h = ALL.find((x) => x.id === b.closest("article").dataset.id), a = b.dataset.a;
    if (a === "copy") copy(R.copyText(h, siteRoot), "Blurb copied. Paste into discharge instructions.");
    if (a === "link") copy(R.resolve(h.url, siteRoot), "Link copied.");
    if (a === "print") printPdf(R.resolve(h.url, siteRoot));
    if (a === "printblurb") {
      $("sheet").innerHTML = `<h2>${esc(h.title)}</h2><pre>${esc(String(h.summary_blurb).trim())}</pre><p>${esc(h.source)}: ${esc(R.resolve(h.url, siteRoot))}</p>`;
      window.print();
    }
  };
  $("q").oninput = render; $("cat").onchange = render;

  fetch(siteRoot + "data/patient_handouts.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then((list) => {
      ALL = list;
      $("cat").innerHTML = '<option value="">All categories</option>' + R.categories(ALL).map((c) => `<option>${esc(c)}</option>`).join("");
      render();
    })
    .catch((e) => { $("list").innerHTML = `<p class="warn">Could not load the handout list (${esc(e.message)}).</p>`; });
})();
