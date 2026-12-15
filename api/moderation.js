import { db, json, checkOrigin, requireAdmin, cleanStr } from '../lib/security.js';

export default async function handler(req, res) {
  try {
    const sql = db();
    const admin = requireAdmin(req, res); if (!admin) return;
    if (req.method === 'GET') {
      const [questions, answers] = await Promise.all([
        sql`SELECT id, title, content, image_url AS "imageUrl", author, subject, created_at AS "createdAt" FROM questions WHERE status = 'pending' ORDER BY created_at ASC LIMIT 100`,
        sql`SELECT id, question_id AS "questionId", text, image_url AS "imageUrl", author, created_at AS "createdAt" FROM answers WHERE status = 'pending' ORDER BY created_at ASC LIMIT 100`
      ]);
      return json(res, 200, { ok: true, questions, answers });
    }
    if (req.method !== 'PATCH') return json(res, 405, { ok: false, error: 'Method not allowed.' });
    if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' });
    const type = cleanStr(req.body?.type, 20);
    const id = Number(req.body?.id);
    const status = req.body?.status === 'approved' ? 'approved' : 'rejected';
    if (!Number.isSafeInteger(id) || id <= 0 || !['question', 'answer'].includes(type)) return json(res, 400, { ok: false, error: 'Invalid moderation item.' });
    if (type === 'question') await sql`UPDATE questions SET status = ${status} WHERE id = ${id} AND status = 'pending'`;
    else await sql`UPDATE answers SET status = ${status} WHERE id = ${id} AND status = 'pending'`;
    return json(res, 200, { ok: true });
  } catch (error) {
    console.error('Moderation API error:', error);
    return json(res, 500, { ok: false, error: 'Moderation service error.' });
  }
}
