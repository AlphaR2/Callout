'use client';
import { memo, useMemo, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { recOf } from '../../core/calls';
import { agoTxt, short } from '../../core/format';
import { ini, reelAct, reelTap, spark, titleOf, vcOf } from '../../core/media';
import { rateShort } from '../../core/rating';
import type { Comment, MediaItem, SlidePaint } from '../../types/media';
import { SideTag } from '../../ui/Bits';
import { Icon } from '../../ui/Icon';

export interface ReelSlideProps {
  /** The call or story this slide shows. */
  item: MediaItem;
  /** Its position in the reel, 0 first. Written to `data-i`. */
  index: number;
  /** How many comments it has (shown on the comments button and at the end of the ticker). */
  count: number;
  /** The comment on the ticker, or undefined when there are none ("Be the first to comment"). */
  tape?: Comment;
  /** How many times the ticker has rolled. 0: no entrance animation; every change replays it. */
  rolls?: number;
  /**
   * What the player last painted on this slide (`PAINT[item.id]` in core/media): playing or not, the mark over the
   * disc, progress, and the caption line with the words spoken so far. Undefined for a slide that was never on
   * screen: no caption, no mark, an empty progress bar.
   */
  paint?: SlidePaint;
}

/**
 * One slide of the reel: a full-screen call or story. The caller's disc with the voice meter, the words lighting
 * up as they are spoken, entry / take / stop (shown on wide layouts), the action column (profile, Copy on an open
 * call, comments with a count, Share), the title and record line, the comment ticker and a progress bar.
 * A tap anywhere else plays or pauses it.
 *
 * Shows inside `<Reel>` (`#reelS`). Prototype: `slideHTML(x, i)`, what `paintReel()` painted on a slide, and the
 * slide click handler of `buildReel()` in media.js. It listens to no bus event itself: `<Reel>` re-renders it with
 * new props (`reel`). The title line (record, views, age) is written when the slide is built, as in the prototype.
 */
export const ReelSlide = memo(function ReelSlide({ item: x, index, count, tape, rolls = 0, paint: p }: ReelSlideProps) {
  const pts = useMemo(() => spark(x.pair, 400, 700), [x]);
  /* slideHTML wrote these once, when the reel was built */
  const sub = useMemo(() => {
    const r = recOf(x.a);
    return `${x.A.name}${r.n ? ` · ${rateShort(x.a)} · DD −${(r.dd as number).toFixed(1)}%` : ''} · ${vcOf(x)} views · ${agoTxt(Date.now() - x.t0)}`;
  }, [x]);
  const copy = useMemo(() => !!x.side && x.status === 'open', [x]);
  const click = (e: MouseEvent<HTMLElement>): void => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
    if (!b) { reelTap(x); return; }
    e.stopPropagation();
    reelAct(x, b.dataset.a || '');
  };
  const cap: ReactNode[] = [];
  if (p) x.words.slice(p.s, p.e).forEach((w, j) => { if (j) cap.push(' '); cap.push(<span key={j} className={p.s + j <= p.wi ? 's' : ''}>{w}</span>); });

  return (
    <section className={'rs' + (p && p.pl ? ' playing' : '')} data-i={index} style={{ '--a': x.A.col } as CSSProperties} onClick={click}>
      <div className="rs-bg">
        <svg viewBox="0 0 400 700" preserveAspectRatio="none"><polyline points={pts} fill="none" stroke="rgba(243,243,238,.08)" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
      </div>
      <div className="rs-tags">
        {x.side ? <SideTag side={x.side} /> : x.kind === 'post' ? <span className="tag you">Studio</span> : <span className="tag q">Breakdown</span>}
        <span className="lbl">{`${x.pair.s}/USDT · ${x.tf}`}</span>
        <span className="tag live rs-live">{p && p.pl ? 'Playing' : 'Video'}</span>
      </div>
      <div className="rs-cam"><span className="face">{ini(x)}</span><span className={'vm big' + (p && p.pl ? ' on' : '')}><i /><i /><i /><i /><i /></span></div>
      {x.side ? (
        <div className="rs-lv">
          <span><small>Entry</small><b>{short(x.entry as number)}</b></span>
          <span><small>Take</small><b className="up">{short(x.tp as number)}</b></span>
          <span><small>Stop</small><b className="dn">{short(x.sl as number)}</b></span>
        </div>
      ) : null}
      <div className="rs-cap">{cap}</div>
      <div className="rs-big">{p && p.icon ? <Icon name={p.icon} size={30} /> : null}</div>
      <div className="rs-act">
        <button data-a="prof" aria-label="Profile"><span className="av">{ini(x)}</span></button>
        {copy && x.side ? (
          <button data-a="copy" aria-label="Copy this call"><i><Icon name={x.side === 'long' ? 'arrowUp' : 'arrowDown'} size={20} /></i><small>Copy</small></button>
        ) : null}
        <button data-a="com" aria-label="Comments"><i><Icon name="chat" size={20} /></i><small className="rs-n">{count}</small></button>
        <button data-a="share" aria-label="Share"><i><Icon name="share" size={20} /></i><small>Share</small></button>
      </div>
      <div className="rs-info">
        <b>{titleOf(x)}</b>
        <small>{sub}</small>
        <button className="rs-tape" data-a="com">
          <Icon name="chat" size={14} />
          <span className={'t' + (rolls ? ' in' : '')} key={rolls}>{tape ? <><b>{'@' + tape.h}</b>{' ' + tape.txt}</> : 'Be the first to comment'}</span>
          <em>{count}</em>
        </button>
      </div>
      <div className="rs-pb"><i style={p ? { width: p.w } : undefined} /></div>
    </section>
  );
});
