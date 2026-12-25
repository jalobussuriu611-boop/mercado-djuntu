import { createContext, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import { closeEvents } from './events.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(identity, password) {
    const d = await api('/auth/login', { method: 'POST', body: { identity, password } });
    setToken(d.token);
    setUser(d.user);
  }

  async function register(data) {
    const d = await api('/auth/register', { method: 'POST', body: data });
    setToken(d.token);
    setUser(d.user);
  }

  async function logout() {
    try { await api('/auth/logout', { method: 'POST' }); } catch { /* sessão já inválida */ }
    closeEvents();
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
