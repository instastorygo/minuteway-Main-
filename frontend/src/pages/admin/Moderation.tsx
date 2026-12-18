import { useState } from 'react'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { formatINR } from '../../lib/format'
import type { Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface ModerationProduct {
  id: string
  name: string
  status: string
  price_paise: number
  seller_id: string
  business_name: string
  city: string
  created_at: string
  open_reports: number
  is_sponsored: boolean
}

export default function AdminModeration() {
  const [status, setStatus] = useState('under_review')
  const { data, loading, error, reload } = useApi<Page<ModerationProduct>>(`/admin/products?status=${status}`, [status])
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState('')

  async function sponsor(product: ModerationProduct) {
    setBusy(product.id)
    setActionError('')
    try {
      await api.post(`/admin/products/${product.id}/sponsor`, { is_sponsored: !product.is_sponsored })
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update sponsorship')
    } finally {
      setBusy('')
    }
  }

  async function moderate(product: ModerationProduct, action: 'approve' | 'reject') {
    const reason = action === 'reject' ? prompt('Rejection reason') ?? '' : 'Reviewed and approved'
    if (action === 'reject' && !reason) return
    setBusy(product.id)
    setActionError('')
    try {
      await api.post(`/admin/products/${product.id}/moderate`, { action, reason })
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not moderate listing')
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <div className="page-head"><div><h1>Listing moderation</h1><p>Three open reports move a listing under review automatically.</p></div></div>
      <div className="pill-row mb-2">
        {['under_review', 'active', 'archived'].map((value) => (
          <button key={value} className={`pill ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)}>{value.replace('_', ' ')}</button>
        ))}
      </div>
      <ErrorNote message={error || actionError} />
      {loading ? <PageLoader /> : data && data.items.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Listing</th><th>Seller</th><th>Price</th><th>Reports</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {data.items.map((product) => (
                <tr key={product.id}>
                  <td>{product.name}{product.is_sponsored ? <span className="badge badge-amber" style={{ marginLeft: 8 }}>Sponsored</span> : null}<div className="small muted">{product.city}</div></td>
                  <td>{product.business_name}</td>
                  <td>{formatINR(product.price_paise)}</td>
                  <td>{product.open_reports > 0 ? <span className="badge badge-red">{product.open_reports}</span> : '0'}</td>
                  <td><StatusBadge status={product.status} /></td>
                  <td>
                    <div className="row">
                      <button className="btn btn-primary btn-sm" disabled={busy === product.id} onClick={() => void moderate(product, 'approve')}>Approve</button>
                      <button className="btn btn-ghost btn-sm" disabled={busy === product.id} onClick={() => void moderate(product, 'reject')}>Remove</button>
                      <button className="btn btn-ghost btn-sm" disabled={busy === product.id} onClick={() => void sponsor(product)}>{product.is_sponsored ? 'Unsponsor' : 'Sponsor'}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title={`No ${status.replace('_', ' ')} listings`} />
      )}
    </>
  )
}
