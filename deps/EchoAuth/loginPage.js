// ─────────────────────────────────────────────────────────────────────────────
// AUTH — Login Page (server-rendered HTML)
//
// Single branded screen: "Welcome to EchoAuth" + two buttons.
// No sign-up vs login distinction.  That's the whole point.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Render the login page HTML.
 *
 * @param {object} [opts]
 * @param {string} [opts.error] - Error message to display
 * @returns {string} HTML
 */
function renderLoginPage(opts = {}) {
    const error = opts.error
        ? `<div class="error">${escapeHtml(opts.error)}</div>`
        : ""

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Sign in to EchoAuth</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }

        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background: #0a0a0a;
            color: #e5e5e5;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .login-card {
            background: #1a1a1a;
            border: 1px solid #2a2a2a;
            border-radius: 16px;
            padding: 48px 40px;
            width: 100%;
            max-width: 400px;
            text-align: center;
        }

        .logo {
            font-size: 32px;
            font-weight: 700;
            color: #fff;
            margin-bottom: 8px;
        }

        .subtitle {
            color: #888;
            font-size: 15px;
            margin-bottom: 36px;
        }

        .btn {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
            width: 100%;
            padding: 14px 24px;
            border: 1px solid #333;
            border-radius: 10px;
            background: #222;
            color: #e5e5e5;
            font-size: 15px;
            font-weight: 500;
            cursor: pointer;
            text-decoration: none;
            transition: background 0.15s, border-color 0.15s;
            margin-bottom: 12px;
        }

        .btn:hover {
            background: #2a2a2a;
            border-color: #555;
        }

        .btn svg {
            width: 20px;
            height: 20px;
            flex-shrink: 0;
        }

        .terms {
            margin-top: 24px;
            font-size: 12px;
            color: #666;
        }

        .terms a {
            color: #888;
            text-decoration: underline;
        }

        .note {
            margin-top: 12px;
            font-size: 12px;
            color: #555;
        }

        .error {
            background: #3a1a1a;
            border: 1px solid #5a2a2a;
            color: #f88;
            border-radius: 8px;
            padding: 12px;
            margin-bottom: 24px;
            font-size: 13px;
        }
    </style>
</head>
<body>
    <div class="login-card">
        <div class="logo">EchoAuth</div>
        <div class="subtitle">Sign in to continue</div>

        ${error}

        <a href="/api/auth/google" class="btn">
            <svg viewBox="0 0 24 24" fill="none">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            Continue with Google
        </a>

        <a href="/api/auth/microsoft" class="btn">
            <svg viewBox="0 0 24 24" fill="none">
                <rect x="1" y="1" width="10" height="10" fill="#F25022"/>
                <rect x="13" y="1" width="10" height="10" fill="#7FBA00"/>
                <rect x="1" y="13" width="10" height="10" fill="#00A4EF"/>
                <rect x="13" y="13" width="10" height="10" fill="#FFB900"/>
            </svg>
            Continue with Microsoft
        </a>

        <div class="terms">
            By continuing, you agree to our <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>
        </div>

        <div class="note">
            We'll create your account automatically if you're new.
        </div>
    </div>
</body>
</html>`
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
}

module.exports = { renderLoginPage }
