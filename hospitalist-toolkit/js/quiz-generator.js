/* Clinical Quiz (window.QG + module.exports). Classic script. Logic + a non-blocking drawer / panel.
   DRAFT / unverified teaching content: generated questions come from clinical pearls (tk_clinical_pearls_v1 entries via TKClinicalPearls.getAllPearls, optional `quiz` object), the Daily Discovery file
   data/daily_pearls.json (tagged "Daily Draft" / sourceType daily_update) and data/quiz_core_bank.json (the 8 Time-Out cognitive biases). Check wording before relying on it.
   Privacy: nothing here reads the chart, FHIR or any patient field; vignettes are built only from pearl trigger words / takeaways. Never auto-opens: QG.openDrawer() runs only from a click.
   Pearl `quiz` object: {stem, options:[4 strings], correctIndex:0-3, rationale, sourceType}. A pearl without one gets a generated 4-option vignette (trigger + takeaway + category).
   Progress (Leitner boxes, spaced repetition) is kept in localStorage tk_quiz_progress_v1 = {v:1, items:{<qid>:{box,due,seen,right,last}}, prefs:{mode,filter}}.
   API: cleanQuiz, forPearl, forDaily, forBias, buildBank, loadData, progress helpers (load/save/record/isDue/stats/reset), filterBank, openDrawer, close, mountPanel. */
