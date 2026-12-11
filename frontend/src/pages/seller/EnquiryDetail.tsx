import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate, formatINR, titleCase } from '../../lib/format'
import { enquiryTypeLabel } from '../../lib/sellerTypes'
import type { Enquiry } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function SellerEnquiryDetail() {
  const { id } = useParams()
  const { data, loading, error, reload } = useApi<Enquiry>(id ? `/seller/enquiries/${id}` : null)
  const [quote, setQuote] = useState({ message: '', tax: '', shipping: '', valid_days: '7' })
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionInfo, setActionInfo] = useState('')
  const [busy, setBusy] = useState(false)

  async function updateStatus(status: string) {
    setBusy(true)
    setActionError('')
    try {
      await api.post(`/seller/enquiries/${id}/status`, { status })
      await reload()
      setActionInfo(`Enquiry marked ${status}.`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update status')
    } finally {
      setBusy(false)
    }
  }

  async function sendQuote(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setActionError('')
    try {
      await api.post(`/seller/enquiries/${id}/quote`, {
        message: quote.message,
        tax_paise: Math.round(Number(quote.tax || 0) * 100),
        shipping_paise: Math.round(Number(quote.shipping || 0) * 100),
        valid_days: Number(quote.valid_days || 7),
      })
      await reload()
      setActionInfo('Quotation sent to the buyer.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not send quotation')
    } finally {
      setBusy(false)
    }
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault()
    if (!message.trim()) return
    setBusy(true)
    try {
      await api.post(`/seller/enquiries/${id}/messages`, { body: message })
      setMessage('')
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not send message')
    } finally {
      setBusy(false)
    }
  }

  async function openCustomerWhatsApp() {
    try {
      const result = await api.get<{ url: string; message: string }>(`/seller/enquiries/${id}/whatsapp`)
      if (result.url) window.open(result.url, '_blank', 'noreferrer')
      else setActionError(result.message)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not open WhatsApp')
    }
  }

  if (loading) return <PageLoader />
  if (error || !data) return <ErrorNote message={error ?? 'Enquiry not found'} />

  return (
    <>
      <div className="page-head">
        <div>
          <div className="breadcrumbs"><Link to="/seller/enquiries">Enquiries</Link> / {data.number}</div>
          <div className="row"><h1 style={{ margin: 0 }}>{data.number}</h1><StatusBadge status={data.status} /></div>
          <p>Received {formatDate(data.created_at)} · indicative {formatINR(data.estimated_total_paise)} · {enquiryTypeLabel(data.enquiry_type)} · {data.buyer_type === 'business' ? 'B2B buyer' : 'Individual buyer'}</p>
        </div>
        <div className="row">
          {data.contact_phone ? <button className="btn btn-primary btn-sm" onClick={() => void openCustomerWhatsApp()}>WhatsApp buyer</button> : null}
          <button className="btn btn-ghost btn-sm" onClick={() => void updateStatus('contacted')} disabled={busy}>Mark contacted</button>
          <button className="btn btn-ghost btn-sm" onClick={() => void updateStatus('closed')} disabled={busy}>Close</button>
        </div>
      </div>
      <ErrorNote message={actionError} />
      {actionInfo ? <div className="alert alert-success mb-2">{actionInfo}</div> : null}
      <div className="split">
        <div className="stack">
          <div className="card">
            <h3>Requested items</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Product</th><th>Variant</th><th>Qty</th><th>Unit price</th><th>Line total</th></tr></thead>
                <tbody>
                  {(data.items ?? []).map((item) => (
                    <tr key={item.id}>
                      <td>{item.product_name}<div className="small muted">SKU {item.sku || '—'} · MOQ {item.moq}</div></td>
                      <td>{item.variant || 'Standard'}</td>
                      <td>{item.quantity} {item.unit}</td>
                      <td>{formatINR(item.unit_price_paise)}</td>
                      <td>{formatINR(item.line_total_paise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.requirements ? <div className="alert alert-info mt-2"><strong>Business requirements:</strong> {data.requirements}</div> : null}
            {data.message ? <div className="alert alert-info mt-2">{data.message}</div> : null}
          </div>

          <form className="card stack" onSubmit={sendQuote}>
            <div className="row-between">
              <h3 style={{ margin: 0 }}>Send quotation</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setQuote((current) => ({
                  ...current,
                  message: `Thank you for your enquiry. Availability: yes. Dispatch: 7 days after confirmation. Payment: 50% advance, balance before dispatch. GST invoice included. Freight: as per actuals. Please confirm quantity and delivery pincode.`,
                }))}
              >
                Use template
              </button>
            </div>
            <span className="small muted">Buyer sees this immediately. Keep it short and specific.</span>
            <div className="form-grid">
              <div className="field"><label>Tax (₹)</label><input inputMode="decimal" value={quote.tax} onChange={(event) => setQuote((current) => ({ ...current, tax: event.target.value }))} /></div>
              <div className="field"><label>Shipping (₹)</label><input inputMode="decimal" value={quote.shipping} onChange={(event) => setQuote((current) => ({ ...current, shipping: event.target.value }))} /></div>
              <div className="field"><label>Valid for (days)</label><input inputMode="numeric" value={quote.valid_days} onChange={(event) => setQuote((current) => ({ ...current, valid_days: event.target.value }))} /></div>
              <div className="field full"><label>Message</label><textarea value={quote.message} onChange={(event) => setQuote((current) => ({ ...current, message: event.target.value }))} placeholder="Delivery timeline, payment terms, notes…" /></div>
            </div>
            <button className="btn btn-primary" disabled={busy} type="submit">Send quotation</button>
          </form>

          <div className="card">
            <h3>Conversation</h3>
            <div className="chat mb-2">
              {(data.messages ?? []).length === 0 ? <div className="small muted">No messages yet.</div> : null}
              {(data.messages ?? []).map((item) => (
                <div key={item.id} className={`chat-bubble ${item.sender_role === 'seller' ? 'mine' : ''}`}>
                  <div>{item.body}</div>
                  <div className="chat-meta">{titleCase(item.sender_role)} · {formatDate(item.created_at)}</div>
                </div>
              ))}
            </div>
            <form className="row" onSubmit={sendMessage}>
              <input className="grow" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Reply to the buyer" style={{ border: '1px solid var(--light-grey)', borderRadius: 10, padding: '0.7rem 0.85rem' }} />
              <button className="btn btn-primary" disabled={busy || !message.trim()}>Send</button>
            </form>
          </div>
        </div>

        <aside className="stack">
          <div className="card">
            <h3>Buyer</h3>
            <div style={{ fontWeight: 750 }}>{data.contact_name}</div>
            <div className="small muted">{data.contact_email}</div>
            <div className="small muted">{data.contact_phone}</div>
            {data.company_name ? <div className="small muted">{data.company_name}</div> : null}
            {data.gstin ? <div className="small muted">GSTIN {data.gstin}</div> : null}
            <div className="divider" />
            <div className="small muted">Delivery</div>
            <div className="small">{data.delivery_city || 'Not specified'} {data.delivery_pincode}</div>
            {data.delivery_preference ? <div className="small muted">Preference: {data.delivery_preference}</div> : null}
            <div className="divider" />
            <div className="row" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
              {data.target_price_paise ? <span className="badge">Target {formatINR(data.target_price_paise)}</span> : null}
              {data.needed_by ? <span className="badge">By {formatDate(data.needed_by)}</span> : null}
              {data.sample_required ? <span className="badge badge-teal">Sample</span> : null}
              {data.gst_invoice_required ? <span className="badge badge-teal">GST invoice</span> : null}
              {data.payment_terms_preference ? <span className="badge">{data.payment_terms_preference}</span> : null}
            </div>
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Manage status</h3>
            <div className="stack" style={{ gap: '0.4rem' }}>
              {[
                ['contacted', 'Mark contacted'],
                ['negotiation', 'In negotiation'],
                ['converted_externally', 'Converted outside MinuteWay'],
                ['closed', 'Close enquiry'],
                ['spam', 'Mark spam'],
              ].map(([status, label]) => (
                <button key={status} className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void updateStatus(status)}>{label}</button>
              ))}
            </div>
            <div className="small muted mt-2">Spam removes this enquiry from your response-rate calculation. Converted means the buyer and seller completed the transaction elsewhere; MinuteWay does not create an order or payment.</div>
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Activity history</h3>
            <div className="timeline">
              {(data.events ?? []).map((event) => (
                <div className="timeline-item" key={event.id}>
                  <div className="small">{titleCase(event.event_type)}</div>
                  <div className="small muted">{event.note || (event.to_status ? `Status: ${titleCase(event.to_status)}` : '')} · {formatDate(event.created_at)}</div>
                </div>
              ))}
              {(data.events ?? []).length === 0 ? <div className="small muted">No activity recorded yet.</div> : null}
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}
