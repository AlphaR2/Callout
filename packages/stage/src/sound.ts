// The sound of the show: V7's palette (ed-sound7.js, Overlay Sequencing §15, R253–R258), ported whole. One manifest of
// cues (S0 to S14, and the crowd's cheer and boo for the champion, S15 and S16) and three beds (B1 to B3), synthesised in
// Web Audio exactly as V7 did (they stand in for the designer's kit: the cue names, timing, pitch and weight are the
// spec). Nothing outside the manifest plays.
//
//   · The sting budget (R257): one sting at a time, 2 s apart, at most 6 a minute inside a round; the P0 cues (the bell,
//     the countdown, the closing bell, the reveal ticks, the champion) always play.
//   · Voices first (R255): while someone speaks, the beds go down 12 dB and the effects 6 dB (`duck(true)`).
//   · Kill-all (R258) takes effects and beds to silence at once.
//   · Every output ends in a limiter at −1 dBTP, then a soft ceiling.
//
// Browser only. The /stage page plays it (Egress records the page's audio with the picture); a trader's desk and the host's
// console play the countdown ticks and the closing bell for the people in the room.
import type { Cue } from '@earnduel/contract';
import { CHAMP_REST_MS } from './confetti';

export type SoundId =
  | 'S0'
  | 'S1'
  | 'S1s'
  | 'S2a'
  | 'S2b'
  | 'S2c'
  | 'S2go'
  | 'S3'
  | 'S4'
  | 'S5'
  | 'S6'
  | 'S7'
  | 'S8'
  | 'S9'
  | 'S10'
  | 'S11t'
  | 'S11o'
  | 'S12'
  | 'S13'
  | 'S14'
  | 'S15'
  | 'S16';
export type BedId = 'B1' | 'B2' | 'B3';

/** the manifest (R254): nothing outside it plays on air */
export const MANIFEST: Record<SoundId | BedId, string> = {
  S0: 'Sonic logo',
  S1: 'Stinger · the lock',
  S1s: 'Soft swish',
  S2a: 'Tick · 3',
  S2b: 'Tick · 2',
  S2c: 'Tick · 1',
  S2go: 'GO · TRADE',
  S3: 'Closing bell',
  S4: 'New leader',
  S5: 'Big fill',
  S6: 'Stopped out',
  S7: 'Tapped out',
  S8: 'Combo',
  S9: 'Cut line',
  S10: 'Upset',
  S11t: 'Reveal tick · through',
  S11o: 'Reveal tick · out',
  S12: 'Champion',
  S13: 'Hold tone',
  S14: 'Caller line',
  S15: 'Crowd cheer',
  S16: 'Crowd boo',
  B1: 'Pre-show bed',
  B2: 'Break bed',
  B3: 'Tension layer',
};
const P0: Partial<Record<SoundId, true>> = {
  S0: true,
  S1: true,
  S2a: true,
  S2b: true,
  S2c: true,
  S2go: true,
  S3: true,
  S12: true,
  S15: true,
  S16: true,
  S11t: true,
  S11o: true,
};

export interface PlayOptions {
  /** played inside a live round: counts against the six a minute */
  inRound?: boolean;
  /** skip the budget (a preview) */
  force?: boolean;
  /** S8 (combo): which step, 1 to 5 */
  step?: number;
}
export interface ShowSound {
  play(id: SoundId, o?: PlayOptions): boolean;
  /** the bed under the show: B1 pre-show, B2 break, B3 the tension layer; null for none */
  bed(kind: BedId | null): void;
  /** a voice is speaking: the beds and effects duck */
  duck(on: boolean): void;
  /** everything silent at once (and back) */
  kill(on: boolean): void;
  /** the master level, 0 to 1 */
  setLevel(v: number): void;
  /** wake the audio (a browser keeps it asleep until a click or a key), silently */
  wake(): void;
  readonly state: 'running' | 'suspended' | 'closed';
  readonly log: ReadonlyArray<{ at: number; id: string; what: string }>;
  close(): void;
}

