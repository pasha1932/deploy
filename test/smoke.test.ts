import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { certInfo, checkCors, checkRoundTrip, checkTls } from '../scripts/smoke.ts';
import { ALLOWED_ORIGIN, startStack } from './stack.ts';

let stack: Awaited<ReturnType<typeof startStack>>;
beforeAll(async () => { stack = await startStack(); });
afterAll(() => stack.stop());

describe('Задача 2: сертифікат', () => {
  it('certInfo: ім’я, видавець і дні до закінчення', async () => {
    const c = await certInfo(stack.base);
    expect(c.subject).toBe('localhost');
    expect(c.issuer).toMatch(/Day84 Learning CA/);
    expect(c.daysLeft).toBeGreaterThan(3000);           // навчальний сертифікат — на 10 років
    expect(Number.isInteger(c.daysLeft)).toBe(true);
  });
  it('checkTls: ok, якщо лишилось ≥ 14 днів', async () => {
    expect(await checkTls(stack.base)).toMatchObject({ ok: true });
  });
  it('ім’я не збігається з сертифікатом → помилка, а не «ок»', async () => {
    const r = await checkTls(stack.base.replace('localhost', '127.0.0.1'));
    expect(r).toMatchObject({ ok: false, detail: 'ERR_TLS_CERT_ALTNAME_INVALID' });
  });
});

describe('Задача 3: POST → GET через базу', () => {
  it('книга створюється і читається назад', async () => {
    const r = await checkRoundTrip(stack.base);
    expect(r.ok, r.detail).toBe(true);
    expect(r.detail).toMatch(/POST 201, GET 200, id \d+/);
  });
  it('якщо API «бреше» (не зберігає) — перевірка це ловить', async () => {
    const fake = await import('node:http').then(({ createServer }) => createServer((req, res) => {
      res.setHeader('content-type', 'application/json');
      if (req.method === 'POST') return res.writeHead(201).end('{"data":{"id":1,"title":"x"}}');
      res.end('{"data":{"id":1,"title":"інша книга"}}');
    }));
    await new Promise<void>((r) => fake.listen(0, '127.0.0.1', r));
    const r = await checkRoundTrip(`http://127.0.0.1:${(fake.address() as { port: number }).port}`);
    fake.close();
    expect(r.ok).toBe(false);
  });
});

describe('Задача 4: CORS', () => {
  it('дозволений origin отримує дозвіл, чужий — ні', async () => {
    const r = await checkCors(stack.base, ALLOWED_ORIGIN);
    expect(r.ok, r.detail).toBe(true);
  });
  it('якщо origin не в списку сервера — перевірка падає', async () => {
    expect((await checkCors(stack.base, 'https://not-configured.example')).ok).toBe(false);
  });
});
