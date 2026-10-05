// Builds the three P1 fixtures deterministically (fixed clock, fixed ids, SHA-256 ledger chain).
//   node contract/fixtures/make.mjs     → a_paper_duel_live.json · b_fours_between_heats.json · c_finished_show.json
// Every value is a test value. Names are the rehearsal traders the apps already use.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = dirname(fileURLToPath(import.meta.url));
const T0 = Date.UTC(2026, 9, 10, 18, 0, 0); // Sat 10 Oct 2026 18:00 UTC
const MIN = 60000;
const HOST = 'ed_hostfixture01';
const sha = s => createHash('sha256').update(s).digest('hex');
export const chainHash = (prev, e) => sha(prev + '|' + e.seq + '|' + e.at + '|' + e.type + '|' + e.room + '|' + JSON.stringify(e.data));

function ledger(room, paper) {
  const events = [];
  const add = (at, type, data = {}, flags = {}) => {
    const prev = events.length ? events[events.length - 1].hash : '0'.repeat(64);
    const e = { seq: events.length + 1, at, type, room, sim: paper || !!flags.sim, paper: !!paper, data, prev };
    e.hash = chainHash(prev, e); events.push(e); return e;
  };
  return { events, add };
}
const tok = n => ('tkFixture' + n).padEnd(32, 'x');
const pass = (n, name, seat, status, at, sim) => {
  const order = ['sent', 'opened', 'accepted', 'joined', 'ready'];
  const upto = status === 'revoked' ? ['sent', 'revoked'] : order.slice(0, order.indexOf(status) + 1);
  return { id: 'ps_fixture' + String(n).padStart(2, '0'), token: tok(n), name, ...(seat ? { seat } : {}), status,
    history: upto.map((s, i) => ({ status: s, at: at + i * MIN, ...(sim ? { sim: true } : {}) })), createdAt: at };
};
const book = (equity, trades, ddPct) => ({ equity, net: equity - 10000, retPct: +((equity - 10000) / 100).toFixed(2), ddPct, ed: +(((equity - 10000) / 100) / Math.max(ddPct, 2)).toFixed(3), trades, elig: trades >= 3 });
const write = (f, o) => { writeFileSync(join(OUT, f), JSON.stringify(o, null, 1) + '\n'); return o; };

// (a) a live four-seat Paper duel, mid-round (a single final of four: size 4)
{
  const id = 'rm_fixturea0001', L = ledger(id, true), doors = T0 + 5 * MIN, bell = T0 + 10 * MIN, now = bell + 12 * MIN;
  const names = [['C-02', 'Ada Okafor'], ['C-03', 'Maya Chen'], ['C-04', 'Ben Ruiz'], ['C-05', 'Kofi Mensah']];
  L.add(T0, 'room.created', { name: 'Saturday Session', play: 'paper', size: 4, host: HOST });
  names.forEach(([s, n], i) => L.add(T0 + (i + 1) * MIN, 'pass.sent', { pass: 'ps_fixture0' + (i + 1), name: n }));
  L.add(doors, 'room.doors', { play: 'paper' });
  names.forEach(([s], i) => L.add(doors + (i + 1) * 20000, 'seat.ready', { seat: s }));
  L.add(bell, 'room.bell', { seated: 4, doorsAt: doors });
  L.add(bell + 2 * MIN, 'order.placed', { seat: 'C-02', market: 'SOL-PERP', side: 'buy', qty: 10, kind: 'market' });
  L.add(bell + 2 * MIN + 180, 'fill.paper', { seat: 'C-02', market: 'SOL-PERP', side: 'buy', qty: 10, px: 151.42, feed: 'synthetic' });
  L.add(now, 'desk.snapshot', { why: 'live', seats: [['C-02', 10412.5], ['C-03', 9987.1], ['C-04', 10120.0], ['C-05', 9840.3]] });
  write('a_paper_duel_live.json', { fixture: 'a', describes: 'A live four-seat Paper duel, mid-round (12 minutes into a 30-minute final).', now, room: {
    id, name: 'Saturday Session', play: 'paper', size: 4, drum: { roundMin: 30, breakMin: 5, preshowMin: 5 }, timing: { mode: 'now' }, host: HOST,
    state: 'live', createdAt: T0, doorsAt: doors, bellAt: bell, sim: true,
    seats: [{ code: 'C-01', name: 'Host', role: 'host', person: HOST, state: 'live' },
      ...names.map(([s, n], i) => ({ code: s, name: n, role: 'player', pass: 'ps_fixture0' + (i + 1), state: 'live', consent: doors, book: book([10412.5, 9987.1, 10120.0, 9840.3][i], [5, 2, 4, 3][i], [1.2, 0.8, 2.6, 3.1][i]) }))],
    passes: names.map(([s, n], i) => pass(i + 1, n, s, 'ready', T0 + (i + 1) * MIN)),
    heats: [{ id: 'ht_final', stage: 'final', name: 'The final', seats: names.map(x => x[0]), state: 'live', doorsAt: doors, bellAt: bell,
      rounds: [{ n: 1, name: 'Final', min: 30, state: 'live', from: bell, to: bell + 30 * MIN, keep: 1 }] }],
    links: { watch: '/w/' + id } }, events: L.events });
}

