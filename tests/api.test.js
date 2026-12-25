import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bussudjuntu-test-'));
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
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${base}${url}`, { method, headers, body: payload });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

async function register(username) {
  const res = await api('POST', '/api/auth/register', {
    body: { username, email: `${username}@test.gw`, password: 'password123', displayName: `User ${username}` },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return res.json;
}

const alice = { token: null, user: null };
const bob = { token: null, user: null };
const carol = { token: null, user: null };

test('registo, validações e login', async () => {
  const a = await register('alice');
  alice.token = a.token; alice.user = a.user;
  const b = await register('bob');
  bob.token = b.token; bob.user = b.user;
  const c = await register('carol');
  carol.token = c.token; carol.user = c.user;

  const dup = await api('POST', '/api/auth/register', {
    body: { username: 'alice', email: 'outro@test.gw', password: 'password123' },
  });
  assert.equal(dup.status, 409);

  const weak = await api('POST', '/api/auth/register', {
    body: { username: 'weakpass', email: 'weak@test.gw', password: '123' },
  });
  assert.equal(weak.status, 400);

  const badLogin = await api('POST', '/api/auth/login', { body: { identity: 'alice', password: 'errada123' } });
  assert.equal(badLogin.status, 401);

  const login = await api('POST', '/api/auth/login', { body: { identity: 'alice@test.gw', password: 'password123' } });
  assert.equal(login.status, 200);
  assert.equal(login.json.user.username, 'alice');

  const noAuth = await api('GET', '/api/feed');
  assert.equal(noAuth.status, 401);
});

test('perfis: atualização, privacidade e não exposição de email', async () => {
  const patch = await api('PATCH', '/api/auth/me', { token: alice.token, body: { bio: 'Fundadora do BussuDjuntu', displayName: 'Alice DJ' } });
  assert.equal(patch.status, 200);
  assert.equal(patch.json.user.bio, 'Fundadora do BussuDjuntu');

  const profile = await api('GET', '/api/users/alice', { token: bob.token });
  assert.equal(profile.status, 200);
  assert.equal(profile.json.user.displayName, 'Alice DJ');
  assert.equal(profile.json.user.email, undefined);
  assert.equal(profile.json.user.bio, 'Fundadora do BussuDjuntu');

  const priv = await api('PATCH', '/api/auth/me', { token: carol.token, body: { isPrivate: true } });
  assert.equal(priv.status, 200);
  const carolProfile = await api('GET', '/api/users/carol', { token: alice.token });
  assert.equal(carolProfile.status, 403);
});

test('publicações: texto, link, edição, feed e explore', async () => {
  const p1 = await api('POST', '/api/posts', { token: alice.token, body: { body: 'Bem-vindos ao BussuDjuntu!' } });
  assert.equal(p1.status, 201);
  assert.equal(p1.json.post.type, 'text');
  alice.post1 = p1.json.post;

  const empty = await api('POST', '/api/posts', { token: alice.token, body: { body: '   ' } });
  assert.equal(empty.status, 400);

  const link = await api('POST', '/api/posts', { token: bob.token, body: { body: 'Artigo interessante', linkUrl: 'https://example.com/artigo' } });
  assert.equal(link.status, 201);
  assert.equal(link.json.post.type, 'link');
  bob.postLink = link.json.post;

  const badLink = await api('POST', '/api/posts', { token: bob.token, body: { linkUrl: 'ftp://x' } });
  assert.equal(badLink.status, 400);

  const feedBob = await api('GET', '/api/feed', { token: bob.token });
  assert.equal(feedBob.status, 200);
  assert.ok(!feedBob.json.items.some((p) => p.id === alice.post1.id), 'feed não deve incluir posts de estranhos');

  const explore = await api('GET', '/api/explore', { token: bob.token });
  assert.ok(explore.json.items.some((p) => p.id === alice.post1.id), 'explore deve incluir posts públicos');

  const edit = await api('PATCH', `/api/posts/${alice.post1.id}`, { token: alice.token, body: { body: 'Bem-vindos ao BussuDjuntu (editado)!' } });
  assert.equal(edit.status, 200);
  assert.match(edit.json.post.body, /editado/);

  const editOther = await api('PATCH', `/api/posts/${alice.post1.id}`, { token: bob.token, body: { body: 'hack' } });
  assert.equal(editOther.status, 403);
});

test('upload de imagem em publicação com várias imagens', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const form = new FormData();
  form.append('body', 'Fotos do mercado');
  form.append('media', new Blob([png], { type: 'image/png' }), 'foto1.png');
  form.append('media', new Blob([png], { type: 'image/png' }), 'foto2.png');
  const res = await api('POST', '/api/posts', { token: alice.token, form });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  assert.equal(res.json.post.type, 'image');
  assert.equal(res.json.post.media.length, 2);
  alice.postImages = res.json.post;

  const badForm = new FormData();
  badForm.append('media', new Blob([Buffer.from('plain')], { type: 'text/plain' }), 'file.txt');
  const bad = await api('POST', '/api/posts', { token: alice.token, form: badForm });
  assert.equal(bad.status, 400);
});

test('reacções, comentários, respostas e notificações', async () => {
  const like = await api('PUT', `/api/posts/${alice.post1.id}/reaction`, { token: bob.token, body: { reaction: 'love' } });
  assert.equal(like.status, 200);
  assert.equal(like.json.post.likeCount, 1);
  assert.equal(like.json.post.myReaction, 'love');

  const comment = await api('POST', `/api/posts/${alice.post1.id}/comments`, { token: bob.token, body: { body: 'Parabéns Alice!' } });
  assert.equal(comment.status, 201);
  const commentId = comment.json.comment.id;

  const reply = await api('POST', `/api/posts/${alice.post1.id}/comments`, { token: alice.token, body: { body: 'Obrigado!', parentId: commentId } });
  assert.equal(reply.status, 201);
  assert.equal(reply.json.comment.parentId, commentId);

  const comments = await api('GET', `/api/posts/${alice.post1.id}/comments`, { token: alice.token });
  assert.equal(comments.json.items.length, 2);
  assert.equal(comments.json.items[0].replyCount, 1);

  const notifications = await api('GET', '/api/notifications', { token: alice.token });
  assert.ok(notifications.json.unreadCount >= 2, 'deve ter notificações de like e comment');
  const types = notifications.json.items.map((n) => n.type);
  assert.ok(types.includes('like') && types.includes('comment'));

  const readAll = await api('POST', '/api/notifications/read-all', { token: alice.token });
  assert.equal(readAll.status, 200);
  const after = await api('GET', '/api/notifications', { token: alice.token });
  assert.equal(after.json.unreadCount, 0);
});

test('seguir, feed personalizado e sugestões', async () => {
  const follow = await api('POST', `/api/users/${alice.user.id}/follow`, { token: bob.token });
  assert.equal(follow.status, 200);
  assert.equal(follow.json.relationship.isFollowing, true);

  const feedBob = await api('GET', '/api/feed', { token: bob.token });
  assert.ok(feedBob.json.items.some((p) => p.id === alice.post1.id), 'feed deve incluir posts de quem se segue');

  const selfFollow = await api('POST', `/api/users/${bob.user.id}/follow`, { token: bob.token });
  assert.equal(selfFollow.status, 400);

  const followers = await api('GET', `/api/users/${alice.user.id}/followers`);
  assert.ok(followers.json.items.some((u) => u.username === 'bob'));

  const suggestions = await api('GET', '/api/users/suggestions', { token: carol.token });
  assert.ok(suggestions.json.items.some((u) => u.username === 'alice'));

  const unfollow = await api('DELETE', `/api/users/${alice.user.id}/follow`, { token: bob.token });
  assert.equal(unfollow.status, 200);
  const feedAfter = await api('GET', '/api/feed', { token: bob.token });
  assert.ok(!feedAfter.json.items.some((p) => p.id === alice.post1.id));
});

test('guardar, partilhar e denunciar', async () => {
  const save = await api('POST', `/api/posts/${alice.post1.id}/save`, { token: carol.token });
  assert.equal(save.status, 200);
  const saved = await api('GET', '/api/saved', { token: carol.token });
  assert.ok(saved.json.items.some((p) => p.id === alice.post1.id));
  await api('DELETE', `/api/posts/${alice.post1.id}/save`, { token: carol.token });
  const savedAfter = await api('GET', '/api/saved', { token: carol.token });
  assert.ok(!savedAfter.json.items.some((p) => p.id === alice.post1.id));

  const share = await api('POST', `/api/posts/${alice.post1.id}/share`, { token: carol.token, body: { body: 'Para partilhar' } });
  assert.equal(share.status, 201);
  assert.equal(share.json.post.type, 'share');
  assert.equal(share.json.post.sharedPostId, alice.post1.id);

  const report = await api('POST', `/api/posts/${alice.post1.id}/report`, { token: bob.token, body: { reason: 'spam' } });
  assert.equal(report.status, 201);
});

test('bloquear esconde conteúdo e pesquisa funciona', async () => {
  const block = await api('POST', `/api/users/${alice.user.id}/block`, { token: carol.token });
  assert.equal(block.status, 200);

  const explore = await api('GET', '/api/explore', { token: carol.token });
  assert.ok(!explore.json.items.some((p) => p.author.id === alice.user.id), 'posts de bloqueados devem sumir do explore');

  const unblock = await api('DELETE', `/api/users/${alice.user.id}/block`, { token: carol.token });
  assert.equal(unblock.status, 200);

  const search = await api('GET', '/api/users/search?q=ali');
  assert.ok(search.json.items.some((u) => u.username === 'alice'));
});

test('eliminação de publicação pelo dono', async () => {
  const del = await api('DELETE', `/api/posts/${alice.postImages.id}`, { token: alice.token });
  assert.equal(del.status, 200);
  const missing = await api('GET', `/api/posts/${alice.postImages.id}`, { token: alice.token });
  assert.equal(missing.status, 404);
});

test('logout invalida a sessão', async () => {
  const logout = await api('POST', '/api/auth/logout', { token: carol.token });
  assert.equal(logout.status, 200);
  const me = await api('GET', '/api/auth/me', { token: carol.token });
  assert.equal(me.status, 401);
});
