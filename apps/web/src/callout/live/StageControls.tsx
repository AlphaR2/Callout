'use client';
import { WATCH } from '../core/show';
import { go, UI } from '../core/ui';
import { useBus } from '../react/hooks';
import type { Show } from '../types/show';
import { Icon } from '../ui/Icon';
import { Camera, CameraOff, Mic, MicOff } from 'lucide-react';
import { SEAMS } from '../seams';
import { ShowChatRow } from './chat/ShowChatRow';

export interface ShowChipsProps {
  /** The show whose page these chips sit on: its chip is the lit one. */
  show: Show;
}
/**
 * The show chips of the widest layout: one per running show, the page's own show lit. Tapping one scrolls the feed
 * to that show. Prototype: `showChips()` and the `show` click in `ctl()`.
 */
export function ShowChips({ show }: ShowChipsProps) {
  return (
    <div className="wshows">
      {WATCH.shows.map((s, k) => (
        <button key={k} className={s === show ? 'on' : ''} data-a="show" data-k={k} onClick={() => { const t = WATCH.shows[k]; if (t) t.showMe(); }}><i />{s.cfg.title}</button>
      ))}
    </div>
  );
}

export interface StageControlsProps {
  /** The show these controls belong to. */
  show: Show;
}
/**
 * The control row under a show's stage (`.wctl`): "Your screen" while you are seated in this show, then the show
 * chips on the widest layout or the chat ticker and Panta button (`ShowChatRow`) on the phone and the rail layout,
 * and the 16:9 full-screen button. Hidden by the stylesheet in full screen and when the phone is sideways.
 * Prototype: `ctl()`, `showChips()`. Events: live, mode, room, bout, ui.
 */
export function StageControls({ show }: StageControlsProps) {
  useBus('live', 'mode', 'room', 'bout', 'ui', 'camera');
  const me = show.alive().some((x) => x.you && !x.out) && show.mineNow();
  const cam = SEAMS.camera ? SEAMS.camera.state() : null;
  return (
    <div className="wctl">
      {me ? (
        <button className="btn" data-a="screen" style={{ flex: '0 0 auto' }} onClick={() => go('trade')}>
          <Icon name="trade" size={16} />
          Your screen
        </button>
      ) : null}
      {/* your camera and mic in a real bout: EarnDuel's seat camera, manual on and off (added by the main app, seams.ts) */}
      {me && cam && cam.ready ? (
        <button
          className="btn quiet icon"
          data-a="cam"
          aria-pressed={cam.cam}
          aria-label={cam.cam ? 'Turn your camera off' : 'Turn your camera on'}
          onClick={() => SEAMS.camera?.toggleCam()}
        >
          {cam.cam ? <Camera size={16} /> : <CameraOff size={16} />}
        </button>
      ) : null}
      {me && cam && cam.ready ? (
        <button
          className="btn quiet icon"
          data-a="mic"
          aria-pressed={cam.mic}
          aria-label={cam.mic ? 'Mute your microphone' : 'Turn your microphone on'}
          onClick={() => SEAMS.camera?.toggleMic()}
        >
          {cam.mic ? <Mic size={16} /> : <MicOff size={16} />}
        </button>
      ) : null}
      {UI.mode === 'l' ? <ShowChips show={show} /> : <ShowChatRow show={show} />}
      <button className="btn quiet icon" data-a="full" aria-label="Watch in 16:9" onClick={() => show.setFull(true)}><Icon name="expand" size={16} /></button>
    </div>
  );
}

export interface PickHintProps {
  /** The show whose seats can be backed. */
  show: Show;
}
/**
 * The hint over the bottom of the stage while you are choosing a trader to back (`show.S.picking`): tap a seat cell
 * to back them, or the cross to cancel. Hidden otherwise. It sits inside the stage box, not in the control row.
 * Prototype: `pickHint()` and `#wPick`. Events: live.
 */
export function PickHint({ show }: PickHintProps) {
  useBus('live');
  const on = show.S.picking;
  return (
    <div className="wpick wPick" hidden={!on}>
      {on ? (
        <>
          <Icon name="you" size={16} /><span>Tap a trader on the tape to <b>back</b> them for this bout.</span><span className="sp" />
          <button className="xb" aria-label="Cancel" onClick={() => show.cancelPick()}><Icon name="x" size={14} /></button>
        </>
      ) : null}
    </div>
  );
}
