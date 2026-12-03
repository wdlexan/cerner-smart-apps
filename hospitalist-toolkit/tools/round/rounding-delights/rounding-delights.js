/**
 * Rounding Delights Module — Complete Suite (Freeze-Proof Event-Driven Version)
 * Toggle: click ✨ (bottom-left) or press Alt+D. 💡 pearl / Cantonese phrase, ⭐ zebra case log.
 * No MutationObserver and no timers loop — updates strictly on user click/change events.
 */
(function () {
  if (window.__roundingDelightsLoaded) return;
  window.__roundingDelightsLoaded = true;

  const TODAY_KEY = 'rd_stats_' + new Date().toISOString().slice(0, 10);
  const ENABLED_KEY = 'rd_enabled';
  const MUTE_KEY = 'rd_audio_muted';
  const ZEBRAS_KEY = 'rd_zebras_' + new Date().toISOString().slice(0, 10);

  let stats = { discharges: 0, hah: 0, stewardship: 0 };
  try { stats = Object.assign(stats, JSON.parse(localStorage.getItem(TODAY_KEY) || '{}')); } catch {}
  let zebras = [];
  try { zebras = JSON.parse(localStorage.getItem(ZEBRAS_KEY) || '[]'); } catch {}
  let isEnabled = localStorage.getItem(ENABLED_KEY) !== 'false';
  let isMuted = localStorage.getItem(MUTE_KEY) !== 'false';
  let celebratedToday = sessionStorage.getItem(TODAY_KEY + '_celebrated') === 'true';
  let audioCtx = null;
  let pearlIndex = 0;
  let toastTimer = null;

  const PEARLS_AND_CANTONESE = [
    '💡 Pearl: Check standing daily CBC/lytes — cancel routine draws once clinically stable (Choosing Wisely).',
    '🗣️ Cantonese: 「今日覺得點呀？」 (Gam1 jat6 gok3 dak1 dim2 aa3?) — How are you feeling today?',
    '💡 Pearl: Reassess IV-to-PO antibiotic switch at 48–72h if afebrile, hemodynamically stable, and tolerating PO.',
    '🗣️ Cantonese: 「邊度唔舒服？」 (Bin1 dou6 m4 syu1 fuk6?) — Where are you uncomfortable / in pain?',
    '💡 Pearl: PPIs started for stress-ulcer prophylaxis in non-ICU patients should be stopped prior to discharge.',
    '🗣️ Cantonese: 「有冇氣喘或者心口痛？」 (Jau5 mou5 hei3 cyun2 waak6 ze2 sam1 hau2 tung3?) — Any shortness of breath or chest pain?',
    '💡 Pearl: In frail older adults, screen orthostatic vitals and deprescribe sedatives/anticholinergics to prevent falls.',
    '🗣️ Cantonese: 「你嘅家人知唔知你喺醫院？」 (Nei5 ge3 gaa1 jan4 zi1 m4 zi1 nei5 hai2 ji1 jyun2?) — Does your family know you are in hospital?',
    '💡 Pearl: Document an explicit stop date for every inpatient steroid taper and short-course antibiotic on the D/C summary.',
    '🗣️ Cantonese: 「我哋今日會幫你安排出院。」 (Ngo5 dei6 gam1 jat6 wui5 bong1 nei5 on1 paai4 ceot1 jyun2.) — We will arrange your discharge today.',
    '💡 Pearl: Hold SGLT2 inhibitors and ACEi/ARBs during acute volume depletion/AKI, and specify when to restart.',
    '🗣️ Cantonese: 「慢慢行，唔好跌親。」 (Maan6 maan2 haang4, m4 hou2 dit3 can1.) — Walk slowly, be careful not to fall.'
  ];

  function saveZebras() {
    try { localStorage.setItem(ZEBRAS_KEY, JSON.stringify(zebras)); } catch {}
  }

  // Shift theme is computed on demand (page load, clicks) — no timer.
  function getShiftTheme() {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    if (mins >= 450 && mins < 720) return { mode: 'morning', grad: 'linear-gradient(90deg,#0284c7,#0ea5e9)', callLeft: null };
    if (mins >= 720 && mins < 1020) return { mode: 'afternoon', grad: 'linear-gradient(90deg,#d97706,#f59e0b)', callLeft: null };
    const toMorning = mins >= 1020 ? (1440 - mins) + 450 : (450 - mins);
    return { mode: 'call', grad: 'linear-gradient(90deg,#4f46e5,#818cf8)', callLeft: Math.max(0.5, Math.round((toMorning / 60) * 10) / 10) };
  }

  function showToast(text) {
    const t = document.getElementById('rd-toast');
    if (!t) return;
    t.textContent = text;
    t.classList.add('rd-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('rd-show'), 9000);
  }

  function saveStats() {
    try { localStorage.setItem(TODAY_KEY, JSON.stringify(stats)); } catch {}
  }

  function playSoftClick(freq = 620) {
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

  const style = document.createElement('style');
  style.textContent = `
    #rd-progress-wrap{position:fixed;top:0;left:0;width:100%;height:4px;background:rgba(148,163,184,.25);z-index:99999;pointer-events:none}
    #rd-progress-bar{height:100%;width:0%;background:linear-gradient(90deg,#0284c7,#0ea5e9);transition:width .3s ease,background .3s ease}
    #rd-progress-bar.rd-complete{background:linear-gradient(90deg,#059669,#10b981)}
    #rd-dock{position:fixed;bottom:14px;left:16px;right:auto;display:flex;align-items:center;gap:6px;z-index:99998;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
    #rd-hud{display:flex;align-items:center;gap:8px;background:rgba(15,23,42,.92);color:#f8fafc;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:500;box-shadow:0 4px 14px rgba(0,0,0,.18);user-select:none}
    #rd-power-btn,.rd-tool-btn{background:rgba(15,23,42,.85);color:#f8fafc;border:1px solid rgba(255,255,255,.15);border-radius:999px;padding:6px 10px;font-size:12px;cursor:pointer}
    #rd-power-btn.rd-off{opacity:.45}
    #rd-toast{white-space:pre-line;position:fixed;bottom:58px;left:16px;right:auto;max-width:min(420px,calc(100vw - 32px));background:rgba(15,23,42,.95);color:#f8fafc;padding:10px 14px;border-radius:12px;font-size:13px;line-height:1.4;box-shadow:0 4px 14px rgba(0,0,0,.25);z-index:99998;opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity .25s ease,transform .25s ease;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
    #rd-toast.rd-show{opacity:1;transform:translateY(0);pointer-events:auto}
    .rd-pill[data-type="stewardship"] .rd-badge-num{color:#c084fc}
    #rd-call-label{color:#a5b4fc}
    .rd-hidden{display:none!important}
    .rd-pill{display:inline-flex;align-items:center;gap:5px;background:rgba(255,255,255,.1);padding:3px 9px;border-radius:999px;cursor:pointer}
    .rd-pill.rd-pop{animation:rdPop .35s ease}
    .rd-badge-num{font-weight:700;color:#38bdf8}
    .rd-pill[data-type="hah"] .rd-badge-num{color:#34d399}
    #rd-sound-btn{background:transparent;border:none;color:#cbd5e1;cursor:pointer;font-size:14px;padding:2px 4px}
    #rd-banner{position:fixed;top:16px;left:50%;transform:translateX(-50%) translateY(-80px);background:#047857;color:#fff;padding:10px 18px;border-radius:12px;font-size:13px;font-weight:600;display:flex;align-items:center;gap:12px;z-index:100000;opacity:0;transition:transform .35s ease,opacity .3s ease}
    #rd-banner.rd-show{transform:translateX(-50%) translateY(0);opacity:1}
    #rd-banner-close{background:rgba(255,255,255,.2);border:none;color:#fff;border-radius:6px;padding:2px 7px;cursor:pointer}
    #rd-confetti-canvas{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:100001}
    body.rd-active input[type="checkbox"]:checked+label,body.rd-active input[type="checkbox"]:checked+span{text-decoration:line-through;opacity:.65}
    @keyframes rdPop{0%{transform:scale(1)}50%{transform:scale(1.22)}100%{transform:scale(1)}}
  `;
  document.head.appendChild(style);

  const progressWrap = document.createElement('div');
  progressWrap.id = 'rd-progress-wrap';
  progressWrap.innerHTML = `<div id="rd-progress-bar"></div>`;

  const dock = document.createElement('div');
  dock.id = 'rd-dock';
  dock.innerHTML = `
    <div id="rd-hud">
      <span id="rd-seen-label" style="display:none">Rounded: 0/0</span>
      <span id="rd-call-label" style="display:none"></span>
      <span class="rd-pill" data-type="discharges" title="Click +1 | Shift+Click -1">Discharges: <span class="rd-badge-num" id="rd-dc-count">${stats.discharges}</span></span>
      <span class="rd-pill" data-type="hah" title="Click +1 | Shift+Click -1">HaH: <span class="rd-badge-num" id="rd-hah-count">${stats.hah}</span></span>
      <span class="rd-pill" data-type="stewardship" title="Stewardship wins (abx/PPI/labs stopped). Click +1 | Shift+Click -1">Stewardship: <span class="rd-badge-num" id="rd-stew-count">${stats.stewardship}</span></span>
      <button id="rd-sound-btn" title="Toggle click sound">${isMuted ? '🔇' : '🔊'}</button>
    </div>
    <button id="rd-pearl-btn" class="rd-tool-btn" title="Clinical pearl / Cantonese phrase">💡</button>
    <button id="rd-zebra-btn" class="rd-tool-btn" title="Zebra case: click to log, Shift+Click to list">⭐</button>
    <button id="rd-power-btn" title="Toggle Rounding Delights On/Off (Alt+D)">✨</button>
  `;

  const toast = document.createElement('div');
  toast.id = 'rd-toast';

  const banner = document.createElement('div');
  banner.id = 'rd-banner';
  banner.innerHTML = `<span>🎉 Ward Rounded! All active patients seen.</span><button id="rd-banner-close">Dismiss</button>`;

  function applyEnabledState() {
    const hud = document.getElementById('rd-hud');
    const btn = document.getElementById('rd-power-btn');
    document.body.classList.toggle('rd-active', isEnabled);
    progressWrap.classList.toggle('rd-hidden', !isEnabled);
    if (hud) hud.classList.toggle('rd-hidden', !isEnabled);
    if (btn) btn.classList.toggle('rd-off', !isEnabled);
    ['rd-pearl-btn', 'rd-zebra-btn'].forEach((id) => {
      const b = document.getElementById(id);
      if (b) b.classList.toggle('rd-hidden', !isEnabled);
    });
    if (!isEnabled) { banner.classList.remove('rd-show'); toast.classList.remove('rd-show'); }
  }

  function applyTheme() {
    const th = getShiftTheme();
    const bar = document.getElementById('rd-progress-bar');
    const call = document.getElementById('rd-call-label');
    if (bar && !bar.classList.contains('rd-complete')) bar.style.background = th.grad;
    if (call) {
      call.style.display = th.callLeft ? 'inline' : 'none';
      if (th.callLeft) call.textContent = `🌙 Call: ~${th.callLeft}h to handover`;
    }
  }

  function showPearl() {
    playSoftClick(700);
    showToast(PEARLS_AND_CANTONESE[pearlIndex % PEARLS_AND_CANTONESE.length]);
    pearlIndex++;
  }

  function zebraAction(shift) {
    if (shift) {
      showToast(zebras.length ? '⭐ Zebras today:\n' + zebras.map((z, i) => (i + 1) + '. ' + z).join('\n') : '⭐ No zebra cases logged today.');
      return;
    }
    const txt = window.prompt('⭐ Zebra / interesting case today (no patient identifiers):');
    if (!txt || !txt.trim()) return;
    zebras.push(txt.trim().slice(0, 200));
    saveZebras();
    playSoftClick(780);
    showToast('⭐ Logged (' + zebras.length + ' today).');
  }

  function toggleEnabled() {
    isEnabled = !isEnabled;
    localStorage.setItem(ENABLED_KEY, String(isEnabled));
    applyEnabledState();
    if (isEnabled) {
      playSoftClick(720);
      evaluateRoundingProgress();
    }
  }

  function getSeenCheckboxes() {
    // Match explicit data-seen OR checkboxes whose parent label text is "Seen"
    const explicit = Array.from(document.querySelectorAll('input[type="checkbox"][data-seen]'));
    if (explicit.length > 0) return explicit;
    return Array.from(document.querySelectorAll('input[type="checkbox"]')).filter((cb) => {
      const txt = (cb.parentElement && cb.parentElement.textContent || '').trim();
      return txt === 'Seen';
    });
  }

  function evaluateRoundingProgress() {
    if (!isEnabled) return;
    applyTheme();
    const boxes = getSeenCheckboxes();
    const bar = document.getElementById('rd-progress-bar');
    const label = document.getElementById('rd-seen-label');
    if (!bar || !label || boxes.length === 0) {
      if (label) label.style.display = 'none';
      if (bar) bar.style.width = '0%';
      return;
    }
    const seen = boxes.filter((b) => b.checked).length;
    label.style.display = 'inline';
    label.textContent = `Rounded: ${seen}/${boxes.length}`;
    const pct = Math.round((seen / boxes.length) * 100);
    bar.style.width = pct + '%';
    bar.classList.toggle('rd-complete', pct === 100);
    if (pct === 100) bar.style.background = ''; else bar.style.background = getShiftTheme().grad;
    if (pct === 100 && !celebratedToday) {
      celebratedToday = true;
      sessionStorage.setItem(TODAY_KEY + '_celebrated', 'true');
      triggerCelebration();
    }
  }

  function triggerCelebration() {
    playSoftClick(880);
    banner.classList.add('rd-show');
    setTimeout(() => banner.classList.remove('rd-show'), 6000);
    const canvas = document.createElement('canvas');
    canvas.id = 'rd-confetti-canvas';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ['#10b981', '#38bdf8', '#f59e0b', '#a855f7', '#f43f5e'];
    const p = Array.from({ length: 80 }, () => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 12 - 4,
      size: Math.random() * 7 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));
    let f = 0;
    (function anim() {
      if (++f > 110) return canvas.remove();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      p.forEach((pt) => {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.38;
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x, pt.y, pt.size, pt.size * 0.6);
      });
      requestAnimationFrame(anim);
    })();
  }

  function mountUI() {
    document.body.append(progressWrap, dock, banner, toast);
    document.getElementById('rd-power-btn').addEventListener('click', toggleEnabled);
    document.getElementById('rd-pearl-btn').addEventListener('click', showPearl);
    document.getElementById('rd-zebra-btn').addEventListener('click', (e) => zebraAction(e.shiftKey));
    document.addEventListener('keydown', (e) => {
      if (e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        toggleEnabled();
      }
    });
    dock.querySelectorAll('.rd-pill').forEach((pill) =>
      pill.addEventListener('click', (e) => {
        const t = pill.dataset.type;
        const d = e.shiftKey ? -1 : 1;
        stats[t] = Math.max(0, (stats[t] || 0) + d);
        saveStats();
        document.getElementById({ discharges: 'rd-dc-count', hah: 'rd-hah-count', stewardship: 'rd-stew-count' }[t]).textContent = stats[t];
        pill.classList.remove('rd-pop');
        void pill.offsetWidth;
        pill.classList.add('rd-pop');
        playSoftClick(d > 0 ? 740 : 420);
      })
    );
    document.getElementById('rd-sound-btn').addEventListener('click', (e) => {
      isMuted = !isMuted;
      localStorage.setItem(MUTE_KEY, String(isMuted));
      e.target.textContent = isMuted ? '🔇' : '🔊';
      if (!isMuted) playSoftClick(680);
    });
    document.getElementById('rd-banner-close').addEventListener('click', () => banner.classList.remove('rd-show'));

    // Event-driven only: runs ONLY when you click/toggle a checkbox (zero background loop)
    document.addEventListener('change', (e) => {
      if (e.target && e.target.type === 'checkbox') {
        playSoftClick(e.target.checked ? 660 : 440);
        setTimeout(evaluateRoundingProgress, 50);
      }
    });

    applyEnabledState();
    setTimeout(evaluateRoundingProgress, 500);
  }

  window.RoundingDelights = { toggle: toggleEnabled, celebrate: triggerCelebration, refresh: evaluateRoundingProgress, pearl: showPearl };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', mountUI) : mountUI();
})();
