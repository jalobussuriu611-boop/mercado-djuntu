export default function Avatar({ user, size = 40 }) {
  if (user?.avatarUrl) {
    return <img className="avatar" style={{ width: size, height: size }} src={user.avatarUrl} alt={user.username} />;
  }
  const initial = (user?.displayName || user?.username || '?')[0].toUpperCase();
  return (
    <div
      className="avatar avatar-fallback"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      {initial}
    </div>
  );
}
