import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { CATEGORIES } from './Marketplace.jsx';

export default function ProductForm({ edit }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: '', description: '', price: '', category: 'outros' });
  const [files, setFiles] = useState([]);
  const [shareToFeed, setShareToFeed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!edit) return;
    api(`/products/${id}`)
      .then((d) => {
        const p = d.product;
        setForm({ title: p.title, description: p.description, price: String(p.price), category: p.category });
      })
      .catch((e) => setError(e.message));
  }, [edit, id]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (edit) {
        await api(`/products/${id}`, { method: 'PATCH', body: { ...form, price: Number(form.price) } });
        navigate(`/marketplace/${id}`);
      } else {
        const data = new FormData();
        Object.entries(form).forEach(([k, v]) => data.append(k, v));
        files.forEach((f) => data.append('images', f));
        data.append('shareToFeed', String(shareToFeed));
        const d = await api('/products', { method: 'POST', form: data });
        navigate(`/marketplace/${d.product.id}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1 className="page-title">{edit ? 'Editar anúncio' : 'Novo anúncio'}</h1>
      <form className="card" onSubmit={submit}>
        <div className="field">
          <label>Título *</label>
          <input className="input" value={form.title} onChange={set('title')} required />
        </div>
        <div className="field">
          <label>Descrição</label>
          <textarea className="input" rows={4} value={form.description} onChange={set('description')} />
        </div>
        <div className="field">
          <label>Preço (M$) *</label>
          <input className="input" type="number" min="0" value={form.price} onChange={set('price')} required />
        </div>
        <div className="field">
          <label>Categoria</label>
          <select className="input" value={form.category} onChange={set('category')}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        {!edit && (
          <>
            <div className="field">
              <label>Fotos (até 8)</label>
              <input className="input" type="file" accept="image/*" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} />
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14 }}>
              <input type="checkbox" checked={shareToFeed} onChange={(e) => setShareToFeed(e.target.checked)} />
              Partilhar também no feed
            </label>
          </>
        )}
        {error && <div className="error-box" style={{ marginBottom: 12 }}>{error}</div>}
        <button className="btn" disabled={busy} type="submit">
          {busy ? 'A guardar...' : edit ? 'Guardar alterações' : 'Publicar anúncio'}
        </button>
      </form>
    </div>
  );
}
