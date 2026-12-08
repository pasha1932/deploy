// День 88. Запуск: npm run check   (потрібен PostgreSQL і .env.test — див. .env.test.example)
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const VITEST = join(ROOT, 'node_modules', '.bin', 'vitest');
let ok = 0, total = 0;
if (!existsSync(join(ROOT, '.env.test'))) console.log('Увага: немає .env.test — задачі 3–4 і фінал не зможуть підняти локальний «продакшен».\n');

const section = (file: string, n: number) => {
  const s = readFileSync(join(ROOT, file), 'utf8');
  const a = s.indexOf(`─── Задача ${n} ───`);
  if (a < 0) return '';
  const b = s.indexOf('─── Задача', a + 12);
  return s.slice(a, b < 0 ? undefined : b);
};
const hasTodo = (file: string, n: number) => /(\/\/|#) TODO/.test(section(file, n));
const brief = (out: string) => out.split('\n').filter((l) => /×|AssertionError|Expected|Received|^\s+[-+] |Error:/.test(l)).slice(0, 10).map((l) => l.trim()).join('\n    ');

function part(n: number | 'final', name: string, file: string | null, testFile: string, filter?: string, needs: [string, number][] = []) {
  total++;
  if (file && typeof n === 'number' && hasTodo(file, n)) return console.log(`… ${n}. ${name}: пропущено (у ${file} ще є TODO)`);
  const blocked = needs.filter(([f, k]) => hasTodo(f, k)).map(([, k]) => k);
  if (blocked.length) return console.log(`… ${name}: пропущено (спершу задачі ${blocked.join(', ')})`);
  const r = spawnSync(VITEST, ['run', testFile, ...(filter ? ['-t', filter] : [])], { cwd: ROOT, encoding: 'utf8', timeout: 120_000, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } });
  const label = typeof n === 'number' ? `${n}. ${name}` : name;
  if (r.status === 0) { ok++; return console.log(`✔ ${label}`); }
  console.log(`✘ ${label}\n    ${brief(r.stdout + r.stderr)}`);
}

part(1, 'render.yaml: сервіс + база як код', 'render.yaml', 'test/render-yaml.test.ts');
part(2, 'Smoke: TLS-сертифікат', 'scripts/smoke.ts', 'test/smoke.test.ts', 'Задача 2');
part(3, 'Smoke: POST → GET через базу', 'scripts/smoke.ts', 'test/smoke.test.ts', 'Задача 3');
part(4, 'Smoke: CORS', 'scripts/smoke.ts', 'test/smoke.test.ts', 'Задача 4');
part('final', '5. Увесь smoke test проти «продакшену на localhost»', null, 'test/full-smoke.test.ts', undefined, [['scripts/smoke.ts', 2], ['scripts/smoke.ts', 3], ['scripts/smoke.ts', 4]]);
console.log(`\n${ok}/${total} passed`);
