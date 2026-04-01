// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — Error Model
//
// Consistent, developer-friendly error codes and shapes.
// ─────────────────────────────────────────────────────────────────────────────

const CODES = {
    WORKER_NOT_FOUND:        "WORKER_NOT_FOUND",
    ACTION_NOT_FOUND:        "ACTION_NOT_FOUND",
    VALIDATION_ERROR:        "VALIDATION_ERROR",
    WORKER_DEFINITION_ERROR: "WORKER_DEFINITION_ERROR",
    EXECUTION_ERROR:         "EXECUTION_ERROR"
}

/**
 * Lightweight SDK error with a machine-readable code.
 */
class ForgeError extends Error {
    /**
     * @param {string} code   One of the CODES constants
     * @param {string} message  Human-readable explanation
     * @param {object} [details]  Optional structured metadata
     */
    constructor(code, message, details) {
        super(message)
        this.name = "ForgeError"
        this.code = code
        this.details = details || null
    }

    /** Serialize to the shape returned from forge.run() on failure. */
    toJSON() {
        return {
            code: this.code,
            message: this.message,
            ...(this.details ? { details: this.details } : {})
        }
    }
}

module.exports = { CODES, ForgeError }
