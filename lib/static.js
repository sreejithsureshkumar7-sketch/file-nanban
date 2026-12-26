'use strict';
// Static app shell + browser libraries served locally from node_modules
// (no CDN dependency, works offline after first load via service worker).
const fs = require('node:fs');
const path = require('node:path');
const { sendError } = require('./utils/http');

const VENDOR = {
  '/vendor/pdf-lib.min.js': 'pdf-lib/dist/pdf-lib.min.js',
  '/vendor/pdf.min.js': 'pdfjs-dist/build/pdf.min.js',
  '/vendor/pdf.worker.min.js': 'pdfjs-dist/build/pdf.worker.min.js',
  '/vendor/pptxgen.bundle.js': 'pptxgenjs/dist/pptxgen.bundle.js',
  '/vendor/jszip.min.js': 'jszip/dist/jszip.min.js',
  '/vendor/mammoth.browser.min.js': 'mammoth/mammoth.browser.min.js',
  '/vendor/xlsx.full.min.js': 'xlsx/dist/xlsx.full.min.js',
  '/vendor/tesseract.min.js': 'tesseract.js/dist/tesseract.min.js',
  '/vendor/tesseract-worker.min.js': 'tesseract.js/dist/worker.min.js',
  // OCR language data from npm packages (keeps binary data out of git).
  '/lang/eng.traineddata.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  '/lang/tam.traineddata.gz': '@tesseract.js-data/tam/4.0.0_best_int/tam.traineddata.gz',
};
const TESSERACT_CORE_RE = /^\/vendor\/tesseract-core\/(tesseract-core(-simd)?(-lstm)?\.wasm\.js)$/;
const PDFJS_ASSET_RE = /^\/vendor\/(standard_fonts|cmaps)\/([\w.-]+)$/;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.gz': 'application/gzip', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
};

function serveFile(req, res, file, cacheControl) {
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
    'Cache-Control': cacheControl,
  });
  if (req.method === 'HEAD') return res.end();
  return fs.createReadStream(file).pipe(res);
}

// Returns true when the request was handled (vendor or static).
function serveStatic(ctx) {
  const { req, res, pathname, config } = ctx;

  if (VENDOR[pathname] || TESSERACT_CORE_RE.test(pathname) || PDFJS_ASSET_RE.test(pathname)) {
    const assetMatch = pathname.match(PDFJS_ASSET_RE);
    const rel = VENDOR[pathname] || (assetMatch
      ? path.join('pdfjs-dist', assetMatch[1], assetMatch[2])
      : path.join('tesseract.js-core', path.basename(pathname)));
    const file = path.join(config.root, 'node_modules', rel);
    if (!fs.existsSync(file)) {
      sendError(res, 404, 'Library not installed. Run npm install.');
      return true;
    }
    serveFile(req, res, file, 'public, max-age=86400');
    return true;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendError(res, 405, 'Method not allowed.');
    return true;
  }
  // Clean public legal routes (Play privacy + account-deletion URLs).
  // Game privacy pages are hosted here too, clearly titled per game.
  const LEGAL_ROUTES = {
    '/privacy': 'privacy.html',
    '/delete-account': 'delete-account.html',
    '/privacy/population-city': 'privacy-population-city.html',
    '/privacy/veeran': 'privacy-veeran.html',
    '/privacy/aindhu-thinai-adventure': 'privacy-aindhu-thinai-adventure.html',
    '/privacy/zombie-city-survival': 'privacy-zombie-city-survival.html',
  };
  let filePath = path.join(config.publicDir,
    LEGAL_ROUTES[pathname] || (pathname === '/' ? 'index.html' : pathname));
  // Path-traversal guard: resolved file must stay inside public/.
  if (!filePath.startsWith(config.publicDir + path.sep) && filePath !== config.publicDir) {
    sendError(res, 403, 'Forbidden.');
    return true;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // SPA fallback for app routes; real missing files with extensions 404.
    if (path.extname(pathname)) {
      sendError(res, 404, 'Not found.');
      return true;
    }
    filePath = path.join(config.publicDir, 'index.html');
  }
  const ext = path.extname(filePath);
  // HTML/CSS/JS are no-cache so a new design never mixes with stale files
  // (the giant-icon bug); versioned URLs + network-first SW back this up.
  const cacheControl = ['.html', '.css', '.js'].includes(ext)
    ? 'no-cache' : 'public, max-age=3600';
  serveFile(req, res, filePath, cacheControl);
  return true;
}

module.exports = { serveStatic, VENDOR };
