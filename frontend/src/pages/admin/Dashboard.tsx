import { Link } from 'react-router-dom'
import { ErrorNote, PageLoader, StatCard } from '../../components/ui'
import { formatINR } from '../../lib/format'
import { useApi } from '../../lib/useApi'

interface Stats {
  users: number
  sellers: number
  verified_sellers: number
  products: number
  active_products: number
  checkout_products: number
  enquiries: number
  enquiries_last_7_days: number
  website_orders: number
  website_orders_last_7_days: number
  website_gmv_paise: number
  external_referrals: number
  external_referrals_last_7_days: number
  external_confirmed: number
  external_gmv_paise: number
  external_failed: number
  open_reports: number
  pending_verifications: number
  under_review_products: number
  apps: number
  pending_apps: number
}

export default function AdminDashboard() {
  const { data, loading, error } = useApi<Stats>('/admin/stats')
  if (loading) return <PageLoader />
  return (
    <>
      <div className="page-head"><div><h1>Platform overview</h1><p>Moderation, verification and network health.</p></div></div>
      <ErrorNote message={error} />
      <div className="stat-grid mb-2">
        <StatCard label="Sellers" value={data?.sellers ?? 0} hint={`${data?.verified_sellers ?? 0} verified`} />
        <StatCard label="Products" value={data?.products ?? 0} hint={`${data?.active_products ?? 0} active · ${data?.checkout_products ?? 0} checkout-ready`} />
        <StatCard label="Enquiries" value={data?.enquiries ?? 0} hint={`${data?.enquiries_last_7_days ?? 0} last 7 days`} />
        <StatCard label="Open reports" value={data?.open_reports ?? 0} hint="Buyer reports awaiting review" />
      </div>
      <div className="stat-grid mb-2">
        <StatCard label="Website orders" value={data?.website_orders ?? 0} hint={`${data?.website_orders_last_7_days ?? 0} last 7 days`} />
        <StatCard label="Website GMV" value={formatINR(data?.website_gmv_paise ?? 0)} hint="Seller website sales" />
        <StatCard label="Supplier referrals" value={data?.external_referrals ?? 0} hint={`${data?.external_confirmed ?? 0} confirmed · ${data?.external_failed ?? 0} failed`} />
        <StatCard label="Supplier GMV" value={formatINR(data?.external_gmv_paise ?? 0)} hint="Confirmed supplier orders" />
      </div>
      <div className="card mb-2">
        <h3>Commerce split</h3>
        <div className="grid-3">
          <div>
            <div className="badge">Marketplace</div>
            <p className="small muted mt-1">Discovery, seller profiles and structured enquiries. No cart, checkout or payment.</p>
            <strong>{data?.enquiries ?? 0} enquiries</strong>
          </div>
          <div>
            <div className="badge badge-teal">Seller website</div>
            <p className="small muted mt-1">The seller's own storefront handles cart, checkout, payment, stock and delivery.</p>
            <strong>{data?.website_orders ?? 0} orders</strong>
          </div>
          <div>
            <div className="badge badge-amber">Supplier checkout</div>
            <p className="small muted mt-1">MinuteWay creates a referral; the supplier takes payment on their own site.</p>
            <strong>{data?.external_referrals ?? 0} referrals</strong>
          </div>
        </div>
      </div>
      <div className="grid-2">
        <div className="card">
          <h3>Queues</h3>
          <div className="stack" style={{ gap: '0.5rem' }}>
            <Link className="row-between link" to="/admin/verifications"><span>Verification queue</span><span className="badge badge-amber">{data?.pending_verifications ?? 0}</span></Link>
            <Link className="row-between link" to="/admin/reports"><span>Open reports</span><span className="badge badge-red">{data?.open_reports ?? 0}</span></Link>
            <Link className="row-between link" to="/admin/moderation"><span>Listings under review</span><span className="badge badge-amber">{data?.under_review_products ?? 0}</span></Link>
            <Link className="row-between link" to="/admin/enquiries"><span>Enquiry monitoring</span><span className="badge">Open</span></Link>
            <Link className="row-between link" to="/admin/categories"><span>Category management</span><span className="badge">Configure</span></Link>
            <Link className="row-between link" to="/admin/integrations"><span>Integration monitoring</span><span className="badge">Monitor</span></Link>
            <Link className="row-between link" to="/admin/apps"><span>App review</span><span className="badge badge-amber">{data?.pending_apps ?? 0}</span></Link>
          </div>
        </div>
        <div className="card">
          <h3>Platform rules</h3>
          <ul className="small muted" style={{ paddingLeft: '1.1rem' }}>
            <li>Marketplace enquiries do not create orders or payments.</li>
            <li>Orders and GMV come only from seller websites or supplier checkout.</li>
            <li>Three open product reports move a listing under review.</li>
            <li>Five open seller reports auto-suspend a shop.</li>
            <li>Verification is identity review, not a transaction guarantee.</li>
          </ul>
        </div>
      </div>
    </>
  )
}
