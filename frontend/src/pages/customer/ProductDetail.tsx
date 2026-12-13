import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SellerCardView } from '../../components/SellerCard'
import { ErrorNote, PageLoader, StatusBadge, VerifiedBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useBasket } from '../../lib/basket'
import { formatINR } from '../../lib/format'
import { sellerTypeLabel } from '../../lib/sellerTypes'
import type { ExternalCheckout, Product } from '../../lib/types'
import { useApi } from '../../lib/useApi'

type AssistantMessage = { from: 'bot' | 'you'; text: string; href?: string; hrefLabel?: string }

export default function ProductDetail() {
  const { id } = useParams()
  const { data: product, loading, error } = useApi<Product>(id ? `/products/${id}` : null)
  const basket = useBasket()
  const { user } = useAuth()
  const buyerBlocked = Boolean(user && user.role !== 'customer')
  const navigate = useNavigate()
  const [quantity, setQuantity] = useState(1)
  const [variantId, setVariantId] = useState('')
  const [imageIndex, setImageIndex] = useState(0)
  const [showReport, setShowReport] = useState(false)
  const [reportReason, setReportReason] = useState('Misleading listing')
  const [reportDetails, setReportDetails] = useState('')
  const [reportMessage, setReportMessage] = useState('')
  const [saved, setSaved] = useState(false)
  const [assistantInput, setAssistantInput] = useState('')
  const [checkout, setCheckout] = useState<ExternalCheckout | null>(null)
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([
    {
      from: 'bot',
      text: 'Hi! I can help you buy this product, get the link, connect on WhatsApp, or understand payment, courier and invoice. What do you need?',
    },
  ])

  const variant = useMemo(
    () => product?.variants.find((item) => item.id === variantId) ?? null,
    [product, variantId],
  )
  const price = variant?.price_paise ?? product?.price_paise ?? 0
  const moq = variant?.moq ?? product?.moq ?? 1

  if (loading) return <div className="container section"><PageLoader /></div>
  if (error || !product) return <div className="container section"><ErrorNote message={error ?? 'Product not found'} /></div>

  const seller = product.seller
  const waNumber = (product.seller_whatsapp || seller?.whatsapp_number || seller?.phone || '').replace(/\D/g, '')
  const productLink = typeof window === 'undefined' ? '' : `${window.location.origin}/products/${product.id}`
  const responseLabel = seller?.avg_response_minutes
    ? `Usually replies in ${Math.max(1, Math.round(seller.avg_response_minutes))} min`
    : 'New seller · confirm response time'
  const priceBreaks = [...(product.price_breaks ?? [])].sort((a, b) => a.min_qty - b.min_qty)
  const hasB2BTerms = Boolean(
    product.gst_rate || product.hsn_code || product.lead_time_days || product.payment_terms ||
    product.sample_available || product.warranty_policy || product.return_policy ||
    product.delivery_cities || product.packaging_details || priceBreaks.length,
  )

  function getQuotes() {
    basket.add(product!, Math.max(quantity, moq), variant)
    navigate('/basket')
  }

  async function startExternalCheckout() {
    if (!product?.checkout_available) return
    setCheckoutBusy(true)
    setCheckoutError('')
    setCheckout(null)
    try {
      const result = await api.post<ExternalCheckout>(`/public/products/${product.id}/external-checkout`, {
        quantity: Math.max(quantity, moq),
        variant_id: variant?.id ?? null,
        return_url: `${window.location.origin}/external-orders`,
      })
      if (result.checkout_mode === 'minuteway') {
        navigate(result.redirect_url)
        return
      }
      setCheckout(result)
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Could not prepare supplier checkout')
    } finally {
      setCheckoutBusy(false)
    }
  }

  function assistantReply(question: string): AssistantMessage {
    const text = question.toLowerCase()
    if (text.includes('buy') || text.includes('order') || text.includes('site') || text.includes('website')) {
      if (product!.checkout_available) {
        return {
          from: 'bot',
          text: `Use the Buy from Supplier button. MinuteWay creates a referral, then ${seller?.business_name || 'the supplier'} handles checkout, payment, packing and delivery on their own website.`,
        }
      }
      return { from: 'bot', text: 'This seller has not enabled online checkout yet. Send an enquiry and they will confirm price, stock and delivery.' }
    }
    if (text.includes('link') || text.includes('share')) {
      return { from: 'bot', text: 'Here is the product link. Share it or open it in another tab.', href: productLink, hrefLabel: 'Open product link' }
    }
    if (text.includes('whatsapp') || text.includes('phone') || text.includes('contact') || text.includes('call')) {
      if (waNumber) {
        return {
          from: 'bot',
          text: `Chat with ${seller?.business_name || 'the seller'} on WhatsApp at ${waNumber}.`,
          href: `https://wa.me/${waNumber}?text=${encodeURIComponent(`Hello, I am asking about "${product!.name}" on MinuteWay.`)}`,
          hrefLabel: 'Open WhatsApp',
        }
      }
      return { from: 'bot', text: 'This seller has not added a WhatsApp number. Use the enquiry basket or their profile contact details.' }
    }
    if (text.includes('invoice') || text.includes('bill') || text.includes('receipt')) {
      return { from: 'bot', text: 'After checkout, open the order tracking page and click Invoice. It shows the seller, items, payment status and courier details. You can print it or save it as PDF.' }
    }
    if (text.includes('courier') || text.includes('track') || text.includes('delivery') || text.includes('ship')) {
      return { from: 'bot', text: 'After the seller ships, the order tracking page shows the courier name, tracking number and tracking link. When the seller marks the package ready, their package photos also appear there.' }
    }
    if (text.includes('pay') || text.includes('cod') || text.includes('online')) {
      return { from: 'bot', text: 'Payment happens on the seller’s own website, not on MinuteWay. The checkout shows whether the seller accepts COD or online payment. MinuteWay does not collect the money.' }
    }
    if (text.includes('price') || text.includes('cost') || text.includes('rate') || text.includes('moq')) {
      return { from: 'bot', text: `${product!.name} is listed at ${formatINR(price)} per ${product!.unit}. Minimum order quantity is ${moq}. Confirm the final price with the seller.` }
    }
    return { from: 'bot', text: 'I can help with the buy link, product link, WhatsApp contact, payment, delivery, courier tracking and invoice. Tap a quick button or ask me one of those.' }
  }

  function ask(question: string) {
    const clean = question.trim()
    if (!clean) return
    setAssistantMessages((messages) => [...messages, { from: 'you', text: clean }, assistantReply(clean)])
    setAssistantInput('')
  }

  async function copyProductLink() {
    if (!productLink) return
    try {
      await navigator.clipboard.writeText(productLink)
      setAssistantMessages((messages) => [...messages, { from: 'bot', text: 'Product link copied. You can paste it in WhatsApp or send it to a friend.' }])
    } catch {
      setAssistantMessages((messages) => [...messages, { from: 'bot', text: productLink, href: productLink, hrefLabel: 'Open product link' }])
    }
  }

  async function saveProduct() {
    if (!user) {
      setReportMessage('Sign in to save products.')
      return
    }
    try {
      await api.post(`/account/saved/products/${product!.id}`)
      setSaved(true)
    } catch (err) {
      setReportMessage(err instanceof Error ? err.message : 'Could not save product')
    }
  }

  async function submitReport(event: React.FormEvent) {
    event.preventDefault()
    try {
      await api.post('/reports', {
        target_type: 'product',
        target_id: product!.id,
        reason: reportReason,
        details: reportDetails,
      })
      setReportMessage('Report received. Our moderation team will review it.')
      setShowReport(false)
      setReportDetails('')
    } catch (err) {
      setReportMessage(err instanceof Error ? err.message : 'Could not submit report')
    }
  }

  return (
    <div className="container section">
      <div className="breadcrumbs">
        <Link to="/discover">Discover</Link> / {seller ? <Link to={`/sellers/${seller.slug}`}>{seller.business_name}</Link> : 'Product'} / {product.name}
      </div>
      <div className="split">
        <div>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ aspectRatio: '16 / 10', background: '#f1f5f9' }}>
              {product.images.length > 0 ? (
                <img
                  src={product.images[imageIndex]?.path}
                  alt={product.images[imageIndex]?.alt || product.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <div style={{ height: '100%', display: 'grid', placeItems: 'center', fontSize: '2rem', color: '#94a3b8', fontWeight: 800 }}>
                  MINUTEWAY
                </div>
              )}
            </div>
            {product.images.length > 1 ? (
              <div className="row" style={{ padding: '0.7rem' }}>
                {product.images.map((image, index) => (
                  <button
                    key={image.id}
                    onClick={() => setImageIndex(index)}
                    style={{ border: index === imageIndex ? '2px solid var(--teal)' : '1px solid var(--light-grey)', borderRadius: 8, padding: 0, width: 64, height: 48, overflow: 'hidden', background: 'none', cursor: 'pointer' }}
                  >
                    <img src={image.path} alt={image.alt} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="card mt-2">
            <h1 style={{ fontSize: '1.8rem' }}>{product.name}</h1>
            <div className="row mb-2">
              <StatusBadge status={product.product_type} />
              <StatusBadge status={product.stock_status} />
              {product.is_sponsored ? <span className="badge badge-amber">Sponsored</span> : null}
              {product.sku ? <span className="badge">SKU {product.sku}</span> : null}
              {product.trust_id ? <Link className="badge badge-teal" to={`/trust/product/${product.trust_id}`}>Verify product identity</Link> : null}
              <span className="small muted">{product.view_count} views</span>
            </div>
            <p style={{ whiteSpace: 'pre-wrap' }}>{product.description || 'The seller has not added a description yet.'}</p>
            <div className="row small muted">
              <span>Category: {product.category?.name ?? 'General'}</span>
              <span>·</span>
              <span>Location: {product.city || seller?.city}</span>
            </div>
          </div>

          {hasB2BTerms ? (
            <div className="card mt-2">
              <h3>B2B terms</h3>
              <div className="grid-2 small mt-2">
                {product.gst_rate ? <div><span className="muted">GST:</span> <strong>{product.gst_rate}%</strong>{product.hsn_code ? ` · HSN ${product.hsn_code}` : ''}</div> : null}
                {product.lead_time_days ? <div><span className="muted">Dispatch:</span> <strong>{product.lead_time_days} days</strong></div> : null}
                {product.payment_terms ? <div><span className="muted">Payment:</span> <strong>{product.payment_terms}</strong></div> : null}
                {product.delivery_cities ? <div><span className="muted">Delivery:</span> <strong>{product.delivery_cities}</strong></div> : null}
                {product.packaging_details ? <div><span className="muted">Packaging:</span> <strong>{product.packaging_details}</strong></div> : null}
                {product.warranty_policy ? <div><span className="muted">Warranty:</span> <strong>{product.warranty_policy}</strong></div> : null}
                {product.return_policy ? <div><span className="muted">Returns:</span> <strong>{product.return_policy}</strong></div> : null}
                {product.sample_available ? <div><span className="muted">Sample:</span> <strong>Available{product.sample_price_paise ? ` at ${formatINR(product.sample_price_paise)}` : ''}</strong></div> : null}
              </div>
              {priceBreaks.length > 0 ? (
                <>
                  <div className="divider" />
                  <div className="small muted">Price breaks</div>
                  <div className="stack small mt-1">
                    {priceBreaks.map((item) => (
                      <div key={item.min_qty} className="row-between">
                        <span>{item.min_qty}+ {product.unit}</span>
                        <strong>{formatINR(item.price_paise)} / {product.unit}</strong>
                      </div>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}

          <div className="card mt-2">
            <h3>Business enquiry</h3>
            <p className="small muted">
              This is an enquiry, not an order or payment. Confirm final price, availability,
              payment and delivery directly with the seller.
            </p>
            <div className="row">
              <button className="btn btn-ghost btn-sm" onClick={() => setShowReport((value) => !value)}>
                Report this listing
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => void saveProduct()}>
                {saved ? 'Saved ✓' : 'Save product'}
              </button>
            </div>
            {reportMessage ? <div className="alert alert-info mt-2">{reportMessage}</div> : null}
            {showReport ? (
              <form className="mt-2 stack" onSubmit={submitReport}>
                <div className="field">
                  <label>Reason</label>
                  <select value={reportReason} onChange={(event) => setReportReason(event.target.value)}>
                    <option>Misleading listing</option>
                    <option>Fake business</option>
                    <option>Prohibited product</option>
                    <option>Spam or duplicate</option>
                    <option>Other</option>
                  </select>
                </div>
                <div className="field">
                  <label>Details</label>
                  <textarea value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} />
                </div>
                <button className="btn btn-danger btn-sm" type="submit">Submit report</button>
              </form>
            ) : null}
          </div>
        </div>

        <aside className="stack sticky">
          <div className="card">
            <div className="small muted">Indicative price</div>
            <div style={{ fontSize: '2rem', fontWeight: 800 }}>{formatINR(price)}</div>
            <div className="small muted">per {product.unit} · MOQ {moq} · {seller ? sellerTypeLabel(seller.seller_type) : 'Business'}</div>
            <div className="row mt-1" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
              {seller?.verification_status === 'verified' ? <span className="badge badge-teal">Verified seller</span> : null}
              {product.gst_rate ? <span className="badge">GST invoice</span> : null}
              {product.lead_time_days ? <span className="badge">Ships in {product.lead_time_days} days</span> : null}
              {product.sample_available ? <span className="badge">Sample available</span> : null}
              {product.checkout_available ? (
                <span className="badge badge-teal">{product.checkout_mode === 'external' ? 'Supplier checkout' : 'Website checkout'}</span>
              ) : (
                <span className="badge">Enquiry only</span>
              )}
            </div>
            <div className="small muted mt-1">{responseLabel}</div>
            {product.wholesale_price_paise ? (
              <div className="badge badge-teal mt-1">Wholesale from {formatINR(product.wholesale_price_paise)}</div>
            ) : null}

            {product.variants.length > 0 ? (
              <div className="field mt-2">
                <label>Variant</label>
                <select value={variantId} onChange={(event) => setVariantId(event.target.value)}>
                  <option value="">Standard</option>
                  {product.variants.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} — {formatINR(item.price_paise)}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="row-between mt-2">
              <span className="small muted">Quantity</span>
              <div className="quantity">
                <button onClick={() => setQuantity((value) => Math.max(1, value - 1))}>−</button>
                <span>{quantity}</span>
                <button onClick={() => setQuantity((value) => value + 1)}>+</button>
              </div>
            </div>
            {buyerBlocked ? (
              <div className="alert alert-warning mt-2">
                Seller accounts cannot send buyer enquiries. Sign in with a customer account to buy or ask for quotes.
              </div>
            ) : (
              <>
                {product.checkout_available ? (
                  <>
                    <button
                      className="btn btn-primary btn-block mt-2"
                      onClick={() => void startExternalCheckout()}
                      disabled={checkoutBusy}
                    >
                      {checkoutBusy ? 'Preparing checkout…' : product.checkout_label || 'Buy from Supplier'}
                    </button>
                    <div className="small muted mt-1">
                      {product.checkout_mode === 'external'
                        ? 'You will complete checkout and payment on the supplier’s website. MinuteWay only tracks the referral.'
                        : 'You will complete checkout on the seller’s MinuteWay website.'}
                    </div>
                  </>
                ) : null}
                <button
                  className={`btn ${product.checkout_available ? 'btn-ghost' : 'btn-primary'} btn-block mt-2`}
                  onClick={getQuotes}
                >
                  Get quotes from verified sellers
                </button>
                <button
                  className="btn btn-ghost btn-block mt-1"
                  onClick={() => basket.add(product, Math.max(quantity, moq), variant)}
                >
                  Add to enquiry basket
                </button>
                {waNumber ? (
                  <a
                    className="btn btn-ghost btn-block mt-1"
                    href={`https://wa.me/${waNumber}?text=${encodeURIComponent(
                      `Hello ${seller?.business_name || 'there'}, I found "${product.name}" on MinuteWay. Is it available?`,
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Ask on WhatsApp
                  </a>
                ) : null}
                {checkoutError ? <div className="alert alert-error mt-2">{checkoutError}</div> : null}
                {checkout ? (
                  <div className="alert alert-info mt-2">
                    <strong>Redirected to supplier</strong>
                    <div className="small mt-1">
                      Referral {checkout.referral_code} created. Payment and order confirmation happen on{' '}
                      {checkout.seller_name || 'the supplier'}’s website. MinuteWay has not received payment.
                    </div>
                    <div className="row mt-2">
                      <a className="btn btn-primary btn-sm" href={checkout.redirect_url} target="_blank" rel="noreferrer">
                        Continue to supplier
                      </a>
                      <Link className="btn btn-ghost btn-sm" to={checkout.tracking_url}>Track referral</Link>
                    </div>
                  </div>
                ) : null}
              </>
            )}
            <div className="small muted mt-2">
              No payment is collected by MinuteWay. The seller confirms the final quotation.
            </div>
          </div>

          <div className="card">
            <div className="row-between">
              <h3 style={{ margin: 0 }}>MinuteWay assistant</h3>
              <span className="badge badge-teal">Bot</span>
            </div>
            <p className="small muted mt-1">
              Ask about buying, links, WhatsApp, payment, courier or invoice.
            </p>
            <div className="row" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => (product.checkout_available ? void startExternalCheckout() : ask('buy on seller website'))}
              >
                Buy from supplier
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copyProductLink()}>Copy link</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => ask('whatsapp seller')}>WhatsApp</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => ask('invoice and courier')}>Invoice / courier</button>
            </div>
            <div style={{ marginTop: '0.7rem', maxHeight: 230, overflowY: 'auto', display: 'grid', gap: '0.45rem' }}>
              {assistantMessages.map((message, index) => (
                <div
                  key={`${message.from}-${index}`}
                  style={{
                    justifySelf: message.from === 'you' ? 'end' : 'start',
                    maxWidth: '92%',
                    background: message.from === 'you' ? '#f26522' : '#f4f4f4',
                    color: message.from === 'you' ? 'white' : '#243b53',
                    borderRadius: 10,
                    padding: '0.5rem 0.65rem',
                    fontSize: '0.8rem',
                  }}
                >
                  <div>{message.text}</div>
                  {message.href ? (
                    <a
                      href={message.href}
                      target={message.href.startsWith('http') ? '_blank' : undefined}
                      rel="noreferrer"
                      style={{ display: 'inline-block', marginTop: 4, fontWeight: 700, color: message.from === 'you' ? 'white' : '#143c6b' }}
                    >
                      {message.hrefLabel || 'Open'} →
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
            <form
              className="row mt-2"
              style={{ gap: '0.35rem' }}
              onSubmit={(event) => {
                event.preventDefault()
                ask(assistantInput)
              }}
            >
              <input
                className="grow"
                value={assistantInput}
                onChange={(event) => setAssistantInput(event.target.value)}
                placeholder="Ask: buy, link, WhatsApp, invoice..."
              />
              <button className="btn btn-primary btn-sm" type="submit">Send</button>
            </form>
          </div>

          {seller ? (
            <div className="card">
              <SellerCardView seller={seller} />
              <VerifiedBadge seller={seller} />
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  )
}
