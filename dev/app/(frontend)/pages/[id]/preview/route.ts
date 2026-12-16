/**
 * Redeems a share token (sets unlock cookie) then redirects to the public page.
 */
import { NextResponse } from 'next/server'

type RouteContext = {
  params: Promise<{ id: string }>
}

/**
 * GET /pages/:id/preview?token=… — browser entry for minted share links.
 *
 * @param request - Incoming request with `token` query param.
 * @param context - Route params.
 * @returns Redirect to `/pages/:id` with unlock Set-Cookie, or an error response.
 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params
  const token = new URL(request.url).searchParams.get('token')
  if (token === null || token.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'Missing token' },
      { status: 400 },
    )
  }

  const origin = new URL(request.url).origin
  const redeemUrl = new URL(`/api/pages/${id}/share/redeem`, origin)
  redeemUrl.searchParams.set('token', token)

  const redeem = await fetch(redeemUrl, {
    method: 'GET',
    headers: {
      // Same-origin redeem for CSRF/Origin checks in the plugin.
      Origin: origin,
    },
    redirect: 'manual',
  })

  if (!redeem.ok) {
    const body = await redeem.text()
    return new NextResponse(body || 'Share link invalid', {
      status: redeem.status,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const setCookie = redeem.headers.get('set-cookie')
  const headers = new Headers()
  if (setCookie !== null) {
    headers.set('Set-Cookie', setCookie)
  }

  return NextResponse.redirect(new URL(`/pages/${id}`, origin), {
    status: 302,
    headers,
  })
}
