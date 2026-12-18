import { useState } from 'react'
import { ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate } from '../../lib/format'
import type { VerificationRequest } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface VerificationState { seller_status: string; request: VerificationRequest | null }

export default function SellerVerification() {
  const { data, loading, error, reload } = useApi<VerificationState>('/seller/verification')
  const [form, setForm] = useState({ business_type: '', gstin: '', pan: '', address_proof_path: '', id_proof_path: '', notes: '' })
  const [message, setMessage] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [busy, setBusy] = useState(false)

  function update(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function upload(field: 'address_proof_path' | 'id_proof_path', file: File) {
    const data = new FormData()
    data.append('file', file)
    try {
      const result = await api.upload<{ path: string }>('/uploads?folder=proofs', data)
      update(field, result.path)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not upload document')
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setSubmitError('')
    setMessage('')
    try {
      await api.post('/seller/verification', form)
      await reload()
      setMessage('Verification request submitted. Our team will review it.')
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not submit verification')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <PageLoader />
  const request = data?.request

  return (
    <>
      <div className="page-head">
        <div><h1>Business verification</h1><p>Verification is reviewed manually. It is not a payment guarantee.</p></div>
        <StatusBadge status={data?.seller_status ?? 'unverified'} />
      </div>
      <ErrorNote message={error || submitError} />
      {message ? <div className="alert alert-success mb-2">{message}</div> : null}
      {request ? (
        <div className="card mb-2">
          <div className="row-between"><h3 style={{ margin: 0 }}>Latest request</h3><StatusBadge status={request.status} /></div>
          <div className="row small muted mt-1">
            <span>Submitted {formatDate(request.submitted_at)}</span>
            {request.reviewed_at ? <span>Reviewed {formatDate(request.reviewed_at)}</span> : null}
            {request.gstin ? <span>GSTIN {request.gstin}</span> : null}
          </div>
          {request.rejection_reason ? <div className="alert alert-error mt-2">{request.rejection_reason}</div> : null}
        </div>
      ) : null}
      {data?.seller_status === 'pending' ? (
        <div className="alert alert-amber">Your request is pending review. You can keep adding products.</div>
      ) : (
        <form className="card stack" onSubmit={submit}>
          <div className="form-grid">
            <div className="field"><label>Business type</label><select value={form.business_type} onChange={(event) => update('business_type', event.target.value)}><option value="">Select</option><option>Proprietorship</option><option>Partnership</option><option>Private Limited</option><option>LLP</option><option>Other</option></select></div>
            <div className="field"><label>GSTIN</label><input value={form.gstin} onChange={(event) => update('gstin', event.target.value)} /></div>
            <div className="field"><label>PAN</label><input value={form.pan} onChange={(event) => update('pan', event.target.value)} /></div>
            <div className="field"><label>Address proof</label><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload('address_proof_path', file) }} />{form.address_proof_path ? <span className="hint">Uploaded: {form.address_proof_path}</span> : null}</div>
            <div className="field"><label>ID proof</label><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload('id_proof_path', file) }} />{form.id_proof_path ? <span className="hint">Uploaded: {form.id_proof_path}</span> : null}</div>
            <div className="field full"><label>Notes</label><textarea value={form.notes} onChange={(event) => update('notes', event.target.value)} placeholder="Anything the reviewer should know." /></div>
          </div>
          <div className="disclaimer">Provide at least one of GSTIN, PAN or an ID proof. Verification confirms business identity only; it does not guarantee any transaction.</div>
          <button className="btn btn-primary" disabled={busy} type="submit">{busy ? 'Submitting…' : 'Submit for review'}</button>
        </form>
      )}
    </>
  )
}
