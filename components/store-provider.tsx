'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { calculatePrice, DEFAULT_PRICING } from '@/lib/pricing'
import {
  buildSeedOrders,
  DEFAULT_SETTINGS,
  DEMO_CUSTOMER,
  MACHINES,
  SEED_VAULT,
  SHOP,
} from '@/lib/mock-data'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { isSupabaseConfigured } from '@/lib/supabase/env'
import type {
  CustomerProfile,
  NewOrderInput,
  Order,
  OrderStatus,
  PaymentStatus,
  Pricing,
  Shop,
  ShopSettings,
  VaultDocument,
} from '@/lib/types'

type ProgressStatus = Extract<OrderStatus, 'accepted' | 'printing' | 'ready' | 'completed'>

interface StoreValue {
  shop: Shop
  now: number
  orders: Order[]
  pricing: Pricing
  settings: ShopSettings
  customer: CustomerProfile
  vault: VaultDocument[]
  ownerMode: boolean
  isRefreshing: boolean
  lastRefreshedAt: number | null
  refreshOrders: () => Promise<{ newCount: number; totalOrders: number } | null>
  placeOrder: (input: NewOrderInput) => Order
  acceptOrder: (id: string, machine?: string) => void
  rejectOrder: (id: string, reason: string) => void
  updateStatus: (id: string, status: ProgressStatus) => void
  setMachine: (id: string, machine: string) => void
  togglePriority: (id: string) => void
  setPayment: (id: string, payment: PaymentStatus) => void
  updatePricing: (pricing: Pricing) => void
  updateSettings: (patch: Partial<ShopSettings>) => void
  updateShop: (patch: Partial<Shop>) => void
  updateCustomer: (customer: CustomerProfile) => void
  addVaultDocument: (doc: Omit<VaultDocument, 'id' | 'addedAt'>) => VaultDocument
  renameVaultDocument: (id: string, name: string) => void
  deleteVaultDocument: (id: string) => void
}

const StoreContext = createContext<StoreValue | null>(null)

function nextOrderId(orders: Order[]): string {
  const highest = orders.reduce((max, order) => {
    const numeric = Number(order.id.replace(/\D/g, ''))
    return Number.isFinite(numeric) && numeric > max ? numeric : max
  }, 1048)
  return `PF-${highest + 1}`
}

function pickMachine(orders: Order[]): string {
  const load = MACHINES.map((machine) => ({
    machine,
    active: orders.filter(
      (order) =>
        order.machine === machine &&
        (order.status === 'accepted' || order.status === 'printing'),
    ).length,
  }))
  load.sort((a, b) => a.active - b.active)
  return load[0].machine
}

export interface InitialTenantData {
  shop: Shop
  pricing: Pricing
  settings: ShopSettings
  orders: Order[]
}

