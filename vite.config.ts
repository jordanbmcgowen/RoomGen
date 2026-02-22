import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { handlePinterestSearch, parseAllowedOrigins, resolveCorsOrigin } from './server/pinterestProxy';

const PINTEREST_API_BASE = 'https://api.pinterest.com/v5';

const createPinterestApiPlugin = (env: Record<string, string>): Plugin => ({
  name: 'pinterest-api-proxy',
  configureServer(server) {
    // Search proxy
    server.middlewares.use('/api/pinterest/search', async (req, res) => {
      const allowedOrigins = parseAllowedOrigins(env.PINTEREST_ALLOWED_ORIGINS);
      const corsOrigin = resolveCorsOrigin(req.headers.origin, allowedOrigins);

      res.setHeader('Access-Control-Allow-Origin', corsOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      if (req.method !== 'POST') {
        res.statusCode = 405;
        res.end(JSON.stringify({ error: 'Method Not Allowed' }));
        return;
      }

      try {
        const body = await new Promise<string>((resolve, reject) => {
          let data = '';
          req.on('data', (chunk) => {
            data += chunk;
          });
          req.on('end', () => resolve(data));
          req.on('error', reject);
        });

        const parsed = body ? JSON.parse(body) : {};
        const result = await handlePinterestSearch(parsed, {
          apiKey: env.PINTEREST_API_KEY,
          apiBaseUrl: env.PINTEREST_API_BASE_URL,
        });

        res.statusCode = result.status;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(result.body));
      } catch {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Invalid JSON payload.' }));
      }
    });

    // Boards/pins proxy (mirrors Cloudflare function at functions/api/pinterest/boards.ts)
    server.middlewares.use('/api/pinterest/boards', async (req, res) => {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');

      if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return; }
      if (req.method !== 'GET') { res.statusCode = 405; res.end(JSON.stringify({ error: 'Method Not Allowed' })); return; }

      const accessToken = req.headers.authorization?.replace('Bearer ', '');
      if (!accessToken) { res.statusCode = 401; res.end(JSON.stringify({ error: 'Missing access token' })); return; }

      const url = new URL(req.url!, `http://${req.headers.host}`);
      const boardId = url.searchParams.get('board_id');
      const pageSize = url.searchParams.get('page_size') || '25';
      const bookmark = url.searchParams.get('bookmark') || '';

      let apiUrl: string;
      if (boardId) {
        apiUrl = `${PINTEREST_API_BASE}/boards/${boardId}/pins?page_size=${pageSize}`;
        if (bookmark) apiUrl += `&bookmark=${encodeURIComponent(bookmark)}`;
      } else {
        apiUrl = `${PINTEREST_API_BASE}/boards?page_size=${pageSize}&privacy=ALL`;
        if (bookmark) apiUrl += `&bookmark=${encodeURIComponent(bookmark)}`;
      }

      try {
        const pinterestRes = await fetch(apiUrl, {
          headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        });
        const data = await pinterestRes.text();
        res.statusCode = pinterestRes.status;
        res.setHeader('Content-Type', 'application/json');
        res.end(data);
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: err.message || 'Failed to fetch from Pinterest' }));
      }
    });

    // Image proxy (avoids CORS when fetching Pinterest CDN images for generation)
    server.middlewares.use('/api/pinterest/image', async (req, res) => {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return; }

      const url = new URL(req.url!, `http://${req.headers.host}`);
      const imageUrl = url.searchParams.get('url');

      if (!imageUrl) { res.statusCode = 400; res.end(JSON.stringify({ error: 'Missing url parameter' })); return; }

      try {
        const parsed = new URL(imageUrl);
        if (!parsed.hostname.endsWith('pinimg.com')) {
          res.statusCode = 403;
          res.end(JSON.stringify({ error: 'Only Pinterest image URLs allowed' }));
          return;
        }
      } catch {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: 'Invalid URL' }));
        return;
      }

      try {
        const response = await fetch(imageUrl);
        if (!response.ok) {
          res.statusCode = response.status;
          res.end(JSON.stringify({ error: `Failed to fetch image: ${response.status}` }));
          return;
        }
        const contentType = response.headers.get('Content-Type') || 'image/jpeg';
        const buffer = Buffer.from(await response.arrayBuffer());
        res.statusCode = 200;
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.end(buffer);
      } catch (err: any) {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: err.message || 'Failed to proxy image' }));
      }
    });
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');

  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [react(), createPinterestApiPlugin(env)],
    define: {
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});
