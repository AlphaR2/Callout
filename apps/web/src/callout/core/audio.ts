/**
 * Audio: one engine for every voice.
 * Clips are decoded with Web Audio (from a URL or straight from memory for `data:` URIs and recorded buffers).
 * If Web Audio is missing, an `<audio>` element is the fallback. Also: the candle tick sound, Zuby's speech
 * (the browser's speech synthesis) and the microphone recorder.
 * (Prototype: audio.js.) Nothing here touches a browser API until a function is called; `init()` registers the
 * unlock listeners.
 */
import type { RecorderResult } from '../types/core';
import { emit } from './bus';
import { setTickFn } from './chart';
import { SET } from './state';
import { SEAMS } from '../seams';

/** An audio source: a URL, a `data:` URI, or encoded audio bytes (a clip recorded in this session). */
export type AudioSrc = string | ArrayBuffer;

type ACtor = new () => AudioContext;
/** The shared AudioContext, or null until `audioCtx()` has created it (and for ever where Web Audio is missing). */
export let AC: AudioContext | null = null;

/**
 * The shared AudioContext, created on first use and resumed if the browser suspended it.
 * Returns null when Web Audio is not available (old browsers, the server, tests).
 */
export function audioCtx(): AudioContext | null {
  if (!AC) {
    try {
      const w = window as unknown as { AudioContext?: ACtor; webkitAudioContext?: ACtor };
      AC = new (w.AudioContext || w.webkitAudioContext as ACtor)();
    } catch (e) { return null; }
  }
  if (AC.state === 'suspended') { try { const q = AC.resume(); if (q && q.catch) q.catch(() => {}); } catch (e) { /* stays suspended */ } }
  return AC;
}

/** Browsers only let a page make sound after a tap, click or key press. This tracks and performs that unlock. */
export const Audio2: {
  /** True once a silent buffer has been played inside a user gesture, so later sounds are allowed. */
  unlocked: boolean;
  /** Unlock audio. Call it from a user gesture (`init()` does, on every touch, click and key). Emits `unlocked` the first time. */
  unlock(): void;
} = {
  unlocked: false,
  unlock() {
    try { const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (s && s.type !== 'playback') s.type = 'playback'; } catch (e) { /* not supported */ }
    const ac = audioCtx(); if (!ac) return;
    if (!this.unlocked) { try { const b = ac.createBuffer(1, 1, 22050), s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); s.start(0); this.unlocked = true; emit('unlocked'); } catch (e) { /* try again on the next gesture */ } }
  },
};

/** The bytes of a base64 `data:` URI. */
export function b64buf(src: string): ArrayBuffer {
  const bin = atob(src.slice(src.indexOf(',') + 1)), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}

const _dec = new Map<AudioSrc, Promise<AudioBuffer>>();
const decodeData = (ac: AudioContext, ab: ArrayBuffer): Promise<AudioBuffer> => new Promise<AudioBuffer>((res, rej) => {
  try { const q = ac.decodeAudioData(ab, res, rej) as Promise<AudioBuffer> | undefined; if (q && q.then) q.then(res, rej); } catch (e) { rej(e); }
});
/**
 * Decode a clip into an AudioBuffer. `src` is a URL (fetched), a base64 `data:` URI (decoded from memory, no
 * network) or an ArrayBuffer of encoded audio. Results are cached per source; a failed decode is forgotten so it
 * can be retried. Rejects with `no web audio` when there is no AudioContext.
 */
export function decode(src: AudioSrc): Promise<AudioBuffer> {
  const hit = _dec.get(src); if (hit) return hit;
  const ac = audioCtx(); if (!ac) return Promise.reject(new Error('no web audio'));
  let p: Promise<AudioBuffer>;
  if (typeof src !== 'string') p = decodeData(ac, src.slice(0));
  else if (/^data:/i.test(src)) { try { p = decodeData(ac, b64buf(src)); } catch (e) { p = Promise.reject(e); } }
  else p = fetch(src).then((r) => { if (!r.ok) throw new Error('audio ' + r.status); return r.arrayBuffer(); }).then((ab) => decodeData(ac, ab));
  _dec.set(src, p);
  p.catch(() => _dec.delete(src));
  return p;
}

