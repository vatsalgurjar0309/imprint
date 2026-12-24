import { NextResponse } from 'next/server'
import { getServerAuthContext } from '@/lib/auth/session'

export async function GET() {
  try {
    const ctx = await getServerAuthContext()
    if (!ctx) {
      return NextResponse.json({ authenticated: false }, { status: 401 })
    }

    return NextResponse.json({
      authenticated: true,
      userId: ctx.userId,
      email: ctx.email,
      fullName: ctx.fullName,
      role: ctx.role,
      membership: ctx.membership
        ? {
            shopId: ctx.membership.shopId,
            memberRole: ctx.membership.memberRole,
            shopName: ctx.membership.shop.name,
            shopSlug: ctx.membership.shop.slug,
            shopStatus: ctx.membership.shop.status,
          }
        : null,
    })
  } catch (err) {
    console.error('session-status error:', err)
    return NextResponse.json(
      { authenticated: false, error: 'Failed to verify session.' },
      { status: 500 },
    )
  }
}
