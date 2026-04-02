// sdk/worker-sdk/examples/echo_worker.js
// ─────────────────────────────────────────────────────────────────────────────
// ECHO WORKER — SDK Example
//
// A minimal worker that echoes its input. Demonstrates the SDK contract.
// ─────────────────────────────────────────────────────────────────────────────

const { defineWorker, validateWorker, createWorkerTestHarness } = require("../index")

const echoWorker = defineWorker({
    name: "echo",
    description: "A simple echo worker for testing and demonstration",
    actions: ["echo", "echo_uppercase", "echo_reverse"],
    riskLevel: "low",
    supportedTargets: ["local"],
    handlers: {
        echo: async (args) => {
            return { echoed: args.message || "no message" }
        },
        echo_uppercase: async (args) => {
            const msg = args.message || "no message"
            return { echoed: msg.toUpperCase() }
        },
        echo_reverse: async (args) => {
            const msg = args.message || "no message"
            return { echoed: msg.split("").reverse().join("") }
        }
    },
    lifecycle: {
        onInit: async () => { console.log("[echo_worker] Initialized") },
        onHealthCheck: async () => ({ healthy: true, worker: "echo" })
    },
    metadata: {
        author: "EchoWorker SDK Team",
        version: "1.0.0",
        license: "MIT"
    }
})

// ── Self-test when run directly ─────────────────────────────────────────────

if (require.main === module) {
    async function selfTest() {
        console.log("Echo Worker Self-Test\n")

        // Validate
        const validation = validateWorker(echoWorker)
        console.log("Validation:", validation.valid ? "✅ PASS" : "❌ FAIL")
        if (validation.errors.length) console.log("  Errors:", validation.errors)
        if (validation.warnings.length) console.log("  Warnings:", validation.warnings)

        // Test harness
        const harness = createWorkerTestHarness(echoWorker)
        await harness.init()

        const r1 = await harness.runAction("echo", { message: "hello" })
        console.log("\necho:", r1.ok ? "✅" : "❌", JSON.stringify(r1.result))

        const r2 = await harness.runAction("echo_uppercase", { message: "hello" })
        console.log("echo_uppercase:", r2.ok ? "✅" : "❌", JSON.stringify(r2.result))

        const r3 = await harness.runAction("echo_reverse", { message: "hello" })
        console.log("echo_reverse:", r3.ok ? "✅" : "❌", JSON.stringify(r3.result))

        const r4 = await harness.runAction("nonexistent_action")
        console.log("nonexistent:", r4.ok ? "❌ (should fail)" : "✅ (correctly failed)")

        console.log("\nSummary:", harness.getSummary())
    }
    selfTest().catch(console.error)
}

module.exports = echoWorker
