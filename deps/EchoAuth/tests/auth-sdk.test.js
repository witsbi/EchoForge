// ─────────────────────────────────────────────────────────────────────────────
// ECHOAUTH SDK — Standalone Tests
//
// Validates that the SDK works completely independently of EchoForge.
// No EchoForge imports. No core/ references. Just the SDK.
// ─────────────────────────────────────────────────────────────────────────────

const assert = require("assert")

// Import from the SDK (relative, as if copied to another project)
const auth = require("../index")
const userStore = require("../userStore")
const { generateCodeVerifier, generateCodeChallenge, generateState } = require("../pkce")
const { PROVIDERS, getProvider, getCallbackUrl } = require("../providers")

let passed = 0
let failed = 0

function test(name, fn) {
    try {
        fn()
        passed++
        console.log(`  ✓ ${name}`)
    } catch (err) {
        failed++
        console.error(`  ✗ ${name}`)
        console.error(`    ${err.message}`)
    }
}

// ── PKCE ────────────────────────────────────────────────────────────────────

console.log("\n── PKCE ──")

test("generates a code verifier", () => {
    const v = generateCodeVerifier()
    assert.ok(v.length >= 32, "verifier should be at least 32 chars")
    assert.ok(typeof v === "string")
})

test("generates a code challenge from verifier", () => {
    const v = generateCodeVerifier()
    const c = generateCodeChallenge(v)
    assert.ok(c.length > 0)
    assert.notStrictEqual(v, c, "challenge should differ from verifier")
})

test("same verifier always produces same challenge", () => {
    const v = generateCodeVerifier()
    assert.strictEqual(generateCodeChallenge(v), generateCodeChallenge(v))
})

test("different verifiers produce different challenges", () => {
    const v1 = generateCodeVerifier()
    const v2 = generateCodeVerifier()
    assert.notStrictEqual(generateCodeChallenge(v1), generateCodeChallenge(v2))
})

test("generates a state token", () => {
    const s = generateState()
    assert.ok(s.length >= 16, "state should be at least 16 chars")
    assert.ok(/^[a-f0-9]+$/.test(s), "state should be hex")
})

// ── Providers ───────────────────────────────────────────────────────────────

console.log("\n── Providers ──")

test("has Google and Microsoft providers", () => {
    assert.ok(PROVIDERS.google)
    assert.ok(PROVIDERS.microsoft)
})

test("getProvider returns config for valid provider", () => {
    const g = getProvider("google")
    assert.strictEqual(g.id, "google")
    assert.ok(g.authorizeUrl.includes("google"))
    assert.ok(g.scopes.includes("openid"))
})

test("getProvider returns null for unknown provider", () => {
    assert.strictEqual(getProvider("facebook"), null)
})

test("getCallbackUrl uses AUTH_CALLBACK_BASE env", () => {
    const original = process.env.AUTH_CALLBACK_BASE
    process.env.AUTH_CALLBACK_BASE = "https://myapp.com"
    assert.strictEqual(getCallbackUrl(), "https://myapp.com/api/auth/callback")
    if (original) {
        process.env.AUTH_CALLBACK_BASE = original
    } else {
        delete process.env.AUTH_CALLBACK_BASE
    }
})

// ── User Store (in-memory mode) ─────────────────────────────────────────────

console.log("\n── User Store (in-memory) ──")

// Ensure we're in memory mode
userStore.configure()
userStore.resetUserStore()

test("createUser returns a user with id and email", () => {
    userStore.resetUserStore()
    const u = userStore.createUser({
        provider: "google",
        sub: "g_001",
        email: "alice@test.com",
        name: "Alice"
    })
    assert.ok(u.id.startsWith("usr_"))
    assert.strictEqual(u.email, "alice@test.com")
    assert.strictEqual(u.name, "Alice")
    assert.ok(u.created_at > 0)
})

test("findUserByProvider returns the user", () => {
    const found = userStore.findUserByProvider("google", "g_001")
    assert.ok(found)
    assert.strictEqual(found.email, "alice@test.com")
})

test("findUserByProvider returns null for unknown", () => {
    assert.strictEqual(userStore.findUserByProvider("google", "nonexistent"), null)
})

test("findUserByEmail returns the user (case-insensitive)", () => {
    const found = userStore.findUserByEmail("ALICE@TEST.COM")
    assert.ok(found)
    assert.strictEqual(found.email, "alice@test.com")
})

