'use client';
import { useEffect, useRef } from 'react';
import { Icon } from '../ui/Icon';
import { UI, WIDE, openSheet, zuby } from '../core/ui';
import { SEAMS } from '../seams';
import { useBus, useUI } from '../react/hooks';
import { ST } from '../core/state';

/* Daniel (27 Nov 2026, docs/CALLOUT.md): the launcher floats. Drag it anywhere in the app and it stays there; on Live
   it starts at the lower left of the chat, so you can ask Zuby about the show's coin from the chat. Where you leave it
   is kept on this device only, one spot for Live and one for the other screens, phone and wide apart. */
type Spot = { x: number; y: number };
const SPOT_KEY = 'v2_zfab';
const spotKey = () => (WIDE() ? 'w' : 'p') + ':' + (UI.view === 'live' ? 'live' : 'app');
function spots(): Record<string, Spot> { try { return JSON.parse(localStorage.getItem(SPOT_KEY) || '{}') || {}; } catch (e) { return {}; } }
function saveSpot(s: Spot): void { try { localStorage.setItem(SPOT_KEY, JSON.stringify({ ...spots(), [spotKey()]: s })); } catch (e) { /* private mode: it stays put until the page reloads */ } }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Live: the chat's comment box in the right dock, else the chat row under the show in view. */
function chatAnchor(a: HTMLElement): DOMRect | null {
  const d = a.querySelector('#chatDock.on .chbox')?.getBoundingClientRect();
  if (d && d.width) return d;
  const A = a.getBoundingClientRect();
  for (const el of Array.from(a.querySelectorAll('.wpage .wctl .wchat'))) {
    const r = el.getBoundingClientRect();
    if (r.width && r.top >= A.top && r.bottom <= A.bottom) return r;
  }
  return null;
}

/**
 * The floating Zuby launcher and the scrim behind the Zuby panel. Tap to open or close Zuby from any screen.
 * Shows the unread count. On the phone it sits just above whatever is at the bottom of the screen and stays visible while you scroll.
 * Drag it to move it; on wide layouts the panel opens beside it.
 * The stylesheet hides it on Trade, where Zuby stays passive. Esc closes the panel.
 * Prototype: `paintFab`, `placeFab`, `#zFab`, `#zScrim` in ui1.js. Events: ui, unread, view, mode.
 */
