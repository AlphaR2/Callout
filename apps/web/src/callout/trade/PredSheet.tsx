'use client';
import { StakeLine } from '../live/chat/ChatPanel';
import { PredictionCard } from '../live/chat/PredictionCard';
import { marketOf } from '../core/predictions';
import { PRED_UI } from '../core/ticket';
import { useBus } from '../react/hooks';
import { Sheet, SheetHead } from '../ui/Sheet';

/**
 * A question on a market (`#shPred`; main app, December batch): one that belongs to no show, so it has no chat to open in.
 * Its card, the same as in a show's chat, opened from the Predictions tab or Zuby's market page. Events: chat.
 */
/** The inside: read when the sheet opens (the question picked just before), then on each price and coins change. */
function PredBody() {
  useBus('chat', 'coins');
  const m = PRED_UI.id == null ? undefined : marketOf(PRED_UI.id);
  return (
    <>
      <SheetHead title={m?.pm?.sym ? `Prediction · ${m.pm.sym}` : 'Prediction'} sub={<StakeLine />} />
      {m ? <div className="pred-one"><PredictionCard market={m} /></div> : <div className="empty">This prediction is no longer listed.</div>}
    </>
  );
}

export function PredSheet() {
  return <Sheet id="shPred"><PredBody /></Sheet>;
}
