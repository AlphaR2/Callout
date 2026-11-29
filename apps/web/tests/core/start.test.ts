import { describe, expect, it } from 'vitest';
import { startCallout, isStarted, stopCallout } from '@/callout/core/start';
import { IC, NAV, SHR, LOGO, led, ledMMSS, ledState } from '@/callout/core/icons';
import { asset, setAssetBase, CALL_AUDIO, GREET, MEDIA } from '@/callout/core/assets';
import { ST } from '@/callout/core/state';
import { CALLS } from '@/callout/core/calls';
import { PAIRS } from '@/callout/core/market';
import { WATCH } from '@/callout/core/show';
import { WAL } from '@/callout/core/coins';
import { THREAD } from '@/callout/core/thread';

describe('core/start', () => {
  it('importing the library starts nothing', () => {
    expect(isStarted()).toBe(false);
    expect(CALLS.length).toBe(0);
    expect(ST.positions.length).toBe(0);
  });
  it('startCallout seeds the whole app once', () => {
    startCallout();
    stopCallout();
    expect(isStarted()).toBe(true);
    expect(PAIRS.length).toBe(6);
    expect(CALLS.length).toBe(16);
    expect(ST.positions.length).toBe(3);
    expect(ST.history.length).toBeGreaterThanOrEqual(3);
    expect(Array.isArray(WAL.log)).toBe(true);
    expect(ST.pts).toBeGreaterThan(0);
    expect(Array.isArray(ST.alerts)).toBe(true);
    expect(Array.isArray(ST.bets)).toBe(true);
    expect(WATCH.shows.length).toBe(4);
    expect(THREAD.length).toBeGreaterThan(0);
  });
  it('a second call changes nothing', () => {
    const calls = CALLS.length, pos = ST.positions.length, shows = WATCH.shows.length, cash = ST.cash;
    startCallout();
    stopCallout();
    expect(CALLS.length).toBe(calls);
    expect(ST.positions.length).toBe(pos);
    expect(WATCH.shows.length).toBe(shows);
    expect(ST.cash).toBe(cash);
  });
});

describe('core/icons', () => {
  it('has every icon as an SVG fragment', () => {
    expect(Object.keys(IC).length).toBeGreaterThan(30);
    for (const [k, v] of Object.entries(IC)) expect(v, k).toMatch(/^<(path|circle|rect|line|polyline|polygon|g|ellipse)/);
    expect(Object.keys(NAV).sort()).toEqual(['live', 'trade', 'you']);
    expect(Object.keys(SHR).sort()).toEqual(['link', 'more', 'tg', 'wa', 'x']);
  });
  it('LOGO and led build SVG strings', () => {
    expect(LOGO(24)).toMatch(/<svg[^>]*width="24"/);
    expect(led('1:23', 20, '#F3F3EE')).toContain('class="led"');
    expect(led('88:88', 20, '#F3F3EE').length).toBeGreaterThan(led('1', 20, '#F3F3EE').length);
  });
  it('ledMMSS formats what is left and ledState turns volt in the last ten seconds', () => {
    expect(ledMMSS(95000)).toBe('01:35');
    expect(ledMMSS(0)).toBe('00:00');
    expect(ledState(60000).col.toUpperCase()).not.toBe('#D7F04A');
    expect(ledState(8000).col.toUpperCase()).toBe('#D7F04A');
  });
});

describe('core/assets', () => {
  it('serves files from /callout by default and from the base you set', () => {
    expect(asset('audio/greet.mp3')).toBe('/callout/audio/greet.mp3');
    expect(GREET.src).toBe('/callout/audio/greet.mp3');
    setAssetBase('https://cdn.example.com/callout/');
    expect(GREET.src).toBe('https://cdn.example.com/callout/audio/greet.mp3');
    expect(Object.values(CALL_AUDIO)[0].src).toMatch(/^https:\/\/cdn\.example\.com\/callout\/audio\/.+\.mp3$/);
    setAssetBase('/callout');
  });
  it('has a clip for the sixteen seeded calls and the media files', () => {
    expect(Object.keys(CALL_AUDIO).length).toBe(16);
    for (const c of Object.values(CALL_AUDIO)) expect(c.d).toBeGreaterThan(1);
    expect(Object.keys(MEDIA).length).toBeGreaterThan(0);
  });
});
