import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Ban } from 'lucide-react'
import { CustomerOrder } from '@/components/customer/customer-order'
import { Logo } from '@/components/logo'
import { StoreProvider } from '@/components/store-provider'
import { getCustomerSession } from '@/lib/auth/customer-session'
import { mapOrderRows } from '@/lib/shops/mappers'
import { getPublicShopBySlug } from '@/lib/shops/public'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { Order, VaultDocument } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const result = await getPublicShopBySlug(slug)

  if (result.kind === 'found') {
    return {
      title: `${result.tenant.shop.name} — Place a printing order`,
      description:
        result.description ||
        `Upload a document, choose printing preferences, and submit your order to ${result.tenant.shop.name}.`,
    }
  }

  return {
    title: 'Place a printing order',
    description: 'Upload a document, choose printing preferences and submit your order.',
  }
}

export default async function ShopOrderingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ doc?: string }>
}) {
  const { slug } = await params
  const { doc } = await searchParams
  const result = await getPublicShopBySlug(slug)

  if (result.kind === 'not_found') {
    notFound()
  }

  if (result.kind === 'suspended') {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <header className="border-b border-border bg-card">
          <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
            <Logo />
            <Link
              href="/track"
              className="text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Track an order
            </Link>
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-7 text-center shadow-[0_1px_2px_rgba(31,35,40,0.04)]">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-danger-soft text-destructive">
              <Ban className="size-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-xl font-semibold tracking-tight text-foreground">
              {result.shopName} is currently unavailable
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              This print shop is temporarily suspended and cannot accept new orders right
              now. If you already placed an order, you can still check its status.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
              <Link
                href="/track"
                className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Track existing order
              </Link>
              <Link
                href="/"
                className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-secondary/60"
              >
                Back to home
              </Link>
            </div>
          </div>
        </main>
      </div>
    )
  }

  const session = await getCustomerSession()
  let initialShopOrders: Order[] = []
  let prefilledVaultDoc: VaultDocument | null = null

  if (session) {
    const admin = createSupabaseAdminClient()
    const { data: orderRows } = await admin
      .from('orders')
      .select('*')
      .eq('customer_id', session.customerId)
      .eq('shop_id', result.tenant.shop.id)
      .order('created_at', { ascending: false })
      .limit(25)

    const orderIds = (orderRows ?? []).map((o) => o.id)
    const { data: docRows } =
      orderIds.length > 0
        ? await admin
            .from('order_documents')
            .select('order_id, original_filename, file_size, page_count')
            .in('order_id', orderIds)
        : { data: [] }

    initialShopOrders = mapOrderRows(orderRows ?? [], docRows ?? [])

    if (typeof doc === 'string' && doc.trim()) {
      const { data: vDoc } = await admin
        .from('customer_documents')
        .select('id, original_filename, file_size, page_count, created_at')
        .eq('id', doc.trim())
        .eq('customer_id', session.customerId)
        .maybeSingle()
      if (vDoc) {
        prefilledVaultDoc = {
          id: vDoc.id,
          name: vDoc.original_filename,
          sizeKb: Math.max(1, Math.round(vDoc.file_size / 1024)),
          pages: vDoc.page_count,
          addedAt: new Date(vDoc.created_at).getTime(),
        }
      }
    }
  }

  return (
    <StoreProvider initialTenant={result.tenant}>
      <CustomerOrder
        initialCustomer={
          session
            ? {
                id: session.customerId,
                name: session.name,
                phone: session.phone,
                phoneVerified: session.phoneVerified,
              }
            : null
        }
        initialShopOrders={initialShopOrders}
        prefillVaultDoc={prefilledVaultDoc}
      />
    </StoreProvider>
  )
}
