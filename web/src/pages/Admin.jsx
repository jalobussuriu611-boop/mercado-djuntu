import { useEffect, useState } from 'react';
import { api, timeAgo } from '../api.js';
import { useAuth } from '../auth.jsx';
import Avatar from '../components/Avatar.jsx';
import { EmptyState } from './Feed.jsx';

export default function Admin() {
  const { user } = useAuth();
  const [tab, setTab] = useState('reports');
  const isStaff = ['admin', 'moderator'].includes(user.role);

  if (!isStaff) {
    return <div className="page"><div className="error-box">Acesso restrito à equipa de moderação.</div></div>;
  }

  return (
    <div className="page page-wide">
      <h1 className="page-title">🛡️ Administração</h1>
      <div className="auth-tabs">
        {[['reports', 'Denúncias'], ['users', 'Utilizadores'], ['logs', 'Registos']].map(([id, label]) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {tab === 'reports' && <AdminReports />}
      {tab === 'users' && <AdminUsers />}
      {tab === 'logs' && <AdminLogs />}
    </div>
  );
}

function AdminReports() {
  const [items, setItems] = useState(null);

  async function load() {
    const d = await api('/admin/reports');
    setItems(d.items);
  }

  useEffect(() => { load().catch(() => setItems([])); }, []);

  async function setStatus(id, status) {
    await api(`/admin/reports/${id}`, { method: 'PATCH', body: { status } });
    load();
  }

  async function deletePost(postId) {
    if (!confirm('Eliminar esta publicação?')) return;
    await api(`/admin/posts/${postId}`, { method: 'DELETE' });
    load();
  }

  if (!items) return <div className="spinner" />;
  return (
    <div className="page">
      {items.length === 0 && <EmptyState icon="✅" text="Sem denúncias por resolver." />}
      {items.map((r) => (
        <div className="card" key={r.id}>
          <p><strong>Denúncia #{r.id}</strong> · <span className="badge-soon">{r.status}</span></p>
          <p style={{ marginTop: 6 }}>Motivo: {r.reason} <small style={{ color: 'var(--muted)' }}>· {r.targetType} #{r.targetId} · por @{r.reporter?.username}</small></p>
          {r.target?.body && <p className="post-body" style={{ marginTop: 6 }}>“{r.target.body}”</p>}
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            {r.targetType === 'post' && r.target && (
              <button className="btn btn-ghost btn-sm" onClick={() => deletePost(r.target.id)}>Eliminar publicação</button>
            )}
            {r.status !== 'resolved' && <button className="btn btn-sm" onClick={() => setStatus(r.id, 'resolved')}>Resolver</button>}
            {r.status !== 'dismissed' && <button className="btn btn-ghost btn-sm" onClick={() => setStatus(r.id, 'dismissed')}>Arquivar</button>}
          </div>
        </div>
      ))}
    </div>
  );
}

function AdminUsers() {
  const [items, setItems] = useState(null);
  const [search, setSearch] = useState('');

  async function load() {
    const d = await api(`/admin/users${search ? `?search=${encodeURIComponent(search)}` : ''}`);
    setItems(d.items);
  }

  useEffect(() => {
    const timer = setTimeout(() => load().catch(() => setItems([])), 250);
    return () => clearTimeout(timer);
  }, [search]);

  async function update(id, body) {
    try {
      await api(`/admin/users/${id}`, { method: 'PATCH', body });
      load();
    } catch (e) {
      alert(e.message);
    }
  }

  return (
    <div className="page">
      <input className="input" placeholder="Pesquisar utilizador ou email..." value={search} onChange={(e) => setSearch(e.target.value)} />
      {items?.map((u) => (
        <div className="card user-row" key={u.id}>
          <Avatar user={u} size={40} />
          <div className="who">
            <strong>{u.displayName} {u.verified ? '✓' : ''}</strong>
            <small>@{u.username} · {u.email} · {u.role}</small>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => update(u.id, { verified: !u.verified })}>
            {u.verified ? 'Remover ✓' : 'Verificar'}
          </button>
          {u.role !== 'admin' && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => update(u.id, { role: u.role === 'moderator' ? 'user' : 'moderator' })}
            >
              {u.role === 'moderator' ? 'Rebaixar' : 'Moderador'}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function AdminLogs() {
  const [items, setItems] = useState(null);

  useEffect(() => {
    api('/admin/logs').then((d) => setItems(d.items)).catch(() => setItems([]));
  }, []);

  if (!items) return <div className="spinner" />;
  return (
    <div className="page">
      {items.length === 0 && <EmptyState icon="📋" text="Sem registos de auditoria." />}
      {items.map((l) => (
        <div className="card" key={l.id}>
          <strong>{l.action}</strong>
          <small style={{ color: 'var(--muted)', display: 'block' }}>
            por {l.admin} · {timeAgo(l.createdAt)}{l.target ? ` · ${l.target}` : ''}{l.details ? ` · ${l.details}` : ''}
          </small>
        </div>
      ))}
    </div>
  );
}
