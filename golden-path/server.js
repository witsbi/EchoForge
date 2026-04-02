#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// GOLDEN PATH — Express Server
//
// All 3 Echo SDKs in one app:
//
//   EchoAuth   → OAuth 2.1 + PKCE login (Google / Microsoft)
//   EchoWorker → Worker contract validation + plugin manifest
//   EchoForge  → Local worker execution with tracing
//
// Routes:
//   GET  /login              → Auth login page
//   GET  /api/auth/*         → EchoAuth OAuth flow
//   GET  /api/workers        → List registered workers (auth required)
//   GET  /api/workers/:id    → Describe a worker's actions (auth required)
//   POST /api/run            → Execute a worker action (auth required)
//   GET  /api/manifest/:name → Get plugin manifest for a worker (public)
//   GET  /health             → Health check (public)
//
// Quick start:
//   npm install
//   cp .env.example .env   # add your Google/Microsoft OAuth credentials
//   npm start
// ─────────────────────────────────────────────────────────────────────────────

require("dotenv").config()
const express      = require("express")
const cookieParser = require("cookie-parser")

// ── SDK imports ─────────────────────────────────────────────────────────────
const auth                                                    = require("echoauth-sdk")
const { validateWorker, generatePluginManifest, createWorkerTestHarness } = require("echoworker-sdk")
const { createForge }                                         = require("echoforge-sdk")

// ── Worker imports ──────────────────────────────────────────────────────────
const textAnalyzer   = require("./workers/text-analyzer")
const jsonTransform  = require("./workers/json-transform")
const mathTools      = require("./workers/math-tools")

const allWorkers = [textAnalyzer, jsonTransform, mathTools]

// ── Validate all worker contracts (EchoWorker) ──────────────────────────────
for (const w of allWorkers) {
    const validation = validateWorker(w.workerContract)
    if (!validation.valid) {
        console.error(`[GOLDEN PATH] Worker validation failed (${w.workerContract.name}):`, validation.errors)
        process.exit(1)
    }
    if (validation.warnings.length > 0) {
        console.warn(`[GOLDEN PATH] Worker warnings (${w.workerContract.name}):`, validation.warnings)
    }
    console.log("[GOLDEN PATH] Worker contract validated:", w.workerContract.name)
}

// ── Create forge runtime (EchoForge) ────────────────────────────────────────
const forge = createForge({
    workers: allWorkers.map(w => w.forgeWorker),
    hooks: {
        onStart:    (info) => console.log(`[FORGE] Starting ${info.worker}.${info.action} [${info.traceId}]`),
        onComplete: (info) => console.log(`[FORGE] Completed ${info.worker}.${info.action} in ${info.durationMs}ms [${info.traceId}]`),
        onError:    (info) => console.error(`[FORGE] Error in ${info.worker}.${info.action}: ${info.error?.message} [${info.traceId}]`)
    }
})
console.log("[GOLDEN PATH] Forge runtime ready. Workers:", forge.listWorkers().map(w => w.id))

// ── Express app ─────────────────────────────────────────────────────────────
const app = express()
app.set("trust proxy", 1)
app.use(express.json())
app.use(cookieParser())

// ── EchoAuth setup ──────────────────────────────────────────────────────────
auth.configure({
    onPostLogin: (user, info) => {
        console.log(`[AUTH] ${info.isNew ? "New" : "Returning"} user: ${user.email} via ${info.provider}`)
    }
})
app.get("/login", auth.loginHandler)
app.use("/api/auth", auth.routes)

// ── Public routes ───────────────────────────────────────────────────────────

app.get("/health", (req, res) => {
    res.json({ status: "ok", workers: forge.listWorkers().map(w => w.id) })
})

app.get("/api/manifest/:name", (req, res) => {
    // EchoWorker: generate plugin manifest (public, no auth required)
    const match = allWorkers.find(w => w.workerContract.name === req.params.name)
    if (!match) {
        return res.status(404).json({ error: "Worker not found" })
    }
    res.json(generatePluginManifest(match.workerContract))
})

// ── Auth-gated routes ───────────────────────────────────────────────────────

app.get("/api/workers", auth.requireSession, (req, res) => {
    res.json({ workers: forge.listWorkers() })
})

app.get("/api/workers/:id", auth.requireSession, (req, res) => {
    const desc = forge.describeWorker(req.params.id)
    if (!desc) return res.status(404).json({ error: "Worker not found" })
    res.json(desc)
})

