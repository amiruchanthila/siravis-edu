import { neon } from '@neondatabase/serverless';

function cleanStr(val, max = 5000) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

function isSafeHttpUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ ok: false, error: 'DATABASE_URL is not configured' });
  }
  const sql = neon(process.env.DATABASE_URL);

  try {
    if (req.method === 'GET') {
      const rows = await sql`
        SELECT id, level, subject, teacher, video_url AS "videoUrl", title, content, author, upvotes, created_at AS "createdAt"
        FROM videos
        ORDER BY id DESC
        LIMIT 200
      `;
      return res.status(200).json({ ok: true, videos: rows });
    }

    if (req.method === 'POST') {
      const level = cleanStr(req.body?.level, 50);
      const subject = cleanStr(req.body?.subject, 120);
      const teacher = cleanStr(req.body?.teacher, 120) || 'A/L Teacher';
      const videoUrl = cleanStr(req.body?.videoUrl, 1000);
      const title = cleanStr(req.body?.title, 200);
      const content = cleanStr(req.body?.content, 5000);
      const author = cleanStr(req.body?.author, 80) || 'Student';

      if (!level || !subject || !videoUrl || !title || !content) {
        return res.status(400).json({ ok: false, error: 'Please fill all required fields.' });
      }
      if (!isSafeHttpUrl(videoUrl)) {
        return res.status(400).json({ ok: false, error: 'Video URL must start with http:// or https://' });
      }

      const id = Date.now();
      await sql`
        INSERT INTO videos (id, level, subject, teacher, video_url, title, content, author, upvotes)
        VALUES (${id}, ${level}, ${subject}, ${teacher}, ${videoUrl}, ${title}, ${content}, ${author}, 1)
      `;
      return res.status(201).json({ ok: true, id });
    }

    if (req.method === 'PATCH') {
      const id = Number(req.body?.id);
      if (!id) return res.status(400).json({ ok: false, error: 'Invalid ID' });
      await sql`UPDATE videos SET upvotes = upvotes + 1 WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'DELETE') {
      const adminKey = req.headers['x-admin-key'];
      if (!process.env.ADMIN_KEY || adminKey !== process.env.ADMIN_KEY) {
        return res.status(401).json({ ok: false, error: 'Unauthorized admin key' });
      }
      const id = Number(req.body?.id);
      if (!id) return res.status(400).json({ ok: false, error: 'Invalid ID' });
      await sql`DELETE FROM videos WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('Videos API error:', err);
    return res.status(500).json({ ok: false, error: 'Server error' });
  }
}
