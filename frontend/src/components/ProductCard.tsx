import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useBasket } from '../lib/basket'
import { formatINR } from '../lib/format'
import type { Product } from '../lib/types'
import { StatusBadge } from './ui'

export function ProductCard({ product }: { product: Product }) {
  const basket = useBasket()
  const { user } = useAuth()
  const buyerBlocked = Boolean(user && user.role !== 'customer')
  const navigate = useNavigate()
  const image = product.images?.[0]?.path
  const seller = product.seller

  return (
    <article className="card product-card card-hover">
      <Link to={`/products/${product.id}`} className="product-media" aria-label={product.name}>
        {image ? (
          <img src={image} alt={product.images[0]?.alt || product.name} loading="lazy" />
        ) : (
          <div className="placeholder">MW</div>
        )}
        {product.is_sponsored ? <span className="badge badge-amber">Sponsored</span> : product.is_featured ? <span className="badge badge-amber">Featured</span> : null}
      </Link>
      <div className="product-body">
        <Link to={`/products/${product.id}`} className="product-title">
          {product.name}
        </Link>
        {seller ? (
          <Link to={`/sellers/${seller.slug}`} className="small muted">
            {seller.business_name} · {product.city || seller.city}
          </Link>
        ) : null}
        <div className="product-meta">
          <span className="product-price">{formatINR(product.price_paise)}</span>
          <span>/ {product.unit}</span>
          <span>MOQ {product.moq}</span>
        </div>
        <div className="product-meta">
          <StatusBadge status={product.product_type} />
          {product.category ? <span className="badge">{product.category.name}</span> : null}
          {seller?.verification_status === 'verified' ? <span className="verified small">✓ Verified</span> : null}
          {product.gst_rate ? <span className="badge">GST</span> : null}
          {product.lead_time_days ? <span className="badge">{product.lead_time_days}d dispatch</span> : null}
          {product.stock_status !== 'in_stock' ? <span className="badge badge-amber">{product.stock_status.replace('_', ' ')}</span> : null}
        </div>
        <div className="product-actions">
          {buyerBlocked ? (
            <span className="badge grow">Buyer account required</span>
          ) : (
            <button
              className="btn btn-primary btn-sm grow"
              onClick={(event) => {
                event.preventDefault()
                basket.add(product, Math.max(1, product.moq))
                navigate('/basket')
              }}
            >
              Get Best Price
            </button>
          )}
          <Link className="btn btn-ghost btn-sm" to={`/products/${product.id}`}>
            View
          </Link>
        </div>
      </div>
    </article>
  )
}
