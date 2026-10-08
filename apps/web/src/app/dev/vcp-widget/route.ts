// A stand-in for a venue's trading page (what NectarFi's /earnduel has to do), for developing EarnDuel's side of the iframe
// without the partner: it speaks VCP 1.0 over the private channel, exactly as docs/venues/vcp-1.0.md §5 asks of a widget.
// Development only: it answers 404 in production. Open /dev/vcp to see it inside the host.
const HTML = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Stand-in venue widget</title>
<style>
  :root{color-scheme:dark}
  *{box-sizing:border-box}
  body{margin:0;background:#0b0c0e;color:#f3f3ee;font:14px/1.45 system-ui,sans-serif;padding:16px}
  h1{font:600 13px ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;color:#4fd6c8;margin:0 0 12px}
  .row{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #2a2d33;padding:6px 0}
  .row b{font:600 13px ui-monospace,monospace}
  .k{color:#a2a6b0}
  .box{border:1px solid #2a2d33;border-radius:10px;padding:12px;margin:12px 0;background:#121316}
  button{font:600 12px ui-monospace,monospace;background:#1a1b1f;color:#f3f3ee;border:1px solid #2a2d33;border-radius:8px;padding:8px 10px;cursor:pointer;margin:2px}
  button[disabled]{opacity:.4;cursor:not-allowed}
  .toast{position:fixed;left:50%;top:14px;transform:translateX(-50%);background:#d7f04a;color:#0b0c0e;border-radius:10px;padding:8px 14px;font-weight:600;display:none}
  .ok{color:#3ddc84}.bad{color:#f0445a}.amber{color:#f0ae3c}
</style></head><body>
<h1>Stand-in venue widget · VCP 1.0</h1>
<div class="box">
  <div class="row"><span class="k">Handshake</span><b id="hs">waiting for vcp.connect…</b></div>
  <div class="row"><span class="k">Launch token</span><b id="tok">—</b></div>
  <div class="row"><span class="k">Contest · seat</span><b id="who">—</b></div>
  <div class="row"><span class="k">EarnDuel's clock</span><b id="clk">—</b></div>
  <div class="row"><span class="k">Trading</span><b id="ts">—</b></div>
  <div class="row"><span class="k">Your account (EarnDuel's view)</span><b id="acc">—</b></div>
  <div class="row"><span class="k">On air</span><b id="foc">—</b></div>
</div>
<div class="box"><div class="k" style="margin-bottom:6px">Standings (EarnDuel's rows, shown as they are)</div><div id="st">—</div></div>
<div class="box">
  <button id="buy" disabled>Place a market order</button>
  <button id="ref">Ask for a new token</button>
  <button id="flt">Report a fault</button>
  <button id="rep">Say: opened elsewhere</button>
</div>
<div class="toast" id="toast"></div>
<script>
(function () {
  var q = new URLSearchParams(location.search);
  /* the only origin that may hand us a port: EarnDuel's (a real widget has this written in, not read from the address) */
  var ALLOWED = q.get('p') || '';
  var port = null, $ = function (id) { return document.getElementById(id); };
  var money = function (n) { return (n < 0 ? '−$' : '+$') + Math.abs(n).toFixed(2); };
  function send(type, payload) { if (port) port.postMessage({ vcp: '1.0', type: type, id: 'w' + Math.random().toString(36).slice(2, 8), ts: Date.now(), payload: payload || {} }); }
  function toast(t) { var el = $('toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(function () { el.style.display = 'none'; }, 3000); }
  window.addEventListener('message', function (e) {
    if (e.origin !== ALLOWED || !e.data || e.data.vcp !== '1.0' || e.data.type !== 'vcp.connect' || !e.ports[0]) return;
    port = e.ports[0];
    $('hs').textContent = 'connected: waiting for vcp.hello'; $('hs').className = 'amber';
    port.onmessage = function (ev) {
      var m = ev.data || {}, p = m.payload || {};
      switch (m.type) {
        case 'vcp.hello':
          /* answer first (within 2.5 s), launch behind it */
          send('vcp.ready', { vcp: '1.0', venueId: 'standin', widgetVersion: '0.0.1', modes: ['player'], capabilities: [] });
          $('hs').textContent = 'ready'; $('hs').className = 'ok';
          $('tok').textContent = p.session && p.session.token ? String(p.session.token).slice(0, 14) + '…' : 'no token';
          $('who').textContent = (p.session ? p.session.contestName + ' · ' + p.session.seat + ' (' + p.session.seatName + ')' : '—');
          break;
        case 'vcp.ping': send('vcp.pong', {}); break;
        case 'contest.config': $('who').title = JSON.stringify(p); break;
        case 'clock.frame': $('clk').textContent = (p.name || '') + ' · ' + Math.floor((p.leftMs || 0) / 1000) + ' s'; break;
        case 'trading.state': $('ts').textContent = p.state + (p.why ? ' · ' + p.why : ''); $('ts').className = p.state === 'open' ? 'ok' : 'amber'; $('buy').disabled = p.state !== 'open'; break;
        case 'account.update': $('acc').textContent = 'realised ' + money(p.pnl || 0) + ' · open ' + money(p.unreal || 0) + ' · rank ' + (p.rank == null ? '—' : '#' + p.rank) + (p.out ? ' · OUT' : ''); break;
        case 'focus': $('foc').textContent = p.onAir ? 'yes' : 'no'; break;
        case 'standings.update': $('st').innerHTML = (p.rows || []).map(function (r) { return '<div class="row"><span>#' + r.rank + ' ' + r.name + '</span><b>' + money(r.pnl) + (r.out ? ' · out' : '') + '</b></div>'; }).join('') || '—'; break;
        case 'announce': toast(p.text || ''); break;
        case 'vcp.error': $('hs').textContent = 'error: ' + (p.message || p.code); $('hs').className = 'bad'; break;
      }
    };
  });
  $('buy').onclick = function () { send('ui.intent', { kind: 'ticket' }); toast('Order sent to the venue (the stand-in only reports the intent).'); };
  $('ref').onclick = function () { send('session.refresh', {}); };
  $('flt').onclick = function () { send('widget.fault', { code: 'dev', message: 'A fault, reported on purpose.' }); };
  $('rep').onclick = function () { send('session.replaced', {}); };
})();
</script></body></html>`;

export function GET() {
  if (process.env.NODE_ENV === 'production') return new Response('Not found', { status: 404 });
  return new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
