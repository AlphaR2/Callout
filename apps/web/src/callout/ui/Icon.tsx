'use client';
import type { CSSProperties } from 'react';
import { IC, NAV, SHR, LOGO, led, ledState, ledMMSS } from '../core/icons';

const SVG = { viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

/** Any icon name in the EarnDuel 20 px set (see core/icons.ts `IC`). */
export type IconName = keyof typeof IC | (string & {});
/** One icon from the EarnDuel set. 20 px grid, stroke 1.6, takes the text colour. Prototype: `ic(name, size)`. */
export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return <svg className={'ic' + (className ? ' ' + className : '')} width={size} height={size} {...SVG} dangerouslySetInnerHTML={{ __html: IC[name] || '' }} />;
}
/** A bottom-tab icon: outline and filled versions stacked, the stylesheet shows one. Prototype: `navIc(k)`. */
export function NavIcon({ k, size = 22 }: { k: 'trade' | 'live' | 'you'; size?: number }) {
  return <>{NAV[k].map((d, i) => <svg key={i} className={'ic nv-' + (i ? 'f' : 'o')} width={size} height={size} {...SVG} dangerouslySetInnerHTML={{ __html: d }} />)}</>;
}
/** A share-destination mark (x, tg, wa, link, more). Prototype: `shrIc(k)`. */
export function ShareIcon({ k }: { k: 'x' | 'tg' | 'wa' | 'link' | 'more' }) {
  return <svg className="ic" width={20} height={20} {...SVG} dangerouslySetInnerHTML={{ __html: SHR[k] }} />;
}
/** Raw SVG / HTML string from a core helper, inline. Use only with strings the library builds itself. */
export function Html({ html, className, style, as: Tag = 'span' }: { html: string; className?: string; style?: CSSProperties; as?: 'span' | 'div' | 'i' | 'b' }) {
  return <Tag className={className} style={style} dangerouslySetInnerHTML={{ __html: html }} />;
}
/** The Callout mark. Prototype: `LOGO(size)`. */
export function Logo({ size = 24 }: { size?: number }) {
  return <Html html={LOGO(size)} style={{ display: 'contents' }} />;
}
/** The LED countdown. Every countdown uses it, never a text font. Prototype: `led(str, h, col, off)`. */
export function Led({ value, h, col = '#F3F3EE', off = false }: { value: string; h: number; col?: string; off?: boolean }) {
  return <Html html={led(value, h, col, off)} style={{ display: 'contents' }} />;
}
/** LED clock for a number of milliseconds left: signal while running, volt in the last ten seconds, blinking at zero. */
export function LedClock({ ms, h }: { ms: number; h: number }) {
  const s = ledState(ms);
  return <Led value={ledMMSS(ms)} h={h} col={s.col} off={s.off} />;
}
/** Five-bar voice meter: moves while that player speaks. Prototype: `VM`. */
export function VoiceMeter() {
  return <span className="vm" aria-hidden="true"><i /><i /><i /><i /><i /></span>;
}
