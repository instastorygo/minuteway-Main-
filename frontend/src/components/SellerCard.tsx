import { Link } from 'react-router-dom'
import type { Seller } from '../lib/types'
import { sellerTypeLabel } from '../lib/sellerTypes'
import { Avatar, VerifiedBadge } from './ui'

export function SellerCardView({ seller }: { seller: Seller }) {
  return (
    <Link to={`/sellers/${seller.slug}`} className="card card-hover seller-card">
      <div className="seller-head">
        <Avatar name={seller.business_name} src={seller.logo_path} />
        <div>
          <div style={{ fontWeight: 750 }}>{seller.business_name}</div>
          <div className="small muted">
            {sellerTypeLabel(seller.seller_type)} · {seller.city}
          </div>
        </div>
      </div>
      <div className="row">
        <VerifiedBadge seller={seller} />
        {seller.is_sponsored ? <span className="badge badge-amber">Sponsored</span> : null}
        {seller.plan && seller.plan !== 'free' ? <span className="badge">{seller.plan}</span> : null}
      </div>
      <div className="product-meta">
        <span>{seller.total_enquiries} enquiries</span>
        {seller.total_enquiries > 0 ? <span>{Math.round(seller.response_rate)}% response</span> : <span>New seller</span>}
      </div>
      <div className="small muted">
        {seller.description ? seller.description.slice(0, 110) : 'Business profile on MinuteWay'}
      </div>
    </Link>
  )
}
