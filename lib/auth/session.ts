import 'server-only'

import { redirect } from 'next/navigation'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { ShopStatus, UserRole } from '@/lib/supabase/database.types'

export interface AuthShopMembership {
  shopId: string
  memberRole: 'owner' | 'staff'
  shop: {
    id: string
    shopCode: string
    name: string
    slug: string
    address: string
    city: string
    state: string
    pincode: string
    contactNumber: string
    operatingHours: string
    logoUrl: string | null
    status: ShopStatus
  }
}

export interface ServerAuthContext {
  userId: string
  email: string | null
  fullName: string
  phoneNumber: string | null
  role: UserRole
  membership: AuthShopMembership | null
}

/**
 * Resolves the authenticated user and their database profile + shop membership
 * strictly on the server using verified Supabase Auth (`getUser()`).
 */
export async function getServerAuthContext(): Promise<ServerAuthContext | null> {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone_number, role')
    .eq('id', user.id)
    .maybeSingle()

  const role: UserRole = profile?.role ?? 'customer'
  const fullName =
    profile?.full_name ||
    (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '') ||
    user.email?.split('@')[0] ||
    'User'

  let membership: AuthShopMembership | null = null

  if (role === 'shop_owner' || role === 'shop_staff') {
    const { data: memberRow } = await supabase
      .from('shop_members')
      .select('shop_id, role')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()

    if (memberRow) {
      // Read the shop (including suspended status) using admin client after verifying user's membership
      // so suspended shop owners receive an accurate suspension state instead of a generic 404.
      const admin = createSupabaseAdminClient()
      const { data: shopRow } = await admin
        .from('shops')
        .select(
          'id, shop_code, name, slug, address, city, state, pincode, contact_number, operating_hours, logo_url, status',
        )
        .eq('id', memberRow.shop_id)
        .maybeSingle()

      if (shopRow) {
        membership = {
          shopId: memberRow.shop_id,
          memberRole: memberRow.role,
          shop: {
            id: shopRow.id,
            shopCode: shopRow.shop_code,
            name: shopRow.name,
            slug: shopRow.slug,
            address: shopRow.address,
            city: shopRow.city,
            state: shopRow.state,
            pincode: shopRow.pincode,
            contactNumber: shopRow.contact_number,
            operatingHours: shopRow.operating_hours,
            logoUrl: shopRow.logo_url,
            status: shopRow.status,
          },
        }
      }
    }
  }

  return {
    userId: user.id,
    email: profile?.email ?? user.email ?? null,
    fullName,
    phoneNumber: profile?.phone_number ?? user.phone ?? null,
    role,
    membership,
  }
}

export async function requireSuperAdminPage(): Promise<ServerAuthContext> {
  const ctx = await getServerAuthContext()
  if (!ctx) {
    redirect('/login?next=/admin&reason=auth_required')
  }
  if (ctx.role !== 'super_admin') {
    if (ctx.role === 'shop_owner' || ctx.role === 'shop_staff') {
      redirect('/dashboard?reason=unauthorized')
    }
    redirect('/login?reason=unauthorized')
  }
  return ctx
}

export async function requireShopOwnerPage(): Promise<
  ServerAuthContext & { membership: AuthShopMembership }
> {
  const ctx = await getServerAuthContext()
  if (!ctx) {
    redirect('/login?next=/dashboard&reason=auth_required')
  }
  if (ctx.role === 'super_admin') {
    redirect('/admin')
  }
  if (ctx.role !== 'shop_owner' && ctx.role !== 'shop_staff') {
    redirect('/login?reason=unauthorized')
  }
  if (!ctx.membership || ctx.membership.shop.status === 'deleted') {
    redirect('/login?reason=no_shop')
  }
  return ctx as ServerAuthContext & { membership: AuthShopMembership }
}

export async function requireSuperAdminApi(): Promise<
  { ok: true; ctx: ServerAuthContext } | { ok: false; status: 401 | 403; error: string }
> {
  const ctx = await getServerAuthContext()
  if (!ctx) {
    return { ok: false, status: 401, error: 'Authentication required.' }
  }
  if (ctx.role !== 'super_admin') {
    return { ok: false, status: 403, error: 'Super Admin privileges required.' }
  }
  return { ok: true, ctx }
}

export async function requireActiveShopApi(): Promise<
  | { ok: true; ctx: ServerAuthContext & { membership: AuthShopMembership } }
  | { ok: false; status: 401 | 403; error: string }
> {
  const ctx = await getServerAuthContext()
  if (!ctx) {
    return { ok: false, status: 401, error: 'Authentication required.' }
  }
  if (ctx.role !== 'shop_owner' && ctx.role !== 'shop_staff') {
    return { ok: false, status: 403, error: 'Shop owner authorization required.' }
  }
  if (!ctx.membership) {
    return { ok: false, status: 403, error: 'No shop membership is assigned to this account.' }
  }
  if (ctx.membership.shop.status !== 'active') {
    return {
      ok: false,
      status: 403,
      error: 'This shop is currently suspended. Contact the platform administrator.',
    }
  }
  return { ok: true, ctx: ctx as ServerAuthContext & { membership: AuthShopMembership } }
}
