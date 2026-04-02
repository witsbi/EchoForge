// ─────────────────────────────────────────────────────────────────────────────
// WORKER SDK — Tests
// ─────────────────────────────────────────────────────────────────────────────

const assert = require("assert")
const {
    defineWorker,
    validateWorker,
    createWorkerTestHarness,
    generatePluginManifest,
    EVENT_CONTRACTS,
    VALID_TARGETS,
    VALID_RISK_LEVELS
} = require("../index")

let passed = 0
let failed = 0

function test(name, fn) {
    try {
        fn()
        passed++
        console.log(`  ✓ ${name}`)
    } catch (err) {
        failed++
        console.error(`  ✗ ${name}`)
        console.error(`    ${err.message}`)
    }
}

async function testAsync(name, fn) {
    try {
        await fn()
        passed++
        console.log(`  ✓ ${name}`)
    } catch (err) {
        failed++
        console.error(`  ✗ ${name}`)
        console.error(`    ${err.message}`)
    }
}

// ── defineWorker ────────────────────────────────────────────────────────────

console.log("\n── defineWorker ──")

test("creates a worker with required fields", () => {
    const w = defineWorker({
        name: "test-worker",
        actions: ["do_thing"],
        handlers: { do_thing: async () => "done" }
    })
    assert.strictEqual(w.name, "test-worker")
    assert.deepStrictEqual(w.actions, ["do_thing"])
    assert.strictEqual(typeof w.handlers.do_thing, "function")
})

test("applies defaults for optional fields", () => {
    const w = defineWorker({
        name: "defaults-test",
        actions: ["a"],
        handlers: { a: async () => {} }
    })
    assert.strictEqual(w.riskLevel, "low")
    assert.deepStrictEqual(w.supportedTargets, ["local"])
    assert.strictEqual(w.description, "")
    assert.strictEqual(w.metadata.author, "unknown")
    assert.strictEqual(w.metadata.version, "0.0.0")
    assert.strictEqual(w.metadata.license, "MIT")
    assert.strictEqual(w.metadata.sdk_version, "1.0.0")
    assert.strictEqual(w._validated, false)
})

test("preserves custom metadata", () => {
    const w = defineWorker({
        name: "meta-test",
        actions: ["a"],
        handlers: { a: async () => {} },
        metadata: { author: "Nathan", version: "2.0.0", license: "Apache-2.0" }
    })
    assert.strictEqual(w.metadata.author, "Nathan")
    assert.strictEqual(w.metadata.version, "2.0.0")
    assert.strictEqual(w.metadata.license, "Apache-2.0")
})

test("preserves lifecycle hooks", () => {
    const onInit = async () => {}
    const w = defineWorker({
        name: "lifecycle-test",
        actions: ["a"],
        handlers: { a: async () => {} },
        lifecycle: { onInit }
    })
    assert.strictEqual(w.lifecycle.onInit, onInit)
    assert.strictEqual(w.lifecycle.onShutdown, null)
    assert.strictEqual(w.lifecycle.onHealthCheck, null)
})

test("throws on missing required fields", () => {
    assert.throws(() => defineWorker({}), /name, actions, handlers/)
    assert.throws(() => defineWorker({ name: "x" }), /name, actions, handlers/)
})

// ── validateWorker ──────────────────────────────────────────────────────────

console.log("\n── validateWorker ──")

test("validates a correct worker", () => {
    const w = defineWorker({
        name: "valid-worker",
        description: "A valid worker",
        actions: ["send_email"],
        handlers: { send_email: async () => {} }
    })
    const result = validateWorker(w)
    assert.strictEqual(result.valid, true)
    assert.strictEqual(result.errors.length, 0)
    assert.strictEqual(w._validated, true)
})

test("rejects missing name", () => {
    const w = { actions: ["a"], handlers: { a: () => {} } }
    const result = validateWorker(w)
    assert.strictEqual(result.valid, false)
    assert.ok(result.errors.some(e => e.includes("name")))
})

test("rejects invalid name format", () => {
    const w = defineWorker({ name: "BadName!", actions: ["a"], handlers: { a: async () => {} } })
    const result = validateWorker(w)
    assert.strictEqual(result.valid, false)
    assert.ok(result.errors.some(e => e.includes("lowercase")))
})

