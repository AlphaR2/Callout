import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import * as boutsMod from '@/callout/core/bouts';
import { COINW, brain, explainTxt, findCoin } from '@/callout/core/brain';
import { CALLS, init as initCalls, recOf } from '@/callout/core/calls';
import { KR, forecast, init as initForecast } from '@/callout/core/forecast';
import { money, sgnPct, short } from '@/callout/core/format';
import { chgOf, init as initMarket, pairOf } from '@/callout/core/market';
import { init as initPositions, pnl } from '@/callout/core/positions';
import { ST, init as initState } from '@/callout/core/state';
import * as ticketMod from '@/callout/core/ticket';
import { stopTimers } from '@/callout/core/timers';
import * as tradeMod from '@/callout/core/trade';
import { UI } from '@/callout/core/ui';
import type { BrainStep, Position } from '@/callout/types/core';
import type { Candle, Pair } from '@/callout/types/market';

/* spies on the module namespaces: a partial vi.mock does not take effect across the bouts / trade / ticket import cycle */
const setTrade = vi.spyOn(tradeMod, 'setTrade').mockImplementation(() => {});
const playCall = vi.spyOn(tradeMod, 'playCall').mockImplementation(() => {});
const openTicket = vi.spyOn(ticketMod, 'openTicket').mockImplementation(() => {});
const openBouts = vi.spyOn(boutsMod, 'openBouts').mockImplementation(() => {});

const BTC = () => pairOf('BTC'), SOL = () => pairOf('SOL'), ETH = () => pairOf('ETH');
let labels: string[] = [];
/** the step callback the Zuby chat passes in: record the label and run the step's side effect straight away */
const step: BrainStep = async (label, fn) => { labels.push(label); if (fn) fn(); };
const ask = (q: string) => brain(q, step);

let seeded: Position[] = [];
beforeAll(() => { initMarket(); initForecast(); initState(); initCalls(); initPositions(); stopTimers(); seeded = ST.positions.slice(); });
beforeEach(() => {
  labels = []; ST.positions = seeded.slice(); ST.pair = BTC(); ST.tf = '1m'; UI.view = 'calls'; UI.land = false; UI.zopen = false;
  setTrade.mockClear(); playCall.mockClear(); openTicket.mockClear(); openBouts.mockClear();
});

describe('findCoin', () => {
  it('knows the symbol and the names of each coin', () => {
    expect(Object.keys(COINW)).toEqual(['BTC', 'ETH', 'SOL', 'DOGE', 'PEPE', 'TON']);
    expect(findCoin('buy some bitcoin')?.s).toBe('BTC');
    expect(findCoin('what about ether?')?.s).toBe('ETH');
    expect(findCoin('solana summer')?.s).toBe('SOL');
    expect(findCoin('doge to the moon')?.s).toBe('DOGE');
    expect(findCoin('long pepe')?.s).toBe('PEPE');
    expect(findCoin('toncoin')?.s).toBe('TON');
  });

  it('matches whole words only and returns null when no coin is named', () => {
    expect(findCoin('see you tonight')).toBeNull();   // "ton" inside a word
    expect(findCoin('a solid resolution')).toBeNull(); // "sol" inside words
    expect(findCoin('how am i doing')).toBeNull();
    expect(findCoin('eth or btc?')?.s).toBe('BTC');    // the first coin in the table wins, not the first in the sentence
  });
});

describe('brain: preparing a trade', () => {
  it('buy with a dollar amount prepares a long ticket to review', async () => {
    const r = await ask('Buy $250 of SOL');
    expect(labels).toEqual(['Reading SOL price']);
    expect(r.say).toBe(`I've prepared a 250 dollar long on Solana at ${short(SOL().price)}. Review it and confirm.`);
    expect(r.actions).toHaveLength(1);
    expect(r.actions?.[0]).toMatchObject({ label: 'Review ticket', primary: true });
    expect(openTicket).not.toHaveBeenCalled(); // nothing happens until you tap
    r.actions?.[0].fn?.();
    expect(setTrade).toHaveBeenCalledWith(SOL(), '1m');
    expect(UI.view).toBe('trade');
    expect(openTicket).toHaveBeenCalledWith({ pair: SOL(), side: 'long', usd: 250 });
  });

  it('short / sell means short; amounts take commas, "k" and currency words; the default is $100 on the chart pair', async () => {
    expect((await ask('short 1.5k usd of eth')).say).toBe(`I've prepared a 1500 dollar short on Ethereum at ${short(ETH().price)}. Review it and confirm.`);
    expect((await ask('sell $2,500 bitcoin')).say).toBe(`I've prepared a 2500 dollar short on Bitcoin at ${short(BTC().price)}. Review it and confirm.`);
    expect((await ask('go long 40 bucks')).say).toBe(`I've prepared a 40 dollar long on Bitcoin at ${short(BTC().price)}. Review it and confirm.`);
    ST.pair = pairOf('DOGE');
    const r = await ask('sell');
    expect(r.say).toBe(`I've prepared a 100 dollar short on Dogecoin at ${short(pairOf('DOGE').price)}. Review it and confirm.`);
    r.actions?.[0].fn?.();
    expect(openTicket).toHaveBeenCalledWith({ pair: pairOf('DOGE'), side: 'short', usd: 100 });
  });
});

