'use strict';
// Session lookup + route guards. Sessions are random tokens in an
// HttpOnly cookie; only the SHA-256 hash is stored in the database.
const auth = require('../services/auth');
const { HttpError } = require('../utils/http');

async function currentUser(ctx) {
  const token = auth.parseCookies(ctx.req)[auth.COOKIE_NAME];
  if (!token) return null;
  return ctx.db.getSessionUser(auth.hashToken(token));
}

async function requireUser(ctx) {
  const user = await currentUser(ctx);
  if (!user) throw new HttpError(401, 'Please log in first.');
  return user;
}

async function requireAdmin(ctx) {
  const user = await requireUser(ctx);
  if (user.role !== 'admin') throw new HttpError(403, 'Admin only.');
  return user;
}

async function startSession(ctx, userId) {
  const token = auth.newSessionToken();
  const maxAgeSeconds = ctx.config.sessionDays * 24 * 3600;
  const expiresAt = new Date(Date.now() + maxAgeSeconds * 1000).toISOString();
  await ctx.db.createSession(userId, auth.hashToken(token), expiresAt);
  return auth.sessionCookie(token, maxAgeSeconds, ctx.config.cookieSecure);
}

module.exports = { currentUser, requireUser, requireAdmin, startSession };
