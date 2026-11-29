/**
 * Starts the Callout engine: seeds the simulated market, the analysts' calls and the demo account, then starts every loop.
 * Call it once, in the browser (the provider does). Modules are initialised in the prototype's load order, because later
 * ones read what earlier ones seeded.
 */
import * as market from './market';
import * as forecast from './forecast';
import * as chart from './chart';
import * as audio from './audio';
import * as state from './state';
import * as calls from './calls';
import * as thread from './thread';
import * as positions from './positions';
import * as player from './player';
import * as room from './room';
import * as brain from './brain';
import * as edge from './edge';
import * as rating from './rating';
import * as bouts from './bouts';
import * as trade from './trade';
import * as ticket from './ticket';
import * as share from './share';
import * as you from './you';
import * as agent from './agent';
import * as season from './season';
import * as coins from './coins';
import * as alerts from './alerts';
import * as media from './media';
import * as show from './show';
import * as predictions from './predictions';
import { stopTimers } from './timers';

type WithInit = { init?: () => void };
/** Initialisation order. Each module's `init()` seeds its own state, subscribes to the bus and registers its loops. */
const ORDER: [string, WithInit][] = [
  ['market', market], ['forecast', forecast], ['chart', chart], ['audio', audio],
  ['state', state], ['calls', calls], ['thread', thread], ['positions', positions], ['player', player], ['room', room], ['brain', brain],
  ['edge', edge], ['rating', rating], ['bouts', bouts],
  ['trade', trade], ['ticket', ticket], ['share', share], ['you', you], ['agent', agent],
  ['season', season], ['coins', coins], ['alerts', alerts], ['media', media], ['show', show], ['predictions', predictions],
];
let started = false;
/** Start everything. Safe to call more than once: only the first call does anything. */
export function startCallout(): void {
  if (started) return;
  started = true;
  for (const [, m] of ORDER) m.init?.();
}
/** True once `startCallout()` has run. */
export const isStarted = (): boolean => started;
/** Stop every loop (the state stays as it is). Used by tests, and by the provider when the app unmounts. */
export function stopCallout(): void { stopTimers(); }
