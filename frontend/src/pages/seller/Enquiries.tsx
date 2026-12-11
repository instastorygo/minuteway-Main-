import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { formatINR, timeAgo } from '../../lib/format'
import type { Enquiry, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function SellerEnquiries() {
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const { data, loading, error } = useApi<Page<Enquiry>>(
    `/seller/enquiries?page_size=50${status ? `&status=${status}` : ''}${search ? `&q=${encodeURIComponent(search)}` : ''}`,
    [status, search],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Enquiry inbox</h1>
          <p>Each buyer request is structured: items, quantities, contact and price snapshot.</p>
        </div>
      </div>
      <div className="row mb-2">
        <form
          className="row grow"
          onSubmit={(event) => {
            event.preventDefault()
            setSearch(q)
          }}
        >
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search enquiry number, buyer, company"
            style={{ border: '1px solid var(--light-grey)', borderRadius: 10, padding: '0.65rem 0.85rem', flex: 1 }}
          />
          <button className="btn btn-primary btn-sm" type="submit">Search</button>
        </form>
      </div>
      <div className="pill-row mb-2">
        {[['', 'All'], ['delivered_to_seller', 'New'], ['viewed', 'Viewed'], ['contacted', 'Contacted'], ['quotation_sent', 'Quoted'], ['negotiation', 'Negotiation'], ['converted_externally', 'Converted'], ['closed', 'Closed']].map(([value, label]) => (
          <button key={value} className={`pill ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)}>
            {label}
          </button>
        ))}
      </div>
      <ErrorNote message={error} />
      {loading ? <PageLoader /> : data && data.items.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Enquiry</th><th>Buyer</th><th>Items</th><th>Value</th><th>Status</th><th>Received</th><th></th></tr></thead>
            <tbody>
              {data.items.map((enquiry) => (
                <tr key={enquiry.id}>
                  <td><Link className="link" to={`/seller/enquiries/${enquiry.id}`}>{enquiry.number}</Link></td>
                  <td>{enquiry.contact_name}<div className="small muted">{enquiry.company_name || enquiry.contact_phone || enquiry.contact_email}</div></td>
                  <td>{enquiry.item_count}</td>
                  <td>{formatINR(enquiry.estimated_total_paise)}</td>
                  <td><StatusBadge status={enquiry.status} /></td>
                  <td className="small muted">{timeAgo(enquiry.created_at)}</td>
                  <td><Link className="btn btn-ghost btn-sm" to={`/seller/enquiries/${enquiry.id}`}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No enquiries in this view">New buyer enquiries will appear here.</EmptyState>
      )}
    </>
  )
}
