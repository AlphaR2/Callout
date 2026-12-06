'use client';
// One profile for everyone in Callout (decided 27 Nov 2026), drawn in the founder's analyst-page design and opened in
// his analyst page's place (`SEAMS.profile`; /u/<handle>). Tapping a person anywhere (an analyst on a call, a row on
// the boards, a search result) opens it. From our server:
// - EarnDuel's header (GET /v1/users/:handle): name, @handle, picture, followers and following, bio, privacy, whether
//   you follow them;
// - what Callout adds under it (GET /v1/users/:handle/callout): Rating, season place, bouts, closed trades, activity;
// - an analyst's calls record (GET /v1/analysts/:handle), shown as his page shows it.
// Follow is EarnDuel's follow; Call out opens New bout with them picked (anyone registered, decided 28 Nov 2026). A private
// profile shows its header only; open positions never show (docs/RULES.md rule 2).
import {
  analystRecord,
  calloutProfile,
  publicProfile,
  type AnalystRecord,
  type CalloutProfile,
  type PublicProfile,
} from '@earnduel/contract';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { z } from 'zod';
import { emit } from '@/callout/core/bus';
import { openBoutSetup } from '@/callout/core/bouts';
import { CALLS, initials } from '@/callout/core/calls';
import { agoTxt, sgnPct } from '@/callout/core/format';
import { FRIENDS } from '@/callout/core/room';
import { ST } from '@/callout/core/state';
import { TRADE, playCall } from '@/callout/core/trade';
import { go, toast } from '@/callout/core/ui';
import { SEAMS } from '@/callout/seams';
import { PnlPill, SideTag, VTick } from '@/callout/ui/Bits';
import { Icon } from '@/callout/ui/Icon';

interface Loaded {
  head: PublicProfile | null;
  body: CalloutProfile | null;
  record: AnalystRecord | null;
  /** the server said there is no such person (or a block hides them) */
  gone: boolean;
}

const WHY: Record<string, string> = {
  tp: 'Take hit',
  sl: 'Stopped',
  manual: 'Closed',
  analyst: 'Closed with the analyst',
  bell: 'At the bell',
  guard: 'Guardrail',
};
const STATUS: Record<string, string> = {
  target: 'Target hit',
  stopped: 'Stopped',
  expired: 'Expired',
  closed: 'Closed early',
};
const fmtK = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n));
const rFmt = (x: number | null | undefined) => (x == null ? '–' : (x > 0 ? '+' : '') + x.toFixed(1));

export interface ProfileDeps {
  api: string;
  fetch?: typeof fetch;
}

/** a trade's price without the float noise: six significant digits */
const px = (n: number): string => String(+n.toPrecision(6));

