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
  message: string
  tablesReady: boolean
  bucketReady: boolean
  statsRpcReady: boolean
}

export async function testShopDatabaseConnection(
  supabaseUrl: string,
  serviceRoleKey: string,
): Promise<ShopDbTestResult> {
  const cleanUrl = supabaseUrl.trim().replace(/\/+$/, '')
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cleanUrl) && !cleanUrl.startsWith('https://')) {
    return {
      ok: false,
      message: 'Enter a valid HTTPS Supabase Project URL (e.g. https://xxxx.supabase.co).',
      tablesReady: false,
      bucketReady: false,
      statsRpcReady: false,
    }
  }

  const client = createClient<Database>(cleanUrl, serviceRoleKey.trim(), {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const [ordersCheck, docsCheck, bucketCheck, rpcCheck] = await Promise.all([
    client.from('orders').select('id', { head: true, count: 'exact' }),
    client.from('order_documents').select('id', { head: true, count: 'exact' }),
    client.storage.getBucket('order-documents'),
    client.rpc('get_shop_storage_stats'),
  ])

  const tablesReady = !ordersCheck.error && !docsCheck.error
  const bucketReady = !bucketCheck.error && Boolean(bucketCheck.data)
  const statsRpcReady = !rpcCheck.error

  if (!tablesReady) {
    return {
      ok: false,
      message:
        ordersCheck.error?.message ||
        docsCheck.error?.message ||
        'Shop tables are missing. Run the Setup SQL script in this Supabase SQL Editor first.',
      tablesReady,
      bucketReady,
      statsRpcReady,
    }
  }

  if (!bucketReady) {
    return {
      ok: false,
      message:
        bucketCheck.error?.message ||
        'Private bucket "order-documents" is missing. Run the Setup SQL script in this Supabase SQL Editor.',
      tablesReady,
      bucketReady,
      statsRpcReady,
    }
  }

  return {
    ok: true,
    message: statsRpcReady
      ? 'Connected! Shop tables, private bucket, and live storage meter are ready.'
      : 'Connected! Tables & bucket are ready (run updated Setup SQL for live DB size meter).',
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
