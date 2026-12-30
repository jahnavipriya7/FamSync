import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import dotenv from 'dotenv';
import { callGeminiAssistant } from './server/geminiAssistant.js';

dotenv.config();

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'famsync-dev-api',
      configureServer(server) {
        server.middlewares.use('/api/status', (_req, res) => {
          const hasKey = Boolean(
            process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10
          );
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              status: 'ok',
              hasGeminiKey: hasKey,
              aiService: hasKey ? 'Google Gemini 2.5 Flash' : 'Local Grounded Assistant',
            })
          );
        });

        server.middlewares.use('/api/assistant', (req, res) => {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }

          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', async () => {
            res.setHeader('Content-Type', 'application/json');
            try {
              const { message, context, history } = JSON.parse(body || '{}');
              const apiKey = process.env.GEMINI_API_KEY;
              if (!apiKey || apiKey.trim().length < 10) {
                res.statusCode = 503;
                res.end(JSON.stringify({ error: 'GEMINI_API_KEY not configured', useLocalFallback: true }));
                return;
              }
              const result = await callGeminiAssistant({ message, context, history }, apiKey.trim());
              res.end(JSON.stringify(result));
            } catch (err) {
              res.statusCode = 502;
              res.end(JSON.stringify({ error: err.message, useLocalFallback: true }));
            }
          });
        });
      },
    },
  ],
  server: {
    port: 5173,
    host: true,
  },
});
