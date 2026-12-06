// The Callout app's start (every Callout route, app/(callout)): every adapter is connected to our server before the founder's engine starts, in the
// order his modules read each other's state (`startCallout()` runs when his provider mounts, so it must come last):
// 1. the market (awaited: his charts, positions and calls need the pairs);
// 2. the account, points, alerts (awaited: it plugs `SEAMS.store` before his state reads his saved settings), calls,
//    Zuby, Live, bouts and you (your name, photo and account actions). A bout's camera is connected by the bouts adapter when you take a seat.
// Each adapter plugs its seam as it is made, so none of his simulation starts once his engine does.
import { connectAccount } from './account';
import { connectAlerts } from './alerts';
import { connectChat } from './chat';
import { connectDesk } from './desk';
import { connectBouts } from './bouts';
import { connectCalls } from './calls';
import { connectLive } from './live';
import { connectMarket } from './market';
import { connectMe } from './me';
import { connectNotes } from './notes';
import { connectProfile } from './profile';
import { connectShare } from './share';
import { connectPoints } from './points';
import { connectPredict } from './predict';
import { connectZuby } from './zuby';
import { SEAMS } from '@/callout/seams';

/** the most the first screen waits for the server before his app draws anyway (it fills in as answers arrive) */
const WAIT_MS = 8_000;

const within = (p: Promise<unknown>, ms = WAIT_MS) =>
  Promise.race([p.catch(() => undefined), new Promise((r) => setTimeout(r, ms))]);

export interface CalloutConnection {
  /** whether the market answered before the app drew (false: it drew without prices, which arrive later) */
  priced: boolean;
  stop(): void;
}

/** Connect everything to `api` (NEXT_PUBLIC_API_URL). Resolves when his engine may start. */
/** preview (decided 27 Nov 2026): local `next dev` with CALLOUT_PREVIEW=1, or a Preview-environment staging build with
    CALLOUT_PREVIEW_STAGING=1 (29 Nov 2026); next.config.ts refuses CALLOUT_PREVIEW=1 in a build and the staging switch in Production */
export const PREVIEW = process.env.CALLOUT_PREVIEW === '1';

export async function connectCallout(api: string): Promise<CalloutConnection> {
  SEAMS.preview = PREVIEW;
  const market = connectMarket({ api });
  let priced = false;
  await within(market.ready.then(() => (priced = true)));
  const points = connectPoints({ api });
  const account = connectAccount({ api });
  const alerts = connectAlerts({ api });
  /* calls are always ours (saved on the server); in preview his demo calls show beside them, look-only (lib/callout/calls.ts) */
  const calls = connectCalls({ api, refreshPoints: () => points.refresh() });
  const zuby = connectZuby({ api });
  /* the Live chat, before Live and bouts attach their rooms to it (lib/callout/chat.ts) */
  const chat = connectChat({ api });
  /* coin predictions, before Live attaches its rooms (lib/callout/predict.ts) */
  const predict = connectPredict({ api, refreshPoints: () => points.refresh() });
  const live = connectLive({ api });
  const bouts = connectBouts({ api });
  const me = connectMe({ api });
  const profile = connectProfile({ api });
  /* the server's notifications his engine does not note itself (lib/callout/notes.ts) */
  const notes = connectNotes({ api });
  /* share links on our own pages (lib/callout/share.ts) */
  const share = connectShare({ api });
  /* the market page behind Zuby's button on Trade (lib/callout/desk.tsx) */
  const desk = connectDesk({ api });
  await within(Promise.all([alerts.ready, account.ready, points.ready, calls.ready, zuby.ready, me.ready]));
  return {
    priced,
    stop() {
      for (const h of [
        desk,
        share,
        notes,
        profile,
        me,
        bouts,
        live,
        predict,
        chat,
        zuby,
        calls,
        alerts,
        account,
        points,
        market,
      ])
        h.stop();
    },
  };
}