describe('brain: closing', () => {
  it('finds your trade on the named coin and offers to close it', async () => {
    const pos = ST.positions.find((p) => p.pair.s === 'SOL') as Position, { v } = pnl(pos);
    const r = await ask('close my sol trade');
    expect(labels).toEqual(['Finding your position']);
    expect(r.say).toBe(`Your Solana long is ${v >= 0 ? 'up' : 'down'} ${money(v)}. Tap to close it.`);
    expect(r.actions?.[0]).toMatchObject({ label: 'Close SOL long', primary: true });
    expect(ST.positions).toContain(pos);
    const cash = ST.cash;
    r.actions?.[0].fn?.();
    expect(ST.positions).not.toContain(pos);
    expect(ST.cash).toBeCloseTo(cash + 800 + v, 8);
    expect(ST.history[0]).toMatchObject({ id: pos.id, why: 'manual' });
    expect(UI.toast).toBe('Closed');
  });

  it('without a coin it takes the first position; "close" wins over "short"', async () => {
    const r = await ask('close the short');
    expect(r.actions?.[0].label).toBe(`Close ${ST.positions[0].pair.s} ${ST.positions[0].side}`);
  });

  it('says so when there is nothing to close', async () => {
    expect(await ask('close doge')).toEqual({ say: 'You have no open Dogecoin trade.' });
    ST.positions = [];
    expect(await ask('close everything')).toEqual({ say: 'You have no open trades.' });
    expect(labels).toEqual([]);
  });
});

describe('brain: your trades', () => {
  it('sums up the live trades with the best and the weakest', async () => {
    const rows = ST.positions.map((p) => ({ p, ...pnl(p) })).sort((x, y) => y.pct - x.pct), up = rows.reduce((s, x) => s + x.v, 0), w = rows[rows.length - 1];
    const r = await ask('How are my trades?');
    expect(labels).toEqual(['Checking your live trades']);
    expect(ST.positions).toHaveLength(3);
    expect(r.say).toBe(`3 live, ${up >= 0 ? 'up' : 'down'} ${money(up)} overall. ${rows[0].p.pair.name} is the best at ${sgnPct(rows[0].pct)}, ${w.p.pair.name} is the weak one at ${sgnPct(w.pct)}.`);
    expect(r.actions?.[0].label).toBe('Open You');
    r.actions?.[0].fn?.();
    expect(UI.view).toBe('you');
  });

  it('with one trade there is no "weak one", and with none it says so', async () => {
    ST.positions = [seeded[1]];
    const x = pnl(seeded[1]);
    expect((await ask('show my portfolio')).say).toBe(`1 live, ${x.v >= 0 ? 'up' : 'down'} ${money(x.v)} overall. Solana is the best at ${sgnPct(x.pct)}.`);
    ST.positions = [];
    expect(await ask('what is my pnl')).toEqual({ say: 'You have no live trades right now.' });
  });
});

describe('brain: forecast', () => {
  it('opens the chart, reads the candles and gives the 24-candle forecast with its record', async () => {
    const r = await ask('What do you see on BTC?');
    expect(labels).toEqual(['Opening BTC', 'Reading the last 64 candles']);
    expect(setTrade).toHaveBeenCalledWith(BTC(), '1m');
    expect(UI.view).toBe('trade');
    const cs = BTC().get('1m').c, K = forecast(cs, cs.length - 1) as { chg: number };
    expect(r.say).toBe(`I see Bitcoin ${K.chg >= 0 ? 'rising' : 'falling'} about ${Math.abs(K.chg).toFixed(2)} percent over the next 24 candles. I've been right ${KR.record().pct} percent of the time, so treat it as one opinion.`);
    expect(r.actions).toBeUndefined();
  });

  it('uses the timeframe on the chart and the coin in the question', async () => {
    ST.tf = '15m';
    const r = await ask('where is solana headed');
    expect(setTrade).toHaveBeenCalledWith(SOL(), '15m');
    const cs = SOL().get('15m').c, K = forecast(cs, cs.length - 1) as { chg: number };
    expect(r.say).toContain(`I see Solana ${K.chg >= 0 ? 'rising' : 'falling'} about ${Math.abs(K.chg).toFixed(2)} percent`);
  });
});

