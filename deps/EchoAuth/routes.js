// ─────────────────────────────────────────────────────────────────────────────
// ECHOAUTH SDK — Routes
//
// Two routes:
//   GET  /api/auth/:provider  — Initiate OAuth (Google or Microsoft)
//   GET  /api/auth/callback   — Handle redirect, resolve user, set session
//   GET  /api/auth/me         — Return current session (for frontend)
//   POST /api/auth/logout     — Clear session
//
// PKCE + state are stored in a short-lived signed cookie during the flow.
//
// Post-login hook: call configure({ onPostLogin }) to run custom logic after
// session creation (e.g. sync to your app's authorization layer).
// ─────────────────────────────────────────────────────────────────────────────

const express = require("express")
const crypto = require("crypto")
const { getProvider, getCallbackUrl } = require("./providers")
const { generateCodeVerifier, generateCodeChallenge, generateState } = require("./pkce")
const { resolveUser } = require("./resolveUser")
const { createSessionToken, setSessionCookie, clearSessionCookie, getSession } = require("./session")

const router = express.Router()

// ── Configurable hook ───────────────────────────────────────────────────────

let _onPostLogin = null

/**
 * Set a post-login hook.
 *
 * Called after a user is resolved and their session is created:
 *   onPostLogin(user, { provider, sub, name, isNew })
 *
 * @param {Function} fn
 */
