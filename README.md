# EchoForge SDK v1

A minimal Node.js SDK for defining workers and running worker actions locally with structure, validation, and traceable execution.

EchoForge is the first shippable developer product from the EchoForge ecosystem. It gives you two things: a way to **define workers** and a way to **execute worker actions** — locally, with validation, tracing, and lifecycle hooks built in.

## Quick start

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

## Install

EchoForge SDK has zero external dependencies. Copy the `sdk/echoforge-sdk` directory into your project, or reference it directly:

```js
const { defineWorker, createForge } = require("./sdk/echoforge-sdk")
```

## API

### `defineWorker(config)`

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

Validation rules: worker must have an `id`, at least one action, and every action must have a `run` function. Violations throw immediately with clear messages.

### `createForge({ workers, hooks, logger })`

Create a forge runtime instance from an array of worker definitions.

```js
const forge = createForge({
  workers: [commsWorker, researchWorker],
  hooks: { onStart, onComplete, onError },  // optional
  logger: customLogger                       // optional
})
```

Returns an object with three methods:

**`forge.run({ worker, action, args, context })`** — Execute a worker action. Returns a structured result:

```js
// Success
{ ok: true, traceId: "trace_...", worker: "comms", action: "send_email", result: {...}, durationMs: 2 }

// Failure
{ ok: false, traceId: "trace_...", worker: "comms", action: "send_email", error: { code: "VALIDATION_ERROR", message: "..." }, durationMs: 1 }
```

**`forge.listWorkers()`** — Returns an array of `{ id, label, actions: string[] }`.

**`forge.describeWorker(workerId)`** — Returns detailed worker info including action schemas, or `null`.

### Schema validation

Action schemas use simple type strings. Supported types: `string`, `number`, `boolean`, `object`, `array`. Append `?` for optional fields.

```js
schema: {
  to: "string",        // required string
  subject: "string",   // required string
  retry: "number?",    // optional number
  tags: "array?"       // optional array
}
```

### Lifecycle hooks

Pass hooks to `createForge()` to observe every `forge.run()` call. Hook failures never crash execution — they're caught and logged as warnings.

```js
const forge = createForge({
  workers: [myWorker],
  hooks: {
    onStart({ traceId, worker, action, args }) {
      console.log(`Starting ${worker}.${action}`)
    },
    onComplete({ ok, traceId, worker, action, result, durationMs }) {
      console.log(`Completed in ${durationMs}ms`)
    },
    onError({ ok, traceId, worker, action, error, durationMs }) {
      console.error(`Failed: ${error.message}`)
    }
  }
})
```

### Custom logger

The default logger writes to stdout/stderr with `[EchoForge]` prefixes. Replace it with any object that has `info`, `warn`, and `error` methods:

```js
const forge = createForge({
  workers: [myWorker],
  logger: {
    info(msg, meta) { /* your logging */ },
    warn(msg, meta) { /* your logging */ },
    error(msg, meta) { /* your logging */ }
  }
})
```

### Error codes

All errors return structured objects with a `code` field:

| Code | Meaning |
|------|---------|
| `WORKER_NOT_FOUND` | No worker with that id is registered |
| `ACTION_NOT_FOUND` | Worker exists but action does not |
| `VALIDATION_ERROR` | Args failed schema validation |
| `WORKER_DEFINITION_ERROR` | Invalid defineWorker() config |
| `EXECUTION_ERROR` | The action handler threw an exception |

## CLI

```bash
# List all registered workers
node bin/forge.js workers

# Describe a specific worker
node bin/forge.js describe comms

# Run an action
node bin/forge.js run comms.send_email --input '{"to":"a@b.com","subject":"Hi","body":"Hello"}'
```

The CLI loads `echoforge.config.js` from the current directory, or falls back to built-in example workers.

### Config file

```js
// echoforge.config.js
const { createForge } = require("./sdk/echoforge-sdk")
const commsWorker = require("./my-workers/comms")

module.exports = createForge({ workers: [commsWorker] })
```

## Example workers

Three example workers are included in `examples/`:

**comms** — Mock email sending (`send_email`)
**research** — Local text summarization stub (`summarize_text`)
**code** — Code metadata analysis (`echo_code`) — line count, char count, function detection

## Tests

```bash
node tests/sdk.test.js
```

60 tests covering defineWorker, validation, trace, logger, errors, createForge, forge.run(), hooks, example workers, and CLI.

## Roadmap

Future versions may add: worker middleware, async job queuing, remote dispatch, event streaming, worker composition, and deeper integration with the EchoForge platform. This v1 is intentionally minimal.
