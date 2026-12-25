import { Router } from 'express';
import { get, query, run } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadMedia, uploadedUrl, mediaTypeOf } from '../middleware/upload.js';
import { publicUser } from '../utils/serializers.js';
import { badRequest, forbidden, notFound, asyncRoute } from '../utils/http.js';

const router = Router();
const STORY_TTL_MS = 24 * 3600000;

const STORY_SELECT = `
  SELECT s.*, u.username AS author_username, u.display_name AS author_display_name,
    u.avatar_url AS author_avatar_url, u.verified AS author_verified,
    (SELECT COUNT(*) FROM story_views v WHERE v.story_id = s.id) AS view_count,
    EXISTS(SELECT 1 FROM story_views v WHERE v.story_id = s.id AND v.user_id = ?) AS viewed_by_me
  FROM stories s JOIN users u ON u.id = s.author_id`;

function serializeStory(s) {
  return {
    id: s.id,
    mediaUrl: s.media_url,
    mediaType: s.media_type,
    expiresAt: s.expires_at,
    createdAt: s.created_at,
    viewCount: Number(s.view_count || 0),
    viewedByMe: !!s.viewed_by_me,
    author: publicUser({
      id: s.author_id,
      username: s.author_username,
      display_name: s.author_display_name,
      avatar_url: s.author_avatar_url,
      verified: s.author_verified,
    }),
  };
}

router.post('/', requireAuth, uploadMedia.single('file'), asyncRoute(async (req, res) => {
  if (!req.file) throw badRequest('Foto ou vídeo é obrigatório.');
  const mediaType = mediaTypeOf(req.file.mimetype);
  if (mediaType === 'audio') throw badRequest('Stories aceitam apenas imagens ou vídeos.');
  const expiresAt = new Date(Date.now() + STORY_TTL_MS).toISOString();
  const result = run(
    'INSERT INTO stories (author_id, media_url, media_type, expires_at) VALUES (?,?,?,?)',
    req.user.id, uploadedUrl(req.file), mediaType, expiresAt,
  );
  const story = get(`${STORY_SELECT} WHERE s.id = ?`, req.user.id, result.lastInsertRowid);
  res.status(201).json({ story: serializeStory(story) });
}));

router.get('/', requireAuth, asyncRoute(async (req, res) => {
  const stories = query(
    `${STORY_SELECT}
     WHERE s.expires_at > ?
       AND (s.author_id = ? OR s.author_id IN (SELECT followed_id FROM follows WHERE follower_id = ?))
     ORDER BY s.id DESC`,
    req.user.id, new Date().toISOString(), req.user.id, req.user.id,
  );
  res.json({ items: stories.map(serializeStory) });
}));

router.post('/:id/view', requireAuth, asyncRoute(async (req, res) => {
  const story = get('SELECT * FROM stories WHERE id = ?', Number(req.params.id));
  if (!story) throw notFound('Story não encontrado.');
  if (story.author_id !== req.user.id) {
    run('INSERT OR IGNORE INTO story_views (story_id, user_id) VALUES (?,?)', story.id, req.user.id);
  }
  res.json({ ok: true });
}));

router.get('/:id/views', requireAuth, asyncRoute(async (req, res) => {
  const story = get('SELECT * FROM stories WHERE id = ?', Number(req.params.id));
  if (!story) throw notFound('Story não encontrado.');
  if (story.author_id !== req.user.id && !['admin', 'moderator'].includes(req.user.role)) throw forbidden();
  const viewers = query(
    `SELECT u.*, v.viewed_at FROM story_views v JOIN users u ON u.id = v.user_id
     WHERE v.story_id = ? ORDER BY v.viewed_at DESC`,
    story.id,
  );
  res.json({ items: viewers.map((v) => ({ ...publicUser(v), viewedAt: v.viewed_at })) });
}));

router.delete('/:id', requireAuth, asyncRoute(async (req, res) => {
  const story = get('SELECT * FROM stories WHERE id = ?', Number(req.params.id));
  if (!story) throw notFound('Story não encontrado.');
  if (story.author_id !== req.user.id && req.user.role === 'user') throw forbidden();
  run('DELETE FROM stories WHERE id = ?', story.id);
  res.json({ ok: true });
}));

export default router;
