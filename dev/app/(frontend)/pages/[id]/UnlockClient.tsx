'use client'

/**
 * Client unlock form that refreshes the RSC page after a successful unlock.
 */
import { UnlockForm } from '@clearlyinnovative/payload-plugin-document-password/client'
import { useRouter } from 'next/navigation'
import React, { useCallback } from 'react'

type UnlockClientProps = {
  /** Collection slug. */
  collection: string
  /** Document id. */
  id: string
}

/**
 * Wraps {@link UnlockForm} with a router refresh on success.
 *
 * @param props - Collection and document id.
 * @returns Unlock form element.
 */
export function UnlockClient(props: UnlockClientProps): React.ReactElement {
  const router = useRouter()
  const onUnlocked = useCallback(() => {
    router.refresh()
  }, [router])

  return (
    <UnlockForm
      collection={props.collection}
      id={props.id}
      className="unlock-form"
      onUnlocked={onUnlocked}
    />
  )
}
