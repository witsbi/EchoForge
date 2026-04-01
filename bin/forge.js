#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — CLI
//
// Usage:
//   forge workers                          List registered workers and actions
//   forge describe <worker>                Show worker details
//   forge run <worker>.<action> --input '{"key":"val"}'   Execute an action
//
// Config resolution order:
//   1. ./echoforge.config.js  (project-local)
//   2. Built-in examples      (fallback)
// ─────────────────────────────────────────────────────────────────────────────

const path = require("path")
const fs   = require("fs")

// ── Load forge instance ──────────────────────────────────────────────────────

function loadForge() {
    // Try project-local config first
    const localConfig = path.resolve(process.cwd(), "echoforge.config.js")
    if (fs.existsSync(localConfig)) {
        return require(localConfig)
    }

    // Fall back to built-in config
    return require("../echoforge.config")
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function printUsage() {
    console.log(`
EchoForge SDK CLI

Usage:
  forge workers                                    List all registered workers
  forge describe <worker>                          Show worker details and schema
  forge run <worker>.<action> --input '<json>'     Execute a worker action

Examples:
  forge workers
  forge describe comms
  forge run comms.send_email --input '{"to":"a@b.com","subject":"Hi","body":"Hello"}'
  forge run research.summarize_text --input '{"text":"Some long text here."}'
`.trim())
}

function parseInput(argv) {
    const idx = argv.indexOf("--input")
    if (idx === -1 || idx + 1 >= argv.length) return null
    const raw = argv[idx + 1]
    try {
        return JSON.parse(raw)
    } catch (err) {
        console.error(`Error: Invalid JSON for --input: ${err.message}`)
        process.exit(1)
    }
}

// ── Commands ─────────────────────────────────────────────────────────────────

async function cmdWorkers(forge) {
    const workers = forge.listWorkers()
    if (workers.length === 0) {
        console.log("No workers registered.")
        return
    }
    console.log("\nRegistered Workers:\n")
    for (const w of workers) {
        console.log(`  ${w.id} (${w.label})`)
        for (const a of w.actions) {
            console.log(`    - ${a}`)
        }
    }
    console.log()
}

function cmdDescribe(forge, workerId) {
    const desc = forge.describeWorker(workerId)
    if (!desc) {
        console.error(`Error: Worker "${workerId}" not found.`)
        process.exit(1)
    }
    console.log(`\nWorker: ${desc.id} (${desc.label})\n`)
    for (const [name, action] of Object.entries(desc.actions)) {
        console.log(`  Action: ${name}`)
        if (action.description) console.log(`    Description: ${action.description}`)
        if (action.schema) {
            console.log(`    Schema:`)
            for (const [field, type] of Object.entries(action.schema)) {
                console.log(`      ${field}: ${type}`)
            }
        }
        console.log()
    }
}

async function cmdRun(forge, target, argv) {
    const parts = target.split(".")
    if (parts.length !== 2) {
        console.error(`Error: Target must be <worker>.<action>, got "${target}"`)
        process.exit(1)
    }

    const [worker, action] = parts
    const input = parseInput(argv) || {}

    const result = await forge.run({ worker, action, args: input })

    if (result.ok) {
        console.log(JSON.stringify(result, null, 2))
    } else {
        console.error(JSON.stringify(result, null, 2))
        process.exit(1)
    }
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
    const argv = process.argv.slice(2)
    const command = argv[0]

    if (!command || command === "--help" || command === "-h") {
        printUsage()
        process.exit(0)
    }

    const forge = loadForge()

    switch (command) {
        case "workers":
            await cmdWorkers(forge)
            break
        case "describe":
            if (!argv[1]) {
                console.error("Error: Missing worker id. Usage: forge describe <worker>")
                process.exit(1)
            }
            cmdDescribe(forge, argv[1])
            break
        case "run":
            if (!argv[1]) {
                console.error("Error: Missing target. Usage: forge run <worker>.<action> --input '<json>'")
                process.exit(1)
            }
            await cmdRun(forge, argv[1], argv)
            break
        default:
            console.error(`Unknown command: "${command}"`)
            printUsage()
            process.exit(1)
    }
}

main().catch(err => {
    console.error("Fatal:", err.message)
    process.exit(1)
})
