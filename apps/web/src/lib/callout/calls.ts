// Seam 3 of the Callout integration: analysts' calls, their voice clips, records, pools and comments from our server
// (apps/server/src/modules/calls). This fills his `CALLS`, `AN` and `PAST` and answers his calls seam (`SEAMS.calls`):
// - posting asks the server (an analyst only; the clip is uploaded first), closing too;
// - the server settles each call: a call that closed there is marked here and his `callClosed` event fires, so his
//   screens, notes and alerts follow; nothing is worked out here;
// - pools, stakes, records, Ratings, listens, copies and followers are the server's real numbers;
// - comments are real people's, loaded when his reel first asks for them.
// Validated with the contract's schemas before anything reaches his objects.
import {
  analystRecord,
  callComment,
  callView,
  pmChainInfo,
  pmMarket,
  type AnalystRecord as WireRecord,
  type CallView,
} from '@earnduel/contract';
import { z } from 'zod';
import { emit } from '@/callout/core/bus';
import { AN, CALLS, PAST, mkCall } from '@/callout/core/calls';
import { pairOf } from '@/callout/core/market';
import { ST } from '@/callout/core/state';
import { toast } from '@/callout/core/ui';
import { SEAMS, type CallsSeam } from '@/callout/seams';
import type { AnalystRecord, Call } from '@/callout/types/core';
import type { CallPool } from '@/callout/types/coins';
import type { Rating } from '@/callout/types/edge';
import type { Comment, MediaItem } from '@/callout/types/media';

/** what a look-only preview call says when you try to act on it */
const DEMO_ONLY = 'A preview call: back, fade and copy work on real calls';
/** how often the list of calls is read again (statuses, pools, counts) */
const POLL_MS = 5_000;
/* his analysts' avatar colours (core/calls.ts `AN`): a colour per handle, always the same */
const COLS = ['#B9BCC4', '#A2A6B0', '#C9CBD1', '#8E929C', '#E1E2DD', '#D8D9D3'];
const colOf = (h: string) => COLS[[...h].reduce((s, ch) => s + ch.charCodeAt(0), 0) % COLS.length]!;
/** a follower count as his cards write it: 24.3k */
const fol = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n));
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const listSchema = z.object({ calls: z.array(callView), canPost: z.boolean() });

/* the server's id of each call, both ways: his calls have number ids (kept for the account adapter's copies) */
const bySid = new Map<string, Call>();
const sidOf = new WeakMap<Call, string>();
/** his call for a server id, or null */
export const callBySid = (sid: string | null): Call | null => (sid ? (bySid.get(sid) ?? null) : null);
/** the server's id of one of his calls, or null */
export const sidOfCall = (c: Call | null | undefined): string | null => (c ? (sidOf.get(c) ?? null) : null);

export interface CallsDeps {
  api: string;
  fetch?: typeof fetch;
  /** the points adapter: read again after a stake or a payout moves coins */
  refreshPoints?: () => Promise<unknown>;
}

