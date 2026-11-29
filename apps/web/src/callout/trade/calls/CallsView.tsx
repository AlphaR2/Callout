'use client';
import { showing } from '../../core/ui';
import { useUI } from '../../react/hooks';
import { MediaPane } from '../reel/MediaPane';

/**
 * The calls view (`#vCalls`): in V10 it is the reel. Open it with `reelTo(item)` from core/media ("Watch full
 * screen" on the Trade memo does). On the phone the reel fills the view; on wide layouts this section is hidden
 * by the stylesheet and the reel shows in the chart's place inside Trade (see `<MediaPane>`).
 *
 * The `Feed` header (`#fBar`) and the old call pages' container (`#feed`) are still in the markup, as in the
 * prototype, and both are hidden whenever this view shows. Class `on` while `UI.view === 'calls'`.
 * Prototype: `#vCalls` in shell.html, plus `fbar`, `dock()` and the reel from media.js. Bus events: `ui`.
 */
export function CallsView() {
  useUI();
  return (
    <section className={'view' + (showing('calls') ? ' on' : '')} id="vCalls">
      <header className="fbar" id="fBar"><h2>Feed</h2></header>
      <div className="feed" id="feed" />
      <MediaPane />
    </section>
  );
}
