// ─────────────────────────────────────────────────────────────────────────────
// TEXT ANALYZER WORKER
//
// A single worker defined with BOTH EchoWorker (contract/validation/manifest)
// and EchoForge (runtime/execution). This is the pattern for real workers:
//
//   EchoWorker  → validates the contract, generates plugin manifests
//   EchoForge   → executes actions locally with tracing and lifecycle hooks
//
// Actions:
//   word_count    — count words, sentences, and paragraphs
//   summarize     — extract first N sentences as a summary
//   keyword_extract — find the most frequent meaningful words
// ─────────────────────────────────────────────────────────────────────────────

const { defineWorker: defineContract, validateWorker, generatePluginManifest } = require("echoworker-sdk")
const { defineWorker: defineForgeWorker } = require("echoforge-sdk")

// ── Shared handler functions (used by both SDKs) ───────────────────────────

function wordCount(text) {
    const words = text.trim().split(/\s+/).filter(Boolean)
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0)
    const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 0)
    return { words: words.length, sentences: sentences.length, paragraphs: paragraphs.length }
}

function summarize(text, maxSentences = 3) {
    const sentences = text.split(/(?<=[.!?])\s+/).filter(s => s.trim().length > 0)
    const selected = sentences.slice(0, maxSentences)
    return { summary: selected.join(" "), sentence_count: selected.length, total_sentences: sentences.length }
}

function extractKeywords(text, topN = 5) {
    const stopWords = new Set(["the", "a", "an", "is", "are", "was", "were", "be", "been",
        "being", "have", "has", "had", "do", "does", "did", "will", "would", "could",
        "should", "may", "might", "shall", "can", "to", "of", "in", "for", "on", "with",
        "at", "by", "from", "as", "into", "through", "during", "before", "after", "and",
        "but", "or", "nor", "not", "so", "yet", "both", "either", "neither", "each",
        "every", "all", "any", "few", "more", "most", "other", "some", "such", "no",
        "only", "own", "same", "than", "too", "very", "just", "because", "it", "its",
        "this", "that", "these", "those", "i", "you", "he", "she", "we", "they"])

    const words = text.toLowerCase().replace(/[^a-z\s]/g, "").split(/\s+/).filter(Boolean)
    const freq = {}
    for (const w of words) {
        if (w.length > 2 && !stopWords.has(w)) {
            freq[w] = (freq[w] || 0) + 1
        }
    }

    const sorted = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, topN)
    return { keywords: sorted.map(([word, count]) => ({ word, count })) }
}

// ── EchoWorker contract (for validation + manifest generation) ─────────────

const workerContract = defineContract({
    name: "text-analyzer",
    description: "Analyzes text: word counts, summarization, and keyword extraction",
    actions: ["word_count", "summarize", "keyword_extract"],
    handlers: {
        word_count:       async (args) => wordCount(args.text),
        summarize:        async (args) => summarize(args.text, args.max_sentences),
        keyword_extract:  async (args) => extractKeywords(args.text, args.top_n)
    },
    riskLevel: "low",
    supportedTargets: ["local"],
    lifecycle: {
        onInit:        async () => console.log("[text-analyzer] Initialized"),
        onShutdown:    async () => console.log("[text-analyzer] Shut down"),
        onHealthCheck: async () => ({ healthy: true, actions: 3 })
    },
    metadata: {
        author: "EchoForge Team",
        version: "1.0.0",
        license: "MIT"
    }
})

// ── EchoForge worker (for local runtime execution with tracing) ────────────

const forgeWorker = defineForgeWorker({
    id: "text-analyzer",
    label: "Text Analyzer",
    actions: {
        word_count: {
            description: "Count words, sentences, and paragraphs",
            schema: { text: "string" },
            run: ({ args }) => wordCount(args.text)
        },
        summarize: {
            description: "Extract first N sentences as a summary",
            schema: { text: "string", max_sentences: "number?" },
            run: ({ args }) => summarize(args.text, args.max_sentences)
        },
        keyword_extract: {
            description: "Find most frequent meaningful words",
            schema: { text: "string", top_n: "number?" },
            run: ({ args }) => extractKeywords(args.text, args.top_n)
        }
    }
})

module.exports = { workerContract, forgeWorker, wordCount, summarize, extractKeywords }
