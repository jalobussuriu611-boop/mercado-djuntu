import { useState } from 'react';
import { useAuth } from '../auth.jsx';

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ username: '', email: '', password: '', identity: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'login') await login(form.identity, form.password);
      else await register(form);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="logo">Bussu<span>Djuntu</span></div>
        <p className="tagline">Rede social + marketplace + comunidade digital</p>
        <div className="auth-tabs">
          <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Entrar</button>
          <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Criar conta</button>
        </div>
        <form onSubmit={submit}>
          {mode === 'login' ? (
            <div className="field">
              <label>Email ou utilizador</label>
              <input value={form.identity} onChange={set('identity')} required autoComplete="username" />
            </div>
          ) : (
            <>
              <div className="field">
                <label>Utilizador</label>
                <input value={form.username} onChange={set('username')} required minLength={3} maxLength={20} autoComplete="username" />
              </div>
              <div className="field">
                <label>Email</label>
                <input type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
              </div>
            </>
          )}
          <div className="field">
            <label>Password</label>
            <input type="password" value={form.password} onChange={set('password')} required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </div>
          {error && <div className="error-box" style={{ marginBottom: 14 }}>{error}</div>}
          <button className="btn btn-block" disabled={busy} type="submit">
            {busy ? 'Aguarde...' : mode === 'login' ? 'Entrar' : 'Criar conta'}
          </button>
        </form>
      </div>
    </div>
  );
}
