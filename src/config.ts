import { z } from 'zod';

// Одна схема — одне місце, де видно ВСІ налаштування сервісу.
const Base = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'має бути postgresql://…' }),
  JWT_SECRET: z.string().min(32, 'щонайменше 32 символи'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),
  CORS_ORIGINS: z.string().default('').transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean)),
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
});

// Розробка: зручні значення за замовчуванням, щоб `npm run dev` працював одразу.
const DevEnv = Base.extend({
  DATABASE_URL: Base.shape.DATABASE_URL.default('postgresql://app:app@localhost:5432/day87'),
  JWT_SECRET: Base.shape.JWT_SECRET.default('dev-only-secret-dev-only-secret-0000'),
});
// Продакшен: жодних значень за замовчуванням для секретів і адрес — краще не стартувати, ніж стартувати не з тим.
const ProdEnv = Base;

export type Config = z.output<typeof Base> & { LOG_LEVEL: NonNullable<z.output<typeof Base>['LOG_LEVEL']> };

export class ConfigError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(`Невалідна конфігурація:\n  - ${problems.join('\n  - ')}`);
    this.problems = problems;
  }
}

// ─── Задача 1 ─── Перевірити оточення на старті (fail fast) і доповнити значеннями за замовчуванням
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const schema = env.NODE_ENV === 'production' ? ProdEnv : DevEnv;
  const result = schema.safeParse(env);
  if (!result.success) throw new ConfigError(result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
  const config = result.data;
  if (config.NODE_ENV === 'production' && config.CORS_ORIGINS.includes('*')) throw new ConfigError(['CORS_ORIGINS: у production не можна *']);
  return { ...config, LOG_LEVEL: config.LOG_LEVEL ?? (config.NODE_ENV === 'production' ? 'info' : 'debug') };
}

/** Безпечний опис конфігурації для логу на старті: секрети замасковано. Готове. */
export function describeConfig(c: Config) {
  return {
    NODE_ENV: c.NODE_ENV, PORT: c.PORT, LOG_LEVEL: c.LOG_LEVEL, CORS_ORIGINS: c.CORS_ORIGINS, SHUTDOWN_TIMEOUT_MS: c.SHUTDOWN_TIMEOUT_MS,
    DATABASE_URL: c.DATABASE_URL.replace(/\/\/([^:/@]+):[^@]*@/, '//$1:***@'),
    JWT_SECRET: `*** (${c.JWT_SECRET.length} символів)`,
  };
}
