import { Router } from 'express';
import { get, query, run } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { publicUser } from '../utils/serializers.js';
import { notFound, asyncRoute } from '../utils/http.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncRoute(async (req, res) => {
  const items = query(
    `SELECT n.*, u.username AS actor_username, u.display_name AS actor_display_name,
            u.avatar_url AS actor_avatar_url, u.verified AS actor_verified
     FROM notifications n LEFT JOIN users u ON u.id = n.actor_id
     WHERE n.user_id = ? ORDER BY n.id DESC LIMIT 50`,
    req.user.id,
  );
  const unread = get('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL', req.user.id);
  res.json({
    unreadCount: Number(unread.c),
    items: items.map((n) => ({
      id: n.id,
      type: n.type,
      postId: n.post_id,
      readAt: n.read_at,
      createdAt: n.created_at,
      actor: n.actor_id ? publicUser({
        id: n.actor_id,
        username: n.actor_username,
        display_name: n.actor_display_name,
        avatar_url: n.actor_avatar_url,
        verified: n.actor_verified,
      }) : null,
    })),
  });
}));

router.post('/read-all', asyncRoute(async (req, res) => {
  run('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL',
    new Date().toISOString(), req.user.id);
  res.json({ ok: true });
}));

router.post('/:id/read', asyncRoute(async (req, res) => {
  const result = run(
    'UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL',
    new Date().toISOString(), Number(req.params.id), req.user.id,
  );
  if (!result.changes) {
    const existing = get('SELECT id FROM notifications WHERE id = ? AND user_id = ?', Number(req.params.id), req.user.id);
    if (!existing) throw notFound('Notificação não encontrada.');
  }
  res.json({ ok: true });
}));

export default router;
