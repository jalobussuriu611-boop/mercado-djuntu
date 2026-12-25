import { Router } from 'express';
import { get, query, run } from '../db/index.js';
import { requireRole } from '../middleware/auth.js';
import { publicUser } from '../utils/serializers.js';
import { badRequest, forbidden, notFound, str, asyncRoute } from '../utils/http.js';

const router = Router();
router.use(requireRole('admin', 'moderator'));

function logAdmin(req, action, target, details = null) {
  run('INSERT INTO admin_logs (admin_id, action, target, details) VALUES (?,?,?,?)',
    req.user.id, action, target || null, details);
}

router.get('/reports', asyncRoute(async (req, res) => {
  const status = str(req.query.status, 20);
  const reports = status
    ? query('SELECT * FROM reports WHERE status = ? ORDER BY id DESC LIMIT 100', status)
    : query('SELECT * FROM reports ORDER BY id DESC LIMIT 100');
  const items = reports.map((r) => {
    const reporter = get('SELECT * FROM users WHERE id = ?', r.reporter_id);
    let target = null;
    if (r.target_type === 'post') {
      const p = get('SELECT id, author_id, body FROM posts WHERE id = ?', r.target_id);
      target = p ? { id: p.id, body: (p.body || '').slice(0, 200), authorId: p.author_id } : null;
    } else if (r.target_type === 'user') {
      const u = get('SELECT id, username FROM users WHERE id = ?', r.target_id);
      target = u ? { id: u.id, username: u.username } : null;
    }
    return {
      id: r.id,
      targetType: r.target_type,
      targetId: r.target_id,
      reason: r.reason,
      status: r.status,
      createdAt: r.created_at,
      reporter: publicUser(reporter),
      target,
    };
  });
  res.json({ items });
}));

router.patch('/reports/:id', asyncRoute(async (req, res) => {
  const status = str(req.body.status, 20);
  if (!['open', 'reviewing', 'resolved', 'dismissed'].includes(status)) throw badRequest('Estado inválido.');
  const result = run('UPDATE reports SET status = ? WHERE id = ?', status, Number(req.params.id));
  if (!result.changes) throw notFound('Denúncia não encontrada.');
  logAdmin(req, 'report_status', `report:${req.params.id}`, status);
  res.json({ ok: true });
}));

router.delete('/posts/:id', asyncRoute(async (req, res) => {
  const post = get('SELECT id, author_id FROM posts WHERE id = ?', Number(req.params.id));
  if (!post) throw notFound('Publicação não encontrada.');
  run('DELETE FROM posts WHERE id = ?', post.id);
  logAdmin(req, 'post_deleted', `post:${post.id}`, `autor:${post.author_id}`);
  res.json({ ok: true });
}));

router.get('/users', asyncRoute(async (req, res) => {
  const search = str(req.query.search, 60);
  const users = search
    ? query('SELECT * FROM users WHERE username LIKE ? OR email LIKE ? ORDER BY id DESC LIMIT 50', `%${search}%`, `%${search}%`)
    : query('SELECT * FROM users ORDER BY id DESC LIMIT 50');
  res.json({ items: users.map((u) => ({ ...publicUser(u), email: u.email, role: u.role })) });
}));

router.patch('/users/:id', asyncRoute(async (req, res) => {
  const target = get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!target) throw notFound('Utilizador não encontrado.');
  if (target.role === 'admin' && req.user.role !== 'admin') throw forbidden('Apenas um admin pode gerir outros admins.');
  const fields = [];
  const params = [];
  if (req.body.role !== undefined) {
    if (!['user', 'moderator', 'admin'].includes(req.body.role)) throw badRequest('Role inválida.');
    if (target.id === req.user.id && req.body.role !== 'admin') throw badRequest('Não podes remover o teu próprio role admin.');
    fields.push('role = ?');
    params.push(req.body.role);
  }
  if (req.body.verified !== undefined) {
    fields.push('verified = ?');
    params.push(req.body.verified ? 1 : 0);
  }
  if (!fields.length) throw badRequest('Nenhum campo para atualizar.');
  run(`UPDATE users SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`,
    ...params, new Date().toISOString(), target.id);
  logAdmin(req, 'user_updated', `user:${target.id}`, fields.join(','));
  res.json({ ok: true });
}));

router.get('/logs', asyncRoute(async (req, res) => {
  const logs = query(
    `SELECT l.*, u.username AS admin_username FROM admin_logs l
     JOIN users u ON u.id = l.admin_id ORDER BY l.id DESC LIMIT 100`,
  );
  res.json({
    items: logs.map((l) => ({
      id: l.id,
      action: l.action,
      target: l.target,
      details: l.details,
      createdAt: l.created_at,
      admin: l.admin_username,
    })),
  });
}));

export default router;
