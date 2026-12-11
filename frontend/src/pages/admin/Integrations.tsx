import { useState } from 'react'
import { EmptyState, ErrorNote, PageLoader } from '../../components/ui'
import { formatDate } from '../../lib/format'
import type { Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface AdminIntegration {
  id: string
  provider: string
  name: string
  base_url: string
  status: string
  sync_status: string
  last_synced_at: string | null
  last_error: string
  seller_id: string
  business_name: string
  mapped_products: number
  leads: number
  created_at: string
}

export default function AdminIntegrations() {
  const [provider, setProvider] = useState('')
  const { data, loading, error } = useApi<Page<AdminIntegration>>(`/admin/integrations?page_size=50${provider ? `&provider=${provider}` : ''}`, [provider])
  return (
    <>
      <div className="page-head"><div><h1>Integration monitoring</h1><p>Website syncs, lead ingestion and connection health.</p></div></div>
      <div className="pill-row mb-2">
        {[['', 'All'], ['website', 'Website'], ['woocommerce', 'WooCommerce'], ['custom', 'Custom']].map(([value, label]) => (
          <button key={value} className={`pill ${provider === value ? 'active' : ''}`} onClick={() => setProvider(value)}>{label}</button>
        ))}
      </div>
      <ErrorNote message={error} />
      {loading ? <PageLoader /> : data && data.items.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Business</th><th>Connection</th><th>Sync</th><th>Mapped products</th><th>Leads</th><th>Last sync</th></tr></thead>
            <tbody>
              {data.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.business_name}</td>
                  <td>{item.name || item.provider}<div className="small muted">{item.base_url || 'No URL'} · {item.status}</div></td>
                  <td><span className={`badge ${item.sync_status === 'success' ? 'badge-green' : 'badge-amber'}`}>{item.sync_status}</span>{item.last_error ? <div className="small muted">{item.last_error}</div> : null}</td>
                  <td>{item.mapped_products}</td>
                  <td>{item.leads}</td>
                  <td className="small muted">{formatDate(item.last_synced_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState title="No integration connections yet" />}
    </>
  )
}
