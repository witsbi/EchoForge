// ─────────────────────────────────────────────────────────────────────────────
// AUTH — OAuth Provider Configuration
//
// Centralized config for Google and Microsoft OAuth endpoints.
// Client IDs / secrets come from environment variables.
// ─────────────────────────────────────────────────────────────────────────────

const PROVIDERS = {
    google: {
        id: "google",
        name: "Google",
        authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        tokenUrl: "https://oauth2.googleapis.com/token",
        userinfoUrl: "https://openidconnect.googleapis.com/v1/userinfo",
        scopes: ["openid", "email", "profile"],
        clientId: process.env.GOOGLE_CLIENT_ID || "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || ""
    },
    microsoft: {
        id: "microsoft",
        name: "Microsoft",
        authorizeUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
        tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        userinfoUrl: "https://graph.microsoft.com/oidc/userinfo",
        scopes: ["openid", "email", "profile"],
        clientId: process.env.MICROSOFT_CLIENT_ID || "",
        clientSecret: process.env.MICROSOFT_CLIENT_SECRET || ""
    }
}

/**
 * Get provider config by id.
 * @param {string} providerId
 * @returns {object|null}
 */
function getProvider(providerId) {
    return PROVIDERS[providerId] || null
}

/**
 * Get the callback URL for the auth flow.
 * @param {object} [req] - Express request (used to detect host)
 * @returns {string}
 */
function getCallbackUrl(req) {
    const base = process.env.AUTH_CALLBACK_BASE
        || (req ? `${req.protocol}://${req.get("host")}` : "http://localhost:3000")
    return `${base}/api/auth/callback`
}

module.exports = { PROVIDERS, getProvider, getCallbackUrl }
