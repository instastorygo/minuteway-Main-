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
    <div className="container section">
      <div className="breadcrumbs">
        <Link to="/discover">Discover</Link> / {seller.business_name}
      </div>
      <div className="card card-lg mb-2">
        <div className="row-between">
          <div className="row" style={{ gap: '1rem' }}>
            <Avatar name={seller.business_name} src={seller.logo_path} large />
            <div>
              <h1 style={{ fontSize: '2rem', margin: 0 }}>{seller.business_name}</h1>
              <div className="row small muted">
                <span>{sellerTypeLabel(seller.seller_type)}</span>
                <span>·</span>
                <span>{seller.city}{seller.state ? `, ${seller.state}` : ''}</span>
                <span>·</span>
                <span>On MinuteWay since {formatDate(seller.created_at)}</span>
              </div>
              <VerifiedBadge seller={seller} />
            </div>
          </div>
          <div className="row">
            {data.website ? (
              <a className="btn btn-ghost" href={`/site/${data.website.slug}`} target="_blank" rel="noreferrer">
                Visit website
              </a>
            ) : null}
            {whatsapp ? (
              <a
                className="btn btn-primary"
                href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hello ${seller.business_name}, I found your business on MinuteWay.`)}`}
                target="_blank"
                rel="noreferrer"
              >
                Open WhatsApp handoff
              </a>
            ) : null}
            <button className="btn btn-ghost" onClick={() => void saveSeller()}>
              {saved ? 'Saved ✓' : 'Save business'}
            </button>
          </div>
        </div>
        {message ? <div className="alert alert-info mt-2">{message}</div> : null}
        <p className="mt-2" style={{ maxWidth: 760 }}>{seller.description || 'This business has not added a description yet.'}</p>
        {seller.is_sponsored ? <div className="badge badge-amber mt-2">Sponsored business profile</div> : null}
        <div className="grid-4 mt-2">
          <div><div className="small muted">Products</div><div style={{ fontWeight: 800, fontSize: '1.3rem' }}>{data.stats.product_count}</div></div>
          <div><div className="small muted">Catalogues</div><div style={{ fontWeight: 800, fontSize: '1.3rem' }}>{data.stats.catalogue_count}</div></div>
          <div><div className="small muted">Response rate</div><div style={{ fontWeight: 800, fontSize: '1.3rem' }}>{Math.round(seller.response_rate)}%</div></div>
          <div><div className="small muted">Enquiries received</div><div style={{ fontWeight: 800, fontSize: '1.3rem' }}>{seller.total_enquiries}</div></div>
        </div>
        <div className="row small muted mt-2">
          {data.website ? <a className="link" href={`/site/${data.website.slug}`} target="_blank" rel="noreferrer">Seller website</a> : null}
          {seller.website_url ? <a className="link" href={seller.website_url} target="_blank" rel="noreferrer">External website</a> : null}
          {seller.gstin ? <span>GSTIN {seller.gstin}</span> : null}
          {seller.year_established ? <span>Established {seller.year_established}</span> : null}
          {seller.employees ? <span>{seller.employees} employees</span> : null}
        </div>
      </div>

      {catalogues.data && catalogues.data.length > 0 ? (
        <div className="mb-2">
          <div className="section-head"><h2 style={{ fontSize: '1.4rem' }}>Catalogues</h2></div>
          <div className="grid-3">
            {catalogues.data.map((catalogue) => (
              <Link key={catalogue.id} to={`/catalogues/${catalogue.id}`} className="card card-hover">
                <div className="badge badge-teal">Catalogue</div>
                <h3 style={{ marginTop: '0.5rem' }}>{catalogue.name}</h3>
                <p className="small muted">{catalogue.description || `${catalogue.product_count} products`}</p>
                <div className="small muted">{catalogue.product_count} products</div>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <div className="section-head">
        <h2 style={{ fontSize: '1.4rem' }}>Products</h2>
        <span className="small muted">{products.data?.total ?? 0} listings</span>
      </div>
      <ErrorNote message={products.error} />
      {products.loading ? (
        <PageLoader />
      ) : products.data && products.data.items.length > 0 ? (
        <div className="grid-3">
          {products.data.items.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      ) : (
        <div className="empty"><strong>No products yet</strong>This seller has not published products.</div>
      )}
    </div>
  )
}
