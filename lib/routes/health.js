'use strict';
// Health check for Render + uptime checks. No user data.
const { sendJson } = require('../utils/http');

async function health(ctx) {
  sendJson(ctx.res, 200, {
    ok: true,
    app: 'File Nanban by CodeQor',
    version: '1.0.0',
    db: ctx.db.mode,
    time: new Date().toISOString(),
  });
}

module.exports = [
  { method: 'GET', path: '/api/health', handler: health },
];
