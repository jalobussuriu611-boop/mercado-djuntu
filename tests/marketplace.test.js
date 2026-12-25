import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bussudjuntu-market-'));
process.env.DATABASE_PATH = path.join(tmp, 'test.db');
process.env.UPLOAD_DIR = path.join(tmp, 'uploads');

let server;
let base;

before(async () => {
  const { app } = await import('../server/index.js');
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server?.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

async function api(method, url, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${base}${url}`, { method, headers, body: payload });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

async function register(username) {
  const res = await api('POST', '/api/auth/register', {
    body: { username, email: `${username}@test.gw`, password: 'password123' },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return res.json;
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const seller = {};
const buyer = {};

test('registo de vendedores e compradores', async () => {
  Object.assign(seller, await register('vendedor'));
  Object.assign(buyer, await register('comprador'));
});

test('FASE 7 — publicar produto com fotos e partilhar no feed', async () => {
  const form = new FormData();
  form.append('title', 'Telemóvel Samsung');
  form.append('description', 'Bom estado, com carregador');
  form.append('price', '25000');
  form.append('category', 'eletronica');
  form.append('shareToFeed', 'true');
  form.append('images', new Blob([PNG], { type: 'image/png' }), 'tel1.png');
  form.append('images', new Blob([PNG], { type: 'image/png' }), 'tel2.png');
  const created = await api('POST', '/api/products', { token: seller.token, form });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  assert.equal(created.json.product.price, 25000);
  assert.equal(created.json.product.images.length, 2);
  assert.equal(created.json.product.seller.username, 'vendedor');
  seller.product = created.json.product;

  const feed = await api('GET', '/api/feed', { token: seller.token });
  assert.ok(feed.json.items.some((p) => p.productId === seller.product.id), 'produto partilhado no feed');

  const invalid = await api('POST', '/api/products', {
    token: seller.token, body: { title: 'X', price: -5 },
  });
  assert.equal(invalid.status, 400);
});

test('FASE 7 — pesquisa, filtros, guarda e avaliações', async () => {
  const search = await api('GET', '/api/products?search=Samsung');
  assert.equal(search.status, 200);
  assert.ok(search.json.items.some((p) => p.id === seller.product.id));

  const noResult = await api('GET', '/api/products?search=xyznada');
  assert.equal(noResult.json.items.length, 0);

  const byCategory = await api('GET', '/api/products?category=eletronica');
  assert.ok(byCategory.json.items.some((p) => p.id === seller.product.id));
  const wrongCategory = await api('GET', '/api/products?category=roupa');
  assert.ok(!wrongCategory.json.items.some((p) => p.id === seller.product.id));

  const save = await api('POST', `/api/products/${seller.product.id}/save`, { token: buyer.token });
  assert.equal(save.status, 200);
  const saved = await api('GET', '/api/products/saved', { token: buyer.token });
  assert.ok(saved.json.items.some((p) => p.id === seller.product.id));

  const badRating = await api('PUT', `/api/products/${seller.product.id}/rating`, { token: buyer.token, body: { rating: 9 } });
  assert.equal(badRating.status, 400);

  const rating = await api('PUT', `/api/products/${seller.product.id}/rating`, {
    token: buyer.token, body: { rating: 5, review: 'Excelente!' },
  });
  assert.equal(rating.status, 200);

  const detail = await api('GET', `/api/products/${seller.product.id}`, { token: buyer.token });
  assert.equal(detail.json.product.ratingAvg, 5);
  assert.equal(detail.json.product.myRating, 5);
  assert.equal(detail.json.ratings.length, 1);
  assert.equal(detail.json.product.savedByMe, true);
});

test('FASE 7 — contacto ao vendedor cria conversa com mensagem', async () => {
  const contact = await api('POST', `/api/products/${seller.product.id}/contact`, {
    token: buyer.token, body: { body: 'Ainda está disponível?' },
  });
  assert.equal(contact.status, 201, JSON.stringify(contact.json));

  const convs = await api('GET', '/api/conversations', { token: seller.token });
  const conv = convs.json.items.find((c) => c.id === contact.json.conversationId);
  assert.ok(conv, 'vendedor tem a conversa');
  assert.equal(conv.lastMessage.body, 'Ainda está disponível?');
  assert.equal(conv.unreadCount, 1);

  const selfContact = await api('POST', `/api/products/${seller.product.id}/contact`, { token: seller.token });
  assert.equal(selfContact.status, 400);
});

test('FASE 7 — edição e eliminação só pelo dono', async () => {
  const editOther = await api('PATCH', `/api/products/${seller.product.id}`, {
    token: buyer.token, body: { price: 1 },
  });
  assert.equal(editOther.status, 403);

  const edit = await api('PATCH', `/api/products/${seller.product.id}`, {
    token: seller.token, body: { price: 22000, status: 'paused' },
  });
  assert.equal(edit.status, 200);
  assert.equal(edit.json.product.price, 22000);

  const paused = await api('GET', '/api/products');
  assert.ok(!paused.json.items.some((p) => p.id === seller.product.id), 'paused não aparece na listagem pública');

  const delOther = await api('DELETE', `/api/products/${seller.product.id}`, { token: buyer.token });
  assert.equal(delOther.status, 403);

  const del = await api('DELETE', `/api/products/${seller.product.id}`, { token: seller.token });
  assert.equal(del.status, 200);
  const missing = await api('GET', `/api/products/${seller.product.id}`);
  assert.equal(missing.status, 404);
});
