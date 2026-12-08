import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import helmet from 'helmet';
import type pg from 'pg';
import { z } from 'zod';
import type { AppState } from './shutdown.ts';

const NewBook = z.object({ title: z.string().trim().min(1).max(200), author: z.string().trim().min(1).max(100) });

/** CORS лише для доменів зі списку (день 52). Preflight OPTIONS → 204. */
const cors = (allowed: string[]): RequestHandler => (req, res, next) => {
  const origin = req.get('origin');
  if (origin && allowed.includes(origin)) {
    res.set({ 'access-control-allow-origin': origin, vary: 'Origin' });
    if (req.method === 'OPTIONS') {
      res.set({ 'access-control-allow-methods': 'GET,POST', 'access-control-allow-headers': 'content-type,authorization', 'access-control-max-age': '600' });
      return void res.sendStatus(204);
    }
  }
  if (req.method === 'OPTIONS') return void res.sendStatus(204);
  next();
};

export function createApp({ pool, state, corsOrigins = [] }: { pool: pg.Pool; state: AppState; corsOrigins?: string[] }) {
  const app = express();
  app.set('trust proxy', 1);                       // за балансувальником платформи (день 84)
  app.use(helmet());                               // безпечні заголовки, без x-powered-by (день 53)
  app.use(cors(corsOrigins));
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', (_req, res) => { res.json({ ok: true }); });
  app.get('/ready', async (_req, res) => {
    if (!state.ready) return void res.status(503).json({ ready: false, reason: 'shutting down' });
    try { await pool.query('SELECT 1'); res.json({ ready: true }); }
    catch { res.status(503).json({ ready: false, reason: 'database unavailable' }); }
  });

  app.get('/books', async (_req, res) => {
    const { rows } = await pool.query('SELECT id, title, author, isbn FROM books ORDER BY id DESC LIMIT 50');
    res.json({ data: rows });
  });
  app.get('/books/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return void res.status(400).json({ error: { code: 'VALIDATION_ERROR' } });
    const { rows } = await pool.query('SELECT id, title, author, isbn FROM books WHERE id = $1', [id]);
    if (!rows[0]) return void res.status(404).json({ error: { code: 'BOOK_NOT_FOUND' } });
    res.json({ data: rows[0] });
  });
  app.post('/books', async (req, res) => {
    const parsed = NewBook.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: { code: 'VALIDATION_ERROR' } });
    const { rows } = await pool.query('INSERT INTO books (title, author) VALUES ($1, $2) RETURNING id, title, author, isbn', [parsed.data.title, parsed.data.author]);
    res.status(201).json({ data: rows[0] });
  });

  app.use((_req, res) => { res.status(404).json({ error: { code: 'NOT_FOUND' } }); });
  const onError: ErrorRequestHandler = (_err, _req, res, _next) => { res.status(500).json({ error: { code: 'INTERNAL_ERROR' } }); };
  app.use(onError);
  return app;
}
