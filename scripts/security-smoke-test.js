const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.resolve(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const checks = [];
function check(name, fn) {
  try { fn(); checks.push({ name, status: "PASS" }); }
  catch (error) { checks.push({ name, status: "FAIL", error: error.message }); }
}

check("API CORS uses explicit origin allowlist", () => {
  const s = read("backend/server.js");
  assert.match(s, /app\.use\(cors\(corsOptions\)\)/);
  assert.doesNotMatch(s, /app\.use\(cors\(\)\)/);
});
check("JSON body size is bounded", () => assert.match(read("backend/server.js"), /express\.json\(\{\s*limit:\s*["']32kb["']\s*\}\)/));
check("Socket JWT verification pins HS256", () => assert.match(read("backend/server.js"), /jwt\.verify\(token,\s*process\.env\.JWT_SECRET,\s*\{\s*algorithms:\s*\["HS256"\]\s*\}\)/));
check("HTTP authentication endpoints have rate limits", () => {
  const s = read("backend/routes/authRoutes.js");
  assert.match(s, /router\.post\("\/signup",\s*rateLimit/);
  assert.match(s, /router\.post\("\/login",\s*rateLimit/);
});
check("Password reset endpoints have rate limits", () => {
  const s = read("backend/routes/preferenceRoutes.js");
  assert.match(s, /router\.post\("\/forgot-password",\s*rateLimit/);
  assert.match(s, /router\.post\("\/reset-password",\s*rateLimit/);
});
check("Socket events have per-connection rate limit", () => assert.match(read("backend/server.js"), /socketEventWindow\.count > 120/));
check("Password reset token is hashed and not returned", () => {
  const s = read("backend/routes/preferenceRoutes.js");
  assert.match(s, /createHash\("sha256"\)\.update\(resetToken\)/);
  assert.doesNotMatch(s, /resetToken:\s*resetToken/);
});
check("Development password reset is gated to development only", () => {
  const routes = read("backend/routes/preferenceRoutes.js");
  // The dev-only reset must require an explicit flag AND development mode.
  assert.match(routes, /router\.post\("\/dev-reset-password",\s*rateLimit/);
  assert.match(routes, /process\.env\.ALLOW_DEV_PASSWORD_RESET === "true"/);
  assert.match(routes, /process\.env\.NODE_ENV === "development"/);
  // It must not be mounted unconditionally outside its gated route file.
  assert.doesNotMatch(read("backend/server.js"), /dev-reset-password/i);
});
check("Room member list checks membership", () => assert.match(read("backend/routes/roomRoutes.js"), /must be a room member to view its member list/));
check("Preferences use an allowlist", () => assert.match(read("backend/routes/preferenceRoutes.js"), /allowedKeys\s*=\s*Object\.keys\(DEFAULT_PREFERENCES\)/));
check("Search input is escaped and bounded", () => {
  assert.match(read("backend/routes/conversationRoutes.js"), /escapedSearch/);
  assert.match(read("backend/routes/roomRoutes.js"), /replace\(\/\[\.\*\+/);
});
check("JWT secret and Mongo URI are required at startup", () => {
  const s = read("backend/server.js");
  assert.match(s, /JWT_SECRET\.length < 32/);
  assert.match(s, /if \(!process\.env\.MONGO_URI\)/);
});

const failed = checks.filter(x => x.status === "FAIL");
for (const item of checks) console.log(`${item.status} ${item.name}${item.error ? ` — ${item.error}` : ""}`);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
if (failed.length) process.exitCode = 1;
