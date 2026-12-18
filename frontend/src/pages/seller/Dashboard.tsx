import { Link } from 'react-router-dom'
import { ErrorNote, PageLoader, StatCard, StatusBadge } from '../../components/ui'
import { formatINR, timeAgo, titleCase } from '../../lib/format'
import type { Enquiry, Notification, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface Analytics {
  products: { total: number; active: number; draft: number; under_review: number }
  enquiries: { total: number; last_30_days: number; by_status: Record<string, number> }
  trust: { verification_status: string; response_rate: number; avg_response_minutes: number }
  top_products: { name: string; enquiries: number }[]
}

export default function SellerDashboard() {
  const analytics = useApi<Analytics>('/seller/analytics')
  const enquiries = useApi<Page<Enquiry>>('/seller/enquiries?page_size=5')
  const notifications = useApi<Notification[]>('/seller/notifications?limit=5')

  function retryAll() {
    void analytics.reload()
    void enquiries.reload()
    void notifications.reload()
  }

  if (analytics.loading) return <PageLoader />
  const data = analytics.data
  const hasError = Boolean(analytics.error || enquiries.error || notifications.error)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Overview</h1>
          <p>Your shop, enquiries and response performance.</p>
        </div>
        <div className="row">
          <Link className="btn btn-ghost btn-sm" to="/seller/profile">Edit profile</Link>
          <Link className="btn btn-primary btn-sm" to="/seller/products/new">Add product</Link>
        </div>
      </div>
      {hasError ? (
        <div className="alert alert-error mb-2">
          <div className="row-between" style={{ gap: '1rem', flexWrap: 'wrap' }}>
            <span>{analytics.error || enquiries.error || notifications.error}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={retryAll}>Retry</button>
          </div>
        </div>
      ) : null}

      {data && data.trust.verification_status !== 'verified' ? (
        <div className="alert alert-amber mb-2">
          Your business is not verified yet. A verified badge improves buyer confidence.{' '}
          <Link className="link" to="/seller/verification">Submit verification →</Link>
        </div>
      ) : null}

      <div className="stat-grid mb-2">
        <StatCard label="Active products" value={data ? data.products.active : '—'} hint={data ? `${data.products.total} total` : 'Unavailable'} />
        <StatCard label="Buyer enquiries" value={data ? data.enquiries.total : '—'} hint={data ? `${data.enquiries.last_30_days} in 30 days` : 'Unavailable'} />
        <StatCard label="Response rate" value={data ? `${Math.round(data.trust.response_rate)}%` : '—'} hint={data ? `${Math.round(data.trust.avg_response_minutes)} min average` : 'Unavailable'} />
        <StatCard label="Verification" value={data ? titleCase(data.trust.verification_status) : '—'} hint="Trust badge status" />
      </div>

      <div className="split">
        <div className="stack">
          <div className="card">
            <div className="row-between mb-2">
              <h3 style={{ margin: 0 }}>Recent buyer enquiries</h3>
              <Link className="link small" to="/seller/enquiries">View inbox →</Link>
            </div>
            {enquiries.loading ? <PageLoader /> : enquiries.error ? <ErrorNote message={enquiries.error} /> : enquiries.data && enquiries.data.items.length > 0 ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Enquiry</th><th>Buyer</th><th>Items</th><th>Status</th><th>Received</th></tr></thead>
                  <tbody>
                    {enquiries.data.items.map((enquiry) => (
                      <tr key={enquiry.id}>
                        <td><Link className="link" to={`/seller/enquiries/${enquiry.id}`}>{enquiry.number}</Link></td>
                        <td>{enquiry.contact_name}<div className="small muted">{enquiry.company_name || enquiry.delivery_city}</div></td>
                        <td>{enquiry.item_count} · {formatINR(enquiry.estimated_total_paise)}</td>
                        <td><StatusBadge status={enquiry.status} /></td>
                        <td className="small muted">{timeAgo(enquiry.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty"><strong>No enquiries yet</strong>Publish products and share your shop link.</div>
            )}
          </div>

          <div className="card">
            <h3>Top products by enquiries</h3>
            {data?.top_products?.length ? (
              <div className="stack" style={{ gap: '0.5rem' }}>
                {data.top_products.map((item) => (
                  <div key={item.name} className="row-between">
                    <span>{item.name}</span>
                    <span className="badge badge-teal">{item.enquiries} enquiries</span>
                  </div>
                ))}
              </div>
            ) : <div className="small muted">No enquiry data yet.</div>}
          </div>
        </div>

        <aside className="stack">
          <div className="card">
            <div className="row-between">
              <h3 style={{ margin: 0 }}>Notifications</h3>
              <Link className="link small" to="/seller/enquiries">Inbox</Link>
            </div>
            {notifications.loading ? <PageLoader /> : notifications.error ? <ErrorNote message={notifications.error} /> : notifications.data && notifications.data.length > 0 ? (
              <div className="stack mt-2" style={{ gap: '0.7rem' }}>
                {notifications.data.map((item) => (
                  <div key={item.id}>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{item.title}</div>
                    <div className="small muted">{item.body}</div>
                    <div className="small muted">{timeAgo(item.created_at)}</div>
                  </div>
                ))}
              </div>
            ) : <div className="small muted mt-1">No notifications yet.</div>}
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Quick actions</h3>
            <div className="stack" style={{ gap: '0.4rem' }}>
              <Link className="link" to="/seller/products">Manage products →</Link>
              <Link className="link" to="/seller/website">Build or connect your website →</Link>
              <Link className="link" to="/seller/integrations">Connect website / API →</Link>
              <Link className="link" to="/seller/apps">Browse apps →</Link>
              <Link className="link" to="/seller/analytics">See analytics →</Link>
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}