export function ZubyFab() {
  const ui = useUI();
  useBus('unread');
  const ref = useRef<HTMLButtonElement>(null);
  const drag = useRef({ on: false, moved: false, dx: 0, dy: 0, x0: 0, y0: 0 });
  useEffect(() => {
    /* the panel on wide layouts opens beside the launcher, inside the app */
    const panel = (a: HTMLElement, f: HTMLElement) => {
      const g = a.querySelector('#vAgent') as HTMLElement | null;
      if (!g) return;
      const A = a.getBoundingClientRect(), F = f.getBoundingClientRect(), w = g.offsetWidth || 420, h = g.offsetHeight || 640;
      /* the phone's panel is a bottom sheet; with the launcher hidden (Trade) the panel keeps its own place */
      if (!WIDE() || !F.width) { g.style.left = g.style.right = g.style.bottom = ''; return; }
      const left = F.left + F.width / 2 < A.left + A.width / 2 ? F.left - A.left : F.right - A.left - w;
      g.style.left = Math.round(clamp(left, 12, A.width - w - 12)) + 'px';
      g.style.right = 'auto';
      g.style.bottom = Math.round(clamp(A.bottom - F.top + 12, 12, A.height - h - 12)) + 'px';
    };
    const put = (a: HTMLElement, f: HTMLElement, x: number, y: number) => {
      const A = a.getBoundingClientRect();
      f.style.left = Math.round(clamp(x, 6, A.width - f.offsetWidth - 6)) + 'px';
      f.style.top = Math.round(clamp(y, 6, A.height - f.offsetHeight - 6)) + 'px';
      f.style.right = f.style.bottom = 'auto';
    };
    const place = () => {
      const f = ref.current, a = f?.closest('.app') as HTMLElement | null;
      if (!f || !a || drag.current.on) return;
      const A = a.getBoundingClientRect(), s = spots()[spotKey()];
      if (s) { put(a, f, s.x * A.width, s.y * A.height); panel(a, f); return; }
      /* a phone on Live: just above the seat strip, at the right edge, so it is never over a seat or the chat row */
      if (UI.view === 'live' && !WIDE()) {
        const cell = a.querySelector('.wpage .wcell')?.getBoundingClientRect();
        if (cell && cell.width && cell.top > A.top) { put(a, f, A.width - f.offsetWidth - 8, cell.top - A.top - f.offsetHeight - 8); panel(a, f); return; }
      }
      if (UI.view === 'live') {
        const c = chatAnchor(a);
        if (c) { put(a, f, c.left - A.left, c.top - A.top - f.offsetHeight - 10); panel(a, f); return; }
      }
      f.style.left = f.style.top = f.style.right = '';
      if (WIDE()) { f.style.bottom = ''; panel(a, f); return; }
      const tabs = a.querySelector('#tabs')?.getBoundingClientRect().height || 0;
      /* a phone (29 Nov 2026): docked at the right edge just above the tab bar, on every screen, so it is never over a
         button (TRADE and ALERT, the seat strip, a row's action) */
      /* Trade's TRADE and ALERT bar (`.t-bar`) sits right above the tab bar: dock above that instead */
      const bar = UI.view === 'trade' ? a.querySelector('#vTrade .t-bar')?.getBoundingClientRect().height || 0 : 0;
      f.style.bottom = Math.round(tabs + bar + 8) + 'px';
      panel(a, f);
    };
    const raf = requestAnimationFrame(place);
    const ts = [60, 400, 900].map((t) => setTimeout(place, t));
    const iv = setInterval(() => { place(); unstick(); }, 1500);
    window.addEventListener('resize', place);
    /* it always stays visible and tappable (29 Nov 2026: fading it while the page scrolled left it faded and dead, because
       the market ticker and the seat strip scroll on their own); it only steps aside while a text field has the keyboard */
    const typing = (on: boolean) => (e: Event) => { const t = e.target as HTMLElement | null; const f = ref.current; if (WIDE() || !f || !t || !/^(INPUT|TEXTAREA)$/.test(t.tagName)) return; f.classList.toggle('typing', on); };
    /* never left hidden: when no field has focus any more, it is back */
    const unstick = () => { const f = ref.current; const a = document.activeElement; if (f && !(a && /^(INPUT|TEXTAREA)$/.test(a.tagName))) f.classList.remove('typing'); };
    const fin = typing(true), fout = typing(false);
    document.addEventListener('focusin', fin);
    document.addEventListener('focusout', fout);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && UI.zopen) zuby(false); };
    document.addEventListener('keydown', key);
    /* dragging: past a few pixels the press is a move, not a tap */
    const f0 = ref.current;
    const down = (e: PointerEvent) => {
      const f = ref.current;
      if (!f || e.button !== 0) return;
      const F = f.getBoundingClientRect();
      drag.current = { on: true, moved: false, dx: e.clientX - F.left, dy: e.clientY - F.top, x0: e.clientX, y0: e.clientY };
      f.setPointerCapture?.(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const d = drag.current, f = ref.current, a = f?.closest('.app') as HTMLElement | null;
      if (!d.on || !f || !a) return;
      if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6) return;
      d.moved = true;
      f.classList.add('drag');
      const A = a.getBoundingClientRect();
      put(a, f, e.clientX - A.left - d.dx, e.clientY - A.top - d.dy);
      panel(a, f);
    };
    const up = () => {
      const d = drag.current, f = ref.current, a = f?.closest('.app') as HTMLElement | null;
      if (!d.on) return;
      d.on = false;
      if (!f || !a || !d.moved) return;
      f.classList.remove('drag');
      const A = a.getBoundingClientRect(), F = f.getBoundingClientRect();
      saveSpot({ x: (F.left - A.left) / A.width, y: (F.top - A.top) / A.height });
    };
    f0?.addEventListener('pointerdown', down);
    f0?.addEventListener('pointermove', move);
    f0?.addEventListener('pointerup', up);
    f0?.addEventListener('pointercancel', up);
    return () => {
      cancelAnimationFrame(raf); ts.forEach(clearTimeout); clearInterval(iv); window.removeEventListener('resize', place); document.removeEventListener('keydown', key); document.removeEventListener('focusin', fin); document.removeEventListener('focusout', fout);
      f0?.removeEventListener('pointerdown', down); f0?.removeEventListener('pointermove', move); f0?.removeEventListener('pointerup', up); f0?.removeEventListener('pointercancel', up);
    };
  }, [ui.view, ui.mode]);
  /* a drag ends without opening Zuby */
  /* on Trade (main app) the button opens the chart market's page, with Ask Zuby in it; elsewhere it opens Zuby */
  const tap = () => {
    if (drag.current.moved) { drag.current.moved = false; return; }
    if (UI.view === 'trade' && SEAMS.desk && !UI.zopen) { openSheet('shDesk'); return; }
    zuby();
  };
  return (
    <>
      <div className="zscrim" id="zScrim" onClick={() => zuby(false)} />
      <button ref={ref} className="zfab" id="zFab" aria-label={ui.zopen ? 'Close Zuby' : 'Ask Zuby'} title="Ask Zuby. Drag to move." onClick={tap}>
        {ui.zopen ? <Icon name="x" size={22} /> : <><Icon name="agent" size={24} />{ST.unread ? <i className="zdot">{ST.unread > 9 ? '9+' : ST.unread}</i> : null}</>}
      </button>
    </>
  );
}
