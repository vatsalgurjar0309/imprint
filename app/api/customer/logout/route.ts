import { NextResponse } from 'next/server'
import { buildCustomerSessionCookieOptions } from '@/lib/auth/customer-session'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function POST() {
  try {
    const supabase = await createSupabaseServerClient()
    await supabase.auth.signOut()
  } catch {
    // ignore if no supabase auth session
  }

  const response = NextResponse.json({ ok: true })
  const cookieOpts = buildCustomerSessionCookieOptions(0)
  response.cookies.set(cookieOpts.name, '', cookieOpts)
  return response
}
