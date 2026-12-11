import { Link, useParams } from 'react-router-dom'
import { ProductCard } from '../../components/ProductCard'
import { EmptyState, ErrorNote, PageLoader } from '../../components/ui'
import type { Catalogue } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function CatalogueDetail() {
  const { id } = useParams()
  const { data, loading, error } = useApi<Catalogue>(id ? `/catalogues/${id}` : null)

  if (loading) return <PageLoader />
  if (error || !data) return <ErrorNote message={error || 'Catalogue not found'} />

  return (
    <div className="container section">
      <div className="breadcrumbs small muted">
        <Link to="/discover">Discover</Link>
        {data.seller ? <> / <Link to={`/sellers/${data.seller.slug}`}>{data.seller.business_name}</Link></> : null}
        {' / '}{data.name}
      </div>
      <div className="page-head">
        <div>
          <div className="badge badge-teal">Catalogue</div>
          <h1 style={{ marginTop: '0.5rem' }}>{data.name}</h1>
          {data.seller ? (
            <p className="muted">
              By <Link className="link" to={`/sellers/${data.seller.slug}`}>{data.seller.business_name}</Link>
              {data.seller.city ? ` · ${data.seller.city}` : ''}
            </p>
          ) : null}
          {data.description ? <p className="muted">{data.description}</p> : null}
        </div>
        <span className="small muted">{data.product_count} {data.product_count === 1 ? 'product' : 'products'}</span>
      </div>
      {data.products.length === 0 ? (
        <EmptyState title="No products in this catalogue yet">
          <Link className="btn btn-primary" to={data.seller ? `/sellers/${data.seller.slug}` : '/discover'}>
            Browse the seller
          </Link>
        </EmptyState>
      ) : (
        <div className="grid-4">
          {data.products.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      )}
    </div>
  )
}