/** One voice: plays one clip at a time, can start from any offset, and knows where it is. */
export class Voice {
  /** The loaded source, or null. */
  src: AudioSrc | null = null;
  /** The decoded clip, once decoding has finished. */
  buf: AudioBuffer | null = null;
  /** The Web Audio node that is playing, or null. */
  node: AudioBufferSourceNode | null = null;
  /** Position in seconds where playback last started or stopped. */
  off = 0;
  /** `AudioContext.currentTime` when playback last started. */
  t0 = 0;
  /** True while a Web Audio node is playing. */
  on = false;
  /** Bumped on every load, play and stop, so a slow decode cannot start a clip that was since replaced. */
  tok = 0;
  /** The fallback `<audio>` element, created only when Web Audio is missing. */
  el: HTMLAudioElement | null = null;
  /** Called when the clip plays to its end. */
  onend: (() => void) | null = null;

  /** Load a clip (or null to unload). Stops what was playing and starts decoding in the background. */
  load(src: AudioSrc | null): void {
    this.stop(); this.src = src; this.buf = null; this.off = 0; this.tok++;
    if (src && audioCtx()) decode(src).then((b) => { if (this.src === src) this.buf = b; }).catch(() => {});
  }
  /** Current position in seconds. */
  get time(): number {
    if (this.on && AC) return Math.min(this.off + (AC.currentTime - this.t0), this.buf ? this.buf.duration : 1e9);
    if (this.el && !this.el.paused) return this.el.currentTime;
    return this.off;
  }
  /** True while sound is coming out. */
  get playing(): boolean { return this.on || (!!this.el && !this.el.paused); }
  /** Start the decoded buffer at `off`. Internal. */
  _start(): void {
    const ac = audioCtx(), buf = this.buf; if (!ac || !buf) return;
    const n = ac.createBufferSource(); n.buffer = buf; n.connect(ac.destination);
    const o = Math.min(this.off, Math.max(0, buf.duration - .05)); n.start(0, o); this.off = o; this.t0 = ac.currentTime; this.node = n; this.on = true;
    n.onended = () => { if (this.node !== n) return; this.node = null; this.on = false; this.off = buf.duration; if (this.onend) this.onend(); };
  }
  /** Stop the playing node without touching the position. Internal. */
  _halt(): void { if (this.node) { this.node.onended = null; try { this.node.stop(); } catch (e) { /* already stopped */ } this.node = null; } }
  /**
   * Play from `from` seconds (or from where it stopped). Resolves when playback has started.
   * Rejects with `no clip` when nothing is loaded, with a `NotAllowedError` when the browser still blocks audio,
   * and with `no engine` when there is neither Web Audio nor a playable URL.
   */
  play(from?: number | null): Promise<void> {
    if (from != null) this.off = from;
    const src = this.src;
    if (!src) return Promise.reject(new Error('no clip'));
    Audio2.unlock();
    const tok = ++this.tok, ac = audioCtx();
    if (ac) return decode(src).then((b) => {
      if (tok !== this.tok) return;
      if (ac.state !== 'running') return ac.resume().then(() => {
        if (ac.state !== 'running') throw Object.assign(new Error('locked'), { name: 'NotAllowedError' });
        if (tok !== this.tok) return;
        this.buf = b; this._halt(); this._start();
      });
      this.buf = b; this._halt(); this._start();
    });
    if (typeof src !== 'string') return Promise.reject(new Error('no engine'));
    if (!this.el) {
      this.el = document.createElement('audio'); this.el.setAttribute('playsinline', ''); this.el.style.display = 'none'; document.body.appendChild(this.el);
      this.el.addEventListener('ended', () => { if (this.onend) this.onend(); });
    }
    this.el.src = src;
    try { this.el.currentTime = this.off; } catch (e) { /* not seekable yet */ }
    return this.el.play();
  }
  /** Stop and remember the position, so `play()` resumes from there. */
  stop(): void {
    this.tok++;
    if (this.el && !this.el.paused) { this.off = this.el.currentTime; this.el.pause(); }
    if (this.on) { this.off = this.time; this._halt(); this.on = false; }
  }
}

