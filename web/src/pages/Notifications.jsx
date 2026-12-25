import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, timeAgo } from '../api.js';
import { subscribeEvents } from '../events.js';
import Avatar from '../components/Avatar.jsx';
import { EmptyState } from './Feed.jsx';

const ICONS = { follow: '➕', like: '❤️', comment: '💬', reply: '↩️', mention: '@', share: '🔁' };
const TEXTS = {
  follow: 'começou a seguir-te',
  like: 'reagiu à tua publicação',
  comment: 'comentou na tua publicação',
  reply: 'respondeu ao teu comentário',
  mention: 'mencionou-te',
  share: 'partilhou a tua publicação',
};

export default function Notifications() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  async function load() {
    try {
      setData(await api('/notifications'));
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    load();
    return subscribeEvents((type) => {
      if (type === 'notification') load().catch(() => {});
    });
  }, []);

  async function markAllRead() {
    await api('/notifications/read-all', { method: 'POST' });
    await load();
  }

  if (error) return <div className="page"><div className="error-box">{error}</div></div>;
  if (!data) return <div className="spinner" />;

  return (
    <div className="page">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h1 className="page-title">Notificações {data.unreadCount > 0 && `(${data.unreadCount})`}</h1>
        {data.unreadCount > 0 && <button className="btn btn-ghost btn-sm" onClick={markAllRead}>Marcar como lidas</button>}
      </div>
      {data.items.length === 0 && <EmptyState icon="🔔" text="Sem notificações por enquanto." />}
      {data.items.map((n) => (
        <div key={n.id} className={`card notif${n.readAt ? '' : ' unread'}`}>
          <div className="notif-icon">{ICONS[n.type] || '🔔'}</div>
          {n.actor ? <Avatar user={n.actor} size={36} /> : null}
          <div>
            <p>
              {n.actor && <Link to={`/perfil/${n.actor.username}`} style={{ color: 'inherit' }}><strong>{n.actor.displayName}</strong></Link>}{' '}
              {TEXTS[n.type] || n.type}
            </p>
            <small>{timeAgo(n.createdAt)}</small>
          </div>
        </div>
      ))}
    </div>
  );
}
