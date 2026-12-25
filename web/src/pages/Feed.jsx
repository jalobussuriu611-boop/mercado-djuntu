import { useEffect, useState } from 'react';
import { api } from '../api.js';
import CreatePost from '../components/CreatePost.jsx';
import PostCard from '../components/PostCard.jsx';
import StoriesBar from '../components/StoriesBar.jsx';

export function EmptyState({ icon = '📭', text }) {
  return <div className="empty-state"><div className="big">{icon}</div><p>{text}</p></div>;
}

export default function Feed() {
  const [posts, setPosts] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load(before) {
    const d = await api(`/feed${before ? `?before=${before}` : ''}`);
    setPosts((p) => (before ? [...p, ...d.items] : d.items));
    setCursor(d.nextCursor);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const upsert = (updated) => setPosts((ps) => ps.map((p) => (p.id === updated.id ? updated : p)));
  const prepend = (post) => setPosts((ps) => [post, ...ps]);

  return (
    <div className="page">
      <h1 className="page-title">Início</h1>
      <StoriesBar />
      <CreatePost onPosted={prepend} />
      {error && <div className="error-box">{error}</div>}
      {loading && <div className="spinner" />}
      {!loading && posts.length === 0 && !error && (
        <EmptyState text="O teu feed está vazio. Segue pessoas no Explorar ou publica a primeira coisa!" />
      )}
      {posts.map((p) => <PostCard key={p.id} post={p} onChanged={upsert} />)}
      {cursor && <button className="btn btn-ghost load-more" onClick={() => load(cursor)}>Carregar mais</button>}
    </div>
  );
}
