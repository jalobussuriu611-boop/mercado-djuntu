import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';

export default function UserRow({ user, actionLabel, onAction }) {
  return (
    <div className="card user-row">
      <Link to={`/perfil/${user.username}`}><Avatar user={user} size={40} /></Link>
      <div className="who">
        <strong>{user.displayName} {user.verified ? '✓' : ''}</strong>
        <small>@{user.username}</small>
      </div>
      {onAction && (
        <button className="btn btn-sm" onClick={() => onAction(user)}>{actionLabel || 'Seguir'}</button>
      )}
    </div>
  );
}
