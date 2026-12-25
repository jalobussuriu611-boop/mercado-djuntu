import { Router } from 'express';
import { get, query, run } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { listPosts } from '../services/posts.js';
import { notify } from '../services/notifications.js';
import { publicUser } from '../utils/serializers.js';
import { badRequest, notFound, conflict, str, asyncRoute } from '../utils/http.js';

const router = Router();

function relationship(meId, targetId) {
  if (!meId) return { isFollowing: false, followedByMe: false, blockedByMe: false, blockedMe: false };
  return {
    isFollowing: !!get('SELECT 1 FROM follows WHERE follower_id = ? AND followed_id = ?', meId, targetId),
    followedByMe: !!get('SELECT 1 FROM follows WHERE follower_id = ? AND followed_id = ?', targetId, meId),
    blockedByMe: !!get('SELECT 1 FROM blocks WHERE blocker_id = ? AND blocked_id = ?', meId, targetId),
    blockedMe: !!get('SELECT 1 FROM blocks WHERE blocker_id = ? AND blocked_id = ?', targetId, meId),
  };
}

function statsFor(userId) {
  return get(
    `SELECT
      (SELECT COUNT(*) FROM posts WHERE author_id = ?) AS posts,
      (SELECT COUNT(*) FROM follows WHERE followed_id = ?) AS followers,
      (SELECT COUNT(*) FROM follows WHERE follower_id = ?) AS following`,
    userId, userId, userId,
  );
}

router.get('/suggestions', requireAuth, asyncRoute(async (req, res) => {
  const users = query(
    `SELECT u.* FROM users u
     WHERE u.id <> ?
       AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.followed_id = u.id)
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ? AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = ?))
     ORDER BY (SELECT COUNT(*) FROM follows f WHERE f.followed_id = u.id) DESC, u.id DESC
     LIMIT 10`,
    req.user.id, req.user.id, req.user.id, req.user.id,
  );
  res.json({ items: users.map(publicUser) });
}));

router.get('/search', asyncRoute(async (req, res) => {
  const q = str(req.query.q, 60);
  if (q.length < 2) return res.json({ items: [] });
  const like = `%${q}%`;
  const users = query(
    `SELECT * FROM users WHERE is_private = 0 AND (username LIKE ? OR display_name LIKE ?) LIMIT 20`,
    like, like,
  );
  res.json({ items: users.map(publicUser) });
}));

router.get('/:username', asyncRoute(async (req, res) => {
  const target = get('SELECT * FROM users WHERE username = ?', str(req.params.username, 20));
  if (!target) throw notFound('Utilizador não encontrado.');
  const meId = req.user?.id || 0;
  const rel = relationship(meId, target.id);
  const isOwner = meId === target.id;
  if (target.is_private && !isOwner && !rel.isFollowing && !rel.blockedByMe) {
    return res.status(403).json({ error: { code: 'private_account', message: 'Esta conta é privada.' } });
  }
  res.json({
    user: publicUser(target),
    stats: statsFor(target.id),
    relationship: { ...rel, isOwner },
  });
}));

router.get('/:username/posts', asyncRoute(async (req, res) => {
  const target = get('SELECT * FROM users WHERE username = ?', str(req.params.username, 20));
  if (!target) throw notFound('Utilizador não encontrado.');
  const meId = req.user?.id || 0;
  const rel = relationship(meId, target.id);
  if (target.is_private && meId !== target.id && !rel.isFollowing) {
    return res.status(403).json({ error: { code: 'private_account', message: 'Esta conta é privada.' } });
  }
  const limit = Math.min(Number(req.query.limit) || 20, 50);
  const beforeId = req.query.before ? Number(req.query.before) : null;
  const result = listPosts({
    where: 'p.author_id = ?', params: [target.id], viewerId: meId, limit, beforeId,
  });
  res.json(result);
}));

router.get('/:id/followers', asyncRoute(async (req, res) => {
  const users = query(
    `SELECT u.* FROM follows f JOIN users u ON u.id = f.follower_id WHERE f.followed_id = ? ORDER BY f.created_at DESC LIMIT 50`,
    Number(req.params.id),
  );
  res.json({ items: users.map(publicUser) });
}));

router.get('/:id/following', asyncRoute(async (req, res) => {
  const users = query(
    `SELECT u.* FROM follows f JOIN users u ON u.id = f.followed_id WHERE f.follower_id = ? ORDER BY f.created_at DESC LIMIT 50`,
    Number(req.params.id),
  );
  res.json({ items: users.map(publicUser) });
}));

router.post('/:id/follow', requireAuth, asyncRoute(async (req, res) => {
  const targetId = Number(req.params.id);
  if (targetId === req.user.id) throw badRequest('Não podes seguir-te a ti próprio.');
  const target = get('SELECT * FROM users WHERE id = ?', targetId);
  if (!target) throw notFound('Utilizador não encontrado.');
  if (relationship(req.user.id, targetId).blockedByMe || relationship(req.user.id, targetId).blockedMe) {
    throw conflict('Não é possível seguir este utilizador.');
  }
  run('INSERT OR IGNORE INTO follows (follower_id, followed_id) VALUES (?,?)', req.user.id, targetId);
  notify(targetId, req.user.id, 'follow');
  res.json({ ok: true, relationship: relationship(req.user.id, targetId) });
}));

router.delete('/:id/follow', requireAuth, asyncRoute(async (req, res) => {
  run('DELETE FROM follows WHERE follower_id = ? AND followed_id = ?', req.user.id, Number(req.params.id));
  res.json({ ok: true, relationship: relationship(req.user.id, Number(req.params.id)) });
}));

for (const kind of ['block', 'mute']) {
  router.post(`/:id/${kind}`, requireAuth, asyncRoute(async (req, res) => {
    const targetId = Number(req.params.id);
    if (targetId === req.user.id) throw badRequest(`Não podes ${kind === 'block' ? 'bloquear' : 'silenciar'}-te a ti próprio.`);
    const target = get('SELECT id FROM users WHERE id = ?', targetId);
    if (!target) throw notFound('Utilizador não encontrado.');
    if (kind === 'block') {
      run('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id) VALUES (?,?)', req.user.id, targetId);
      run('DELETE FROM follows WHERE (follower_id = ? AND followed_id = ?) OR (follower_id = ? AND followed_id = ?)',
        req.user.id, targetId, targetId, req.user.id);
    } else {
      run('INSERT OR IGNORE INTO mutes (muter_id, muted_id) VALUES (?,?)', req.user.id, targetId);
    }
    res.json({ ok: true });
  }));

  router.delete(`/:id/${kind}`, requireAuth, asyncRoute(async (req, res) => {
    const table = kind === 'block' ? 'blocks' : 'mutes';
    const column = kind === 'block' ? 'blocker_id' : 'muter_id';
    run(`DELETE FROM ${table} WHERE ${column} = ? AND ${kind === 'block' ? 'blocked_id' : 'muted_id'} = ?`,
      req.user.id, Number(req.params.id));
    res.json({ ok: true });
  }));
}

export default router;
