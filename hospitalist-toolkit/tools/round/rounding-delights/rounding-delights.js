/**
 * Rounding Delights Module — Complete Freeze-Proof Suite
 * Path: hospitalist-toolkit/tools/round/rounding-delights/rounding-delights.js
 * Toggle: Click ✨ in bottom-left corner or press Alt+D
 */
(function () {
  if (window.__roundingDelightsLoaded) return;
  window.__roundingDelightsLoaded = true;

  const DAY = new Date().toISOString().slice(0, 10);
  const K_STATS = 'rd_stats_' + DAY;
  const K_ON = 'rd_enabled';
  const K_MUTE = 'rd_audio_muted';
  const K_ZEBRA = 'rd_zebras_' + DAY;
  const K_COL = 'ht_rounding_hud_collapsed';   // 'true' = HUD shrunk to avatar + counter (shared by the shell and the notebook frame)

  let stats = { discharges: 0, hah: 0, stewardship: 0 };
  try { Object.assign(stats, JSON.parse(localStorage.getItem(K_STATS) || '{}')); } catch {}
  let zebras = [];
  try { zebras = JSON.parse(localStorage.getItem(K_ZEBRA) || '[]'); } catch {}

  let isEnabled = localStorage.getItem(K_ON) !== 'false';
  let isMuted = localStorage.getItem(K_MUTE) !== 'false';
  let celebrated = sessionStorage.getItem(K_STATS + '_cel') === 'true';
  let pearlIdx = 0;
  let toastTimer = null;
  let audioCtx = null;

  // Real boom sound, resolved from this script's own src (never guesses /tools/round/ vs /round/,
  // and ignores any ?query on the page). Falls back to the Web Audio synth below if it fails.
  const scriptEl = document.currentScript || document.querySelector('script[src*="rounding-delights.js"]');
  const audioUrl = scriptEl && scriptEl.src ? new URL('boom.wav', scriptEl.src).href : './rounding-delights/boom.wav';
  const boomAudio = new Audio(audioUrl);
  boomAudio.volume = 0.7;

  const PEARLS = [
    '💡 Pearl: Cancel standing daily CBC/lytes once clinically stable (Choosing Wisely).',
    '🗣️ Cantonese: 「今日覺得點呀？」 (Gam1 jat6 gok3 dak1 dim2 aa3?) — How are you feeling today?',
    '💡 Pearl: Reassess IV-to-PO antibiotic switch at 48–72h if afebrile and tolerating PO.',
    '🗣️ Cantonese: 「邊度唔舒服？」 (Bin1 dou6 m4 syu1 fuk6?) — Where are you uncomfortable?',
    '💡 Pearl: Stop stress-ulcer prophylaxis PPIs started in non-ICU wards before discharge.',
    '🗣️ Cantonese: 「有冇氣喘或者心口痛？」 (Jau5 mou5 hei3 cyun2 waak6 ze2 sam1 hau2 tung3?) — Any SOB or chest pain?',
    '💡 Pearl: Check orthostatic vitals and deprescribe sedatives in frail patients to cut fall risk.',
    '🗣️ Cantonese: 「慢慢行，唔好跌親。」 (Maan6 maan2 haang4, m4 hou2 dit3 can1.) — Walk slowly, careful not to fall.',
    '💡 Pearl: Specify an exact stop date for every steroid taper and antibiotic on the D/C summary.',
    '🗣️ Cantonese: 「我哋今日會幫你安排出院。」 (Ngo5 dei6 gam1 jat6 wui5 bong1 nei5 on1 paai4 ceot1 jyun2.) — We will arrange your discharge today.',
    '💡 Pearl: Hold SGLT2i and ACEi/ARBs during acute volume depletion/AKI and document restart criteria.'
  ];

  const saveStats = () => { try { localStorage.setItem(K_STATS, JSON.stringify(stats)); } catch {} };
  const saveZebras = () => { try { localStorage.setItem(K_ZEBRA, JSON.stringify(zebras)); } catch {} };

  function beep(freq = 640) {
    if (!isEnabled || isMuted) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(180, audioCtx.currentTime + 0.035);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.035);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.04);
    } catch {}
  }

  function playSynthExplosion() {
    if (!isEnabled || isMuted) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t0 = audioCtx.currentTime;
      // 1) Firework thump: 150Hz -> 38Hz over 0.25s
      const thump = audioCtx.createOscillator();
      const tg = audioCtx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(150, t0);
      thump.frequency.exponentialRampToValueAtTime(38, t0 + 0.25);
      tg.gain.setValueAtTime(0.5, t0);
      tg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.25);
      thump.connect(tg);
      tg.connect(audioCtx.destination);
      thump.start(t0);
      thump.stop(t0 + 0.27);
      // 2) Confetti cannon pop: bandpass white noise 1200Hz -> 400Hz over 0.35s
      const len = Math.floor(audioCtx.sampleRate * 0.35);
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = audioCtx.createBufferSource();
      noise.buffer = buf;
      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(1200, t0);
      bp.frequency.exponentialRampToValueAtTime(400, t0 + 0.35);
      const ng = audioCtx.createGain();
      ng.gain.setValueAtTime(0.35, t0);
      ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(audioCtx.destination);
      noise.start(t0);
      noise.stop(t0 + 0.36);
      // 3) Sparkle arpeggio right after the pop, 45ms apart
      [523, 659, 784, 1046].forEach((f, i) => {
        const st = t0 + 0.08 + i * 0.045;
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, st);
        g.gain.setValueAtTime(0.001, st);
        g.gain.exponentialRampToValueAtTime(0.12, st + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.18);
        o.connect(g);
        g.connect(audioCtx.destination);
        o.start(st);
        o.stop(st + 0.2);
      });
    } catch {}
  }

  function playExplosion() {
    if (!isEnabled || isMuted) return;
    try {
      boomAudio.currentTime = 0;
      const pr = boomAudio.play();
      if (pr && pr.catch) pr.catch(() => playSynthExplosion());
    } catch (e) {
      playSynthExplosion();
    }
  }

  function getShift() {
    const d = new Date();
    const m = d.getHours() * 60 + d.getMinutes();
    if (m >= 450 && m < 720) return { accent: '#0ea5e9', grad: 'linear-gradient(90deg,#0284c7,#0ea5e9)', call: null };
    if (m >= 720 && m < 1020) return { accent: '#f59e0b', grad: 'linear-gradient(90deg,#d97706,#f59e0b)', call: null };
    const left = m >= 1020 ? (1440 - m) + 450 : (450 - m);
    return { accent: '#818cf8', grad: 'linear-gradient(90deg,#4f46e5,#818cf8)', call: Math.max(0.5, Math.round((left / 60) * 10) / 10) };
  }

  const css = [
    '#rd-bar-wrap{position:fixed;top:0;left:0;width:100%;height:4px;background:rgba(148,163,184,.25);z-index:99999;pointer-events:none}',
    '#rd-bar{height:100%;width:0%;background:linear-gradient(90deg,#0284c7,#0ea5e9);transition:width .3s ease,background .3s ease}',
    '#rd-bar.rd-done{background:linear-gradient(90deg,#059669,#10b981)!important;box-shadow:0 0 8px rgba(16,185,129,.6)}',
    '#rd-dock{position:fixed;bottom:14px;left:16px;display:flex;align-items:center;gap:6px;z-index:99998;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}',
    '#rd-hud{display:flex;align-items:center;gap:7px;background:rgba(15,23,42,.93);color:#f8fafc;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:500;box-shadow:0 4px 14px rgba(0,0,0,.22);border:1px solid rgba(255,255,255,.15);user-select:none}',
    '#rd-dock{transition:left .3s ease,bottom .3s ease}',
    '#rd-dock.rd-col{left:12px;bottom:12px}',
    '#rd-dock.rd-col #rd-power{display:none}',
    '#rd-hud{transition:padding .3s ease,gap .3s ease}',
    '#rd-hud.rd-collapsed{padding:5px 10px 5px 7px;gap:5px;cursor:pointer}',
    '#rd-extra{display:inline-flex;align-items:center;gap:7px;max-width:1000px;overflow:hidden;white-space:nowrap;opacity:1;transition:max-width .3s ease,opacity .2s ease}',
    '#rd-hud.rd-collapsed #rd-extra{max-width:0;opacity:0;pointer-events:none}',
    '#rd-mini{display:none;font-weight:700;font-variant-numeric:tabular-nums}',
    '#rd-hud.rd-collapsed #rd-mini{display:inline}',
    '#rd-doc-avatar{cursor:pointer}',
    '#rd-collapse{max-width:40px;overflow:hidden;opacity:.85;padding:0 4px;font-size:16px;line-height:1;transition:max-width .3s ease,opacity .2s ease,padding .3s ease}',
    '#rd-hud.rd-collapsed #rd-collapse{max-width:0;opacity:0;padding:0;pointer-events:none}',
    '@media (prefers-reduced-motion:reduce){#rd-dock,#rd-hud,#rd-extra,#rd-collapse{transition:none}}',
    '#rd-power{background:rgba(15,23,42,.9);color:#f8fafc;border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:6px 10px;font-size:12px;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.16)}',
    '#rd-power.rd-off{opacity:.42}',
    '.rd-hide{display:none!important}',
    '.rd-pill{display:inline-flex;align-items:center;gap:4px;background:rgba(255,255,255,.1);padding:3px 8px;border-radius:999px;cursor:pointer;transition:background .15s}',
    '.rd-pill:hover{background:rgba(255,255,255,.2)}',
    '.rd-step{all:unset;box-sizing:border-box;width:14px;height:14px;line-height:13px;text-align:center;border-radius:50%;font-size:12px;font-weight:700;color:rgba(248,250,252,.55);cursor:pointer}',
    '.rd-step:hover{background:rgba(255,255,255,.22);color:#fff}',
    '.rd-lbl{cursor:default}',
    '.rd-pop{animation:rdPop .35s ease}',
    '.rd-num{font-weight:700;color:#38bdf8}',
    '.rd-pill[data-t="hah"] .rd-num{color:#34d399}',
    '.rd-pill[data-t="zebra"] .rd-num{color:#fbbf24}',
    '#rd-call{background:rgba(99,102,241,.3);color:#c7d2fe;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600}',
    '.rd-btn{background:transparent;border:none;color:#cbd5e1;cursor:pointer;font-size:14px;padding:2px 5px;border-radius:6px;line-height:1}',
    '.rd-btn:hover{color:#fff;background:rgba(255,255,255,.15)}',
    '#rd-toast{position:fixed;bottom:56px;left:16px;max-width:360px;background:rgba(15,23,42,.96);color:#f8fafc;border:1px solid rgba(56,189,248,.35);padding:10px 14px;border-radius:12px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:12.5px;line-height:1.45;box-shadow:0 10px 25px rgba(0,0,0,.28);z-index:99999;opacity:0;transform:translateY(10px);pointer-events:none;transition:opacity .25s,transform .25s}',
    '#rd-toast{cursor:pointer}#rd-toast .rd-toast-hint{margin-top:6px;font-size:10px;opacity:.55;text-align:right}',
    '#rd-toast.rd-show{opacity:1;transform:translateY(0);pointer-events:auto}',
    '#rd-stew{position:fixed;bottom:58px;left:90px;background:#059669;color:#fff;padding:4px 10px;border-radius:999px;font-size:11.5px;font-weight:700;z-index:100000;opacity:0;pointer-events:none;transition:opacity .4s,transform .4s}',
    '#rd-stew.rd-rise{opacity:1;transform:translateY(-18px)}',
    '#rd-banner{position:fixed;top:16px;left:50%;transform:translateX(-50%) translateY(-80px);background:#047857;color:#fff;padding:10px 18px;border-radius:12px;font-size:13px;font-weight:600;display:flex;align-items:center;gap:12px;z-index:100000;opacity:0;transition:transform .35s,opacity .3s}',
    '#rd-banner.rd-show{transform:translateX(-50%) translateY(0);opacity:1}',
    '#rd-banner button{background:rgba(255,255,255,.2);border:none;color:#fff;border-radius:6px;padding:2px 7px;cursor:pointer}',
    '#rd-confetti{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:100001}',
    'body.rd-on input[type="checkbox"]:checked+label,body.rd-on input[type="checkbox"]:checked+span{text-decoration:line-through;opacity:.65}',
    '#rd-doc-avatar{display:inline-flex;width:26px;height:26px;flex:0 0 26px;line-height:0}',
    '#rd-doc-avatar svg{width:26px;height:26px;overflow:visible}',
    '#rd-doc-avatar .rd-d-all,#rd-doc-avatar .rd-d-head,#rd-doc-avatar .rd-d-al,#rd-doc-avatar .rd-d-ar,#rd-doc-avatar .rd-d-ring{transform-box:view-box}',
    '#rd-doc-avatar .rd-d-all{transform-origin:13px 24px}',
    '#rd-doc-avatar .rd-d-head{transform-origin:13px 14px}',
    '#rd-doc-avatar .rd-d-al,#rd-doc-avatar .rd-d-ar{transform-origin:8px 17px}',
    '#rd-doc-avatar .rd-d-ar{transform-origin:18px 17px}',
    '#rd-doc-avatar .rd-d-ring{transform-origin:13px 13px;opacity:0}',
    '#rd-doc-avatar .rd-m2,#rd-doc-avatar .rd-m3{display:none}',
    '#rd-doc-avatar.rd-doc-groove .rd-m1,#rd-doc-avatar.rd-doc-hyped .rd-m1,#rd-doc-avatar.rd-doc-dance .rd-m1{display:none}',
    '#rd-doc-avatar.rd-doc-groove .rd-m2{display:inline}',
    '#rd-doc-avatar.rd-doc-hyped .rd-m3,#rd-doc-avatar.rd-doc-dance .rd-m3{display:inline}',
    '#rd-doc-avatar.rd-doc-calm .rd-d-all{animation:rdDocBreathe 2.8s ease-in-out infinite}',
    '#rd-doc-avatar.rd-doc-groove .rd-d-all{animation:rdDocBounce 1.2s ease-in-out infinite}',
    '#rd-doc-avatar.rd-doc-groove .rd-d-head{animation:rdDocTilt 2.4s ease-in-out infinite}',
    '#rd-doc-avatar.rd-doc-hyped{filter:drop-shadow(0 0 3px rgba(251,191,36,.75))}',
    '#rd-doc-avatar.rd-doc-hyped .rd-d-all{animation:rdDocHop .65s ease-in-out infinite}',
    '#rd-doc-avatar.rd-doc-hyped .rd-d-head{animation:rdDocTilt 1.3s ease-in-out infinite}',
    '#rd-doc-avatar.rd-doc-dance{filter:drop-shadow(0 0 4px rgba(251,191,36,.9))}',
    '#rd-doc-avatar.rd-doc-dance .rd-d-all{animation:rdDocDance .8s ease-in-out infinite}',
    '#rd-doc-avatar.rd-doc-dance .rd-d-head{animation:rdDocTilt .8s ease-in-out infinite}',
    '#rd-doc-avatar.rd-doc-dance .rd-d-al{animation:rdDocArmL .4s ease-in-out infinite alternate}',
    '#rd-doc-avatar.rd-doc-dance .rd-d-ar{animation:rdDocArmR .4s ease-in-out infinite alternate}',
    '#rd-doc-avatar.rd-doc-dance .rd-d-ring{opacity:1;animation:rdDocSpin 2.4s linear infinite}',
    '@keyframes rdDocBreathe{0%,100%{transform:translateY(0) scaleY(1)}50%{transform:translateY(1px) scaleY(.97)}}',
    '@keyframes rdDocBounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}',
    '@keyframes rdDocTilt{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}',
    '@keyframes rdDocHop{0%,100%{transform:translateY(0)}40%{transform:translateY(-4px)}60%{transform:translateY(-4px)}}',
    '@keyframes rdDocDance{0%{transform:translate(-2px,0) rotate(-7deg)}25%{transform:translate(0,-4px) rotate(0)}50%{transform:translate(2px,0) rotate(7deg)}75%{transform:translate(0,-4px) rotate(0)}100%{transform:translate(-2px,0) rotate(-7deg)}}',
    '@keyframes rdDocArmL{from{transform:rotate(135deg)}to{transform:rotate(165deg)}}',
    '@keyframes rdDocArmR{from{transform:rotate(-165deg)}to{transform:rotate(-135deg)}}',
    '@keyframes rdDocSpin{to{transform:rotate(360deg)}}',
    '@media (prefers-reduced-motion:reduce){#rd-doc-avatar *{animation:none!important}}',
    '@keyframes rdPop{0%{transform:scale(1)}50%{transform:scale(1.22)}100%{transform:scale(1)}}'
  ].join('');

  const styleEl = document.createElement('style');
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  const barWrap = document.createElement('div');
  barWrap.id = 'rd-bar-wrap';
  barWrap.innerHTML = '<div id="rd-bar"></div>';

  const dock = document.createElement('div');
  dock.id = 'rd-dock';
  dock.innerHTML =
    '<button id="rd-power" title="Toggle Rounding Delights On/Off (Alt+D)">✨</button>' +
    '<div id="rd-hud">' +
      '<span id="rd-doc-avatar" class="rd-doc-calm" title="Rounding progress: 0% (click to collapse / expand)" role="button" tabindex="0" aria-label="Collapse or expand the Rounding Delights bar">' +
        '<svg viewBox="0 0 26 26" width="26" height="26" xmlns="http://www.w3.org/2000/svg">' +
          '<circle class="rd-d-ring" cx="13" cy="13" r="12" fill="none" stroke="#fbbf24" stroke-width="1.2" stroke-dasharray="1.5 3.5" stroke-linecap="round"/>' +
          '<g class="rd-d-all">' +
            '<g class="rd-d-al"><path d="M8 17 L5.5 22.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><circle cx="5.3" cy="23" r="1.3" fill="#fcd9b6"/></g>' +
            '<g class="rd-d-ar"><path d="M18 17 L20.5 22.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><circle cx="20.7" cy="23" r="1.3" fill="#fcd9b6"/></g>' +
            '<path d="M6.5 25.5 Q6.5 16 13 16 Q19.5 16 19.5 25.5 Z" fill="#fff" stroke="#94a3b8" stroke-width=".6"/>' +
            '<path d="M13 16 L11 21 M13 16 L15 21" stroke="#cbd5e1" stroke-width=".7" fill="none"/>' +
            '<path d="M10 16.4 Q9.6 21 13 21.6 Q16.4 21 16 16.4" stroke="#0ea5e9" stroke-width="1" fill="none" stroke-linecap="round"/><circle cx="13" cy="21.8" r="1" fill="#0ea5e9"/>' +
            '<g class="rd-d-head">' +
              '<circle cx="13" cy="9.5" r="5.5" fill="#fcd9b6"/>' +
              '<path d="M7.5 9 Q7.6 3.2 13 3.4 Q18.4 3.2 18.5 9 Q16 6.4 13 6.6 Q10 6.4 7.5 9 Z" fill="#3b2a20"/>' +
              '<circle cx="11" cy="9.6" r=".75" fill="#1e293b"/><circle cx="15" cy="9.6" r=".75" fill="#1e293b"/>' +
              '<path class="rd-m1" d="M11.6 12.2 Q13 13 14.4 12.2" stroke="#7f1d1d" stroke-width=".9" fill="none" stroke-linecap="round"/>' +
              '<path class="rd-m2" d="M11 11.9 Q13 14 15 11.9" stroke="#7f1d1d" stroke-width=".9" fill="none" stroke-linecap="round"/>' +
              '<path class="rd-m3" d="M10.7 11.5 Q13 15.2 15.3 11.5 Z" fill="#7f1d1d"/>' +
            '</g>' +
          '</g>' +
        '</svg>' +
      '</span>' +
      '<span id="rd-mini" title="Rounded (click to expand)"></span>' +
      '<span id="rd-extra">' +
      '<span id="rd-seen" style="display:none">Rounded: 0/0</span>' +
      '<span id="rd-call" style="display:none"></span>' +
      '<span class="rd-pill" data-t="discharges" title="Discharges today (+ / − buttons | double-click the label to reset)"><button type="button" class="rd-step" data-d="-1" aria-label="Decrease D/C">−</button><span class="rd-lbl">D/C: <span class="rd-num" id="rd-dc">' + stats.discharges + '</span></span><button type="button" class="rd-step" data-d="1" aria-label="Increase D/C">+</button></span>' +
      '<span class="rd-pill" data-t="hah" title="HaH referrals today (+ / − buttons | double-click the label to reset)"><button type="button" class="rd-step" data-d="-1" aria-label="Decrease HaH">−</button><span class="rd-lbl">HaH: <span class="rd-num" id="rd-hah">' + stats.hah + '</span></span><button type="button" class="rd-step" data-d="1" aria-label="Increase HaH">+</button></span>' +
      '<span class="rd-pill" data-t="zebra" title="Click to log Zebra case | Shift+Click to copy list">⭐ <span class="rd-num" id="rd-zb">' + zebras.length + '</span></span>' +
      '<button class="rd-btn" id="rd-pearl" title="Clinical pearl or Cantonese phrase">💡</button>' +
      '<button class="rd-btn" id="rd-snd" title="Toggle click audio">' + (isMuted ? '🔇' : '🔊') + '</button>' +
      '</span>' +
      '<button class="rd-btn" id="rd-collapse" title="Collapse (click again on the avatar to expand)" aria-label="Collapse the bar" aria-expanded="true">‹</button>' +
    '</div>';

  // ---- Collapse / expand: avatar + "2/3" counter when collapsed. Click the avatar or ‹ to collapse; click anywhere on the mini pill to expand.
  // The state lives in localStorage (K_COL) and a 'storage' event keeps the shell's bar and the notebook frame's bar in step. ----
  let collapsed = false;
  try { collapsed = localStorage.getItem(K_COL) === 'true'; } catch {}
  const hudEl = dock.querySelector('#rd-hud'), seenEl = dock.querySelector('#rd-seen'), miniEl = dock.querySelector('#rd-mini'), colBtn = dock.querySelector('#rd-collapse');
  function syncMini() {
    const m = /(\d+)\s*\/\s*(\d+)/.exec(seenEl.style.display === 'none' ? '' : seenEl.textContent || '');
    miniEl.textContent = m ? m[1] + '/' + m[2] : '';
  }
  function applyCollapsed(v) {
    collapsed = !!v;
    hudEl.classList.toggle('rd-collapsed', collapsed);
    dock.classList.toggle('rd-col', collapsed);
    colBtn.setAttribute('aria-expanded', String(!collapsed));
    hudEl.title = collapsed ? 'Click to expand the Rounding Delights bar' : '';
    syncMini();
  }
  function setCollapsed(v) {
    applyCollapsed(v);
    try { localStorage.setItem(K_COL, String(collapsed)); } catch {}
  }
  new MutationObserver(syncMini).observe(seenEl, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['style'] });
  hudEl.addEventListener('click', e => {
    if (collapsed) { setCollapsed(false); return; }
    if (e.target.closest('#rd-doc-avatar, #rd-collapse')) setCollapsed(true);
  });
  dock.querySelector('#rd-doc-avatar').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCollapsed(!collapsed); } });
  window.addEventListener('storage', e => { if (e.key === K_COL && (e.newValue === 'true') !== collapsed) applyCollapsed(e.newValue === 'true'); });
  applyCollapsed(collapsed);

  const toast = document.createElement('div');
  toast.id = 'rd-toast';

  const stew = document.createElement('div');
  stew.id = 'rd-stew';
  stew.textContent = '+1 Stewardship ✨';

  const banner = document.createElement('div');
  banner.id = 'rd-banner';
  banner.innerHTML = '<span>🎉 Ward Rounded! All active patients seen.</span><button id="rd-bclose">Dismiss</button>';

  // ms === 0 (default): stays open until the toast is clicked or Rounding Delights is switched off.
  function showToast(msg, ms = 0) {
    if (!isEnabled) return;
    toast.textContent = '';
    const body = document.createElement('div');
    body.textContent = msg;
    const hint = document.createElement('div');
    hint.className = 'rd-toast-hint';
    hint.textContent = '× Click to dismiss';
    toast.append(body, hint);
    toast.classList.add('rd-show');
    clearTimeout(toastTimer);
    if (ms > 0) toastTimer = setTimeout(() => toast.classList.remove('rd-show'), ms);
  }

  function flashStew() {
    if (!isEnabled) return;
    stats.stewardship = (stats.stewardship || 0) + 1;
    saveStats();
    stew.classList.remove('rd-rise');
    void stew.offsetWidth;
    stew.classList.add('rd-rise');
    beep(820);
    setTimeout(() => stew.classList.remove('rd-rise'), 1400);
  }

  function applyTheme() {
    const s = getShift();
    const bar = document.getElementById('rd-bar');
    const hud = document.getElementById('rd-hud');
    const call = document.getElementById('rd-call');
    if (bar && !bar.classList.contains('rd-done')) bar.style.background = s.grad;
    if (hud) hud.style.borderColor = s.accent + '66';
    if (call) {
      call.style.display = s.call !== null ? 'inline-block' : 'none';
      if (s.call !== null) call.textContent = 'Call: ' + s.call + 'h left';
    }
  }

  function syncPower() {
    document.body.classList.toggle('rd-on', isEnabled);
    barWrap.classList.toggle('rd-hide', !isEnabled);
    const hud = document.getElementById('rd-hud');
    const pwr = document.getElementById('rd-power');
    if (hud) hud.classList.toggle('rd-hide', !isEnabled);
    if (pwr) pwr.classList.toggle('rd-off', !isEnabled);
    if (!isEnabled) {
      banner.classList.remove('rd-show');
      toast.classList.remove('rd-show');
    } else {
      applyTheme();
      evalProgress();
    }
  }

  function togglePower() {
    isEnabled = !isEnabled;
    localStorage.setItem(K_ON, String(isEnabled));
    syncPower();
    if (isEnabled) beep(720);
  }

  function bump(type, delta = 1) {
    stats[type] = Math.max(0, (stats[type] || 0) + delta);
    saveStats();
    const el = document.getElementById(type === 'discharges' ? 'rd-dc' : 'rd-hah');
    if (el) el.textContent = stats[type];
    const pill = dock.querySelector('.rd-pill[data-t="' + type + '"]');
    if (pill) {
      pill.classList.remove('rd-pop');
      void pill.offsetWidth;
      pill.classList.add('rd-pop');
    }
    if (delta > 0) beep(740);   // decrement / reset are silent
  }

  // ---- Doctor avatar: stage is pure CSS classes (rd-doc-calm / groove / hyped / dance); JS only swaps the class ----
  const docPct = { seen: 0, rev: 0 };
  let docForce = false, docTimer = null;
  function docStage() {
    const av = document.getElementById('rd-doc-avatar');
    if (!av) return;
    const pct = Math.max(docPct.seen, docPct.rev);
    const cls = (docForce || pct >= 100) ? 'rd-doc-dance' : pct >= 67 ? 'rd-doc-hyped' : pct >= 34 ? 'rd-doc-groove' : 'rd-doc-calm';
    if (av.className !== cls) av.className = cls;
    av.title = 'Rounding progress: ' + pct + '%';
  }
  // setProgress(seen,total) drives the avatar from the Seen boxes; setProgress(x,y,'reviewed') from "Reviewed: X / Y". The higher of the two wins.
  function setProgress(seen, total, src) {
    const t = Number(total), n = Number(seen);
    const pct = t > 0 && isFinite(n) ? Math.max(0, Math.min(100, Math.round((n / t) * 100))) : 0;
    docPct[src === 'reviewed' ? 'rev' : 'seen'] = pct;
    docStage();
    if (src === 'reviewed' && !seenBoxes().length) roundedFromReviewed(n, t);
  }
  function seenBoxes() {
    return Array.from(document.querySelectorAll('input[type="checkbox"]')).filter(cb => {
      if (cb.hasAttribute('data-seen')) return true;
      return ((cb.parentElement && cb.parentElement.textContent) || '').trim() === 'Seen';
    });
  }
  // No Seen boxes on this page: the HUD "Rounded: X/Y" label and top bar follow the "Reviewed: X / Y" badge instead
  function roundedFromReviewed(x, y) {
    const bar = document.getElementById('rd-bar'), lbl = document.getElementById('rd-seen');
    if (!lbl || !bar) return;
    if (!(y > 0)) { lbl.style.display = 'none'; bar.style.width = '0%'; bar.classList.remove('rd-done'); return; }
    const pct = Math.max(0, Math.min(100, Math.round((x / y) * 100)));
    lbl.style.display = 'inline';
    lbl.textContent = 'Rounded: ' + x + '/' + y;
    bar.style.width = pct + '%';
    bar.classList.toggle('rd-done', pct === 100);
  }

  // dance() = avatar dances for ms without confetti/banner (used by the Reviewed Replay button)
  function dance(ms) {
    docForce = true;
    docStage();
    clearTimeout(docTimer);
    docTimer = setTimeout(() => { docForce = false; docStage(); }, ms || 6000);
  }

  // Parent shell: the Reviewed badge lives inside the same-origin tools/round/ iframe. Read it, and hook that frame's clicks / changes once (no observers, no timers).
  const hookedDocs = typeof WeakSet === 'function' ? new WeakSet() : null;
  function hookIframeDoc(doc) {
    if (!doc || (hookedDocs && hookedDocs.has(doc))) return;
    if (hookedDocs) hookedDocs.add(doc);
    ['click', 'change'].forEach(t => doc.addEventListener(t, () => setTimeout(evalProgress, 60), true));
  }
  function iframeReviewed() {
    const re = /Reviewed[:\s\S]{0,30}?(\d+)\s*\/\s*(\d+)/i;
    const frames = Array.from(document.querySelectorAll('iframe'));
    for (const fr of frames) {
      if (!/tools\/round\//.test(fr.getAttribute('src') || fr.src || '')) continue;
      let doc = null;
      try { doc = fr.contentDocument; } catch (_) { continue; }   // cross-origin: skip
      if (!doc || !doc.body) continue;
      hookIframeDoc(doc);
      const m = re.exec((doc.getElementById('revSum') || {}).textContent || '') || re.exec(doc.body.innerText || '');
      if (m) return m;
    }
    return null;
  }
  // Child Round frame -> parent: { type: 'RD_SET_PROGRESS', reviewed, total }
  window.addEventListener('message', e => {
    const d = e && e.data;
    if (!d || d.type !== 'RD_SET_PROGRESS') return;
    if (e.origin && e.origin !== location.origin && location.origin !== 'null') return;
    setProgress(d.reviewed, d.total, 'reviewed');
  });

  function evalProgress() {
    if (!isEnabled) return;
    const re = /Reviewed:\s*(\d+)\s*\/\s*(\d+)/i;
    const rm = re.exec((document.getElementById('revSum') || {}).textContent || '') || re.exec((document.body && document.body.innerText) || '') || iframeReviewed();
    const boxes = seenBoxes();
    if (rm) setProgress(+rm[1], +rm[2], 'reviewed');   // also fills "Rounded: X/Y" when there are no Seen boxes
    const bar = document.getElementById('rd-bar');
    const lbl = document.getElementById('rd-seen');
    if (!bar || !lbl || !boxes.length) {
      setProgress(0, 0);
      if (!rm) { if (lbl) lbl.style.display = 'none'; if (bar) bar.style.width = '0%'; }
      return;
    }
    const seen = boxes.filter(b => b.checked).length;
    lbl.style.display = 'inline';
    lbl.textContent = 'Rounded: ' + seen + '/' + boxes.length;
    const pct = Math.round((seen / boxes.length) * 100);
    setProgress(seen, boxes.length);
    bar.style.width = pct + '%';
    bar.classList.toggle('rd-done', pct === 100);
    if (pct === 100 && !celebrated) {
      celebrated = true;
      sessionStorage.setItem(K_STATS + '_cel', 'true');
      celebrate();
    }
  }

  function celebrate() {
    if (!isEnabled) return;
    playExplosion();
    dance(6000);
    banner.classList.add('rd-show');
    setTimeout(() => banner.classList.remove('rd-show'), 6000);
    const c = document.createElement('canvas');
    c.id = 'rd-confetti';
    document.body.appendChild(c);
    const ctx = c.getContext('2d');
    c.width = window.innerWidth;
    c.height = window.innerHeight;
    const cols = ['#10b981', '#38bdf8', '#f59e0b', '#a855f7', '#f43f5e'];
    const pts = Array.from({ length: 75 }, () => ({
      x: c.width * (0.2 + Math.random() * 0.6),
      y: c.height * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 12 - 4,
      s: Math.random() * 7 + 4,
      col: cols[Math.floor(Math.random() * cols.length)]
    }));
    let f = 0;
    (function loop() {
      if (++f > 105) return c.remove();
      ctx.clearRect(0, 0, c.width, c.height);
      pts.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.38;
        ctx.fillStyle = p.col;
        ctx.fillRect(p.x, p.y, p.s, p.s * 0.6);
      });
      requestAnimationFrame(loop);
    })();
  }

  function init() {
    document.body.append(barWrap, dock, toast, stew, banner);
    document.getElementById('rd-power').addEventListener('click', togglePower);
    document.addEventListener('keydown', e => {
      if (e.altKey && e.key.toLowerCase() === 'd') { e.preventDefault(); togglePower(); }
    });

    dock.querySelectorAll('.rd-pill').forEach(p => {
      p.addEventListener('click', e => {
        const t = p.dataset.t;
        if (t === 'zebra') {
          if (e.shiftKey) {
            const out = zebras.length ? 'Zebra Cases Today:\n- ' + zebras.join('\n- ') : 'No Zebra cases logged today.';
            navigator.clipboard && navigator.clipboard.writeText(out).catch(() => {});
            showToast('⭐ Copied ' + zebras.length + ' Zebra case(s) to clipboard!', 3500);
            return;
          }
          const note = window.prompt('Log a de-identified Zebra / Teaching case (Shift+Click ⭐ to copy list):');
          if (note && note.trim()) {
            zebras.push(note.trim());
            saveZebras();
            document.getElementById('rd-zb').textContent = zebras.length;
            beep(800);
            showToast('⭐ Saved Zebra case! Shift+Click ⭐ anytime to copy.', 3500);
          }
          return;
        }
      });
      if (p.dataset.t === 'zebra') return;
      // D/C and HaH: −/+ buttons step the counter; double-click or right-click the label resets it to 0
      p.querySelectorAll('.rd-step').forEach(b => b.addEventListener('click', e => {
        e.stopPropagation();
        bump(p.dataset.t, +b.dataset.d);
      }));
      const reset = e => { e.preventDefault(); e.stopPropagation(); if (stats[p.dataset.t]) bump(p.dataset.t, -stats[p.dataset.t]); };
      const lbl = p.querySelector('.rd-lbl');
      if (lbl) { lbl.addEventListener('dblclick', reset); lbl.addEventListener('contextmenu', reset); }
    });

    document.getElementById('rd-pearl').addEventListener('click', () => {
      { const pool = window.CIHI ? CIHI.mix(PEARLS) : PEARLS; showToast(pool[pearlIdx++ % pool.length]); }
      beep(700);
    });

    document.getElementById('rd-snd').addEventListener('click', e => {
      isMuted = !isMuted;
      localStorage.setItem(K_MUTE, String(isMuted));
      e.target.textContent = isMuted ? '🔇' : '🔊';
      if (!isMuted) beep(680);
    });

    toast.addEventListener('click', () => { clearTimeout(toastTimer); toast.classList.remove('rd-show'); });

    document.getElementById('rd-bclose').addEventListener('click', () => banner.classList.remove('rd-show'));

    document.addEventListener('change', e => {
      if (e.target && e.target.type === 'checkbox') {
        beep(e.target.checked ? 660 : 440);
        setTimeout(evalProgress, 50);
      }
    });

    let lastHook = 0;
    document.addEventListener('click', e => {
      if (!isEnabled || (e.target && e.target.closest('#rd-dock'))) return;
      const btn = e.target && e.target.closest('button');
      if (!btn || Date.now() - lastHook < 1500) return;
      const txt = (btn.textContent || '').toLowerCase();
      if (txt.includes('copy discharge') || txt.includes('generate discharge')) { lastHook = Date.now(); bump('discharges', 1); }
      else if (txt.includes('hah consult') || txt.includes('copy hah')) { lastHook = Date.now(); bump('hah', 1); }
      else if (txt.includes('deprescribe') || txt.includes('discontinue') || txt.includes('stop daily')) { lastHook = Date.now(); flashStew(); }
    });

    // an iframe (re)loading: attach to its document and re-read the Reviewed badge
    document.addEventListener('load', e => {
      if (e.target && e.target.tagName === 'IFRAME') setTimeout(() => { iframeReviewed(); evalProgress(); }, 300);
    }, true);

    syncPower();
    setTimeout(evalProgress, 500);
    setInterval(applyTheme, 60000);
  }

  window.RoundingDelights = { toggle: togglePower, addDischarge: () => bump('discharges', 1), addHaH: () => bump('hah', 1), stewardship: flashStew, celebrate, playExplosion, setProgress, dance, refresh: evalProgress };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();
