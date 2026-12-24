'use strict';
// API router — explicit route table, no framework.
// Unknown /api path -> 404 JSON. Known path, wrong method -> 405 JSON.
const { sendError } = require('../utils/http');

const ROUTES = [
  ...require('./health'),
  ...require('./auth'),
  ...require('./projects'),
  ...require('./history'),
  ...require('./admin'),
  ...require('./pdf-edit'),
];

function matchPath(route, pathname) {
  if (typeof route.path === 'string') {
    return route.path === pathname ? {} : null;
  }
  const m = pathname.match(route.path);
  if (!m) return null;
  return { [route.param || 'id']: m[1] };
}

// Returns true when the request was an API request (handled or 404/405).
async function handleApi(ctx) {
  if (!ctx.pathname.startsWith('/api/')) return false;
  let pathKnown = false;
  for (const route of ROUTES) {
    const params = matchPath(route, ctx.pathname);
    if (!params) continue;
    pathKnown = true;
    if (route.method !== ctx.req.method) continue;
    ctx.params = params;
    await route.handler(ctx);
    return true;
  }
  if (pathKnown) sendError(ctx.res, 405, 'Method not allowed.');
  else sendError(ctx.res, 404, 'Not found.');
  return true;
}

module.exports = { handleApi, ROUTES };
