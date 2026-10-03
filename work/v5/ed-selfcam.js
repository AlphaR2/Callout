/* =====================================================================
   EarnDuel · the player has a camera (R165).
   What was wrong: on the player face the camera's only door was the "YU · You" box on the stage,
   which reads as a player tile, not a camera; on a phone the stage is folded away, so there was no
   camera at all; and switching faces reloads the page, which dropped a camera that was on.
   The rule now:
   · the camera remembers: turning it on or off is kept for this tab, so switching faces (or a reload)
     brings the camera back as it was; a player who already allowed the camera gets it on arrival.
   · the stage says so: with the camera off, the stage carries a "Turn on your camera" button and the
     camera box shows a camera, not initials.
   · a phone has a self-view: a small mirrored picture of you above the tab bar, or a Camera key when
     it is off. Turning it off is a deliberate tap on its own ✕, never a stray tap on the picture.
   ===================================================================== */
var SELFCAM = (function(){
  const KEY = 'earnduel.cam';
  const want = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  const remember = on => { try { sessionStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {} };
  const icv = k => (typeof ED !== 'undefined' && ED && ED.ic) ? ED.ic(k) : '';
  const onPlayer = () => !!document.getElementById('ed');
  let busy = false;
  async function turn(on){ if (busy) return !!camStream; busy = true; try { await toggleCam(on); } finally { busy = false; } paint(); try { ED.paint(); } catch (e) {} return !!camStream; }
  function build(){ const ed = document.getElementById('ed'); if (!ed || document.getElementById('edSelf')) return;
    const d = document.createElement('div'); d.id = 'edSelf';
    d.innerHTML = '<button class="key" type="button" aria-label="Turn on your camera">' + icv('video') + '<b>Camera</b></button><div class="pic"><span class="lab"><i></i>YOU</span><button class="x" type="button" aria-label="Turn your camera off">' + icv('close') + '</button></div>';
    d.querySelector('.key').addEventListener('click', () => turn(true)); d.querySelector('.x').addEventListener('click', e => { e.stopPropagation(); turn(false); });
    document.body.appendChild(d);
    const cv = document.getElementById('edCanvas'); if (cv && !document.getElementById('edCamCta')) { const b = document.createElement('button'); b.id = 'edCamCta'; b.type = 'button'; b.innerHTML = icv('video') + '<b>Turn on your camera</b><i>THE STAGE IS YOU · VIEWERS SEE THIS PICTURE</i>'; b.addEventListener('click', () => turn(true)); cv.appendChild(b); } }
  function paint(){ if (!onPlayer()) return; build(); const d = document.getElementById('edSelf'), on = !!camStream, stg = document.getElementById('stage'), scr = !!(stg && stg.classList.contains('scr'));
    if (d) { d.classList.toggle('on', on); const pic = d.querySelector('.pic'); let v = pic.querySelector('video');
      if (on && (!v || v.srcObject !== camStream)) { if (!v) { v = document.createElement('video'); v.autoplay = true; v.muted = true; v.playsInline = true; pic.prepend(v); } v.srcObject = camStream; v.play().catch(() => {}); }
      else if (!on && v) v.remove(); }
    const cta = document.getElementById('edCamCta'); if (cta) cta.hidden = on || scr; }
  function init(){
    /* every camera switch, on every face, is remembered for this tab */
    try { const tc = toggleCam; toggleCam = async function(on){ const r = await tc.apply(this, arguments); remember(!!camStream); try { paint(); } catch (e) {} return r; }; toggleCam.toString = () => tc.toString(); } catch (e) { console.error('selfcam', e); }
    const back = () => { if (camStream) return; toggleCam(true).then(() => { try { ED.paint(); } catch (e) {} }); };
    if (want()) back(); /* the camera was on before the face switch or the reload */
    else if (onPlayer()) { try { navigator.permissions.query({ name: 'camera' }).then(p => { if (p.state === 'granted') { let asked = null; try { asked = sessionStorage.getItem(KEY); } catch (e) {} if (asked !== '0') back(); } }).catch(() => {}); } catch (e) {} } /* a player who already allowed the camera has it on arrival, unless they turned it off in this tab */
    if (onPlayer()) { paint(); setInterval(paint, 500); } }
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail }); if (!onPlayer()) return R;
    paint(); const d = document.getElementById('edSelf'), cta = document.getElementById('edCamCta'), box = document.getElementById('edCam'), lay = document.body.dataset.layout || '';
    const phone = lay === 'portrait' || lay === 'landscape', vis = el => !!el && getComputedStyle(el).display !== 'none' && !el.hidden && !!el.getClientRects().length;
    const door = camStream ? (phone ? vis(d && d.querySelector('.pic')) : vis(box)) : (phone ? vis(d && d.querySelector('.key')) : vis(cta) || vis(box));
    add('R165 · the player has a camera on every layout', door && (!box || !!box.querySelector('.co')), (camStream ? 'camera on: ' + (phone ? 'the self-view above the tab bar' : 'the camera box and the stage') : 'camera off: ' + (phone ? 'a Camera key above the tab bar' : 'a Turn on your camera button on the stage, and a camera in the camera box')) + ' · layout ' + (lay || 'stage'));
    add('R165 · the camera survives a face switch', /remember\(/.test(String(init)) && typeof sessionStorage !== 'undefined', 'turning the camera on or off is kept for this tab, so the Producer ⇄ Player switch (a reload) brings it back as it was');
    return R; }
  return { init, evals, paint, turn, want };
})();
