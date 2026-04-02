# EchoAuth SDK

Drop-in OAuth 2.1 + PKCE authentication for Express apps. Handles Google and Microsoft login, user identity resolution, DB-backed sessions with revocation, and a configurable post-login hook for your app's authorization layer.

## Install

Copy this folder into your project, or:

```bash
npm install echoauth-sdk   # when published
```

Peer dependencies: `express`, `cookie-parser`. Optional: `better-sqlite3` for persistent storage.

## Quick Start

```js
const express = require("express")
const cookieParser = require("cookie-parser")
const auth = require("echoauth-sdk")

const app = express()
app.use(cookieParser())

// Optional: pass a better-sqlite3 instance for persistent storage.
// Without it, the SDK uses an in-memory store (fine for dev/testing).
// const Database = require("better-sqlite3")
// auth.configure({ db: new Database("./auth.db") })

// Mount routes
app.use("/api/auth", auth.routes)
app.get("/login", auth.loginHandler)

// Protect routes
app.get("/dashboard", auth.requireSession, (req, res) => {
    res.json({ user: req.session })
})
```

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `GOOGLE_CLIENT_ID` | For Google login | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | For Google login | Google OAuth client secret |
| `MICROSOFT_CLIENT_ID` | For Microsoft login | Microsoft OAuth client ID |
| `MICROSOFT_CLIENT_SECRET` | For Microsoft login | Microsoft OAuth client secret |
| `SESSION_SECRET` | Recommended | Secret for JWT signing (auto-generated if missing) |
| `AUTH_CALLBACK_BASE` | Production | Base URL for OAuth callback (e.g. `https://app.example.com`) |

## API

### `auth.configure(opts)`

Initialize the SDK. Call once at startup.

- `opts.db` — A `better-sqlite3` database instance. Enables persistent users and sessions.
- `opts.onPostLogin` — Hook called after session creation: `(user, { provider, sub, name, isNew }) => {}`

### `auth.routes`

Express Router. Mount at `/api/auth`.

Endpoints:
- `GET /api/auth/:provider` — Start OAuth flow (redirects to provider)
- `GET /api/auth/callback` — OAuth callback (handles token exchange, user resolution, session creation)
- `GET /api/auth/me` — Returns current session or 401
- `POST /api/auth/logout` — Clears session cookie

### `auth.loginHandler`

Express handler for `/login`. Shows a login page with provider buttons. Redirects if already logged in.

### `auth.getSession(req)`

Read and verify the session from a request. Returns session payload or `null`.

### `auth.requireSession`

Express middleware. Sets `req.session` on success, returns 401 on failure.

### `auth.revokeCurrentSession(req)`

Revoke the current session (logout). Marks it as revoked in the DB.

### `auth.resolveUser(provider, profile)`

Pure identity resolution. Returns `{ user, isNew }`.

Resolution logic:
1. Match by provider + sub (exact, most secure)
2. Match by verified email → auto-link provider
3. Create new user

### User Store Utilities

- `auth.getUser(userId)` — Get user by ID
- `auth.findUserByEmail(email)` — Find user by email
- `auth.getUserProviders(userId)` — List linked providers
- `auth.resetUserStore()` — Clear all data (testing only)

## Post-Login Hook

The SDK handles identity only. Authorization, roles, tenants — that's your app. Use the post-login hook to bridge:

```js
auth.configure({
    onPostLogin: (user, { provider, sub, name, isNew }) => {
        // Sync to your app's authorization layer
        // e.g. assign default role, create tenant, etc.
        myApp.syncUser(user, { provider, isNew })
    }
})
```

The hook is fire-and-forget. Errors are caught and logged — they won't break the login flow.

## Architecture

```
OAuth Provider → PKCE + state cookie → token exchange → resolveUser()
                                                           ↓
                                                    session created
                                                           ↓
                                                    onPostLogin() hook
                                                    (your app logic)
```

The SDK owns: identity resolution, session management, PKCE/CSRF protection.
Your app owns: authorization, roles, tenants, business logic.

## Zero External Dependencies

The SDK uses only Node.js built-ins (`crypto`) plus Express as a peer dependency. No JWT libraries, no passport, no OAuth middleware.
