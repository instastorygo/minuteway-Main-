import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ErrorNote, PageLoader } from '../../components/ui'
import { formatINR } from '../../lib/format'
import type { ExternalOrderTracking as Tracking } from '../../lib/types'
import { useApi } from '../../lib/useApi'

const STATUS_LABELS: Record<string, string> = {
  redirected: 'Redirected to supplier',
  pending: 'Waiting for supplier',
  confirmed: 'Supplier confirmed order',
  packed: 'Supplier packed order',
  shipped: 'Supplier shipped order',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Returned',
}

const PAYMENT_LABELS: Record<string, string> = {
  pending: 'Payment not confirmed',
  paid: 'Supplier reports payment received',
  cod_pending: 'Cash on delivery pending',
  refunded: 'Refunded by supplier',
  failed: 'Payment failed',
}

const EVENT_LABELS: Record<string, string> = {
  order_confirmed: 'Supplier confirmed the order',
  order_paid: 'Supplier reported payment received',
  payment_received: 'Supplier reported payment received',
  order_shipped: 'Supplier shipped the order',
  order_delivered: 'Supplier marked the order delivered',
  order_cancelled: 'Supplier cancelled the order',
  order_failed: 'Supplier reported a payment failure',
  order_updated: 'Supplier updated the order',
}

function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export default function ExternalOrderTracking() {
  const { code: routeCode } = useParams()
  const [searchParams] = useSearchParams()
  const code = routeCode || searchParams.get('ref') || ''
  const { data, loading, error, reload } = useApi<Tracking>(code ? `/public/external-orders/${code}` : null)

  if (loading) return <div className="container section"><PageLoader /></div>
  if (error || !data) return <div className="container section"><ErrorNote message={error ?? 'Referral not found'} /></div>

  const status = STATUS_LABELS[data.status] || data.status
  const payment = PAYMENT_LABELS[data.payment_status] || data.payment_status

  return (
    <div className="container section">
      <div className="breadcrumbs">
        <Link to="/discover">Discover</Link> / Supplier checkout referral
      </div>
      <div className="split">
        <div className="stack">
          <div className="card">
            <div className="row-between">
              <span className="eyebrow">Supplier checkout referral</span>
              <span className="badge badge-teal">{status}</span>
            </div>
            <h1 style={{ fontSize: '1.8rem', marginTop: '0.35rem' }}>{data.product_name || 'Supplier order'}</h1>
            <p className="muted">
              {data.seller_name || 'Supplier'} · referral {data.referral_id}
              {data.variant_name ? ` · ${data.variant_name}` : ''}
            </p>
            <div className="alert alert-info">
              MinuteWay did not collect payment for this order. The supplier confirms the order and reports its status.
            </div>
            <div className="grid-2 mt-2">
              <div>
                <div className="small muted">Supplier order ID</div>
                <strong>{data.supplier_order_id || 'Not received yet'}</strong>
              </div>
              <div>
                <div className="small muted">MinuteWay order</div>
                <strong>{data.order_number || 'Created after supplier confirmation'}</strong>
              </div>
              <div>
                <div className="small muted">Payment status</div>
                <strong>{payment}</strong>
              </div>
              <div>
                <div className="small muted">Indicative total</div>
                <strong>{formatINR(data.total_paise)}</strong>
              </div>
            </div>
            <div className="row mt-2">
              <button className="btn btn-primary btn-sm" type="button" onClick={() => void reload()}>Refresh status</button>
              {data.product_id ? (
                <Link className="btn btn-ghost btn-sm" to={`/products/${data.product_id}`}>Back to product</Link>
              ) : null}
            </div>
          </div>

          <div className="card">
            <h2 style={{ fontSize: '1.25rem' }}>Status timeline</h2>
            {data.events.length ? (
              <div className="timeline mt-2">
                {data.events.map((event, index) => (
                  <div className="timeline-item" key={`${event.event_type}-${index}`}>
                    <div style={{ fontWeight: 700 }}>{EVENT_LABELS[event.event_type] || event.event_type}</div>
                    <div className="small muted">
                      {formatDateTime(event.occurred_at)}
                      {event.payment_status ? ` · Payment: ${PAYMENT_LABELS[event.payment_status] || event.payment_status}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty mt-2">
                <strong>Waiting for supplier confirmation</strong>
                MinuteWay has redirected the buyer to the supplier. This page updates when the supplier sends an order event.
              </div>
            )}
          </div>
        </div>

        <aside className="stack sticky">
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>What happens next</h3>
            <ol className="small muted" style={{ paddingLeft: '1.1rem', display: 'grid', gap: '0.45rem' }}>
              <li>You complete checkout on the supplier's website.</li>
              <li>The supplier generates its own order ID.</li>
              <li>The supplier sends a signed event to MinuteWay.</li>
              <li>This page shows the synced status.</li>
            </ol>
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Why MinuteWay shows this</h3>
            <p className="small muted mb-0">
              A redirect alone does not prove payment. MinuteWay only shows a confirmed order after the supplier
              reports it through the external order tracking API or a signed webhook.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
