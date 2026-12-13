import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ErrorNote, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { formatINR } from '../../lib/format'
import { useSiteCart } from '../../lib/siteCart'
import { getVisitorId, trackSiteVisit } from '../../lib/siteVisits'
import type { PublicCheckout, PublicOrder, PublicWebsite } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface CheckoutLine {
  product_id: string
  name: string
  sku: string
  quantity: number
  unit_price_paise: number
}

export default function SiteCheckout() {
  const { slug = '' } = useParams()
  const [params] = useSearchParams()
  const handoff = params.get('handoff') || ''
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout, loading: authLoading } = useAuth()
  const cart = useSiteCart(slug)
  const { data: website, loading: siteLoading, error: siteError } = useApi<PublicWebsite>(slug ? `/public/sites/${slug}` : null)
  const { data: handoffData, loading: handoffLoading, error: handoffError } = useApi<PublicCheckout>(
    slug && handoff ? `/public/sites/${slug}/checkout?handoff=${encodeURIComponent(handoff)}` : null,
  )
  const [form, setForm] = useState({
    customer_name: '',
    customer_email: '',
    customer_phone: '',
    shipping_address: '',
    shipping_city: '',
    shipping_state: '',
    shipping_pincode: '',
    payment_method: 'cod' as 'cod' | 'online',
    notes: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (slug) trackSiteVisit(slug, 'checkout_start')
  }, [slug])

  useEffect(() => {
    if (!user) return
    setForm((current) => ({
      ...current,
      customer_name: current.customer_name || user.name,
      customer_email: current.customer_email || user.email,
      customer_phone: current.customer_phone || user.phone,
    }))
  }, [user])

  const lines = useMemo<CheckoutLine[]>(() => {
    if (handoffData) {
      return handoffData.items.map((item) => ({
        product_id: item.product_id,
        name: item.name,
        sku: item.sku,
        quantity: item.quantity,
        unit_price_paise: item.unit_price_paise,
      }))
    }
    if (!website) return []
    const products = new Map(website.products.map((product) => [product.id, product]))
    return cart.lines.flatMap((line) => {
      const product = products.get(line.product_id)
      if (!product) return []
      return [{
        product_id: product.id,
        name: product.name,
        sku: product.sku,
        quantity: line.quantity,
        unit_price_paise: product.price_paise,
      }]
    })
  }, [cart.lines, handoffData, website])

  const total = lines.reduce((sum, line) => sum + line.unit_price_paise * line.quantity, 0)
  const checkoutExtensions = (website?.extensions ?? []).filter((item) => item.slot === 'checkout')
  const codFeeExt = checkoutExtensions.find((item) => item.kind === 'cod_fee')
  const codFeePaise = form.payment_method === 'cod' ? Number(codFeeExt?.config?.fee_paise || 0) : 0
  const appFeePaise = codFeePaise
  const estimatedTotal = total + appFeePaise
  const loading = siteLoading || handoffLoading
  const loadError = siteError || handoffError

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!lines.length) {
      setError('Your cart is empty')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await api.post<PublicOrder>(`/public/sites/${slug}/orders`, {
        ...form,
        items: lines.map((line) => ({ product_id: line.product_id, quantity: line.quantity })),
        handoff_token: handoff || null,
        visitor_id: getVisitorId(),
      })
      cart.clear()
      window.localStorage.setItem(`mw_order_${slug}`, result.order.public_token)
      navigate(`/site/${slug}/order/${result.order.public_token}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place order')
    } finally {
      setBusy(false)
    }
  }

  if (loading || authLoading) return <div className="container section"><PageLoader /></div>
  if (loadError || !website) return <div className="container section"><ErrorNote message={loadError ?? 'Website not found'} /></div>

  if (user && user.role !== 'customer') {
    return (
      <div className="container section">
        <div className="breadcrumbs"><Link to={`/site/${slug}`}>{website.website.name}</Link> / Checkout</div>
        <div className="card card-lg" style={{ maxWidth: 620, margin: '2rem auto', textAlign: 'center' }}>
          <div className="eyebrow">Customer checkout</div>
          <h1>Use a customer account to buy</h1>
          <p className="muted">
            You are signed in as {user.email} ({user.role}). Seller accounts cannot place buyer orders on this website.
            Sign out and use a customer account to continue.
          </p>
          <div className="row center" style={{ justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button className="btn btn-primary" type="button" onClick={() => void logout()}>Sign out</button>
            {user.role === 'seller' ? <Link className="btn btn-ghost" to={`/site/${slug}/admin`}>Website admin</Link> : null}
            <Link className="btn btn-ghost" to={`/site/${slug}`}>Back to website</Link>
          </div>
        </div>
      </div>
    )
  }

  if (website.website.require_login && !user) {
    const next = `${location.pathname}${location.search}`
    return (
      <div className="container section">
        <div className="breadcrumbs"><Link to={`/site/${slug}`}>{website.website.name}</Link> / Checkout</div>
        <div className="card card-lg" style={{ maxWidth: 620, margin: '2rem auto', textAlign: 'center' }}>
          <div className="eyebrow">Secure checkout</div>
          <h1>Sign in to buy</h1>
          <p className="muted">
            {website.seller.business_name} asks buyers to sign in before placing an order, so the order,
            tracking updates and support history stay in one account.
          </p>
          <div className="row center" style={{ justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <Link className="btn btn-primary" to={`/site/${slug}/login?next=${encodeURIComponent(next)}`}>Sign in or create account</Link>
            <Link className="btn btn-ghost" to={`/site/${slug}`}>Back to website</Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="container section">
      <div className="breadcrumbs"><Link to={`/site/${slug}`}>{website.website.name}</Link> / Checkout</div>
      <div className="row-between mb-2">
        <div>
          <h1 style={{ marginBottom: 4 }}>Checkout</h1>
          <p className="muted">This order is placed directly with {website.seller.business_name}. Payment and fulfilment are handled by the seller.</p>
        </div>
        <Link className="btn btn-ghost" to={`/site/${slug}`}>Back to website</Link>
      </div>

      {!website.website.accept_orders ? (
        <div className="alert alert-warning mb-2">This seller has not enabled orders on this website yet.</div>
      ) : null}
      {handoff ? <div className="alert alert-info mb-2">Items from your MinuteWay enquiry are pre-filled below.</div> : null}
      {!user ? (
        <div className="alert alert-info mb-2">
          You are checking out as a guest. <Link to={`/site/${slug}/login?next=${encodeURIComponent(`${location.pathname}${location.search}`)}`}>Sign in</Link> to keep this order in your account.
        </div>
      ) : null}
      <ErrorNote message={error} />
      {checkoutExtensions.length ? (
        <div className="site-checkout-apps">
          {checkoutExtensions.map((item) => (
            <div key={`${item.app_slug}-${item.kind}`}>
              <strong>{item.title}</strong>
              <span>{item.body}</span>
            </div>
          ))}
        </div>
      ) : null}

      <form className="split checkout-form" onSubmit={submit}>
        <div className="stack">
          <div className="card">
            <h3>Contact and delivery</h3>
            <div className="grid-2">
              <label className="small">Full name<input required value={form.customer_name} onChange={(event) => setForm({ ...form, customer_name: event.target.value })} /></label>
              <label className="small">Email<input required type="email" value={form.customer_email} onChange={(event) => setForm({ ...form, customer_email: event.target.value })} /></label>
              <label className="small">Phone<input required value={form.customer_phone} onChange={(event) => setForm({ ...form, customer_phone: event.target.value })} /></label>
              <label className="small">PIN code<input required value={form.shipping_pincode} onChange={(event) => setForm({ ...form, shipping_pincode: event.target.value })} /></label>
            </div>
            <label className="small">Delivery address<textarea required rows={3} value={form.shipping_address} onChange={(event) => setForm({ ...form, shipping_address: event.target.value })} /></label>
            <div className="grid-2">
              <label className="small">City<input required value={form.shipping_city} onChange={(event) => setForm({ ...form, shipping_city: event.target.value })} /></label>
              <label className="small">State<input value={form.shipping_state} onChange={(event) => setForm({ ...form, shipping_state: event.target.value })} /></label>
            </div>
            <label className="small">Order note<textarea rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Delivery instructions, GST details..." /></label>
          </div>

          <div className="card">
            <h3>Payment</h3>
            <label className="row small" style={{ gap: '0.5rem' }}>
              <input type="radio" checked={form.payment_method === 'cod'} onChange={() => setForm({ ...form, payment_method: 'cod' })} />
              Cash on delivery / pay seller on delivery
            </label>
            <label className="row small mt-1" style={{ gap: '0.5rem' }}>
              <input type="radio" checked={form.payment_method === 'online'} onChange={() => setForm({ ...form, payment_method: 'online' })} />
              Online payment — seller will share a secure payment link
            </label>
            <div className="disclaimer mt-2">
              Online gateway collection is being connected. For now, the seller can confirm payment from their orders page.
            </div>
          </div>
        </div>

        <aside className="card sticky">
          <h3>Order summary</h3>
          {!lines.length ? <div className="empty-state"><p>Your cart is empty.</p><Link className="btn btn-primary" to={`/site/${slug}`}>Browse products</Link></div> : null}
          <div className="stack" style={{ gap: '0.5rem' }}>
            {lines.map((line) => (
              <div key={line.product_id} className="row-between small">
                <span>{line.name}<div className="small muted">SKU {line.sku || '—'}</div></span>
                <span>{line.quantity} × {formatINR(line.unit_price_paise)}</span>
              </div>
            ))}
          </div>
          <div className="divider" />
          <div className="row-between"><span>Subtotal</span><span>{formatINR(total)}</span></div>
          <div className="row-between"><span>Shipping</span><span>Seller will confirm</span></div>
          {appFeePaise ? (
            <div className="row-between"><span>{codFeeExt?.config?.label || 'App fee'}</span><span>{formatINR(appFeePaise)}</span></div>
          ) : null}
          <div className="row-between" style={{ fontSize: '1.1rem', fontWeight: 800 }}><span>Total</span><span>{formatINR(estimatedTotal)}</span></div>
          <p className="small muted">Final fees are confirmed by the seller when the order is placed.</p>
          <button className="btn btn-primary mt-2" disabled={busy || !lines.length || !website.website.accept_orders} style={{ width: '100%' }}>
            {busy ? 'Placing order…' : 'Place order'}
          </button>
          <p className="small muted mt-1">You will get an order number and tracking link. No MinuteWay marketplace checkout is involved.</p>
        </aside>
      </form>
    </div>
  )
}
