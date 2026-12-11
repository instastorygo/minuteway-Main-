import { useState } from 'react'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import type { AppListing, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function AdminApps() {
  const [status, setStatus] = useState('pending')
  const { data, loading, error, reload } = useApi<Page<AppListing>>(`/admin/apps?status=${status}`, [status])
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState('')

  async function review(app: AppListing, action: 'approve' | 'reject' | 'suspend') {
    const reason = action === 'approve' ? '' : prompt(action === 'reject' ? 'Rejection reason' : 'Suspension reason') ?? ''
    if (action !== 'approve' && !reason) return
    setBusy(app.id)
    setActionError('')
    try {
      await api.post(`/admin/apps/${app.id}/review`, { action, reason })
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not review app')
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <div className="page-head"><div><h1>App review</h1><p>Approve only apps with justified, minimal scopes.</p></div></div>
      <div className="pill-row mb-2">
        {['pending', 'approved', 'rejected', 'suspended'].map((value) => (
          <button key={value} className={`pill ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)}>{value}</button>
        ))}
      </div>
      <ErrorNote message={error || actionError} />
      {loading ? <PageLoader /> : data && data.items.length > 0 ? (
        <div className="stack">
          {data.items.map((app) => (
            <div className="card" key={app.id}>
              <div className="row-between">
                <div>
                  <div className="row"><strong>{app.name}</strong><StatusBadge status={app.status} /></div>
                  <div className="small muted">{app.tagline || app.category} · {app.install_count} installs</div>
                </div>
                <div className="row">
                  {app.status === 'pending' ? (
                    <>
                      <button className="btn btn-primary btn-sm" disabled={busy === app.id} onClick={() => void review(app, 'approve')}>Approve</button>
                      <button className="btn btn-ghost btn-sm" disabled={busy === app.id} onClick={() => void review(app, 'reject')}>Reject</button>
                    </>
                  ) : null}
                  {app.status === 'approved' ? (
                    <button className="btn btn-ghost btn-sm" disabled={busy === app.id} onClick={() => void review(app, 'suspend')}>Suspend</button>
                  ) : null}
                </div>
              </div>
              <p className="small mt-2">{app.description}</p>
              <div className="tag-list">
                {app.scopes.map((scope) => <span className="badge" key={scope}>{scope}</span>)}
              </div>
              {app.website_url ? <a className="link small" href={app.website_url} target="_blank" rel="noreferrer">Developer website →</a> : null}
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title={`No ${status} apps`} />
      )}
    </>
  )
}
