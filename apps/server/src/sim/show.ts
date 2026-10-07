// The simulation: a full show with bot seats, run against the server through its own front doors (REST and the live
// socket), exactly as people would: the host creates the room and hands out passes, each guest takes their seat and says
// ready, the host lets them in, opens the doors and rings the bell; the bots trade over the socket; after every round
// the host rings the next heat after a short break; the show runs to its result.
//
// The bots are V7's house personas (momentum, fader, scalper), now real seats instead of accounts inside the engine.
import type { ClientMessage, LiveFrame, ServerMessage } from '@earnduel/contract';
import { rng } from '@earnduel/paper';

/** a socket the simulation can drive: `ws` against a running server, or Fastify's injectWS in-process */
export interface SimSocket {
  send(data: string): void;
  on(ev: 'message', fn: (data: unknown) => void): unknown;
  close(): void;
}
export interface SimDriver {
  /** a REST call; returns the status and the JSON body */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the simulation reads loosely-typed JSON, as the tests do
  rest(method: 'GET' | 'POST', path: string, body?: unknown, token?: string): Promise<{ status: number; body: any }>;
  connect(roomId: string, token: string): Promise<SimSocket>;
  /** let time pass: a real sleep against a running server, or the virtual clock in-process */
  advance(ms: number): Promise<void>;
  now(): number;
  log(line: string): void;
}
export interface SimOptions {
  seats: number;
  roundMin: number;
  /** how long the host waits on a break before ringing the next heat */
  breakMs: number;
  /** how often the bots think */
  stepMs: number;
  seed: number;
  name?: string;
}

type Persona = 'momentum' | 'fader' | 'scalper';
const PERSONAS: Persona[] = ['momentum', 'fader', 'scalper'];

/** one bot seat: watches its own account and the market, and trades through the socket */
function bot(seat: string, persona: Persona, seed: number, send: (m: ClientMessage) => void) {
  const r = rng(seed);
  let mid: number | null = null,
    ref: number | null = null,
    next = 0,
    n = 0,
    open = false,
    qtySign = 0,
    trading = false,
    orders = 0,
    acks = 0,
    refused = 0;
  const cmd = (name: string, args: object) =>
    send({ t: 'cmd', id: `${seat}_${persona}_${++n}`.padEnd(8, '0'), cmd: name, args } as ClientMessage);
  return {
    seat,
    persona,
    stats: () => ({ orders, acks, refused }),
    onMessage(m: ServerMessage) {
      if (m.t === 'hello' && m.snapshot.account) trading = m.snapshot.account.trading.state === 'open';
      if (m.t === 'ack') {
        acks++;
        if (!m.ok) refused++;
      }
      if (m.t !== 'frame') return;
      const f = m as LiveFrame;
      if (f.ch === 'market' && f.data.sym === 'SOL' && f.data.mid != null) mid = f.data.mid;
      if (f.ch === 'account') {
        trading = f.data.trading.state === 'open';
        const p = f.data.positions.find((x) => x.sym === 'SOL');
        open = !!p;
        qtySign = p ? (p.side === 'long' ? 1 : -1) : 0;
      }
    },
    step(t: number, everyMs: number) {
      if (t < next || !trading || mid == null) return;
      next = t + everyMs * (0.6 + r() * 0.8);
      const prev = ref;
      ref = mid;
      if (prev == null) return;
      const move = ((mid - prev) / prev) * 1e4;
      const want =
        persona === 'momentum'
          ? move > 2
            ? 1
            : move < -2
              ? -1
              : 0
          : persona === 'fader'
            ? move > 3
              ? -1
              : move < -3
                ? 1
                : 0
            : r() < 0.5
              ? 1
              : -1;
      if (open && (qtySign !== want || r() < 0.25)) {
        orders++;
        return cmd('close', { sym: 'SOL' });
      }
      if (!open && want) {
        orders++;
        cmd('order', {
          sym: 'SOL',
          side: want > 0 ? 'buy' : 'sell',
          usd: Math.round(2000 + r() * 8000),
          leverage: 5,
          stopPct: 0.4,
          takePct: 0.6,
        });
      }
    },
  };
}

