'use client';
// "Hide from Live" on a room's or a bout's row: takes a show off the public Live lists (the show itself keeps running), or
// puts it back. Admin or super, with a reason; the server decides and records it.
import { useState } from 'react';
import { HIDE_WHY_MIN } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { messageOf } from '@/lib/api';
import { useAdminShowHideMutation } from '@/store/api';
import { ReasonDialog, useCan } from './admin-ui';

export function HideShow({
  room,
  name,
  hidden,
  over,
}: {
  room: string;
  name: string;
  hidden: boolean;
  /** the show is finished: nothing left to hide (one already hidden can still be put back) */
  over: boolean;
}) {
  const can = useCan();
  const [ask, setAsk] = useState(false);
  const [change, changing] = useAdminShowHideMutation();
  const button = can.act && (hidden || !over);
  return (
    /* a row opens its room on a click: nothing in here (the dialog included) is that click */
    <span className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
      {hidden && <Pill tone="amber">Hidden</Pill>}
      {button && (
        <Button size="sm" onClick={() => setAsk(true)}>
          {hidden ? 'Unhide' : 'Hide'}
        </Button>
      )}
      {!hidden && !button && <span className="text-ink-500">—</span>}
      {button && (
        <ReasonDialog
          open={ask}
          onOpenChange={setAsk}
          min={HIDE_WHY_MIN}
          calm
          title={hidden ? `Put “${name}” back on Live?` : `Hide “${name}” from Live?`}
          description={hidden ? 'It can be listed again.' : 'The show keeps running. It only leaves the public list.'}
          confirmLabel={hidden ? 'Unhide' : 'Hide from Live'}
          busy={changing.isLoading}
          onConfirm={(why) =>
            void change({ roomId: room, hidden: !hidden, why })
              .unwrap()
              .then((o) => {
                setAsk(false);
                toast.ok(o.hidden ? 'Hidden from Live' : 'Back on Live');
              })
              .catch((e) => toast.error('Not done', messageOf(e)))
          }
        />
      )}
    </span>
  );
}
