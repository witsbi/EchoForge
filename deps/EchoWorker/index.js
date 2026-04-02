// ─────────────────────────────────────────────────────────────────────────────
// ECHOWORKER SDK
//
// Define, validate, and test worker contracts.
// Provides manifest schema, validation, lifecycle hooks, and a test harness.
// ─────────────────────────────────────────────────────────────────────────────

const { EchoError, createError, CODES } = require("../shared/errors")

// ── Internal constants ─────────────────────────────────────────────────────

const VALID_TARGETS = ["local", "sandbox", "remote"]
const VALID_RISK_LEVELS = ["low", "medium", "high"]

/**
 * Define an EchoWorker.
 *
 * @param {object} config
 * @param {string} config.name - Unique worker identifier
 * @param {string} config.description
 * @param {string[]} config.actions - Action names this worker handles
 * @param {object} config.handlers - { action_name: async (args, context) => result }
 * @param {string} [config.riskLevel] - "low" | "medium" | "high"
 * @param {string[]} [config.supportedTargets] - ["local", "sandbox", "remote"]
 * @param {object} [config.lifecycle] - { onInit, onShutdown, onHealthCheck }
 * @param {object} [config.metadata] - { author, version, license }
 * @returns {object} WorkerDefinition
 */
function defineWorker(config) {
    if (!config.name || !config.actions || !config.handlers) {
        throw new EchoError(
            CODES.WORKER_DEFINITION_ERROR,
            "Worker definition requires: name, actions, handlers",
            { provided: Object.keys(config) }
        )
    }

    const definition = {
        name: config.name,
        description: config.description || "",
        actions: [...config.actions],
        handlers: { ...config.handlers },
        riskLevel: config.riskLevel || "low",
        supportedTargets: config.supportedTargets || ["local"],
        lifecycle: {
            onInit: config.lifecycle?.onInit || null,
            onShutdown: config.lifecycle?.onShutdown || null,
            onHealthCheck: config.lifecycle?.onHealthCheck || null
        },
        metadata: {
            author: config.metadata?.author || "unknown",
            version: config.metadata?.version || "0.0.0",
            license: config.metadata?.license || "MIT",
            sdk_version: "1.0.0"
        },
        _validated: false
    }

    return definition
}

// ── Validation ──────────────────────────────────────────────────────────────

/**
 * Validate a worker definition.
 *
 * @param {object} workerDef - From defineWorker()
 * @returns {object} { valid, errors[], warnings[] }
 */
function validateWorker(workerDef) {
    const errors = []
    const warnings = []

    // Required fields
    if (!workerDef.name || typeof workerDef.name !== "string") {
        errors.push("name is required and must be a string")
    }
    if (!workerDef.actions || !Array.isArray(workerDef.actions) || workerDef.actions.length === 0) {
        errors.push("actions is required and must be a non-empty array")
    }
    if (!workerDef.handlers || typeof workerDef.handlers !== "object") {
        errors.push("handlers is required and must be an object")
    }

    // Name format
    if (workerDef.name && !/^[a-z][a-z0-9_-]*$/.test(workerDef.name)) {
        errors.push("name must be lowercase alphanumeric with underscores/hyphens, starting with a letter")
    }

    // Action format
    if (workerDef.actions) {
        for (const action of workerDef.actions) {
            if (typeof action !== "string") {
                errors.push(`action must be a string, got: ${typeof action}`)
            }
            if (action && !/^[a-z][a-z0-9_]*$/.test(action)) {
                warnings.push(`action '${action}' should be lowercase with underscores`)
            }
        }
    }

    // Handler coverage
    if (workerDef.actions && workerDef.handlers) {
        for (const action of workerDef.actions) {
            if (!workerDef.handlers[action]) {
                errors.push(`missing handler for declared action: ${action}`)
            }
            if (workerDef.handlers[action] && typeof workerDef.handlers[action] !== "function") {
                errors.push(`handler for '${action}' must be a function`)
            }
        }
        // Check for extra handlers
        for (const handlerName of Object.keys(workerDef.handlers)) {
            if (!workerDef.actions.includes(handlerName)) {
                warnings.push(`handler '${handlerName}' has no matching action declaration`)
            }
        }
    }

    // Risk level
    if (workerDef.riskLevel && !VALID_RISK_LEVELS.includes(workerDef.riskLevel)) {
        errors.push(`riskLevel must be one of: ${VALID_RISK_LEVELS.join(", ")}`)
    }

    // Targets
    if (workerDef.supportedTargets) {
        for (const target of workerDef.supportedTargets) {
            if (!VALID_TARGETS.includes(target)) {
                errors.push(`invalid target: ${target}. Must be one of: ${VALID_TARGETS.join(", ")}`)
            }
        }
    }

    // Description
    if (!workerDef.description) {
        warnings.push("description is recommended for discoverability")
    }

    const valid = errors.length === 0
    if (valid) workerDef._validated = true

    return { valid, errors, warnings }
}

