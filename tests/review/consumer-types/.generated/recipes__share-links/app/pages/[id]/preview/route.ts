// app/pages/[id]/preview/route.ts
import { NextResponse } from 'next/server'

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params
  const url = new URL(request.url)
  const token = url.searchParams.get('token')
  if (!token) {
    return NextResponse.json({ ok: false, error: 'Missing token' }, { status: 400 })
  }

  const redeemUrl = new URL(`/api/pages/${encodeURIComponent(id)}/share/redeem`, url.origin)
  redeemUrl.searchParams.set('token', token)
  // Redeem is a GET capability link: the plugin does not check Origin or Referer
  // on it (the signed token is the credential), so no extra headers are needed.
  const redeem = await fetch(redeemUrl, { redirect: 'manual' })
  if (!redeem.ok) {
    return NextResponse.json({ ok: false, error: 'Share link invalid or expired' }, { status: redeem.status })
  }

  const headers = new Headers({ 'Referrer-Policy': 'no-referrer' })
  const setCookie = redeem.headers.get('set-cookie')
  if (setCookie) headers.set('Set-Cookie', setCookie)
  return NextResponse.redirect(new URL(`/pages/${encodeURIComponent(id)}`, url.origin), {
    status: 302,
    headers,
  })
}
// recipes/share-links.md:138
