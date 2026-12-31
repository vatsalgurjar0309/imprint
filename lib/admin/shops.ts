import 'server-only'

import { encryptSecret } from '@/lib/crypto/secrets'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { ShopStatus } from '@/lib/supabase/database.types'
import { testShopDatabaseConnection } from '@/lib/supabase/tenant-db'

export interface CreateShopInput {
  name: string
  ownerName: string
  ownerEmail: string
  ownerPhone: string
  address: string
  city: string
  state: string
  pincode: string
  contactNumber: string
  operatingHours?: string
  description?: string
  logoUrl?: string
  passwordSetupMode: 'invite' | 'temporary_password'
  initialPassword?: string
  appOrigin: string
  dedicatedDatabase?: {
    supabaseUrl: string
    publishableKey?: string
    serviceRoleKey: string
    storageQuotaMb?: number
  }
}

export interface UpdateShopInput {
  name?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  contactNumber?: string
  operatingHours?: string
  description?: string | null
  logoUrl?: string | null
}

export function slugifyShopName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return base || 'print-shop'
}

async function generateUniqueSlug(name: string): Promise<string> {
  const admin = createSupabaseAdminClient()
  const base = slugifyShopName(name)

  const { data: exact } = await admin
    .from('shops')
    .select('id')
    .eq('slug', base)
    .maybeSingle()

  if (!exact) return base

  for (let i = 2; i <= 25; i++) {
    const candidate = `${base}-${i}`
    const { data: existing } = await admin
      .from('shops')
      .select('id')
      .eq('slug', candidate)
      .maybeSingle()
    if (!existing) return candidate
  }

  return `${base}-${Date.now().toString(36).slice(-5)}`
}

