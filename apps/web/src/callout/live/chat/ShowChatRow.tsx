'use client';
import { colOf, lastLine, marketOf, openChat, openCount } from '../../core/predictions';
import { useBus } from '../../react/hooks';
import type { ChatMessage, ChatShow } from '../../types/predictions';
import { Icon } from '../../ui/Icon';

export interface ShowChatRowProps {
  /** The show this row sits under. */
  show: ChatShow;
}
/** The newest chat line as one line of ticker text: a coloured tag or handle, then the words. Prototype: `tickTxt(m)`. */
function TickText({ m }: { m: ChatMessage }) {
  if (m.mkt) { const k = marketOf(m.mkt); return <><b style={{ color: 'var(--brand-signal)' }}>ASKED</b>{' ' + (k ? k.q : '')}</>; }
  if (m.sys) return <><b style={{ color: m.col || '#A2A6B0' }}>{m.sys}</b>{' ' + m.txt}</>;
  const h = m.h || '';
  return <><b style={{ color: h === 'you' ? 'var(--brand-volt)' : colOf(h) }}>{'@' + h}</b>{' ' + m.txt}</>;
}
/**
 * The row under a show's stage on the phone: the newest chat line as a ticker (tap to open the chat), and the
 * Panta button with the number of open predictions (tap to open the chat on its predictions).
 * It renders the two buttons side by side with no wrapper, so the Live controls bar (`.wctl`) lays them out.
 * Prototype: `chatRow(sh)`, `tickTxt(m)`, `tickerPaint(sh)`, and the `chat` / `pred` clicks wired in watch.js `ctl()`. Events: chat.
 */
export function ShowChatRow({ show }: ShowChatRowProps) {
  useBus('chat');
  const n = openCount(show), last = lastLine(show);
  return (
    <>
      <button className="wchat" data-a="chat" onClick={() => openChat(show)}><Icon name="board" size={14} /><span className="t">{last ? <TickText m={last} /> : 'Say something'}</span></button>
      <button className="btn ghost wpred" data-a="pred" onClick={() => openChat(show, true)}>Panta{n ? <>{' '}<b>{n}</b></> : null}</button>
    </>
  );
}
