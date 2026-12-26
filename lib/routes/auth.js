'use strict';
// Auth routes: register / login / logout / me.
// Passwords are scrypt-hashed; sessions are HttpOnly cookies (hash stored).
const auth = require('../services/auth');
const { sendJson, HttpError } = require('../utils/http');
const { readJsonBody } = require('../utils/http');
const { validateRegister, validateLogin } = require('../utils/validation');
const { currentUser, requireUser, startSession } = require('../middleware/auth');

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id, name: user.name, email: user.email,
    role: user.role, created_at: user.created_at,
  };
}

async function register(ctx) {
  if (ctx.limiters.auth(ctx.req.socket.remoteAddress)) {
    throw new HttpError(429, 'Too many tries. Please wait and try again.');
  }
  const { name, email, password } = validateRegister(
    await readJsonBody(ctx.req, ctx.config.maxJsonBodyBytes));
  if (await ctx.db.getUserByEmail(email)) {
    throw new HttpError(409, 'An account with this email already exists. Please log in.');
  }
  const role = ctx.config.adminEmail && email === ctx.config.adminEmail ? 'admin' : 'user';
  let user;
  try {
    user = await ctx.db.createUser({
      name, email, passwordHash: auth.hashPassword(password), role,
    });
  } catch (err) {
    // Unique-email race between the check above and the insert.
    if (/unique|duplicate/i.test(String(err.message || ''))) {
      throw new HttpError(409, 'An account with this email already exists. Please log in.');
    }
    throw err;
  }
  const cookie = await startSession(ctx, user.id);
  sendJson(ctx.res, 201, { ok: true, user: publicUser(user) }, { 'Set-Cookie': cookie });
}

async function login(ctx) {
  if (ctx.limiters.auth(ctx.req.socket.remoteAddress)) {
    throw new HttpError(429, 'Too many tries. Please wait and try again.');
  }
  const { email, password } = validateLogin(
    await readJsonBody(ctx.req, ctx.config.maxJsonBodyBytes));
  const row = await ctx.db.getUserByEmail(email);
  // Verify against a dummy hash when the email is unknown so response
  // timing does not reveal whether the account exists.
  const passwordOk = auth.verifyPassword(
    password, row ? row.password_hash : auth.DUMMY_PASSWORD_HASH);
  if (!row || !passwordOk) {
    throw new HttpError(401, 'Email or password is wrong. Please check and try again.');
  }
  // If ADMIN_EMAIL was set after registration, promote on login.
  if (ctx.config.adminEmail && email === ctx.config.adminEmail && row.role !== 'admin') {
    await ctx.db.setRole(row.id, 'admin');
  }
  const cookie = await startSession(ctx, row.id);
  const user = await ctx.db.getUserById(row.id);
  sendJson(ctx.res, 200, { ok: true, user: publicUser(user) }, { 'Set-Cookie': cookie });
}

async function logout(ctx) {
  const token = auth.parseCookies(ctx.req)[auth.COOKIE_NAME];
  if (token) await ctx.db.deleteSession(auth.hashToken(token));
  sendJson(ctx.res, 200, { ok: true },
    { 'Set-Cookie': auth.clearSessionCookie(ctx.config.cookieSecure) });
}

async function me(ctx) {
  const user = await currentUser(ctx);
  sendJson(ctx.res, 200, { ok: true, user: publicUser(user) });
}

// Password-confirmed self-serve deletion (in-app + /delete-account page).
async function deleteAccount(ctx) {
  const user = await requireUser(ctx);
  if (ctx.limiters.auth(ctx.req.socket.remoteAddress)) {
    throw new HttpError(429, 'Too many tries. Please wait and try again.');
  }
  const body = await readJsonBody(ctx.req, ctx.config.maxJsonBodyBytes);
  if (typeof body.password !== 'string' || !body.password) {
    throw new HttpError(400, 'Enter your password to delete your account.');
  }
  const row = await ctx.db.getUserByEmail(user.email);
  if (!row || !auth.verifyPassword(body.password, row.password_hash)) {
    throw new HttpError(401, 'Password is not correct. Your account was not deleted.');
  }
  if (!(await ctx.db.deleteUserAccount(user.id))) {
    throw new HttpError(404, 'Account not found.');
  }
  sendJson(ctx.res, 200,
    { ok: true, message: 'Your account and its server data have been deleted.' },
    { 'Set-Cookie': auth.clearSessionCookie(ctx.config.cookieSecure) });
}

module.exports = [
  { method: 'POST', path: '/api/auth/register', handler: register },
  { method: 'POST', path: '/api/auth/login', handler: login },
  { method: 'POST', path: '/api/auth/logout', handler: logout },
  { method: 'GET', path: '/api/auth/me', handler: me },
  { method: 'POST', path: '/api/profile/delete', handler: deleteAccount },
];