export function StoreProvider({
  children,
  initialTenant,
  ownerMode = false,
}: {
  children: ReactNode
  initialTenant?: InitialTenantData
  ownerMode?: boolean
}) {
  const [orders, setOrders] = useState<Order[]>(() =>
    initialTenant ? initialTenant.orders : buildSeedOrders(),
  )
  const [shop, setShop] = useState<Shop>(() => initialTenant?.shop ?? SHOP)
  const [pricing, setPricing] = useState<Pricing>(() => initialTenant?.pricing ?? DEFAULT_PRICING)
  const [settings, setSettings] = useState<ShopSettings>(
    () => initialTenant?.settings ?? DEFAULT_SETTINGS,
  )
  const [customer, setCustomer] = useState<CustomerProfile>(DEMO_CUSTOMER)
  const [vault, setVault] = useState<VaultDocument[]>(SEED_VAULT)
  const [now, setNow] = useState(() => Date.now())
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastRefreshedAt, setLastRefreshedAt] = useState<number | null>(() =>
    ownerMode ? Date.now() : null,
  )

  // Keep time-based labels (e.g. "12 min ago") fresh without re-fetching anything.
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => {
    tickRef.current = setInterval(() => setNow(Date.now()), 30000)
    return () => {
      if (tickRef.current) clearInterval(tickRef.current)
    }
  }, [])

  const ordersRef = useRef(orders)
  ordersRef.current = orders
  const pricingRef = useRef(pricing)
  pricingRef.current = pricing
  const shopRef = useRef(shop)
  shopRef.current = shop

  const refreshOrders = useCallback(async () => {
    if (!ownerMode) return null
    setIsRefreshing(true)
    try {
      const res = await fetch('/api/owner/dashboard-data', { cache: 'no-store' })
      if (!res.ok) return null
      const data = (await res.json()) as {
        shop: Shop
        pricing: Pricing
        settings: ShopSettings
        orders: Order[]
      }
      setShop(data.shop)
      setPricing(data.pricing)
      setSettings(data.settings)
      setOrders(data.orders)
      ordersRef.current = data.orders
      setLastRefreshedAt(Date.now())
      setNow(Date.now())
      return {
        newCount: data.orders.filter((o) => o.status === 'new').length,
        totalOrders: data.orders.length,
      }
    } catch {
      return null
    } finally {
      setIsRefreshing(false)
    }
  }, [ownerMode])

  // Subscribe to Supabase Realtime for instant new-order updates in ownerMode
  useEffect(() => {
    if (!ownerMode || !isSupabaseConfigured() || !shop.id) return

    const supabase = createSupabaseBrowserClient()
    const channel = supabase
      .channel(`owner-orders-${shop.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `shop_id=eq.${shop.id}`,
        },
        () => {
          void refreshOrders()
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [ownerMode, shop.id, refreshOrders])

  const persistOrderAction = useCallback(
    (orderId: string, payload: Record<string, unknown>) => {
      if (!ownerMode) return
      void fetch(`/api/owner/orders/${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch((err) => console.error('Order sync error:', err))
    },
    [ownerMode],
  )

  const placeOrder = useCallback((input: NewOrderInput): Order => {
    const breakdown = calculatePrice(
      {
        pages: input.preferences.selectedPages,
        copies: input.preferences.copies,
        color: input.preferences.color,
        sides: input.preferences.sides,
        paper: input.preferences.paper,
        staple: input.preferences.staple,
      },
      pricingRef.current,
      { stapleSupported: true },
    )

    const created: Order = {
      id: nextOrderId(ordersRef.current),
      shopId: shopRef.current.id,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone,
      document: input.document,
      preferences: input.preferences,
      breakdown,
      amount: breakdown.total,
      status: 'new',
      payment: 'unpaid',
      priority: 'normal',
      machine: null,
      createdAt: Date.now(),
    }

    const next = [created, ...ordersRef.current]
    ordersRef.current = next
    setOrders(next)
    setCustomer({
      name: input.customerName.trim(),
      phone: input.customerPhone,
    })
    return created
  }, [])

  const acceptOrder = useCallback(
    (id: string, machine?: string) => {
      const assignedMachine = machine ?? pickMachine(ordersRef.current)
      setOrders((current) =>
        current.map((order) =>
          order.id === id && order.status === 'new'
            ? {
                ...order,
                status: 'accepted',
                acceptedAt: Date.now(),
                machine: assignedMachine,
              }
            : order,
        ),
      )
      persistOrderAction(id, { action: 'accept', machine: assignedMachine })
    },
    [persistOrderAction],
  )

  const rejectOrder = useCallback(
    (id: string, reason: string) => {
      const cleanReason = reason || 'Rejected by shop'
      setOrders((current) =>
        current.map((order) =>
          order.id === id && order.status === 'new'
            ? {
                ...order,
                status: 'rejected',
                rejectedAt: Date.now(),
                rejectionReason: cleanReason,
                machine: null,
              }
            : order,
        ),
      )
      persistOrderAction(id, { action: 'reject', reason: cleanReason })
    },
    [persistOrderAction],
  )

  const updateStatus = useCallback(
    (id: string, status: ProgressStatus) => {
      setOrders((current) =>
        current.map((order) => {
          if (order.id !== id) return order
          return {
            ...order,
            status,
            machine: order.machine ?? pickMachine(current),
            acceptedAt: order.acceptedAt ?? Date.now(),
            completedAt: status === 'completed' ? Date.now() : order.completedAt,
          }
        }),
      )
      persistOrderAction(id, { action: 'status', status })
    },
    [persistOrderAction],
  )

  const setMachine = useCallback(
    (id: string, machine: string) => {
      setOrders((current) =>
        current.map((order) => (order.id === id ? { ...order, machine } : order)),
      )
      persistOrderAction(id, { action: 'machine', machine })
    },
    [persistOrderAction],
  )

  const togglePriority = useCallback(
    (id: string) => {
      setOrders((current) =>
        current.map((order) =>
          order.id === id
            ? { ...order, priority: order.priority === 'urgent' ? 'normal' : 'urgent' }
            : order,
        ),
      )
      persistOrderAction(id, { action: 'toggle_priority' })
    },
    [persistOrderAction],
  )

  const setPayment = useCallback(
    (id: string, payment: PaymentStatus) => {
      setOrders((current) =>
        current.map((order) => (order.id === id ? { ...order, payment } : order)),
      )
      persistOrderAction(id, { action: 'payment', payment })
    },
    [persistOrderAction],
  )

  const updatePricing = useCallback(
    (next: Pricing) => {
      setPricing(next)
      if (ownerMode) {
        void fetch('/api/owner/pricing', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(next),
        }).catch((err) => console.error('Pricing sync error:', err))
      }
    },
    [ownerMode],
  )

  const updateSettings = useCallback(
    (patch: Partial<ShopSettings>) => {
      setSettings((current) => ({ ...current, ...patch }))
      if (ownerMode) {
        void fetch('/api/owner/settings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        }).catch((err) => console.error('Settings sync error:', err))
      }
    },
    [ownerMode],
  )

  const updateShop = useCallback(
    (patch: Partial<Shop>) => {
      setShop((current) => {
        const merged = { ...current, ...patch }
        if (ownerMode) {
          void fetch('/api/owner/settings', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              section: 'profile',
              name: merged.name,
              phone: merged.phone,
              address: merged.address,
              hours: merged.hours,
            }),
          }).catch((err) => console.error('Shop profile sync error:', err))
        }
        return merged
      })
    },
    [ownerMode],
  )

  const updateCustomer = useCallback((next: CustomerProfile) => setCustomer(next), [])

  const addVaultDocument = useCallback(
    (doc: Omit<VaultDocument, 'id' | 'addedAt'>) => {
      const created: VaultDocument = {
        ...doc,
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        addedAt: Date.now(),
      }
      setVault((current) => [created, ...current])
      return created
    },
    [],
  )

  const renameVaultDocument = useCallback((id: string, name: string) => {
    setVault((current) =>
      current.map((doc) => (doc.id === id ? { ...doc, name } : doc)),
    )
  }, [])

  const deleteVaultDocument = useCallback((id: string) => {
    setVault((current) => current.filter((doc) => doc.id !== id))
  }, [])

  const value = useMemo<StoreValue>(
    () => ({
      shop,
      now,
      orders,
      pricing,
      settings,
      customer,
      vault,
      ownerMode,
      isRefreshing,
      lastRefreshedAt,
      refreshOrders,
      placeOrder,
      acceptOrder,
      rejectOrder,
      updateStatus,
      setMachine,
      togglePriority,
      setPayment,
      updatePricing,
      updateSettings,
      updateShop,
      updateCustomer,
      addVaultDocument,
      renameVaultDocument,
      deleteVaultDocument,
    }),
    [
      now,
      shop,
      orders,
      pricing,
      settings,
      customer,
      vault,
      ownerMode,
      isRefreshing,
      lastRefreshedAt,
      refreshOrders,
      placeOrder,
      acceptOrder,
      rejectOrder,
      updateStatus,
      setMachine,
      togglePriority,
      setPayment,
      updatePricing,
      updateSettings,
      updateShop,
      updateCustomer,
      addVaultDocument,
      renameVaultDocument,
      deleteVaultDocument,
    ],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const context = useContext(StoreContext)
  if (!context) throw new Error('useStore must be used within a StoreProvider')
  return context
}
