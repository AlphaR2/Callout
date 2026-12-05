'use client';
// Moderation: what people reported (profiles and callouts), waiting for an admin to read and settle. Dismiss it, or cancel the
// callout it is about. Every decision asks why and lands in the audit list.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Card, Pill } from '@/components/ui/misc';
import { Pager, usePage } from '@/components/ui/pager';
import { Segmented } from '@/components/ui/segmented';
import { toast } from '@/components/ui/toast';
import { messageOf } from '@/lib/api';
import { useAdminReportResolveMutation, useAdminReportsQuery } from '@/store/api';
import { Empty, ErrorLine, Loading, PageHead, ago, useCan, waiting, when } from './admin-ui';
import { Duplicates } from './duplicates';

type State = 'open' | 'dismissed' | 'actioned';

export function ModerationPage() {
  const can = useCan();
  const [state, setState] = useState<State>('open');
  const q = useAdminReportsQuery(state);
  const [resolve, { isLoading }] = useAdminReportResolveMutation();
  const [note, setNote] = useState('');
  const rows = q.data ?? [];
  const page = usePage(rows, 10, state);
  const act = (id: number, action: 'dismiss' | 'cancel_callout') => {
    if (note.trim().length < 3) return toast.error('Say why', 'A few words for the audit list.');
    void resolve({ id, action, note: note.trim() })
      .unwrap()
      .then(() => toast.ok(action === 'dismiss' ? 'Dismissed' : 'Callout cancelled'))
      .catch((e) => toast.error('Not done', messageOf(e)));
  };
  return (
    <>
      <PageHead page="moderation" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Segmented<State>
          label="Reports"
          value={state}
          onChange={setState}
          options={[
            { value: 'open', label: 'Open' },
            { value: 'dismissed', label: 'Dismissed' },
            { value: 'actioned', label: 'Acted on' },
          ]}
        />
      </div>
      {can.act && state === 'open' && (
        <TextField
          label="Why (for the audit list)"
          hint="A few words, needed to settle a report. The next admin will read it."
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
        />
      )}
      {waiting(q) ? (
        <Loading rows={2} />
      ) : q.isError || !q.data ? (
        <ErrorLine q={q} />
      ) : !rows.length ? (
        <Empty title={state === 'open' ? 'Nothing to read.' : 'Nothing here yet.'}>
          {state === 'open'
            ? 'When someone reports a profile or a callout it appears here, and on Home. An empty queue is the goal.'
            : 'Reports move here once an admin has settled them.'}
        </Empty>
      ) : (
        <div className="flex flex-col gap-3">
          <Card className="divide-y divide-ink-700">
            {page.items.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-3 p-4 text-[14px]">
                <Pill>{r.kind}</Pill>
                <a
                  className="font-mono text-signal underline-offset-2 hover:underline"
                  href={r.kind === 'callout' ? `/x/${r.target}` : `/u/${r.target}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {r.kind === 'callout' ? r.target : '@' + r.target}
                </a>
                <span className="min-w-0 flex-1 basis-60">{r.why}</span>
                <span className="text-[12px] text-ink-500" title={when(r.at)}>
                  {ago(r.at)}
                </span>
                {state === 'open' && can.act && (
                  <>
                    <Button size="sm" variant="secondary" loading={isLoading} onClick={() => act(r.id, 'dismiss')}>
                      Dismiss
                    </Button>
                    {r.kind === 'callout' && (
                      <Button
                        size="sm"
                        variant="danger"
                        loading={isLoading}
                        onClick={() => act(r.id, 'cancel_callout')}
                      >
                        Cancel the callout
                      </Button>
                    )}
                  </>
                )}
                {state !== 'open' && r.note && <span className="w-full text-[13px] text-ink-300">{r.note}</span>}
              </div>
            ))}
          </Card>
          <Pager {...page.pager} label="Reports" />
        </div>
      )}
      <Duplicates />
    </>
  );
}
