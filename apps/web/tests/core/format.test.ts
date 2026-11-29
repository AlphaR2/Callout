import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  C, agoTxt, clamp, countdown, dec, esc, fmt, gauss, mmss, money, niceStep, pad2, qtyFmt, rgba, sgnPct, sgnUsd, short,
} from '@/callout/core/format';
import { store } from '@/callout/core/storage';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('core/format', () => {
  it('clamp keeps a value inside its bounds', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(42, 0, 10)).toBe(10);
    expect(clamp(0, 0, 10)).toBe(0);
    expect(clamp(10, 0, 10)).toBe(10);
  });

  it('esc escapes & < > " and turns anything into a string', () => {
    expect(esc('<a href="x">Tom & Jerry</a>')).toBe('&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&lt;/a&gt;');
    expect(esc("it's fine")).toBe("it's fine");
    expect(esc(42)).toBe('42');
    expect(esc(null)).toBe('null');
  });

  it('gauss follows the Box-Muller formula and never uses a zero from Math.random', () => {
    const r = vi.spyOn(Math, 'random');
    r.mockReturnValueOnce(0).mockReturnValueOnce(.5).mockReturnValueOnce(0).mockReturnValueOnce(.5);
    // u = .5, v = .5 → sqrt(-2 ln .5) · cos(π) = −1.17741…
    expect(gauss()).toBeCloseTo(-1.1774100225154747, 12);
    expect(r).toHaveBeenCalledTimes(4);
  });

  it('gauss is centred on 0 with a spread of about 1', () => {
    const N = 20000;
    let sum = 0, sq = 0;
    for (let i = 0; i < N; i++) { const x = gauss(); expect(Number.isFinite(x)).toBe(true); sum += x; sq += x * x; }
    const mean = sum / N, sd = Math.sqrt(sq / N - mean * mean);
    expect(Math.abs(mean)).toBeLessThan(.05);
    expect(sd).toBeGreaterThan(.95);
    expect(sd).toBeLessThan(1.05);
  });

  it('pad2 gives two digits', () => {
    expect(pad2(0)).toBe('00');
    expect(pad2(7)).toBe('07');
    expect(pad2(12)).toBe('12');
    expect(pad2(123)).toBe('123');
    expect(pad2('5')).toBe('05');
  });

  it('dec picks the number of decimals from the size of the price', () => {
    expect(dec(98420)).toBe(2);
    expect(dec(10)).toBe(2);
    expect(dec(9.99)).toBe(3);
    expect(dec(1)).toBe(3);
    expect(dec(.2143)).toBe(4);
    expect(dec(.01)).toBe(4);
    expect(dec(.005)).toBe(6);
    expect(dec(.0001)).toBe(6);
    expect(dec(.0000182)).toBe(8);
    expect(dec(0)).toBe(8);
    expect(dec(-5)).toBe(8);
  });

  it('fmt writes a price in full', () => {
    expect(fmt(98420.5)).toBe('98,420.50');
    expect(fmt(1234567.891)).toBe('1,234,567.89');
    expect(fmt(3420)).toBe('3,420.00');
    expect(fmt(184.2)).toBe('184.20');
    expect(fmt(5.42)).toBe('5.420');
    expect(fmt(.2143)).toBe('0.2143');
    expect(fmt(.005)).toBe('0.005000');
    expect(fmt(.0000182)).toBe('0.00001820');
    expect(fmt(0)).toBe('0.00000000');
  });

  it('short drops the cents from $1,000 up', () => {
    expect(short(98420.5)).toBe('98,421');
    expect(short(1000)).toBe('1,000');
    expect(short(999.994)).toBe('999.99');
    expect(short(184.2)).toBe('184.20');
    expect(short(5.42)).toBe('5.420');
    expect(short(.0000182)).toBe('0.00001820');
  });

  it('money shows dollars and cents without a sign', () => {
    expect(money(0)).toBe('$0.00');
    expect(money(12.5)).toBe('$12.50');
    expect(money(-12.5)).toBe('$12.50');
    expect(money(1234567.891)).toBe('$1,234,567.89');
    expect(money(.004)).toBe('$0.00');
  });

  it('sgnUsd puts + or the real minus sign in front', () => {
    expect(sgnUsd(12.5)).toBe('+$12.50');
    expect(sgnUsd(0)).toBe('+$0.00');
    expect(sgnUsd(-12.5)).toBe('−$12.50');
    expect(sgnUsd(-1234.5)).toBe('−$1,234.50');
    expect(sgnUsd(-1).charCodeAt(0)).toBe(0x2212);
  });

  it('sgnPct signs a percentage, 2 decimals unless told otherwise', () => {
    expect(sgnPct(1.5)).toBe('+1.50%');
    expect(sgnPct(0)).toBe('+0.00%');
    expect(sgnPct(-.256)).toBe('−0.26%');
    expect(sgnPct(-12.345, 1)).toBe('−12.3%');
    expect(sgnPct(3.14159, 0)).toBe('+3%');
    expect(sgnPct(-2).charCodeAt(0)).toBe(0x2212);
  });

  it('mmss turns seconds into m:ss', () => {
    expect(mmss(0)).toBe('0:00');
    expect(mmss(9)).toBe('0:09');
    expect(mmss(59.9)).toBe('0:59');
    expect(mmss(60)).toBe('1:00');
    expect(mmss(75.9)).toBe('1:15');
    expect(mmss(600)).toBe('10:00');
    expect(mmss(3725)).toBe('62:05');
  });

  it('agoTxt changes unit at 1 minute, 1 hour and 1 day', () => {
    const M = 6e4;
    expect(agoTxt(0)).toBe('just now');
    expect(agoTxt(29_999)).toBe('just now');
    expect(agoTxt(30_000)).toBe('1m ago');
    expect(agoTxt(5 * M)).toBe('5m ago');
    expect(agoTxt(59.4 * M)).toBe('59m ago');
    expect(agoTxt(59.5 * M)).toBe('1h ago');
    expect(agoTxt(60 * M)).toBe('1h ago');
    expect(agoTxt(119 * M)).toBe('1h ago');
    expect(agoTxt(120 * M)).toBe('2h ago');
    expect(agoTxt(1439 * M)).toBe('23h ago');
    expect(agoTxt(1440 * M)).toBe('1d ago');
    expect(agoTxt(3 * 1440 * M + 5 * M)).toBe('3d ago');
  });

  it('qtyFmt shows 4 significant digits, or whole units from 1,000', () => {
    expect(qtyFmt(.5, 'BTC')).toBe('0.5000 BTC');
    expect(qtyFmt(12.3456, 'SOL')).toBe('12.35 SOL');
    expect(qtyFmt(999.94, 'TON')).toBe('999.9 TON');
    expect(qtyFmt(1000, 'DOGE')).toBe('1,000 DOGE');
    expect(qtyFmt(5494505.49, 'PEPE')).toBe('5,494,505 PEPE');
  });

  it('niceStep rounds to 1, 2, 5 or 10 times a power of ten', () => {
    expect(niceStep(1)).toBe(1);
    expect(niceStep(1.4)).toBe(1);
    expect(niceStep(1.5)).toBe(2);
    expect(niceStep(2.9)).toBe(2);
    expect(niceStep(4)).toBe(5);
    expect(niceStep(6.9)).toBe(5);
    expect(niceStep(8)).toBe(10);
    expect(niceStep(250)).toBe(200);
    expect(niceStep(80)).toBe(100);
    expect(niceStep(.12)).toBeCloseTo(.1, 12);
    expect(niceStep(.0000004)).toBeCloseTo(.0000005, 15);
  });

  it('C holds the canvas palette', () => {
    expect(C.up).toBe('#3DDC84');
    expect(C.dn).toBe('#F0445A');
    expect(C.ai).toBe('#8E7CF8');
    expect(C.ink).toBe('#0B0C0E');
    expect(C.bone).toBe('#F3F3EE');
    expect(C.signal).toBe('#F3F3EE');
    expect(C.volt).toBe('#D7F04A');
    expect(Object.keys(C)).toEqual(['ink', 'ink2', 'ink3', 'line', 'bone', 'mut', 'dim', 'up', 'dn', 'ai', 'live', 'signal', 'amber', 'volt']);
  });

  it('rgba turns a hex colour into rgba()', () => {
    expect(rgba('#3DDC84', .18)).toBe('rgba(61,220,132,0.18)');
    expect(rgba('#000000', 0)).toBe('rgba(0,0,0,0)');
    expect(rgba('#FFFFFF', 1)).toBe('rgba(255,255,255,1)');
    expect(rgba(C.ai, .25)).toBe('rgba(142,124,248,0.25)');
  });

  it('countdown shows m:ss under an hour and hours with minutes above', () => {
    expect(countdown(0)).toBe('0:00');
    expect(countdown(-5000)).toBe('0:00');
    expect(countdown(1)).toBe('0:01');
    expect(countdown(59_001)).toBe('1:00');
    expect(countdown(245_000)).toBe('4:05');
    expect(countdown(3_599_000)).toBe('59:59');
    expect(countdown(3_600_000)).toBe('1h 00m');
    expect(countdown(3_725_000)).toBe('1h 02m');
    expect(countdown(26 * 3_600_000 + 59 * 60_000)).toBe('26h 59m');
  });
});

