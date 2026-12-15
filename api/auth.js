import { db, cleanStr, json, checkOrigin, setSessionCookie, clearSessionCookie, hashPassword, verifyPassword, rateLimit, clientKey } from '../lib/security.js';

function actionIsLogin(action) { return action === 'login'; }

export default async function handler(req, res) {
  try {
    const sql = db();
    if (req.method === 'GET') {
      const { getSession } = await import('../lib/security.js');
      const user = getSession(req);
      return json(res, 200, { ok: true, user: user ? { id: user.sub, email: user.email, name: user.name, role: user.role } : null });
    }
    if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' });
    if (req.method === 'DELETE') { clearSessionCookie(res); return json(res, 200, { ok: true }); }
    if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed.' });
    if (!await rateLimit(sql, `auth:${clientKey(req)}`, 8, 300)) return json(res, 429, { ok: false, error: 'Too many attempts. Try again in a few minutes.' });

    const action = cleanStr(req.body?.action, 20);
    const email = cleanStr(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length > 128 || (actionIsLogin(req.body?.action) && !password.length)) return json(res, 400, { ok: false, error: 'Password must be between 1 and 128 characters.' });
    if (!/^\S+@\S+\.\S+$/.test(email)) return json(res, 400, { ok: false, error: 'Enter a valid email address.' });

    if (action === 'register') {
      const name = cleanStr(req.body?.name, 80);
      const role = req.body?.role === 'teacher' ? 'teacher' : 'student';
      if (name.length < 2 || password.length < 10 || password.length > 128) return json(res, 400, { ok: false, error: 'Use a name and a password of 10–128 characters.' });
      const existing = await sql`SELECT id FROM users WHERE email = ${email} LIMIT 1`;
      if (existing.length) return json(res, 409, { ok: false, error: 'An account with this email already exists.' });
      const passwordHash = await hashPassword(password);
      const adminEmail = String(process.env.ADMIN_EMAIL || '').toLowerCase();
      const finalRole = adminEmail && email === adminEmail ? 'admin' : role;
      const rows = await sql`INSERT INTO users (name, email, password_hash, role) VALUES (${name}, ${email}, ${passwordHash}, ${finalRole}) RETURNING id, name, email, role`;
      setSessionCookie(res, rows[0]);
      return json(res, 201, { ok: true, user: rows[0] });
    }

    if (action === 'login') {
      const rows = await sql`SELECT id, name, email, role, password_hash FROM users WHERE email = ${email} LIMIT 1`;
      if (!rows.length || !await verifyPassword(password, rows[0].password_hash)) return json(res, 401, { ok: false, error: 'Email or password is incorrect.' });
      const user = rows[0];
      setSessionCookie(res, user);
      return json(res, 200, { ok: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
    }
    return json(res, 400, { ok: false, error: 'Unknown authentication action.' });
  } catch (error) {
    console.error('Auth API error:', error);
    return json(res, 500, { ok: false, error: error.message?.includes('SESSION_SECRET') ? error.message : 'Authentication service error.' });
  }
}
