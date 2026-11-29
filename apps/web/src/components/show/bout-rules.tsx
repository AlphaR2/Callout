'use client';
// How a Callout bout is played, in plain words (29 Nov 2026): what Edge is and why it ranks, what happens to coins and
// season points, and the limits on the practice account. Shown before a bout is made (the setup), when a player is
// about to take a seat (the boarding pass) and to the host in the lobby, so nobody finds out at the result. The numbers
// are the server's rules (packages/paper/src/edge.ts, modules/points, modules/bouts): keep them equal.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/sheet';
import { useMeQuery, useMyPrefsQuery, useSavePrefsMutation } from '@/store/api';
import { BOUT } from '@earnduel/contract';
import { cn } from '@/lib/cn';

const usd = (n: number) => '$' + n.toLocaleString('en-US');

function Part({ title, children, fold = false }: { title: string; children: ReactNode; fold?: boolean }) {
  const body = <div className="flex flex-col gap-1.5 text-[14px] leading-relaxed text-ink-300">{children}</div>;
  if (fold)
    return (
      <details className="group border-t border-ink-700 pt-3">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-[14px] font-semibold text-paper">
          {title}
          <span aria-hidden className="text-ink-500 transition-transform group-open:rotate-90">
            ›
          </span>
        </summary>
        <div className="pt-2">{body}</div>
      </details>
    );
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-[14px] font-semibold text-paper">{title}</h3>
      {body}
    </section>
  );
}

/** The guide's parts, with no frame: in the Rules sheet it is a section, in the modal it is the page. */
export function BoutRulesBody({
  stake,
  solo = false,
  fold = false,
  className,
}: {
  /** the short version first, every other part folded away (the modal) */
  fold?: boolean;
  /** the coins each player stakes (0 or absent: none is known yet) */
  stake?: number;
  /** a solo session has no stake or prize, so its coin part is left out */
  solo?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <Part title="The short version">
        <p>
          Everyone trades the same markets on a practice account of <b className="text-paper">{usd(BOUT.account)}</b>{' '}
          (not your coins). The bout does not go to whoever makes the most money. It goes to whoever trades{' '}
          <b className="text-paper">best for the risk they took</b>. That score is called Edge.
        </p>
      </Part>

      <Part title="What Edge is" fold={fold}>
        <p>
          Edge runs from <b className="text-paper">−100 to +100</b>. It is your profit measured against how much your
          trades could normally swing: the size of each trade times how far that market usually moves in the time you
          held it.
        </p>
        <p>
          Example: a {usd(10_000)} trade in a market that usually moves about $20 over your holding time. Make $20 and
          your Edge is +50. Make the same $20 with a {usd(50_000)} trade (a usual swing of about $100) and your Edge is
          only +10. Same profit, but the second one risked five times as much for it.
        </p>
        <p>A big loss on a big trade lands near −100. A lucky win on a tiny trade does not climb the ranking.</p>
      </Part>

      <Part title="When Edge counts" fold={fold}>
        <p>
          A round counts when you held a position of at least <b className="text-paper">{usd(10_000)}</b> for at least{' '}
          <b className="text-paper">30% of the round</b>. A losing trade of that size counts even if you closed it
          early.
        </p>
        <p>
          If you did not trade, traded too small, or never held long enough, you have no Edge for the round and place
          after everyone who does. Realised profit breaks a tie.
        </p>
      </Part>

      <Part title="Who wins" fold={fold}>
        <p>
          Every heat is ranked on Edge. The top two go through to the next stage; a field of 8 or 16 plays heats, then
          semi-finals, then a final. Final places go by how far you got, then your Edge in your last heat. Someone put
          out by the loss limit, or who leaves, places last.
        </p>
      </Part>

      {!solo && (
        <Part title="Coins" fold={fold}>
          <p>
            {stake ? (
              <>
                Each player stakes <b className="text-paper">{stake.toLocaleString('en-US')} coins</b>, held when the
                host rings the bell.
              </>
            ) : (
              <>Each player stakes the same coins, held when the host rings the bell.</>
            )}{' '}
            2% of it is burned. What is left moves by <b className="text-paper">stake × Edge ÷ 100</b>: Edge +40 on 500
            coins returns 200 more, and Edge −100 loses it all.
          </p>
          <p>
            A prize pool pays the top three places 60%, 30% and 10%, shared only between players who are not on the same
            address and who have not played the same group too often that day. You need at least {BOUT.minCoins} coins,
            and the stake, to take a seat.
          </p>
        </Part>
      )}

      <Part title="Season points" fold={fold}>
        <p>
          {solo ? 'A solo session pays 0 to 10 points by your Edge.' : 'A bout pays points by your place, plus 5.'} Only
          your first three bouts of a day count; later ones are practice and pay nothing.
        </p>
      </Part>

      <Part title="The limits" fold={fold}>
        <p>
          Trades start at {BOUT.startLeverage}× and go up to {BOUT.maxLeverage}× (never above the market&rsquo;s own
          maximum). If your account falls {BOUT.guardrailPct}% below its highest point, your trades are closed and your
          seat is locked for the rest of the round.
        </p>
      </Part>
    </div>
  );
}

/**
 * One line that opens the guide ("How Edge works"), and the guide itself as a modal. With `auto` it also opens by
 * itself the first time a signed-in person sees it, once per person on any device: the answer is kept in his saved
 * settings (`seenBoutGuide`, GET/PUT /v1/me/prefs), not in this browser.
 */
export function BoutGuide({
  stake,
  solo = false,
  auto = false,
  label = 'How Edge works',
  className,
}: {
  stake?: number;
  solo?: boolean;
  auto?: boolean;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const me = useMeQuery();
  const prefs = useMyPrefsQuery(undefined, { skip: !auto || !me.data });
  const [save] = useSavePrefsMutation();
  const shown = useRef(false);
  const unseen = auto && !!me.data && prefs.data != null && prefs.data['seenBoutGuide'] !== true;
  useEffect(() => {
    if (!unseen || shown.current) return;
    shown.current = true;
    setOpen(true);
    void save({ seenBoutGuide: true });
  }, [unseen, save]);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn('self-start text-[13px] font-semibold text-long underline-offset-2 hover:underline', className)}
      >
        {label}
      </button>
      <BoutGuideModal open={open} onOpenChange={setOpen} {...(stake != null ? { stake } : {})} solo={solo} />
    </>
  );
}

/** The guide as a modal that something else opens (his You: the "How Edge works" link on the Bouts tab). */
export function BoutGuideModal({
  open,
  onOpenChange,
  stake,
  solo = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  stake?: number;
  solo?: boolean;
}) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="How bouts and Edge work"
      actions={
        <Button variant="primary" onClick={() => onOpenChange(false)}>
          Got it
        </Button>
      }
    >
      <BoutRulesBody fold {...(stake != null ? { stake } : {})} solo={solo} />
    </Modal>
  );
}
