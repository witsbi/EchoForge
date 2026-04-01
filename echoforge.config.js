// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — Default config entry point
//
// The CLI loads this file to get a configured forge instance.
// Users can also create their own echoforge.config.js in their project root.
// ─────────────────────────────────────────────────────────────────────────────

const { createForge } = require("./index")
const commsWorker     = require("./examples/commsWorker")
const researchWorker  = require("./examples/researchWorker")
const codeWorker      = require("./examples/codeWorker")

module.exports = createForge({
    workers: [commsWorker, researchWorker, codeWorker]
})
