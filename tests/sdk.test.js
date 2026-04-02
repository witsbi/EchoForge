#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — Tests
// ─────────────────────────────────────────────────────────────────────────────

const assert = require("assert")
const { execSync } = require("child_process")
const path = require("path")

let passed = 0
let failed = 0
const failures = []

function test(label, fn) {
    try {
        fn()
        passed++
        console.log(`  \u2705 ${label}`)
    } catch (err) {
        failed++
        failures.push(label)
        console.log(`  \u274C ${label}`)
        console.log(`     ${err.message}`)
    }
}

async function testAsync(label, fn) {
    try {
        await fn()
        passed++
        console.log(`  \u2705 ${label}`)
    } catch (err) {
        failed++
        failures.push(label)
        console.log(`  \u274C ${label}`)
        console.log(`     ${err.message}`)
    }
}

function section(name) {
    console.log(`\n\u2501\u2501\u2501 ${name} \u2501\u2501\u2501`)
}

// Quiet logger for tests
const quietLogger = {
    info() {},
    warn() {},
    error() {}
}

// ═════════════════════════════════════════════════════════════════════════════
const {
    defineWorker,
    createForge,
    CODES,
    ForgeError
} = require("../index")

// Internal imports (not part of public API — used for SDK-level testing only)
const { validateArgs }        = require("../src/validator")
const { createDefaultLogger } = require("../src/logger")
const { createTraceId }       = require("../src/trace")


// ═════════════════════════════════════════════════════════════════════════════
// 1. defineWorker
// ═════════════════════════════════════════════════════════════════════════════

section("defineWorker")

test("valid worker definition passes", () => {
    const w = defineWorker({
        id: "test",
        actions: {
            ping: { run: async () => ({ pong: true }) }
        }
    })
    assert.strictEqual(w.id, "test")
    assert.strictEqual(w.label, "test") // defaults to id
    assert.ok(w.actions.ping)
})

test("worker with label preserves label", () => {
    const w = defineWorker({
        id: "test",
        label: "My Test Worker",
        actions: { ping: { run: async () => ({}) } }
    })
    assert.strictEqual(w.label, "My Test Worker")
})

test("missing id throws WORKER_DEFINITION_ERROR", () => {
    assert.throws(
        () => defineWorker({ actions: { a: { run: () => {} } } }),
        err => err.code === CODES.WORKER_DEFINITION_ERROR
    )
})

test("null config throws WORKER_DEFINITION_ERROR", () => {
    assert.throws(
        () => defineWorker(null),
        err => err.code === CODES.WORKER_DEFINITION_ERROR
    )
})

test("missing actions throws WORKER_DEFINITION_ERROR", () => {
    assert.throws(
        () => defineWorker({ id: "x" }),
        err => err.code === CODES.WORKER_DEFINITION_ERROR
    )
})

test("empty actions throws WORKER_DEFINITION_ERROR", () => {
    assert.throws(
        () => defineWorker({ id: "x", actions: {} }),
        err => err.code === CODES.WORKER_DEFINITION_ERROR
    )
})

test("action without run throws WORKER_DEFINITION_ERROR", () => {
    assert.throws(
        () => defineWorker({ id: "x", actions: { a: { description: "no run" } } }),
        err => err.code === CODES.WORKER_DEFINITION_ERROR
    )
})

test("action description defaults to empty string", () => {
    const w = defineWorker({
        id: "x",
        actions: { a: { run: async () => {} } }
    })
    assert.strictEqual(w.actions.a.description, "")
})

test("action schema defaults to null", () => {
    const w = defineWorker({
        id: "x",
        actions: { a: { run: async () => {} } }
    })
    assert.strictEqual(w.actions.a.schema, null)
})

test("returned worker is frozen", () => {
    const w = defineWorker({
        id: "x",
        actions: { a: { run: async () => {} } }
    })
    assert.ok(Object.isFrozen(w))
})


// ═════════════════════════════════════════════════════════════════════════════
// 2. Validator
// ═════════════════════════════════════════════════════════════════════════════

section("Validator")

test("null schema passes everything", () => {
    const r = validateArgs({ foo: "bar" }, null)
    assert.strictEqual(r.valid, true)
})

test("valid args pass string check", () => {
    const r = validateArgs({ name: "Alice" }, { name: "string" })
    assert.strictEqual(r.valid, true)
})

test("valid args pass number check", () => {
    const r = validateArgs({ count: 42 }, { count: "number" })
    assert.strictEqual(r.valid, true)
})

