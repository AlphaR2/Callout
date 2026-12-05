'use client';
// "Download CSV": two optional days (UTC, both included) and the file. Admin or super; the server refuses anyone else and
// records every export.
import { Download } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { inputClass } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { adminDownload } from '@/lib/admin-api';
import { messageOf } from '@/lib/api';
import { num, useCan } from './admin-ui';

export function ExportCsv({ path, what }: { path: string; what: string }) {
  const can = useCan();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  if (!can.act) return null;
  const run = () => {
    const q = new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) });
    setBusy(true);
    void adminDownload(path + (q.size ? '?' + q : ''))
      .then((o) =>
        o.capped
          ? toast.error(`Cut off at ${num(o.rows)} rows`, 'Choose fewer days to get the rest.')
          : toast.ok(`${num(o.rows)} rows downloaded`),
      )
      .catch((e) => toast.error('Not downloaded', messageOf(e)))
      .finally(() => setBusy(false));
  };
  return (
    <div className="flex flex-wrap items-end gap-2">
      {(
        [
          ['From', from, setFrom],
          ['To', to, setTo],
        ] as const
      ).map(([label, value, set]) => (
        <label key={label} className="flex min-w-0 flex-1 basis-32 flex-col gap-1 text-[12px] text-ink-500">
          {label}
          <input
            type="date"
            className={inputClass}
            aria-label={`${what}: ${label.toLowerCase()} (UTC)`}
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      ))}
      <Button loading={busy} onClick={run}>
        <Download className="size-4" aria-hidden /> CSV
      </Button>
    </div>
  );
}
