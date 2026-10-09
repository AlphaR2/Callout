// The database: Postgres (Neon) when DATABASE_URL is set, else an embedded PGlite (local runs and tests).
// Migrations (drizzle/) run at start-up; the server runs as one instance (a venue's state is written with a version
// check all the same, so a second one never loses an update).
import { mkdirSync } from 'node:fs';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { pkgPath } from '../lib/paths';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export interface Database {
  db: Db;
  kind: 'postgres' | 'pglite';
  /** Take the "one server" lock: false when another server already holds it (two servers would each run a room's
   *  engine and write the same journal). Postgres only; a local database has one process anyway. */
  claim(): Promise<boolean>;
  close(): Promise<void>;
}
/** any 63-bit number: this server's advisory lock */
const ONE_SERVER = 7_351_204_001;
const MIGRATIONS = pkgPath('drizzle');

export async function connectPostgres(url: string): Promise<Database> {
  const { default: postgres } = await import('postgres');
  const { drizzle } = await import('drizzle-orm/postgres-js');
  const { migrate } = await import('drizzle-orm/postgres-js/migrator');
  const sql = postgres(url, { max: 10, onnotice: () => {} });
  const db = drizzle(sql, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  let held: { release(): void } | null = null;
  return {
    db: db as unknown as Db,
    kind: 'postgres',
    async claim() {
      /* a session lock lives on one connection: keep one aside for as long as the server runs */
      const conn = await sql.reserve();
      const rows = await conn`select pg_try_advisory_lock(${ONE_SERVER}) as ok`;
      if (!rows[0]?.ok) {
        conn.release();
        return false;
      }
      held = conn;
      return true;
    },
    close: async () => {
      held?.release();
      await sql.end();
    },
  };
}

/** dir: a folder for a database that survives a restart; omitted, the database lives in memory (tests). */
export async function connectPglite(dir?: string): Promise<Database> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  if (dir) mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return { db: db as unknown as Db, kind: 'pglite', claim: async () => true, close: () => client.close() };
}
