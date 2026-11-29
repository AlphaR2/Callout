/**
 * Test bridge. NOT part of the product: only the demo page loads it (app/page.tsx with ?debug),
 * so the parity test can drive the library with the same recipes it uses on the prototype.
 * It puts every core export on `window.CO` under its prototype name, plus a few aliases for
 * prototype functions that became events.
 */
import * as bus from './core/bus';
import * as ui from './core/ui';
import * as format from './core/format';
import * as market from './core/market';
import * as forecast from './core/forecast';
import * as chart from './core/chart';
import * as audio from './core/audio';
import * as state from './core/state';
import * as calls from './core/calls';
import * as positions from './core/positions';
import * as thread from './core/thread';
import * as player from './core/player';
import * as room from './core/room';
import * as brain from './core/brain';
import * as edge from './core/edge';
import * as rating from './core/rating';
import * as season from './core/season';
import * as coins from './core/coins';
import * as alerts from './core/alerts';
import * as bouts from './core/bouts';
import * as predictions from './core/predictions';
import * as show from './core/show';
import * as trade from './core/trade';
import * as ticket from './core/ticket';
import * as share from './core/share';
import * as you from './core/you';
import * as agent from './core/agent';
import * as media from './core/media';

const MODS: Record<string, Record<string, unknown>> = {
  bus, ui, format, market, forecast, chart, audio, state, calls, positions, thread, player, room, brain,
  edge, rating, season, coins, alerts, bouts, predictions, show, trade, ticket, share, you, agent, media,
};

export function installDebug(): void {
  if (typeof window === 'undefined') return;
  const CO: Record<string, unknown> = {};
  for (const m of Object.values(MODS)) {
    for (const k of Object.keys(m)) {
      if (k === 'init' || k in CO) continue;
      Object.defineProperty(CO, k, { get: () => m[k], enumerable: true, configurable: true });
    }
  }
  const y = you as unknown as { YOU: { tab: string }; setYouTab?: (t: string) => void };
  Object.defineProperty(CO, 'youTab', { get: () => y.YOU.tab, set: (t: string) => { if (y.setYouTab) y.setYouTab(t); else y.YOU.tab = t; }, configurable: true });
  CO.renderYou = () => bus.emit('you');
  CO.renderTicket = () => bus.emit('ticket');
  CO.tkPaint = () => bus.emit('ticket');
  CO.paintSide = () => bus.emit('side');
  CO.mods = MODS;
  (window as unknown as { CO: unknown }).CO = CO;
}
