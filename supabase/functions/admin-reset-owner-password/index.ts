import { corsHeaders, verifySuperAdmin } from '../_shared/auth.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const auth = await verifySuperAdmin(req)
  if (!auth.ok) {
    return new Response(JSON.stringify({ error: auth.error }), {
      status: auth.status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const { adminClient, userId } = auth

  try {
    const { ownerUserId, ownerEmail, mode, temporaryPassword, redirectTo } = await req.json()

    if (!ownerUserId || !ownerEmail) {
      return new Response(JSON.stringify({ error: 'ownerUserId and ownerEmail are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    let actionLink: string | null = null

    if (mode === 'temporary_password') {
      if (!temporaryPassword || String(temporaryPassword).length < 8) {
        return new Response(
          JSON.stringify({ error: 'Temporary password must be at least 8 characters' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }
      const { error } = await adminClient.auth.admin.updateUserById(ownerUserId, {
        password: String(temporaryPassword),
      })
      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    } else {
      const { data, error } = await adminClient.auth.admin.generateLink({
        type: 'recovery',
        email: String(ownerEmail),
        options: { redirectTo },
      })
      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      actionLink = data.properties?.action_link ?? null
    }

    await adminClient.from('admin_audit_logs').insert({
      actor_user_id: userId,
      action: 'owner.password_reset',
      target_type: 'profile',
      target_id: ownerUserId,
      details: { mode: mode ?? 'recovery_link', owner_email: ownerEmail },
    })

    return new Response(JSON.stringify({ ok: true, actionLink }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
