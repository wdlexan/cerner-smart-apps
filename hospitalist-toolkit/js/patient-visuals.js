/* Patient Visuals (window.PV + module.exports). Classic script.
   DRAFT CLINICAL CONTENT: every explanation and red-flag bullet below is a draft written for clinician review.
   Nothing here has been verified against local protocols or patient-education standards. Edit before use with patients.
   Privacy: this file never reads a chart, FHIR resource or patient field. Matching takes plain text handed in by the caller;
   the drawer and handout only ever show the entry's own generic text. No patient identifiers are added anywhere. */
(function (root) {
  'use strict';
  var DRAFT_NOTE = 'DRAFT - written for clinician review. Not yet approved patient education.';

  /* ---- tiny inline SVG helpers (all diagrams are generic body-part drawings) ---- */
  function svg(title, inner) {
    return '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + title + '"><title>' + title + '</title>' +
      '<rect width="200" height="120" rx="8" fill="#f4f7fb"/>' + inner + '</svg>';
  }
  var HEART = '<path d="M100 98 C58 70 52 40 76 32 C90 28 98 36 100 44 C102 36 110 28 124 32 C148 40 142 70 100 98Z" fill="#e57373" stroke="#b71c1c" stroke-width="2"/>';
  var LUNGS = '<path d="M92 24 V54 M108 24 V54" stroke="#555" stroke-width="3"/>' +
    '<path d="M90 40 C70 36 46 56 44 90 C44 100 58 102 70 96 C84 90 90 76 90 60Z" fill="#90caf9" stroke="#1565c0" stroke-width="2"/>' +
    '<path d="M110 40 C130 36 154 56 156 90 C156 100 142 102 130 96 C116 90 110 76 110 60Z" fill="#90caf9" stroke="#1565c0" stroke-width="2"/>';
  var KIDNEY = '<path d="M72 30 C46 34 40 70 62 88 C72 96 84 90 80 78 C76 68 90 66 90 52 C90 38 82 28 72 30Z" fill="#a1887f" stroke="#4e342e" stroke-width="2"/>' +
    '<path d="M128 30 C154 34 160 70 138 88 C128 96 116 90 120 78 C124 68 110 66 110 52 C110 38 118 28 128 30Z" fill="#a1887f" stroke="#4e342e" stroke-width="2"/>';
  function lbl(x, y, t) { return '<text x="' + x + '" y="' + y + '" font-size="10" text-anchor="middle" fill="#1d2433" font-family="Arial,sans-serif">' + t + '</text>'; }
  function arrow(x1, y1, x2, y2) { return '<path d="M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2 + '" stroke="#c62828" stroke-width="2.5" marker-end="url(#a)"/>'; }
  var DEFS = '<defs><marker id="a" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6Z" fill="#c62828"/></marker></defs>';

  /* ---- Clinical teaching diagrams (wide 2-panel SVGs, viewBox 0 0 640 300): left = what is happening, right = how treatment helps. Self-contained vector art: no external URLs, fonts or images, so it works offline in the pocket build. ---- */
  var DIAG = (function () {
  /* ---- clinical teaching diagrams: wide 2-panel illustrations (viewBox 0 0 640 300). Left = "What is happening", right = "How treatment helps".
     All shapes are inline vector paths (no external URLs, fonts or images) so they work offline in the pocket build. Generic anatomy only: no patient data. ---- */
  var DX = (function () {
    var DX = {};
    var FONT = 'font-family="Arial,Helvetica,sans-serif"';
    var TONE = { red: ['#fdecea', '#b3261e', '#5a120d'], blue: ['#e6f0fb', '#1e5fa8', '#0f2f57'], green: ['#e6f4ea', '#1e7a46', '#0d3d22'], amber: ['#fff4d6', '#a56a00', '#4d3200'], grey: ['#eef1f5', '#6b778a', '#2b3340'] };
    var DEFS = '<defs>' +
      '<linearGradient id="pvgLung" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7cfc9"/><stop offset="1" stop-color="#e9a39b"/></linearGradient>' +
      '<linearGradient id="pvgFluid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fb1ea" stop-opacity=".78"/><stop offset="1" stop-color="#2f78c4" stop-opacity=".92"/></linearGradient>' +
      '<linearGradient id="pvgPus" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3d77a" stop-opacity=".85"/><stop offset="1" stop-color="#d5a62e" stop-opacity=".92"/></linearGradient>' +
      '<linearGradient id="pvgKid" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d27468"/><stop offset="1" stop-color="#8f3a36"/></linearGradient>' +
      '<linearGradient id="pvgKidDim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b79a95"/><stop offset="1" stop-color="#7c615e"/></linearGradient>' +
      '<linearGradient id="pvgSkin" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f3dac6"/><stop offset="1" stop-color="#e4bfa3"/></linearGradient>' +
      '<linearGradient id="pvgBody" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c9d4e2"/><stop offset="1" stop-color="#9fb0c6"/></linearGradient>' +
      '<marker id="pvmR" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10Z" fill="#b3261e"/></marker>' +
      '<marker id="pvmB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10Z" fill="#1e5fa8"/></marker>' +
      '<marker id="pvmG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10Z" fill="#1e7a46"/></marker>' +
      '<marker id="pvmK" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10Z" fill="#445"/></marker>' +
      '</defs>';
    function X(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
    function pill(cx, cy, lines, tone) {
      lines = [].concat(lines); var t = TONE[tone || 'grey'], n = 0; lines.forEach(function (l) { n = Math.max(n, l.length); });
      var w = Math.round(n * 6.6 + 18), h = lines.length * 15 + 8, x = Math.round(cx - w / 2), y = Math.round(cy - h / 2);
      return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + Math.min(12, h / 2) + '" fill="' + t[0] + '" stroke="' + t[1] + '" stroke-width="1.2"/>' +
        lines.map(function (l, i) { return '<text x="' + cx + '" y="' + (y + 16 + i * 15) + '" text-anchor="middle" font-size="12.5" font-weight="700" fill="' + t[2] + '" ' + FONT + '>' + X(l) + '</text>'; }).join('');
    }
    function lead(x1, y1, x2, y2, c) { return '<path d="M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2 + '" stroke="' + (c || '#6b778a') + '" stroke-width="1.3"/><circle cx="' + x2 + '" cy="' + y2 + '" r="3" fill="' + (c || '#6b778a') + '"/>'; }
    function arrow(d, k, w, dash) { var c = { R: '#b3261e', B: '#1e5fa8', G: '#1e7a46', K: '#445' }[k]; return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + (w || 3) + '" stroke-linecap="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + ' marker-end="url(#pvm' + k + ')"/>'; }
    function txt(x, y, s, o) { o = o || {}; var tw = Math.round(String(s).length * (o.s || 12) * .56); return '<text x="' + x + '" y="' + y + '" text-anchor="' + (o.a || 'middle') + '" font-size="' + (o.s || 12) + '" font-weight="' + (o.w || 600) + '" fill="' + (o.c || '#2b3340') + '" ' + FONT + '>' + X(s) + '</text>'; }
    function panel(x, title, col, inner) {
      return '<rect x="' + x + '" y="8" width="308" height="284" rx="12" fill="#fff" stroke="#c9d3df" stroke-width="1.5"/>' +
        '<rect x="' + (x + 10) + '" y="15" width="' + Math.round(title.length * 7.2 + 18) + '" height="20" rx="10" fill="' + col + '"/>' +
        '<text x="' + (x + 19) + '" y="29" font-size="11.5" font-weight="700" letter-spacing=".7" fill="#fff" ' + FONT + '>' + X(title) + '</text>' +
        '<g transform="translate(' + x + ',40)">' + inner + '</g>';
    }
    function frame(label, L, R) {
      return '<svg viewBox="0 0 640 300" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + X(label) + '"><title>' + X(label) + '</title>' + DEFS +
        '<rect width="640" height="300" rx="14" fill="#e9eff6"/>' + panel(8, 'WHAT IS HAPPENING', '#b3261e', L) + panel(324, 'HOW TREATMENT HELPS', '#1e7a46', R) +
        '<circle cx="320" cy="150" r="13" fill="#fff" stroke="#c9d3df" stroke-width="1.5"/><path d="M314 150 H325 M321 145 L326 150 L321 155" fill="none" stroke="#445" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    /* ---- anatomy parts ---- */
    var LR = 'M-12 58 C-32 46 -58 56 -66 92 C-74 134 -70 172 -56 190 C-44 204 -20 204 -12 194 C-8 150 -10 100 -12 58Z';
    var LL = 'M12 58 C32 46 58 56 66 92 C74 134 70 172 56 190 C44 204 26 204 18 194 C14 180 22 168 28 154 C20 140 14 120 12 58Z';
    function bronchi(s) { return 'M' + s * 22 + ' 66 L' + s * 40 + ' 88 L' + s * 52 + ' 112 L' + s * 56 + ' 140 M' + s * 40 + ' 88 L' + s * 30 + ' 116 L' + s * 34 + ' 150 M' + s * 52 + ' 112 L' + s * 44 + ' 140 L' + s * 44 + ' 168 M' + s * 30 + ' 116 L' + s * 22 + ' 140'; }
    /* trachea + bronchi + two lungs; origin = top of trachea, lungs span about x -74..74, y 46..204. uid keeps clip ids unique. fill = gradient id */
    function lungs(uid, o) {
      o = o || {}; var f = o.fill || 'url(#pvgLung)';
      return '<defs><clipPath id="pvc' + uid + '"><path d="' + LR + '"/><path d="' + LL + '"/></clipPath></defs>' +
        '<path d="' + LR + '" fill="' + f + '" stroke="#b5605a" stroke-width="2"/><path d="' + LL + '" fill="' + f + '" stroke="#b5605a" stroke-width="2"/>' +
        '<path d="M-66 118 C-50 124 -30 118 -12 108 M-62 152 C-44 146 -28 150 -12 144 M64 122 C48 128 34 122 14 112" fill="none" stroke="#d58f88" stroke-width="1.3"/>' +
        '<path d="' + bronchi(-1) + '" fill="none" stroke="#c0827b" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="' + bronchi(1) + '" fill="none" stroke="#c0827b" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M0 46 C-6 54 -14 60 -22 66 M0 46 C6 54 14 60 22 66" fill="none" stroke="#7da3c4" stroke-width="7" stroke-linecap="round"/>' +
        '<rect x="-5.5" y="-4" width="11" height="52" rx="5" fill="#cfe3f3" stroke="#6e8faa" stroke-width="1.5"/>' +
        '<path d="M-5 4 H5 M-5 11 H5 M-5 18 H5 M-5 25 H5 M-5 32 H5 M-5 39 H5" stroke="#6e8faa" stroke-width="1"/>';
    }
    function clipped(uid, inner) { return '<g clip-path="url(#pvc' + uid + ')">' + inner + '</g>'; }
    function wave(y) { return 'M-90 ' + y + ' q15 -7 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 L90 230 L-90 230Z'; }
    function drop(x, y, s, c) { return '<path d="M' + x + ' ' + y + ' c' + (-3 * s) + ' ' + (5 * s) + ' ' + (-5 * s) + ' ' + (8 * s) + ' ' + (-5 * s) + ' ' + (11 * s) + ' a' + (5 * s) + ' ' + (5 * s) + ' 0 0 0 ' + (10 * s) + ' 0 c0 ' + (-3 * s) + ' ' + (-2 * s) + ' ' + (-6 * s) + ' ' + (-5 * s) + ' ' + (-11 * s) + 'z" fill="' + (c || '#2f78c4') + '"/>'; }
    /* four-chamber heart with great vessels; origin = centre of the ventricles, ~ x -46..46, y -64..70. blue = oxygen-poor side, red = oxygen-rich side */
    function heart(uid) {
      var H = 'M-8 -36 C-34 -42 -50 -20 -46 6 C-42 34 -22 54 2 70 C28 54 48 32 46 4 C44 -22 24 -40 -8 -36Z';
      return '<path d="M-30 -30 L-30 -66" stroke="#4f68b3" stroke-width="12" stroke-linecap="round"/>' +
        '<path d="M8 -30 C6 -54 30 -64 46 -50 C58 -40 58 -26 56 -8" fill="none" stroke="#bf3f3a" stroke-width="14" stroke-linecap="round"/><path d="M8 -32 C8 -52 30 -60 44 -50" fill="none" stroke="#e58a85" stroke-width="3.5" stroke-linecap="round"/>' +
        '<path d="M-8 -30 C-10 -46 -22 -52 -34 -48" fill="none" stroke="#6f86c9" stroke-width="10" stroke-linecap="round"/>' +
        '<defs><clipPath id="pvh' + uid + '"><path d="' + H + '"/></clipPath></defs><g clip-path="url(#pvh' + uid + ')">' +
        '<path d="M-60 -50 L-3 -50 L-3 4 L-60 4Z" fill="#8ea3dc"/><path d="M-60 4 L-3 4 C-2 30 0 50 2 74 L-60 74Z" fill="#5f78c0"/>' +
        '<path d="M-3 -50 L60 -50 L60 4 L-3 4Z" fill="#ee8e88"/><path d="M-3 4 L60 4 L60 74 L2 74 C0 50 -2 30 -3 4Z" fill="#c63b37"/>' +
        '<path d="M-3 -50 C-3 -20 -2 30 2 74" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2"/><path d="M-60 4 C-20 12 20 12 60 4" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2"/>' +
        '<path d="M-36 -30 C-44 -10 -40 20 -22 44" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="5"/></g>' +
        '<path d="' + H + '" fill="none" stroke="#6b1d1d" stroke-width="2"/><path d="M-1 -26 C8 -2 10 34 3 62" fill="none" stroke="#7a1f1f" stroke-opacity=".45" stroke-width="1.6"/>';
    }
    function kidney(uid, dim) {
      var K = 'M0 -40 C28 -44 44 -18 40 12 C36 42 12 50 -2 44 C-12 40 -4 26 -14 20 C-26 8 -24 -36 0 -40Z';
      return '<defs><clipPath id="pvk' + uid + '"><path d="' + K + '"/></clipPath></defs><path d="' + K + '" fill="url(#' + (dim ? 'pvgKidDim' : 'pvgKid') + ')" stroke="#5e2623" stroke-width="2"/>' +
        '<g clip-path="url(#pvk' + uid + ')"><path d="M-30 -10 C0 -22 28 -20 50 -8 M-30 20 C0 8 30 10 50 22" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>' +
        '<path d="M-14 6 C6 0 14 -14 22 -26 M-14 14 C8 12 22 8 32 -2 M-12 26 C8 24 22 28 30 18" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="2.2"/></g>' +
        '<path d="M-12 10 C-16 20 -8 30 -10 48" fill="none" stroke="#e8c97a" stroke-width="5" stroke-linecap="round"/>';
    }
    return Object.assign(DX, { FONT: FONT, DEFS: DEFS, X: X, pill: pill, lead: lead, arrow: arrow, txt: txt, frame: frame, lungs: lungs, clipped: clipped, drop: drop, heart: heart, kidney: kidney, LR: LR, LL: LL, wave: wave });
  })();
  /* ---- small icons (origin = centre, about 36 px) ---- */
  var IC = {
    scale: function () { return '<rect x="-17" y="-4" width="34" height="18" rx="5" fill="#cfd8e3" stroke="#5c6b80" stroke-width="1.6"/><path d="M-12 -4 C-12 -18 12 -18 12 -4Z" fill="#fff" stroke="#5c6b80" stroke-width="1.6"/><path d="M0 -4 L5 -12" stroke="#b3261e" stroke-width="2" stroke-linecap="round"/><circle cx="0" cy="-4" r="1.8" fill="#445"/><path d="M-9 8 H9" stroke="#8b99ad" stroke-width="2" stroke-linecap="round"/>'; },
    salt: function () { return '<path d="M-9 -10 C-9 -18 9 -18 9 -10Z" fill="#9aa8bb" stroke="#5c6b80" stroke-width="1.5"/><path d="M-10 -10 H10 L12 14 C12 18 -12 18 -12 14Z" fill="#f4f8fc" stroke="#5c6b80" stroke-width="1.6"/><circle cx="-3" cy="-14" r="1" fill="#445"/><circle cx="3" cy="-14" r="1" fill="#445"/><circle cx="0" cy="-12" r="1" fill="#445"/><circle cx="-4" cy="2" r="1.3" fill="#9aa8bb"/><circle cx="3" cy="6" r="1.3" fill="#9aa8bb"/><circle cx="1" cy="-2" r="1.3" fill="#9aa8bb"/><circle cx="0" cy="0" r="17" fill="none" stroke="#b3261e" stroke-width="3"/><path d="M-12 -12 L12 12" stroke="#b3261e" stroke-width="3" stroke-linecap="round"/>'; },
    pill: function () { return '<g transform="rotate(-35)"><rect x="-17" y="-8" width="34" height="16" rx="8" fill="#fff" stroke="#5c6b80" stroke-width="1.6"/><path d="M0 -8 H9 A8 8 0 0 1 9 8 H0Z" fill="#e0605a" stroke="#5c6b80" stroke-width="1.6"/><path d="M-12 -4 H-4" stroke="#cfd8e3" stroke-width="2" stroke-linecap="round"/></g>'; },
    capsule: function () { return IC.pill(); },
    glass: function () { return '<path d="M-10 -14 H10 L8 14 C8 17 -8 17 -8 14Z" fill="#e6f0fb" stroke="#5c6b80" stroke-width="1.6"/><path d="M-9 -4 H9 L8 14 C8 17 -8 17 -8 14Z" fill="#6fb1ea" fill-opacity=".8"/>'; },
    ivbag: function () { return '<path d="M-3 -24 H3 L3 -18 H-3Z" fill="#8b99ad"/><path d="M-14 -18 H14 V14 C14 22 -14 22 -14 14Z" fill="#eaf3fb" stroke="#5c6b80" stroke-width="1.8"/><path d="M-14 -2 H14 V14 C14 22 -14 22 -14 14Z" fill="#8fc2ee" fill-opacity=".85"/><path d="M-8 -12 H8" stroke="#b9c6d6" stroke-width="2" stroke-linecap="round"/><path d="M0 22 V34" stroke="#5c6b80" stroke-width="2.2"/><rect x="-4" y="26" width="8" height="12" rx="3" fill="#fff" stroke="#5c6b80" stroke-width="1.4"/><circle cx="0" cy="31" r="1.6" fill="#2f78c4"/>'; },
    inhaler: function () { return '<rect x="-7" y="-28" width="14" height="26" rx="3" fill="#e0605a" stroke="#6b1d1d" stroke-width="1.6"/><path d="M-9 -28 H9" stroke="#6b1d1d" stroke-width="2.4" stroke-linecap="round"/><path d="M-12 -2 H12 C14 -2 15 0 15 2 V10 C15 14 12 16 8 16 H-12 C-18 16 -20 11 -17 7 L-12 -2Z" fill="#7ea8d6" stroke="#2c4f78" stroke-width="1.8"/><path d="M-20 12 H-8" stroke="#2c4f78" stroke-width="1.4"/>'; },
    spiro: function () { return '<rect x="-14" y="-30" width="28" height="52" rx="5" fill="#eef6fc" stroke="#5c6b80" stroke-width="1.8"/><path d="M-14 -22 H-6 M-14 -12 H-6 M-14 -2 H-6 M-14 8 H-6" stroke="#8b99ad" stroke-width="1.4"/><circle cx="2" cy="-14" r="6" fill="#f2b84b" stroke="#a56a00" stroke-width="1.4"/><path d="M0 22 C0 36 -20 30 -30 38" fill="none" stroke="#5c6b80" stroke-width="5" stroke-linecap="round"/><rect x="-40" y="34" width="14" height="9" rx="4" fill="#b8c6d8" stroke="#5c6b80" stroke-width="1.4"/>'; },
    cig: function () { return '<rect x="-18" y="-3" width="26" height="7" rx="2" fill="#f4f8fc" stroke="#5c6b80" stroke-width="1.4"/><rect x="8" y="-3" width="10" height="7" rx="2" fill="#d9a066" stroke="#5c6b80" stroke-width="1.4"/><path d="M-20 -10 C-14 -14 -22 -18 -16 -22" fill="none" stroke="#8b99ad" stroke-width="1.6" stroke-linecap="round"/><circle cx="0" cy="0" r="17" fill="none" stroke="#b3261e" stroke-width="3"/><path d="M-12 -12 L12 12" stroke="#b3261e" stroke-width="3" stroke-linecap="round"/>'; },
    nopill: function () { return IC.pill() + '<circle cx="0" cy="0" r="17" fill="none" stroke="#b3261e" stroke-width="3"/><path d="M-12 -12 L12 12" stroke="#b3261e" stroke-width="3" stroke-linecap="round"/>'; },
    tube: function () { return '<path d="M-8 -16 H8 V10 C8 18 -8 18 -8 10Z" fill="#f4f8fc" stroke="#5c6b80" stroke-width="1.6"/><path d="M-8 2 H8 V10 C8 18 -8 18 -8 10Z" fill="#e0605a" fill-opacity=".85"/><rect x="-10" y="-19" width="20" height="5" rx="2" fill="#8b99ad"/>'; },
    tile: function (x, icon, l1, l2) { return '<g transform="translate(' + x + ',0)"><rect x="0" y="0" width="96" height="42" rx="10" fill="#f1f8f3" stroke="#8cc3a0" stroke-width="1.4"/><g transform="translate(22,21)">' + icon + '</g><text x="44" y="19" font-size="12" font-weight="700" fill="#0d3d22" ' + DX.FONT + '>' + DX.X(l1) + '</text><text x="44" y="34" font-size="12" font-weight="700" fill="#0d3d22" ' + DX.FONT + '>' + DX.X(l2) + '</text></g>'; },
    strip: function (y, a, b, c) { return DX.txt(8, y - 4, 'AT HOME, TRACK', { a: 'start', s: 11, c: '#0d3d22', w: 700 }) + '<g transform="translate(6,' + y + ')">' + IC.tile(0, a[0], a[1], a[2]) + IC.tile(100, b[0], b[1], b[2]) + IC.tile(200, c[0], c[1], c[2]) + '</g>'; }
  };
function chfL() {
  return '<g transform="translate(98,6) scale(.82)">' + DX.lungs('chfa') + DX.clipped('chfa', '<path d="' + DX.wave(152) + '" fill="url(#pvgFluid)"/><path d="M-90 152 q15 -7 30 0 t30 0 t30 0 t30 0 t30 0 t30 0" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/>') +
    DX.drop(-52, 168, .8, '#d8ecff') + DX.drop(-36, 192, .6, '#d8ecff') + DX.drop(54, 172, .7, '#d8ecff') +
    '<g transform="translate(-2,140) rotate(-18) scale(1.02)">' + DX.heart('chfa') + '</g>' + DX.arrow('M-34 112 C-44 100 -48 90 -48 78', 'B', 3) + DX.arrow('M38 112 C46 100 50 90 50 78', 'B', 3) + '</g>' +
    '<g transform="translate(258,108) scale(.74)"><path d="M-18 0 C-22 24 -22 48 -15 70 C-13 84 -26 100 -26 118 C-25 132 -18 142 -18 152 C-26 154 -30 162 -26 168 C-16 174 22 174 38 168 C46 164 44 156 36 154 C28 152 20 150 20 142 C18 126 24 108 20 92 C18 80 22 72 24 60 C26 40 24 20 20 0Z" fill="url(#pvgSkin)" stroke="#b58a6b" stroke-width="2"/>' +
    '<path d="M-14 94 C-26 104 -26 124 -18 148 L20 148 C24 124 24 104 18 94Z" fill="url(#pvgFluid)" fill-opacity=".55"/><path d="M-14 100 C-10 110 -10 130 -12 146 M17 100 C14 110 14 130 16 146" fill="none" stroke="#b58a6b" stroke-width="1.5" stroke-dasharray="3 3"/>' + DX.drop(-4, 112, .7, '#2f78c4') + DX.drop(6, 128, .6, '#2f78c4') + '</g>' +
    DX.pill(206, 84, ['Fluid pools →', 'Leg swelling'], 'blue') + DX.lead(236, 103, 256, 190, '#1e5fa8') +
    DX.pill(212, 46, ['Weak pump'], 'amber') + DX.lead(174, 52, 120, 112, '#a56a00') +
    DX.pill(98, 205, ['Fluid backs up →', 'Shortness of breath'], 'blue') + DX.lead(98, 187, 70, 160, '#1e5fa8');
}
function chfR() {
  return DX.pill(120, 14, ['Water pill (diuretic)'], 'green') + '<g transform="translate(22,14)">' + IC.pill() + '</g>' + DX.arrow('M94 28 L94 48', 'G', 3) +
    '<g transform="translate(66,86) scale(-.7,.7)">' + DX.kidney('chfa') + '</g><g transform="translate(122,86) scale(.7,.7)">' + DX.kidney('chfb') + '</g>' +
    '<path d="M78 98 C82 118 90 124 94 132 M110 98 C106 118 98 124 94 132" fill="none" stroke="#e1b84f" stroke-width="3.5" stroke-linecap="round"/>' +
    '<path d="M94 130 C78 130 74 154 94 162 C114 154 110 130 94 130Z" fill="#fff8d8" stroke="#a56a00" stroke-width="1.8"/><path d="M82 148 C88 153 100 153 106 148 C104 158 84 158 82 148Z" fill="#f2cf63"/>' +
    DX.txt(94, 177, 'Fluid → urine', { s: 11, c: '#0d3d22', w: 700 }) +
    '<g transform="translate(246,26) scale(.4)">' + DX.lungs('chfc') + '<g transform="translate(-2,140) rotate(-18) scale(.9)">' + DX.heart('chfc') + '</g></g>' + DX.arrow('M156 74 C172 68 188 66 204 68', 'G', 3) +
    DX.pill(238, 128, ['Clearer lungs', 'Easier breathing'], 'green') + DX.pill(214, 168, ['Water pill removes', 'extra fluid'], 'green') + DX.lead(150, 100, 190, 158, '#1e7a46') +
    IC.strip(206, [IC.scale(), 'Daily', 'Weight'], [IC.salt(), 'Less', 'Salt'], [IC.pill(), 'Heart', 'Meds']);
}
function chf() { return DX.frame('Heart failure. Left: a weak heart pump lets fluid back up into the lungs, causing shortness of breath, and pool in the legs, causing swelling. Right: a water pill makes the kidneys remove extra fluid so the lungs clear; track daily weight, less salt and heart medicines.', chfL(), chfR()); }
/* alveoli cluster inset, drawn around (0,0); mode 'sick' = fluid + bacteria, 'clear' = open sacs */
function alv(mode, r, uid) {
  var P = [[-18, -16], [12, -22], [26, 2], [8, 20], [-20, 16], [-30, -2], [-2, -2]], o = '<defs><clipPath id="pvi' + uid + '"><circle r="' + r + '"/></clipPath></defs><circle r="' + r + '" fill="#fdf3f1"/><g clip-path="url(#pvi' + uid + ')">';
  o += '<path d="M-60 0 H-10" stroke="#c0827b" stroke-width="5" stroke-linecap="round"/>';
  P.forEach(function (p, i) { var sick = mode === 'sick' && i % 3 !== 2; o += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="12" fill="' + (sick ? 'url(#pvgPus)' : '#ffffff') + '" stroke="#c0827b" stroke-width="2"/>'; });
  if (mode === 'sick') { [[-18, -16], [26, 2], [-20, 16], [-30, -2]].forEach(function (p) { o += '<rect x="' + (p[0] - 6) + '" y="' + (p[1] - 2) + '" width="9" height="4" rx="2" fill="#2f6b3a" transform="rotate(25 ' + p[0] + ' ' + p[1] + ')"/><rect x="' + (p[0] + 1) + '" y="' + (p[1] + 4) + '" width="8" height="3.5" rx="1.7" fill="#2f6b3a"/>'; }); o += '<circle cx="12" cy="-22" r="4" fill="#fff" stroke="#8b99ad" stroke-width="1.4"/><circle cx="8" cy="20" r="4" fill="#fff" stroke="#8b99ad" stroke-width="1.4"/>'; }
  else { [[-18, -16], [12, -22], [8, 20], [-20, 16], [-2, -2]].forEach(function (p) { o += '<path d="M' + (p[0] - 4) + ' ' + p[1] + ' l3 3 l6 -6" fill="none" stroke="#1e7a46" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'; }); o += '<rect x="22" y="-24" width="9" height="4" rx="2" fill="none" stroke="#6b778a" stroke-width="1.2" stroke-dasharray="2 2"/><rect x="-36" y="14" width="9" height="4" rx="2" fill="none" stroke="#6b778a" stroke-width="1.2" stroke-dasharray="2 2"/>'; }
  return o + '</g><circle r="' + r + '" fill="none" stroke="#5c6b80" stroke-width="3"/>';
}
function pneuL() {
  return '<g transform="translate(90,6) scale(.86)">' + DX.lungs('pna') + DX.clipped('pna', '<path d="M-90 118 C-62 110 -30 114 -8 124 L-8 230 L-90 230Z" fill="url(#pvgPus)"/><path d="M8 150 C24 144 40 146 90 150 L90 230 L8 230Z" fill="url(#pvgPus)" fill-opacity=".6"/><circle cx="-44" cy="150" r="3" fill="#2f6b3a"/><circle cx="-30" cy="166" r="3" fill="#2f6b3a"/><circle cx="-54" cy="176" r="3" fill="#2f6b3a"/><circle cx="-24" cy="140" r="3" fill="#2f6b3a"/><circle cx="-40" cy="128" r="3" fill="#fff" stroke="#8b99ad"/>') + '</g>' +
    '<path d="M60 128 L176 106" stroke="#5c6b80" stroke-width="1.4" stroke-dasharray="4 3"/><circle cx="60" cy="128" r="3" fill="#5c6b80"/>' +
    '<g transform="translate(232,108)">' + alv('sick', 50, 'pna') + '</g>' +
    DX.pill(232, 34, ['Cough · Fever', 'Short of breath'], 'red') + DX.pill(232, 190, ['Infection & fluid', 'in air sacs'], 'amber') + DX.pill(78, 206, ['Consolidation', 'in the lower lung'], 'amber') + DX.lead(78, 188, 62, 150, '#a56a00');
}
function pneuR() {
  return '<g transform="translate(40,30)">' + IC.ivbag() + '</g>' + DX.pill(122, 34, ['Antibiotics', 'clear bacteria'], 'green') + DX.arrow('M52 56 C64 80 78 96 92 108', 'G', 3, '6 4') +
    '<g transform="translate(104,76) scale(.54)">' + DX.lungs('pnb', {}) + '</g>' + '<path d="M150 118 L182 112" stroke="#5c6b80" stroke-width="1.4" stroke-dasharray="4 3"/>' +
    '<g transform="translate(232,108)">' + alv('clear', 50, 'pnb') + '</g>' +
    '<g transform="translate(46,170)">' + IC.spiro() + '</g>' + DX.pill(150, 224, ['Incentive spirometer', 'opens the air sacs'], 'green') + DX.pill(232, 180, ['Oxygen if needed'], 'blue') + DX.pill(240, 36, ['Air sacs open', 'Easier breathing'], 'green');
}
function pneu() { return DX.frame('Pneumonia. Left: trachea, bronchi and lungs with infection and fluid filling the air sacs of the lower lung. Right: antibiotics clear the bacteria, oxygen if needed, and deep breathing with an incentive spirometer opens the air sacs.', pneuL(), pneuR()); }

function airway(mode, r) {
  if (mode === 'sick') return '<circle r="' + r + '" fill="#f3a29a" stroke="#b3261e" stroke-width="2.5"/><circle r="' + (r - 9) + '" fill="#f7c9c3"/><circle r="' + (r - 17) + '" fill="#f3d77a"/><circle cx="-6" cy="-4" r="3" fill="#fff" fill-opacity=".7"/><circle cx="5" cy="6" r="2.5" fill="#fff" fill-opacity=".7"/><circle r="9" fill="#fff" stroke="#8b99ad" stroke-width="1.5"/>' +
    [0, 90, 180, 270].map(function (a) { return '<g transform="rotate(' + a + ')"><path d="M0 -' + (r + 8) + ' L0 -' + (r - 2) + '" stroke="#b3261e" stroke-width="3" stroke-linecap="round" marker-end="url(#pvmR)"/></g>'; }).join('');
  return '<circle r="' + r + '" fill="#f7d6d1" stroke="#c98b86" stroke-width="2.5"/><circle r="' + (r - 6) + '" fill="#fbe9e6"/><circle r="' + (r - 12) + '" fill="#fff" stroke="#c98b86" stroke-width="1.2"/>' +
    [0, 90, 180, 270].map(function (a) { return '<g transform="rotate(' + a + ')"><path d="M0 -' + (r - 4) + ' L0 -' + (r + 6) + '" stroke="#1e7a46" stroke-width="3" stroke-linecap="round" marker-end="url(#pvmG)"/></g>'; }).join('') +
    '<path d="M-16 -6 H16 M-16 6 H16" stroke="#7bbf94" stroke-width="3" stroke-linecap="round" marker-end="url(#pvmG)"/>';
}
function copdL() {
  var big = '<g transform="translate(84,8) scale(.9,.78)">' + DX.lungs('cpa') + DX.clipped('cpa', '<circle cx="-40" cy="150" r="12" fill="#fff" fill-opacity=".6" stroke="#7da3c4" stroke-width="1.5"/><circle cx="-24" cy="172" r="9" fill="#fff" fill-opacity=".6" stroke="#7da3c4" stroke-width="1.5"/><circle cx="-52" cy="176" r="8" fill="#fff" fill-opacity=".6" stroke="#7da3c4" stroke-width="1.5"/><circle cx="40" cy="152" r="12" fill="#fff" fill-opacity=".6" stroke="#7da3c4" stroke-width="1.5"/><circle cx="52" cy="176" r="9" fill="#fff" fill-opacity=".6" stroke="#7da3c4" stroke-width="1.5"/><circle cx="30" cy="180" r="8" fill="#fff" fill-opacity=".6" stroke="#7da3c4" stroke-width="1.5"/>') + '</g>';
  var dash = '<g transform="translate(84,8) scale(.78)"><path d="' + DX.LR + '" fill="none" stroke="#1e5fa8" stroke-width="1.6" stroke-dasharray="4 3"/><path d="' + DX.LL + '" fill="none" stroke="#1e5fa8" stroke-width="1.6" stroke-dasharray="4 3"/></g>';
  return big + dash + '<path d="M22 172 C52 178 116 178 146 172" fill="none" stroke="#8b99ad" stroke-width="4" stroke-linecap="round"/>' +
    '<path d="M60 128 L190 70" stroke="#5c6b80" stroke-width="1.4" stroke-dasharray="4 3"/><circle cx="60" cy="128" r="3" fill="#5c6b80"/><path d="M110 156 L196 190" stroke="#5c6b80" stroke-width="1.4" stroke-dasharray="4 3"/><circle cx="110" cy="156" r="3" fill="#5c6b80"/>' +
    '<g transform="translate(236,62)">' + airway('sick', 38) + '</g>' +
    '<g transform="translate(236,196)"><circle r="34" fill="#fdf3f1" stroke="#5c6b80" stroke-width="3"/><circle cx="-12" cy="-6" r="16" fill="#fff" stroke="#7da3c4" stroke-width="2"/><circle cx="14" cy="-10" r="14" fill="#fff" stroke="#7da3c4" stroke-width="2"/><circle cx="4" cy="14" r="15" fill="#fff" stroke="#7da3c4" stroke-width="2"/><path d="M-34 6 H-22" stroke="#b3261e" stroke-width="4" stroke-linecap="round"/><path d="M-6 -8 L-6 -2 M10 -12 L10 -6 M0 12 L0 18" stroke="#7da3c4" stroke-width="3" stroke-linecap="round"/></g>' +
    DX.pill(236, 124, ['Narrowed, inflamed', 'airways'], 'red') + DX.pill(80, 212, ['Air gets trapped →', 'Wheeze, cough,', 'short of breath'], 'amber') + DX.lead(80, 187, 50, 176, '#a56a00');
}
function copdR() {
  return '<g transform="translate(52,54) scale(-1,1)">' + IC.inhaler() + '</g>' + DX.arrow('M78 68 C100 70 126 72 156 74', 'G', 3, '2 6') +
    '<g transform="translate(206,76)">' + airway('clear', 38) + '</g>' +
    '<g transform="translate(28,138)">' + IC.pill() + '</g>' + DX.pill(108, 138, ['Steroids calm', 'the swelling'], 'green') + DX.pill(238, 138, ['Inhaler relaxes', 'airway muscle'], 'green') +
    DX.pill(84, 14, ['Airflow improves'], 'green') + DX.lead(150, 22, 188, 40, '#1e7a46') +
    IC.strip(206, [IC.inhaler().replace('<rect', '<rect transform="scale(.6)"'), 'Inhaler', 'Daily'], [IC.cig(), 'Quit', 'Smoking'], [IC.tube(), 'Rescue', 'Plan']);
}
function copd() { return DX.frame('COPD flare. Left: inflamed, narrowed airways and air trapped in over-inflated lungs. Right: inhalers and steroids relax the airway muscle and calm swelling so air flows more freely.', copdL(), copdR()); }
function kidneys(uid, dim, y, sc) {
  return '<g transform="translate(68,' + y + ') scale(-' + sc + ',' + sc + ')">' + DX.kidney(uid + 'a', dim) + '</g><g transform="translate(150,' + y + ') scale(' + sc + ',' + sc + ')">' + DX.kidney(uid + 'b', dim) + '</g>';
}
/* glomerulus (filter) inset, origin = centre */
function glom(mode, r, uid) {
  var good = mode === 'good', loops = '', k;
  [[-11, -10], [4, -14], [14, -2], [8, 11], [-8, 12], [-16, 2], [0, 0]].forEach(function (p) { loops += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="7" fill="none" stroke="' + (good ? '#c0504a' : '#8a6a70') + '" stroke-width="3.2"/>'; });
  var o = '<circle r="' + r + '" fill="#fbf1ef" stroke="#5c6b80" stroke-width="3"/><circle r="' + (r - 12) + '" fill="' + (good ? '#fff' : '#f4ece8') + '" stroke="#b9a7a3" stroke-width="1.6"/>' + loops;
  o += good ? '<path d="M-38 -6 H-22" stroke="#bf3f3a" stroke-width="7" stroke-linecap="round"/><path d="M10 -6 L20 -12 M16 2 L28 2 M10 10 L20 16" stroke="#1e7a46" stroke-width="2.6" stroke-linecap="round" marker-end="url(#pvmG)" fill="none"/><path d="M-30 -2 H-24" stroke="#fff" stroke-width="2"/>' :
    '<path d="M-38 -6 H-22" stroke="#bf3f3a" stroke-width="3" stroke-linecap="round"/><circle cx="-10" cy="-18" r="2.4" fill="#7a5a2e"/><circle cx="12" cy="-4" r="2.4" fill="#7a5a2e"/><circle cx="2" cy="16" r="2.4" fill="#7a5a2e"/><circle cx="-18" cy="10" r="2.4" fill="#7a5a2e"/><circle cx="20" cy="12" r="2.4" fill="#7a5a2e"/><path d="M-30 -14 L-22 -6" stroke="#b3261e" stroke-width="2.4" stroke-linecap="round"/>';
  return o;
}
function akiL() {
  return '<path d="M104 8 V138" stroke="#bf3f3a" stroke-width="9" stroke-linecap="round"/><path d="M118 8 V138" stroke="#5a73bd" stroke-width="11" stroke-linecap="round"/>' +
    kidneys('akl', true, 108, .75) + '<path d="M101 84 C96 86 92 92 90 98" fill="none" stroke="#bf3f3a" stroke-width="2" stroke-dasharray="3 3"/><path d="M121 84 C128 86 132 92 135 98" fill="none" stroke="#bf3f3a" stroke-width="2" stroke-dasharray="3 3"/>' +
    '<path d="M86 118 C94 134 104 142 110 150 M136 118 C128 134 118 142 110 150" fill="none" stroke="#c9ad57" stroke-width="2.4" stroke-linecap="round"/><path d="M110 148 C96 148 92 168 110 176 C128 168 124 148 110 148Z" fill="#fff8d8" stroke="#a56a00" stroke-width="1.8"/><path d="M104 164 C108 168 112 168 116 164 C114 172 106 172 104 164Z" fill="#f2cf63"/>' +
    '<path d="M190 98 L198 100" stroke="#5c6b80" stroke-width="1.4" stroke-dasharray="4 3"/>' +
    '<g transform="translate(240,128)">' + glom('bad', 44, 'akl') + '</g>' +
    DX.pill(232, 28, ['Less blood flow', 'reaches the kidneys'], 'red') + DX.pill(236, 202, ['Filters strained →', 'waste builds up'], 'amber') + DX.pill(110, 206, ['Less urine'], 'amber') + DX.lead(110, 195, 110, 176, '#a56a00');
}
function akiR() {
  return '<g transform="translate(24,30)">' + IC.ivbag() + '</g>' + DX.pill(104, 26, ['IV fluids restore', 'blood flow'], 'green') + DX.arrow('M30 66 C34 80 60 84 96 84', 'G', 2.5, '5 3') +
    '<path d="M104 66 V140" stroke="#bf3f3a" stroke-width="10" stroke-linecap="round"/><path d="M118 66 V140" stroke="#5a73bd" stroke-width="11" stroke-linecap="round"/>' +
    kidneys('akr', false, 108, .75) + '<path d="M101 86 C96 88 92 94 90 100" fill="none" stroke="#bf3f3a" stroke-width="3.2"/><path d="M121 86 C128 88 132 94 135 100" fill="none" stroke="#bf3f3a" stroke-width="3.2"/>' +
    '<path d="M86 118 C94 134 104 142 110 150 M136 118 C128 134 118 142 110 150" fill="none" stroke="#c9ad57" stroke-width="2.4" stroke-linecap="round"/><path d="M110 148 C94 148 90 172 110 180 C130 172 126 148 110 148Z" fill="#fff8d8" stroke="#a56a00" stroke-width="1.8"/><path d="M98 160 C104 166 116 166 122 160 C120 174 100 174 98 160Z" fill="#f2cf63"/>' +
    DX.pill(236, 28, ['Pause kidney-', 'harming medicines'], 'amber') + '<g transform="translate(206,68)">' + IC.nopill() + '</g>' +
    '<g transform="translate(240,124) scale(.9)">' + glom('good', 44, 'akr') + '</g>' + DX.pill(228, 184, ['Urine output returns'], 'green') +
    IC.strip(206, [IC.glass(), 'Drink', 'As Told'], [IC.nopill(), 'Avoid', 'NSAIDs'], [IC.tube(), 'Blood', 'Tests']);
}
function aki() { return DX.frame('Acute kidney injury. Left: low blood flow to the kidneys strains the filters so waste builds up and urine falls. Right: IV fluids restore blood flow and kidney-harming medicines are paused so filtering and urine output recover.', akiL(), akiR()); }

function fig(p) { return '<g fill="none" stroke="#5b6b82" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">' + p + '</g>'; }
function step(x, n, label, body) {
  return '<g transform="translate(' + x + ',4)"><rect width="92" height="108" rx="10" fill="#f4f8fc" stroke="#b9c8da" stroke-width="1.4"/>' + body + '<circle cx="14" cy="14" r="10" fill="#1e7a46"/>' + DX.txt(14, 18.5, String(n), { s: 12, c: '#fff', w: 700 }) + DX.txt(46, 100, label, { s: 12, c: '#0d3d22', w: 700 }) + '</g>';
}
function orthoL() {
  var body = 'M-9 28 C-26 30 -34 38 -36 54 L-40 96 C-41 102 -33 102 -32 96 L-26 62 L-24 100 L-28 170 L-24 214 C-24 220 -10 220 -10 214 L-6 170 L0 120 L6 170 L10 214 C10 220 24 220 24 214 L28 170 L24 100 L26 62 L32 96 C33 102 41 102 40 96 L36 54 C34 38 26 30 9 28Z';
  return '<g transform="translate(84,10) scale(.95)"><defs><clipPath id="pvbody"><path d="' + body + '"/><circle cx="0" cy="14" r="13"/></clipPath></defs>' +
    '<path d="' + body + '" fill="url(#pvgBody)" stroke="#6b7a91" stroke-width="2"/><circle cx="0" cy="14" r="13" fill="#d7e0ec" stroke="#6b7a91" stroke-width="2"/><path d="M-6 26 H6 V32 H-6Z" fill="#d7e0ec"/>' +
    '<g clip-path="url(#pvbody)"><path d="M-60 150 q15 -6 30 0 t30 0 t30 0 t30 0 L60 230 L-60 230Z" fill="#c0392b" fill-opacity=".55"/><path d="M-60 176 q15 -6 30 0 t30 0 t30 0 t30 0 L60 230 L-60 230Z" fill="#7a2020" fill-opacity=".35"/></g>' +
    '<path d="M-16 104 L-18 148" stroke="#b3261e" stroke-width="3.2" stroke-linecap="round" marker-end="url(#pvmR)"/><path d="M16 104 L18 148" stroke="#b3261e" stroke-width="3.2" stroke-linecap="round" marker-end="url(#pvmR)"/><path d="M0 40 L0 84" stroke="#b3261e" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 5"/>' +
    DX.drop(-20, 172, .7, '#b3261e') + DX.drop(12, 184, .7, '#b3261e') + '</g>' +
    '<g transform="translate(222,34)"><ellipse rx="32" ry="22" fill="#eadbe0" stroke="#b3261e" stroke-width="2.4" stroke-dasharray="5 3"/><path d="M-22 -4 C-14 -16 -6 -2 0 -12 C6 -2 14 -16 22 -4 M-24 6 C-14 -2 -6 12 0 4 C6 12 14 -2 24 6 M0 -20 V16" fill="none" stroke="#c9a5b2" stroke-width="2"/></g>' +
    DX.lead(190, 40, 100, 24, '#a56a00') + DX.arrow('M120 70 C150 66 176 56 196 48', 'R', 2.5, '4 4') +
    DX.pill(222, 80, ['Less blood to brain'], 'amber') + DX.pill(222, 126, ['Standing too fast →', 'Dizziness'], 'red') + DX.pill(222, 186, ['Blood pools', 'in the legs'], 'blue') + DX.lead(176, 186, 126, 170, '#1e5fa8');
}
function orthoR() {
  var s1 = fig('M26 56 L40 74 M40 74 L72 76') + '<circle cx="22" cy="46" r="8" fill="#5b6b82" stroke="none"/><path d="M12 82 H82" stroke="#9fb0c6" stroke-width="5"/>';
  var s2 = fig('M42 60 V74 M42 74 H62 M62 74 V92') + '<circle cx="42" cy="48" r="8" fill="#5b6b82" stroke="none"/><path d="M10 78 H64" stroke="#9fb0c6" stroke-width="5"/>';
  var s3 = fig('M44 40 V64 M44 64 L38 90 M44 64 L52 90 M44 46 L66 60') + '<circle cx="44" cy="32" r="8" fill="#5b6b82" stroke="none"/><path d="M70 40 V92 M68 60 H74" stroke="#9fb0c6" stroke-width="4"/>';
  return step(4, 1, 'Sit up', s1) + step(108, 2, 'Dangle', s2) + step(212, 3, 'Stand slowly', s3) +
    DX.arrow('M96 56 L106 56', 'K', 2.5) + DX.arrow('M200 56 L210 56', 'K', 2.5) +
    '<rect x="4" y="124" width="146" height="124" rx="10" fill="#f4f8fc" stroke="#b9c8da" stroke-width="1.4"/>' +
    '<g transform="translate(56,176)"><path d="M-46 -40 C-30 -52 -4 -52 4 -38 C12 -50 36 -50 46 -34 C50 -20 44 -4 34 4 L24 10 C12 12 8 6 2 6 C-6 6 -12 12 -24 10 L-36 4 C-46 -4 -52 -26 -46 -40Z" fill="#efe3c8" stroke="#9c8a62" stroke-width="1.6" transform="scale(.8)"/>' +
    '<path d="M34 -4 C40 2 42 14 42 24 L44 62 L28 62 L28 20 C24 10 22 4 20 0" fill="#efe3c8" stroke="#9c8a62" stroke-width="1.6"/><circle cx="26" cy="-4" r="9" fill="#efe3c8" stroke="#9c8a62" stroke-width="1.6"/><circle cx="46" cy="14" r="8" fill="#e8d8b4" stroke="#9c8a62" stroke-width="1.6"/>' +
    '<ellipse cx="50" cy="20" rx="14" ry="22" fill="#f2b84b" fill-opacity=".85" stroke="#a56a00" stroke-width="2" stroke-dasharray="4 3"/><path d="M-30 -30 C-48 -20 -52 20 -34 52" fill="none" stroke="#e4bfa3" stroke-width="3" stroke-dasharray="3 4"/></g>' +
    DX.pill(226, 164, ['Hip protector pad', 'over the greater', 'trochanter'], 'green') + DX.lead(176, 164, 118, 196, '#1e7a46') +
    '<g transform="translate(176,232)">' + IC.glass() + '</g>' + DX.pill(246, 232, ['Drink fluids'], 'blue');
}
function ortho() { return DX.frame('Orthostatic hypotension and fall protection. Left: standing up too fast lets blood pool in the legs, so less blood reaches the brain and you feel dizzy. Right: rise slowly in three steps (sit up, dangle, stand), drink fluids, and wear hip protectors over the greater trochanter.', orthoL(), orthoR()); }

    return { chf: chf(), pneumonia: pneu(), copd: copd(), aki: aki(), orthostatic: ortho() };
  })();
  /* ---- end clinical teaching diagrams ---- */

  var VISUALS = [
    { id: 'chf', title: 'Heart failure', keywords: ['heart failure', 'CHF', 'HFrEF', 'HFpEF', 'cardiomyopathy', 'fluid overload'],
      svg: DIAG.chf,
      explain: ['Your heart is a pump. When it is weak or stiff, it cannot push blood forward as well as it should.', 'Fluid then backs up into the lungs and legs, which causes shortness of breath and swelling.', 'Water pills help the body get rid of the extra fluid. Weighing yourself each morning shows if fluid is coming back.', 'Limiting salt and fluids, and taking heart medicines every day, keeps you out of hospital.'],
      redFlags: ['Weight up more than 1 kg in a day or 2 kg in a week', 'More short of breath, or needing more pillows to sleep', 'New or worse leg or belly swelling', 'Chest pain, fainting, or a very fast heartbeat'] },
    { id: 'copd', title: 'COPD (lung disease)', keywords: ['COPD', 'emphysema', 'chronic bronchitis', 'chronic obstructive'],
      svg: DIAG.copd,
      explain: ['COPD means the breathing tubes in the lungs are narrowed and damaged, so air moves out slowly.', 'Colds and infections can cause a flare, with more cough, mucus and breathlessness.', 'Inhalers open the airways. A short course of steroids and sometimes antibiotics treats a flare.', 'Not smoking, using your inhalers properly and staying active protect your lungs.'],
      redFlags: ['Breathing getting harder even at rest', 'Lips or fingertips turning blue or grey', 'Confusion or unusual sleepiness', 'Rescue inhaler not helping, or needed more than every 4 hours'] },
    { id: 'pneumonia', title: 'Pneumonia', keywords: ['pneumonia', 'CAP', 'community acquired pneumonia', 'aspiration pneumonia', 'HAP'],
      svg: DIAG.pneumonia,
      explain: ['Pneumonia is an infection in part of the lung. The tiny air sacs fill with fluid and pus.', 'This causes cough, fever and trouble getting enough oxygen.', 'Antibiotics treat it. Oxygen helps while you recover. Deep breaths, sitting up and walking help clear the lungs.', 'You may still feel tired and cough for a few weeks after you go home.'],
      redFlags: ['Fever returning or getting higher', 'Breathing faster or harder', 'Coughing up blood', 'Confusion, or feeling very weak or faint'] },
    { id: 'uti', title: 'Urinary tract infection', keywords: ['UTI', 'urinary tract infection', 'cystitis', 'pyelonephritis', 'urosepsis'],
      svg: svg('Kidneys, bladder and tubes with infection', KIDNEY + '<path d="M80 80 C84 92 92 96 100 96 M120 80 C116 92 108 96 100 96" stroke="#795548" stroke-width="3" fill="none"/><circle cx="100" cy="102" r="9" fill="#fff59d" stroke="#f9a825" stroke-width="2"/>' + lbl(100, 117, 'Bacteria travel up the urinary tract')),
      explain: ['A urinary tract infection happens when germs get into the bladder, and sometimes up to the kidneys.', 'It can cause burning, needing to pee often, or lower belly or back pain.', 'Antibiotics clear it. Drinking fluids helps unless you were told to limit them.', 'Finish all of your antibiotics even if you feel better.'],
      redFlags: ['Fever or shaking chills', 'Back or side pain that is getting worse', 'Vomiting so you cannot keep pills down', 'Blood in the urine, or little or no urine'] },
    { id: 'aki', title: 'Acute kidney injury', keywords: ['AKI', 'acute kidney injury', 'acute renal failure', 'kidney injury', 'prerenal'],
      svg: DIAG.aki,
      explain: ['Your kidneys clean the blood and make urine. Sometimes they stop working as well for a short time. This is called acute kidney injury.', 'Common causes are dehydration, low blood pressure, infection, some medicines, and blocked urine flow.', 'Treatment is to fix the cause, give fluids if needed, and pause medicines that strain the kidneys.', 'Blood tests are repeated to see the kidneys recover. Some medicines may need new doses.'],
      redFlags: ['Passing very little urine', 'New swelling in the legs or face', 'Nausea or vomiting that will not stop', 'Confusion, or short of breath lying flat'] },
    { id: 'afib', title: 'Atrial fibrillation', keywords: ['atrial fibrillation', 'AFib', 'A-fib', 'AF with RVR', 'atrial flutter'],
      svg: svg('Heart with an irregular rhythm line', HEART + '<path d="M20 108 L50 108 L56 96 L62 114 L68 100 L74 108 L90 108 L96 90 L104 118 L110 104 L130 108 L180 108" stroke="#1565c0" stroke-width="2" fill="none"/>'),
      explain: ['In atrial fibrillation the top chambers of the heart quiver instead of beating in a steady pattern.', 'The heartbeat becomes irregular and sometimes fast. You may feel fluttering, tiredness or breathlessness.', 'Medicines slow the heart rate or restore a normal rhythm.', 'Because blood can clot in the heart, many people take a blood thinner to lower stroke risk.'],
      redFlags: ['Face drooping, arm weakness, or trouble speaking', 'Chest pain or fainting', 'Heart racing and you feel very unwell', 'Black stools or bleeding that will not stop while on a blood thinner'] },
    { id: 'vte', title: 'Blood clot (DVT / PE)', keywords: ['DVT', 'PE', 'pulmonary embolism', 'deep vein thrombosis', 'VTE', 'blood clot'],
      svg: svg('Clot in a leg vein that can travel to the lungs', DEFS + '<path d="M70 14 V100" stroke="#c62828" stroke-width="10" stroke-linecap="round"/><ellipse cx="70" cy="62" rx="9" ry="14" fill="#6a1b1b"/>' + arrow(82, 40, 130, 28) + '<ellipse cx="150" cy="34" rx="22" ry="18" fill="#90caf9" stroke="#1565c0" stroke-width="2"/>' + lbl(100, 112, 'Clot can travel from the leg to the lungs')),
      explain: ['A blood clot can form in a deep vein, most often in the leg. This is a deep vein thrombosis.', 'If part of the clot breaks off it can travel to the lungs. This is a pulmonary embolism.', 'Blood thinners stop the clot from growing and let your body break it down.', 'Walking, drinking fluids and not sitting still for long periods lower the chance of new clots.'],
      redFlags: ['Sudden shortness of breath or sharp chest pain', 'Coughing up blood', 'Leg getting more swollen, red or painful', 'Serious bleeding, or a hard fall or head injury while on a blood thinner'] },
    { id: 'stroke', title: 'Stroke', keywords: ['stroke', 'CVA', 'TIA', 'transient ischemic attack', 'cerebral infarct'],
      svg: svg('Brain with a blocked blood vessel', '<ellipse cx="100" cy="58" rx="56" ry="40" fill="#f8bbd0" stroke="#ad1457" stroke-width="2"/><path d="M60 58 C80 40 100 76 120 52 C130 44 140 52 146 58" stroke="#ad1457" stroke-width="2" fill="none"/><circle cx="112" cy="62" r="8" fill="#6a1b1b"/>' + lbl(100, 112, 'Blocked vessel, brain short of blood')),
      explain: ['A stroke happens when blood flow to part of the brain is blocked or a vessel bleeds.', 'Brain cells need steady blood, so the effects can include weakness, speech trouble or vision change.', 'Medicines to prevent clots, blood pressure and cholesterol control, and rehab lower the chance of another stroke.', 'Physio, speech and occupational therapy help recovery.'],
      redFlags: ['Face drooping, arm or leg weakness, or slurred speech: call 911 at once', 'Sudden severe headache', 'Sudden loss of vision or balance', 'New confusion or a seizure'] },
    { id: 'dm', title: 'Diabetes and high blood sugar', keywords: ['diabetes', 'DKA', 'diabetic ketoacidosis', 'hyperglycemia', 'T2DM', 'T1DM', 'hyperosmolar'],
      svg: svg('Sugar in the blood and insulin helping it into cells', '<circle cx="50" cy="60" r="26" fill="#ffe082" stroke="#f9a825" stroke-width="2"/>' + lbl(50, 64, 'Sugar') + '<path d="M80 60 H120" stroke="#555" stroke-width="2" stroke-dasharray="4 4"/><rect x="124" y="36" width="52" height="48" rx="10" fill="#c5e1a5" stroke="#558b2f" stroke-width="2"/>' + lbl(150, 64, 'Cell') + lbl(100, 108, 'Insulin lets sugar into cells')),
      explain: ['Insulin is the key that lets sugar from the blood into the body cells for energy.', 'In diabetes there is too little insulin, or the body does not respond to it well, so sugar stays high in the blood.', 'High sugar can make you thirsty, tired and make you pass a lot of urine. Illness can push sugar higher.', 'Your team adjusts insulin or tablets. Checking sugar, eating regularly and not skipping insulin keep you safe.'],
      redFlags: ['Vomiting, belly pain and fast deep breathing', 'Very thirsty with a lot of urine and growing drowsiness', 'Blood sugar below 4, shaky, sweaty or confused: treat with fast sugar and get help', 'Not able to eat or drink while on insulin'] },
    { id: 'cellulitis', title: 'Skin infection (cellulitis)', keywords: ['cellulitis', 'skin infection', 'abscess', 'erysipelas'],
      svg: svg('Skin layers with infection spreading', '<rect x="20" y="30" width="160" height="14" fill="#ffccbc"/><rect x="20" y="44" width="160" height="26" fill="#ffab91"/><rect x="20" y="70" width="160" height="26" fill="#fff3e0"/><ellipse cx="100" cy="56" rx="38" ry="12" fill="#ef5350" opacity="0.7"/>' + lbl(100, 112, 'Infection in the deeper skin layers')),
      explain: ['Cellulitis is a bacterial infection of the skin and the tissue just under it.', 'The area becomes red, warm, swollen and sore. It often starts at a cut, crack or sore.', 'Antibiotics treat it. Raising the limb and keeping the skin moisturized help healing.', 'A pen line drawn around the redness helps show if it is spreading.'],
      redFlags: ['Redness spreading past the marked line', 'Fever, chills or feeling much sicker', 'Pain much worse than the skin looks, or blisters and dark skin', 'Pus or a hard lump that needs draining'] },
    { id: 'gib', title: 'Bleeding in the gut', keywords: ['GI bleed', 'GIB', 'gastrointestinal bleed', 'melena', 'hematochezia', 'hematemesis', 'upper GI bleed', 'peptic ulcer'],
      svg: svg('Stomach and bowel with a bleeding spot', '<path d="M70 20 C70 50 60 64 76 78 C94 92 140 84 146 62 C150 44 130 40 110 44 C96 46 98 20 70 20Z" fill="#ffcc80" stroke="#e65100" stroke-width="2"/><circle cx="92" cy="62" r="6" fill="#c62828"/>' + lbl(100, 112, 'A spot in the gut is bleeding')),
      explain: ['Bleeding can come from the stomach, bowel or food pipe. Ulcers, irritated lining and swollen veins are common causes.', 'Signs are black or bloody stools, or vomit that looks like blood or coffee grounds.', 'Your team may check blood counts, give fluids or blood, and do a camera test called an endoscopy.', 'Some medicines, such as blood thinners and anti-inflammatory pills, may be paused.'],
      redFlags: ['Vomiting blood or black coffee-ground material', 'Black, tarry or bloody stools', 'Dizziness, fainting or a racing heart', 'Looking very pale or feeling very weak'] },
    { id: 'cirrhosis', title: 'Cirrhosis (scarred liver)', keywords: ['cirrhosis', 'hepatic encephalopathy', 'ascites', 'varices', 'decompensated liver', 'ESLD'],
      svg: svg('Liver with scarring', '<path d="M30 52 C40 28 110 22 160 44 C170 50 168 70 150 80 C120 96 60 96 38 78 C30 70 28 60 30 52Z" fill="#a1887f" stroke="#4e342e" stroke-width="2"/><path d="M60 50 L74 66 M88 44 L100 62 M118 50 L130 68" stroke="#3e2723" stroke-width="2"/>' + lbl(100, 112, 'Scar tissue slows liver work')),
      explain: ['Cirrhosis means long-term injury has left scar tissue in the liver, so it cannot work as well.', 'It can cause belly fluid, leg swelling, easy bruising and sometimes confusion.', 'Treatments include water pills, a low-salt diet, medicine that keeps the bowels moving, and avoiding alcohol.', 'Do not take pain or herbal products without checking, because the liver processes many of them.'],
      redFlags: ['Vomiting blood or black stools', 'New confusion, sleepiness or day and night mixed up', 'Fever or new belly pain', 'Belly swelling fast, or very little urine'] },
    { id: 'pancreatitis', title: 'Pancreatitis', keywords: ['pancreatitis', 'gallstone pancreatitis'],
      svg: svg('Pancreas inflamed behind the stomach', '<path d="M30 70 C50 52 90 56 120 60 C150 64 170 54 176 46 C178 66 160 84 126 80 C90 76 56 92 30 70Z" fill="#fff176" stroke="#f57f17" stroke-width="2"/><circle cx="120" cy="66" r="10" fill="#ef5350" opacity="0.6"/>' + lbl(100, 108, 'Inflamed pancreas')),
      explain: ['The pancreas makes digestive juices. In pancreatitis it becomes inflamed and painful.', 'Gallstones and alcohol are common causes. Pain is in the upper belly and often goes to the back.', 'Treatment is fluids through a vein, pain control, and slowly restarting food as you tolerate it.', 'Avoiding alcohol and treating the cause helps prevent it from coming back.'],
      redFlags: ['Pain getting worse or constant vomiting', 'Fever or yellow skin or eyes', 'Trouble breathing', 'Very little urine or feeling faint'] },
    { id: 'sepsis', title: 'Sepsis (severe infection)', keywords: ['sepsis', 'septic shock', 'bacteremia', 'bloodstream infection'],
      svg: svg('Infection spreading through the whole body', HEART + '<circle cx="40" cy="36" r="5" fill="#ffb300"/><circle cx="164" cy="44" r="5" fill="#ffb300"/><circle cx="52" cy="92" r="5" fill="#ffb300"/><circle cx="152" cy="96" r="5" fill="#ffb300"/>'),
      explain: ['Sepsis is the body reacting very strongly to an infection. It can make blood pressure drop and organs work poorly.', 'It needs fast treatment: antibiotics, fluids, finding the source and sometimes drainage.', 'Your team checks blood pressure, urine and blood tests often.', 'Recovery can take time. Tiredness and weakness for weeks are common.'],
      redFlags: ['Fever with shaking chills, or a very low temperature', 'Fast heartbeat, fast breathing or feeling faint', 'Confusion or hard to wake', 'Cool, blotchy skin or very little urine'] },
    { id: 'orthostatic', title: 'Dizziness on standing and fall protection', keywords: ['orthostatic hypotension', 'postural hypotension', 'orthostatic', 'orthostasis', 'presyncope', 'dizziness on standing', 'dizzy on standing', 'hip protector', 'hip protectors', 'fall risk', 'recurrent falls', 'falls', 'fall'],
      svg: DIAG.orthostatic,
      explain: ['When you stand up, blood normally stays up to the brain. If you stand too fast, blood pools in your legs and your blood pressure dips for a moment, so you can feel dizzy or faint.', 'Illness, dehydration, some medicines and being in bed for a while make this more likely, and a fall can break a hip.', 'Rise slowly in three steps: sit up, dangle your legs for a minute or two, then stand with support. Drink fluids as advised.', 'If you are at high risk of a hip fracture, a hip protector pad sits over the bony point on the side of the hip (the greater trochanter) to cushion a fall.'],
      redFlags: ['Fainting, or dizziness that does not settle when you sit or lie down', 'Chest pain, a racing heartbeat or new shortness of breath with dizziness', 'Any fall, especially with a head strike or new hip pain', 'Black stools or other bleeding that could explain the dizziness'] },
    { id: 'hip', title: 'Hip fracture', keywords: ['hip fracture', 'femoral neck fracture', 'intertrochanteric', 'hip fx', 'fractured hip'],
      svg: svg('Hip joint with a break at the top of the thigh bone', '<path d="M76 20 C96 20 108 34 108 50 L136 66 C150 74 154 84 146 92 C138 98 126 94 118 86 L92 62 C84 66 74 62 70 52 C66 40 64 26 76 20Z" fill="#fff8e1" stroke="#6d4c41" stroke-width="2"/><path d="M104 54 L120 70" stroke="#c62828" stroke-width="3" stroke-dasharray="3 3"/>' + lbl(100, 112, 'Break near the top of the thigh bone')),
      explain: ['A hip fracture is a break in the top of the thigh bone. It usually needs surgery to repair or replace the joint.', 'Surgery within a day or two, good pain control and getting out of bed early help recovery.', 'Physiotherapy starts soon after surgery. Walking aids and home supports help you get back to your routine.', 'Blood thinners and bone-strengthening medicine lower the risk of clots and another fall.'],
      redFlags: ['Calf pain or swelling, or sudden shortness of breath', 'Wound redness, drainage or fever', 'A fall or sudden new hip pain', 'Not passing urine or stool, or growing confusion'] }
  ];

  /* ---- matching ---- */
  var NEG = /(?:\bno\b|\bnot\b|\bdenies\b|\bdenied\b|\bwithout\b|\bnegative for\b|\bneg for\b|\bnever\b|\bno history of\b|\bno hx of\b|\br\/o\b|\brule out\b|\bruled out\b|\bno evidence of\b|\bresolved\b)[^.;,\n]{0,25}$/i;
  function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function kwRe(k) {
    var ex = k.replace(/[^A-Za-z]/g, '').length <= 3 && k === k.toUpperCase() && /[A-Z]/.test(k); /* 3 letters or fewer, capitals: exact case */
    return new RegExp('(^|[^A-Za-z0-9])(' + esc(k) + ')(?![A-Za-z0-9])', ex ? 'g' : 'gi');
  }
  function mentioned(text, kws) {
    for (var i = 0; i < kws.length; i++) {
      var re = kwRe(kws[i]), m;
      while ((m = re.exec(text))) {
        var before = text.slice(Math.max(0, m.index - 40), m.index + m[1].length);
        if (!NEG.test(before)) return true;
      }
    }
    return false;
  }
  /* findMatchingVisuals(text) -> [entry,...] in the order of VISUALS. text is any plain string (problem names, reason, note). */
  function findMatchingVisuals(text) {
    var t = String(text == null ? '' : text);
    if (!t.trim()) return [];
    return VISUALS.filter(function (v) { return mentioned(t, v.keywords); });
  }
  function get(id) { for (var i = 0; i < VISUALS.length; i++) if (VISUALS[i].id === id) return VISUALS[i]; return null; }

  /* ---- plain text / HTML (no markdown symbols) ---- */
  function h(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function stripMarkdown(s) {
    return String(s).replace(/^\s*[#>]+\s*/gm, '').replace(/^\s*[-*+]\s+/gm, '').replace(/(\*\*|__|`|~~)/g, '').replace(/[*_]/g, '');
  }
  function body(v, o) {
    o = o || {};
    return '<div class="pv-fig">' + v.svg + '</div>' +
      '<h3 class="pv-h">What is happening</h3><ul class="pv-ul">' + v.explain.map(function (x) { return '<li>' + h(stripMarkdown(x)) + '</li>'; }).join('') + '</ul>' +
      '<h3 class="pv-h pv-red">Get help right away if</h3><ul class="pv-ul pv-redul">' + v.redFlags.map(function (x) { return '<li>' + h(stripMarkdown(x)) + '</li>'; }).join('') + '</ul>' +
      (o.bedside ? '' : '<div class="pv-draft">' + h(DRAFT_NOTE) + '</div>');
  }
  /* printHandout: self-contained HTML document; identical for every patient (no identifiers, no chart data) */
  function handoutHtml(v) {
    var css = 'body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:24px;max-width:720px}h1{font-size:24px;margin:0 0 10px}h3{font-size:16px;margin:16px 0 4px}ul{margin:4px 0 0 20px;padding:0;font-size:15px;line-height:1.5}svg{width:100%;max-width:680px;height:auto}.red{color:#b71c1c}.draft{margin-top:18px;border:1px solid #999;padding:6px 8px;font-size:12px;color:#444}';
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + h(v.title) + '</title><style>' + css + '</style></head><body><h1>' + h(v.title) + '</h1>' + v.svg +
      '<h3>What is happening</h3><ul>' + v.explain.map(function (x) { return '<li>' + h(stripMarkdown(x)) + '</li>'; }).join('') + '</ul>' +
      '<h3 class="red">Get help right away if</h3><ul>' + v.redFlags.map(function (x) { return '<li>' + h(stripMarkdown(x)) + '</li>'; }).join('') + '</ul>' +
      '<div class="draft">' + h(DRAFT_NOTE) + ' Ask your care team if you have questions.</div></body></html>';
  }

  /* ---- drawer UI (DOM only when called; never opens by itself) ---- */
  var CSS = '#pvDr{position:fixed;top:0;right:0;height:100%;width:min(640px,100%);background:#fff;color:#1d2433;box-shadow:-4px 0 18px rgba(0,0,0,.25);z-index:9999;display:none;flex-direction:column;font-family:inherit}' +
    '#pvDr.on{display:flex}#pvDr .pvh{display:flex;gap:6px;align-items:center;padding:8px 10px;border-bottom:1px solid #ddd;flex-wrap:wrap}#pvDr .pvh b{flex:1;min-width:120px}#pvDr .pvb{padding:10px 14px;overflow:auto;flex:1;font-size:14px;line-height:1.45}' +
    '#pvDr .pv-fig svg{width:100%;height:auto;max-height:300px}#pvDr .pv-h{font-size:14px;margin:12px 0 2px}#pvDr .pv-red{color:#b71c1c}#pvDr .pv-ul{margin:2px 0 0 18px;padding:0}' +
    '#pvDr .pv-draft{margin-top:14px;border:1px dashed #999;border-radius:6px;padding:5px 8px;font-size:11.5px;color:#555}' +
    '#pvDr.bed .pvb{font-size:22px;line-height:1.5}#pvDr.bed .pv-h{font-size:24px}#pvDr.bed .pv-fig svg{max-height:340px}' +
    '#pvDr button{cursor:pointer}@media print{#pvDr{display:none!important}}';
  var state = { id: null, bedside: false };
  function ensure() {
    var d = document;
    if (!d.getElementById('pvCss')) { var st = d.createElement('style'); st.id = 'pvCss'; st.textContent = CSS; d.head.appendChild(st); }
    var el = d.getElementById('pvDr');
    if (!el) {
      el = d.createElement('aside'); el.id = 'pvDr'; el.setAttribute('role', 'complementary'); el.setAttribute('aria-label', 'Patient visual');
      el.innerHTML = '<div class="pvh"><b id="pvT"></b><button type="button" id="pvBed" aria-pressed="false">Bedside View</button><button type="button" id="pvPr">Print Handout</button><button type="button" id="pvX" aria-label="Close">Close</button></div><div class="pvb" id="pvB"></div>';
      d.body.appendChild(el);
      el.querySelector('#pvX').onclick = close;
      el.querySelector('#pvBed').onclick = function () { state.bedside = !state.bedside; paint(); };
      el.querySelector('#pvPr').onclick = function () { printHandout(state.id); };
      d.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    }
    return el;
  }
  function paint() {
    var v = get(state.id), el = document.getElementById('pvDr'); if (!v || !el) return;
    el.classList.toggle('bed', state.bedside);
    el.querySelector('#pvT').textContent = v.title;
    el.querySelector('#pvBed').setAttribute('aria-pressed', state.bedside ? 'true' : 'false');
    el.querySelector('#pvBed').textContent = state.bedside ? 'Normal View' : 'Bedside View';
    el.querySelector('#pvB').innerHTML = body(v, { bedside: state.bedside });
  }
  function open(id) { if (!get(id) || typeof document === 'undefined') return false; var el = ensure(); state.id = id; el.classList.add('on'); paint(); return true; }
  function close() { var el = typeof document !== 'undefined' && document.getElementById('pvDr'); if (el) el.classList.remove('on'); }
  function printHandout(id) {
    var v = get(id); if (!v || typeof document === 'undefined') return false;
    var f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; f.setAttribute('aria-hidden', 'true');
    document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(handoutHtml(v)); f.contentDocument.close();
    setTimeout(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) {} setTimeout(function () { f.remove(); }, 2000); }, 150);
    return true;
  }
  /* pillBar(text): row of "Visual: <title>" buttons; titles are generic, nothing about the patient is printed */
  function pillBar(text) {
    var m = findMatchingVisuals(text); if (!m.length) return '';
    return '<div class="no-print dcfull pvbar" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:4px 0">' + m.map(function (v) {
      return '<button type="button" class="chip" onclick="PV.open(\'' + v.id + '\')" title="Open the patient visual (draft)">Visual: ' + h(v.title) + '</button>';
    }).join('') + '</div>';
  }

  var PV = { VISUALS: VISUALS, DRAFT_NOTE: DRAFT_NOTE, findMatchingVisuals: findMatchingVisuals, get: get, stripMarkdown: stripMarkdown,
    html: body, handoutHtml: handoutHtml, open: open, close: close, printHandout: printHandout, pillBar: pillBar };
  root.PV = PV;
  if (typeof module !== 'undefined' && module.exports) module.exports = PV;
})(typeof window !== 'undefined' ? window : this);
