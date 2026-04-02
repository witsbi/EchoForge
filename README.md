# EchoForge SDK

> Define a worker once. Validate it. Run it anywhere.

EchoForge is a minimal Node.js SDK for defining workers and running worker actions locally with structure, validation, and traceable execution.

This repo also contains the **golden-path evaluation flow** — a complete walkthrough showing how EchoAuth, EchoWorker, and EchoForge work together.

---

## Start Here

If you are evaluating the Echo SDK system end-to-end, begin here:

**[`golden-path/README.md`](golden-path/README.md)**

This walkthrough demonstrates how EchoAuth (auth), EchoWorker (contracts), and EchoForge (execution) fit together in one developer flow. Setup takes under 5 minutes.

```bash
cd golden-path
bash setup.sh      # installs deps, runs 52 tests, confirms everything works
node cli.js        # full demo across all 3 SDKs
```

---

## EchoForge SDK (package core)

Everything below documents the EchoForge SDK itself — the worker runtime that executes actions with validation, tracing, and lifecycle hooks. The golden-path and templates are evaluation examples, not part of the published package.

### Quick start

```js
const { defineWorker, createForge } = require("echoforge-sdk")

const commsWorker = defineWorker({
  id: "comms",
  label: "Comms Worker",
  actions: {
    send_email: {
      description: "Send an email",
      schema: { to: "string", subject: "string", body: "string" },
      run: async ({ args, traceId, logger }) => {
        logger.info("Sending email", { to: args.to, traceId })
        return { ok: true, delivered: true }
      }
    }
  }
})

const forge = createForge({ workers: [commsWorker] })

const result = await forge.run({
  worker: "comms",
  action: "send_email",
  args: { to: "dev@example.com", subject: "Hello", body: "Hi there" }
})

console.log(result)
// { ok: true, traceId: "trace_...", worker: "comms", action: "send_email", result: {...}, durationMs: 2 }
```

### Install

EchoForge SDK has zero external dependencies. Reference it directly or install from the package:

```js
const { defineWorker, createForge } = require("echoforge-sdk")
```

### API

#### `defineWorker(config)`

Define a worker with a unique id and a set of actions.

```js
const worker = defineWorker({
  id: "research",           // required, unique string
  label: "Research Worker",  // optional, defaults to id
  actions: {
    web_search: {
      description: "Search the web",
      schema: { query: "string" },
      run: async ({ args, traceId, logger, context }) => {
        return { results: [] }
      }
    }
  }
})
```

Each action must have a `run` function. The `schema` and `description` fields are optional.

#### `createForge({ workers, hooks, logger })`

Create a forge runtime instance from an array of worker definitions.

```js
const forge = createForge({
  workers: [commsWorker, researchWorker],
  hooks: { onStart, onComplete, onError },  // optional
  logger: customLogger                       // optional
})
```

Returns:

- **`forge.run({ worker, action, args, context })`** — Execute a worker action. Returns `{ ok, traceId, worker, action, result, durationMs }` on success or `{ ok: false, ..., error: { code, message } }` on failure.
- **`forge.listWorkers()`** — Returns `[{ id, label, actions }]`.
- **`forge.describeWorker(workerId)`** — Returns detailed worker info including action schemas, or `null`.

### Schema validation

Action schemas use simple type strings: `string`, `number`, `boolean`, `object`, `array`. Append `?` for optional fields.

```js
schema: {
  to: "string",        // required string
  retry: "number?",    // optional number
  tags: "array?"       // optional array
}
```

### Lifecycle hooks

```js
const forge = createForge({
  workers: [myWorker],
  hooks: {
    onStart({ traceId, worker, action, args }) { },
    onComplete({ ok, traceId, worker, action, result, durationMs }) { },
    onError({ ok, traceId, worker, action, error, durationMs }) { }
  }
})
```

Hook failures never crash execution — they're caught and logged as warnings.

### Error codes

All errors return structured objects with a `code` field:

| Code | Meaning |
|------|---------|
| `WORKER_NOT_FOUND` | No worker with that id is registered |
| `ACTION_NOT_FOUND` | Worker exists but action does not |
| `VALIDATION_ERROR` | Args failed schema validation |
| `WORKER_DEFINITION_ERROR` | Invalid defineWorker() config |
| `EXECUTION_ERROR` | The action handler threw an exception |

### CLI

```bash
node bin/forge.js workers                     # List workers
node bin/forge.js describe comms              # Describe a worker
node bin/forge.js run comms.send_email --input '{"to":"a@b.com","subject":"Hi","body":"Hello"}'
```

### Tests

```bash
node tests/sdk.test.js
```

60 tests covering defineWorker, validation, trace, logger, errors, createForge, forge.run(), hooks, example workers, and CLI.

---

## Repo structure

```
EchoForge/
├── index.js              Package entry point (public API)
├── src/                  SDK internals
├── bin/                  CLI tool
├── examples/             Built-in example workers
├── tests/                SDK unit tests (60 tests)
│
├── golden-path/          ← START HERE for evaluation
│   ├── setup.sh          One-command setup
│   ├── server.js         Express app (all 3 SDKs)
│   ├── cli.js            CLI demo (all 3 SDKs)
│   ├── test.js           Integration tests (52 tests)
│   └── workers/          3 example workers
│
├── templates/            Starter worker templates
│   ├── worker-basic.js   Minimal greeting worker
│   ├── worker-api.js     External API worker
│   └── worker-transform.js  Data filter/sort/group
│
└── deps/                 Vendored sibling SDKs (for evaluation)
    ├── EchoAuth/         OAuth 2.1 + PKCE SDK
    ├── EchoWorker/       Worker contract SDK
    └── shared/           Shared error contract
```
