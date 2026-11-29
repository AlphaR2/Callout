/**
 * Icons, the Callout mark and the LED countdown digits, as SVG strings.
 * React components wrap these in ui/Icon.tsx, ui/Logo.tsx and ui/Led.tsx; the canvas and stage code uses the strings directly.
 */
import { pad2 } from './format';
/* EarnDuel icon set: 20px grid, stroke 1.6, round caps and joins (Figma "Icons · 20px", App components).
   Exported from Figma; masked inside-strokes rewritten as inset strokes. Icons marked * are not in the file yet:
   drawn to the same spec and listed in the V3 notes so they can be added to the library. */
export const IC: Record<string, string> = {
 // from Figma
 you:'<circle cx="10" cy="7" r="2.4"/><path d="M4 17C4 12.5 16 12.5 16 17"/>',
 tape:'<rect x="3.8" y="4.8" width="12.4" height="10.4" rx="1.2"/><path d="M10 4V16"/>',
 trade:'<path d="M3 14L7 9L11 12L17 5"/>',
 eye:'<path d="M2 10C5 5 15 5 18 10C15 15 5 15 2 10Z"/><circle cx="10" cy="10" r="1.7"/>',
 layers:'<path d="M10 3L17 7L10 11L3 7L10 3Z"/><path d="M3 11L10 15L17 11"/>',
 board:'<path d="M4 17H16M6 14V9M10 14V5M14 14V11"/>',
 live:'<rect x="3.8" y="6.8" width="8.4" height="6.4" rx="0.7"/><path d="M13 9L17 7V13L13 11V9Z"/>',
 mic:'<rect x="8.8" y="3.8" width="2.4" height="6.4" rx="1.2"/><path d="M5 10C5 14.5 15 14.5 15 10M10 14V17"/>',
 screen:'<rect x="3.8" y="4.8" width="12.4" height="8.4" rx="0.7"/><path d="M7 17H13M10 14V17"/>',
 record:'<circle cx="10" cy="10" r="5.7"/><circle cx="10" cy="10" r="2.8" fill="currentColor" stroke="none"/>',
 auto:'<path d="M16 8C14 4 7 4 5 8"/><path d="M4 12C6 16 13 16 15 12"/><path d="M16 4V8H12"/><path d="M4 16V12H8"/>',
 bell:'<path d="M5 14.5V9a5 5 0 0 1 10 0v5.5l1.2 1.5H3.8z"/><path d="M8.3 18a1.9 1.9 0 0 0 3.4 0"/>',
 gear:'<path d="M3 6H17M3 14H17"/><circle cx="7" cy="6" r="1.2"/><circle cx="13" cy="14" r="1.2"/>',
 ticker:'<path d="M3 8H17"/><path d="M3 12H6M8 12H11M13 12H17"/>',
 pause:'<path d="M8 5V15M12 5V15"/>',
 play:'<path d="M7 5L15 10L7 15V5Z" fill="currentColor" stroke="none"/>',
 chev:'<path d="M6 8L10 12L14 8"/>',
 expand:'<path d="M4 8V4H8M12 4H16V8M16 12V16H12M8 16H4V12"/>',swap:'<path d="M6 3.5V16.5M6 16.5L3.5 14M6 16.5L8.5 14M14 16.5V3.5M14 3.5L11.5 6M14 3.5L16.5 6"/>',
 x:'<path d="M6 6L14 14M14 6L6 14"/>',
 arrowRight:'<path d="M4 10H16M12 14L16 10L12 6"/>',
 arrowUp:'<path d="M10 16V4M14 8L10 4L6 8"/>',
 arrowDown:'<path d="M10 4V16M14 12L10 16L6 12"/>',
 calls:'<path d="M4 9V11M7 7V13M10 4V16M13 7V13M16 9V11"/>',
 trophy:'<path d="M6 3H14V8C14 11 6 11 6 8V3Z"/><path d="M10 11V15M7 17H13"/><path d="M6 5H3C3 8 5 9 6 9M14 5H17C17 8 15 9 14 9"/>',
 // * drawn to the same spec
 agent:'<path d="M10 3L11.6 8.4L17 10L11.6 11.6L10 17L8.4 11.6L3 10L8.4 8.4Z"/>',
 replay:'<path d="M4.5 10A5.5 5.5 0 1 0 6.2 6"/><path d="M4 3.5V7H7.5"/>',
 next:'<path d="M5 5L12 10L5 15V5Z" fill="currentColor" stroke="none"/><path d="M15 5V15"/>',
 studio:'<rect x="3.5" y="8" width="13" height="8.5" rx="1.5"/><path d="M3.5 8L4.6 4.6L16 5.8L16.5 8"/><path d="M7.2 4.9L8.4 8M11 5.3L12.2 8"/>',
 text:'<path d="M4 5h12M10 5v11M7.5 16h5"/>',
 dive:'<path d="M3 5h14"/><path d="M5.5 9h9"/><path d="M8 13h4"/><path d="M10 16.2v.6"/>',
 thesis:'<circle cx="5" cy="5" r="2"/><circle cx="15" cy="5" r="2"/><circle cx="10" cy="15.3" r="2.3"/><path d="M6.2 6.7l2.7 6.5M13.8 6.7l-2.7 6.5"/>',
 info:'<circle cx="10" cy="10" r="6.5"/><path d="M10 9.2V13.4"/><circle cx="10" cy="6.6" r="0.6" fill="currentColor"/>',
 back:'<path d="M12 5L7 10L12 15"/>',
 search:'<circle cx="9" cy="9" r="4.6"/><path d="M12.5 12.5L16 16"/>',
 send:'<path d="M10 16V4M14 8L10 4L6 8"/>',
 share:'<path d="M10 12V3.5M7 6.5L10 3.5L13 6.5"/><path d="M5 10V15.5C5 16 5.4 16.5 6 16.5H14C14.6 16.5 15 16 15 15.5V10"/>',
 check:'<path d="M5 10.5L8.5 14L15 6.5"/>',
 at:'<circle cx="10" cy="10" r="3"/><path d="M13 7V11C13 13 16 13 16 11V10A6 6 0 1 0 13.5 14.8"/>',
 star:'<path d="M10 3.5L12 7.8L16.5 8.3L13.1 11.3L14.1 15.8L10 13.5L5.9 15.8L6.9 11.3L3.5 8.3L8 7.8Z"/>',
 plus:'<path d="M10 4V16M4 10H16"/>',
 predict:'<rect x="3" y="5" width="6" height="10" rx="1.5"/><rect x="11" y="5" width="6" height="10" rx="1.5"/><path d="M4.6 10L5.6 11L7.4 8.8"/><path d="M12.8 8.6L15.2 11.4M15.2 8.6L12.8 11.4"/>',
 cCrypto:'<circle cx="10" cy="10" r="7"/><path d="M8 6.5V13.5M8 6.5H11a1.6 1.6 0 0 1 0 3.3H8M8 9.8H11.6a1.85 1.85 0 0 1 0 3.7H8"/>',
 cRwa:'<path d="M3.5 9L10 3.5L16.5 9"/><path d="M5.5 8V16.5H14.5V8"/><path d="M8.5 16.5V12H11.5V16.5"/>',
 cEq:'<path d="M4 16V11M8 16V7M12 16V9.5M16 16V4"/>',
 cFx:'<path d="M4 7H15.5L12.5 4"/><path d="M16 13H4.5L7.5 16"/>',
 cCmd:'<path d="M3 16L4.6 11.5H9.4L11 16Z"/><path d="M9 16L10.6 11.5H15.4L17 16Z"/><path d="M6 11.5L7.6 7H12.4L14 11.5"/>',
 chat:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H13.5A2.5 2.5 0 0 1 16 5.5V10.5A2.5 2.5 0 0 1 13.5 13H9L5.5 16V13H6.5A2.5 2.5 0 0 1 4 10.5Z"/>',
 tpl:'<rect x="5" y="2.5" width="10" height="15" rx="2"/><path d="M5 8.5H15"/><path d="M8 12.5H12"/>',
 rotate:'<rect x="6.8" y="3.8" width="6.4" height="12.4" rx="1.2"/><path d="M3 8V12M17 8V12"/>',
 verified:'<path d="M10 2.5L12 4.2L14.6 4.1L15.3 6.6L17.5 8L16.4 10.4L17.5 12.8L15.3 14.2L14.6 16.7L12 16.6L10 18.3L8 16.6L5.4 16.7L4.7 14.2L2.5 12.8L3.6 10.4L2.5 8L4.7 6.6L5.4 4.1L8 4.2Z" fill="currentColor" stroke="none"/><path d="M7 10.5L9.2 12.6L13.2 8.4" stroke="var(--ink-950)" stroke-width="1.8"/>',
};
/* nav set: drawn for the tab bar, an outline for rest and a filled cut for the tab you are on */
export const NAV: Record<string, [string, string]> = {
 trade:['<path d="M6 3V5.5M6 13.5V17M14 3V6M14 12.5V15.5"/><rect x="3.8" y="5.5" width="4.4" height="8" rx="1.3"/><rect x="11.8" y="6" width="4.4" height="6.5" rx="1.3"/>',
        '<path d="M6 3V5.5M6 13.5V17M14 3V6M14 12.5V15.5"/><rect x="3.8" y="5.5" width="4.4" height="8" rx="1.3" fill="currentColor"/><rect x="11.8" y="6" width="4.4" height="6.5" rx="1.3" fill="currentColor"/>'],
 live:['<circle cx="10" cy="10" r="2.1"/><path d="M6.5 13.5A5 5 0 0 1 6.5 6.5M13.5 6.5A5 5 0 0 1 13.5 13.5M3.9 16.1A8.6 8.6 0 0 1 3.9 3.9M16.1 3.9A8.6 8.6 0 0 1 16.1 16.1"/>',
       '<circle cx="10" cy="10" r="2.6" fill="currentColor" stroke="none"/><path d="M6.5 13.5A5 5 0 0 1 6.5 6.5M13.5 6.5A5 5 0 0 1 13.5 13.5M3.9 16.1A8.6 8.6 0 0 1 3.9 3.9M16.1 3.9A8.6 8.6 0 0 1 16.1 16.1"/>'],
 you:['<circle cx="10" cy="6.8" r="3"/><path d="M4.4 16.6C5 13.6 7.3 12 10 12C12.7 12 15 13.6 15.6 16.6"/>',
      '<circle cx="10" cy="6.8" r="3" fill="currentColor"/><path d="M4.4 16.6C5 13.6 7.3 12 10 12C12.7 12 15 13.6 15.6 16.6Z" fill="currentColor"/>']};
