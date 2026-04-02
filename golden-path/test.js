#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// GOLDEN PATH — Integration Test
//
// Proves the complete path works: all 3 SDKs loaded, validated, and executing
// together without a running server. No external dependencies needed.
//
// Run: npm test  (or: node test.js)
// ─────────────────────────────────────────────────────────────────────────────

const assert = require("assert")

// ── SDK imports ─────────────────────────────────────────────────────────────
const auth = require("echoauth-sdk")
const { defineWorker: defineContract, validateWorker, generatePluginManifest, createWorkerTestHarness } = require("echoworker-sdk")
const { defineWorker: defineForgeWorker, createForge, createTraceId, CODES, ForgeError } = require("echoforge-sdk")

// ── Worker imports ──────────────────────────────────────────────────────────
const { workerContract, forgeWorker, wordCount, summarize, extractKeywords } = require("./workers/text-analyzer")
const { workerContract: jsonContract, forgeWorker: jsonForge, flatten, pick, deepMerge } = require("./workers/json-transform")
const { workerContract: mathContract, forgeWorker: mathForge, stats, evaluate, convert, CONVERSIONS } = require("./workers/math-tools")

const SAMPLE = "Hello world. This is a test. The quick brown fox jumps over the lazy dog."

let passed = 0
let failed = 0

function test(name, fn) {
    try {
        fn()
        passed++
        console.log(`  PASS  ${name}`)
    } catch (err) {
        failed++
        console.error(`  FAIL  ${name}`)
        console.error(`        ${err.message}`)
    }
}

async function testAsync(name, fn) {
    try {
        await fn()
        passed++
        console.log(`  PASS  ${name}`)
    } catch (err) {
        failed++
        console.error(`  FAIL  ${name}`)
        console.error(`        ${err.message}`)
    }
}

// ─────────────────────────────────────────────────────────────────────────────