describe('brain: who is calling a coin', () => {
  it('counts the open calls and offers the analyst with the best record', async () => {
    const cs = CALLS.filter((c) => c.pair === ETH() && c.status === 'open');
    const top = cs.slice().sort((x, y) => (recOf(y.a).pct || 0) - (recOf(x.a).pct || 0))[0];
    const r = await ask('Who is calling ETH?');
    expect(labels).toEqual(['Scanning calls on ETH']);
    expect(r.say).toBe(`3 open calls on Ethereum: 2 long, 1 short. ${top.A.name} has the best record at ${recOf(top.a).pct} percent.`);
    expect(r.actions?.[0]).toMatchObject({ label: `Play ${top.A.name}`, primary: true });
    r.actions?.[0].fn?.();
    expect(playCall).toHaveBeenCalledWith(top);
  });

  it('says "call" for one and says so when nobody has an open call', async () => {
    const ton = CALLS.filter((c) => c.pair.s === 'TON');
    expect(ton).toHaveLength(2);
    ton[0].status = 'closed'; ton[0].result = 1; ton[0].closedAt = Date.now();
    const one = await ask('analysts on ton');
    expect(one.say.startsWith(`1 open call on Toncoin: ${ton[1].side === 'long' ? '1 long, 0 short' : '0 long, 1 short'}. ${ton[1].A.name} has the best record at `)).toBe(true);
    ton[1].status = 'closed'; ton[1].result = 1; ton[1].closedAt = Date.now();
    expect(await ask('toncoin sentiment')).toEqual({ say: 'Nobody has an open call on Toncoin.' });
    for (const c of ton) { c.status = 'open'; delete c.result; delete c.closedAt; }
  });
});

describe('brain: explain', () => {
  it('describes the last 30 candles by default', async () => {
    const r = await ask('Explain the last 30 candles');
    const cs = BTC().get('1m').c, b = cs.length - 1;
    expect(labels).toEqual(['Reading the last 30 candles on BTC']);
    expect(r.say).toBe(explainTxt(BTC(), cs, b - 29, b));
    expect(r.say.startsWith('Over 30 candles Bitcoin ')).toBe(true);
  });

  it('takes the number from "last N", kept between 5 and 150', async () => {
    expect((await ask('what happened in the last 3 candles')).say.startsWith('Over 5 candles Bitcoin ')).toBe(true);
    expect((await ask('summarise the last 500 candles on sol')).say.startsWith('Over 150 candles Solana ')).toBe(true);
    expect((await ask('last 60')).say.startsWith('Over 60 candles Bitcoin ')).toBe(true);
    expect(labels).toEqual(['Reading the last 5 candles on BTC', 'Reading the last 150 candles on SOL', 'Reading the last 60 candles on BTC']);
  });
});

describe('brain: timeframe', () => {
  it('switches the chart to minutes, hours or a day', async () => {
    expect(await ask('switch to 15 min')).toEqual({ say: 'Bitcoin is on 15 minutes candles now.' });
    expect(setTrade).toHaveBeenLastCalledWith(BTC(), '15m');
    expect(UI.view).toBe('trade');
    expect(await ask('make it 4h on eth')).toEqual({ say: 'Ethereum is on 4 hours candles now.' });
    expect(setTrade).toHaveBeenLastCalledWith(ETH(), '4H');
    expect(await ask('go to 1 day candles')).toEqual({ say: 'Bitcoin is on 1 day candles now.' });
    expect(setTrade).toHaveBeenLastCalledWith(BTC(), '1D');
    expect(labels).toEqual(['Switching BTC to 15m', 'Switching ETH to 4H', 'Switching BTC to 1D']);
  });

  it('refuses a timeframe it does not have', async () => {
    expect(await ask('change to 7 minutes')).toEqual({ say: 'I can do 1, 5, 15 and 30 minutes, 1 or 4 hours, or 1 day.' });
    expect(await ask('change the timeframe to 2 hours')).toEqual({ say: 'I can do 1, 5, 15 and 30 minutes, 1 or 4 hours, or 1 day.' });
    expect(setTrade).not.toHaveBeenCalled();
  });
});

