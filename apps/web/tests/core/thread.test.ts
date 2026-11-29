import { beforeEach, describe, expect, it, vi } from 'vitest';
import { on } from '@/callout/core/bus';
import { ST } from '@/callout/core/state';
import { THREAD, kSay, note, post } from '@/callout/core/thread';
import { stopTimers } from '@/callout/core/timers';
import { UI } from '@/callout/core/ui';

describe('core/thread', () => {
  beforeEach(() => { stopTimers(); THREAD.length = 0; ST.unread = 0; UI.zopen = false; });

  it('post() stamps id and time, appends, and returns the same object', () => {
    const before = Date.now();
    const draft = { who: 'me' as const, html: 'hello' };
    const a = post(draft);
    const b = post({ who: 'k', html: 'hi' });
    expect(a).toBe(draft);
    expect(a.id).toBe(0);
    expect(b.id).toBe(1);
    expect(a.t).toBeGreaterThanOrEqual(before);
    expect(THREAD).toEqual([a, b]);
  });

  it('counts unread only for messages that are not yours, and only while Zuby is closed', () => {
    const unread = vi.fn(), posted = vi.fn();
    const offs = [on('unread', unread), on('post', posted)];
    post({ who: 'me', html: 'mine' });
    expect(ST.unread).toBe(0);
    post({ who: 'k', html: 'from zuby' });
    post({ who: 'note', title: 'T', html: 'from the app' });
    expect(ST.unread).toBe(2);
    expect(unread).toHaveBeenCalledTimes(2);
    UI.zopen = true; // the Zuby panel is showing
    const m = post({ who: 'k', html: 'seen straight away' });
    expect(ST.unread).toBe(2);
    expect(unread).toHaveBeenCalledTimes(2);
    expect(posted).toHaveBeenCalledTimes(4);
    expect(posted).toHaveBeenLastCalledWith(m);
    offs.forEach((f) => f());
  });

  it('note() posts an app notification with title, html, tone and actions', () => {
    const fn = vi.fn();
    const m = note('Target hit · +$40.00', 'Your <b>Toncoin</b> long closed at its target.', 'up', [{ label: 'Open', primary: true, fn }]);
    expect(m).toMatchObject({ id: 0, who: 'note', title: 'Target hit · +$40.00', html: 'Your <b>Toncoin</b> long closed at its target.', tone: 'up' });
    expect(m.actions).toHaveLength(1);
    m.actions?.[0].fn?.();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(note('Plain', 'x').tone).toBeUndefined();
  });

  it('kSay() posts a message from Zuby', () => {
    const m = kSay('Hedge window on BTC', 'Short $1,200.00?', [{ label: 'Review hedge', primary: true }, { label: 'Not now' }]);
    expect(m.who).toBe('k');
    expect(m.title).toBe('Hedge window on BTC');
    expect(m.html).toBe('Short $1,200.00?');
    expect(m.actions?.map((a) => a.label)).toEqual(['Review hedge', 'Not now']);
    expect(kSay('', 'no buttons', null).actions).toBeNull();
    expect(ST.unread).toBe(2);
  });
});
