#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// GOLDEN PATH — CLI
//
// Demonstrates all 3 SDKs from the command line (no server needed):
//
//   EchoWorker → Define contract, validate, generate manifest
//   EchoForge  → Create runtime, execute actions with tracing
//   EchoAuth   → Show how auth would integrate (session check)
//
// Usage:
//   node cli.js                              — Run full demo (all workers)
//   node cli.js validate                     — Validate all worker contracts
//   node cli.js manifest                     — Generate all plugin manifests
//   node cli.js run <worker.action> [input]  — Execute an action
//   node cli.js test                         — Run all workers through test harness
// ─────────────────────────────────────────────────────────────────────────────

const { validateWorker, generatePluginManifest, createWorkerTestHarness } = require("echoworker-sdk")
const { createForge } = require("echoforge-sdk")
const auth = require("echoauth-sdk")

// ── All workers ────────────────────────────────────────────────────────────
const textAnalyzer  = require("./workers/text-analyzer")
const jsonTransform = require("./workers/json-transform")
const mathTools     = require("./workers/math-tools")

const WORKERS = {
    "text-analyzer":  textAnalyzer,
    "json-transform": jsonTransform,
    "math-tools":     mathTools,
}

const SAMPLE_TEXT = `The EchoForge ecosystem consists of three complementary SDKs. EchoAuth provides OAuth 2.1 authentication with PKCE for Express applications. EchoWorker defines the worker contract schema, validates definitions, and generates plugin manifests. EchoForge is the local runtime that executes worker actions with schema validation, lifecycle hooks, and distributed tracing.

Together, these three SDKs form a complete stack for building authenticated, contract-driven, traceable worker systems. Each SDK is zero-dependency and can be used independently, but they are designed to work together seamlessly.

This golden path example demonstrates the complete integration. A text analyzer worker is defined once and used through both the EchoWorker validation pipeline and the EchoForge execution engine, all behind EchoAuth's authentication layer.`

// ── Helpers ─────────────────────────────────────────────────────────────────

function header(title) {
    console.log(`\n${"─".repeat(60)}`)
    console.log(`  ${title}`)
    console.log(`${"─".repeat(60)}`)
}

function json(obj) {
    console.log(JSON.stringify(obj, null, 2))
}

// ── Commands ────────────────────────────────────────────────────────────────

async function cmdValidate(workerName) {
    const targets = workerName ? { [workerName]: WORKERS[workerName] } : WORKERS
    let allValid = true
    for (const [name, w] of Object.entries(targets)) {
        header(`EchoWorker: Validate — ${name}`)
        const result = validateWorker(w.workerContract)
        console.log(`  Valid: ${result.valid}`)
        if (result.errors.length)   console.log(`  Errors:`, result.errors)
        if (result.warnings.length) console.log(`  Warnings:`, result.warnings)
        console.log(`  Actions: ${w.workerContract.actions.join(", ")}`)
        console.log(`  Risk level: ${w.workerContract.riskLevel}`)
        console.log(`  Targets: ${w.workerContract.supportedTargets.join(", ")}`)
        if (!result.valid) allValid = false
    }
    return allValid
}

function cmdManifest(workerName) {
    const targets = workerName ? { [workerName]: WORKERS[workerName] } : WORKERS
    for (const [name, w] of Object.entries(targets)) {
        header(`EchoWorker: Plugin Manifest — ${name}`)
        json(generatePluginManifest(w.workerContract))
    }
}

async function cmdRun(workerAction, input) {
    // Parse "worker.action" or just "action" (defaults to text-analyzer)
    let workerName, action
    if (workerAction && workerAction.includes(".")) {
        [workerName, action] = workerAction.split(".")
    } else {
        workerName = "text-analyzer"
        action = workerAction || "word_count"
    }

    header(`EchoForge: Run ${workerName}.${action}`)
    const forge = createForge({ workers: Object.values(WORKERS).map(w => w.forgeWorker) })

    // Build args based on worker type
    let args = {}
    if (workerName === "text-analyzer") {
        args = { text: input || SAMPLE_TEXT }
        if (action === "summarize") args.max_sentences = 2
        if (action === "keyword_extract") args.top_n = 5
    } else if (workerName === "json-transform") {
        if (action === "flatten") args = { obj: { user: { name: "Alice", address: { city: "NYC", zip: "10001" } } } }
        if (action === "pick")    args = { obj: { name: "Alice", age: 30, role: "dev", city: "NYC" }, keys: ["name", "role"] }
        if (action === "merge")   args = { base: { a: 1, b: { x: 10 } }, patch: { b: { y: 20 }, c: 3 } }
    } else if (workerName === "math-tools") {
        if (action === "stats")    args = { numbers: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100] }
        if (action === "evaluate") args = { expression: input || "2 ^ 10 + 3 * (4 + 5)" }
        if (action === "convert")  args = { value: 100, conversion: input || "c_to_f" }
    }

    const result = await forge.run({ worker: workerName, action, args })
    json(result)
    return result
}

