// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — createForge
//
// The local runtime.  Registers workers, resolves actions, validates args,
// manages lifecycle hooks, and returns structured results.
// ─────────────────────────────────────────────────────────────────────────────

const { createTraceId }      = require("./trace")
const { createDefaultLogger } = require("./logger")
const { assertArgs }          = require("./validator")
const { callHook }            = require("./hooks")
const { CODES, ForgeError }   = require("./errors")

/**
 * Create a forge runtime instance.
 *
 * @param {object} opts
 * @param {object[]} opts.workers   Array of worker definitions (from defineWorker)
 * @param {object}   [opts.hooks]   Optional lifecycle hooks
 * @param {object}   [opts.logger]  Custom logger (default: console logger)
 * @returns {{ run, listWorkers, describeWorker }}
 */
function createForge(opts = {}) {
    const workers = new Map()
    const logger  = opts.logger || createDefaultLogger()
    const hooks   = opts.hooks  || {}

    // ── Register workers ─────────────────────────────────────────
    if (Array.isArray(opts.workers)) {
        for (const w of opts.workers) {
            if (!w || !w.id) {
                throw new ForgeError(
                    CODES.WORKER_DEFINITION_ERROR,
                    "Each worker passed to createForge must have an \"id\""
                )
            }
            if (workers.has(w.id)) {
                throw new ForgeError(
                    CODES.WORKER_DEFINITION_ERROR,
                    `Duplicate worker id: "${w.id}"`
                )
            }
            workers.set(w.id, w)
        }
    }

    // ── forge.run() ──────────────────────────────────────────────
    /**
     * Execute a worker action.
     *
     * @param {object} request
     * @param {string} request.worker    Worker id
     * @param {string} request.action    Action id
     * @param {object} [request.args]    Action arguments
     * @param {object} [request.context] Arbitrary caller-supplied context
     * @returns {Promise<object>}  Structured result
     */
    async function run(request = {}) {
        const traceId  = createTraceId()
        const start    = Date.now()
        const workerName = request.worker
        const actionName = request.action
        const args       = request.args || {}
        const context    = request.context || {}

        // Helper to build the failure envelope
        function fail(error) {
            return {
                ok: false,
                traceId,
                worker: workerName || null,
                action: actionName || null,
                error: error instanceof ForgeError ? error.toJSON() : { code: CODES.EXECUTION_ERROR, message: String(error) },
                durationMs: Date.now() - start
            }
        }

        try {
            // ── Resolve worker ───────────────────────────────────
            if (!workerName) {
                throw new ForgeError(CODES.WORKER_NOT_FOUND, "No worker specified")
            }
            const worker = workers.get(workerName)
            if (!worker) {
                throw new ForgeError(CODES.WORKER_NOT_FOUND, `Worker "${workerName}" not found`)
            }

            // ── Resolve action ───────────────────────────────────
            if (!actionName) {
                throw new ForgeError(CODES.ACTION_NOT_FOUND, `No action specified for worker "${workerName}"`)
            }
            const actionDef = worker.actions[actionName]
            if (!actionDef) {
                const available = Object.keys(worker.actions).join(", ")
                throw new ForgeError(
                    CODES.ACTION_NOT_FOUND,
                    `Action "${actionName}" not found on worker "${workerName}". Available: ${available}`
                )
            }

            // ── Validate args ────────────────────────────────────
            if (actionDef.schema) {
                assertArgs(args, actionDef.schema)
            }

            // ── onStart hook ─────────────────────────────────────
            await callHook(hooks.onStart, { traceId, worker: workerName, action: actionName, args }, logger)

            // ── Execute handler ──────────────────────────────────
            const result = await actionDef.run({ args, traceId, logger, context })

            const envelope = {
                ok: true,
                traceId,
                worker: workerName,
                action: actionName,
                result: result !== undefined ? result : null,
                durationMs: Date.now() - start
            }

            // ── onComplete hook ──────────────────────────────────
            await callHook(hooks.onComplete, { ...envelope }, logger)

            return envelope

        } catch (err) {
            const envelope = fail(err)

            // ── onError hook ─────────────────────────────────────
            await callHook(hooks.onError, { ...envelope, errorRaw: err }, logger)

            return envelope
        }
    }

    // ── forge.listWorkers() ──────────────────────────────────────
    function listWorkers() {
        return Array.from(workers.values()).map(w => ({
            id: w.id,
            label: w.label,
            actions: Object.keys(w.actions)
        }))
    }

    // ── forge.describeWorker() ───────────────────────────────────
    function describeWorker(workerId) {
        const w = workers.get(workerId)
        if (!w) return null
        return {
            id: w.id,
            label: w.label,
            actions: Object.fromEntries(
                Object.entries(w.actions).map(([k, v]) => [k, {
                    description: v.description,
                    schema: v.schema
                }])
            )
        }
    }

    return Object.freeze({ run, listWorkers, describeWorker })
}

module.exports = { createForge }
