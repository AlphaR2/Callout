'use client';
import { Icon } from '../ui/Icon';
import { Sheet, SheetHead } from '../ui/Sheet';
import { initials } from '../core/calls';
import { agoTxt } from '../core/format';
import { YOU, inviteAccept, inviteDecline, noteAct } from '../core/you';
import { ST } from '../core/state';
import { useBus } from '../react/hooks';
import { SEAMS } from '../seams';

/** The list inside the notifications sheet. Mounted only while the sheet is open. */
/** our server: this invite's answer is on its way (28 Nov 2026) */
const busy = (id: number, accept: boolean): boolean => {
  const p = SEAMS.bouts?.pending();
  return !!p && p.k === 'reply' && p.id === id && p.accept === accept;
};

function NotesBody() {
  useBus('you', 'bout');
  /* our server: the invites from when the sheet opened, as they are now (an answered one drops out) */
  const inv = SEAMS.bouts ? YOU.invites.flatMap((v) => ST.invites.filter((x) => x.id === v.id)) : YOU.invites, rest = YOU.notes, any = inv.length > 0 || rest.length > 0, now = Date.now();
  return (
    <>
      <SheetHead title="Notifications" sub={any ? '' : 'Nothing new'} />
      <div className="nt-l">
        {inv.length ? <div className="h-sec">Bout invites</div> : null}
        {inv.map((v) => (
          <div className="nt inv" key={'i' + v.id}>
            <span className="av s">{initials(v.f.n)}</span>
            <div className="m">
              <b>@{v.f.h} called you out</b>
              <small>{v.market || 'Any market'} · {v.rounds} round{v.rounds > 1 ? 's' : ''} · {agoTxt(now - v.t)}</small>
              {v.msg ? <q>{v.msg}</q> : null}
              <div className="btns">
                <button className="btn sm quiet" data-n="no" data-i={v.id} disabled={!!SEAMS.bouts?.pending()} onClick={() => inviteDecline(v)}>{busy(v.id, false) ? 'Declining…' : 'Decline'}</button>
                <button className="btn sm ghost" data-n="yes" data-i={v.id} disabled={!!SEAMS.bouts?.pending()} onClick={() => inviteAccept(v)}>{busy(v.id, true) ? 'Joining…' : 'Accept'}</button>
              </div>
            </div>
          </div>
        ))}
        {rest.length ? <div className="h-sec">Recent</div> : null}
        {rest.map((m) => (
          <div className="nt" key={m.id}>
            <span className={'g ' + (m.tone === 'dn' ? 'no' : m.tone === 'up' || m.tone === 'ok' ? 'ok' : '')}><Icon name={m.tone === 'dn' ? 'arrowDown' : m.tone === 'live' ? 'live' : 'check'} size={13} /></span>
            <div className="m">
              <b>{m.title}</b>
              <small>{agoTxt(now - m.t)}</small>
              {m.html != null ? <p dangerouslySetInnerHTML={{ __html: m.html }} /> : <p>{m.text}</p>}
              {m.actions && m.actions.length ? (
                <div className="btns">{m.actions.map((x, i) => <button className="btn sm ghost" data-na={m.id} data-ai={i} key={i} onClick={() => noteAct(m, i)}>{x.label}</button>)}</div>
              ) : null}
            </div>
          </div>
        ))}
        {any ? null : <div className="empty">Invites, fills, stops and results will show here.</div>}
      </div>
    </>
  );
}
/**
 * The notifications sheet (`#shNotes`), opened from the bell on You: bout invites you can accept or decline, then
 * the newest 20 things Callout told you (fills, stops, results, friends joining), newest first, each with its
 * tone, how long ago, and its action buttons. A button closes the sheet and runs its action.
 * Opening the sheet marks everything seen, which clears the bell.
 * Prototype: `openNotes` (ui2.js). Events: ui (open and close), you.
 */
export function NotesSheet() {
  return <Sheet id="shNotes"><NotesBody /></Sheet>;
}
