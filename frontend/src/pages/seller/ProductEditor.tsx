import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorNote, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import { formatINR } from '../../lib/format'
import type { Category, Product } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface VariantForm {
  name: string
  price: string
  wholesale_price: string
  moq: string
}

interface PriceBreakForm {
  min_qty: string
  price: string
}

const emptyVariant: VariantForm = { name: '', price: '', wholesale_price: '', moq: '1' }
const emptyPriceBreak: PriceBreakForm = { min_qty: '', price: '' }

export default function ProductEditor() {
  const { id } = useParams()
  const editing = Boolean(id)
  const navigate = useNavigate()
  const categories = useApi<Category[]>('/categories')
  const existing = useApi<Product>(id ? `/seller/products/${id}` : null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [productId, setProductId] = useState(id ?? '')
  const [images, setImages] = useState<Product['images']>([])
  const [form, setForm] = useState({
    name: '',
    category_id: '',
    sku: '',
    description: '',
    product_type: 'both',
    price: '',
    wholesale_price: '',
    moq: '1',
    unit: 'piece',
    stock_status: 'in_stock',
    city: '',
    gst_rate: '0',
    hsn_code: '',
    lead_time_days: '0',
    payment_terms: '',
    sample_available: 'no',
    sample_price: '',
    warranty_policy: '',
    return_policy: '',
    delivery_cities: '',
    packaging_details: '',
    status: 'active',
  })
  const [variants, setVariants] = useState<VariantForm[]>([])
  const [priceBreaks, setPriceBreaks] = useState<PriceBreakForm[]>([])

  useEffect(() => {
    if (!existing.data) return
    const product = existing.data
    setProductId(product.id)
    setImages(product.images)
    setForm({
      name: product.name,
      category_id: product.category_id ?? '',
      sku: product.sku,
      description: product.description,
      product_type: product.product_type,
      price: String(product.price_paise / 100),
      wholesale_price: product.wholesale_price_paise ? String(product.wholesale_price_paise / 100) : '',
      moq: String(product.moq),
      unit: product.unit,
      stock_status: product.stock_status,
      city: product.city,
      gst_rate: String(product.gst_rate ?? 0),
      hsn_code: product.hsn_code ?? '',
      lead_time_days: String(product.lead_time_days ?? 0),
      payment_terms: product.payment_terms ?? '',
      sample_available: product.sample_available ? 'yes' : 'no',
      sample_price: product.sample_price_paise ? String(product.sample_price_paise / 100) : '',
      warranty_policy: product.warranty_policy ?? '',
      return_policy: product.return_policy ?? '',
      delivery_cities: product.delivery_cities ?? '',
      packaging_details: product.packaging_details ?? '',
      status: product.status === 'under_review' ? 'active' : product.status,
    })
    setPriceBreaks(
      (product.price_breaks ?? []).map((item) => ({
        min_qty: String(item.min_qty),
        price: String(item.price_paise / 100),
      })),
    )
    setVariants(
      product.variants.map((variant) => ({
        name: variant.name,
        price: String(variant.price_paise / 100),
        wholesale_price: variant.wholesale_price_paise ? String(variant.wholesale_price_paise / 100) : '',
        moq: String(variant.moq),
      })),
    )
  }, [existing.data])

  function update(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const payload = {
        name: form.name,
        category_id: form.category_id || null,
        sku: form.sku,
        description: form.description,
        product_type: form.product_type,
        price_paise: Math.round(Number(form.price || 0) * 100),
        wholesale_price_paise: form.wholesale_price ? Math.round(Number(form.wholesale_price) * 100) : null,
        moq: Number(form.moq || 1),
        unit: form.unit,
        stock_status: form.stock_status,
        city: form.city,
        gst_rate: Number(form.gst_rate || 0),
        hsn_code: form.hsn_code,
        lead_time_days: Number(form.lead_time_days || 0),
        payment_terms: form.payment_terms,
        sample_available: form.sample_available === 'yes',
        sample_price_paise: form.sample_price ? Math.round(Number(form.sample_price) * 100) : null,
        warranty_policy: form.warranty_policy,
        return_policy: form.return_policy,
        delivery_cities: form.delivery_cities,
        packaging_details: form.packaging_details,
        price_breaks: priceBreaks
          .filter((item) => item.min_qty && item.price)
          .map((item) => ({
            min_qty: Number(item.min_qty),
            price_paise: Math.round(Number(item.price) * 100),
          })),
        status: form.status,
      }
      let saved: Product
      if (editing && productId) {
        saved = await api.patch<Product>(`/seller/products/${productId}`, payload)
      } else {
        saved = await api.post<Product>('/seller/products', payload)
      }
      setProductId(saved.id)
      const variantPayload = variants
        .filter((variant) => variant.name.trim())
        .map((variant) => ({
          name: variant.name,
          sku: '',
          price_paise: Math.round(Number(variant.price || 0) * 100),
          wholesale_price_paise: variant.wholesale_price ? Math.round(Number(variant.wholesale_price) * 100) : null,
          moq: Number(variant.moq || 1),
          stock_status: 'in_stock',
        }))
      await api.put(`/seller/products/${saved.id}/variants`, variantPayload)
      navigate('/seller/products')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save product')
    } finally {
      setBusy(false)
    }
  }

  async function uploadImage(file: File) {
    if (!productId) {
      setError('Save the product first, then upload images.')
      return
    }
    const data = new FormData()
    data.append('file', file)
    data.append('alt', form.name)
    try {
      await api.upload(`/seller/products/${productId}/images`, data)
      const refreshed = await api.get<Product>(`/seller/products/${productId}`)
      setImages(refreshed.images)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload image')
    }
  }

  if (editing && existing.loading) return <PageLoader />

  const completenessChecks: [string, boolean][] = [
    ['Product name', Boolean(form.name)],
    ['Category', Boolean(form.category_id)],
    ['Description', form.description.trim().length >= 30],
    ['At least one photo', images.length > 0],
    ['GST rate', Number(form.gst_rate) > 0],
    ['HSN code', Boolean(form.hsn_code)],
    ['Lead time', Number(form.lead_time_days) > 0],
    ['Payment terms', Boolean(form.payment_terms)],
    ['Sample or sample price', form.sample_available === 'yes' || Boolean(form.sample_price)],
    ['Warranty / return policy', Boolean(form.warranty_policy || form.return_policy)],
    ['Delivery cities', Boolean(form.delivery_cities)],
    ['Price breaks', priceBreaks.length > 0],
  ]
  const completeness = Math.round((completenessChecks.filter(([, done]) => done).length / completenessChecks.length) * 100)
  const missingChecks = completenessChecks.filter(([, done]) => !done).map(([label]) => label).slice(0, 3)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{editing ? 'Edit product' : 'Add product'}</h1>
          <p>Retail price, wholesale price and MOQ are shown to buyers as indicative.</p>
        </div>
        <Link className="btn btn-ghost" to="/seller/products">Back to products</Link>
      </div>
      <ErrorNote message={error} />
      <form className="split" onSubmit={submit}>
        <div className="card stack">
          <div className="form-grid">
            <div className="field full">
              <label>Product name</label>
              <input required value={form.name} onChange={(event) => update('name', event.target.value)} />
            </div>
            <div className="field">
              <label>Category</label>
              <select value={form.category_id} onChange={(event) => update('category_id', event.target.value)}>
                <option value="">Uncategorised</option>
                {(categories.data ?? []).map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>SKU</label>
              <input value={form.sku} onChange={(event) => update('sku', event.target.value)} />
            </div>
            <div className="field">
              <label>Product type</label>
              <select value={form.product_type} onChange={(event) => update('product_type', event.target.value)}>
                <option value="retail">Retail</option>
                <option value="wholesale">Wholesale</option>
                <option value="both">Retail + wholesale</option>
              </select>
            </div>
            <div className="field">
              <label>Stock status</label>
              <select value={form.stock_status} onChange={(event) => update('stock_status', event.target.value)}>
                <option value="in_stock">In stock</option>
                <option value="out_of_stock">Out of stock</option>
                <option value="made_to_order">Made to order</option>
              </select>
            </div>
            <div className="field">
              <label>Retail price (₹)</label>
              <input required inputMode="decimal" value={form.price} onChange={(event) => update('price', event.target.value)} />
            </div>
            <div className="field">
              <label>Wholesale price (₹)</label>
              <input inputMode="decimal" value={form.wholesale_price} onChange={(event) => update('wholesale_price', event.target.value)} />
            </div>
            <div className="field">
              <label>MOQ</label>
              <input inputMode="numeric" value={form.moq} onChange={(event) => update('moq', event.target.value)} />
            </div>
            <div className="field">
              <label>Unit</label>
              <input value={form.unit} onChange={(event) => update('unit', event.target.value)} />
            </div>
            <div className="field">
              <label>City</label>
              <input value={form.city} onChange={(event) => update('city', event.target.value)} />
            </div>
            <div className="field">
              <label>Status</label>
              <select value={form.status} onChange={(event) => update('status', event.target.value)}>
                <option value="active">Active (visible)</option>
                <option value="draft">Draft (hidden)</option>
              </select>
            </div>
            <div className="field full">
              <label>Description</label>
              <textarea value={form.description} onChange={(event) => update('description', event.target.value)} />
            </div>
          </div>

          <div className="divider" />
          <div>
            <h3 style={{ margin: 0 }}>B2B terms buyers shortlist on</h3>
            <p className="small muted mt-1">These appear on the product page and in quote comparisons.</p>
            <div className="form-grid mt-2">
              <div className="field">
                <label>GST rate (%)</label>
                <input inputMode="decimal" value={form.gst_rate} onChange={(event) => update('gst_rate', event.target.value)} />
              </div>
              <div className="field">
                <label>HSN code</label>
                <input value={form.hsn_code} onChange={(event) => update('hsn_code', event.target.value)} placeholder="e.g. 5208" />
              </div>
              <div className="field">
                <label>Dispatch / lead time (days)</label>
                <input inputMode="numeric" value={form.lead_time_days} onChange={(event) => update('lead_time_days', event.target.value)} />
              </div>
              <div className="field">
                <label>Payment terms</label>
                <input value={form.payment_terms} onChange={(event) => update('payment_terms', event.target.value)} placeholder="50% advance, balance before dispatch" />
              </div>
              <div className="field">
                <label>Sample available</label>
                <select value={form.sample_available} onChange={(event) => update('sample_available', event.target.value)}>
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </div>
              <div className="field">
                <label>Sample price (₹)</label>
                <input inputMode="decimal" value={form.sample_price} onChange={(event) => update('sample_price', event.target.value)} placeholder="Optional" />
              </div>
              <div className="field">
                <label>Delivery cities</label>
                <input value={form.delivery_cities} onChange={(event) => update('delivery_cities', event.target.value)} placeholder="All India, Hyderabad, Pune" />
              </div>
              <div className="field">
                <label>Packaging</label>
                <input value={form.packaging_details} onChange={(event) => update('packaging_details', event.target.value)} placeholder="Individual poly bag, 50 per carton" />
              </div>
              <div className="field">
                <label>Warranty policy</label>
                <input value={form.warranty_policy} onChange={(event) => update('warranty_policy', event.target.value)} placeholder="6-month manufacturing warranty" />
              </div>
              <div className="field">
                <label>Return policy</label>
                <input value={form.return_policy} onChange={(event) => update('return_policy', event.target.value)} placeholder="7-day replacement on damage" />
              </div>
            </div>
          </div>

          <div>
            <div className="row-between">
              <h3 style={{ margin: 0 }}>Price breaks</h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPriceBreaks((current) => [...current, { ...emptyPriceBreak }])}>
                Add price break
              </button>
            </div>
            <p className="small muted mt-1">Give buyers a reason to increase quantity.</p>
            <div className="stack mt-2">
              {priceBreaks.length === 0 ? <div className="small muted">No price breaks yet. Example: 500+ @ ₹520, 1,000+ @ ₹495.</div> : null}
              {priceBreaks.map((priceBreak, index) => (
                <div className="card card-flat" key={index}>
                  <div className="form-grid">
                    <div className="field">
                      <label>Minimum quantity</label>
                      <input
                        inputMode="numeric"
                        value={priceBreak.min_qty}
                        onChange={(event) => setPriceBreaks((current) => current.map((item, i) => i === index ? { ...item, min_qty: event.target.value } : item))}
                      />
                    </div>
                    <div className="field">
                      <label>Price per unit (₹)</label>
                      <input
                        inputMode="decimal"
                        value={priceBreak.price}
                        onChange={(event) => setPriceBreaks((current) => current.map((item, i) => i === index ? { ...item, price: event.target.value } : item))}
                      />
                    </div>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm mt-1" onClick={() => setPriceBreaks((current) => current.filter((_, i) => i !== index))}>
                    Remove price break
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="row-between">
              <h3 style={{ margin: 0 }}>Variants</h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setVariants((current) => [...current, { ...emptyVariant }])}>
                Add variant
              </button>
            </div>
            <div className="stack mt-2">
              {variants.map((variant, index) => (
                <div className="card card-flat" key={index}>
                  <div className="form-grid">
                    <div className="field">
                      <label>Name</label>
                      <input
                        value={variant.name}
                        onChange={(event) => setVariants((current) => current.map((item, i) => i === index ? { ...item, name: event.target.value } : item))}
                      />
                    </div>
                    <div className="field">
                      <label>Price (₹)</label>
                      <input
                        value={variant.price}
                        onChange={(event) => setVariants((current) => current.map((item, i) => i === index ? { ...item, price: event.target.value } : item))}
                      />
                    </div>
                    <div className="field">
                      <label>Wholesale (₹)</label>
                      <input
                        value={variant.wholesale_price}
                        onChange={(event) => setVariants((current) => current.map((item, i) => i === index ? { ...item, wholesale_price: event.target.value } : item))}
                      />
                    </div>
                    <div className="field">
                      <label>MOQ</label>
                      <input
                        value={variant.moq}
                        onChange={(event) => setVariants((current) => current.map((item, i) => i === index ? { ...item, moq: event.target.value } : item))}
                      />
                    </div>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm mt-1" onClick={() => setVariants((current) => current.filter((_, i) => i !== index))}>
                    Remove variant
                  </button>
                </div>
              ))}
            </div>
          </div>

          <button className="btn btn-primary" disabled={busy} type="submit">
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Create product'}
          </button>
        </div>

        <aside className="stack">
          <div className="card">
            <h3>Images</h3>
            {images.length > 0 ? (
              <div className="grid-2">
                {images.map((image) => (
                  <div key={image.id} style={{ borderRadius: 8, overflow: 'hidden', border: '1px solid var(--light-grey)' }}>
                    <img src={image.path} alt={image.alt} style={{ width: '100%', height: 100, objectFit: 'cover' }} />
                  </div>
                ))}
              </div>
            ) : <div className="small muted">No images yet.</div>}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="mt-2"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void uploadImage(file)
              }}
            />
            <div className="small muted mt-1">JPEG, PNG or WebP up to 5 MB.</div>
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Preview price</h3>
            <div style={{ fontSize: '1.5rem', fontWeight: 800 }}>{formatINR(Math.round(Number(form.price || 0) * 100))}</div>
            <div className="small muted">MOQ {form.moq} {form.unit}</div>
          </div>
          <div className="card">
            <div className="row-between">
              <h3 style={{ fontSize: '1rem', margin: 0 }}>Listing completeness</h3>
              <strong>{completeness}%</strong>
            </div>
            <div className="progress mt-1"><span style={{ width: `${completeness}%` }} /></div>
            {missingChecks.length > 0 ? (
              <div className="small muted mt-2">Next: {missingChecks.join(', ')}.</div>
            ) : (
              <div className="small muted mt-2">Strong B2B listing. Buyers have the terms they need.</div>
            )}
          </div>
        </aside>
      </form>
    </>
  )
}
