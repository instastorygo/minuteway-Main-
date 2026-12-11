import { useEffect, useState } from 'react'
import { ErrorNote, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import type { Seller } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { SELLER_TYPE_OPTIONS } from '../../lib/sellerTypes'

export default function SellerProfilePage() {
  const { data, loading, error, reload } = useApi<Seller>('/seller/profile')
  const { refresh } = useAuth()
  const [form, setForm] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [saveError, setSaveError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!data) return
    setForm({
      business_name: data.business_name,
      seller_type: data.seller_type,
      description: data.description ?? '',
      city: data.city,
      state: data.state ?? '',
      pincode: data.pincode ?? '',
      address: data.address ?? '',
      phone: data.phone ?? '',
      whatsapp_number: data.whatsapp_number ?? '',
      website_url: data.website_url ?? '',
      gstin: data.gstin ?? '',
      pan: data.pan ?? '',
      notification_email: data.notification_email ?? '',
      logo_path: data.logo_path ?? '',
      banner_path: data.banner_path ?? '',
    })
  }, [data])

  function update(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setSaveError('')
    setMessage('')
    try {
      await api.patch('/seller/profile', form)
      await Promise.all([reload(), refresh()])
      setMessage('Business profile updated.')
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save profile')
    } finally {
      setBusy(false)
    }
  }

  async function upload(kind: 'logos' | 'banners', field: 'logo_path' | 'banner_path', file: File) {
    const data = new FormData()
    data.append('file', file)
    try {
      const result = await api.upload<{ path: string }>(`/uploads?folder=${kind}`, data)
      update(field, result.path)
      await api.patch('/seller/profile', { [field]: result.path })
      await reload()
      setMessage(`${field === 'logo_path' ? 'Logo' : 'Banner'} updated.`)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not upload image')
    }
  }

  if (loading) return <PageLoader />
  if (error || !data) return <ErrorNote message={error ?? 'Profile not found'} />

  return (
    <>
      <div className="page-head"><div><h1>Business profile</h1><p>This is what buyers see on your public shop page.</p></div></div>
      <ErrorNote message={saveError} />
      {message ? <div className="alert alert-success mb-2">{message}</div> : null}
      <form className="split" onSubmit={submit}>
        <div className="card stack">
          <div className="form-grid">
            <div className="field full"><label>Business name</label><input required value={form.business_name ?? ''} onChange={(event) => update('business_name', event.target.value)} /></div>
            <div className="field"><label>Business type</label><select value={form.seller_type ?? ''} onChange={(event) => update('seller_type', event.target.value)}>{SELLER_TYPE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div className="field"><label>City</label><input value={form.city ?? ''} onChange={(event) => update('city', event.target.value)} /></div>
            <div className="field"><label>State</label><input value={form.state ?? ''} onChange={(event) => update('state', event.target.value)} /></div>
            <div className="field"><label>Pincode</label><input value={form.pincode ?? ''} onChange={(event) => update('pincode', event.target.value)} /></div>
            <div className="field full"><label>Address</label><input value={form.address ?? ''} onChange={(event) => update('address', event.target.value)} /></div>
            <div className="field"><label>Phone</label><input value={form.phone ?? ''} onChange={(event) => update('phone', event.target.value)} /></div>
            <div className="field"><label>WhatsApp number</label><input value={form.whatsapp_number ?? ''} onChange={(event) => update('whatsapp_number', event.target.value)} /></div>
            <div className="field"><label>Website</label><input value={form.website_url ?? ''} onChange={(event) => update('website_url', event.target.value)} /></div>
            <div className="field"><label>Notification email</label><input value={form.notification_email ?? ''} onChange={(event) => update('notification_email', event.target.value)} /></div>
            <div className="field"><label>GSTIN</label><input value={form.gstin ?? ''} onChange={(event) => update('gstin', event.target.value)} /></div>
            <div className="field"><label>PAN</label><input value={form.pan ?? ''} onChange={(event) => update('pan', event.target.value)} /></div>
            <div className="field full"><label>About the business</label><textarea value={form.description ?? ''} onChange={(event) => update('description', event.target.value)} /></div>
          </div>
          <button className="btn btn-primary" disabled={busy} type="submit">{busy ? 'Saving…' : 'Save profile'}</button>
        </div>
        <aside className="stack">
          <div className="card">
            <h3>Logo</h3>
            {data.logo_path ? <img src={data.logo_path} alt="Logo" style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 12 }} /> : <div className="small muted">No logo yet.</div>}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="mt-2" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload('logos', 'logo_path', file) }} />
          </div>
          <div className="card">
            <h3>Banner</h3>
            {data.banner_path ? <img src={data.banner_path} alt="Banner" style={{ width: '100%', height: 110, objectFit: 'cover', borderRadius: 10 }} /> : <div className="small muted">No banner yet.</div>}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="mt-2" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload('banners', 'banner_path', file) }} />
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Public page</h3>
            <a className="link" href={`/sellers/${data.slug}`} target="_blank" rel="noreferrer">/sellers/{data.slug}</a>
            <div className="small muted mt-1">Share this link with buyers.</div>
          </div>
        </aside>
      </form>
    </>
  )
}
