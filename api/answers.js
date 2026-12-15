import { db, cleanStr, json, checkOrigin, requireUser, rateLimit, clientKey } from '../lib/security.js';
export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed.' });
    if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' });
    const user = requireUser(req, res); if (!user) return;
    const sql = db();
    if (!await rateLimit(sql, `answer:${clientKey(req)}:${user.sub}`, 12, 300)) return json(res, 429, { ok: false, error: 'Please wait before posting another answer.' });
    const questionId = Number(req.body?.questionId), text = cleanStr(req.body?.text, 3000), imageUrl = cleanStr(req.body?.imageUrl, 1200);
    if (!Number.isSafeInteger(questionId) || questionId <= 0 || (!text && !imageUrl)) return json(res, 400, { ok: false, error: 'Add answer text or an image.' });
    if (imageUrl && (!/^https:\/\//i.test(imageUrl) || new URL(imageUrl).hostname !== 'res.cloudinary.com')) return json(res, 400, { ok: false, error: 'Invalid image URL.' });
    const exists = await sql`SELECT id FROM questions WHERE id = ${questionId} AND status = 'approved' LIMIT 1`;
    if (!exists.length) return json(res, 404, { ok: false, error: 'Question not found.' });
    const status = imageUrl ? 'pending' : 'approved';
    await sql`INSERT INTO answers (question_id, author, text, image_url, status) VALUES (${questionId}, ${user.name}, ${text}, ${imageUrl || null}, ${status})`;
    return json(res, 201, { ok: true, status });
  } catch (error) { console.error('Answers API error:', error); return json(res, 500, { ok: false, error: 'Server error.' }); }
}
