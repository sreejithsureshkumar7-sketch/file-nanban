'use strict';
// Security headers on every response.
// CSP notes: the app is same-origin only (no CDN). Inline <style> in
// index.html is the critical anti-giant-icon CSS, and templates use a few
// inline style attributes for user-content colours, so style-src needs
// 'unsafe-inline'. Scripts are all external files. WASM (Tesseract OCR)
// needs 'wasm-unsafe-eval'. Workers (pdf.js/Tesseract) + canvas/blob
// downloads need blob:. Camera is allowed for the scanner, same-origin only.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

function securityHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('Permissions-Policy',
    'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
}

module.exports = { securityHeaders, CSP };
