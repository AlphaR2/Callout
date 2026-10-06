// R407 · the host's role: when the host plays, their own seat (C-01) is one of the field, so the passes are the field
// minus one; when the host only hosts, every seat is an invitee. A room without the field keeps the service's old rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../../server/http.js';
import { memoryStore } from '../../server/store/memory.js';

process.env.ROOM_SIGNING_SECRET = 'test-only-signing-secret-0123456789abcdef';
const api = createApi(memoryStore(), { env: { ED_ALLOW_DEV_HOST: '1' } });
const call = (m, p, b, t) => api({ method: m, path: p, body: b, headers: t ? { authorization: 'Bearer ' + t } : {} });
async function fill(body) { const { room, hostToken } = (await call('POST', '/v1/rooms', body)).body; let n = 0;
  while ((await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'P' + n }, hostToken)).status === 201) n++; return { room, n }; }

test('a host who plays takes one of the field: a room of 4 sends 3 passes', async () => {
  const { room, n } = await fill({ name: 'Play four', size: 4, hostPlays: true });
  assert.equal(room.hostPlays, true); assert.equal(n, 3);
});
test('a host who only hosts takes no seat: a room of 4 sends 4 passes', async () => {
  const { room, n } = await fill({ name: 'Host four', size: 4, hostPlays: false });
  assert.equal(room.hostPlays, false); assert.equal(n, 4);
});
test('a room made without the field keeps the service’s rule before R407 (every seat a pass)', async () => {
  const { n } = await fill({ name: 'Old', size: 2 }); assert.equal(n, 2);
});
