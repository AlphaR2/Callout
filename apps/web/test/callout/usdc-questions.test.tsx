// The USDC questions on /predict (components/markets/usdc-questions.tsx): a buy asks the server for an unsigned
// transaction, checks it before the wallet sees it, has the wallet sign it, and sends the signed bytes back; a transaction
// that calls a program not on the list is refused and the wallet is never asked. Hidden while the server has USDC off.
import { PMAMM } from '@earnduel/contract';
import { compileV0, encode, parseTx } from '@earnduel/solana';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const WALLET = encode(new Uint8Array(32).fill(7));
const STRANGER = encode(new Uint8Array(32).fill(9));
const BLOCKHASH = encode(new Uint8Array(32).fill(3));
const signTransaction = vi.fn(async (bytes: Uint8Array) => {
  const out = bytes.slice();
  out.fill(1, 1, 65); /* the one signature, after its count */
  return out;
});
vi.mock('@/lib/solana/wallet', () => ({
  useWallet: () => ({ signer: { address: WALLET, signTransaction } }),
  walletMessage: () => 'The wallet could not do that. Try again.',
}));
vi.mock('@/components/ui/toast', () => ({ toast: { ok: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const { UsdcQuestions } = await import('@/components/markets/usdc-questions');

const T0 = Date.now();
const question = {
  id: 'pm_0123456789abcdef',
  currency: 'usdc',
  kind: 'call',
  question: 'Will @ada’s SOL long reach its take before its stop?',
  rule: 'Yes if the call reaches its take first.',
  room: null,
  heat: null,
  round: null,
  sym: 'SOL',
  strike: null,
  a: null,
  b: null,
  state: 'open',
  yes: 40,
  openedAt: T0,
  closesAt: T0 + 3_600_000,
  settlesAt: T0 + 7_200_000,
  heldAt: null,
  volume: 12,
  traders: 2,
  settledPrice: null,
  voidWhy: null,
  twin: null,
  history: [],
  callId: 'call_abc',
  chain: { cluster: 'devnet', address: STRANGER, pot: '12' },
};
const info = (on: boolean) => ({
  on,
  cluster: on ? 'devnet' : null,
  program: on ? PMAMM.program : null,
  mint: on ? PMAMM.devnet.mint : null,
  betCap: on ? '100' : null,
  marketCap: on ? '5000' : null,
});
const txOf = (program: string) =>
  btoa(
    String.fromCharCode(
      ...compileV0({
        payer: WALLET,
        blockhash: BLOCKHASH,
        allowed: [program],
        instructions: [{ programId: program, accounts: [], data: new Uint8Array([1, 2, 3]) }],
      }),
    ),
  );

let submitted: string[] = [];
function serve(o: { on?: boolean; program?: string } = {}) {
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const u = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
      const p = u.pathname;
      if (p === '/v1/pm/usdc') return json(info(o.on ?? true));
      if (p === '/v1/pm/markets')
        return json({ at: T0, live: [], markets: [], calls: [question], mine: [], cap: 1000, resumesAt: null });
      if (p === '/v1/me/pm/usdc') return json({ items: [] });
      if (p === `/v1/pm/usdc/${question.id}/tx`)
        return json({
          order: 'ord_1',
          transaction: txOf(o.program ?? PMAMM.program),
          wallet: WALLET,
          cluster: 'devnet',
          programs: [PMAMM.program],
          maxTokenOut: '5000000',
          expiresAt: Date.now() + 60_000,
          quote: { in: '5', out: '12.1', minOut: '11.7', yes: 40, after: 44 },
        });
      if (p === '/v1/pm/usdc/orders/ord_1/submit') {
        submitted.push(JSON.parse(String(init?.body)).signed);
        return json({ order: 'ord_1', status: 'confirmed', signature: 'sig' });
      }
      return json({ error: { code: 'not_found', message: 'no' } }, 404);
    }),
  );
}

beforeEach(() => {
  submitted = [];
  signTransaction.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe('USDC questions on /predict', () => {
  test('a buy is checked, signed in the wallet, and the signed bytes are sent', async () => {
    serve();
    render(<UsdcQuestions ensure={async () => true} />);
    const buy = await screen.findByRole('button', { name: /Buy YES 40¢/ });
    expect(screen.getByText(/test network \(devnet\)/)).toBeTruthy();
    fireEvent.click(buy);
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(signTransaction).toHaveBeenCalledTimes(1);
    const signed = Uint8Array.from(atob(submitted[0]!), (c) => c.charCodeAt(0));
    expect(parseTx(signed).signatures[0]!.every((b) => b === 1)).toBe(true);
  });

  test('a transaction calling a program not on the list never reaches the wallet', async () => {
    serve({ program: STRANGER });
    render(<UsdcQuestions ensure={async () => true} />);
    fireEvent.click(await screen.findByRole('button', { name: /Buy NO 60¢/ }));
    await screen.findByText(/was not shown to your wallet/);
    expect(signTransaction).not.toHaveBeenCalled();
    expect(submitted).toHaveLength(0);
  });

  test('hidden while the server has USDC off', async () => {
    serve({ on: false });
    const { container } = render(<UsdcQuestions ensure={async () => true} off={<p>off</p>} />);
    await screen.findByText('off');
    expect(container.textContent).toBe('off');
  });
});
