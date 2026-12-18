import { useState } from 'react'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate, formatINR, titleCase } from '../../lib/format'
import type { AppListing, Page, TrustRecord } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface TrustSummary {
  records: number
  by_status: Record<string, number>
  by_subject_type: Record<string, number>
  warranties: number
  verified_sellers: number
}

export default function AdminApps() {
  const [view, setView] = useState<'apps' | 'trust'>('apps')
  const [status, setStatus] = useState('pending')
  const [trustStatus, setTrustStatus] = useState('')
  const { data, loading, error, reload } = useApi<Page<AppListing>>(view === 'apps' ? `/admin/apps?status=${status}` : null, [status])
  const trust = useApi<Page<TrustRecord>>(view === 'trust' ? `/admin/trust${trustStatus ? `?status=${trustStatus}` : ''}` : null, [trustStatus])
  const summary = useApi<TrustSummary>('/admin/trust/summary')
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
      <div className="page-head"><div><h1>App marketplace</h1><p>Review apps and monitor the trust ledger they write to.</p></div></div>
      <div className="pill-row mb-2">
        <button className={`pill ${view === 'apps' ? 'active' : ''}`} onClick={() => setView('apps')}>App review</button>
        <button className={`pill ${view === 'trust' ? 'active' : ''}`} onClick={() => setView('trust')}>Trust ledger</button>
      </div>
      <ErrorNote message={error || actionError} />

      {view === 'apps' ? (
        <>
          <div className="pill-row mb-2">
            {['pending', 'approved', 'rejected', 'suspended'].map((value) => (
              <button key={value} className={`pill ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)}>{value}</button>
            ))}
          </div>
          {loading ? <PageLoader /> : data && data.items.length > 0 ? (
            <div className="stack">
              {data.items.map((app) => (
                <div className="card" key={app.id}>
                  <div className="row-between">
                    <div>
                      <div className="row"><strong>{app.name}</strong><StatusBadge status={app.status} />{app.is_builtin ? <span className="badge badge-teal">built-in</span> : null}</div>
                      <div className="small muted">{app.tagline || app.category} · {app.install_count} installs · v{app.version}</div>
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
                  <div className="row" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span className="badge">{app.category.replace(/-/g, ' ')}</span>
                    <span className="badge">{app.pricing_model === 'free' ? 'Free' : app.pricing_model === 'monthly' ? `${formatINR(app.price_paise)}/mo` : app.pricing_model}</span>
                    {app.extension_slots.map((slot) => <span className="badge" key={slot}>{slot.replace(/_/g, ' ')}</span>)}
                  </div>
                  <div className="tag-list">
                    {app.scopes.map((scope) => <span className="badge" key={scope}>{scope}</span>)}
                  </div>
                  {app.website_url ? <a className="link small" href={app.website_url} target="_blank" rel="noreferrer">Developer website →</a> : null}
                </div>
              ))}
            </div>
          ) : <EmptyState title={`No ${status} apps`} />}
        </>
      ) : (
        <>
          <div className="grid-4 mb-2">
            <div className="card"><span className="small muted">Trust records</span><h2>{summary.data?.records ?? 0}</h2></div>
            <div className="card"><span className="small muted">Verified sellers</span><h2>{summary.data?.verified_sellers ?? 0}</h2></div>
            <div className="card"><span className="small muted">Warranties</span><h2>{summary.data?.warranties ?? 0}</h2></div>
            <div className="card"><span className="small muted">Verified records</span><h2>{summary.data?.by_status?.verified ?? 0}</h2></div>
          </div>
          <div className="pill-row mb-2">
            {['', 'verified', 'pending', 'failed', 'revoked'].map((value) => (
              <button key={value || 'all'} className={`pill ${trustStatus === value ? 'active' : ''}`} onClick={() => setTrustStatus(value)}>{value || 'all'}</button>
            ))}
          </div>
          {trust.loading ? <PageLoader /> : trust.data && trust.data.items.length > 0 ? (
            <div className="table-wrap card">
              <table>
                <thead><tr><th>Record</th><th>Subject</th><th>Event</th><th>Status</th><th>Created</th></tr></thead>
                <tbody>
                  {trust.data.items.map((row) => (
                    <tr key={row.id}>
                      <td><a className="link" href={`/trust/${row.public_id}`} target="_blank" rel="noreferrer">{row.public_id}</a><div className="small muted">{row.title}</div></td>
                      <td>{titleCase(row.subject_type)}<div className="small muted">{row.subject_id.slice(0, 12)}</div></td>
                      <td>{titleCase(row.event_type)}</td>
                      <td><StatusBadge status={row.status} /></td>
                      <td className="small">{formatDate(row.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title="No trust records" />}
        </>
      )}
    </>
  )
}
