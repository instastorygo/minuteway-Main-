import { useState } from 'react'
import { ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { formatINR, titleCase } from '../../lib/format'
import type { AppListing } from '../../lib/types'
import { useApi } from '../../lib/useApi'

const SCOPES = [
  'catalogue:read', 'catalogue:write', 'orders:read', 'orders:write',
  'enquiries:read', 'enquiries:write', 'profile:read', 'customers:read',
  'customers:write', 'reviews:read', 'reviews:write', 'trust:read',
  'trust:write', 'webhooks:manage',
]
const CATEGORIES = [
  'customer-acquisition', 'marketing-communication', 'catalogue-variants',
  'cart-checkout', 'payments', 'shipping-logistics', 'customer-crm',
  'loyalty-referrals', 'b2b-enquiries-quotations', 'product-authenticity',
  'order-verification', 'warranty-after-sales', 'analytics-reporting',
]
const SELLER_TYPES = [
  'retail_shop', 'wholesale_supplier', 'manufacturer', 'distributor',
  'artisan', 'service_provider', 'brand', 'online_seller',
]
const SLOTS = ['storefront_header', 'product_page', 'checkout', 'account', 'order', 'admin']

interface AppForm {
  name: string
  tagline: string
  description: string
  category: string
  website_url: string
  scopes: string[]
  app_type: string
  pricing_model: string
  price_paise: number
  trial_days: number
  version: string
  extension_slots: string[]
  seller_types: string[]
  sales_modes: string[]
  requires_website: boolean
  requires_orders: boolean
  benefits: string
  docs_url: string
  support_email: string
}

const EMPTY: AppForm = {
  name: '', tagline: '', description: '', category: 'customer-acquisition',
  website_url: '', scopes: [], app_type: 'storefront', pricing_model: 'free',
  price_paise: 0, trial_days: 0, version: '1.0.0', extension_slots: [],
  seller_types: [], sales_modes: [], requires_website: true, requires_orders: false,
  benefits: '', docs_url: '', support_email: '',
}

export default function DeveloperApps() {
  const { user, refresh } = useAuth()
  const { data, loading, error, reload } = useApi<AppListing[]>('/developer/apps')
  const [form, setForm] = useState<AppForm>(EMPTY)
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [clientSecret, setClientSecret] = useState('')

  function resetForm() {
    setForm(EMPTY)
    setEditing(null)
  }

  function startEdit(app: AppListing) {
    setEditing(app.id)
    setForm({
      name: app.name,
      tagline: app.tagline,
      description: app.description,
      category: app.category || 'customer-acquisition',
      website_url: app.website_url,
      scopes: app.scopes,
      app_type: app.app_type || 'storefront',
      pricing_model: app.pricing_model || 'free',
      price_paise: app.price_paise ?? 0,
      trial_days: app.trial_days ?? 0,
      version: app.version || '1.0.0',
      extension_slots: app.extension_slots ?? [],
      seller_types: app.compatibility?.seller_types ?? [],
      sales_modes: app.compatibility?.sales_modes ?? [],
      requires_website: app.compatibility?.requires_website ?? true,
      requires_orders: app.compatibility?.requires_orders ?? false,
      benefits: (app.benefits ?? []).join('\n'),
      docs_url: app.docs_url,
      support_email: app.support_email,
    })
  }

  function toggle(field: 'scopes' | 'extension_slots' | 'seller_types' | 'sales_modes', value: string) {
    setForm((current) => ({
      ...current,
      [field]: current[field].includes(value)
        ? current[field].filter((item) => item !== value)
        : [...current[field], value],
    }))
  }

  async function enable() {
    try {
      await api.post('/developer/enable')
      await refresh()
      setMessage('Developer access enabled.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not enable developer access')
    }
  }

  async function create(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setActionError('')
    const wasEditing = editing !== null
    const payload = {
      ...form,
      benefits: form.benefits.split('\n').map((line) => line.trim()).filter(Boolean),
      compatibility: {
        seller_types: form.seller_types,
        sales_modes: form.sales_modes,
        requires_website: form.requires_website,
        requires_orders: form.requires_orders,
      },
    }
    try {
      if (editing) await api.patch(`/developer/apps/${editing}`, payload)
      else await api.post('/developer/apps', payload)
      resetForm()
      await reload()
      setMessage(wasEditing ? 'App updated.' : 'Draft app created. Submit it for review when ready.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save app')
    } finally {
      setBusy(false)
    }
  }

  async function submitApp(app: AppListing) {
    try {
      await api.post(`/developer/apps/${app.id}/submit`)
      await reload()
      setMessage('App submitted for review.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not submit app')
    }
  }

  async function createOAuth(app: AppListing) {
    const redirect = prompt('Redirect URI (https://…)')
    if (!redirect) return
    try {
      const result = await api.post<{ client_id: string; client_secret: string }>(`/developer/apps/${app.id}/oauth-clients`, {
        redirect_uris: [redirect],
        scopes: app.scopes,
      })
      setClientSecret(`client_id: ${result.client_id}\nclient_secret: ${result.client_secret}`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not create OAuth client')
    }
  }

  if (loading) return <PageLoader />
  const isDeveloper = user?.role === 'developer' || user?.role === 'admin'

  return (
    <>
      <div className="page-head">
        <div><h1>My apps</h1><p>Publish apps with explicit scopes, slots and a clear compatibility contract.</p></div>
        {!isDeveloper ? <button className="btn btn-primary" onClick={() => void enable()}>Enable developer access</button> : null}
      </div>
      <ErrorNote message={error || actionError} />
      {message ? <div className="alert alert-success mb-2">{message}</div> : null}
      {clientSecret ? (
        <div className="alert alert-info mb-2"><pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{clientSecret}</pre>Save the secret now. It is shown once.</div>
      ) : null}

      {isDeveloper ? (
        <div className="split">
          <div className="stack">
            {(data ?? []).map((app) => (
              <div className="card" key={app.id}>
                <div className="row-between">
                  <div>
                    <div className="row"><strong>{app.name}</strong><StatusBadge status={app.status} />{app.is_builtin ? <span className="badge badge-teal">built-in</span> : null}</div>
                    <div className="small muted">{app.tagline || app.category} · {app.install_count} installs · v{app.version}</div>
                  </div>
                  <div className="row">
                    {['draft', 'rejected'].includes(app.status) ? (
                      <>
                        <button className="btn btn-ghost btn-sm" onClick={() => startEdit(app)}>Edit</button>
                        <button className="btn btn-primary btn-sm" onClick={() => void submitApp(app)}>Submit for review</button>
                      </>
                    ) : null}
                    {app.status === 'approved' ? (
                      <button className="btn btn-ghost btn-sm" onClick={() => void createOAuth(app)}>Create OAuth client</button>
                    ) : null}
                  </div>
                </div>
                <div className="row mt-2" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
                  <span className="badge">{app.pricing_model === 'free' ? 'Free' : app.pricing_model === 'monthly' ? `${formatINR(app.price_paise)}/mo` : titleCase(app.pricing_model)}</span>
                  {app.extension_slots.map((slot) => <span className="badge" key={slot}>{slot.replace(/_/g, ' ')}</span>)}
                </div>
                <div className="tag-list mt-2">
                  {app.scopes.map((scope) => <span className="badge" key={scope}>{scope}</span>)}
                </div>
              </div>
            ))}
            {(data ?? []).length === 0 ? <div className="empty"><strong>No apps yet</strong>Create a draft app to begin.</div> : null}
          </div>
          <form className="card stack" onSubmit={create}>
            <h3>{editing ? 'Edit app' : 'New app'}</h3>
            <div className="field"><label>Name</label><input required value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /></div>
            <div className="field"><label>Tagline</label><input value={form.tagline} onChange={(event) => setForm((current) => ({ ...current, tagline: event.target.value }))} /></div>
            <div className="field"><label>Category</label>
              <select value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}>
                {CATEGORIES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </select>
            </div>
            <div className="field"><label>App type</label>
              <select value={form.app_type} onChange={(event) => setForm((current) => ({ ...current, app_type: event.target.value }))}>
                {['storefront', 'checkout', 'dashboard', 'integration'].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </select>
            </div>
            <div className="field"><label>Website</label><input placeholder="https://" value={form.website_url} onChange={(event) => setForm((current) => ({ ...current, website_url: event.target.value }))} /></div>
            <div className="field"><label>Description</label><textarea value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></div>
            <div className="grid-2">
              <div className="field"><label>Pricing</label>
                <select value={form.pricing_model} onChange={(event) => setForm((current) => ({ ...current, pricing_model: event.target.value }))}>
                  {['free', 'one_time', 'monthly', 'usage', 'commission'].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
                </select>
              </div>
              <div className="field"><label>Price (paise)</label><input type="number" min={0} value={form.price_paise} onChange={(event) => setForm((current) => ({ ...current, price_paise: Number(event.target.value) }))} /></div>
            </div>
            <div className="grid-2">
              <div className="field"><label>Version</label><input value={form.version} onChange={(event) => setForm((current) => ({ ...current, version: event.target.value }))} /></div>
              <div className="field"><label>Trial days</label><input type="number" min={0} value={form.trial_days} onChange={(event) => setForm((current) => ({ ...current, trial_days: Number(event.target.value) }))} /></div>
            </div>
            <div className="field">
              <label>Storefront slots</label>
              <div className="row" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
                {SLOTS.map((slot) => (
                  <button type="button" key={slot} className={`app-chip ${form.extension_slots.includes(slot) ? 'active' : ''}`} onClick={() => toggle('extension_slots', slot)}>{slot.replace(/_/g, ' ')}</button>
                ))}
              </div>
            </div>
            <div className="field">
              <label>Compatible seller types</label>
              <div className="row" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
                {SELLER_TYPES.map((value) => (
                  <button type="button" key={value} className={`app-chip ${form.seller_types.includes(value) ? 'active' : ''}`} onClick={() => toggle('seller_types', value)}>{titleCase(value)}</button>
                ))}
              </div>
              <span className="small muted">Leave empty to support every seller type.</span>
            </div>
            <div className="field">
              <label>Selling model</label>
              <div className="row" style={{ gap: '0.35rem' }}>
                {['retail', 'wholesale'].map((value) => (
                  <button type="button" key={value} className={`app-chip ${form.sales_modes.includes(value) ? 'active' : ''}`} onClick={() => toggle('sales_modes', value)}>{titleCase(value)}</button>
                ))}
              </div>
            </div>
            <div className="row">
              <label className="checkbox"><input type="checkbox" checked={form.requires_website} onChange={(event) => setForm((current) => ({ ...current, requires_website: event.target.checked }))} /> Requires website</label>
              <label className="checkbox"><input type="checkbox" checked={form.requires_orders} onChange={(event) => setForm((current) => ({ ...current, requires_orders: event.target.checked }))} /> Requires orders</label>
            </div>
            <div className="field"><label>Benefits (one per line)</label><textarea rows={3} value={form.benefits} onChange={(event) => setForm((current) => ({ ...current, benefits: event.target.value }))} /></div>
            <div className="field"><label>Docs URL</label><input value={form.docs_url} onChange={(event) => setForm((current) => ({ ...current, docs_url: event.target.value }))} /></div>
            <div className="field"><label>Support email</label><input type="email" value={form.support_email} onChange={(event) => setForm((current) => ({ ...current, support_email: event.target.value }))} /></div>
            <div className="field">
              <label>Scopes</label>
              <div className="stack" style={{ gap: '0.3rem' }}>
                {SCOPES.map((scope) => (
                  <label className="checkbox" key={scope}>
                    <input type="checkbox" checked={form.scopes.includes(scope)} onChange={() => toggle('scopes', scope)} />
                    {scope}
                  </label>
                ))}
              </div>
            </div>
            <div className="row">
              <button className="btn btn-primary" disabled={busy} type="submit">{busy ? 'Saving…' : editing ? 'Save changes' : 'Create draft'}</button>
              {editing ? <button className="btn btn-ghost" type="button" onClick={resetForm}>Cancel</button> : null}
            </div>
          </form>
        </div>
      ) : (
        <div className="empty"><strong>Developer access required</strong>Enable developer access to create apps.</div>
      )}
    </>
  )
}
