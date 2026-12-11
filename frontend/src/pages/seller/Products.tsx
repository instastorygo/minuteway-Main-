import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { formatINR } from '../../lib/format'
import type { Page, Product } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function SellerProducts() {
  const [status, setStatus] = useState('')
  const { data, loading, error, reload } = useApi<Page<Product>>(
    `/seller/products${status ? `?status=${status}` : ''}`,
    [status],
  )
  const [actionError, setActionError] = useState('')

  async function archive(product: Product) {
    if (!confirm(`Archive "${product.name}"? It will disappear from the marketplace.`)) return
    try {
      await api.del(`/seller/products/${product.id}`)
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not archive product')
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Products</h1>
          <p>Manage retail and wholesale listings, MOQs and pricing.</p>
        </div>
        <Link className="btn btn-primary" to="/seller/products/new">Add product</Link>
      </div>
      <div className="pill-row mb-2">
        {[['', 'All'], ['active', 'Active'], ['draft', 'Draft'], ['under_review', 'Under review'], ['archived', 'Archived']].map(([value, label]) => (
          <button key={value} className={`pill ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)}>
            {label}
          </button>
        ))}
      </div>
      <ErrorNote message={error || actionError} />
      {loading ? <PageLoader /> : data && data.items.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Product</th><th>Type</th><th>Price</th><th>MOQ</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {data.items.map((product) => (
                <tr key={product.id}>
                  <td>
                    <div className="row" style={{ gap: '0.6rem' }}>
                      <div style={{ width: 42, height: 42, borderRadius: 8, overflow: 'hidden', background: '#f1f5f9' }}>
                        {product.images[0] ? <img src={product.images[0].path} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : null}
                      </div>
                      <div>
                        <div style={{ fontWeight: 700 }}>{product.name}</div>
                        <div className="small muted">{product.sku || 'No SKU'} · {product.city}</div>
                      </div>
                    </div>
                  </td>
                  <td><StatusBadge status={product.product_type} /></td>
                  <td>{formatINR(product.price_paise)}</td>
                  <td>{product.moq} {product.unit}</td>
                  <td><StatusBadge status={product.status} /></td>
                  <td>
                    <div className="row" style={{ gap: '0.3rem' }}>
                      <Link className="btn btn-ghost btn-sm" to={`/seller/products/${product.id}`}>Edit</Link>
                      {product.status !== 'archived' ? (
                        <button className="btn btn-ghost btn-sm" onClick={() => void archive(product)}>Archive</button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No products yet" action={<Link className="btn btn-primary" to="/seller/products/new">Add your first product</Link>}>
          Publish a product to appear in MinuteWay discovery.
        </EmptyState>
      )}
    </>
  )
}
