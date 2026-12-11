import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { queryString } from '../../lib/api'
import { formatINR, timeAgo } from '../../lib/format'
import type { Category, Page, Requirement } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function SellerRequirements() {
  const categories = useApi<Category[]>('/categories')
  const [q, setQ] = useState('')
  const [city, setCity] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')

  const path = useMemo(
    () => `/seller/requirements${queryString({
      q: q || undefined,
      city: city || undefined,
      category: category || undefined,
      status: status || undefined,
      page_size: 50,
    })}`,
    [q, city, category, status],
  )
  const requirements = useApi<Page<Requirement>>(path)

  return (
    <div className="container section">
      <div className="row-between mb-2">
        <div>
          <div className="eyebrow">Seller workspace</div>
          <h1 style={{ margin: 0 }}>Requirements</h1>
          <p className="muted" style={{ margin: '0.3rem 0 0' }}>
            Buyer requirements that match your business. Send a quote to start a conversation.
          </p>
        </div>
        <Link className="btn btn-ghost btn-sm" to="/seller/enquiries">My enquiries</Link>
      </div>

      <form className="card mb-2" onSubmit={(event) => event.preventDefault()}>
        <div className="row" style={{ gap: '0.6rem', flexWrap: 'wrap' }}>
          <input className="grow" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search requirement, buyer or city" />
          <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Delivery city" style={{ width: 150 }} />
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {(categories.data ?? []).map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Open and quoted</option>
            <option value="open">Open</option>
            <option value="quoted">Quoted</option>
            <option value="awarded">Awarded</option>
            <option value="closed">Closed</option>
          </select>
        </div>
      </form>

      <ErrorNote message={requirements.error} />
      {requirements.loading ? <PageLoader /> : requirements.data && requirements.data.items.length > 0 ? (
        <div className="stack">
          {requirements.data.items.map((requirement) => (
            <Link key={requirement.id} to={`/seller/requirements/${requirement.id}`} className="card card-hover">
              <div className="row-between">
                <div>
                  <div className="row">
                    <strong>{requirement.title}</strong>
                    <StatusBadge status={requirement.status} />
                    {requirement.my_quote ? <span className="badge badge-navy">Your quote: {requirement.my_quote.status}</span> : null}
                  </div>
                  <div className="small muted">
                    {requirement.number} · {requirement.quantity} {requirement.unit}
                    {requirement.delivery_city ? ` · ${requirement.delivery_city}` : ''}
                    {requirement.budget_max_paise ? ` · budget up to ${formatINR(requirement.budget_max_paise)}` : ''}
                    {' · '}{requirement.quote_count} {requirement.quote_count === 1 ? 'quote' : 'quotes'} · {timeAgo(requirement.created_at)}
                  </div>
                </div>
                <span className="link">{requirement.my_quote ? 'View quote' : 'Send quote'} →</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState title="No matching requirements yet">
          Post more products and complete your business profile so buyers can find you. New requirements appear here automatically.
        </EmptyState>
      )}
    </div>
  )
}
