import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { EmptyState } from './Feed.jsx';

export const CATEGORIES = ['eletronica', 'roupa', 'casa', 'servicos', 'outros'];

export default function Marketplace() {
  const [products, setProducts] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (category) params.set('category', category);
      const request = savedOnly ? api('/products/saved') : api(`/products?${params}`);
      request.then((d) => setProducts(d.items)).catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(timer);
  }, [search, category, savedOnly]);

  return (
    <div className="page page-wide">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 className="page-title">Marketplace</h1>
        <Link to="/marketplace/novo" className="btn btn-sm">+ Anunciar</Link>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input
          className="input"
          style={{ flex: 1, minWidth: 180 }}
          placeholder="Pesquisar produtos..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Todas as categorias</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button className={`btn btn-sm ${savedOnly ? '' : 'btn-ghost'}`} onClick={() => setSavedOnly((v) => !v)}>
          🔖 Guardados
        </button>
      </div>

      {error && <div className="error-box">{error}</div>}
      {products === null && <div className="spinner" />}
      {products?.length === 0 && <EmptyState icon="🛍️" text="Nenhum produto encontrado." />}

      <div className="product-grid">
        {products?.map((p) => (
          <Link to={`/marketplace/${p.id}`} key={p.id} className="card product-card">
            {p.images[0]
              ? <img src={p.images[0].url} alt={p.title} loading="lazy" />
              : <div className="product-placeholder">📷</div>}
            <div className="product-info">
              <strong>{p.title}</strong>
              <span className="price">{Number(p.price).toLocaleString('pt-PT')} M$</span>
              <small>@{p.seller.username}{p.ratingCount > 0 ? ` · ★ ${p.ratingAvg}` : ''}</small>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
