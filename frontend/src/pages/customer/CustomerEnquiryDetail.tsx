import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate, formatINR, titleCase } from '../../lib/format'
import { enquiryTypeLabel } from '../../lib/sellerTypes'
import type { Enquiry, HandoffLink } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function CustomerEnquiryDetail() {
  const { id } = useParams()
  const { data, loading, error, reload } = useApi<Enquiry>(id ? `/enquiries/${id}` : null)
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)

  async function startOrder() {
    setBusy(true)
    setActionError('')
    try {
      const result = await api.post<HandoffLink>(`/enquiries/${id}/handoff`)
      window.location.href = result.url
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not start this order')
    } finally {
      setBusy(false)
    }
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault()
    if (!message.trim()) return
    setBusy(true)
    setActionError('')
    try {
      await api.post(`/enquiries/${id}/messages`, { body: message })
      setMessage('')
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not send message')
    } finally {
      setBusy(false)
    }
  }

  async function cancelEnquiry() {
    if (!confirm('Cancel this enquiry? The seller will no longer see it as active.')) return
    setBusy(true)
    try {
      await api.post(`/enquiries/${id}/cancel`)
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not cancel')
    } finally {
      setBusy(false)
    }
  }

  async function openWhatsApp() {
    if (!data) return
    try {
      const result = await api.get<{ url: string; message: string }>(`/enquiries/${id}/whatsapp`)
      if (result.url) {
        window.open(result.url, '_blank', 'noreferrer')
        await api.post(`/enquiries/${id}/whatsapp-clicked`).catch(() => undefined)
      } else {
        setActionError(result.message)
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not open WhatsApp')
    }
  }

  async function requestSample() {
    setBusy(true)
    setActionError('')
    try {
      await api.post(`/enquiries/${id}/messages`, { body: 'Could you share a sample? Please confirm sample price, courier cost and dispatch time.' })
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not request a sample')
    } finally {
      setBusy(false)
    }
  }

  function shareEnquiry() {
    if (!data) return
    const url = `${window.location.origin}/account/enquiries/${data.id}`
    const text = `MinuteWay enquiry ${data.number} with ${data.seller?.business_name ?? 'a seller'}: ${url}`
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noreferrer')
  }

  if (loading) return <div className="container section"><PageLoader /></div>
  if (error || !data) return <div className="container section"><ErrorNote message={error ?? 'Enquiry not found'} /></div>

  return (
    <div className="container section">
      <div className="breadcrumbs"><Link to="/account/enquiries">My enquiries</Link> / {data.number}</div>
      <div className="row-between mb-2">
        <div>
          <div className="row">
            <h1 style={{ margin: 0, fontSize: '2rem' }}>{data.number}</h1>
            <StatusBadge status={data.status} />
          </div>
          <div className="small muted">
            {data.seller?.business_name} · sent {formatDate(data.created_at)} · indicative {formatINR(data.estimated_total_paise)} · {enquiryTypeLabel(data.enquiry_type)}
          </div>
        </div>
        <div className="row">
          {data.seller_website ? (
            <a
              className="btn btn-ghost"
              href={data.seller_website.mode === 'external' ? data.seller_website.external_url : `/site/${data.seller_website.slug}`}
              target="_blank"
              rel="noreferrer"
            >
              Visit seller website
            </a>
          ) : null}
          {data.seller_website && (data.seller_website.accept_orders || data.seller_website.mode === 'external') ? (
            <button className="btn btn-primary" onClick={() => void startOrder()} disabled={busy}>
              Order on seller website
            </button>
          ) : null}
          {data.whatsapp_url ? (
            <button className="btn btn-ghost" onClick={() => void openWhatsApp()}>Continue on WhatsApp</button>
          ) : null}
          <button className="btn btn-ghost" onClick={shareEnquiry}>Share</button>
          {!['cancelled', 'closed', 'spam'].includes(data.status) ? (
            <button className="btn btn-ghost" onClick={() => void cancelEnquiry()} disabled={busy}>Cancel enquiry</button>
          ) : null}
        </div>
      </div>

      <ErrorNote message={actionError} />
      <div className="split">
        <div className="stack">
          <div className="card">
            <h3>Items</h3>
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
            <div className="row mt-2" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
              {data.target_price_paise ? <span className="badge">Target {formatINR(data.target_price_paise)}</span> : null}
              {data.needed_by ? <span className="badge">Needed by {formatDate(data.needed_by)}</span> : null}
              {data.sample_required ? <span className="badge badge-teal">Sample requested</span> : null}
              {data.gst_invoice_required ? <span className="badge badge-teal">GST invoice needed</span> : null}
              {data.payment_terms_preference ? <span className="badge">{data.payment_terms_preference}</span> : null}
              {data.delivery_preference ? <span className="badge">{data.delivery_preference}</span> : null}
            </div>
            {!data.sample_required && !['cancelled', 'closed'].includes(data.status) ? (
              <div className="row mt-2">
                <button className="btn btn-ghost btn-sm" onClick={() => void requestSample()} disabled={busy}>
                  Request a sample
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => document.querySelector<HTMLInputElement>('input[placeholder="Reply to the seller"]')?.focus()}
                >
                  Ask a question
                </button>
              </div>
            ) : null}
          </div>

          {data.quotation ? (
            <div className="card quote-card">
              <div className="row-between">
                <div>
                  <h3 style={{ margin: 0 }}>Quotation</h3>
                  <div className="row mt-1" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
                    {data.seller?.verification_status === 'verified' ? <span className="badge badge-teal">Verified seller</span> : null}
                    {data.seller?.avg_response_minutes ? <span className="badge">Replies in {Math.max(1, Math.round(data.seller.avg_response_minutes))} min</span> : null}
                    <span className="badge">Quote received</span>
                  </div>
                </div>
                <span className="badge badge-teal">Valid until {formatDate(data.quotation.valid_until)}</span>
              </div>
              <div className="stack mt-2">
                {data.quotation.items.map((item) => (
                  <div key={item.id} className="row-between">
                    <span>{item.description} × {item.quantity}</span>
                    <strong>{formatINR(item.line_total_paise)}</strong>
                  </div>
                ))}
              </div>
              <div className="divider" />
              <div className="row-between"><span>Subtotal</span><span>{formatINR(data.quotation.subtotal_paise)}</span></div>
              <div className="row-between"><span>Tax</span><span>{formatINR(data.quotation.tax_paise)}</span></div>
              <div className="row-between"><span>Shipping</span><span>{formatINR(data.quotation.shipping_paise)}</span></div>
              <div className="row-between" style={{ fontSize: '1.1rem', fontWeight: 800 }}><span>Landed total</span><span>{formatINR(data.quotation.total_paise)}</span></div>
              <div className="small muted">Product + tax + freight. Compare this number, not only the unit price.</div>
              {data.quotation.message ? <p className="small muted mt-1">{data.quotation.message}</p> : null}
              <div className="disclaimer mt-2">
                This quotation is between you and the seller. MinuteWay does not collect payment.
              </div>
              <div className="row mt-2">
                <button className="btn btn-ghost btn-sm" onClick={() => document.querySelector<HTMLInputElement>('input[placeholder="Reply to the seller"]')?.focus()}>
                  Ask a question
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => void requestSample()} disabled={busy}>
                  Request sample
                </button>
                {data.whatsapp_url ? <button className="btn btn-primary btn-sm" onClick={() => void openWhatsApp()}>WhatsApp seller</button> : null}
              </div>
            </div>
          ) : null}

          <div className="card">
            <h3>Conversation</h3>
            <div className="chat mb-2">
              {(data.messages ?? []).length === 0 ? <div className="small muted">No messages yet.</div> : null}
              {(data.messages ?? []).map((item) => (
                <div key={item.id} className={`chat-bubble ${item.sender_role === 'customer' ? 'mine' : ''}`}>
                  <div>{item.body}</div>
                  <div className="chat-meta">{titleCase(item.sender_role)} · {formatDate(item.created_at)}</div>
                </div>
              ))}
            </div>
            <form className="row" onSubmit={sendMessage}>
              <input
                className="grow"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Reply to the seller"
                style={{ border: '1px solid var(--light-grey)', borderRadius: 10, padding: '0.7rem 0.85rem' }}
              />
              <button className="btn btn-primary" disabled={busy || !message.trim()}>Send</button>
            </form>
          </div>
        </div>

        <aside className="stack sticky">
          <div className="card">
            <h3>Seller</h3>
            <div style={{ fontWeight: 750 }}>{data.seller?.business_name}</div>
            <div className="small muted">{data.seller?.city}</div>
            {data.seller ? <Link className="link small" to={`/sellers/${data.seller.slug}`}>View business →</Link> : null}
            {data.seller_website ? (
              <a
                className="link small"
                href={data.seller_website.mode === 'external' ? data.seller_website.external_url : `/site/${data.seller_website.slug}`}
                target="_blank"
                rel="noreferrer"
              >
                Visit seller website →
              </a>
            ) : null}
            <div className="divider" />
            <h3 style={{ fontSize: '1rem' }}>Contact shared</h3>
            <div className="small">{data.contact_name}</div>
            <div className="small muted">{data.contact_email}</div>
            <div className="small muted">{data.contact_phone}</div>
            {data.company_name ? <div className="small muted">{data.company_name}</div> : null}
            {data.gstin ? <div className="small muted">GSTIN {data.gstin}</div> : null}
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Timeline</h3>
            <div className="timeline">
              {(data.events ?? []).map((event) => (
                <div className="timeline-item" key={event.id}>
                  <div className="small">{titleCase(event.event_type)}</div>
                  <div className="small muted">{event.note || (event.to_status ? `Status: ${titleCase(event.to_status)}` : '')} · {formatDate(event.created_at)}</div>
                </div>
              ))}
              {(data.events ?? []).length === 0 ? (
                <>
                  <div className="timeline-item"><div className="small">Enquiry sent</div><div className="small muted">{formatDate(data.created_at)}</div></div>
                  {data.viewed_at ? <div className="timeline-item"><div className="small">Viewed by seller</div><div className="small muted">{formatDate(data.viewed_at)}</div></div> : null}
                  {data.responded_at ? <div className="timeline-item"><div className="small">Seller responded</div><div className="small muted">{formatDate(data.responded_at)}</div></div> : null}
                  {data.closed_at ? <div className="timeline-item"><div className="small">Closed</div><div className="small muted">{formatDate(data.closed_at)}</div></div> : null}
                </>
              ) : null}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
