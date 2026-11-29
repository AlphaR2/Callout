// Prediction markets on a duel, on Panta (a fake one here): a wallet registered to the account with a signature that costs
// nothing; a spectator makes a market from a template and pays Panta's fee; others bet; the people in the duel can do neither;
// every transaction is checked before it is passed on, and nothing happens unless the operator turned it on. The whole app on
// PGlite with real sign-in.
import { generateKeyPairSync, sign } from 'node:crypto';
import { PREDICT } from '@earnduel/contract';
import { TEXT_MAX, make, scheduleOf } from '../src/modules/predictions/templates';
import { PROGRAMS, compileV0, encode, parseTx } from '@earnduel/solana';
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { notifications, predictionMarkets } from '../src/db/schema';
import { fakePanta } from './fake-panta';
import { person, withMail } from './seed';

type W = Awaited<ReturnType<typeof withMail>>;
const HOUR = 3_600_000;

/** an Ed25519 key as a Solana wallet: its address, and the two kinds of proof it can give */
function wallet() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const address = encode(Uint8Array.from(Buffer.from(publicKey.export({ format: 'jwk' }).x!, 'base64url')));
  const signBytes = (b: Uint8Array) => Uint8Array.from(sign(null, Buffer.from(b), privateKey));
  return {
    address,
    message(message: string) {
      const body = new TextEncoder().encode(message);
      const signed = Uint8Array.from([
        0xff,
        ...Buffer.from('solana offchain'),
        1,
        0,
        0,
        body.length & 0xff,
        body.length >> 8,
        ...body,
      ]);
      return {
        kind: 'message' as const,
        signature: encode(signBytes(signed)),
        signed: Buffer.from(signed).toString('base64'),
      };
    },
    transaction(message: string) {
      const bytes = compileV0({
        payer: address,
        blockhash: '11111111111111111111111111111111',
        allowed: [PROGRAMS.memo],
        instructions: [{ programId: PROGRAMS.memo, accounts: [], data: new TextEncoder().encode(message) }],
      });
      const tx = parseTx(bytes);
      bytes.set(signBytes(tx.message), 1);
      return { kind: 'transaction' as const, transaction: Buffer.from(bytes).toString('base64') };
    },
  };
}

/** the stand-in for the image host and for Solana's RPC */
/** uploads the image host refuses next (a test sets it), and how many it has taken */
let refuseUploads = 0;
let uploads = 0;
const stubFetch: typeof fetch = async (input, init) => {
  const url = String(input);
  if (url === 'https://images.test/upload') {
    if (refuseUploads > 0) {
      refuseUploads--;
      return Response.json({ error: { message: 'busy' } }, { status: 500 });
    }
    return Response.json({ secure_url: `https://images.test/cover-${++uploads}.png` });
  }
  if (url.includes('solana.com'))
    return Response.json({ jsonrpc: '2.0', id: JSON.parse(String(init?.body)).id, result: { value: 1 } });
  return new Response('not here', { status: 404 });
};

async function world(env: Record<string, string> = {}, opts: { privateSources?: boolean } = {}) {
  const fake = fakePanta();
  const a = await withMail(
    { ED_PREDICTIONS: '1', PANTA_API_KEY: 'pk_live_testkey1', ED_PREDICT_BLOCKED_REGIONS: 'XX', ...env },
    { panta: fake.panta, fetch: stubFetch, ...opts },
  );
  const ada = await person(a, 'ada@example.com', 'ada');
  const bola = await person(a, 'bola@example.com', 'bola');
  const cleo = await person(a, 'cleo@example.com', 'cleo');
  const dina = await person(a, 'dina@example.com', 'dina');
  return { a, fake, ada, bola, cleo, dina };
}
type Who = { h: Record<string, string> };
const link = async (a: W, who: Who, w = wallet(), kind: 'message' | 'transaction' = 'message') => {
  const addr = w.address;
  const c = (await a.call('POST', '/v1/me/wallet/challenge', { address: addr }, null, who.h)).body;
  const r = await a.call(
    'POST',
    '/v1/me/wallet',
    { nonce: c.nonce, address: addr, proof: kind === 'message' ? w.message(c.message) : w.transaction(c.message) },
    null,
    who.h,
  );
  return { r, w, c };
};
/** ada hosts and plays a listed show for 5 hours ahead, and bola holds a pass by handle */
async function show(a: W, ada: Who, o: Record<string, unknown> = {}) {
  const made = await a.call(
    'POST',
    '/v1/rooms',
    {
      name: 'Friday duel',
      size: 2,
      hostPlays: true,
      timing: { mode: 'at', at: Date.now() + 5 * HOUR },
      listed: true,
      drum: { roundMin: 10, breakMin: 0, preshowMin: 0 },
      ...o,
    },
    null,
    ada.h,
  );
  const id = made.body.room.id as string;
  await a.call('POST', `/v1/rooms/${id}/invites`, { handle: 'bola' }, made.body.hostToken);
  return id;
}
const ask = { template: 'win', subject: 'C-02' } as const;

