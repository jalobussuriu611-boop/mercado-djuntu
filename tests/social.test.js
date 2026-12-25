import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bussudjuntu-social-'));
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

const alice = {};
const bob = {};
const carol = {};

test('registo de utilizadores para os testes sociais', async () => {
  Object.assign(alice, await register('alice'));
  Object.assign(bob, await register('bob'));
  Object.assign(carol, await register('carol'));
});

test('FASE 5 — stories: criar, feed de seguidos, visualizações', async () => {
  const form = new FormData();
  form.append('file', new Blob([PNG], { type: 'image/png' }), 'story.png');
  const created = await api('POST', '/api/stories', { token: alice.token, form });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  assert.equal(created.json.story.mediaType, 'image');
  assert.ok(new Date(created.json.story.expiresAt) > new Date());
  alice.story = created.json.story;

  const noFile = await api('POST', '/api/stories', { token: alice.token, form: new FormData() });
  assert.equal(noFile.status, 400);

  let bobFeed = await api('GET', '/api/stories', { token: bob.token });
  assert.ok(!bobFeed.json.items.some((s) => s.id === alice.story.id), 'bob não segue alice');

  await api('POST', `/api/users/${alice.user.id}/follow`, { token: bob.token });
  bobFeed = await api('GET', '/api/stories', { token: bob.token });
  assert.ok(bobFeed.json.items.some((s) => s.id === alice.story.id), 'bob segue alice e vê o story');

  const ownFeed = await api('GET', '/api/stories', { token: alice.token });
  assert.ok(ownFeed.json.items.some((s) => s.id === alice.story.id), 'autor vê o próprio story');

  const view = await api('POST', `/api/stories/${alice.story.id}/view`, { token: bob.token });
  assert.equal(view.status, 200);
  const repeat = await api('POST', `/api/stories/${alice.story.id}/view`, { token: bob.token });
  assert.equal(repeat.status, 200);

  const views = await api('GET', `/api/stories/${alice.story.id}/views`, { token: alice.token });
  assert.equal(views.json.items.length, 1, 'visualização duplicada não conta duas vezes');
  assert.equal(views.json.items[0].username, 'bob');

  const forbiddenViews = await api('GET', `/api/stories/${alice.story.id}/views`, { token: carol.token });
  assert.equal(forbiddenViews.status, 403);

  const del = await api('DELETE', `/api/stories/${alice.story.id}`, { token: bob.token });
  assert.equal(del.status, 403, 'não autor pode eliminar');
});

