import { NextResponse, type NextRequest } from 'next/server'
import { requireActiveShopApi } from '@/lib/auth/session'
import {
  permanentlyDeleteOrderDocuments,
  purgeShopOrderDocuments,
} from '@/lib/storage/cleanup'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/lib/supabase/database.types'
import { getShopDataClient } from '@/lib/supabase/tenant-db'

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orderNumber: string }> },
) {
  const auth = await requireActiveShopApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { orderNumber } = await context.params
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const shopId = auth.ctx.membership.shopId
  const central = createSupabaseAdminClient()
  const shopDb = await getShopDataClient(shopId)

  const { data: existing, error: findErr } = await shopDb.client
    .from('orders')
    .select('*')
    .eq('shop_id', shopId)
    .eq('order_number', orderNumber)
    .maybeSingle()

  if (findErr || !existing) {
    return NextResponse.json({ error: 'Order not found for your shop.' }, { status: 404 })
  }

  const nowIso = new Date().toISOString()
  const patch: Database['public']['Tables']['orders']['Update'] = {}
  let statusNote: string | null = null

  if (body.action === 'accept' && existing.status === 'new') {
    patch.status = 'accepted'
    patch.accepted_at = nowIso
    patch.machine_name = typeof body.machine === 'string' ? body.machine : 'M1'
    statusNote = `Accepted and assigned to ${patch.machine_name}`
  } else if (body.action === 'reject' && existing.status === 'new') {
    patch.status = 'rejected'
    patch.rejected_at = nowIso
    patch.machine_name = null
    patch.rejection_reason =
      typeof body.reason === 'string' && body.reason.trim()
        ? body.reason.trim().slice(0, 300)
        : 'Rejected by shop'
    statusNote = String(patch.rejection_reason)
  } else if (body.action === 'status') {
    const nextStatus = body.status
    if (
      nextStatus !== 'accepted' &&
      nextStatus !== 'printing' &&
      nextStatus !== 'ready' &&
      nextStatus !== 'completed'
    ) {
      return NextResponse.json({ error: 'Invalid order status.' }, { status: 400 })
    }
    patch.status = nextStatus
    if (!existing.accepted_at) patch.accepted_at = nowIso
    if (nextStatus === 'completed') {
      patch.completed_at = nowIso
      patch.final_amount = existing.estimated_amount
    }
    statusNote = `Status updated to ${nextStatus}`
  } else if (body.action === 'machine' && typeof body.machine === 'string') {
    patch.machine_name = body.machine
  } else if (body.action === 'toggle_priority') {
    patch.priority = existing.priority === 'urgent' ? 'normal' : 'urgent'
  } else if (
    body.action === 'payment' &&
    (body.payment === 'paid' || body.payment === 'unpaid')
  ) {
    patch.payment_status = body.payment
  } else {
    return NextResponse.json({ error: 'Unsupported order update action.' }, { status: 400 })
  }

  const { data: updated, error: updErr } = await shopDb.client
    .from('orders')
    .update(patch)
    .eq('id', existing.id)
    .eq('shop_id', shopId)
    .select('*')
    .single()

  if (updErr || !updated) {
    return NextResponse.json(
      { error: updErr?.message || 'Failed to update order.' },
      { status: 500 },
    )
  }

  const sideEffects: PromiseLike<unknown>[] = []
  if (typeof patch.status === 'string' && patch.status !== existing.status) {
    sideEffects.push(
      shopDb.client.from('order_status_history').insert({
        order_id: existing.id,
        shop_id: shopId,
        from_status: existing.status,
        to_status: patch.status,
        changed_by: auth.ctx.userId,
        note: statusNote,
      }),
    )
    sideEffects.push(
      shopDb.client.from('notifications').insert({
        shop_id: shopId,
        order_id: existing.id,
        audience: 'customer',
        channel: 'in_app',
        title: `Order ${existing.order_number} ${patch.status}`,
        body: statusNote || `Your order status is now ${patch.status}.`,
      }),
    )
    // Sync status in central routing index
    sideEffects.push(
      central
        .from('order_routing_index')
        .update({
          status: patch.status,
          estimated_amount: updated.final_amount ?? updated.estimated_amount,
        })
        .eq('order_number', existing.order_number),
    )
  }

  if (body.action === 'payment' && body.payment === 'paid') {
    sideEffects.push(
      shopDb.client.from('payments').insert({
        order_id: existing.id,
        shop_id: shopId,
        amount: existing.final_amount ?? existing.estimated_amount,
        method: 'counter',
        status: 'paid',
        paid_at: nowIso,
        recorded_by: auth.ctx.userId,
      }),
    )
  }

  await Promise.all(sideEffects)

  // Retention / permanent file scheduling using Central shop_settings
  if (patch.status === 'completed' || patch.status === 'rejected') {
    const { data: settingsRow } = await central
      .from('shop_settings')
      .select('retention_days, immediate_deletion')
      .eq('shop_id', shopId)
      .maybeSingle()

    const retentionDays = Number(settingsRow?.retention_days ?? 7)
    const immediate = Boolean(settingsRow?.immediate_deletion) || retentionDays === 0

    if (immediate) {
      const { data: orderDocs } = await shopDb.client
        .from('order_documents')
        .select('id, order_id, storage_path, file_size')
        .eq('order_id', existing.id)
        .eq('shop_id', shopId)
        .is('deleted_at', null)

      await permanentlyDeleteOrderDocuments(shopDb.client, orderDocs ?? [])
    } else {
      const delayMs =
        patch.status === 'completed'
          ? retentionDays * 24 * 60 * 60 * 1000
          : 24 * 60 * 60 * 1000
      const scheduledAt = new Date(Date.now() + delayMs).toISOString()

      await shopDb.client
        .from('order_documents')
        .update({
          deletion_scheduled_at: scheduledAt,
          deletion_status: 'scheduled',
        })
        .eq('order_id', existing.id)
        .eq('shop_id', shopId)
        .is('deleted_at', null)
    }

    await purgeShopOrderDocuments({ admin: shopDb.client, shopId, mode: 'expired' }).catch(
      () => null,
    )
  }

  return NextResponse.json({ ok: true, order: updated })
}