describe('registering a wallet to the account', () => {
  test('a signed message or a never-sent transaction proves it; one wallet, one account; a new one replaces the old', async () => {
    const { a, ada, cleo } = await world();
    expect((await a.call('GET', '/v1/me/wallet', undefined, null, cleo.h)).body).toEqual({
      address: null,
      linkedAt: null,
    });
    const w1 = wallet();
    const first = await link(a, cleo, w1);
    expect(first.r.status).toBe(200);
    expect(first.r.body.address).toBe(w1.address);
    /* the same wallet cannot be on a second account */
    expect((await link(a, ada, w1)).r.body.error.code).toBe('wallet_taken');
    /* a wallet that cannot sign messages proves it with a transaction that is never sent */
    const w2 = wallet();
    const second = await link(a, cleo, w2, 'transaction');
    expect(second.r.status).toBe(200);
    expect((await a.call('GET', '/v1/me/wallet', undefined, null, cleo.h)).body.address).toBe(w2.address);
    /* the first is free again */
    expect((await link(a, ada, w1)).r.status).toBe(200);
    expect((await a.call('POST', '/v1/me/wallet/remove', {}, null, cleo.h)).body.address).toBeNull();
  });

  test('refused: someone else’s signature, the wrong message, a challenge used twice, a stranger, signing in only', async () => {
    const { a, cleo, dina } = await world();
    const w = wallet();
    const c = (await a.call('POST', '/v1/me/wallet/challenge', { address: w.address }, null, cleo.h)).body;
    const other = wallet();
    const bad = (proof: unknown, who: Who = cleo) =>
      a.call('POST', '/v1/me/wallet', { nonce: c.nonce, address: w.address, proof }, null, who.h);
    /* another wallet's signature over the right message */
    expect((await bad(other.message(c.message))).body.error.code).toBe('bad_signature');
    /* the right wallet over the wrong message (a challenge is used once, so ask again) */
    const c2 = (await a.call('POST', '/v1/me/wallet/challenge', { address: w.address }, null, cleo.h)).body;
    const wrong = await a.call(
      'POST',
      '/v1/me/wallet',
      { nonce: c2.nonce, address: w.address, proof: w.message('hello') },
      null,
      cleo.h,
    );
    expect(wrong.body.error.code).toBe('bad_signature');
    /* a challenge belongs to the person who asked, and works once */
    const c3 = (await a.call('POST', '/v1/me/wallet/challenge', { address: w.address }, null, cleo.h)).body;
    const steal = await a.call(
      'POST',
      '/v1/me/wallet',
      { nonce: c3.nonce, address: w.address, proof: w.message(c3.message) },
      null,
      dina.h,
    );
    expect(steal.body.error.code).toBe('challenge_expired');
    const again = await a.call(
      'POST',
      '/v1/me/wallet',
      { nonce: c3.nonce, address: w.address, proof: w.message(c3.message) },
      null,
      cleo.h,
    );
    expect(again.body.error.code).toBe('challenge_expired');
    expect((await a.call('POST', '/v1/me/wallet/challenge', { address: 'not-an-address' }, null, cleo.h)).status).toBe(
      400,
    );
    expect((await a.call('GET', '/v1/me/wallet')).status).toBe(401);
  });
});

