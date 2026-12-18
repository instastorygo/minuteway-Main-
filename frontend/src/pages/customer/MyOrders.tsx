import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { formatDate, formatINR, titleCase } from '../../lib/format'
import type { Order, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'

const STATUSES = ['', 'pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'returned']

export default function MyOrders() {
  const [status, setStatus] = useState('')
  const path = `/account/orders?page_size=50${status ? `&status=${status}` : ''}`
  const { data, loading, error } = useApi<Page<Order>>(path, [status])

  return (
    <div className="container section">
      <div className="row-between mb-2">
        <div>
          <div className="eyebrow">Customer account</div>
          <h1 style={{ margin: 0 }}>My orders</h1>
        </div>
        <div className="row">
          <Link className="btn btn-ghost btn-sm" to="/account/profile">Profile settings</Link>
          <Link className="btn btn-ghost btn-sm" to="/account/enquiries">My enquiries</Link>
          <Link className="btn btn-ghost btn-sm" to="/account/saved">Saved items</Link>
          <Link className="btn btn-primary btn-sm" to="/discover">Discover products</Link>
        </div>
      </div>

      <div className="pill-row mb-2">
        {STATUSES.map((value) => (
          <button key={value || 'all'} className={`pill ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)}>
            {value ? titleCase(value) : 'All'}
          </button>
        ))}
      </div>

      <ErrorNote message={error} />
      {loading ? (
        <PageLoader />
      ) : data && data.items.length > 0 ? (
        <div className="stack">
          {data.items.map((order) => (
            <Link
              key={order.id}
              to={order.external_referral_code ? `/external-orders/${order.external_referral_code}` : order.website_slug ? `/site/${order.website_slug}/order/${order.public_token}` : '/account/orders'}
              className="card card-hover"
            >
              <div className="row-between">
                <div>
                  <div className="row">
                    <strong>{order.number}</strong>
                    <StatusBadge status={order.status} />
                    <span className="badge">{titleCase(order.payment_status)}</span>
                  </div>
                  <div className="small muted">
                    {order.seller_name || order.website_name || 'Seller'} · {order.items.length} {order.items.length === 1 ? 'item' : 'items'} ·
                    {' '}{formatINR(order.total_paise)} · {formatDate(order.placed_at)}
                  </div>
                </div>
                <span className="link">Track order →</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState title="No orders yet" action={<Link className="btn btn-primary" to="/discover">Discover products</Link>}>
          Orders you place on a seller's MinuteWay website appear here with their tracking link.
        </EmptyState>
      )}
    </div>
  )
}