app.post("/api/run", auth.requireSession, async (req, res) => {
    const { worker, action, args } = req.body

    if (!worker || !action) {
        return res.status(400).json({ error: "Request body requires: worker, action" })
    }

    // EchoForge: execute the action with tracing
    const result = await forge.run({ worker, action, args, context: { userId: req.session?.userId } })
    res.status(result.ok ? 200 : 400).json(result)
})

// ── Dashboard (simple HTML showing the golden path) ─────────────────────────

app.get("/", auth.requireSession, (req, res) => {
    res.send(`<!DOCTYPE html>
<html><head><title>EchoForge Golden Path</title>
<style>
  body { font-family: system-ui; background: #0a0a0a; color: #e5e5e5; max-width: 700px; margin: 40px auto; padding: 0 20px; }
  h1 { color: #fff; } h2 { color: #aaa; margin-top: 32px; }
  pre { background: #1a1a1a; border: 1px solid #333; border-radius: 8px; padding: 16px; overflow-x: auto; }
  code { color: #7dd3fc; }
  .badge { display: inline-block; background: #1e3a2f; color: #4ade80; padding: 2px 10px; border-radius: 4px; font-size: 13px; margin-right: 8px; }
  a { color: #7dd3fc; }
  button { background: #222; color: #e5e5e5; border: 1px solid #444; padding: 10px 20px; border-radius: 8px; cursor: pointer; font-size: 14px; }
  button:hover { background: #333; }
  #output { margin-top: 12px; }
</style></head>
<body>
  <h1>EchoForge Golden Path</h1>
  <p><span class="badge">EchoAuth</span><span class="badge">EchoWorker</span><span class="badge">EchoForge</span></p>
  <p>You're authenticated. This app uses all 3 Echo SDKs together.</p>

  <h2>Try it: Run a worker action</h2>
  <p>
    <button onclick="runDemo('text-analyzer','word_count',{text:'The EchoForge ecosystem has three SDKs working together.'})">Text: Word Count</button>
    <button onclick="runDemo('json-transform','flatten',{obj:{user:{name:'Alice',address:{city:'NYC'}}}})">JSON: Flatten</button>
    <button onclick="runDemo('math-tools','stats',{numbers:[10,20,30,40,50]})">Math: Stats</button>
    <button onclick="runDemo('math-tools','convert',{value:100,conversion:'c_to_f'})">Math: 100°C → °F</button>
  </p>
  <pre id="output"><code>Click a button to execute a worker action</code></pre>

  <h2>Registered Workers</h2>
  <pre><code>text-analyzer   — word_count, summarize, keyword_extract
json-transform  — flatten, pick, merge
math-tools      — stats, evaluate, convert</code></pre>

  <h2>API Endpoints</h2>
  <pre><code>GET  /api/workers           — List all workers
GET  /api/workers/:id       — Describe a worker's actions
POST /api/run               — Execute a worker action
GET  /api/manifest/:name    — Plugin manifest
GET  /api/auth/me           — Current session
POST /api/auth/logout       — Sign out</code></pre>

  <h2>Links</h2>
  <p><a href="/api/workers">Workers</a> | <a href="/api/manifest/text-analyzer">Text Manifest</a> | <a href="/api/manifest/json-transform">JSON Manifest</a> | <a href="/api/manifest/math-tools">Math Manifest</a> | <a href="/api/auth/me">Session</a></p>

<script>
async function runDemo(worker, action, args) {
  const el = document.getElementById('output')
  el.innerHTML = '<code>Running ' + worker + '.' + action + '...</code>'
  try {
    const res = await fetch('/api/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ worker, action, args })
    })
    const data = await res.json()
    el.innerHTML = '<code>' + JSON.stringify(data, null, 2) + '</code>'
  } catch (err) {
    el.innerHTML = '<code>Error: ' + err.message + '</code>'
  }
}
</script>
</body></html>`)
})

// ── Start ───────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 4000
app.listen(PORT, () => {
    console.log(`[GOLDEN PATH] Server running on http://localhost:${PORT}`)
    console.log(`[GOLDEN PATH] Login: http://localhost:${PORT}/login`)
    console.log(`[GOLDEN PATH] Health: http://localhost:${PORT}/health`)
})
