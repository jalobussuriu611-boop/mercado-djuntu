import { Router } from 'express';
import { get, query, run } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadMedia, uploadedUrl, mediaTypeOf } from '../middleware/upload.js';
import { listPosts, getPostById } from '../services/posts.js';
import { notify } from '../services/notifications.js';
import { publicUser } from '../utils/serializers.js';
import { badRequest, forbidden, notFound, conflict, requireFields, str, asyncRoute } from '../utils/http.js';

const router = Router();
const REACTIONS = ['like', 'love', 'haha', 'wow', 'sad', 'angry'];

function getOwnedPost(req, postId) {
  const post = get('SELECT * FROM posts WHERE id = ?', postId);
  if (!post) throw notFound('Publicação não encontrada.');
  const isStaff = ['admin', 'moderator'].includes(req.user.role);
  if (post.author_id !== req.user.id && !isStaff) throw forbidden('Não podes alterar esta publicação.');
  return post;
}

function serializeComment(c) {
  return {
    id: c.id,
    postId: c.post_id,
    parentId: c.parent_id,
    body: c.body,
    createdAt: c.created_at,
    replyCount: Number(c.reply_count || 0),
    author: publicUser({
      id: c.author_id,
      username: c.author_username,
      display_name: c.author_display_name,
      avatar_url: c.author_avatar_url,
      verified: c.author_verified,
    }),
  };
}

const COMMENT_SELECT = `
  SELECT c.*, u.username AS author_username, u.display_name AS author_display_name,
    u.avatar_url AS author_avatar_url, u.verified AS author_verified,
    (SELECT COUNT(*) FROM comments r WHERE r.parent_id = c.id) AS reply_count
  FROM comments c JOIN users u ON u.id = c.author_id`;

function notifyMentions(body, actorId, postId) {
  const matches = body.matchAll(/@([a-zA-Z0-9_]{3,20})/g);
  for (const m of matches) {
    const mentioned = get('SELECT id FROM users WHERE username = ?', m[1]);
    if (mentioned) notify(mentioned.id, actorId, 'mention', postId);
  }
}

router.post('/posts', requireAuth, uploadMedia.array('media', 10), asyncRoute(async (req, res) => {
  const files = req.files || [];
  const body = str(req.body.body, 5000);
  const linkUrl = str(req.body.linkUrl, 2000) || null;
  if (linkUrl && !/^https?:\/\//i.test(linkUrl)) throw badRequest('Link inválido (deve começar com http:// ou https://).');
  if (!body && !files.length && !linkUrl) throw badRequest('Publicação vazia.');
  let type = 'text';
  if (files.length) type = mediaTypeOf(files[0].mimetype);
  else if (linkUrl) type = 'link';
  const result = run(
    'INSERT INTO posts (author_id, type, body, link_url) VALUES (?,?,?,?)',
    req.user.id, type, body, linkUrl,
  );
  const postId = result.lastInsertRowid;
  files.forEach((f, i) => {
    run('INSERT INTO post_media (post_id, url, media_type, position) VALUES (?,?,?,?)',
      postId, uploadedUrl(f), mediaTypeOf(f.mimetype), i);
  });
  notifyMentions(body, req.user.id, postId);
  res.status(201).json({ post: getPostById(postId, req.user.id) });
}));

router.get('/feed', requireAuth, asyncRoute(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 50);
  const beforeId = req.query.before ? Number(req.query.before) : null;
  const result = listPosts({
    where: '(p.author_id = ? OR p.author_id IN (SELECT followed_id FROM follows WHERE follower_id = ?))',
    params: [req.user.id, req.user.id],
    viewerId: req.user.id, limit, beforeId,
  });
  res.json(result);
}));

router.get('/explore', asyncRoute(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 50);
  const beforeId = req.query.before ? Number(req.query.before) : null;
  const result = listPosts({ viewerId: req.user?.id || 0, limit, beforeId });
  res.json(result);
}));

router.get('/saved', requireAuth, asyncRoute(async (req, res) => {
  const result = listPosts({
    where: 'p.id IN (SELECT post_id FROM saves WHERE user_id = ?)',
    params: [req.user.id], viewerId: req.user.id,
    limit: Math.min(Number(req.query.limit) || 20, 50),
    beforeId: req.query.before ? Number(req.query.before) : null,
  });
  res.json(result);
}));

router.get('/posts/:id', asyncRoute(async (req, res) => {
  const post = getPostById(Number(req.params.id), req.user?.id || 0);
  if (!post) throw notFound('Publicação não encontrada.');
  res.json({ post });
}));

