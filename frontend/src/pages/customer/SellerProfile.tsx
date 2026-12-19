import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ProductCard } from '../../components/ProductCard'
import { Avatar, ErrorNote, PageLoader, VerifiedBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { formatDate } from '../../lib/format'
import { sellerTypeLabel } from '../../lib/sellerTypes'
import type { Catalogue, Page, Product, Seller, SellerWebsite } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface SellerResponse {
  seller: Seller
  website: SellerWebsite | null
  stats: { product_count: number; catalogue_count: number; open_reports: number; member_since: string }
}

export default function SellerProfile() {
  const { slug } = useParams()
  const { data, loading, error } = useApi<SellerResponse>(slug ? `/sellers/${slug}` : null)
  const products = useApi<Page<Product>>(slug ? `/sellers/${slug}/products?page_size=24` : null)
  const catalogues = useApi<Catalogue[]>(slug ? `/sellers/${slug}/catalogues` : null)
  const { user } = useAuth()
  const [saved, setSaved] = useState(false)
  const [message, setMessage] = useState('')

  if (loading) return <div className="container section"><PageLoader /></div>
  if (error || !data) return <div className="container section"><ErrorNote message={error ?? 'Seller not found'} /></div>

  const seller = data.seller
  const whatsapp = seller.whatsapp_number?.replace(/\D/g, '')

  async function saveSeller() {
    if (!user) {
      setMessage('Sign in to save this business.')
      return
    }
    try {
      await api.post(`/account/saved/sellers/${seller.id}`)
      setSaved(true)
      setMessage('Business saved to your account.')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save business')
    }
  }

  return (
    <div className="container section business-profile-page">
      <div className="breadcrumbs"><Link to="/discover">Discover</Link> / {seller.business_name}</div>
      <section className="business-cover">
        <div className="business-cover-orbit business-cover-orbit-one" />
        <div className="business-cover-orbit business-cover-orbit-two" />
        <span className="business-cover-label">MINUTEWAY BUSINESS PROFILE</span>
        <span className="business-cover-caption">A business worth knowing.</span>
      </section>

      <section className="business-profile-card">
        <div className="business-profile-main">
          <div className="business-avatar"><Avatar name={seller.business_name} src={seller.logo_path} large /></div>
          <div className="business-profile-copy">
            <div className="row business-name-row">
              <h1>{seller.business_name}</h1>
              <VerifiedBadge seller={seller} />
            </div>
            <div className="business-meta">
              <span>{sellerTypeLabel(seller.seller_type)}</span><span>·</span>
              <span>{seller.city}{seller.state ? `, ${seller.state}` : ''}</span><span>·</span>
              <span>On MinuteWay since {formatDate(seller.created_at)}</span>
            </div>
            <p>{seller.description || 'This business has not added a description yet.'}</p>
          </div>
        </div>
        <div className="business-profile-actions">
          {data.website ? <a className="btn btn-primary" href={`/site/${data.website.slug}`} target="_blank" rel="noreferrer">Visit store <span aria-hidden="true">↗</span></a> : null}
          {whatsapp ? <a className="btn btn-ghost" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hello ${seller.business_name}, I found your business on MinuteWay.`)}`} target="_blank" rel="noreferrer">WhatsApp</a> : null}
          <button className="btn btn-ghost" onClick={() => void saveSeller()}>{saved ? 'Saved ✓' : 'Save business'}</button>
        </div>
        {message ? <div className="alert alert-info mt-2">{message}</div> : null}
        {seller.is_sponsored ? <div className="badge badge-amber mt-2">Sponsored business profile</div> : null}
        <div className="business-stats">
          <div><strong>{data.stats.product_count}</strong><span>Products</span></div>
          <div><strong>{data.stats.catalogue_count}</strong><span>Catalogues</span></div>
          <div><strong>{Math.round(seller.response_rate)}%</strong><span>Response rate</span></div>
          <div><strong>{seller.total_enquiries}</strong><span>Enquiries received</span></div>
        </div>
        <div className="business-details-strip">
          {data.website ? <a href={`/site/${data.website.slug}`} target="_blank" rel="noreferrer">MinuteWay store ↗</a> : null}
          {seller.website_url ? <a href={seller.website_url} target="_blank" rel="noreferrer">Website ↗</a> : null}
          {seller.gstin ? <span>GSTIN {seller.gstin}</span> : null}
          {seller.year_established ? <span>Established {seller.year_established}</span> : null}
          {seller.employees ? <span>{seller.employees} employees</span> : null}
        </div>
      </section>

      {catalogues.data && catalogues.data.length > 0 ? (
        <section className="business-catalogues">
          <div className="business-section-heading">
            <div><span className="eyebrow">EXPLORE THE RANGE</span><h2>Product catalogues</h2></div>
            <span className="small muted">{catalogues.data.length} collections</span>
          </div>
          <div className="business-catalogue-grid">
            {catalogues.data.map((catalogue) => (
              <Link key={catalogue.id} to={`/catalogues/${catalogue.id}`} className="business-catalogue-card">
                <span className="business-catalogue-icon">▦</span>
                <span className="business-catalogue-content"><strong>{catalogue.name}</strong><small>{catalogue.description || `${catalogue.product_count} products`}</small></span>
                <span className="business-catalogue-arrow">↗</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="business-products-section">
        <div className="business-section-heading">
          <div><span className="eyebrow">THE BUSINESS CATALOGUE</span><h2>Products from {seller.business_name}</h2></div>
          <span className="small muted">{products.data?.total ?? 0} listings</span>
        </div>
        <ErrorNote message={products.error} />
        {products.loading ? <PageLoader /> : products.data && products.data.items.length > 0 ? (
          <div className="grid-3">{products.data.items.map((product) => <ProductCard key={product.id} product={product} />)}</div>
        ) : (
          <div className="business-empty"><strong>Catalogue coming soon</strong><span>This business has not published products yet.</span></div>
        )}
      </section>
    </div>
  )
}
