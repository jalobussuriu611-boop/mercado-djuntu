import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bussudjuntu-admin-'));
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

async function api(method, url, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${base}${url}`, {
    method, headers, body: body !== undefined ? JSON.stringify(body) : undefined,
  });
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

const admin = {};
const user1 = {};
const user2 = {};

test('registo e promoção de admin na base de dados', async () => {
  Object.assign(admin, await register('admin'));
  Object.assign(user1, await register('user1'));
  Object.assign(user2, await register('user2'));
  const { run } = await import('../server/db/index.js');
  run("UPDATE users SET role = 'admin' WHERE username = 'admin'");
});

test('FASE 9 — área admin protegida', async () => {
  const noAuth = await api('GET', '/api/admin/reports');
  assert.equal(noAuth.status, 401);
  const normal = await api('GET', '/api/admin/reports', { token: user1.token });
  assert.equal(normal.status, 403);
  const ok = await api('GET', '/api/admin/reports', { token: admin.token });
  assert.equal(ok.status, 200);
});

test('FASE 9 — denúncia, moderação e registos de auditoria', async () => {
  const post = await api('POST', '/api/posts', { token: user2.token, body: { body: 'conteúdo a moderar' } });
  const postId = post.json.post.id;

  const report = await api('POST', `/api/posts/${postId}/report`, { token: user1.token, body: { reason: 'spam' } });
  assert.equal(report.status, 201);

  const reports = await api('GET', '/api/admin/reports?status=open', { token: admin.token });
  assert.equal(reports.json.items.length, 1);
  assert.equal(reports.json.items[0].reason, 'spam');
  assert.equal(reports.json.items[0].reporter.username, 'user1');
  assert.equal(reports.json.items[0].target.id, postId);
  const reportId = reports.json.items[0].id;

  const resolve = await api('PATCH', `/api/admin/reports/${reportId}`, { token: admin.token, body: { status: 'resolved' } });
  assert.equal(resolve.status, 200);

  const moderate = await api('DELETE', `/api/admin/posts/${postId}`, { token: admin.token });
  assert.equal(moderate.status, 200);
  const missing = await api('GET', `/api/posts/${postId}`, { token: admin.token });
  assert.equal(missing.status, 404);

  const normalModerate = await api('DELETE', '/api/admin/posts/1', { token: user1.token });
  assert.equal(normalModerate.status, 403);

  const logs = await api('GET', '/api/admin/logs', { token: admin.token });
  const actions = logs.json.items.map((l) => l.action);
  assert.ok(actions.includes('report_status') && actions.includes('post_deleted'));
  assert.ok(logs.json.items.every((l) => l.admin === 'admin'));
});

test('FASE 9 — gestão de utilizadores e verificação de perfis', async () => {
  const users = await api('GET', '/api/admin/users?search=user2', { token: admin.token });
  assert.equal(users.json.items.length, 1);
  assert.equal(users.json.items[0].email, 'user2@test.gw');

  const verify = await api('PATCH', `/api/admin/users/${user2.user.id}`, { token: admin.token, body: { verified: true } });
  assert.equal(verify.status, 200);
  const profile = await api('GET', '/api/users/user2');
  assert.equal(profile.json.user.verified, true);

  const selfDemote = await api('PATCH', `/api/admin/users/${admin.user.id}`, { token: admin.token, body: { role: 'user' } });
  assert.equal(selfDemote.status, 400);

  const badRole = await api('PATCH', `/api/admin/users/${user2.user.id}`, { token: admin.token, body: { role: 'superuser' } });
  assert.equal(badRole.status, 400);

  const promote = await api('PATCH', `/api/admin/users/${user1.user.id}`, { token: admin.token, body: { role: 'moderator' } });
  assert.equal(promote.status, 200);
  const moderatorAccess = await api('GET', '/api/admin/reports', { token: user1.token });
  assert.equal(moderatorAccess.status, 200);
});