describe('core/storage', () => {
  it('returns the fallback when nothing is saved', () => {
    localStorage.clear();
    expect(store.get('nothing', 7)).toBe(7);
    expect(store.get('nothing')).toBeUndefined();
    expect(store.get('nothing', null)).toBeNull();
  });

  it('saves JSON under the v2_ prefix and reads it back', () => {
    store.set('follows', ['chart_witch', 'bob']);
    expect(localStorage.getItem('v2_follows')).toBe('["chart_witch","bob"]');
    expect(store.get<string[]>('follows', [])).toEqual(['chart_witch', 'bob']);
    store.set('seen', true);
    expect(store.get('seen', false)).toBe(true);
    store.set('set', { kronos: false, n: 3 });
    expect(store.get('set', {})).toEqual({ kronos: false, n: 3 });
  });

  it('keeps saved falsy values instead of the fallback', () => {
    store.set('zero', 0);
    store.set('off', false);
    expect(store.get('zero', 9)).toBe(0);
    expect(store.get('off', true)).toBe(false);
  });

  it('returns the fallback when the saved text is not JSON', () => {
    localStorage.setItem('v2_broken', '{nope');
    expect(store.get('broken', 'dflt')).toBe('dflt');
  });

  it('does not throw when storage refuses to write or read', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => store.set('k', 1)).not.toThrow();
    expect(store.get('k', 'd')).toBe('d');
  });

  it('does not throw when there is no localStorage at all (server)', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => store.set('k', 1)).not.toThrow();
    expect(store.get('k', 'd')).toBe('d');
  });
});
