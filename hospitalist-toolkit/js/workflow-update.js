/* Workflow Update button + modal. Classic script, shared by the shell (index.html) and the Rounding Notebook (tools/round/index.html).
   Wires every [data-wfu] button. Builds a de-identified spec; Copy Markdown Spec, or Submit to GitHub Issue (pre-filled
   .github/ISSUE_TEMPLATE/workflow-update.yml form, opened in a new tab). Nothing is sent anywhere until the user submits on GitHub. */
(function (root) {
  var REPO = 'https://github.com/wdlexan/cerner-smart-apps/issues/new';
  var TYPES = ['Bug / Regression', 'Workflow Rule', 'Clinical Pearl / Watch-Out', 'UI / Layout'];
  var WARN = 'De-identified workflow details only — never enter patient names, PHN/MRN, or clinical PHI';
  var MAXURL = 7000;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function stamp(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function fields(f) {
    return { submitted_at: f.submitted_at || '', target_module: f.target_module || '', update_type: f.update_type || TYPES[0],
      change_request: f.change_request || '', acceptance_check: f.acceptance_check || '' };
  }
  function markdown(f) {
    f = fields(f);
    return '# [WORKFLOW-UPDATE] ' + f.update_type + '\n\n- **Submitted:** ' + f.submitted_at + '\n- **Target:** `' + f.target_module + '`\n- **Type:** ' + f.update_type +
      '\n\n## Requested Behavior / Change Specification\n' + f.change_request + '\n\n## Verification / Acceptance Check\n' + f.acceptance_check + '\n';
  }
  function issueUrl(f) {
    f = fields(f);
    var q = ['template=workflow-update.yml', 'labels=workflow-update', 'title=' + encodeURIComponent('[WORKFLOW-UPDATE] ' + f.update_type + ': ' + (f.target_module.split('/').slice(-2).join('/')))];
    ['submitted_at', 'target_module', 'update_type', 'change_request', 'acceptance_check'].forEach(function (k) { q.push(k + '=' + encodeURIComponent(f[k])); });
    var url = REPO + '?' + q.join('&');
    return { url: url, tooLong: url.length > MAXURL };
  }

  /* repo-relative path: /cerner-smart-apps/hospitalist-toolkit/tools/round/index.html -> hospitalist-toolkit/tools/round/index.html */
  function repoPath(p) {
    p = String(p || '').split('?')[0].split('#')[0];
    var i = p.indexOf('hospitalist-toolkit/');
    if (i >= 0) return p.slice(i);
    return p.replace(/^\/+/, '').replace(/^cerner-smart-apps\//, '');
  }

  /* Structure Spec: whitespace / line-break cleanup only (wording, quotes and conditions are never changed) + a DRAFT verification line. */
  var DRAFT = 'DRAFT (auto-generated template; review and edit before submitting. It is not clinical understanding): ';
  function clean(text) {
    return String(text || '').replace(/\r/g, '').replace(/\t/g, ' ').split('\n').map(function (l) { return l.replace(/[ \u00a0]+/g, ' ').trim(); })
      .join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function structure(raw, existingAcceptance, tool) {
    var req = clean(raw), have = String(existingAcceptance || '').trim();
    return { change_request: req, acceptance_check: have || (req ? DRAFT + '- [ ] In ' + (tool || 'the target tool') + ', the behavior described above appears and works as written; no console errors; other tabs behave as before.' : ''), drafted: !have && !!req };
  }

  function el(tag, props, html) { var e = document.createElement(tag); for (var k in props || {}) e.setAttribute(k, props[k]); if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

  function open() {
    if (document.getElementById('wfuModal')) return;
    var m = el('div', { id: 'wfuModal', style: 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:14px' });
    var lab = 'display:flex;flex-direction:column;gap:2px;font-size:12.5px;font-weight:600;color:#222';
    var ctl = 'width:100%;box-sizing:border-box;font:inherit;font-weight:400;padding:5px 7px;border:1px solid #bbb;border-radius:5px';
    m.innerHTML = '<div role="dialog" aria-label="Workflow Update" style="background:#fff;color:#222;border-radius:10px;padding:14px;width:min(640px,100%);max-height:92vh;overflow:auto;box-shadow:0 12px 40px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:8px;font:14px system-ui,sans-serif">' +
      '<div style="display:flex;gap:6px"><b style="flex:1;font-size:15px">Workflow Update</b><button type="button" id="wfuX" aria-label="Close" style="cursor:pointer">✕</button></div>' +
      '<div style="background:#fff4e5;border:1px solid #f0c36d;border-radius:6px;padding:6px 8px;font-size:12.5px">' + esc(WARN) + '</div>' +
      '<label style="' + lab + '">Submitted Timestamp<input id="wfu_submitted_at" type="text" style="' + ctl + '"></label>' +
      '<label style="' + lab + '">Target File / Tool Path<input id="wfu_target_module" type="text" style="' + ctl + '"></label>' +
      '<label style="' + lab + '">Update Type<select id="wfu_update_type" style="' + ctl + '">' + TYPES.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label style="' + lab + '">Requested Behavior / Change Specification<textarea id="wfu_change_request" rows="6" placeholder="' + esc(WARN) + '" style="' + ctl + '"></textarea></label>' +
      '<label style="' + lab + '">Verification / Acceptance Check<textarea id="wfu_acceptance_check" rows="3" placeholder="How will we know it works? (de-identified)" style="' + ctl + '"></textarea></label>' +
      '<div style="font-size:12px;color:#555">Reminder: confirm nothing here identifies a patient. Automatic keyword checks are not a substitute for reading it yourself before you copy or submit.</div>' +
      '<label style="display:flex;gap:6px;align-items:center;font-size:12.5px"><input type="checkbox" id="wfuPhiOk"> I have read this and it is de-identified (reminder only; nothing is blocked)</label>' +
      '<div id="wfuMsg" style="font-size:12.5px;min-height:1em;color:#b3261e"></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" id="wfuCopy" style="cursor:pointer">Copy Markdown Spec</button><button type="button" id="wfuStruct" style="cursor:pointer" title="Clean up whitespace and add a draft verification line (runs in this browser, no API)">Structure Spec</button><button type="button" id="wfuSubmit" style="cursor:pointer;font-weight:600">Submit to GitHub Issue</button><button type="button" id="wfuCancel" style="cursor:pointer;margin-left:auto">Close</button></div></div>';
    document.body.appendChild(m);
    var $ = function (id) { return document.getElementById('wfu_' + id); };
    $('submitted_at').value = stamp();
    $('target_module').value = repoPath(root.location.pathname);
    function read() { var o = {}; ['submitted_at', 'target_module', 'update_type', 'change_request', 'acceptance_check'].forEach(function (k) { o[k] = $(k).value; }); return o; }
    function msg(t, ok) { var e = document.getElementById('wfuMsg'); e.style.color = ok ? '#1b6e3a' : '#b3261e'; e.textContent = t; }
    function close() { m.remove(); document.removeEventListener('keydown', esc_); }
    function esc_(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', esc_);
    m.addEventListener('mousedown', function (e) { if (e.target === m) close(); });
    document.getElementById('wfuX').onclick = close; document.getElementById('wfuCancel').onclick = close;
    document.getElementById('wfuCopy').onclick = function () {
      var t = markdown(read());
      var done = function () { msg('Markdown spec copied.', true); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, function () { fallback(t); });
      else fallback(t);
      function fallback(s) { var ta = el('textarea'); ta.value = s; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { msg('Copy failed; select the text manually.'); } ta.remove(); }
    };
    document.getElementById('wfuStruct').onclick = function () {
      var f = read();
      if (!f.change_request.trim()) { msg('Type your rough notes into Requested Behavior first.'); return; }
      var r = structure(f.change_request, f.acceptance_check, f.target_module);
      $('change_request').value = r.change_request;
      $('acceptance_check').value = r.acceptance_check;
      msg(r.drafted ? 'Cleaned up. A DRAFT verification line was added: review it before submitting.' : 'Whitespace cleaned up. Verification check left as you wrote it.', true);
    };
    document.getElementById('wfuSubmit').onclick = function () {
      var f = read();
      if (!f.change_request.trim()) { msg('Describe the requested change first.'); return; }
      var r = issueUrl(f);
      if (r.tooLong) { msg('Too long for a pre-filled link: use Copy Markdown Spec and paste it into the issue form.'); return; }
      root.open(r.url, '_blank', 'noopener');
      msg('Opened the GitHub issue form in a new tab. Review it there and press Submit.', true);
    };
    $('change_request').focus();
  }

  function wire() {
    var bs = document.querySelectorAll('[data-wfu]');
    for (var i = 0; i < bs.length; i++) if (!bs[i].__wfu) { bs[i].__wfu = 1; bs[i].addEventListener('click', open); }
  }
  var api = { repoPath: repoPath, clean: clean, structure: structure, open: open, markdown: markdown, issueUrl: issueUrl, stamp: stamp, TYPES: TYPES, WARN: WARN, wire: wire };
  root.WorkflowUpdate = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root.document) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire(); }
})(typeof window !== 'undefined' ? window : globalThis);