export function connectProfile(d: ProfileDeps) {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  const cache = new Map<string, Loaded>();

  async function get<T>(path: string, parse: z.ZodType<T>): Promise<T | number> {
    try {
      /* always fresh: the server lets a browser keep a profile 10 s, which would undo a follow on screen */
      const r = await doFetch(api + path, { credentials: 'include', cache: 'no-store' });
      if (!r.ok) return r.status;
      const p = parse.safeParse(await r.json());
      return p.success ? p.data : 500;
    } catch {
      return 0;
    }
  }

  /** the handle a key means: his "you" is you, a board key carries an "@" */
  const handleOf = (k: string) => (k === 'you' ? (SEAMS.me?.handle ?? null) : k.replace(/^@/, '').toLowerCase());

  async function load(h: string) {
    const enc = encodeURIComponent(h);
    const [head, body] = await Promise.all([
      get(`/v1/users/${enc}`, publicProfile),
      get(`/v1/users/${enc}/callout`, calloutProfile),
    ]);
    const record =
      typeof body === 'object' && body.analyst && !body.hidden ? await get(`/v1/analysts/${enc}`, analystRecord) : null;
    cache.set(h, {
      head: typeof head === 'object' ? head : null,
      body: typeof body === 'object' ? body : null,
      record: typeof record === 'object' && record ? record : null,
      gone: head === 404 || body === 404,
    });
    TRADE.anV++;
    emit('trade');
  }

  async function follow(h: string, on: boolean) {
    try {
      const r = await doFetch(`${api}/v1/users/${encodeURIComponent(h)}/${on ? 'follow' : 'unfollow'}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      if (!r.ok) return toast(r.status === 401 ? 'Sign in first' : 'That did not work: try again');
      /* the analysts you follow on You follow the same list */
      if (on) ST.follows.add(h);
      else ST.follows.delete(h);
      emit('you');
      await load(h);
    } catch {
      toast('No connection: try again');
    }
  }

  function callOut(h: string, name: string) {
    const f = FRIENDS.find((x) => x.h === h) ?? { h, n: name };
    if (!FRIENDS.includes(f)) FRIENDS.push(f);
    openBoutSetup([f]);
  }

  function Page({ h }: { h: string }) {
    const L = cache.get(h);
    const [busy, setBusy] = useState(false);
    const [tab, setTab] = useState<'bouts' | 'trades' | 'activity'>('bouts');
    if (!L) return <div className="empty">Loading the profile…</div>;
    if (L.gone || !L.head) return <div className="empty">No one goes by @{h}.</div>;
    const P = L.head,
      B = L.body,
      R = L.record,
      self = P.self;
    const name = P.displayName ?? '@' + P.handle;
    const friends = !self && P.viewerFollows && !!B?.followsYou;
    const kicker = B?.analyst ? 'Analyst' : 'Trader';
    const open = CALLS.filter((c) => c.a === h && c.status === 'open');
    const doFollow = async () => {
      setBusy(true);
      await follow(h, !P.viewerFollows);
      setBusy(false);
    };
    return (
      <>
        <button className="backb" id="anBack" onClick={() => (history.length > 1 ? history.back() : go('trade'))}>
          <Icon name="back" size={16} />
          Back
        </button>
        <div className="a-head co-prof-head">
          <span className="av l co-prof-av">
            {P.image ? (
              // eslint-disable-next-line @next/next/no-img-element -- our own avatar, already 256 px (profiles.ts)
              <img src={P.image} alt="" />
            ) : (
              initials(name)
            )}
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <span className="lbl">{kicker}</span>
            <h1>
              {name}
              {B?.analyst ? <VTick size={18} /> : null}
            </h1>
            <span className="co-prof-meta">
              @{P.handle}
              {P.followers != null ? (
                <>
                  {' '}
                  · <b>{fmtK(P.followers)}</b> {P.followers === 1 ? 'follower' : 'followers'}
                </>
              ) : null}
              {P.following != null ? (
                <>
                  {' '}
                  · <b>{fmtK(P.following)}</b> following
                </>
              ) : null}
              {B?.followsYou && !self ? (
                <>
                  {' '}
                  · <em>Follows you</em>
                </>
              ) : null}
            </span>
          </div>
          {B?.rating ? (
            <div className={'rt-badge ' + (B.rating.ranked ? '' : 'off')}>
              <b>{B.rating.ranked ? rFmt(B.rating.r) : '–'}</b>
              <small>{B.rating.ranked ? 'Rating' : `${Math.min(B.rating.days, 10)}/10 days`}</small>
            </div>
          ) : null}
        </div>
        {P.bio ? <p className="co-prof-bio">{P.bio}</p> : null}

        <div className="co-prof-actions">
          {self ? (
            <button className="btn ghost" onClick={() => SEAMS.me?.profile()}>
              Edit profile
            </button>
          ) : (
            <>
              <button
                className={'btn ' + (P.viewerFollows ? 'quiet' : 'ghost')}
                id="anFollow"
                disabled={busy}
                onClick={() => void doFollow()}
              >
                {friends ? 'Friends' : P.viewerFollows ? 'Following' : B?.followsYou ? 'Follow back' : 'Follow'}
              </button>
              <button className="btn" onClick={() => callOut(h, name)}>
                Call out
              </button>
            </>
          )}
        </div>

        {B?.hidden ? (
          <div className="empty">This profile is private.</div>
        ) : B ? (
          <>
            <div className="stats s5">
              {B.analyst && R ? (
                <>
                  <div className="box">
                    <b className={(R.ret ?? 0) >= 0 ? 'up' : 'dn'}>{R.n ? sgnPct(R.ret as number, 1) : '–'}</b>
                    <small>Return</small>
                  </div>
                  <div className="box">
                    <b className="dn">{R.n ? '−' + (R.dd as number).toFixed(1) + '%' : '–'}</b>
                    <small>Max DD</small>
                  </div>
                  <div className="box">
                    <b>{`${R.right}–${R.wrong}`}</b>
                    <small>Calls</small>
                  </div>
                </>
              ) : (
                <>
                  <div className="box">
                    <b>{B.season ? B.season.points.toLocaleString('en-US') : '–'}</b>
                    <small>Season pts</small>
                  </div>
                  <div className="box">
                    <b>{B.season?.rank ? '#' + B.season.rank : '–'}</b>
                    <small>Season place</small>
                  </div>
                  <div className="box">
                    <b>{B.bouts?.played ?? 0}</b>
                    <small>Bouts</small>
                  </div>
                </>
              )}
              <div className="box">
                <b>{rFmt(B.rating?.avg)}</b>
                <small>Day Edge</small>
              </div>
              <div className="box">
                <b>{B.bouts?.belts ?? 0}</b>
                <small>Belts</small>
              </div>
            </div>

            {B.analyst ? (
              <>
                <div className="h-sec">Open calls</div>
                {open.length ? (
                  open.map((c) => (
                    <button className="crow" key={c.id} onClick={() => playCall(c)}>
                      <span className="pl">
                        <Icon name="play" size={14} />
                      </span>
                      <span className="m">
                        <b>
                          {`${c.pair.s}/USDT `}
                          <SideTag side={c.side} />
                        </b>
                        <small>{`${c.tf} · ${agoTxt(Date.now() - c.t0)}`}</small>
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="empty">No open calls right now.</div>
                )}
                <div className="h-sec">Past calls · graded</div>
                {R?.closed.length ? (
                  R.closed.slice(0, 20).map((c) => (
                    <div className="crow" key={c.id}>
                      <span className={'g ' + ((c.result ?? 0) > 0 ? 'ok' : 'no')}>
                        <Icon name={(c.result ?? 0) > 0 ? 'check' : 'x'} size={14} />
                      </span>
                      <span className="m">
                        <b>{`${c.sym} ${c.side}`}</b>
                        <small>{`${STATUS[c.status] ?? c.status}${c.edge != null ? ` · Edge ${c.edge > 0 ? '+' : ''}${c.edge}` : ''} · ${c.tf} · ${agoTxt(Date.now() - (c.closedAt ?? c.t0))}`}</small>
                      </span>
                      <span className="r">
                        <PnlPill v={c.result ?? 0}>{sgnPct(c.result ?? 0)}</PnlPill>
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="empty">No graded calls yet.</div>
                )}
              </>
            ) : null}

            <div className="seg co-prof-tabs" role="tablist" aria-label="Profile">
              {(
                [
                  ['bouts', 'Bouts'],
                  ['trades', 'Closed trades'],
                  ['activity', 'Activity'],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={tab === k}
                  className={tab === k ? 'on' : ''}
                  onClick={() => setTab(k)}
                >
                  {l}
                </button>
              ))}
            </div>

            {tab === 'bouts' ? (
              B.bouts?.recent.length ? (
                B.bouts.recent.map((b, i) => (
                  <div className="crow" key={i}>
                    <span className={'g ' + (b.place === 1 ? 'ok' : '')}>
                      <Icon name="trophy" size={14} />
                    </span>
                    <span className="m">
                      <b>{b.title}</b>
                      <small>{`${b.solo ? 'Solo' : b.place ? `#${b.place} of ${b.of}` : 'Played'}${b.edge != null ? ` · Edge ${b.edge > 0 ? '+' : ''}${b.edge}` : ''} · ${agoTxt(Date.now() - b.at)}`}</small>
                    </span>
                  </div>
                ))
              ) : (
                <div className="empty">No bouts yet.</div>
              )
            ) : null}

            {tab === 'trades' ? (
              B.trades.length ? (
                B.trades.map((t, i) => (
                  <div className="crow" key={i}>
                    <span className="m">
                      <b>
                        {`${t.sym} `}
                        <SideTag side={t.side} />
                        {t.lev > 1 ? ` ${t.lev}×` : ''}
                      </b>
                      <small>{`${WHY[t.why ?? ''] ?? 'Closed'} · ${px(t.entry)} → ${px(t.exit)} · ${agoTxt(Date.now() - t.closedAt)}`}</small>
                    </span>
                    <span className="r">
                      <PnlPill v={t.pct}>{sgnPct(t.pct)}</PnlPill>
                    </span>
                  </div>
                ))
              ) : (
                <div className="empty">No closed trades yet.</div>
              )
            ) : null}

            {tab === 'activity' ? (
              B.activity.length ? (
                B.activity.map((x, i) => (
                  <div className="crow co-prof-act" key={i}>
                    <span className="m">
                      <b>{x.text}</b>
                      <small>{agoTxt(Date.now() - x.at)}</small>
                    </span>
                    {x.result != null ? (
                      <span className="r">
                        <PnlPill v={x.result}>
                          {x.kind === 'bout' ? `Edge ${x.result > 0 ? '+' : ''}${x.result}` : sgnPct(x.result)}
                        </PnlPill>
                      </span>
                    ) : null}
                  </div>
                ))
              ) : (
                <div className="empty">Nothing yet.</div>
              )
            ) : null}
          </>
        ) : null}
      </>
    );
  }

  SEAMS.profile = {
    open(k: string) {
      const h = handleOf(k);
      if (!h) return;
      TRADE.anKey = h;
      TRADE.anV++;
      go('analyst');
      void load(h);
    },
    render: (k: string): ReactNode => <Page h={k} />,
  };

  return {
    stop() {
      SEAMS.profile = null;
    },
  };
}