export async function runShow(d: SimDriver, o: SimOptions) {
  const t0 = d.now();
  const size = [1, 2, 4, 8, 16].find((s) => s >= o.seats) ?? 16;
  const made = await d.rest('POST', '/v1/rooms', {
    name: o.name ?? 'Simulated Show',
    play: 'paper',
    size,
    drum: { roundMin: o.roundMin, breakMin: 1, preshowMin: 0 },
  });
  if (made.status !== 201) throw new Error('could not create the room: ' + JSON.stringify(made.body));
  const room = made.body.room as { id: string };
  const H = made.body.hostToken as string;
  d.log(`room ${room.id} · ${o.seats} seats · field of ${size} · ${o.roundMin} min rounds`);

  /* the guests: a pass each, take the seat, say ready */
  const guests: Array<{ seat: string; seatToken: string; name: string }> = [];
  for (let i = 0; i < o.seats; i++) {
    const name = `Bot ${String(i + 1).padStart(2, '0')}`;
    const inv = await d.rest('POST', `/v1/rooms/${room.id}/invites`, { name }, H);
    if (inv.status !== 201) throw new Error('invite failed: ' + JSON.stringify(inv.body));
    const tok = String(inv.body.link).split('/pass/')[1]!;
    await d.rest('POST', `/v1/invites/${tok}/join`);
    const ready = await d.rest('POST', `/v1/invites/${tok}/ready`, { camera: true, mic: true });
    guests.push({ seat: ready.body.pass.seat, seatToken: ready.body.seatToken, name });
  }
  await d.rest('POST', `/v1/rooms/${room.id}/doors`, {}, H);
  const admitted = await d.rest('POST', `/v1/rooms/${room.id}/admit-all`, {}, H);
  d.log(`doors open · ${admitted.body.admitted.length} let in`);

  /* the sockets: one per bot, and the host's */
  const bots = await Promise.all(
    guests.map(async (g, i) => {
      const ws = await d.connect(room.id, g.seatToken);
      const b = bot(g.seat, PERSONAS[i % PERSONAS.length]!, o.seed + i * 7919, (m) => ws.send(JSON.stringify(m)));
      ws.on('message', (data) => b.onMessage(JSON.parse(String(data))));
      return { ws, b };
    }),
  );
  const host = await d.connect(room.id, H);
  const seen: { clock: Extract<LiveFrame, { ch: 'clock' }>['data'] | null; room: string; fills: number } = {
    clock: null,
    room: 'doors',
    fills: 0,
  };
  host.on('message', (data) => {
    const m = JSON.parse(String(data)) as ServerMessage;
    if (m.t === 'hello') seen.clock = m.snapshot.clock;
    if (m.t === 'frame' && m.ch === 'clock') seen.clock = m.data;
    if (m.t === 'frame' && m.ch === 'room') seen.room = m.data.room.state;
    if (m.t === 'frame' && m.ch === 'standings') seen.fills = m.data.rows.reduce((a, x) => a + x.fills, 0);
  });

  await d.rest('POST', `/v1/rooms/${room.id}/ring`, {}, H);
  d.log('the bell');
  let breakSince: number | null = null;
  let lastLabel = '';
  const deadline = d.now() + (o.roundMin * 60_000 + o.breakMs + 60_000) * 8;
  while (!['ended', 'closed'].includes(seen.room)) {
    if (d.now() > deadline) throw new Error('the show did not finish in time');
    await d.advance(o.stepMs);
    for (const { b } of bots) b.step(d.now(), 6000);
    const c = seen.clock;
    if (!c) continue;
    const label = c.segment.kind + ' ' + c.segment.label;
    if (label !== lastLabel) {
      lastLabel = label;
      d.log(
        `${((d.now() - t0) / 1000).toFixed(0).padStart(5)} s · ${c.segment.kind === 'round' ? 'round · ' + c.segment.label : c.segment.label}${c.segment.kind === 'round' ? '' : ' · fills in that round ' + seen.fills}`,
      );
    }
    /* breaks run to their time on their own; the simulated host starts each next heat a little sooner */
    if (c.segment.kind === 'break') {
      breakSince ??= d.now();
      if (d.now() - breakSince >= o.breakMs) {
        breakSince = null;
        const id = 'ring_' + d.now();
        host.send(JSON.stringify({ t: 'cmd', id, cmd: 'ring', args: {} }));
        d.log(`        host rings the bell: ${c.next?.label ?? ''}`);
        await d.advance(o.stepMs);
      }
    }
  }

  const final = (await d.rest('GET', `/v1/rooms/${room.id}`, undefined, H)).body.room as {
    state: string;
    heats: Array<{
      name: string;
      through?: string[];
      rounds: Array<{ result?: Array<{ seat: string; rank: number; net?: number }> }>;
    }>;
    seats: Array<{ code: string; name: string }>;
  };
  const nameOf = (code: string) => final.seats.find((s) => s.code === code)?.name ?? code;
  for (const h of final.heats) {
    const res = h.rounds[0]?.result ?? [];
    d.log(
      `${h.name}: ` +
        res
          .map((x) => `${x.rank}. ${nameOf(x.seat)} ${x.net != null ? (x.net >= 0 ? '+' : '') + x.net.toFixed(2) : ''}`)
          .join(' · '),
    );
  }
  const champion = final.heats.at(-1)?.through?.[0];
  const stats = bots.map(({ b }) => b.stats());
  const summary = {
    room: room.id,
    state: final.state,
    champion: champion ? nameOf(champion) : null,
    rounds: final.heats.filter((h) => h.rounds[0]?.result).length,
    orders: stats.reduce((a, s) => a + s.orders, 0),
    refused: stats.reduce((a, s) => a + s.refused, 0),
    seconds: Math.round((d.now() - t0) / 1000),
  };
  d.log(
    `the show is over · champion ${summary.champion} · ${summary.rounds} rounds · ${summary.orders} orders (${summary.refused} refused)`,
  );
  for (const { ws } of bots) ws.close();
  host.close();
  return summary;
}
