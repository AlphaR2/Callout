'use client';
import { useEffect } from 'react';
import { CHAT, dockSync } from '../../core/predictions';
import { useBus, useUI } from '../../react/hooks';
import { ChatPanel } from './ChatPanel';
import { SEAMS } from '../../seams';

/**
 * The right dock of the widest layout: the chat of the show that fills the Live screen, beside the stage.
 * It is on (class `on`) while `UI.dock === 'chat'`, that is on the Live view in layout `l`, and follows the show
 * as you move through the Live feed. On narrower layouts the same chat opens as a sheet (`ChatSheet`).
 * Prototype: `#chatDock` in shell.html, `dockSync()`, and the dock branch of `buildChat()`. Events: ui, dock, show, chat.
 */
export function ChatDock() {
  const ui = useUI();
  useBus('chat', 'dock', 'show');
  const on = ui.dock === 'chat';
  useEffect(() => { dockSync(); }, [on]);
  const sh = on && CHAT.dock ? CHAT.sh : null;
  return (
    <aside className={'dockp' + (on ? ' on' : '')} id="chatDock">
      {sh ? (
        <ChatPanel key={CHAT.seq} show={sh} dock />
      ) : on && SEAMS.live ? (
        /* with our server and nobody live: say so, not a blank column (docs/CALLOUT.md) */
        <div className="ts-line mut" style={{ padding: 16 }}>
          No chat right now. It opens with a show.
        </div>
      ) : null}
    </aside>
  );
}
