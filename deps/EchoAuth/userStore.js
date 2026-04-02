// ─────────────────────────────────────────────────────────────────────────────
// ECHOAUTH SDK — User Store
//
// Identity storage with pluggable database backend.
// Call configure({ db }) to pass a better-sqlite3 instance.
// Falls back to in-memory store if no DB is provided.
//
// Tables:
//   users:          id, email (unique), name, created_at, last_login_at
//   auth_providers: id, user_id, provider, provider_user_id, email, linked_at, last_login_at
//   sessions:       id, user_id, token_hash, created_at, expires_at, revoked
// ─────────────────────────────────────────────────────────────────────────────

const crypto = require("crypto")

// ── State ───────────────────────────────────────────────────────────────────

let db = null
let useMemory = true

const memUsers = new Map()
const memProviders = []
const memSessions = new Map()

// ── Configuration ───────────────────────────────────────────────────────────

/**
 * Configure the user store with an optional database instance.
 *
 * @param {object} [opts]
 * @param {object} [opts.db] - A better-sqlite3 database instance.
 *                              If omitted, uses in-memory store.
 */
function configure(opts = {}) {
    if (opts.db) {
        db = opts.db
        useMemory = false
        _ensureTables()
        console.log("[USER_STORE] SQLite tables ready")
    } else {
        db = null
        useMemory = true
        console.log("[USER_STORE] Using in-memory store")
    }
}

function _ensureTables() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            name TEXT,
            created_at INTEGER NOT NULL,
            last_login_at INTEGER
        )
    `)
    db.exec(`
        CREATE TABLE IF NOT EXISTS auth_providers (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            provider TEXT NOT NULL,
            provider_user_id TEXT NOT NULL,
            email TEXT,
            linked_at INTEGER NOT NULL,
            last_login_at INTEGER,
            UNIQUE(provider, provider_user_id),
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `)
    db.exec(`
        CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            token_hash TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL,
            revoked INTEGER DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `)
    db.exec(`CREATE INDEX IF NOT EXISTS idx_auth_providers_user ON auth_providers(user_id)`)
    db.exec(`CREATE INDEX IF NOT EXISTS idx_auth_providers_lookup ON auth_providers(provider, provider_user_id)`)
    db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`)
    db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_hash ON sessions(token_hash)`)
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function genId() {
    return `usr_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`
}

function genProviderId() {
    return `ap_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`
}

// ── Core API ────────────────────────────────────────────────────────────────

function findUserByProvider(provider, providerUserId) {
    if (!useMemory) {
        const row = db.prepare(
            `SELECT u.* FROM users u
             JOIN auth_providers ap ON ap.user_id = u.id
             WHERE ap.provider = ? AND ap.provider_user_id = ?`
        ).get(provider, providerUserId)
        return row || null
    }

    const ap = memProviders.find(p => p.provider === provider && p.provider_user_id === providerUserId)
    if (!ap) return null
    return memUsers.get(ap.user_id) || null
}

function findUserByEmail(email) {
    if (!email) return null
    const normalized = email.toLowerCase().trim()

    if (!useMemory) {
        return db.prepare(`SELECT * FROM users WHERE email = ?`).get(normalized) || null
    }

    for (const u of memUsers.values()) {
        if (u.email === normalized) return u
    }
    return null
}

function createUser(profile) {
    const now = Date.now()
    const userId = genId()
    const email = (profile.email || "").toLowerCase().trim()

    const user = {
        id: userId,
        email,
        name: profile.name || email,
        created_at: now,
        last_login_at: now,
        is_new: true
    }

    if (!useMemory) {
        db.prepare(
            `INSERT INTO users (id, email, name, created_at, last_login_at) VALUES (?, ?, ?, ?, ?)`
        ).run(userId, email, user.name, now, now)
    } else {
        memUsers.set(userId, { ...user })
    }

    linkProvider(userId, profile.provider, profile.sub, email)
    return user
}

function linkProvider(userId, provider, providerUserId, email) {
    const now = Date.now()
    const id = genProviderId()

    if (!useMemory) {
        db.prepare(
            `INSERT OR IGNORE INTO auth_providers (id, user_id, provider, provider_user_id, email, linked_at, last_login_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(id, userId, provider, providerUserId, email || null, now, now)
    } else {
        const exists = memProviders.some(p => p.provider === provider && p.provider_user_id === providerUserId)
        if (!exists) {
            memProviders.push({ id, user_id: userId, provider, provider_user_id: providerUserId, email, linked_at: now, last_login_at: now })
        }
    }
}