const N = {
  D3: 146.83,
  A3: 220,
  D4: 293.66,
  E4: 329.63,
  Fs4: 369.99,
  A4: 440,
  B4: 493.88,
  D5: 587.33,
  E5: 659.25,
  Fs5: 739.99,
  A5: 880,
  B5: 987.77,
  D6: 1174.66,
  A6: 1760,
} as const;

export function createSound(opts: { master?: number; beds?: number } = {}): ShowSound | null {
  const Ctx =
    typeof window !== 'undefined'
      ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
      : undefined;
  if (!Ctx) return null;
  const A = new Ctx();
  const bedLevel = opts.beds ?? 0.6;
  let killed = false;
  let talking = false;
  let lastSting = -1e9;
  let minute: number[] = [];
  const log: Array<{ at: number; id: string; what: string }> = [];
  const note = (id: string, what: string) => {
    log.unshift({ at: performance.now(), id, what });
    if (log.length > 60) log.length = 60;
  };

  /* ---- the bus: effects + beds + reverb → master → compressor → limiter at −1 dBTP → soft ceiling → out ---- */
  const comp = A.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 6;
  comp.ratio.value = 8;
  comp.attack.value = 0.003;
  comp.release.value = 0.18;
  const lim = A.createDynamicsCompressor();
  lim.threshold.value = -1;
  lim.knee.value = 0;
  lim.ratio.value = 20;
  lim.attack.value = 0.001;
  lim.release.value = 0.05;
  const master = A.createGain();
  master.gain.value = opts.master ?? 0.9;
  const fx = A.createGain();
  const bedBus = A.createGain();
  bedBus.gain.value = 0.22 * bedLevel;
  const rev = A.createConvolver();
  {
    const len = Math.floor(A.sampleRate * 2.2),
      b = A.createBuffer(2, len, A.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    rev.buffer = b;
  }
  const rg = A.createGain();
  rg.gain.value = 0.2;
  fx.connect(master);
  bedBus.connect(master);
  rev.connect(rg);
  rg.connect(master);
  master.connect(comp);
  comp.connect(lim);
  /* the ceiling: a shaper holds every sample at or under −1 dBFS (linear to −3 dBFS, a smooth knee to −1.5 dBFS) */
  const ceil = A.createWaveShaper();
  const CN = 4097,
    CV = new Float32Array(CN),
    C1 = Math.pow(10, -1.5 / 20),
    C0 = Math.pow(10, -3 / 20);
  for (let i = 0; i < CN; i++) {
    const x = (i / (CN - 1)) * 2 - 1,
      a = Math.abs(x);
    CV[i] = Math.sign(x) * (a <= C0 ? a : C0 + (C1 - C0) * Math.tanh((a - C0) / (C1 - C0)));
  }
  ceil.curve = CV;
  ceil.oversample = 'none';
  lim.connect(ceil);
  ceil.connect(A.destination);

  const setGains = () => {
    const t = A.currentTime;
    bedBus.gain.setTargetAtTime(killed ? 0 : 0.22 * bedLevel * (talking ? 0.25 : 1), t, talking ? 0.02 : 0.13);
    fx.gain.setTargetAtTime(killed ? 0 : talking ? 0.5 : 1, t, talking ? 0.02 : 0.13);
  };
  setGains();

  /* ---- the synth: one function per cue ---- */
  const env = (g: GainNode, t: number, a: number, peak: number, r: number) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + r);
  };
  const out = (node: AudioNode, send?: boolean) => {
    node.connect(fx);
    if (send) node.connect(rev);
  };
  const osc = (
    type: OscillatorType,
    f: number,
    t: number,
    a: number,
    peak: number,
    r: number,
    send?: boolean,
    dest?: AudioNode,
  ) => {
    const o = A.createOscillator(),
      g = A.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    env(g, t, a, peak, r);
    o.connect(g);
    if (dest) g.connect(dest);
    else out(g, send);
    o.start(t);
    o.stop(t + a + r + 0.05);
  };
  const bell = (f: number, t: number, peak: number, dur: number) => {
    const c = A.createOscillator(),
      m = A.createOscillator(),
      mg = A.createGain(),
      g = A.createGain();
    c.frequency.value = f;
    m.frequency.value = f * 3.5;
    mg.gain.setValueAtTime(f * 2.2, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur);
    m.connect(mg);
    mg.connect(c.frequency);
    env(g, t, 0.004, peak, dur);
    c.connect(g);
    out(g, true);
    c.start(t);
    m.start(t);
    c.stop(t + dur + 0.1);
    m.stop(t + dur + 0.1);
    osc('sine', f * 2.76, t, 0.003, peak * 0.25, dur * 0.5, true);
  };
  const pluck = (f: number, t: number, peak: number, dark?: boolean) => {
    const o = A.createOscillator(),
      fl = A.createBiquadFilter(),
      g = A.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    fl.type = 'lowpass';
    fl.frequency.setValueAtTime(dark ? 900 : 5200, t);
    fl.frequency.exponentialRampToValueAtTime(dark ? 300 : 900, t + 0.25);
    env(g, t, 0.004, peak, dark ? 0.18 : 0.32);
    o.connect(fl);
    fl.connect(g);
    out(g, !dark);
    o.start(t);
    o.stop(t + 0.5);
  };
  const noise = (
    t: number,
    dur: number,
    f0: number,
    f1: number,
    peak: number,
    type: BiquadFilterType = 'bandpass',
    q = 0.9,
  ) => {
    const len = Math.floor(A.sampleRate * dur),
      b = A.createBuffer(1, len, A.sampleRate),
      d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = A.createBufferSource();
    s.buffer = b;
    const fl = A.createBiquadFilter();
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = A.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl);
    fl.connect(g);
    out(g, true);
    s.start(t);
    s.stop(t + dur + 0.02);
  };
  const sub = (t: number, f0: number, f1: number, dur: number, peak: number) => {
    const o = A.createOscillator(),
      g = A.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.005, peak, dur);
    o.connect(g);
    out(g, false);
    o.start(t);
    o.stop(t + dur + 0.05);
  };
  const click = (t: number, peak: number) => noise(t, 0.03, 3000, 6000, peak, 'highpass', 0.5);
  const pad = (fs: number[], t: number, dur: number, peak: number) =>
    fs.forEach((f) => {
      const o = A.createOscillator(),
        o2 = A.createOscillator(),
        fl = A.createBiquadFilter(),
        g = A.createGain();
      o.type = 'sawtooth';
      o2.type = 'sawtooth';
      o.frequency.value = f;
      o2.frequency.value = f * 1.006;
      fl.type = 'lowpass';
      fl.frequency.value = 1400;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(fl);
      o2.connect(fl);
      fl.connect(g);
      out(g, true);
      o.start(t);
      o2.start(t);
      o.stop(t + dur + 0.05);
      o2.stop(t + dur + 0.05);
    });
  const stab = (fs: number[], t: number, peak: number, dur: number) =>
    fs.forEach((f) => {
      const o = A.createOscillator(),
        fl = A.createBiquadFilter(),
        g = A.createGain();
      o.type = 'sawtooth';
      o.frequency.value = f;
      fl.type = 'lowpass';
      fl.frequency.setValueAtTime(5000, t);
      fl.frequency.exponentialRampToValueAtTime(500, t + dur * 0.85);
      env(g, t, 0.005, peak, dur);
      o.connect(fl);
      fl.connect(g);
      out(g, true);
      o.start(t);
      o.stop(t + dur + 0.1);
    });
  /* ---- the crowd: a room of voices made from noise (no recordings, like every other cue) ---- */
  let crowdNoise: AudioBuffer | null = null;
  const noiseSource = () => {
    if (!crowdNoise) {
      const len = A.sampleRate * 2;
      crowdNoise = A.createBuffer(1, len, A.sampleRate);
      const d = crowdNoise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = A.createBufferSource();
    s.buffer = crowdNoise;
    s.loop = true;
    s.loopStart = Math.random();
    return s;
  };
  /** a swell of crowd noise in one band: rises, moves about, and dies away */
  const roar = (t: number, dur: number, f: number, peak: number, q = 1.1) => {
    const s = noiseSource(),
      fl = A.createBiquadFilter(),
      g = A.createGain();
    fl.type = 'bandpass';
    fl.frequency.value = f;
    fl.Q.value = q;
    const steps = 24,
      curve = new Float32Array(steps);
    for (let i = 0; i < steps; i++) {
      const x = i / (steps - 1);
      const shape = Math.min(1, x / 0.12) * (x > 0.7 ? Math.pow((1 - x) / 0.3, 1.6) : 1);
      curve[i] = Math.max(0.0001, peak * shape * (0.72 + Math.random() * 0.28));
    }
    /* a curve may not overlap any other automation on the same gain, so the start level is the plain value */
    g.gain.value = 0.0001;
    g.gain.setValueCurveAtTime(curve, t, dur);
    s.connect(fl);
    fl.connect(g);
    out(g, true);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  };
  /** one voice in the crowd: a vowel sung on a glide (up for a "woo", down for a "boo") */
  const voice = (t: number, dur: number, f0: number, f1: number, formant: number, peak: number) => {
    const o = A.createOscillator(),
      vib = A.createOscillator(),
      vg = A.createGain(),
      fl = A.createBiquadFilter(),
      g = A.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    vib.frequency.value = 4.5 + Math.random() * 2;
    vg.gain.value = f0 * 0.025;
    vib.connect(vg);
    vg.connect(o.frequency);
    fl.type = 'bandpass';
    fl.frequency.value = formant;
    fl.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.25, dur * 0.3));
    g.gain.setValueAtTime(peak, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl);
    fl.connect(g);
    out(g, true);
    o.start(t);
    vib.start(t);
    o.stop(t + dur + 0.05);
    vib.stop(t + dur + 0.05);
  };
  /** one pair of hands */
  const clap = (t: number, peak: number) => {
    const s = noiseSource(),
      fl = A.createBiquadFilter(),
      g = A.createGain();
    fl.type = 'bandpass';
    fl.frequency.value = 1100 + Math.random() * 900;
    fl.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    s.connect(fl);
    fl.connect(g);
    out(g, false);
    s.start(t, Math.random());
    s.stop(t + 0.08);
  };
  const cheer = (t: number) => {
    const dur = 5;
    [420, 780, 1300, 2100, 3200].forEach((f, i) => roar(t, dur, f, [0.26, 0.32, 0.27, 0.17, 0.09][i]!));
    for (let i = 0; i < 14; i++) {
      const at = t + 0.15 + Math.random() * 3.6,
        base = 260 + Math.random() * 260;
      voice(at, 0.6 + Math.random() * 0.6, base, base * (1.5 + Math.random() * 0.5), 900 + Math.random() * 700, 0.05);
    }
    for (let i = 0; i < 110; i++) {
      const x = Math.random();
      clap(t + 0.2 + x * 4.3, 0.18 * (x < 0.8 ? 1 : (1 - x) / 0.2) * (0.5 + Math.random() * 0.5));
    }
  };
  const boo = (t: number) => {
    const dur = 2.8;
    roar(t, dur, 320, 0.17, 1.4);
    roar(t, dur, 600, 0.08, 1.4);
    for (let i = 0; i < 10; i++) {
      const at = t + Math.random() * 0.35,
        base = 105 + Math.random() * 75;
      voice(at, dur - 0.3 - Math.random() * 0.4, base, base * 0.82, 380 + Math.random() * 120, 0.1);
    }
  };

  const logo = (t: number, k = 1) => {
    [N.A4, N.D5, N.E5, N.A5].forEach((f, i) => {
      bell(f, t + i * 0.16, 0.16 * k, 0.9);
      pluck(f, t + i * 0.16, 0.1 * k);
    });
    pad([N.D4, N.Fs4, N.A4], t + 0.3, 2.1, 0.035 * k);
    bell(N.D6, t + 0.66, 0.08 * k, 1.8);
    sub(t + 0.48, 90, 45, 0.7, 0.35 * k);
  };

  const CUES: Record<SoundId, (t: number, step?: number) => void> = {
    S0: (t) => logo(t),
    S1: (t) => {
      noise(t, 0.42, 350, 3200, 0.35, 'bandpass', 0.8);
      click(t + 0.32, 0.5);
      click(t + 0.37, 0.6);
      sub(t + 0.36, 120, 40, 0.45, 0.5);
      bell(N.A5, t + 0.4, 0.07, 0.8);
    },
    S1s: (t) => noise(t, 0.26, 600, 2600, 0.12, 'bandpass', 0.8),
    S2a: (t) => {
      osc('sine', N.D5, t, 0.003, 0.28, 0.12, true);
      click(t, 0.18);
    },
    S2b: (t) => {
      osc('sine', N.E5, t, 0.003, 0.28, 0.12, true);
      click(t, 0.18);
    },
    S2c: (t) => {
      osc('sine', N.Fs5, t, 0.003, 0.3, 0.12, true);
      click(t, 0.2);
    },
    S2go: (t) => {
      stab([N.D4, N.Fs4, N.A4, N.D5], t, 0.09, 0.7);
      sub(t, 110, 38, 0.6, 0.6);
      noise(t, 0.35, 5000, 1200, 0.25, 'bandpass', 0.6);
      bell(N.D6, t + 0.02, 0.08, 1.2);
    },
    S3: (t) => {
      [0, 0.42].forEach((o) =>
        [1, 2, 2.76, 5.4].forEach((r, i) =>
          osc('sine', 830 * r, t + o, 0.002, [0.22, 0.1, 0.08, 0.03][i]!, 1.6 - i * 0.3, true),
        ),
      );
      sub(t, 80, 40, 0.5, 0.4);
    },
    S4: (t) => {
      pluck(N.D5, t, 0.3);
      pluck(N.A5, t + 0.11, 0.32);
      bell(N.A6, t + 0.12, 0.05, 0.6);
    },
    S5: (t) => {
      sub(t, 140, 48, 0.35, 0.6);
      noise(t + 0.05, 0.55, 400, 4200, 0.14, 'lowpass', 0.7);
      bell(N.D5, t + 0.06, 0.06, 0.6);
    },
    S6: (t) => {
      sub(t, 90, 45, 0.3, 0.35);
      pluck(N.A3, t, 0.16, true);
    },
    S7: (t) => {
      pluck(N.A4, t, 0.22, true);
      pluck(N.D4, t + 0.2, 0.22, true);
      osc('sine', N.D3, t + 0.1, 0.3, 0.06, 1.0, true);
    },
    S8: (t, step) => pluck([N.D5, N.E5, N.Fs5, N.A5, N.B5][Math.max(0, Math.min(4, (step ?? 1) - 1))]!, t, 0.26),
    S9: (t) => {
      sub(t, 62, 40, 0.22, 0.7);
      sub(t + 0.28, 58, 38, 0.26, 0.55);
    },
    S10: (t) => {
      noise(t, 0.6, 800, 9000, 0.2, 'highpass', 0.4);
      sub(t + 0.6, 130, 35, 0.7, 0.7);
      [N.D5, N.Fs5, N.A5, N.D6].forEach((f) => bell(f, t + 0.6, 0.06, 1.2));
    },
    S11t: (t) => pluck(N.A5, t, 0.18),
    S11o: (t) => pluck(N.D4, t, 0.16, true),
    S12: (t) => {
      for (let i = 0; i < 14; i++) sub(t + i * 0.045, 70, 60, 0.08, 0.18 + i * 0.015);
      sub(t + 0.25, 120, 36, 0.9, 0.7);
      logo(t + 0.3, 1.2);
      stab([N.D5, N.Fs5, N.A5], t + 1.0, 0.05, 2.4);
      for (let k2 = 0; k2 < 8; k2++) bell([N.D6, N.A5, N.Fs5][k2 % 3]! * 2, t + 0.8 + k2 * 0.12, 0.03, 0.5);
    },
    S13: (t) => {
      osc('sine', N.D5, t, 0.12, 0.08, 0.7, true);
      osc('sine', N.A4, t + 0.18, 0.12, 0.07, 0.7, true);
    },
    S14: (t) => {
      const bp = A.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1500;
      bp.Q.value = 2;
      bp.connect(fx);
      osc('square', 1200, t, 0.002, 0.06, 0.06, false, bp);
      osc('square', 1600, t + 0.08, 0.002, 0.06, 0.07, false, bp);
    },
    S15: (t) => cheer(t),
    S16: (t) => boo(t),
  };

  /* ---- the beds: B1 pre-show and walk-in · B2 break · B3 the tension layer ---- */
  let bedKind: BedId | null = null;
  let bedTimer: ReturnType<typeof setInterval> | null = null;
  let bedAt = 0;
  let bedStep = 0;
  const bo = (type: OscillatorType, f: number, t: number, a: number, peak: number, r: number) => {
    const o = A.createOscillator(),
      g = A.createGain();
    o.type = type;
    o.frequency.value = f;
    env(g, t, a, peak, r);
    o.connect(g);
    g.connect(bedBus);
    o.start(t);
    o.stop(t + a + r + 0.05);
  };
  const kick = (t: number, f0: number, f1: number, p: number) => {
    const o = A.createOscillator(),
      g = A.createGain();
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + 0.18);
    env(g, t, 0.003, p, 0.2);
    o.connect(g);
    g.connect(bedBus);
    o.start(t);
    o.stop(t + 0.3);
  };
  const hat = (t: number, p: number) => {
    const len = Math.floor(A.sampleRate * 0.04),
      b = A.createBuffer(1, len, A.sampleRate),
      d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = A.createBufferSource();
    s.buffer = b;
    const hp = A.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    const g = A.createGain();
    g.gain.value = p;
    s.connect(hp);
    hp.connect(g);
    g.connect(bedBus);
    s.start(t);
  };
  const schedBed = () => {
    if (!bedKind) return;
    const bpm = bedKind === 'B2' ? 90 : 120,
      spb = 60 / bpm / 2;
    while (bedAt < A.currentTime + 0.2) {
      const t = bedAt,
        s = bedStep % 16;
      if (bedKind === 'B1') {
        if (s % 4 === 0) kick(t, 110, 45, 0.35);
        if (s % 2 === 1) hat(t, 0.05);
        if (s === 0) [N.D4, N.Fs4, N.A4].forEach((f) => bo('triangle', f, t, 0.3, 0.035, 1.6));
        if (s === 8) [N.B4, N.D4, N.Fs4].forEach((f) => bo('triangle', f, t, 0.3, 0.03, 1.6));
      } else if (bedKind === 'B2') {
        if (s % 4 === 0) bo('sine', [N.D4, N.Fs4, N.A4, N.E4][(s / 4) | 0]!, t, 0.02, 0.07, 0.9);
        if (s === 0) [N.D3, N.A3].forEach((f) => bo('triangle', f, t, 0.6, 0.05, 3.2));
      } else {
        if (s % 4 === 0) kick(t, 62, 40, 0.5);
        if (s % 4 === 1) kick(t, 58, 40, 0.32);
        bo('square', N.D6, t, 0.001, 0.012, 0.04);
      }
      bedAt += spb;
      bedStep++;
    }
  };
  const stopBed = () => {
    if (bedTimer) clearInterval(bedTimer);
    bedTimer = null;
    if (bedKind) note(bedKind, 'bed off');
    bedKind = null;
  };

  return {
    play(id, o = {}) {
      if (!MANIFEST[id]) return false;
      const now = performance.now();
      if (killed) {
        note(id, 'muted');
        return false;
      }
      if (!P0[id] && !o.force) {
        if (now - lastSting < 2000) {
          note(id, 'dropped · 2 s spacing (R257)');
          return false;
        }
        minute = minute.filter((x) => now - x < 60_000);
        if (o.inRound && minute.length >= 6) {
          note(id, 'dropped · 6 a minute (R257)');
          return false;
        }
        minute.push(now);
        lastSting = now;
      }
      if (A.state === 'suspended') void A.resume();
      try {
        CUES[id](A.currentTime + 0.02, o.step);
      } catch {
        return false;
      }
      note(id, 'played');
      return true;
    },
    bed(kind) {
      const want = killed ? null : kind;
      if (bedKind === want) return;
      stopBed();
      if (!want) return;
      if (A.state === 'suspended') void A.resume();
      bedKind = want;
      bedAt = A.currentTime + 0.05;
      bedStep = 0;
      bedTimer = setInterval(schedBed, 50);
      note(want, 'bed on');
    },
    duck(on) {
      talking = on;
      setGains();
    },
    kill(on) {
      killed = on;
      if (on) stopBed();
      setGains();
      note('S0', on ? 'KILL-ALL · effects and beds silent' : 'kill-all released');
    },
    setLevel(v) {
      master.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), A.currentTime, 0.05);
    },
    wake() {
      if (A.state === 'suspended') void A.resume();
    },
    get state() {
      return A.state as 'running' | 'suspended' | 'closed';
    },
    get log() {
      return log;
    },
    close() {
      stopBed();
      void A.close();
    },
  };
}

