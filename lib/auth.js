'use strict';
// Auth — Node built-ins only. Passwords: scrypt + per-user salt.
// Sessions: random token in HttpOnly cookie; only SHA-256 hash stored.
const crypto = require('node:crypto');
const COOKIE_NAME = 'filenanban_session';
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored).split(':');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const candidate = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  } catch { return false; }
}
function newSessionToken() { return crypto.randomBytes(32).toString('hex'); }
function hashToken(token) { return crypto.createHash('sha256').update(String(token)).digest('hex'); }
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      try { out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim()); }
      catch { out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim(); }
    }
  }
  return out;
}
function sessionCookie(token, maxAgeSeconds, secure = false) {
  const base = `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
  return secure ? `${base}; Secure` : base;
}
function clearSessionCookie(secure = false) {
  const base = `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;
  return secure ? `${base}; Secure` : base;
}
module.exports = { COOKIE_NAME, hashPassword, verifyPassword, newSessionToken, hashToken, parseCookies, sessionCookie, clearSessionCookie };