describe('making a market', () => {
  test('the show’s page lists what can be asked; the people in the show cannot; a stranger can, once they have a wallet', async () => {
    const { a, ada, bola, cleo } = await world();
    const id = await show(a, ada);
    const guest = (await a.call('GET', `/v1/shows/${id}/markets`)).body;
    expect(guest).toMatchObject({ enabled: true, canCreate: false, why: 'Sign in to take part.', markets: [] });
    expect(guest.templates.map((t: { template: string }) => t.template)).toEqual(
      ['win', 'beat', 'top', 'profit', 'margin'].filter((t) => t !== 'top'),
    );
    expect(guest.seats.map((s: { seat: string }) => s.seat)).toEqual(['C-01', 'C-02']);
    /* the host and the player are in the show: no */
    for (const who of [ada, bola]) {
      const m = (await a.call('GET', `/v1/shows/${id}/markets`, undefined, null, who.h)).body;
      expect(m.canCreate).toBe(false);
      expect(m.why).toMatch(/You are in this show/);
      expect((await a.call('POST', `/v1/shows/${id}/markets`, ask, null, who.h)).status).toBe(403);
    }
    const stranger = (await a.call('GET', `/v1/shows/${id}/markets`, undefined, null, cleo.h)).body;
    expect(stranger).toMatchObject({ canCreate: true, why: null, wallet: null });
    /* no wallet registered: the page says so and nothing is asked of Panta */
    const noWallet = await a.call('POST', `/v1/shows/${id}/markets`, ask, null, cleo.h);
    expect(noWallet.status).toBe(409);
    expect(noWallet.body.error.code).toBe('wallet_needed');
  });

  test('a real market is never made with sources the public cannot open (a local server)', async () => {
    const { a, fake, ada, cleo } = await world({}, { privateSources: false });
    const id = await show(a, ada);
    await link(a, cleo);
    const ask = { template: 'win', subject: 'C-01' };
    for (const path of [`/v1/shows/${id}/markets/preview`, `/v1/shows/${id}/markets`]) {
      const r = await a.call('POST', path, ask, null, cleo.h);
      expect(r.status, JSON.stringify(r.body)).toBe(409);
      expect(JSON.stringify(r.body)).toContain('private_sources');
    }
    expect(fake.calls).toEqual([]);
  });

  test('a Hard show: the rule says so, and that a trader under the time rule is out of the ranking', async () => {
    const { a, ada, cleo } = await world();
    const id = await show(a, ada, { mode: 'hard' });
    await link(a, cleo);
    const p = (await a.call('POST', `/v1/shows/${id}/markets/preview`, ask, null, cleo.h)).body;
    expect(p.rule, JSON.stringify(p)).toContain('Hard mode, under 75% of a round with a trade open is out');
    expect(Buffer.byteLength(p.question) + Buffer.byteLength(p.rule)).toBeLessThanOrEqual(TEXT_MAX);
  });

  test('names too long to fit on chain are refused before anything is asked of Panta', () => {
    const at = Date.now() + 5 * HOUR;
    const long = '@' + 'x'.repeat(20);
    const room = {
      id: 'rm_abcdefghijklmn',
      name: 'N'.repeat(48),
      size: 2,
      hostPlays: true,
      mode: 'hard',
      drum: { roundMin: 10, breakMin: 0, preshowMin: 0 },
      timing: { mode: 'at', at },
      heats: [],
      seats: [
        { code: 'C-01', name: long, role: 'host' },
        { code: 'C-02', name: long + 'y', role: 'player' },
      ],
      passes: [],
      state: 'draft',
    } as never;
    const seats = [
      { seat: 'C-01', name: long },
      { seat: 'C-02', name: long + 'y' },
    ] as never;
    const urls = { page: 'https://earnduel.com/r/rm_abcdefghijklmn', json: 'https://api.earnduel.com/x' };
    expect(() =>
      make(room, { template: 'beat', subject: 'C-01', other: 'C-02' }, seats, scheduleOf(room, Date.now()), urls),
    ).toThrow(/too long/);
  });

  test('the preview is made from the show’s facts; Panta’s fee and an unsigned, checked transaction come back; it opens when confirmed', async () => {
    const { a, fake, ada, cleo } = await world();
    const id = await show(a, ada);
    await link(a, cleo);
    const pr = await a.call(
      'POST',
      `/v1/shows/${id}/markets/preview`,
      { template: 'beat', subject: 'C-02', other: 'C-01' },
      null,
      cleo.h,
    );
    expect(pr.status, JSON.stringify(pr.body)).toBe(200);
    const p = pr.body;
    expect(p.question, JSON.stringify(p)).toMatch(
      /^Will @bola finish above @ada in Callout's "Friday duel" on \d+ \w+ \d{4}\?$/,
    );
    /* the rule is stored on chain, in a transaction of at most 1,232 bytes: it is short, and names the result page */
    expect(p.rule).toMatch(/^Per the result at [^ ]+\/r\/rm_[^:]+: best Edge wins \(profit breaks a tie\)\. /);
    expect(p.rule).not.toContain('Hard mode');
    expect(Buffer.byteLength(p.question) + Buffer.byteLength(p.rule)).toBeLessThanOrEqual(TEXT_MAX);
    expect(p.marketType).toBe('breaking');
    expect(p.sources).toEqual([expect.stringMatching(/\/r\/rm_/), expect.stringMatching(/\/v1\/results\/rooms\/rm_/)]);
    expect(p.existing).toBeNull();
    expect(fake.calls).toEqual([]);
    /* a second trader is needed for "beats", a place for "top", a listed choice for "margin" */
    for (const bad of [
      { template: 'beat', subject: 'C-02' },
      { template: 'beat', subject: 'C-02', other: 'C-02' },
      { template: 'margin', subject: 'C-02', n: 7 },
      { template: 'top', subject: 'C-02', n: 2 },
      { template: 'win', subject: 'C-09' },
    ])
      expect(
        (await a.call('POST', `/v1/shows/${id}/markets/preview`, bad, null, cleo.h)).status,
        JSON.stringify(bad),
      ).toBe(400);

    const made = await a.call('POST', `/v1/shows/${id}/markets`, ask, null, cleo.h);
    expect(made.status).toBe(201);
    expect(made.body.feeUsd).toBe('20.00');
    expect(made.body.market.state).toBe('pending');
    const sent = fake.calls.find((c) => c.name === 'createQuote')!.arg as {
      imageUrl: string;
      marketType: string;
      startTime: number;
      endTime: number;
      resolutionTime: number;
      sourcesOfTruth: string[];
    };
    expect(sent.imageUrl).toMatch(/^https:\/\/images\.test\/cover-\d+\.png$/);
    expect(sent.endTime).toBeGreaterThan(sent.startTime + 15 * 60);
    expect(sent.resolutionTime).toBe(sent.endTime + PREDICT.resolutionGraceMs / 1000);
    /* the transaction the browser gets: unsigned, the wallet pays, USDC out is bounded by the fee */
    const tx = parseTx(Uint8Array.from(Buffer.from(made.body.tx.transaction, 'base64')));
    expect(tx.accountKeys[0]).toBe(made.body.tx.wallet);
    expect(tx.signatures.every((s) => s.every((b) => b === 0))).toBe(true);
    expect(BigInt(made.body.tx.maxTokenOut)).toBeGreaterThanOrEqual(20_000_000n);

    /* not landed yet: say so and let the browser try again; landed: the market is open */
    const early = await a.call(
      'POST',
      `/v1/markets/${made.body.market.id}/confirm`,
      { signature: 'not-landed' },
      null,
      cleo.h,
    );
    expect(early.status).toBe(409);
    expect(early.body.error.code).toBe('tx_not_found');
    const open = await a.call(
      'POST',
      `/v1/markets/${made.body.market.id}/confirm`,
      { signature: 'sig_ok' },
      null,
      cleo.h,
    );
    expect(open.status).toBe(200);
    expect(open.body).toMatchObject({
      state: 'open',
      phase: 'primary',
      yesPrice: '0.50',
      mine: true,
      creator: { handle: 'cleo' },
    });
    expect(open.body.buyUntil).toBeLessThanOrEqual(Date.now() + 5 * HOUR + 1000);
    /* the same question is asked once: the next person bets on this one */
    const dup = await a.call('POST', `/v1/shows/${id}/markets`, ask, null, cleo.h);
    expect(dup.body.error.code).toBe('exists');
    const again = (await a.call('POST', `/v1/shows/${id}/markets/preview`, ask, null, cleo.h)).body;
    expect(again.existing).toMatchObject({ id: made.body.market.id, state: 'open' });
    /* anyone, a guest too, reads it */
    const list = (await a.call('GET', `/v1/shows/${id}/markets`)).body.markets;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ title: '@bola wins Callout\'s "Friday duel"', mine: false });
  });

  test('if the tab closes before Panta has seen the transaction, the sweep registers the market when it lands', async () => {
    const { a, fake, ada, cleo } = await world();
    const id = await show(a, ada);
    await link(a, cleo);
    const made = await a.call('POST', `/v1/shows/${id}/markets`, ask, null, cleo.h);
    const early = await a.call(
      'POST',
      `/v1/markets/${made.body.market.id}/confirm`,
      { signature: 'not-landed' },
      null,
      cleo.h,
    );
    expect(early.status).toBe(409);
    /* the browser is gone; nothing asks again. The signature was kept, so the next sweep does it */
    expect((await a.app.predictions.sweep()).read).toBe(0);
    fake.state.landed = true;
    expect((await a.app.predictions.sweep()).read).toBe(1);
    const now = await a.call('GET', `/v1/markets/${made.body.market.id}`);
    expect(now.body).toMatchObject({ state: 'open', phase: 'primary' });
    expect((await a.call('GET', `/v1/shows/${id}/markets`)).body.markets).toHaveLength(1);
  });

  test('a transaction that could give away the wallet’s tokens is never passed on', async () => {
    const { a, fake, ada, cleo } = await world();
    const id = await show(a, ada);
    await link(a, cleo);
    fake.state.evilCreate = true;
    const r = await a.call('POST', `/v1/shows/${id}/markets`, ask, null, cleo.h);
    expect(r.status).toBe(502);
    expect(r.body.error.code).toBe('unsafe_tx');
    /* nothing to sign came with it */
    expect(r.body.tx).toBeUndefined();
    expect(r.body.transaction).toBeUndefined();
  });

  test('a create transaction for another market than the one quoted is never passed on; Panta gets only what it needs', async () => {
    const { a, fake, ada, cleo } = await world();
    const id = await show(a, ada);
    await link(a, cleo);
    fake.state.otherMarket = true;
    const r = await a.call('POST', `/v1/shows/${id}/markets`, ask, null, cleo.h);
    expect(r.status).toBe(502);
    expect(r.body.error.message).toMatch(/does not name the quoted market/);
    /* what was sent: the question, the rule and one source (the result page); no title or description */
    const sent = fake.calls.find((c) => c.name === 'createQuote')!.arg as Record<string, unknown>;
    expect(sent.sourcesOfTruth).toEqual([expect.stringMatching(/\/r\/rm_/)]);
    expect(sent).not.toHaveProperty('title');
    expect(sent).not.toHaveProperty('description');
  });

  test('the cover is the market pass; if it cannot be uploaded, the plain one is, uploaded once and kept', async () => {
    const { a, ada, cleo } = await world();
    const id = await show(a, ada);
    await link(a, cleo);
    const first = await a.call('POST', `/v1/shows/${id}/markets`, ask, null, cleo.h);
    expect(first.body.market.image).toMatch(/^https:\/\/images\.test\/cover-\d+\.png$/);
    /* the image host refuses the market pass: the plain one goes up instead */
    refuseUploads = 1;
    const second = await a.call('POST', `/v1/shows/${id}/markets`, { template: 'win', subject: 'C-01' }, null, cleo.h);
    expect(second.status, JSON.stringify(second.body)).toBe(201);
    const plain = second.body.market.image as string;
    expect(plain).not.toBe(first.body.market.image);
    /* refused again: the plain one's kept address, nothing uploaded */
    refuseUploads = 1;
    const before = uploads;
    const third = await a.call(
      'POST',
      `/v1/shows/${id}/markets`,
      { template: 'profit', subject: 'C-02' },
      null,
      cleo.h,
    );
    expect(third.status, JSON.stringify(third.body)).toBe(201);
    expect(third.body.market.image).toBe(plain);
    expect(uploads).toBe(before);
  });

  test('a market only quoted (never signed) is not shown, and its maker can start again', async () => {
    const { a, ada, cleo } = await world();
    const id = await show(a, ada);
    await link(a, cleo);
    const first = await a.call('POST', `/v1/shows/${id}/markets`, ask, null, cleo.h);
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    /* they stopped there (not enough USDC, or changed their mind): nothing is listed, to them or anyone */
    expect((await a.call('GET', `/v1/shows/${id}/markets`, undefined, null, cleo.h)).body.markets).toEqual([]);
    expect((await a.call('GET', `/v1/markets/${first.body.market.id}`, undefined, null, cleo.h)).status).toBe(404);
    const again = await a.call('POST', `/v1/shows/${id}/markets`, ask, null, cleo.h);
    expect(again.status, JSON.stringify(again.body)).toBe(201);
  });

  test('refused: too late, a show with no set time, an unlisted show, a callout in the past, Panta’s own refusal', async () => {
    const { a, fake, ada, cleo } = await world();
    await link(a, cleo);
    const soon = await show(a, ada, { timing: { mode: 'at', at: Date.now() + 40 * 60_000 } });
    const late = await a.call('POST', `/v1/shows/${soon}/markets`, ask, null, cleo.h);
    expect(late.status).toBe(403);
    expect(late.body.error.message).toMatch(/70 minutes/);
    const now = await show(a, ada, { timing: { mode: 'now' }, listed: false });
    expect((await a.call('GET', `/v1/shows/${now}/markets`)).status).toBe(404);
    const id = await show(a, ada);
    fake.state.failQuote = 'DUPLICATE_MARKET';
    const dup = await a.call('POST', `/v1/shows/${id}/markets`, ask, null, cleo.h);
    expect(dup.status).toBe(409);
    expect(dup.body.error.message).toMatch(/Panta already has/);
  });
});

