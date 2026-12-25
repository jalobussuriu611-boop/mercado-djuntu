import { Router } from 'express';
import { get, query, run } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadMedia, uploadedUrl } from '../middleware/upload.js';
import { publicUser } from '../utils/serializers.js';
import { badRequest, forbidden, notFound, requireFields, str, asyncRoute } from '../utils/http.js';

const router = Router();

const PRODUCT_SELECT = `
  SELECT p.*, u.username AS seller_username, u.display_name AS seller_display_name,
    u.avatar_url AS seller_avatar_url, u.verified AS seller_verified,
    (SELECT COUNT(*) FROM product_ratings r WHERE r.product_id = p.id) AS rating_count,
    (SELECT COALESCE(AVG(r.rating), 0) FROM product_ratings r WHERE r.product_id = p.id) AS rating_avg,
    EXISTS(SELECT 1 FROM product_saves s WHERE s.product_id = p.id AND s.user_id = ?) AS saved_by_me,
    (SELECT rating FROM product_ratings r WHERE r.product_id = p.id AND r.user_id = ?) AS my_rating
  FROM products p JOIN users u ON u.id = p.seller_id`;

function serializeProduct(p, images) {
  return {
    id: p.id,
    title: p.title,
    description: p.description,
    price: p.price,
    category: p.category,
    status: p.status,
    createdAt: p.created_at,
    images: images.map((i) => ({ id: i.id, url: i.url, position: i.position })),
    ratingAvg: Number(Number(p.rating_avg).toFixed(1)),
    ratingCount: Number(p.rating_count || 0),
    savedByMe: !!p.saved_by_me,
    myRating: p.my_rating || null,
    seller: publicUser({
      id: p.seller_id,
      username: p.seller_username,
      display_name: p.seller_display_name,
      avatar_url: p.seller_avatar_url,
      verified: p.seller_verified,
    }),
  };
}

async function productsWithImages(rows) {
  const ids = rows.map((r) => r.id);
  const imagesByProduct = new Map();
  if (ids.length) {
    const marks = ids.map(() => '?').join(',');
    const images = query(`SELECT * FROM product_images WHERE product_id IN (${marks}) ORDER BY position, id`, ...ids);
    for (const img of images) {
      if (!imagesByProduct.has(img.product_id)) imagesByProduct.set(img.product_id, []);
      imagesByProduct.get(img.product_id).push(img);
    }
  }
  return rows.map((p) => serializeProduct(p, imagesByProduct.get(p.id) || []));
}

function ownedProduct(req, productId) {
  const product = get('SELECT * FROM products WHERE id = ?', productId);
  if (!product) throw notFound('Produto não encontrado.');
  if (product.seller_id !== req.user.id && !['admin', 'moderator'].includes(req.user.role)) {
    throw forbidden('Não podes alterar este produto.');
  }
  return product;
}

router.post('/products', requireAuth, uploadMedia.array('images', 8), asyncRoute(async (req, res) => {
  requireFields(req.body, ['title']);
  const title = str(req.body.title, 120);
  const price = Number(req.body.price);
  if (!title) throw badRequest('Título em falta.');
  if (!Number.isFinite(price) || price < 0) throw badRequest('Preço inválido.');
  const category = str(req.body.category, 40) || 'outros';
  const result = run(
    'INSERT INTO products (seller_id, title, description, price, category) VALUES (?,?,?,?,?)',
    req.user.id, title, str(req.body.description, 5000), price, category,
  );
  const productId = result.lastInsertRowid;
  (req.files || []).forEach((f, i) => {
    run('INSERT INTO product_images (product_id, url, position) VALUES (?,?,?)', productId, uploadedUrl(f), i);
  });
  if (req.body.shareToFeed === 'true' || req.body.shareToFeed === true) {
    run(
      "INSERT INTO posts (author_id, type, body, product_id) VALUES (?, 'product', ?, ?)",
      req.user.id, str(req.body.body, 1000) || title, productId,
    );
  }
  const product = get(`${PRODUCT_SELECT} WHERE p.id = ?`, req.user.id, req.user.id, productId);
  const [serialized] = await productsWithImages([product]);
  res.status(201).json({ product: serialized });
}));

router.get('/products/saved', requireAuth, asyncRoute(async (req, res) => {
  const rows = query(
    `${PRODUCT_SELECT} WHERE p.id IN (SELECT product_id FROM product_saves WHERE user_id = ?) ORDER BY p.id DESC`,
    req.user.id, req.user.id, req.user.id,
  );
  res.json({ items: await productsWithImages(rows) });
}));

router.get('/products', asyncRoute(async (req, res) => {
  const viewerId = req.user?.id || 0;
  const conditions = ["p.status = 'active'"];
  const params = [viewerId, viewerId];
  if (req.query.search) {
    conditions.push('(p.title LIKE ? OR p.description LIKE ?)');
    const like = `%${str(req.query.search, 80)}%`;
    params.push(like, like);
  }
  if (req.query.category) {
    conditions.push('p.category = ?');
    params.push(str(req.query.category, 40));
  }
  if (req.query.seller) {
    conditions.push('p.seller_id = ?');
    params.push(Number(req.query.seller));
  }
  const limit = Math.min(Number(req.query.limit) || 24, 50);
  const rows = query(
    `${PRODUCT_SELECT} WHERE ${conditions.join(' AND ')} ORDER BY p.id DESC LIMIT ?`,
    ...params, limit,
  );
  res.json({ items: await productsWithImages(rows) });
}));

