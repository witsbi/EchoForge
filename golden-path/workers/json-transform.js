// ─────────────────────────────────────────────────────────────────────────────
// JSON TRANSFORM WORKER
//
// Demonstrates a data-processing worker with both EchoWorker + EchoForge.
//
// Actions:
//   flatten     — flatten nested JSON into dot-notation keys
//   pick        — extract specific keys from an object
//   merge       — deep merge two objects together
// ─────────────────────────────────────────────────────────────────────────────

const { defineWorker: defineContract } = require("echoworker-sdk")
const { defineWorker: defineForgeWorker } = require("echoforge-sdk")

// ── Shared handlers ────────────────────────────────────────────────────────

function flatten(obj, prefix = "", result = {}) {
    for (const [key, val] of Object.entries(obj)) {
        const path = prefix ? `${prefix}.${key}` : key
        if (val && typeof val === "object" && !Array.isArray(val)) {
            flatten(val, path, result)
        } else {
            result[path] = val
        }
    }
    return result
}

function pick(obj, keys) {
    const result = {}
    for (const key of keys) {
        if (key in obj) result[key] = obj[key]
    }
    return { picked: result, found: Object.keys(result).length, requested: keys.length }
}

function deepMerge(target, source) {
    const out = { ...target }
    for (const [key, val] of Object.entries(source)) {
        if (val && typeof val === "object" && !Array.isArray(val) && typeof out[key] === "object" && !Array.isArray(out[key])) {
            out[key] = deepMerge(out[key], val)
        } else {
            out[key] = val
        }
    }
    return out
}

// ── EchoWorker contract ────────────────────────────────────────────────────

const workerContract = defineContract({
    name: "json-transform",
    description: "Transform JSON: flatten nested objects, pick keys, deep merge",
    actions: ["flatten", "pick", "merge"],
    handlers: {
        flatten: async (args) => ({ flat: flatten(args.obj) }),
        pick:    async (args) => pick(args.obj, args.keys),
        merge:   async (args) => ({ merged: deepMerge(args.base, args.patch) })
    },
    riskLevel: "low",
    supportedTargets: ["local"],
    lifecycle: {
        onInit:        async () => console.log("[json-transform] Initialized"),
        onShutdown:    async () => console.log("[json-transform] Shut down"),
        onHealthCheck: async () => ({ healthy: true, actions: 3 })
    },
    metadata: { author: "EchoForge Team", version: "1.0.0", license: "MIT" }
})

// ── EchoForge worker ──────────────────────────────────────────────────────

const forgeWorker = defineForgeWorker({
    id: "json-transform",
    label: "JSON Transform",
    actions: {
        flatten: {
            description: "Flatten nested JSON into dot-notation keys",
            schema: { obj: "object" },
            run: ({ args }) => ({ flat: flatten(args.obj) })
        },
        pick: {
            description: "Extract specific keys from an object",
            schema: { obj: "object", keys: "array" },
            run: ({ args }) => pick(args.obj, args.keys)
        },
        merge: {
            description: "Deep merge two objects together",
            schema: { base: "object", patch: "object" },
            run: ({ args }) => ({ merged: deepMerge(args.base, args.patch) })
        }
    }
})

module.exports = { workerContract, forgeWorker, flatten, pick, deepMerge }