router.patch('/posts/:id', requireAuth, asyncRoute(async (req, res) => {
  const postId = Number(req.params.id);
  getOwnedPost(req, postId);
  const body = str(req.body.body, 5000);
  const linkUrl = req.body.linkUrl !== undefined ? (str(req.body.linkUrl, 2000) || null) : undefined;
  if (!body && linkUrl === undefined) throw badRequest('Nenhum campo para atualizar.');
  if (linkUrl && !/^https?:\/\//i.test(linkUrl)) throw badRequest('Link inválido.');
  run('UPDATE posts SET body = ?, link_url = COALESCE(?, link_url), updated_at = ? WHERE id = ?',
    body, linkUrl ?? null, new Date().toISOString(), postId);
  res.json({ post: getPostById(postId, req.user.id) });
}));

router.delete('/posts/:id', requireAuth, asyncRoute(async (req, res) => {
  const postId = Number(req.params.id);
  getOwnedPost(req, postId);
  run('DELETE FROM posts WHERE id = ?', postId);
  res.json({ ok: true });
}));

router.put('/posts/:id/reaction', requireAuth, asyncRoute(async (req, res) => {
  const postId = Number(req.params.id);
  const reaction = str(req.body.reaction, 10) || 'like';
  if (!REACTIONS.includes(reaction)) throw badRequest('Reacção inválida.');
  const post = get('SELECT * FROM posts WHERE id = ?', postId);
  if (!post) throw notFound('Publicação não encontrada.');
  const existing = get('SELECT reaction FROM likes WHERE user_id = ? AND post_id = ?', req.user.id, postId);
  run(`INSERT INTO likes (user_id, post_id, reaction) VALUES (?,?,?)
       ON CONFLICT(user_id, post_id) DO UPDATE SET reaction = excluded.reaction`,
    req.user.id, postId, reaction);
  if (!existing) notify(post.author_id, req.user.id, 'like', postId);
  res.json({ ok: true, reaction, post: getPostById(postId, req.user.id) });
}));

router.delete('/posts/:id/reaction', requireAuth, asyncRoute(async (req, res) => {
  const postId = Number(req.params.id);
  run('DELETE FROM likes WHERE user_id = ? AND post_id = ?', req.user.id, postId);
  res.json({ ok: true, post: getPostById(postId, req.user.id) });
}));

router.get('/posts/:id/comments', asyncRoute(async (req, res) => {
  const postId = Number(req.params.id);
  if (!get('SELECT id FROM posts WHERE id = ?', postId)) throw notFound('Publicação não encontrada.');
  const comments = query(`${COMMENT_SELECT} WHERE c.post_id = ? ORDER BY c.id ASC LIMIT 200`, postId);
  res.json({ items: comments.map(serializeComment) });
}));

router.post('/posts/:id/comments', requireAuth, asyncRoute(async (req, res) => {
  const postId = Number(req.params.id);
  requireFields(req.body, ['body']);
  const body = str(req.body.body, 1000);
  if (!body) throw badRequest('Comentário vazio.');
  const post = get('SELECT * FROM posts WHERE id = ?', postId);
  if (!post) throw notFound('Publicação não encontrada.');
  let parentId = null;
  if (req.body.parentId) {
    const parent = get('SELECT * FROM comments WHERE id = ? AND post_id = ?', Number(req.body.parentId), postId);
    if (!parent) throw badRequest('Comentário pai inválido.');
    parentId = parent.id;
  }
  const result = run(
    'INSERT INTO comments (post_id, author_id, parent_id, body) VALUES (?,?,?,?)',
    postId, req.user.id, parentId, body,
  );
  notify(post.author_id, req.user.id, 'comment', postId);
  if (parentId) {
    const parent = get('SELECT author_id FROM comments WHERE id = ?', parentId);
    notify(parent.author_id, req.user.id, 'reply', postId);
  }
  notifyMentions(body, req.user.id, postId);
  const comment = get(`${COMMENT_SELECT} WHERE c.id = ?`, result.lastInsertRowid);
  res.status(201).json({ comment: serializeComment(comment) });
}));

router.patch('/comments/:id', requireAuth, asyncRoute(async (req, res) => {
  const comment = get('SELECT * FROM comments WHERE id = ?', Number(req.params.id));
  if (!comment) throw notFound('Comentário não encontrado.');
  if (comment.author_id !== req.user.id && req.user.role === 'user') throw forbidden('Não podes alterar este comentário.');
  const body = str(req.body.body, 1000);
  if (!body) throw badRequest('Comentário vazio.');
  run('UPDATE comments SET body = ? WHERE id = ?', body, comment.id);
  res.json({ ok: true });
}));

router.delete('/comments/:id', requireAuth, asyncRoute(async (req, res) => {
  const comment = get('SELECT * FROM comments WHERE id = ?', Number(req.params.id));
  if (!comment) throw notFound('Comentário não encontrado.');
  if (comment.author_id !== req.user.id && req.user.role === 'user') throw forbidden('Não podes eliminar este comentário.');
  run('DELETE FROM comments WHERE id = ?', comment.id);
  res.json({ ok: true });
}));

router.post('/posts/:id/save', requireAuth, asyncRoute(async (req, res) => {
  const postId = Number(req.params.id);
  if (!get('SELECT id FROM posts WHERE id = ?', postId)) throw notFound('Publicação não encontrada.');
  run('INSERT OR IGNORE INTO saves (user_id, post_id) VALUES (?,?)', req.user.id, postId);
  res.json({ ok: true, savedByMe: true });
}));

router.delete('/posts/:id/save', requireAuth, asyncRoute(async (req, res) => {
  run('DELETE FROM saves WHERE user_id = ? AND post_id = ?', req.user.id, Number(req.params.id));
  res.json({ ok: true, savedByMe: false });
}));

router.post('/posts/:id/share', requireAuth, asyncRoute(async (req, res) => {
  const postId = Number(req.params.id);
  const original = get('SELECT * FROM posts WHERE id = ?', postId);
  if (!original) throw notFound('Publicação não encontrada.');
  const body = str(req.body.body, 1000);
  const result = run(
    "INSERT INTO posts (author_id, type, body, shared_post_id) VALUES (?, 'share', ?, ?)",
    req.user.id, body, postId,
  );
  notify(original.author_id, req.user.id, 'share', postId);
  res.status(201).json({ post: getPostById(result.lastInsertRowid, req.user.id) });
}));

router.post('/posts/:id/report', requireAuth, asyncRoute(async (req, res) => {
  const postId = Number(req.params.id);
  requireFields(req.body, ['reason']);
  if (!get('SELECT id FROM posts WHERE id = ?', postId)) throw notFound('Publicação não encontrada.');
  const reason = str(req.body.reason, 500);
  if (!reason) throw badRequest('Motivo em falta.');
  run('INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES (?,?,?,?)',
    req.user.id, 'post', postId, reason);
  res.status(201).json({ ok: true });
}));

export default router;
