'use client';
// The bell's countdown, for the host and for every trader in the room: when the host rings the bell the doors count down
// (15 s on the server's clock), and until it ends a full-screen count says so, with a tick for 3, 2 and 1 and a GO (V7's
// S2a, S2b, S2c, S2go). The GO is two letters so it sits inside the ring; the words "Trading is open" are the label. After a break it counts the last ten seconds to the next heat. Every number is the server's
// clock: the same second on every screen.
import { useEffect, useRef } from 'react';
import type { ClockState } from '@earnduel/contract';
import { useServerNow } from '@/components/guest/desk/panel-bits';
import { playSound, useSoundPref, type Listener } from '@/lib/sound';
import './bell-countdown.css';

const R = 46;
const C = 2 * Math.PI * R;
/** how long the GO stays on screen after the round opens */
const GO_MS = 1_400;
const FULL_PRE = 15_000;

export function BellCountdown({ clock, offset, who }: { clock: ClockState | null; offset: number; who: Listener }) {
  const now = useServerNow(offset, 100);
  const [sound, setSound] = useSoundPref(who);
  const kind = clock?.segment.kind ?? null;
  const left = clock && clock.endsAt != null && !clock.paused ? clock.endsAt - now : null;
  const counting =
    (kind === 'pre' && left != null && left > -300) || (kind === 'break' && left != null && left > 0 && left <= 10_000);
  const secs = left != null ? Math.max(1, Math.ceil(left / 1000)) : null;
  const go =
    kind === 'round' && clock?.startedAt != null && now - clock.startedAt >= 0 && now - clock.startedAt < GO_MS;

  /* a tick for 3, 2, 1, once each; the GO when the round opens */
  const last = useRef<number | null>(null);
  const went = useRef<number | null>(null);
  useEffect(() => {
    if (!counting || secs == null) {
      last.current = null;
      return;
    }
    if (secs !== last.current) {
      last.current = secs;
      const id = secs === 3 ? 'S2a' : secs === 2 ? 'S2b' : secs === 1 ? 'S2c' : null;
      if (id) playSound(who, id);
    }
  }, [counting, secs, who]);
  useEffect(() => {
    if (!go || clock?.startedAt == null) return;
    if (went.current === clock.startedAt) return;
    went.current = clock.startedAt;
    playSound(who, 'S2go');
  }, [go, clock?.startedAt, who]);

  if (!counting && !go) return null;
  const tone = go ? 'go' : secs != null && secs <= 3 ? 'amber' : '';
  const total = kind === 'break' ? 10_000 : FULL_PRE;
  const frac = go ? 1 : left != null ? Math.max(0, Math.min(1, left / total)) : 0;
  const label = go
    ? 'Trading is open'
    : kind === 'break'
      ? 'The next heat starts in'
      : (clock?.segment.label ? `${clock.segment.label} · ` : '') + 'Round one starts in';
  return (
    <div
      className="bc"
      data-tone={tone}
      role="alert"
      aria-live="assertive"
      aria-label={go ? 'Trading is open' : `${secs} seconds to the bell`}
    >
      <i className="bc-bar" aria-hidden>
        <b style={{ width: `${Math.round(frac * 100)}%` }} />
      </i>
      <div className="bc-card">
        <span className="bc-kick">{label}</span>
        <div className="bc-ring">
          <svg viewBox="0 0 100 100" aria-hidden>
            <circle className="track" cx="50" cy="50" r={R} fill="none" strokeWidth="3" />
            <circle
              className="arc"
              cx="50"
              cy="50"
              r={R}
              fill="none"
              strokeWidth="3"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - frac)}
            />
          </svg>
          <span key={go ? 'go' : secs} className="bc-n">
            {go ? 'GO' : secs}
          </span>
        </div>
        <p className="bc-sub">
          {go
            ? 'Every trader is live. The clock is running.'
            : who === 'host'
              ? 'Every trader in the room sees this count. The round opens when it reaches zero.'
              : 'Get ready: your desk opens the moment this reaches zero.'}
        </p>
        <p className="bc-get">{go ? 'Trading is open' : who === 'host' ? 'Everyone sees this' : 'Get ready'}</p>
        <button type="button" className="bc-sound" aria-pressed={sound} onClick={() => setSound(!sound)}>
          {sound ? 'Sound on' : 'Sound off'}
        </button>
      </div>
    </div>
  );
}
