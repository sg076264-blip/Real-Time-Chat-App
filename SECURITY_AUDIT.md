# Chatzo project security audit

Compared against the uploaded "The Ultimate Vibe Coding Security Audit Guide" (30-category checklist).

## Fixed in this revision

| Finding | Change |
|---|---|
| Linux deployment startup failure | Corrected case-sensitive model import paths to match the lowercase model filenames. |
| Frontend/backend port mismatch | Frontend API and Socket.IO URLs now use Vite environment variables and default to backend port 5000. |
| CORS mismatch / overly broad API CORS | API and Socket.IO now share an explicit `CORS_ORIGIN` allowlist (default Vite origin: `http://localhost:5173`). |
| Missing backend dependency | Added `bcryptjs` to backend dependencies and lockfile. |
| Missing/weak JWT configuration handling | Server startup now fails closed unless `JWT_SECRET` is at least 32 characters; JWT verification/signing is restricted to HS256. |
| Unauthenticated development password-reset endpoint | Removed `/dev-reset-password`; frontend now explains that password reset is not configured. |
| Reset token exposure | Reset tokens are stored as SHA-256 hashes; token values are no longer logged or returned in API responses. |
| Reset-token metadata exposure | `/api/auth/me` excludes reset-token fields. |
| Preference mass assignment | Preference updates accept only known top-level and nested preference keys. |
| Regex injection / expensive search patterns | Escaped user search terms and bounded search lengths. |
| Room member directory disclosure | Only room members can retrieve the room member list. |
| Unbounded room listing | Pagination values are validated and capped at 50 records. |
| Oversized JSON requests | JSON request body limit set to 32 KB. |
| Local secret/config hygiene | Added `.env` ignore rules and documented required environment variables. |

## Required local configuration

Copy `backend/.env.example` to `backend/.env`, set a real MongoDB URI, and replace the example JWT secret with a unique random value of at least 32 characters. Set `CORS_ORIGIN` to the exact frontend origin used by the deployment. Do not commit `.env`.

Frontend optional settings:
- `VITE_API_URL` — backend base URL, without the `/api` suffix
- `VITE_SOCKET_URL` — backend origin used by Socket.IO

## Not verified / still needs work

- Password-reset email delivery is not configured. The reset request endpoint deliberately does not expose tokens; connect a trusted email provider before enabling the user-facing reset workflow.
- Added in-memory fixed-window rate limits to signup, login, forgot-password, and reset-password endpoints, plus a per-socket event budget. These limits are process-local: use Redis/shared storage and configure trusted reverse-proxy IP handling before horizontal scaling. User search still needs a dedicated endpoint rate limit.
- Dependency advisories (`npm audit`) were not verified in this offline source review.
- Production TLS, reverse-proxy settings, security headers/CSP, hosting secrets, database network rules, backups, and deployment configuration were not available in the uploaded source.
- No live MongoDB integration, browser end-to-end, or multi-user Socket.IO tests were run in this environment. The socket event budget is source-checked, not load-tested.
- Payment, coupon, OTP, OAuth/SSO, file upload, AI tool, and RLS checks are not applicable to the features found in this chat app, or cannot be verified from the supplied source.

## Validation performed

- All backend JavaScript files passed `node --check`.
- All relative backend `require()` paths were checked against the extracted source tree.
- Frontend production build could not complete because the archived `node_modules` is missing the platform-specific Rollup Linux optional package; install dependencies from `frontend/package-lock.json` on the target OS before building.
- This is a source-level defensive review, not a penetration test or a guarantee of production security.


## Follow-up validation (2026-11-28)

### Additional changes in this revision
- Applied the configured CORS allowlist to Express API requests as well as Socket.IO (the previous Express middleware used unrestricted default CORS).
- Enforced a 32 KB JSON request-body limit.
- Pinned Socket.IO JWT verification to HS256.
- Added process-local rate limiting for signup/login/password-reset endpoints and a per-connection Socket.IO event budget.
- Added `scripts/security-smoke-test.js`, runnable with `npm run test:security` from the repository root or `npm run test:security` from `backend/`.

### Tests actually executed
| Test | Result |
|---|---|
| Backend JavaScript syntax (`node --check`) | PASS — 15 backend JS files |
| Security smoke checks | PASS — 12/12 source-level assertions |
| Relative backend `require()` path resolution | PASS — no missing local imports |
| Frontend production build | NOT RUN — dependencies are not installed for this Linux runtime; the supplied archive's installed Rollup optional binary is macOS ARM64-only |
| `npm audit` | NOT VERIFIED — package registry access was unavailable/timed out |
| MongoDB/API integration tests | NOT RUN — no configured MongoDB service/credentials supplied |
| Browser E2E / multi-user Socket.IO tests | NOT RUN — no running app/browser test environment supplied |

### Remaining deployment requirements
- Configure a real mail provider and complete reset-link delivery before enabling password reset for users. The API currently stores a hashed token but intentionally does not deliver or reveal it.
- Add a dedicated rate limit for user search. Replace process-local limits with a shared store such as Redis in multi-instance production.
- Configure `CORS_ORIGIN`, `MONGO_URI`, and a unique `JWT_SECRET` of at least 32 characters in deployment secrets.
- Configure trusted proxy settings only for known reverse proxies; otherwise IP-based limits may see the proxy address.
- Run `npm ci`, `npm run build`, and `npm audit` in a network-enabled Linux CI environment, then run integration and browser tests against a staging MongoDB deployment.

These results are source/static validation, not proof of production security or a penetration test.