export async function createShopWithOwner(
  input: CreateShopInput,
  actorUserId: string,
) {
  const admin = createSupabaseAdminClient()
  const email = input.ownerEmail.trim().toLowerCase()
  const slug = await generateUniqueSlug(input.name)
  const redirectTo = `${input.appOrigin}/auth/callback?next=/auth/reset-password`

  // Check if an existing Auth user already uses this email
  const { data: existingUsers, error: listErr } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  })
  if (listErr) {
    throw new Error(`Unable to inspect existing auth accounts: ${listErr.message}`)
  }

  const matchedUser = existingUsers.users.find(
    (u) => u.email?.toLowerCase() === email,
  )

  if (matchedUser) {
    const { data: existingProfile } = await admin
      .from('profiles')
      .select('role')
      .eq('id', matchedUser.id)
      .maybeSingle()
    if (existingProfile?.role === 'super_admin') {
      throw new Error('Cannot assign a Super Admin account as a shop owner.')
    }
  }

  let ownerUserId = matchedUser?.id ?? null
  let createdNewAuthUser = false
  let setupActionLink: string | null = null

  if (!ownerUserId) {
    if (input.passwordSetupMode === 'temporary_password') {
      if (!input.initialPassword || input.initialPassword.length < 8) {
        throw new Error('Initial password must be at least 8 characters long.')
      }

      const { data: createdUser, error: createErr } = await admin.auth.admin.createUser({
        email,
        password: input.initialPassword,
        email_confirm: true,
        user_metadata: {
          full_name: input.ownerName.trim(),
        },
      })
      if (createErr || !createdUser.user) {
        throw new Error(createErr?.message || 'Failed to create shop owner auth account.')
      }
      ownerUserId = createdUser.user.id
      createdNewAuthUser = true
    } else {
      const { data: invited, error: inviteErr } =
        await admin.auth.admin.inviteUserByEmail(email, {
          data: { full_name: input.ownerName.trim() },
          redirectTo,
        })

      if (inviteErr || !invited.user) {
        // Fallback: create confirmed user + generate a one-time recovery link if SMTP is unavailable
        const { data: generated, error: genErr } = await admin.auth.admin.generateLink({
          type: 'invite',
          email,
          options: {
            data: { full_name: input.ownerName.trim() },
            redirectTo,
          },
        })

        if (genErr || !generated.user) {
          throw new Error(
            inviteErr?.message || genErr?.message || 'Failed to invite shop owner.',
          )
        }
        ownerUserId = generated.user.id
        createdNewAuthUser = true
        setupActionLink = generated.properties?.action_link ?? null
      } else {
        ownerUserId = invited.user.id
        createdNewAuthUser = true
      }
    }
  }

  // Create shop record (trigger initializes shop_settings, shop_pricing, and shop_machines)
  const { data: shop, error: shopErr } = await admin
    .from('shops')
    .insert({
      name: input.name.trim(),
      slug,
      description: input.description?.trim() || null,
      address: input.address.trim(),
      city: input.city.trim(),
      state: input.state.trim(),
      pincode: input.pincode.trim(),
      contact_number: input.contactNumber.trim(),
      operating_hours: input.operatingHours?.trim() || 'Mon–Sat · 9:00 AM – 8:30 PM',
      logo_url: input.logoUrl?.trim() || null,
      status: 'active',
      created_by: actorUserId,
    })
    .select('*')
    .single()

  if (shopErr || !shop) {
    if (createdNewAuthUser && ownerUserId) {
      await admin.auth.admin.deleteUser(ownerUserId)
    }
    throw new Error(shopErr?.message || 'Failed to create shop record.')
  }

  try {
    // Elevate profile role to shop_owner (service_role bypasses self-escalation guard)
    const { error: profileErr } = await admin.from('profiles').upsert({
      id: ownerUserId,
      full_name: input.ownerName.trim(),
      email,
      phone_number: input.ownerPhone.trim(),
      role: 'shop_owner',
    })
    if (profileErr) throw new Error(profileErr.message)

    // Assign owner membership to this shop
    const { error: memberErr } = await admin.from('shop_members').insert({
      shop_id: shop.id,
      user_id: ownerUserId,
      role: 'owner',
    })
    if (memberErr) throw new Error(memberErr.message)

    // Optionally wire dedicated shop Supabase database if supplied during creation
    if (
      input.dedicatedDatabase?.supabaseUrl &&
      input.dedicatedDatabase?.serviceRoleKey
    ) {
      const cleanKey = input.dedicatedDatabase.serviceRoleKey.trim()
      const testRes = await testShopDatabaseConnection(
        input.dedicatedDatabase.supabaseUrl,
        cleanKey,
      )
      if (!testRes.ok) {
        throw new Error(`Dedicated Supabase check failed: ${testRes.message}`)
      }
      await admin.from('shop_databases').upsert({
        shop_id: shop.id,
        supabase_url: testRes.normalizedUrl,
        publishable_key: (input.dedicatedDatabase.publishableKey ?? '').trim(),
        service_role_key_enc: encryptSecret(cleanKey),
        key_last4: cleanKey.slice(-4),
        is_active: true,
        last_verified_at: new Date().toISOString(),
        last_error: null,
      })
      if (input.dedicatedDatabase.storageQuotaMb) {
        await admin
          .from('shop_settings')
          .update({
            storage_quota_mb: Math.min(
              1048576,
              Math.max(100, Math.round(input.dedicatedDatabase.storageQuotaMb)),
            ),
          } as never)
          .eq('shop_id', shop.id)
      }
    }

    // Audit log
    await admin.from('admin_audit_logs').insert([
      {
        actor_user_id: actorUserId,
        action: 'shop.created',
        target_type: 'shop',
        target_id: shop.id,
        details: {
          shop_name: shop.name,
          shop_code: shop.shop_code,
          slug: shop.slug,
        },
      },
      {
        actor_user_id: actorUserId,
        action: 'owner.created',
        target_type: 'profile',
        target_id: ownerUserId,
        details: {
          shop_id: shop.id,
          owner_email: email,
          setup_mode: input.passwordSetupMode,
          reused_existing_auth: !createdNewAuthUser,
        },
      },
    ])

    return {
      shop,
      ownerUserId,
      setupActionLink,
      publicUrl: `${input.appOrigin}/shop/${shop.slug}`,
    }
  } catch (err) {
    // Roll back partial shop/user creation cleanly
    await admin.from('shops').delete().eq('id', shop.id)
    if (createdNewAuthUser && ownerUserId) {
      await admin.auth.admin.deleteUser(ownerUserId)
    }
    throw err
  }
}

export async function updateShopByAdmin(
  shopId: string,
  patch: UpdateShopInput,
  actorUserId: string,
) {
  const admin = createSupabaseAdminClient()

  const { data: updated, error } = await admin
    .from('shops')
    .update({
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.address !== undefined ? { address: patch.address.trim() } : {}),
      ...(patch.city !== undefined ? { city: patch.city.trim() } : {}),
      ...(patch.state !== undefined ? { state: patch.state.trim() } : {}),
      ...(patch.pincode !== undefined ? { pincode: patch.pincode.trim() } : {}),
      ...(patch.contactNumber !== undefined
        ? { contact_number: patch.contactNumber.trim() }
        : {}),
      ...(patch.operatingHours !== undefined
        ? { operating_hours: patch.operatingHours.trim() }
        : {}),
      ...(patch.description !== undefined
        ? { description: patch.description ? patch.description.trim() : null }
        : {}),
      ...(patch.logoUrl !== undefined
        ? { logo_url: patch.logoUrl ? patch.logoUrl.trim() : null }
        : {}),
    })
    .eq('id', shopId)
    .select('*')
    .single()

  if (error || !updated) {
    throw new Error(error?.message || 'Shop not found or could not be updated.')
  }

  await admin.from('admin_audit_logs').insert({
    actor_user_id: actorUserId,
    action: 'shop.settings_updated',
    target_type: 'shop',
    target_id: shopId,
    details: { fields: Object.keys(patch) },
  })

  return updated
}

