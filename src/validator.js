// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — Lightweight Schema Validator
//
// Validates action arguments against simple type-string schemas.
//
// Supported types: "string", "number", "boolean", "object", "array"
// Optional marker:  append "?" — e.g. "string?" means the field is optional
// ─────────────────────────────────────────────────────────────────────────────

const { CODES, ForgeError } = require("./errors")

const PRIMITIVE_TYPES = new Set(["string", "number", "boolean", "object", "array"])

/**
 * Validate `args` against `schema`.
 *
 * @param {object} args     The arguments supplied by the caller
 * @param {object} schema   Map of field name → type descriptor string
 * @returns {{ valid: boolean, errors: string[] }}
 */
function validateArgs(args, schema) {
    if (!schema || typeof schema !== "object") {
        return { valid: true, errors: [] }
    }

    const errors = []
    const safeArgs = args && typeof args === "object" ? args : {}

    for (const [field, descriptor] of Object.entries(schema)) {
        const optional = typeof descriptor === "string" && descriptor.endsWith("?")
        const expectedType = optional ? descriptor.slice(0, -1) : descriptor

        if (!PRIMITIVE_TYPES.has(expectedType)) {
            errors.push(`Schema error: unknown type "${descriptor}" for field "${field}"`)
            continue
        }

        const value = safeArgs[field]

        // Missing field
        if (value === undefined || value === null) {
            if (!optional) {
                errors.push(`Missing required field: ${field}`)
            }
            continue
        }

        // Type checking
        if (expectedType === "array") {
            if (!Array.isArray(value)) {
                errors.push(`Field "${field}" must be an array, got ${typeof value}`)
            }
        } else if (expectedType === "object") {
            if (typeof value !== "object" || Array.isArray(value)) {
                errors.push(`Field "${field}" must be an object, got ${Array.isArray(value) ? "array" : typeof value}`)
            }
        } else {
            // string, number, boolean
            if (typeof value !== expectedType) {
                errors.push(`Field "${field}" must be ${expectedType}, got ${typeof value}`)
            }
        }
    }

    return { valid: errors.length === 0, errors }
}

/**
 * Validate and throw if invalid.  Used internally by createForge.
 *
 * @param {object} args
 * @param {object} schema
 * @throws {ForgeError} with code VALIDATION_ERROR
 */
function assertArgs(args, schema) {
    const result = validateArgs(args, schema)
    if (!result.valid) {
        throw new ForgeError(
            CODES.VALIDATION_ERROR,
            result.errors.join("; "),
            { fields: result.errors }
        )
    }
}

module.exports = { validateArgs, assertArgs }
