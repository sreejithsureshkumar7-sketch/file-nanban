'use strict';
process.env.ADMIN_EMAIL = 'admin@test.example';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createServer, VENDOR } = require('../server');

const randPw = () => `Pw${crypto.randomBytes(9).toString('hex')}7`;
let server; let base;
const admin = { email: 'admin@test.example', password: randPw(), cookie: null };
const user = { email: 'user@test.example', password: randPw(), cookie: null };
let projectId = null;

async function req(method, p, { cookie, body } = {}) {
  const res = await fetch(base + p, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* html */ }
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, json, text, cookie: setCookie ? setCookie.split(';')[0] : null };
}

before(async () => {
  server = await createServer({ dbPath: ':memory:' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server.closeAllConnections) server.closeAllConnections();
  await new Promise((r) => server.close(r));
  await server.db.close();
});

test('health ok with sqlite db', async () => {
  const h = await req('GET', '/api/health');
  assert.equal(h.status, 200);
  assert.equal(h.json.ok, true);
  assert.equal(h.json.db, 'sqlite');
});

test('home page and app shell served', async () => {
  const home = await req('GET', '/');
  assert.equal(home.status, 200);
  assert.match(home.text, /File Nanban/);
  for (const f of ['/app.js', '/lib-fn.js', '/tools-editors.js', '/tools-convert.js', '/tools-hub.js', '/styles.css', '/sw.js', '/manifest.webmanifest', '/icon.svg']) {
    const res = await req('GET', f);
    assert.equal(res.status, 200, f);
  }
});

test('every vendor library served locally with 200', async () => {
  for (const p of Object.keys(VENDOR)) {
    const res = await fetch(base + p, { method: 'HEAD' });
    assert.equal(res.status, 200, p);
  }
  const core = await fetch(base + '/vendor/tesseract-core/tesseract-core-simd-lstm.wasm.js', { method: 'HEAD' });
  assert.equal(core.status, 200);
  for (const lang of ['eng', 'tam']) {
    const res = await fetch(`${base}/lang/${lang}.traineddata.gz`, { method: 'HEAD' });
    assert.equal(res.status, 200, lang);
  }
});

test('register validation + duplicate email', async () => {
  const bad = await req('POST', '/api/auth/register', { body: { name: 'X', email: 'nope', password: 'secret1' } });
  assert.equal(bad.status, 400);
  const short = await req('POST', '/api/auth/register', { body: { name: 'X', email: 'x@test.example', password: '123' } });
  assert.equal(short.status, 400);
  const reg = await req('POST', '/api/auth/register', { body: { name: 'Test User', email: user.email, password: user.password } });
  assert.equal(reg.status, 201);
  assert.equal(reg.json.user.role, 'user');
  user.cookie = reg.cookie;
  assert.ok(user.cookie);
  const dup = await req('POST', '/api/auth/register', { body: { name: 'Again', email: user.email, password: randPw() } });
  assert.equal(dup.status, 409);
});

test('ADMIN_EMAIL registers as admin', async () => {
  const reg = await req('POST', '/api/auth/register', { body: { name: 'Admin', email: admin.email, password: admin.password } });
  assert.equal(reg.status, 201);
  assert.equal(reg.json.user.role, 'admin');
  admin.cookie = reg.cookie;
});

test('login wrong password rejected, correct accepted, me works', async () => {
  const wrong = await req('POST', '/api/auth/login', { body: { email: user.email, password: 'wrong-password' } });
  assert.equal(wrong.status, 401);
  const ok = await req('POST', '/api/auth/login', { body: { email: user.email, password: user.password } });
  assert.equal(ok.status, 200);
  const me = await req('GET', '/api/auth/me', { cookie: ok.cookie });
  assert.equal(me.json.user.email, user.email);
  const guest = await req('GET', '/api/auth/me');
  assert.equal(guest.json.user, null);
});

test('projects require login; save/load/update/delete round-trip', async () => {
  const guest = await req('GET', '/api/projects');
  assert.equal(guest.status, 401);
  const created = await req('POST', '/api/projects', {
    cookie: user.cookie,
    body: { kind: 'ppt', title: 'My Deck', data: JSON.stringify({ slides: [{ title: 'Hi', bullets: ['a'] }], themeId: 'blue' }) },
  });
  assert.equal(created.status, 201);
  projectId = created.json.project.id;
  const list = await req('GET', '/api/projects', { cookie: user.cookie });
  assert.equal(list.json.projects.length, 1);
  assert.equal(list.json.projects[0].data, undefined, 'list must not include data');
  const got = await req('GET', `/api/projects/${projectId}`, { cookie: user.cookie });
  assert.match(got.json.project.data, /My|Hi/);
  const updated = await req('PUT', `/api/projects/${projectId}`, {
    cookie: user.cookie,
    body: { kind: 'ppt', title: 'My Deck v2', data: '{"slides":[]}' },
  });
  assert.equal(updated.json.project.title, 'My Deck v2');
  const badKind = await req('POST', '/api/projects', {
    cookie: user.cookie, body: { kind: 'exe', title: 'x', data: '' },
  });
  assert.equal(badKind.status, 400);
});

test('other user cannot read or delete my project', async () => {
  const other = await req('GET', `/api/projects/${projectId}`, { cookie: admin.cookie });
  assert.equal(other.status, 404);
  const del = await req('DELETE', `/api/projects/${projectId}`, { cookie: admin.cookie });
  assert.equal(del.status, 404);
  const own = await req('DELETE', `/api/projects/${projectId}`, { cookie: user.cookie });
  assert.equal(own.status, 200);
});

test('history log add/list/clear', async () => {
  const add = await req('POST', '/api/history', {
    cookie: user.cookie, body: { tool: 'converters', action: 'PDF to DOCX', detail: 'notes.pdf' },
  });
  assert.equal(add.status, 201);
  const list = await req('GET', '/api/history', { cookie: user.cookie });
  assert.equal(list.json.history.length, 1);
  assert.equal(list.json.history[0].tool, 'converters');
  const cleared = await req('DELETE', '/api/history', { cookie: user.cookie });
  assert.equal(cleared.json.cleared, 1);
});

test('admin stats guarded', async () => {
  const denied = await req('GET', '/api/admin/stats', { cookie: user.cookie });
  assert.equal(denied.status, 403);
  const ok = await req('GET', '/api/admin/stats', { cookie: admin.cookie });
  assert.equal(ok.status, 200);
  assert.ok(ok.json.stats.users >= 2);
});

test('logout clears session', async () => {
  const out = await req('POST', '/api/auth/logout', { cookie: user.cookie, body: {} });
  assert.equal(out.status, 200);
  const me = await req('GET', '/api/auth/me', { cookie: user.cookie });
  assert.equal(me.json.user, null);
});

test('pdf text edit status endpoint answers', async () => {
  const s = await req('GET', '/api/tools/pdf-text-edit/status');
  assert.equal(s.status, 200);
  assert.equal(typeof s.json.available, 'boolean');
});

test('security headers present on app and API', async () => {
  for (const p of ['/', '/api/health']) {
    const res = await fetch(base + p);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff', p);
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN', p);
    assert.match(res.headers.get('content-security-policy') || '', /default-src 'self'/, p);
    assert.match(res.headers.get('content-security-policy') || '', /frame-ancestors 'self'/, p);
    assert.match(res.headers.get('permissions-policy') || '', /camera=\(self\)/, p);
    assert.equal(res.headers.get('referrer-policy'), 'same-origin', p);
  }
  const home = await fetch(base + '/');
  assert.equal(home.headers.get('cache-control'), 'no-cache');
});

test('unknown API route 404, known path wrong method 405, traversal blocked', async () => {
  assert.equal((await req('GET', '/api/nope')).status, 404);
  assert.equal((await req('DELETE', '/api/health')).status, 405);
  assert.equal((await req('GET', '/api/projects/abc/extra')).status, 404);
  const trav = await fetch(`${base}/%2e%2e%2fserver.js`);
  assert.ok([403, 404].includes(trav.status), `traversal blocked, got ${trav.status}`);
  const travText = await trav.text();
  assert.ok(!travText.includes('createServer'), 'server source must not leak');
});

test('validation: login, project title/size, history fields', async () => {
  const badLogin = await req('POST', '/api/auth/login', { body: { email: 'nope', password: '' } });
  assert.equal(badLogin.status, 400);
  const reg = await req('POST', '/api/auth/register', {
    body: { name: 'Validator', email: 'validator@test.example', password: randPw() },
  });
  assert.equal(reg.status, 201);
  const cookie = reg.cookie;
  const noTitle = await req('POST', '/api/projects', {
    cookie, body: { kind: 'document', title: '  ', data: 'x' },
  });
  assert.equal(noTitle.status, 400);
  const longTitle = await req('POST', '/api/projects', {
    cookie, body: { kind: 'document', title: 'x'.repeat(201), data: 'x' },
  });
  assert.equal(longTitle.status, 400);
  const tooBig = await req('POST', '/api/projects', {
    cookie, body: { kind: 'document', title: 'Big', data: 'x'.repeat(2 * 1024 * 1024 + 1) },
  });
  assert.equal(tooBig.status, 413);
  const badHistory = await req('POST', '/api/history', { cookie, body: { tool: '', action: '' } });
  assert.equal(badHistory.status, 400);
  // Stored-XSS payload is data, not markup: API returns it verbatim and
  // the frontend escapes it (esc() in app.js) before innerHTML.
  const xss = await req('POST', '/api/projects', {
    cookie,
    body: { kind: 'note', title: '<script>alert(1)</script>', data: '<img src=x onerror=alert(1)>' },
  });
  assert.equal(xss.status, 201);
  assert.equal(xss.json.project.title, '<script>alert(1)</script>');
  const list = await req('GET', '/api/projects', { cookie });
  assert.equal(list.json.projects[0].title, '<script>alert(1)</script>');
});


test('privacy + delete-account + game privacy pages are public', async () => {
  const privacy = await req('GET', '/privacy');
  assert.equal(privacy.status, 200);
  assert.match(privacy.text, /File Nanban — Privacy Policy/);
  const del = await req('GET', '/delete-account');
  assert.equal(del.status, 200);
  assert.match(del.text, /Delete your account/);
  assert.equal((await req('GET', '/legal.css')).status, 200);
  assert.equal((await req('GET', '/delete-account.js')).status, 200);
  for (const game of ['population-city', 'veeran', 'aindhu-thinai-adventure', 'zombie-city-survival']) {
    const page = await req('GET', `/privacy/${game}`);
    assert.equal(page.status, 200, game);
    assert.match(page.text, /Privacy Policy/, game);
  }
});

test('account deletion: password-confirmed, cascades, logs out', async () => {
  const email = 'delete-me@test.example';
  const password = randPw();
  const reg = await req('POST', '/api/auth/register',
    { body: { name: 'Delete Me', email, password } });
  assert.equal(reg.status, 201);
  const cookie = reg.cookie;
  const proj = await req('POST', '/api/projects',
    { cookie, body: { kind: 'note', title: 'mine', data: 'secret' } });
  assert.equal(proj.status, 201);
  const wrong = await req('POST', '/api/profile/delete', { cookie, body: { password: 'WrongPass9' } });
  assert.equal(wrong.status, 401);
  assert.equal((await req('GET', '/api/auth/me', { cookie })).json.user.email, email);
  assert.equal((await req('POST', '/api/profile/delete', { body: { password } })).status, 401);
  const gone = await req('POST', '/api/profile/delete', { cookie, body: { password } });
  assert.equal(gone.status, 200);
  assert.equal((await req('GET', '/api/auth/me', { cookie })).json.user, null);
  assert.equal((await req('POST', '/api/auth/login', { body: { email, password } })).status, 401);
});

test('auth rate limit returns 429 after repeated tries', async () => {
  let saw429 = false;
  for (let i = 0; i < 45; i++) {
    const res = await req('POST', '/api/auth/login', {
      body: { email: 'nobody@test.example', password: 'wrong-password' },
    });
    if (res.status === 429) { saw429 = true; break; }
    assert.equal(res.status, 401);
  }
  assert.ok(saw429, 'rate limiter must eventually return 429');
});
