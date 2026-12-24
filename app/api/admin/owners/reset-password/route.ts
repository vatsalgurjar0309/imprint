import { NextResponse, type NextRequest } from 'next/server'
import { requireSuperAdminApi } from '@/lib/auth/session'
import { resetOwnerPasswordByAdmin } from '@/lib/admin/shops'

export async function POST(request: NextRequest) {
  const auth = await requireSuperAdminApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  if (typeof body.ownerUserId !== 'string' || typeof body.ownerEmail !== 'string') {
    return NextResponse.json(
      { error: 'ownerUserId and ownerEmail are required.' },
      { status: 400 },
    )
  }

  const mode =
    body.mode === 'temporary_password' ? 'temporary_password' : 'recovery_link'

  try {
    const appOrigin =
      process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
    const result = await resetOwnerPasswordByAdmin({
      ownerUserId: body.ownerUserId,
      ownerEmail: body.ownerEmail,
      mode,
      temporaryPassword:
        typeof body.temporaryPassword === 'string' ? body.temporaryPassword : undefined,
      appOrigin,
      actorUserId: auth.ctx.userId,
    })

    return NextResponse.json(result)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reset password.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
