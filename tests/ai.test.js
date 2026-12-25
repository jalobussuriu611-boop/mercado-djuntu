import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bussudjuntu-ai-'));
process.env.DATABASE_PATH = path.join(tmp, 'test.db');
process.env.UPLOAD_DIR = path.join(tmp, 'uploads');
delete process.env.MISTRAL_API_KEY;

const realFetch = globalThis.fetch;
let server;
let base;
let config;

before(async () => {
  const { app } = await import('../server/index.js');
  config = (await import('../server/config.js')).config;
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  globalThis.fetch = realFetch;
  server?.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

async function api(method, url, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await realFetch(`${base}${url}`, {
    method, headers, body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

let token;

test('registo de utilizador para testes de AI', async () => {
  const res = await api('POST', '/api/auth/register', {
    body: { username: 'aiuser', email: 'aiuser@test.gw', password: 'password123' },
  });
  assert.equal(res.status, 201);
  token = res.json.token;
});

test('FASE 8 — AI sem MISTRAL_API_KEY devolve 503 claro (sem simulações)', async () => {
  const res = await api('POST', '/api/ai/chat', { token, body: { message: 'olá' } });
  assert.equal(res.status, 503);
  assert.equal(res.json.error.code, 'ai_not_configured');

  const noAuth = await api('POST', '/api/ai/chat', { body: { message: 'olá' } });
  assert.equal(noAuth.status, 401);
});

test('FASE 8 — provider Mistral real: request correto e reply extraída', async () => {
  config.ai.mistralApiKey = 'test-key';
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, opts });
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'Olá! Como posso ajudar?' } }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const res = await api('POST', '/api/ai/chat', { token, body: { message: 'olá' } });
  assert.equal(res.status, 200, JSON.stringify(res.json));
  assert.equal(res.json.reply, 'Olá! Como posso ajudar?');
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /api\.mistral\.ai\/v1\/chat\/completions/);
  assert.equal(calls[0].opts.headers.Authorization, 'Bearer test-key');
  const sent = JSON.parse(calls[0].opts.body);
  assert.equal(sent.messages[0].role, 'system');
  assert.equal(sent.messages[1].content, 'olá');
  assert.ok(sent.model);

  const desc = await api('POST', '/api/ai/product-description', {
    token, body: { title: 'Telemóvel Samsung', price: 25000, category: 'eletronica' },
  });
  assert.equal(desc.status, 200);
  assert.ok(desc.json.description);

  const tags = await api('POST', '/api/ai/hashtags', { token, body: { text: 'a vender telemóvel em Bissau' } });
  assert.equal(tags.status, 200);
  assert.ok(tags.json.hashtags);

  const improved = await api('POST', '/api/ai/improve', { token, body: { text: 'vendesse phone bom' } });
  assert.equal(improved.status, 200);
  assert.ok(improved.json.text);
});

test('FASE 8 — erro do provider é tratado com 502', async () => {
  globalThis.fetch = async () => new Response('provider down', { status: 500 });
  const res = await api('POST', '/api/ai/chat', { token, body: { message: 'olá' } });
  assert.equal(res.status, 502);
  assert.equal(res.json.error.code, 'ai_provider_error');
  globalThis.fetch = realFetch;
});
