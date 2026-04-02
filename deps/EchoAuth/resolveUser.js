// ─────────────────────────────────────────────────────────────────────────────
// AUTH — resolveUser()
//
// Pure identity resolution.  SDK = identity only.
//
// Logic:
//   1. Find by provider + provider_user_id (exact match, most secure)
//   2. Find by verified email → auto-link provider (same account, new provider)
//   3. Create new user + link provider
//
// Returns: { user, isNew }
//
// NO app-specific imports.  No RBAC, no roles, no tenant logic.
// App-level authorization happens downstream via the post-login hook.
// ─────────────────────────────────────────────────────────────────────────────

const userStore = require("./userStore")

/**
 * Resolve a user from an OAuth provider profile.
 *
 * Pure identity resolution — finds or creates the user, links providers,
 * and returns a clean { user, isNew } result.
 *
 * @param {string} provider - "google" or "microsoft"
 * @param {object} profile
 * @param {string} profile.sub - Provider's unique user ID
 * @param {string} profile.email - User's email
 * @param {boolean} profile.email_verified - Whether email is provider-verified
 * @param {string} [profile.name] - Display name
 * @returns {{ user: object, isNew: boolean }}
 */
function resolveUser(provider, profile) {
    // ── Step 1: Exact provider match (fastest, most secure) ──────────
    let user = userStore.findUserByProvider(provider, profile.sub)

    if (user) {
        userStore.touchLogin(user.id, provider, profile.sub)
        return { user, isNew: false }
    }

    // ── Step 2: Email-based linking (only if verified) ───────────────
    if (profile.email && profile.email_verified) {
        const existingUser = userStore.findUserByEmail(profile.email)

        if (existingUser) {
            // Auto-link: same person, new provider
            userStore.linkProvider(existingUser.id, provider, profile.sub, profile.email)
            userStore.touchLogin(existingUser.id, provider, profile.sub)
            return { user: existingUser, isNew: false }
        }
    }

    // ── Step 3: Create new user ──────────────────────────────────────
    user = userStore.createUser({
        provider,
        sub: profile.sub,
        email: profile.email,
        name: profile.name
    })

    return { user, isNew: true }
}

module.exports = { resolveUser }
