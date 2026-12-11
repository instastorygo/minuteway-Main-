import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { formatINR, timeAgo } from '../../lib/format'
import type { Enquiry, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'

const FILTERS = [
  ['', 'All'],
  ['delivered_to_seller', 'Delivered'],
  ['viewed', 'Viewed'],
  ['contacted', 'Contacted'],
  ['quotation_sent', 'Quotation'],
  ['negotiation', 'Negotiation'],
  ['converted_externally', 'Converted'],
  ['closed', 'Closed'],
]

export default function MyEnquiries() {
  const [status, setStatus] = useState('')
  const { data, loading, error } = useApi<Page<Enquiry>>(`/enquiries${status ? `?status=${status}` : ''}`, [status])

  return (
    <div className="container section">
      <div className="row-between mb-2">
        <div>
          <div className="eyebrow">Customer account</div>
          <h1 style={{ margin: 0 }}>My enquiries</h1>
        </div>
        <div className="row">
          <Link className="btn btn-ghost btn-sm" to="/account/requirements">My requirements</Link>
          <Link className="btn btn-ghost btn-sm" to="/account/orders">My orders</Link>
          <Link className="btn btn-ghost btn-sm" to="/account/saved">Saved items</Link>
          <Link className="btn btn-primary btn-sm" to="/discover">New enquiry</Link>
        </div>
      </div>

      <div className="pill-row mb-2">
        {FILTERS.map(([value, label]) => (
          <button key={value} className={`pill ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)}>
            {label}
          </button>
        ))}
      </div>

      <ErrorNote message={error} />
      {loading ? (
        <PageLoader />
      ) : data && data.items.length > 0 ? (
        <div className="stack">
          {data.items.map((enquiry) => (
            <Link key={enquiry.id} to={`/account/enquiries/${enquiry.id}`} className="card card-hover">
              <div className="row-between">
                <div>
                  <div className="row">
                    <strong>{enquiry.number}</strong>
                    <StatusBadge status={enquiry.status} />
                  </div>
                  <div className="small muted">
                    {enquiry.seller?.business_name ?? 'Seller'} · {enquiry.item_count} {enquiry.item_count === 1 ? 'item' : 'items'} ·
                    indicative {formatINR(enquiry.estimated_total_paise)} · {timeAgo(enquiry.created_at)}
                  </div>
                </div>
                <span className="link">View →</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState title="No enquiries yet" action={<Link className="btn btn-primary" to="/discover">Discover products</Link>}>
          Send an enquiry to one or more sellers and track every response here.
        </EmptyState>
      )}
    </div>
  )
}
