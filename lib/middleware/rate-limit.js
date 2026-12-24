'use strict';
// Small in-memory per-IP rate limiter (single-instance free host).
// Separate buckets so PDF editing cannot lock a user out of login, etc.
function createRateLimiter({ limit, windowMs }) {
  const attempts = new Map();
  return function isRateLimited(ip) {
    const key = ip || 'unknown';
    const nowMs = Date.now();
    let rec = attempts.get(key);
    if (!rec || nowMs > rec.resetAt) {
      rec = { count: 0, resetAt: nowMs + windowMs };
      attempts.set(key, rec);
    }
    rec.count += 1;
    // Opportunistic cleanup so the map cannot grow forever.
    if (attempts.size > 5000) {
      for (const [k, v] of attempts) if (nowMs > v.resetAt) attempts.delete(k);
    }
    return rec.count > limit;
  };
}

module.exports = { createRateLimiter };
