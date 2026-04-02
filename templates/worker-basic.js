// ─────────────────────────────────────────────────────────────────────────────
// TEMPLATE: Basic Worker
//
// A minimal worker with one action. Copy this file, rename it, and
// edit the action to do something useful.
//
// Run it (from the EchoForge repo root):
//   node templates/worker-basic.js
//
// No dependencies beyond the Echo SDKs.
// ─────────────────────────────────────────────────────────────────────────────

const { defineWorker: defineContract, validateWorker } = require("../deps/EchoWorker")
const { defineWorker: defineForgeWorker, createForge }  = require("../")

// ── Your logic ─────────────────────────────────────────────────────────────

function greet(name) {
    return { message: `Hello, ${name}!`, timestamp: new Date().toISOString() }
}

// ── EchoWorker contract (validation + manifest) ────────────────────────────

const workerContract = defineContract({
    name: "hello",
    description: "A simple greeting worker",
    actions: ["greet"],
    handlers: {
        greet: async (args) => greet(args.name)
    },
    riskLevel: "low",
    supportedTargets: ["local"],
    metadata: { author: "You", version: "1.0.0" }
})

// ── EchoForge worker (runtime execution) ───────────────────────────────────

const forgeWorker = defineForgeWorker({
    id: "hello",
    label: "Hello Worker",
    actions: {
        greet: {
            description: "Say hello to someone",
            schema: { name: "string" },
            run: ({ args }) => greet(args.name)
        }
    }
})

// ── Self-test (run this file directly to verify it works) ──────────────────

if (require.main === module) {
    (async () => {
        // Validate the contract
        const v = validateWorker(workerContract)
        console.log(`Contract valid: ${v.valid}`)
        if (!v.valid) { console.error(v.errors); process.exit(1) }

        // Execute through forge
        const forge = createForge({ workers: [forgeWorker] })
        const result = await forge.run({ worker: "hello", action: "greet", args: { name: "World" } })
        console.log("Result:", JSON.stringify(result, null, 2))
    })()
}

module.exports = { workerContract, forgeWorker, greet }
