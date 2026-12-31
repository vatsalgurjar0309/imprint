import { NextResponse, type NextRequest } from 'next/server'
import { requireSuperAdminApi } from '@/lib/auth/session'
import { decryptSecret, encryptSecret } from '@/lib/crypto/secrets'
import { getShopStorageUsage } from '@/lib/storage/stats'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { testShopDatabaseConnection } from '@/lib/supabase/tenant-db'

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSuperAdminApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id: shopId } = await context.params
  const central = createSupabaseAdminClient()

  const [{ data: dbRow }, storageStats] = await Promise.all([
    central
      .from('shop_databases')
      .select('supabase_url, publishable_key, key_last4, is_active, last_verified_at, last_error')
      .eq('shop_id', shopId)
      .maybeSingle(),
    getShopStorageUsage(shopId),
  ])

  return NextResponse.json({
    connection: dbRow
      ? {
          supabaseUrl: dbRow.supabase_url,
          publishableKey: dbRow.publishable_key,
          keyLast4: dbRow.key_last4,
          isActive: dbRow.is_active,
          lastVerifiedAt: dbRow.last_verified_at,
          lastError: dbRow.last_error,
        }
      : null,
    storageStats,
  })
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSuperAdminApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id: shopId } = await context.params
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const action =
    body.action === 'test' || body.action === 'update_quota' ? body.action : 'save'
  const central = createSupabaseAdminClient()

  if (action === 'update_quota') {
    const quotaMb = Math.round(Number(body.storageQuotaMb ?? 1024))
    if (!Number.isFinite(quotaMb) || quotaMb < 100 || quotaMb > 1048576) {
      return NextResponse.json(
        { error: 'Storage quota must be between 100 MB and 1,048,576 MB.' },
        { status: 400 },
      )
    }

    const { error } = await central
      .from('shop_settings')
      .update({ storage_quota_mb: quotaMb } as never)
      .eq('shop_id', shopId)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    await central.from('admin_audit_logs').insert({
      actor_user_id: auth.ctx.userId,
      action: 'shop.storage_quota_updated',
      target_type: 'shop',
      target_id: shopId,
      details: { storage_quota_mb: quotaMb },
    })

    const storageStats = await getShopStorageUsage(shopId)
    return NextResponse.json({ ok: true, storageStats })
  }

  const supabaseUrl =
    typeof body.supabaseUrl === 'string' ? body.supabaseUrl.trim().replace(/\/+$/, '') : ''
  const publishableKey =
    typeof body.publishableKey === 'string' ? body.publishableKey.trim() : ''
  let serviceRoleKey =
    typeof body.serviceRoleKey === 'string' ? body.serviceRoleKey.trim() : ''

  if (!supabaseUrl) {
    return NextResponse.json(
      { error: 'Supabase Project URL is required.' },
      { status: 400 },
    )
  }

  // Allow reusing previously encrypted service_role key if editing URL/quota only
  if (!serviceRoleKey) {
    const { data: existing } = await central
      .from('shop_databases')
      .select('service_role_key_enc')
      .eq('shop_id', shopId)
      .maybeSingle()

    if (existing?.service_role_key_enc) {
      serviceRoleKey = decryptSecret(existing.service_role_key_enc)
    }
  }

  if (!serviceRoleKey) {
    return NextResponse.json(
      { error: 'Supabase Secret / Service Role Key is required.' },
      { status: 400 },
    )
  }

  const testResult = await testShopDatabaseConnection(supabaseUrl, serviceRoleKey)
  if (action === 'test') {
    return NextResponse.json(testResult, { status: testResult.ok ? 200 : 400 })
  }

  if (!testResult.ok) {
    return NextResponse.json({ error: testResult.message, testResult }, { status: 400 })
  }

  const encryptedKey = encryptSecret(serviceRoleKey)
  const keyLast4 = serviceRoleKey.slice(-4)
  const nowIso = new Date().toISOString()

  const { error: upsertErr } = await central.from('shop_databases').upsert({
    shop_id: shopId,
    supabase_url: testResult.normalizedUrl,
    publishable_key: publishableKey,
    service_role_key_enc: encryptedKey,
    key_last4: keyLast4,
    is_active: true,
    last_verified_at: nowIso,
    last_error: null,
  })

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 500 })
  }

  if (typeof body.storageQuotaMb === 'number') {
    const quotaMb = Math.min(1048576, Math.max(100, Math.round(body.storageQuotaMb)))
    await central
      .from('shop_settings')
      .update({ storage_quota_mb: quotaMb } as never)
      .eq('shop_id', shopId)
  }

  await central.from('admin_audit_logs').insert({
    actor_user_id: auth.ctx.userId,
    action: 'shop.database_connected',
    target_type: 'shop',
    target_id: shopId,
    details: { supabase_url: supabaseUrl, key_last4: keyLast4 },
  })

  const storageStats = await getShopStorageUsage(shopId)
  return NextResponse.json({
    ok: true,
    message: testResult.message,
    connection: {
      supabaseUrl,
      publishableKey,
      keyLast4,
      isActive: true,
      lastVerifiedAt: nowIso,
      lastError: null,
    },
    storageStats,
  })
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSuperAdminApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id: shopId } = await context.params
  const central = createSupabaseAdminClient()

  const { error } = await central
    .from('shop_databases')
    .delete()
    .eq('shop_id', shopId)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  await central.from('admin_audit_logs').insert({
    actor_user_id: auth.ctx.userId,
    action: 'shop.database_disconnected',
    target_type: 'shop',
    target_id: shopId,
    details: {},
  })

  const storageStats = await getShopStorageUsage(shopId)
  return NextResponse.json({ ok: true, storageStats })
}
