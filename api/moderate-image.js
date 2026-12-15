import { db, json, checkOrigin, requireUser, rateLimit, clientKey, cleanStr } from '../lib/security.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed.' });
    if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' });
    const user = requireUser(req, res); if (!user) return;
    const sql = db();
    if (!await rateLimit(sql, `moderate:${clientKey(req)}:${user.sub}`, 12, 300)) return json(res, 429, { ok: false, error: 'Image review limit reached.' });
    const imageUrl = cleanStr(req.body?.imageUrl, 1200);
    const purpose = cleanStr(req.body?.purpose, 30);
    if (!imageUrl || !/^https:\/\//i.test(imageUrl) || new URL(imageUrl).hostname !== 'res.cloudinary.com') return json(res, 400, { ok: false, error: 'Only verified HTTPS Cloudinary images are accepted.' });
    if (!process.env.OPENAI_API_KEY) return json(res, 200, { ok: true, status: 'pending', reason: 'AI moderation is not configured; image sent for human review.' });

    const response = await fetch('https://api.openai.com/v1/moderations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'omni-moderation-latest', input: [{ type: 'image_url', image_url: { url: imageUrl } }] })
    });
    if (!response.ok) throw new Error(`Moderation provider returned ${response.status}`);
    const data = await response.json();
    const result = data.results?.[0];
    if (!result) throw new Error('Moderation response was incomplete');
    if (result.flagged) return json(res, 200, { ok: true, status: 'rejected', reason: 'This image does not meet our community safety rules.' });
    return json(res, 200, { ok: true, status: 'pending', reason: purpose === 'answer' ? 'AI safety check passed. Awaiting moderator approval.' : 'AI safety check passed. Awaiting moderator approval.' });
  } catch (error) {
    console.error('Image moderation error:', error);
    return json(res, 200, { ok: true, status: 'pending', reason: 'Automatic review was unavailable; image held for human review.' });
  }
}
