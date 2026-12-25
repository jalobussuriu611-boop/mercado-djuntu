import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Avatar from '../components/Avatar.jsx';
import PostCard from '../components/PostCard.jsx';
import { EmptyState } from './Feed.jsx';

export default function Profile({ me }) {
  const { username } = useParams();
  const { user: currentUser, setUser } = useAuth();
  const targetUsername = me ? currentUser.username : username;
  const [data, setData] = useState(null);
  const [posts, setPosts] = useState([]);
  const [error, setError] = useState('');

  async function load() {
    try {
      const [profile, userPosts] = await Promise.all([
        api(`/users/${targetUsername}`),
        api(`/users/${targetUsername}/posts`),
      ]);
      setData(profile);
      setPosts(userPosts.items);
      if (me && profile.user) setUser((u) => ({ ...u, ...profile.user, email: u.email, role: u.role }));
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => { setData(null); setError(''); load(); }, [targetUsername]);

  async function toggleFollow() {
    const rel = data.relationship;
    await api(`/users/${data.user.id}/follow`, { method: rel.isFollowing ? 'DELETE' : 'POST' });
    await load();
  }

  if (error) return <div className="page"><div className="error-box">{error}</div></div>;
  if (!data) return <div className="spinner" />;

  const { user, stats, relationship } = data;
  const upsert = (updated) => setPosts((ps) => ps.map((p) => (p.id === updated.id ? updated : p)));

  return (
    <div className="page">
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="profile-cover" style={user.coverUrl ? { backgroundImage: `url(${user.coverUrl})` } : undefined} />
        <div className="profile-head">
          <Avatar user={user} size={84} />
          {!relationship.isOwner && (
            <button className="btn btn-sm" style={{ marginLeft: 'auto', marginBottom: 8 }} onClick={toggleFollow}>
              {relationship.isFollowing ? 'Deixar de seguir' : 'Seguir'}
            </button>
          )}
        </div>
        <div className="profile-info">
          <div>
            <h1 style={{ fontSize: 22 }}>{user.displayName} {user.verified ? '✓' : ''}</h1>
            <small style={{ color: 'var(--muted)' }}>@{user.username}{user.isPrivate ? ' · Conta privada' : ''}</small>
          </div>
          {user.bio && <p>{user.bio}</p>}
          <div className="profile-stats">
            <span><strong>{stats.posts}</strong> publicações</span>
            <span><strong>{stats.followers}</strong> seguidores</span>
            <span><strong>{stats.following}</strong> a seguir</span>
          </div>
        </div>
      </div>

      {posts.length === 0 && <EmptyState icon="📝" text="Ainda não há publicações." />}
      {posts.map((p) => <PostCard key={p.id} post={p} onChanged={upsert} />)}
    </div>
  );
}