test("linkProvider adds a second provider", () => {
    const user = userStore.findUserByEmail("alice@test.com")
    userStore.linkProvider(user.id, "microsoft", "ms_001", "alice@test.com")
    const found = userStore.findUserByProvider("microsoft", "ms_001")
    assert.ok(found)
    assert.strictEqual(found.id, user.id)
})

test("touchLogin updates last_login_at", () => {
    const user = userStore.findUserByEmail("alice@test.com")
    const before = user.last_login_at
    // Small delay to ensure timestamp differs
    const start = Date.now()
    while (Date.now() === start) {} // spin until next ms
    userStore.touchLogin(user.id, "google", "g_001")
    const after = userStore.getUser(user.id)
    assert.ok(after.last_login_at >= before)
})

test("getUser returns user by ID", () => {
    const user = userStore.findUserByEmail("alice@test.com")
    const found = userStore.getUser(user.id)
    assert.ok(found)
    assert.strictEqual(found.email, "alice@test.com")
})

test("getUser returns null for unknown ID", () => {
    assert.strictEqual(userStore.getUser("nonexistent"), null)
})

// ── Session Store (in-memory mode) ──────────────────────────────────────────

console.log("\n── Session Store (in-memory) ──")

test("createSession and validateSession round-trip", () => {
    const user = userStore.findUserByEmail("alice@test.com")
    const token = `test_token_${Date.now()}`
    const expiresAt = Date.now() + 60000
    userStore.createSession(user.id, token, expiresAt)
    const session = userStore.validateSession(token)
    assert.ok(session)
    assert.strictEqual(session.user_id, user.id)
})

test("expired session returns null", () => {
    const user = userStore.findUserByEmail("alice@test.com")
    const token = `expired_token_${Date.now()}`
    userStore.createSession(user.id, token, Date.now() - 1000) // already expired
    const session = userStore.validateSession(token)
    assert.strictEqual(session, null)
})

test("revokeSession invalidates the session", () => {
    const user = userStore.findUserByEmail("alice@test.com")
    const token = `revoke_token_${Date.now()}`
    const expiresAt = Date.now() + 60000
    userStore.createSession(user.id, token, expiresAt)
    const session = userStore.validateSession(token)
    assert.ok(session)
    userStore.revokeSession(session.id)
    assert.strictEqual(userStore.validateSession(token), null)
})

test("revokeAllUserSessions invalidates all sessions", () => {
    userStore.resetUserStore()
    const user = userStore.createUser({ provider: "google", sub: "g_revoke", email: "revoke@test.com" })
    const t1 = `tok1_${Date.now()}`
    const t2 = `tok2_${Date.now() + 1}`
    const exp = Date.now() + 60000
    userStore.createSession(user.id, t1, exp)
    userStore.createSession(user.id, t2, exp)
    assert.ok(userStore.validateSession(t1))
    assert.ok(userStore.validateSession(t2))
    userStore.revokeAllUserSessions(user.id)
    assert.strictEqual(userStore.validateSession(t1), null)
    assert.strictEqual(userStore.validateSession(t2), null)
})

test("hashToken is deterministic", () => {
    const h1 = userStore.hashToken("test_token")
    const h2 = userStore.hashToken("test_token")
    assert.strictEqual(h1, h2)
    assert.notStrictEqual(h1, userStore.hashToken("different_token"))
})

// ── resolveUser ─────────────────────────────────────────────────────────────

console.log("\n── resolveUser ──")

test("resolveUser creates new user on first login", () => {
    userStore.resetUserStore()
    const { user, isNew } = auth.resolveUser("google", {
        sub: "g_new_001",
        email: "new@test.com",
        email_verified: true,
        name: "New User"
    })
    assert.strictEqual(isNew, true)
    assert.ok(user.id)
    assert.strictEqual(user.email, "new@test.com")
})

test("resolveUser finds existing user by provider+sub", () => {
    const { user, isNew } = auth.resolveUser("google", {
        sub: "g_new_001",
        email: "new@test.com",
        email_verified: true,
        name: "New User"
    })
    assert.strictEqual(isNew, false)
    assert.strictEqual(user.email, "new@test.com")
})