test("valid args pass boolean check", () => {
    const r = validateArgs({ flag: true }, { flag: "boolean" })
    assert.strictEqual(r.valid, true)
})

test("valid args pass array check", () => {
    const r = validateArgs({ items: [1, 2] }, { items: "array" })
    assert.strictEqual(r.valid, true)
})

test("valid args pass object check", () => {
    const r = validateArgs({ meta: { a: 1 } }, { meta: "object" })
    assert.strictEqual(r.valid, true)
})

test("missing required field fails", () => {
    const r = validateArgs({}, { name: "string" })
    assert.strictEqual(r.valid, false)
    assert.ok(r.errors[0].includes("Missing required field"))
})

test("wrong type fails", () => {
    const r = validateArgs({ name: 123 }, { name: "string" })
    assert.strictEqual(r.valid, false)
    assert.ok(r.errors[0].includes("must be string"))
})

test("optional field can be absent", () => {
    const r = validateArgs({}, { name: "string?" })
    assert.strictEqual(r.valid, true)
})

test("optional field still type-checked when present", () => {
    const r = validateArgs({ name: 123 }, { name: "string?" })
    assert.strictEqual(r.valid, false)
})

test("array given where object expected fails", () => {
    const r = validateArgs({ meta: [1] }, { meta: "object" })
    assert.strictEqual(r.valid, false)
})

test("object given where array expected fails", () => {
    const r = validateArgs({ items: { a: 1 } }, { items: "array" })
    assert.strictEqual(r.valid, false)
})

test("multiple errors returned at once", () => {
    const r = validateArgs({}, { a: "string", b: "number" })
    assert.strictEqual(r.valid, false)
    assert.strictEqual(r.errors.length, 2)
})


// ═════════════════════════════════════════════════════════════════════════════
// 3. Trace
// ═════════════════════════════════════════════════════════════════════════════

section("Trace")

test("createTraceId returns a string starting with trace_", () => {
    const id = createTraceId()
    assert.ok(typeof id === "string")
    assert.ok(id.startsWith("trace_"))
})

test("two trace ids are unique", () => {
    const a = createTraceId()
    const b = createTraceId()
    assert.notStrictEqual(a, b)
})


// ═════════════════════════════════════════════════════════════════════════════
// 4. Logger
// ═════════════════════════════════════════════════════════════════════════════

section("Logger")

test("createDefaultLogger returns object with info/warn/error", () => {
    const logger = createDefaultLogger()
    assert.strictEqual(typeof logger.info, "function")
    assert.strictEqual(typeof logger.warn, "function")
    assert.strictEqual(typeof logger.error, "function")
})


// ═════════════════════════════════════════════════════════════════════════════
// 5. Errors
// ═════════════════════════════════════════════════════════════════════════════

section("Errors")

test("ForgeError has code and message", () => {
    const e = new ForgeError(CODES.VALIDATION_ERROR, "bad input")
    assert.strictEqual(e.code, "VALIDATION_ERROR")
    assert.strictEqual(e.message, "bad input")
})

test("ForgeError.toJSON() serializes cleanly", () => {
    const e = new ForgeError(CODES.EXECUTION_ERROR, "oops", { stack: "..." })
    const json = e.toJSON()
    assert.strictEqual(json.code, "EXECUTION_ERROR")
    assert.strictEqual(json.message, "oops")
    assert.deepStrictEqual(json.details, { stack: "..." })
})

test("ForgeError without details omits details", () => {
    const e = new ForgeError(CODES.WORKER_NOT_FOUND, "gone")
    const json = e.toJSON()
    assert.strictEqual(json.details, undefined)
})


// ═════════════════════════════════════════════════════════════════════════════
// 6. createForge / Runtime
// ═════════════════════════════════════════════════════════════════════════════

section("createForge / Runtime")

const testWorker = defineWorker({
    id: "echo",
    label: "Echo Worker",
    actions: {
        ping: {
            description: "Returns pong",
            schema: { message: "string" },
            run: async ({ args }) => ({ pong: args.message })
        },
        fail: {
            description: "Always throws",
            run: async () => { throw new Error("intentional failure") }
        },
        slow: {
            description: "Takes some time",
            run: async () => {
                await new Promise(r => setTimeout(r, 10))
                return { done: true }
            }
        }
    }
})

const forge = createForge({ workers: [testWorker], logger: quietLogger })

