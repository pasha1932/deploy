import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';
import type { Logger } from 'pino';

export const MIGRATIONS_DIR = join(import.meta.dirname, '..', 'migrations');
const LOCK_ID = 870_087;   // будь-яке число, однакове для всіх копій сервісу

/** Застосувати нові міграції з папки. Кожна — у своїй транзакції; застосовані записуються в schema_migrations. */
async function applyPending(client: pg.PoolClient, dir: string, log: Logger) {
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await client.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const applied: string[] = [];
  for (const file of files) {
    if (done.has(file)) continue;
    await client.query('BEGIN');
    try {
      await client.query(readFileSync(join(dir, file), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      applied.push(file);
      log.info({ migration: file }, 'migration applied');
    } catch (err) {
      await client.query('ROLLBACK');
      log.error({ migration: file, err }, 'migration failed, rolled back');
      throw err;
    }
  }
  return applied;
}

export async function migrate(pool: pg.Pool, log: Logger, dir = MIGRATIONS_DIR): Promise<string[]> {
  const client = await pool.connect();
  try {
    // ─── Задача 4 ─── Лише одна копія сервісу мігрує одночасно: advisory lock у PostgreSQL
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    try {
      return await applyPending(client, dir, log);
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]);
    }
  } finally {
    client.release();
  }
}
