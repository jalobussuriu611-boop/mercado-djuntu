import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { subscribeEvents } from '../events.js';
import { useAuth } from '../auth.jsx';
import Avatar from '../components/Avatar.jsx';
import UserRow from '../components/UserRow.jsx';
import { EmptyState } from './Feed.jsx';

function otherMember(conv, userId) {
  return conv.members.find((m) => m.id !== userId) || conv.members[0];
}

export default function Messages() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [convs, setConvs] = useState(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);

  async function load() {
    const d = await api('/conversations');
    setConvs(d.items);
  }

  useEffect(() => {
    load().catch(() => setConvs([]));
    return subscribeEvents((type) => {
      if (type === 'message') load().catch(() => {});
    });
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

  async function startChat(u) {
    const d = await api('/conversations', { method: 'POST', body: { memberIds: [u.id] } });
    navigate(`/mensagens/${d.conversationId}`);
  }

  return (
    <div className="page">
      <h1 className="page-title">Mensagens</h1>

      <div className="field">
        <input
          className="input"
          placeholder="Nova conversa: pesquisa utilizador..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {results.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {results.map((u) => <UserRow key={u.id} user={u} actionLabel="Conversar" onAction={startChat} />)}
        </div>
      )}

      {convs === null && <div className="spinner" />}
      {convs?.length === 0 && <EmptyState icon="💬" text="Sem conversas. Começa uma nova acima!" />}
      {convs?.map((c) => {
        const other = c.isGroup ? null : otherMember(c, user.id);
        return (
          <Link to={`/mensagens/${c.id}`} key={c.id} className="card conv-row">
            <Avatar user={other} size={44} />
            <div className="who">
              <strong>{c.isGroup ? c.name : other?.displayName}</strong>
              <small>
                {c.lastMessage
                  ? (c.lastMessage.type === 'text' ? c.lastMessage.body : `📎 ${c.lastMessage.type}`)
                  : 'Sem mensagens'}
              </small>
            </div>
            {c.unreadCount > 0 && <span className="nav-badge">{c.unreadCount}</span>}
          </Link>
        );
      })}
    </div>
  );
}
