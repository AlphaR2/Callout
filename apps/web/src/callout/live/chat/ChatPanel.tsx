'use client';
import { useState } from 'react';
import { CHAT, STAKES, demoOnly, fair, ideas, mkMarket, openCount, pf, realShow, setStake } from '../../core/predictions';
import { ST } from '../../core/state';
import { useBus } from '../../react/hooks';
import type { ChatShow, MarketIdea } from '../../types/predictions';
import { SheetHead } from '../../ui/Sheet';
import { ChatList } from './ChatList';
import { CommentBox } from './CommentBox';
import { PredictionsRail } from './PredictionsRail';

export interface ChatPanelProps {
  /** The show whose chat this is. Default: the show of the open chat (`CHAT.sh`). */
  show?: ChatShow | null;
  /** True inside the right dock (wide layout): a plain header instead of the sheet header, and no Ask Zuby button. */
  dock?: boolean;
}
/** Your coin balance and the stake chips: the contents of `#chSub`. Prototype: `chSub()`. */
export function StakeLine() {
  return (
    <>
      {`${pf(ST.pts)} coins · stake `}
      <span className="stk">{STAKES.map((v) => <button key={v} className={v === CHAT.stk ? 'on' : ''} data-v={v} onClick={() => setStake(v)}>{v}</button>)}</span>
    </>
  );
}
/**
 * A show's chat, complete: the header (show name, your coin balance and the stake you put on a prediction), the
 * pinned predictions, the messages, the ask-a-question form and the comment box. It renders its parts straight
 * into its host, which is the chat sheet on the phone (`ChatSheet`) or the right dock on the widest layout (`ChatDock`).
 * The plus button lists up to six questions the show can ask right now; picking one opens it as a prediction
 * priced from the live numbers, with you as the asker.
 * Prototype: `buildChat(sh, host, dock)` and `chSub()`. Events: chat, bout.
 */
export function ChatPanel({ show, dock = false }: ChatPanelProps) {
  useBus('chat', 'bout');
  const sh = show || CHAT.sh;
  /* the ask form: open or closed, and the questions it listed when it was last opened (they stay in the hidden form, as in the prototype) */
  const [asking, setAsking] = useState(false);
  const [ask, setAsk] = useState<MarketIdea[] | null>(null);
  /* a real show (a bout, a live room): Chat and Predict are two screens, never one mixed list */
  const [mode, setMode] = useState<'chat' | 'predict'>('chat');
  if (!sh) return null;
  const title = `${sh.cfg.title} chat`;
  const toggleAsk = () => {
    if (asking) { setAsking(false); return; }
    setAsk(ideas(sh));
    setAsking(true);
  };
  const pickIdea = (x: MarketIdea) => {
    setAsking(false);
    if (demoOnly(sh)) return;
    mkMarket(sh, Object.assign({ by: 'you' }, x, { p0: fair(Object.assign({ sh }, x)) }));
  };
  return (
    <>
      {dock
        ? <div className="dk-h"><div><b>{title}</b><small id="chSub"><StakeLine /></small></div></div>
        : <SheetHead title={title} sub={<span id="chSub"><StakeLine /></span>} />}
      {realShow(sh) ? (
        <>
          <div className="chmode" role="tablist" aria-label="Chat or predict">
            <button role="tab" aria-selected={mode === 'chat'} className={mode === 'chat' ? 'on' : ''} onClick={() => setMode('chat')}>
              Chat
            </button>
            <button role="tab" aria-selected={mode === 'predict'} className={mode === 'predict' ? 'on' : ''} onClick={() => setMode('predict')}>
              Predict{openCount(sh) ? <span className="n">{openCount(sh)}</span> : null}
            </button>
          </div>
          {mode === 'predict' ? (
            <div className="chpred">
              <PredictionsRail show={sh} />
              {openCount(sh) ? null : (
                <div className="empty">
                  No question is open. The next ones open at the start of a round, and you can back Yes or No with your coins.
                </div>
              )}
            </div>
          ) : (
            <>
              <ChatList show={sh} />
              <CommentBox show={sh} dock={dock} noAsk />
            </>
          )}
        </>
      ) : null}
      {realShow(sh) ? null : <PredictionsRail show={sh} />}
      {realShow(sh) ? null : <ChatList show={sh} />}
      <div className="chask" id="chAsk" hidden={!asking || realShow(sh)}>
        {ask ? (ask.length ? (
          <>
            <div className="lbl" style={{ marginBottom: 8 }}>Ask a yes-or-no question. It closes at the bell.</div>
            {ask.slice(0, 6).map((x, k) => <button className="chidea" data-k={k} key={k} onClick={() => pickIdea(x)}>{x.q}</button>)}
          </>
        ) : <div className="empty" style={{ padding: '6px 2px' }}>Markets open while a round is live.</div>) : null}
      </div>
      {realShow(sh) ? null : <CommentBox show={sh} dock={dock} asking={asking} onAsk={toggleAsk} />}
    </>
  );
}
