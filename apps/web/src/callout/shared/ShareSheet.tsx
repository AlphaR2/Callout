'use client';
import { useEffect, useRef, useState } from 'react';
import { money, sgnPct, sgnUsd, short } from '../core/format';
import { SHARE, SHARE_DESTS, SHARE_N, canShareNative, shareCopy, shareFull, shareNative } from '../core/share';
import { toast } from '../core/ui';
import { useBus } from '../react/hooks';
import type { ShareCard, ShareContent } from '../types/ticket';
import { Html, ShareIcon } from '../ui/Icon';
import { Sheet, SheetHead } from '../ui/Sheet';
import { SEAMS } from '../seams'; /* the main app's server (seams.ts) */

/** The preview of what goes out: one of your trades, a call, or markup another part of the library built. */
function Card({ card }: { card: ShareCard | string | null | undefined }) {
  if (!card) return null;
  if (typeof card === 'string') return <Html as="div" html={card} style={{ display: 'contents' }} />;
  if (card.kind === 'trade') {
    const ud = card.v >= 0 ? 'up' : 'dn';
    return (
      <div className="tcard">
        <div className="row"><span className={'lbl ' + ud} style={{ color: 'inherit' }}>{card.side} {card.sym}/USDT</span><span className="sp" /><span className="lbl f">@you · paper</span></div>
        <div className={'big ' + ud}>{sgnPct(card.pct)}</div>
        <div className="mono mut" style={{ fontSize: 13 }}>{sgnUsd(card.v)} on {money(card.usd)} · open {card.ago}</div>
        <div className="inner">
          <div className="kv">
            <div><small>Entry</small><b>{short(card.entry)}</b></div>
            <div><small>Now</small><b>{short(card.px)}</b></div>
            <div><small>Take</small><b className="up">{card.tp ? short(card.tp) : '–'}</b></div>
            <div><small>Stop</small><b className="dn">{card.sl ? short(card.sl) : '–'}</b></div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="shr-card">
      <span className="av" style={{ background: card.col, color: '#0B0C0E' }}>{card.ini}</span>
      <span className="m">
        <b>{card.title}</b>
        <small>{card.name} · {card.pair}{card.side ? <> · <span className={card.side === 'long' ? 'up' : 'dn'}>{card.side}</span></> : null}{card.entry ? ` from ${short(card.entry)}` : ''}</small>
      </span>
      {card.status ? <span className="tag q">{card.status}</span> : null}
    </div>
  );
}

/** Everything inside the sheet for one share. Keyed by the share, so each one starts with its own caption. */
function ShareBody({ o }: { o: ShareContent }) {
  const [text, setText] = useState(o.text);
  const ta = useRef<HTMLTextAreaElement>(null);
  /* the caller wires up whatever its `extra` markup added, once it is in the page */
  useEffect(() => {
    const sheet = ta.current ? ta.current.closest<HTMLElement>('.sheet') : null;
    if (o.after && sheet) o.after(sheet);
  }, [o]);
  const cur = text.trim();
  const copy = async (): Promise<void> => {
    if (await shareCopy(cur, o.link)) return;
    const t = ta.current, full = shareFull(cur, o.link);
    if (t) { t.value = full; t.focus(); t.select(); }
    setText(full);
  };
  return (
    <>
      <SheetHead title={o.title} sub={o.sub || ''} />
      <Card card={o.card} />
      <textarea className="ta" id="shrTxt" ref={ta} rows={o.rows || 3} maxLength={280} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="shr-row">
        {SHARE_DESTS.map((d) => (
          <a key={d.k} className="shr-d" data-d={d.k} href={d.href(cur, o.link)} target="_blank" rel="noopener" onClick={() => toast(`Opening ${d.label}`)}>
            <i><ShareIcon k={d.k} /></i><small>{d.label}</small>
          </a>
        ))}
        <button className="shr-d" id="shrCopy" onClick={() => { void copy(); }}><i><ShareIcon k="link" /></i><small>Copy link</small></button>
        {canShareNative() ? <button className="shr-d" id="shrMore" onClick={() => { void shareNative(o, cur); }}><i><ShareIcon k="more" /></i><small>More</small></button> : null}
      </div>
      <div className="shr-url mono"><span>{o.link}</span></div>
      {o.extra ? <Html as="div" html={o.extra} style={{ display: 'contents' }} /> : null}
      <div className="risk">
        {SEAMS.market ? 'Paper money · live prices · not advice' : 'Paper money · simulated prices · not advice'}
      </div>
    </>
  );
}

/**
 * The share sheet (`#shShare`), one for every share in the app: a call, one of your trades or a solo session.
 * A preview card, a caption you can edit (`#shrTxt`, 280 characters), links that open X, Telegram and WhatsApp with
 * the caption and the address filled in (`.shr-d[data-d]`), Copy link (`#shrCopy`) and, where the browser has its
 * own share sheet, More (`#shrMore`). Open it with `shareTo(...)`, `shareCall(call)` or `openShare(position)` from
 * core/share.
 * Prototype: `shareTo(o)` in ui2.js. Events: ui (through `Sheet`), share.
 */
export function ShareSheet() {
  useBus('share');
  return <Sheet id="shShare">{SHARE ? <ShareBody key={SHARE_N} o={SHARE} /> : null}</Sheet>;
}
