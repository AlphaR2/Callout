'use client';
import { CHAT } from '../../core/predictions';
import { useBus } from '../../react/hooks';
import { Sheet } from '../../ui/Sheet';
import { ChatPanel } from './ChatPanel';

/**
 * The show chat as a bottom sheet (phone and the rail layout). Open it with `openChat(show)` from
 * core/predictions; `openChat(show, true)` lands on the pinned predictions. Closing the sheet closes the chat.
 * Prototype: `#shChat` in shell.html, `openChat()`, and the sheet branch of `buildChat()`. Events: ui, chat.
 */
export function ChatSheet() {
  useBus('chat');
  const sh = CHAT.dock ? null : CHAT.sh;
  return <Sheet id="shChat" className="chat">{sh ? <ChatPanel key={CHAT.seq} show={sh} /> : null}</Sheet>;
}
