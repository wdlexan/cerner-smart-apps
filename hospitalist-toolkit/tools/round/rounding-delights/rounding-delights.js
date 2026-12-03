/**
 * Rounding Delights Module (Freeze-Proof Event-Driven Version)
 * No MutationObserver — updates strictly on user click/change events.
 */
(function () {
  if (window.__roundingDelightsLoaded) return;
  window.__roundingDelightsLoaded = true;

  const TODAY_KEY = 'rd_stats_' + new Date().toISOString().slice(0, 10);
  const ENABLED_KEY = 'rd_enabled';
  const MUTE_KEY = 'rd_audio_muted';

  let stats = { discharges: 0, hah: 0 };
  try { stats = Object.assign(stats, JSON.parse(localStorage.getItem(TODAY_KEY) || '{}')); } catch {}
  let isEnabled = localStorage.getItem(ENABLED_KEY) !== 'false';
  let isMuted = localStorage.getItem(MUTE_KEY) !== 'false';
  let celebratedToday = sessionStorage.getItem(TODAY_KEY + '_celebrated') === 'true';
  let audioCtx = null;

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
    #rd-dock{position:fixed;bottom:14px;right:16px;display:flex;align-items:center;gap:6px;z-index:99998;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
    #rd-hud{display:flex;align-items:center;gap:8px;background:rgba(15,23,42,.92);color:#f8fafc;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:500;box-shadow:0 4px 14px rgba(0,0,0,.18);user-select:none}
    #rd-power-btn{background:rgba(15,23,42,.85);color:#f8fafc;border:1px solid rgba(255,255,255,.15);border-radius:999px;padding:6px 10px;font-size:12px;cursor:pointer}
    #rd-power-btn.rd-off{opacity:.45}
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
      <span class="rd-pill" data-type="discharges" title="Click +1 | Shift+Click -1">Discharges: <span class="rd-badge-num" id="rd-dc-count">${stats.discharges}</span></span>
      <span class="rd-pill" data-type="hah" title="Click +1 | Shift+Click -1">HaH: <span class="rd-badge-num" id="rd-hah-count">${stats.hah}</span></span>
      <button id="rd-sound-btn" title="Toggle click sound">${isMuted ? '🔇' : '🔊'}</button>
    </div>
    <button id="rd-power-btn" title="Toggle Rounding Delights On/Off (Alt+D)">✨</button>
  `;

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
    if (!isEnabled) banner.classList.remove('rd-show');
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
    document.body.append(progressWrap, dock, banner);
    document.getElementById('rd-power-btn').addEventListener('click', toggleEnabled);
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
        document.getElementById(t === 'discharges' ? 'rd-dc-count' : 'rd-hah-count').textContent = stats[t];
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

  window.RoundingDelights = { toggle: toggleEnabled, celebrate: triggerCelebration, refresh: evaluateRoundingProgress };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', mountUI) : mountUI();
})();
