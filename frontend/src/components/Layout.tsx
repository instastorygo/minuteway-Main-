import { useState } from 'react'
import { NavLink, Navigate, Outlet, Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useBasket } from '../lib/basket'
import { Icon } from './icons'
import { Spinner } from './ui'

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className={light ? 'brand brand-light' : 'brand'}>
      <span className="brand-mark">MW</span>
      <span className="brand-word">
        Minute<span>Way</span>
        <small>Discover. Connect. Trust.</small>
      </span>
    </Link>
  )
}

export function PublicLayout() {
  const { user, seller, logout } = useAuth()
  const basket = useBasket()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  return (
    <>
      <header className="site-header">
        <div className="im-topbar">
          <div className="container im-topbar-inner">
            <span>India&apos;s B2B marketplace for local suppliers</span>
            <div className="im-top-links">
              <Link to="/sell">Sell on MinuteWay</Link>
              <Link to="/discover?verified=true">Verified suppliers</Link>
              <Link to="/apps">Apps</Link>
              {!user ? <Link to="/auth">Sign In</Link> : null}
            </div>
          </div>
        </div>
        <div className="container im-header-main">
          <Logo />
          <form
            className="im-search"
            onSubmit={(event) => {
              event.preventDefault()
              navigate(`/discover?q=${encodeURIComponent(query)}`)
            }}
          >
            <Icon name="search" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search for products, suppliers, cities..."
              aria-label="Search products, suppliers and cities"
            />
            <button type="submit">Search</button>
          </form>
          <div className="im-header-actions">
            {!user || user.role === 'customer' ? (
              <Link to="/basket" className="im-action">
                <Icon name="cart" />
                Enquiry Basket
                {basket.count > 0 ? <span className="im-count">{basket.count}</span> : null}
              </Link>
            ) : null}
            {user ? (
              <>
                {seller ? <Link className="im-action" to="/seller">Seller Dashboard</Link> : null}
                {user.role === 'admin' ? <Link className="im-action" to="/admin">Admin</Link> : null}
                {user.role === 'developer' ? <Link className="im-action" to="/developer">Developer</Link> : null}
                {user.role === 'customer' ? (
                  <>
                    <Link className="im-get-price" to="/account/requirements">Get Best Price</Link>
                    <Link className="im-action" to="/account/enquiries">{user.name.split(' ')[0]}</Link>
                  </>
                ) : null}
                <button className="im-signout" onClick={() => void logout()} title="Sign out">Sign out</button>
              </>
            ) : (
              <>
                <Link className="im-get-price" to="/auth?next=%2Faccount%2Frequirements">Get Best Price</Link>
                <Link className="im-signin" to="/auth">Sign In</Link>
              </>
            )}
          </div>
        </div>
        <div className="im-catbar">
          <div className="container im-catbar-inner">
            <Link className="im-all-cats" to="/discover"><Icon name="grid" /> All Categories</Link>
            <Link to="/discover?category=apparel-textiles">Clothing &amp; Textiles</Link>
            <Link to="/discover?category=handicrafts-artisan">Handicrafts</Link>
            <Link to="/discover?category=home-kitchen">Home &amp; Kitchen</Link>
            <Link to="/discover?category=electronics">Electronics</Link>
            <Link to="/discover?category=industrial-supplies">Industrial Supplies</Link>
            <Link to="/discover?category=packaging-printing">Packaging</Link>
            <Link to="/discover?category=agriculture">Agriculture</Link>
            <Link to="/discover?category=building-materials">Building Materials</Link>
          </div>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="footer">
        <div className="container">
          <div className="footer-grid">
            <div>
              <Logo light />
              <p className="small" style={{ marginTop: '0.9rem', maxWidth: 320 }}>
                A B2B + B2C discovery and business enquiry platform. Find local shops, wholesalers,
                manufacturers and artisans, then talk to them directly.
              </p>
              <div className="disclaimer" style={{ marginTop: '1rem' }}>
                MinuteWay is a discovery and enquiry platform. When a seller enables orders on their
                MinuteWay website, checkout, payment and delivery stay between you and that seller.
              </div>
            </div>
            <div>
              <h4>Discover</h4>
              <Link to="/discover">All products</Link>
              <Link to="/discover?view=sellers">Shops and suppliers</Link>
              <Link to="/discover?type=wholesale">Wholesale</Link>
              <Link to="/discover?verified=true">Verified sellers</Link>
              <Link to="/apps">App marketplace</Link>
            </div>
            <div>
              <h4>For sellers</h4>
              <Link to="/sell">Open a shop</Link>
              <Link to="/seller">Seller dashboard</Link>
              <Link to="/auth?mode=register&role=seller">Create seller account</Link>
            </div>
            <div>
              <h4>Trust</h4>
              <Link to="/discover?verified=true">Verified businesses</Link>
              <Link to="/apps">Integrations</Link>
              <span className="small" style={{ display: 'block', padding: '0.18rem 0' }}>
                Report a listing from any product page
              </span>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} MinuteWay. Discover. Connect. Trust.</span>
            <span>No transaction protection is promised for sales completed outside MinuteWay.</span>
          </div>
        </div>
      </footer>
    </>
  )
}

