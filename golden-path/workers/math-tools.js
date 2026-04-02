// ─────────────────────────────────────────────────────────────────────────────
// MATH TOOLS WORKER
//
// Demonstrates a stateless computation worker with both EchoWorker + EchoForge.
//
// Actions:
//   stats       — compute mean, median, min, max, stdev for a number array
//   evaluate    — safely evaluate a math expression string
//   convert     — unit conversion (temperature, distance, weight)
// ─────────────────────────────────────────────────────────────────────────────

const { defineWorker: defineContract } = require("echoworker-sdk")
const { defineWorker: defineForgeWorker } = require("echoforge-sdk")

// ── Shared handlers ────────────────────────────────────────────────────────

function stats(numbers) {
    if (!numbers || numbers.length === 0) throw new Error("numbers array cannot be empty")
    const sorted = [...numbers].sort((a, b) => a - b)
    const n = sorted.length
    const sum = sorted.reduce((s, v) => s + v, 0)
    const mean = sum / n
    const median = n % 2 === 0 ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2 : sorted[Math.floor(n / 2)]
    const variance = sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / n
    const stdev = Math.sqrt(variance)
    return {
        count: n, sum: Math.round(sum * 1e6) / 1e6,
        mean: Math.round(mean * 1e6) / 1e6,
        median, min: sorted[0], max: sorted[n - 1],
        stdev: Math.round(stdev * 1e6) / 1e6
    }
}

function evaluate(expression) {
    // Safe subset: only digits, operators, parens, decimal points, spaces
    if (!/^[\d\s+\-*/().%^]+$/.test(expression)) {
        throw new Error("Expression contains invalid characters")
    }
    // Replace ^ with ** for exponentiation
    const sanitized = expression.replace(/\^/g, "**")
    const result = Function(`"use strict"; return (${sanitized})`)()
    if (typeof result !== "number" || !isFinite(result)) {
        throw new Error("Expression did not evaluate to a finite number")
    }
    return { expression, result: Math.round(result * 1e10) / 1e10 }
}

const CONVERSIONS = {
    // temperature
    "c_to_f":  (v) => ({ result: v * 9 / 5 + 32,    unit: "F" }),
    "f_to_c":  (v) => ({ result: (v - 32) * 5 / 9,  unit: "C" }),
    // distance
    "km_to_mi": (v) => ({ result: v * 0.621371,      unit: "mi" }),
    "mi_to_km": (v) => ({ result: v * 1.60934,       unit: "km" }),
    "m_to_ft":  (v) => ({ result: v * 3.28084,        unit: "ft" }),
    "ft_to_m":  (v) => ({ result: v * 0.3048,         unit: "m" }),
    // weight
    "kg_to_lb": (v) => ({ result: v * 2.20462,       unit: "lb" }),
    "lb_to_kg": (v) => ({ result: v * 0.453592,      unit: "kg" }),
}

function convert(value, conversion) {
    const fn = CONVERSIONS[conversion]
    if (!fn) throw new Error(`Unknown conversion: ${conversion}. Available: ${Object.keys(CONVERSIONS).join(", ")}`)
    const { result, unit } = fn(value)
    return { input: value, conversion, result: Math.round(result * 1e6) / 1e6, unit }
}

// ── EchoWorker contract ────────────────────────────────────────────────────

const workerContract = defineContract({
    name: "math-tools",
    description: "Math utilities: statistics, expression evaluation, unit conversion",
    actions: ["stats", "evaluate", "convert"],
    handlers: {
        stats:    async (args) => stats(args.numbers),
        evaluate: async (args) => evaluate(args.expression),
        convert:  async (args) => convert(args.value, args.conversion)
    },
    riskLevel: "low",
    supportedTargets: ["local"],
    lifecycle: {
        onInit:        async () => console.log("[math-tools] Initialized"),
        onShutdown:    async () => console.log("[math-tools] Shut down"),
        onHealthCheck: async () => ({ healthy: true, actions: 3 })
    },
    metadata: { author: "EchoForge Team", version: "1.0.0", license: "MIT" }
})

// ── EchoForge worker ──────────────────────────────────────────────────────

const forgeWorker = defineForgeWorker({
    id: "math-tools",
    label: "Math Tools",
    actions: {
        stats: {
            description: "Compute mean, median, min, max, stdev for a number array",
            schema: { numbers: "array" },
            run: ({ args }) => stats(args.numbers)
        },
        evaluate: {
            description: "Safely evaluate a math expression string",
            schema: { expression: "string" },
            run: ({ args }) => evaluate(args.expression)
        },
        convert: {
            description: "Unit conversion (temperature, distance, weight)",
            schema: { value: "number", conversion: "string" },
            run: ({ args }) => convert(args.value, args.conversion)
        }
    }
})

module.exports = { workerContract, forgeWorker, stats, evaluate, convert, CONVERSIONS }
