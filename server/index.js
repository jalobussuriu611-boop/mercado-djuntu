import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { config } from './config.js';
import './db/index.js';
import { optionalAuth, requireAuth } from './middleware/auth.js';
import { HttpError } from './utils/http.js';
import { addClient } from './services/events.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import postRoutes from './routes/posts.js';
import notificationRoutes from './routes/notifications.js';
import storyRoutes from './routes/stories.js';
import messageRoutes from './routes/messages.js';
import marketplaceRoutes from './routes/marketplace.js';
import aiRoutes from './routes/ai.js';
import adminRoutes from './routes/admin.js';

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false }));

app.get('/api/health', (_req, res) => res.json({ ok: true, name: 'BussuDjuntu API' }));
app.use('/api', optionalAuth);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/stories', storyRoutes);
app.use('/api', messageRoutes);
app.use('/api', marketplaceRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', postRoutes);

app.get('/api/events', requireAuth, (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  addClient(req.user.id, res);
});

app.use('/uploads', express.static(config.uploadDir, { maxAge: '7d' }));

const dist = path.join(config.root, 'web', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
}

app.use('/api', (_req, _res, next) => next(new HttpError(404, 'not_found', 'Endpoint não encontrado.')));

app.use((err, _req, res, _next) => {
  if (res.headersSent) return;
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }
  if (err?.name === 'MulterError') {
    return res.status(400).json({ error: { code: 'upload_error', message: 'Upload inválido ou ficheiro demasiado grande (máx. 100MB).' } });
  }
  if (/UNIQUE constraint/i.test(err?.message || '')) {
    return res.status(409).json({ error: { code: 'conflict', message: 'Valor já existe.' } });
  }
  console.error(err);
  res.status(500).json({ error: { code: 'internal_error', message: 'Erro interno do servidor.' } });
});

export function start(port = config.port) {
  return app.listen(port, () => {
    console.log(`BussuDjuntu a correr em http://localhost:${port}`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start();
}
