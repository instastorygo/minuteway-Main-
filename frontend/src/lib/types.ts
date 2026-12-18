export type Role = 'customer' | 'seller' | 'developer' | 'admin'

export interface User {
  id: string
  email: string
  name: string
  phone: string
  role: Role
  is_active: boolean
  created_at: string
}

export interface Seller {
  id: string
  slug: string
  business_name: string
  owner_name: string
  seller_type: string
  city: string
  state: string
  logo_path: string
  verification_status: 'unverified' | 'pending' | 'verified' | 'rejected'
  response_rate: number
  total_enquiries: number
  year_established: number | null
  created_at: string
  description?: string
  pincode?: string
  address?: string
  phone?: string
  whatsapp_number?: string
  website_url?: string
  banner_path?: string
  gstin?: string
  pan?: string
  employees?: number | null
  avg_response_minutes?: number
  status?: string
  lat?: number | null
  lng?: number | null
  notification_email?: string
  notify_email?: boolean
  notify_whatsapp?: boolean
  plan?: string
  is_sponsored?: boolean
  sponsored_until?: string | null
}

export interface Category {
  id: string
  name: string
  slug: string
  description: string
  icon: string
  parent_id: string | null
  sort_order: number
  is_active: boolean
}

export interface ProductImage {
  id: string
  path: string
  alt: string
  sort_order: number
}

export interface Variant {
  id: string
  name: string
  sku: string
  price_paise: number
  wholesale_price_paise: number | null
  moq: number
  stock_status: string
}

export interface PriceBreak {
  min_qty: number
  price_paise: number
}

export interface Product {
  id: string
  seller_id: string
  category_id: string | null
  name: string
  slug: string
  sku: string
  description: string
  product_type: 'retail' | 'wholesale' | 'both'
  price_paise: number
  wholesale_price_paise: number | null
  moq: number
  unit: string
  stock_status: string
  track_inventory: boolean
  stock_quantity: number
  city: string
  gst_rate: number
  hsn_code: string
  lead_time_days: number
  payment_terms: string
  sample_available: boolean
  sample_price_paise: number | null
  warranty_policy: string
  return_policy: string
  delivery_cities: string
  packaging_details: string
  price_breaks: PriceBreak[]
  status: string
  is_featured: boolean
  is_sponsored: boolean
  sponsored_until: string | null
  view_count: number
  created_at: string
  website_slug: string
  website_name: string
  trust_id?: string
  seller_whatsapp: string
  checkout_mode: 'external' | 'minuteway' | 'enquiry'
  checkout_label: string
  checkout_available: boolean
  images: ProductImage[]
  variants: Variant[]
  seller: Seller | null
  category: Category | null
}

export interface Catalogue {
  id: string
  seller_id: string
  name: string
  slug: string
  description: string
  cover_path: string
  is_public: boolean
  created_at: string
  product_count: number
  products: Product[]
  seller?: Seller | null
}

export interface EnquiryItem {
  id: string
  product_id: string | null
  product_name: string
  sku: string
  variant: string
  quantity: number
  unit: string
  unit_price_paise: number
  moq: number
  line_total_paise: number
}

export interface QuotationItem {
  id: string
  enquiry_item_id: string | null
  description: string
  quantity: number
  unit_price_paise: number
  line_total_paise: number
}

export interface Quotation {
  id: string
  enquiry_id: string
  message: string
  subtotal_paise: number
  tax_paise: number
  shipping_paise: number
  total_paise: number
  valid_until: string | null
  status: string
  created_at: string
  items: QuotationItem[]
}

export interface RequirementQuote {
  id: string
  requirement_id: string
  seller_id: string
  message: string
  quantity: number
  unit_price_paise: number
  subtotal_paise: number
  tax_paise: number
  shipping_paise: number
  total_paise: number
  delivery_days: number
  valid_until: string | null
  status: string
  created_at: string
  seller: Seller | null
}

export interface Requirement {
  id: string
  number: string
  customer_id: string
  category_id: string | null
  title: string
  description: string
  quantity: number
  unit: string
  budget_min_paise: number | null
  budget_max_paise: number | null
  delivery_city: string
  delivery_pincode: string
  needed_by: string | null
  contact_name: string
  contact_email: string
  contact_phone: string
  company_name: string
  gstin: string
  status: string
  quote_count: number
  expires_at: string | null
  created_at: string
  category: Category | null
  customer_name: string
  my_quote: RequirementQuote | null
  quotes?: RequirementQuote[]
}

export interface EnquiryMessage {
  id: string
  sender_user_id: string
  sender_role: string
  body: string
  created_at: string
}

export interface EnquiryEvent {
  id: string
  actor_user_id: string | null
  actor_role: string
  event_type: string
  from_status: string
  to_status: string
  note: string
  meta: Record<string, unknown>
  created_at: string
}

