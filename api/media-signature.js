import { createHash } from 'node:crypto';
import { db, json, checkOrigin, requireUser, rateLimit, clientKey } from '../lib/security.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed.' });
    if (!checkOrigin(req)) return json(res, 403, { ok: false, error: 'Invalid request origin.' });
    const user = requireUser(req, res); if (!user) return;
    const sql = db();
    if (!await rateLimit(sql, `media:${clientKey(req)}:${user.sub}`, 10, 300)) return json(res, 429, { ok: false, error: 'Upload limit reached. Please try later.' });
    const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
    if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) return json(res, 503, { ok: false, error: 'Image uploads are not configured yet. Add Cloudinary environment variables.' });
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'siravis-edu/community';
    const params = `folder=${folder}&timestamp=${timestamp}`;
    const signature = createHash('sha1').update(`${params}${CLOUDINARY_API_SECRET}`).digest('hex');
    return json(res, 200, { ok: true, cloudName: CLOUDINARY_CLOUD_NAME, apiKey: CLOUDINARY_API_KEY, timestamp, folder, signature });
  } catch (error) {
    console.error('Media signature error:', error);
    return json(res, 500, { ok: false, error: 'Could not prepare secure upload.' });
  }
}
