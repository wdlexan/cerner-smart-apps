/* "Send to Dx Plan", shown only when the tool was opened from Dx Plan (?source=dxplan).
   Sends ids and met / not met counts only (../../js/ae-dxplan.js): no chart text, names, numbers or dates. */
(function () {
  'use strict';
  const AE = window.AEDx;
  if (!AE || new URLSearchParams(location.search).get('source') !== 'dxplan') return;
  const picked = new Set();
  let live = false, ready = false, timer = null;

  const style = document.createElement('style');
  style.textContent = `#dxSend { margin-top:8px; } #dxSend > summary { cursor:pointer; font-weight:600; }
    #dxSend .body { max-height:45vh; overflow:auto; border:1px solid var(--line); border-radius:8px; padding:8px 12px; margin-top:6px; }
    #dxSend details > summary { cursor:pointer; font-weight:600; margin:4px 0; }
    #dxSend label { display:block; padding:2px 0 2px 14px; cursor:pointer; }`;
  document.head.appendChild(style);

  const box = document.createElement('div');
  box.id = 'dxSendBar';
  box.innerHTML = `<div class="row" style="margin-top:8px">
      <button type="button" class="btn sm" id="dxSendBtn" disabled>Send to Dx Plan</button>
      <label class="small"><input type="checkbox" id="dxLive"> Live sync</label>
      <span id="dxMsg" class="muted small" role="status"></span></div>
    <details id="dxSend"><summary>Choose what to send</summary><div class="body">
      ${AE.GROUPS.map(g => `<details open><summary>${g[1]}</summary>${AE.ITEMS.filter(i => i[1] === g[0])
    .map(i => `<label><input type="checkbox" data-dx="${i[0]}"> ${i[2]}</label>`).join('')}</details>`).join('')}
      <div class="muted small">Graus criteria status is always included. Ticked orders are added to the Dx Plan checklist of the patient open there, so check it is the same patient.</div>
    </div></details>`;
  document.querySelector('header').appendChild(box);
  const msg = document.getElementById('dxMsg'), btn = document.getElementById('dxSendBtn');

  function send() {
    if (!ready) return;
    const status = criteria().map((c, k) => ({ id: AE.ORDER[k], met: c.met, n: c.items.filter(i => i[1]).length, of: c.items.length }));
    const data = AE.payload(status, AE.ITEMS.map(i => i[0]).filter(id => picked.has(id)));
    let stored = true, posted = false;
    try { localStorage.setItem(AE.KEY, JSON.stringify(data)); } catch (e) { stored = false; }
    try { if (window.opener && !window.opener.closed) { window.opener.postMessage(data, window.location.origin); posted = true; } } catch (e) { /* opener gone */ }
    msg.textContent = stored || posted ? `Sent ${data.picks.length} item(s) and criteria status. Check the Dx Plan window.` : 'Could not send: browser storage is blocked and the Dx Plan window is closed.';
  }
  function later() { if (live) { clearTimeout(timer); timer = setTimeout(send, 400); } }

  btn.addEventListener('click', send);
  box.addEventListener('change', e => {
    const id = e.target.dataset.dx;
    if (id) { if (e.target.checked) picked.add(id); else picked.delete(id); later(); }
    else if (e.target.id === 'dxLive') { live = e.target.checked; if (live) send(); }
  });
  // the criteria bar is redrawn whenever a finding changes, and first when the chart (or manual mode) is ready
  const bar = document.getElementById('critbar');
  function loaded() { ready = true; btn.disabled = false; }
  new MutationObserver(() => { loaded(); later(); }).observe(bar, { childList: true });
  if (bar.firstChild) loaded();   // it was already drawn before this script ran
})();
