'use client';
// The admin area's shared pieces: the page header with its "What is this page?" strip, stat tiles, panels, the explained empty
// state, the two-press confirm, the typed-reason dialog for emergency controls, a usage meter, small bar and line charts, and
// the helpers every page uses (time, who may do what). Tokens only; the look follows the rest of the app.
import { ChevronDown } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { TextAreaField } from '@/components/ui/field';
import { Card, Pill, Skeleton, type Tone } from '@/components/ui/misc';
import { Modal } from '@/components/ui/sheet';
import { cn } from '@/lib/cn';
import { useAdminMeQuery } from '@/store/api';
import { go } from './admin-route';
import { GLOSSARY, PAGES, type PageId, type TermKey } from './help-content';
import { InfoTip } from './info';

/* ---------------- time and text ---------------- */
export const ago = (t: number, now = Date.now()) => {
  const s = Math.max(0, Math.round((now - t) / 1000));
  return s < 60
    ? `${s}s ago`
    : s < 3600
      ? `${Math.round(s / 60)}m ago`
      : s < 86400
        ? `${Math.round(s / 3600)}h ago`
        : `${Math.round(s / 86400)}d ago`;
};
export const span = (sec: number) =>
  sec < 3600
    ? `${Math.round(sec / 60)} min`
    : sec < 172800
      ? `${(sec / 3600).toFixed(1)} h`
      : `${Math.round(sec / 86400)} days`;
/** "2026-10-24 19:30" (UTC) */
export const when = (t: number) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
export const day = (t: number) => new Date(t).toISOString().slice(0, 10);
export const num = (n: number) => n.toLocaleString('en-US');
export const failed = (q: { error?: unknown }) =>
  (q.error as { message?: string } | undefined)?.message ?? 'Could not load.';
/** nothing to show yet: not answered, and not failed */
export const waiting = (q: { data?: unknown; error?: unknown }) => !q.data && !q.error;

/* ---------------- who may do what ---------------- */
/** what the signed-in admin may do (the server decides again on every call; this only hides what would be refused) */
export function useCan() {
  const me = useAdminMeQuery();
  return {
    act: me.data?.can.act ?? false,
    emergency: me.data?.can.emergency ?? false,
    team: me.data?.can.team ?? false,
    role: me.data?.role ?? null,
    email: me.data?.email ?? null,
  };
}

/* ---------------- page header ---------------- */
/** the page's title and one line; "What is this page?" opens a short explanation (closed until asked for) */
export function PageHead({ page, actions }: { page: PageId; actions?: ReactNode }) {
  const p = PAGES[page];
  const [open, setOpen] = useState(false);
  return (
    <header className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="ed-heading-m text-paper">{p.title}</h1>
          <p className="max-w-2xl text-[15px] text-ink-300">{p.summary}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] text-ink-500 transition-colors hover:bg-ink-800 hover:text-paper"
          >
            About this page
            <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
          </button>
        </div>
      </div>
      {open && (
        <ul className="flex flex-col gap-1.5 border-l-2 border-ink-700 py-0.5 pl-4 text-[13px] leading-relaxed text-ink-300">
          {p.points.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
    </header>
  );
}

/* ---------------- blocks ---------------- */
export function Stat({
  label,
  value,
  sub,
  tone,
  term,
  onClick,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
  term?: TermKey;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="ed-label-mono text-ink-500">{label}</span>
      <span
        className={cn(
          'font-mono text-[26px] leading-tight font-bold tabular-nums',
          tone === 'short' && 'text-short',
          tone === 'amber' && 'text-amber',
          tone === 'long' && 'text-long',
        )}
      >
        {value}
      </span>
      {sub && <span className="text-[13px] text-ink-300">{sub}</span>}
    </>
  );
  /* the explanation sits beside the card, not inside the button (a button cannot hold a button) */
  const tip = term && <InfoTip term={term} className="absolute top-3 right-3" />;
  return onClick ? (
    <div className="relative">
      <button
        type="button"
        onClick={onClick}
        className="flex w-full flex-col gap-1 rounded-card border border-ink-700 bg-ink-900 p-4 text-left transition-colors hover:border-ink-500"
      >
        {body}
      </button>
      {tip}
    </div>
  ) : (
    <Card className="relative flex flex-col gap-1 p-4">
      {body}
      {tip}
    </Card>
  );
}

export function Panel({
  title,
  term,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  term?: TermKey;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn('flex flex-col gap-3 p-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1 font-semibold">
          {title}
          {term && <InfoTip term={term} />}
        </h2>
        {actions}
      </div>
      {children}
    </Card>
  );
}

/** an empty list that says why it is empty and what to do */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-1 rounded-xl border border-dashed border-ink-700 p-4">
      <p className="font-semibold text-paper">{title}</p>
      {children && <p className="max-w-xl text-[14px] text-ink-300">{children}</p>}
    </div>
  );
}

export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-24" />
      ))}
    </div>
  );
}

