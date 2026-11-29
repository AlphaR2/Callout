// Live chat (Callout, decided 28 Nov 2026: the chat opens now; the predictions under a show stay parked with Panta).
// Every room has one: a hosted show, a listed show or a bout. Real people only, on the rules call comments follow: signed
// in with a handle, one line every two seconds, no links, at most 140 characters (his box's limit). A line is saved,
// then sent to everyone in the room on its live socket (`chat` frames, contract live.ts); the latest 50 are read when a
// chat opens. People you block, or who block you, are left out of what you read (a live line from them still reaches
// the room's socket, which does not know who is watching).
import { randomBytes } from 'node:crypto';
import type { ChatLine, Room } from '@earnduel/contract';
import { desc, eq, inArray, or } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { blocks, profiles, roomChat } from '../../db/schema';
import { fail } from '../../core/errors';

/** his comment box takes 140 characters */
export const CHAT_MAX = 140;
/** one line every two seconds per person */
export const CHAT_GAP_MS = 2000;
/** what a chat shows when it opens */
export const CHAT_SHOWN = 50;
/** a web address in any form (the call comments' rule) */
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|app|gg|me|co|ly)\b)/i;
/** a room still running: its chat is open */
const OPEN: Room['state'][] = ['draft', 'doors', 'live', 'break'];

export interface ChatDeps {
  db: Db;
  clock: () => number;
  /** the room (404 when there is none) */
  room: (id: string) => Promise<Room>;
  /** to everyone in the room, on its live socket */
  broadcast: (roomId: string, line: ChatLine) => void;
}

export function createChat(d: ChatDeps) {
  const { db, clock } = d;

  /** the people a viewer does not see (either side of a block) */
  async function hiddenFor(viewer: string | null): Promise<Set<string>> {
    if (!viewer) return new Set();
    const bl = await db
      .select({ a: blocks.blocker, b: blocks.blocked })
      .from(blocks)
      .where(or(eq(blocks.blocker, viewer), eq(blocks.blocked, viewer)));
    return new Set(bl.map((x) => (x.a === viewer ? x.b : x.a)));
  }

  return {
    /** The latest lines of a room's chat, oldest first, without the people the viewer blocks or is blocked by. */
    async lines(roomId: string, viewer: string | null): Promise<ChatLine[]> {
      await d.room(roomId);
      const rows = await db
        .select({ id: roomChat.id, userId: roomChat.userId, text: roomChat.text, at: roomChat.at })
        .from(roomChat)
        .where(eq(roomChat.roomId, roomId))
        .orderBy(desc(roomChat.at))
        .limit(CHAT_SHOWN);
      const hidden = await hiddenFor(viewer);
      const shown = rows.filter((r) => !hidden.has(r.userId));
      const ids = [...new Set(shown.map((r) => r.userId))];
      const hs = ids.length
        ? await db
            .select({ id: profiles.userId, h: profiles.handle })
            .from(profiles)
            .where(inArray(profiles.userId, ids))
        : [];
      const handle = new Map(hs.map((x) => [x.id, x.h]));
      return shown
        .reverse()
        .map((r) => ({ id: r.id, h: handle.get(r.userId) ?? 'someone', txt: r.text, mkt: null, at: r.at }));
    },

    /** Say something in a room's chat. Saved first, then sent to the room. */
    async send(userId: string, roomId: string, text: string): Promise<ChatLine> {
      const room = await d.room(roomId);
      if (!OPEN.includes(room.state)) fail(409, 'chat_closed', 'This show has ended');
      const txt = text.trim().replace(/\s+/g, ' ');
      if (!txt) fail(400, 'empty', 'Say something first');
      if (txt.length > CHAT_MAX) fail(400, 'too_long', `Up to ${CHAT_MAX} characters`);
      if (LINK.test(txt)) fail(400, 'no_links', 'Links are not allowed in the chat');
      const [p] = await db.select({ h: profiles.handle }).from(profiles).where(eq(profiles.userId, userId));
      if (!p?.h) fail(403, 'no_handle', 'Choose a handle first');
      const [last] = await db
        .select({ at: roomChat.at })
        .from(roomChat)
        .where(eq(roomChat.userId, userId))
        .orderBy(desc(roomChat.at))
        .limit(1);
      const now = clock();
      if (last && now - last.at < CHAT_GAP_MS) fail(429, 'slow_down', 'One line at a time');
      const id = 'ch_' + randomBytes(9).toString('base64url');
      await db.insert(roomChat).values({ id, roomId, userId, text: txt, at: now });
      const line: ChatLine = { id, h: p!.h!, txt, mkt: null, at: now };
      d.broadcast(roomId, line);
      return line;
    },
  };
}
export type ChatService = ReturnType<typeof createChat>;
