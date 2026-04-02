# EchoWorker SDK

Define, validate, and test EchoWorker-compatible workers and plugins.

## Install

Copy this folder into your project, or:

```bash
npm install echoworker-sdk   # when published
```

## Quick Start

```js
const { defineWorker, validateWorker, createWorkerTestHarness } = require("echoworker-sdk")

// 1. Define a worker
const worker = defineWorker({
  name: "my-worker",
  description: "Does a thing",
  actions: ["greet"],
  handlers: {
    greet: async (args) => ({ message: `Hello, ${args.name}!` })
  },
  riskLevel: "low",
  supportedTargets: ["local"],
  metadata: { author: "you", version: "1.0.0" }
})

// 2. Validate it
const { valid, errors, warnings } = validateWorker(worker)
console.log(valid)  // true

// 3. Test it
const harness = createWorkerTestHarness(worker)
const result = await harness.runAction("greet", { name: "World" })
console.log(result)  // { ok: true, result: { message: "Hello, World!" }, ... }
console.log(harness.getSummary())
```

## API

### `defineWorker(config)`

Create a worker definition.

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | yes | Unique lowercase identifier (letters, digits, hyphens, underscores) |
| `description` | string | no | Human-readable description |
| `actions` | string[] | yes | Action names this worker handles |
| `handlers` | object | yes | `{ action_name: async (args, context) => result }` |
| `riskLevel` | string | no | `"low"` (default), `"medium"`, or `"high"` |
| `supportedTargets` | string[] | no | `["local"]` (default), `"sandbox"`, `"remote"` |
| `lifecycle` | object | no | `{ onInit, onShutdown, onHealthCheck }` |
| `metadata` | object | no | `{ author, version, license }` |

### `validateWorker(workerDef)`

Returns `{ valid: boolean, errors: string[], warnings: string[] }`.

### `createWorkerTestHarness(workerDef)`

Returns a test harness with:

- `runAction(action, args?, contextOverrides?)` — execute an action, returns `{ ok, result, error, latencyMs }`
- `init()` / `shutdown()` / `healthCheck()` — run lifecycle hooks
- `getResults()` / `getEvents()` / `getSummary()` — inspect test history
- `reset()` — clear history

### `generatePluginManifest(workerDef)`

Generate a `plugin.json`-compatible manifest for registration.

### Constants

- `EVENT_CONTRACTS` — required fields for worker job lifecycle events
- `VALID_TARGETS` — `["local", "sandbox", "remote"]`
- `VALID_RISK_LEVELS` — `["low", "medium", "high"]`

## Examples

See `examples/` for full worker definitions:

- `echo_worker.js` — simple echo/transform worker
- `file_transform_worker.js` — file processing with lifecycle hooks

## Zero Dependencies

This SDK has no external dependencies. Copy the folder and go.
