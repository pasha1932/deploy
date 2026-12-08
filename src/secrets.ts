import { readFileSync } from 'node:fs';

type Env = Record<string, string | undefined>;
type ReadFile = (path: string, encoding: 'utf8') => string;

// Docker/Kubernetes secrets монтуються ФАЙЛАМИ (напр. /run/secrets/jwt_secret).
// Угода: якщо задано JWT_SECRET_FILE — значення JWT_SECRET читається з цього файлу.
// ─── Задача 2 ─── Підставити секрети з файлів *_FILE
export function resolveFileSecrets(env: Env, keys: string[], readFile: ReadFile = readFileSync): Env {
  const out: Env = { ...env };
  for (const key of keys) {
    const file = env[`${key}_FILE`];
    if (!file) continue;
    if (env[key]) throw new Error(`${key} і ${key}_FILE задані одночасно — залиш щось одне`);
    out[key] = readFile(file, 'utf8').trim();
    delete out[`${key}_FILE`];
  }
  return out;
}
