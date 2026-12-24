'use strict';
// Conversion/editing history log for the logged-in user.
const { sendJson, readJsonBody } = require('../utils/http');
const { validateHistory } = require('../utils/validation');
const { requireUser } = require('../middleware/auth');

async function listHistory(ctx) {
  const user = await requireUser(ctx);
  sendJson(ctx.res, 200, { ok: true, history: await ctx.db.listHistory(user.id, 50) });
}

async function addHistory(ctx) {
  const user = await requireUser(ctx);
  const clean = validateHistory(await readJsonBody(ctx.req, ctx.config.maxJsonBodyBytes));
  await ctx.db.addHistory(user.id, clean);
  sendJson(ctx.res, 201, { ok: true });
}

async function clearHistory(ctx) {
  const user = await requireUser(ctx);
  const cleared = await ctx.db.clearHistory(user.id);
  sendJson(ctx.res, 200, { ok: true, cleared });
}

module.exports = [
  { method: 'GET', path: '/api/history', handler: listHistory },
  { method: 'POST', path: '/api/history', handler: addHistory },
  { method: 'DELETE', path: '/api/history', handler: clearHistory },
];
