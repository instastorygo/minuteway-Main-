import { ErrorNote, PageLoader, StatCard } from '../../components/ui'
import { useApi } from '../../lib/useApi'

interface Analytics {
  products: { total: number; active: number; draft: number; under_review: number }
  enquiries: { total: number; last_30_days: number; by_status: Record<string, number> }
  trust: { verification_status: string; response_rate: number; avg_response_minutes: number }
  top_products: { name: string; enquiries: number }[]
}

export default function SellerAnalytics() {
  const { data, loading, error } = useApi<Analytics>('/seller/analytics')
  if (loading) return <PageLoader />
  return (
    <>
      <div className="page-head"><div><h1>Analytics</h1><p>Enquiry demand and response performance.</p></div></div>
      <ErrorNote message={error} />
      <div className="stat-grid mb-2">
        <StatCard label="Total enquiries" value={data?.enquiries.total ?? 0} hint={`${data?.enquiries.last_30_days ?? 0} last 30 days`} />
        <StatCard label="Response rate" value={`${Math.round(data?.trust.response_rate ?? 0)}%`} hint={`${Math.round(data?.trust.avg_response_minutes ?? 0)} min average`} />
        <StatCard label="Active products" value={data?.products.active ?? 0} hint={`${data?.products.total ?? 0} total`} />
        <StatCard label="Under review" value={data?.products.under_review ?? 0} hint="Moderation queue" />
      </div>
      <div className="grid-2">
        <div className="card">
          <h3>Enquiries by status</h3>
          {data && Object.keys(data.enquiries.by_status).length > 0 ? (
            <div className="stack" style={{ gap: '0.5rem' }}>
              {Object.entries(data.enquiries.by_status).map(([status, count]) => (
                <div className="row-between" key={status}><span style={{ textTransform: 'capitalize' }}>{status}</span><span className="badge badge-teal">{count}</span></div>
              ))}
            </div>
          ) : <div className="small muted">No enquiries yet.</div>}
        </div>
        <div className="card">
          <h3>Top products</h3>
          {data?.top_products.length ? (
            <div className="stack" style={{ gap: '0.5rem' }}>
              {data.top_products.map((item) => (
                <div className="row-between" key={item.name}><span>{item.name}</span><span className="badge badge-teal">{item.enquiries}</span></div>
              ))}
            </div>
          ) : <div className="small muted">No product enquiry data yet.</div>}
        </div>
      </div>
    </>
  )
}
