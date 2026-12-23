'use strict';
// Postgres path via pg-mem (Neon dialect proof without a real cloud account).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { newDb } = require('pg-mem');
const { createServer } = require('../server');

const randPw = () => `Pw${crypto.randomBytes(9).toString('hex')}7`;
let pool; let server; let base;
const A = { email: 'pg@test.example', password: randPw(), cookie: null };

async function req(method, p, { cookie, body } = {}) {
  const res = await fetch(base + p, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, json, cookie: setCookie ? setCookie.split(';')[0] : null };
}

before(async () => {
  const mem = newDb();
  const pg = mem.adapters.createPg();
  pool = new pg.Pool();
  server = await createServer({ dbPool: pool });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server.closeAllConnections) server.closeAllConnections();
  await new Promise((r) => server.close(r));
  await pool.end();
});

test('postgres health reports postgres db', async () => {
  const h = await req('GET', '/api/health');
  assert.equal(h.json.db, 'postgres');
});

test('postgres register + project + history round-trip', async () => {
  const reg = await req('POST', '/api/auth/register', {
    body: { name: 'PG User', email: A.email, password: A.password },
  });
  assert.equal(reg.status, 201);
  A.cookie = reg.cookie;
  const created = await req('POST', '/api/projects', {
    cookie: A.cookie,
    body: { kind: 'document', title: 'PG Doc', data: '{"html":"<p>hi</p>"}' },
  });
  assert.equal(created.status, 201);
  const list = await req('GET', '/api/projects', { cookie: A.cookie });
  assert.equal(list.json.projects.length, 1);
  await req('POST', '/api/history', {
    cookie: A.cookie, body: { tool: 'pdf', action: 'Exported edited PDF', detail: '3 pages' },
  });
  const hist = await req('GET', '/api/history', { cookie: A.cookie });
  assert.equal(hist.json.history.length, 1);
});