/** The click a candle makes as it passes the reading line: 16 ms of shaped noise, built on first use. */
export let clickBuf: AudioBuffer | null = null;
let lastTick = 0;
/**
 * Play the tick: a 3 ms vibration where the device has one, and (when the `tick` setting is on and audio is
 * running) a band-passed noise click with a short low thump. At most one every 30 ms.
 */
export function tick(): void {
  const t = performance.now();
  if (t - lastTick < 30) return;
  lastTick = t;
  if (SEAMS.store && !SET.tick)
    return; /* with a server, the buzz follows the scroll click switch too (docs/CALLOUT.md) */
  try {
    if (navigator.vibrate) navigator.vibrate(3);
  } catch (e) {
    /* no vibration */
  }
  if (!SET.tick) return;
  const ac = audioCtx(); if (!ac || ac.state !== 'running') return;
  try {
    if (!clickBuf) { const sr = ac.sampleRate, len = Math.floor(sr * .016); clickBuf = ac.createBuffer(1, len, sr); const d = clickBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 7); }
    const now = ac.currentTime, src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain();
    src.buffer = clickBuf; bp.type = 'bandpass'; bp.frequency.value = 2700 + Math.random() * 700; bp.Q.value = 5; gn.gain.value = .8; src.connect(bp); bp.connect(gn); gn.connect(ac.destination); src.start(now);
    const o = ac.createOscillator(), og = ac.createGain();
    o.frequency.setValueAtTime(190, now); o.frequency.exponentialRampToValueAtTime(90, now + .03); og.gain.setValueAtTime(.16, now); og.gain.exponentialRampToValueAtTime(.0001, now + .035); o.connect(og); og.connect(ac.destination); o.start(now); o.stop(now + .04);
  } catch (e) { /* a click is never worth an error */ }
}

const synth = (): SpeechSynthesis | null => (typeof window !== 'undefined' && window.speechSynthesis) || null;
/** Zuby speaking live answers: the best natural voice the device has. Null until `init()` (and where there is none). */
export let sysVoice: SpeechSynthesisVoice | null = null;
/**
 * Pick the most natural-sounding English system voice: neural and premium voices score highest, novelty and
 * robotic ones are pushed to the bottom. Null when the device has no English voice (or no speech synthesis).
 */
export function pickVoice(): SpeechSynthesisVoice | null {
  const sy = synth(), vs = (sy && sy.getVoices()) || [], en = vs.filter((v) => /^en/i.test(v.lang)); if (!en.length) return null;
  const sc = (v: SpeechSynthesisVoice): number => {
    const n = v.name; let s = 0;
    if (/natural|neural|online/i.test(n)) s += 60; if (/premium|enhanced|siri/i.test(n)) s += 50; if (/google (us|uk) english/i.test(n)) s += 35;
    if (/ava|aria|jenny|samantha|allison|serena|zoe|emma|sonia|libby/i.test(n)) s += 20;
    if (/compact|espeak|novelty|zarvox|trinoids|whisper|bells|bad news|albert|jester|wobble|cellos|organ|bubbles/i.test(n)) s -= 100;
    if (/en-US/i.test(v.lang)) s += 5; return s;
  };
  return en.sort((a, b) => sc(b) - sc(a))[0];
}

