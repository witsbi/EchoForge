// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — Logger
//
// Simple, replaceable logger abstraction.  Default implementation writes to
// stdout/stderr with a consistent [EchoForge] prefix.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Create the default console-based logger.
 *
 * @returns {{ info, warn, error }}
 */
function createDefaultLogger() {
    return {
        info(message, meta) {
            const suffix = meta ? " " + JSON.stringify(meta) : ""
            console.log(`[EchoForge] INFO  ${message}${suffix}`)
        },
        warn(message, meta) {
            const suffix = meta ? " " + JSON.stringify(meta) : ""
            console.warn(`[EchoForge] WARN  ${message}${suffix}`)
        },
        error(message, meta) {
            const suffix = meta ? " " + JSON.stringify(meta) : ""
            console.error(`[EchoForge] ERROR ${message}${suffix}`)
        }
    }
}

module.exports = { createDefaultLogger }
