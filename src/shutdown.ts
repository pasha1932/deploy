import type { Server } from 'node:http';
import type { Logger } from 'pino';

export type Closer = { name: string; close: () => Promise<unknown> };
export type AppState = { ready: boolean };

type Options = {
  server: Server;
  state: AppState;            // /ready читає state.ready
  closers: Closer[];          // що закрити ПІСЛЯ сервера: пул БД, Redis, черги… (у цьому порядку)
  timeoutMs: number;          // скільки максимум чекати
  log: Logger;
  exit?: (code: number) => void;
};

export function createShutdown({ server, state, closers, timeoutMs, log, exit = process.exit }: Options) {
  let started = false;
  return async function shutdown(signal: string) {
    if (started) return;      // другий SIGTERM / SIGINT — ігноруємо, вже завершуємось
    started = true;
    log.info({ signal }, 'shutdown started');

    // ─── Задача 3 ─── Graceful shutdown: не готові → дочекатися запитів → закрити ресурси → вийти
    state.ready = false;
    const timer = setTimeout(() => { log.error({ timeoutMs }, 'shutdown timeout, forcing exit'); exit(1); }, timeoutMs);
    const sweep = setInterval(() => server.closeIdleConnections(), 100);   // keep-alive з’єднання, що звільнились
    await new Promise((resolve) => server.close(resolve));
    clearInterval(sweep);
    for (const c of closers) { await c.close(); log.info({ resource: c.name }, 'closed'); }
    clearTimeout(timer);
    log.info('shutdown complete');
    exit(0);
  };
}