async function cmdTest(workerName) {
    const targets = workerName ? { [workerName]: WORKERS[workerName] } : WORKERS
    for (const [name, w] of Object.entries(targets)) {
        header(`EchoWorker: Test Harness — ${name}`)
        const harness = createWorkerTestHarness(w.workerContract)
        await harness.init()

        for (const action of w.workerContract.actions) {
            // Build sample args per action
            let args = {}
            if (name === "text-analyzer") {
                args = { text: SAMPLE_TEXT }
                if (action === "summarize") args.max_sentences = 2
                if (action === "keyword_extract") args.top_n = 3
            } else if (name === "json-transform") {
                if (action === "flatten") args = { obj: { a: { b: 1 } } }
                if (action === "pick")    args = { obj: { x: 1, y: 2 }, keys: ["x"] }
                if (action === "merge")   args = { base: { a: 1 }, patch: { b: 2 } }
            } else if (name === "math-tools") {
                if (action === "stats")    args = { numbers: [1, 2, 3, 4, 5] }
                if (action === "evaluate") args = { expression: "2 + 3" }
                if (action === "convert")  args = { value: 0, conversion: "c_to_f" }
            }

            const r = await harness.runAction(action, args)
            console.log(`  ${r.ok ? "PASS" : "FAIL"} — ${name}.${action} (${r.latencyMs}ms)`)
        }

        const health = await harness.healthCheck()
        console.log(`  Health: ${health.healthy ? "OK" : "FAIL"}`)
        await harness.shutdown()

        const summary = harness.getSummary()
        console.log(`  Summary: ${summary.passed}/${summary.total_runs} passed, avg ${summary.avg_latency_ms}ms`)
    }
}

function cmdAuth() {
    header("EchoAuth: SDK Surface")
    console.log("  Available exports:")
    console.log(`    configure()         — Set up DB + post-login hook`)
    console.log(`    routes              — Express router (mount at /api/auth)`)
    console.log(`    loginHandler        — Express handler (mount at /login)`)
    console.log(`    getSession(req)     — Read JWT session from cookie`)
    console.log(`    requireSession      — Express middleware (401 if not logged in)`)
    console.log(`    resolveUser()       — Identity resolution (find or create)`)
    console.log(`    renderLoginPage()   — HTML login page with OAuth buttons`)
    console.log(`\n  In the server example, these protect /api/run so only`)
    console.log(`  authenticated users can execute worker actions.`)
}

// ── Full demo ───────────────────────────────────────────────────────────────

async function fullDemo() {
    console.log("\n  ECHOFORGE GOLDEN PATH — All 3 SDKs in Action\n")

    // Step 1: EchoAuth
    cmdAuth()

    // Step 2: EchoWorker — validate all workers
    const valid = await cmdValidate()
    if (!valid) {
        console.error("  Worker validation failed — aborting")
        process.exit(1)
    }

    // Step 3: EchoWorker — manifests
    cmdManifest()

    // Step 4: EchoWorker — test harness for all workers
    await cmdTest()

    // Step 5: EchoForge — execute sample actions from each worker
    await cmdRun("text-analyzer.word_count")
    await cmdRun("text-analyzer.summarize")
    await cmdRun("json-transform.flatten")
    await cmdRun("json-transform.pick")
    await cmdRun("math-tools.stats")
    await cmdRun("math-tools.evaluate")
    await cmdRun("math-tools.convert")

    header("Golden Path Complete")
    console.log(`  All 3 SDKs demonstrated with ${Object.keys(WORKERS).length} workers.`)
    console.log("  Run 'npm start' to see them work together in a live server.\n")
}

// ── CLI entry point ─────────────────────────────────────────────────────────

const cmd = process.argv[2]
const arg = process.argv[3]
const extra = process.argv.slice(4).join(" ")

switch (cmd) {
    case "validate":  cmdValidate(); break
    case "manifest":  cmdManifest(); break
    case "run":       cmdRun(arg || "word_count", extra || undefined); break
    case "test":      cmdTest(); break
    case "auth":      cmdAuth(); break
    default:          fullDemo()
}
