import { runSmoke } from './smoke.ts';

const args = process.argv.slice(2);
const base = args.find((a) => /^https?:\/\//.test(a))?.replace(/\/$/, '');
const origin = args[args.indexOf('--origin') + 1];
const httpBase = args.includes('--http') ? args[args.indexOf('--http') + 1] : undefined;
if (!base) { console.log('Використання: npm run smoke -- https://твій-сервіс.onrender.com [--origin https://фронтенд]'); process.exit(2); }

console.log(`Smoke test: ${base}\n`);
const results = await runSmoke(base, { origin: args.includes('--origin') ? origin : undefined, httpBase });
for (const r of results) console.log(`${r.ok ? '✔' : '✘'} ${r.name.padEnd(22)} ${r.detail}`);
const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `\n${failed} перевірок не пройшло` : '\nУсе працює');
process.exitCode = failed ? 1 : 0;              // для CI: деплой без зеленого smoke — не завершений