// (b) an eight-player Fours bracket between heats: heat 1 done, heat 2 waiting at its doors
{
  const id = 'rm_fixtureb0001', L = ledger(id, true), doors = T0 + 5 * MIN, bell1 = T0 + 10 * MIN, end1 = bell1 + 20 * MIN, now = end1 + 2 * MIN;
  const P = ['Ada Okafor', 'Maya Chen', 'Ben Ruiz', 'Kofi Mensah', 'Lena Park', 'Sam Adeyemi', 'Ivy Novak', 'Tomas Silva'];
  const codes = P.map((_, i) => 'C-' + String(i + 2).padStart(2, '0'));
  L.add(T0, 'room.created', { name: 'Fours Night', play: 'paper', size: 8, host: HOST });
  L.add(doors, 'room.doors', { play: 'paper' });
  L.add(bell1, 'heat.bell', { heat: 'ht_h1' }); L.add(bell1, 'room.bell', { seated: 8, doorsAt: doors });
  L.add(end1, 'round.end', { heat: 'ht_h1', n: 1 });
  L.add(end1, 'heat.done', { heat: 'ht_h1', through: ['C-03', 'C-02'] });
  L.add(end1 + 1000, 'seat.through', { seat: 'C-03' }); L.add(end1 + 1000, 'seat.through', { seat: 'C-02' });
  L.add(end1 + 1000, 'seat.out', { seat: 'C-04' }); L.add(end1 + 1000, 'seat.out', { seat: 'C-05' });
  L.add(now, 'room.break', { next: 'ht_h2' }); L.add(now, 'heat.doors', { heat: 'ht_h2' });
  const st = i => i < 4 ? (['through', 'through', 'out', 'out'][[1, 0, 2, 3][i]]) : 'ready';
  write('b_fours_between_heats.json', { fixture: 'b', describes: 'An eight-player Fours bracket between heats: heat 1 is done (two through), heat 2 is at its doors.', now, room: {
    id, name: 'Fours Night', play: 'paper', size: 8, drum: { roundMin: 20, breakMin: 5, preshowMin: 5 }, timing: { mode: 'at', at: T0 + 5 * MIN }, host: HOST,
    state: 'break', createdAt: T0, doorsAt: doors, bellAt: bell1, sim: true,
    seats: [{ code: 'C-01', name: 'Host', role: 'host', person: HOST, state: 'live' },
      ...P.map((n, i) => ({ code: codes[i], name: n, role: 'player', pass: 'ps_fixture' + String(i + 1).padStart(2, '0'), state: st(i), consent: doors }))],
    passes: P.map((n, i) => pass(i + 1, n, codes[i], 'ready', T0 + i * 20000)),
    heats: [
      { id: 'ht_h1', stage: 'heat', name: 'Heat 1', seats: codes.slice(0, 4), state: 'done', doorsAt: doors, bellAt: bell1, through: ['C-03', 'C-02'],
        rounds: [{ n: 1, name: 'Heat 1', min: 20, state: 'done', from: bell1, to: end1, keep: 2, result: [{ seat: 'C-03', rank: 1, ed: 1.92 }, { seat: 'C-02', rank: 2, ed: 1.10 }, { seat: 'C-04', rank: 3, ed: -0.4, out: true }, { seat: 'C-05', rank: 4, ed: -1.2, out: true }] }] },
      { id: 'ht_h2', stage: 'heat', name: 'Heat 2', seats: codes.slice(4, 8), state: 'doors', doorsAt: now, rounds: [{ n: 1, name: 'Heat 2', min: 20, state: 'waiting', keep: 2 }] },
      { id: 'ht_final', stage: 'final', name: 'The final', seats: ['C-03', 'C-02'], state: 'waiting', rounds: [{ n: 1, name: 'Final', min: 20, state: 'waiting', keep: 1 }] }],
    links: { watch: '/w/' + id } }, events: L.events });
}