export function connectCalls(d: CallsDeps) {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  const views = new Map<string, CallView>();
  const records = new Map<string, AnalystRecord>();
  const ratings = new Map<string, Rating>();
  const comments = new Map<string, Comment[]>();
  /* when each call's comments were last asked for: asked again every few seconds while someone is looking, so other
     people's comments arrive as they are written */
  const loadingComments = new Map<string, number>();
  const COMMENTS_MS = 4_000;
  /* the handle of each analyst key ('you' is the person using the app) */
  const handleOf = new Map<string, string>();
  let canPost = false;
  /* USDC questions on the server (GET /v1/pm/usdc), and the calls you made a question from */
  let usdcOn = false;
  let making = false;
  const made = new Set<string>();
  let stopped = false;
  let timer: ReturnType<typeof setInterval> | null = null;

  async function call<T>(method: string, path: string, body: unknown, parse: z.ZodType<T>): Promise<T | string> {
    try {
      const r = await doFetch(api + path, {
        method,
        credentials: 'include',
        ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      });
      const json: unknown = await r.json().catch(() => null);
      if (r.ok) return parse.parse(json);
      if (r.status === 401) return 'Sign in first';
      const e = apiError.safeParse(json);
      return e.success ? e.data.error.message : 'Something went wrong: try again';
    } catch {
      return 'No connection: try again';
    }
  }

  /** the analyst key his code uses: `you` for your own calls, else the handle */
  const keyOf = (v: CallView) => (v.mine ? 'you' : v.by.handle);

  function analyst(v: CallView) {
    const k = keyOf(v);
    handleOf.set(k, v.by.handle);
    if (k === 'you') return k; // his own entry (`AN.you`) stays as he made it
    const prev = AN[k];
    const f = { key: k, name: v.by.name, col: colOf(k), skill: 0.5, fol: fol(v.by.followers) };
    if (prev) Object.assign(prev, f);
    else AN[k] = f;
    if (!PAST[k]) PAST[k] = []; // no made-up history: the record is the server's
    return k;
  }

  /** a server call as his: made once, then kept up to date (the same object everywhere it is shown) */
  function take(v: CallView): Call | null {
    const pair = pairOf(v.sym);
    if (!pair) return null; // a market the list does not price: shown once it does
    views.set(v.id, v);
    const a = analyst(v);
    let c = bySid.get(v.id);
    if (!c) {
      c = mkCall({
        a,
        pair,
        side: v.side,
        tf: v.tf,
        entry: v.entry,
        tp: v.tp,
        sl: v.sl,
        t0: v.t0,
        text: v.text,
        audio: v.audio,
        dur: v.dur,
        ...(v.mine ? { mine: true } : {}),
      });
      bySid.set(v.id, c);
      sidOf.set(c, v.id);
      /* the line it is scored on is the server's (his `callLine` reads it from here) */
      c._L = v.line;
    }
    const wasOpen = c.status === 'open';
    c.listens = Math.max(c.listens, v.listens);
    c.copies = v.copies;
    if (v.stake) c.stake = v.stake.amt;
    if (v.status !== 'open') {
      c.status = v.status;
      c.result = v.result ?? 0;
      c.closedAt = v.closedAt ?? Date.now();
      if (v.edge != null) c._e = v.edge;
      /* his "Vs Zuby": whether Zuby's forecast at the entry pointed the way the price went (the server's, seam 7) */
      (c as Call & { krRight?: boolean | null }).krRight = v.krRight;
    }
    /* your own call: the trade it was made from knows it (his "Your call is in the feed") */
    if (v.mine && v.trade) {
      const p = ST.positions.find((x) => 't' + x.id === v.trade);
      if (p && !p.myCall) p.myCall = c;
    }
    if (wasOpen && c.status !== 'open') {
      emit('callClosed', c);
      void fetchRecord(a);
      void d.refreshPoints?.();
    }
    return c;
  }

  async function fetchRecord(k: string) {
    const h = handleOf.get(k);
    if (!h) return;
    const r = await call('GET', `/v1/analysts/${encodeURIComponent(h)}`, undefined, analystRecord);
    if (typeof r === 'string' || stopped) return;
    records.set(k, recordOf(r));
    ratings.set(k, r.rating);
    emit('calls');
  }
  function recordOf(r: WireRecord): AnalystRecord {
    const closed = r.closed.map((v) => take(v)).filter((x): x is Call => !!x);
    return {
      n: r.n,
      pct: r.pct,
      avg: r.avg,
      ...(r.ret != null ? { ret: r.ret } : {}),
      ...(r.dd != null ? { dd: r.dd } : {}),
      ...(r.score != null ? { score: r.score } : {}),
      right: r.right,
      wrong: r.wrong,
      /* his "Vs Zuby": calls that made money although Zuby was wrong (w), that lost although it was right (l) */
      w: r.vsZuby.w,
      l: r.vsZuby.l,
      closed,
    };
  }

  async function refresh() {
    const r = await call('GET', '/v1/calls', undefined, listSchema);
    if (typeof r === 'string' || stopped) return;
    canPost = r.canPost;
    const seen = new Set<string>();
    const list: Call[] = [];
    for (const v of r.calls) {
      const c = take(v);
      if (c) list.push(c);
      const k = keyOf(v);
      if (!seen.has(k)) {
        seen.add(k);
        if (!records.has(k)) void fetchRecord(k);
      }
    }
    /* his order: analysts you follow first, then the newest */
    list.sort((x, y) => Number(ST.follows.has(y.a)) - Number(ST.follows.has(x.a)) || y.t0 - x.t0);
    /* preview: his demo calls stay after ours, look-only (they have no server id) */
    const demo = SEAMS.preview ? CALLS.filter((c) => !sidOf.get(c)) : [];
    CALLS.splice(0, CALLS.length, ...list, ...demo);
    emit('calls');
  }

  /** a recording as base64, and its format from its first bytes */
  function clipOf(buf: ArrayBuffer) {
    const b = new Uint8Array(buf);
    const type =
      b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3
        ? 'audio/webm'
        : String.fromCharCode(...b.slice(0, 4)) === 'OggS'
          ? 'audio/ogg'
          : String.fromCharCode(...b.slice(4, 8)) === 'ftyp'
            ? 'audio/mp4'
            : null;
    let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return { type, audio: btoa(s) };
  }

  const seam: CallsSeam = {
    canPost: () => canPost,
    async transcribe(rec) {
      if (!rec.buf) return null;
      const f = clipOf(rec.buf);
      if (!f.type) return null;
      const r = await call(
        'POST',
        '/v1/calls/transcribe',
        { type: f.type, audio: f.audio, dur: rec.dur },
        z.object({ text: z.string().nullable() }),
      );
      return typeof r === 'string' ? null : r.text;
    },
    async post(o) {
      let clip: string | null = null;
      /* decided 27 Nov 2026: a call's voice and words always match. If you edited what the microphone heard, the
         recording is dropped and the call carries your final words alone (read aloud once a voice is chosen; until
         then his player paces them on screen). Spacing, case and punctuation do not count as edits. */
      const plain = (t: string) =>
        t
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, ' ')
          .trim();
      /* no words heard (the phone's recogniser often hears nothing while it records): the recording stays and the
         typed words are its caption; only a change to words that were heard drops the recording */
      const heard = plain(o.rec?.text ?? '');
      const edited = !!o.rec && heard !== '' && plain(o.text) !== heard;
      if (o.rec?.buf && !edited) {
        const f = clipOf(o.rec.buf);
        if (f.type) {
          const up = await call(
            'POST',
            '/v1/calls/clips',
            { type: f.type, audio: f.audio, dur: o.rec.dur },
            z.object({ clip: z.string() }),
          );
          if (typeof up === 'string') {
            toast(up);
            return null;
          }
          clip = up.clip;
        }
      }
      const r = await call(
        'POST',
        '/v1/calls',
        { trade: 't' + o.pos.id, tf: o.tf, text: o.text, clip, stake: o.stake },
        callView,
      );
      if (typeof r === 'string') {
        toast(r);
        return null;
      }
      const c = take(r);
      if (c && !CALLS.includes(c)) CALLS.unshift(c);
      emit('calls');
      void d.refreshPoints?.();
      return c;
    },
    close(c) {
      const sid = sidOfCall(c);
      if (!sid) return;
      void call('POST', `/v1/calls/${encodeURIComponent(sid)}/close`, {}, callView).then((r) => {
        if (typeof r === 'string') toast(r);
        else take(r);
      });
    },
    listen(c) {
      const sid = sidOfCall(c);
      if (!sid) return;
      void call('POST', `/v1/calls/${encodeURIComponent(sid)}/listen`, {}, z.object({ listens: z.number() })).then(
        (r) => {
          if (typeof r === 'string') return; // signed out: not counted
          c.listens = r.listens;
          emit('reel');
        },
      );
    },
    follow(k, on) {
      const h = handleOf.get(k);
      if (!h || k === 'you') return;
      void doFetch(`${api}/v1/users/${encodeURIComponent(h)}/${on ? 'follow' : 'unfollow'}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      })
        .then(() => refresh())
        .catch(() => undefined);
    },
    pool(c): CallPool {
      const v = views.get(sidOfCall(c) ?? '');
      if (!v) return { back: 0, fade: 0, mine: null, done: c.status !== 'open' };
      const m = v.pool.mine;
      return {
        back: v.pool.back,
        fade: v.pool.fade,
        mine: m ? { side: m.side, amt: m.amt } : null,
        done: v.status !== 'open' && (!m || m.paid != null),
        ...(m?.paid != null ? { paid: m.paid } : {}),
      };
    },
    poolBet(c, side, amt) {
      const sid = sidOfCall(c);
      if (!sid) return void toast(DEMO_ONLY);
      void call('POST', `/v1/calls/${encodeURIComponent(sid)}/pool`, { side, amt }, callView).then((r) => {
        if (typeof r === 'string') {
          toast(r);
          return;
        }
        take(r);
        emit('pool');
        void d.refreshPoints?.();
      });
    },
    record: (k) => records.get(k) ?? null,
    rating: (k) => ratings.get(k) ?? null,
    paid(c) {
      const v = views.get(sidOfCall(c) ?? '');
      return v?.stake ? { stake: v.stake.amt, paid: v.stake.paid } : null;
    },
    comments(x: MediaItem): Comment[] {
      const sid = sidOfCall(x as unknown as Call);
      if (!sid) return [];
      let list = comments.get(sid);
      if (!list) comments.set(sid, (list = []));
      if (Date.now() - (loadingComments.get(sid) ?? 0) >= COMMENTS_MS) {
        loadingComments.set(sid, Date.now());
        void call(
          'GET',
          `/v1/calls/${encodeURIComponent(sid)}/comments`,
          undefined,
          z.object({ comments: z.array(callComment) }),
        ).then((r) => {
          if (typeof r === 'string') return;
          const next = r.comments.map((m) => ({ h: m.mine ? 'you' : m.h, txt: m.txt, t: m.t }));
          const same =
            next.length === list!.length && next.every((m, i) => m.txt === list![i]!.txt && m.h === list![i]!.h);
          if (same) return;
          list!.splice(0, list!.length, ...next);
          emit('reel');
        });
      }
      return list;
    },
    comment(x: MediaItem, text: string) {
      const sid = sidOfCall(x as unknown as Call);
      if (!sid) return;
      void call('POST', `/v1/calls/${encodeURIComponent(sid)}/comments`, { text }, callComment).then((r) => {
        if (typeof r === 'string') {
          toast(r);
          return;
        }
        const list = comments.get(sid) ?? [];
        comments.set(sid, list);
        list.push({ h: 'you', txt: r.txt, t: r.t });
        emit('reel');
      });
    },
    /* "Make it a market" (December batch): your own open call becomes a USDC question and its coin twin, seeded by the
       house (POST /v1/calls/:id/market). Offered while the server has USDC questions on; the server says if it is too
       late, already made, or not yours. */
    canMakeMarket: (c) => usdcOn && c.a === 'you' && c.status === 'open' && !!sidOfCall(c) && !made.has(sidOfCall(c)!),
    makeMarket(c) {
      const sid = sidOfCall(c);
      if (!sid || making) return;
      making = true;
      void call('POST', `/v1/calls/${encodeURIComponent(sid)}/market`, {}, pmMarket).then((r) => {
        making = false;
        if (typeof r === 'string') return toast(r);
        made.add(sid);
        toast('Your call is now a question, in USDC and in coins');
        SEAMS.predict?.refresh();
        emit('pool');
      });
    },
  };

  SEAMS.calls = seam;
  /* his demo analysts are in his list from the start (core/calls.ts): only the server's analysts are real (rule 3) */
  if (!SEAMS.preview) for (const k of Object.keys(AN)) if (k !== 'you' && !handleOf.has(k)) delete AN[k];
  const ready = refresh();
  timer = setInterval(() => void refresh(), POLL_MS);
  void call('GET', '/v1/pm/usdc', undefined, pmChainInfo).then((r) => {
    if (typeof r !== 'string') usdcOn = r.on;
  });
  return {
    ready,
    refresh,
    stop() {
      stopped = true;
      if (timer) clearInterval(timer);
      if (SEAMS.calls === seam) SEAMS.calls = null;
    },
  };
}