test("listWorkers returns registered workers", () => {
    const list = forge.listWorkers()
    assert.strictEqual(list.length, 1)
    assert.strictEqual(list[0].id, "echo")
    assert.deepStrictEqual(list[0].actions, ["ping", "fail", "slow"])
})

test("describeWorker returns worker details", () => {
    const desc = forge.describeWorker("echo")
    assert.strictEqual(desc.id, "echo")
    assert.strictEqual(desc.label, "Echo Worker")
    assert.ok(desc.actions.ping)
    assert.strictEqual(desc.actions.ping.description, "Returns pong")
    assert.deepStrictEqual(desc.actions.ping.schema, { message: "string" })
})

test("describeWorker returns null for unknown worker", () => {
    assert.strictEqual(forge.describeWorker("nonexistent"), null)
})

test("duplicate worker id throws", () => {
    const w = defineWorker({ id: "dup", actions: { a: { run: async () => {} } } })
    assert.throws(
        () => createForge({ workers: [w, w] }),
        err => err.code === CODES.WORKER_DEFINITION_ERROR
    )
})


// ═════════════════════════════════════════════════════════════════════════════
// 7. forge.run()
// ═════════════════════════════════════════════════════════════════════════════

section("forge.run()")

async function runTests() {

    await testAsync("successful run returns ok:true with result", async () => {
        const r = await forge.run({ worker: "echo", action: "ping", args: { message: "hello" } })
        assert.strictEqual(r.ok, true)
        assert.strictEqual(r.worker, "echo")
        assert.strictEqual(r.action, "ping")
        assert.deepStrictEqual(r.result, { pong: "hello" })
        assert.ok(r.traceId.startsWith("trace_"))
        assert.ok(typeof r.durationMs === "number")
    })

    await testAsync("missing worker returns ok:false WORKER_NOT_FOUND", async () => {
        const r = await forge.run({ worker: "nope", action: "x" })
        assert.strictEqual(r.ok, false)
        assert.strictEqual(r.error.code, "WORKER_NOT_FOUND")
    })

    await testAsync("no worker specified returns ok:false WORKER_NOT_FOUND", async () => {
        const r = await forge.run({ action: "x" })
        assert.strictEqual(r.ok, false)
        assert.strictEqual(r.error.code, "WORKER_NOT_FOUND")
    })

    await testAsync("missing action returns ok:false ACTION_NOT_FOUND", async () => {
        const r = await forge.run({ worker: "echo", action: "nonexistent" })
        assert.strictEqual(r.ok, false)
        assert.strictEqual(r.error.code, "ACTION_NOT_FOUND")
        assert.ok(r.error.message.includes("Available:"))
    })

    await testAsync("no action specified returns ok:false ACTION_NOT_FOUND", async () => {
        const r = await forge.run({ worker: "echo" })
        assert.strictEqual(r.ok, false)
        assert.strictEqual(r.error.code, "ACTION_NOT_FOUND")
    })

    await testAsync("validation error returns ok:false VALIDATION_ERROR", async () => {
        const r = await forge.run({ worker: "echo", action: "ping", args: {} })
        assert.strictEqual(r.ok, false)
        assert.strictEqual(r.error.code, "VALIDATION_ERROR")
        assert.ok(r.error.message.includes("Missing required field"))
    })

    await testAsync("wrong type returns VALIDATION_ERROR", async () => {
        const r = await forge.run({ worker: "echo", action: "ping", args: { message: 123 } })
        assert.strictEqual(r.ok, false)
        assert.strictEqual(r.error.code, "VALIDATION_ERROR")
    })

    await testAsync("handler exception returns ok:false EXECUTION_ERROR", async () => {
        const r = await forge.run({ worker: "echo", action: "fail" })
        assert.strictEqual(r.ok, false)
        assert.strictEqual(r.error.code, "EXECUTION_ERROR")
        assert.ok(r.error.message.includes("intentional failure"))
    })

    await testAsync("durationMs is tracked", async () => {
        const r = await forge.run({ worker: "echo", action: "slow" })
        assert.strictEqual(r.ok, true)
        assert.ok(r.durationMs >= 5, `expected >= 5ms, got ${r.durationMs}`)
    })

    await testAsync("empty run() call returns failure", async () => {
        const r = await forge.run()
        assert.strictEqual(r.ok, false)
    })

    await testAsync("context is passed to action handler", async () => {
        let receivedContext = null
        const w = defineWorker({
            id: "ctx_test",
            actions: {
                check: {
                    run: async ({ context }) => { receivedContext = context; return {} }
                }
            }
        })
        const f = createForge({ workers: [w], logger: quietLogger })
        await f.run({ worker: "ctx_test", action: "check", context: { userId: "u1" } })
        assert.deepStrictEqual(receivedContext, { userId: "u1" })
    })

    await testAsync("traceId is passed to action handler", async () => {
        let receivedTraceId = null
        const w = defineWorker({
            id: "trace_test",
            actions: {
                check: {
                    run: async ({ traceId }) => { receivedTraceId = traceId; return {} }
                }
            }
        })
        const f = createForge({ workers: [w], logger: quietLogger })
        await f.run({ worker: "trace_test", action: "check" })
        assert.ok(receivedTraceId.startsWith("trace_"))
    })


    // ═════════════════════════════════════════════════════════════════════════
    // 8. Hooks
    // ═════════════════════════════════════════════════════════════════════════

    section("Hooks")

    await testAsync("onStart is called before action", async () => {
        let startCalled = false
        const w = defineWorker({
            id: "hook_test",
            actions: { a: { run: async () => ({ done: true }) } }
        })
        const f = createForge({
            workers: [w],
            logger: quietLogger,
            hooks: {
                onStart: (payload) => {
                    startCalled = true
                    assert.ok(payload.traceId)
                    assert.strictEqual(payload.worker, "hook_test")
                    assert.strictEqual(payload.action, "a")
                }
            }
        })
        await f.run({ worker: "hook_test", action: "a" })
        assert.ok(startCalled, "onStart was not called")
    })

    await testAsync("onComplete is called after success", async () => {
        let completeCalled = false
        const w = defineWorker({
            id: "hook2",
            actions: { a: { run: async () => ({ val: 42 }) } }
        })
        const f = createForge({
            workers: [w],
            logger: quietLogger,
            hooks: {
                onComplete: (payload) => {
                    completeCalled = true
                    assert.strictEqual(payload.ok, true)
                    assert.deepStrictEqual(payload.result, { val: 42 })
                    assert.ok(payload.durationMs >= 0)
                }
            }
        })
        await f.run({ worker: "hook2", action: "a" })
        assert.ok(completeCalled, "onComplete was not called")
    })

    await testAsync("onError is called after failure", async () => {
        let errorCalled = false
        const w = defineWorker({
            id: "hook3",
            actions: { a: { run: async () => { throw new Error("boom") } } }
        })
        const f = createForge({
            workers: [w],
            logger: quietLogger,
            hooks: {
                onError: (payload) => {
                    errorCalled = true
                    assert.strictEqual(payload.ok, false)
                    assert.strictEqual(payload.error.code, "EXECUTION_ERROR")
                }
            }
        })
        await f.run({ worker: "hook3", action: "a" })
        assert.ok(errorCalled, "onError was not called")
    })

    await testAsync("failing hook does not crash execution", async () => {
        const w = defineWorker({
            id: "hook4",
            actions: { a: { run: async () => ({ safe: true }) } }
        })
        const f = createForge({
            workers: [w],
            logger: quietLogger,
            hooks: {
                onStart: () => { throw new Error("hook crash") }
            }
        })
        const r = await f.run({ worker: "hook4", action: "a" })
        assert.strictEqual(r.ok, true)
        assert.deepStrictEqual(r.result, { safe: true })
    })

    await testAsync("onError hook failure does not crash", async () => {
        const w = defineWorker({
            id: "hook5",
            actions: { a: { run: async () => { throw new Error("inner") } } }
        })
        const f = createForge({
            workers: [w],
            logger: quietLogger,
            hooks: {
                onError: () => { throw new Error("hook crash too") }
            }
        })
        const r = await f.run({ worker: "hook5", action: "a" })
        assert.strictEqual(r.ok, false) // still returns the error result
    })


    // ═════════════════════════════════════════════════════════════════════════
    // 9. Example Workers
    // ═════════════════════════════════════════════════════════════════════════

    section("Example Workers")

    const commsWorker    = require("../examples/commsWorker")
    const researchWorker = require("../examples/researchWorker")
    const codeWorker     = require("../examples/codeWorker")

    const exForge = createForge({
        workers: [commsWorker, researchWorker, codeWorker],
        logger: quietLogger
    })

    await testAsync("comms.send_email returns delivered:true", async () => {
        const r = await exForge.run({
            worker: "comms",
            action: "send_email",
            args: { to: "a@b.com", subject: "Hi", body: "Hello" }
        })
        assert.strictEqual(r.ok, true)
        assert.strictEqual(r.result.delivered, true)
        assert.ok(r.result.message_id)
    })

    await testAsync("comms.send_email rejects missing fields", async () => {
        const r = await exForge.run({
            worker: "comms",
            action: "send_email",
            args: { to: "a@b.com" }
        })
        assert.strictEqual(r.ok, false)
        assert.strictEqual(r.error.code, "VALIDATION_ERROR")
    })

    await testAsync("research.summarize_text returns summary", async () => {
        const r = await exForge.run({
            worker: "research",
            action: "summarize_text",
            args: { text: "First sentence. Second sentence. Third sentence." }
        })
        assert.strictEqual(r.ok, true)
        assert.ok(r.result.summary.length > 0)
        assert.strictEqual(r.result.sentence_count, 3)
    })

    await testAsync("code.echo_code returns metadata", async () => {
        const r = await exForge.run({
            worker: "code",
            action: "echo_code",
            args: { code: "function hello() {\n  return 'hi'\n}\n" }
        })
        assert.strictEqual(r.ok, true)
        assert.strictEqual(r.result.line_count, 4)
        assert.strictEqual(r.result.has_functions, true)
        assert.strictEqual(r.result.has_classes, false)
    })


    // ═════════════════════════════════════════════════════════════════════════
    // 10. CLI
    // ═════════════════════════════════════════════════════════════════════════

    section("CLI")

    const cliPath = path.resolve(__dirname, "../bin/forge.js")
    const sdkDir  = path.resolve(__dirname, "..")

    test("forge workers lists all workers", () => {
        const out = execSync(`node ${cliPath} workers`, { cwd: sdkDir, encoding: "utf8" })
        assert.ok(out.includes("comms"))
        assert.ok(out.includes("research"))
        assert.ok(out.includes("code"))
    })

    test("forge describe comms shows schema", () => {
        const out = execSync(`node ${cliPath} describe comms`, { cwd: sdkDir, encoding: "utf8" })
        assert.ok(out.includes("send_email"))
        assert.ok(out.includes("to: string"))
    })

    test("forge run comms.send_email returns ok:true", () => {
        const input = JSON.stringify({ to: "x@y.com", subject: "T", body: "B" })
        const out = execSync(`node ${cliPath} run comms.send_email --input ${JSON.stringify(input)}`, { cwd: sdkDir, encoding: "utf8" })
        // Output contains logger lines then JSON — find the JSON block
        const lines = out.split("\n")
        const jsonStart = lines.findIndex(l => l.trim() === "{")
        assert.ok(jsonStart >= 0, "CLI should output JSON object")
        const jsonText = lines.slice(jsonStart).join("\n")
        const result = JSON.parse(jsonText)
        assert.strictEqual(result.ok, true)
    })

    test("forge run with invalid JSON exits with error", () => {
        try {
            execSync(`node ${cliPath} run comms.send_email --input 'not json'`, { cwd: sdkDir, encoding: "utf8", stdio: "pipe" })
            assert.fail("should have thrown")
        } catch (err) {
            assert.ok(err.stderr.includes("Invalid JSON") || err.status !== 0)
        }
    })

    test("forge run nonexistent.action returns error", () => {
        try {
            execSync(`node ${cliPath} run nope.nope --input '{}'`, { cwd: sdkDir, encoding: "utf8", stdio: "pipe" })
            assert.fail("should have thrown")
        } catch (err) {
            assert.ok(err.status !== 0)
        }
    })

    test("forge --help prints usage", () => {
        const out = execSync(`node ${cliPath} --help`, { cwd: sdkDir, encoding: "utf8" })
        assert.ok(out.includes("Usage"))
        assert.ok(out.includes("forge workers"))
    })


    // ═════════════════════════════════════════════════════════════════════════
    // Done
    // ═════════════════════════════════════════════════════════════════════════

    console.log("\n" + "\u2550".repeat(70))
    console.log(`EchoForge SDK Tests: ${passed} passed, ${failed} failed`)
    console.log("\u2550".repeat(70))

    if (failures.length > 0) {
        console.log("\nFailures:")
        failures.forEach(f => console.log(`  \u274C ${f}`))
    }

    process.exit(failed > 0 ? 1 : 0)
}

runTests()
