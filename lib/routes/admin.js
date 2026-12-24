'use strict';
// Admin statistics — admin role only (403 for normal users, 401 guest).
const { sendJson } = require('../utils/http');
const { requireAdmin } = require('../middleware/auth');

async function adminStats(ctx) {
  await requireAdmin(ctx);
  sendJson(ctx.res, 200, { ok: true, stats: await ctx.db.adminStats() });
}

module.exports = [
  { method: 'GET', path: '/api/admin/stats', handler: adminStats },
];