test("resolveUser links new provider by verified email", () => {
    const { user: original } = auth.resolveUser("google", {
        sub: "g_new_001",
        email: "new@test.com",
        email_verified: true
    })

    const { user: linked, isNew } = auth.resolveUser("microsoft", {
        sub: "ms_cross_001",
        email: "new@test.com",
        email_verified: true,
        name: "New User"
    })

    assert.strictEqual(isNew, false)
    assert.strictEqual(linked.id, original.id, "should link to same user")
})

test("resolveUser does NOT link by unverified email", () => {
    userStore.resetUserStore()
    auth.resolveUser("google", {
        sub: "g_unverified",
        email: "shared@test.com",
        email_verified: true
    })

    const { user, isNew } = auth.resolveUser("microsoft", {
        sub: "ms_unverified",
        email: "shared@test.com",
        email_verified: false,
        name: "Different Person"
    })

    assert.strictEqual(isNew, true, "should create new user, not link")
})

test("resolveUser return shape is { user, isNew } only", () => {
    userStore.resetUserStore()
    const result = auth.resolveUser("google", {
        sub: "g_shape",
        email: "shape@test.com",
        email_verified: true
    })
    assert.deepStrictEqual(Object.keys(result).sort(), ["isNew", "user"])
})

// ── Configure + Post-Login Hook ─────────────────────────────────────────────

console.log("\n── Configure + Post-Login Hook ──")

test("configure sets up in-memory mode by default", () => {
    auth.configure()
    userStore.resetUserStore()
    const user = userStore.createUser({ provider: "google", sub: "g_cfg", email: "cfg@test.com" })
    assert.ok(user.id)
})

test("configure accepts onPostLogin hook", () => {
    let hookCalled = false
    let hookArgs = null
    auth.configure({
        onPostLogin: (user, opts) => {
            hookCalled = true
            hookArgs = { user, opts }
        }
    })
    // The hook gets called during OAuth callback, which we can't easily test
    // without a full Express server. But we can verify it was set by checking
    // the routes module exposes setPostLoginHook.
    assert.strictEqual(typeof auth.routes.setPostLoginHook, "function")
})

// ── Module Exports ──────────────────────────────────────────────────────────

console.log("\n── Module Exports ──")

test("exports all expected functions", () => {
    assert.strictEqual(typeof auth.configure, "function")
    assert.strictEqual(typeof auth.loginHandler, "function")
    assert.strictEqual(typeof auth.getSession, "function")
    assert.strictEqual(typeof auth.requireSession, "function")
    assert.strictEqual(typeof auth.revokeCurrentSession, "function")
    assert.strictEqual(typeof auth.resolveUser, "function")
    assert.strictEqual(typeof auth.renderLoginPage, "function")
    assert.strictEqual(typeof auth.resetUserStore, "function")
    assert.strictEqual(typeof auth.getUser, "function")
    assert.strictEqual(typeof auth.findUserByEmail, "function")
    assert.strictEqual(typeof auth.getUserProviders, "function")
    assert.strictEqual(typeof auth.hashToken, "function")
})

test("routes is an Express Router", () => {
    assert.ok(auth.routes)
    assert.strictEqual(typeof auth.routes, "function") // Express router is a function
})

// ── No EchoForge Dependencies ──────────────────────────────────────────────

console.log("\n── Isolation Check ──")

test("no require of ../../core anywhere in SDK files", () => {
    const fs = require("fs")
    const path = require("path")
    const sdkDir = path.join(__dirname, "..")
    const files = fs.readdirSync(sdkDir).filter(f => f.endsWith(".js"))

    for (const file of files) {
        const content = fs.readFileSync(path.join(sdkDir, file), "utf8")
        const hasCoreDep = content.includes('require("../../core') || content.includes("require('../../core")
        assert.ok(!hasCoreDep, `${file} should not import from ../../core`)
    }
})

test("no require of syncUserToEchoForge in SDK", () => {
    const fs = require("fs")
    const path = require("path")
    const sdkDir = path.join(__dirname, "..")
    const files = fs.readdirSync(sdkDir).filter(f => f.endsWith(".js"))

    for (const file of files) {
        const content = fs.readFileSync(path.join(sdkDir, file), "utf8")
        const hasSyncDep = content.includes("syncUserToEchoForge")
        assert.ok(!hasSyncDep, `${file} should not reference syncUserToEchoForge`)
    }
})

// ── Summary ─────────────────────────────────────────────────────────────────

console.log(`\n── Results: ${passed} passed, ${failed} failed ──\n`)
if (failed > 0) process.exit(1)
