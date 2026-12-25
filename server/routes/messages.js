import { Router } from 'express';
import { get, query, run } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadMedia, uploadedUrl, mediaTypeOf } from '../middleware/upload.js';
import { publicUser } from '../utils/serializers.js';
import { notify } from '../services/notifications.js';
import { emitToUsers } from '../services/events.js';
import { badRequest, forbidden, notFound, requireFields, str, asyncRoute } from '../utils/http.js';

const router = Router();

function isMember(convId, userId) {
  return get('SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?', convId, userId);
}

const MESSAGE_SELECT = `
  SELECT m.*, u.username AS sender_username, u.display_name AS sender_display_name,
    u.avatar_url AS sender_avatar_url, u.verified AS sender_verified
  FROM messages m JOIN users u ON u.id = m.sender_id`;

function serializeMessage(m) {
  return {
    id: m.id,
    conversationId: m.conversation_id,
    type: m.type,
    body: m.body,
    mediaUrl: m.media_url,
    sharedPostId: m.shared_post_id,
    createdAt: m.created_at,
    sender: publicUser({
      id: m.sender_id,
      username: m.sender_username,
      display_name: m.sender_display_name,
      avatar_url: m.sender_avatar_url,
      verified: m.sender_verified,
    }),
  };
}

router.get('/conversations', requireAuth, asyncRoute(async (req, res) => {
  const convs = query(
    `SELECT c.*, cm.last_read_at FROM conversations c
     JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = ?
     ORDER BY c.id DESC`,
    req.user.id,
  );
  const items = [];
  for (const c of convs) {
    const members = query(
      'SELECT u.* FROM conversation_members cm JOIN users u ON u.id = cm.user_id WHERE cm.conversation_id = ?',
      c.id,
    );
    const last = get(`${MESSAGE_SELECT} WHERE m.conversation_id = ? ORDER BY m.id DESC LIMIT 1`, c.id);
    const unread = get(
      "SELECT COUNT(*) AS c FROM messages WHERE conversation_id = ? AND sender_id <> ? AND created_at > COALESCE(?, '')",
      c.id, req.user.id, c.last_read_at,
    );
    items.push({
      id: c.id,
      isGroup: !!c.is_group,
      name: c.name,
      members: members.map(publicUser),
      lastMessage: last ? serializeMessage(last) : null,
      unreadCount: Number(unread.c),
    });
  }
  res.json({ items });
}));

router.post('/conversations', requireAuth, asyncRoute(async (req, res) => {
  requireFields(req.body, ['memberIds']);
  if (!Array.isArray(req.body.memberIds)) throw badRequest('memberIds deve ser uma lista.');
  const memberIds = [...new Set(req.body.memberIds.map(Number))].filter((id) => id !== req.user.id);
  if (!memberIds.length) throw badRequest('Indica pelo menos um membro.');
  for (const id of memberIds) {
    if (!get('SELECT id FROM users WHERE id = ?', id)) throw notFound(`Utilizador ${id} não encontrado.`);
  }
  const isGroup = !!req.body.isGroup || memberIds.length > 1;
  if (!isGroup) {
    const existing = get(
      `SELECT c.id FROM conversations c
       WHERE c.is_group = 0
         AND (SELECT COUNT(*) FROM conversation_members WHERE conversation_id = c.id) = 2
         AND EXISTS (SELECT 1 FROM conversation_members WHERE conversation_id = c.id AND user_id = ?)
         AND EXISTS (SELECT 1 FROM conversation_members WHERE conversation_id = c.id AND user_id = ?)`,
      req.user.id, memberIds[0],
    );
    if (existing) return res.json({ conversationId: existing.id, existing: true });
  }
  const result = run(
    'INSERT INTO conversations (is_group, name) VALUES (?,?)',
    isGroup ? 1 : 0, isGroup ? (str(req.body.name, 80) || null) : null,
  );
  const convId = result.lastInsertRowid;
  for (const id of [req.user.id, ...memberIds]) {
    run('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?,?)', convId, id);
  }
  res.status(201).json({ conversationId: convId, existing: false });
}));

router.get('/conversations/:id/messages', requireAuth, asyncRoute(async (req, res) => {
  const convId = Number(req.params.id);
  if (!isMember(convId, req.user.id)) throw forbidden();
  const beforeId = req.query.before ? Number(req.query.before) : null;
  const limit = Math.min(Number(req.query.limit) || 50, 100);
  const messages = beforeId
    ? query(`${MESSAGE_SELECT} WHERE m.conversation_id = ? AND m.id < ? ORDER BY m.id DESC LIMIT ?`, convId, beforeId, limit)
    : query(`${MESSAGE_SELECT} WHERE m.conversation_id = ? ORDER BY m.id DESC LIMIT ?`, convId, limit);
  res.json({ items: messages.reverse().map(serializeMessage) });
}));

router.post('/conversations/:id/messages', requireAuth, uploadMedia.single('file'), asyncRoute(async (req, res) => {
  const convId = Number(req.params.id);
  if (!isMember(convId, req.user.id)) throw forbidden();
  const body = str(req.body.body, 4000);
  const sharedPostId = req.body.sharedPostId ? Number(req.body.sharedPostId) : null;
  let type = 'text';
  let mediaUrl = null;
  if (req.file) {
    type = mediaTypeOf(req.file.mimetype);
    mediaUrl = uploadedUrl(req.file);
  } else if (sharedPostId) {
    type = 'share';
  }
  if (!body && !mediaUrl && !sharedPostId) throw badRequest('Mensagem vazia.');
  const result = run(
    'INSERT INTO messages (conversation_id, sender_id, type, body, media_url, shared_post_id) VALUES (?,?,?,?,?,?)',
    convId, req.user.id, type, body, mediaUrl, sharedPostId,
  );
  const message = get(`${MESSAGE_SELECT} WHERE m.id = ?`, result.lastInsertRowid);
  const members = query('SELECT user_id FROM conversation_members WHERE conversation_id = ?', convId).map((m) => m.user_id);
  for (const id of members) {
    if (id !== req.user.id) notify(id, req.user.id, 'message');
  }
  emitToUsers(members, 'message', { conversationId: convId, message: serializeMessage(message) });
  res.status(201).json({ message: serializeMessage(message) });
}));

router.post('/conversations/:id/read', requireAuth, asyncRoute(async (req, res) => {
  const convId = Number(req.params.id);
  if (!isMember(convId, req.user.id)) throw forbidden();
  run(
    'UPDATE conversation_members SET last_read_at = ? WHERE conversation_id = ? AND user_id = ?',
    new Date().toISOString(), convId, req.user.id,
  );
  res.json({ ok: true });
}));

export default router;
