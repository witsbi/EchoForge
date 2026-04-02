// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK v1 — Public API
// ─────────────────────────────────────────────────────────────────────────────

const { defineWorker }        = require("./src/defineWorker")
const { createForge }         = require("./src/createForge")
const { validateArgs }        = require("./src/validator")
const { createDefaultLogger } = require("./src/logger")
const { createTraceId }       = require("./src/trace")
const { CODES, ForgeError, EchoError, createError } = require("./src/errors")

module.exports = {
    // ── Core API ────────────────────────────────────────────────────────────
    defineWorker,    // defineWorker({ id, actions }) → WorkerDefinition
    createForge,     // createForge({ workers, hooks? }) → Forge runtime

    // ── Error model ─────────────────────────────────────────────────────────
    EchoError,       // Shared structured error class
    ForgeError,      // ForgeError (extends EchoError, backward compat)
    createError,     // createError(code, message, details?) → error object
    CODES,           // Error code constants
}
