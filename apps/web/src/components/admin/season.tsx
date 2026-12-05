'use client';
// Season: the current season, how its points spread, the board as the public sees it, and who is off the boards. A super
// admin can take someone off (boards only), put them back, and recompute the stored boards, each with a reason. A season
// starts and ends by a server setting, not here.
import { useState } from 'react';
import { BOARD_WHY_MIN, type AdminSeason } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Facts, Pill } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { messageOf } from '@/lib/api';
import { useAdminBoardExcludeMutation, useAdminBoardsRecomputeMutation, useAdminSeasonQuery } from '@/store/api';
import { Await, Empty, PageHead, Panel, PersonLink, ReasonDialog, day, num, useCan, when } from './admin-ui';

export function SeasonPage() {
  const q = useAdminSeasonQuery(undefined, { pollingInterval: 60_000 });
  return (
    <>
      <PageHead page="season" />
      <Await q={q}>
        {(d) => (
          <div className="grid gap-3 lg:grid-cols-2">
            <Now d={d} />
            <Spread d={d} />
            <Board d={d} />
            <Excluded d={d} />
          </div>
        )}
      </Await>
    </>
  );
}

function Now({ d }: { d: AdminSeason }) {
  const can = useCan();
  const [ask, setAsk] = useState(false);
  const [recompute, busy] = useAdminBoardsRecomputeMutation();
  const s = d.season;
  return (
    <Panel title={s.n ? `Season ${s.n}` : 'Pre-season'} term="season">
      <Facts
        rows={
          s.n
            ? [
                ['Dates (UTC)', `${day(s.t0)} to ${day(s.t1 - 1)}`],
                ['Week', `${s.week} of 6`],
                ['Days left', String(s.daysLeft)],
                ['On the board', num(d.players)],
              ]
            : [
                ['Season 1 starts', s.t1 ? day(s.t1) : 'no date set'],
                ['Season points', 'none yet'],
              ]
        }
      />
      {can.emergency && (
        <div className="mt-auto">
          <Button size="sm" onClick={() => setAsk(true)}>
            Recompute boards
          </Button>
          <ReasonDialog
            open={ask}
            onOpenChange={setAsk}
            calm
            min={BOARD_WHY_MIN}
            title="Recompute the boards?"
            description="The stored ratings and season points are worked out again from every result."
            confirmLabel="Recompute"
            busy={busy.isLoading}
            onConfirm={(why) =>
              void recompute({ why })
                .unwrap()
                .then(() => {
                  setAsk(false);
                  toast.ok('Boards recomputed');
                })
                .catch((e) => toast.error('Not done', messageOf(e)))
            }
          />
        </div>
      )}
    </Panel>
  );
}

function Spread({ d }: { d: AdminSeason }) {
  const max = Math.max(1, ...d.spread.map((b) => b.people));
  return (
    <Panel title="How points spread">
      {!d.players ? (
        <Empty title="No season points yet." />
      ) : (
        <ul className="flex flex-col gap-2">
          {d.spread.map((b) => (
            <li key={b.label} className="grid grid-cols-[72px_1fr_40px] items-center gap-3 text-[13px]">
              <span className="font-mono text-ink-300">{b.label}</span>
              <span className="h-2 overflow-hidden rounded-full bg-ink-800">
                <span className="block h-full rounded-full bg-signal" style={{ width: `${(b.people / max) * 100}%` }} />
              </span>
              <span className="text-right font-mono tabular-nums">{num(b.people)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const LIST = 'max-h-[360px] divide-y divide-ink-700 overflow-y-auto';
const ROW = 'flex flex-wrap items-center gap-2 py-2 text-[14px]';

function Board({ d }: { d: AdminSeason }) {
  return (
    <Panel title="Season board">
      {!d.board.length ? (
        <Empty title="No one is on it yet." />
      ) : (
        <ol className={LIST}>
          {d.board.map((p) => (
            <li key={p.id} className={ROW}>
              <span className="w-6 font-mono text-[12px] text-ink-500">{p.rank}</span>
              <PersonLink id={p.id} handle={p.handle} />
              {p.rating != null && (
                <span className="hidden font-mono text-[12px] text-ink-500 sm:inline">rating {p.rating}</span>
              )}
              <span className="ml-auto font-mono tabular-nums">{num(p.points)}</span>
              <BoardExclude id={p.id} name={'@' + p.handle} excluded={false} />
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function Excluded({ d }: { d: AdminSeason }) {
  return (
    <Panel title="Off the boards" term="season.excluded">
      {!d.excluded.length ? (
        <Empty title="No one is excluded." />
      ) : (
        <ul className={LIST}>
          {d.excluded.map((p) => (
            <li key={p.id} className={ROW}>
              <PersonLink id={p.id} handle={p.handle} />
              <Pill>{num(p.points)} points</Pill>
              <span className="ml-auto">
                <BoardExclude id={p.id} name={p.handle ? '@' + p.handle : 'this person'} excluded />
              </span>
              <span className="basis-full text-[12px] text-ink-500">
                {p.by}, {when(p.at)}: {p.why}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** "Exclude" / "Include": super only, with a reason */
export function BoardExclude({ id, name, excluded }: { id: string; name: string; excluded: boolean }) {
  const can = useCan();
  const [ask, setAsk] = useState(false);
  const [change, changing] = useAdminBoardExcludeMutation();
  if (!can.emergency) return null;
  return (
    <>
      <Button size="sm" onClick={() => setAsk(true)}>
        {excluded ? 'Include' : 'Exclude'}
      </Button>
      <ReasonDialog
        open={ask}
        onOpenChange={setAsk}
        calm
        min={BOARD_WHY_MIN}
        title={excluded ? `Put ${name} back on the boards?` : `Take ${name} off the boards?`}
        description={excluded ? 'They rank again at once.' : 'Boards only: their points and profile stay as they are.'}
        confirmLabel={excluded ? 'Include' : 'Exclude'}
        busy={changing.isLoading}
        onConfirm={(why) =>
          void change({ id, excluded: !excluded, why })
            .unwrap()
            .then((o) => {
              setAsk(false);
              toast.ok(o.excluded ? 'Off the boards' : 'Back on the boards');
            })
            .catch((e) => toast.error('Not done', messageOf(e)))
        }
      />
    </>
  );
}