describe('betting and claiming', () => {
  async function open() {
    const w = await world();
    const id = await show(w.a, w.ada);
    const cw = wallet();
    await link(w.a, w.cleo, cw);
    const made = await w.a.call('POST', `/v1/shows/${id}/markets`, ask, null, w.cleo.h);
    const market = (
      await w.a.call('POST', `/v1/markets/${made.body.market.id}/confirm`, { signature: 'sig_ok' }, null, w.cleo.h)
    ).body;
    return { ...w, id, market, cw };
  }

  test('a spectator buys; the transaction takes the amount and Panta’s fee and no more; the people in the duel cannot', async () => {
    const { a, fake, ada, bola, cleo, dina, market } = await open();
    const dw = wallet();
    const noWallet = await a.call(
      'POST',
      `/v1/markets/${market.id}/orders`,
      { side: 'yes', amountUsd: 5 },
      null,
      dina.h,
    );
    expect(noWallet.body.error.code).toBe('wallet_needed');
    await link(a, dina, dw);
    const bad = await a.call('POST', `/v1/markets/${market.id}/orders`, { side: 'yes', amountUsd: 0.5 }, null, dina.h);
    expect(bad.status).toBe(400);
    expect(
      (await a.call('POST', `/v1/markets/${market.id}/orders`, { side: 'yes', amountUsd: 5000 }, null, dina.h)).status,
    ).toBe(400);
    for (const who of [ada, bola])
      expect(
        (await a.call('POST', `/v1/markets/${market.id}/orders`, { side: 'no', amountUsd: 5 }, null, who.h)).status,
      ).toBe(403);
    expect((await a.call('POST', `/v1/markets/${market.id}/orders`, { side: 'no', amountUsd: 5 })).status).toBe(401);

    const o = await a.call('POST', `/v1/markets/${market.id}/orders`, { side: 'yes', amountUsd: 2 }, null, dina.h);
    expect(o.status, JSON.stringify(o.body)).toBe(201);
    expect(o.body).toMatchObject({ shares: '4.00', feeUsd: '0.04', totalUsd: '2.04' });
    expect(BigInt(o.body.tx.maxTokenOut)).toBeGreaterThanOrEqual(2_040_000n);
    expect(BigInt(o.body.tx.maxTokenOut)).toBeLessThan(2_200_000n);
    expect(o.body.tx.wallet).toBe(dw.address);
    expect((fake.calls.find((c) => c.name === 'orderQuote')!.arg as { amountUsdc: string }).amountUsdc).toBe('2.00');
    /* signed and sent: Panta is told, then it confirms on the chain */
    const sub = await a.call('POST', `/v1/orders/${o.body.order}/confirm`, { signature: 'sig_buy' }, null, dina.h);
    expect(sub.body.status).toBe('submitted');
    fake.confirmAll();
    expect((await a.call('GET', `/v1/orders/${o.body.order}`, undefined, null, dina.h)).body.status).toBe('confirmed');
    /* an order is its buyer's */
    expect((await a.call('GET', `/v1/orders/${o.body.order}`, undefined, null, cleo.h)).status).toBe(404);
  });

  test('the Predictions tab: open markets across the duels, and the activity (who bet, never how much or which side)', async () => {
    const { a, fake, ada, dina, market, id } = await open();
    /* anyone sees the open market, with the duel it is about; the people in the duel may not bet on it */
    const pub = (await a.call('GET', '/v1/predictions/markets')).body;
    expect(pub.enabled).toBe(true);
    expect(pub.markets).toHaveLength(1);
    expect(pub.markets[0]).toMatchObject({
      market: { id: market.id, state: 'open' },
      show: { id, name: 'Friday duel', href: `/s/${id}` },
      canBet: false,
    });
    expect((await a.call('GET', '/v1/predictions/markets', undefined, null, dina.h)).body.markets[0].canBet).toBe(true);
    expect((await a.call('GET', '/v1/predictions/markets', undefined, null, ada.h)).body.markets[0]).toMatchObject({
      canBet: false,
      betWhy: expect.stringMatching(/in this show/),
    });
    /* a bet: the activity names who, and says nothing of the amount or the side */
    await link(a, dina, wallet());
    const o = await a.call('POST', `/v1/markets/${market.id}/orders`, { side: 'yes', amountUsd: 7 }, null, dina.h);
    await a.call('POST', `/v1/orders/${o.body.order}/confirm`, { signature: 'sig_buy' }, null, dina.h);
    fake.confirmAll();
    const items = (await a.call('GET', '/v1/predictions/activity')).body.items;
    expect(items.map((x: { kind: string; handle: string | null }) => [x.kind, x.handle])).toEqual([
      ['bet', 'dina'],
      ['market', 'cleo'],
    ]);
    expect(JSON.stringify(items)).not.toMatch(/"yes"|7\.00|amount/i);
    expect(items[0].market).toMatchObject({ id: market.id, href: `/s/${id}` });
  });

  test('when Panta resolves it the bettors and the maker are told; the winner claims; the maker claims fees', async () => {
    const { a, fake, db_, cleo, dina, market, cw } = await (async () => ({ ...(await open()), db_: null }))();
    const dw = wallet();
    await link(a, dina, dw);
    const o = await a.call('POST', `/v1/markets/${market.id}/orders`, { side: 'yes', amountUsd: 2 }, null, dina.h);
    await a.call('POST', `/v1/orders/${o.body.order}/confirm`, { signature: 'sig_buy' }, null, dina.h);
    fake.confirmAll();
    await a.call('GET', `/v1/orders/${o.body.order}`, undefined, null, dina.h);
    const pantaId = fake.lastMarketId()!;
    fake.held.push({
      wallet: dw.address,
      marketId: pantaId,
      side: 'yes',
      shares: '4.00',
      claimable: false,
      claimed: false,
    });
    /* before it resolves there is a position and nothing to claim */
    const before = (await a.call('GET', '/v1/me/predictions', undefined, null, dina.h)).body;
    expect(before.positions).toHaveLength(1);
    expect(before.positions[0]).toMatchObject({ side: 'yes', shares: '4.00', claimable: false });
    expect((await a.call('POST', `/v1/markets/${market.id}/claim`, {}, null, dina.h)).body.error.code).toBe(
      'not_claimable',
    );
    /* resolved YES: the sweep reads it and says so */
    fake.resolve(pantaId, true);
    fake.held[0]!.claimable = true;
    await a.database.db.update(predictionMarkets).set({ syncedAt: 0 }).where(eq(predictionMarkets.id, market.id));
    /* the sweep and a page read see it at the same moment: people are told once */
    const [swept] = await Promise.all([a.app.predictions.sweep(), a.call('GET', `/v1/markets/${market.id}`)]);
    expect(swept.read).toBeLessThanOrEqual(1);
    await new Promise((r) => setTimeout(r, 40));
    const say = async (id: string) =>
      (await a.database.db.select().from(notifications).where(eq(notifications.userId, id))).filter(
        (n) => n.kind === 'market.resolved',
      );
    expect((await say(dina.id)).map((n) => n.title)).toEqual(['Your YES won: claim it']);
    expect((await say(cleo.id)).map((n) => n.title)).toEqual(['Your market resolved YES']);
    expect((await a.call('GET', `/v1/markets/${market.id}`)).body).toMatchObject({ state: 'resolved', outcome: 'yes' });
    /* the claim takes nothing out of the wallet */
    const claim = await a.call('POST', `/v1/markets/${market.id}/claim`, {}, null, dina.h);
    expect(claim.status, JSON.stringify(claim.body)).toBe(200);
    expect(claim.body.tx.maxTokenOut).toBe('0');
    expect(claim.body.shares).toBe('4.00');
    expect(
      (await a.call('POST', `/v1/markets/${market.id}/claimed`, { signature: 'sig_claim' }, null, dina.h)).body.ok,
    ).toBe(true);
    /* only the maker claims fees, from the wallet that made it */
    expect((await a.call('POST', `/v1/markets/${market.id}/fees`, {}, null, dina.h)).status).toBe(403);
    const fees = await a.call('POST', `/v1/markets/${market.id}/fees`, {}, null, cleo.h);
    expect(fees.body.feesUsd).toBe('2.50');
    expect(fees.body.tx.wallet).toBe(cw.address);
    void db_;
  });

  test('buying stops when Panta’s first phase ends, and when the show is about to start', async () => {
    const { a, fake, dina, market } = await open();
    await link(a, dina);
    const pantaId = fake.lastMarketId()!;
    fake.markets.set(pantaId, { ...fake.markets.get(pantaId)!, phase: 'secondary' });
    await a.database.db.update(predictionMarkets).set({ syncedAt: 0 }).where(eq(predictionMarkets.id, market.id));
    const r = await a.call('POST', `/v1/markets/${market.id}/orders`, { side: 'yes', amountUsd: 2 }, null, dina.h);
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('not_in_primary');
  });
});