function AppShell({
  nav,
  title,
  role,
  children,
}: {
  nav: { to: string; label: string; icon: Parameters<typeof Icon>[0]['name']; section?: string }[]
  title: string
  role: string
  children: React.ReactNode
}) {
  const { user, logout } = useAuth()
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Logo light />
        <div>
          <div className="small" style={{ color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            {role}
          </div>
          <div style={{ fontWeight: 700, marginTop: '0.25rem' }}>{user?.name}</div>
        </div>
        <nav className="sidebar-nav">
          {nav.map((item, index) => (
            <div key={item.to}>
              {item.section && item.section !== nav[index - 1]?.section && (
                <div
                  className="small"
                  style={{
                    color: '#94a3b8',
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    padding: '0.9rem 0.65rem 0.35rem',
                  }}
                >
                  {item.section}
                </div>
              )}
              <NavLink to={item.to} end={item.to.split('/').length <= 2}>
                <span className="row" style={{ gap: '0.55rem' }}>
                  <Icon name={item.icon} />
                  {item.label}
                </span>
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          {user?.role !== 'seller' ? (
            <Link to="/" style={{ color: '#cbd5e1' }}>
              ← Back to marketplace
            </Link>
          ) : null}
          <button className="icon-btn" style={{ color: '#cbd5e1', paddingLeft: 0 }} onClick={() => void logout()}>
            Sign out
          </button>
        </div>
      </aside>
      <div className="app-main">
        <div className="app-topbar">
          <div style={{ fontWeight: 700 }}>{title}</div>
          <div className="row">
            {user?.role !== 'seller' ? (
              <Link to="/discover" className="small link">
                View marketplace
              </Link>
            ) : null}
          </div>
        </div>
        <div className="app-content">{children}</div>
      </div>
    </div>
  )
}

export function SellerLayout() {
  return (
    <AppShell
      role="Seller workspace"
      title="Seller dashboard"
      nav={[
        { to: '/seller', label: 'Overview', icon: 'grid', section: 'Marketplace' },
        { to: '/seller/products', label: 'Products', icon: 'box', section: 'Marketplace' },
        { to: '/seller/catalogues', label: 'Catalogues', icon: 'layers', section: 'Marketplace' },
        { to: '/seller/enquiries', label: 'Buyer enquiries', icon: 'inbox', section: 'Marketplace' },
        { to: '/seller/requirements', label: 'Requirements', icon: 'inbox', section: 'Marketplace' },
        { to: '/seller/verification', label: 'Verification', icon: 'badge', section: 'Marketplace' },
        { to: '/seller/analytics', label: 'Analytics', icon: 'chart', section: 'Marketplace' },
        { to: '/seller/profile', label: 'Business profile', icon: 'user', section: 'Marketplace' },
        { to: '/seller/orders', label: 'Orders', icon: 'box', section: 'Commerce' },
        { to: '/seller/inventory', label: 'Inventory', icon: 'layers', section: 'Commerce' },
        { to: '/seller/website', label: 'Website', icon: 'globe', section: 'Commerce' },
        { to: '/seller/apps', label: 'App marketplace', icon: 'apps', section: 'Apps' },
        { to: '/seller/integrations', label: 'Integrations', icon: 'plug', section: 'Apps' },
      ]}
    >
      <Outlet />
    </AppShell>
  )
}

export function AdminLayout() {
  return (
    <AppShell
      role="Platform admin"
      title="Admin console"
      nav={[
        { to: '/admin', label: 'Overview', icon: 'grid' },
        { to: '/admin/sellers', label: 'Sellers', icon: 'store' },
        { to: '/admin/verifications', label: 'Verification queue', icon: 'badge' },
        { to: '/admin/reports', label: 'Reports', icon: 'flag' },
        { to: '/admin/moderation', label: 'Listings', icon: 'shield' },
        { to: '/admin/enquiries', label: 'Enquiries', icon: 'inbox' },
        { to: '/admin/categories', label: 'Categories', icon: 'layers' },
        { to: '/admin/integrations', label: 'Integrations', icon: 'plug' },
        { to: '/admin/apps', label: 'App review', icon: 'apps' },
        { to: '/admin/audit', label: 'Audit log', icon: 'inbox' },
      ]}
    >
      <Outlet />
    </AppShell>
  )
}

export function DeveloperLayout() {
  return (
    <AppShell
      role="Developer"
      title="Developer workspace"
      nav={[
        { to: '/developer/apps', label: 'My apps', icon: 'apps' },
        { to: '/apps', label: 'Marketplace', icon: 'store' },
      ]}
    >
      <Outlet />
    </AppShell>
  )
}

function roleHome(user: { role: string }) {
  if (user.role === 'seller') return '/seller'
  if (user.role === 'admin') return '/admin'
  if (user.role === 'developer') return '/developer'
  return '/'
}

export function CustomerOnly({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="container section">
        <div className="empty">
          <Spinner dark />
        </div>
      </div>
    )
  }
  if (user && user.role !== 'customer') return <Navigate to={roleHome(user)} replace />
  return <>{children}</>
}

export function RequireAuth({ children, roles }: { children: React.ReactNode; roles?: string[] }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <div className="container section">
        <div className="empty">
          <Spinner dark />
        </div>
      </div>
    )
  }
  if (!user) return <Navigate to={`/auth?next=${encodeURIComponent(location.pathname)}`} replace />
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />
  return <>{children}</>
}

export function RequireSeller() {
  const { seller, loading } = useAuth()
  if (loading) {
    return (
      <div className="container section">
        <div className="empty">
          <Spinner dark />
          <div className="mt-1">Loading your shop…</div>
        </div>
      </div>
    )
  }
  if (!seller) return <Navigate to="/seller/onboarding" replace />
  return <Outlet />
}

export function RequireAdmin() {
  return <RequireAuth roles={['admin']}>{<Outlet />}</RequireAuth>
}
