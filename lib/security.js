import { neon } from '@neondatabase/serverless';
import { createHmac, randomBytes, timingSafeEqual, scrypt as scryptCallback } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const COOKIE = 'siravis_session';
const SESSION_SECONDS = 60 * 60 * 24 * 7;

export function db() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  return neon(process.env.DATABASE_URL);
}

export function cleanStr(value, max = 3000) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function json(res, status, payload) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.status(status).json(payload);
}

export function checkOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser clients are still protected by authentication and rate limits.
  try {
    const parsed = new URL(origin);
    const host = req.headers.host;
    return parsed.host === host;
  } catch { return false; }
}

function secret() {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    throw new Error('SESSION_SECRET must be set to a random value of at least 32 characters');
  }
  return process.env.SESSION_SECRET;
}

function sign(value) {
  return createHmac('sha256', secret()).update(value).digest('base64url');
}

export function setSessionCookie(res, user) {
  const payload = Buffer.from(JSON.stringify({ sub: user.id, email: user.email, name: user.name, role: user.role, exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS })).toString('base64url');
  const token = `${payload}.${sign(payload)}`;
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}`);
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
}

export function getSession(req) {
  const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map(v => v.trim()).filter(Boolean).map(v => {
    const i = v.indexOf('='); return [v.slice(0, i), v.slice(i + 1)];
  }));
  const token = cookies[COOKIE];
  if (!token || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  try {
    const expected = Buffer.from(sign(payload));
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch { return null; }
}

export function requireUser(req, res) {
  const user = getSession(req);
  if (!user) { json(res, 401, { ok: false, error: 'Please sign in to continue.' }); return null; }
  return user;
}

export function requireAdmin(req, res) {
  const user = requireUser(req, res);
  if (!user) return null;
  if (user.role !== 'admin') { json(res, 403, { ok: false, error: 'Admin permission required.' }); return null; }
  return user;
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scrypt(password, salt, 64);
  return `${salt}:${Buffer.from(derived).toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const derived = Buffer.from(await scrypt(password, salt, 64));
  const expected = Buffer.from(hash, 'hex');
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

export async function rateLimit(sql, key, limit = 12, windowSeconds = 60) {
  const rows = await sql`
    INSERT INTO api_rate_limits (rate_key, window_started, hits)
    VALUES (${key}, NOW(), 1)
    ON CONFLICT (rate_key) DO UPDATE SET
      hits = CASE WHEN api_rate_limits.window_started < NOW() - (${windowSeconds} * INTERVAL '1 second') THEN 1 ELSE api_rate_limits.hits + 1 END,
      window_started = CASE WHEN api_rate_limits.window_started < NOW() - (${windowSeconds} * INTERVAL '1 second') THEN NOW() ELSE api_rate_limits.window_started END
    RETURNING hits
  `;
  return Number(rows[0]?.hits || 0) <= limit;
}

export function clientKey(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  return ip.slice(0, 100);
}
