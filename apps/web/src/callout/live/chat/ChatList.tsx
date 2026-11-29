'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { on } from '../../core/bus';
import { chatOf, colOf, marketOf, railTo } from '../../core/predictions';
import { useBus } from '../../react/hooks';
import type { ChatMessage, ChatShow } from '../../types/predictions';

export interface ChatListProps {
  /** The show whose chat is listed. */
  show: ChatShow;
}
/** One chat line. Prototype: `msgNode(m)`. */
function ChatLine({ m }: { m: ChatMessage }) {
  if (m.mkt) {
    const id = m.mkt, mk = marketOf(id);
    return (
      <button className="csys cmk" data-goto={id} onClick={() => railTo(id)}>
        <span className="tag" style={{ background: 'var(--brand-volt)', color: '#0B0C0E' }}>ASKED</span>
        <span>{(m.h ? '@' + m.h + ' · ' : '') + (mk ? mk.q : '')}</span>
      </button>
    );
  }
  if (m.sys) {
    return (
      <div className="csys">
        <span className="tag" style={{ background: m.col || '#2A2D33', color: '#0B0C0E' }}>{m.sys}</span>
        <span>{m.txt}</span>
      </div>
    );
  }
  const h = m.h || '', you = h === 'you';
  return <div className={'cmsg' + (you ? ' me' : '')}><b style={{ color: you ? 'var(--brand-volt)' : colOf(h) }}>{'@' + h}</b> <span>{m.txt}</span></div>;
}
/**
 * The messages of a show's chat, oldest first: viewers' comments (yours in volt), system lines with a coloured tag
 * (the show's alerts, SETTLED), and ASKED rows, which are buttons that scroll the pinned predictions to that
 * prediction. The list opens at the newest line and keeps following new lines while you are within 60 px of the
 * bottom (and always for your own lines); that scrolling is imperative, through a ref.
 * Prototype: `msgNode(m)`, `appendMsg(m)` and the list part of `buildChat()`. Events: chat.
 */
export function ChatList({ show }: ChatListProps) {
  useBus('chat');
  const L = useRef<HTMLDivElement>(null), near = useRef(true), seen = useRef(-1);
  const msgs = chatOf(show), lastId = msgs.length ? msgs[msgs.length - 1].id : 0;
  /* measure "near the bottom" before the new line is rendered, as appendMsg did */
  useEffect(() => on('chat', () => { const l = L.current; if (l) near.current = l.scrollHeight - l.scrollTop - l.clientHeight < 60; }), []);
  useLayoutEffect(() => {
    const l = L.current;
    if (!l || lastId === seen.current) return;
    const first = seen.current < 0, mine = !first && msgs.some((m) => m.id > seen.current && m.h === 'you');
    seen.current = lastId;
    if (first || near.current || mine) l.scrollTop = l.scrollHeight;
  });
  useEffect(() => {
    const id = requestAnimationFrame(() => { const l = L.current; if (l) l.scrollTop = l.scrollHeight; });
    return () => cancelAnimationFrame(id);
  }, []);
  return <div className="chlist" id="chList" ref={L}>{msgs.map((m) => <ChatLine key={m.id} m={m} />)}</div>;
}
