// A call without a recording is read aloud by the device's voice (decided 28 Nov 2026: an edited call drops its
// recording; the device voice reads its words until a voice service is chosen). With our server only; the captions follow
// the word being spoken, and pausing stops the reading. A fake speech engine stands in for the device's.
import { afterEach, describe, expect, test } from 'vitest';
import { PAIRS } from '@/callout/core/market';
import { mkCall, wordAt } from '@/callout/core/calls';
import { Player } from '@/callout/core/player';
import { SET } from '@/callout/core/state';
import { SEAMS } from '@/callout/seams';

class Utterance {
  onboundary: ((e: { name: string }) => void) | null = null;
  onend: (() => void) | null = null;
  voice: unknown = null;
  constructor(public text: string) {}
}

function fakeSpeech() {
  const spoken: Utterance[] = [];
  let cancels = 0;
  const g = globalThis as unknown as Record<string, unknown>;
  g.SpeechSynthesisUtterance = Utterance;
  (window as unknown as Record<string, unknown>).speechSynthesis = {
    speak: (u: Utterance) => spoken.push(u),
    cancel: () => cancels++,
    getVoices: () => [],
  };
  return { spoken, cancels: () => cancels };
}

afterEach(() => {
  SEAMS.calls = null;
  Player.pause();
});

describe('a call without a recording, read aloud', () => {
  test('the device reads its words; the captions follow the spoken word; pausing stops it', async () => {
    const sp = fakeSpeech();
    /* our server: playing counts a listen there */
    SEAMS.calls = { listen: () => {} } as unknown as NonNullable<typeof SEAMS.calls>;
    SET.voice = true;
    const c = mkCall({
      a: 'you',
      pair: PAIRS[0]!,
      side: 'long',
      tf: '15m',
      entry: 100,
      tp: 104,
      sl: 98,
      t0: Date.now(),
      text: 'Higher lows on the hourly and buyers keep stepping in at the same level',
      audio: null,
      dur: 0,
    });
    Player.load(c);
    Player.play();
    expect(sp.spoken).toHaveLength(0); // it waits a beat after the cancel (Chrome clips speech spoken with it)
    await new Promise((r) => setTimeout(r, 130));
    expect(sp.spoken).toHaveLength(1);
    expect(sp.spoken[0]!.text).toBe(c.words.join(' '));

    /* the device says four words: the captions are on the fourth */
    for (let i = 0; i < 4; i++) sp.spoken[0]!.onboundary?.({ name: 'word' });
    Player.tick();
    expect(wordAt(c, Player.t)).toBe(3);

    const before = sp.cancels();
    Player.pause();
    expect(sp.cancels()).toBeGreaterThan(before);
  });

  test('a long call is read in pieces, and the captions follow across them', async () => {
    const sp = fakeSpeech();
    SEAMS.calls = { listen: () => {} } as unknown as NonNullable<typeof SEAMS.calls>;
    SET.voice = true;
    const text = 'Higher lows on the hourly and buyers keep stepping in at the same level. '.repeat(6).trim();
    const c = mkCall({
      a: 'you',
      pair: PAIRS[0]!,
      side: 'long',
      tf: '15m',
      entry: 100,
      tp: 104,
      sl: 98,
      t0: Date.now(),
      text,
      audio: null,
      dur: 0,
    });
    Player.load(c);
    Player.play();
    await new Promise((r) => setTimeout(r, 130));
    expect(sp.spoken.length).toBeGreaterThan(2);
    expect(sp.spoken.map((u) => u.text).join(' ')).toBe(c.words.join(' '));
    /* three words into the second piece: the captions are at that word of the whole */
    const first = sp.spoken[0]!.text.split(' ').length;
    for (let i = 0; i < 3; i++) sp.spoken[1]!.onboundary?.({ name: 'word' });
    Player.tick();
    expect(wordAt(c, Player.t)).toBe(first + 2);
  });

  test('without our server (his build) nothing is read: his captions keep their own pace', () => {
    const sp = fakeSpeech();
    SET.voice = true;
    const c = mkCall({
      a: 'you',
      pair: PAIRS[0]!,
      side: 'short',
      tf: '1H',
      entry: 100,
      tp: 96,
      sl: 102,
      t0: Date.now(),
      text: 'Lower highs into resistance',
      audio: null,
      dur: 0,
    });
    Player.load(c);
    Player.play();
    expect(sp.spoken).toHaveLength(0);
  });
});
