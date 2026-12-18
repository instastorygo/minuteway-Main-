import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ProductCard } from '../../components/ProductCard'
import { SellerCardView } from '../../components/SellerCard'
import { EmptyState, ErrorNote, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import type { Product, Seller } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function Saved() {
  const products = useApi<Product[]>('/account/saved/products')
  const sellers = useApi<Seller[]>('/account/saved/sellers')
  const [actionError, setActionError] = useState('')

  async function removeProduct(product: Product) {
    setActionError('')
    try {
      await api.del(`/account/saved/products/${product.id}`)
      products.setData((products.data ?? []).filter((item) => item.id !== product.id))
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not remove saved product')
    }
  }

  async function removeSeller(seller: Seller) {
    setActionError('')
    try {
      await api.del(`/account/saved/sellers/${seller.id}`)
      sellers.setData((sellers.data ?? []).filter((item) => item.id !== seller.id))
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not remove saved business')
    }
  }

  return (
    <div className="container section">
      <div className="breadcrumbs"><Link to="/account/enquiries">My account</Link> / Saved</div>
      <h1>Saved items</h1>
      <ErrorNote message={products.error || sellers.error || actionError} />
      {products.loading || sellers.loading ? <PageLoader /> : null}

      <div className="section-head mt-2"><h2 style={{ fontSize: '1.3rem' }}>Products</h2></div>
      {products.data && products.data.length > 0 ? (
        <div className="grid-4">
          {products.data.map((product) => (
            <div className="stack" key={product.id} style={{ gap: '0.4rem' }}>
              <ProductCard product={product} />
              <button className="btn btn-ghost btn-sm" onClick={() => void removeProduct(product)}>Remove from saved</button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="No saved products" action={<Link className="btn btn-primary" to="/discover">Discover products</Link>} />
      )}

      <div className="section-head mt-3"><h2 style={{ fontSize: '1.3rem' }}>Businesses</h2></div>
      {sellers.data && sellers.data.length > 0 ? (
        <div className="grid-3">
          {sellers.data.map((seller) => (
            <div className="stack" key={seller.id} style={{ gap: '0.4rem' }}>
              <SellerCardView seller={seller} />
              <button className="btn btn-ghost btn-sm" onClick={() => void removeSeller(seller)}>Remove from saved</button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="No saved businesses" action={<Link className="btn btn-primary" to="/discover">Discover sellers</Link>} />
      )}
    </div>
  )
}
