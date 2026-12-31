import { NextResponse, type NextRequest } from 'next/server'
import { requireSuperAdminApi } from '@/lib/auth/session'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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

  const admin = createSupabaseAdminClient()
  const action = body.action

  if (action === 'create') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const fullName =
      typeof body.fullName === 'string' ? body.fullName.trim() : ''
    const password = typeof body.password === 'string' ? body.password : ''

    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
    }
    if (fullName.length < 2) {
      return NextResponse.json(
        { error: 'Enter the administrator full name.' },
        { status: 400 },
      )
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters long.' },
        { status: 400 },
      )
    }

    const { data: userList, error: listErr } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    })
    if (listErr) {
      return NextResponse.json(
        { error: `Unable to inspect auth accounts: ${listErr.message}` },
        { status: 500 },
      )
    }

    const existing = (userList?.users ?? []).find(
      (u) => u.email?.toLowerCase() === email,
    )
    if (existing) {
      const { data: existingProfile } = await admin
        .from('profiles')
        .select('role')
        .eq('id', existing.id)
        .maybeSingle()

      if (existingProfile?.role === 'super_admin') {
        return NextResponse.json(
          { error: `${email} is already a Super Admin account.` },
          { status: 409 },
        )
      }
      return NextResponse.json(
        {
          error: `${email} already belongs to a non-admin account. Use a dedicated email for each Super Admin.`,
        },
        { status: 409 },
      )
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    })

    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message || 'Failed to create Super Admin user.' },
        { status: 400 },
      )
    }

    const { error: profileErr } = await admin.from('profiles').upsert({
      id: created.user.id,
      email,
      full_name: fullName,
      role: 'super_admin',
    })

    if (profileErr) {
      await admin.auth.admin.deleteUser(created.user.id)
      return NextResponse.json({ error: profileErr.message }, { status: 500 })
    }

    await admin.from('admin_audit_logs').insert({
      actor_user_id: auth.ctx.userId,
      action: 'admin.created',
      target_type: 'profile',
      target_id: created.user.id,
      details: { email, full_name: fullName },
    })

    return NextResponse.json(
      {
        admin: {
          id: created.user.id,
          email,
          fullName,
          createdAt: created.user.created_at,
        },
      },
      { status: 201 },
    )
  }

  if (action === 'reset_password') {
    const userId = typeof body.userId === 'string' ? body.userId.trim() : ''
    const newPassword =
      typeof body.newPassword === 'string' ? body.newPassword : ''

    if (!userId) {
      return NextResponse.json({ error: 'Target admin userId is required.' }, { status: 400 })
    }
    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: 'New password must be at least 8 characters long.' },
        { status: 400 },
      )
    }

    const { data: targetProfile, error: profErr } = await admin
      .from('profiles')
      .select('id, email, role')
      .eq('id', userId)
      .maybeSingle()

    if (profErr || !targetProfile) {
      return NextResponse.json({ error: 'Admin account not found.' }, { status: 404 })
    }
    if (targetProfile.role !== 'super_admin') {
      return NextResponse.json(
        { error: 'Only Super Admin accounts can be updated from this endpoint.' },
        { status: 403 },
      )
    }

    const { error: updateErr } = await admin.auth.admin.updateUserById(userId, {
      password: newPassword,
      email_confirm: true,
    })

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 400 })
    }

    await admin.from('admin_audit_logs').insert({
      actor_user_id: auth.ctx.userId,
      action: 'admin.password_reset',
      target_type: 'profile',
      target_id: userId,
      details: { email: targetProfile.email },
    })

    return NextResponse.json({ ok: true, email: targetProfile.email })
  }

  return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 })
}
