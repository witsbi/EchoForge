# Golden Path

## What this is

This folder is the fastest way to evaluate the Echo SDK workflow end-to-end. It wires together all three SDKs — EchoAuth for authentication, EchoWorker for worker contracts and validation, and EchoForge for traced execution — into a single working demo with three example workers.

Everything runs from this one repo. No other clones or installs needed.

## What it demonstrates

| SDK | Role in this demo |
|-----|-------------------|
| **EchoAuth** | OAuth 2.1 login, session cookies, `requireSession` middleware |
| **EchoWorker** | `defineWorker()` contracts, `validateWorker()`, `generatePluginManifest()`, test harness |
| **EchoForge** | `createForge()` runtime, `forge.run()` with tracing, lifecycle hooks |

Three workers are included:

| Worker | Actions |
|--------|---------|
| text-analyzer | `word_count`, `summarize`, `keyword_extract` |
| json-transform | `flatten`, `pick`, `merge` |
| math-tools | `stats`, `evaluate`, `convert` |

## Quick Start

```bash
cd golden-path
bash setup.sh
```

This installs dependencies, verifies the repo structure, runs 52 integration tests, and confirms everything works. Takes under 2 minutes. You need Node.js v18+.

## Run the demo

**CLI demo** — validates contracts, runs test harnesses, executes actions across all workers:

```bash
node cli.js
```

**Run a specific action:**

```bash
node cli.js run text-analyzer.word_count "Hello world"
node cli.js run json-transform.flatten
node cli.js run math-tools.stats
node cli.js run math-tools.convert 100 c_to_f
```

**Server with OAuth login:**

```bash
# First, add your OAuth credentials:
nano .env

# Then start the server:
npm start
# → http://localhost:4000
```

The server includes a live dashboard where you can execute any worker action after logging in.

## Try modifying a worker

The easiest way to experiment is to copy a starter template:

```bash
# From the repo root:
cp templates/worker-basic.js templates/my-worker.js
# Edit it, then run:
node templates/my-worker.js
```

Three templates are available in `../templates/`:

| Template | What it does |
|----------|-------------|
| `worker-basic.js` | Minimal greeting worker (one action) |
| `worker-api.js` | Calls an external API (zero extra deps) |
| `worker-transform.js` | Array filter, sort, and group |

To add a new worker to the golden-path server, follow the pattern in `workers/text-analyzer.js`: define both an EchoWorker contract and an EchoForge worker using shared handler functions, then import it in `server.js` and `cli.js`.

## Mental model

```
┌──────────────────────────────────────────────────────────────┐
│                     Your worker logic                         │
│                  (shared handler functions)                    │
└───────────────┬──────────────────────┬───────────────────────┘
                │                      │
    ┌───────────▼──────────┐  ┌───────▼────────────┐
    │     EchoWorker       │  │     EchoForge       │
    │  defineWorker()      │  │  defineWorker()      │
    │  validateWorker()    │  │  createForge()       │
    │  testHarness         │  │  forge.run()         │
    │  manifest            │  │  tracing + hooks     │
    └──────────────────────┘  └──────────────────────┘
                                       │
                              ┌────────▼────────┐
                              │    EchoAuth      │
                              │  requireSession  │
                              │  OAuth 2.1 login │
                              └─────────────────┘

Define once → Validate → Run anywhere
```

## Tests

```bash
npm test    # 52 tests across all 3 SDKs and all 3 workers
```

## Files

```
golden-path/
├── setup.sh               One-command setup
├── server.js              Express app (all 3 SDKs + dashboard)
├── cli.js                 CLI demo (all 3 SDKs)
├── test.js                52 integration tests
├── .env.example           OAuth credential template
├── workers/
│   ├── text-analyzer.js   word count, summarize, keywords
│   ├── json-transform.js  flatten, pick, deep merge
│   └── math-tools.js      stats, evaluate, convert
└── package.json
```
