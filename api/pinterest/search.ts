import { handlePinterestSearch, parseAllowedOrigins, resolveCorsOrigin } from '../../server/pinterestProxy';

const METHOD_NOT_ALLOWED = 405;

export default async function handler(req: any, res: any) {
  const allowedOrigins = parseAllowedOrigins(process.env.PINTEREST_ALLOWED_ORIGINS);
  const corsOrigin = resolveCorsOrigin(req.headers.origin, allowedOrigins);

  res.setHeader('Access-Control-Allow-Origin', corsOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(METHOD_NOT_ALLOWED).json({ error: 'Method Not Allowed' });
    return;
  }

  const result = await handlePinterestSearch(req.body || {}, {
    apiKey: process.env.PINTEREST_API_KEY,
    apiBaseUrl: process.env.PINTEREST_API_BASE_URL,
  });

  res.status(result.status).json(result.body);
}