function setPostLoginHook(fn) {
    _onPostLogin = typeof fn === "function" ? fn : null
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const FLOW_COOKIE = "echoauth_flow"
const FLOW_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex")

function signFlowState(data) {
    const json = JSON.stringify(data)
    const b64 = Buffer.from(json).toString("base64url")
    const sig = crypto.createHmac("sha256", FLOW_SECRET).update(b64).digest("base64url")
    return `${b64}.${sig}`
}

function verifyFlowState(cookie) {
    if (!cookie) return null
    const [b64, sig] = cookie.split(".")
    if (!b64 || !sig) return null
    const expected = crypto.createHmac("sha256", FLOW_SECRET).update(b64).digest("base64url")
    if (sig !== expected) return null
    try {
        return JSON.parse(Buffer.from(b64, "base64url").toString("utf8"))
    } catch {
        return null
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/auth/:provider — Initiate OAuth
// ─────────────────────────────────────────────────────────────────────────────

router.get("/:provider", (req, res, next) => {
    const providerId = req.params.provider

    if (["callback", "me", "logout"].includes(providerId)) return next()

    const provider = getProvider(providerId)
    if (!provider) {
        return res.status(400).json({ error: "unknown_provider", message: `Provider "${providerId}" is not supported` })
    }

    if (!provider.clientId) {
        return res.status(500).json({ error: "provider_not_configured", message: `${provider.name} OAuth is not configured (missing client ID)` })
    }

    const codeVerifier = generateCodeVerifier()
    const codeChallenge = generateCodeChallenge(codeVerifier)
    const state = generateState()
    const callbackUrl = getCallbackUrl(req)

    const flowState = signFlowState({
        provider: providerId,
        code_verifier: codeVerifier,
        state,
        redirect_after: req.query.redirect || "/",
        created_at: Date.now()
    })

    res.cookie(FLOW_COOKIE, flowState, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 10 * 60 * 1000,
        path: "/"
    })

    const params = new URLSearchParams({
        response_type: "code",
        client_id: provider.clientId,
        redirect_uri: callbackUrl,
        scope: provider.scopes.join(" "),
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
        prompt: "select_account"
    })

    const authorizeUrl = `${provider.authorizeUrl}?${params.toString()}`
    res.redirect(authorizeUrl)
})

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/auth/callback — Handle OAuth redirect
// ─────────────────────────────────────────────────────────────────────────────

router.get("/callback", async (req, res) => {
    const { code, state, error: oauthError } = req.query

    if (oauthError) {
        return res.redirect(`/login?error=${encodeURIComponent(oauthError)}`)
    }

    if (!code || !state) {
        return res.redirect("/login?error=missing_code_or_state")
    }

    const flow = verifyFlowState(req.cookies?.[FLOW_COOKIE])
    if (!flow) {
        return res.redirect("/login?error=invalid_flow_state")
    }

    if (flow.state !== state) {
        return res.redirect("/login?error=state_mismatch")
    }

    if (Date.now() - flow.created_at > 10 * 60 * 1000) {
        return res.redirect("/login?error=flow_expired")
    }

    const provider = getProvider(flow.provider)
    if (!provider) {
        return res.redirect("/login?error=unknown_provider")
    }

    try {
        const tokenResponse = await exchangeCodeForTokens(provider, code, flow.code_verifier, getCallbackUrl(req))

        if (!tokenResponse.access_token) {
            console.error("[AUTH] Token exchange failed:", tokenResponse)
            return res.redirect("/login?error=token_exchange_failed")
        }

        const profile = await fetchUserProfile(provider, tokenResponse)

        if (!profile.sub || !profile.email) {
            console.error("[AUTH] Incomplete profile:", profile)
            return res.redirect("/login?error=incomplete_profile")
        }

        // ── Resolve user (identity only) ─────────────────────────
        const { user, isNew } = resolveUser(flow.provider, {
            sub: profile.sub,
            email: profile.email,
            email_verified: profile.email_verified !== false,
            name: profile.name || profile.email
        })

        // ── Create session ───────────────────────────────────────
        const token = createSessionToken(user, isNew)
        setSessionCookie(res, token)

        // ── Post-login hook (configurable) ───────────────────────
        if (_onPostLogin) {
            try {
                _onPostLogin(user, {
                    provider: flow.provider,
                    sub: profile.sub,
                    name: profile.name || profile.email,
                    isNew
                })
            } catch (hookErr) {
                console.warn(`[AUTH] Post-login hook error: ${hookErr.message}`)
            }
        }

        res.clearCookie(FLOW_COOKIE, { path: "/" })

        if (isNew) {
            res.redirect("/onboarding")
        } else {
            res.redirect(flow.redirect_after || "/")
        }

    } catch (err) {
        console.error("[AUTH] Callback error:", err)
        res.redirect(`/login?error=auth_failed&detail=${encodeURIComponent(err.message)}`)
    }
})

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/auth/me — Current session
// ─────────────────────────────────────────────────────────────────────────────

router.get("/me", (req, res) => {
    const session = getSession(req)
    if (!session) {
        return res.status(401).json({ authenticated: false })
    }
    res.json({
        authenticated: true,
        userId: session.userId,
        email: session.email,
        name: session.name
    })
})

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/logout
// ─────────────────────────────────────────────────────────────────────────────

router.post("/logout", (req, res) => {
    clearSessionCookie(res)
    res.json({ ok: true, message: "Logged out" })
})

// ─────────────────────────────────────────────────────────────────────────────
// Token exchange + profile fetching (back-channel)
// ─────────────────────────────────────────────────────────────────────────────

async function exchangeCodeForTokens(provider, code, codeVerifier, redirectUri) {
    const body = new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: provider.clientId,
        client_secret: provider.clientSecret,
        code_verifier: codeVerifier
    })

    const response = await fetch(provider.tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString()
    })

    return response.json()
}

async function fetchUserProfile(provider, tokens) {
    if (tokens.id_token) {
        try {
            const [, payload] = tokens.id_token.split(".")
            const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"))
            if (claims.sub && claims.email) {
                return {
                    sub: claims.sub,
                    email: claims.email,
                    email_verified: claims.email_verified,
                    name: claims.name || claims.given_name || claims.email,
                    picture: claims.picture || null
                }
            }
        } catch (_) {
            // Fall through to userinfo
        }
    }

    const response = await fetch(provider.userinfoUrl, {
        headers: { Authorization: `Bearer ${tokens.access_token}` }
    })

    const profile = await response.json()
    return {
        sub: profile.sub || profile.id,
        email: profile.email,
        email_verified: profile.email_verified,
        name: profile.name || profile.displayName || profile.email,
        picture: profile.picture || null
    }
}

// Export both the router and the hook setter
router.setPostLoginHook = setPostLoginHook
module.exports = router