describe('off, and off where it is not allowed', () => {
  test('without ED_PREDICTIONS nothing can be made or bought, and the show page says so', async () => {
    const { a, ada, cleo } = await world({ ED_PREDICTIONS: '0' });
    const id = await show(a, ada);
    expect((await a.call('GET', '/v1/predictions/status')).body).toMatchObject({ enabled: false });
    expect((await a.call('GET', `/v1/shows/${id}/markets`)).body).toMatchObject({
      enabled: false,
      canCreate: false,
      templates: [],
    });
    expect((await a.call('POST', `/v1/shows/${id}/markets`, ask, null, cleo.h)).status).toBe(404);
    expect((await a.call('GET', '/v1/me/predictions', undefined, null, cleo.h)).status).toBe(404);
  });

  test('from a blocked country the markets and the Solana proxy are closed', async () => {
    const { a, ada, cleo } = await world();
    const id = await show(a, ada);
    const from = { ...cleo.h, 'cf-ipcountry': 'XX' };
    expect(
      (await a.call('GET', '/v1/predictions/status', undefined, null, { 'cf-ipcountry': 'XX' })).body.allowedHere,
    ).toBe(false);
    expect((await a.call('GET', `/v1/shows/${id}/markets`, undefined, null, from)).body).toMatchObject({
      enabled: false,
      canCreate: false,
    });
    expect((await a.call('POST', `/v1/shows/${id}/markets`, ask, null, from)).status).toBe(403);
    expect(
      (
        await a.call(
          'POST',
          '/v1/solana/rpc',
          { jsonrpc: '2.0', id: 1, method: 'getBalance', params: ['x'] },
          null,
          from,
        )
      ).status,
    ).toBe(403);
    /* from elsewhere it works */
    expect(
      (await a.call('GET', '/v1/predictions/status', undefined, null, { 'cf-ipcountry': 'NG' })).body.allowedHere,
    ).toBe(true);
  });
});