export async function setShopStatusByAdmin(
  shopId: string,
  status: Extract<ShopStatus, 'active' | 'suspended'>,
  actorUserId: string,
) {
  const admin = createSupabaseAdminClient()
  const { data: updated, error } = await admin
    .from('shops')
    .update({ status })
    .eq('id', shopId)
    .select('*')
    .single()

  if (error || !updated) {
    throw new Error(error?.message || 'Unable to update shop status.')
  }

  await admin.from('admin_audit_logs').insert({
    actor_user_id: actorUserId,
    action: status === 'suspended' ? 'shop.suspended' : 'shop.reactivated',
    target_type: 'shop',
    target_id: shopId,
    details: { shop_name: updated.name, status },
  })

  return updated
}

export async function deleteShopSafelyByAdmin(shopId: string, actorUserId: string) {
  const admin = createSupabaseAdminClient()

  const [{ data: shop }, { count: orderCount }] = await Promise.all([
    admin.from('shops').select('id, name, shop_code, status').eq('id', shopId).maybeSingle(),
    admin.from('orders').select('id', { count: 'exact', head: true }).eq('shop_id', shopId),
  ])

  if (!shop) {
    throw new Error('Shop not found.')
  }

  if ((orderCount ?? 0) > 0) {
    // Safeguard: preserve historical orders; suspend/soft-archive instead of deleting
    throw new Error(
      `Cannot permanently delete "${shop.name}" because it has ${orderCount} historical order(s). Suspend the shop instead to preserve order and audit records.`,
    )
  }

  const { error: delErr } = await admin.from('shops').delete().eq('id', shopId)
  if (delErr) {
    throw new Error(delErr.message)
  }

  await admin.from('admin_audit_logs').insert({
    actor_user_id: actorUserId,
    action: 'shop.deleted',
    target_type: 'shop',
    target_id: shopId,
    details: { shop_name: shop.name, shop_code: shop.shop_code },
  })

  return { deleted: true }
}

export async function resetOwnerPasswordByAdmin(params: {
  ownerUserId: string
  ownerEmail: string
  mode: 'recovery_link' | 'temporary_password'
  temporaryPassword?: string
  appOrigin: string
  actorUserId: string
}) {
  const admin = createSupabaseAdminClient()
  const { data: targetProfile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', params.ownerUserId)
    .maybeSingle()

  if (targetProfile?.role === 'super_admin') {
    throw new Error('Cannot modify a Super Admin password from shop owner management.')
  }

  const redirectTo = `${params.appOrigin}/auth/callback?next=/auth/reset-password`

  if (params.mode === 'temporary_password') {
    if (!params.temporaryPassword || params.temporaryPassword.length < 8) {
      throw new Error('Temporary password must be at least 8 characters long.')
    }
    const { error } = await admin.auth.admin.updateUserById(params.ownerUserId, {
      password: params.temporaryPassword,
    })
    if (error) throw new Error(error.message)

    await admin.from('admin_audit_logs').insert({
      actor_user_id: params.actorUserId,
      action: 'owner.password_reset',
      target_type: 'profile',
      target_id: params.ownerUserId,
      details: { mode: 'temporary_password', owner_email: params.ownerEmail },
    })

    return { mode: 'temporary_password' as const, actionLink: null }
  }

  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: 'recovery',
    email: params.ownerEmail,
    options: { redirectTo },
  })
  if (linkErr) {
    throw new Error(linkErr.message)
  }

  await admin.from('admin_audit_logs').insert({
    actor_user_id: params.actorUserId,
    action: 'owner.password_reset',
    target_type: 'profile',
    target_id: params.ownerUserId,
    details: { mode: 'recovery_link', owner_email: params.ownerEmail },
  })

  return {
    mode: 'recovery_link' as const,
    actionLink: linkData.properties?.action_link ?? null,
  }
}
