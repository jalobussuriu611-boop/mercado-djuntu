import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

export default function ProductDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [mainImage, setMainImage] = useState(0);
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');

  async function load() {
    try {
      setData(await api(`/products/${id}`));
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => { load(); }, [id]);

  if (error) return <div className="page"><div className="error-box">{error}</div></div>;
  if (!data) return <div className="spinner" />;

  const { product, ratings } = data;
  const isOwner = product.seller.id === user.id;

  async function toggleSave() {
    await api(`/products/${product.id}/save`, { method: product.savedByMe ? 'DELETE' : 'POST' });
    load();
  }

  async function submitRating(e) {
    e.preventDefault();
    try {
      await api(`/products/${product.id}/rating`, { method: 'PUT', body: { rating: Number(rating), review } });
      setReview('');
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function contact() {
    const d = await api(`/products/${product.id}/contact`, { method: 'POST', body: {} });
    navigate(`/mensagens/${d.conversationId}`);
  }

  async function remove() {
    if (!confirm('Eliminar este anúncio?')) return;
    await api(`/products/${product.id}`, { method: 'DELETE' });
    navigate('/marketplace');
  }

  return (
    <div className="page">
      <Link to="/marketplace" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }}>‹ Marketplace</Link>

      <div className="card">
        {product.images.length > 0 && (
          <>
            <img className="product-main-img" src={product.images[mainImage].url} alt={product.title} />
            {product.images.length > 1 && (
              <div className="product-thumbs">
                {product.images.map((img, i) => (
                  <img
                    key={img.id}
                    src={img.url}
                    alt=""
                    className={i === mainImage ? 'active' : ''}
                    onClick={() => setMainImage(i)}
                  />
                ))}
              </div>
            )}
          </>
        )}
        <h1 style={{ fontSize: 22, marginTop: 12 }}>{product.title}</h1>
        <div className="price big-price">{Number(product.price).toLocaleString('pt-PT')} M$</div>
        {product.description && <p style={{ marginTop: 8 }}>{product.description}</p>}
        <small style={{ color: 'var(--muted)', display: 'block', marginTop: 8 }}>
          <Link to={`/perfil/${product.seller.username}`} style={{ color: 'inherit' }}>@{product.seller.username}</Link>
          {' · '}{product.category}{product.ratingCount > 0 ? ` · ★ ${product.ratingAvg} (${product.ratingCount})` : ''}
        </small>
        <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
          {!isOwner && <button className="btn btn-sm" onClick={contact}>💬 Contactar vendedor</button>}
          <button className="btn btn-ghost btn-sm" onClick={toggleSave}>
            {product.savedByMe ? '🔖 Guardado' : '🔖 Guardar'}
          </button>
          {isOwner && <Link to={`/marketplace/${product.id}/editar`} className="btn btn-ghost btn-sm">Editar</Link>}
          {isOwner && <button className="btn btn-ghost btn-sm" onClick={remove}>Eliminar</button>}
        </div>
      </div>

      {!isOwner && (
        <form className="card" onSubmit={submitRating}>
          <h3 style={{ marginBottom: 12 }}>Avaliar produto</h3>
          <div className="field">
            <label>Classificação</label>
            <select className="input" value={rating} onChange={(e) => setRating(e.target.value)}>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
            </select>
          </div>
          <div className="field">
            <label>Comentário</label>
            <input className="input" value={review} onChange={(e) => setReview(e.target.value)} />
          </div>
          <button className="btn btn-sm" type="submit">Enviar avaliação</button>
        </form>
      )}

      <div className="card">
        <h3 style={{ marginBottom: 12 }}>Avaliações</h3>
        {ratings.length === 0 && <p style={{ color: 'var(--muted)' }}>Sem avaliações ainda.</p>}
        {ratings.map((r, i) => (
          <div key={i} className="rating-row">
            <strong>{r.user.displayName}</strong> <span style={{ color: 'var(--red)' }}>{'★'.repeat(r.rating)}</span>
            {r.review && <p>{r.review}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
