import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrivyApi } from '@/lib/solana/privy-context';

const link = vi.fn();
let wallet: { privy: PrivyApi | null };
let mine: { data: unknown; isLoading: boolean };

vi.mock('@/lib/solana/wallet', () => ({ useWallet: () => wallet }));
vi.mock('@/store', () => ({ useAppDispatch: () => vi.fn() }));
vi.mock('@/store/api', () => ({
  rest: { util: { invalidateTags: (t: unknown) => t } },
  useMyWalletQuery: () => mine,
}));
vi.mock('@/lib/api', () => ({
  ApiFailure: class ApiFailure extends Error {
    code = '';
  },
  api: { linkPrivyWallet: (a: unknown) => link(a) },
  data: (p: Promise<unknown>) => p,
}));

import { PrivyPanel } from '@/components/wallet/privy-panel';

function fake(over: Partial<PrivyApi> = {}): PrivyApi {
  return {
    step: 'out',
    email: null,
    address: null,
    error: null,
    sendCode: vi.fn(async () => {}),
    verifyCode: vi.fn(async () => {}),
    ensureWallet: vi.fn(async () => 'Addr111'),
    accessToken: vi.fn(async () => 'tok'),
    logout: vi.fn(async () => {}),
    signTransaction: vi.fn(),
    signMessage: vi.fn(),
    clearError: vi.fn(),
    ...over,
  } as PrivyApi;
}

beforeEach(() => {
  link.mockReset().mockResolvedValue({});
  mine = { isLoading: false, data: { address: null, kind: null, create: { appId: 'cm1', email: 'Ann@Example.com' } } };
});

describe('PrivyPanel', () => {
  it('renders nothing without Privy', () => {
    wallet = { privy: null };
    const { container } = render(<PrivyPanel onRegistered={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  it('sends the code to the account email, lower-cased', async () => {
    const p = fake();
    wallet = { privy: p };
    render(<PrivyPanel onRegistered={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /create my wallet/i }));
    await waitFor(() => expect(p.sendCode).toHaveBeenCalledWith('ann@example.com'));
  });

  it('checks the typed code, digits only', async () => {
    const p = fake({ step: 'code' });
    wallet = { privy: p };
    render(<PrivyPanel onRegistered={() => {}} />);
    fireEvent.change(screen.getByLabelText(/the code/i), { target: { value: '12ab34567' } });
    fireEvent.click(screen.getByRole('button', { name: /confirm/i }));
    await waitFor(() => expect(p.verifyCode).toHaveBeenCalledWith('123456'));
  });

  it('links the wallet once signed in with the right email', async () => {
    const p = fake({ step: 'in', email: 'ann@example.com' });
    wallet = { privy: p };
    const done = vi.fn();
    render(<PrivyPanel onRegistered={done} />);
    await waitFor(() => expect(done).toHaveBeenCalledWith('Addr111'));
    expect(link).toHaveBeenCalledWith({ body: { token: 'tok' } });
  });

  it('does not link a Privy session for another email, and offers to sign out', async () => {
    const p = fake({ step: 'in', email: 'bob@example.com' });
    wallet = { privy: p };
    render(<PrivyPanel onRegistered={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /sign out of it/i }));
    expect(p.logout).toHaveBeenCalled();
    expect(link).not.toHaveBeenCalled();
    expect(p.ensureWallet).not.toHaveBeenCalled();
  });
});