export interface Enquiry {
  id: string
  number: string
  customer_id: string
  seller_id: string
  status: string
  enquiry_type: string
  buyer_type: string
  message: string
  requirements: string
  contact_name: string
  contact_email: string
  contact_phone: string
  company_name: string
  gstin: string
  delivery_city: string
  delivery_pincode: string
  target_price_paise?: number | null
  needed_by?: string | null
  sample_required?: boolean
  gst_invoice_required?: boolean
  payment_terms_preference?: string
  delivery_preference?: string
  estimated_total_paise: number
  source: string
  submission_id: string
  created_at: string
  viewed_at: string | null
  delivered_at: string | null
  contacted_at: string | null
  responded_at: string | null
  quoted_at: string | null
  converted_at: string | null
  closed_at: string | null
  item_count: number
  seller: Seller | null
  seller_website?: SellerWebsite | null
  customer_name: string
  items?: EnquiryItem[]
  quotation?: Quotation | null
  messages?: EnquiryMessage[]
  events?: EnquiryEvent[]
  whatsapp_url?: string
}

export interface Notification {
  id: string
  type: string
  title: string
  body: string
  link: string
  read_at: string | null
  created_at: string
}

export interface AppListing {
  id: string
  developer_user_id: string
  slug: string
  name: string
  tagline: string
  description: string
  category: string
  icon_path: string
  website_url: string
  status: string
  scopes: string[]
  install_count: number
  app_type: string
  pricing_model: 'free' | 'one_time' | 'monthly' | 'usage' | 'commission'
  price_paise: number
  currency: string
  trial_days: number
  version: string
  config_schema: { fields?: AppConfigField[] }
  default_config: Record<string, string>
  extension_slots: string[]
  compatibility: AppCompatibilitySpec
  benefits: string[]
  permissions_explained: Record<string, string>
  docs_url: string
  support_email: string
  is_builtin: boolean
  created_at: string
}

export interface AppConfigField {
  key: string
  label: string
  type: 'text' | 'number' | 'boolean' | 'select' | 'password' | string
  default: string
  help?: string
}

export interface AppCompatibilitySpec {
  seller_types?: string[]
  sales_modes?: string[]
  product_categories?: string[]
  sales_channels?: string[]
  min_products?: number
  requires_website?: boolean
  requires_orders?: boolean
  priority_categories?: string[]
}

export interface AppInstallation {
  id: string
  app_id: string
  status: string
  enabled: boolean
  scopes: string[]
  config: Record<string, string>
  installed_version: string
  subscription_status: string
  trial_ends_at: string | null
  last_error: string
  last_error_at: string | null
  installed_at: string
  updated_at: string
}

export interface AppCompatibility {
  compatible: boolean
  reasons: string[]
  warnings: string[]
  score: number
}

export interface AppCatalogItem {
  app: AppListing
  installation: AppInstallation | null
  compatibility: AppCompatibility
  recommended: boolean
  recommendation_reasons: string[]
}

export interface AppRecommendation {
  app: AppListing
  score: number
  reasons: string[]
  benefit: string
  suggested_config: Record<string, string>
  compatibility: AppCompatibility
}

export interface AppAdvisorProfile {
  seller_type: string
  business_category: string
  target_segments: string[]
  sales_channels: string[]
  goals: string[]
  product_count: number
  order_count: number
  enquiry_count: number
  top_categories: string[]
  sales_modes: string[]
  website_status: string
  notes: string[]
}

export interface AppCategory {
  slug: string
  label: string
  description: string
  app_count: number
}

export interface AppCatalog {
  categories: AppCategory[]
  apps: AppCatalogItem[]
  installations: AppInstallation[]
  profile: AppAdvisorProfile
  recommendations: AppRecommendation[]
}

export interface AppAdvisorResult {
  profile: AppAdvisorProfile
  recommendations: AppRecommendation[]
  installed_count: number
  summary: string
}

export interface AppEvent {
  id: string
  app_id: string
  seller_id: string
  installation_id: string | null
  event_type: string
  status: string
  message: string
  payload: Record<string, unknown>
  created_at: string
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  pages: number
}

export interface VerificationRequest {
  id: string
  seller_id: string
  status: string
  business_type: string
  gstin: string
  pan: string
  address_proof_path: string
  id_proof_path: string
  notes: string
  rejection_reason: string
  submitted_at: string
  reviewed_at: string | null
}

export interface Report {
  id: string
  reporter_user_id: string | null
  target_type: string
  target_id: string
  reason: string
  details: string
  status: string
  resolution_note: string
  created_at: string
  resolved_at: string | null
}

