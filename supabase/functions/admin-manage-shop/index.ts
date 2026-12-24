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
    const body = await req.json()
    const action = body.action as string

    if (action === 'create') {
      const slugBase = String(body.name ?? 'print-shop')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48)

      const { data: existingSlug } = await adminClient
        .from('shops')
        .select('id')
        .eq('slug', slugBase)
        .maybeSingle()

      const slug = existingSlug
        ? `${slugBase}-${Date.now().toString(36).slice(-4)}`
        : slugBase

      const email = String(body.ownerEmail).trim().toLowerCase()
      const passwordMode = body.passwordSetupMode === 'temporary_password'

      const userResult = passwordMode
        ? await adminClient.auth.admin.createUser({
            email,
            password: String(body.initialPassword),
            email_confirm: true,
            user_metadata: { full_name: String(body.ownerName).trim() },
          })
        : await adminClient.auth.admin.inviteUserByEmail(email, {
            data: { full_name: String(body.ownerName).trim() },
            redirectTo: body.redirectTo,
          })

      if (userResult.error || !userResult.data.user) {
        return new Response(
          JSON.stringify({ error: userResult.error?.message || 'Owner creation failed' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }

      const ownerId = userResult.data.user.id

      const { data: shop, error: shopErr } = await adminClient
        .from('shops')
        .insert({
          name: String(body.name).trim(),
          slug,
          description: body.description ? String(body.description).trim() : null,
          address: String(body.address).trim(),
          city: String(body.city).trim(),
          state: String(body.state).trim(),
          pincode: String(body.pincode).trim(),
          contact_number: String(body.contactNumber).trim(),
          operating_hours: body.operatingHours || 'Mon–Sat · 9:00 AM – 8:30 PM',
          status: 'active',
          created_by: userId,
        })
        .select('*')
        .single()

      if (shopErr || !shop) {
        await adminClient.auth.admin.deleteUser(ownerId)
        return new Response(JSON.stringify({ error: shopErr?.message || 'Shop creation failed' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      await adminClient.from('profiles').upsert({
        id: ownerId,
        full_name: String(body.ownerName).trim(),
        email,
        phone_number: String(body.ownerPhone).trim(),
        role: 'shop_owner',
      })

      await adminClient.from('shop_members').insert({
        shop_id: shop.id,
        user_id: ownerId,
        role: 'owner',
      })

      await adminClient.from('admin_audit_logs').insert({
        actor_user_id: userId,
        action: 'shop.created',
        target_type: 'shop',
        target_id: shop.id,
        details: { shop_name: shop.name, slug: shop.slug, owner_email: email },
      })

      return new Response(JSON.stringify({ shop, ownerUserId: ownerId }), {
        status: 201,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (action === 'set_status') {
      const { shopId, status } = body
      if (status !== 'active' && status !== 'suspended') {
        return new Response(JSON.stringify({ error: 'Invalid shop status' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      const { data: updated, error } = await adminClient
        .from('shops')
        .update({ status })
        .eq('id', shopId)
        .select('*')
        .single()

      if (error || !updated) {
        return new Response(JSON.stringify({ error: error?.message || 'Update failed' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      await adminClient.from('admin_audit_logs').insert({
        actor_user_id: userId,
        action: status === 'suspended' ? 'shop.suspended' : 'shop.reactivated',
        target_type: 'shop',
        target_id: shopId,
        details: { shop_name: updated.name, status },
      })

      return new Response(JSON.stringify({ shop: updated }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ error: 'Unsupported action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
