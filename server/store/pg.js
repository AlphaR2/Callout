// @ts-check
// The Postgres store (Neon on Vercel; PGlite in tests). Any client with query(sql, params) → { rows } works.
// A room is one JSONB document with a version for optimistic writes; passes are found by token hash only;
// the ledger is append-only with (room_id, seq) unique, so two writers can never fork the chain.
export const MIGRATIONS = [
  `create table if not exists rooms (
     id text primary key,
     doc jsonb not null,
     ver integer not null default 1,
     state text not null,
     created_at bigint not null,
     updated_at bigint not null)`,
  `create table if not exists pass_tokens (
     token_hash text primary key,
     room_id text not null references rooms(id) on delete cascade,
     pass_id text not null)`,
  `create table if not exists events (
     room_id text not null references rooms(id) on delete cascade,
     seq integer not null,
     at bigint not null,
     type text not null,
     doc json not null, -- json, not jsonb: the ledger hashes the exact text, and jsonb reorders keys
     hash text not null,
     primary key (room_id, seq))`,
  `create index if not exists events_type on events (room_id, type)`,
  `create table if not exists schema_version (v integer primary key)`,
  `create table if not exists room_docs (
     room_id text not null references rooms(id) on delete cascade,
     kind text not null,
     doc jsonb not null,
     updated_at bigint not null,
     primary key (room_id, kind))`
];

export async function migrate(db) {
  for (const m of MIGRATIONS) await db.query(m);
  await db.query('insert into schema_version (v) values ($1) on conflict do nothing', [MIGRATIONS.length]);
}

export function pgStore(db) {
  const vers = new Map(); // the version each room was read at, so a stale write fails instead of losing an update
  return {
    kind: 'pg',
    async getRoom(id) {
      const { rows } = await db.query('select doc, ver from rooms where id = $1', [id]);
      if (!rows.length) return null;
      vers.set(id, rows[0].ver);
      return typeof rows[0].doc === 'string' ? JSON.parse(rows[0].doc) : rows[0].doc;
    },
    async putRoom(room, link, links) {
      const now = Date.now(), seen = vers.get(room.id);
      if (seen == null) {
        await db.query('insert into rooms (id, doc, ver, state, created_at, updated_at) values ($1, $2, 1, $3, $4, $5)', [room.id, JSON.stringify(room), room.state, room.createdAt, now]);
        vers.set(room.id, 1);
      } else {
        const { rows } = await db.query('update rooms set doc = $2, ver = ver + 1, state = $3, updated_at = $4 where id = $1 and ver = $5 returning ver', [room.id, JSON.stringify(room), room.state, now, seen]);
        if (!rows.length) throw Object.assign(new Error('the room changed underneath this write; read it again'), { status: 409, code: 'stale' });
        vers.set(room.id, rows[0].ver);
      }
      for (const l of [link, ...(links || [])].filter(Boolean))
        await db.query('insert into pass_tokens (token_hash, room_id, pass_id) values ($1, $2, $3) on conflict (token_hash) do nothing', [l.tokenHash, room.id, l.passId]);
    },
    async findPass(hash) {
      const { rows } = await db.query('select room_id, pass_id from pass_tokens where token_hash = $1', [hash]);
      return rows.length ? { roomId: rows[0].room_id, passId: rows[0].pass_id } : null;
    },
    async lastEvent(id) {
      const { rows } = await db.query('select doc from events where room_id = $1 order by seq desc limit 1', [id]);
      return rows.length ? (typeof rows[0].doc === 'string' ? JSON.parse(rows[0].doc) : rows[0].doc) : null;
    },
    async appendEvent(e) {
      await db.query('insert into events (room_id, seq, at, type, doc, hash) values ($1, $2, $3, $4, $5, $6)', [e.room, e.seq, e.at, e.type, JSON.stringify(e), e.hash]);
    },
    async getDoc(roomId, kind) {
      const { rows } = await db.query('select doc from room_docs where room_id = $1 and kind = $2', [roomId, kind]);
      return rows.length ? (typeof rows[0].doc === 'string' ? JSON.parse(rows[0].doc) : rows[0].doc) : null;
    },
    async putDoc(roomId, kind, doc) {
      await db.query('insert into room_docs (room_id, kind, doc, updated_at) values ($1, $2, $3, $4) on conflict (room_id, kind) do update set doc = excluded.doc, updated_at = excluded.updated_at', [roomId, kind, JSON.stringify(doc), Date.now()]);
    },
    async events(id, after = 0, limit = 500) {
      const { rows } = await db.query('select doc from events where room_id = $1 and seq > $2 order by seq limit $3', [id, after, Math.min(limit, 1000)]);
      return rows.map(r => (typeof r.doc === 'string' ? JSON.parse(r.doc) : r.doc));
    }
  };
}