(function (root) {
  'use strict';
  var PKEY = 'tk_quiz_progress_v1', DAY = [0, 1, 3, 7, 14, 30];
  var FILTERS = [['due', 'Due Now'], ['all', 'All'], ['pearl', 'Clinical Pearls'], ['daily', 'Daily Updates'], ['bias', 'Cognitive Biases']];
  var FILL = ['Observe and repeat the exam tomorrow; no further assessment is needed.', 'Start broad-spectrum antibiotics now without further assessment.', 'Reassure the patient and discharge without follow-up.', 'Defer any action until the next outpatient visit.'];
  var DAILY_WRONG = ['It applies to every patient regardless of the study population, so practice should change immediately.', 'It comes from a single report, so it can be dismissed without reading the full text.', 'It proves causation and replaces local guidelines.'];

  function txt(s, n) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 500); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hash(s) { var h = 5381; s = String(s); for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h; }
  function today(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function addDays(ds, n) { var p = ds.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2] + n); return today(d); }

  /* ---- optional quiz object on a pearl ---- */
  function cleanQuiz(q) {
    if (!q || typeof q !== 'object') return null;
    var o = (Array.isArray(q.options) ? q.options : []).map(function (x) { return txt(x, 300); }).filter(Boolean), ci = parseInt(q.correctIndex, 10), stem = txt(q.stem, 700);
    if (!stem || o.length !== 4 || !(ci >= 0 && ci < 4)) return null;
    return { stem: stem, options: o, correctIndex: ci, rationale: txt(q.rationale, 700), sourceType: txt(q.sourceType, 30) || 'clinical_pearl' };
  }
  function place(correct, wrong, id) { var pos = hash(id) % 4, o = wrong.slice(0, 3); o.splice(pos, 0, correct); return { options: o, correctIndex: pos }; }
  function firstTerms(p) { var g = p.triggerGroups || p.allGroups || [], t = []; g.slice(0, 2).forEach(function (grp) { if (grp && grp[0]) t.push(String(grp[0])); }); return t; }
  function answerOf(p) { return txt(p.action || p.pearl, 300); }

  /* generated vignette for a pearl: trigger terms -> stem, takeaway (action, else pearl) -> correct option, other pearls' takeaways -> distractors */
  function forPearl(p, all) {
    var id = 'p:' + p.id, q = cleanQuiz(p.quiz), base = { id: id, type: 'pearl', refId: p.id, title: txt(p.title, 100), category: txt(p.category, 40), tag: 'Clinical Pearl' };
    if (q) return Object.assign(base, q, { generated: false });
    var t = firstTerms(p), correct = answerOf(p); if (!correct) return null;
    var useAction = !!p.action, stem = 'A ward patient has ' + (t.length ? t.join(' together with ') : txt(p.title, 80)) + '. ' + (useAction ? 'What is the best next step?' : 'Which statement is the best clinical pearl?');
    var pool = (all || []).filter(function (x) { return x.id !== p.id && answerOf(x) && answerOf(x) !== correct && (!useAction || x.action); });
    pool.sort(function (a, b) { var sa = (a.category === p.category ? 0 : 1e9) + (hash(a.id + p.id) % 1000), sb = (b.category === p.category ? 0 : 1e9) + (hash(b.id + p.id) % 1000); return sa - sb; });
    var wrong = [], seen = {}; seen[correct] = 1; pool.forEach(function (x) { var a = answerOf(x); if (wrong.length < 3 && !seen[a]) { seen[a] = 1; wrong.push(a); } });
    FILL.forEach(function (f) { if (wrong.length < 3 && !seen[f]) { seen[f] = 1; wrong.push(f); } });
    var pl = place(correct, wrong, id);
    return Object.assign(base, { stem: stem, options: pl.options, correctIndex: pl.correctIndex, rationale: txt(p.pearl, 500), sourceType: 'clinical_pearl', generated: true });
  }
  /* Daily Discovery draft (data/daily_pearls.json): headline + takeaway; decoys are generic over-reach statements */
  function forDaily(d) {
    if (!d || !d.id || !d.headline || !d.takeaway || String(d.status || 'draft') !== 'draft') return null;
    var id = 'd:' + d.id, pl = place(txt(d.takeaway, 300), DAILY_WRONG, id);
    return { id: id, type: 'daily', refId: d.id, title: txt(d.headline, 140), category: txt(d.category, 40), tag: 'Daily Draft', draft: true, generated: true, sourceType: 'daily_update',
      stem: 'New evidence' + (d.source ? ' (' + txt(d.source, 80) + ')' : '') + ': "' + txt(d.headline, 200) + '". Which statement best reflects the finding?', options: pl.options, correctIndex: pl.correctIndex,
      rationale: txt([d.population ? 'Population: ' + d.population + '.' : ''].concat(d.guardrails || []).join(' '), 700) + ' Draft from an unreviewed daily candidate.' };
  }
  function forBias(b) {
    var q = cleanQuiz(b); if (!q || !b.id) return null;
    return { id: 'b:' + b.id, type: 'bias', refId: b.id, title: txt(b.name, 60), category: 'Cognitive bias', tag: 'Cognitive Bias', generated: false, stem: q.stem, options: q.options, correctIndex: q.correctIndex, sourceType: 'cognitive_bias',
      rationale: q.rationale + (b.debias ? ' To counter it: ' + txt(b.debias, 300) : '') };
  }
  /* fallback when the core bank file is unavailable: describe-the-bias questions from DTO.BIASES */
  function biasFallback(list) {
    return (list || []).map(function (b, i, a) {
      var wrong = a.filter(function (x) { return x.name !== b.name; }).map(function (x) { return x.name; }); wrong.sort(function (x, y) { return hash(x + b.name) - hash(y + b.name); });
      var pl = place(b.name, wrong, 'b:' + b.name);
      return { id: 'b:' + txt(b.name, 40).toLowerCase().replace(/[^a-z0-9]+/g, '_'), type: 'bias', refId: b.name, title: b.name, category: 'Cognitive bias', tag: 'Cognitive Bias', generated: true, sourceType: 'cognitive_bias', stem: 'Which cognitive bias is this? ' + txt(b.desc, 300), options: pl.options, correctIndex: pl.correctIndex, rationale: b.name + ': ' + txt(b.desc, 300) };
    });
  }
  function buildBank(src) {
    src = src || {}; var P = (src.pearls || []).filter(function (p) { return p && p.id; }), out = [];
    P.forEach(function (p) { var q = forPearl(p, P); if (q) out.push(q); });
    (src.daily || []).forEach(function (d) { var q = forDaily(d); if (q) out.push(q); });
    var bz = ((src.core && src.core.biases) || []).map(forBias).filter(Boolean); if (!bz.length) bz = biasFallback(src.dtoBiases);
    return out.concat(bz);
  }

  /* ---- progress (spaced repetition) ---- */
  function ls() { try { return root.localStorage || null; } catch (e) { return null; } }
  function load() { var l = ls(), o = null; try { o = l && JSON.parse(l.getItem(PKEY) || 'null'); } catch (e) { } if (!o || typeof o !== 'object' || typeof o.items !== 'object' || !o.items) o = { v: 1, items: {}, prefs: {} }; o.prefs = o.prefs || {}; return o; }
  function save(o) { var l = ls(); try { if (l) l.setItem(PKEY, JSON.stringify(o)); } catch (e) { } return o; }
  function isDue(prog, id, now) { var it = prog.items[id]; return !it || it.due <= (now || today()); }
  function record(prog, id, right, now) {
    now = now || today(); var it = prog.items[id] || { box: 0, seen: 0, right: 0 };
    it.box = right ? Math.min(it.box + 1, DAY.length - 1) : 1; it.seen++; if (right) it.right++; it.last = now; it.due = addDays(now, DAY[it.box]); prog.items[id] = it; return it;
  }
  function stats(bank, prog, now) { var n = 0, d = 0; bank.forEach(function (q) { if (prog.items[q.id]) n++; if (isDue(prog, q.id, now)) d++; }); return { total: bank.length, reviewed: n, due: d }; }
  function filterBank(bank, prog, key, now) {
    var f = bank.filter(function (q) { return key === 'due' ? isDue(prog, q.id, now) : key === 'pearl' ? q.type === 'pearl' : key === 'daily' ? q.type === 'daily' : key === 'bias' ? q.type === 'bias' : true; });
    if (key === 'due') f.sort(function (a, b) { var da = prog.items[a.id] ? prog.items[a.id].due : '0000', db = prog.items[b.id] ? prog.items[b.id].due : '0000'; return da < db ? -1 : da > db ? 1 : hash(a.id) - hash(b.id); });
    return f;
  }

  /* ---- data loading (browser) ---- */
  var cfg = { dailyUrl: '', coreUrl: '' }, cache = { daily: [], core: null, loaded: false };
  function guessBase() { try { return new URL('../../../data/', root.location.href).href; } catch (e) { return 'data/'; } }
  function loadData(opts) {
    opts = opts || {}; var base = opts.base || guessBase(), f = typeof fetch === 'function' ? fetch : null; if (!f) { cache.loaded = true; return Promise.resolve(cache); }
    function get(u) { return Promise.resolve(f(u + '?t=' + Date.now(), { cache: 'no-store' })).then(function (r) { if (!r || !r.ok) throw new Error('HTTP ' + (r && r.status)); return r.json(); }); }
    return Promise.all([get(cfg.coreUrl || base + 'quiz_core_bank.json').catch(function () { return null; }), get(cfg.dailyUrl || base + 'daily_pearls.json').catch(function () { return []; })]).then(function (r) {
      cache.core = r[0]; cache.daily = Array.isArray(r[1]) ? r[1] : []; cache.loaded = true; return cache;
    });
  }
  function currentBank() {
    var P = []; try { P = (root.TKClinicalPearls && root.TKClinicalPearls.getAllPearls()) || []; } catch (e) { }
    return buildBank({ pearls: P, daily: cache.daily, core: cache.core, dtoBiases: root.DTO && root.DTO.BIASES });
  }

  /* ---- UI: drawer / panel ---- */
  var styled = false;
  function css() {
    if (styled || typeof document === 'undefined') return; styled = true; var s = document.createElement('style');
    s.textContent = '#qzDr{position:fixed;top:0;right:0;bottom:0;width:min(450px,100%);background:#fff;color:#111;z-index:40;box-shadow:-4px 0 18px rgba(0,0,0,.25);overflow:auto;padding:12px 16px;box-sizing:border-box;font:14px/1.45 Arial,sans-serif}' +
      '.qz button{font:inherit;padding:3px 10px;margin:2px 3px 2px 0;border:1px solid #888;border-radius:6px;background:#f6f6f6;cursor:pointer}.qz button.on{background:#27456f;color:#fff;border-color:#27456f}.qz button:disabled{opacity:.55;cursor:default}' +
      '.qz h3{margin:0 0 6px;font-size:18px}.qz .qopt{display:block;width:100%;text-align:left;margin:5px 0;padding:7px 10px}.qz .qopt.ok{background:#e3f4e8;border-color:#2f855a}.qz .qopt.bad{background:#fbe5e2;border-color:#c0392b}' +
      '.qz .qtag{display:inline-block;font-size:11px;font-weight:700;padding:1px 8px;border-radius:10px;background:#eef3fa;border:1px solid #4a6fa5;color:#27456f;margin-right:4px}.qz .qtag.dd{background:#fff4d6;border-color:#e0b400;color:#7a5b00}' +
      '.qz .qmut{color:#666;font-size:12px}.qz .qrat{background:#f4f7fb;border-left:3px solid #4a6fa5;padding:6px 10px;margin:8px 0}.qz .qbar{margin:6px 0}';
    document.head.appendChild(s);
  }
  function Panel(el, opts) {
    opts = opts || {}; var prog = load(), S = { filter: opts.filter || prog.prefs.filter || 'due', mode: opts.mode || prog.prefs.mode || 'self', i: 0, picked: -1, reveal: false, queue: [], bank: [], want: opts.id || '' };
    function rebuild(keep) {
      S.bank = currentBank(); var q = filterBank(S.bank, prog, S.filter);
      if (S.want) { var w = S.bank.filter(function (x) { return x.id === S.want || x.refId === S.want; })[0]; if (w) { q = [w].concat(q.filter(function (x) { return x.id !== w.id; })); } S.want = ''; }
      if (opts.quick && !q.length && S.filter === 'due' && S.bank.length) { S.filter = 'all'; q = filterBank(S.bank, prog, 'all'); }
      S.queue = q; if (!keep) { S.i = 0; S.picked = -1; S.reveal = false; }
    }
    function answer(right) { var q = S.queue[S.i]; if (!q) return; record(prog, q.id, right); save(prog); }
    function draw() {
      var st = stats(S.bank, prog), q = S.queue[S.i], prec = S.mode === 'prec';
      var h = '<h3>Clinical Quiz</h3><div class="qmut">Draft teaching content for clinician review. Generic vignettes; no patient data is read or shown.</div>';
      h += '<div class="qbar">' + FILTERS.map(function (f) { var n = f[0] === 'due' ? st.due : ''; return '<button type="button" data-f="' + f[0] + '" class="' + (S.filter === f[0] ? 'on' : '') + '">' + f[1] + (n !== '' ? ' (' + n + ')' : '') + '</button>'; }).join('') + '</div>';
      h += '<div class="qbar"><button type="button" data-m="self" class="' + (!prec ? 'on' : '') + '" aria-pressed="' + !prec + '">Self-Study</button><button type="button" data-m="prec" class="' + (prec ? 'on' : '') + '" aria-pressed="' + prec + '">Bedside Precepting</button></div>';
      if (!q) h += '<p>' + (S.filter === 'due' ? 'Nothing is due right now. Choose All to keep practising.' : 'No questions in this group yet.') + '</p>';
      else {
        var shown = prec ? S.reveal : S.picked >= 0;
        h += '<div><span class="qtag' + (q.draft ? ' dd' : '') + '">' + esc(q.tag) + '</span>' + (q.category ? '<span class="qmut">' + esc(q.category) + '</span>' : '') + '<span class="qmut"> · ' + (S.i + 1) + ' of ' + S.queue.length + '</span></div>';
        h += '<p><b>' + esc(q.stem) + '</b></p>';
        h += q.options.map(function (o, k) {
          var cls = shown ? (k === q.correctIndex ? ' ok' : (k === S.picked ? ' bad' : '')) : '';
          return '<button type="button" class="qopt' + cls + '" data-o="' + k + '"' + (prec || shown ? ' disabled' : '') + '>' + String.fromCharCode(65 + k) + '. ' + esc(o) + '</button>';
        }).join('');
        if (prec && !S.reveal) h += '<div class="qbar"><span class="qmut">Ask the learner to commit to an answer, then reveal.</span> <button type="button" data-a="reveal">Reveal answer</button></div>';
        if (shown) {
          h += '<div class="qrat"><b>Answer: ' + String.fromCharCode(65 + q.correctIndex) + '.</b> ' + esc(q.rationale || '') + '</div>';
          if (prec && S.picked < 0) h += '<div class="qbar">Learner was: <button type="button" data-a="right">Correct</button><button type="button" data-a="wrong">Needs review</button></div>';
          else h += '<div class="qbar"><button type="button" data-a="next">Next question</button></div>';
        }
      }
      h += '<div class="qmut" style="margin-top:10px">Reviewed ' + st.reviewed + ' of ' + st.total + ' · due ' + st.due + ' · <button type="button" data-a="reset" style="font-size:11px">Reset progress</button></div>';
      el.innerHTML = h;
    }
    el.classList.add('qz');
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('button'); if (!b || !el.contains(b)) return; var d = b.dataset, q = S.queue[S.i];
      if (d.f) { S.filter = d.f; prog.prefs.filter = d.f; save(prog); rebuild(); }
      else if (d.m) { S.mode = d.m; prog.prefs.mode = d.m; save(prog); S.picked = -1; S.reveal = false; }
      else if (d.o != null && q && S.picked < 0) { S.picked = +d.o; answer(S.picked === q.correctIndex); }
      else if (d.a === 'reveal') S.reveal = true;
      else if (d.a === 'right' || d.a === 'wrong') { answer(d.a === 'right'); S.picked = d.a === 'right' ? q.correctIndex : (q.correctIndex + 1) % 4; }
      else if (d.a === 'next') { S.i++; if (S.i >= S.queue.length) { rebuild(); } S.picked = -1; S.reveal = false; }
      else if (d.a === 'reset') { if (typeof confirm !== 'function' || confirm('Reset all quiz progress on this device?')) { prog.items = {}; save(prog); rebuild(); } }
      draw();
    });
    rebuild(); draw();
    loadData(opts).then(function () { rebuild(true); if (S.i >= S.queue.length) S.i = 0; draw(); });
    return { refresh: function () { rebuild(); draw(); } };
  }
  function openDrawer(opts) {
    if (typeof document === 'undefined') return null; css(); var d = document.getElementById('qzDr');
    if (!d) { d = document.createElement('aside'); d.id = 'qzDr'; d.className = 'no-print'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'false'); d.setAttribute('aria-label', 'Clinical Quiz'); document.body.appendChild(d); }
    var x = document.createElement('div'); x.style.cssText = 'text-align:right'; x.innerHTML = '<button type="button" id="qzX" style="font:inherit;padding:3px 10px;border:1px solid #888;border-radius:6px;background:#f6f6f6;cursor:pointer">Close ✕</button>';
    d.innerHTML = ''; d.appendChild(x); var body = document.createElement('div'); d.appendChild(body);
    document.getElementById('qzX').onclick = close; return Panel(body, opts);
  }
  function mountPanel(el, opts) { css(); return Panel(el, opts); }
  function close() { var d = typeof document !== 'undefined' && document.getElementById('qzDr'); if (d) d.parentNode.removeChild(d); }
  if (typeof document !== 'undefined') document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

  var QG = { PROGRESS_KEY: PKEY, FILTERS: FILTERS, cleanQuiz: cleanQuiz, forPearl: forPearl, forDaily: forDaily, forBias: forBias, biasFallback: biasFallback, buildBank: buildBank, loadProgress: load, saveProgress: save, record: record, isDue: isDue, stats: stats,
    filterBank: filterBank, loadData: loadData, currentBank: currentBank, openDrawer: openDrawer, mountPanel: mountPanel, close: close, today: today, hash: hash, config: function (o) { Object.assign(cfg, o || {}); } };
  root.QG = QG;
  if (typeof module !== 'undefined' && module.exports) module.exports = QG;
})(typeof window !== 'undefined' ? window : globalThis);
