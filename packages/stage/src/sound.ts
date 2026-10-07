// The show's sounds (V7 R253–R258): short cues on state changes, never on numbers. Synthesised with Web Audio, through
// one bus with a compressor and a gain set for about −16 LUFS integrated on a typical show, so the program's loudness is
// steady whatever the cue. Browser only: the /stage page plays them, and Egress records them with the picture.
export type SoundCue = 'bell' | 'roundEnd' | 'lead' | 'lock' | 'alert' | 'result';

export interface ShowSound {
  cue(name: SoundCue): void;
  setMuted(m: boolean): void;
  close(): void;
}

/** the bus level for about −16 LUFS with these cues (measured on the V7 cue set, R258) */
const BUS_GAIN = 0.36;

export function createSound(): ShowSound | null {
  const Ctx =
    typeof window !== 'undefined'
      ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
      : undefined;
  if (!Ctx) return null;
  const ac = new Ctx();
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 4;
  comp.attack.value = 0.003;
  comp.release.value = 0.25;
  const bus = ac.createGain();
  bus.gain.value = BUS_GAIN;
  comp.connect(bus).connect(ac.destination);
  let muted = false;

  function tone(freq: number, at: number, dur: number, type: OscillatorType, peak: number) {
    const o = ac.createOscillator(),
      g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(comp);
    o.start(at);
    o.stop(at + dur + 0.05);
  }
  /** a struck bell: a fundamental and inharmonic partials with their own decays */
  function bellAt(at: number, f: number) {
    [
      [1, 0.5, 2.4],
      [2.76, 0.22, 1.4],
      [5.4, 0.1, 0.8],
      [8.93, 0.05, 0.5],
    ].forEach(([k, p, d]) => tone(f * k!, at, d!, 'sine', p!));
  }

  return {
    cue(name) {
      if (muted) return;
      if (ac.state === 'suspended') void ac.resume();
      const t = ac.currentTime + 0.02;
      switch (name) {
        case 'bell':
          bellAt(t, 523.25);
          break;
        case 'roundEnd':
          bellAt(t, 392);
          bellAt(t + 0.35, 392);
          break;
        case 'lead':
          tone(659.25, t, 0.18, 'triangle', 0.3);
          tone(987.77, t + 0.09, 0.28, 'triangle', 0.26);
          break;
        case 'lock':
          tone(220, t, 0.4, 'sawtooth', 0.12);
          tone(196, t + 0.12, 0.5, 'sawtooth', 0.1);
          break;
        case 'alert':
          tone(880, t, 0.12, 'sine', 0.24);
          break;
        case 'result':
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, t + i * 0.11, 0.9, 'triangle', 0.22));
          break;
      }
    },
    setMuted(m) {
      muted = m;
    },
    close() {
      void ac.close();
    },
  };
}

/** which sound a change of state calls for (state changes only, never numbers) */
export function soundFor(
  prev: { kind: string; leader: string | null; locked: number } | null,
  next: { kind: string; leader: string | null; locked: number },
): SoundCue | null {
  if (!prev) return null;
  if (prev.kind !== 'round' && next.kind === 'round') return 'bell';
  if (prev.kind === 'round' && next.kind === 'break') return 'roundEnd';
  if (prev.kind !== 'result' && next.kind === 'result') return 'result';
  if (next.locked > prev.locked) return 'lock';
  if (prev.leader && next.leader && prev.leader !== next.leader) return 'lead';
  return null;
}