/** The text exactly as it is handed to the speech engine: symbols stripped, `+2` read as "up 2" and `−2` as "down 2". */
export const sayText = (text: string): string =>
  text.replace(/[^\p{L}\p{N}\s.,!?%$'’:+\-–/()]/gu, '').replace(/\+(\d)/g, 'up $1').replace(/−(\d)/g, 'down $1');
/** The utterances being spoken, kept referenced until they end: Chrome drops the speech of one that is garbage collected,
 *  which sounds like a line stopping half way. */
const speaking: SpeechSynthesisUtterance[] = [];
let beat: ReturnType<typeof setTimeout> | null = null;
/** Split text into pieces a voice can say in one go (Chrome's voices cut a long utterance off after about 15 seconds):
 *  at the end of a sentence where there is one, never over `max` characters unless one word is longer. */
export function pieces(text: string, max = 170): string[] {
  const out: string[] = [];
  let cur = '';
  for (const part of text.match(/[^.!?]+[.!?]*\s*/g) || [text]) {
    if (cur && (cur + part).length > max) { out.push(cur.trim()); cur = ''; }
    if (part.length > max) {
      for (const w of part.split(/\s+/)) { if (cur && (cur + ' ' + w).length > max) { out.push(cur.trim()); cur = ''; } cur += (cur ? ' ' : '') + w; }
    } else cur += part;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
/** Speak these in order, cutting off whatever was being said. Chrome clips or skips an utterance that is spoken in the
 *  same moment as a `cancel()`, so the new speech waits a beat. */
export function speakAll(us: SpeechSynthesisUtterance[]): void {
  const sy = synth(); if (!sy) return;
  if (beat) clearTimeout(beat);
  try { sy.cancel(); } catch (e) { /* nothing to stop */ }
  speaking.splice(0, speaking.length, ...us);
  for (const u of us) {
    const end = u.onend, gone = () => { const i = speaking.indexOf(u); if (i >= 0) speaking.splice(i, 1); };
    u.onend = (ev) => { gone(); if (end) end.call(u, ev); };
    u.onerror = gone;
  }
  beat = setTimeout(() => { beat = null; try { for (const u of us) sy.speak(u); } catch (e) { /* speech is optional */ } }, 90);
}
/** Speak a line in Zuby's voice. Silent when the `voice` setting is off or the browser cannot speak. Cuts off whatever was being said. */
export function say(text: string): void {
  const sy = synth(); if (!SET.voice || !sy) return;
  try {
    speakAll(pieces(sayText(text)).map((t) => { const u = new SpeechSynthesisUtterance(t); if (sysVoice) u.voice = sysVoice; u.rate = 1.03; return u; }));
  } catch (e) { /* speech is optional */ }
}
/** Stop Zuby speaking. */
export function hush(): void { if (beat) { clearTimeout(beat); beat = null; } speaking.length = 0; try { speechSynthesis.cancel(); } catch (e) { /* nothing to stop */ } }

let started = false;
let speechBusyFn: () => boolean = () => false;
/**
 * Tell the audio module how to ask whether speech recognition is listening right now. The Zuby chat (core/agent)
 * owns that microphone handle (the prototype's global `sr`) and registers a function here.
 */
export function setSpeechBusy(fn: () => boolean): void { speechBusyFn = fn; }
/** True while the Zuby chat's speech recognition is listening (false until core/agent registers with `setSpeechBusy`). */
export const speechBusy = (): boolean => { try { return !!speechBusyFn(); } catch (e) { return false; } };

/* the parts of the Web Speech recognition API the recorder uses (not in every TypeScript DOM library) */
interface RecAlt { transcript: string }
interface RecResult { isFinal: boolean; [i: number]: RecAlt }
interface RecEvent { results: { length: number; [k: number]: RecResult } }
interface Rec { continuous: boolean; interimResults: boolean; lang: string; onresult: ((ev: RecEvent) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start(): void; stop(): void }
type RecCtor = new () => Rec;

/**
 * Recording a thesis: real mic + live transcript where the browser allows it, a labelled demo otherwise.
 * `onText(final, interim)` is called as words arrive; `onLevel(0..1)` about 11 times a second with the input level.
 * Recording stops by itself after 60 seconds.
 */
export class Recorder {
  /** True between `start()` and `stop()`. */
  on = false;
  /** `performance.now()` at the start, ms. */
  t0 = 0;
  /** Transcript text that is settled. */
  final = '';
  /** Transcript text still being recognised. */
  interim = '';
  /** Encoded audio chunks collected so far. */
  chunks: Blob[] = [];
  /** True when a real microphone is recording; false in demo mode. */
  real = false;
  /** The microphone stream. */
  stream?: MediaStream;
  /** The media recorder that encodes the stream. */
  mr?: MediaRecorder;
  /** Analyser used for the input level. */
  an?: AnalyserNode;
  /** The speech recognition session that produces the transcript. */
  sr?: Rec;
  /** True after speech recognition failed, so it is not restarted. */
  srDead?: boolean;
  /** Demo mode: the scripted words that are "typed" in one at a time. */
  sim?: string[];
  /** Demo mode: how many scripted words have been shown. */
  wi = 0;
  /** The 90 ms level/demo interval. */
  iv?: ReturnType<typeof setInterval>;

  constructor(public onText: (final: string, interim: string) => void, public onLevel: (level: number) => void) {}

  /** Start recording. `demoWords` is the script used when no microphone is available. */
  async start(demoWords?: string[]): Promise<void> {
    this.on = true; this.t0 = performance.now(); this.final = ''; this.interim = ''; this.chunks = []; this.real = false;
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!this.on) { st.getTracks().forEach((t) => t.stop()); return; }
      this.stream = st; this.real = true;
      try { const mr = new MediaRecorder(st); this.mr = mr; mr.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); }; mr.start(250); } catch (e) { /* transcript only */ }
      try { const ac = audioCtx(); if (ac) { const an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(st).connect(an); this.an = an; } } catch (e) { /* random levels */ }
    } catch (e) { this.real = false; }
    if (!this.on) return;
    const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }, SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (this.real && SR) {
      try {
        const sr = new SR();
        sr.continuous = true;
        sr.interimResults = true;
        sr.lang = navigator.language || 'en-US';
        sr.onresult = (ev) => {
          let f = '',
            i = '';
          for (let k = 0; k < ev.results.length; k++) {
            const x = ev.results[k];
            if (x.isFinal) f += x[0].transcript + ' ';
            else i += x[0].transcript;
          }
          this.final = f.trim();
          this.interim = i;
          this.onText(this.final, this.interim);
        };
        sr.onerror = () => {
          this.srDead = true;
        };
        sr.onend = () => {
          if (this.on && !this.srDead)
            try {
              sr.start();
            } catch (e) {
              /* ended for good */
            }
        };
        sr.start();
        this.sr = sr;
      } catch (e) {
        /* no transcript */
      }
    }
    if (!this.real && !SEAMS.calls) {
      this.sim = demoWords;
      this.wi = 0;
    } /* with a server: never a demo transcript (seams.ts) */
    this.iv = setInterval(() => {
      if (!this.on) return;
      let lv: number;
      if (this.an) { const a = new Uint8Array(this.an.fftSize); this.an.getByteTimeDomainData(a); let q = 0; for (const v of a) { const d = (v - 128) / 128; q += d * d; } lv = Math.min(1, Math.sqrt(q / a.length) * 5); }
      else lv = .15 + Math.random() * .6;
      this.onLevel(lv);
      if (this.sim && this.wi < this.sim.length && Math.random() < .42) { this.wi++; this.final = this.sim.slice(0, this.wi - 1).join(' '); this.interim = this.sim[this.wi - 1]; this.onText(this.final, this.interim); }
      if ((performance.now() - this.t0) / 1000 > 60) void this.stop();
    }, 90);
  }

  /** Stop and get the result. Resolves with null when the recorder was not running. */
  stop(): Promise<RecorderResult | null> {
    if (!this.on) return Promise.resolve(null);
    this.on = false; clearInterval(this.iv);
    const dur = Math.max(1, (performance.now() - this.t0) / 1000);
    try { if (this.sr) this.sr.stop(); } catch (e) { /* already stopped */ }
    const text = ((this.final || '') + ' ' + (this.interim || '')).trim(),
      fin = (buf: ArrayBuffer | null): RecorderResult => { if (this.stream) this.stream.getTracks().forEach((t) => t.stop()); return { text, dur, buf, demo: !this.real }; };
    const mr = this.mr;
    if (mr && mr.state !== 'inactive') return new Promise((res) => {
      mr.onstop = async () => { let buf: ArrayBuffer | null = null; try { buf = await new Blob(this.chunks, { type: mr.mimeType || 'audio/webm' }).arrayBuffer(); } catch (e) { /* keep null */ } res(fin(buf)); };
      mr.stop();
    });
    return Promise.resolve(fin(null));
  }
}

/**
 * Hook audio up to the page: unlock on the first touch, click or key press, pick Zuby's system voice (and pick
 * again when the browser's voice list changes), and give the chart its tick sound.
 */
export function init(): void {
  if (started) return;
  started = true;
  ['touchend', 'click', 'keydown'].forEach((ev) => document.addEventListener(ev, () => Audio2.unlock(), true));
  const sy = synth();
  if (sy) { sysVoice = pickVoice(); sy.onvoiceschanged = () => { sysVoice = pickVoice(); }; }
  setTickFn(tick);
}
