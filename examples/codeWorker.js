// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — Example: Code Worker
//
// Returns metadata about a code string.  No execution — safe by design.
// ─────────────────────────────────────────────────────────────────────────────

const { defineWorker } = require("../index")

module.exports = defineWorker({
    id: "code",
    label: "Code Worker",
    actions: {
        echo_code: {
            description: "Return metadata about a code string (line count, char count, etc.)",
            schema: {
                code: "string"
            },
            run: async ({ args, traceId, logger }) => {
                const code = args.code
                const lines = code.split("\n")
                const nonEmpty = lines.filter(l => l.trim().length > 0)

                logger.info("Analyzing code", { lines: lines.length, traceId })

                return {
                    line_count: lines.length,
                    non_empty_lines: nonEmpty.length,
                    char_count: code.length,
                    has_functions: /function\s+\w+|=>\s*{|async\s+function/.test(code),
                    has_classes: /class\s+\w+/.test(code),
                    first_line: lines[0] || ""
                }
            }
        }
    }
})
