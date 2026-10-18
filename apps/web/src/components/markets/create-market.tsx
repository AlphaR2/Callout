'use client';
// Make a market on an upcoming duel, in three steps: ask (a template, a trader, perhaps a second trader or a number), review
// (the question and the rule the show's own facts make, exactly as Panta will hold them), then pay (Panta's fee and the
// transaction, checked, signed in the wallet, sent). The maker earns Panta's creator share of the trading fees on it.
import type { MarketView, ShowMarkets } from '@earnduel/contract';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FieldShell, inputClass } from '@/components/ui/field';
import { Notice } from '@/components/ui/misc';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { ApiFailure, api, data } from '@/lib/api';
import { whenText } from '@/lib/when';
import { useAppDispatch } from '@/store';
import { rest } from '@/store/api';
import { dollars } from './format';
import { STAGE_TEXT, useTx } from './use-tx';

type Preview = Awaited<ReturnType<typeof preview>>;
type Created = Awaited<ReturnType<typeof create>>;
type Ask = { template: MarketView['template']; subject: string; other?: string; n?: number };
const preview = (id: string, body: Ask) => data(api.previewMarket({ params: { id }, body }), 200);
const create = (id: string, body: Ask) => data(api.createMarket({ params: { id }, body }), 201);

export function CreateMarket({
  roomId,
  markets,
  onClose,
  ensureWallet,
  askAck,
}: {
  roomId: string;
  markets: ShowMarkets;
  onClose: () => void;
  ensureWallet: () => Promise<boolean>;
  askAck: () => Promise<boolean>;
}) {
  const dispatch = useAppDispatch();
  const tx = useTx();
  const first = markets.templates[0];
  const [template, setTemplate] = useState(first?.template ?? 'win');
  const [subject, setSubject] = useState(markets.seats[0]?.seat ?? '');
  const [other, setOther] = useState(markets.seats[1]?.seat ?? '');
  const [n, setN] = useState<number | undefined>(undefined);
  const [step, setStep] = useState<'ask' | 'review' | 'pay'>('ask');
  const [p, setP] = useState<Preview | null>(null);
  const [c, setC] = useState<Created | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const opt = markets.templates.find((t) => t.template === template);
  const nChoice = opt?.n ? (n && opt.n.includes(n) ? n : opt.n[0]) : undefined;
  const ask = useMemo<Ask>(
    () => ({ template, subject, ...(opt?.other ? { other } : {}), ...(nChoice !== undefined ? { n: nChoice } : {}) }),
    [template, subject, other, nChoice, opt],
  );
  const valid = !!opt && !!subject && (!opt.other || (!!other && other !== subject));

  async function review() {
    setProblem(null);
    setBusy(true);
    try {
      setP(await preview(roomId, ask));
      setStep('review');
    } catch (e) {
      setProblem(e instanceof ApiFailure ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  }
  async function toPay() {
    setProblem(null);
    setBusy(true);
    try {
      if (!(await askAck())) return;
      if (!(await ensureWallet())) return;
      setC(await create(roomId, ask));
      setStep('pay');
    } catch (e) {
      setProblem(e instanceof ApiFailure ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  }
  async function pay() {
    if (!c) return;
    const ok = await tx.run(c.tx, async (signature) => {
      await data(api.confirmMarket({ params: { id: c.market.id }, body: { signature } }), 200);
    });
    if (ok) {
      dispatch(rest.util.invalidateTags(['Markets']));
      toast.ok('Your market is open', 'Others can bet on it now.');
    }
  }

  const select = (
    id: string,
    label: string,
    value: string,
    set: (v: string) => void,
    items: Array<{ v: string; t: string }>,
  ) => (
    <FieldShell id={id} label={label}>
      <select id={id} className={inputClass} value={value} onChange={(e) => set(e.target.value)}>
        {items.map((i) => (
          <option key={i.v} value={i.v}>
            {i.t}
          </option>
        ))}
      </select>
    </FieldShell>
  );
  const seatItems = markets.seats.map((s) => ({ v: s.seat, t: `${s.name} · ${s.seat}` }));

  return (
    <Sheet
      open
      wide
      onOpenChange={(o) => !o && !tx.busy && onClose()}
      title="Make a market"
      kicker="Real USDC"
      description="Ask a yes-or-no question about this duel. Others bet YES or NO; Panta settles it from the duel’s public result."
      footer={
        tx.stage === 'done' ? (
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        ) : step === 'ask' ? (
          <div className="flex flex-row-reverse flex-wrap gap-3">
            <Button variant="primary" loading={busy} disabled={!valid} onClick={() => void review()}>
              Review
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          </div>
        ) : step === 'review' ? (
          <div className="flex flex-row-reverse flex-wrap gap-3">
            {p?.existing ? (
              <Button variant="primary" onClick={onClose}>
                Bet on the existing market
              </Button>
            ) : (
              <Button variant="primary" loading={busy} onClick={() => void toPay()}>
                Continue
              </Button>
            )}
            <Button variant="secondary" disabled={busy} onClick={() => setStep('ask')}>
              Back
            </Button>
          </div>
        ) : (
          <div className="flex flex-row-reverse flex-wrap gap-3">
            <Button variant="primary" loading={tx.busy} onClick={() => void pay()}>
              Sign and create · {dollars(c?.feeUsd ?? null)}
            </Button>
            <Button variant="secondary" disabled={tx.busy} onClick={onClose}>
              Cancel
            </Button>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {tx.stage === 'done' ? (
          <Notice tone="ok" title="Your market is open">
            “{c?.market.question}” People can bet on it until the first phase ends. You earn Panta’s creator share of
            the fees; claim them from Predictions once the market has graduated.
          </Notice>
        ) : step === 'ask' ? (
          <>
            {select(
              'mk-template',
              'The question',
              template,
              (v) => setTemplate(v as typeof template),
              markets.templates.map((t) => ({ v: t.template, t: t.label })),
            )}
            {opt && <p className="-mt-2 text-[13px] text-ink-300">{opt.hint}</p>}
            {select('mk-subject', 'Trader', subject, setSubject, seatItems)}
            {opt?.other &&
              select(
                'mk-other',
                'Than',
                other,
                setOther,
                seatItems.filter((s) => s.v !== subject),
              )}
            {opt?.n &&
              select(
                'mk-n',
                opt.nUnit === 'usd' ? 'By more than' : 'Top',
                String(nChoice),
                (v) => setN(Number(v)),
                opt.n.map((x) => ({ v: String(x), t: opt.nUnit === 'usd' ? `$${x.toLocaleString('en-US')}` : `${x}` })),
              )}
            <Notice tone="info">
              You earn a share of the trading fees on every bet on your market (Panta pays the maker about 20%). Panta
              charges a creation fee, shown before you sign.
            </Notice>
          </>
        ) : step === 'review' && p ? (
          <>
            <div className="flex flex-col gap-1">
              <b className="text-[17px]">{p.question}</b>
              <span className="text-[13px] text-ink-300">
                EarnDuel contest starts {whenText(p.startsAt)} · betting opens at once · resolves by{' '}
                {whenText(p.resolvesAt)}
              </span>
            </div>
            <details className="rounded-card border border-ink-700 p-4 text-[14px] text-ink-300">
              <summary className="cursor-pointer font-semibold text-paper">The rule that settles it</summary>
              <p className="mt-2 leading-relaxed">{p.rule}</p>
            </details>
            <Notice tone="info">
              {p.marketType === 'breaking'
                ? 'Panta’s fee for this market is about $20.'
                : 'Panta’s fee for this market is about $50.'}{' '}
              The exact amount is shown before you sign.
            </Notice>
            {p.existing && (
              <Notice tone="warn" title="This market already exists">
                Someone made it first. Bet on it instead (YES {p.existing.yesPrice ?? '–'}).
              </Notice>
            )}
          </>
        ) : (
          c && (
            <>
              <div className="flex flex-col gap-1">
                <b className="text-[17px]">{c.market.question}</b>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-card border border-ink-700 p-4 text-[14px]">
                <dt className="text-ink-500">Panta’s creation fee</dt>
                <dd className="font-semibold tabular-nums">{dollars(c.feeUsd)}</dd>
                <dt className="text-ink-500">Paid from</dt>
                <dd className="font-mono">{`${c.tx.wallet.slice(0, 4)}…${c.tx.wallet.slice(-4)}`}</dd>
              </dl>
              {tx.busy && <Notice tone="info">{STAGE_TEXT[tx.stage]}</Notice>}
              {tx.error && (
                <Notice tone="error" title={tx.error.message}>
                  {tx.error.reasons.length ? tx.error.reasons.join(' ') : null}
                </Notice>
              )}
            </>
          )
        )}
        {problem && <Notice tone="error">{problem}</Notice>}
      </div>
    </Sheet>
  );
}
