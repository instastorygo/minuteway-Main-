import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { formatDate, formatINR, titleCase } from '../lib/format'
import { api } from '../lib/api'
import { sellerTypeLabel } from '../lib/sellerTypes'
import { useSiteCart } from '../lib/siteCart'
import { trackSiteVisit } from '../lib/siteVisits'
import type { ExternalCheckout, PublicWebsite, PublicWebsiteProduct, SiteReview } from '../lib/types'
import { Avatar } from './ui'

function Stars({ rating, size = '1rem' }: { rating: number; size?: string }) {
  return (
    <span className="site-stars" style={{ fontSize: size }} aria-label={`${rating} out of 5`}>
      {'★'.repeat(Math.round(rating))}
      <span className="site-stars-empty">{'★'.repeat(5 - Math.round(rating))}</span>
    </span>
  )
}

function ProductTile({
  product,
  primary,
  onOpen,
  onAdd,
  onBuy,
  verifyLabel,
  onVerify,
}: {
  product: PublicWebsiteProduct
  primary: string
  onOpen: (product: PublicWebsiteProduct) => void
  onAdd?: (product: PublicWebsiteProduct) => void
  onBuy?: (product: PublicWebsiteProduct) => void
  verifyLabel?: string
  onVerify?: (product: PublicWebsiteProduct) => void
}) {
  return (
    <div className="site-product">
      <button type="button" className="site-product-link" onClick={() => onOpen(product)}>
        <div className="site-product-media">
          {product.image_path ? (
            <img src={product.image_path} alt={product.name} loading="lazy" />
          ) : (
            <span style={{ background: primary }}>{product.name.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
        <div className="site-product-body">
          <div className="row-between" style={{ gap: '0.4rem' }}>
            <span className="site-eyebrow">{product.category_name || titleCase(product.product_type)}</span>
            {product.stock_status !== 'in_stock' ? <span className="site-pill">{titleCase(product.stock_status)}</span> : null}
          </div>
          <h3>{product.name}</h3>
          <p>{product.description || 'Ask the seller for details and current availability.'}</p>
          <div className="row-between">
            <strong>{formatINR(product.price_paise)}</strong>
            <span className="small muted">MOQ {product.moq} {product.unit}</span>
          </div>
          {product.trust_id ? <span className="site-trust-line">✓ Trust identity issued</span> : null}
        </div>
      </button>
      {verifyLabel && product.trust_id && onVerify ? (
        <button type="button" className="site-verify-link" onClick={() => onVerify(product)}>
          {verifyLabel}
        </button>
      ) : null}
      {onAdd || onBuy ? (
        <div className="site-product-actions">
          {onBuy ? (
            <button type="button" className="site-add-cart" style={{ background: primary }} onClick={() => onBuy(product)}>
              Buy now
            </button>
          ) : null}
          {onAdd ? (
            <button type="button" className="site-add-cart site-add-cart-outline" onClick={() => onAdd(product)}>
              Add to cart
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function SiteChat({
  open,
  onClose,
  onOpen,
  websiteName,
  buyLabel,
  hasCheckout,
  whatsappUrl,
  onBuy,
  onReviews,
  onTrack,
}: {
  open: boolean
  onClose: () => void
  onOpen: () => void
  websiteName: string
  buyLabel: string
  hasCheckout: boolean
  whatsappUrl: string
  onBuy: () => void
  onReviews: () => void
  onTrack: () => void
}) {
  const [messages, setMessages] = useState<{ from: 'bot' | 'user'; text: string }[]>([
    { from: 'bot', text: `Hi! I'm the ${websiteName} shopping assistant. I can help you buy, check reviews or track an order.` },
  ])
  const [draft, setDraft] = useState('')

  function reply(text: string) {
    const lower = text.toLowerCase()
    if (lower.includes('buy') || lower.includes('checkout') || lower.includes('price')) {
      setMessages((current) => [...current, { from: 'bot', text: hasCheckout ? 'Opening the seller checkout link now. You can pay directly on their secure checkout.' : 'This seller has not added a checkout link yet. I can connect you on WhatsApp instead.' }])
      onBuy()
      return
    }
    if (lower.includes('review') || lower.includes('rating')) {
      setMessages((current) => [...current, { from: 'bot', text: 'Scrolling you to buyer reviews and feedback from this website.' }])
      onReviews()
      return
    }
    if (lower.includes('track') || lower.includes('order')) {
      setMessages((current) => [...current, { from: 'bot', text: 'Use the tracking link from your order confirmation, or open Track order below.' }])
      onTrack()
      return
    }
    if (lower.includes('whatsapp') || lower.includes('seller') || lower.includes('contact')) {
      setMessages((current) => [...current, { from: 'bot', text: whatsappUrl ? 'Opening WhatsApp so you can talk to the seller directly.' : 'Use the contact details at the bottom of this page.' }])
      if (whatsappUrl) window.open(whatsappUrl, '_blank', 'noreferrer')
      return
    }
    setMessages((current) => [...current, { from: 'bot', text: 'I can help with buying, reviews, order tracking or contacting the seller. Pick a quick action below.' }])
  }

  function send(text: string) {
    const value = text.trim()
    if (!value) return
    setMessages((current) => [...current, { from: 'user', text: value }])
    setDraft('')
    reply(value)
  }

  if (!open) {
    return (
      <button type="button" className="site-chat-launch" onClick={onOpen} aria-label="Open shopping assistant">
        <span>{hasCheckout ? 'Need help?' : 'Chat to buy'}</span>
      </button>
    )
  }

  return (
    <div className="site-chat" role="dialog" aria-label="Shopping assistant">
      <div className="site-chat-head">
        <div>
          <strong>{websiteName} assistant</strong>
          <div className="small">Buy, reviews, tracking</div>
        </div>
        <button type="button" className="site-chat-close" onClick={onClose} aria-label="Close chat">×</button>
      </div>
      <div className="site-chat-body">
        {messages.map((message, index) => (
          <div key={`${message.from}-${index}`} className={`site-chat-message ${message.from}`}>
            {message.text}
          </div>
        ))}
      </div>
      <div className="site-chat-actions">
        <button type="button" onClick={() => { setMessages((current) => [...current, { from: 'user', text: buyLabel }]); onBuy() }}>{buyLabel}</button>
        <button type="button" onClick={() => { setMessages((current) => [...current, { from: 'user', text: 'Show reviews' }]); onReviews() }}>Reviews</button>
        <button type="button" onClick={() => { setMessages((current) => [...current, { from: 'user', text: 'Track order' }]); onTrack() }}>Track order</button>
      </div>
      <form className="site-chat-form" onSubmit={(event) => { event.preventDefault(); send(draft) }}>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask about price, delivery, reviews…" />
        <button type="submit">Send</button>
      </form>
    </div>
  )
}

export function WebsiteView({ data, preview = false }: { data: PublicWebsite; preview?: boolean }) {
  const { website, seller, products, whatsapp_url, installed_apps, extensions = [], trust_badge } = data
  const headerTrust = extensions.find((item) => item.slot === 'storefront_header' && item.kind === 'trust_badge')
  const productTrust = extensions.find((item) => item.slot === 'product_page' && item.kind === 'product_trust')
  const warrantyExt = extensions.find((item) => item.kind === 'warranty')
  const loyaltyExt = extensions.find((item) => item.kind === 'loyalty')
  const whatsappExt = extensions.find((item) => item.kind === 'whatsapp')
  const verifyLabel = productTrust?.config?.button_label || 'Verify authenticity'
  const trustLabel = headerTrust?.title || trust_badge?.label || 'Trust identity verified'
  const theme = website.theme || { primary_color: '#143c6b', accent_color: '#f26522', background_color: '#f4f4f4' }
  const primary = theme.primary_color || '#143c6b'
  const accent = theme.accent_color || '#f26522'
  const background = theme.background_color || '#f4f4f4'
  const headline = website.homepage?.headline || website.name
  const subheadline = website.homepage?.subheadline || website.description || seller.description
  const about = website.homepage?.about || seller.description
  const showProducts = website.homepage?.show_products !== false
  const phone = website.contact_phone || seller.phone
  const email = website.contact_email || seller.notification_email
  const isExternal = website.mode === 'external' && website.external_url
  const cart = useSiteCart(website.slug)
  const navigate = useNavigate()
  const { user } = useAuth()
  const canOrder = website.accept_orders && !isExternal && !preview
  const hasExternalCheckout = Boolean(website.checkout_url)
  const [activeProduct, setActiveProduct] = useState<PublicWebsiteProduct | null>(null)
  const [chatOpen, setChatOpen] = useState(false)
  const [reviews, setReviews] = useState<SiteReview[]>(data.reviews ?? [])
  const [reviewFormOpen, setReviewFormOpen] = useState(false)
  const [reviewMessage, setReviewMessage] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [reviewBusy, setReviewBusy] = useState(false)
  const [review, setReview] = useState({ customer_name: '', rating: 5, title: '', body: '', order_token: '' })

  useEffect(() => {
    setReviews(data.reviews ?? [])
  }, [data.reviews])

  useEffect(() => {
    if (!preview) trackSiteVisit(website.slug, 'view')
  }, [preview, website.slug])

  const summary = useMemo(() => {
    if (!reviews.length) return { count: 0, average: 0, five_star: 0, verified: 0 }
    return {
      count: reviews.length,
      average: Math.round((reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length) * 10) / 10,
      five_star: reviews.filter((item) => item.rating === 5).length,
      verified: reviews.filter((item) => item.is_verified).length,
    }
  }, [reviews])

  const buyLabel = website.checkout_label || 'Buy now'
  const safety = data.safety
  const safetyLabel = safety.level === 'strong' ? 'Strong safety signals' : safety.level === 'good' ? 'Good safety signals' : 'Basic safety signals'

  async function startBuy(product?: PublicWebsiteProduct) {
    if (preview) {
      setChatOpen(true)
      return
    }
    if (hasExternalCheckout) {
      try {
        const result = await api.post<ExternalCheckout>(`/public/sites/${website.slug}/external-checkout`, {
          product_id: product?.id ?? null,
          quantity: 1,
          return_url: `${window.location.origin}/external-orders`,
        })
        window.location.assign(result.redirect_url)
      } catch {
        window.open(website.checkout_url, '_blank', 'noreferrer')
      }
      return
    }
    if (canOrder) {
      if (cart.lines.length) navigate(`/site/${website.slug}/checkout`)
      else scrollTo('products')
      return
    }
    if (whatsapp_url) {
      window.open(whatsapp_url, '_blank', 'noreferrer')
      return
    }
    setChatOpen(true)
  }

  function scrollTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function buyProduct() {
    if (!activeProduct) return
    cart.add(activeProduct.id)
    setActiveProduct(null)
    navigate(`/site/${website.slug}/checkout`)
  }

  function trackOrder() {
    const token = window.localStorage.getItem(`mw_order_${website.slug}`)
    if (token) {
      navigate(`/site/${website.slug}/order/${token}`)
    } else {
      scrollTo('contact')
    }
  }

  async function submitReview(event: React.FormEvent) {
    event.preventDefault()
    setReviewBusy(true)
    setReviewError('')
    setReviewMessage('')
    try {
      const created = await api.post<SiteReview>(`/public/sites/${website.slug}/reviews`, review)
      setReviews((current) => [created, ...current])
      setReview({ customer_name: '', rating: 5, title: '', body: '', order_token: '' })
      setReviewFormOpen(false)
      setReviewMessage('Thanks — your review is now live on this website.')
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Could not post review')
    } finally {
      setReviewBusy(false)
    }
  }

  return (
    <div className="site-shell" style={{ background }}>
      {preview ? (
        <div className="site-preview-bar">
          Draft preview · {website.status === 'published' ? 'Published' : 'Not visible to buyers yet'}
        </div>
      ) : null}
      <header className="site-header-bar">
        <div className="site-container site-header-inner">
          <a href="#top" className="site-brand">
            <Avatar name={website.name} src={website.logo_path || seller.logo_path} />
            <span>
              <strong>{website.name}</strong>
              <small>{sellerTypeLabel(seller.seller_type)} · {seller.city}</small>
            </span>
          </a>
          <nav className="site-nav">
            {showProducts && !isExternal ? <a href="#products">Products</a> : null}
            {website.show_reviews ? <a href="#reviews">Reviews</a> : null}
            <a href="#safety">Safety</a>
            <a href="#about">About</a>
            <a href="#contact">Contact</a>
            {user?.role === 'seller' ? (
              <a href={`/site/${website.slug}/admin`} className="site-nav-cart">Seller admin</a>
            ) : user?.role === 'customer' ? (
              <a href={`/site/${website.slug}/account`} className="site-nav-cart">My account</a>
            ) : user ? null : (
              <a href={`/site/${website.slug}/login?next=${encodeURIComponent(`/site/${website.slug}/checkout`)}`} className="site-nav-cart">Sign in</a>
            )}
            {canOrder ? (
              <a href="#cart" className="site-nav-cart" onClick={(event) => { event.preventDefault(); navigate(`/site/${website.slug}/checkout`) }}>
                Cart{cart.count ? ` (${cart.count})` : ''}
              </a>
            ) : null}
            <button type="button" className="site-cta" style={{ background: primary }} onClick={() => void startBuy()}>
              {hasExternalCheckout ? buyLabel : canOrder ? 'Order now' : 'Chat to buy'}
            </button>
          </nav>
        </div>
      </header>

      <section className="site-hero" id="top" style={{ background: `linear-gradient(135deg, ${primary}, ${accent})` }}>
        {website.banner_path || seller.banner_path ? (
          <img className="site-hero-bg" src={website.banner_path || seller.banner_path} alt="" />
        ) : null}
        <div className="site-container site-hero-inner">
          <div className="site-hero-copy">
            <span className="site-badge">
              {trust_badge?.verified ? `✓ ${trustLabel}` : seller.verification_status === 'verified' ? '✓ Verified seller website' : 'Independent seller website'}
            </span>
            <h1>{headline}</h1>
            <p>{subheadline || `Shop directly with ${website.name}.`}</p>
            <div className="row">
              <button type="button" className="site-button" style={{ background: 'white', color: primary }} onClick={() => void startBuy()}>
                {hasExternalCheckout ? buyLabel : canOrder ? 'Order on this website' : 'Chat to buy'}
              </button>
              <button type="button" className="site-button site-button-outline" onClick={() => setChatOpen(true)}>
                Ask the assistant
              </button>
              {whatsapp_url ? (
                <a className="site-button site-button-outline" href={whatsapp_url} target="_blank" rel="noreferrer">
                  WhatsApp
                </a>
              ) : null}
              {isExternal ? (
                <a className="site-button site-button-outline" href={website.external_url} target="_blank" rel="noreferrer">
                  Visit full website
                </a>
              ) : null}
            </div>
            <div className="site-hero-points">
              <span>✓ Buy directly from the seller</span>
              <span>✓ Checkout stays on this website</span>
              <span>✓ Reviews from real buyers</span>
              {trust_badge?.verified && trust_badge.verified_orders > 0 ? <span>✓ {trust_badge.verified_orders} verified order{trust_badge.verified_orders === 1 ? '' : 's'}</span> : null}
              {warrantyExt ? <span>✓ Warranty registration</span> : null}
              {loyaltyExt ? <span>★ {loyaltyExt.title}</span> : null}
            </div>
          </div>
          <div className="site-hero-card">
            <Avatar name={website.name} src={website.logo_path || seller.logo_path} large />
            <div>
              <strong>{seller.business_name}</strong>
              <div className="small">{seller.city}{seller.state ? `, ${seller.state}` : ''}</div>
            </div>
            <div className="site-stat-grid">
              <div><strong>{products.length}</strong><span>Products</span></div>
              <div><strong>{summary.average || '—'}</strong><span>Rating</span></div>
              <div><strong>{safety.score}</strong><span>Safety</span></div>
            </div>
            <button type="button" className="site-card-link" onClick={() => scrollTo('safety')}>
              {safetyLabel} · view checks →
            </button>
          </div>
        </div>
      </section>

      {headerTrust || loyaltyExt || whatsappExt ? (
        <section className="site-container site-app-strip">
          {headerTrust ? (
            <div>
              <strong>{headerTrust.title}</strong>
              <span>{headerTrust.body}</span>
            </div>
          ) : null}
          {loyaltyExt ? (
            <div>
              <strong>{loyaltyExt.title}</strong>
              <span>{loyaltyExt.body}</span>
            </div>
          ) : null}
          {whatsappExt ? (
            <div>
              <strong>{whatsappExt.title}</strong>
              <span>{whatsappExt.body}</span>
            </div>
          ) : null}
        </section>
      ) : null}

      {isExternal ? (
        <section className="site-section site-container">
          <div className="site-external-card">
            <span className="site-eyebrow">External website</span>
            <h2>{website.name} sells on their own website</h2>
            <p>This business has connected an existing website. Browse their full catalogue and check out directly with the seller.</p>
            <div className="row">
              <a className="site-button" style={{ background: primary }} href={website.external_url} target="_blank" rel="noreferrer">Visit {website.name}</a>
              <button type="button" className="site-button site-button-outline-dark" onClick={() => setChatOpen(true)}>Chat to buy</button>
            </div>
          </div>
        </section>
      ) : null}

      {showProducts && !isExternal ? (
        <section className="site-section site-container" id="products">
          <div className="site-section-head">
            <div>
              <span className="site-eyebrow">Catalogue</span>
              <h2>Products from {website.name}</h2>
            </div>
            <span className="small muted">Prices and MOQ set by the seller</span>
          </div>
          {products.length ? (
            <div className="site-product-grid">
              {products.map((product) => (
                <ProductTile
                  key={product.id}
                  product={product}
                  primary={primary}
                  onOpen={(product) => {
                    setActiveProduct(product)
                    if (!preview) trackSiteVisit(website.slug, 'product_view', { productId: product.id })
                  }}
                  onAdd={canOrder ? (item) => cart.add(item.id) : undefined}
                  onBuy={canOrder ? (item) => { cart.add(item.id); navigate(`/site/${website.slug}/checkout`) } : undefined}
                  verifyLabel={productTrust ? verifyLabel : undefined}
                  onVerify={(item) => navigate(`/trust/product/${item.trust_id}`)}
                />
              ))}
            </div>
          ) : (
            <div className="site-empty">This seller is preparing their catalogue.</div>
          )}
        </section>
      ) : null}

      {website.show_reviews ? (
        <section className="site-section site-container" id="reviews">
          <div className="site-section-head">
            <div>
              <span className="site-eyebrow">Buyer feedback</span>
              <h2>Reviews for {website.name}</h2>
            </div>
            <button type="button" className="site-button site-button-outline-dark" onClick={() => setReviewFormOpen((open) => !open)}>
              Write a review
            </button>
          </div>
          <div className="site-review-layout">
            <div className="site-review-summary">
              <div className="site-review-score">{summary.average || '—'}</div>
              <Stars rating={summary.average} size="1.25rem" />
              <div className="small muted">{summary.count} review{summary.count === 1 ? '' : 's'} · {summary.verified} verified orders</div>
              <div className="site-review-bars">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = reviews.filter((item) => item.rating === star).length
                  const width = reviews.length ? (count / reviews.length) * 100 : 0
                  return (
                    <div key={star} className="site-review-bar">
                      <span>{star}★</span>
                      <div><i style={{ width: `${width}%`, background: primary }} /></div>
                      <span>{count}</span>
                    </div>
                  )
                })}
              </div>
            </div>
            <div className="site-review-list">
              {reviews.length ? reviews.map((item) => (
                <div className="site-review-card" key={item.id}>
                  <div className="row-between">
                    <strong>{item.title || 'Buyer review'}</strong>
                    <Stars rating={item.rating} />
                  </div>
                  <p>{item.body}</p>
                  <div className="small muted">
                    {item.customer_name} · {formatDate(item.created_at)}
                    {item.is_verified ? <span className="site-verified">✓ Verified order</span> : null}
                  </div>
                </div>
              )) : <div className="site-empty">No reviews yet. Be the first to share feedback.</div>}
            </div>
          </div>
          {reviewFormOpen ? (
            <form className="site-review-form" onSubmit={submitReview}>
              <h3>Share your experience</h3>
              {reviewError ? <div className="site-form-error">{reviewError}</div> : null}
              <div className="site-form-grid">
                <label>Your name<input required value={review.customer_name} onChange={(event) => setReview({ ...review, customer_name: event.target.value })} /></label>
                <label>Rating
                  <select value={review.rating} onChange={(event) => setReview({ ...review, rating: Number(event.target.value) })}>
                    {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} star{value === 1 ? '' : 's'}</option>)}
                  </select>
                </label>
                <label className="full">Title<input value={review.title} onChange={(event) => setReview({ ...review, title: event.target.value })} placeholder="What stood out?" /></label>
                <label className="full">Review<textarea rows={3} value={review.body} onChange={(event) => setReview({ ...review, body: event.target.value })} placeholder="Quality, delivery, packaging, service…" /></label>
                <label className="full">Order token (optional, marks review as verified)<input value={review.order_token} onChange={(event) => setReview({ ...review, order_token: event.target.value })} placeholder="From your order tracking link" /></label>
              </div>
              <div className="row">
                <button className="site-button" style={{ background: primary }} disabled={reviewBusy} type="submit">{reviewBusy ? 'Posting…' : 'Post review'}</button>
                <button className="site-button site-button-outline-dark" type="button" onClick={() => setReviewFormOpen(false)}>Cancel</button>
              </div>
            </form>
          ) : null}
          {reviewMessage ? <div className="site-form-success">{reviewMessage}</div> : null}
        </section>
      ) : null}

      <section className="site-section site-container" id="safety">
        <div className="site-safety-card">
          <div className="site-safety-score">
            <div className="site-safety-ring" style={{ background: `conic-gradient(${primary} ${safety.score}%, #e2e8f0 0)` }}>
              <span>{safety.score}<small>/100</small></span>
            </div>
            <div>
              <span className="site-eyebrow">Site safety</span>
              <h2>{safetyLabel}</h2>
              <p className="small muted">MinuteWay checks identity, catalogue, contact, checkout and buyer feedback signals. This is not a payment guarantee.</p>
            </div>
          </div>
          <div className="site-safety-checks">
            {safety.checks.map((check) => (
              <div key={check.key} className={`site-safety-check ${check.status}`}>
                <span>{check.status === 'pass' ? '✓' : '•'}</span>
                <div><strong>{check.label}</strong><div className="small muted">{check.detail}</div></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="site-section site-container" id="about">
        <div className="site-about-grid">
          <div>
            <span className="site-eyebrow">About</span>
            <h2>Why buyers trust {website.name}</h2>
            <p>{about || 'This business is building its website. Chat with the seller to start a conversation.'}</p>
            {seller.verification_status === 'verified' ? (
              <div className="site-trust">✓ Verified business on MinuteWay</div>
            ) : null}
            {trust_badge && trust_badge.records > 0 ? (
              <div className="site-trust-ledger">
                <div><strong>{trust_badge.verified_orders}</strong><span>verified orders</span></div>
                <div><strong>{trust_badge.product_identities}</strong><span>product identities</span></div>
                <div><strong>{trust_badge.verified_records}</strong><span>trust records</span></div>
              </div>
            ) : null}
            <button type="button" className="site-button site-button-outline-dark mt-2" onClick={() => navigate(`/trust/seller/${seller.slug}`)}>
              View the trust ledger
            </button>
            {installed_apps.length ? (
              <div className="site-apps">
                <span className="site-eyebrow">Connected apps</span>
                <div className="row" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
                  {Array.from(new Set(extensions.map((item) => item.app_name))).map((app) => <span className="site-pill" key={app}>{app}</span>)}
                  {!extensions.length ? installed_apps.map((app) => <span className="site-pill" key={app}>{app}</span>) : null}
                </div>
              </div>
            ) : null}
          </div>
          <div className="site-info-card">
            <div><span>Business type</span><strong>{sellerTypeLabel(seller.seller_type)}</strong></div>
            <div><span>Location</span><strong>{seller.city || 'India'}{seller.state ? `, ${seller.state}` : ''}</strong></div>
            {seller.year_established ? <div><span>Established</span><strong>{seller.year_established}</strong></div> : null}
            {seller.gstin ? <div><span>GSTIN</span><strong>{seller.gstin}</strong></div> : null}
            {website.checkout_url ? <div><span>Checkout</span><strong>Seller website</strong></div> : null}
          </div>
        </div>
      </section>

      <section className="site-contact" id="contact" style={{ background: primary }}>
        <div className="site-container site-contact-inner">
          <div>
            <span className="site-eyebrow" style={{ color: 'rgba(255,255,255,0.8)' }}>Contact</span>
            <h2>Buy directly from {website.name}</h2>
            <p>Checkout stays on the seller's website. Chat with the assistant if you want help choosing a product.</p>
          </div>
          <div className="site-contact-actions">
            <button type="button" className="site-button" style={{ background: 'white', color: primary }} onClick={() => void startBuy()}>
              {hasExternalCheckout ? buyLabel : canOrder ? 'Order on this website' : 'Chat to buy'}
            </button>
            <button type="button" className="site-button site-button-outline" onClick={() => setChatOpen(true)}>Chat with assistant</button>
            {whatsapp_url ? <a className="site-button site-button-outline" href={whatsapp_url} target="_blank" rel="noreferrer">WhatsApp</a> : null}
            {phone ? <a className="site-contact-link" href={`tel:${phone}`}>{phone}</a> : null}
            {email ? <a className="site-contact-link" href={`mailto:${email}`}>{email}</a> : null}
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="site-container row-between">
          <span>© {new Date().getFullYear()} {website.name}. All rights reserved.</span>
          <span>Powered by MinuteWay · Seller storefront</span>
        </div>
      </footer>

      {activeProduct ? (
        <div className="site-modal-backdrop" onClick={() => setActiveProduct(null)}>
          <div className="site-modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={activeProduct.name}>
            <button type="button" className="site-modal-close" onClick={() => setActiveProduct(null)}>×</button>
            <div className="site-modal-media">
              {activeProduct.image_path ? (
                <img src={activeProduct.image_path} alt={activeProduct.name} />
              ) : <span style={{ background: primary }}>{activeProduct.name.slice(0, 1)}</span>}
            </div>
            <div className="site-modal-body">
              <span className="site-eyebrow">{activeProduct.category_name || titleCase(activeProduct.product_type)}</span>
              <h2>{activeProduct.name}</h2>
              <div className="site-modal-price">{formatINR(activeProduct.price_paise)} <span className="small muted">/ {activeProduct.unit}</span></div>
              <p>{activeProduct.description || 'Ask the seller for full product details.'}</p>
              <div className="site-modal-meta">
                <span>MOQ {activeProduct.moq} {activeProduct.unit}</span>
                <span>{titleCase(activeProduct.stock_status)}</span>
                {activeProduct.sku ? <span>SKU {activeProduct.sku}</span> : null}
                {activeProduct.warranty_policy ? <span>{activeProduct.warranty_policy}</span> : null}
              </div>
              {activeProduct.trust_id ? (
                <div className="site-trust-panel">
                  <div>
                    <strong>Verifiable product identity</strong>
                    <span className="small muted">ID {activeProduct.trust_id}</span>
                  </div>
                  <button type="button" className="site-button site-button-outline-dark" onClick={() => navigate(`/trust/product/${activeProduct.trust_id}`)}>
                    {productTrust ? verifyLabel : 'View trust record'}
                  </button>
                </div>
              ) : null}
              <div className="row mt-2">
                <button
                  type="button"
                  className="site-button"
                  style={{ background: primary }}
                  onClick={() => {
                    if (hasExternalCheckout) void startBuy(activeProduct)
                    else if (canOrder) buyProduct()
                    else void startBuy(activeProduct)
                  }}
                >
                  {hasExternalCheckout ? buyLabel : canOrder ? 'Buy on this website' : 'Chat to buy'}
                </button>
                {canOrder ? (
                  <button type="button" className="site-button site-button-outline-dark" onClick={() => { cart.add(activeProduct.id); setActiveProduct(null) }}>
                    Add to cart
                  </button>
                ) : null}
                <button type="button" className="site-button site-button-outline-dark" onClick={() => { setActiveProduct(null); setChatOpen(true) }}>
                  Ask about this
                </button>
              </div>
              <div className="small muted mt-2">
                {hasExternalCheckout ? "Checkout opens on the seller's own secure checkout link." : 'This seller handles checkout and delivery directly.'}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {!preview ? (
        <SiteChat
          open={chatOpen}
          onOpen={() => setChatOpen(true)}
          onClose={() => setChatOpen(false)}
          websiteName={website.name}
          buyLabel={buyLabel}
          hasCheckout={hasExternalCheckout || canOrder}
          whatsappUrl={whatsapp_url}
          onBuy={startBuy}
          onReviews={() => scrollTo('reviews')}
          onTrack={trackOrder}
        />
      ) : null}
    </div>
  )
}
