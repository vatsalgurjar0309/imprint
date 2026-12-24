import { NextResponse, type NextRequest } from 'next/server'
import { getCustomerSession } from '@/lib/auth/customer-session'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCustomerSession()
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }

  const { id } = await context.params
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name) {
    return NextResponse.json({ error: 'Document name cannot be empty.' }, { status: 400 })
  }

  const admin = createSupabaseAdminClient()
  const { data: updated, error } = await admin
    .from('customer_documents')
    .update({ original_filename: name })
    .eq('id', id)
    .eq('customer_id', session.customerId)
    .select('id, original_filename')
    .maybeSingle()

  if (error || !updated) {
    return NextResponse.json({ error: 'Vault document not found.' }, { status: 404 })
  }

  return NextResponse.json({ ok: true, id: updated.id, name: updated.original_filename })
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCustomerSession()
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }

  const { id } = await context.params
  const admin = createSupabaseAdminClient()

  const { data: doc } = await admin
    .from('customer_documents')
    .select('id, storage_path')
    .eq('id', id)
    .eq('customer_id', session.customerId)
    .maybeSingle()

  if (!doc) {
    return NextResponse.json({ error: 'Vault document not found.' }, { status: 404 })
  }

  await admin.storage.from('customer-vault').remove([doc.storage_path])
  await admin
    .from('customer_documents')
    .delete()
    .eq('id', id)
    .eq('customer_id', session.customerId)

  return NextResponse.json({ ok: true })
}
