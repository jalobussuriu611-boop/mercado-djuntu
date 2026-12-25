import { get, query } from '../db/index.js';
import { publicUser } from '../utils/serializers.js';

const AUTHOR_COLUMNS = `
  u.username AS author_username, u.display_name AS author_display_name, u.bio AS author_bio,
  u.avatar_url AS author_avatar_url, u.cover_url AS author_cover_url, u.verified AS author_verified,
  u.is_private AS author_is_private, u.online AS author_online, u.last_seen AS author_last_seen,
  u.created_at AS author_created_at`;

function authorFromRow(p) {
  return publicUser({
    id: p.author_id,
    username: p.author_username,
    display_name: p.author_display_name,
    bio: p.author_bio,
    avatar_url: p.author_avatar_url,
    cover_url: p.author_cover_url,
    verified: p.author_verified,
    is_private: p.author_is_private,
    online: p.author_online,
    last_seen: p.author_last_seen,
    created_at: p.author_created_at,
  });
}

// Visibilidade: esconde bloqueios, silêncios e contas privadas para não seguidores.
export function visibilityClause(viewerId) {
  return {
    sql: `(NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ? AND b.blocked_id = p.author_id) OR (b.blocker_id = p.author_id AND b.blocked_id = ?)))
      AND (NOT EXISTS (SELECT 1 FROM mutes m WHERE m.muter_id = ? AND m.muted_id = p.author_id))
      AND (u.is_private = 0 OR p.author_id = ? OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.followed_id = p.author_id))`,
    params: [viewerId, viewerId, viewerId, viewerId, viewerId],
  };
}

export function serializePost(p, mediaByPost) {
  return {
    id: p.id,
    type: p.type,
    body: p.body,
    linkUrl: p.link_url,
    sharedPostId: p.shared_post_id,
    productId: p.product_id,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
    author: authorFromRow(p),
    media: mediaByPost.get(p.id) || [],
    likeCount: Number(p.like_count || 0),
    commentCount: Number(p.comment_count || 0),
    myReaction: p.my_reaction || null,
    savedByMe: !!p.saved_by_me,
  };
}

const BASE_SELECT = `
  SELECT p.*, ${AUTHOR_COLUMNS},
    (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count,
    (SELECT reaction FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) AS my_reaction,
    EXISTS(SELECT 1 FROM saves s WHERE s.post_id = p.id AND s.user_id = ?) AS saved_by_me
  FROM posts p JOIN users u ON u.id = p.author_id`;

function attachMedia(rows) {
  const ids = rows.map((r) => r.id);
  const mediaByPost = new Map();
  if (ids.length) {
    const marks = ids.map(() => '?').join(',');
    const media = query(`SELECT * FROM post_media WHERE post_id IN (${marks}) ORDER BY position, id`, ...ids);
    for (const m of media) {
      if (!mediaByPost.has(m.post_id)) mediaByPost.set(m.post_id, []);
      mediaByPost.get(m.post_id).push({ id: m.id, url: m.url, type: m.media_type, position: m.position });
    }
  }
  return mediaByPost;
}

export function listPosts({ where = '', params = [], viewerId, limit = 20, beforeId = null }) {
  const vis = visibilityClause(viewerId);
  const conditions = [];
  if (where) conditions.push(where);
  conditions.push(vis.sql);
  if (beforeId) conditions.push('p.id < ?');
  const allParams = [viewerId, viewerId, ...params, ...vis.params];
  if (beforeId) allParams.push(beforeId);
  const rows = query(
    `${BASE_SELECT} WHERE ${conditions.join(' AND ')} ORDER BY p.id DESC LIMIT ?`,
    ...allParams, limit + 1,
  );
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const mediaByPost = attachMedia(page);
  return {
    items: page.map((p) => serializePost(p, mediaByPost)),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}

export function getPostById(postId, viewerId) {
  const vis = visibilityClause(viewerId);
  const row = get(
    `${BASE_SELECT} WHERE p.id = ? AND ${vis.sql}`,
    viewerId, viewerId, postId, ...vis.params,
  );
  if (!row) return null;
  const mediaByPost = attachMedia([row]);
  return serializePost(row, mediaByPost);
}
