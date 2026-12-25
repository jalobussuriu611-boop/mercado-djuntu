import { run } from '../db/index.js';
import { emitToUsers } from './events.js';

export function notify(userId, actorId, type, postId = null) {
  if (!userId || Number(userId) === Number(actorId)) return;
  const result = run(
    'INSERT INTO notifications (user_id, actor_id, type, post_id) VALUES (?,?,?,?)',
    userId, actorId, type, postId,
  );
  emitToUsers([userId], 'notification', { id: result.lastInsertRowid, type, postId, actorId });
}
