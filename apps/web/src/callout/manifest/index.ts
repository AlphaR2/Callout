import type { ManifestEntry } from './types';
import { entries as shell } from './shell';
import { entries as kernelMarket } from './kernel-market';
import { entries as kernelState } from './kernel-state';
import { entries as trade } from './trade';
import { entries as ticket } from './ticket';
import { entries as reel } from './reel';
import { entries as alerts } from './alerts';
import { entries as live } from './live';
import { entries as chat } from './chat';
import { entries as you } from './you';
import { entries as bouts } from './bouts';
import { entries as points } from './points';

export type { ManifestEntry } from './types';

/** Every component and engine module in the library, in reading order: Trade, Live, You, Shared, then the engine. */
export const MANIFEST: ManifestEntry[] = [
  ...trade, ...ticket, ...reel, ...alerts,
  ...live, ...chat,
  ...you, ...bouts, ...points,
  ...shell,
  ...kernelMarket, ...kernelState,
];
