'use client';
// Audit: every change an admin made, who, when and why. Append-only. Filter by admin, kind of action or words, and export what
// is shown as a CSV. A failed attempt is recorded too.
import { Download } from 'lucide-react';
import { useState } from 'react';
import type { AdminAuditRow } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { inputClass } from '@/components/ui/field';
import { Card, Pill } from '@/components/ui/misc';
import { Pager, usePage } from '@/components/ui/pager';
import { useAdminAuditQuery } from '@/store/api';
import { Empty, ErrorLine, Loading, PageHead, ago, useDebounced, waiting, when } from './admin-ui';
import { actionLabel, sentence } from './help-content';

/** the kinds of action, as the start of the action code the server writes */
const KINDS: Array<[string, string]> = [
  ['', 'Every action'],
  ['grant.', 'Broadcast access given'],
  ['revoke.', 'Broadcast access taken away'],
  ['limit.', 'Broadcast limits'],
  ['badge.', 'Badges'],
  ['report.', 'Reports settled'],
  ['result.', 'Results voided or put back'],
  ['pass.', 'Pass emails'],
  ['note.', 'Notes'],
  ['email.', 'Emails revealed'],
  ['room.', 'Rooms ended (emergency)'],
  ['engine.', 'Engines restarted (emergency)'],
  ['broadcast.', 'Broadcasts stopped (emergency)'],
  ['admin.', 'Admin accounts'],
];

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
function download(rows: AdminAuditRow[]) {
  const head = ['when (UTC)', 'admin', 'action', 'target', 'result', 'reason', 'sentence'];
  const body = rows.map((r) =>
    [
      when(r.at),
      r.actor,
      r.action,
      r.target,
      r.detail.ok === false ? 'failed' : 'done',
      typeof r.detail.why === 'string' ? r.detail.why : typeof r.detail.note === 'string' ? r.detail.note : '',
      sentence(r),
    ]
      .map(csvCell)
      .join(','),
  );
  const url = URL.createObjectURL(new Blob([[head.map(csvCell).join(','), ...body].join('\n')], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `earnduel-audit-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function AuditPage() {
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [actor, setActor] = useState('');
  const term = useDebounced(q.trim());
  const all = useAdminAuditQuery(undefined, { pollingInterval: 30_000 });
  const filtered = !!(term || action || actor);
  const list = useAdminAuditQuery(
    filtered ? { ...(term ? { q: term } : {}), ...(action ? { action } : {}), ...(actor ? { actor } : {}) } : undefined,
    { pollingInterval: 15_000, skip: !filtered },
  );
  const src = filtered ? list : all;
  const rows = src.data ?? [];
  const actors = [...new Set((all.data ?? []).map((r) => r.actor))].sort();
  const page = usePage(rows, 12, `${term}|${action}|${actor}`);
  return (
    <>
      <PageHead
        page="audit"
        actions={
          <Button size="sm" disabled={!rows.length} onClick={() => download(rows)}>
            <Download className="size-4" aria-hidden /> Export CSV
          </Button>
        }
      />
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <input
          className={inputClass}
          placeholder="Search the target or the reason"
          aria-label="Search the audit list"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className={inputClass + ' sm:w-64'}
          aria-label="Kind of action"
          value={action}
          onChange={(e) => setAction(e.target.value)}
        >
          {KINDS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select
          className={inputClass + ' sm:w-60'}
          aria-label="Admin"
          value={actor}
          onChange={(e) => setActor(e.target.value)}
        >
          <option value="">Every admin</option>
          {actors.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>
      {waiting(src) ? (
        <Loading rows={2} />
      ) : src.isError || !src.data ? (
        <ErrorLine q={src} />
      ) : !rows.length ? (
        <Empty title={filtered ? 'Nothing matches.' : 'Nothing has been done from the admin area yet.'}>
          {filtered
            ? 'Try a different search, or clear the filters.'
            : 'Every change an admin makes, such as giving access, settling a report or voiding a result, is written here with who did it and why.'}
        </Empty>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-[13px] text-ink-500">
            {rows.length} {rows.length === 1 ? 'entry' : 'entries'}
            {rows.length >= 200 ? ' (the latest 200)' : ''}
          </p>
          <Card className="divide-y divide-ink-700">
            {page.items.map((a, i) => (
              <div key={`${a.at}-${i}`} className="flex flex-col gap-1 p-4 text-[14px]">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={a.detail.ok === false ? 'short' : a.action.endsWith('.emergency') ? 'amber' : 'long'}>
                    {a.detail.ok === false ? 'failed' : a.action.endsWith('.emergency') ? 'emergency' : 'done'}
                  </Pill>
                  <span className="text-paper">
                    <span className="font-semibold">{a.actor}</span> {sentence(a)}
                  </span>
                  <span className="ml-auto text-[13px] text-ink-500" title={when(a.at)}>
                    {ago(a.at)}
                  </span>
                </div>
                <span className="font-mono text-[12px] text-ink-500">
                  {actionLabel(a.action)} · {a.action}
                  {a.detail.ok === false && typeof a.detail.why === 'string' ? ` · ${a.detail.why}` : ''}
                </span>
              </div>
            ))}
          </Card>
          <Pager {...page.pager} label="Audit" />
        </div>
      )}
    </>
  );
}