async function main() {

// ── 1. EchoAuth — SDK loads and exports expected surface ────────────────────

console.log("\n  1. EchoAuth SDK")

test("exports configure function", () => {
    assert.strictEqual(typeof auth.configure, "function")
})

test("exports routes (Express router)", () => {
    assert.ok(auth.routes)
    assert.strictEqual(typeof auth.routes, "function")
})

test("exports loginHandler", () => {
    assert.strictEqual(typeof auth.loginHandler, "function")
})

test("exports getSession", () => {
    assert.strictEqual(typeof auth.getSession, "function")
})

test("exports requireSession middleware", () => {
    assert.strictEqual(typeof auth.requireSession, "function")
})

test("exports resolveUser", () => {
    assert.strictEqual(typeof auth.resolveUser, "function")
})

test("exports renderLoginPage", () => {
    assert.strictEqual(typeof auth.renderLoginPage, "function")
    const html = auth.renderLoginPage({ error: null })
    assert.ok(html.includes("EchoAuth"))
    assert.ok(html.includes("Continue with Google"))
    assert.ok(html.includes("Continue with Microsoft"))
})

test("exports user store utilities under userStore namespace", () => {
    assert.strictEqual(typeof auth.userStore, "object")
    assert.strictEqual(typeof auth.userStore.resetUserStore, "function")
    assert.strictEqual(typeof auth.userStore.getUser, "function")
    assert.strictEqual(typeof auth.userStore.findUserByEmail, "function")
    assert.strictEqual(typeof auth.userStore.getUserProviders, "function")
})

test("configure accepts options without throwing", () => {
    auth.configure({})
})

// ── 2. EchoWorker — Contract validation + manifest generation ───────────────

console.log("\n  2. EchoWorker SDK")

test("defineWorker creates a worker contract", () => {
    assert.strictEqual(workerContract.name, "text-analyzer")
    assert.deepStrictEqual(workerContract.actions, ["word_count", "summarize", "keyword_extract"])
    assert.strictEqual(workerContract.riskLevel, "low")
})

test("validateWorker passes for valid contract", () => {
    const result = validateWorker(workerContract)
    assert.strictEqual(result.valid, true)
    assert.strictEqual(result.errors.length, 0)
})

test("validateWorker catches missing handler", () => {
    const bad = defineContract({ name: "broken", actions: ["do_thing"], handlers: {} })
    const result = validateWorker(bad)
    assert.strictEqual(result.valid, false)
    assert.ok(result.errors.some(e => e.includes("missing handler")))
})

test("generatePluginManifest produces valid manifest", () => {
    const manifest = generatePluginManifest(workerContract)
    assert.strictEqual(manifest.name, "text-analyzer")
    assert.strictEqual(manifest.version, "1.0.0")
    assert.deepStrictEqual(manifest.actions, ["word_count", "summarize", "keyword_extract"])
    assert.strictEqual(manifest.author, "EchoForge Team")
})

// ── 3. EchoWorker — Test harness ────────────────────────────────────────────

console.log("\n  3. EchoWorker Test Harness")

await testAsync("test harness runs word_count", async () => {
    const harness = createWorkerTestHarness(workerContract)
    const result = await harness.runAction("word_count", { text: SAMPLE })
    assert.strictEqual(result.ok, true)
    assert.strictEqual(typeof result.result.words, "number")
    assert.ok(result.result.words > 0)
    assert.ok(result.latencyMs >= 0)
})

await testAsync("test harness runs summarize", async () => {
    const harness = createWorkerTestHarness(workerContract)
    const result = await harness.runAction("summarize", { text: SAMPLE, max_sentences: 1 })
    assert.strictEqual(result.ok, true)
    assert.strictEqual(result.result.sentence_count, 1)
})

await testAsync("test harness reports missing action", async () => {
    const harness = createWorkerTestHarness(workerContract)
    const result = await harness.runAction("nonexistent", {})
    assert.strictEqual(result.ok, false)
    assert.ok(result.error.includes("no handler"))
})

await testAsync("test harness tracks summary", async () => {
    const harness = createWorkerTestHarness(workerContract)
    await harness.runAction("word_count", { text: SAMPLE })
    await harness.runAction("summarize", { text: SAMPLE })
    const summary = harness.getSummary()
    assert.strictEqual(summary.total_runs, 2)
    assert.strictEqual(summary.passed, 2)
    assert.strictEqual(summary.failed, 0)
})

await testAsync("test harness lifecycle hooks work", async () => {
    const harness = createWorkerTestHarness(workerContract)
    await harness.init()
    const health = await harness.healthCheck()
    assert.strictEqual(health.healthy, true)
    await harness.shutdown()
    const events = harness.getEvents()
    assert.ok(events.some(e => e.type === "init"))
    assert.ok(events.some(e => e.type === "shutdown"))
})

// ── 4. JSON Transform Worker ────────────────────────────────────────────────

console.log("\n  4. JSON Transform Worker")

test("json-transform contract validates", () => {
    const result = validateWorker(jsonContract)
    assert.strictEqual(result.valid, true)
})

test("flatten nested object", () => {
    const result = flatten({ a: { b: { c: 1 } }, d: 2 })
    assert.deepStrictEqual(result, { "a.b.c": 1, "d": 2 })
})

test("flatten handles arrays as leaf values", () => {
    const result = flatten({ tags: ["a", "b"], meta: { v: 1 } })
    assert.deepStrictEqual(result, { "tags": ["a", "b"], "meta.v": 1 })
})

test("pick extracts requested keys", () => {
    const result = pick({ name: "Alice", age: 30, city: "NYC" }, ["name", "city"])
    assert.strictEqual(result.found, 2)
    assert.strictEqual(result.requested, 2)
    assert.deepStrictEqual(result.picked, { name: "Alice", city: "NYC" })
})

test("pick reports missing keys", () => {
    const result = pick({ a: 1 }, ["a", "b", "c"])
    assert.strictEqual(result.found, 1)
    assert.strictEqual(result.requested, 3)
})

test("deepMerge merges nested objects", () => {
    const result = deepMerge({ a: 1, b: { x: 10 } }, { b: { y: 20 }, c: 3 })
    assert.deepStrictEqual(result, { a: 1, b: { x: 10, y: 20 }, c: 3 })
})

test("deepMerge patch overrides primitives", () => {
    const result = deepMerge({ a: 1, b: 2 }, { b: 99 })
    assert.deepStrictEqual(result, { a: 1, b: 99 })
})

await testAsync("json-transform forge worker runs flatten", async () => {
    const forge = createForge({ workers: [jsonForge] })
    const result = await forge.run({ worker: "json-transform", action: "flatten", args: { obj: { x: { y: 1 } } } })
    assert.strictEqual(result.ok, true)
    assert.deepStrictEqual(result.result.flat, { "x.y": 1 })
})

await testAsync("json-transform forge worker runs pick", async () => {
    const forge = createForge({ workers: [jsonForge] })
    const result = await forge.run({ worker: "json-transform", action: "pick", args: { obj: { a: 1, b: 2 }, keys: ["a"] } })
    assert.strictEqual(result.ok, true)
    assert.strictEqual(result.result.found, 1)
})

await testAsync("json-transform forge worker runs merge", async () => {
    const forge = createForge({ workers: [jsonForge] })
    const result = await forge.run({ worker: "json-transform", action: "merge", args: { base: { a: 1 }, patch: { b: 2 } } })
    assert.strictEqual(result.ok, true)
    assert.deepStrictEqual(result.result.merged, { a: 1, b: 2 })
})

// ── 5. Math Tools Worker ───────────────────────────────────────────────────

console.log("\n  5. Math Tools Worker")

test("math-tools contract validates", () => {
    const result = validateWorker(mathContract)
    assert.strictEqual(result.valid, true)
})

test("stats computes correctly", () => {
    const result = stats([10, 20, 30, 40, 50])
    assert.strictEqual(result.count, 5)
    assert.strictEqual(result.mean, 30)
    assert.strictEqual(result.median, 30)
    assert.strictEqual(result.min, 10)
    assert.strictEqual(result.max, 50)
    assert.ok(result.stdev > 0)
})

test("stats handles single value", () => {
    const result = stats([42])
    assert.strictEqual(result.count, 1)
    assert.strictEqual(result.mean, 42)
    assert.strictEqual(result.stdev, 0)
})

test("stats throws on empty array", () => {
    assert.throws(() => stats([]), /cannot be empty/)
})

test("evaluate basic expression", () => {
    const result = evaluate("2 + 3 * 4")
    assert.strictEqual(result.result, 14)
})

test("evaluate exponentiation with ^", () => {
    const result = evaluate("2 ^ 10")
    assert.strictEqual(result.result, 1024)
})

test("evaluate rejects invalid characters", () => {
    assert.throws(() => evaluate("require('fs')"), /invalid characters/)
})

test("convert celsius to fahrenheit", () => {
    const result = convert(100, "c_to_f")
    assert.strictEqual(result.result, 212)
    assert.strictEqual(result.unit, "F")
})

test("convert fahrenheit to celsius", () => {
    const result = convert(32, "f_to_c")
    assert.strictEqual(result.result, 0)
})

test("convert km to miles", () => {
    const result = convert(1, "km_to_mi")
    assert.strictEqual(result.result, 0.621371)
})

test("convert throws on unknown conversion", () => {
    assert.throws(() => convert(1, "gallons_to_liters"), /Unknown conversion/)
})

await testAsync("math-tools forge worker runs stats", async () => {
    const forge = createForge({ workers: [mathForge] })
    const result = await forge.run({ worker: "math-tools", action: "stats", args: { numbers: [1, 2, 3] } })
    assert.strictEqual(result.ok, true)
    assert.strictEqual(result.result.mean, 2)
})

await testAsync("math-tools forge worker runs evaluate", async () => {
    const forge = createForge({ workers: [mathForge] })
    const result = await forge.run({ worker: "math-tools", action: "evaluate", args: { expression: "10 / 2" } })
    assert.strictEqual(result.ok, true)
    assert.strictEqual(result.result.result, 5)
})

await testAsync("math-tools forge worker runs convert", async () => {
    const forge = createForge({ workers: [mathForge] })
    const result = await forge.run({ worker: "math-tools", action: "convert", args: { value: 0, conversion: "c_to_f" } })
    assert.strictEqual(result.ok, true)
    assert.strictEqual(result.result.result, 32)
})

// ── 6. EchoForge — Runtime execution ────────────────────────────────────────

console.log("\n  6. EchoForge SDK")

test("defineWorker creates a forge worker", () => {
    assert.strictEqual(forgeWorker.id, "text-analyzer")
    assert.strictEqual(forgeWorker.label, "Text Analyzer")
    assert.ok(forgeWorker.actions.word_count)
    assert.ok(forgeWorker.actions.summarize)
    assert.ok(forgeWorker.actions.keyword_extract)
})

test("createForge registers worker", () => {
    const forge = createForge({ workers: [forgeWorker] })
    const workers = forge.listWorkers()
    assert.strictEqual(workers.length, 1)
    assert.strictEqual(workers[0].id, "text-analyzer")
})

test("describeWorker returns action details", () => {
    const forge = createForge({ workers: [forgeWorker] })
    const desc = forge.describeWorker("text-analyzer")
    assert.ok(desc)
    assert.ok(desc.actions.word_count)
    assert.ok(desc.actions.summarize)
    assert.ok(desc.actions.keyword_extract)
})

await testAsync("forge.run executes word_count with tracing", async () => {
    const forge = createForge({ workers: [forgeWorker] })
    const result = await forge.run({ worker: "text-analyzer", action: "word_count", args: { text: SAMPLE } })
    assert.strictEqual(result.ok, true)
    assert.ok(result.traceId)
    assert.strictEqual(result.worker, "text-analyzer")
    assert.strictEqual(result.action, "word_count")
    assert.strictEqual(typeof result.result.words, "number")
    assert.ok(result.result.words > 0)
    assert.ok(result.durationMs >= 0)
})

await testAsync("forge.run executes summarize", async () => {
    const forge = createForge({ workers: [forgeWorker] })
    const result = await forge.run({
        worker: "text-analyzer", action: "summarize",
        args: { text: SAMPLE, max_sentences: 2 }
    })
    assert.strictEqual(result.ok, true)
    assert.strictEqual(result.result.sentence_count, 2)
})

await testAsync("forge.run executes keyword_extract", async () => {
    const forge = createForge({ workers: [forgeWorker] })
    const result = await forge.run({
        worker: "text-analyzer", action: "keyword_extract",
        args: { text: SAMPLE, top_n: 3 }
    })
    assert.strictEqual(result.ok, true)
    assert.ok(result.result.keywords.length <= 3)
})

await testAsync("forge.run validates required args", async () => {
    const forge = createForge({ workers: [forgeWorker] })
    const result = await forge.run({ worker: "text-analyzer", action: "word_count", args: {} })
    assert.strictEqual(result.ok, false)
})

await testAsync("forge.run returns error for unknown worker", async () => {
    const forge = createForge({ workers: [forgeWorker] })
    const result = await forge.run({ worker: "nonexistent", action: "foo" })
    assert.strictEqual(result.ok, false)
    assert.ok(result.error)
})

await testAsync("forge.run fires lifecycle hooks", async () => {
    const hookLog = []
    const forge = createForge({
        workers: [forgeWorker],
        hooks: {
            onStart:    (info) => hookLog.push(`start:${info.action}`),
            onComplete: (info) => hookLog.push(`complete:${info.action}`),
        }
    })
    await forge.run({ worker: "text-analyzer", action: "word_count", args: { text: SAMPLE } })
    assert.ok(hookLog.includes("start:word_count"))
    assert.ok(hookLog.includes("complete:word_count"))
})

// ── 7. Full integration — All 3 SDKs + all workers ─────────────────────────

console.log("\n  7. Full Integration (EchoAuth + EchoWorker + EchoForge)")

await testAsync("complete golden path: validate -> forge -> execute -> trace (all workers)", async () => {
    // Step 1: EchoAuth — configure (no DB, in-memory)
    auth.configure({
        onPostLogin: (user, info) => { /* would run after OAuth */ }
    })

    // Step 2: EchoWorker — validate all contracts
    const allContracts = [workerContract, jsonContract, mathContract]
    for (const c of allContracts) {
        const v = validateWorker(c)
        assert.strictEqual(v.valid, true, `${c.name} contract must validate`)
    }

    // Step 3: EchoWorker — generate manifests
    for (const c of allContracts) {
        const manifest = generatePluginManifest(c)
        assert.strictEqual(manifest.name, c.name)
        assert.strictEqual(manifest.actions.length, c.actions.length)
    }

    // Step 4: EchoForge — create runtime with ALL workers
    const hookEvents = []
    const forge = createForge({
        workers: [forgeWorker, jsonForge, mathForge],
        hooks: {
            onStart:    (info) => hookEvents.push({ type: "start", ...info }),
            onComplete: (info) => hookEvents.push({ type: "complete", ...info }),
        }
    })

    // Step 5: Execute across all 3 workers
    const r1 = await forge.run({ worker: "text-analyzer", action: "word_count", args: { text: SAMPLE } })
    const r2 = await forge.run({ worker: "json-transform", action: "flatten", args: { obj: { a: { b: 1 } } } })
    const r3 = await forge.run({ worker: "math-tools", action: "stats", args: { numbers: [1, 2, 3, 4, 5] } })

    assert.strictEqual(r1.ok, true, "text-analyzer should succeed")
    assert.strictEqual(r2.ok, true, "json-transform should succeed")
    assert.strictEqual(r3.ok, true, "math-tools should succeed")

    // Verify trace IDs are unique across workers
    const traceIds = new Set([r1.traceId, r2.traceId, r3.traceId])
    assert.strictEqual(traceIds.size, 3, "Each run should have a unique trace ID")

    // Verify lifecycle hooks fired for all 3
    assert.strictEqual(hookEvents.filter(e => e.type === "start").length, 3)
    assert.strictEqual(hookEvents.filter(e => e.type === "complete").length, 3)

    // Verify results are meaningful
    assert.ok(r1.result.words > 0, "Should count words")
    assert.deepStrictEqual(r2.result.flat, { "a.b": 1 }, "Should flatten JSON")
    assert.strictEqual(r3.result.mean, 3, "Should compute stats")

    // Step 6: EchoWorker harness confirms same behavior as Forge runtime
    const harness = createWorkerTestHarness(workerContract)
    const h1 = await harness.runAction("word_count", { text: SAMPLE })
    assert.strictEqual(h1.result.words, r1.result.words, "Harness and Forge produce identical results")
})

// ── Summary ─────────────────────────────────────────────────────────────────

console.log(`\n${"─".repeat(60)}`)
console.log(`  Results: ${passed} passed, ${failed} failed, ${passed + failed} total`)
console.log(`${"─".repeat(60)}\n`)

process.exit(failed > 0 ? 1 : 0)

} // end main

main().catch(err => {
    console.error("Test runner error:", err)
    process.exit(1)
})
