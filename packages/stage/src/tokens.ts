// The kit's tokens for the canvas. A canvas cannot read CSS variables when it renders headless (Egress, the golden-frame
// tests), so the values are mirrored here from packages/ui/tokens.css; test/tokens.test.ts fails if the two drift.
export const C = {
  volt: '#D7F04A',
  signal: '#F3F3EE',
  ink950: '#0B0C0E',
  ink900: '#16181D',
  ink800: '#20232A',
  ink700: '#2F333B',
  ink500: '#6E737E',
  ink300: '#A2A6B0',
  paper: '#F3F3EE',
  long: '#3DDC84',
  short: '#F0445A',
  /* retired to the kit's off-white, as the founder's library does (27 Nov 2026) */
  amber: '#F3F3EE',
  violet: '#8E7CF8',
  phoenix: '#FF8A4C',
} as const;
/** the CSS variable each colour mirrors */
export const C_VARS: Record<keyof typeof C, string> = {
  volt: '--ed-brand-volt',
  signal: '--ed-brand-signal',
  ink950: '--ed-ink-950',
  ink900: '--ed-ink-900',
  ink800: '--ed-ink-800',
  ink700: '--ed-ink-700',
  ink500: '--ed-ink-500',
  ink300: '--ed-ink-300',
  paper: '--ed-paper',
  long: '--ed-market-long',
  short: '--ed-market-short',
  amber: '--ed-event-amber',
  violet: '--ed-event-violet',
  phoenix: '--ed-venue-phoenix',
};

export const F = { display: 'Unbounded', body: 'Geist', mono: 'Geist Mono' } as const;

/** EarnDuel · Motion (ms) and its easings */
export const M = {
  xs: 90,
  s: 160,
  m: 240,
  enter: 420,
  exit: 240,
  punch: 180,
  reorder: 640,
  stagger: 90,
  sting: 900,
} as const;

/** a colour with an alpha, from a token */
export const alpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
