// ─────────────────────────────────────────────────────────────────────────────
// TEMPLATE: API Worker
//
// A worker that calls an external API. Uses the built-in https module
// so there are no extra dependencies beyond the Echo SDKs.
//
// Run it (from the EchoForge repo root):
//   node templates/worker-api.js
//
// This example fetches a random joke from a public API.
// Replace the URL and parsing logic with your own API.
// ─────────────────────────────────────────────────────────────────────────────

const https = require("https")
const { defineWorker: defineContract, validateWorker } = require("../deps/EchoWorker")
const { defineWorker: defineForgeWorker, createForge }  = require("../")

// ── HTTP helper (zero dependencies) ────────────────────────────────────────

function httpGet(url) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers: { Accept: "application/json" } }, (res) => {
            let data = ""
            res.on("data", (chunk) => data += chunk)
            res.on("end", () => {
                try { resolve(JSON.parse(data)) }
                catch (e) { reject(new Error(`Failed to parse response: ${e.message}`)) }
            })
        }).on("error", reject)
    })
}

// ── Your logic ─────────────────────────────────────────────────────────────

async function fetchJoke(category) {
    // Using the official joke API (no auth required)
    const url = category && category !== "any"
        ? `https://v2.jokeapi.dev/joke/${category}?type=single&safe-mode`
        : "https://v2.jokeapi.dev/joke/Any?type=single&safe-mode"

    const data = await httpGet(url)

    if (data.error) {
        throw new Error(`API error: ${data.message || "Unknown error"}`)
    }

    return {
        joke: data.joke,
        category: data.category,
        source: "JokeAPI v2"
    }
}

async function fetchFact() {
    // Public facts API (no auth required)
    const data = await httpGet("https://uselessfacts.jsph.pl/api/v2/facts/random?language=en")

    return {
        fact: data.text,
        source: data.source,
        source_url: data.source_url
    }
}

// ── EchoWorker contract ────────────────────────────────────────────────────

const workerContract = defineContract({
    name: "fun-facts",
    description: "Fetch jokes and random facts from public APIs",
    actions: ["joke", "fact"],
    handlers: {
        joke: async (args) => fetchJoke(args.category),
        fact: async ()     => fetchFact()
    },
    riskLevel: "low",
    supportedTargets: ["local"],
    metadata: { author: "You", version: "1.0.0" }
})

// ── EchoForge worker ──────────────────────────────────────────────────────

const forgeWorker = defineForgeWorker({
    id: "fun-facts",
    label: "Fun Facts",
    actions: {
        joke: {
            description: "Get a random joke (optional: category)",
            schema: { category: "string?" },
            run: async ({ args }) => fetchJoke(args.category)
        },
        fact: {
            description: "Get a random fun fact",
            schema: {},
            run: async () => fetchFact()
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

        console.log("\nFetching a joke...")
        const joke = await forge.run({ worker: "fun-facts", action: "joke", args: { category: "Programming" } })
        console.log(JSON.stringify(joke, null, 2))

        console.log("\nFetching a fact...")
        const fact = await forge.run({ worker: "fun-facts", action: "fact", args: {} })
        console.log(JSON.stringify(fact, null, 2))
    })()
}

module.exports = { workerContract, forgeWorker, fetchJoke, fetchFact }
