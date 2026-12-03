/**
 * Rounding Delights Module (Self-Contained with On/Off Toggle)
 * Folder: hospitalist-toolkit/tools/round/rounding-delights/rounding-delights.js
 * Toggle: Click the subtle ✨ button in the bottom-right corner or press Alt+D
 * Also: shift-aware accent colour + overnight call countdown, auto-counted Discharge / HaH copy
 * buttons, and a 💡 pearl / Cantonese phrase micro-toast. Everything respects the On/Off toggle.
 */
(function () {
  if (window.__roundingDelightsLoaded) return;
  window.__roundingDelightsLoaded = true;

  const TODAY_KEY = 'rd_stats_' + new Date().toISOString().slice(0, 10);
  const ENABLED_KEY = 'rd_enabled';
  const MUTE_KEY = 'rd_audio_muted';

  let stats = loadStats();
  let isEnabled = localStorage.getItem(ENABLED_KEY) !== 'false'; // ON by default
  let isMuted = localStorage.getItem(MUTE_KEY) !== 'false'; // Muted by default
  let celebratedToday = sessionStorage.getItem(TODAY_KEY + '_celebrated') === 'true';
  let audioCtx = null;

  function loadStats() {
    try {
      const saved = JSON.parse(localStorage.getItem(TODAY_KEY) || '{}');
      return {
        discharges: Number(saved.discharges) || 0,
        hah: Number(saved.hah) || 0,
      };
    } catch {
      return { discharges: 0, hah: 0 };
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(TODAY_KEY, JSON.stringify(stats));
    } catch {}
  }

  function playSoftClick(freq = 620) {
    if (!isEnabled || isMuted) return;
    try {
      if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
      }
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
  style.id = 'rounding-delights-styles';
  style.textContent = `
    #rd-progress-wrap {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 4px;
      background: rgba(148, 163, 184, 0.25);
      z-index: 99999;
      pointer-events: none;
    }
    #rd-progress-bar {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, var(--rd-a, #0284c7), var(--rd-b, #0ea5e9));
      transition: width 0.35s cubic-bezier(0.22, 1, 0.36, 1), background 0.4s ease;
    }
    #rd-progress-bar.rd-complete {
      background: linear-gradient(90deg, #059669, #10b981);
      box-shadow: 0 0 8px rgba(16, 185, 129, 0.6);
    }
    #rd-dock {
      position: fixed;
      bottom: 14px;
      right: 16px;
      display: flex;
      align-items: center;
      gap: 6px;
      z-index: 99998;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    #rd-hud {
      display: flex;
      align-items: center;
      gap: 8px;
      background: rgba(15, 23, 42, 0.92);
      color: #f8fafc;
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 500;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
      border: 1px solid var(--rd-a, #0284c7);
      backdrop-filter: blur(6px);
      user-select: none;
    }
    .rd-call {
      background: var(--rd-a, #4f46e5);
      color: #fff;
      padding: 2px 8px;
      border-radius: 999px;
      font-weight: 600;
      white-space: nowrap;
    }
    #rd-pearl-btn {
      background: transparent;
      border: none;
      cursor: pointer;
      font-size: 14px;
      padding: 2px 4px;
      line-height: 1;
      border-radius: 6px;
    }
    #rd-pearl-btn:hover { background: rgba(255, 255, 255, 0.12); }
    #rd-pearl {
      position: fixed;
      bottom: 62px;
      right: 16px;
      max-width: 340px;
      background: rgba(15, 23, 42, 0.96);
      color: #f8fafc;
      border-left: 4px solid var(--rd-b, #0ea5e9);
      padding: 10px 12px;
      border-radius: 10px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 12.5px;
      line-height: 1.4;
      box-shadow: 0 8px 22px rgba(0, 0, 0, 0.28);
      z-index: 99998;
      opacity: 0;
      transform: translateY(8px);
      pointer-events: none;
      transition: opacity 0.25s ease, transform 0.25s ease;
    }
    #rd-pearl.rd-show { opacity: 1; transform: none; pointer-events: auto; }
    #rd-pearl .rd-ptag { font-size: 10.5px; letter-spacing: .04em; text-transform: uppercase; color: var(--rd-b, #38bdf8); font-weight: 700; }
    #rd-pearl .rd-pzh { font-size: 15px; font-weight: 600; margin-top: 2px; }
    #rd-pearl .rd-pjp { color: #cbd5e1; font-style: italic; }
    #rd-pearl-x { position: absolute; top: 3px; right: 6px; background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 13px; }
    #rd-power-btn {
      background: rgba(15, 23, 42, 0.85);
      color: #f8fafc;
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 999px;
      padding: 6px 10px;
      font-size: 12px;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      transition: opacity 0.2s ease, transform 0.15s ease;
    }
    #rd-power-btn.rd-off {
      opacity: 0.45;
    }
    #rd-power-btn:hover {
      opacity: 1;
      transform: scale(1.05);
    }
    .rd-hidden {
      display: none !important;
    }
    .rd-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: rgba(255, 255, 255, 0.1);
      padding: 3px 9px;
      border-radius: 999px;
      cursor: pointer;
      transition: transform 0.15s ease, background 0.2s ease;
    }
    .rd-pill:hover {
      background: rgba(255, 255, 255, 0.18);
    }
    .rd-pill.rd-pop {
      animation: rdPop 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .rd-badge-num {
      font-weight: 700;
      color: var(--rd-b, #38bdf8);
    }
    .rd-pill[data-type="hah"] .rd-badge-num {
      color: #34d399;
    }
    #rd-sound-btn {
      background: transparent;
      border: none;
      color: #cbd5e1;
      cursor: pointer;
      font-size: 14px;
      padding: 2px 4px;
      line-height: 1;
      border-radius: 6px;
    }
    #rd-sound-btn:hover {
      color: #ffffff;
      background: rgba(255, 255, 255, 0.12);
    }
    #rd-banner {
      position: fixed;
      top: 16px;
      left: 50%;
      transform: translateX(-50%) translateY(-80px);
      background: linear-gradient(135deg, #065f46, #047857);
      color: #ffffff;
      padding: 10px 18px;
      border-radius: 12px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      font-weight: 600;
      box-shadow: 0 10px 25px rgba(4, 120, 87, 0.35);
      display: flex;
      align-items: center;
      gap: 12px;
      z-index: 100000;
      opacity: 0;
      transition: transform 0.4s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease;
    }
    #rd-banner.rd-show {
      transform: translateX(-50%) translateY(0);
      opacity: 1;
    }
    #rd-banner-close {
      background: rgba(255,255,255,0.2);
      border: none;
      color: #fff;
      border-radius: 6px;
      padding: 2px 7px;
      cursor: pointer;
      font-size: 12px;
    }
    #rd-confetti-canvas {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 100001;
    }
    body.rd-active input[type="checkbox"]:checked + label,
    body.rd-active input[type="checkbox"]:checked + span,
    body.rd-active .todo-done,
    body.rd-active .task-completed {
      text-decoration: line-through;
      opacity: 0.65;
      transition: opacity 0.25s ease, color 0.25s ease;
    }
    @keyframes rdPop {
      0% { transform: scale(1); }
      50% { transform: scale(1.22); }
      100% { transform: scale(1); }
    }
  `;
  document.head.appendChild(style);

  const progressWrap = document.createElement('div');
  progressWrap.id = 'rd-progress-wrap';
  progressWrap.innerHTML = `<div id="rd-progress-bar"></div>`;

  const dock = document.createElement('div');
  dock.id = 'rd-dock';
  dock.innerHTML = `
    <div id="rd-hud">
      <span class="rd-call rd-hidden" id="rd-call" title="Time until 07:30 (overnight call)"></span>
      <span id="rd-seen-label" title="Patients rounded today">Rounded: 0/0</span>
      <span class="rd-pill" data-type="discharges" title="Click to +1 Discharge (Shift+Click to -1)">
        Discharges: <span class="rd-badge-num" id="rd-dc-count">${stats.discharges}</span>
      </span>
      <span class="rd-pill" data-type="hah" title="Click to +1 HaH Referral (Shift+Click to -1)">
        HaH: <span class="rd-badge-num" id="rd-hah-count">${stats.hah}</span>
      </span>
      <button id="rd-pearl-btn" title="Clinical pearl or bedside Cantonese phrase">💡</button>
      <button id="rd-sound-btn" title="Toggle subtle click sound">${isMuted ? '🔇' : '🔊'}</button>
    </div>
    <button id="rd-power-btn" title="Toggle Rounding Delights On/Off (Alt+D)">✨</button>
  `;

  const pearlBox = document.createElement('div');
  pearlBox.id = 'rd-pearl';
  pearlBox.innerHTML = `<button id="rd-pearl-x" title="Dismiss">✕</button><div id="rd-pearl-body"></div>`;

  const banner = document.createElement('div');
  banner.id = 'rd-banner';
  banner.innerHTML = `
    <span>🎉 Ward Rounded! All active patients seen.</span>
    <button id="rd-banner-close">Dismiss</button>
  `;

  // ---- Shift-aware theme + overnight call countdown ----
  const THEMES = {
    day: { a: '#0d9488', b: '#2dd4bf' }, // teal   07:30-12:00
    pm: { a: '#d97706', b: '#fbbf24' }, // amber  12:00-17:00
    night: { a: '#4f46e5', b: '#818cf8' }, // indigo 17:00-07:30
  };

  function applyTheme() {
    const now = new Date();
    const h = now.getHours() + now.getMinutes() / 60;
    const night = h >= 17 || h < 7.5;
    const t = night ? THEMES.night : h >= 12 ? THEMES.pm : THEMES.day;
    [progressWrap, dock, pearlBox].forEach((el) => {
      el.style.setProperty('--rd-a', t.a);
      el.style.setProperty('--rd-b', t.b);
    });
    const call = document.getElementById('rd-call');
    if (!call) return;
    if (night) {
      const left = h >= 17 ? 24 - h + 7.5 : 7.5 - h;
      call.textContent = left <= 1 ? 'Call: <1h left' : 'Call: ' + Math.ceil(left) + 'h left';
      call.classList.remove('rd-hidden');
    } else {
      call.classList.add('rd-hidden');
    }
  }

  // ---- Pearls & Cantonese phrases (decision-support reminders; verify locally) ----
  const PEARLS = [
    { t: 'Pearl', x: 'Troponin rise is not always MI: also think PE, sepsis, CKD, myocarditis, tachyarrhythmia.' },
    { t: 'Pearl', x: 'Anion gap: correct for albumin (add ~2.5 per 1 g/dL fall) before calling it normal.' },
    { t: 'Pearl', x: 'Hyperkalemia with ECG changes: calcium first to stabilize the membrane, then shift, then remove.' },
    { t: 'Pearl', x: 'Hyponatremia: in high-risk patients (alcohol, malnutrition, hypoK, cirrhosis) aim for ≤8 mmol/L rise per 24 h.' },
    { t: 'Pearl', x: 'AKI: hold ACEi/ARB, SGLT2i, diuretics, metformin and NSAIDs ("sick-day" meds) until recovery is clear.' },
    { t: 'Pearl', x: 'Delirium hunt: anticholinergics/benzos, retention, constipation, infection, pain, sleep, glasses/hearing aids.' },
    { t: 'Pearl', x: 'Daily: does this patient still need the Foley, telemetry, central line or IV? Remove what is not earning its keep.' },
    { t: 'Pearl', x: 'Reconcile home meds on day 1; un-reconciled home meds are a common source of omissions and duplicates.' },
    { t: 'Pearl', x: 'Start discharge planning at admission: function, home supports, follow-up, and who the SDM is.' },
    { t: 'Pearl', x: 'Sepsis: cultures, then antibiotics promptly; reassess volume and lactate rather than leaving the first plan on autopilot.' },
    { t: 'Pearl', x: 'Treat the patient, not the number: recheck an unexpected lab before acting on it.' },
    { t: '粵語 Cantonese', zh: '你好，我係醫生。', jp: 'nei5 hou2, ngo5 hai6 ji1 sang1.', en: "Hello, I'm the doctor." },
    { t: '粵語 Cantonese', zh: '你今日覺得點樣？', jp: 'nei5 gam1 jat6 gok3 dak1 dim2 joeng2?', en: 'How are you feeling today?' },
    { t: '粵語 Cantonese', zh: '邊度痛？', jp: 'bin1 dou6 tung3?', en: 'Where does it hurt?' },
    { t: '粵語 Cantonese', zh: '你有冇呼吸困難？', jp: 'nei5 jau5 mou5 fu1 kap1 kwan3 naan4?', en: 'Any shortness of breath?' },
    { t: '粵語 Cantonese', zh: '你有冇作嘔？', jp: 'nei5 jau5 mou5 zok3 au2?', en: 'Do you feel nauseated?' },
    { t: '粵語 Cantonese', zh: '你有冇藥物敏感？', jp: 'nei5 jau5 mou5 joek6 mat6 man5 gam2?', en: 'Do you have any drug allergies?' },
    { t: '粵語 Cantonese', zh: '深呼吸。', jp: 'sam1 fu1 kap1.', en: 'Take a deep breath.' },
    { t: '粵語 Cantonese', zh: '我哋要抽血驗吓。', jp: 'ngo5 dei6 jiu3 cau1 hyut3 jim6 haa5.', en: 'We need to draw blood for tests.' },
    { t: '粵語 Cantonese', zh: '你食咗藥未？', jp: 'nei5 sik6 zo2 joek6 mei6?', en: 'Have you taken your medicine yet?' },
    { t: '粵語 Cantonese', zh: '唔該晒。', jp: 'm4 goi1 saai3.', en: 'Thank you very much.' },
  ];
  let pearlIdx = Math.floor(Math.random() * PEARLS.length);
  let pearlTimer = null;

  function showPearl() {
    if (!isEnabled) return;
    const it = PEARLS[pearlIdx % PEARLS.length];
    pearlIdx = (pearlIdx + 1) % PEARLS.length;
    const esc = (v) => String(v).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    document.getElementById('rd-pearl-body').innerHTML =
      `<div class="rd-ptag">${esc(it.t)}</div>` +
      (it.zh
        ? `<div class="rd-pzh">${esc(it.zh)}</div><div class="rd-pjp">${esc(it.jp)}</div><div>${esc(it.en)}</div>`
        : `<div>${esc(it.x)}</div>`);
    pearlBox.classList.add('rd-show');
    clearTimeout(pearlTimer);
    pearlTimer = setTimeout(hidePearl, 6000);
  }

  function hidePearl() {
    clearTimeout(pearlTimer);
    pearlBox.classList.remove('rd-show');
  }

  // ---- Auto-count Discharge Summary copies and HaH consult copies ----
  const lastAuto = { discharges: 0, hah: 0 };
  function autoCount(type) {
    const now = Date.now();
    if (now - lastAuto[type] < 2000) return; // ignore double fires of one click
    lastAuto[type] = now;
    if (type === 'hah') window.RoundingDelights.addHaH();
    else window.RoundingDelights.addDischarge();
  }

  function onAutoClick(e) {
    if (!isEnabled || !e.target || !e.target.closest) return;
    const btn = e.target.closest('button');
    if (!btn) return;
    const oc = btn.getAttribute('onclick') || '';
    if (btn.id === 'hpCopy') autoCount('hah');
    else if (/showDischarge\(\s*true\s*\)|copyDcBlock\(/.test(oc)) autoCount('discharges');
  }

  function applyEnabledState() {
    const hud = document.getElementById('rd-hud');
    const powerBtn = document.getElementById('rd-power-btn');
    if (isEnabled) {
      document.body.classList.add('rd-active');
      progressWrap.classList.remove('rd-hidden');
      applyTheme();
      if (hud) hud.classList.remove('rd-hidden');
      if (powerBtn) {
        powerBtn.classList.remove('rd-off');
        powerBtn.title = 'Rounding Delights: ON (Click or Alt+D to turn OFF)';
      }
      evaluateRoundingProgress();
    } else {
      document.body.classList.remove('rd-active');
      progressWrap.classList.add('rd-hidden');
      banner.classList.remove('rd-show');
      if (hud) hud.classList.add('rd-hidden');
      hidePearl();
      if (powerBtn) {
        powerBtn.classList.add('rd-off');
        powerBtn.title = 'Rounding Delights: OFF (Click or Alt+D to turn ON)';
      }
    }
  }

  function toggleEnabled() {
    isEnabled = !isEnabled;
    localStorage.setItem(ENABLED_KEY, String(isEnabled));
    applyEnabledState();
    if (isEnabled) playSoftClick(720);
  }

  function mountUI() {
    document.body.appendChild(progressWrap);
    document.body.appendChild(dock);
    document.body.appendChild(banner);
    document.body.appendChild(pearlBox);

    document.getElementById('rd-pearl-btn').addEventListener('click', showPearl);
    document.getElementById('rd-pearl-x').addEventListener('click', hidePearl);
    document.addEventListener('click', onAutoClick, true);
    applyTheme();
    setInterval(() => { if (isEnabled) applyTheme(); }, 60000);

    document.getElementById('rd-power-btn').addEventListener('click', toggleEnabled);

    document.addEventListener('keydown', (e) => {
      if (e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        toggleEnabled();
      }
    });

    dock.querySelectorAll('.rd-pill').forEach((pill) => {
      pill.addEventListener('click', (e) => {
        const type = pill.getAttribute('data-type');
        const delta = e.shiftKey ? -1 : 1;
        stats[type] = Math.max(0, (stats[type] || 0) + delta);
        saveStats();
        updateCounters(type);
        playSoftClick(delta > 0 ? 740 : 420);
      });
    });

    const soundBtn = document.getElementById('rd-sound-btn');
    soundBtn.addEventListener('click', () => {
      isMuted = !isMuted;
      localStorage.setItem(MUTE_KEY, String(isMuted));
      soundBtn.textContent = isMuted ? '🔇' : '🔊';
      if (!isMuted) playSoftClick(680);
    });

    document.getElementById('rd-banner-close').addEventListener('click', () => {
      banner.classList.remove('rd-show');
    });

    document.addEventListener('change', (e) => {
      if (e.target && e.target.type === 'checkbox') {
        playSoftClick(e.target.checked ? 660 : 440);
        setTimeout(evaluateRoundingProgress, 60);
      }
    });

    // Debounced (250 ms) and blind to our own UI, so updating the bar/label never re-triggers it.
    const OWN_UI = '#rd-hud, #rd-dock, #rd-progress-wrap, #rd-banner, #rd-pearl, #rd-confetti-canvas';
    const isOwn = (n) => {
      const el = n && (n.nodeType === 1 ? n : n.parentElement);
      return !!(el && el.closest && el.closest(OWN_UI));
    };
    let obsTimer = null;
    const observer = new MutationObserver((muts) => {
      if (!isEnabled) return;
      const external = muts.some(
        (m) => !isOwn(m.target) || [...m.addedNodes, ...m.removedNodes].some((n) => !isOwn(n))
      );
      if (!external) return;
      clearTimeout(obsTimer);
      obsTimer = setTimeout(evaluateRoundingProgress, 250);
    });
    observer.observe(document.body, { childList: true, subtree: true });

    applyEnabledState();
  }

  function updateCounters(popType) {
    const dcEl = document.getElementById('rd-dc-count');
    const hahEl = document.getElementById('rd-hah-count');
    if (dcEl) dcEl.textContent = stats.discharges;
    if (hahEl) hahEl.textContent = stats.hah;
    if (popType) {
      const pill = dock.querySelector(`.rd-pill[data-type="${popType}"]`);
      if (pill) {
        pill.classList.remove('rd-pop');
        void pill.offsetWidth;
        pill.classList.add('rd-pop');
      }
    }
  }

  window.RoundingDelights = {
    enable: () => { isEnabled = true; localStorage.setItem(ENABLED_KEY, 'true'); applyEnabledState(); },
    disable: () => { isEnabled = false; localStorage.setItem(ENABLED_KEY, 'false'); applyEnabledState(); },
    toggle: toggleEnabled,
    addDischarge: () => { stats.discharges += 1; saveStats(); updateCounters('discharges'); playSoftClick(780); },
    addHaH: () => { stats.hah += 1; saveStats(); updateCounters('hah'); playSoftClick(780); },
    celebrate: triggerCelebration,
  };

  function evaluateRoundingProgress() {
    if (!isEnabled) return;
    const seenBoxes = Array.from(
      document.querySelectorAll(
        'input[type="checkbox"][data-seen], input[type="checkbox"][id*="seen" i], input[type="checkbox"][id*="round" i], input[type="checkbox"].pt-seen, input[type="checkbox"].seen-checkbox'
      )
    );

    const bar = document.getElementById('rd-progress-bar');
    const label = document.getElementById('rd-seen-label');
    if (!bar || !label) return;

    const total = seenBoxes.length;
    const seen = seenBoxes.filter((cb) => cb.checked).length;

    if (total === 0) {
      label.style.display = 'none';
      bar.style.width = '0%';
      return;
    }

    label.style.display = 'inline';
    label.textContent = `Rounded: ${seen}/${total}`;
    const pct = Math.round((seen / total) * 100);
    bar.style.width = pct + '%';

    if (pct === 100 && total > 0) {
      bar.classList.add('rd-complete');
      if (!celebratedToday) {
        celebratedToday = true;
        sessionStorage.setItem(TODAY_KEY + '_celebrated', 'true');
        triggerCelebration();
      }
    } else {
      bar.classList.remove('rd-complete');
    }
  }

  function triggerCelebration() {
    if (!isEnabled) return;
    playSoftClick(880);
    banner.classList.add('rd-show');
    setTimeout(() => banner.classList.remove('rd-show'), 7000);

    const canvas = document.createElement('canvas');
    canvas.id = 'rd-confetti-canvas';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#10b981', '#38bdf8', '#f59e0b', '#a855f7', '#f43f5e'];
    const particles = Array.from({ length: 95 }, () => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 12 - 4,
      size: Math.random() * 7 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * 360,
      vRot: (Math.random() - 0.5) * 12,
    }));

    let frame = 0;
    function animate() {
      frame++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.38;
        p.rot += p.vRot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      });
      if (frame < 130) {
        requestAnimationFrame(animate);
      } else {
        canvas.remove();
      }
    }
    requestAnimationFrame(animate);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountUI);
  } else {
    mountUI();
  }
})();
