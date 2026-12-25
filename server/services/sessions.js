import crypto from 'node:crypto';
import { get, run } from '../db/index.js';
import { config } from '../config.js';

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + config.sessionTtlDays * 86400000).toISOString();
  run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)', hashToken(token), userId, expiresAt);
  return { token, expiresAt };
}

export function getSessionUser(token) {
  if (!token) return null;
  const row = get(
    `SELECT u.*, s.id AS session_id, s.expires_at AS session_expires
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
    hashToken(token),
  );
  if (!row) return null;
  if (new Date(row.session_expires).getTime() < Date.now()) {
    run('DELETE FROM sessions WHERE id = ?', row.session_id);
    return null;
  }
  run('UPDATE users SET online = 1, last_seen = ? WHERE id = ?', new Date().toISOString(), row.id);
  return row;
}

export function destroySession(token) {
  if (token) run('DELETE FROM sessions WHERE token_hash = ?', hashToken(token));
}

export function destroyUserSessions(userId) {
  run('DELETE FROM sessions WHERE user_id = ?', userId);
}
