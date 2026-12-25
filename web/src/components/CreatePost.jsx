import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Avatar from './Avatar.jsx';

export default function CreatePost({ onPosted }) {
  const { user } = useAuth();
  const [body, setBody] = useState('');
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!body.trim() && !files.length) return;
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('body', body);
      files.forEach((f) => form.append('media', f));
      const d = await api('/posts', { method: 'POST', form });
      setBody('');
      setFiles([]);
      e.target.reset();
      onPosted(d.post);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="post-header">
        <Avatar user={user} />
        <div className="who"><strong>Criar publicação</strong></div>
      </div>
      <div className="field">
        <textarea
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Partilha algo com a comunidade..."
        />
      </div>
      {error && <div className="error-box" style={{ marginBottom: 10 }}>{error}</div>}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
          📷 Fotos / vídeos
          <input
            type="file"
            accept="image/*,video/*,audio/*"
            multiple
            hidden
            onChange={(e) => setFiles(Array.from(e.target.files || []))}
          />
        </label>
        {files.length > 0 && <small style={{ color: 'var(--muted)' }}>{files.length} ficheiro(s)</small>}
        <button className="btn btn-sm" type="submit" disabled={busy} style={{ marginLeft: 'auto' }}>
          {busy ? 'A publicar...' : 'Publicar'}
        </button>
      </div>
    </form>
  );
}
