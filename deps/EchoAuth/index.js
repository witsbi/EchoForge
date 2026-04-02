// ─────────────────────────────────────────────────────────────────────────────
// ECHOAUTH SDK — Module Index
//
// Drop-in OAuth 2.1 + PKCE auth for Express apps.
//
// Quick start:
//   const auth = require("echoauth-sdk")
//   auth.configure({ db })              // optional: pass better-sqlite3 instance
//   app.use("/api/auth", auth.routes)
//   app.get("/login", auth.loginHandler)
//
// Post-login hook (optional):
//   auth.routes.setPostLoginHook((user, { provider, sub, name, isNew }) => {
//       // sync user to your app's authorization layer
//   })
//
// SDK = identity only.  Authorization is YOUR app's responsibility.
// ─────────────────────────────────────────────────────────────────────────────

const routes = require("./routes")
const { renderLoginPage } = require("./loginPage")
const { getSession, requireSession, revokeCurrentSession } = require("./session")
const { resolveUser } = require("./resolveUser")
const userStore = require("./userStore")
const { EchoError, createError, CODES } = require("../shared/errors")

/**
 * Configure the SDK.
 *
 * @param {object} [opts]
 * @param {object} [opts.db] - A better-sqlite3 database instance for persistent storage.
 *                              If omitted, uses in-memory store.
 * @param {Function} [opts.onPostLogin] - Hook called after session creation:
 *                                         onPostLogin(user, { provider, sub, name, isNew })
 */
function configure(opts = {}) {
    userStore.configure({ db: opts.db })
    if (opts.onPostLogin) {
        routes.setPostLoginHook(opts.onPostLogin)
    }
}

/**
 * Express handler for /login page.
 */
function loginHandler(req, res) {
    const session = getSession(req)
    if (session) {
        return res.redirect("/")
    }

    const error = req.query.error || null
    const errorMessages = {
        state_mismatch: "Authentication failed — please try again.",
        flow_expired: "Login flow expired — please try again.",
        token_exchange_failed: "Could not verify your identity — please try again.",
        incomplete_profile: "Could not retrieve your profile — please try again.",
        auth_failed: "Authentication failed — please try again.",
        missing_code_or_state: "Authentication was interrupted — please try again.",
        invalid_flow_state: "Session expired — please try again."
    }

    res.send(renderLoginPage({
        error: error ? (errorMessages[error] || error) : null
    }))
}

module.exports = {
    // ── Core API ────────────────────────────────────────────────────────────
    configure,               // configure({ db?, onPostLogin? })
    routes,                  // Express router — mount at /api/auth
    loginHandler,            // Express handler — mount at /login

    // ── Session ─────────────────────────────────────────────────────────────
    getSession,              // getSession(req) → { userId, email } | null
    requireSession,          // Express middleware — 401 if not logged in
    revokeCurrentSession,    // revokeCurrentSession(req, res) → void

    // ── Identity ────────────────────────────────────────────────────────────
    resolveUser,             // resolveUser(provider, profile) → user
    renderLoginPage,         // renderLoginPage(opts?) → HTML string

    // ── Error model ─────────────────────────────────────────────────────────
    EchoError,               // Structured error class
    createError,             // createError(code, message, details?) → error object
    CODES,                   // Error code constants

    // ── Advanced (testing/admin only) ───────────────────────────────────────
    userStore: {
        getUser:          userStore.getUser,
        findUserByEmail:  userStore.findUserByEmail,
        getUserProviders: userStore.getUserProviders,
        resetUserStore:   userStore.resetUserStore,
    }
}
