import { Link, Navigate, useParams } from 'react-router-dom'
import { CustomerProfileSettings } from '../../components/CustomerProfileSettings'
import { Avatar, EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { formatDate, formatINR, titleCase } from '../../lib/format'
import { useAuth } from '../../lib/auth'
import { useApi } from '../../lib/useApi'
import type { Order, Page, PublicWebsite } from '../../lib/types'

export default function SiteAccount() {
  const { slug = '' } = useParams()
  const { user, loading, logout } = useAuth()
  const { data: site, loading: siteLoading, error: siteError } = useApi<PublicWebsite>(
    slug ? `/public/sites/${slug}` : null,
  )
  const { data: orders, loading: ordersLoading, error: ordersError } = useApi<Page<Order>>(
    slug && user?.role === 'customer' ? `/public/sites/${slug}/orders?page_size=50` : null,
    [user?.id, slug],
  )

  if (loading || siteLoading) {
    return <div className="container section"><PageLoader /></div>
  }
  if (!user) {
    return <Navigate to={`/site/${slug}/login?next=${encodeURIComponent(`/site/${slug}/account`)}`} replace />
  }
  if (siteError || !site) {
    return <div className="container section"><ErrorNote message={siteError ?? 'Website not found'} /></div>
  }

  const { website, seller } = site
  const primary = website.theme?.primary_color || '#143c6b'
  const background = website.theme?.background_color || '#f4f4f4'

  if (user.role !== 'customer') {
    return (
      <div className="site-shell" style={{ background }}>
        <header className="site-header-bar">
          <div className="site-container site-header-inner">
            <Link to={`/site/${slug}`} className="site-brand">
              <Avatar name={website.name} src={website.logo_path || seller.logo_path} />
              <span><strong>{website.name}</strong><small>My account</small></span>
            </Link>
          </div>
        </header>
        <div className="container section" style={{ maxWidth: 620 }}>
          <div className="card card-lg">
            <div className="eyebrow">Customer account</div>
            <h1 style={{ fontSize: '1.5rem' }}>This account area is for customers</h1>
            <p className="muted">You are signed in as {user.email} ({user.role}). Sign in with a customer account to see orders placed on this website.</p>
            <div className="row">
              <button className="btn btn-primary" type="button" onClick={() => void logout()}>Sign out</button>
              <Link className="btn btn-ghost" to={`/site/${slug}`}>Back to website</Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const orderItems = orders?.items ?? []

  return (
    <div className="site-shell" style={{ background }}>
      <header className="site-header-bar">
        <div className="site-container site-header-inner">
          <Link to={`/site/${slug}`} className="site-brand">
            <Avatar name={website.name} src={website.logo_path || seller.logo_path} />
            <span><strong>{website.name}</strong><small>My account</small></span>
          </Link>
          <nav className="site-nav">
            <Link to={`/site/${slug}`}>Storefront</Link>
            <Link to={`/site/${slug}#products`}>Products</Link>
            <Link to={`/site/${slug}#contact`}>Contact</Link>
            <button className="site-cta" style={{ background: primary }} type="button" onClick={() => void logout()}>
              Sign out
            </button>
          </nav>
        </div>
      </header>

      <main className="site-container section">
        <div className="row-between mb-2" style={{ gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <div className="eyebrow">Customer account</div>
            <h1 style={{ margin: 0 }}>My account</h1>
            <p className="muted" style={{ marginBottom: 0 }}>Profile settings and order history for {website.name}.</p>
          </div>
          <Link className="btn btn-ghost" to={`/site/${slug}`}>Continue shopping</Link>
        </div>

        <CustomerProfileSettings />

        <div className="card mt-2">
          <div className="row-between" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ fontSize: '1.2rem', marginBottom: '0.2rem' }}>Order history</h2>
              <div className="small muted">Orders you placed on this seller website, with tracking links.</div>
            </div>
            <span className="badge">{orderItems.length} {orderItems.length === 1 ? 'order' : 'orders'}</span>
          </div>

          <ErrorNote message={ordersError} />
          {ordersLoading ? (
            <PageLoader />
          ) : orderItems.length ? (
            <div className="stack mt-2">
              {orderItems.map((order) => (
                <div key={order.id} className="card" style={{ boxShadow: 'none' }}>
                  <div className="row-between" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div>
                      <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong>{order.number}</strong>
                        <StatusBadge status={order.status} />
                        <span className="badge">{titleCase(order.payment_status)}</span>
                      </div>
                      <div className="small muted">
                        {formatDate(order.placed_at)} · {order.items.length} {order.items.length === 1 ? 'item' : 'items'} · {formatINR(order.total_paise)}
                      </div>
                    </div>
                    <Link className="btn btn-primary btn-sm" to={`/site/${slug}/order/${order.public_token}`}>Track order</Link>
                  </div>
                  <div className="small mt-1">
                    {order.items.map((item) => `${item.product_name} × ${item.quantity}`).join(' · ')}
                  </div>
                  <div className="small muted mt-1">
                    Deliver to {order.shipping_city} {order.shipping_pincode}
                    {order.courier || order.tracking_number ? ` · ${order.courier || 'Courier'} ${order.tracking_number}`.trimEnd() : ''}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No orders yet" action={<Link className="btn btn-primary" to={`/site/${slug}#products`}>Browse products</Link>}>
              Orders you place on {website.name} will appear here with their tracking links.
            </EmptyState>
          )}
        </div>
      </main>
    </div>
  )
}
