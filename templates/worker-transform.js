// ─────────────────────────────────────────────────────────────────────────────
// TEMPLATE: Data Transform Worker
//
// A worker that transforms arrays and objects — filter, map, sort, group.
// Pure functions, no external dependencies.
//
// Run it (from the EchoForge repo root):
//   node templates/worker-transform.js
// ─────────────────────────────────────────────────────────────────────────────

const { defineWorker: defineContract, validateWorker } = require("../deps/EchoWorker")
const { defineWorker: defineForgeWorker, createForge }  = require("../")

// ── Your logic ─────────────────────────────────────────────────────────────

/**
 * Filter an array of objects by a field condition.
 * Supports: eq, neq, gt, lt, gte, lte, contains
 */
function filter(items, field, operator, value) {
    const ops = {
        eq:       (a, b) => a === b,
        neq:      (a, b) => a !== b,
        gt:       (a, b) => a > b,
        lt:       (a, b) => a < b,
        gte:      (a, b) => a >= b,
        lte:      (a, b) => a <= b,
        contains: (a, b) => String(a).toLowerCase().includes(String(b).toLowerCase()),
    }

    const fn = ops[operator]
    if (!fn) throw new Error(`Unknown operator: ${operator}. Use: ${Object.keys(ops).join(", ")}`)

    const result = items.filter(item => fn(item[field], value))
    return { filtered: result, matched: result.length, total: items.length }
}

/**
 * Sort an array of objects by a field.
 */
function sort(items, field, direction = "asc") {
    const sorted = [...items].sort((a, b) => {
        if (a[field] < b[field]) return direction === "asc" ? -1 : 1
        if (a[field] > b[field]) return direction === "asc" ? 1 : -1
        return 0
    })
    return { sorted, count: sorted.length }
}

/**
 * Group an array of objects by a field value.
 */
function group(items, field) {
    const groups = {}
    for (const item of items) {
        const key = String(item[field] ?? "__null__")
        if (!groups[key]) groups[key] = []
        groups[key].push(item)
    }
    return {
        groups,
        group_count: Object.keys(groups).length,
        total: items.length
    }
}

// ── EchoWorker contract ────────────────────────────────────────────────────

const workerContract = defineContract({
    name: "data-transform",
    description: "Filter, sort, and group arrays of objects",
    actions: ["filter", "sort", "group"],
    handlers: {
        filter: async (args) => filter(args.items, args.field, args.operator, args.value),
        sort:   async (args) => sort(args.items, args.field, args.direction),
        group:  async (args) => group(args.items, args.field)
    },
    riskLevel: "low",
    supportedTargets: ["local"],
    metadata: { author: "You", version: "1.0.0" }
})

// ── EchoForge worker ──────────────────────────────────────────────────────

const forgeWorker = defineForgeWorker({
    id: "data-transform",
    label: "Data Transform",
    actions: {
        filter: {
            description: "Filter array by field condition (eq, gt, lt, contains, etc.)",
            schema: { items: "array", field: "string", operator: "string" },
            run: ({ args }) => filter(args.items, args.field, args.operator, args.value)
        },
        sort: {
            description: "Sort array by field (asc or desc)",
            schema: { items: "array", field: "string", direction: "string?" },
            run: ({ args }) => sort(args.items, args.field, args.direction)
        },
        group: {
            description: "Group array items by field value",
            schema: { items: "array", field: "string" },
            run: ({ args }) => group(args.items, args.field)
        }
    }
})

// ── Self-test ──────────────────────────────────────────────────────────────

if (require.main === module) {
    (async () => {
        const v = validateWorker(workerContract)
        console.log(`Contract valid: ${v.valid}`)
        if (!v.valid) { console.error(v.errors); process.exit(1) }

        const forge = createForge({ workers: [forgeWorker] })

        const people = [
            { name: "Alice", age: 30, dept: "eng" },
            { name: "Bob",   age: 25, dept: "eng" },
            { name: "Carol", age: 35, dept: "design" },
            { name: "Dave",  age: 28, dept: "design" },
            { name: "Eve",   age: 32, dept: "eng" },
        ]

        console.log("\n--- Filter: age > 28 ---")
        const r1 = await forge.run({ worker: "data-transform", action: "filter", args: { items: people, field: "age", operator: "gt", value: 28 } })
        console.log(JSON.stringify(r1.result, null, 2))

        console.log("\n--- Sort: by age desc ---")
        const r2 = await forge.run({ worker: "data-transform", action: "sort", args: { items: people, field: "age", direction: "desc" } })
        console.log(JSON.stringify(r2.result, null, 2))

        console.log("\n--- Group: by dept ---")
        const r3 = await forge.run({ worker: "data-transform", action: "group", args: { items: people, field: "dept" } })
        console.log(JSON.stringify(r3.result, null, 2))
    })()
}

module.exports = { workerContract, forgeWorker, filter, sort, group }
