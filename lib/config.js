'use strict';
// Central configuration — environment variables only, no secrets in code.
// Names are documented in .env.example / README; values never live in git.
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function loadConfig(options = {}) {
  const sessionDays = Number(process.env.SESSION_DAYS || 30);
  return {
    root: ROOT,
    publicDir: path.join(ROOT, 'public'),
    port: Number(process.env.PORT || 3000),
    host: process.env.HOST || '127.0.0.1',
    sessionDays: Number.isFinite(sessionDays) && sessionDays > 0 ? sessionDays : 30,
    // Secure cookie in production (Render sets COOKIE_SECURE=true).
    cookieSecure: process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production',
    adminEmail: String(process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
    databaseUrl: options.databaseUrl || process.env.DATABASE_URL || '',
    dbPath: options.dbPath || process.env.DB_PATH || path.join(ROOT, 'data', 'file-nanban.db'),
    pythonBin: process.env.PYTHON_BIN || '',
    // Saved projects are text/JSON only; PDF text edit has its own limit.
    maxJsonBodyBytes: 2.5 * 1024 * 1024,
    maxPdfEditBodyBytes: 28 * 1024 * 1024,
  };
}

module.exports = { loadConfig, ROOT };
