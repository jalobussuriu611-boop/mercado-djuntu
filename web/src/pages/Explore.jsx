import { useEffect, useState } from 'react';
import { api } from '../api.js';
import PostCard from '../components/PostCard.jsx';
import UserRow from '../components/UserRow.jsx';
import { EmptyState } from './Feed.jsx';

export default function Explore() {
  const [posts, setPosts] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [suggestions, setSuggestions] = useState([]);

  async function load(before) {
    const d = await api(`/explore${before ? `?before=${before}` : ''}`);
    setPosts((p) => (before ? [...p, ...d.items] : d.items));
    setCursor(d.nextCursor);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message)).finally(() => setLoading(false));
    api('/users/suggestions').then((d) => setSuggestions(d.items)).catch(() => {});
  }, []);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return undefined;
    }
    const timer = setTimeout(() => {
      api(`/users/search?q=${encodeURIComponent(query)}`)
        .then((d) => setResults(d.items))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  async function follow(u) {
    try {
      await api(`/users/${u.id}/follow`, { method: 'POST' });
      setSuggestions((s) => s.filter((x) => x.id !== u.id));
    } catch (e) {
      setError(e.message);
    }
  }

  const upsert = (updated) => setPosts((ps) => ps.map((p) => (p.id === updated.id ? updated : p)));

  return (
    <div className="page">
      <h1 className="page-title">Explorar</h1>

      <div className="field">
        <input
          className="input"
          placeholder="Pesquisar pessoas por nome ou utilizador..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {results.length > 0 && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong>Pessoas</strong>
          {results.map((u) => <UserRow key={u.id} user={u} onAction={follow} />)}
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong>Sugestões para ti</strong>
          {suggestions.map((u) => <UserRow key={u.id} user={u} onAction={follow} />)}
        </div>
      )}

      {error && <div className="error-box">{error}</div>}
      {loading && <div className="spinner" />}
      {!loading && posts.length === 0 && !error && <EmptyState icon="🧭" text="Ainda não há conteúdo público para explorar." />}
      {posts.map((p) => <PostCard key={p.id} post={p} onChanged={upsert} />)}
      {cursor && <button className="btn btn-ghost load-more" onClick={() => load(cursor)}>Carregar mais</button>}
    </div>
  );
}
