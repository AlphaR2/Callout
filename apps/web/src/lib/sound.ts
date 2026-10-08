'use client';
// The sound a person in the room hears (the host's console, a trader's desk): the countdown's ticks, the GO, the closing
// bell, a trader's own sounds. One engine for the page (V7's palette, packages/stage/src/sound.ts); a browser only lets
// it make noise after a click or a key, so it is made and woken on the first one. A trader hears it by default; the host
// does not (a speaker next to a live microphone feeds the sound back in, as V7 found), and either may turn it on or off.
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { createSound, type PlayOptions, type ShowSound, type SoundId } from '@earnduel/stage';

export type Listener = 'host' | 'player';
const KEY = (who: Listener) => `earnduel.sound.${who}`;
const DEFAULT: Record<Listener, boolean> = { host: false, player: true };

let engine: ShowSound | null = null;
const ensure = () => (typeof window === 'undefined' ? null : (engine ??= createSound()));

export const soundWanted = (who: Listener): boolean => {
  try {
    const v = localStorage.getItem(KEY(who));
    return v == null ? DEFAULT[who] : v === '1';
  } catch {
    return DEFAULT[who];
  }
};
/** wake the engine (a click or a key made this call): browsers keep audio asleep until then. Makes no sound. */
export function armSound() {
  ensure()?.wake();
}
export function playSound(who: Listener, id: SoundId, o?: PlayOptions): boolean {
  if (!soundWanted(who)) return false;
  return ensure()?.play(id, o) ?? false;
}

/* the choice, as a tiny store so every toggle on the page agrees and a server render reads the default */
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** the toggle on a screen: whether this person hears the show's sounds, and a way to change it */
export function useSoundPref(who: Listener): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    subscribe,
    () => soundWanted(who),
    () => DEFAULT[who],
  );
  const set = useCallback(
    (v: boolean) => {
      try {
        localStorage.setItem(KEY(who), v ? '1' : '0');
      } catch {
        /* storage may be blocked: the choice lasts until the page closes */
      }
      if (v) armSound();
      listeners.forEach((fn) => fn());
    },
    [who],
  );
  return [on, set];
}

/** call once at the root: the first click or key wakes the sound */
export function useArmSoundOnGesture() {
  useEffect(() => {
    const wake = () => armSound();
    addEventListener('pointerdown', wake, { once: true });
    addEventListener('keydown', wake, { once: true });
    return () => {
      removeEventListener('pointerdown', wake);
      removeEventListener('keydown', wake);
    };
  }, []);
}
