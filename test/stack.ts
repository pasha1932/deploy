// «Продакшен на localhost»: застосунок за HTTPS (навчальний сертифікат для localhost) + HTTP, що редиректить на HTTPS.
// Так smoke test перевіряється без справжнього деплою.
import { readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import pg from 'pg';
import { pino } from 'pino';
import { createApp } from '../src/app.ts';
import { migrate } from '../src/migrate.ts';

export const ALLOWED_ORIGIN = 'https://app.example.ua';

export async function startStack() {
  const url = process.env.TEST_DATABASE_URL ?? '';
  if (!/_test$/.test(new URL(url).pathname)) throw new Error('TEST_DATABASE_URL має вказувати на базу *_test');
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  await migrate(pool, pino({ level: 'silent' }));
  const app = createApp({ pool, state: { ready: true }, corsOrigins: [ALLOWED_ORIGIN] });
  const tlsOpts = { key: readFileSync('test/certs/localhost.key'), cert: readFileSync('test/certs/localhost.crt') };
  const secure = https.createServer(tlsOpts, app);
  await new Promise<void>((r) => secure.listen(0, '127.0.0.1', r));
  const port = (secure.address() as AddressInfo).port;
  const plain = http.createServer((req, res) => res.writeHead(308, { location: `https://localhost:${port}${req.url}` }).end());
  await new Promise<void>((r) => plain.listen(0, '127.0.0.1', r));
  return {
    base: `https://localhost:${port}`,
    httpBase: `http://localhost:${(plain.address() as AddressInfo).port}`,
    async stop() { secure.closeAllConnections(); plain.closeAllConnections(); secure.close(); plain.close(); await pool.end(); },
  };
}
