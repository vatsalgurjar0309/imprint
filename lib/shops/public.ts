import 'server-only'

import type { InitialTenantData } from '@/components/store-provider'
import { DEFAULT_SETTINGS, SHOP } from '@/lib/mock-data'
import { DEFAULT_PRICING } from '@/lib/pricing'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { isSupabaseConfigured } from '@/lib/supabase/env'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { RetentionDays } from '@/lib/types'

export type PublicShopLookupResult =
  | { kind: 'found'; tenant: InitialTenantData; description: string | null; logoUrl: string | null }
  | { kind: 'suspended'; shopName: string }
  | { kind: 'not_found' }

export async function getPublicShopBySlug(slug: string): Promise<PublicShopLookupResult> {
  const cleanSlug = slug.trim().toLowerCase()

  if (!isSupabaseConfigured()) {
    if (cleanSlug === SHOP.slug) {
      return {
        kind: 'found',
        tenant: {
          shop: SHOP,
          pricing: DEFAULT_PRICING,
          settings: DEFAULT_SETTINGS,
          orders: [],
        },
        description: null,
        logoUrl: null,
      }
    }
    return { kind: 'not_found' }
  }

  const supabase = await createSupabaseServerClient()
  const { data: activeShop } = await supabase
    .from('shops')
    .select(
      'id, name, slug, address, city, state, pincode, contact_number, operating_hours, logo_url, description, status',
    )
    .eq('slug', cleanSlug)
    .eq('status', 'active')
    .maybeSingle()

    if (!activeShop) {
    // Distinguish suspended shop from missing shop without exposing private data
    try {
      const admin = createSupabaseAdminClient()
      const { data: maybeShop } = await admin
        .from('shops')
        .select('name, status')
        .eq('slug', cleanSlug)
        .maybeSingle()

      if (maybeShop && maybeShop.status === 'suspended') {
        return { kind: 'suspended', shopName: maybeShop.name }
      }
    } catch {
      // Ignore if admin env is absent
    }

    return { kind: 'not_found' }
  }

  const [{ data: pricingRow }, { data: settingsRow }] = await Promise.all([
    supabase
      .from('shop_pricing')
      .select('*')
      .eq('shop_id', activeShop.id)
      .maybeSingle(),
    supabase
      .from('shop_settings')
      .select('*')
      .eq('shop_id', activeShop.id)
      .maybeSingle(),
  ])

  const extendedSettings = settingsRow as
    | (typeof settingsRow & {
        max_file_size_mb?: number
        max_files_per_order?: number
        storage_quota_mb?: number
        require_presence_check?: boolean
        shop_latitude?: number | null
        shop_longitude?: number | null
        presence_radius_meters?: number
      })
    | null

  const fullAddress = [
    activeShop.address,
    activeShop.city,
    `${activeShop.state} ${activeShop.pincode}`.trim(),
  ]
    .filter(Boolean)
    .join(', ')

  return {
    kind: 'found',
    tenant: {
      shop: {
        id: activeShop.id,
        slug: activeShop.slug,
        name: activeShop.name,
        address: fullAddress,
        phone: activeShop.contact_number,
        hours: activeShop.operating_hours,
      },
      pricing: pricingRow
        ? {
            bwSingle: Number(pricingRow.bw_single),
            bwDouble: Number(pricingRow.bw_double),
            colorSingle: Number(pricingRow.color_single),
            colorDouble: Number(pricingRow.color_double),
            paperA4: Number(pricingRow.paper_a4),
            paperA3: Number(pricingRow.paper_a3),
            paperLegal: Number(pricingRow.paper_legal),
            staplePerCopy: Number(pricingRow.staple_per_copy),
            serviceCharge: Number(pricingRow.service_charge),
          }
        : DEFAULT_PRICING,
      settings: {
        acceptingOrders: settingsRow?.accepting_orders ?? true,
        stapleSupported: settingsRow?.staple_supported ?? true,
        retentionDays: (settingsRow?.retention_days ?? 7) as RetentionDays,
        maxFileSizeMb: Number(extendedSettings?.max_file_size_mb ?? 50),
        maxFilesPerOrder: Number(extendedSettings?.max_files_per_order ?? 10),
        storageQuotaMb: Number(extendedSettings?.storage_quota_mb ?? 1024),
        requirePresenceCheck: Boolean(extendedSettings?.require_presence_check ?? false),
        shopLatitude:
          typeof extendedSettings?.shop_latitude === 'number'
            ? extendedSettings.shop_latitude
            : null,
        shopLongitude:
          typeof extendedSettings?.shop_longitude === 'number'
            ? extendedSettings.shop_longitude
            : null,
        presenceRadiusMeters: Number(extendedSettings?.presence_radius_meters ?? 200),
      },
      orders: [],
    },
    description: activeShop.description,
    logoUrl: activeShop.logo_url,
  }
}