// (c) a finished Open Floor show: ledger closed and hash-chained
{
  const id = 'rm_fixturec0001', L = ledger(id, false), doors = T0 + 5 * MIN, bell = T0 + 10 * MIN, end = bell + 30 * MIN;
  const names = [['C-02', 'Ada Okafor'], ['C-03', 'Maya Chen'], ['C-04', 'Ben Ruiz']];
  L.add(T0, 'room.created', { name: 'Open Floor Friday', play: 'floor', size: 4, host: HOST }, { sim: true });
  L.add(doors, 'room.doors', { play: 'floor' }, { sim: true });
  L.add(bell, 'room.bell', { seated: 3, doorsAt: doors }, { sim: true });
  L.add(bell + 4 * MIN, 'fill.verified', { seat: 'C-03', venue: 'hyperliquid-testnet', market: 'ETH', side: 'sell', qty: 2, px: 2410.5, ref: '0xfixture' }, { sim: true });
  L.add(bell + 6 * MIN, 'fill.unverified', { seat: 'C-04', reason: 'no venue match within 60 s (R60): scores nothing' }, { sim: true });
  L.add(end, 'round.end', { n: 1 }, { sim: true });
  L.add(end, 'desk.snapshot', { why: 'end', seats: [['C-02', 10050], ['C-03', 10380], ['C-04', 9990]] }, { sim: true });
  L.add(end + 1000, 'room.ended', { winner: 'C-03' }, { sim: true });
  write('c_finished_show.json', { fixture: 'c', describes: 'A finished Open Floor show (testnet venue, so simulated): the ledger is closed and hash-chained.', now: end + 5 * MIN, room: {
    id, name: 'Open Floor Friday', play: 'floor', size: 4, drum: { roundMin: 30, breakMin: 5, preshowMin: 5 }, timing: { mode: 'now' }, place: { venue: 'The Hub', city: 'Abuja' }, host: HOST,
    state: 'ended', createdAt: T0, doorsAt: doors, bellAt: bell, endedAt: end + 1000, sim: true,
    seats: [{ code: 'C-01', name: 'Host', role: 'host', person: HOST, state: 'live' },
      ...names.map(([s, n], i) => ({ code: s, name: n, role: 'player', pass: 'ps_fixture0' + (i + 1), state: s === 'C-03' ? 'through' : 'out', consent: doors, book: book([10050, 10380, 9990][i], [3, 4, 1][i], [2.0, 1.5, 0.4][i]) }))],
    passes: [...names.map(([s, n], i) => pass(i + 1, n, s, 'ready', T0 + i * MIN)), pass(4, 'Kofi Mensah', null, 'revoked', T0 + 3 * MIN)],
    heats: [{ id: 'ht_final', stage: 'final', name: 'The final', seats: names.map(x => x[0]), state: 'done', doorsAt: doors, bellAt: bell, through: ['C-03'],
      rounds: [{ n: 1, name: 'Final', min: 30, state: 'done', from: bell, to: end, keep: 1, result: [{ seat: 'C-03', rank: 1, net: 380 }, { seat: 'C-02', rank: 2, net: 50 }, { seat: 'C-04', rank: 3, net: -10 }] }] }],
    links: { watch: '/w/' + id } }, events: L.events });
}
console.log('wrote 3 fixtures to', OUT);
