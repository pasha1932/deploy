import { resolve } from 'node:path';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// .env.test — ТЕСТОВА база. NODE_EXTRA_CA_CERTS — щоб fetch/tls довіряли навчальному CA локального HTTPS
// (на справжній платформі сертифікат від Let's Encrypt і нічого додавати не треба).
const env = { ...loadEnv('test', process.cwd(), ''), NODE_EXTRA_CA_CERTS: resolve('test/certs/ca.crt') };
Object.assign(process.env, env);

export default defineConfig({
  test: { include: ['test/**/*.test.ts'], environment: 'node', env, pool: 'forks', fileParallelism: false, testTimeout: 15_000 },
});
