export function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    bio: u.bio,
    avatarUrl: u.avatar_url,
    coverUrl: u.cover_url,
    verified: !!u.verified,
    isPrivate: !!u.is_private,
    showOnline: !!u.show_online,
    online: !!u.online,
    lastSeen: u.last_seen,
    createdAt: u.created_at,
  };
}

export function selfUser(u) {
  return { ...publicUser(u), email: u.email, role: u.role };
}
