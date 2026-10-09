// A venue's events folded into what the show draws: pure functions, no I/O, so each rule is tested on its own.
// Markets are bare symbols (VCP 1.0: `SOL`, `BTC`); a partner that writes `SOL-PERP` or `SOL/USDC` is read as `SOL`.

/** a market as VCP names it: a bare symbol, upper case; null when it is not one */
export function normaliseMarket(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const m = raw
    .trim()
    .toUpperCase()
    .replace(/[-_/](PERP|USDC|USDT|USD)$/, '');
  return /^[A-Z0-9]{1,15}$/.test(m) ? m : null;
}

/** a comma-separated list of markets: normalised, valid ones only, each once */
export function normaliseMarkets(csv: string | undefined): string[] {
  const out: string[] = [];
  for (const part of (csv ?? '').split(',')) {
    const m = normaliseMarket(part);
    if (m && !out.includes(m)) out.push(m);
  }
  return out;
}

/** NectarFi refuses an announcement over 100 characters: one line, no control characters, at most 100 */
export const ANNOUNCE_MAX = 100;
export function announceText(raw: unknown): string {
  return [
    ...String(raw ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  ]
    .slice(0, ANNOUNCE_MAX)
    .join('')
    .trim();
}