function touchLogin(userId, provider, providerUserId) {
    const now = Date.now()
    if (!useMemory) {
        db.prepare(`UPDATE users SET last_login_at = ? WHERE id = ?`).run(now, userId)
        if (provider && providerUserId) {
            db.prepare(`UPDATE auth_providers SET last_login_at = ? WHERE provider = ? AND provider_user_id = ?`).run(now, provider, providerUserId)
        }
    } else {
        const u = memUsers.get(userId)
        if (u) u.last_login_at = now
        if (provider && providerUserId) {
            const ap = memProviders.find(p => p.provider === provider && p.provider_user_id === providerUserId)
            if (ap) ap.last_login_at = now
        }
    }
}

function getProviderRecord(provider, providerUserId) {
    if (!useMemory) {
        return db.prepare(`SELECT * FROM auth_providers WHERE provider = ? AND provider_user_id = ?`).get(provider, providerUserId) || null
    }
    return memProviders.find(p => p.provider === provider && p.provider_user_id === providerUserId) || null
}

function getUser(userId) {
    if (!useMemory) {
        return db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) || null
    }
    return memUsers.get(userId) || null
}

function getUserProviders(userId) {
    if (!useMemory) {
        return db.prepare(`SELECT * FROM auth_providers WHERE user_id = ?`).all(userId)
    }
    return memProviders.filter(p => p.user_id === userId)
}

// ── Session Store ───────────────────────────────────────────────────────────

function genSessionId() {
    return `ses_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`
}

function hashToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex")
}

function createSession(userId, token, expiresAt) {
    const id = genSessionId()
    const now = Date.now()
    const tokenHash = hashToken(token)

    if (!useMemory) {
        db.prepare(
            `INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at, revoked) VALUES (?, ?, ?, ?, ?, 0)`
        ).run(id, userId, tokenHash, now, expiresAt)
    } else {
        memSessions.set(id, { id, user_id: userId, token_hash: tokenHash, created_at: now, expires_at: expiresAt, revoked: 0 })
    }
    return id
}

function validateSession(token) {
    const tokenHash = hashToken(token)
    const now = Date.now()

    if (!useMemory) {
        return db.prepare(
            `SELECT * FROM sessions WHERE token_hash = ? AND revoked = 0 AND expires_at > ?`
        ).get(tokenHash, now) || null
    }

    for (const s of memSessions.values()) {
        if (s.token_hash === tokenHash && !s.revoked && s.expires_at > now) return s
    }
    return null
}

function revokeSession(sessionId) {
    if (!useMemory) {
        db.prepare(`UPDATE sessions SET revoked = 1 WHERE id = ?`).run(sessionId)
    } else {
        const s = memSessions.get(sessionId)
        if (s) s.revoked = 1
    }
}

function revokeAllUserSessions(userId) {
    if (!useMemory) {
        db.prepare(`UPDATE sessions SET revoked = 1 WHERE user_id = ?`).run(userId)
    } else {
        for (const s of memSessions.values()) {
            if (s.user_id === userId) s.revoked = 1
        }
    }
}

function resetUserStore() {
    if (!useMemory) {
        db.exec(`DELETE FROM sessions`)
        db.exec(`DELETE FROM auth_providers`)
        db.exec(`DELETE FROM users`)
    } else {
        memSessions.clear()
        memUsers.clear()
        memProviders.length = 0
    }
}

module.exports = {
    configure,
    findUserByProvider,
    findUserByEmail,
    createUser,
    linkProvider,
    touchLogin,
    getUser,
    getUserProviders,
    getProviderRecord,
    createSession,
    validateSession,
    revokeSession,
    revokeAllUserSessions,
    hashToken,
    resetUserStore
}
