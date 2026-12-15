import { db, cleanStr, json, checkOrigin, requireUser, requireAdmin, rateLimit, clientKey } from '../lib/security.js';

export default async function handler(req, res) {
  try {
    const sql = db();
    if (req.method === 'GET') {
      const questions = await sql`SELECT id, level, subject, title, content, author, image_url AS "imageUrl", created_at AS "createdAt" FROM questions WHERE status = 'approved' ORDER BY id DESC LIMIT 200`;
      const answers = await sql`SELECT id, question_id, author, text, image_url AS "imageUrl", created_at AS "createdAt" FROM answers WHERE status = 'approved' ORDER BY id ASC LIMIT 500`;
      const answerMap = new Map();
      for (const a of answers) { const key = String(a.question_id); if (!answerMap.has(key)) answerMap.set(key, []); answerMap.get(key).push({ id: a.id, author: a.author, text: a.text, imageUrl: a.imageUrl }); }
      return json(res, 200, { ok: true, questions: questions.map(q => ({ ...q, answers: answerMap.get(String(q.id)) || [] })) });
    }
    if (req.method === 'POST') {
      if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' });
      const user = requireUser(req, res); if (!user) return;
      if (!await rateLimit(sql, `question:${clientKey(req)}:${user.sub}`, 5, 300)) return json(res, 429, { ok: false, error: 'Please wait before posting another question.' });
      const level = cleanStr(req.body?.level, 50), subject = cleanStr(req.body?.subject, 120), title = cleanStr(req.body?.title, 200), content = cleanStr(req.body?.content, 6000);
      const imageUrl = cleanStr(req.body?.imageUrl, 1200);
      if (!level || !subject || !title || !content) return json(res, 400, { ok: false, error: 'Please fill all required fields.' });
      if (imageUrl && (!/^https:\/\//i.test(imageUrl) || new URL(imageUrl).hostname !== 'res.cloudinary.com')) return json(res, 400, { ok: false, error: 'Invalid image URL.' });
      const status = imageUrl ? 'pending' : 'approved';
      const rows = await sql`INSERT INTO questions (level, subject, title, content, author, image_url, status) VALUES (${level}, ${subject}, ${title}, ${content}, ${user.name}, ${imageUrl || null}, ${status}) RETURNING id`;
      return json(res, 201, { ok: true, id: rows[0].id, status });
    }
    if (req.method === 'DELETE') {
      if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' });
      if (!requireAdmin(req, res)) return;
      const id = Number(req.body?.id); if (!Number.isSafeInteger(id) || id <= 0) return json(res, 400, { ok: false, error: 'Invalid ID.' });
      await sql`DELETE FROM questions WHERE id = ${id}`; return json(res, 200, { ok: true });
    }
    return json(res, 405, { ok: false, error: 'Method not allowed.' });
  } catch (error) { console.error('Questions API error:', error); return json(res, 500, { ok: false, error: 'Server error.' }); }
}
