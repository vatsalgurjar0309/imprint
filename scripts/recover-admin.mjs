#!/usr/bin/env node
/**
 * Local-only Super Admin recovery utility.
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local
 * so you never lose access to your Super Admin account or need to create duplicates.
 *
 * Usage:
 *   node scripts/recover-admin.mjs list
 *   node scripts/recover-admin.mjs reset <email> <new-password-min-8-chars>
 */

import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local')
  if (!fs.existsSync(envPath)) {
    throw new Error('.env.local not found in the project root.')
  }
  const env = {}
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const idx = line.indexOf('=')
    if (idx <= 0) continue
    const key = line.slice(0, idx).trim()
    const val = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '')
    env[key] = val
  }
  return env
}

async function main() {
  const [command, emailArg, passwordArg] = process.argv.slice(2)
  const env = loadEnvLocal()

  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_PROJECT_URL
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local.')
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  if (!command || command === 'list') {
    const { data: profiles, error } = await admin
      .from('profiles')
      .select('id, email, full_name, role, created_at')
      .eq('role', 'super_admin')
      .order('created_at', { ascending: true })

    if (error) throw new Error(error.message)
    console.log('Active Super Admin accounts in Central Supabase:')
    for (const p of profiles ?? []) {
      console.log(`- ${p.email} (id: ${p.id}, created: ${p.created_at})`)
    }
    return
  }

  if (command === 'reset') {
    const email = (emailArg || '').trim().toLowerCase()
    const newPassword = passwordArg || ''
    if (!email || newPassword.length < 8) {
      throw new Error('Usage: node scripts/recover-admin.mjs reset <email> <password-min-8-chars>')
    }

    const { data: userList, error: listErr } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    })
    if (listErr) throw new Error(listErr.message)

    const user = (userList?.users ?? []).find(
      (u) => u.email?.toLowerCase() === email,
    )
    if (!user) {
      throw new Error(`No Supabase Auth user found with email: ${email}`)
    }

    const { data: profile } = await admin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()

    if (profile?.role !== 'super_admin') {
      throw new Error(`Refusing reset: ${email} has role "${profile?.role ?? 'none'}", not super_admin.`)
    }

    const { error: updateErr } = await admin.auth.admin.updateUserById(user.id, {
      password: newPassword,
      email_confirm: true,
    })
    if (updateErr) throw new Error(updateErr.message)

    console.log(`Super Admin password updated successfully for ${email}.`)
    return
  }

  throw new Error(`Unknown command "${command}". Use "list" or "reset <email> <new-password>".`)
}

main().catch((err) => {
  console.error('Error:', err.message)
  process.exit(1)
})
