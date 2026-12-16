// app/pages/[id]/UnlockClient.tsx
'use client'

import { UnlockForm } from '@clearlyinnovative/payload-plugin-document-password/client'
import { useRouter } from 'next/navigation'

export function UnlockClient(props: { collection: string; id: string }) {
  const router = useRouter()
  return (
    <UnlockForm
      collection={props.collection}
      id={props.id}
      onUnlocked={() => router.refresh()}
    />
  )
}
// guide/nextjs.md:55
