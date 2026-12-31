import 'server-only'

import crypto from 'node:crypto'
import { cookies } from 'next/headers'
import { normalizePhone } from '@/lib/format'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

const COOKIE_NAME = 'imprint_customer_session'
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 days

export interface CustomerSessionPayload {
  customerId: string
  phone: string
  name: string
  phoneVerified: boolean
  presenceShopIds?: string[]
  exp: number
}

function getSigningSecret(): string {
  const secret =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.CRON_SECRET
  if (!secret) {
    throw new Error('Missing server signing secret for customer session.')
  }
  return secret
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url')
}

export function encodeCustomerSessionToken(payload: CustomerSessionPayload): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = signPayload(payloadB64)
  return `${payloadB64}.${sig}`
}

export function decodeCustomerSessionToken(token: string): CustomerSessionPayload | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [payloadB64, sig] = parts
  if (!payloadB64 || !sig) return null

  try {
    const expectedSig = signPayload(payloadB64)
    const sigBuf = Buffer.from(sig, 'utf8')
    const expectedBuf = Buffer.from(expectedSig, 'utf8')
    if (sigBuf.length !== expectedBuf.length) return null
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null

    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    ) as CustomerSessionPayload

    if (!parsed.customerId || !parsed.phone || !parsed.exp) return null
    if (Date.now() > parsed.exp) return null
    return parsed
  } catch {
    return null
  }
}

export async function getCustomerSession(): Promise<CustomerSessionPayload | null> {
  // 1. Check signed HTTP-only customer cookie first
  try {
    const cookieStore = await cookies()
    const raw = cookieStore.get(COOKIE_NAME)?.value
    if (raw) {
      const decoded = decodeCustomerSessionToken(raw)
      if (decoded) return decoded
    }
  } catch {
    // ignore cookie errors outside request context
  }

  // 2. Fallback: check verified Supabase Phone Auth user if present
  try {
    const supabase = await createSupabaseServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user?.phone) {
      const phone = normalizePhone(user.phone)
      if (phone.length === 10) {
        const admin = createSupabaseAdminClient()
        const { data: customer } = await admin
          .from('customers')
          .select('id, full_name, phone_number, phone_verified')
          .eq('phone_number', phone)
          .maybeSingle()

        if (customer) {
          return {
            customerId: customer.id,
            phone: customer.phone_number,
            name: customer.full_name,
            phoneVerified: customer.phone_verified,
            exp: Date.now() + SESSION_TTL_SECONDS * 1000,
          }
        }
      }
    }
  } catch {
    // ignore
  }

  return null
}

export function buildCustomerSessionCookieOptions(maxAge = SESSION_TTL_SECONDS) {
  return {
    name: COOKIE_NAME,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  }
}

export const CUSTOMER_SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000
