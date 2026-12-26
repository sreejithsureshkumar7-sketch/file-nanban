'use strict';
// Database layer — one async interface, two adapters (house pattern):
//   DATABASE_URL set   -> cloud Postgres (Neon; survives free-host sleep)
//   DATABASE_URL unset -> local SQLite file via node:sqlite (zero setup)
// The server stores ONLY accounts, saved projects (text / slide JSON /
// scan metadata) and a conversion history log. Uploaded file contents
// are never sent to or stored on the server; tools run in the browser.

const crypto = require('node:crypto');

const SCHEMA_VERSION = 2;
let lastTimestampMs = 0;
function now() {
  const ms = Math.max(Date.now(), lastTimestampMs + 1);
  lastTimestampMs = ms;
  return new Date(ms).toISOString();
}

const PROJECT_KINDS = ['ppt', 'document', 'scan', 'note'];

function buildDb({ mode, q, close }) {
  const count = async (sql, params = []) => Number((await q(sql, params)).rows[0].c);

  function publicUser(row) {
    if (!row) return null;
    return { id: row.id, name: row.name, email: row.email, role: row.role, created_at: row.created_at };
  }
  async function countUsers() { return count('SELECT COUNT(*) AS c FROM users'); }
  async function createUser({ name, email, passwordHash, role = 'user' }) {
    const id = crypto.randomUUID();
    await q(`INSERT INTO users (id,name,email,password_hash,role,created_at)
             VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, name, String(email).trim().toLowerCase(), passwordHash, role, now()]);
    return getUserById(id);
  }
  async function getUserByEmail(email) {
    const { rows } = await q('SELECT * FROM users WHERE email=$1', [String(email).trim().toLowerCase()]);
    return rows[0] || null;
  }
  async function getUserById(id) {
    const { rows } = await q('SELECT * FROM users WHERE id=$1', [id]);
    return rows[0] ? publicUser(rows[0]) : null;
  }
  async function setRole(userId, role) {
    await q('UPDATE users SET role=$1 WHERE id=$2', [role, userId]);
    return getUserById(userId);
  }
  async function createSession(userId, tokenHash, expiresAt) {
    const id = crypto.randomUUID();
    await q('INSERT INTO sessions (id,user_id,token_hash,created_at,expires_at) VALUES ($1,$2,$3,$4,$5)',
      [id, userId, tokenHash, now(), expiresAt]);
    return id;
  }
  async function getSessionUser(tokenHash) {
    const { rows } = await q(`SELECT u.*, s.id AS session_id, s.expires_at
      FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1`, [tokenHash]);
    const row = rows[0];
    if (!row) return null;
    if (new Date(row.expires_at).getTime() < Date.now()) {
      await q('DELETE FROM sessions WHERE id=$1', [row.session_id]);
      return null;
    }
    return { ...publicUser(row), sessionId: row.session_id };
  }
  async function deleteSession(tokenHash) { await q('DELETE FROM sessions WHERE token_hash=$1', [tokenHash]); }

  // ---------- Projects (saved work: document text, PPT slides JSON, scan metadata) ----------
  function publicProject(row, withData) {
    if (!row) return null;
    const out = {
      id: row.id, kind: row.kind, title: row.title,
      created_at: row.created_at, updated_at: row.updated_at,
    };
    if (withData) out.data = row.data;
    return out;
  }
  async function createProject(userId, { kind, title, data }) {
    const id = crypto.randomUUID();
    const ts = now();
    await q(`INSERT INTO projects (id,user_id,kind,title,data,created_at,updated_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id, userId, kind, title, data, ts, ts]);
    return getProject(userId, id);
  }
  async function listProjects(userId, limit = 100) {
    const { rows } = await q(
      'SELECT id,kind,title,created_at,updated_at FROM projects WHERE user_id=$1 ORDER BY updated_at DESC LIMIT $2',
      [userId, Math.min(Math.max(Number(limit) || 100, 1), 200)]);
    return rows.map((r) => publicProject(r, false));
  }
  async function getProject(userId, id) {
    const { rows } = await q('SELECT * FROM projects WHERE id=$1 AND user_id=$2', [id, userId]);
    return rows[0] ? publicProject(rows[0], true) : null;
  }
  async function updateProject(userId, id, { kind, title, data }) {
    const cur = await getProject(userId, id);
    if (!cur) return null;
    await q('UPDATE projects SET kind=$1, title=$2, data=$3, updated_at=$4 WHERE id=$5 AND user_id=$6', [
      kind != null ? kind : cur.kind,
      title != null ? title : cur.title,
      data != null ? data : cur.data,
      now(), id, userId]);
    return getProject(userId, id);
  }
  async function deleteProject(userId, id) {
    const res = await q('DELETE FROM projects WHERE id=$1 AND user_id=$2', [id, userId]);
    return res.rowCount > 0;
  }

  // ---------- Conversion history log ----------
  async function addHistory(userId, { tool, action, detail = '' }) {
    const id = crypto.randomUUID();
    await q(`INSERT INTO history (id,user_id,tool,action,detail,created_at)
             VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, userId, tool, action, String(detail).slice(0, 300), now()]);
    return id;
  }
  async function listHistory(userId, limit = 50) {
    const { rows } = await q(
      'SELECT id,tool,action,detail,created_at FROM history WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2',
      [userId, Math.min(Math.max(Number(limit) || 50, 1), 200)]);
    return rows;
  }
  async function clearHistory(userId) {
    const res = await q('DELETE FROM history WHERE user_id=$1', [userId]);
    return res.rowCount;
  }

  async function adminStats() {
    const users = await count('SELECT COUNT(*) AS c FROM users');
    const projects = await count('SELECT COUNT(*) AS c FROM projects');
    const history = await count('SELECT COUNT(*) AS c FROM history');
    const { rows: byTool } = await q(
      'SELECT tool, COUNT(*) AS c FROM history GROUP BY tool ORDER BY c DESC');
    const { rows: byKind } = await q(
      'SELECT kind, COUNT(*) AS c FROM projects GROUP BY kind ORDER BY c DESC');
    const { rows: recentUsers } = await q(
      'SELECT id,name,email,role,created_at FROM users ORDER BY created_at DESC LIMIT 20');
    return {
      users, projects, history,
      historyByTool: byTool.map((r) => ({ tool: r.tool, count: Number(r.c) })),
      projectsByKind: byKind.map((r) => ({ kind: r.kind, count: Number(r.c) })),
      recentUsers,
    };
  }

  // Self-serve account deletion (Play requirement): removes the account
  // and every server row that belongs to it. Files were never stored.
  async function deleteUserAccount(userId) {
    await q('DELETE FROM sessions WHERE user_id=$1', [userId]);
    await q('DELETE FROM projects WHERE user_id=$1', [userId]);
    await q('DELETE FROM history WHERE user_id=$1', [userId]);
    const res = await q('DELETE FROM users WHERE id=$1', [userId]);
    return res.rowCount > 0;
  }

  return {
    mode, close, countUsers, createUser, getUserByEmail, getUserById, setRole,
    deleteUserAccount,
    createSession, getSessionUser, deleteSession,
    createProject, listProjects, getProject, updateProject, deleteProject,
    addHistory, listHistory, clearHistory, adminStats,
  };
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS schema_migrations (
     version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
     password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user'
       CHECK (role IN ('user','admin')),
     created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     token_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS projects (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     kind TEXT NOT NULL CHECK (kind IN ('ppt','document','scan','note')),
     title TEXT NOT NULL, data TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS history (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     tool TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL)`,
  'CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id, updated_at)',
  'CREATE INDEX IF NOT EXISTS idx_history_user ON history(user_id, created_at)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)',
  // users.email is UNIQUE (its own index); projects/history/sessions are
  // always queried by user_id, covered by the indexes above.
];

async function recordMigration(q) {
  await q('INSERT INTO schema_migrations (version, applied_at) VALUES ($1,$2) ON CONFLICT (version) DO NOTHING',
    [SCHEMA_VERSION, now()]);
}

function openDb(dbPath) {
  const { DatabaseSync } = require('node:sqlite');
  const raw = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') raw.exec('PRAGMA journal_mode = WAL;');
  raw.exec('PRAGMA busy_timeout = 5000;');
  raw.exec('PRAGMA foreign_keys = ON;');
  for (const stmt of SCHEMA_STATEMENTS) raw.exec(stmt);
  const toSqlite = (sql) => sql.replace(/\$\d+/g, '?');
  const q = async (sql, params = []) => {
    const stmt = raw.prepare(toSqlite(sql));
    if (/^\s*(SELECT|WITH)/i.test(sql)) {
      const rows = stmt.all(...params);
      return { rows, rowCount: rows.length };
    }
    const info = stmt.run(...params);
    return { rows: [], rowCount: Number(info.changes) };
  };
  const db = buildDb({ mode: 'sqlite', q, close: async () => raw.close() });
  db.ready = recordMigration(q);
  return db;
}

function postgresSsl(connectionString) {
  try {
    const host = new URL(connectionString).hostname;
    if (host === 'localhost' || host === '127.0.0.1') return false;
    return { rejectUnauthorized: true };
  } catch { return { rejectUnauthorized: true }; }
}

async function openPostgresDb({ connectionString, pool: injectedPool } = {}) {
  let pool = injectedPool;
  let ownPool = false;
  if (!pool) {
    if (!connectionString) throw new Error('DATABASE_URL is not set.');
    let parsed;
    try { parsed = new URL(connectionString); }
    catch { throw new Error('DATABASE_URL format is invalid. Paste the Neon pooled connection string exactly as given.'); }
    if (!/^postgres(ql)?:$/.test(parsed.protocol)) {
      throw new Error('DATABASE_URL must start with postgresql://');
    }
    parsed.searchParams.delete('sslmode');
    const { Pool } = require('pg');
    pool = new Pool({
      connectionString: parsed.toString(), ssl: postgresSsl(connectionString),
      max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000,
    });
    ownPool = true;
    pool.on('error', (err) => console.error('Database pool error:', err.code || 'unknown'));
  }
  const q = async (sql, params = []) => {
    const res = await pool.query(sql, params);
    return { rows: res.rows, rowCount: res.rowCount == null ? res.rows.length : res.rowCount };
  };
  try {
    const existing = new Set((await pool.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public'")).rows.map((r) => r.table_name));
    for (const stmt of SCHEMA_STATEMENTS) {
      const m = stmt.match(/CREATE TABLE IF NOT EXISTS (\w+)/);
      if (m && existing.has(m[1])) continue;
      await pool.query(stmt);
    }
    await recordMigration(q);
  } catch (err) {
    if (ownPool) { try { await pool.end(); } catch { /* ignore */ } }
    throw err;
  }
  const db = buildDb({ mode: 'postgres', q, close: async () => { await pool.end(); } });
  db.ready = Promise.resolve();
  return db;
}

async function createDb(options = {}) {
  const connectionString = options.databaseUrl || process.env.DATABASE_URL || '';
  if (options.dbPool || connectionString) {
    return openPostgresDb({ connectionString, pool: options.dbPool });
  }
  const db = openDb(options.dbPath || ':memory:');
  await db.ready;
  return db;
}

module.exports = { openDb, openPostgresDb, createDb, SCHEMA_VERSION, PROJECT_KINDS };
