export const SELLER_TYPE_OPTIONS = [
  ['retail_shop', 'Retail shop'],
  ['wholesale_supplier', 'Wholesale supplier'],
  ['manufacturer', 'Manufacturer'],
  ['distributor', 'Distributor'],
  ['artisan', 'Artisan / craft business'],
  ['service_provider', 'Service provider'],
  ['brand', 'Brand'],
  ['online_seller', 'Online seller'],
] as const

const LEGACY: Record<string, string> = {
  retailer: 'retail_shop',
  wholesaler: 'wholesale_supplier',
  service: 'service_provider',
}

export function sellerTypeLabel(value: string): string {
  const key = LEGACY[value] ?? value
  return SELLER_TYPE_OPTIONS.find(([id]) => id === key)?.[1] ?? value.replace(/_/g, ' ')
}

export const ENQUIRY_TYPE_OPTIONS = [
  ['product', 'Product enquiry'],
  ['bulk_purchase', 'Bulk purchase enquiry'],
  ['wholesale', 'Wholesale enquiry'],
  ['manufacturer', 'Manufacturer enquiry'],
  ['distributor', 'Distributor enquiry'],
  ['custom_requirement', 'Custom requirement'],
  ['price_quotation', 'Price quotation request'],
] as const

export function enquiryTypeLabel(value: string): string {
  return ENQUIRY_TYPE_OPTIONS.find(([id]) => id === value)?.[1] ?? value.replace(/_/g, ' ')
}
