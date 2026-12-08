import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const bp = parse(readFileSync('render.yaml', 'utf8'));
const api = bp.services?.find((s: any) => s.type === 'web');
const db = bp.databases?.[0];
const env = (key: string) => api?.envVars?.find((e: any) => e.key === key);

describe('Задача 1: render.yaml', () => {
  it('веб-сервіс Node: free, Франкфурт (найближчий до України регіон)', () => {
    expect(api).toMatchObject({ name: 'books-api', runtime: 'node', plan: 'free', region: 'frankfurt' });
  });

  it('збірка npm ci, старт з міграціями, health check', () => {
    expect(api.buildCommand).toBe('npm ci');
    expect(api.startCommand).toBe('npm run start:render');
    expect(JSON.parse(readFileSync('package.json', 'utf8')).scripts['start:render']).toMatch(/migrate.*&&\s*exec node .*server/);
    expect(api.healthCheckPath).toBe('/health');
    expect(api.preDeployCommand, 'на free-плані preDeployCommand не працює').toBeUndefined();
  });

  it('база: free, той самий регіон (інакше кожен запит летить між дата-центрами)', () => {
    expect(db).toMatchObject({ name: 'books-db', plan: 'free', region: api.region });
  });

  it('DATABASE_URL — посилання на базу, а не скопійований рядок з паролем', () => {
    expect(env('DATABASE_URL')).toEqual({ key: 'DATABASE_URL', fromDatabase: { name: 'books-db', property: 'connectionString' } });
    expect(readFileSync('render.yaml', 'utf8')).not.toMatch(/postgres(ql)?:\/\//);
  });

  it('NODE_ENV=production; JWT_SECRET генерує Render; CORS_ORIGINS вводиш сам у Dashboard', () => {
    expect(env('NODE_ENV')).toEqual({ key: 'NODE_ENV', value: 'production' });
    expect(env('JWT_SECRET')).toEqual({ key: 'JWT_SECRET', generateValue: true });
    expect(env('CORS_ORIGINS')).toEqual({ key: 'CORS_ORIGINS', sync: false });
  });

  it('жодних секретів прямо у файлі', () => {
    for (const e of api.envVars) if ('value' in e) expect(e.key).not.toMatch(/SECRET|PASSWORD|TOKEN|KEY/);
  });
});
