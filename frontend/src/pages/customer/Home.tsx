import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { ProductCard } from '../../components/ProductCard'
import { SellerCardView } from '../../components/SellerCard'
import { CategoryIcon, Icon } from '../../components/icons'
import { ErrorNote, PageLoader } from '../../components/ui'
import { useApi } from '../../lib/useApi'
import type { Category, Product, Seller } from '../../lib/types'

interface Featured { products: Product[]; sellers: Seller[]; categories: Category[] }
interface Stats { sellers: number; verified_sellers: number; products: number; categories: number; enquiries: number }

export default function Home() {
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const featured = useApi<Featured>('/discovery/featured')
  const stats = useApi<Stats>('/discovery/stats')

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="hero-eyebrow">B2B + B2C discovery</span>
            <h1>Find the right <span>supplier</span>,<br />not just another listing.</h1>
            <p className="lead">
              Discover local shops, wholesalers, manufacturers and artisans. Compare catalogues,
              add products from multiple sellers and send one structured enquiry.
            </p>
            <form
              className="search-bar"
              onSubmit={(event) => {
                event.preventDefault()
                navigate(`/discover?q=${encodeURIComponent(query)}`)
              }}
            >
              <Icon name="search" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products, businesses, cities…" aria-label="Search products" />
              <button className="btn btn-primary" type="submit">Search</button>
            </form>
            <div className="row mt-2">
              {!user || user.role === 'customer' ? (
                <>
                  <Link className="btn btn-ghost btn-sm" to="/account/requirements">Post a requirement</Link>
                  <span className="small muted">Tell sellers what you need and compare their quotes.</span>
                </>
              ) : null}
            </div>
            <div className="row mt-2 small muted">
              <span>Popular:</span>
              <Link className="link" to="/discover?type=wholesale">Wholesale</Link>
              <Link className="link" to="/discover?view=sellers&seller_type=manufacturer">Manufacturers</Link>
              <Link className="link" to="/discover?view=sellers&verified=true">Verified sellers</Link>
              <Link className="link" to="/discover?category=packaging-printing">Packaging</Link>
            </div>
          </div>
          <div className="hero-card">
            <div className="small" style={{ color: '#ffd8c2', fontWeight: 700, letterSpacing: '0.08em' }}>MINUTEWAY NETWORK</div>
            <h2 style={{ color: 'white', margin: '0.4rem 0 1rem' }}>Built for real business conversations.</h2>
            <div className="stat"><span>Active businesses</span><strong>{stats.data?.sellers ?? '—'}</strong></div>
            <div className="stat"><span>Verified sellers</span><strong>{stats.data?.verified_sellers ?? '—'}</strong></div>
            <div className="stat"><span>Live products</span><strong>{stats.data?.products ?? '—'}</strong></div>
            <div className="stat"><span>Enquiries sent</span><strong>{stats.data?.enquiries ?? '—'}</strong></div>
            <p className="small" style={{ marginTop: '1rem' }}>Enquiries, not orders. Confirm price and delivery directly with the seller.</p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div><div className="eyebrow">Browse by category</div><h2>Start with what you need</h2></div>
            <Link className="link" to="/discover">View all products →</Link>
          </div>
          <div className="grid-4">
            {(featured.data?.categories ?? []).slice(0, 8).map((category) => (
              <Link key={category.id} to={`/discover?category=${category.slug}`} className="card card-hover" style={{ padding: '1.1rem' }}>
                <div className="category-icon"><CategoryIcon name={category.icon} /></div>
                <div style={{ fontWeight: 750, marginTop: '0.6rem' }}>{category.name}</div>
                <div className="small muted">{category.description}</div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ background: '#f4f4f4' }}>
        <div className="container">
          <div className="section-head">
            <div><div className="eyebrow">Featured products</div><h2>Fresh from the network</h2></div>
            <Link className="link" to="/discover">Explore catalogue →</Link>
          </div>
          <ErrorNote message={featured.error} />
          {featured.loading ? <PageLoader /> : (
            <div className="grid-4">
              {(featured.data?.products ?? []).map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div><div className="eyebrow">Businesses to know</div><h2>Verified and responsive sellers</h2></div>
            <Link className="link" to="/discover?view=sellers">See all businesses →</Link>
          </div>
          <div className="grid-3">
            {(featured.data?.sellers ?? []).map((seller) => <SellerCardView key={seller.id} seller={seller} />)}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="card card-lg" style={{ background: 'linear-gradient(135deg, #143c6b, #1f4e8c)', color: 'white' }}>
            <div className="row-between">
              <div style={{ maxWidth: 680 }}>
                <div className="eyebrow" style={{ color: '#ffb27a' }}>How MinuteWay works</div>
                <h2 style={{ color: 'white' }}>One enquiry. The right seller. A clear record.</h2>
                <p style={{ color: '#cbd5e1' }}>
                  Select products from one or more sellers, send an enquiry and continue the
                  conversation on MinuteWay or WhatsApp. Each seller receives only their own
                  enquiry, with quantities, variants and price snapshots preserved.
                </p>
              </div>
              <Link className="btn btn-amber" to="/discover">Start discovering</Link>
            </div>
            <div className="grid-3 mt-3">
              {[
                ['01', 'Discover', 'Search products, shops and nearby businesses.'],
                ['02', 'Enquire', 'Build a basket across sellers. We split it automatically.'],
                ['03', 'Connect', 'Compare quotations and talk directly with the seller.'],
              ].map(([step, title, body]) => (
                <div key={step} style={{ borderTop: '1px solid rgba(255,255,255,0.16)', paddingTop: '1rem' }}>
                  <div className="small" style={{ color: '#ffb27a', fontWeight: 800 }}>{step}</div>
                  <div style={{ fontWeight: 750, marginTop: '0.2rem' }}>{title}</div>
                  <div className="small" style={{ color: '#cbd5e1' }}>{body}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="card card-teal card-lg row-between">
            <div>
              <h2 style={{ margin: 0 }}>Sell where buyers are already looking.</h2>
              <p style={{ margin: '0.4rem 0 0' }}>Open a MinuteWay shop, publish a catalogue and receive structured enquiries.</p>
            </div>
            <Link className="btn btn-amber" to="/sell">Open a shop</Link>
          </div>
        </div>
      </section>
    </>
  )
}
