import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ErrorNote, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { SELLER_TYPE_OPTIONS } from '../../lib/sellerTypes'

export default function SellerOnboarding() {
  const { seller, loading, refresh } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({
    business_name: '',
    seller_type: 'retail_shop',
    description: '',
    city: '',
    state: '',
    pincode: '',
    address: '',
    phone: '',
    whatsapp_number: '',
    website_url: '',
    gstin: '',
    pan: '',
  })

  if (loading) return <PageLoader />
  if (seller) return <Navigate to="/seller" replace />

  function update(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api.post('/seller/profile', form)
      await refresh()
      navigate('/seller')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the shop')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container section" style={{ maxWidth: 860 }}>
      <div className="eyebrow">Seller onboarding</div>
      <h1>Open your MinuteWay shop</h1>
      <p>Create a public business profile. You can add products and verification documents next.</p>
      <form className="card card-lg stack" onSubmit={submit}>
        <div className="form-grid">
          <div className="field full">
            <label>Business name</label>
            <input required value={form.business_name} onChange={(event) => update('business_name', event.target.value)} />
          </div>
          <div className="field">
            <label>Business type</label>
            <select value={form.seller_type} onChange={(event) => update('seller_type', event.target.value)}>
              {SELLER_TYPE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="field">
            <label>City</label>
            <input required value={form.city} onChange={(event) => update('city', event.target.value)} />
          </div>
          <div className="field">
            <label>State</label>
            <input value={form.state} onChange={(event) => update('state', event.target.value)} />
          </div>
          <div className="field">
            <label>Pincode</label>
            <input value={form.pincode} onChange={(event) => update('pincode', event.target.value)} />
          </div>
          <div className="field full">
            <label>Address</label>
            <input value={form.address} onChange={(event) => update('address', event.target.value)} />
          </div>
          <div className="field">
            <label>Phone</label>
            <input value={form.phone} onChange={(event) => update('phone', event.target.value)} />
          </div>
          <div className="field">
            <label>WhatsApp number</label>
            <input value={form.whatsapp_number} onChange={(event) => update('whatsapp_number', event.target.value)} />
            <span className="hint">Used only for the buyer's WhatsApp handoff.</span>
          </div>
          <div className="field">
            <label>Website (optional)</label>
            <input value={form.website_url} onChange={(event) => update('website_url', event.target.value)} placeholder="https://" />
          </div>
          <div className="field">
            <label>GSTIN (optional)</label>
            <input value={form.gstin} onChange={(event) => update('gstin', event.target.value)} />
          </div>
          <div className="field">
            <label>PAN (optional)</label>
            <input value={form.pan} onChange={(event) => update('pan', event.target.value)} />
          </div>
          <div className="field full">
            <label>About the business</label>
            <textarea value={form.description} onChange={(event) => update('description', event.target.value)} />
          </div>
        </div>
        <ErrorNote message={error} />
        <button className="btn btn-primary" disabled={busy} type="submit">
          {busy ? 'Creating shop…' : 'Create shop'}
        </button>
      </form>
    </div>
  )
}