test("rejects empty actions", () => {
    const w = { name: "test", actions: [], handlers: {} }
    const result = validateWorker(w)
    assert.strictEqual(result.valid, false)
    assert.ok(result.errors.some(e => e.includes("non-empty")))
})

test("rejects missing handler for declared action", () => {
    const w = defineWorker({ name: "test", actions: ["a", "b"], handlers: { a: async () => {} } })
    const result = validateWorker(w)
    assert.strictEqual(result.valid, false)
    assert.ok(result.errors.some(e => e.includes("missing handler") && e.includes("b")))
})

test("warns on handler with no matching action", () => {
    const w = defineWorker({
        name: "test",
        actions: ["a"],
        handlers: { a: async () => {}, orphan: async () => {} }
    })
    const result = validateWorker(w)
    assert.strictEqual(result.valid, true)
    assert.ok(result.warnings.some(w => w.includes("orphan")))
})

test("rejects invalid risk level", () => {
    const w = defineWorker({
        name: "test",
        actions: ["a"],
        handlers: { a: async () => {} },
        riskLevel: "extreme"
    })
    const result = validateWorker(w)
    assert.strictEqual(result.valid, false)
    assert.ok(result.errors.some(e => e.includes("riskLevel")))
})

test("rejects invalid target", () => {
    const w = defineWorker({
        name: "test",
        actions: ["a"],
        handlers: { a: async () => {} },
        supportedTargets: ["cloud"]
    })
    const result = validateWorker(w)
    assert.strictEqual(result.valid, false)
    assert.ok(result.errors.some(e => e.includes("cloud")))
})

test("warns on missing description", () => {
    const w = defineWorker({
        name: "test",
        actions: ["a"],
        handlers: { a: async () => {} }
    })
    const result = validateWorker(w)
    assert.ok(result.warnings.some(w => w.includes("description")))
})

test("rejects non-function handler", () => {
    const w = { name: "test", actions: ["a"], handlers: { a: "not a function" } }
    const result = validateWorker(w)
    assert.strictEqual(result.valid, false)
    assert.ok(result.errors.some(e => e.includes("must be a function")))
})

// ── createWorkerTestHarness ─────────────────────────────────────────────────

console.log("\n── createWorkerTestHarness ──")

