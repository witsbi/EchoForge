// ─────────────────────────────────────────────────────────────────────────────
// AUTH — PKCE Helpers
//
// Generates code_verifier / code_challenge pairs for OAuth 2.1 Authorization
// Code + PKCE flow.  Also handles state tokens for CSRF protection.
// ─────────────────────────────────────────────────────────────────────────────

const crypto = require("crypto")

/**
 * Generate a random code_verifier (43-128 chars, URL-safe).
 * @returns {string}
 */
function generateCodeVerifier() {
    return crypto.randomBytes(32).toString("base64url")
}

/**
 * Derive the code_challenge from a code_verifier (S256 method).
 * @param {string} verifier
 * @returns {string}
 */
function generateCodeChallenge(verifier) {
    return crypto.createHash("sha256").update(verifier).digest("base64url")
}

/**
 * Generate a random state token for CSRF protection.
 * @returns {string}
 */
function generateState() {
    return crypto.randomBytes(16).toString("hex")
}

module.exports = { generateCodeVerifier, generateCodeChallenge, generateState }
