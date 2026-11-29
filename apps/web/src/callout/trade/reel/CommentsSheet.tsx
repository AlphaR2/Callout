'use client';
import { useLayoutEffect, useRef, type FormEvent } from 'react';
import { agoTxt } from '../../core/format';
import { COM_UI, comOf, postComment, titleOf } from '../../core/media';
import { useBus } from '../../react/hooks';
import type { MediaItem } from '../../types/media';
import { Icon } from '../../ui/Icon';
import { Sheet, SheetHead } from '../../ui/Sheet';

/** The inside of the comments sheet for one item. */
function Comments({ item: x }: { item: MediaItem }) {
  const C = comOf(x);
  const list = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  /* keep the newest comment in sight: on opening and after every post */
  useLayoutEffect(() => { const L = list.current; if (L) L.scrollTop = L.scrollHeight; }, [x, C.length]);
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const i = input.current;
    if (i && postComment(i.value)) i.value = '';
  };
  return (
    <>
      <SheetHead title={`Comments · ${C.length}`} sub={titleOf(x)} />
      <div className="com-l" id="comL" ref={list}>
        {C.length ? C.map((m, k) => (
          <div className={'cm ' + (m.h === 'you' ? 'me' : '')} key={k}>
            <span className="av">{m.h === 'you' ? 'YU' : m.h.slice(0, 2).toUpperCase()}</span>
            <div><b>{'@' + m.h}</b><small>{agoTxt(Date.now() - m.t)}</small><p>{m.txt}</p></div>
          </div>
        )) : <div className="ts-line mut">No comments yet. Say something.</div>}
      </div>
      <form className="com-in" id="comF" onSubmit={submit}>
        <input id="comI" placeholder="Add a comment" autoComplete="off" enterKeyHint="send" ref={input} />
        <button className="roundb" aria-label="Send"><Icon name="send" size={18} /></button>
      </form>
      <div className="risk">Comments are public. No financial advice.</div>
    </>
  );
}

/**
 * The comments sheet (`#shCom`): the comments on one reel item, oldest first, with a box to add yours. The header
 * shows the count and the item's title. Your comment is signed `@you`, lands at the end of the list and shows on
 * the slide's ticker.
 *
 * Open it with `openCom(item)` from core/media (the comments button and the ticker on a slide do).
 * Prototype: `csheet` and `openCom(x)` in media.js. Bus events: `reel`, `ui`.
 */
export function CommentsSheet() {
  useBus('reel');
  const x = COM_UI.item;
  return <Sheet id="shCom">{x ? <Comments item={x} /> : null}</Sheet>;
}