export function ErrorLine({ q }: { q: { error?: unknown } }) {
  return (
    <p role="alert" className="text-short">
      {failed(q)}
    </p>
  );
}

/** a finished lookup, or why not: draws `children` only with data */
export function Await<T>({
  q,
  children,
  rows,
}: {
  q: { data?: T | undefined; error?: unknown; isError?: boolean };
  children: (data: T) => ReactNode;
  rows?: number;
}) {
  if (q.data) return <>{children(q.data)}</>;
  if (q.error || q.isError) return <ErrorLine q={q} />;
  return <Loading {...(rows ? { rows } : {})} />;
}

/** a person's handle (or name) that opens their sheet */
export function PersonLink({ id, handle, name }: { id?: string | null; handle?: string | null; name?: string }) {
  const label = handle ? '@' + handle : (name ?? 'someone');
  if (!id) return <span className="text-ink-300">{label}</span>;
  return (
    <button
      type="button"
      onClick={() => go('people', id)}
      className="font-semibold text-paper underline-offset-2 hover:text-signal hover:underline"
    >
      {label}
    </button>
  );
}

/* ---------------- actions ---------------- */
/** a button that asks twice: the first press arms it for four seconds, the second does it */
export function ConfirmButton({
  label,
  confirm,
  onConfirm,
  busy,
}: {
  label: string;
  confirm: string;
  onConfirm: () => void;
  busy?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  return (
    <Button
      size="sm"
      variant={armed ? 'danger' : 'secondary'}
      loading={!!busy}
      onClick={() => {
        if (!armed) {
          setArmed(true);
          setTimeout(() => setArmed(false), 4000);
        } else {
          setArmed(false);
          onConfirm();
        }
      }}
    >
      {armed ? confirm : label}
    </Button>
  );
}

/** a typed reason that is written to the audit list with the admin's name: the emergency controls (at least 10 characters,
 *  red), and any other change that needs a why (`calm`) */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  busy,
  onConfirm,
  min = 10,
  calm = false,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: (why: string) => void;
  min?: number;
  /** a safe, reversible change: the confirm button is not red */
  calm?: boolean;
}) {
  const [why, setWhy] = useState('');
  const ok = why.trim().length >= min;
  return (
    <Modal
      open={open}
      onOpenChange={(o) => {
        if (!o) setWhy('');
        onOpenChange(o);
      }}
      title={title}
      description={description}
      actions={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={calm ? 'primary' : 'danger'}
            loading={!!busy}
            disabled={!ok}
            onClick={() => {
              onConfirm(why.trim());
              setWhy('');
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <TextAreaField
        label="Why"
        hint={`At least ${min} characters. It is kept in the audit list with your name.`}
        value={why}
        maxLength={200}
        onChange={(e) => setWhy(e.target.value)}
      />
    </Modal>
  );
}

/* ---------------- numbers ---------------- */
/** minutes used against a limit; amber from 80%, red at 100% */
export function Meter({ value, max, className }: { value: number; max: number | null; className?: string }) {
  if (!max) return <span className={cn('text-[13px] text-ink-500', className)}>no limit</span>;
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <span
        className="h-1.5 w-24 overflow-hidden rounded-full bg-ink-700"
        role="meter"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span
          className={cn('block h-full rounded-full', pct >= 100 ? 'bg-short' : pct >= 80 ? 'bg-amber' : 'bg-long')}
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="font-mono text-[12px] text-ink-300 tabular-nums">
        {value}/{max}
      </span>
    </span>
  );
}

/** one bar a day (or any series): the height is the value, the last bar is today */
export function Bars({
  title,
  term,
  points,
  total,
}: {
  title: string;
  term?: TermKey;
  points: Array<{ label: string; value: number }>;
  total?: ReactNode;
}) {
  const max = Math.max(1, ...points.map((p) => p.value));
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <span className="ed-label-mono flex items-center gap-1 text-ink-500">
          {title}
          {term && <InfoTip term={term} />}
        </span>
        {total != null && <span className="font-mono text-[15px] tabular-nums">{total}</span>}
      </div>
      <div className="flex h-24 items-end gap-1" role="img" aria-label={`${title}, last ${points.length} days`}>
        {points.map((p, i) => (
          <span
            key={p.label}
            title={`${p.label}: ${p.value}`}
            className={cn('min-h-[2px] flex-1 rounded-t', i === points.length - 1 ? 'bg-signal' : 'bg-signal/50')}
            style={{ height: `${Math.max(2, (p.value / max) * 100)}%` }}
          />
        ))}
      </div>
      <div className="flex justify-between font-mono text-[11px] text-ink-500">
        <span>{points[0]?.label.slice(5)}</span>
        <span>{points.at(-1)?.label.slice(5)}</span>
      </div>
    </Card>
  );
}

/** a line over time (the server's own numbers) */
export function Chart({
  title,
  term,
  unit,
  points,
  limit,
  className,
}: {
  title: string;
  term?: TermKey;
  unit: string;
  points: Array<{ t: number; v: number }>;
  /** a line the value must not reach (the heap limit) */
  limit?: number | null;
  className?: string;
}) {
  const W = 600,
    H = 120;
  const vs = points.map((p) => p.v);
  const max = Math.max(1, ...(limit ? [limit] : []), ...vs);
  const t0 = points[0]?.t ?? 0,
    t1 = points.at(-1)?.t ?? 1;
  const x = (t: number) => (t1 === t0 ? W : ((t - t0) / (t1 - t0)) * W);
  const y = (v: number) => H - (v / max) * (H - 6) - 3;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const last = vs.at(-1);
  return (
    <Card className={cn('flex flex-col gap-2 p-4', className)}>
      <div className="flex items-baseline justify-between">
        <span className="ed-label-mono flex items-center gap-1 text-ink-500">
          {title}
          {term && <InfoTip term={term} />}
        </span>
        <span className="font-mono text-[15px] tabular-nums">{last == null ? '' : `${last} ${unit}`}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} over time`} className="h-28 w-full text-signal">
        {limit ? (
          <line
            x1="0"
            x2={W}
            y1={y(limit)}
            y2={y(limit)}
            className="stroke-short"
            strokeDasharray="4 4"
            strokeWidth="1"
          />
        ) : null}
        {points.length > 1 && (
          <path d={line} fill="none" stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      <span className="text-[12px] text-ink-500">
        {points.length > 1
          ? `last ${span(Math.round((t1 - t0) / 1000))}, peak ${Math.max(...vs)} ${unit}`
          : 'collecting samples…'}
      </span>
    </Card>
  );
}

/** the pill for a room state or a broadcast state; hover for what it means */
export function StatePill({ state, kind = 'room' }: { state: string; kind?: 'room' | 'broadcast' }) {
  const tone: Tone =
    state === 'live'
      ? 'long'
      : state === 'doors' || state === 'starting'
        ? 'signal'
        : state === 'failed'
          ? 'short'
          : state === 'stopping'
            ? 'amber'
            : 'neutral';
  const key = `${kind === 'room' ? 'state' : 'bc'}.${state}` as TermKey;
  const t = (GLOSSARY as Record<string, { body: string } | undefined>)[key];
  return (
    <span title={t?.body}>
      <Pill tone={tone}>{state}</Pill>
    </span>
  );
}

/** the value after a short pause: a search box asks the server once the typing stops */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