/* ---------------- what the show's state calls for ---------------- */

export interface SoundHit {
  id: SoundId;
  /** ms after the cue arrives (the reveal ticks come one by one) */
  delay?: number;
  inRound?: boolean;
  step?: number;
}

/** the sound a cue calls for (V7: sounds are cued by what happens, never by numbers). `field`: how many traders played
 *  the final, so a solo show's champion is cheered and nobody is booed. */
export function soundsForCue(c: Cue, field = 1): SoundHit[] {
  switch (c.kind) {
    case 'title':
      return [{ id: 'S0' }];
    case 'bell':
      return [{ id: 'S2go' }];
    case 'time':
      return [{ id: 'S3' }];
    case 'result':
      /* the reveal: a tick per trader in rank order, bright for through, dark for out (R257 P0) */
      return c.data.rows
        .slice(0, 8)
        .map((r, i) => ({ id: r.through ? 'S11t' : 'S11o', delay: 700 + i * 520 }) as SoundHit);
    case 'champion':
      /* the fanfare, the crowd on its feet for five seconds, and a boo as the rest of the field comes on the card */
      return [{ id: 'S12' }, { id: 'S15' }, ...(field > 1 ? [{ id: 'S16', delay: CHAMP_REST_MS } as SoundHit] : [])];
    case 'lead':
      return [{ id: 'S4', inRound: true }];
    case 'bank':
      return [{ id: 'S5', inRound: true }];
    case 'out':
      return [{ id: 'S7', inRound: true }];
    case 'stopped':
      return [{ id: c.data.why === 'take' ? 'S5' : 'S7', inRound: true }];
    case 'combo':
      return [{ id: 'S8', inRound: true }];
    case 'comeback':
      return [{ id: 'S10', inRound: true }];
    case 'photoFinish':
      return [{ id: 'S9', inRound: true }];
    case 'lastMinute':
      return [{ id: 'S1' }];
    case 'hold':
      return [{ id: 'S13' }];
    case 'terminal':
      return [{ id: 'S14', inRound: true }];
    case 'floor':
      return [{ id: 'S14', inRound: true }];
    case 'moment':
      return c.data.moment === 'podium'
        ? [{ id: 'S12' }]
        : c.data.moment === 'trade'
          ? [{ id: 'S5' }]
          : [{ id: 'S1s' }];
    case 'card':
      /* the caller's line: a soft marker when a colour visit starts; the cut-line cards carry the cut-line thud */
      return [{ id: c.data.card === 'ended' || c.data.card === 'duel' ? 'S9' : 'S14', inRound: true }];
    case 'standings':
      return [{ id: 'S1s', inRound: true }];
    default:
      return [];
  }
}

/** the countdown's tick for the whole seconds left before the bell (3, 2, 1), null in between */
export function tickFor(secondsLeft: number): SoundId | null {
  return secondsLeft === 3 ? 'S2a' : secondsLeft === 2 ? 'S2b' : secondsLeft === 1 ? 'S2c' : null;
}

/** the bed under a moment of the show */
export function bedFor(kind: string, leftMs: number | null): BedId | null {
  if (kind === 'idle' || kind === 'pre') return 'B1';
  if (kind === 'break') return 'B2';
  if (kind === 'round' && leftMs != null && leftMs > 0 && leftMs <= 60_000) return 'B3';
  return null;
}
