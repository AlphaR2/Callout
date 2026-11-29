'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';
import { closeSheets, UI, WIDE, type SheetId } from '../core/ui';
import { useUI } from '../react/hooks';

/**
 * A bottom sheet (a centred dialog on wide layouts). Open it with `openSheet(id)`; it shows while `UI.sheet === id`.
 * Children are only mounted while the sheet is open. On the phone, drag the handle or the header down to close.
 */
export function Sheet({ id, className = '', children, keepMounted = false }: { id: SheetId; className?: string; children: ReactNode; keepMounted?: boolean }) {
  const ui = useUI();
  const open = ui.sheet === id;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const s = ref.current;
    if (!s || !open) return;
    let y0: number | null = null, dy = 0;
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (WIDE() || !t.closest('.grab,.sh-h') || t.closest('button:not([data-x]),input,textarea')) return;
      y0 = e.clientY; dy = 0; s.style.transition = 'none';
    };
    const move = (e: PointerEvent) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); s.style.transform = `translateY(${dy}px)`; };
    const end = () => { if (y0 == null) return; y0 = null; s.style.transition = ''; s.style.transform = ''; if (dy > 70) closeSheets(); };
    s.addEventListener('pointerdown', down, { passive: true });
    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
    return () => { s.removeEventListener('pointerdown', down); document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); };
  }, [open]);
  return <div ref={ref} className={`sheet ${className}${open ? ' on' : ''}`} id={id}>{open || keepMounted ? children : null}</div>;
}
/** The handle, title, optional subtitle and close button at the top of every sheet. Prototype: `sheetHead(title, sub)`. */
export function SheetHead({ title, sub }: { title: ReactNode; sub?: ReactNode }) {
  return (
    <>
      <div className="grab" />
      <div className="sh-h">
        <h2>{title}{sub ? <small>{sub}</small> : null}</h2>
        <button className="xb" data-x="" aria-label="Close" onClick={closeSheets}><Icon name="x" size={16} /></button>
      </div>
    </>
  );
}
/** The dimmed backdrop behind an open sheet. Tap it to close. */
export function Scrim() {
  const ui = useUI();
  return <div className={'scrim' + (ui.sheet ? ' on' : '')} id="scrim" onClick={closeSheets} />;
}
/** The short message at the bottom of the screen. Show one with `toast(text)`. */
export function Toast() {
  const ui = useUI();
  return <div className={'toast' + (ui.toastOn ? ' on' : '')} id="toast">{ui.toast}</div>;
}
export { UI };
