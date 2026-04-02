// ─────────────────────────────────────────────────────────────────────────────
// AUTH — Session Management
//
// Short-lived JWT in HttpOnly cookie, backed by DB session store.
// JWT gives stateless verification for most requests; DB store enables
// revocation (logout, logout-everywhere, compromised token).
//
// Session payload: { sessionId, userId, email, name, isNew, iat, exp }
// Cookie name: echoauth_session
// ─────────────────────────────────────────────────────────────────────────────

const crypto = require("crypto")
const userStore = require("./userStore")

// ── Config ──────────────────────────────────────────────────────────────────

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex")
const SESSION_COOKIE = "echoauth_session"
const SESSION_MAX_AGE_MS = 60 * 60 * 1000  // 1 hour
const COOKIE_MAX_AGE_S  = 60 * 60          // 1 hour in seconds

// ── JWT-like signing (HMAC-SHA256, no external deps) ────────────────────────

function base64url(str) {
    return Buffer.from(str).toString("base64url")
}

function base64urlDecode(str) {
    return Buffer.from(str, "base64url").toString("utf8")
}

function sign(payload) {
    const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))
    const body = base64url(JSON.stringify(payload))
    const signature = crypto
        .createHmac("sha256", SESSION_SECRET)
        .update(`${header}.${body}`)
        .digest("base64url")
    return `${header}.${body}.${signature}`
}

function verify(token) {
    if (!token || typeof token !== "string") return null

    const parts = token.split(".")
    if (parts.length !== 3) return null

    const [header, body, signature] = parts
    const expectedSig = crypto
        .createHmac("sha256", SESSION_SECRET)
        .update(`${header}.${body}`)
        .digest("base64url")

    if (signature !== expectedSig) return null

    try {
        const payload = JSON.parse(base64urlDecode(body))
        if (payload.exp && Date.now() > payload.exp) return null
        return payload
    } catch {
        return null
    }
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Create a session token for a resolved user.
 * Stores the session in the DB for revocation support.
 *
 * @param {object} user - { id, email, name }
 * @param {boolean} isNew - Whether the user was just created
 * @returns {string} signed JWT token
 */
function createSessionToken(user, isNew = false) {
    const now = Date.now()
    const expiresAt = now + SESSION_MAX_AGE_MS

    // Sign the JWT first so we can hash it for DB storage
    const token = sign({
        userId: user.id,
        email: user.email,
        name: user.name,
        isNew,
        iat: now,
        exp: expiresAt
    })

    // Store in DB (hash of token → enables revocation)
    userStore.createSession(user.id, token, expiresAt)

    return token
}

/**
 * Set the session cookie on an Express response.
 *
 * @param {object} res - Express response
 * @param {string} token - Signed JWT
 */
function setSessionCookie(res, token) {
    res.cookie(SESSION_COOKIE, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: COOKIE_MAX_AGE_S * 1000,
        path: "/"
    })
}

/**
 * Clear the session cookie.
 *
 * @param {object} res - Express response
 */
function clearSessionCookie(res) {
    res.clearCookie(SESSION_COOKIE, { path: "/" })
}

/**
 * Read and verify the session from a request.
 * Checks JWT signature + expiry, then validates against DB store.
 *
 * @param {object} req - Express request
 * @returns {object|null} Session payload or null
 */
function getSession(req) {
    const token = req.cookies?.[SESSION_COOKIE]
        || req.headers?.authorization?.replace("Bearer ", "")

    // Step 1: Verify JWT integrity + expiry
    const payload = verify(token)
    if (!payload) return null

    // Step 2: Check DB store (not revoked, not expired)
    const dbSession = userStore.validateSession(token)
    if (!dbSession) return null

    return payload
}

/**
 * Express middleware: require a valid session.
 * Sets req.session on success, sends 401 on failure.
 */
function requireSession(req, res, next) {
    const session = getSession(req)
    if (!session) {
        return res.status(401).json({ error: "not_authenticated", message: "Please log in" })
    }
    req.session = session
    next()
}

/**
 * Revoke the current session (logout).
 *
 * @param {object} req - Express request
 */
function revokeCurrentSession(req) {
    const token = req.cookies?.[SESSION_COOKIE]
        || req.headers?.authorization?.replace("Bearer ", "")
    if (!token) return

    const tokenHash = userStore.hashToken(token)
    // Find and revoke by hash — validateSession won't return revoked ones
    // so we go through the store directly
    const dbSession = userStore.validateSession(token)
    if (dbSession) {
        userStore.revokeSession(dbSession.id)
    }
}

module.exports = {
    createSessionToken,
    setSessionCookie,
    clearSessionCookie,
    getSession,
    requireSession,
    revokeCurrentSession,
    SESSION_COOKIE
}
