// ─────────────────────────────────────────────────────────────────────────────
// ECHOFORGE SDK — Example: Comms Worker
//
// Mock email-sending worker.  No real SMTP — returns simulated success.
// ─────────────────────────────────────────────────────────────────────────────

const { defineWorker } = require("../index")

module.exports = defineWorker({
    id: "comms",
    label: "Comms Worker",
    actions: {
        send_email: {
            description: "Send an email (mock)",
            schema: {
                to: "string",
                subject: "string",
                body: "string"
            },
            run: async ({ args, traceId, logger }) => {
                logger.info("Sending email", { to: args.to, subject: args.subject, traceId })
                return {
                    ok: true,
                    delivered: true,
                    message_id: `msg_${Date.now()}`,
                    to: args.to,
                    subject: args.subject
                }
            }
        }
    }
})