// ── Test harness ────────────────────────────────────────────────────────────

/**
 * Create a test harness for a worker definition.
 * Allows running actions in isolation with mocked context.
 *
 * @param {object} workerDef - Validated worker definition
 * @returns {object} TestHarness
 */
function createWorkerTestHarness(workerDef) {
    const results = []
    const events = []

    const harness = {
        workerName: workerDef.name,

        /**
         * Execute an action through the worker.
         *
         * @param {string} action
         * @param {object} [args]
         * @param {object} [contextOverrides]
         * @returns {object} { ok, result, error, latencyMs }
         */
        async runAction(action, args = {}, contextOverrides = {}) {
            const handler = workerDef.handlers[action]
            if (!handler) {
                const result = {
                    ok: false,
                    action,
                    error: `no handler for action: ${action}`,
                    latencyMs: 0
                }
                results.push(result)
                return result
            }

            const context = {
                job: {
                    job_id: `test_${Date.now()}`,
                    worker: workerDef.name,
                    action,
                    agent: "test_harness",
                    tenant_id: "__test__"
                },
                trace_id: `test_trace_${Date.now()}`,
                mission_id: null,
                ...contextOverrides
            }

            const start = Date.now()
            try {
                const result = await handler(args, context)
                const latency = Date.now() - start
                const entry = {
                    ok: true,
                    action,
                    result,
                    error: null,
                    latencyMs: latency
                }
                results.push(entry)
                events.push({ type: "action_completed", action, latencyMs: latency })
                return entry
            } catch (err) {
                const latency = Date.now() - start
                const entry = {
                    ok: false,
                    action,
                    result: null,
                    error: err.message,
                    latencyMs: latency
                }
                results.push(entry)
                events.push({ type: "action_failed", action, error: err.message })
                return entry
            }
        },

        /**
         * Run lifecycle hooks.
         */
        async init() {
            if (workerDef.lifecycle?.onInit) {
                await workerDef.lifecycle.onInit()
                events.push({ type: "init" })
            }
        },

        async shutdown() {
            if (workerDef.lifecycle?.onShutdown) {
                await workerDef.lifecycle.onShutdown()
                events.push({ type: "shutdown" })
            }
        },

        async healthCheck() {
            if (workerDef.lifecycle?.onHealthCheck) {
                return await workerDef.lifecycle.onHealthCheck()
            }
            return { healthy: true }
        },

        /**
         * Get all test results.
         * @returns {object[]}
         */
        getResults() { return [...results] },

        /**
         * Get all harness events.
         * @returns {object[]}
         */
        getEvents() { return [...events] },

        /**
         * Get summary of test runs.
         * @returns {object}
         */
        getSummary() {
            return {
                worker: workerDef.name,
                total_runs: results.length,
                passed: results.filter(r => r.ok).length,
                failed: results.filter(r => !r.ok).length,
                avg_latency_ms: results.length > 0
                    ? Math.round(results.reduce((s, r) => s + r.latencyMs, 0) / results.length)
                    : 0
            }
        },

        /**
         * Reset harness state.
         */
        reset() {
            results.length = 0
            events.length = 0
        }
    }

    return harness
}

// ── Event payload contracts ─────────────────────────────────────────────────

const EVENT_CONTRACTS = {
    worker_job_queued: ["job_id", "worker", "action", "status", "timestamp"],
    worker_job_started: ["job_id", "worker", "action", "status", "target_mode", "timestamp"],
    worker_job_completed: ["job_id", "worker", "action", "status", "latency", "timestamp"],
    worker_job_failed: ["job_id", "worker", "action", "status", "error", "timestamp"]
}

/**
 * Generate a plugin manifest from a worker definition.
 *
 * @param {object} workerDef
 * @returns {object} plugin.json-compatible manifest
 */
function generatePluginManifest(workerDef) {
    return {
        name: workerDef.name,
        version: workerDef.metadata?.version || "0.0.0",
        worker: workerDef.name,
        author: workerDef.metadata?.author || "unknown",
        description: workerDef.description || "",
        actions: workerDef.actions,
        cost_weights: {},
        requires_approval: []
    }
}

module.exports = {
    // ── Core API ────────────────────────────────────────────────────────────
    defineWorker,              // defineWorker(config) → WorkerDefinition
    validateWorker,            // validateWorker(def) → { valid, errors, warnings }
    generatePluginManifest,    // generatePluginManifest(def) → manifest object
    createWorkerTestHarness,   // createWorkerTestHarness(def) → TestHarness

    // ── Error model ─────────────────────────────────────────────────────────
    EchoError,                 // Structured error class
    createError,               // createError(code, message, details?) → error object
    CODES,                     // Error code constants
}
