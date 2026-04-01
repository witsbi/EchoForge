// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — Example: Research Worker
//
// Local text-summarization stub.  No web dependency.
// ─────────────────────────────────────────────────────────────────────────────

const { defineWorker } = require("../index")

module.exports = defineWorker({
    id: "research",
    label: "Research Worker",
    actions: {
        summarize_text: {
            description: "Produce a short summary of the provided text",
            schema: {
                text: "string"
            },
            run: async ({ args, traceId, logger }) => {
                const text = args.text
                logger.info("Summarizing text", { chars: text.length, traceId })

                // Simple local summarization: first two sentences.
                const sentences = text.match(/[^.!?]+[.!?]+/g) || [text]
                const summary = sentences.slice(0, 2).join(" ").trim()

                return {
                    summary,
                    original_length: text.length,
                    summary_length: summary.length,
                    sentence_count: sentences.length
                }
            }
        }
    }
})
