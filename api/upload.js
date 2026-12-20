import { handleUpload } from '@vercel/blob/client';
import { safeEqual } from './_lib.js';

const ALLOWED_TYPES = [
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
  'video/mp4', 'video/webm', 'video/quicktime',
  'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/aac',
  'application/pdf'
];
const MAX_BYTES = 500 * 1024 * 1024; // 500 MB

// Issues short-lived upload tokens so the browser can send big files straight to Vercel Blob.
// Only someone who knows the blog password can get a token.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return res.status(500).json({ error: 'ADMIN_PASSWORD is not set on the server' });

  try {
    const json = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        let password = '';
        try {
          password = JSON.parse(clientPayload || '{}').password || '';
        } catch (e) {}
        if (!safeEqual(password, expected)) {
          await new Promise(r => setTimeout(r, 800));
          throw new Error('Wrong password');
        }
        if (!/^blog\/media\/[A-Za-z0-9._-]+$/.test(pathname)) throw new Error('Invalid file name');
        return {
          allowedContentTypes: ALLOWED_TYPES,
          maximumSizeInBytes: MAX_BYTES,
          addRandomSuffix: true
        };
      }
    });
    return res.status(200).json(json);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
}
