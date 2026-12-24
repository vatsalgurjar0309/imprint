import { NextResponse, type NextRequest } from 'next/server'
import { requireSuperAdminApi } from '@/lib/auth/session'
import {
  deleteShopSafelyByAdmin,
  setShopStatusByAdmin,
  updateShopByAdmin,
} from '@/lib/admin/shops'

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSuperAdminApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id } = await context.params
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  try {
    if (body.status === 'active' || body.status === 'suspended') {
      const updated = await setShopStatusByAdmin(id, body.status, auth.ctx.userId)
      return NextResponse.json({ shop: updated })
    }

    const updated = await updateShopByAdmin(
      id,
      {
        ...(typeof body.name === 'string' ? { name: body.name } : {}),
        ...(typeof body.address === 'string' ? { address: body.address } : {}),
        ...(typeof body.city === 'string' ? { city: body.city } : {}),
        ...(typeof body.state === 'string' ? { state: body.state } : {}),
        ...(typeof body.pincode === 'string' ? { pincode: body.pincode } : {}),
        ...(typeof body.contactNumber === 'string'
          ? { contactNumber: body.contactNumber }
          : {}),
        ...(typeof body.operatingHours === 'string'
          ? { operatingHours: body.operatingHours }
          : {}),
        ...(body.description === null || typeof body.description === 'string'
          ? { description: body.description }
          : {}),
        ...(body.logoUrl === null || typeof body.logoUrl === 'string'
          ? { logoUrl: body.logoUrl }
          : {}),
      },
      auth.ctx.userId,
    )

    return NextResponse.json({ shop: updated })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to update shop.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSuperAdminApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id } = await context.params
  try {
    const result = await deleteShopSafelyByAdmin(id, auth.ctx.userId)
    return NextResponse.json(result)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to delete shop.'
    return NextResponse.json({ error: message }, { status: 409 })
  }
}
