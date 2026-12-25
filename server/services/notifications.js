import { run } from '../db/index.js';

export function notify(userId, actorId, type, postId = null) {
  if (!userId || Number(userId) === Number(actorId)) return;
  run(
    'INSERT INTO notifications (user_id, actor_id, type, post_id) VALUES (?,?,?,?)',
    userId, actorId, type, postId,
  );
}
