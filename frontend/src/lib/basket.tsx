import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Product, Seller, Variant } from './types'

export interface BasketItem {
  key: string
  product: Product
  variant: Variant | null
  quantity: number
  unitPricePaise: number
}

export interface SellerGroup {
  seller: Seller
  items: BasketItem[]
  subtotalPaise: number
}

interface BasketContextValue {
  items: BasketItem[]
  groups: SellerGroup[]
  count: number
  totalPaise: number
  checkoutKey: string
  add: (product: Product, quantity?: number, variant?: Variant | null) => void
  updateQuantity: (key: string, quantity: number) => void
  remove: (key: string) => void
  clear: () => void
  resetCheckoutKey: () => void
}

const STORAGE_KEY = 'minuteway.basket.v1'
const BasketContext = createContext<BasketContextValue | null>(null)

function newKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `mw-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function loadItems(): BasketItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function groupBySeller(items: BasketItem[]): SellerGroup[] {
  const groups = new Map<string, SellerGroup>()
  for (const item of items) {
    const seller = item.product.seller
    if (!seller) continue
    let group = groups.get(seller.id)
    if (!group) {
      group = { seller, items: [], subtotalPaise: 0 }
      groups.set(seller.id, group)
    }
    group.items.push(item)
    group.subtotalPaise += item.unitPricePaise * item.quantity
  }
  return [...groups.values()]
}

export function BasketProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<BasketItem[]>(() => loadItems())
  const [checkoutKey, setCheckoutKey] = useState<string>(() => newKey())

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  }, [items])

  const add = useCallback((product: Product, quantity = 1, variant: Variant | null = null) => {
    const key = `${product.id}:${variant?.id ?? 'base'}`
    const unitPricePaise = variant?.price_paise ?? product.price_paise
    setItems((current) => {
      const existing = current.find((item) => item.key === key)
      if (existing) {
        return current.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + quantity } : item,
        )
      }
      return [...current, { key, product, variant, quantity, unitPricePaise }]
    })
  }, [])

  const updateQuantity = useCallback((key: string, quantity: number) => {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, quantity: Math.max(1, quantity) } : item)),
    )
  }, [])

  const remove = useCallback((key: string) => {
    setItems((current) => current.filter((item) => item.key !== key))
  }, [])

  const clear = useCallback(() => {
    setItems([])
    setCheckoutKey(newKey())
  }, [])

  const resetCheckoutKey = useCallback(() => setCheckoutKey(newKey()), [])

  const groups = useMemo(() => groupBySeller(items), [items])
  const count = useMemo(() => items.reduce((sum, item) => sum + item.quantity, 0), [items])
  const totalPaise = useMemo(
    () => items.reduce((sum, item) => sum + item.unitPricePaise * item.quantity, 0),
    [items],
  )

  const value = useMemo(
    () => ({ items, groups, count, totalPaise, checkoutKey, add, updateQuantity, remove, clear, resetCheckoutKey }),
    [items, groups, count, totalPaise, checkoutKey, add, updateQuantity, remove, clear, resetCheckoutKey],
  )
  return <BasketContext.Provider value={value}>{children}</BasketContext.Provider>
}

export function useBasket(): BasketContextValue {
  const context = useContext(BasketContext)
  if (!context) throw new Error('useBasket must be used inside BasketProvider')
  return context
}
