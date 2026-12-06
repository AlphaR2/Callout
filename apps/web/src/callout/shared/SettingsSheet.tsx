'use client';
import { Sheet, SheetHead } from '../ui/Sheet';
import { SET } from '../core/state';
import { SET_ROWS, resetAccount, setToggle, soundCheck } from '../core/you';
import { useBus } from '../react/hooks';
import { closeSheets } from '../core/ui';
import { Icon, type IconName } from '../ui/Icon';
import { SEAMS } from '../seams'; /* the main app's server (seams.ts) */
import type { Settings } from '../types/core';

/** The rows of the settings sheet. Mounted only while the sheet is open. */
function SettingsBody() {
  useBus('set');
  return (
    <>
      <SheetHead title="Settings" sub="Paper account · simulated prices" />
      {SET_ROWS.map(([k, t, s]) => (
        <button className="sw-row" data-k={k} key={k} onClick={() => setToggle(k)}>
          <span>{t}<small>{s}</small></span><i className={'sw ' + (SET[k] ? 'on' : '')} />
        </button>
      ))}
      <button className="sw-row" id="setSnd" onClick={() => { void soundCheck(); }}><span>Sound check<small>Plays a short clip and reports what happened</small></span></button>
      <button className="sw-row" id="setReset" onClick={resetAccount}><span>Reset paper account<small>Back to $10,000 with no trades</small></span></button>
    </>
  );
}

/* ---- with our server (added by the main app, decided 27 Nov 2026): the same settings, grouped, each row with its icon,
   plus your account. His sheet above stays as it was for his own build (and its parity check). ---- */

const ICON: Record<keyof Settings, IconName> = { voice: 'mic', tick: 'ticker', kronos: 'agent', vchart: 'rotate' };
const GROUPS: [string, (keyof Settings)[]][] = [
  ['Sound', ['voice', 'tick']],
  ['Chart', ['kronos', 'vchart']],
];

/** One row: its icon, its words, and on the right a switch or an arrow (a row that goes somewhere). */
function Row({
  id,
  icon,
  title,
  sub,
  on,
  go,
  danger,
  onClick,
}: {
  id?: string;
  icon: IconName;
  title: string;
  sub: string;
  on?: boolean;
  go?: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button className={'sw-row co-set-row' + (danger ? ' danger' : '')} id={id} onClick={onClick}>
      <span className="co-set-ic">
        <Icon name={icon} size={18} />
      </span>
      <span>
        {title}
        <small>{sub}</small>
      </span>
      {on !== undefined ? (
        <i className={'sw ' + (on ? 'on' : '')} />
      ) : go ? (
        <span className="co-set-go">
          <Icon name="arrowRight" size={14} />
        </span>
      ) : null}
    </button>
  );
}

function SettingsBodyServer() {
  useBus('set', 'you');
  const me = SEAMS.me;
  const rows = new Map(SET_ROWS.map(([k, t, s]) => [k, { t, s }]));
  return (
    <>
      <SheetHead
        title="Settings"
        sub={SEAMS.market ? 'Paper account · live prices' : 'Paper account · simulated prices'}
      />
      {GROUPS.map(([g, ks]) => (
        <div className="co-set-group" key={g}>
          <div className="co-set-h">{g}</div>
          {ks.map((k) => (
            <Row
              key={k}
              icon={ICON[k]}
              title={rows.get(k)!.t}
              sub={rows.get(k)!.s}
              on={!!SET[k]}
              onClick={() => setToggle(k)}
            />
          ))}
          {g === 'Sound' ? (
            <Row
              id="setSnd"
              icon="play"
              title="Sound check"
              sub="Plays a short clip"
              onClick={() => {
                void soundCheck();
              }}
            />
          ) : null}
        </div>
      ))}
      <div className="co-set-group">
        <div className="co-set-h">Paper account</div>
        <Row
          id="setReset"
          icon="replay"
          title="Reset paper account"
          sub="Back to $10,000 with no trades"
          onClick={resetAccount}
        />
      </div>
      {me ? (
        <div className="co-set-group">
          <div className="co-set-h">Account</div>
          <Row
            id="setProfile"
            icon="you"
            title="Profile"
            sub="Photo, name, handle, privacy"
            go
            onClick={me.profile}
          />
          <Row
            id="setWallet"
            icon="trade"
            title="Wallet"
            sub="For real-money questions, in USDC"
            go
            onClick={me.wallet}
          />
          <Row
            id="setPeople"
            icon="search"
            title="Find people"
            sub="Invite friends to a bout"
            go
            onClick={() => {
              closeSheets();
              SEAMS.me?.findPeople();
            }}
          />
          <Row
            id="setContests"
            icon="screen"
            title="Your bouts"
            sub="Contests you host or play"
            go
            onClick={me.contests}
          />
          <Row
            id="setOut"
            icon="back"
            title="Sign out"
            sub={me.handle ? `Signed in as @${me.handle}` : 'Sign out of Callout on this device'}
            danger
            onClick={() => {
              void SEAMS.me?.signOut();
            }}
          />
        </div>
      ) : null}
    </>
  );
}

/**
 * The settings sheet (`#shSettings`), opened from the gear on You: four switches (Voices, Scroll click, Zuby on
 * charts, Top-down chart) that take effect at once and are saved in the browser, a sound check that plays a short
 * clip and reports what happened, and a reset of the paper account to $10,000 with no trades. With our server the
 * same settings are grouped, with your account under them (the main app's addition).
 * Prototype: `openSettings` (ui2.js). Events: ui (open and close), set.
 */
export function SettingsSheet() {
  return <Sheet id="shSettings">{SEAMS.store ? <SettingsBodyServer /> : <SettingsBody />}</Sheet>;
}
