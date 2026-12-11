import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EmptyState, ErrorNote } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useBasket } from '../../lib/basket'
import { formatINR } from '../../lib/format'
import { ENQUIRY_TYPE_OPTIONS } from '../../lib/sellerTypes'
import type { Enquiry } from '../../lib/types'

const STEPS = ['What you need', 'Delivery & terms', 'Contact']

export default function Basket() {
  const basket = useBasket()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [form, setForm] = useState({
    contact_name: user?.name ?? '',
    contact_email: user?.email ?? '',
    contact_phone: user?.phone ?? '',
    company_name: '',
    gstin: '',
    delivery_city: '',
    delivery_pincode: '',
    message: '',
    requirements: '',
    enquiry_type: 'product',
    buyer_type: 'individual',
    target_price: '',
    needed_by: '',
    sample_required: 'no',
    gst_invoice_required: 'no',
    payment_terms_preference: '',
    delivery_preference: '',
  })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!user) return
    setForm((current) => ({
      ...current,
      contact_name: current.contact_name || user.name,
      contact_email: current.contact_email || user.email,
      contact_phone: current.contact_phone || user.phone,
    }))
  }, [user])

  function update(field: string, value: string) {
    setForm((current) => {
      const next = { ...current, [field]: value }
      if (field === 'buyer_type') {
        next.gst_invoice_required = value === 'business' ? 'yes' : current.gst_invoice_required
      }
      return next
    })
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    if (!user) {
      navigate('/auth?next=/basket')
      return
    }
    if (!form.contact_name.trim() || !form.contact_email.trim()) {
      setError('Add your name and email so sellers can send quotes.')
      setStep(3)
      return
    }
    setSubmitting(true)
    try {
      const payload = {
        items: basket.items.map((item) => ({
          product_id: item.product.id,
          variant_id: item.variant?.id ?? null,
          quantity: item.quantity,
        })),
        message: form.message,
        contact_name: form.contact_name,
        contact_email: form.contact_email,
        contact_phone: form.contact_phone,
        company_name: form.company_name,
        gstin: form.gstin,
        delivery_city: form.delivery_city,
        delivery_pincode: form.delivery_pincode,
        requirements: form.requirements,
        enquiry_type: form.enquiry_type,
        buyer_type: form.buyer_type,
        target_price_paise: form.target_price ? Math.round(Number(form.target_price) * 100) : null,
        needed_by: form.needed_by ? new Date(form.needed_by).toISOString() : null,
        sample_required: form.sample_required === 'yes',
        gst_invoice_required: form.gst_invoice_required === 'yes',
        payment_terms_preference: form.payment_terms_preference,
        delivery_preference: form.delivery_preference,
        idempotency_key: basket.checkoutKey,
      }
      const result = await api.post<{ enquiries: Enquiry[] }>('/enquiries', payload)
      sessionStorage.setItem('mw:last-enquiries', JSON.stringify(result.enquiries))
      basket.clear()
      navigate('/enquiry/success')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the enquiry')
    } finally {
      setSubmitting(false)
    }
  }

  if (user && user.role !== 'customer') {
    return (
      <div className="container section">
        <EmptyState
          title="Seller accounts cannot send enquiries"
          action={<Link className="btn btn-primary" to={user.role === 'seller' ? '/seller' : '/'}>Go to dashboard</Link>}
        >
          Buyer enquiries need a customer account. Sign in with a customer account to buy or send enquiries.
          Seller accounts manage products, enquiries and orders from the seller dashboard.
        </EmptyState>
      </div>
    )
  }

  if (basket.items.length === 0) {
    return (
      <div className="container section">
        <EmptyState
          title="Your enquiry basket is empty"
          action={<Link className="btn btn-primary" to="/discover">Discover products</Link>}
        >
          Add products from one or more sellers. We split the enquiry automatically.
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="container section">
      <div className="breadcrumbs"><Link to="/discover">Discover</Link> / Enquiry basket</div>
      <div className="row-between mb-2">
        <div>
          <h1 style={{ fontSize: '2rem', margin: 0 }}>Get quotes</h1>
          <p className="mb-0">
            {basket.items.length} product line{basket.items.length === 1 ? '' : 's'} · {basket.count} unit{basket.count === 1 ? '' : 's'} from {basket.groups.length} seller
            {basket.groups.length === 1 ? '' : 's'}.
          </p>
        </div>
        <div className="badge badge-amber">Enquiry only — no payment</div>
      </div>

      <div className="stepper mb-2">
        {STEPS.map((label, index) => {
          const number = index + 1
          return (
            <div key={label} className={`step ${step === number ? 'active' : ''} ${step > number ? 'done' : ''}`}>
              <span className="step-dot">{step > number ? '✓' : number}</span>
              <span>{label}</span>
            </div>
          )
        })}
      </div>

      <div className="split">
        <div className="stack">
          {basket.groups.map((group) => (
            <div key={group.seller.id} className="card">
              <div className="row-between">
                <div>
                  <div className="small muted">Seller</div>
                  <Link className="link" to={`/sellers/${group.seller.slug}`} style={{ fontWeight: 750 }}>
                    {group.seller.business_name}
                  </Link>
                  <div className="small muted">{group.seller.city}</div>
                </div>
                <div className="badge badge-teal">Separate enquiry will be created</div>
              </div>
              <div className="divider" />
              <div className="stack">
                {group.items.map((item) => (
                  <div key={item.key} className="row-between">
                    <div>
                      <div style={{ fontWeight: 700 }}>{item.product.name}</div>
                      <div className="small muted">
                        {item.variant ? `${item.variant.name} · ` : ''}
                        {formatINR(item.unitPricePaise)} per {item.product.unit} · MOQ {item.variant?.moq ?? item.product.moq}
                      </div>
                    </div>
                    <div className="row">
                      <div className="quantity">
                        <button onClick={() => basket.updateQuantity(item.key, item.quantity - 1)}>−</button>
                        <span>{item.quantity}</span>
                        <button onClick={() => basket.updateQuantity(item.key, item.quantity + 1)}>+</button>
                      </div>
                      <div style={{ fontWeight: 750, minWidth: 90, textAlign: 'right' }}>
                        {formatINR(item.unitPricePaise * item.quantity)}
                      </div>
                      <button className="icon-btn" onClick={() => basket.remove(item.key)} title="Remove">×</button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="row-between mt-2">
                <span className="small muted">Indicative subtotal</span>
                <strong>{formatINR(group.subtotalPaise)}</strong>
              </div>
            </div>
          ))}
          <div className="disclaimer">
            The amounts shown are indicative. The seller will confirm the final quotation,
            availability, taxes, shipping and payment method.
          </div>
          <div className="trust-panel">
            <strong>Why send through MinuteWay?</strong>
            <div>✓ Your contact is shared only with the selected sellers</div>
            <div>✓ Structured quotes are easier to compare</div>
            <div>✓ No payment is collected by MinuteWay</div>
            <div>✓ You keep one record of every enquiry</div>
          </div>
        </div>

        <form className="card sticky" onSubmit={submit}>
          {step === 1 ? (
            <>
              <h3>What do you need?</h3>
              <p className="small muted">A few details help sellers quote accurately instead of guessing.</p>
              <div className="stack">
                <div className="field">
                  <label>Target price per unit (₹, optional)</label>
                  <input inputMode="decimal" value={form.target_price} onChange={(event) => update('target_price', event.target.value)} placeholder="e.g. 500" />
                </div>
                <div className="field">
                  <label>Needed by (optional)</label>
                  <input type="date" value={form.needed_by} onChange={(event) => update('needed_by', event.target.value)} />
                </div>
                <div className="row">
                  <div className="field grow">
                    <label>Sample required?</label>
                    <select value={form.sample_required} onChange={(event) => update('sample_required', event.target.value)}>
                      <option value="no">No sample needed</option>
                      <option value="yes">Yes, send a sample</option>
                    </select>
                  </div>
                  <div className="field grow">
                    <label>GST invoice?</label>
                    <select value={form.gst_invoice_required} onChange={(event) => update('gst_invoice_required', event.target.value)}>
                      <option value="no">Not required</option>
                      <option value="yes">Yes, GST invoice needed</option>
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label>Enquiry type</label>
                  <select value={form.enquiry_type} onChange={(event) => update('enquiry_type', event.target.value)}>
                    {ENQUIRY_TYPE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <ErrorNote message={error} />
                <button className="btn btn-primary btn-block" type="button" onClick={() => setStep(2)}>Continue to delivery →</button>
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <h3>Delivery and terms</h3>
              <p className="small muted">Sellers use this to quote freight and a realistic dispatch date.</p>
              <div className="stack">
                <div className="row">
                  <div className="field grow">
                    <label>Delivery city</label>
                    <input value={form.delivery_city} onChange={(event) => update('delivery_city', event.target.value)} placeholder="Hyderabad" />
                  </div>
                  <div className="field" style={{ width: 120 }}>
                    <label>Pincode</label>
                    <input value={form.delivery_pincode} onChange={(event) => update('delivery_pincode', event.target.value)} placeholder="500001" />
                  </div>
                </div>
                <div className="field">
                  <label>Delivery preference</label>
                  <select value={form.delivery_preference} onChange={(event) => update('delivery_preference', event.target.value)}>
                    <option value="">No preference</option>
                    <option value="Standard delivery">Standard delivery</option>
                    <option value="Express delivery">Express delivery</option>
                    <option value="Pickup from seller">Pickup from seller</option>
                    <option value="Deliver to multiple locations">Deliver to multiple locations</option>
                  </select>
                </div>
                <div className="field">
                  <label>Payment terms</label>
                  <select value={form.payment_terms_preference} onChange={(event) => update('payment_terms_preference', event.target.value)}>
                    <option value="">No preference</option>
                    <option value="Advance payment">Advance payment</option>
                    <option value="Part advance, part on delivery">Part advance, part on delivery</option>
                    <option value="Cash on delivery">Cash on delivery</option>
                    <option value="Credit terms">Credit terms</option>
                  </select>
                </div>
                <div className="field">
                  <label>Business requirements (optional)</label>
                  <textarea value={form.requirements} onChange={(event) => update('requirements', event.target.value)} placeholder="Bulk quantity, delivery schedule, customisation, packaging…" />
                </div>
                <div className="field">
                  <label>Message to seller</label>
                  <textarea value={form.message} onChange={(event) => update('message', event.target.value)} placeholder="Ask about availability, pricing and delivery…" />
                </div>
                <ErrorNote message={error} />
                <div className="row">
                  <button className="btn btn-ghost" type="button" onClick={() => setStep(1)}>← Back</button>
                  <button className="btn btn-primary grow" type="button" onClick={() => setStep(3)}>Continue to contact →</button>
                </div>
              </div>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <h3>Where should sellers send quotes?</h3>
              <p className="small muted">Only the sellers in this enquiry see these details.</p>
              <div className="stack">
                <div className="field">
                  <label>Name</label>
                  <input required value={form.contact_name} onChange={(event) => update('contact_name', event.target.value)} />
                </div>
                <div className="field">
                  <label>Email</label>
                  <input required type="email" value={form.contact_email} onChange={(event) => update('contact_email', event.target.value)} />
                </div>
                <div className="field">
                  <label>Phone / WhatsApp</label>
                  <input value={form.contact_phone} onChange={(event) => update('contact_phone', event.target.value)} />
                </div>
                <div className="field">
                  <label>Buying as</label>
                  <select value={form.buyer_type} onChange={(event) => update('buyer_type', event.target.value)}>
                    <option value="individual">Individual buyer (B2C)</option>
                    <option value="business">Business buyer (B2B)</option>
                  </select>
                </div>
                <div className="field">
                  <label>Company (optional)</label>
                  <input value={form.company_name} onChange={(event) => update('company_name', event.target.value)} />
                </div>
                <div className="field">
                  <label>GSTIN (optional)</label>
                  <input value={form.gstin} onChange={(event) => update('gstin', event.target.value)} />
                </div>
                <ErrorNote message={error} />
                <div className="row">
                  <button className="btn btn-ghost" type="button" onClick={() => setStep(2)}>← Back</button>
                  <button className="btn btn-primary grow" disabled={submitting} type="submit">
                    {submitting ? 'Sending…' : `Send ${basket.groups.length} ${basket.groups.length === 1 ? 'enquiry' : 'enquiries'}`}
                  </button>
                </div>
                <div className="small muted">By sending, you agree to share these details only with the selected sellers.</div>
              </div>
            </>
          ) : null}
        </form>
      </div>
    </div>
  )
}
