import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ProductCard } from '../../components/ProductCard'
import { SellerCardView } from '../../components/SellerCard'
import { EmptyState, ErrorNote, PageLoader, Pagination } from '../../components/ui'
import { queryString } from '../../lib/api'
import { SELLER_TYPE_OPTIONS, sellerTypeLabel } from '../../lib/sellerTypes'
import type { Category, Page, Product, Seller } from '../../lib/types'
import { useApi } from '../../lib/useApi'

const PRODUCT_TYPES = [['', 'All types'], ['wholesale', 'Wholesale'], ['retail', 'Retail']]

export default function Discover() {
  const [params, setParams] = useSearchParams()
  const categories = useApi<Category[]>('/categories')
  const [q, setQ] = useState(params.get('q') ?? '')
  const [city, setCity] = useState(params.get('city') ?? '')
  const [minPrice, setMinPrice] = useState(params.get('min') ?? '')
  const [maxPrice, setMaxPrice] = useState(params.get('max') ?? '')

  const view = params.get('view') === 'sellers' ? 'sellers' : 'products'
  const category = params.get('category') ?? ''
  const type = params.get('type') ?? ''
  const sellerType = params.get('seller_type') ?? ''
  const verified = params.get('verified') === 'true'
  const sort = params.get('sort') ?? (view === 'sellers' ? 'trust' : 'newest')
  const page = Number(params.get('page') ?? '1')

  const productPath = useMemo(
    () => `/products${queryString({
      q: params.get('q'),
      category: category || undefined,
      city: params.get('city'),
      seller_type: sellerType || undefined,
      product_type: type || undefined,
      verified: verified || undefined,
      min_price_paise: params.get('min') ? Number(params.get('min')) * 100 : undefined,
      max_price_paise: params.get('max') ? Number(params.get('max')) * 100 : undefined,
      sort,
      page,
      page_size: 24,
    })}`,
    [params, category, type, sellerType, verified, sort, page],
  )
  const sellerPath = useMemo(
    () => `/sellers${queryString({
      q: params.get('q'),
      city: params.get('city'),
      category: category || undefined,
      seller_type: sellerType || undefined,
      verified: verified || undefined,
      sort,
      page,
      page_size: 24,
    })}`,
    [params, category, sellerType, verified, sort, page],
  )
  const products = useApi<Page<Product>>(view === 'products' ? productPath : null)
  const sellers = useApi<Page<Seller>>(view === 'sellers' ? sellerPath : null)
  const result = view === 'products' ? products : sellers

  useEffect(() => {
    setQ(params.get('q') ?? '')
    setCity(params.get('city') ?? '')
    setMinPrice(params.get('min') ?? '')
    setMaxPrice(params.get('max') ?? '')
  }, [params])

  function update(next: Record<string, string | undefined>, resetPage = true) {
    const merged = new URLSearchParams(params)
    for (const [key, value] of Object.entries(next)) {
      if (value === undefined || value === '') merged.delete(key)
      else merged.set(key, value)
    }
    if (resetPage) merged.delete('page')
    setParams(merged)
  }

  function switchView(next: 'products' | 'sellers') {
    const merged = new URLSearchParams(params)
    merged.set('view', next)
    merged.delete('page')
    merged.delete('sort')
    setParams(merged)
  }

  return (
    <div className="container section">
      <div className="breadcrumbs">Home / Discover</div>
      <div className="row-between mb-2">
        <div>
          <div className="eyebrow">Discovery</div>
          <h1 style={{ fontSize: '2.2rem', margin: 0 }}>{view === 'sellers' ? 'Shops, suppliers and manufacturers' : 'Products and businesses'}</h1>
        </div>
        <div className="small muted">{result.data ? `${result.data.total} result${result.data.total === 1 ? '' : 's'}` : 'Loading…'}</div>
      </div>

      <div className="pill-row mb-2">
        <button className={`pill ${view === 'products' ? 'active' : ''}`} onClick={() => switchView('products')}>Products</button>
        <button className={`pill ${view === 'sellers' ? 'active' : ''}`} onClick={() => switchView('sellers')}>Businesses</button>
      </div>

      <div className="split">
        <div>
          <form className="card mb-2" onSubmit={(event) => { event.preventDefault(); update({ q, city, min: minPrice, max: maxPrice }) }}>
            <div className="row" style={{ gap: '0.6rem' }}>
              <input className="grow" style={{ border: '1px solid var(--light-grey)', borderRadius: 10, padding: '0.7rem 0.85rem' }} value={q} onChange={(event) => setQ(event.target.value)} placeholder={view === 'sellers' ? 'Search shops, suppliers or cities' : 'Search products or sellers'} />
              <input style={{ width: 160, border: '1px solid var(--light-grey)', borderRadius: 10, padding: '0.7rem 0.85rem' }} value={city} onChange={(event) => setCity(event.target.value)} placeholder="City" />
              <button className="btn btn-primary" type="submit">Search</button>
            </div>
          </form>

          <div className="pill-row mb-2">
            {view === 'products' ? PRODUCT_TYPES.map(([value, label]) => (
              <button key={value} className={`pill ${type === value ? 'active' : ''}`} onClick={() => update({ type: value || undefined })}>{label}</button>
            )) : null}
            <button className={`pill ${verified ? 'active' : ''}`} onClick={() => update({ verified: verified ? undefined : 'true' })}>✓ Verified only</button>
            <select value={sellerType} onChange={(event) => update({ seller_type: event.target.value || undefined })} style={{ border: '1px solid var(--light-grey)', borderRadius: 999, padding: '0.35rem 0.75rem', background: 'white' }}>
              <option value="">All business types</option>
              {SELLER_TYPE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select value={sort} onChange={(event) => update({ sort: event.target.value })} style={{ border: '1px solid var(--light-grey)', borderRadius: 999, padding: '0.35rem 0.75rem', background: 'white' }}>
              {view === 'products' ? (
                <>
                  <option value="newest">Newest</option>
                  <option value="price_asc">Price: low to high</option>
                  <option value="price_desc">Price: high to low</option>
                  <option value="popular">Most viewed</option>
                </>
              ) : (
                <>
                  <option value="trust">Trust and response</option>
                  <option value="newest">Newest</option>
                  <option value="response">Fastest response</option>
                </>
              )}
            </select>
          </div>

          <ErrorNote message={result.error} />
          {result.loading ? <PageLoader /> : result.data && result.data.items.length > 0 ? (
            view === 'products' ? (
              <>
                <div className="grid-3">
                  {(products.data?.items ?? []).map((product) => <ProductCard key={product.id} product={product} />)}
                </div>
                <Pagination page={products.data!.page} pages={products.data!.pages} onChange={(next) => update({ page: String(next) }, false)} />
              </>
            ) : (
              <>
                <div className="grid-3">
                  {(sellers.data?.items ?? []).map((seller) => <SellerCardView key={seller.id} seller={seller} />)}
                </div>
                <Pagination page={sellers.data!.page} pages={sellers.data!.pages} onChange={(next) => update({ page: String(next) }, false)} />
              </>
            )
          ) : (
            <EmptyState title={view === 'sellers' ? 'No businesses match these filters' : 'No products match these filters'}>
              Try a broader search, another city, or clear the filters.
            </EmptyState>
          )}
        </div>

        <aside className="stack sticky">
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Categories</h3>
            <div className="stack" style={{ gap: '0.2rem' }}>
              <button className={`pill ${!category ? 'active' : ''}`} style={{ textAlign: 'left' }} onClick={() => update({ category: undefined })}>All categories</button>
              {(categories.data ?? []).map((item) => (
                <button key={item.id} className={`pill ${category === item.slug ? 'active' : ''}`} style={{ textAlign: 'left' }} onClick={() => update({ category: item.slug })}>{item.name}</button>
              ))}
            </div>
          </div>
          {view === 'products' ? (
            <div className="card">
              <h3 style={{ fontSize: '1rem' }}>Price range (₹)</h3>
              <div className="row">
                <input value={minPrice} onChange={(event) => setMinPrice(event.target.value)} placeholder="Min" inputMode="numeric" style={{ width: 90, border: '1px solid var(--light-grey)', borderRadius: 8, padding: '0.5rem' }} />
                <span className="muted">to</span>
                <input value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} placeholder="Max" inputMode="numeric" style={{ width: 90, border: '1px solid var(--light-grey)', borderRadius: 8, padding: '0.5rem' }} />
              </div>
              <button className="btn btn-ghost btn-sm btn-block mt-2" onClick={() => update({ min: minPrice || undefined, max: maxPrice || undefined })}>Apply price</button>
            </div>
          ) : (
            <div className="card">
              <h3 style={{ fontSize: '1rem' }}>Selected business type</h3>
              <div className="small muted">{sellerType ? sellerTypeLabel(sellerType) : 'All business types'}</div>
              <div className="small muted mt-1">Filter by manufacturer, distributor, wholesaler, retailer, artisan or service provider.</div>
            </div>
          )}
          <div className="disclaimer">Enquiries are free. MinuteWay does not collect payment or guarantee a transaction.</div>
        </aside>
      </div>
    </div>
  )
}
