// sdk/worker-sdk/examples/file_transform_worker.js
// ─────────────────────────────────────────────────────────────────────────────
// FILE TRANSFORM WORKER — SDK Example
//
// Demonstrates a more complex worker with multiple actions, error handling,
// and sandbox target support.
// ─────────────────────────────────────────────────────────────────────────────

const { defineWorker, validateWorker, createWorkerTestHarness } = require("../index")

const fileTransformWorker = defineWorker({
    name: "file_transform",
    description: "Transforms text data: word count, line count, search, summarize",
    actions: ["word_count", "line_count", "search_text", "transform_case"],
    riskLevel: "low",
    supportedTargets: ["local", "sandbox"],
    handlers: {
        word_count: async (args) => {
            if (!args.text) throw new Error("text argument is required")
            const words = args.text.trim().split(/\s+/).filter(Boolean)
            return { count: words.length, sample: words.slice(0, 5) }
        },
        line_count: async (args) => {
            if (!args.text) throw new Error("text argument is required")
            const lines = args.text.split("\n")
            return { count: lines.length, empty_lines: lines.filter(l => l.trim() === "").length }
        },
        search_text: async (args) => {
            if (!args.text || !args.query) throw new Error("text and query arguments required")
            const lines = args.text.split("\n")
            const matches = lines
                .map((line, i) => ({ line: i + 1, content: line }))
                .filter(({ content }) => content.toLowerCase().includes(args.query.toLowerCase()))
            return { matches: matches.length, results: matches.slice(0, 10) }
        },
        transform_case: async (args) => {
            if (!args.text || !args.mode) throw new Error("text and mode arguments required")
            const modes = {
                upper: s => s.toUpperCase(),
                lower: s => s.toLowerCase(),
                title: s => s.replace(/\b\w/g, c => c.toUpperCase()),
                sentence: s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
            }
            const fn = modes[args.mode]
            if (!fn) throw new Error(`unknown mode: ${args.mode}. Use: upper, lower, title, sentence`)
            return { transformed: fn(args.text) }
        }
    },
    lifecycle: {
        onInit: async () => { console.log("[file_transform_worker] Initialized") },
        onHealthCheck: async () => ({ healthy: true, worker: "file_transform" })
    },
    metadata: {
        author: "EchoWorker SDK Team",
        version: "1.0.0"
    }
})

if (require.main === module) {
    async function selfTest() {
        console.log("File Transform Worker Self-Test\n")

        const validation = validateWorker(fileTransformWorker)
        console.log("Validation:", validation.valid ? "✅ PASS" : "❌ FAIL")

        const harness = createWorkerTestHarness(fileTransformWorker)

        const text = "Hello world\nThis is a test\nHello again\n"

        const r1 = await harness.runAction("word_count", { text })
        console.log("word_count:", r1.ok ? "✅" : "❌", JSON.stringify(r1.result))

        const r2 = await harness.runAction("line_count", { text })
        console.log("line_count:", r2.ok ? "✅" : "❌", JSON.stringify(r2.result))

        const r3 = await harness.runAction("search_text", { text, query: "hello" })
        console.log("search_text:", r3.ok ? "✅" : "❌", JSON.stringify(r3.result))

        const r4 = await harness.runAction("transform_case", { text: "hello world", mode: "title" })
        console.log("transform_case:", r4.ok ? "✅" : "❌", JSON.stringify(r4.result))

        // Error case
        const r5 = await harness.runAction("word_count", {})
        console.log("error handling:", r5.ok ? "❌" : "✅ (correctly failed)")

        console.log("\nSummary:", harness.getSummary())
    }
    selfTest().catch(console.error)
}

module.exports = fileTransformWorker
