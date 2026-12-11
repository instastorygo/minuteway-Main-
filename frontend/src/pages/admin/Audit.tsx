import { useState } from 'react'
import { ErrorNote, PageLoader } from '../../components/ui'
import { formatDate } from '../../lib/format'
import type { Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface AuditRow {
  id: string
  action: string
  target_type: string
  target_id: string
  meta: Record<string, unknown>
  ip: string
  created_at: string
  actor_email: string
}

export default function AdminAudit() {
  const [action, setAction] = useState('')
  const { data, loading, error } = useApi<Page<AuditRow>>(`/admin/audit-logs${action ? `?action=${encodeURIComponent(action)}` : ''}`, [action])
  return (
    <>
      <div className="page-head"><div><h1>Audit log</h1><p>Immutable record of moderation and account actions.</p></div></div>
      <div className="row mb-2">
        <input
          value={action}
          onChange={(event) => setAction(event.target.value)}
          placeholder="Filter by action, e.g. admin."
          style={{ border: '1px solid var(--light-grey)', borderRadius: 10, padding: '0.65rem 0.85rem', flex: 1 }}
        />
      </div>
      <ErrorNote message={error} />
      {loading ? <PageLoader /> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th><th>Meta</th><th>IP</th></tr></thead>
            <tbody>
              {(data?.items ?? []).map((row) => (
                <tr key={row.id}>
                  <td className="small">{formatDate(row.created_at)}</td>
                  <td>{row.actor_email}</td>
                  <td><span className="badge badge-navy">{row.action}</span></td>
                  <td className="small">{row.target_type} {row.target_id ? `· ${row.target_id.slice(0, 8)}` : ''}</td>
                  <td className="small muted" style={{ maxWidth: 300 }}>{JSON.stringify(row.meta).slice(0, 160)}</td>
                  <td className="small muted">{row.ip || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