;(async () => {

    await testAsync("runs an action successfully", async () => {
        const w = defineWorker({
            name: "harness-test",
            actions: ["greet"],
            handlers: { greet: async (args) => ({ msg: `Hello ${args.name}` }) }
        })
        const h = createWorkerTestHarness(w)
        const r = await h.runAction("greet", { name: "World" })
        assert.strictEqual(r.ok, true)
        assert.deepStrictEqual(r.result, { msg: "Hello World" })
        assert.strictEqual(r.error, null)
        assert.ok(r.latencyMs >= 0)
    })

    await testAsync("captures failed actions", async () => {
        const w = defineWorker({
            name: "fail-test",
            actions: ["boom"],
            handlers: { boom: async () => { throw new Error("kaboom") } }
        })
        const h = createWorkerTestHarness(w)
        const r = await h.runAction("boom")
        assert.strictEqual(r.ok, false)
        assert.strictEqual(r.error, "kaboom")
        assert.strictEqual(r.result, null)
    })

    await testAsync("handles missing action gracefully", async () => {
        const w = defineWorker({
            name: "miss-test",
            actions: ["a"],
            handlers: { a: async () => {} }
        })
        const h = createWorkerTestHarness(w)
        const r = await h.runAction("nonexistent")
        assert.strictEqual(r.ok, false)
        assert.ok(r.error.includes("no handler"))
    })

    await testAsync("tracks results and events", async () => {
        const w = defineWorker({
            name: "tracking-test",
            actions: ["ok", "fail"],
            handlers: {
                ok: async () => "success",
                fail: async () => { throw new Error("oops") }
            }
        })
        const h = createWorkerTestHarness(w)
        await h.runAction("ok")
        await h.runAction("fail")

        assert.strictEqual(h.getResults().length, 2)
        assert.strictEqual(h.getEvents().length, 2)

        const summary = h.getSummary()
        assert.strictEqual(summary.total_runs, 2)
        assert.strictEqual(summary.passed, 1)
        assert.strictEqual(summary.failed, 1)
        assert.ok(summary.avg_latency_ms >= 0)
    })

    await testAsync("reset clears history", async () => {
        const w = defineWorker({
            name: "reset-test",
            actions: ["a"],
            handlers: { a: async () => "x" }
        })
        const h = createWorkerTestHarness(w)
        await h.runAction("a")
        assert.strictEqual(h.getResults().length, 1)
        h.reset()
        assert.strictEqual(h.getResults().length, 0)
        assert.strictEqual(h.getEvents().length, 0)
    })

    await testAsync("runs lifecycle hooks", async () => {
        let initCalled = false
        let shutdownCalled = false
        const w = defineWorker({
            name: "lifecycle-harness",
            actions: ["a"],
            handlers: { a: async () => {} },
            lifecycle: {
                onInit: async () => { initCalled = true },
                onShutdown: async () => { shutdownCalled = true },
                onHealthCheck: async () => ({ healthy: true, uptime: 123 })
            }
        })
        const h = createWorkerTestHarness(w)
        await h.init()
        assert.strictEqual(initCalled, true)
        await h.shutdown()
        assert.strictEqual(shutdownCalled, true)
        const health = await h.healthCheck()
        assert.strictEqual(health.healthy, true)
    })

    await testAsync("healthCheck defaults to healthy when no hook", async () => {
        const w = defineWorker({
            name: "no-health",
            actions: ["a"],
            handlers: { a: async () => {} }
        })
        const h = createWorkerTestHarness(w)
        const health = await h.healthCheck()
        assert.strictEqual(health.healthy, true)
    })

    await testAsync("context overrides are passed to handler", async () => {
        let capturedCtx = null
        const w = defineWorker({
            name: "ctx-test",
            actions: ["check"],
            handlers: { check: async (args, ctx) => { capturedCtx = ctx; return "ok" } }
        })
        const h = createWorkerTestHarness(w)
        await h.runAction("check", {}, { mission_id: "m_123", custom: "data" })
        assert.strictEqual(capturedCtx.mission_id, "m_123")
        assert.strictEqual(capturedCtx.custom, "data")
        assert.ok(capturedCtx.job.job_id.startsWith("test_"))
    })

    // ── generatePluginManifest ──────────────────────────────────────────────

    console.log("\n── generatePluginManifest ──")

    test("generates a plugin manifest", () => {
        const w = defineWorker({
            name: "my-plugin",
            description: "A plugin worker",
            actions: ["send", "receive"],
            handlers: { send: async () => {}, receive: async () => {} },
            metadata: { author: "Nathan", version: "1.2.3" }
        })
        const manifest = generatePluginManifest(w)
        assert.strictEqual(manifest.name, "my-plugin")
        assert.strictEqual(manifest.version, "1.2.3")
        assert.strictEqual(manifest.author, "Nathan")
        assert.deepStrictEqual(manifest.actions, ["send", "receive"])
        assert.ok("cost_weights" in manifest)
        assert.ok("requires_approval" in manifest)
    })

    // ── Constants ────────────────────────────────────────────────────────────

    console.log("\n── Constants ──")

    test("exports EVENT_CONTRACTS with expected events", () => {
        assert.ok("worker_job_queued" in EVENT_CONTRACTS)
        assert.ok("worker_job_started" in EVENT_CONTRACTS)
        assert.ok("worker_job_completed" in EVENT_CONTRACTS)
        assert.ok("worker_job_failed" in EVENT_CONTRACTS)
        assert.ok(EVENT_CONTRACTS.worker_job_queued.includes("job_id"))
    })

    test("exports VALID_TARGETS", () => {
        assert.deepStrictEqual(VALID_TARGETS, ["local", "sandbox", "remote"])
    })

    test("exports VALID_RISK_LEVELS", () => {
        assert.deepStrictEqual(VALID_RISK_LEVELS, ["low", "medium", "high"])
    })

    // ── Summary ─────────────────────────────────────────────────────────────

    console.log(`\n── Results: ${passed} passed, ${failed} failed ──\n`)
    if (failed > 0) process.exit(1)

})()
