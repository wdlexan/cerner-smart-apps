/* Admission summary highlighter: pure logic (no DOM). window.SH + module.exports.
   find(text) -> [{s,e,cls}] non-overlapping; toHtml(text) -> escaped html with <mark class="tk-hl-.." data-hl-source="auto">;
   plainOf(html) -> plain text of a stored summaryHtml. Keyword lists are unverified decision support. */
(function (root) {
  'use strict';
  var CLS = { hx: 'tk-hl-hx', abn: 'tk-hl-abn', concern: 'tk-hl-concern' };
  var COLORS = { hx: '#FEF08A', abn: '#FECACA', concern: '#BAE6FD' };
  var W = function (s) { return '\\b(?:' + s + ')\\b'; };
  // word rules (skipped when negated)
  var WORD = [
    ['abn', W('fever|febrile|hypotension|hypotensive|AKI|acute kidney injury|hyperkal(?:a)?emia|hypokal(?:a)?emia|crackles|rales|consolidation|meningismus|nuchal rigidity|hemipar[ae]sis|hemiplegia|facial droop|aphasia|dysarthria|focal (?:neuro(?:logic(?:al)?)? )?deficits?|(?:elevated|raised|rising) (?:serum )?creatinine|creatinine (?:elevated|raised|rising)|howell[- ]jolly(?: bod(?:y|ies))?')],
    ['hx', W('transplant(?:ed|ation)?|splenectomy|asplenia|asplenic|cirrhosis|cirrhotic|neutropeni[ac]|immunosuppress(?:ed|ion|ive)|tacrolimus|prednisone|warfarin|apixaban|rivaroxaban|lithium|amiodarone|chemotherapy')],
    ['concern', '(?:' + W('pending|rule[ -]out|awaiting|concerning for|high risk for') + '|(?<![\\w/])r/o(?![\\w/]))']
  ];
  // numeric rules: [cls, regex with value in group 1, predicate]
  var NUM = [
    ['abn', /\b(?:T|Temp(?:erature)?|Tmax)\s*[:=]?\s*(\d{2}(?:\.\d)?)(?:\s*°?\s*C)?(?![\d/])/g, function (v) { return v >= 38 && v < 45; }],
    ['abn', /\bSBP\s*[:=]?\s*(\d{2,3})(?!\d)/gi, function (v) { return v < 95 && v >= 30; }],
    ['abn', /\bBP\s*[:=]?\s*(\d{2,3})\s*\/\s*\d{2,3}/g, function (v) { return v < 95 && v >= 30; }],
    ['abn', /\b(?:HR|heart rate|pulse)\s*[:=]?\s*(\d{2,3})(?!\d)/gi, function (v) { return v > 105 && v < 300; }],
    ['abn', /\b(?:SpO2|O2 sats?|O2 saturations?|sats?)\s*[:=]?\s*(\d{2,3})\s*%?/gi, function (v) { return v < 92 && v >= 40; }],
    ['abn', /\blactate\s*[:=]?\s*(\d+(?:\.\d+)?)/gi, function (v) { return v >= 2; }]
  ];
  var NEG = /\b(?:no|denies|denied|denying|without|negative for|neg for|nil|not|absence of|absent|free of|ruled out|r\/o'?d out)\b/i;

  function negated(text, idx) {
    var before = text.slice(Math.max(0, idx - 45), idx);
    var cut = Math.max(before.lastIndexOf('\n'), before.lastIndexOf('.'), before.lastIndexOf(';'), before.lastIndexOf(':'), before.search(/\bbut\b(?![\s\S]*\bbut\b)/));
    if (cut >= 0) before = before.slice(cut + 1);
    return NEG.test(before);
  }
  var PRI = { abn: 0, hx: 1, concern: 2 };
  function find(text) {
    text = String(text == null ? '' : text);
    var all = [], m, re;
    WORD.forEach(function (r) {
      re = new RegExp(r[1], 'gi');
      while ((m = re.exec(text))) {
        if (!m[0]) { re.lastIndex++; continue; }
        if (r[0] !== 'concern' && negated(text, m.index)) continue;
        all.push({ s: m.index, e: m.index + m[0].length, cls: r[0] });
      }
    });
    NUM.forEach(function (r) {
      re = new RegExp(r[1].source, r[1].flags);
      while ((m = re.exec(text))) {
        var v = parseFloat(m[1]);
        if (r[2](v)) all.push({ s: m.index, e: m.index + m[0].length, cls: r[0] });
      }
    });
    all.sort(function (a, b) { return a.s - b.s || (b.e - b.s) - (a.e - a.s) || PRI[a.cls] - PRI[b.cls]; });
    var out = [], end = -1;
    all.forEach(function (x) { if (x.s >= end) { out.push(x); end = x.e; } });
    return out;
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function toHtml(text) {
    text = String(text == null ? '' : text);
    var o = '', i = 0;
    find(text).forEach(function (x) {
      o += esc(text.slice(i, x.s)) + '<mark class="' + CLS[x.cls] + '" data-hl-source="auto">' + esc(text.slice(x.s, x.e)) + '</mark>';
      i = x.e;
    });
    return o + esc(text.slice(i));
  }
  function plainOf(html) {
    return String(html || '').replace(/<\/?mark\b[^>]*>/gi, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  }
  /* "+ Problem" on a highlight: clean title (no Markdown symbols), duplicate guard over active AND resolved problems */
  function cleanTitle(t) {
    return String(t == null ? '' : t).replace(/[`*_#>~|\[\]]+/g, ' ').replace(/^\s*[-+\u2022]\s+/, '').replace(/\s+/g, ' ').replace(/^[\s.,;:\-\u2013\u2014]+|[\s.,;:\-\u2013\u2014]+$/g, '');
  }
  function normTitle(t) { return cleanTitle(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function addProblem(p, text) {
    var t = cleanTitle(text);
    if (!t) return 'empty';
    p.admission = p.admission || {};
    p.admission.problems = p.admission.problems || [];
    var k = normTitle(t);
    if (p.admission.problems.some(function (x) { return x && x.text && normTitle(x.text) === k; })) return 'exists';
    p.admission.problems.push({ text: t, status: 'Active', plan: '', course: '', src: 'summary-hl' });
    return 'added';
  }
  var API = { find: find, toHtml: toHtml, plainOf: plainOf, esc: esc, CLS: CLS, COLORS: COLORS, cleanTitle: cleanTitle, addProblem: addProblem };
  root.SH = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
