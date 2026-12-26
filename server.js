'use strict';
// File Nanban by CodeQor — thin server bootstrap (vanilla Node http).
// Structure: lib/routes (API), lib/services (auth, PDF text edit),
// lib/models (database), lib/middleware (auth guard, rate limit,
// security headers), lib/utils (HTTP + validation), lib/static.js
// (app shell + vendor libraries). Tools run in the browser; the server
// stores only accounts, saved projects and history. The single file
// exception is proper PDF text removal (login + consent, in memory,
// never stored) — see lib/routes/pdf-edit.js.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { loadConfig } = require('./lib/config');
const { createDb } = require('./lib/models/db');
const { createPdfTextEditService } = require('./lib/services/pdf-text-edit');
const { createRateLimiter } = require('./lib/middleware/rate-limit');
const { securityHeaders } = require('./lib/middleware/security');
const { handleApi } = require('./lib/routes');
const { serveStatic, VENDOR } = require('./lib/static');
const { sendError } = require('./lib/utils/http');

async function createServer(options = {}) {
  const config = loadConfig(options);
  if (config.dbPath !== ':memory:' && !options.dbPool && !config.databaseUrl) {
    fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  }
  const db = options.db || await createDb({
    dbPath: config.dbPath, dbPool: options.dbPool, databaseUrl: config.databaseUrl,
  });
  const limiters = {
    auth: createRateLimiter({ limit: 40, windowMs: 15 * 60 * 1000 }),
    pdfEdit: createRateLimiter({ limit: 30, windowMs: 15 * 60 * 1000 }),
    // IP backstop is higher: a whole college can share one WiFi IP.
    pdfEditIp: createRateLimiter({ limit: 150, windowMs: 15 * 60 * 1000 }),
  };
  const pdfEdit = createPdfTextEditService(config);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const pathname = decodeURIComponent(url.pathname);
      securityHeaders(req, res);
      const ctx = { req, res, pathname, db, config, limiters, pdfEdit, params: {} };
      if (await handleApi(ctx)) return;
      serveStatic(ctx);
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) console.error('Server error:', err.message);
      if (!res.headersSent) {
        sendError(res, status,
          status >= 500 ? 'Something went wrong on the server. Please try again.' : err.message);
      } else res.end();
    }
  });

  server.db = db;
  return server;
}

if (require.main === module) {
  const config = loadConfig();
  createServer().then((server) => {
    server.listen(config.port, config.host, () => {
      console.log(`File Nanban by CodeQor running at http://${config.host}:${config.port} (db: ${server.db.mode})`);
    });
  }).catch((err) => {
    console.error('Failed to start:', err.message);
    process.exit(1);
  });
}

module.exports = { createServer, VENDOR };
