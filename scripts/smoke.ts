// Smoke test задеплоєного API: «чи справді воно працює за публічним URL?»
// Запуск: npm run smoke -- https://твій-сервіс.onrender.com [--origin https://дозволений-фронтенд]
import net from "node:net";
import tls from "node:tls";

export type Check = { name: string; ok: boolean; detail: string };
const ms = (t0: number) => Math.round(performance.now() - t0);

// ─── Готове ───
/** HTTP має перенаправляти на HTTPS (платформа робить це сама). */
export async function checkHttpRedirect(
  base: string,
  httpBase = base.replace(/^https:/, "http:"),
): Promise<Check> {
  const res = await fetch(`${httpBase}/health`, { redirect: "manual" }).catch(
    (e: Error) => e,
  );
  if (res instanceof Error)
    return { name: "HTTP → HTTPS", ok: false, detail: res.message };
  const location = res.headers.get("location") ?? "";
  return {
    name: "HTTP → HTTPS",
    ok:
      [301, 302, 307, 308].includes(res.status) &&
      location.startsWith("https://"),
    detail: `${res.status} → ${location || "—"}`,
  };
}

/** Liveness і час відповіді. Безкоштовні інстанси «засинають» — перший запит може тривати до хвилини. */
export async function checkHealth(base: string): Promise<Check> {
  const t0 = performance.now();
  const res = await fetch(`${base}/health`);
  const took = ms(t0);
  return {
    name: "GET /health",
    ok: res.status === 200,
    detail: `${res.status}, ${took} мс${took > 10_000 ? " (схоже на cold start)" : ""}`,
  };
}

/** Readiness: застосунок бачить базу. */
export async function checkReady(base: string): Promise<Check> {
  const res = await fetch(`${base}/ready`);
  return {
    name: "GET /ready (база)",
    ok: res.status === 200,
    detail: `${res.status} ${JSON.stringify(await res.json().catch(() => null))}`,
  };
}

/** Заголовки безпеки (дні 52–53). */
export async function checkHeaders(base: string): Promise<Check> {
  const h = (await fetch(`${base}/health`)).headers;
  const problems = [
    h.get("x-content-type-options") !== "nosniff" && "немає nosniff",
    !h.get("strict-transport-security") && "немає HSTS",
    h.get("x-powered-by") && `x-powered-by: ${h.get("x-powered-by")}`,
  ].filter(Boolean);
  return {
    name: "Заголовки безпеки",
    ok: problems.length === 0,
    detail: problems.join(", ") || "nosniff, HSTS, без x-powered-by",
  };
}

// ─── Задача 2 ─── Сертифікат: для якого імені, хто видав, скільки днів лишилось
export function certInfo(
  base: string,
): Promise<{ daysLeft: number; subject: string; issuer: string }> {
  const u = new URL(base);
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      {
        host: u.hostname,
        port: Number(u.port || 443),
        servername: net.isIP(u.hostname) ? undefined : u.hostname,
      },
      () => {
        const cert = socket.getPeerCertificate();
        const daysLeft = Math.floor(
          (new Date(cert.valid_to).getTime() - Date.now()) / 86_400_000,
        );
        socket.end();
        resolve({
          daysLeft,
          subject: String(cert.subject.CN),
          issuer: String(cert.issuer.CN ?? cert.issuer.O),
        });
        socket.end();
        reject(new Error("certInfo ще не написано"));
      },
    );
    socket.on("error", reject);
  });
}

export async function checkTls(base: string): Promise<Check> {
  try {
    const c = await certInfo(base);
    return {
      name: "TLS-сертифікат",
      ok: c.daysLeft >= 14,
      detail: `${c.subject}, видав ${c.issuer}, лишилось ${c.daysLeft} дн.`,
    };
  } catch (e) {
    return {
      name: "TLS-сертифікат",
      ok: false,
      detail: (e as NodeJS.ErrnoException).code ?? (e as Error).message,
    };
  }
}

// ─── Задача 3 ─── Повний цикл через базу: створити книгу і прочитати її назад
export async function checkRoundTrip(base: string): Promise<Check> {
  const title = `smoke-${Date.now()}`; // унікальна назва — щоб точно читати СВОЮ книгу
  const created = await fetch(`${base}/books`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({ title, author: 'Smoke Test' })})
  const id = (await created.json().catch(() => null))?.data?.id;
  const fetched = id ? await fetch(`${base}/books/${id}`) : null;
  const book = (await fetched?.json().catch(() => null))?.data;
return { name: 'POST → GET /books', ok: created.status === 201 && book?.title === title, detail: `POST ${created.status}, GET ${fetched?.status ?? '—'}, id ${id ?? '—'}` };
}

// ─── Задача 4 ─── CORS: дозволений фронтенд отримує дозвіл, чужий — ні
export async function checkCors(
  base: string,
  allowedOrigin: string,
): Promise<Check> {
  const preflight = (origin: string) => fetch(`${base}/books`, {method: 'OPTIONS', headers: {origin, 'access-control-request-method': 'POST'}})
  const good = (await preflight(allowedOrigin)).headers.get('access-control-allow-origin');
const evil = (await preflight('https://evil.example')).headers.get('access-control-allow-origin');
return { name: 'CORS', ok: good === allowedOrigin && evil === null, detail: `${allowedOrigin} → ${good ?? 'заборонено'}; evil.example → ${evil ?? 'заборонено'}` };
}

/** Усі перевірки по черзі. Помилка однієї не зупиняє інші. */
export async function runSmoke(
  base: string,
  opts: { origin?: string; httpBase?: string } = {},
): Promise<Check[]> {
  const checks: (() => Promise<Check>)[] = [
    () => checkHealth(base), // першою: «будить» сервіс після сну
    () => checkHttpRedirect(base, opts.httpBase),
    () => checkTls(base),
    () => checkReady(base),
    () => checkHeaders(base),
    () => checkRoundTrip(base),
  ];
  if (opts.origin) checks.push(() => checkCors(base, opts.origin!));
  const results: Check[] = [];
  for (const run of checks) {
    results.push(
      await run().catch((e: Error) => ({
        name: run.toString().match(/check\w+/)?.[0] ?? "?",
        ok: false,
        detail: e.cause
          ? String((e.cause as Error).message ?? e.cause)
          : e.message,
      })),
    );
  }
  return results;
}
