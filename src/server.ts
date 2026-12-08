// Точка входу. Порядок: секрети → конфіг (fail fast) → логер → БД → HTTP → обробка сигналів.
import pg from 'pg';
import { pino } from 'pino';
import { createApp } from './app.ts';
import { ConfigError, describeConfig, loadConfig } from './config.ts';
import { resolveFileSecrets } from './secrets.ts';
import { createShutdown } from './shutdown.ts';

let config;
try {
  config = loadConfig(resolveFileSecrets(process.env, ['JWT_SECRET', 'DATABASE_URL']));
} catch (err) {
  console.error(err instanceof ConfigError ? err.message : err);
  process.exit(1);                                   // не стартуємо з поганою конфігурацією
}

const log = pino({ level: config.LOG_LEVEL, base: { service: 'books-api', env: config.NODE_ENV } }, pino.destination({ sync: true }));
log.info({ config: describeConfig(config) }, 'config loaded');

const pool = new pg.Pool({ connectionString: config.DATABASE_URL, max: 10 });
const state = { ready: false };
const server = createApp({ pool, state, corsOrigins: config.CORS_ORIGINS }).listen(config.PORT, () => {
  state.ready = true;
  log.info({ port: config.PORT, pid: process.pid }, 'server started');
});

const shutdown = createShutdown({
  server, state, log, timeoutMs: config.SHUTDOWN_TIMEOUT_MS,
  closers: [{ name: 'postgres pool', close: () => pool.end() }],
});
process.on('SIGTERM', () => shutdown('SIGTERM'));    // docker stop, Kubernetes, PaaS при деплої
process.on('SIGINT', () => shutdown('SIGINT'));      // Ctrl+C
process.on('unhandledRejection', (err) => { log.fatal({ err }, 'unhandled rejection'); shutdown('unhandledRejection'); });