router.get('/products/:id', asyncRoute(async (req, res) => {
  const viewerId = req.user?.id || 0;
  const product = get(`${PRODUCT_SELECT} WHERE p.id = ?`, viewerId, viewerId, Number(req.params.id));
  if (!product) throw notFound('Produto não encontrado.');
  const [serialized] = await productsWithImages([product]);
  const ratings = query(
    `SELECT r.*, u.username, u.display_name, u.avatar_url FROM product_ratings r
     JOIN users u ON u.id = r.user_id WHERE r.product_id = ? ORDER BY r.created_at DESC LIMIT 50`,
    product.id,
  );
  res.json({
    product: serialized,
    ratings: ratings.map((r) => ({
      rating: r.rating,
      review: r.review,
      createdAt: r.created_at,
      user: { username: r.username, displayName: r.display_name, avatarUrl: r.avatar_url },
    })),
  });
}));

router.patch('/products/:id', requireAuth, asyncRoute(async (req, res) => {
  const productId = Number(req.params.id);
  ownedProduct(req, productId);
  const fields = [];
  const params = [];
  if (req.body.title !== undefined) { fields.push('title = ?'); params.push(str(req.body.title, 120)); }
  if (req.body.description !== undefined) { fields.push('description = ?'); params.push(str(req.body.description, 5000)); }
  if (req.body.price !== undefined) {
    const price = Number(req.body.price);
    if (!Number.isFinite(price) || price < 0) throw badRequest('Preço inválido.');
    fields.push('price = ?');
    params.push(price);
  }
  if (req.body.category !== undefined) { fields.push('category = ?'); params.push(str(req.body.category, 40)); }
  if (req.body.status !== undefined) {
    if (!['active', 'paused', 'closed'].includes(req.body.status)) throw badRequest('Estado inválido.');
    fields.push('status = ?');
    params.push(req.body.status);
  }
  if (!fields.length) throw badRequest('Nenhum campo para atualizar.');
  run(`UPDATE products SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`,
    ...params, new Date().toISOString(), productId);
  const product = get(`${PRODUCT_SELECT} WHERE p.id = ?`, req.user.id, req.user.id, productId);
  const [serialized] = await productsWithImages([product]);
  res.json({ product: serialized });
}));

router.delete('/products/:id', requireAuth, asyncRoute(async (req, res) => {
  const productId = Number(req.params.id);
  ownedProduct(req, productId);
  run('DELETE FROM products WHERE id = ?', productId);
  res.json({ ok: true });
}));

router.post('/products/:id/save', requireAuth, asyncRoute(async (req, res) => {
  const productId = Number(req.params.id);
  if (!get('SELECT id FROM products WHERE id = ?', productId)) throw notFound('Produto não encontrado.');
  run('INSERT OR IGNORE INTO product_saves (product_id, user_id) VALUES (?,?)', productId, req.user.id);
  res.json({ ok: true, savedByMe: true });
}));

router.delete('/products/:id/save', requireAuth, asyncRoute(async (req, res) => {
  run('DELETE FROM product_saves WHERE product_id = ? AND user_id = ?', Number(req.params.id), req.user.id);
  res.json({ ok: true, savedByMe: false });
}));

router.put('/products/:id/rating', requireAuth, asyncRoute(async (req, res) => {
  const productId = Number(req.params.id);
  if (!get('SELECT id FROM products WHERE id = ?', productId)) throw notFound('Produto não encontrado.');
  const rating = Number(req.body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw badRequest('Avaliação deve ser de 1 a 5.');
  run(
    `INSERT INTO product_ratings (product_id, user_id, rating, review) VALUES (?,?,?,?)
     ON CONFLICT(product_id, user_id) DO UPDATE SET rating = excluded.rating, review = excluded.review`,
    productId, req.user.id, rating, str(req.body.review, 1000),
  );
  res.json({ ok: true, rating });
}));

router.post('/products/:id/contact', requireAuth, asyncRoute(async (req, res) => {
  const productId = Number(req.params.id);
  const product = get('SELECT * FROM products WHERE id = ?', productId);
  if (!product) throw notFound('Produto não encontrado.');
  if (product.seller_id === req.user.id) throw badRequest('Não podes contactar-te a ti próprio.');
  const body = str(req.body.body, 1000) || `Olá! Estou interessado em "${product.title}".`;

  const existing = get(
    `SELECT c.id FROM conversations c
     WHERE c.is_group = 0
       AND (SELECT COUNT(*) FROM conversation_members WHERE conversation_id = c.id) = 2
       AND EXISTS (SELECT 1 FROM conversation_members WHERE conversation_id = c.id AND user_id = ?)
       AND EXISTS (SELECT 1 FROM conversation_members WHERE conversation_id = c.id AND user_id = ?)`,
    req.user.id, product.seller_id,
  );
  let convId;
  if (existing) {
    convId = existing.id;
  } else {
    const result = run('INSERT INTO conversations (is_group, name) VALUES (0, NULL)');
    convId = result.lastInsertRowid;
    run('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?,?)', convId, req.user.id);
    run('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?,?)', convId, product.seller_id);
  }
  const result = run(
    "INSERT INTO messages (conversation_id, sender_id, type, body) VALUES (?,?, 'text', ?)",
    convId, req.user.id, body,
  );
  res.status(201).json({ conversationId: convId, messageId: result.lastInsertRowid });
}));

export default router;
