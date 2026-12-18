import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Avatar, ErrorNote, PageLoader } from '../../components/ui'
import { formatDate, formatINR, titleCase } from '../../lib/format'
import { useAuth } from '../../lib/auth'
import type { Order, Page, PublicWebsite, SellerWebsite, SellerWebsiteAnalytics } from '../../lib/types'
import { useApi } from '../../lib/useApi'

const STATUSES = ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'returned']

function AdminLogin({
  websiteName,
  onLogin,
}: {
  websiteName: string
  onLogin: (email: string, password: string) => Promise<void>
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await onLogin(email, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container section" style={{ maxWidth: 520 }}>
      <div className="card card-lg">
        <div className="eyebrow">Seller admin</div>
        <h1 style={{ fontSize: '1.6rem' }}>{websiteName} admin login</h1>
        <p className="muted">Sign in with the seller account that owns this website to see orders, customers and visits.</p>
        <form className="stack" onSubmit={submit}>
          <div className="field"><label>Seller email</label><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></div>
          <div className="field"><label>Password</label><input required type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></div>
          <ErrorNote message={error} />
          <button className="btn btn-primary btn-block" disabled={busy} type="submit">{busy ? 'Signing in…' : 'Sign in to admin'}</button>
        </form>
        <div className="small muted mt-2">
          Not a seller yet? <Link to="/sell">Create a MinuteWay seller account</Link>
        </div>
      </div>
    </div>
  )
}

export default function SiteAdmin() {
  const { slug } = useParams()
  const { user, loading, login, logout } = useAuth()
  const { data: publicSite, loading: publicLoading } = useApi<PublicWebsite>(
    slug ? `/public/sites/${slug}` : null,
  )
  const isSeller = user?.role === 'seller'
  const { data: website, loading: websiteLoading, error: websiteError } = useApi<SellerWebsite | null>(
    isSeller ? '/seller/website' : null,
    [user?.id],
  )
  const ownsWebsite = Boolean(website && website.slug === slug)
  const { data: analytics } = useApi<SellerWebsiteAnalytics>(
    ownsWebsite ? '/seller/website/analytics?days=30' : null,
    [website?.id],
  )
  const { data: orders, loading: ordersLoading } = useApi<Page<Order>>(
    ownsWebsite && website ? `/seller/orders${`?source=website&website_id=${website.id}&page_size=50`}` : null,
    [website?.id],
  )
  const [status, setStatus] = useState('')

  const visibleOrders = useMemo(
    () => (orders?.items ?? []).filter((order) => !status || order.status === status),
    [orders?.items, status],
  )

  if (loading || publicLoading) return <div className="container section"><PageLoader /></div>

  const siteName = publicSite?.website.name || website?.name || slug || 'Seller website'

  if (!user) {
    return <AdminLogin websiteName={siteName} onLogin={async (email, password) => { await login(email, password) }} />
  }

  if (user.role !== 'seller') {
    return (
      <div className="container section" style={{ maxWidth: 620 }}>
        <div className="card card-lg">
          <div className="eyebrow">Seller admin</div>
          <h1 style={{ fontSize: '1.5rem' }}>This page is for the seller</h1>
          <p className="muted">You are signed in as {user.email} ({user.role}). Sign out and use the seller account that owns {siteName}.</p>
          <div className="row">
            <button className="btn btn-primary" type="button" onClick={() => void logout()}>Sign out</button>
            <Link className="btn btn-ghost" to={`/site/${slug}`}>Back to website</Link>
          </div>
        </div>
      </div>
    )
  }

  if (websiteLoading) return <div className="container section"><PageLoader /></div>
  if (websiteError) return <div className="container section"><ErrorNote message={websiteError} /></div>

  if (!ownsWebsite) {
    return (
      <div className="container section" style={{ maxWidth: 620 }}>
        <div className="card card-lg">
          <div className="eyebrow">Seller admin</div>
          <h1 style={{ fontSize: '1.5rem' }}>This admin page belongs to another seller</h1>
          <p className="muted">You are signed in as {user.email}. Use the seller account that owns {siteName}.</p>
          <div className="row">
            <button className="btn btn-primary" type="button" onClick={() => void logout()}>Sign out</button>
            <Link className="btn btn-ghost" to={`/site/${slug}`}>Back to website</Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="container section">
      <div className="row-between" style={{ gap: '1rem', flexWrap: 'wrap' }}>
        <div className="row" style={{ gap: '0.75rem', alignItems: 'center' }}>
          <Avatar name={siteName} src={website?.logo_path || publicSite?.website.logo_path || ''} />
          <div>
            <div className="eyebrow">Website admin</div>
            <h1 style={{ margin: 0 }}>{siteName}</h1>
            <div className="small muted">Signed in as {user.email}</div>
          </div>
        </div>
        <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
          <Link className="btn btn-ghost btn-sm" to={`/site/${slug}`}>Open storefront</Link>
          <Link className="btn btn-ghost btn-sm" to="/seller/orders?source=website">MinuteWay Commerce orders</Link>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => void logout()}>Sign out</button>
        </div>
      </div>

      <div className="grid-2 mt-2" style={{ gap: '1rem' }}>
        <div className="card">
          <div className="row-between"><h3 style={{ fontSize: '1rem' }}>Website activity</h3><span className="badge">{analytics?.days ?? 30} days</span></div>
          <div className="grid-2" style={{ gap: '0.75rem' }}>
            <div><div className="small muted">Visitors</div><strong>{analytics?.unique_visitors ?? 0}</strong></div>
            <div><div className="small muted">Page views</div><strong>{analytics?.visits ?? 0}</strong></div>
            <div><div className="small muted">Orders</div><strong>{analytics?.orders ?? 0}</strong></div>
            <div><div className="small muted">Cancelled</div><strong>{(analytics?.cancelled ?? 0) + (analytics?.returned ?? 0)}</strong></div>
            <div><div className="small muted">Revenue</div><strong>{formatINR(analytics?.revenue_paise ?? 0)}</strong></div>
            <div><div className="small muted">Conversion</div><strong>{analytics?.conversion_rate ?? 0}%</strong></div>
          </div>
        </div>
        <div className="card">
          <h3 style={{ fontSize: '1rem' }}>Customer accounts</h3>
          <p className="small muted">Every website order is tied to a customer login. These are the buyers who purchased on this website.</p>
          <div className="stack" style={{ gap: '0.45rem' }}>
            {(orders?.items ?? []).slice(0, 5).map((order) => (
              <div key={order.id} className="small">
                <strong>{order.customer_name}</strong> · {order.customer_phone} · {order.customer_email}
              </div>
            ))}
            {!orders?.items.length ? <div className="small muted">No website orders yet.</div> : null}
          </div>
        </div>
      </div>

      <div className="card mt-2">
        <div className="row-between" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ fontSize: '1.2rem', marginBottom: '0.2rem' }}>Orders on this website</h2>
            <div className="small muted">Same data as MinuteWay Commerce → Orders → website orders.</div>
          </div>
          <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
            </select>
            <a className="btn btn-ghost btn-sm" href="/api/v1/seller/website/orders/export">Export CSV</a>
          </div>
        </div>

        {ordersLoading ? <PageLoader /> : (
          <div className="table-wrap mt-2">
            <table>
              <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Placed</th></tr></thead>
              <tbody>
                {visibleOrders.map((order) => (
                  <tr key={order.id}>
                    <td><strong>{order.number}</strong><div className="small muted">{order.items.length} item(s)</div></td>
                    <td>{order.customer_name}<div className="small muted">{order.customer_phone} · {order.customer_email}</div></td>
                    <td>{formatINR(order.total_paise)}</td>
                    <td><span className="badge">{titleCase(order.status)}</span><div className="small muted">{titleCase(order.payment_status)}</div></td>
                    <td>{formatDate(order.placed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visibleOrders.length ? <div className="site-empty">No orders match this filter.</div> : null}
          </div>
        )}
      </div>

      <div className="grid-2 mt-2" style={{ gap: '1rem' }}>
        <div className="card">
          <h3 style={{ fontSize: '1rem' }}>Recent cancellations</h3>
          {(analytics?.recent_cancelled ?? []).length ? analytics!.recent_cancelled.map((order) => (
            <div key={order.id} className="small" style={{ marginBottom: '0.4rem' }}>
              <strong>{order.number}</strong> · {order.customer_name} · {order.customer_phone} · {formatINR(order.total_paise)}
            </div>
          )) : <div className="small muted">No cancellations in this period.</div>}
        </div>
        <div className="card">
          <h3 style={{ fontSize: '1rem' }}>Top viewed products</h3>
          {(analytics?.top_products ?? []).length ? analytics!.top_products.map((product) => (
            <div key={product.product_id} className="row-between small" style={{ marginBottom: '0.4rem' }}>
              <span>{product.name}</span><span className="muted">{product.views} views</span>
            </div>
          )) : <div className="small muted">No product views yet.</div>}
        </div>
      </div>
    </div>
  )
}
