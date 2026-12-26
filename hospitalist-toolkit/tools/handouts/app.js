/* Patient handouts tab: list, search, open, print, copy. No patient data is read or stored. */
(function () {
  const R = window.HandoutRules, $ = (id) => document.getElementById(id);
  const siteRoot = new URL("../../../", location.href).href;
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const closed = new Set();
  let ALL = [], REPO = [], MINE = [], picked = null;
  const blobUrls = {};
  // Added handouts (and their PDFs) live in IndexedDB, in this browser only.
  const db = () => new Promise((ok, bad) => { const r = indexedDB.open("tk-handouts", 1); r.onupgradeneeded = () => r.result.createObjectStore("h", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
  const tx = (mode, fn) => db().then((d) => new Promise((ok, bad) => { const t = d.transaction("h", mode), r = fn(t.objectStore("h")); t.oncomplete = () => { d.close(); ok(r.result); }; t.onerror = t.onabort = () => { d.close(); bad(t.error); }; }));
  const linkOf = (h) => (h.file ? (blobUrls[h.id] = blobUrls[h.id] || URL.createObjectURL(h.file)) : R.resolve(h.url, siteRoot));
  function merge() {
    const ids = new Set(REPO.map((h) => h.id));
    ALL = REPO.concat(MINE.filter((h) => !ids.has(h.id)).map((h) => Object.assign({ mine: true }, h)));
    const cats = R.allCategories(ALL), keep = $("cat").value;
    ALL = ALL.map((h) => Object.assign({}, h, { category: R.cleanCategory(h.category, cats) }));
    $("cat").innerHTML = '<option value="">All categories</option>' + cats.map((c) => `<option>${esc(c)}</option>`).join("");
    $("cat").value = cats.includes(keep) ? keep : "";
    $("handout-categories").innerHTML = cats.map((c) => `<option value="${esc(c)}"></option>`).join("");
    render();
  }
  function download(name, blob) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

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
    const url = linkOf(h), blurb = String(h.summary_blurb || "").trim();
    return `<article data-id="${esc(h.id)}"><h3>${esc(h.title)}</h3>
      <div class="meta">${h.mine ? "Added by you (this browser) · " : ""}${h.source ? esc(h.source) + " · " : ""}${h.last_verified ? "Verified " + esc(h.last_verified) : '<span class="warn">Not yet verified</span>'}</div>
      ${blurb ? `<pre>${esc(blurb)}</pre>` : ""}
      <div class="row">${url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open</a><button data-a="print">Print PDF</button>` : '<span class="warn">Bad link</span>'}
      ${blurb ? '<button data-a="copy">Copy blurb</button><button data-a="printblurb">Print blurb</button>' : ""}${h.file ? '<button data-a="download">Download PDF</button>' : '<button data-a="link">Copy link</button>'}${h.mine ? '<button data-a="delete">Delete</button>' : ""}</div></article>`;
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
    if (!url.startsWith("blob:") && new URL(url).origin !== location.origin) { window.open(url, "_blank", "noopener,noreferrer"); toast("Opened in a new tab. Press Ctrl+P to print."); return; }
    const old = $("printframe"); if (old) old.remove();
    const f = document.createElement("iframe"); f.id = "printframe"; f.style.cssText = "position:fixed;width:0;height:0;border:0";
    f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { window.open(url, "_blank", "noopener"); } };
    f.src = url; document.body.appendChild(f);
  }
  $("list").onclick = (e) => {
    const b = e.target.closest("button[data-a]"); if (!b) return;
    const h = ALL.find((x) => x.id === b.closest("article").dataset.id), a = b.dataset.a;
    if (a === "download") download(R.fileName(h.fileName || h.title), h.file);
    if (a === "delete" && confirm('Delete "' + h.title + '" from this browser?')) {
      tx("readwrite", (s) => s.delete(h.id)).then(() => { MINE = MINE.filter((x) => x.id !== h.id); merge(); toast("Deleted."); }, () => toast("Could not delete."));
    }
    if (a === "copy") copy(R.copyText(h.file ? Object.assign({}, h, { url: "" }) : h, siteRoot), "Blurb copied. Paste into discharge instructions.");
    if (a === "link") copy(linkOf(h), "Link copied.");
    if (a === "print") printPdf(linkOf(h));
    if (a === "printblurb") {
      $("sheet").innerHTML = `<h2>${esc(h.title)}</h2><pre>${esc(String(h.summary_blurb).trim())}</pre><p>${esc(h.source)}${h.file ? "" : ": " + esc(linkOf(h))}</p>`;
      window.print();
    }
  };
  $("q").oninput = render; $("cat").onchange = render;

  /* ---- Add handout form ---- */
  const err = (msg) => ($("err").textContent = msg || "");
  function showForm(on) {
    $("addform").hidden = !on; $("addbtn").setAttribute("aria-expanded", String(on));
    if (!on) { $("addform").reset(); picked = null; $("picked").textContent = ""; err(); }
  }
  async function pick(f) {
    if (!f) return;
    const head = await f.slice(0, 5).text();
    if (head !== "%PDF-") return err("That file is not a PDF.");
    if (f.size > 20 * 1024 * 1024) return err("PDF is over 20 MB.");
    picked = f; err(); $("picked").textContent = "Selected: " + f.name; $("url").value = "";
    if (!$("title").value) $("title").value = f.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ");
  }
  $("addbtn").onclick = () => showForm($("addform").hidden);
  $("cancel").onclick = () => showForm(false);
  $("drop").onclick = () => $("file").click();
  $("drop").onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("file").click(); } };
  $("file").onchange = () => { pick($("file").files[0]); $("file").value = ""; };
  $("url").oninput = () => { if ($("url").value && picked) { picked = null; $("picked").textContent = ""; } };
  // A file dropped beside the box must not replace the tab with the PDF.
  window.addEventListener("dragover", (e) => { e.preventDefault(); $("drop").classList.toggle("over", $("drop").contains(e.target)); });
  window.addEventListener("drop", (e) => {
    e.preventDefault(); $("drop").classList.remove("over");
    if (!$("addform").hidden && $("drop").contains(e.target)) pick(e.dataTransfer.files[0]);
  });
  $("addform").onsubmit = async (e) => {
    e.preventDefault();
    const val = (id) => $(id).value.trim(), url = val("url");
    if (!val("title") || !val("category")) return err("Title and category are needed.");
    if (!picked && !/^https?:\/\/\S+$/i.test(url)) return err("Add a PDF, or a link starting with https://");
    const h = { id: "user-" + Date.now().toString(36), title: val("title"), category: R.cleanCategory(val("category"), R.allCategories(ALL)), source: val("source"),
      tags: val("tags").split(",").map((t) => t.trim()).filter(Boolean), url: picked ? "" : url, summary_blurb: val("blurb"), last_verified: "" };
    if (picked) { h.file = picked; h.fileName = picked.name; }
    try { await tx("readwrite", (s) => s.put(h)); } catch (x) { return err("Could not save in this browser (storage blocked or full)."); }
    MINE.push(h); showForm(false); $("q").value = ""; $("cat").value = ""; closed.delete(h.category); merge(); toast("Handout added.");
  };
  $("export").onclick = () => {
    const out = R.exportList(REPO, MINE);
    download("patient_handouts.json", new Blob([JSON.stringify(out.list, null, 2) + "\n"], { type: "application/json" }));
    const mine = out.files.map((f) => ({ name: f.name, file: MINE.find((h) => h.id === f.id).file }));
    mine.forEach((f, i) => setTimeout(() => download(f.name, f.file), 400 * (i + 1)));
    toast(mine.length ? "Exported. Also put these in handouts/: " + mine.map((f) => f.name).join(", ") : "Exported patient_handouts.json.");
  };

  fetch(siteRoot + "data/patient_handouts.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(async (list) => {
      REPO = list;
      try { MINE = await tx("readonly", (s) => s.getAll()); } catch (e) { toast("Your added handouts could not be read in this browser."); }
      merge();
    })
    .catch((e) => { $("list").innerHTML = `<p class="warn">Could not load the handout list (${esc(e.message)}).</p>`; $("export").disabled = true; });
  if (location.hash === "#q") $("q").focus(); // opened from the notebook's "Patient Handouts" button
})();