export interface IntegrationConnection {
  id: string
  provider: string
  name: string
  base_url: string
  status: string
  sync_status: string
  last_synced_at: string | null
  last_error: string
  config: Record<string, unknown>
  created_at: string
}

export interface IntegrationLead {
  id: string
  integration_id: string | null
  seller_id: string
  external_id: string
  name: string
  email: string
  phone: string
  company: string
  message: string
  product_name: string
  product_external_id: string
  status: string
  created_at: string
  updated_at: string
}

export interface WhatsAppConnection {
  id: string
  phone: string
  mode: string
  status: string
  provider_waba_id: string
  connected_at: string | null
  last_verified_at: string | null
  note: string
}

export interface SellerWebsiteTheme {
  primary_color: string
  accent_color: string
  background_color: string
}

export interface SellerWebsiteHomepage {
  headline: string
  subheadline: string
  about: string
  show_products: boolean
  cta_label: string
}

export interface SellerWebsiteSeo {
  title: string
  description: string
}

export interface SellerWebsite {
  id: string
  seller_id: string
  name: string
  slug: string
  description: string
  mode: 'minuteway' | 'external'
  external_url: string
  checkout_url: string
  checkout_label: string
  status: 'draft' | 'published' | 'unpublished'
  accept_orders: boolean
  require_login: boolean
  show_reviews: boolean
  logo_path: string
  banner_path: string
  contact_phone: string
  contact_email: string
  theme: SellerWebsiteTheme
  seo: SellerWebsiteSeo
  homepage: SellerWebsiteHomepage
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface PublicWebsiteProduct {
  id: string
  name: string
  slug: string
  sku: string
  description: string
  price_paise: number
  wholesale_price_paise: number | null
  moq: number
  unit: string
  product_type: string
  stock_status: string
  track_inventory: boolean
  stock_quantity: number
  image_path: string
  category_name: string
  trust_id: string
  warranty_policy: string
}

export interface WebsiteExtension {
  app_slug: string
  app_name: string
  category: string
  slot: 'storefront_header' | 'product_page' | 'checkout' | 'account' | 'order' | 'admin' | string
  kind: string
  title: string
  body: string
  config: Record<string, string>
}

export interface SellerTrustBadge {
  status: string
  verified: boolean
  records: number
  verified_records: number
  pending_records: number
  failed_records: number
  product_identities: number
  verified_orders: number
  label: string
}

export interface SellerTrust {
  seller_id: string
  verification_status: string
  status: string
  member_since: string
  response_rate: number
  avg_response_minutes: number
  total_enquiries: number
  open_reports: number
  resolved_reports: number
  signals: string[]
  trust_ledger: SellerTrustBadge
}

export interface SiteReview {
  id: string
  customer_name: string
  rating: number
  title: string
  body: string
  is_verified: boolean
  created_at: string
}

export interface SiteReviewSummary {
  count: number
  average: number
  five_star: number
  verified: number
}

export interface SiteSafetyCheck {
  key: string
  label: string
  status: 'pass' | 'todo'
  detail: string
  points: number
}

export interface SiteSafety {
  score: number
  level: 'strong' | 'good' | 'basic'
  checks: SiteSafetyCheck[]
}

export interface PublicWebsite {
  website: SellerWebsite
  seller: Seller
  products: PublicWebsiteProduct[]
  whatsapp_url: string
  reviews: SiteReview[]
  review_summary: SiteReviewSummary
  safety: SiteSafety
  installed_apps: string[]
  extensions: WebsiteExtension[]
  trust_badge: SellerTrustBadge
}

export interface SellerSiteSafety {
  safety: SiteSafety
  review_summary: SiteReviewSummary
  reviews: SiteReview[]
}


export interface OrderItem {
  id: string
  product_id: string | null
  product_name: string
  sku: string
  unit: string
  quantity: number
  unit_price_paise: number
  line_total_paise: number
}

export interface OrderEvent {
  id: string
  event_type: string
  actor_role: string
  note: string
  meta: Record<string, unknown>
  created_at: string
}

export interface Order {
  id: string
  number: string
  public_token: string
  seller_id: string
  website_id: string | null
  customer_user_id: string | null
  enquiry_id: string | null
  status: 'pending' | 'confirmed' | 'packed' | 'shipped' | 'delivered' | 'cancelled' | 'returned'
  payment_status: 'pending' | 'paid' | 'cod_pending' | 'refunded' | 'failed'
  payment_method: 'cod' | 'online' | 'external'
  customer_name: string
  customer_email: string
  customer_phone: string
  shipping_address: string
  shipping_city: string
  shipping_state: string
  shipping_pincode: string
  subtotal_paise: number
  shipping_paise: number
  app_fee_paise: number
  total_paise: number
  app_extensions: Record<string, unknown>
  verification_code: string
  verification_status: string
  courier: string
  tracking_number: string
  tracking_url: string
  package_photos: string[]
  notes: string
  internal_notes: string
  source: string
  website_slug: string
  website_name: string
  seller_name: string
  external_referral_code: string
  placed_at: string
  confirmed_at: string | null
  shipped_at: string | null
  delivered_at: string | null
  cancelled_at: string | null
  created_at: string
  updated_at: string
  items: OrderItem[]
  events: OrderEvent[]
}

export interface ExternalCheckout {
  referral_id: string
  referral_code: string
  redirect_url: string
  tracking_url: string
  checkout_mode: 'external' | 'minuteway'
  checkout_label: string
  product_name: string
  seller_name: string
  expires_at: string
  notice: string
}

export interface ExternalOrderTrackingEvent {
  event_type: string
  order_status: string
  payment_status: string
  occurred_at: string
  created_at: string
}

export interface ExternalOrderTracking {
  referral_id: string
  status: string
  checkout_mode: string
  checkout_label: string
  seller_name: string
  product_id: string | null
  product_name: string
  quantity: number
  variant_name: string
  total_paise: number
  currency: string
  supplier_order_id: string
  order_number: string
  order_status: string
  payment_status: string
  created_at: string
  last_event_at: string | null
  events: ExternalOrderTrackingEvent[]
  notice: string
}

export interface SiteAnalyticsOrder {
  id: string
  number: string
  customer_name: string
  customer_email: string
  customer_phone: string
  status: string
  payment_status: string
  total_paise: number
  placed_at: string
  cancelled_at: string | null
}

export interface SiteAnalyticsProduct {
  product_id: string
  name: string
  views: number
}

export interface SiteAnalyticsDay {
  date: string
  visits: number
  orders: number
}

export interface SellerWebsiteAnalytics {
  days: number
  visits: number
  unique_visitors: number
  product_views: number
  checkout_starts: number
  orders: number
  cancelled: number
  returned: number
  revenue_paise: number
  conversion_rate: number
  recent_orders: SiteAnalyticsOrder[]
  recent_cancelled: SiteAnalyticsOrder[]
  top_products: SiteAnalyticsProduct[]
  daily: SiteAnalyticsDay[]
}

export interface InventoryRow {
  product_id: string
  name: string
  sku: string
  unit: string
  status: string
  stock_status: string
  track_inventory: boolean
  stock_quantity: number
  low_stock: boolean
  updated_at: string
}

export interface InventoryMovement {
  id: string
  product_id: string
  order_id: string | null
  delta: number
  reason: string
  note: string
  created_at: string
}

export interface PublicCheckoutItem {
  product_id: string
  name: string
  sku: string
  quantity: number
  unit_price_paise: number
  image_path: string
}

export interface PublicCheckout {
  website: SellerWebsite
  seller: Seller
  items: PublicCheckoutItem[]
  handoff_token: string | null
  accept_orders: boolean
}

export interface PublicOrder {
  order: Order
  seller: Seller
  website: SellerWebsite | null
  tracking_url: string
}

export interface HandoffLink {
  token: string
  url: string
  expires_at: string
}

export interface TrustRecord {
  id: string
  public_id: string
  seller_id: string
  subject_type: string
  subject_id: string
  event_type: string
  status: 'pending' | 'verified' | 'failed' | 'revoked' | string
  title: string
  summary: string
  evidence: Record<string, unknown>
  payload_hash: string
  verified_at: string | null
  created_at: string
}

export interface PublicTrustRecord {
  id: string
  public_id: string
  subject_type: string
  subject_id: string
  event_type: string
  status: 'pending' | 'verified' | 'failed' | 'revoked' | string
  title: string
  summary: string
  verified_at: string | null
  created_at: string
}

export interface TrustSubject {
  subject_type: string
  subject_id: string
  public_id: string
  status: string
  title: string
  summary: string
  seller: Record<string, string>
  records: PublicTrustRecord[]
  qr_url: string
  verification_url: string
}

export interface ProductTrust {
  public_id: string
  status: string
  product: {
    id: string
    name: string
    sku: string
    description: string
    price_paise: number
    warranty_policy: string
    return_policy: string
    image_path: string
  }
  seller: Record<string, string>
  records: PublicTrustRecord[]
  verification_url: string
  qr_url: string
}

export interface Warranty {
  id: string
  public_id: string
  seller_id: string
  order_id: string
  order_item_id: string | null
  product_id: string | null
  customer_user_id: string | null
  serial_number: string
  status: string
  purchased_at: string
  expires_at: string | null
  notes: string
  created_at: string
}

export interface OrderTrust {
  order_id: string
  number: string
  status: string
  verification_code: string
  verification_status: string
  warranty_enabled: boolean
  records: TrustRecord[]
  warranties: Warranty[]
}
