'use strict';
// File Nanban by CodeQor — full-stack server (vanilla Node http).
// Tools run in the browser; uploaded files never reach this server.
// Server stores: accounts, saved projects (text/slide JSON), history log.
const http = require('node:http');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { createDb, PROJECT_KINDS } = require('./lib/db');
const auth = require('./lib/auth');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const SESSION_DAYS = Number(process.env.SESSION_DAYS || 30);
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true';
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const MAX_BODY = 2.5 * 1024 * 1024; // saved projects are text/JSON only

// Browser libraries served locally from node_modules (no CDN dependency).
const VENDOR = {
  '/vendor/pdf-lib.min.js': 'pdf-lib/dist/pdf-lib.min.js',
  '/vendor/pdf.min.js': 'pdfjs-dist/build/pdf.min.js',
  '/vendor/pdf.worker.min.js': 'pdfjs-dist/build/pdf.worker.min.js',
  '/vendor/pptxgen.bundle.js': 'pptxgenjs/dist/pptxgen.bundle.js',
  '/vendor/jszip.min.js': 'jszip/dist/jszip.min.js',
  '/vendor/mammoth.browser.min.js': 'mammoth/mammoth.browser.min.js',
  '/vendor/xlsx.full.min.js': 'xlsx/dist/xlsx.full.min.js',
  '/vendor/tesseract.min.js': 'tesseract.js/dist/tesseract.min.js',
  '/vendor/tesseract-worker.min.js': 'tesseract.js/dist/worker.min.js',
  // OCR language data from npm packages (keeps binary data out of git).
  '/lang/eng.traineddata.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  '/lang/tam.traineddata.gz': '@tesseract.js-data/tam/4.0.0_best_int/tam.traineddata.gz',
};
const TESSERACT_CORE_RE = /^\/vendor\/tesseract-core\/(tesseract-core(-simd)?(-lstm)?\.wasm\.js)$/;
const PDFJS_ASSET_RE = /^\/vendor\/(standard_fonts|cmaps)\/([\w.-]+)$/;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.gz': 'application/gzip', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}
function sendError(res, status, message) { sendJson(res, status, { ok: false, error: message }); }

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('Request too large.'), { status: 413 })); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch { reject(Object.assign(new Error('Invalid JSON body.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

// Simple in-memory auth rate limit (per IP).
const authAttempts = new Map();
function rateLimited(ip) {
  const nowMs = Date.now();
  const rec = authAttempts.get(ip) || { count: 0, resetAt: nowMs + 15 * 60 * 1000 };
  if (nowMs > rec.resetAt) { rec.count = 0; rec.resetAt = nowMs + 15 * 60 * 1000; }
  rec.count += 1;
  authAttempts.set(ip, rec);
  return rec.count > 40;
}


// ---------- Proper PDF text edit (PyMuPDF redaction, in memory) ----------
// The one tool that sends a file to the server, because real text removal
// needs redaction. Processed in memory via stdin/stdout, never stored.
function pythonBin() {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  const venv = path.join(ROOT, '.venv', 'bin', 'python');
  if (fs.existsSync(venv)) return venv;
  return 'python3';
}
let pymupdfAvailable = null;
function checkPymupdf() {
  if (pymupdfAvailable !== null) return Promise.resolve(pymupdfAvailable);
  return new Promise((resolve) => {
    const child = spawn(pythonBin(), ['-c', 'import pymupdf'], { stdio: 'ignore' });
    child.on('error', () => { pymupdfAvailable = false; resolve(false); });
    child.on('close', (code) => { pymupdfAvailable = code === 0; resolve(pymupdfAvailable); });
  });
}
function runPdfTextEdit(payload) {
  return new Promise((resolve, reject) => {
    const child = spawn(pythonBin(), [path.join(ROOT, 'lib', 'pdf_text_edit.py')],
      { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('timeout')); }, 60000);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', () => {
      clearTimeout(timer);
      try { resolve(JSON.parse(out.trim().split('\n').pop())); }
      catch { reject(new Error(err.slice(0, 200) || 'PDF edit failed.')); }
    });
    child.stdin.end(JSON.stringify(payload));
  });
}
function readRawBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) { reject(Object.assign(new Error('PDF is too large for text editing (20 MB limit).'), { status: 413 })); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function createServer(options = {}) {
  const dbPath = options.dbPath || process.env.DB_PATH ||
    path.join(ROOT, 'data', 'file-nanban.db');
  if (dbPath !== ':memory:' && !options.dbPool && !process.env.DATABASE_URL) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = options.db || await createDb({ dbPath, dbPool: options.dbPool, databaseUrl: options.databaseUrl });

  async function currentUser(req) {
    const token = auth.parseCookies(req)[auth.COOKIE_NAME];
    if (!token) return null;
    return db.getSessionUser(auth.hashToken(token));
  }
  async function startSession(res, userId) {
    const token = auth.newSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000).toISOString();
    await db.createSession(userId, auth.hashToken(token), expiresAt);
    return auth.sessionCookie(token, SESSION_DAYS * 24 * 3600, COOKIE_SECURE);
  }
  function cleanProjectInput(body) {
    const kind = String(body.kind || '');
    const title = String(body.title || '').trim().slice(0, 200);
    const data = typeof body.data === 'string' ? body.data : JSON.stringify(body.data ?? '');
    if (!PROJECT_KINDS.includes(kind)) return { error: 'Project kind is not valid.' };
    if (!title) return { error: 'Give the project a title.' };
    if (data.length > 2 * 1024 * 1024) return { error: 'Project is too large to save (2 MB limit). Files themselves are not saved on the server.' };
    return { kind, title, data };
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const pathname = decodeURIComponent(url.pathname);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'same-origin');
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');

      // ---------- API ----------
      if (pathname.startsWith('/api/')) {
        const method = req.method;
        if (pathname === '/api/health' && method === 'GET') {
          return sendJson(res, 200, {
            ok: true, app: 'File Nanban by CodeQor', version: '1.0.0',
            db: db.mode, time: new Date().toISOString(),
          });
        }
        if (pathname === '/api/auth/register' && method === 'POST') {
          if (rateLimited(req.socket.remoteAddress || 'unknown')) return sendError(res, 429, 'Too many tries. Please wait and try again.');
          const body = await readBody(req);
          const name = String(body.name || '').trim().slice(0, 80);
          const email = String(body.email || '').trim().toLowerCase();
          const password = String(body.password || '');
          if (!name) return sendError(res, 400, 'Please enter your name.');
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendError(res, 400, 'Please enter a valid email address.');
          if (password.length < 6) return sendError(res, 400, 'Password must be at least 6 characters.');
          if (await db.getUserByEmail(email)) return sendError(res, 409, 'An account with this email already exists. Please log in.');
          const role = ADMIN_EMAIL && email === ADMIN_EMAIL ? 'admin' : 'user';
          const user = await db.createUser({ name, email, passwordHash: auth.hashPassword(password), role });
          const cookie = await startSession(res, user.id);
          return sendJson(res, 201, { ok: true, user }, { 'Set-Cookie': cookie });
        }
        if (pathname === '/api/auth/login' && method === 'POST') {
          if (rateLimited(req.socket.remoteAddress || 'unknown')) return sendError(res, 429, 'Too many tries. Please wait and try again.');
          const body = await readBody(req);
          const email = String(body.email || '').trim().toLowerCase();
          const password = String(body.password || '');
          const row = await db.getUserByEmail(email);
          if (!row || !auth.verifyPassword(password, row.password_hash)) {
            return sendError(res, 401, 'Email or password is wrong. Please check and try again.');
          }
          // If ADMIN_EMAIL was set after registration, promote on login.
          if (ADMIN_EMAIL && email === ADMIN_EMAIL && row.role !== 'admin') await db.setRole(row.id, 'admin');
          const cookie = await startSession(res, row.id);
          const user = await db.getUserById(row.id);
          return sendJson(res, 200, { ok: true, user }, { 'Set-Cookie': cookie });
        }
        if (pathname === '/api/auth/logout' && method === 'POST') {
          const token = auth.parseCookies(req)[auth.COOKIE_NAME];
          if (token) await db.deleteSession(auth.hashToken(token));
          return sendJson(res, 200, { ok: true }, { 'Set-Cookie': auth.clearSessionCookie(COOKIE_SECURE) });
        }
        if (pathname === '/api/auth/me' && method === 'GET') {
          const user = await currentUser(req);
          return sendJson(res, 200, { ok: true, user: user ? { id: user.id, name: user.name, email: user.email, role: user.role, created_at: user.created_at } : null });
        }


        if (pathname === '/api/tools/pdf-text-edit/status' && method === 'GET') {
          return sendJson(res, 200, { ok: true, available: await checkPymupdf() });
        }
        if (pathname === '/api/tools/pdf-text-edit' && method === 'POST') {
          if (rateLimited(req.socket.remoteAddress || 'unknown')) return sendError(res, 429, 'Too many tries. Please wait and try again.');
          if (!(await checkPymupdf())) {
            return sendError(res, 503, 'Proper PDF text editing is not available on this server right now (PyMuPDF missing). Your file was not changed. Please try again later or ask the admin to enable it.');
          }
          const raw = await readRawBody(req, 28 * 1024 * 1024);
          let body;
          try { body = JSON.parse(raw); } catch { return sendError(res, 400, 'Invalid request.'); }
          if (!body.pdf || !Array.isArray(body.edits) || !body.edits.length) {
            return sendError(res, 400, 'Send the PDF and at least one text edit.');
          }
          if (body.edits.length > 200) return sendError(res, 400, 'Too many edits in one go (200 limit).');
          const result = await runPdfTextEdit({ pdf: body.pdf, edits: body.edits });
          if (!result.ok) {
            if (result.error === 'pymupdf-unavailable') {
              pymupdfAvailable = false;
              return sendError(res, 503, 'Proper PDF text editing is not available on this server right now. Your file was not changed.');
            }
            return sendError(res, 400, `Could not edit that PDF: ${result.error}`);
          }
          return sendJson(res, 200, { ok: true, pdf: result.pdf });
        }

        // Everything below needs login.
        const user = await currentUser(req);
        if (!user) return sendError(res, 401, 'Please log in first.');

        if (pathname === '/api/projects' && method === 'GET') {
          return sendJson(res, 200, { ok: true, projects: await db.listProjects(user.id) });
        }
        if (pathname === '/api/projects' && method === 'POST') {
          const body = await readBody(req);
          const clean = cleanProjectInput(body);
          if (clean.error) return sendError(res, 400, clean.error);
          const project = await db.createProject(user.id, clean);
          return sendJson(res, 201, { ok: true, project });
        }
        const projectMatch = pathname.match(/^\/api\/projects\/([\w-]+)$/);
        if (projectMatch) {
          const id = projectMatch[1];
          if (method === 'GET') {
            const project = await db.getProject(user.id, id);
            if (!project) return sendError(res, 404, 'Project not found.');
            return sendJson(res, 200, { ok: true, project });
          }
          if (method === 'PUT') {
            const body = await readBody(req);
            const clean = cleanProjectInput({
              kind: body.kind, title: body.title, data: body.data,
            });
            if (clean.error) return sendError(res, 400, clean.error);
            const project = await db.updateProject(user.id, id, clean);
            if (!project) return sendError(res, 404, 'Project not found.');
            return sendJson(res, 200, { ok: true, project });
          }
          if (method === 'DELETE') {
            const deleted = await db.deleteProject(user.id, id);
            if (!deleted) return sendError(res, 404, 'Project not found.');
            return sendJson(res, 200, { ok: true });
          }
        }
        if (pathname === '/api/history' && method === 'GET') {
          return sendJson(res, 200, { ok: true, history: await db.listHistory(user.id, 50) });
        }
        if (pathname === '/api/history' && method === 'POST') {
          const body = await readBody(req);
          const tool = String(body.tool || '').trim().slice(0, 60);
          const action = String(body.action || '').trim().slice(0, 120);
          if (!tool || !action) return sendError(res, 400, 'History needs a tool and an action.');
          await db.addHistory(user.id, { tool, action, detail: String(body.detail || '') });
          return sendJson(res, 201, { ok: true });
        }
        if (pathname === '/api/history' && method === 'DELETE') {
          const cleared = await db.clearHistory(user.id);
          return sendJson(res, 200, { ok: true, cleared });
        }
        if (pathname === '/api/admin/stats' && method === 'GET') {
          if (user.role !== 'admin') return sendError(res, 403, 'Admin only.');
          return sendJson(res, 200, { ok: true, stats: await db.adminStats() });
        }
        return sendError(res, 404, 'Not found.');
      }

      // ---------- Vendor libraries (local node_modules) ----------
      if (VENDOR[pathname] || TESSERACT_CORE_RE.test(pathname) || PDFJS_ASSET_RE.test(pathname)) {
        const assetMatch = pathname.match(PDFJS_ASSET_RE);
        const rel = VENDOR[pathname] || (assetMatch
          ? path.join('pdfjs-dist', assetMatch[1], assetMatch[2])
          : path.join('tesseract.js-core', path.basename(pathname)));
        const file = path.join(ROOT, 'node_modules', rel);
        if (!fs.existsSync(file)) return sendError(res, 404, 'Library not installed. Run npm install.');
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
          'Cache-Control': 'public, max-age=86400',
        });
        return fs.createReadStream(file).pipe(res);
      }

      // ---------- Static app ----------
      if (req.method !== 'GET' && req.method !== 'HEAD') return sendError(res, 405, 'Method not allowed.');
      let filePath = path.join(PUBLIC, pathname === '/' ? 'index.html' : pathname);
      if (!filePath.startsWith(PUBLIC)) return sendError(res, 403, 'Forbidden.');
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        // SPA fallback for app routes; real missing files with extensions 404.
        if (path.extname(pathname)) return sendError(res, 404, 'Not found.');
        filePath = path.join(PUBLIC, 'index.html');
      }
      const ext = path.extname(filePath);
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': ['.html', '.css', '.js'].includes(ext) ? 'no-cache' : 'public, max-age=3600',
      });
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) console.error('Server error:', err.message);
      if (!res.headersSent) sendError(res, status, status >= 500 ? 'Something went wrong on the server. Please try again.' : err.message);
      else res.end();
    }
  });

  server.db = db;
  return server;
}

if (require.main === module) {
  createServer().then((server) => {
    server.listen(PORT, HOST, () => {
      console.log(`File Nanban by CodeQor running at http://${HOST}:${PORT} (db: ${server.db.mode})`);
    });
  }).catch((err) => {
    console.error('Failed to start:', err.message);
    process.exit(1);
  });
}

module.exports = { createServer, VENDOR };
