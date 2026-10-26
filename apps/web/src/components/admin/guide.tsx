'use client';
// The Guide: what everything in the admin area means, who may do what, what each audit action says, and what to do when
// something goes wrong. All of it is read from help-content.ts, the same words the little "i" popovers use.
import { Check, Minus, Search } from 'lucide-react';
import { useState } from 'react';
import { ADMIN_ACTIONS } from '@earnduel/contract';
import { inputClass } from '@/components/ui/field';
import { Card } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { PageHead, Panel } from './admin-ui';
import { go } from './admin-route';
import { AUDIT, GLOSSARY, PAGES, PAGE_IDS, ROLE_MATRIX, RUNBOOKS } from './help-content';

const GROUPS: Array<{ title: string; match: (k: string) => boolean }> = [
  { title: 'Rooms', match: (k) => k.startsWith('state.') || ['engine', 'evict', 'pass', 'seated'].includes(k) },
  { title: 'Broadcasting', match: (k) => k.startsWith('bc.') || ['access', 'limit', 'usage'].includes(k) },
  {
    title: 'People and safety',
    match: (k) => ['onboarded', 'handle', 'masked', 'void', 'finish', 'report', 'callout'].includes(k),
  },
  { title: 'The server', match: (k) => ['sockets', 'heap', 'rss', 'loop', 'uptime', 'jobs', 'store'].includes(k) },
  { title: 'Roles and records', match: (k) => k.startsWith('role.') || ['emergency', 'audit', 'goal'].includes(k) },
];

export function GuidePage() {
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const has = (...s: string[]) => !t || s.some((x) => x.toLowerCase().includes(t));
  const terms = Object.entries(GLOSSARY).filter(([k, v]) => has(k, v.title, v.body));
  const actions = ADMIN_ACTIONS.filter((a) => has(a, AUDIT[a].label, AUDIT[a].means));
  const books = RUNBOOKS.filter((r) => has(r.title, r.when, ...r.steps));
  const pages = PAGE_IDS.filter((p) => has(PAGES[p].title, PAGES[p].summary, ...PAGES[p].points));
  const roles = ROLE_MATRIX.filter((r) => has(r.what, 'analyst admin super'));
  const none = !terms.length && !actions.length && !books.length && !pages.length && !roles.length;
  return (
    <>
      <PageHead page="guide" />
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-500"
          aria-hidden
        />
        <input
          className={cn(inputClass, 'pl-11')}
          placeholder="Search the guide: “void”, “limit”, “engine”, “pass email”…"
          aria-label="Search the guide"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {none && <p className="text-ink-300">Nothing in the guide matches “{q}”. Try a shorter word.</p>}

      {pages.length > 0 && (
        <Panel title="Where things are">
          <ul className="grid gap-2 sm:grid-cols-2">
            {pages.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => go(p)}
                  className="flex h-full w-full flex-col items-start gap-0.5 rounded-xl border border-ink-700 p-3 text-left transition-colors hover:border-ink-500"
                >
                  <span className="font-semibold">{PAGES[p].title}</span>
                  <span className="text-[13px] text-ink-300">{PAGES[p].summary}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {roles.length > 0 && (
        <Panel title="Who can do what" term="role.admin">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[14px]">
              <thead className="ed-label-mono text-ink-500">
                <tr>
                  <th className="p-2 font-normal">What</th>
                  <th className="p-2 text-center font-normal">Analyst</th>
                  <th className="p-2 text-center font-normal">Admin</th>
                  <th className="p-2 text-center font-normal">Super</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-700">
                {roles.map((r) => (
                  <tr key={r.what}>
                    <td className="p-2">{r.what}</td>
                    {[r.analyst, r.admin, r.super].map((on, i) => (
                      <td key={i} className="p-2 text-center">
                        {on ? (
                          <Check className="mx-auto size-4 text-long" aria-label="yes" />
                        ) : (
                          <Minus className="mx-auto size-4 text-ink-500" aria-label="no" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {books.length > 0 && (
        <Panel title="What to do when…">
          <div className="flex flex-col gap-2">
            {books.map((r) => (
              <details key={r.id} className="group rounded-xl border border-ink-700 p-3 open:bg-ink-950/40">
                <summary className="cursor-pointer list-none font-semibold marker:hidden">{r.title}</summary>
                <p className="mt-2 text-[14px] text-ink-300">{r.when}</p>
                <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5 text-[14px] leading-relaxed">
                  {r.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </details>
            ))}
          </div>
        </Panel>
      )}

      {terms.length > 0 &&
        GROUPS.map((g) => {
          const list = terms.filter(([k]) => g.match(k));
          if (!list.length) return null;
          return (
            <Panel key={g.title} title={g.title}>
              <dl className="grid gap-3 sm:grid-cols-2">
                {list.map(([k, v]) => (
                  <div key={k} className="flex flex-col gap-0.5 rounded-xl border border-ink-700 p-3">
                    <dt className="font-semibold">{v.title}</dt>
                    <dd className="text-[14px] leading-relaxed text-ink-300">{v.body}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
          );
        })}

      {actions.length > 0 && (
        <Panel title="What the audit list says" term="audit">
          <Card className="divide-y divide-ink-700 border-0">
            {actions.map((a) => (
              <div key={a} className="flex flex-col gap-0.5 py-2.5 text-[14px]">
                <span className="font-semibold">
                  {AUDIT[a].label} <span className="font-mono text-[12px] font-normal text-ink-500">{a}</span>
                </span>
                <span className="text-ink-300">{AUDIT[a].means}</span>
              </div>
            ))}
          </Card>
        </Panel>
      )}
    </>
  );
}
