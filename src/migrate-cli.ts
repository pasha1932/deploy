// Окремий крок деплою (release phase): npm run migrate. Код виходу 0 — успіх, 1 — помилка.
import pg from 'pg';
import { pino } from 'pino';
import { loadConfig } from './config.ts';
import { migrate } from './migrate.ts';
import { resolveFileSecrets } from './secrets.ts';

const config = loadConfig(resolveFileSecrets(process.env, ['JWT_SECRET', 'DATABASE_URL']));
const log = pino({ level: config.LOG_LEVEL, base: { service: 'books-migrate' } });
const pool = new pg.Pool({ connectionString: config.DATABASE_URL, max: 1 });
try {
  const applied = await migrate(pool, log);
  log.info({ applied: applied.length }, applied.length ? 'migrations done' : 'nothing to migrate');
} catch {
  process.exitCode = 1;
} finally {
  await pool.end();
}
