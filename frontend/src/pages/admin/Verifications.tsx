import { useState } from 'react'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate } from '../../lib/format'
import type { Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface AdminVerification {
  id: string
  seller_id: string
  status: string
  business_type: string
  gstin: string
  pan: string
  address_proof_path: string
  id_proof_path: string
  notes: string
  submitted_at: string
  business_name: string
  seller_slug: string
}

export default function AdminVerifications() {
  const [status, setStatus] = useState('pending')
  const { data, loading, error, reload } = useApi<Page<AdminVerification>>(`/admin/verifications?status=${status}`, [status])
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState('')

  async function decide(request: AdminVerification, action: 'approve' | 'reject') {
    const reason = action === 'reject' ? prompt('Rejection reason') ?? '' : ''
    if (action === 'reject' && !reason) return
    setBusy(request.id)
    setActionError('')
    try {
      await api.post(`/admin/verifications/${request.id}/decision`, { action, reason })
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update verification')
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <div className="page-head"><div><h1>Verification queue</h1><p>Review business identity documents. This is not a transaction guarantee.</p></div></div>
      <div className="pill-row mb-2">
        {['pending', 'approved', 'rejected'].map((value) => (
          <button key={value} className={`pill ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)}>{value}</button>
        ))}
      </div>
      <ErrorNote message={error || actionError} />
      {loading ? <PageLoader /> : data && data.items.length > 0 ? (
        <div className="stack">
          {data.items.map((request) => (
            <div className="card" key={request.id}>
              <div className="row-between">
                <div>
                  <div className="row"><strong>{request.business_name}</strong><StatusBadge status={request.status} /></div>
                  <div className="small muted">{request.business_type || 'Business type not set'} · submitted {formatDate(request.submitted_at)}</div>
                </div>
                <div className="row">
                  {request.status === 'pending' ? (
                    <>
                      <button className="btn btn-primary btn-sm" disabled={busy === request.id} onClick={() => void decide(request, 'approve')}>Approve</button>
                      <button className="btn btn-ghost btn-sm" disabled={busy === request.id} onClick={() => void decide(request, 'reject')}>Reject</button>
                    </>
                  ) : null}
                </div>
              </div>
              <div className="grid-3 mt-2">
                <div><div className="small muted">GSTIN</div><div>{request.gstin || '—'}</div></div>
                <div><div className="small muted">PAN</div><div>{request.pan || '—'}</div></div>
                <div><div className="small muted">Documents</div><div className="small">{request.id_proof_path ? 'ID proof uploaded' : 'No ID proof'}{request.address_proof_path ? ' · Address proof uploaded' : ''}</div></div>
              </div>
              {request.notes ? <div className="alert alert-info mt-2">{request.notes}</div> : null}
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title={`No ${status} verification requests`} />
      )}
    </>
  )
}
