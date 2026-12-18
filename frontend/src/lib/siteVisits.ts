import { api } from './api'

const VISITOR_KEY = 'mw_site_visitor'

export function getVisitorId(): string {
  const existing = window.localStorage.getItem(VISITOR_KEY)
  if (existing) return existing
  const id = crypto.randomUUID?.() ?? `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  window.localStorage.setItem(VISITOR_KEY, id)
  return id
}

export function trackSiteVisit(
  slug: string,
  event: 'view' | 'product_view' | 'checkout_start',
  options: { productId?: string } = {},
): void {
  if (!slug) return
  void api
    .post(`/public/sites/${slug}/visits`, {
      visitor_id: getVisitorId(),
      event,
      product_id: options.productId || null,
      path: window.location.pathname,
      referrer: document.referrer,
    })
    .catch(() => undefined)
}
