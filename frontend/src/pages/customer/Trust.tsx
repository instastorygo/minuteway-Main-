import { Link, useParams } from 'react-router-dom'
import { ErrorNote, PageLoader } from '../../components/ui'
import { formatDate, formatINR, titleCase } from '../../lib/format'
import type { ProductTrust, PublicTrustRecord, SellerTrust, TrustSubject } from '../../lib/types'
import { useApi } from '../../lib/useApi'

function RecordList({ records }: { records: PublicTrustRecord[] }) {
  if (!records.length) return <p className="muted">No trust events have been recorded yet.</p>
  return (
    <div className="site-trust-chain">
      {records.map((record) => (
        <div key={record.id} className="site-trust-chain-row">
          <span className={`badge ${record.status === 'verified' ? 'badge-teal' : record.status === 'failed' ? 'badge-red' : 'badge-orange'}`}>
            {titleCase(record.status)}
          </span>
          <div>
            <strong>{record.title || titleCase(record.event_type)}</strong>
            <div className="small muted">{record.summary}</div>
            <div className="small muted">Record {record.public_id} · {formatDate(record.created_at)}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

function TrustShell({
  title,
  subtitle,
  status,
  publicId,
  children,
}: {
  title: string
  subtitle: string
  status: string
  publicId: string
  children: React.ReactNode
}) {
  return (
    <div className="container section trust-page">
      <div className="trust-hero">
        <span className={`trust-seal ${status === 'verified' ? 'verified' : ''}`}>✓</span>
        <div>
          <span className="eyebrow">MinuteWay trust ledger</span>
          <h1>{title}</h1>
          <p>{subtitle}</p>
          <div className="row">
            <span className={`badge ${status === 'verified' ? 'badge-teal' : 'badge-orange'}`}>{titleCase(status)}</span>
            <span className="badge">ID {publicId}</span>
          </div>
        </div>
      </div>
      {children}
      <p className="small muted">This page is generated from a verifiable MinuteWay trust record. It is not a seller-editable claim.</p>
    </div>
  )
}

export function TrustPage() {
  const { publicId = '' } = useParams()
  const { data, loading, error } = useApi<TrustSubject>(publicId ? `/public/trust/${publicId}` : null)

  if (loading) return <div className="container section"><PageLoader /></div>
  if (error || !data) return <div className="container section"><ErrorNote message={error ?? 'Trust record not found'} /></div>

  return (
    <TrustShell title={data.title} subtitle={data.summary} status={data.status} publicId={data.public_id}>
      <div className="trust-grid">
        <div className="card">
          <h2>Seller</h2>
          <div className="stack" style={{ gap: '0.4rem' }}>
            <div><span className="muted">Business</span><strong>{data.seller.business_name}</strong></div>
            <div><span className="muted">Location</span><strong>{[data.seller.city, data.seller.state].filter(Boolean).join(', ') || 'India'}</strong></div>
            <div><span className="muted">Seller type</span><strong>{titleCase(data.seller.seller_type || '')}</strong></div>
            <div><span className="muted">Verification</span><strong>{titleCase(data.seller.verification_status || 'unverified')}</strong></div>
          </div>
          {data.seller.slug ? <Link className="btn btn-ghost mt-2" to={`/sellers/${data.seller.slug}`}>View seller profile</Link> : null}
        </div>
        <div className="card">
          <h2>Verification</h2>
          <div className="trust-qr">
            <img src={`/api/v1/public/trust/${data.public_id}/qr.svg`} alt="Trust record QR code" />
            <div>
              <strong>Scan to verify</strong>
              <div className="small muted">{data.verification_url}</div>
            </div>
          </div>
        </div>
      </div>
      <div className="card">
        <h2>Trust events</h2>
        <RecordList records={data.records} />
      </div>
    </TrustShell>
  )
}

export function SellerTrustPage() {
  const { slug = '' } = useParams()
  const { data, loading, error } = useApi<SellerTrust>(slug ? `/trust/${slug}` : null)

  if (loading) return <div className="container section"><PageLoader /></div>
  if (error || !data) return <div className="container section"><ErrorNote message={error || 'Seller trust profile not found'} /></div>

  const ledger = data.trust_ledger
  return (
    <div className="container section trust-page">
      <div className="trust-hero">
        <span className={`trust-seal ${ledger.verified ? 'verified' : ''}`}>✓</span>
        <div>
          <span className="eyebrow">MinuteWay trust ledger</span>
          <h1>{ledger.label}</h1>
          <p>{ledger.verified ? 'This business identity has been reviewed by MinuteWay.' : 'This business has not completed identity verification yet.'}</p>
          <div className="row">
            <span className={`badge ${ledger.verified ? 'badge-teal' : 'badge-orange'}`}>{titleCase(data.verification_status)}</span>
            <span className="badge">Member since {formatDate(data.member_since)}</span>
          </div>
        </div>
      </div>
      <div className="trust-grid">
        <div className="card">
          <h2>Trust signals</h2>
          <div className="stack" style={{ gap: '0.5rem' }}>
            {data.signals.map((signal) => <div key={signal}>✓ {signal}</div>)}
          </div>
        </div>
        <div className="card">
          <h2>Ledger</h2>
          <div className="site-trust-ledger">
            <div><strong>{ledger.verified_orders}</strong><span>verified orders</span></div>
            <div><strong>{ledger.product_identities}</strong><span>product identities</span></div>
            <div><strong>{ledger.verified_records}</strong><span>verified records</span></div>
            <div><strong>{ledger.pending_records}</strong><span>pending records</span></div>
          </div>
          <div className="small muted mt-2">
            {data.total_enquiries
              ? `Average response ${Math.round(data.avg_response_minutes)} minutes · ${data.total_enquiries} enquiries`
              : 'No buyer enquiries yet'}
          </div>
          <Link className="btn btn-ghost mt-2" to={`/sellers/${slug}`}>View seller profile</Link>
        </div>
      </div>
      <p className="small muted">This page is generated from MinuteWay trust records. Sellers cannot edit these counts directly.</p>
    </div>
  )
}

export function ProductTrustPage() {
  const { publicId = '' } = useParams()
  const { data, loading, error } = useApi<ProductTrust>(publicId ? `/public/trust/products/${publicId}` : null)

  if (loading) return <div className="container section"><PageLoader /></div>
  if (error || !data) return <div className="container section"><ErrorNote message={error || 'Product trust record not found'} /></div>

  return (
    <TrustShell
      title={data.product.name}
      subtitle={`${data.seller.business_name} · ${data.product.sku || 'No SKU'} · ${formatINR(data.product.price_paise)}`}
      status={data.status}
      publicId={data.public_id}
    >
      <div className="trust-grid">
        <div className="card">
          <h2>Product</h2>
          {data.product.image_path ? <img className="trust-product-image" src={data.product.image_path} alt={data.product.name} /> : null}
          <p>{data.product.description || 'No description provided by the seller.'}</p>
          <div className="stack" style={{ gap: '0.4rem' }}>
            <div><span className="muted">Warranty</span><strong>{data.product.warranty_policy || 'Not stated'}</strong></div>
            <div><span className="muted">Returns</span><strong>{data.product.return_policy || 'Not stated'}</strong></div>
          </div>
        </div>
        <div className="card">
          <h2>Seller</h2>
          <div className="stack" style={{ gap: '0.4rem' }}>
            <div><strong>{data.seller.business_name}</strong></div>
            <div className="small muted">{[data.seller.city, data.seller.state].filter(Boolean).join(', ') || 'India'}</div>
            <div><span className="muted">Verification</span><strong>{titleCase(data.seller.verification_status || 'unverified')}</strong></div>
          </div>
          {data.seller.slug ? <Link className="btn btn-ghost mt-2" to={`/site/${data.seller.slug}`}>Visit storefront</Link> : null}
          <div className="trust-qr mt-2">
            <img src={`/api/v1/public/trust/products/${data.public_id}/qr.svg`} alt="Product trust QR code" />
            <div>
              <strong>Scan to verify</strong>
              <div className="small muted">{data.verification_url}</div>
            </div>
          </div>
        </div>
      </div>
      <div className="card">
        <h2>Product trust events</h2>
        <RecordList records={data.records} />
      </div>
    </TrustShell>
  )
}
