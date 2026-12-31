import 'server-only'

import crypto from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { decryptSecret } from '@/lib/crypto/secrets'
import { createSupabaseAdminClient } from './admin'
import type { Database } from './database.types'

export type ShopDbMode = 'dedicated' | 'central'

export interface ResolvedShopDatabase {
  mode: ShopDbMode
  shopId: string
  supabaseUrl: string
  publishableKey: string
  client: SupabaseClient<Database>
  lastVerifiedAt: string | null
  lastError: string | null
}

/**
 * Normalizes a Supabase Project URL. If an admin accidentally pasted a Supabase
 * dashboard URL (e.g. `https://supabase.com/dashboard/project/<ref>`), converts it
 * to `https://<ref>.supabase.co`.
 */
export function normalizeSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '')
  const dashMatch = trimmed.match(
    /^https?:\/\/(?:app\.)?supabase\.com\/(?:dashboard\/)?project\/([a-z0-9]+)/i,
  )
  if (dashMatch?.[1]) {
    return `https://${dashMatch[1]}.supabase.co`
  }
  // Strip accidental `/rest/v1` suffix if pasted
  return trimmed.replace(/\/rest\/v1$/i, '')
}

function isWrongPublicKeyForSecretField(key: string): boolean {
  const trimmed = key.trim()
  if (trimmed.startsWith('sb_publishable_')) return true
  const parts = trimmed.split('.')
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(
        Buffer.from(parts[1], 'base64url').toString('utf8'),
      ) as { role?: string }
      if (payload.role === 'anon') return true
    } catch {
      // not a JWT
    }
  }
  return false
}

/**
 * Resolves the Supabase client for a shop's operational data & files
 * (customers, orders, order_documents, payments, `order-documents` bucket).
 * Uses the shop's encrypted dedicated Supabase when active, falling back
 * to the central Supabase if no dedicated database is attached yet.
 */
export async function getShopDataClient(
  shopId: string,
): Promise<ResolvedShopDatabase> {
  const central = createSupabaseAdminClient()
  const centralUrl =
    process.env.SUPABASE_PROJECT_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || ''
  const centralPubKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''

  try {
    const { data: conn, error } = await central
      .from('shop_databases')
      .select(
        'supabase_url, publishable_key, service_role_key_enc, is_active, last_verified_at, last_error',
      )
      .eq('shop_id', shopId)
      .maybeSingle()

    if (!error && conn && conn.is_active && conn.supabase_url && conn.service_role_key_enc) {
      const decryptedServiceKey = decryptSecret(conn.service_role_key_enc)
      const dedicatedClient = createClient<Database>(
        conn.supabase_url,
        decryptedServiceKey,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        },
      )

      return {
        mode: 'dedicated',
        shopId,
        supabaseUrl: conn.supabase_url,
        publishableKey: conn.publishable_key || '',
        client: dedicatedClient,
        lastVerifiedAt: conn.last_verified_at,
        lastError: conn.last_error,
      }
    }
  } catch {
    // Gracefully fall back if shop_databases table isn't migrated yet
  }

  return {
    mode: 'central',
    shopId,
    supabaseUrl: centralUrl,
    publishableKey: centralPubKey,
    client: central,
    lastVerifiedAt: null,
    lastError: null,
  }
}

export interface ShopDbTestResult {
  ok: boolean
  normalizedUrl: string
  message: string
  tablesReady: boolean
  bucketReady: boolean
  statsRpcReady: boolean
}

export async function testShopDatabaseConnection(
  supabaseUrl: string,
  serviceRoleKey: string,
): Promise<ShopDbTestResult> {
  const cleanUrl = normalizeSupabaseUrl(supabaseUrl)
  const cleanKey = serviceRoleKey.trim()

  if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleanUrl)) {
    return {
      ok: false,
      normalizedUrl: cleanUrl,
      message:
        'Enter a valid Supabase Project URL like https://yourproject.supabase.co (found under Project Settings -> Data API).',
      tablesReady: false,
      bucketReady: false,
      statsRpcReady: false,
    }
  }

  if (!cleanKey) {
    return {
      ok: false,
      normalizedUrl: cleanUrl,
      message: 'Secret / service_role key is required.',
      tablesReady: false,
      bucketReady: false,
      statsRpcReady: false,
    }
  }

  if (isWrongPublicKeyForSecretField(cleanKey)) {
    return {
      ok: false,
      normalizedUrl: cleanUrl,
      message:
        'You entered the Publishable / Anon key in the Secret Key field. Please paste the Secret key (sb_secret_...) or service_role key instead.',
      tablesReady: false,
      bucketReady: false,
      statsRpcReady: false,
    }
  }

  const client = createClient<Database>(cleanUrl, cleanKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  // Use real GET queries (NOT head: true) so PostgREST returns full error details
  const [ordersCheck, docsCheck, bucketCheck, rpcCheck] = await Promise.all([
    client.from('orders').select('id').limit(1),
    client.from('order_documents').select('id').limit(1),
    client.storage.getBucket('order-documents'),
    client.rpc('get_shop_storage_stats'),
  ])

  const tablesReady = !ordersCheck.error && !docsCheck.error
  const bucketReady = !bucketCheck.error && Boolean(bucketCheck.data)
  const statsRpcReady = !rpcCheck.error

  if (!tablesReady) {
    const err = ordersCheck.error || docsCheck.error
    const rawDetail =
      err?.message || err?.details || err?.hint || err?.code || ''
    const isMissingTable =
      err?.code === 'PGRST205' ||
      err?.code === '42P01' ||
      rawDetail.toLowerCase().includes('could not find the table') ||
      rawDetail.toLowerCase().includes('does not exist')

    const isPermissionDenied =
      err?.code === '42501' ||
      rawDetail.toLowerCase().includes('permission denied')

    return {
      ok: false,
      normalizedUrl: cleanUrl,
      message: isMissingTable
        ? `Tables are missing in ${cleanUrl} (${rawDetail}). Open that project's SQL Editor, paste and RUN the Shop Setup SQL script, then try again.`
        : isPermissionDenied
          ? `Permission denied on ${cleanUrl} (${rawDetail}). Re-copy and RUN the updated Setup SQL script (or run GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;) in that project's SQL Editor.`
          : rawDetail
            ? `Supabase connection error on ${cleanUrl}: ${rawDetail}`
            : `Could not query tables on ${cleanUrl}. Check that the Project URL and Secret / service_role key belong to the same project.`,
      tablesReady,
      bucketReady,
      statsRpcReady,
    }
  }

  if (!bucketReady) {
    return {
      ok: false,
      normalizedUrl: cleanUrl,
      message:
        bucketCheck.error?.message ||
        'Private bucket "order-documents" is missing. Run the Shop Setup SQL script in this Supabase SQL Editor.',
      tablesReady,
      bucketReady,
      statsRpcReady,
    }
  }

  return {
    ok: true,
    normalizedUrl: cleanUrl,
    message: statsRpcReady
      ? 'Connected! Shop tables, private bucket, and live storage meter are ready.'
      : 'Connected! Tables & bucket are ready (re-run latest Setup SQL if you also want the live DB size meter).',
    tablesReady,
    bucketReady,
    statsRpcReady,
  }
}

export async function allocateGlobalOrderNumber(
  centralAdmin: SupabaseClient<Database>,
): Promise<string> {
  try {
    const { data, error } = await centralAdmin.rpc('next_order_number')
    if (!error && typeof data === 'string' && data.startsWith('PF-')) {
      return data
    }
  } catch {
    // Fallback if migration hasn't run yet
  }
  return `PF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
}