test('FASE 6 — conversas individuais: criar, reutilizar, mensagens, não lidas', async () => {
  const conv = await api('POST', '/api/conversations', { token: alice.token, body: { memberIds: [bob.user.id] } });
  assert.equal(conv.status, 201, JSON.stringify(conv.json));
  assert.equal(conv.json.existing, false);
  alice.convId = conv.json.conversationId;

  const again = await api('POST', '/api/conversations', { token: bob.token, body: { memberIds: [alice.user.id] } });
  assert.equal(again.json.conversationId, alice.convId, 'conversa individual é reutilizada');
  assert.equal(again.json.existing, true);

  const empty = await api('POST', '/api/conversations', { token: alice.token, body: { memberIds: [] } });
  assert.equal(empty.status, 400);

  const msg = await api('POST', `/api/conversations/${alice.convId}/messages`, {
    token: alice.token, body: { body: 'Olá Bob!' },
  });
  assert.equal(msg.status, 201);
  assert.equal(msg.json.message.type, 'text');

  const form = new FormData();
  form.append('file', new Blob([PNG], { type: 'image/png' }), 'pic.png');
  const imgMsg = await api('POST', `/api/conversations/${alice.convId}/messages`, { token: alice.token, form });
  assert.equal(imgMsg.json.message.type, 'image');
  assert.ok(imgMsg.json.message.mediaUrl.startsWith('/uploads/'));

  const bobConvs = await api('GET', '/api/conversations', { token: bob.token });
  const bobConv = bobConvs.json.items.find((c) => c.id === alice.convId);
  assert.equal(bobConv.unreadCount, 2);
  assert.equal(bobConv.lastMessage.type, 'image');
  assert.equal(bobConv.members.length, 2);

  const stranger = await api('GET', `/api/conversations/${alice.convId}/messages`, { token: carol.token });
  assert.equal(stranger.status, 403, 'não membro não lê a conversa');

  const bobMessages = await api('GET', `/api/conversations/${alice.convId}/messages`, { token: bob.token });
  assert.equal(bobMessages.json.items.length, 2);
  assert.equal(bobMessages.json.items[0].body, 'Olá Bob!');

  const read = await api('POST', `/api/conversations/${alice.convId}/read`, { token: bob.token });
  assert.equal(read.status, 200);
  const bobConvsAfter = await api('GET', '/api/conversations', { token: bob.token });
  assert.equal(bobConvsAfter.json.items.find((c) => c.id === alice.convId).unreadCount, 0);

  const reply = await api('POST', `/api/conversations/${alice.convId}/messages`, {
    token: bob.token, body: { body: 'Olá Alice!' },
  });
  assert.equal(reply.status, 201);

  const notifs = await api('GET', '/api/notifications', { token: alice.token });
  assert.ok(notifs.json.items.some((n) => n.type === 'message'), 'notificação de nova mensagem');
});

test('FASE 6 — grupo e partilha de publicação em mensagem', async () => {
  const group = await api('POST', '/api/conversations', {
    token: alice.token,
    body: { memberIds: [bob.user.id, carol.user.id], isGroup: true, name: 'Comunidade GW' },
  });
  assert.equal(group.status, 201);
  assert.equal(group.json.existing, false);
  const groupId = group.json.conversationId;
  alice.groupId = groupId;

  const carolConvs = await api('GET', '/api/conversations', { token: carol.token });
  const g = carolConvs.json.items.find((c) => c.id === groupId);
  assert.equal(g.isGroup, true);
  assert.equal(g.name, 'Comunidade GW');
  assert.equal(g.members.length, 3);

  const post = await api('POST', '/api/posts', { token: alice.token, body: { body: 'Post para partilhar' } });
  const shared = await api('POST', `/api/conversations/${groupId}/messages`, {
    token: bob.token, body: { sharedPostId: post.json.post.id },
  });
  assert.equal(shared.status, 201);
  assert.equal(shared.json.message.type, 'share');
  assert.equal(shared.json.message.sharedPostId, post.json.post.id);
});

test('FASE 6 — SSE: notificações e mensagens em tempo real', async () => {
  const noToken = await fetch(`${base}/api/events`);
  assert.equal(noToken.status, 401);

  const res = await fetch(`${base}/api/events?token=${carol.token}`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();

  const first = await reader.read();
  assert.match(decoder.decode(first.value), /retry/);

  await api('POST', `/api/users/${carol.user.id}/follow`, { token: alice.token });

  let buffer = '';
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline && !buffer.includes('event: notification')) {
    const chunk = await Promise.race([
      reader.read(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout SSE')), 4500)),
    ]);
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
  }
  assert.match(buffer, /event: notification/, 'deve receber evento de notificação');
  assert.match(buffer, /"type":"follow"/);

  await api('POST', `/api/conversations/${alice.groupId}/messages`, {
    token: alice.token, body: { body: 'mensagem em tempo real' },
  });

  const deadlineMsg = Date.now() + 5000;
  while (Date.now() < deadlineMsg && !buffer.includes('event: message')) {
    const chunk = await Promise.race([
      reader.read(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout SSE mensagem')), 4500)),
    ]);
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
  }
  assert.match(buffer, /event: message/, 'deve receber evento de mensagem no grupo');
  assert.match(buffer, /mensagem em tempo real/);

  await reader.cancel();
});
