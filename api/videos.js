import { db, cleanStr, json, checkOrigin, requireUser, requireAdmin, rateLimit, clientKey } from '../lib/security.js';
function safeUrl(value) { try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; } }
export default async function handler(req, res) {
  try {
    const sql = db();
    if (req.method === 'GET') { const rows = await sql`SELECT id, level, subject, teacher, video_url AS "videoUrl", title, content, author, upvotes, created_at AS "createdAt" FROM videos ORDER BY id DESC LIMIT 200`; return json(res, 200, { ok: true, videos: rows }); }
    if (req.method === 'POST') {
      if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' }); const user = requireUser(req, res); if (!user) return;
      if (!await rateLimit(sql, `videos:${clientKey(req)}:${user.sub}`, 5, 300)) return json(res, 429, { ok: false, error: 'Please wait before sharing another video.' });
      const level = cleanStr(req.body?.level, 50), subject = cleanStr(req.body?.subject, 120), teacher = cleanStr(req.body?.teacher, 120) || 'A/L Teacher', videoUrl = cleanStr(req.body?.videoUrl, 1000), title = cleanStr(req.body?.title, 200), content = cleanStr(req.body?.content, 5000);
      if (!level || !subject || !videoUrl || !title || !content) return json(res, 400, { ok: false, error: 'Please fill all required fields.' }); if (!safeUrl(videoUrl)) return json(res, 400, { ok: false, error: 'Video URL must use HTTP or HTTPS.' });
      const rows = await sql`INSERT INTO videos (level, subject, teacher, video_url, title, content, author, upvotes) VALUES (${level}, ${subject}, ${teacher}, ${videoUrl}, ${title}, ${content}, ${user.name}, 1) RETURNING id`; return json(res, 201, { ok: true, id: rows[0].id });
    }
    if (req.method === 'PATCH') {
      if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' });
      const user = requireUser(req, res); if (!user) return;
      if (!await rateLimit(sql, `vote:${clientKey(req)}:${user.sub}`, 30, 60)) return json(res, 429, { ok: false, error: 'Too many votes. Please try again shortly.' });
      const id = Number(req.body?.id); if (!Number.isSafeInteger(id) || id <= 0) return json(res, 400, { ok: false, error: 'Invalid ID.' });
      const inserted = await sql`INSERT INTO content_votes (user_id, resource_type, resource_id) VALUES (${user.sub}, 'video', ${id}) ON CONFLICT DO NOTHING RETURNING id`;
      if (inserted.length) await sql`UPDATE videos SET upvotes = upvotes + 1 WHERE id = ${id}`;
      return json(res, 200, { ok: true, voted: inserted.length > 0 });
    }
    if (req.method === 'DELETE') { if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' }); if (!requireAdmin(req, res)) return; const id = Number(req.body?.id); if (!Number.isSafeInteger(id) || id <= 0) return json(res, 400, { ok: false, error: 'Invalid ID.' }); await sql`DELETE FROM videos WHERE id = ${id}`; return json(res, 200, { ok: true }); }
    return json(res, 405, { ok: false, error: 'Method not allowed.' });
  } catch (error) { console.error('Videos API error:', error); return json(res, 500, { ok: false, error: 'Server error.' }); }
}
