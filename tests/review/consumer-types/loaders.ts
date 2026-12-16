// Guide → Next.js "Prefer gated loaders" — both helpers with a real Payload
import { findPasswordGatedByID, findPasswordGated } from '@clearlyinnovative/payload-plugin-document-password'
import { withPasswordGateByID, withPasswordGateFind } from '@clearlyinnovative/payload-plugin-document-password/next'
import { cookies } from 'next/headers'
import type { Payload } from 'payload'

export async function portable(payload: Payload, id: string, request: Request) {
  return findPasswordGatedByID({
    payload,
    collection: 'pages',
    id,
    cookies: request.headers.get('cookie') ?? undefined,
  })
}

export async function portableList(payload: Payload, request: Request) {
  return findPasswordGated({ payload, collection: 'pages', cookies: request.headers.get('cookie') ?? undefined })
}

export async function rsc(payload: Payload, id: string) {
  const one = await withPasswordGateByID({ payload, collection: 'pages', id, nextCookies: await cookies() })
  const many = await withPasswordGateFind({ payload, collection: 'pages', nextCookies: await cookies() })
  return { one, many }
}
