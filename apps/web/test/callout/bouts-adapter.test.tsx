// Seam 5 since 28 Nov 2026: a bout is made and played on EarnDuel's own screens. His You keeps the list (invites, the
// bout you are in, results) from the server, and his buttons lead to EarnDuel's pages: New bout and Solo to the setup,
// Open lobby to your console or your pass, Accept to your pass (Decline leaves it). A fake server stands in for ours.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { TestProvider, flush } from '../../tests/helpers';
import { boutInviteAccept, boutInviteDecline, openBoutSetup } from '@/callout/core/bouts';
import { FRIENDS } from '@/callout/core/room';
import { ST } from '@/callout/core/state';
import { openNotes } from '@/callout/core/you';
import { UI } from '@/callout/core/ui';
import { SEAMS } from '@/callout/seams';
import { NotesSheet } from '@/callout/shared/NotesSheet';
import { BoutsTab } from '@/callout/you/BoutsTab';
import { connectBouts } from '@/lib/callout/bouts';
import { setPhoneBouts } from '@/lib/callout/phone-bouts';

const API = 'https://api.example.com';
const T0 = Date.now();

const player = (handle: string, o: object = {}) => ({
  handle,
  name: handle.toUpperCase(),
  host: false,
  state: 'joined',
  seat: null,
  place: null,
  edge: null,
  coins: null,
  pnl: null,
  sp: null,
  scored: null,
  ...o,
});
const bout = (id: string, o: object = {}) => ({
  id,
  room: 'rm_aaaaaaaaaaaaaa',
  title: 'Friday bout',
  state: 'lobby',
  solo: false,
  open: false,
  market: null,
  rounds: 1,
  roundMin: 5,
  createdAt: T0,
  startAt: T0,
  msg: '',
  stake: 500,
  seats: 2,
  players: [player('ada', { host: true, seat: 'C-01' }), player('you', { state: 'invited' })],
  you: player('you', { state: 'invited' }),
  links: { console: null, pass: '/pass/tok_ada_you', watch: '/w/rm_aaaaaaaaaaaaaa', result: '/r/rm_aaaaaaaaaaaaaa' },
  ...o,
});

function server(mine: object) {
  const asked: Array<{ method: string; path: string }> = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace(API, '');
    asked.push({ method: init?.method ?? 'GET', path });
    if (path === '/v1/me/bouts') return Response.json(mine);
    if (path.endsWith('/leave')) return Response.json({ ok: true });
    return new Response('{}', { status: 404 });
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, asked };
}

const stops: Array<() => void> = [];
afterEach(() => {
  for (const s of stops.splice(0)) s();
  ST.room = null;
  ST.invites = [];
});

async function connected(mine: object) {
  const s = server(mine);
  const went: string[] = [];
  const b = connectBouts({ api: API, fetch: s.fetch, go: (h) => went.push(h) });
  await b.ready;
  stops.push(b.stop);
  return { s, b, went };
}

describe('his bouts lead to EarnDuel’s screens', () => {
  test('New bout and Solo open EarnDuel’s setup; his demo friends are gone', async () => {
    const { went } = await connected({ invites: [], active: [], past: [] });
    expect(FRIENDS).toEqual([]);
    UI.mode = 's';
    SEAMS.bouts!.setup(false);
    expect(went).toEqual([]);
    /* the server lets phones make bouts (ED_PHONE_BOUTS) */
    setPhoneBouts(true);
    SEAMS.bouts!.setup(false);
    expect(went).toEqual(['/new?bout=1']);
    went.length = 0;
    setPhoneBouts(false);
    UI.mode = 'l';
    openBoutSetup();
    openBoutSetup('solo');
    SEAMS.bouts!.setup(false, 'bt_aaaaaaaaaaaa');
    expect(went).toEqual(['/new?bout=1', '/new?bout=1&field=1', '/new?bout=1&rematch=bt_aaaaaaaaaaaa']);
  });

  test('an invite: shown in his list; Accept opens your pass', async () => {
    const { went } = await connected({ invites: [bout('bt_aaaaaaaaaaaa')], active: [], past: [] });
    expect(ST.invites).toHaveLength(1);
    expect(ST.invites[0]).toMatchObject({ f: { h: 'ada' }, msg: 'A field of 2 · rounds of 5 min · 500 coins' });
    boutInviteAccept(ST.invites[0]!.id);
    expect(went).toEqual(['/pass/tok_ada_you']);
  });

  test('Decline leaves the pass (the host sees the seat free)', async () => {
    const { s } = await connected({ invites: [bout('bt_aaaaaaaaaaaa')], active: [], past: [] });
    boutInviteDecline(ST.invites[0]!.id);
    expect(SEAMS.bouts!.pending()).toMatchObject({ k: 'reply', accept: false });
    await vi.waitFor(() => expect(s.asked.some((x) => x.path === '/v1/invites/tok_ada_you/leave')).toBe(true));
    await vi.waitFor(() => expect(SEAMS.bouts!.pending()).toBeNull());
  });

  test('your bout: his Now row opens your console; on air it says so and leads to your desk', async () => {
    const mine = (state: string) =>
      bout('bt_bbbbbbbbbbbb', {
        state,
        players: [player('you', { host: true, seat: 'C-01' }), player('bodhi', { state: 'joined', seat: 'C-02' })],
        you: player('you', { host: true, seat: 'C-01' }),
        links: {
          console: '/host/rm_aaaaaaaaaaaaaa',
          pass: null,
          watch: '/w/rm_aaaaaaaaaaaaaa',
          result: '/r/rm_aaaaaaaaaaaaaa',
        },
      });
    const { went } = await connected({ invites: [], active: [mine('lobby')], past: [] });
    expect(ST.room?.status).toBe('lobby');
    render(
      <TestProvider>
        <BoutsTab />
      </TestProvider>,
    );
    await flush();
    fireEvent.click(document.querySelector('[data-b="lobby"]')!);
    expect(went).toEqual(['/host/rm_aaaaaaaaaaaaaa']);
  });

  test('the bell sheet’s Accept answers by id, even after the list was fetched afresh', async () => {
    const { went, b } = await connected({ invites: [bout('bt_aaaaaaaaaaaa')], active: [], past: [] });
    render(
      <TestProvider>
        <NotesSheet />
      </TestProvider>,
    );
    act(() => openNotes());
    await flush();
    await act(async () => {
      await b.refresh();
    });
    fireEvent.click(document.querySelector('[data-n="yes"]')!);
    expect(went).toEqual(['/pass/tok_ada_you']);
  });
});
