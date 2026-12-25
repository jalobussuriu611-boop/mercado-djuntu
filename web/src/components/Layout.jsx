import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import { subscribeEvents } from '../events.js';
import Avatar from './Avatar.jsx';

const links = [
  { to: '/', label: 'Início', icon: '🏠', end: true },
  { to: '/explorar', label: 'Explorar', icon: '🧭' },
  { to: '/marketplace', label: 'Mercado', icon: '🛍️' },
  { to: '/mensagens', label: 'Mensagens', icon: '💬' },
  { to: '/ai', label: 'Bussu AI', icon: '✨' },
  { to: '/notificacoes', label: 'Alertas', icon: '🔔', badge: true },
];

function navClass({ isActive }) {
  return `nav-link${isActive ? ' active' : ''}`;
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const isStaff = ['admin', 'moderator'].includes(user.role);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const d = await api('/notifications');
        if (active) setUnread(d.unreadCount);
      } catch { /* sessão expirada é tratada no auth */ }
    }
    refresh();
    const unsubscribe = subscribeEvents((type) => {
      if (type === 'notification') refresh();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const badge = (link) => link.badge && unread > 0
    ? <span className="nav-badge">{unread > 99 ? '99+' : unread}</span>
    : null;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="logo" onClick={() => navigate('/')}>Bussu<span>Djuntu</span></div>
        <nav>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={navClass}>
              <span className="nav-icon">{l.icon}</span> {l.label} {badge(l)}
            </NavLink>
          ))}
          <NavLink to="/perfil" className={navClass}>
            <span className="nav-icon">👤</span> Perfil
          </NavLink>
          {isStaff && (
            <NavLink to="/admin" className={navClass}>
              <span className="nav-icon">🛡️</span> Administração
            </NavLink>
          )}
        </nav>
        <div className="sidebar-user">
          <Avatar user={user} size={36} />
          <div className="who">
            <strong>{user.displayName}</strong>
            <small>@{user.username}</small>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={logout}>Sair</button>
        </div>
      </aside>

      <main className="content">{children}</main>

      <nav className="bottom-nav">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className={navClass}>
            <span className="nav-icon">{l.icon}</span> {l.label} {badge(l)}
          </NavLink>
        ))}
        <NavLink to="/perfil" className={navClass}>
          <span className="nav-icon">👤</span> Perfil
        </NavLink>
        {isStaff && (
          <NavLink to="/admin" className={navClass}>
            <span className="nav-icon">🛡️</span> Admin
          </NavLink>
        )}
      </nav>
    </div>
  );
}
