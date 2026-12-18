import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { formatINR, timeAgo } from '../../lib/format'
import type { Category, Page, Requirement } from '../../lib/types'
import { useApi } from '../../lib/useApi'

const UNITS = ['piece', 'kg', 'gram', 'metre', 'litre', 'box', 'pack', 'set', 'dozen']

export default function Requirements() {
  const navigate = useNavigate()
  const categories = useApi<Category[]>('/categories')
  const requirements = useApi<Page<Requirement>>('/requirements')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    title: '',
    description: '',
    category_id: '',
    quantity: '1',
    unit: 'piece',
    budget_min: '',
    budget_max: '',
    delivery_city: '',
    delivery_pincode: '',
    needed_by: '',
    expires_days: '30',
    company_name: '',
    gstin: '',
  })

  function update(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const created = await api.post<Requirement>('/requirements', {
        title: form.title.trim(),
        description: form.description.trim(),
        category_id: form.category_id || null,
        quantity: Number(form.quantity) || 1,
        unit: form.unit,
        budget_min_paise: form.budget_min ? Math.round(Number(form.budget_min) * 100) : null,
        budget_max_paise: form.budget_max ? Math.round(Number(form.budget_max) * 100) : null,
        delivery_city: form.delivery_city.trim(),
        delivery_pincode: form.delivery_pincode.trim(),
        needed_by: form.needed_by ? new Date(`${form.needed_by}T00:00:00Z`).toISOString() : null,
        expires_days: Number(form.expires_days) || 30,
        company_name: form.company_name.trim(),
        gstin: form.gstin.trim(),
      })
      navigate(`/account/requirements/${created.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post requirement')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container section">
      <div className="row-between mb-2">
        <div>
          <div className="eyebrow">Customer account</div>
          <h1 style={{ margin: 0 }}>My requirements</h1>
          <p className="muted" style={{ margin: '0.3rem 0 0' }}>
            Post what you need once and let matching sellers send you quotations.
          </p>
        </div>
        <div className="row">
          <Link className="btn btn-ghost btn-sm" to="/account/enquiries">My enquiries</Link>
          <Link className="btn btn-ghost btn-sm" to="/account/orders">My orders</Link>
        </div>
      </div>

      <div className="split">
        <div className="stack">
          <div className="card card-lg">
            <h2 style={{ fontSize: '1.2rem', marginTop: 0 }}>Post a requirement</h2>
            <form className="stack" onSubmit={submit}>
              <ErrorNote message={error} />
              <div className="field">
                <label>What do you need?</label>
                <input value={form.title} onChange={(event) => update('title', event.target.value)} placeholder="500 cotton sarees for Diwali stock" required minLength={3} maxLength={180} />
              </div>
              <div className="field">
                <label>Requirement details</label>
                <textarea value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="Colours, sizes, material, packaging, delivery expectations and any other details." required minLength={10} maxLength={5000} rows={4} />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>Category</label>
                  <select value={form.category_id} onChange={(event) => update('category_id', event.target.value)}>
                    <option value="">Any category</option>
                    {(categories.data ?? []).map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Quantity</label>
                  <div className="row">
                    <input type="number" min="1" value={form.quantity} onChange={(event) => update('quantity', event.target.value)} required />
                    <select value={form.unit} onChange={(event) => update('unit', event.target.value)}>
                      {UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label>Budget minimum (₹)</label>
                  <input type="number" min="0" value={form.budget_min} onChange={(event) => update('budget_min', event.target.value)} placeholder="150" />
                </div>
                <div className="field">
                  <label>Budget maximum (₹)</label>
                  <input type="number" min="0" value={form.budget_max} onChange={(event) => update('budget_max', event.target.value)} placeholder="250" />
                </div>
                <div className="field">
                  <label>Delivery city</label>
                  <input value={form.delivery_city} onChange={(event) => update('delivery_city', event.target.value)} placeholder="Hyderabad" />
                </div>
                <div className="field">
                  <label>Delivery pincode</label>
                  <input value={form.delivery_pincode} onChange={(event) => update('delivery_pincode', event.target.value)} placeholder="500001" maxLength={10} />
                </div>
                <div className="field">
                  <label>Needed by</label>
                  <input type="date" value={form.needed_by} onChange={(event) => update('needed_by', event.target.value)} />
                </div>
                <div className="field">
                  <label>Keep open for</label>
                  <select value={form.expires_days} onChange={(event) => update('expires_days', event.target.value)}>
                    <option value="7">7 days</option>
                    <option value="14">14 days</option>
                    <option value="30">30 days</option>
                    <option value="60">60 days</option>
                  </select>
                </div>
                <div className="field">
                  <label>Company name</label>
                  <input value={form.company_name} onChange={(event) => update('company_name', event.target.value)} placeholder="Optional" maxLength={160} />
                </div>
                <div className="field">
                  <label>GSTIN</label>
                  <input value={form.gstin} onChange={(event) => update('gstin', event.target.value)} placeholder="Optional" maxLength={15} />
                </div>
              </div>
              <div className="row">
                <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Posting…' : 'Post requirement'}</button>
                <span className="small muted">Sellers can quote. You can compare and accept one quotation.</span>
              </div>
            </form>
          </div>

          <div>
            <h2 style={{ fontSize: '1.2rem' }}>Posted requirements</h2>
            <ErrorNote message={requirements.error} />
            {requirements.loading ? <PageLoader /> : requirements.data && requirements.data.items.length > 0 ? (
              <div className="stack">
                {requirements.data.items.map((requirement) => (
                  <Link key={requirement.id} to={`/account/requirements/${requirement.id}`} className="card card-hover">
                    <div className="row-between">
                      <div>
                        <div className="row">
                          <strong>{requirement.title}</strong>
                          <StatusBadge status={requirement.status} />
                        </div>
                        <div className="small muted">
                          {requirement.number} · {requirement.quantity} {requirement.unit}
                          {requirement.delivery_city ? ` · ${requirement.delivery_city}` : ''}
                          {requirement.budget_max_paise ? ` · up to ${formatINR(requirement.budget_max_paise)}` : ''}
                          {' · '}{requirement.quote_count} {requirement.quote_count === 1 ? 'quote' : 'quotes'} · {timeAgo(requirement.created_at)}
                        </div>
                      </div>
                      <span className="link">View quotes →</span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState title="No requirements yet">
                Post your first requirement above and matching sellers can send quotations.
              </EmptyState>
            )}
          </div>
        </div>

        <aside className="stack sticky">
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>How it works</h3>
            <div className="stack small muted">
              <span>1. Describe what you need and your quantity.</span>
              <span>2. Matching sellers see it in their requirement inbox.</span>
              <span>3. Compare seller quotes by price, delivery time and terms.</span>
              <span>4. Accept one quote and continue directly with that seller.</span>
            </div>
          </div>
          <div className="disclaimer">MinuteWay does not collect payment for marketplace requirements. Confirm price, tax, delivery and payment terms directly with the seller.</div>
        </aside>
      </div>
    </div>
  )
}
