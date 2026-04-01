// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — defineWorker
//
// Validates and normalizes a worker definition object.  Returns a frozen,
// well-shaped worker config that createForge can register.
// ─────────────────────────────────────────────────────────────────────────────

const { CODES, ForgeError } = require("./errors")

/**
 * Define a worker.
 *
 * @param {object} config
 * @param {string} config.id          Unique worker identifier
 * @param {string} [config.label]     Human-readable display name
 * @param {object} config.actions     Map of action id → action definition
 * @returns {object}  Normalized, frozen worker definition
 * @throws {ForgeError} WORKER_DEFINITION_ERROR on invalid shape
 */
function defineWorker(config) {
    if (!config || typeof config !== "object") {
        throw new ForgeError(
            CODES.WORKER_DEFINITION_ERROR,
            "defineWorker() requires a config object"
        )
    }

    // ── id ───────────────────────────────────────────────────────
    if (!config.id || typeof config.id !== "string") {
        throw new ForgeError(
            CODES.WORKER_DEFINITION_ERROR,
            "Worker must have a string \"id\""
        )
    }

    // ── actions ──────────────────────────────────────────────────
    if (!config.actions || typeof config.actions !== "object") {
        throw new ForgeError(
            CODES.WORKER_DEFINITION_ERROR,
            `Worker "${config.id}" must have an "actions" object`
        )
    }

    const actionKeys = Object.keys(config.actions)
    if (actionKeys.length === 0) {
        throw new ForgeError(
            CODES.WORKER_DEFINITION_ERROR,
            `Worker "${config.id}" must define at least one action`
        )
    }

    // Validate each action
    const normalizedActions = {}
    for (const key of actionKeys) {
        const action = config.actions[key]

        if (!action || typeof action !== "object") {
            throw new ForgeError(
                CODES.WORKER_DEFINITION_ERROR,
                `Worker "${config.id}": action "${key}" must be an object`
            )
        }

        if (typeof action.run !== "function") {
            throw new ForgeError(
                CODES.WORKER_DEFINITION_ERROR,
                `Worker "${config.id}": action "${key}" must have a "run" function`
            )
        }

        normalizedActions[key] = {
            description: action.description || "",
            schema: action.schema || null,
            run: action.run
        }
    }

    // ── Build normalized definition ──────────────────────────────
    return Object.freeze({
        id: config.id,
        label: config.label || config.id,
        actions: Object.freeze(normalizedActions)
    })
}

module.exports = { defineWorker }
