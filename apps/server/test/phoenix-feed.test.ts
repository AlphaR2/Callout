// A Phoenix socket that stays open and stops sending is dead. The venue does not close it, so the feed has to.
import { createServer } from 'node:http';
import { expect, test } from 'vitest';
import { WebSocketServer } from 'ws';
import { phoenixFeed } from '../src/modules/feeds/phoenix';

test('a socket that stays open and says nothing is dropped, and a new one opens', async () => {
  const http = createServer();
  const wss = new WebSocketServer({ server: http });
  let opened = 0;
  wss.on('connection', (sock) => {
    opened++;
    /* the first socket delivers one book and then goes quiet, still open. Later sockets may talk. */
    if (opened === 1)
      sock.send(
        JSON.stringify({
          channel: 'orderbook',
          symbol: 'SOL',
          orderbook: { bids: [['100', '1']], asks: [['101', '1']] },
        }),
      );
  });
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', () => resolve()));
  const addr = http.address();
  if (!addr || typeof addr === 'string') throw new Error('no port');
  const feed = phoenixFeed({ url: `ws://127.0.0.1:${addr.port}`, noCheck: true });
  const off = feed.subscribe('SOL', () => undefined);
  const start = Date.now();
  while (opened < 2 && Date.now() - start < 12_000) await new Promise((resolve) => setTimeout(resolve, 200));
  off();
  feed.close();
  await new Promise<void>((resolve) => wss.close(() => resolve()));
  await new Promise<void>((resolve) => http.close(() => resolve()));
  expect(opened).toBeGreaterThanOrEqual(2);
}, 15_000);
