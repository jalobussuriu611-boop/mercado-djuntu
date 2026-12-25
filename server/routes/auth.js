import { Router } from 'express';
import { get, run } from '../db/index.js';
import { hashPassword, verifyPassword } from '../utils/passwords.js';
import { createSession, destroySession } from '../services/sessions.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadMedia, uploadedUrl } from '../middleware/upload.js';
import { selfUser } from '../utils/serializers.js';
import { badRequest, conflict, notFound, requireFields, str, asyncRoute, unauthorized } from '../utils/http.js';

const router = Router();
const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

router.post('/register', asyncRoute(async (req, res) => {
  requireFields(req.body, ['username', 'email', 'password']);
  const username = str(req.body.username, 20);
  const email = str(req.body.email, 254).toLowerCase();
  const password = String(req.body.password);
  if (!USERNAME_RE.test(username)) throw badRequest('Utilizador inválido: 3–20 caracteres (letras, números, _).');
  if (!EMAIL_RE.test(email)) throw badRequest('Email inválido.');
  if (password.length < 8) throw badRequest('A password deve ter pelo menos 8 caracteres.');
  if (get('SELECT id FROM users WHERE username = ?', username)) throw conflict('Nome de utilizador já existe.');
  if (get('SELECT id FROM users WHERE email = ?', email)) throw conflict('Email já registado.');
  const displayName = str(req.body.displayName, 60) || username;
  const result = run(
    'INSERT INTO users (username, email, password_hash, display_name) VALUES (?,?,?,?)',
    username, email, hashPassword(password), displayName,
  );
  const user = get('SELECT * FROM users WHERE id = ?', result.lastInsertRowid);
  const session = createSession(user.id);
  res.status(201).json({ user: selfUser(user), ...session });
}));

router.post('/login', asyncRoute(async (req, res) => {
  requireFields(req.body, ['identity', 'password']);
  const identity = str(req.body.identity, 254).toLowerCase();
  const user = get('SELECT * FROM users WHERE email = ? OR username = ?', identity, identity);
  if (!user || !verifyPassword(String(req.body.password), user.password_hash)) {
    throw unauthorized('Credenciais inválidas.');
  }
  const session = createSession(user.id);
  res.json({ user: selfUser(user), ...session });
}));

router.post('/logout', requireAuth, asyncRoute(async (req, res) => {
  destroySession(req.sessionToken);
  run('UPDATE users SET online = 0 WHERE id = ?', req.user.id);
  res.json({ ok: true });
}));

router.get('/me', requireAuth, asyncRoute(async (req, res) => {
  const stats = get(
    `SELECT
      (SELECT COUNT(*) FROM posts WHERE author_id = ?) AS posts,
      (SELECT COUNT(*) FROM follows WHERE followed_id = ?) AS followers,
      (SELECT COUNT(*) FROM follows WHERE follower_id = ?) AS following`,
    req.user.id, req.user.id, req.user.id,
  );
  res.json({ user: selfUser(req.user), stats });
}));

router.patch('/me', requireAuth, asyncRoute(async (req, res) => {
  const fields = [];
  const params = [];
  if (req.body.displayName !== undefined) {
    fields.push('display_name = ?');
    params.push(str(req.body.displayName, 60) || req.user.display_name);
  }
  if (req.body.bio !== undefined) {
    fields.push('bio = ?');
    params.push(str(req.body.bio, 500));
  }
  if (req.body.isPrivate !== undefined) {
    fields.push('is_private = ?');
    params.push(req.body.isPrivate ? 1 : 0);
  }
  if (req.body.showOnline !== undefined) {
    fields.push('show_online = ?');
    params.push(req.body.showOnline ? 1 : 0);
  }
  if (!fields.length) throw badRequest('Nenhum campo para atualizar.');
  run(`UPDATE users SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`,
    ...params, new Date().toISOString(), req.user.id);
  const user = get('SELECT * FROM users WHERE id = ?', req.user.id);
  res.json({ user: selfUser(user) });
}));

async function updateCoverImage(req, res, column) {
  if (!req.file) throw badRequest('Ficheiro de imagem em falta.');
  if (!req.file.mimetype.startsWith('image/')) throw badRequest('Apenas imagens são permitidas.');
  run(`UPDATE users SET ${column} = ?, updated_at = ? WHERE id = ?`,
    uploadedUrl(req.file), new Date().toISOString(), req.user.id);
  const user = get('SELECT * FROM users WHERE id = ?', req.user.id);
  res.json({ user: selfUser(user) });
}

router.post('/me/avatar', requireAuth, uploadMedia.single('file'), asyncRoute(async (req, res) => {
  await updateCoverImage(req, res, 'avatar_url');
}));

router.post('/me/cover', requireAuth, uploadMedia.single('file'), asyncRoute(async (req, res) => {
  await updateCoverImage(req, res, 'cover_url');
}));

router.delete('/me', requireAuth, asyncRoute(async (req, res) => {
  if (req.user.role === 'admin') throw badRequest('Uma conta admin não pode ser eliminada por este endpoint.');
  run('DELETE FROM users WHERE id = ?', req.user.id);
  res.json({ ok: true });
}));

export default router;
