// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — Trace ID Generation
// ─────────────────────────────────────────────────────────────────────────────

const crypto = require("crypto")

/**
 * Generate a unique trace ID for a single forge.run() invocation.
 *
 * Format: trace_<timestamp>_<random hex>
 *
 * @returns {string}
 */
function createTraceId() {
    const ts = Date.now()
    const rand = crypto.randomBytes(4).toString("hex")
    return `trace_${ts}_${rand}`
}

module.exports = { createTraceId }
