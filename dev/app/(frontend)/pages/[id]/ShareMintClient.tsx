'use client'

/**
 * Demo UI: mint a share/preview URL (requires an admin session cookie).
 */
import React, { useState } from 'react'

type ShareMintClientProps = {
  /** Document id. */
  id: string
}

/**
 * Calls POST /api/pages/:id/share/mint with credentials and shows the URL.
 *
 * @param props - Document id.
 * @returns Mint button + result.
 */
export function ShareMintClient(props: ShareMintClientProps): React.ReactElement {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  /**
   * Mints a share link via the sandbox endpoint.
   */
  async function onMint(): Promise<void> {
    setPending(true)
    setError(null)
    setUrl(null)
    try {
      const res = await fetch(`/api/pages/${props.id}/share/mint`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      })
      const data = (await res.json()) as {
        ok?: boolean
        url?: string
        error?: string
      }
      if (!res.ok || data.ok !== true || typeof data.url !== 'string') {
        setError(
          data.error ??
            'Mint failed. Log in to Admin first (same browser), then retry.',
        )
        return
      }
      setUrl(data.url)
    } catch {
      setError('Mint request failed.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="share-mint">
      <h2>Share link (demo)</h2>
      <p>
        Requires an <a href="/admin">Admin</a> session in this browser. Mints a
        30-minute preview URL that redeems then opens this page unlocked.
      </p>
      <button type="button" disabled={pending} onClick={() => void onMint()}>
        {pending ? 'Minting…' : 'Mint preview link'}
      </button>
      {error !== null ? (
        <p role="alert" className="share-mint-error">
          {error}
        </p>
      ) : null}
      {url !== null ? (
        <p className="share-mint-url">
          <a href={url}>{url}</a>
        </p>
      ) : null}
    </div>
  )
}
