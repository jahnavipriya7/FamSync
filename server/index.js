import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { callGeminiAssistant } from './geminiAssistant.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json({ limit: '4mb' }));

// Lightweight JSON persistence for self-hosted/local Express backend
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'workspaces.json');

function readWorkspacesDb() {
  try {
    if (!fs.existsSync(DB_FILE)) return {};
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(raw || '{}');
  } catch (err) {
    console.warn('Could not read workspaces DB:', err.message);
    return {};
  }
}

function writeWorkspacesDb(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

app.get('/api/status', (_req, res) => {
  const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
  res.json({
    status: 'ok',
    hasGeminiKey: hasKey,
    aiService: hasKey ? 'Google Gemini 2.5 Flash' : 'Local Grounded Assistant',
    persistence: 'Express JSON Store (+ optional Firebase)',
  });
});

app.get('/api/workspaces/invite/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const db = readWorkspacesDb();
  const match = Object.values(db).find(
    (w) => w?.family?.inviteCode && w.family.inviteCode.toUpperCase() === code
  );
  if (!match) {
    return res.status(404).json({ error: 'Family invite code not found.' });
  }
  return res.json(match);
});

app.get('/api/workspaces/:familyId', (req, res) => {
  const familyId = String(req.params.familyId || '').trim();
  const db = readWorkspacesDb();
  if (!db[familyId]) {
    return res.status(404).json({ error: 'Workspace not found.' });
  }
  return res.json(db[familyId]);
});

app.put('/api/workspaces/:familyId', (req, res) => {
  const familyId = String(req.params.familyId || '').trim();
  const payload = req.body;
  if (!familyId || !payload?.family || payload.family.id !== familyId) {
    return res.status(400).json({ error: 'Invalid family workspace payload.' });
  }
  const db = readWorkspacesDb();
  db[familyId] = {
    ...payload,
    updatedAt: new Date().toISOString(),
  };
  writeWorkspacesDb(db);
  return res.json({ ok: true, familyId });
});

app.post('/api/assistant', async (req, res) => {
  const { message, context, history } = req.body || {};
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'Message is required.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length < 10) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY not configured on server',
      useLocalFallback: true,
    });
  }

  try {
    const result = await callGeminiAssistant({ message, context, history }, apiKey.trim());
    return res.json(result);
  } catch (err) {
    console.warn('Gemini assistant error:', err.message);
    return res.status(502).json({
      error: err.message,
      useLocalFallback: true,
    });
  }
});

// Serve production Vite build when present
const distPath = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`FamSync server running on http://localhost:${PORT}`);
});
