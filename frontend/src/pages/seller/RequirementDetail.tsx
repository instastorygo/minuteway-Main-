import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorNote, PageLoader, StatusBadge, SuccessNote } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate, formatINR } from '../../lib/format'
import type { Requirement } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function SellerRequirementDetail() {
  const { id } = useParams()
  const { data, loading, error, reload } = useApi<Requirement>(id ? `/seller/requirements/${id}` : null)
  const [busy, setBusy] = useState('')
  const [actionError, setActionError] = useState('')
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({
    quantity: '',
    unit_price: '',
    tax: '',
    shipping: '',
    delivery_days: '',
    valid_days: '15',
    message: '',
  })

  useEffect(() => {
    if (!data) return
    const quote = data.my_quote
    setForm({
      quantity: String(quote?.quantity ?? data.quantity),
      unit_price: quote ? String(quote.unit_price_paise / 100) : '',
      tax: quote ? String(quote.tax_paise / 100) : '',
      shipping: quote ? String(quote.shipping_paise / 100) : '',
      delivery_days: quote ? String(quote.delivery_days) : '',
      valid_days: '15',
      message: quote?.message ?? '',
    })
  }, [data])

  function update(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy('quote')
    setActionError('')
    setMessage('')
    try {
      await api.post(`/seller/requirements/${id}/quote`, {
        quantity: Number(form.quantity) || data?.quantity || 1,
        unit_price_paise: Math.round(Number(form.unit_price) * 100),
        tax_paise: form.tax ? Math.round(Number(form.tax) * 100) : 0,
        shipping_paise: form.shipping ? Math.round(Number(form.shipping) * 100) : 0,
        delivery_days: Number(form.delivery_days) || 0,
        valid_days: Number(form.valid_days) || 15,
        message: form.message.trim(),
      })
      await reload()
      setMessage(data?.my_quote ? 'Quote updated.' : 'Quote sent to the buyer.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not send quote')
    } finally {
      setBusy('')
    }
  }

  async function withdraw() {
    if (!confirm('Withdraw your quote? The buyer will no longer be able to accept it.')) return
    setBusy('withdraw')
    setActionError('')
    setMessage('')
    try {
      await api.post(`/seller/requirements/${id}/quote/withdraw`)
      await reload()
      setMessage('Quote withdrawn.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not withdraw quote')
    } finally {
      setBusy('')
    }
  }

  if (loading) return <div className="container section"><PageLoader /></div>
  if (error || !data) return <div className="container section"><ErrorNote message={error ?? 'Requirement not found'} /></div>

  const canQuote = data.status === 'open' || data.status === 'quoted'
  const ownQuote = data.my_quote
  const totalPaise = Math.round((Number(form.unit_price) || 0) * (Number(form.quantity) || 0) * 100)
    + Math.round((Number(form.tax) || 0) * 100)
    + Math.round((Number(form.shipping) || 0) * 100)

  return (
    <div className="container section">
      <div className="breadcrumbs"><Link to="/seller/requirements">Requirements</Link> / {data.number}</div>
      <div className="row-between mb-2">
        <div>
          <div className="row">
            <h1 style={{ margin: 0, fontSize: '2rem' }}>{data.title}</h1>
            <StatusBadge status={data.status} />
            {ownQuote ? <StatusBadge status={ownQuote.status} /> : null}
          </div>
          <div className="small muted">
            {data.number} · posted {formatDate(data.created_at)} · {data.quote_count} {data.quote_count === 1 ? 'quote' : 'quotes'} · open until {formatDate(data.expires_at)}
          </div>
        </div>
      </div>

      <ErrorNote message={actionError} />
      <SuccessNote message={message} />

      <div className="split">
        <div className="stack">
          <div className="card">
            <h2 style={{ fontSize: '1.1rem', marginTop: 0 }}>Buyer requirement</h2>
            <p>{data.description}</p>
            <div className="grid-2 small">
              <div><span className="muted">Quantity:</span> <strong>{data.quantity} {data.unit}</strong></div>
              <div><span className="muted">Delivery:</span> <strong>{data.delivery_city || 'Not specified'}{data.delivery_pincode ? ` · ${data.delivery_pincode}` : ''}</strong></div>
              <div><span className="muted">Budget:</span> <strong>{data.budget_min_paise || data.budget_max_paise ? `${data.budget_min_paise ? formatINR(data.budget_min_paise) : 'Any'} – ${data.budget_max_paise ? formatINR(data.budget_max_paise) : 'Any'}` : 'Open'}</strong></div>
              <div><span className="muted">Needed by:</span> <strong>{formatDate(data.needed_by)}</strong></div>
              <div><span className="muted">Category:</span> <strong>{data.category?.name ?? 'Any category'}</strong></div>
              <div><span className="muted">Buyer:</span> <strong>{data.contact_name || data.customer_name}</strong></div>
            </div>
            {data.contact_email || data.contact_phone ? (
              <div className="alert alert-success mt-2 small">
                Contact: {data.contact_name} · {data.contact_phone || 'No phone'} · {data.contact_email || 'No email'}
              </div>
            ) : (
              <div className="alert alert-amber mt-2 small">
                Buyer contact details unlock after you send a quote.
              </div>
            )}
          </div>

          <div className="card">
            <div className="row-between">
              <h2 style={{ fontSize: '1.1rem', margin: 0 }}>{ownQuote ? 'Update your quote' : 'Send a quote'}</h2>
              {ownQuote ? <span className="small muted">Current total: {formatINR(ownQuote.total_paise)}</span> : null}
            </div>
            {!canQuote ? (
              <p className="muted mt-2">This requirement is no longer accepting quotes.</p>
            ) : (
              <form className="stack mt-2" onSubmit={submit}>
                <div className="form-grid">
                  <div className="field">
                    <label>Quantity</label>
                    <input type="number" min="1" value={form.quantity} onChange={(event) => update('quantity', event.target.value)} required />
                  </div>
                  <div className="field">
                    <label>Unit price (₹ per {data.unit})</label>
                    <input type="number" min="0" step="0.01" value={form.unit_price} onChange={(event) => update('unit_price', event.target.value)} required />
                  </div>
                  <div className="field">
                    <label>Tax (₹)</label>
                    <input type="number" min="0" step="0.01" value={form.tax} onChange={(event) => update('tax', event.target.value)} />
                  </div>
                  <div className="field">
                    <label>Shipping (₹)</label>
                    <input type="number" min="0" step="0.01" value={form.shipping} onChange={(event) => update('shipping', event.target.value)} />
                  </div>
                  <div className="field">
                    <label>Delivery days</label>
                    <input type="number" min="0" value={form.delivery_days} onChange={(event) => update('delivery_days', event.target.value)} placeholder="10" />
                  </div>
                  <div className="field">
                    <label>Quote valid for</label>
                    <select value={form.valid_days} onChange={(event) => update('valid_days', event.target.value)}>
                      <option value="7">7 days</option>
                      <option value="15">15 days</option>
                      <option value="30">30 days</option>
                      <option value="60">60 days</option>
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label>Message to buyer</label>
                  <textarea value={form.message} onChange={(event) => update('message', event.target.value)} rows={3} placeholder="Material, brand, payment terms, dispatch details or anything else the buyer should know." maxLength={4000} />
                </div>
                <div className="row-between">
                  <div className="small muted">Estimated total: <strong>{formatINR(totalPaise)}</strong></div>
                  <div className="row">
                    {ownQuote && ownQuote.status === 'sent' ? (
                      <button className="btn btn-ghost" type="button" onClick={() => void withdraw()} disabled={busy === 'withdraw'}>
                        {busy === 'withdraw' ? 'Withdrawing…' : 'Withdraw quote'}
                      </button>
                    ) : null}
                    <button className="btn btn-primary" type="submit" disabled={busy === 'quote'}>
                      {busy === 'quote' ? 'Sending…' : ownQuote ? 'Update quote' : 'Send quote'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>

        <aside className="stack sticky">
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Your quote status</h3>
            {ownQuote ? (
              <div className="stack small">
                <div className="row-between"><span>Status</span><StatusBadge status={ownQuote.status} /></div>
                <div className="row-between"><span>Total</span><strong>{formatINR(ownQuote.total_paise)}</strong></div>
                <div className="row-between"><span>Delivery</span><strong>{ownQuote.delivery_days} days</strong></div>
                <div className="row-between"><span>Valid until</span><strong>{formatDate(ownQuote.valid_until)}</strong></div>
              </div>
            ) : (
              <p className="small muted">You have not quoted this requirement yet.</p>
            )}
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Good to know</h3>
            <p className="small muted">
              The buyer can compare your quote with other sellers. The buyer selects one quote.
              MinuteWay does not collect payment; confirm payment and delivery terms directly.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
