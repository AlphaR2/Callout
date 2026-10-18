// The Panta client against a stub of its HTTP API: the key goes in a header (never the address), every path ends in a slash,
// Panta's flaky answers are retried and its real refusals are not, and both date formats are read.
import { describe, expect, test } from 'vitest';
import { PantaError, createPanta, outcomeOf } from '../src/modules/predictions/panta';

function client(answers: Array<Response | Error>, calls: Array<{ url: string; init: RequestInit }> = []) {
  const queue = [...answers];
  const fetchStub: typeof fetch = async (url, init) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = queue.shift();
    if (!next) throw new Error('unexpected call');
    if (next instanceof Error) throw next;
    return next;
  };
  return {
    calls,
    panta: createPanta({
      apiKey: 'pk_live_abcdef12',
      baseUrl: 'https://panta.test/api/v1/',
      fetch: fetchStub,
      sleep: async () => {},
    }),
  };
}
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

describe('the Panta client', () => {
  test('sends the key in a header, ends every path in a slash, and reads the answer', async () => {
    const { panta, calls } = client([json({ createId: 'cr_1', paymentUsdc: '20000000' })]);
    const q = await panta.createQuote({
      wallet: 'w',
      question: 'q',
      resolutionRule: 'r',
      sourcesOfTruth: ['s'],
      category: 'finance',
      startTime: 1,
      endTime: 2,
      resolutionTime: 3,
      imageUrl: 'https://x/y.png',
      marketType: 'breaking',
    });
    expect(q.paymentUsdc).toBe('20000000');
    expect(calls[0]!.url).toBe('https://panta.test/api/v1/markets/create/quote/');
    expect((calls[0]!.init.headers as Record<string, string>)['x-api-key']).toBe('pk_live_abcdef12');
    expect(calls[0]!.url).not.toContain('pk_live');
  });

  test('retries a server fault, a rate limit and the bare 400 Panta sometimes answers; not a real refusal', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const ok = { marketId: 'm1', phase: 'primary' };
    const { panta } = client(
      [
        json({}, 500),
        json({ code: 'RATE_LIMITED' }, 429, { 'retry-after': '1' }),
        json({ code: 'INVALID_MARKET_PARAMS' }, 400),
        json(ok),
      ],
      calls,
    );
    expect((await panta.market('m1')).phase).toBe('primary');
    expect(calls).toHaveLength(4);
    const refused = client([json({ code: 'DUPLICATE_MARKET', message: 'taken' }, 409), json({})]);
    await expect(refused.panta.market('m1')).rejects.toMatchObject({ status: 409, code: 'DUPLICATE_MARKET' });
    expect(refused.calls).toHaveLength(1);
    /* a 400 with a message or named fields is a real refusal */
    const real = client([json({ code: 'INVALID_MARKET_PARAMS', message: 'bad', fields: { imageUrl: 'x' } }, 400)]);
    await expect(real.panta.market('m')).rejects.toBeInstanceOf(PantaError);
    expect(real.calls).toHaveLength(1);
  });

  test('gives up after its attempts and says Panta did not answer', async () => {
    const { panta, calls } = client(Array.from({ length: 6 }, () => new Error('socket hang up')));
    await expect(panta.market('m')).rejects.toMatchObject({ code: 'UNREACHABLE' });
    expect(calls).toHaveLength(6);
  });

  test('reads Unix seconds (live keys) and ISO dates (test keys), and tells outcomes apart', async () => {
    const { panta } = client([
      json({ phase: 'resolved', yesWins: false, primaryPhaseEndTime: 1_800_000_000, endTime: '2026-10-20T10:00:00Z' }),
    ]);
    const m = await panta.market('m');
    expect(m.primaryPhaseEndTime).toBe(1_800_000_000);
    expect(m.endTime).toBe(Math.floor(Date.parse('2026-10-20T10:00:00Z') / 1000));
    expect(outcomeOf(m)).toBe('no');
    expect(outcomeOf({ phase: 'resolved', yesWins: true })).toBe('yes');
    expect(outcomeOf({ phase: 'cancelled' })).toBe('cancelled');
    expect(outcomeOf({ phase: 'primary' })).toBeNull();
  });

  test('an answer in a shape we do not know is a Panta fault, not a crash', async () => {
    const { panta } = client([json({ nothing: true })]);
    await expect(panta.createBuild({ createId: 'c', wallet: 'w' })).rejects.toMatchObject({ code: 'BAD_ANSWER' });
  });
});
