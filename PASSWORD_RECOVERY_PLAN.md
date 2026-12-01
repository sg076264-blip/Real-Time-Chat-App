# Password Recovery — CHATZO

## What was implemented

The **Forgot Password** screen now performs a real, direct password reset with
**no email delivery and no email provider**. It is a **development/demo-only**
feature and is gated so it cannot run in production.

The old hardcoded error (`"Password reset is not configured yet. Please contact
the application administrator."`) has been removed.

## ⚠️ Security limitation (read this)

**Email address alone is NOT secure identity verification.** Anyone who knows a
registered email address can change that account's password through this flow.
That is acceptable only for local development and demos.

This route is therefore:

- Disabled unless `NODE_ENV=development` **and**
  `ALLOW_DEV_PASSWORD_RESET=true`.
- Returns `404 Not Found` (indistinguishable from a missing route) in every
  other environment, including production.
- Rate limited (5 requests / 15 minutes / IP).
- Returning generic errors that do not reveal whether an email is registered.

For a real deployment, integrate an email provider (or another verified
out-of-band channel), send a single-use token, and verify identity before
changing the password. Do not enable this dev route in production.

## Configuration

`backend/.env` (local development):

```env
NODE_ENV=development
ALLOW_DEV_PASSWORD_RESET=true
```

`backend/.env.example` documents the flag with a safe default of `false`.

Production must set `NODE_ENV=production` (or omit the flag). The endpoint then
returns `404`.

## Flow

1. User clicks **Forgot Password?** on the login screen.
2. The reset form shows **registered email**, **new password**, and
   **confirm new password**.
3. The frontend validates:
   - valid email format,
   - password length 8–128 characters,
   - both passwords match.
4. `POST /api/auth/dev-reset-password` receives
   `{ email, newPassword, confirmPassword }`.
5. The backend re-validates the same rules, finds the user by normalized email,
   and hashes the new password with **bcryptjs cost 10** — exactly the same
   method used by signup.
6. The existing MongoDB user record is updated and any stale reset-token fields
   are cleared.
7. The response contains only `{ success, message }` — no hashes, tokens, or
   account data.
8. The UI switches back to login with a success message. The user logs in with
   the new password; the old password no longer works.

No email is generated or sent at any point.

## Endpoints

| Endpoint | Purpose | Status |
| --- | --- | --- |
| `POST /api/auth/dev-reset-password` | Direct dev/demo reset | **New**, gated to development |
| `POST /api/auth/forgot-password` | Existing token-generation flow | Unchanged |
| `POST /api/auth/reset-password` | Existing token-based reset | Unchanged |
| `PUT /api/auth/change-password` | Settings → change password | Unchanged |

The token-based routes are kept for a future email-provider integration and for
existing Settings behavior. The dev route is separate because the token flow
requires an out-of-band token that this flow intentionally does not deliver.

## Files changed

- `backend/routes/preferenceRoutes.js` — added the gated
  `/dev-reset-password` route and the `isDevPasswordResetEnabled()` gate.
- `backend/.env.example` — documented `NODE_ENV` and
  `ALLOW_DEV_PASSWORD_RESET` with safe defaults.
- `frontend/src/api.js` — added `devResetPassword(email, newPassword,
  confirmPassword)` reusing the shared `apiRequest` helper.
- `frontend/src/Auth.jsx` — replaced the hardcoded error handler with the real
  request, validation, success/error states, and removal of the dead
  `handleForgotPassword` stub.
- `scripts/security-smoke-test.js` — the previous "dev reset endpoint is absent"
  assertion now verifies the endpoint is explicitly gated to development.

## Verification performed

- Backend `node --check` passes.
- Frontend production build (`vite build`) passes.
- Security smoke test: **12/12**.
- Live end-to-end test:
  - reset password with a registered email → success,
  - login with the new password → success,
  - login with the old password → `401`,
  - mismatched confirmation → `400`,
  - unknown email → generic `400` (no enumeration),
  - production instance (`NODE_ENV=production`) with the flag still enabled →
    `404 Not Found`.
- No email provider is imported or called anywhere in the flow.
