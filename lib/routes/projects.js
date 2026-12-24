'use strict';
// Saved projects (document text / PPT slides JSON / scan record).
// Every query is scoped to the logged-in user — another user's project
// is indistinguishable from a missing one (404, no existence leak).
const { sendJson, readJsonBody, HttpError } = require('../utils/http');
const { validateProject } = require('../utils/validation');
const { requireUser } = require('../middleware/auth');

async function listProjects(ctx) {
  const user = await requireUser(ctx);
  sendJson(ctx.res, 200, { ok: true, projects: await ctx.db.listProjects(user.id) });
}

async function createProject(ctx) {
  const user = await requireUser(ctx);
  const clean = validateProject(await readJsonBody(ctx.req, ctx.config.maxJsonBodyBytes));
  const project = await ctx.db.createProject(user.id, clean);
  sendJson(ctx.res, 201, { ok: true, project });
}

async function getProject(ctx) {
  const user = await requireUser(ctx);
  const project = await ctx.db.getProject(user.id, ctx.params.id);
  if (!project) throw new HttpError(404, 'Project not found.');
  sendJson(ctx.res, 200, { ok: true, project });
}

async function updateProject(ctx) {
  const user = await requireUser(ctx);
  const clean = validateProject(await readJsonBody(ctx.req, ctx.config.maxJsonBodyBytes));
  const project = await ctx.db.updateProject(user.id, ctx.params.id, clean);
  if (!project) throw new HttpError(404, 'Project not found.');
  sendJson(ctx.res, 200, { ok: true, project });
}

async function deleteProject(ctx) {
  const user = await requireUser(ctx);
  const deleted = await ctx.db.deleteProject(user.id, ctx.params.id);
  if (!deleted) throw new HttpError(404, 'Project not found.');
  sendJson(ctx.res, 200, { ok: true });
}

module.exports = [
  { method: 'GET', path: '/api/projects', handler: listProjects },
  { method: 'POST', path: '/api/projects', handler: createProject },
  { method: 'GET', path: /^\/api\/projects\/([\w-]+)$/, param: 'id', handler: getProject },
  { method: 'PUT', path: /^\/api\/projects\/([\w-]+)$/, param: 'id', handler: updateProject },
  { method: 'DELETE', path: /^\/api\/projects\/([\w-]+)$/, param: 'id', handler: deleteProject },
];