describe('brain: bouts, Live, price, fallback', () => {
  it('opens your bouts', async () => {
    expect(await ask('start a bout with my friends')).toEqual({ say: 'Here are your bouts. Tap New bout to call out friends.' });
    expect(labels).toEqual(['Opening your bouts']);
    expect(openBouts).toHaveBeenCalledTimes(1);
  });

  it('opens Live', async () => {
    expect(await ask('take me to the live room')).toEqual({ say: 'Here are the live shows. Swipe for the next one.' });
    expect(labels).toEqual(['Opening Live']);
    expect(UI.view).toBe('live');
    expect(openBouts).not.toHaveBeenCalled();
  });

  it('gives the price and the change of a coin that is named', async () => {
    const ch = chgOf(pairOf('DOGE'));
    expect(await ask('doge')).toEqual({ say: `Dogecoin is at ${short(pairOf('DOGE').price)}, ${ch >= 0 ? 'up' : 'down'} ${Math.abs(ch).toFixed(2)} percent.` });
    expect(labels).toEqual(['Opening DOGE']);
    expect(setTrade).toHaveBeenCalledWith(pairOf('DOGE'), '1m');
    expect(UI.view).toBe('trade');
  });

  it('gives the price of the chart pair when asked "how much"', async () => {
    ST.pair = ETH();
    const ch = chgOf(ETH());
    expect((await ask('how much is it?')).say).toBe(`Ethereum is at ${short(ETH().price)}, ${ch >= 0 ? 'up' : 'down'} ${Math.abs(ch).toFixed(2)} percent.`);
  });

  it('says what it can do when nothing matches', async () => {
    expect(await ask('hello there')).toEqual({ say: 'I can open a chart, give my forecast, check your trades, tell you who is calling a coin, or set up a trade for you to confirm.' });
    expect(labels).toEqual([]);
  });
});

describe('explainTxt', () => {
  /* ten rising candles: open 100+i, close one higher, a wick of 1 each side */
  const cs: Candle[] = Array.from({ length: 10 }, (_, i) => ({ id: i, t: i * 6e4, o: 100 + i, c: 101 + i, h: 102 + i, l: 99 + i, v: i >= 5 ? 2 : 1 }));
  const p = { name: 'Testcoin' } as Pair;

  it('reports the move, the range, green candles and volume against the candles before', () => {
    const K = forecast(cs, 9) as { chg: number };
    // open of candle 5 = 105, close of candle 9 = 110: +4.76%; volume 2 against 1 before: 2.0 times
    expect(explainTxt(p, cs, 5, 9)).toBe(`Over 5 candles Testcoin rose 4.76%, inside 104.00 to 111.00. 5 of 5 closed green and volume ran 2.0 times the recent average, so there was real participation. From the end of that range I see ${sgnPct(K.chg)} over the next 24 candles.`);
  });

  it('leaves the forecast out when there is too little history, and never starts before candle 1', () => {
    // candles 1..4: open 101 → close 105 = +3.96%; volume 1 against 1
    expect(explainTxt(p, cs, 0, 4)).toBe('Over 4 candles Testcoin rose 3.96%, inside 100.00 to 106.00. 4 of 4 closed green and volume ran 1.0 times the recent average, so participation was normal.');
  });

  it('calls thin volume thin and a fall a fall', () => {
    const down: Candle[] = cs.map((k) => ({ ...k, o: k.c, c: k.o, v: k.id >= 5 ? .5 : 1 }));
    // every candle is red (open 101+i, close 100+i) but the stretch still climbs: open of candle 5 = 106, close of candle 9 = 109
    const s = explainTxt(p, down, 5, 9);
    expect(s.startsWith('Over 5 candles Testcoin rose 2.83%, inside 104.00 to 111.00. 0 of 5 closed green and volume ran 0.5 times the recent average, so participation was thin.')).toBe(true);
    const fall = cs.slice().reverse().map((k, i) => ({ ...k, id: i, o: k.c, c: k.o }));
    expect(explainTxt(p, fall, 1, 4).startsWith('Over 4 candles Testcoin fell 3.67%')).toBe(true); // 109 → 105
  });
});
