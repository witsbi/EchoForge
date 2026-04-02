// ─────────────────────────────────────────────────────────────────────────────
// ECHO SDK — Shared Error Contract
//
// All Echo SDKs use this same error shape. Errors are always predictable:
//
//   { code: "VALIDATION_ERROR", message: "Missing required field: text", details: { field: "text" } }
//
// Usage:
//   const { EchoError, createError, CODES } = require("../shared/errors")
//
//   throw new EchoError("VALIDATION_ERROR", "Missing required field: text", { field: "text" })
//   // or for non-throw cases:
//   return createError("VALIDATION_ERROR", "Missing required field: text", { field: "text" })
// ─────────────────────────────────────────────────────────────────────────────

const CODES = {
    // ── Common ──────────────────────────────────────────────────────────────
    VALIDATION_ERROR:        "VALIDATION_ERROR",
    CONFIGURATION_ERROR:     "CONFIGURATION_ERROR",
    INTERNAL_ERROR:          "INTERNAL_ERROR",

    // ── EchoAuth ────────────────────────────────────────────────────────────
    AUTH_FAILED:             "AUTH_FAILED",
    SESSION_EXPIRED:         "SESSION_EXPIRED",
    SESSION_INVALID:         "SESSION_INVALID",
    PROVIDER_ERROR:          "PROVIDER_ERROR",
    TOKEN_EXCHANGE_FAILED:   "TOKEN_EXCHANGE_FAILED",

    // ── EchoWorker ──────────────────────────────────────────────────────────
    WORKER_DEFINITION_ERROR: "WORKER_DEFINITION_ERROR",
    HANDLER_MISSING:         "HANDLER_MISSING",
    MANIFEST_ERROR:          "MANIFEST_ERROR",

    // ── EchoForge ───────────────────────────────────────────────────────────
    WORKER_NOT_FOUND:        "WORKER_NOT_FOUND",
    ACTION_NOT_FOUND:        "ACTION_NOT_FOUND",
    EXECUTION_ERROR:         "EXECUTION_ERROR",
}

/**
 * Structured error class for all Echo SDKs.
 *
 * @example
 *   throw new EchoError("VALIDATION_ERROR", "name is required", { field: "name" })
 */
class EchoError extends Error {
    /**
     * @param {string} code     Machine-readable error code (one of CODES)
     * @param {string} message  Human-readable explanation
     * @param {object} [details]  Optional structured metadata for debugging
     */
    constructor(code, message, details = {}) {
        super(message)
        this.name = "EchoError"
        this.code = code
        this.details = details
    }

    /** Serialize to a clean JSON object (no stack traces). */
    toJSON() {
        return {
            code: this.code,
            message: this.message,
            ...(Object.keys(this.details).length > 0 ? { details: this.details } : {})
        }
    }
}

/**
 * Create an error object without throwing.
 * Useful for returning errors in result envelopes.
 *
 * @param {string} code
 * @param {string} message
 * @param {object} [details]
 * @returns {{ code: string, message: string, details?: object }}
 */
function createError(code, message, details = {}) {
    return {
        code,
        message,
        ...(Object.keys(details).length > 0 ? { details } : {})
    }
}

module.exports = { EchoError, createError, CODES }
