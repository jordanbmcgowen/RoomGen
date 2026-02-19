import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { handlePinterestSearch, parseAllowedOrigins, resolveCorsOrigin } from './server/pinterestProxy';

const createPinterestApiPlugin = (env: Record<string, string>): Plugin => ({
  name: 'pinterest-api-proxy',
  configureServer(server) {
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
