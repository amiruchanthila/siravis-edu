import { neon } from '@neondatabase/serverless';

function cleanStr(val, max = 3000) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

export default async function handler(req, res) {
  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ ok: false, error: 'DATABASE_URL is not configured' });
  }
  const sql = neon(process.env.DATABASE_URL);

  try {
    if (req.method === 'POST') {
      const questionId = Number(req.body?.questionId);
      const author = cleanStr(req.body?.author, 80) || 'Student Peer';
      const text = cleanStr(req.body?.text, 3000);

      if (!questionId || !text) {
        return res.status(400).json({ ok: false, error: 'Question ID and answer text are required.' });
      }

      await sql`
        INSERT INTO answers (question_id, author, text)
        VALUES (${questionId}, ${author}, ${text})
      `;
      return res.status(201).json({ ok: true });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('Answers API error:', err);
    return res.status(500).json({ ok: false, error: 'Server error' });
  }
}
