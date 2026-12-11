import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorNote, PageLoader, StatusBadge, VerifiedBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate, formatINR } from '../../lib/format'
import type { Requirement, RequirementQuote } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function RequirementDetail() {
  const { id } = useParams()
  const { data, loading, error, reload } = useApi<Requirement>(id ? `/requirements/${id}` : null)
  const [busy, setBusy] = useState('')
  const [actionError, setActionError] = useState('')

  async function accept(quote: RequirementQuote) {
    if (!confirm(`Accept ${quote.seller?.business_name ?? 'this seller'}'s quote of ${formatINR(quote.total_paise)}?`)) return
    setBusy(quote.id)
    setActionError('')
    try {
      await api.post(`/requirements/${id}/quotes/${quote.id}/accept`)
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not accept quote')
    } finally {
      setBusy('')
    }
  }

  function shareRequirement() {
    if (!data) return
    const url = `${window.location.origin}/account/requirements/${data.id}`
    const text = `MinuteWay requirement ${data.number}: ${data.title}. Compare quotes here: ${url}`
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noreferrer')
  }

  async function closeRequirement() {
    if (!confirm('Close this requirement? Sellers will no longer be able to quote.')) return
    setBusy('close')
    setActionError('')
    try {
      await api.post(`/requirements/${id}/close`)
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not close requirement')
    } finally {
      setBusy('')
    }
  }

  if (loading) return <div className="container section"><PageLoader /></div>
  if (error || !data) return <div className="container section"><ErrorNote message={error ?? 'Requirement not found'} /></div>

  const quotes = data.quotes ?? []
  const best = quotes.reduce<RequirementQuote | null>(
    (current, quote) => (!current || quote.total_paise < current.total_paise ? quote : current),
    null,
  )
  const fastest = quotes.reduce<RequirementQuote | null>(
    (current, quote) => (!current || (quote.delivery_days > 0 && quote.delivery_days < current.delivery_days) ? quote : current),
    null,
  )
  const canAccept = data.status === 'open' || data.status === 'quoted'

  return (
    <div className="container section">
      <div className="breadcrumbs"><Link to="/account/requirements">My requirements</Link> / {data.number}</div>
      <div className="row-between mb-2">
        <div>
          <div className="row">
            <h1 style={{ margin: 0, fontSize: '2rem' }}>{data.title}</h1>
            <StatusBadge status={data.status} />
          </div>
          <div className="small muted">
            {data.number} · posted {formatDate(data.created_at)} · {data.quote_count} {data.quote_count === 1 ? 'quote' : 'quotes'}
            {data.expires_at ? ` · open until ${formatDate(data.expires_at)}` : ''}
          </div>
        </div>
        <div className="row">
          <button className="btn btn-ghost" onClick={shareRequirement}>Share on WhatsApp</button>
          {canAccept ? (
            <button className="btn btn-ghost" onClick={() => void closeRequirement()} disabled={busy === 'close'}>
              {busy === 'close' ? 'Closing…' : 'Close requirement'}
            </button>
          ) : null}
        </div>
      </div>

      <ErrorNote message={actionError} />

      <div className="split">
        <div className="stack">
          <div className="card">
            <div className="row-between">
              <h2 style={{ fontSize: '1.1rem', margin: 0 }}>Requirement</h2>
              <span className="small muted">Expires {formatDate(data.expires_at)}</span>
            </div>
            <p style={{ marginBottom: '0.8rem' }}>{data.description}</p>
            <div className="grid-2 small">
              <div><span className="muted">Quantity:</span> <strong>{data.quantity} {data.unit}</strong></div>
              <div><span className="muted">Delivery:</span> <strong>{data.delivery_city || 'Not specified'}{data.delivery_pincode ? ` · ${data.delivery_pincode}` : ''}</strong></div>
              <div><span className="muted">Budget:</span> <strong>{data.budget_min_paise || data.budget_max_paise ? `${data.budget_min_paise ? formatINR(data.budget_min_paise) : 'Any'} – ${data.budget_max_paise ? formatINR(data.budget_max_paise) : 'Any'}` : 'Open'}</strong></div>
              <div><span className="muted">Needed by:</span> <strong>{formatDate(data.needed_by)}</strong></div>
              <div><span className="muted">Category:</span> <strong>{data.category?.name ?? 'Any category'}</strong></div>
              <div><span className="muted">Contact:</span> <strong>{data.contact_name} · {data.contact_phone || data.contact_email}</strong></div>
            </div>
          </div>

          <div>
            <div className="row-between mb-2">
              <h2 style={{ fontSize: '1.2rem', margin: 0 }}>Seller quotations</h2>
              {best ? <span className="small muted">Lowest: {formatINR(best.total_paise)}</span> : null}
            </div>
            {quotes.length === 0 ? (
              <div className="empty">
                <strong>No quotations yet</strong>
                <div className="mt-1">Matching sellers have been notified. Quotes will appear here.</div>
              </div>
            ) : (
              <div className="stack">
                {quotes.map((quote) => (
                  <div key={quote.id} className="card quote-card" style={quote.status === 'accepted' ? { borderColor: 'var(--teal)' } : undefined}>
                    <div className="row-between">
                      <div>
                        <div className="row">
                          <strong>{quote.seller?.business_name ?? 'Seller'}</strong>
                          <VerifiedBadge seller={quote.seller} />
                          <StatusBadge status={quote.status} />
                          {best?.id === quote.id && quote.status === 'sent' ? <span className="badge badge-teal">Lowest landed cost</span> : null}
                          {fastest?.id === quote.id && quote.status === 'sent' && fastest.id !== best?.id ? <span className="badge badge-amber">Fastest delivery</span> : null}
                          {quote.seller?.avg_response_minutes ? <span className="badge">Replies in {Math.max(1, Math.round(quote.seller.avg_response_minutes))} min</span> : null}
                        </div>
                        <div className="small muted">
                          {quote.seller?.city ?? ''} · delivery in {quote.delivery_days} days · valid until {formatDate(quote.valid_until)}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>{formatINR(quote.total_paise)}</div>
                        <div className="small muted">Landed · {formatINR(quote.unit_price_paise)} / {data.unit} × {quote.quantity}</div>
                      </div>
                    </div>
                    {quote.message ? <p className="small" style={{ margin: '0.7rem 0 0' }}>{quote.message}</p> : null}
                    <div className="row-between mt-2">
                      <div className="small muted">
                        Product {formatINR(quote.subtotal_paise)} + tax {formatINR(quote.tax_paise)} + freight {formatINR(quote.shipping_paise)}
                      </div>
                      {canAccept && quote.status === 'sent' ? (
                        <div className="row">
                          <Link className="btn btn-ghost btn-sm" to={`/sellers/${quote.seller?.slug ?? ''}`}>
                            Ask seller
                          </Link>
                          <button className="btn btn-primary btn-sm" onClick={() => void accept(quote)} disabled={busy === quote.id}>
                            {busy === quote.id ? 'Accepting…' : 'Accept quote'}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <aside className="stack sticky">
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Compare quotes</h3>
            {quotes.length === 0 ? (
              <p className="small muted">Quotes will show here for easy comparison.</p>
            ) : (
              <div className="stack small">
                {quotes.map((quote) => (
                  <div key={quote.id} className="row-between">
                    <span>{quote.seller?.business_name ?? 'Seller'}</span>
                    <strong>{formatINR(quote.total_paise)}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>What happens next?</h3>
            <p className="small muted">
              Accepting a quote marks it as selected and closes the other quotes. MinuteWay does not
              collect payment. Confirm tax, delivery and payment terms directly with the seller.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
