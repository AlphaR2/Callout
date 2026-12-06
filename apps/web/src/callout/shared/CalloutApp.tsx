'use client';
import { useEffect, useRef } from 'react';
import { CalloutProvider } from '../react/CalloutProvider';
import { useUI } from '../react/hooks';
import { applyMode, WIDE } from '../core/ui';
import { CHARTS } from '../core/chart';
import { Scrim, Toast } from '../ui/Sheet';
import { Tabs } from './Tabs';
import { ZubyFab } from './ZubyFab';
import { BoutPill } from './BoutPill';
import { AgentView } from './AgentView';
import { ShareSheet } from './ShareSheet';
import { SettingsSheet } from './SettingsSheet';
import { NotesSheet } from './NotesSheet';
import { PoolSheet } from './PoolSheet';
import { TradeView } from '../trade/TradeView';
import { Rail } from '../trade/Rail';
import { CallsView } from '../trade/calls/CallsView';
import { AnalystView } from '../trade/AnalystView';
import { TicketSheet } from '../trade/TicketSheet';
import { AssetsSheet } from '../trade/AssetsSheet';
import { DeskSheet } from '../trade/DeskSheet';
import { PredSheet } from '../trade/PredSheet';
import { TimeframeSheet } from '../trade/TimeframeSheet';
import { AlertSheet } from '../trade/AlertSheet';
import { CommentsSheet } from '../trade/reel/CommentsSheet';
import { LiveView } from '../live/LiveView';
import { ChatDock } from '../live/chat/ChatDock';
import { ChatSheet } from '../live/chat/ChatSheet';
import { YouView } from '../you/YouView';
import { BoutView } from '../you/BoutView';
import { RatingSheet } from '../you/RatingSheet';
import { BoardsSheet } from '../you/BoardsSheet';
import { WalletSheet } from '../you/WalletSheet';

export interface CalloutAppProps {
  /** Where the files in /public/callout are served from. Default '/callout'. */
  assetBase?: string;
  /** Extra class on the outer `.callout` element, for sizing it inside the host page. */
  className?: string;
}
/**
 * The whole Callout app: Trade, Live and You, with every sheet. Drop it into a page and give its parent a size;
 * it fills the parent and picks its layout from its own width: phone below 760 px, side rail from 760, rail plus dock from 1180.
 * Prototype: shell.html plus `applyMode` / `applyViews` in ui1.js. Events: ui.
 */
export function CalloutApp({ assetBase, className }: CalloutAppProps) {
  return (
    <CalloutProvider assetBase={assetBase}>
      <CalloutShell className={className} />
    </CalloutProvider>
  );
}
/** The app frame without the provider, for hosts that mount `CalloutProvider` higher up. */
export function CalloutShell({ className }: { className?: string }) {
  const ui = useUI();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => { const r = el.getBoundingClientRect(); if (r.width && r.height) applyMode(r.width, r.height); };
    measure();
    const ro = new ResizeObserver(() => {
      measure();
      requestAnimationFrame(() => CHARTS.forEach((c) => c.resize()));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const cls = ['app', WIDE() && 'wide', ui.mode === 'l' && 'l', ui.mode === 'm' && 'm', ui.land && 'land', ui.zopen && 'zopen', ...Object.keys(ui.cls).filter((k) => ui.cls[k])].filter(Boolean).join(' ');
  return (
    <div className={'callout' + (className ? ' ' + className : '')} ref={root}>
      <div className={cls} id="app" data-view={ui.view} data-dock={ui.dock}>
        {WIDE() ? null : <Rail />}
        <div className="views">
          <CallsView />
          <AnalystView />
          <TradeView />
          <AgentView />
          <LiveView />
          <YouView />
          <BoutView />
          <ChatDock />
        </div>
        <Tabs />
        <BoutPill />
        <ZubyFab />
        <Scrim />
        <TicketSheet />
        <AssetsSheet />
        <DeskSheet />
        <PredSheet />
        <TimeframeSheet />
        <ShareSheet />
        <ChatSheet />
        <SettingsSheet />
        <NotesSheet />
        <AlertSheet />
        <Toast />
        <RatingSheet />
        <BoardsSheet />
        <PoolSheet />
        <WalletSheet />
        <CommentsSheet />
      </div>
    </div>
  );
}
