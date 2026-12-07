/**
 * The player: one call plays at a time, wherever you are. It keeps the clock that the captions follow and
 * drives the recorded voice when the call has one.
 * (Prototype: `voice`, `Player`, `canAuto` in core.js.)
 */
import type { Call } from '../types/core';
import { Audio2, Voice, hush, speakAll, sysVoice } from './audio';
import { wordAt } from './calls';
import { emit, on } from './bus';
import { clamp } from './format';
import { SET, ST } from './state';
import { every } from './timers';
import { UI } from './ui';
import { SEAMS } from '../seams';

/** The one voice that plays call clips. Creating it touches no browser API; audio starts on the first `play`. */
export const voice: Voice = new Voice();

/** The call player. One object, `Player`; read its fields, call its methods, and listen for `player` and `ptick`. */
export interface CallPlayer {
  /** The call that is loaded, or null. */
  call: Call | null;
  /** Playback position in seconds, 0 to `call.dur`. */
  t: number;
  /** True while playing. */
  playing: boolean;
  /** True once the call has played to its end (the next `play` starts over). */
  ended: boolean;
  /** `performance.now()` at the last clock update, ms. Internal. */
  _c: number;
  /** The audio source of a call: its bundled clip URL, else the clip you recorded, else null (captions only). */
  src(c: Call | null): string | ArrayBuffer | null;
  /** Load a call: stops what was playing and rewinds to 0. Loading the call that is already loaded does nothing. Emits `player`. */
  load(c: Call | null): void;
  /** Start the voice at the current position, when voices are on, there is a clip and more than 0.8 s is left. Internal. */
  _voice(): void;
  /**
   * Play the loaded call (from the start when it had ended). Sets `ST.wantPlay` and `ST.started`, silences Zuby's
   * speech, and counts one listen the first time each call is played. Emits `player`.
   */
  play(): void;
  /** Pause. Does nothing when not playing. Emits `player`. */
  pause(): void;
  /** Play or pause. Pausing by hand also clears `ST.wantPlay`, so the next call does not start by itself. */
  toggle(): void;
  /** Jump to `t` seconds (clamped to the call's length). Keeps playing if it was playing. Emits `player`. */
  seek(t: number): void;
  /**
   * Advance the clock: follows the voice while it is audible, otherwise real time. At the end it stops,
   * sets `ended` and emits `player`. `init()` calls this every 80 ms.
   */
  tick(): void;
}

/* ---- with our server (added by the main app, decided 28 Nov 2026): a call with no recording (its words were edited
   after recording, or typed) is read aloud by the device's voice, and the captions follow the word being spoken. If the
   device does not report words as it speaks, the captions keep his reading pace. His build never takes this path. ---- */
const READ = { on: false, t: 0, heard: 0 };
function readAloud(P: CallPlayer, c: Call): void {
  const sy = typeof window !== 'undefined' ? window.speechSynthesis : null;
  if (!sy || !SET.voice) return;
  const i0 = wordAt(c, P.t), words = c.words.slice(i0);
  if (!words.length) return;
  wordAt(c, 0); /* fills the timing (c.cum, c.tot) */
  const tOf = (k: number) => (((k > 0 ? (c.cum as number[])[k - 1] : 0) + .5) / (c.tot as number)) * Math.max(.5, c.dur - .9); /* a moment into word k (at its very start his captions still show the one before) */
  try {
    /* in pieces of a sentence or so (a long utterance is cut off by some voices), each told where it starts in the words */
    const groups: string[][] = []; let cur: string[] = [], len = 0;
    for (const w of words) {
      cur.push(w); len += w.length + 1;
      if (len >= 170 || (len >= 60 && /[.!?]$/.test(w))) { groups.push(cur); cur = []; len = 0; }
    }
    if (cur.length) groups.push(cur);
    let at = 0;
    const us = groups.map((g, gi) => {
      const u = new SpeechSynthesisUtterance(g.join(' ')), from = i0 + at;
      at += g.length;
      if (sysVoice) u.voice = sysVoice;
      let j = 0;
      u.onboundary = (e) => { if (e.name && e.name !== 'word') return; if (!READ.on || P.call !== c) return; READ.t = tOf(from + j); READ.heard = performance.now(); j++; };
      if (gi === groups.length - 1) u.onend = () => { if (READ.on && P.call === c) READ.t = c.dur; };
      return u;
    });
    READ.on = true; READ.t = P.t; READ.heard = 0;
    speakAll(us);
  } catch (e) { READ.on = false; /* speech is optional: the captions keep his pace */ }
}
function readStop(): void { if (READ.on) { READ.on = false; hush(); } }

/** The player. There is only one: whatever screen starts a call, it plays here. */
export const Player: CallPlayer = {
  call: null, t: 0, playing: false, ended: false, _c: 0,
  src(c) { return c ? (c.audio || c.audioBuf || null) : null; },
  load(c) { if (this.call === c) return; this.playing = false; voice.stop(); readStop(); this.call = c; this.t = 0; this.ended = false; voice.load(this.src(c)); emit('player'); },
  _voice() { const c = this.call; if (c && SET.voice && voice.src && this.t < c.dur - .8) voice.play(this.t).catch(() => {}); else if (c && SEAMS.calls && !voice.src && this.t < c.dur - .8) readAloud(this, c); }, /* with our server, read aloud (above) */
  play() {
    const c = this.call; if (!c) return;
    if (this.ended || this.t >= c.dur - .05) { this.t = 0; this.ended = false; }
    this.playing = true; this._c = performance.now(); ST.wantPlay = true; ST.started = true; hush(); this._voice();
    if (!c.heard) { c.heard = true; if (SEAMS.calls) SEAMS.calls.listen(c); else c.listens++; } /* the server counts it once (seams.ts) */
    emit('player');
  },
  pause() { if (!this.playing) return; this.playing = false; voice.stop(); readStop(); emit('player'); },
  toggle() { if (this.playing) { this.pause(); ST.wantPlay = false; } else this.play(); },
  seek(t) { const c = this.call; if (!c) return; this.t = clamp(t, 0, c.dur); this.ended = false; if (this.playing) { voice.stop(); readStop(); this._voice(); this._c = performance.now(); } emit('player'); },
  tick() {
    const c = this.call; if (!c || !this.playing) return;
    const now = performance.now();
    if (voice.playing) this.t = Math.max(this.t, voice.time);
    else if (READ.on && READ.heard && now - READ.heard < 1500) this.t = Math.max(this.t, READ.t); /* the device is reading: the captions follow its words */
    else if (READ.on && READ.t >= c.dur) this.t = c.dur;
    else this.t += (now - this._c) / 1000;
    this._c = now;
    if (this.t >= c.dur) { this.t = c.dur; this.playing = false; this.ended = true; voice.stop(); READ.on = false; emit('player'); }
  },
};

let started = false;
/** May the next call start playing by itself? Only after you pressed play, and only if audio is unlocked or voices are off. */
export const canAuto = (): boolean => ST.wantPlay && (Audio2.unlocked || !SET.voice);

/**
 * Start the player clock (every 80 ms: `Player.tick()` then the `ptick` event) and do what changing view did in the
 * prototype's `go()`: pause the player when you leave the calls reel (unless you land on Trade with the playing call
 * pinned there), and silence Zuby's speech unless the Zuby panel is open.
 */
export function init(): void {
  if (started) return;
  started = true;
  every(80, () => { Player.tick(); emit('ptick'); });
  on('view', (v) => {
    if (v !== 'calls' && !(v === 'trade' && ST.pinned && Player.call === ST.pinned)) Player.pause();
    if (!UI.zopen) hush();
  });
}
