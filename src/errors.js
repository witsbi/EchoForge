// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — Error Model
//
// Re-exports from shared error contract for backward compatibility.
// ForgeError is an alias for EchoError.
// ─────────────────────────────────────────────────────────────────────────────

const { EchoError, createError, CODES } = require("../deps/shared/errors")

// Backward-compatible alias
class ForgeError extends EchoError {
    constructor(code, message, details) {
        super(code, message, details)
        this.name = "ForgeError"
    }
}

module.exports = { CODES, ForgeError, EchoError, createError }
