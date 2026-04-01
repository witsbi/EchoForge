// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — Lifecycle Hooks
//
// Hooks are optional callbacks passed to createForge().  They fire around
// every forge.run() invocation.  A failing hook never crashes the action —
// errors are caught and logged as warnings.
//
// Supported hooks:
//   onStart(payload)     — before the action handler runs
//   onComplete(payload)  — after a successful action handler
//   onError(payload)     — after a failed action handler
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Safely invoke a hook.  Returns silently on any error.
 *
 * @param {Function|undefined} hookFn
 * @param {object} payload
 * @param {{ warn: Function }} logger
 */
async function callHook(hookFn, payload, logger) {
    if (typeof hookFn !== "function") return
    try {
        await hookFn(payload)
    } catch (err) {
        if (logger && typeof logger.warn === "function") {
            logger.warn(`Hook error: ${err.message}`, { hook: hookFn.name || "anonymous" })
        }
    }
}

module.exports = { callHook }
