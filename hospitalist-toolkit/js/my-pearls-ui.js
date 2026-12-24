/* My Pearls UI (classic script): window.TKMyPearlsUI. Needs js/my-pearls.js (window.TKMyPearls).
   mountBanner(host, {targetType,targetId,targetLabel}) = the compact collapsible "My Pearls" banner (lavender tint + "Personal note" badge, so it is never mistaken for guideline content).
   mountTab(host) = the central "My Pearls" tab (search, filter pills, cards, New Pearl, Export / Import JSON, Copy All as Markdown, OneDrive sync).
   autoMount() puts the banner at the top of a tool page: the shell sets window.__tkToolKey / __tkToolLabel in the frame before injecting this script (shell.js attachMyPearls).
   OneDrive: the file handle lives in the Rounding notebook frame (tools/round/index.html); this tab asks that frame to sync (cloudSync) and schedules a write after every change (cloudSchedule).
   Collapsed state is per topic in localStorage tk_my_pearls_ui_v1. Personal notes only, no PHI. */
(function (root) {
  'use strict';
  var MP = root.TKMyPearls, doc = root.document; if (!MP || !doc) return;
  var UI_KEY = 'tk_my_pearls_ui_v1';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function uiGet() { try { return JSON.parse(root.localStorage.getItem(UI_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function uiSet(o) { try { root.localStorage.setItem(UI_KEY, JSON.stringify(o)); } catch (e) {} }
  function tkey(t) { return t.targetType + ':' + MP.slug(t.targetId); }
  function dateOf(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); }

  var CSS = '.mp{font:13px/1.4 Arial,sans-serif;margin:6px 0;border:1px solid #c9b9ea;border-left:4px solid #7c5cc4;background:#f5f0fd;border-radius:6px;color:#2b2140}' +
    '.mp.mp-empty{border:0;background:none;margin:2px 0}.mp *{box-sizing:border-box}' +
    '.mp-h{display:flex;align-items:center;gap:8px;padding:4px 8px;flex-wrap:wrap}.mp-tog{border:0;background:none;font:inherit;font-weight:700;color:#4a2f8f;cursor:pointer;padding:2px 0}' +
    '.mp-badge{font-size:11px;background:#7c5cc4;color:#fff;border-radius:10px;padding:1px 8px;white-space:nowrap}' +
    '.mp button.mp-b2,.mp-add{border:1px solid #b9a6e0;background:#fff;color:#4a2f8f;border-radius:5px;font:inherit;font-size:12px;padding:2px 8px;cursor:pointer}' +
    '.mp-add{margin-left:auto}.mp-empty .mp-add{margin-left:0;border-style:dashed;background:transparent;color:#6b52a6}.mp button:hover{background:#ece3fb}' +
    '.mp-body{padding:0 8px 8px}.mp-n{background:#fff;border:1px solid #e0d6f3;border-radius:5px;padding:6px 8px;margin-top:5px}' +
    '.mp-t{white-space:pre-wrap;word-break:break-word}.mp-m{display:flex;gap:6px;align-items:center;margin-top:4px;font-size:11px;color:#6b5d8a;flex-wrap:wrap}' +
    '.mp-site{background:#e9defa;border-radius:8px;padding:0 7px;color:#4a2f8f}.mp-ed textarea{width:100%;min-height:64px;font:inherit;border:1px solid #b9a6e0;border-radius:4px;padding:5px;resize:vertical}' +
    '.mp-ed input.mp-s{font:inherit;font-size:12px;width:110px;border:1px solid #b9a6e0;border-radius:4px;padding:2px 5px}.mp-hint{font-size:11px;color:#8a4b00;margin-top:3px}' +
    '.mpt{max-width:980px;margin:0 auto;padding:10px;font:14px/1.45 Arial,sans-serif;color:#2b2140}.mpt h1{font-size:19px;margin:2px 0 8px;color:#4a2f8f}' +
    '.mpt-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px}.mpt button,.mpt select,.mpt input[type=text],.mpt input[type=search]{font:inherit;font-size:13px}' +
    '.mpt button.mpt-b{border:1px solid #b9a6e0;background:#fff;color:#4a2f8f;border-radius:6px;padding:4px 10px;cursor:pointer}.mpt button.mpt-b:hover{background:#ece3fb}' +
    '.mpt button.mpt-p{background:#7c5cc4;color:#fff;border-color:#7c5cc4}.mpt button.mpt-p:hover{background:#68489f}' +
    '.mpt-q{flex:1;min-width:200px;border:1px solid #b9a6e0;border-radius:6px;padding:5px 9px}.mpt-pills{display:flex;gap:5px;flex-wrap:wrap;margin:4px 0}' +
    '.mpt-pill{border:1px solid #cdbff0;background:#fff;border-radius:14px;padding:2px 11px;cursor:pointer;font-size:12px;color:#4a2f8f}.mpt-pill.on{background:#7c5cc4;border-color:#7c5cc4;color:#fff}' +
    '.mpt-card{border:1px solid #d9cdf1;border-left:4px solid #7c5cc4;background:#faf7ff;border-radius:6px;padding:8px 10px;margin:8px 0}' +
    '.mpt-tgt{display:inline-block;border:0;border-radius:12px;background:#e9defa;color:#3b2579;font-weight:700;font-size:12px;padding:2px 10px;cursor:pointer;margin-right:5px}' +
    '.mpt-tgt:hover{background:#d8c8f5;text-decoration:underline}.mpt-kind{font-size:11px;color:#6b5d8a}.mpt-st{font-size:12px;color:#4a2f8f;min-height:16px;margin:2px 0}' +
    '.mpt-form{border:1px solid #b9a6e0;background:#fff;border-radius:6px;padding:8px;margin:8px 0}.mpt-form label{display:block;font-size:12px;color:#4a2f8f;margin:5px 0 2px}' +
    '.mpt-form input[type=text],.mpt-form textarea{width:100%;border:1px solid #b9a6e0;border-radius:4px;padding:5px;font:inherit}.mpt-form textarea{min-height:80px}' +
    '.mpt-empty{color:#6b5d8a;padding:18px;text-align:center}';
  function css() { if (doc.getElementById('mpCss')) return; var s = doc.createElement('style'); s.id = 'mpCss'; s.textContent = CSS; (doc.head || doc.documentElement).appendChild(s); }
  function sitesList() { if (doc.getElementById('mpSites')) doc.getElementById('mpSites').remove(); var d = doc.createElement('datalist'); d.id = 'mpSites'; d.innerHTML = MP.siteTags().map(function (s) { return '<option value="' + esc(s) + '">'; }).join(''); doc.body.appendChild(d); }

  /* ---- jumping to a tool / topic ---- */
  function toolList() {
    try { var t = root.parent && root.parent !== root && root.parent.TK_TOOLS; if (Array.isArray(t)) return t.filter(function (x) { return x.key !== 'mypearls'; }).map(function (x) { return { key: x.key, label: x.label }; }); } catch (e) {}
    return [];
  }
  function jump(p) {
    var key = p.targetType === 'tool' ? p.targetId : '';
    if (p.targetType === 'condition') key = toolList().some(function (t) { return t.key === p.targetId; }) ? p.targetId : 'round';
    if (!key) return;
    try { (root.parent && root.parent !== root ? root.parent : root).postMessage(p.targetType === 'condition' && key === 'round' ? { type: 'HT_OPEN_MODULE_LINK', tool: 'round', tab: 'problems' } : { type: 'HT_OPEN_MODULE_LINK', tool: key }, root.location.origin); } catch (e) {}
  }

  /* ---- OneDrive hook: the Rounding notebook frame owns the linked file ---- */
  function roundFrame() {
    try { var fs = root.parent.document.querySelectorAll('iframe'); for (var i = 0; i < fs.length; i++) { var w = fs[i].contentWindow; if (w && /tools\/round\//.test(w.location.pathname)) return w; } } catch (e) {}
    return null;
  }
  function cloudPush() { try { var w = roundFrame(); if (w && w.cloudSchedule) w.cloudSchedule(); } catch (e) {} }
  MP.onChange(cloudPush);
  function cloudState() {
    var w = roundFrame(); if (!w) return { ok: false, msg: 'OneDrive sync: open the Rounding notebook tab once so it can reach your linked file.' };
    var s = w.TKCloudState && w.TKCloudState(); if (!s || !s.linked) return { ok: false, w: w, msg: 'OneDrive sync: no file linked. In the Rounding notebook use \u201cLink OneDrive file\u201d; My Pearls then travel in that file automatically.' };
    if (!s.ok) return { ok: false, w: w, msg: 'OneDrive file \u201c' + s.name + '\u201d needs permission: open the Rounding notebook tab and press Reconnect.' };
    return { ok: true, w: w, name: s.name };
  }

  /* ---- banner ---- */
  var hosts = [];
  function editor(n) {
    return '<div class="mp-n mp-ed" data-id="' + esc(n.id || '') + '"><textarea placeholder="' + esc(MP.PHI_NOTICE) + '" aria-label="My pearl text">' + esc(n.text || '') + '</textarea>' +
      '<div class="mp-hint">' + esc(MP.PHI_NOTICE) + '</div><div class="mp-m"><label>Site <input class="mp-s" type="text" list="mpSites" maxlength="24" value="' + esc(n.siteTag || 'All') + '"></label>' +
      '<button type="button" class="mp-b2" data-act="save">Save</button><button type="button" class="mp-b2" data-act="cancel">Cancel</button></div></div>';
  }
  /* Assistant switches (js/assist-prefs.js): Off hides the banner; "addPearl" unticked hides the add buttons only */
  function off() { return !!root.TKAssist && root.TKAssist.level() === 1; }
  function canAdd() { return !root.TKAssist || root.TKAssist.has('addPearl'); }
  var ADD_EMPTY = '+ Add My Pearl';
  function bannerHtml(h) {
    var st = h._mp, t = st.target, list = MP.forTarget(t.targetType, t.targetId), open = !uiGet().collapsed || !uiGet().collapsed[tkey(t)];
    if (off()) return '';
    if (!list.length && !st.adding) return !canAdd() ? '' : '<div class="mp mp-empty"><button type="button" class="mp-add" data-act="add" title="Add a personal pearl for ' + esc(t.targetLabel) + '">' + ADD_EMPTY + '</button></div>';
    var body = list.map(function (n) {
      if (st.editing === n.id) return editor(n);
      return '<div class="mp-n" data-id="' + esc(n.id) + '"><div class="mp-t">' + esc(n.text) + '</div><div class="mp-m"><span class="mp-site">' + esc(n.siteTag) + '</span><span>' + esc(dateOf(n.updatedAt)) + '</span>' +
        '<button type="button" class="mp-b2" data-act="edit">Edit</button><button type="button" class="mp-b2" data-act="del">Delete</button></div></div>';
    }).join('') + (st.adding ? editor({}) : '');
    return '<div class="mp"><div class="mp-h"><button type="button" class="mp-tog" data-act="tog" aria-expanded="' + open + '">' + (open ? '\u25BE' : '\u25B8') + ' \uD83D\uDCDD My Pearls' + (t.targetLabel ? ' \u2014 ' + esc(t.targetLabel) : '') + ' (' + list.length + ')</button>' +
      '<span class="mp-badge" title="Your own note, not guideline content">Personal note</span>' + (canAdd() ? '<button type="button" class="mp-add" data-act="add">+ Add</button>' : '') + '</div>' + (open || st.adding ? '<div class="mp-body">' + body + '</div>' : '') + '</div>';
  }
  function mountBanner(host, target) {
    css(); host._mp = { target: target, adding: false, editing: '' };
    function render() { host.innerHTML = bannerHtml(host); var ta = host.querySelector('.mp-ed textarea'); if (ta && !host._mp.focused) { host._mp.focused = true; ta.focus(); } }
    host._mpRender = render;
    function commit(ed) {
      var st = host._mp, text = ed.querySelector('textarea').value.trim(), site = ed.querySelector('.mp-s').value.trim() || 'All', id = ed.getAttribute('data-id'), r;
      if (!text) { st.adding = false; st.editing = ''; st.focused = false; render(); return; }
      r = id ? MP.update(id, { text: text, siteTag: site }) : MP.add({ targetType: target.targetType, targetId: target.targetId, targetLabel: target.targetLabel, text: text, siteTag: site });
      if (r.ok) { st.adding = false; st.editing = ''; st.focused = false; if (doc.getElementById('mpSites')) sitesList(); }
      render();
    }
    host.addEventListener('mousedown', function (e) { if (e.target.closest && e.target.closest('[data-act="cancel"]')) host._mp.cancel = true; });
    host.addEventListener('focusout', function (e) {
      var ed = e.target.closest && e.target.closest('.mp-ed'); if (!ed) return;
      setTimeout(function () { if (host._mp.cancel) { host._mp.cancel = false; return; } if (!host.contains(doc.activeElement) || !ed.contains(doc.activeElement)) { if (ed.isConnected) commit(ed); } }, 0);
    });
    host.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-act]'); if (!b) return; var act = b.getAttribute('data-act'), st = host._mp, n = b.closest('.mp-n'), id = n && n.getAttribute('data-id');
      if (act === 'tog') { var u = uiGet(); u.collapsed = u.collapsed || {}; u.collapsed[tkey(target)] = !(u.collapsed[tkey(target)]); uiSet(u); }
      else if (act === 'add') { sitesList(); st.adding = true; st.editing = ''; st.focused = false; var u2 = uiGet(); if (u2.collapsed && u2.collapsed[tkey(target)]) { u2.collapsed[tkey(target)] = false; uiSet(u2); } }
      else if (act === 'edit') { sitesList(); st.editing = id; st.adding = false; st.focused = false; }
      else if (act === 'cancel') { st.adding = false; st.editing = ''; st.focused = false; host._mp.cancel = false; }
      else if (act === 'save') { commit(n); return; }
      else if (act === 'del') { if (root.confirm && !root.confirm('Delete this personal pearl?')) return; MP.remove(id); }
      render();
    });
    hosts.push(host); render(); return host;
  }
  function refreshHosts() {
    hosts = hosts.filter(function (h) { return h.isConnected; });
    hosts.forEach(function (h) { if (h._mp && !h._mp.adding && !h._mp.editing && h._mpRender) h._mpRender(); });
  }
  MP.onChange(refreshHosts);
  try { root.addEventListener('storage', function (e) { if (e.key === MP.KEY) { MP.reload(); refreshHosts(); if (root.__mpTabRender) root.__mpTabRender(); }
    else if (root.TKAssist && /^tk_assist/.test(e.key || '')) refreshHosts(); }); } catch (e) {}

  function autoMount() {
    var key = root.__tkToolKey; if (!key || key === 'mypearls' || doc.getElementById('tkMyPearls') || !doc.body) return;
    var host = doc.createElement('div'); host.id = 'tkMyPearls'; doc.body.insertBefore(host, doc.body.firstChild);
    mountBanner(host, { targetType: 'tool', targetId: key, targetLabel: root.__tkToolLabel || key });
  }
  /* Rounding notebook: one banner per diagnosis (template) that matches the active problems. */
  function mountConditions(host, texts) {
    css(); var found = MP.matchConditions(texts), empty = []; host.innerHTML = '';
    function slot() { var d = doc.createElement('div'); host.appendChild(d); return d; }
    found.forEach(function (c) { if (MP.forTarget(c.targetType, c.targetId).length) mountBanner(slot(), c); else empty.push(c); });
    if (empty.length === 1) mountBanner(slot(), empty[0]); else if (empty.length) mountPicker(slot(), empty);
    return found.length;
  }
  /* several diagnoses with no pearl yet share ONE "+ Add My Pearl" button, which then asks which one */
  function mountPicker(box, list) {
    var open = false;
    box._mp = { adding: false, editing: '' };
    box._mpRender = function () {
      box.innerHTML = off() || !canAdd() ? '' : '<div class="mp mp-empty"><button type="button" class="mp-add" data-pick="open" aria-expanded="' + open + '">' + ADD_EMPTY + '</button>' +
        (open ? list.map(function (c, i) { return ' <button type="button" class="mp-add" data-pick="' + i + '">' + esc(c.targetLabel) + '</button>'; }).join('') : '') + '</div>';
    };
    box.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-pick]'); if (!b) return; e.stopPropagation();
      var v = b.getAttribute('data-pick');
      if (v === 'open') { open = !open; box._mpRender(); return; }
      var d = doc.createElement('div'); box.parentNode.insertBefore(d, box); mountBanner(d, list.splice(+v, 1)[0]);
      var add = d.querySelector('[data-act="add"]'); if (add) add.click();
      open = false; if (list.length) box._mpRender(); else box.remove();
    });
    hosts.push(box); box._mpRender();
  }

  /* ---- central tab ---- */
  function download(name, text) { var a = doc.createElement('a'), u = root.URL.createObjectURL(new root.Blob([text], { type: 'application/json' })); a.href = u; a.download = name; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { root.URL.revokeObjectURL(u); }, 2000); }
  function copyText(text) {
    if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) return root.navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) { var t = doc.createElement('textarea'); t.value = text; doc.body.appendChild(t); t.select(); var ok = false; try { ok = doc.execCommand('copy'); } catch (e) {} t.remove(); ok ? res() : rej(new Error('copy blocked')); });
  }
  /* Send plain text to the shell's open-patient Daily Note (shell.js appendDailyNote: saves to localStorage and updates the live notebook). From the pop-out the message goes to
     the opener's top window (the shell). Resolves 'added', or 'fallback' when there is no shell / no open patient / no answer, so the caller can copy to the clipboard instead. */
  function toNote(text) {
    return new Promise(function (res) {
      var target = null;
      try { if (root.opener && !root.opener.closed) target = root.opener.top || root.opener; else if (root.parent && root.parent !== root) target = root.parent; } catch (e) { target = null; }
      if (!target) { res('fallback'); return; }
      var id = 'mp' + Date.now() + Math.random().toString(36).slice(2), done = false, t = null;
      function fin(s) { if (done) return; done = true; root.removeEventListener('message', on); clearTimeout(t); res(s); }
      function on(e) { var d = e.data; if (d && d.type === 'HT_DAILY_NOTE_RESULT' && d.reqId === id) fin(d.status === 'added' || d.status === 'dup' ? 'added' : 'fallback'); }
      root.addEventListener('message', on); t = setTimeout(function () { fin('fallback'); }, 2000);
      try { target.postMessage({ type: 'HT_APPEND_DAILY_NOTE', text: text, source: 'my pearls', reqId: id }, root.location.origin); } catch (e) { fin('fallback'); }
    });
  }
  function mountTab(host) {
    css(); var F = { q: '', type: 'all', site: '' }, adding = false, editing = '', status = '';
    var tpls = root.DIAGNOSIS_TEMPLATES || [];
    function topics() {
      var o = [{ type: 'general', id: 'general', label: 'General', v: 'General (no specific topic)' }];
      toolList().forEach(function (t) { o.push({ type: 'tool', id: t.key, label: t.label, v: t.label + ' \u2014 tool' }); });
      tpls.forEach(function (t) { var l = String(t.title || t.id).replace(/\s+Template$/i, ''); o.push({ type: 'condition', id: t.id, label: l, v: l + ' \u2014 health issue' }); });
      return o;
    }
    function form(n) {
      var tp = topics(), cur = n.id ? (tp.filter(function (t) { return t.type === n.targetType && t.id === n.targetId; })[0] || { v: n.targetLabel }) : { v: '' };
      return '<div class="mpt-form" id="mptForm" data-id="' + esc(n.id || '') + '"><label>Tool / calculator or health issue (type to search; or type your own health issue)</label>' +
        '<input type="text" id="mptTgt" list="mptTopics" value="' + esc(cur.v) + '" placeholder="e.g. Heart failure (CHF) \u2014 tool, COPD \u2014 health issue, or General" autocomplete="off">' +
        '<datalist id="mptTopics">' + tp.map(function (t) { return '<option value="' + esc(t.v) + '">'; }).join('') + '</datalist>' +
        '<label>Site tag (optional)</label><input type="text" id="mptSite" list="mpSites" maxlength="24" value="' + esc(n.siteTag || 'All') + '" style="max-width:160px">' +
        '<label>Pearl / reminder</label><textarea id="mptText" placeholder="' + esc(MP.PHI_NOTICE) + '">' + esc(n.text || '') + '</textarea><div class="mp-hint">' + esc(MP.PHI_NOTICE) + '</div>' +
        '<div style="margin-top:6px"><button type="button" class="mpt-b mpt-p" data-a="fsave">Save</button> <button type="button" class="mpt-b" data-a="fcancel">Cancel</button></div></div>';
    }
    function cards() {
      var list = MP.search(F); if (!list.length) return '<div class="mpt-empty">' + (MP.all().length ? 'No personal pearls match this search.' : 'No personal pearls yet. Press \u201c+ New Pearl\u201d, or use \u201c+ Add My Pearl\u201d at the top of any tool.') + '</div>';
      var groups = {}, order = []; list.forEach(function (p) { var k = p.targetType + ':' + p.targetId; if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(p); });
      return order.map(function (k) {
        var g = groups[k], p0 = g[0], kind = p0.targetType === 'tool' ? 'Tool / app' : p0.targetType === 'condition' ? 'Health issue' : 'General';
        return '<div class="mpt-card"><div><button type="button" class="mpt-tgt" data-a="jump" data-id="' + esc(p0.id) + '" title="Open ' + esc(p0.targetLabel) + '">' + esc(p0.targetLabel) + ' \u2197</button><span class="mpt-kind">' + kind + '</span></div>' +
          g.map(function (p) {
            if (editing === p.id) return form(p);
            return '<div class="mp-n" data-id="' + esc(p.id) + '"><div class="mp-t">' + esc(p.text) + '</div><div class="mp-m"><span class="mp-site">' + esc(p.siteTag) + '</span><span>' + esc(dateOf(p.updatedAt)) + '</span>' +
              '<button type="button" class="mp-b2 mpt-b" data-a="copy" title="Add this pearl to the open patient\u2019s Daily Note as plain text (copies to the clipboard if no note is open)">Copy into Daily Note</button><button type="button" class="mp-b2 mpt-b" data-a="edit">Edit</button><button type="button" class="mp-b2 mpt-b" data-a="del">Delete</button></div></div>';
          }).join('') + '</div>';
      }).join('');
    }
    function pill(on, a, v, label) { return '<button type="button" class="mpt-pill' + (on ? ' on' : '') + '" data-a="' + a + '" data-v="' + esc(v) + '">' + esc(label) + '</button>'; }
    function render() {
      var keep = host.querySelector('#mptQ'), had = keep && doc.activeElement === keep, pos = keep ? keep.selectionStart : 0, n = MP.all().length;
      host.innerHTML = '<div class="mpt"><h1>\uD83D\uDCDD My Pearls <span class="mp-badge">Personal notes (' + n + ')</span></h1>' +
        '<div class="mpt-bar"><button type="button" class="mpt-b mpt-p" data-a="new">+ New Pearl</button><button type="button" class="mpt-b" data-a="export">Export JSON</button><button type="button" class="mpt-b" data-a="import">Import JSON</button>' +
        '<input type="file" id="mptFile" accept=".json,application/json" hidden><button type="button" class="mpt-b" data-a="md">Copy All as Markdown</button><button type="button" class="mpt-b" data-a="copyvis" title="Add every pearl currently shown (after search and filters) to the open patient\u2019s Daily Note as plain text, one per line">Copy Visible into Daily Note</button><button type="button" class="mpt-b" data-a="pop" title="Open My Pearls in its own window; its Copy buttons still write into the main window\u2019s Daily Note">Pop out</button><button type="button" class="mpt-b" data-a="cloud" title="Merge with the OneDrive file linked in the Rounding notebook">Sync with OneDrive</button></div>' +
        '<div class="mpt-st" role="status">' + esc(status) + '</div>' + (adding ? form({}) : '') +
        '<div class="mpt-bar"><input type="search" class="mpt-q" id="mptQ" placeholder="Search keyword, tool / health issue name, or site tag\u2026" value="' + esc(F.q) + '"></div>' +
        '<div class="mpt-pills">' + pill(F.type === 'all', 'type', 'all', 'All') + pill(F.type === 'tool', 'type', 'tool', 'Tools/Apps') + pill(F.type === 'condition', 'type', 'condition', 'Health Issues/Diagnoses') + pill(F.type === 'general', 'type', 'general', 'General') + '</div>' +
        '<div class="mpt-pills">' + pill(!F.site, 'site', '', 'All sites') + MP.siteTags().filter(function (s) { return s.toLowerCase() !== 'all'; }).map(function (s) { return pill(F.site.toLowerCase() === s.toLowerCase(), 'site', s, s); }).join('') + '</div>' +
        '<div id="mptList">' + cards() + '</div></div>';
      if (had) { var q = host.querySelector('#mptQ'); q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) {} }
    }
    function listOnly() { host.querySelector('#mptList').innerHTML = cards(); }
    function resolve(txt) {
      txt = String(txt || '').trim(); if (!txt) return null; var hit = topics().filter(function (t) { return t.v.toLowerCase() === txt.toLowerCase(); })[0];
      if (hit) return { targetType: hit.type, targetId: hit.id, targetLabel: hit.label };
      var plain = txt.replace(/\s*\u2014\s*(tool|health issue)\s*$/i, '').trim(); return /^general/i.test(plain) ? { targetType: 'general', targetId: 'general', targetLabel: 'General' } : { targetType: 'condition', targetId: MP.slug(plain), targetLabel: plain };
    }
    function flash(b, label) { var old = b.getAttribute('data-l') || b.textContent; b.setAttribute('data-l', old); b.textContent = label; clearTimeout(b._t); b._t = setTimeout(function () { b.textContent = old; b.removeAttribute('data-l'); }, 1500); }
    function sendNote(text, b) {
      if (!text) { say('Nothing to add.'); return; }
      toNote(text).then(function (r) {
        if (r === 'added') { flash(b, 'Added to Daily Note \u2713'); say('Added to Daily Note.'); return; }
        copyText(text).then(function () { say('No active Daily Note open \u2014 copied to clipboard'); flash(b, 'Copied \u2713'); }, function () { say('No active Daily Note open \u2014 copy was blocked by the browser.'); });
      });
    }
    function say(s) { status = s; var el = host.querySelector('.mpt-st'); if (el) el.textContent = s; }
    host.addEventListener('input', function (e) { if (e.target.id === 'mptQ') { F.q = e.target.value; listOnly(); } });
    host.addEventListener('change', function (e) {
      if (e.target.id !== 'mptFile' || !e.target.files[0]) return; var fr = new root.FileReader();
      fr.onload = function () { var r = MP.merge(String(fr.result)); e.target.value = ''; status = r.error ? r.error : 'Imported: ' + r.added + ' new, ' + r.updated + ' updated (newer wins), ' + r.skipped + ' unchanged' + (r.deleted ? ', ' + r.deleted + ' deleted' : '') + '.'; render(); };
      fr.readAsText(e.target.files[0]);
    });
    host.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a'), v = b.getAttribute('data-v'), n = b.closest('.mp-n'), id = (n && n.getAttribute('data-id')) || b.getAttribute('data-id');
      if (a === 'type') { F.type = v; render(); } else if (a === 'site') { F.site = v; render(); }
      else if (a === 'new') { sitesList(); adding = true; editing = ''; render(); var t = host.querySelector('#mptTgt'); if (t) t.focus(); }
      else if (a === 'fcancel') { adding = false; editing = ''; render(); }
      else if (a === 'fsave') {
        var fm = host.querySelector('#mptForm'), fid = fm.getAttribute('data-id'), tg = resolve(host.querySelector('#mptTgt').value), text = host.querySelector('#mptText').value, site = host.querySelector('#mptSite').value.trim() || 'All', r;
        if (!tg) { say('Pick a tool or health issue (or General).'); return; }
        r = fid ? MP.update(fid, Object.assign({ text: text, siteTag: site }, tg)) : MP.add(Object.assign({ text: text, siteTag: site }, tg));
        if (!r.ok) { say(r.error); return; } adding = false; editing = ''; status = 'Saved.'; render();
      }
      else if (a === 'edit') { sitesList(); editing = id; adding = false; render(); }
      else if (a === 'del') { if (root.confirm && !root.confirm('Delete this personal pearl?')) return; MP.remove(id); status = 'Deleted.'; render(); }
      else if (a === 'jump') { var p = MP.byId(id); if (p) jump(p); }
      else if (a === 'export') { download(MP.BACKUP_NAME, MP.exportJSON()); say('Exported ' + MP.BACKUP_NAME + '.'); }
      else if (a === 'import') { host.querySelector('#mptFile').click(); }
      else if (a === 'copy') { var cp = MP.byId(id); if (cp) sendNote(MP.toPlain(cp), b); }
      else if (a === 'copyvis') { var vis = MP.search(F); if (!vis.length) { say('No visible pearls to copy.'); return; } sendNote(vis.map(MP.toPlain).filter(Boolean).join('\n'), b); }
      else if (a === 'pop') { try { root.open('pearls-popout.html', 'mpPearlsPop', 'width=560,height=820'); } catch (e) { say('Pop-up blocked by the browser.'); } }
      else if (a === 'md') { copyText(MP.toMarkdown()).then(function () { say('Copied ' + MP.all().length + ' pearl(s) as Markdown.'); }, function () { say('Copy was blocked by the browser. Use Export JSON instead.'); }); }
      else if (a === 'cloud') {
        var cs = cloudState(); if (!cs.ok) { say(cs.msg); return; } say('Syncing with ' + cs.name + '\u2026');
        Promise.resolve(cs.w.cloudSync()).then(function () { MP.reload(); status = 'Synced with ' + cs.name + ' (newer edit wins per pearl).'; render(); }, function (err) { say('OneDrive sync failed: ' + (err && err.message || err)); });
      }
    });
    root.__mpTabRender = function () { if (!adding && !editing) render(); };
    sitesList(); render(); return host;
  }

  var api = { mountBanner: mountBanner, mountTab: mountTab, mountConditions: mountConditions, autoMount: autoMount, jump: jump, cloudState: cloudState };
  root.TKMyPearlsUI = api;
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', autoMount); else autoMount();
})(typeof window !== 'undefined' ? window : globalThis);
