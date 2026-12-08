import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSmoke } from '../scripts/smoke.ts';
import { ALLOWED_ORIGIN, startStack } from './stack.ts';

let stack: Awaited<ReturnType<typeof startStack>>;
beforeAll(async () => { stack = await startStack(); });
afterAll(() => stack.stop());

describe('Фінал: увесь smoke test проти «продакшену на localhost»', () => {
  it('усі 7 перевірок зелені', async () => {
    const results = await runSmoke(stack.base, { origin: ALLOWED_ORIGIN, httpBase: stack.httpBase });
    const failed = results.filter((r) => !r.ok).map((r) => `${r.name}: ${r.detail}`);
    expect(results).toHaveLength(7);
    expect(failed).toEqual([]);
  });
});
