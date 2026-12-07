'use client';
import { useEffect, useRef, useState } from 'react';
import { CHAT, chatSend, realShow } from '../../core/predictions';
import { closeSheets, zuby } from '../../core/ui';
import { SEAMS } from '../../seams';
import { useBus } from '../../react/hooks';
import type { ChatShow } from '../../types/predictions';
import { Icon } from '../../ui/Icon';

export interface CommentBoxProps {
  /** The show whose chat the comment goes to. */
  show: ChatShow;
  /** True in the right dock: the Ask Zuby button is left out there (Zuby has its own button on wide layouts). */
  dock?: boolean;
  /** True while the ask-a-question form is open: the plus button turns into a volt cross. */
  asking?: boolean;
  /** The plus button was pressed: open or close the ask-a-question form. */
  onAsk?: () => void;
  /** A real show: asking is a tab of its own (ChatPanel), so the plus is left out. */
  noAsk?: boolean;
}
/**
 * The comment box at the bottom of the chat. One box: plus opens the yes / no question form, the field takes a
 * comment of up to 140 characters (Enter sends), the spark closes the sheet and opens Zuby, and the arrow sends
 * (it lights up once there is something to send).
 * Prototype: the `.chbox` part of `buildChat()` and its `send()`. Events: chat (to take the cursor when the dock asks).
 */
export function CommentBox({ show, dock = false, asking = false, onAsk, noAsk = false }: CommentBoxProps) {
  useBus('chat');
  const [v, setV] = useState('');
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!CHAT.focus) return;
    CHAT.focus = false;
    box.current?.focus();
  });
  const send = () => {
    if (!v.trim()) return;
    setV('');
    chatSend(show, v);
  };
  /* real shows: the chat is the server's (seams.ts ChatSeam); the questions stay parked with Panta, so the plus is off */
  const real = realShow(show), shut = real && !SEAMS.chat;
  return (
    <div className="chbox">
      {noAsk ? null : (
        <button
          className={'chb-i' + (asking ? ' on' : '')}
          id="chQ"
          aria-label="Ask a prediction"
          title="Ask a prediction"
          onClick={onAsk}
          disabled={real}
        >
          <Icon name="plus" size={18} />
        </button>
      )}
      <input
        id="chIn"
        ref={box}
        placeholder={shut ? 'Chat is not open yet' : 'Add a comment'}
        disabled={shut}
        maxLength={140}
        autoComplete="off"
        enterKeyHint="send"
        value={v}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            send();
            e.currentTarget.blur();
          }
        }}
      />
      {dock ? null : (
        <button
          className="chb-i zb"
          id="chZ"
          aria-label="Ask Zuby"
          onClick={() => {
            closeSheets();
            zuby(true);
          }}
        >
          <Icon name="agent" size={17} />
        </button>
      )}
      <button className={'chb-s' + (v.trim() ? ' on' : '')} id="chGo" aria-label="Send" onClick={send}>
        <Icon name="send" size={16} />
      </button>
    </div>
  );
}
