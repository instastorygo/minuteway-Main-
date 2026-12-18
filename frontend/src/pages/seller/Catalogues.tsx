import { useState } from 'react'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate } from '../../lib/format'
import type { Catalogue, Page, Product } from '../../lib/types'
import { useApi } from '../../lib/useApi'

type FormState = {
  name: string
  description: string
  is_public: boolean
  product_ids: string[]
}

const emptyForm: FormState = { name: '', description: '', is_public: true, product_ids: [] }

export default function SellerCatalogues() {
  const { data, loading, error, reload } = useApi<Catalogue[]>('/seller/catalogues')
  const { data: productsPage } = useApi<Page<Product>>('/seller/products?page_size=50')
  const [form, setForm] = useState<FormState>(emptyForm)
  const [editing, setEditing] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState('')

  const products = productsPage?.items ?? []
  const catalogues = data ?? []

  function reset() {
    setForm(emptyForm)
    setEditing(null)
    setActionError('')
  }

  function startEdit(catalogue: Catalogue) {
    setEditing(catalogue.id)
    setForm({
      name: catalogue.name,
      description: catalogue.description,
      is_public: catalogue.is_public,
      product_ids: catalogue.products.map((product) => product.id),
    })
    setActionError('')
  }

  function toggleProduct(id: string) {
    setForm((current) => ({
      ...current,
      product_ids: current.product_ids.includes(id)
        ? current.product_ids.filter((value) => value !== id)
        : [...current.product_ids, id],
    }))
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    setActionError('')
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        is_public: form.is_public,
        product_ids: form.product_ids,
      }
      if (editing) await api.patch(`/seller/catalogues/${editing}`, payload)
      else await api.post('/seller/catalogues', payload)
      reset()
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save catalogue')
    } finally {
      setSaving(false)
    }
  }

  async function togglePublic(catalogue: Catalogue) {
    try {
      await api.patch(`/seller/catalogues/${catalogue.id}`, { is_public: !catalogue.is_public })
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update catalogue')
    }
  }

  async function remove(catalogue: Catalogue) {
    if (!confirm(`Delete "${catalogue.name}"? Products are not deleted.`)) return
    try {
      await api.del(`/seller/catalogues/${catalogue.id}`)
      if (editing === catalogue.id) reset()
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete catalogue')
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Catalogues</h1>
          <p>Group products into seasonal, wholesale or retail collections for buyers.</p>
        </div>
      </div>
      <ErrorNote message={error || actionError} />
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="stack">
          {loading ? <PageLoader /> : catalogues.length === 0 ? (
            <EmptyState title="No catalogues yet">
              Create a catalogue and add products to help buyers browse a curated range.
            </EmptyState>
          ) : catalogues.map((catalogue) => (
            <div className="card" key={catalogue.id}>
              <div className="row-between" style={{ alignItems: 'start' }}>
                <div>
                  <div className="row" style={{ gap: '0.5rem' }}>
                    <h3 style={{ margin: 0 }}>{catalogue.name}</h3>
                    <StatusBadge status={catalogue.is_public ? 'active' : 'draft'} />
                  </div>
                  <div className="small muted">
                    {catalogue.product_count} {catalogue.product_count === 1 ? 'product' : 'products'} · created {formatDate(catalogue.created_at)}
                  </div>
                </div>
                <div className="row" style={{ gap: '0.3rem' }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => startEdit(catalogue)}>Edit</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => void togglePublic(catalogue)}>
                    {catalogue.is_public ? 'Make private' : 'Publish'}
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => void remove(catalogue)}>Delete</button>
                </div>
              </div>
              {catalogue.description ? <p className="muted">{catalogue.description}</p> : null}
              {catalogue.products.length > 0 ? (
                <div className="row" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
                  {catalogue.products.map((product) => (
                    <span className="badge" key={product.id}>{product.name}</span>
                  ))}
                </div>
              ) : (
                <div className="small muted">No products in this catalogue yet.</div>
              )}
            </div>
          ))}
        </div>

        <form className="card stack" onSubmit={save}>
          <h3>{editing ? 'Edit catalogue' : 'New catalogue'}</h3>
          <div className="field">
            <label>Name</label>
            <input
              required
              minLength={2}
              maxLength={160}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </div>
          <div className="field">
            <label>Description</label>
            <textarea
              maxLength={5000}
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="What this collection is for…"
            />
          </div>
          <label className="row" style={{ gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={form.is_public}
              onChange={(event) => setForm({ ...form, is_public: event.target.checked })}
            />
            <span>Visible on the public seller profile</span>
          </label>
          <div className="field">
            <label>Products ({form.product_ids.length} selected)</label>
            <div className="stack" style={{ gap: '0.4rem', maxHeight: 260, overflowY: 'auto' }}>
              {products.length === 0 ? <div className="small muted">Add products first.</div> : products.map((product) => (
                <label className="row" key={product.id} style={{ gap: '0.5rem' }}>
                  <input
                    type="checkbox"
                    checked={form.product_ids.includes(product.id)}
                    onChange={() => toggleProduct(product.id)}
                  />
                  <span>{product.name} <span className="small muted">· {product.sku || product.status}</span></span>
                </label>
              ))}
            </div>
          </div>
          <div className="row">
            <button className="btn btn-primary" disabled={saving} type="submit">
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create catalogue'}
            </button>
            {editing ? <button className="btn btn-ghost" type="button" onClick={reset}>Cancel</button> : null}
          </div>
        </form>
      </div>
    </>
  )
}
