/**
 * Logs outbound emails to the Payload logger (official plugin template helper).
 */
import type { EmailAdapter, SendEmailOptions } from 'payload'

/**
 * Dev email adapter that never sends real mail.
 */
export const testEmailAdapter: EmailAdapter<void> = ({ payload }) => ({
  name: 'test-email-adapter',
  defaultFromAddress: 'dev@payloadcms.com',
  defaultFromName: 'Payload Document Password Dev',
  sendEmail: async (message) => {
    const stringifiedTo = getStringifiedToAddress(message)
    const res = `Test email to: '${stringifiedTo}', Subject: '${message.subject}'`
    payload.logger.info({ content: message, msg: res })
    return Promise.resolve()
  },
})

/**
 * Flattens SendEmailOptions.to into a printable string.
 *
 * @param message - Outbound email options.
 * @returns Address list string, or undefined.
 */
function getStringifiedToAddress(message: SendEmailOptions): string | undefined {
  let stringifiedTo: string | undefined

  if (typeof message.to === 'string') {
    stringifiedTo = message.to
  } else if (Array.isArray(message.to)) {
    stringifiedTo = message.to
      .map((to: { address: string } | string) => {
        if (typeof to === 'string') {
          return to
        }
        if (to.address) {
          return to.address
        }
        return ''
      })
      .join(', ')
  } else if (message.to?.address) {
    stringifiedTo = message.to.address
  }
  return stringifiedTo
}
