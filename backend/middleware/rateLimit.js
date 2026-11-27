// Small in-memory fixed-window limiter for single-instance deployments.
// Use a shared store (e.g. Redis) before running multiple backend instances.
const buckets = new Map();

function rateLimit({ windowMs = 15 * 60 * 1000, max = 10, message = "Too many requests. Please try again later." } = {}) {
  return (req, res, next) => {
    // Use Express's resolved client IP; do not trust arbitrary X-Forwarded-For
    // values unless a trusted reverse-proxy configuration is explicitly set.
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const key = `${req.baseUrl}${req.path}:${ip}`;
    const now = Date.now();
    let bucket = buckets.get(key);

    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, max - bucket.count)));
    res.setHeader("RateLimit-Reset", String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > max) {
      return res.status(429).json({ success: false, message });
    }

    return next();
  };
}

module.exports = rateLimit;
