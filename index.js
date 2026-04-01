// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK v1 — Public API
// ─────────────────────────────────────────────────────────────────────────────

const { defineWorker }        = require("./src/defineWorker")
const { createForge }         = require("./src/createForge")
const { validateArgs }        = require("./src/validator")
const { createDefaultLogger } = require("./src/logger")
const { createTraceId }       = require("./src/trace")
const { CODES, ForgeError }   = require("./src/errors")

module.exports = {
    // Core API
    defineWorker,
    createForge,

    // Utilities (for advanced usage)
    validateArgs,
    createDefaultLogger,
    createTraceId,

    // Error model
    CODES,
    ForgeError
}