export const navIc = (k: string, s = 22): string =>NAV[k].map((d,i)=>`<svg class="ic nv-${i?'f':'o'}" width="${s}" height="${s}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`).join('');
/* share destinations: generic marks, not brand logos */
export const SHR: Record<string, string> = {x:'<path d="M4.5 4.5L15.5 15.5M15.5 4.5L4.5 15.5"/>',tg:'<path d="M16.5 4L3.5 9.2L8.2 10.8L10 15.8L12.4 12.6L15.5 15L16.5 4Z"/><path d="M8.2 10.8L16.5 4"/>',wa:'<path d="M4.2 16L5 12.9A6.3 6.3 0 1 1 7.3 15.2L4.2 16Z"/>',link:'<path d="M8.5 11.5L11.5 8.5"/><path d="M9.5 5.5L10.9 4.1A3 3 0 0 1 15.9 9.1L14.5 10.5"/><path d="M10.5 14.5L9.1 15.9A3 3 0 0 1 4.1 10.9L5.5 9.5"/>',more:'<circle cx="5" cy="10" r=".9" fill="currentColor"/><circle cx="10" cy="10" r=".9" fill="currentColor"/><circle cx="15" cy="10" r=".9" fill="currentColor"/>'};
export const shrIc = (k: string): string =>`<svg class="ic" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SHR[k]}</svg>`;
export const ic = (n: string, s = 20): string =>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]||''}</svg>`;

/* Countdown LED (Figma LED digit 21:2444, colon 21:2445, timer 21:2448). Every countdown uses it, never a text font.
   Lit = state colour; unlit segments stay visible as ink/700 at 28%. One digit 26.8 x 38, advance 31.8, colon 8 wide with 5 either side. */
export const LED_H='M0 2L2.2 0L14.2 0L16 2L13.8 4L1.8 4Z',LED_V='M3.3 0L5.1 2L4 13L1.8 15L0 13L1.1 2Z';
export const LED_SEG: Record<string, [number, number, string]> = {a:[6.6,0,LED_H],b:[20.2,3,LED_V],c:[18.5,20,LED_V],d:[3.2,34,LED_H],e:[0.5,20,LED_V],f:[2.2,3,LED_V],g:[4.9,17,LED_H]};
export const LED_DIG: Record<string, string> = {'0':'abcdef','1':'bc','2':'abdeg','3':'abcdg','4':'bcfg','5':'acdfg','6':'acdefg','7':'abc','8':'abcdefg','9':'abcdfg'};
export function led(str: string, h: number, col: string, off?: boolean): string {let x=0,g='';for(const ch of str){if(ch===':'){g+=`<rect x="${x+3.3}" y="11" width="4" height="4" fill="${off?'#2A2D33':col}" fill-opacity="${off?.28:1}"/><rect x="${x+2.7}" y="24" width="4" height="4" fill="${off?'#2A2D33':col}" fill-opacity="${off?.28:1}"/>`;x+=13;continue}
    const on=off?'':(LED_DIG[ch]||'');for(const s of 'abcdefg'){const[sx,sy,d]=LED_SEG[s],l=on.includes(s);g+=`<path transform="translate(${x+sx} ${sy})" d="${d}" fill="${l?col:'#2A2D33'}" fill-opacity="${l?1:.28}"/>`}x+=31.8}
  const w=x-5;return `<svg class="led" role="img" aria-label="${str}" width="${(w*h/38).toFixed(1)}" height="${h}" viewBox="0 0 ${w.toFixed(1)} 38" style="filter:drop-shadow(0 0 ${(h/9).toFixed(1)}px ${col}66)">${g}</svg>`}
/* state colour for a running clock: signal running, amber in the final minute, volt at the bell (blinks twice a second) */
export function ledState(ms: number): { col: string; off: boolean } {if(ms<=0)return{col:'#D7F04A',off:Math.floor(Date.now()/250)%2===1};return{col:ms<=10000?'#D7F04A':'#F3F3EE',off:false}}
export const ledMMSS = (ms: number): string =>{const s=Math.max(0,Math.ceil(ms/1000));const m=Math.floor(s/60);return (m>99?'99':pad2(m))+':'+pad2(m>99?59:s%60)};
/* voice meter: five bars, volt and moving while that player speaks, flat grey when quiet */
export const VM ='<span class="vm" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';

/* The Callout mark: 01 Horn C on the Mono ink badge (Figma, page "Callout Identity").
   Lime disc, ink C, ink keyline. The horn is drawn in the same lime and runs past the edge of the C into the band,
   so band and horn are one shape: no seam and no gap at any size. The keyline goes on last and trims it. */
export const LOGO = (s = 24): string =>`<svg class="clg" width="${s}" height="${s}" viewBox="0 0 240 240" fill="none" role="img" aria-label="Callout"><circle cx="120" cy="120" r="114" fill="#D7F04A"/><circle cx="120" cy="120" r="89.6" fill="#0B0C0E"/><path d="M100 120C100 111 106 106 114 106C134 106 150 104 164 92C178 79.5 188 64 197.3 50.4A104 104 0 0 1 197.3 189.6C188 176 178 160.5 164 148C150 136 134 134 114 134C106 134 100 129 100 120Z" fill="#D7F04A"/><path d="M240 120C240 186.274 186.274 240 120 240C53.7258 240 0 186.274 0 120C0 53.7258 53.7258 0 120 0C186.274 0 240 53.7258 240 120ZM8 120C8 181.856 58.1441 232 120 232C181.856 232 232 181.856 232 120C232 58.1441 181.856 8 120 8C58.1441 8 8 58.1441 8 120Z" fill="#0B0C0E" fill-rule="evenodd"/></svg>`;
export const BRAND ='Callout';
