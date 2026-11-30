import { Request, Response } from 'express';
import { query } from '../config/database';

export async function initLoginJournal() {
  // No account foreign key: deleting the account does not erase the event.
  await query(`CREATE TABLE IF NOT EXISTS public.login_events (
    id BIGSERIAL PRIMARY KEY, user_id INTEGER NOT NULL,
    method TEXT NOT NULL CHECK (method IN ('register','password','google')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
  )`);
}

// The issuer has already signed a session. A temporary journal failure must not
// invalidate a customer's successful login. Only retained rows are reportable.
export async function recordSession(userId: number, method: 'register' | 'password' | 'google') {
  try {
    await query('INSERT INTO public.login_events(user_id,method) VALUES($1,$2)', [userId, method]);
  } catch {
    console.warn('[login-journal] write_failed');
  }
}

export async function listSessions(req: Request, res: Response) {
  const before = req.query.before;
  if (before !== undefined && (typeof before !== 'string' || !/^[1-9]\d{0,18}$/.test(before) ||
      before.length === 19 && before > '9223372036854775807')) return res.status(400).json({ error: 'Geçersiz sayfa.' });
  try {
    const result = await query(`SELECT id::text AS id, method, created_at FROM public.login_events
      WHERE ($1::bigint IS NULL OR id < $1::bigint) ORDER BY login_events.id DESC LIMIT 51`, [before ?? null]);
    const events = result.rows.slice(0, 50);
    res.set('Cache-Control', 'no-store').json({ events: events.map(({ method, created_at }) => ({ method, created_at })),
      next: result.rows.length > 50 ? events[49].id : null });
  } catch {
    res.status(503).json({ error: 'Oturum günlüğü okunamadı.' });
  }
}
