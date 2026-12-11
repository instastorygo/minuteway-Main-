import { describe, expect, it } from 'vitest'
import { groupBySeller, type BasketItem } from './basket'
import type { Product, Seller } from './types'

const sellerA: Seller = {
  id: 'seller-a', slug: 'a', business_name: 'Seller A', owner_name: 'A', seller_type: 'retailer',
  city: 'Hyderabad', state: 'Telangana', logo_path: '', verification_status: 'verified',
  response_rate: 90, total_enquiries: 10, year_established: 2020, created_at: '2025-01-01',
}
const sellerB: Seller = { ...sellerA, id: 'seller-b', slug: 'b', business_name: 'Seller B' }

function product(id: string, seller: Seller, price: number): Product {
  return {
    id, seller_id: seller.id, category_id: null, name: id, slug: id, sku: '', description: '',
    product_type: 'retail', price_paise: price, wholesale_price_paise: null, moq: 1, unit: 'piece',
    stock_status: 'in_stock', track_inventory: false, stock_quantity: 0, city: seller.city, status: 'active', is_featured: false,
    gst_rate: 0, hsn_code: '', lead_time_days: 0, payment_terms: '', sample_available: false, sample_price_paise: null,
    warranty_policy: '', return_policy: '', delivery_cities: '', packaging_details: '', price_breaks: [],
    is_sponsored: false, sponsored_until: null, view_count: 0, created_at: '2025-01-01',
    website_slug: '', website_name: '', seller_whatsapp: '',
    checkout_mode: 'enquiry', checkout_label: 'Send enquiry', checkout_available: false,
    images: [], variants: [], seller, category: null,
  }
}

function item(productValue: Product, quantity: number): BasketItem {
  return { key: productValue.id, product: productValue, variant: null, quantity, unitPricePaise: productValue.price_paise }
}

describe('groupBySeller', () => {
  it('groups products by seller and sums each subtotal', () => {
    const groups = groupBySeller([
      item(product('a1', sellerA, 1000), 2),
      item(product('b1', sellerB, 500), 3),
      item(product('a2', sellerA, 250), 4),
    ])
    expect(groups).toHaveLength(2)
    const groupA = groups.find((group) => group.seller.id === 'seller-a')
    expect(groupA?.items).toHaveLength(2)
    expect(groupA?.subtotalPaise).toBe(3000)
    const groupB = groups.find((group) => group.seller.id === 'seller-b')
    expect(groupB?.subtotalPaise).toBe(1500)
  })

  it('ignores items without a seller', () => {
    const orphan = { ...item(product('x', sellerA, 100), 1) }
    orphan.product = { ...orphan.product, seller: null }
    expect(groupBySeller([orphan])).toEqual([])
  })
})
