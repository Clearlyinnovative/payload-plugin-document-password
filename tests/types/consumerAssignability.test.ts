/**
 * Consumer typing: plugin assignable to Payload Plugin; helpers accept Payload.
 */
import { describe, expectTypeOf, it } from 'vitest'
import type { BasePayload, Plugin } from 'payload'
import {
  documentPasswordPlugin,
  findPasswordGatedByID,
} from '../../src/index.js'
import { withPasswordGateByID } from '../../src/next/withPasswordGate.js'
import type { PasswordGatedPayload } from '../../src/helpers/findPasswordGated.js'

describe('consumer assignability', () => {
  it('documentPasswordPlugin(...) is assignable to Plugin', () => {
    const plugin = documentPasswordPlugin({
      collections: ['pages'],
      trustedOrigins: ['http://localhost:3000'],
    })
    expectTypeOf(plugin).toMatchTypeOf<Plugin>()
  })

  it('PasswordGatedPayload accepts structural BasePayload-like instances', () => {
    expectTypeOf<BasePayload>().toMatchTypeOf<PasswordGatedPayload>()
  })

  it('findPasswordGatedByID / withPasswordGateByID accept Payload-shaped payload', () => {
    type CallFind = typeof findPasswordGatedByID
    type CallWith = typeof withPasswordGateByID

    expectTypeOf<CallFind>().parameters.toMatchTypeOf<
      [
        {
          payload: PasswordGatedPayload
          collection: string
          id: string | number
        },
      ]
    >()
    expectTypeOf<CallWith>().toBeFunction()
  })
})
