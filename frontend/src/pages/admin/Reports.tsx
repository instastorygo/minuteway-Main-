import { useState } from 'react'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate } from '../../lib/format'
import type { Page, Report } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function AdminReports() {
  const [status, setStatus] = useState('open')
  const { data, loading, error, reload } = useApi<Page<Report>>(`/admin/reports?status=${status}`, [status])
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState('')

  async function resolve(report: Report, action: 'resolve' | 'dismiss') {
    const note = prompt(action === 'resolve' ? 'Resolution note' : 'Dismissal note') ?? ''
    setBusy(report.id)
    try {
      await api.post(`/admin/reports/${report.id}/resolve`, { action, note })
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update report')
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <div className="page-head"><div><h1>Reports</h1><p>Buyer reports on products and sellers. Review evidence before acting.</p></div></div>
      <div className="pill-row mb-2">
        {['open', 'resolved', 'dismissed'].map((value) => (
          <button key={value} className={`pill ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)}>{value}</button>
        ))}
      </div>
      <ErrorNote message={error || actionError} />
      {loading ? <PageLoader /> : data && data.items.length > 0 ? (
        <div className="stack">
          {data.items.map((report) => (
            <div className="card" key={report.id}>
              <div className="row-between">
                <div>
                  <div className="row">
                    <strong>{report.reason}</strong>
                    <span className="badge">{report.target_type}</span>
                    <StatusBadge status={report.status} />
                  </div>
                  <div className="small muted">Reported {formatDate(report.created_at)} · target {report.target_id}</div>
                </div>
                {report.status === 'open' ? (
                  <div className="row">
                    <button className="btn btn-primary btn-sm" disabled={busy === report.id} onClick={() => void resolve(report, 'resolve')}>Resolve</button>
                    <button className="btn btn-ghost btn-sm" disabled={busy === report.id} onClick={() => void resolve(report, 'dismiss')}>Dismiss</button>
                  </div>
                ) : null}
              </div>
              {report.details ? <p className="small mt-2">{report.details}</p> : null}
              {report.resolution_note ? <div className="alert alert-info mt-1">{report.resolution_note}</div> : null}
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title={`No ${status} reports`} />
      )}
    </>
  )
}
