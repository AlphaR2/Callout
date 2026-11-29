'use client';
import { Icon } from '../ui/Icon';
import { YouActions } from './YouActions';
import { BOUT } from '../core/bouts';
import { money, sgnUsd } from '../core/format';
import { openNotes, openSettings, unseen, youEquity } from '../core/you';
import { useBus } from '../react/hooks';
import { SEAMS } from '../seams'; /* the main app's server (seams.ts) */
import { cf, dailyAmt, dailyDone, openWallet } from '../core/coins';
import { ST } from '../core/state';

const SQ = { width: 36, height: 36, borderRadius: 10 };
/**
 * The account header at the top of You: your avatar, which account is active (paper, or the bout account while
 * you are on air), equity, open profit and how many trades are live, the bell with the count of things you have
 * not seen (opens the notifications sheet) and the gear (opens settings).
 * Prototype: the `.y-top` block of `renderYou`, the header part of `paintYou`, and `paintBell` (ui2.js).
 * Events: tick, pos, post, you, bout.
 */
export function YouHeader() {
  useBus('tick', 'pos', 'post', 'you', 'bout', 'coins');
  const { eq, up, n } = youEquity(), bell = unseen(), on = !!BOUT.on;
  return (
    <div className="y-top">
      {/* with our server: no avatar here (Daniel, 29 Nov 2026): your picture is on the rail, which opens your account
          menu; his demo shows "YU" */}
      {SEAMS.me ? null : <span className="av l you">YU</span>}
      {SEAMS.points ? (
        /* with our server (29 Nov 2026): coins are the one balance, in front; the $10,000 is a practice account, smaller
           and tagged, so a new person does not read two balances (docs/CALLOUT.md) */
        <div className="y-bal">
          <div className="y-coin">
            <span className="lbl">Your coins</span>
            <span className="eq voltC" id="yCoinsEq">{cf(ST.pts)}</span>
          </div>
          <div className="yprac">
            <span className="lbl">{on ? 'This round' : <>Practice<span className="hm"> account</span></>} <span className={'tag ' + (on ? 'live' : 'q')}>{on ? 'On air' : 'Practice'}</span></span>
            <b id="yEq">{money(eq)}</b>
            <span id="ySub" className={up >= 0 ? 'up' : 'dn'}>{`${sgnUsd(up)} open · ${n} live`}</span>
          </div>
        </div>
      ) : (
      <div>
        <span className="lbl">{on ? 'Bout account' : 'Paper account'} <span className={'tag ' + (on ? 'live' : 'q')} style={{ marginLeft: 4 }}>{on ? 'On air' : 'Paper'}</span></span>
        <div className="eq" id="yEq">{money(eq)}</div>
        <span id="ySub" className={up >= 0 ? 'up' : 'dn'}>{`${sgnUsd(up)} open · ${n} live`}</span>
      </div>
      )}
      <span className="sp" />
      {SEAMS.me ? (
        /* the bell and gear, with Solo and New bout under them, on the right of the box */
        <div className="y-side">
          <div className="y-ic">
      <button className="xb ybell" id="yBell" aria-label="Notifications" style={SQ} onClick={openNotes}>
        <Icon name="bell" size={18} /><i className="bdot" id="yBellN" hidden={!bell}>{bell > 9 ? '9+' : String(bell)}</i>
      </button>
      <button className="xb" id="ySet" aria-label="Settings" style={SQ} onClick={openSettings}><Icon name="gear" size={18} /></button>
          </div>
          <YouActions />
        </div>
      ) : (
        <>
      <button className="xb ybell" id="yBell" aria-label="Notifications" style={SQ} onClick={openNotes}>
        <Icon name="bell" size={18} /><i className="bdot" id="yBellN" hidden={!bell}>{bell > 9 ? '9+' : String(bell)}</i>
      </button>
      <button className="xb" id="ySet" aria-label="Settings" style={SQ} onClick={openSettings}><Icon name="gear" size={18} /></button>
        </>
      )}
    </div>
  );
}
