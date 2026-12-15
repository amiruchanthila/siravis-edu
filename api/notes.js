import { db, cleanStr, json, checkOrigin, requireUser, requireAdmin, rateLimit, clientKey } from '../lib/security.js';
function isSafeHttpUrl(value) { if (!value) return true; try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol); } catch { return false; } }
export default async function handler(req, res) {
  try {
    const sql = db();
    if (req.method === 'GET') { const rows = await sql`SELECT id, level, subject, title, content, file_url AS "fileUrl", file_name AS "fileName", author, upvotes, created_at AS "createdAt" FROM notes ORDER BY id DESC LIMIT 200`; return json(res, 200, { ok: true, notes: rows }); }
    if (req.method === 'POST') {
      if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' });
      const user = requireUser(req, res); if (!user) return;
      if (!await rateLimit(sql, `notes:${clientKey(req)}:${user.sub}`, 5, 300)) return json(res, 429, { ok: false, error: 'Please wait before sharing another note.' });
      const level = cleanStr(req.body?.level, 50), subject = cleanStr(req.body?.subject, 120), title = cleanStr(req.body?.title, 200), content = cleanStr(req.body?.content, 8000), fileUrl = cleanStr(req.body?.fileUrl, 1000), fileName = cleanStr(req.body?.fileName, 160);
      if (!level || !subject || !title || !content) return json(res, 400, { ok: false, error: 'Please fill all required fields.' });
      if (!isSafeHttpUrl(fileUrl)) return json(res, 400, { ok: false, error: 'Resource URL must use HTTP or HTTPS.' });
      const rows = await sql`INSERT INTO notes (level, subject, title, content, file_url, file_name, author, upvotes) VALUES (${level}, ${subject}, ${title}, ${content}, ${fileUrl || null}, ${fileName || 'Study Resource'}, ${user.name}, 1) RETURNING id`;
      return json(res, 201, { ok: true, id: rows[0].id });
    }
    if (req.method === 'PATCH') {
      if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' });
      const user = requireUser(req, res); if (!user) return;
      if (!await rateLimit(sql, `vote:${clientKey(req)}:${user.sub}`, 30, 60)) return json(res, 429, { ok: false, error: 'Too many votes. Please try again shortly.' });
      const id = Number(req.body?.id); if (!Number.isSafeInteger(id) || id <= 0) return json(res, 400, { ok: false, error: 'Invalid ID.' });
      const inserted = await sql`INSERT INTO content_votes (user_id, resource_type, resource_id) VALUES (${user.sub}, 'note', ${id}) ON CONFLICT DO NOTHING RETURNING id`;
      if (inserted.length) await sql`UPDATE notes SET upvotes = upvotes + 1 WHERE id = ${id}`;
      return json(res, 200, { ok: true, voted: inserted.length > 0 });
    }
    if (req.method === 'DELETE') { if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' }); if (!requireAdmin(req, res)) return; const id = Number(req.body?.id); if (!Number.isSafeInteger(id) || id <= 0) return json(res, 400, { ok: false, error: 'Invalid ID.' }); await sql`DELETE FROM notes WHERE id = ${id}`; return json(res, 200, { ok: true }); }
    return json(res, 405, { ok: false, error: 'Method not allowed.' });
  } catch (error) { console.error('Notes API error:', error); return json(res, 500, { ok: false, error: 'Server error.' }); }
}