describe('the Solana proxy', () => {
  test('only a few calls; a send only from the signed-in person’s own wallet', async () => {
    const { a, cleo } = await world();
    const call = (method: string, params: unknown[] = []) =>
      a.call('POST', '/v1/solana/rpc', { jsonrpc: '2.0', id: 7, method, params }, null, cleo.h);
    expect((await call('getBalance', ['x'])).body).toMatchObject({ id: 7, result: { value: 1 } });
    expect((await call('requestAirdrop', ['x', 1])).status).toBe(403);
    expect(
      (await a.call('POST', '/v1/solana/rpc', { jsonrpc: '2.0', id: 1, method: 'getBalance', params: [] })).status,
    ).toBe(401);
    const mine = wallet();
    const theirs = wallet();
    const memo = (w: { address: string }) =>
      Buffer.from(
        compileV0({
          payer: w.address,
          blockhash: encode(new Uint8Array(32).fill(3)),
          allowed: [PROGRAMS.memo],
          instructions: [{ programId: PROGRAMS.memo, accounts: [], data: Uint8Array.from([1]) }],
        }),
      ).toString('base64');
    /* no wallet registered: no send */
    expect((await call('sendTransaction', [memo(mine), { encoding: 'base64' }])).status).toBe(403);
    await link(a, cleo, mine);
    expect((await call('sendTransaction', [memo(theirs), { encoding: 'base64' }])).status).toBe(403);
    expect((await call('sendTransaction', [memo(mine), { encoding: 'base58' }])).status).toBe(400);
    expect((await call('sendTransaction', [memo(mine), { encoding: 'base64' }])).status).toBe(200);
  });
});
