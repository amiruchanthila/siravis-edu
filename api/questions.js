import { neon } from '@neondatabase/serverless';

function cleanStr(val, max = 5000) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

export default async function handler(req, res) {
  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ ok: false, error: 'DATABASE_URL is not configured' });
  }
  const sql = neon(process.env.DATABASE_URL);

  try {
    if (req.method === 'GET') {
      const questions = await sql`
        SELECT id, level, subject, title, content, author, created_at AS "createdAt"
        FROM questions
        ORDER BY id DESC
        LIMIT 200
      `;
      const answers = await sql`
        SELECT id, question_id, author, text, created_at AS "createdAt"
        FROM answers
        ORDER BY id ASC
      `;

      const answerMap = new Map();
      for (const a of answers) {
        const key = String(a.question_id);
        if (!answerMap.has(key)) answerMap.set(key, []);
        answerMap.get(key).push({ id: a.id, author: a.author, text: a.text });
      }

      const hydrated = questions.map(q => ({
        ...q,
        answers: answerMap.get(String(q.id)) || []
      }));

      return res.status(200).json({ ok: true, questions: hydrated });
    }

    if (req.method === 'POST') {
      const level = cleanStr(req.body?.level, 50);
      const subject = cleanStr(req.body?.subject, 120);
      const title = cleanStr(req.body?.title, 200);
      const content = cleanStr(req.body?.content, 6000);
      const author = cleanStr(req.body?.author, 80) || 'Student';

      if (!level || !subject || !title || !content) {
        return res.status(400).json({ ok: false, error: 'Please fill all required fields.' });
      }

      const id = Date.now();
      await sql`
        INSERT INTO questions (id, level, subject, title, content, author)
        VALUES (${id}, ${level}, ${subject}, ${title}, ${content}, ${author})
      `;
      return res.status(201).json({ ok: true, id });
    }

    if (req.method === 'DELETE') {
      const adminKey = req.headers['x-admin-key'];
      if (!process.env.ADMIN_KEY || adminKey !== process.env.ADMIN_KEY) {
        return res.status(401).json({ ok: false, error: 'Unauthorized admin key' });
      }
      const id = Number(req.body?.id);
      if (!id) return res.status(400).json({ ok: false, error: 'Invalid ID' });
      await sql`DELETE FROM questions WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('Questions API error:', err);
    return res.status(500).json({ ok: false, error: 'Server error' });
  }
}
