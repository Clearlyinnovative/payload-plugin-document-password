import { UnlockForm } from '@clearlyinnovative/payload-plugin-document-password/client'

export function Unlock({ id, router }: { id: string; router: { refresh(): void } }) {
  return <UnlockForm collection="pages" id={id} onUnlocked={() => router.refresh()} />
}
// guide/unlock-flow.md:111
