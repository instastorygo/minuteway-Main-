import { Link } from 'react-router-dom'
import { EmptyState, ErrorNote, PageLoader } from '../../components/ui'
import { titleCase } from '../../lib/format'
import type { AppListing } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function Apps() {
  const { data, loading, error } = useApi<AppListing[]>('/apps')

  return (
    <div className="container section">
      <div className="eyebrow">Extension ecosystem</div>
      <h1 style={{ fontSize: '2.2rem' }}>MinuteWay App Marketplace</h1>
      <p style={{ maxWidth: 720 }}>
        Approved apps can request scoped access to a seller's catalogue, enquiries and profile.
        Every install is explicit, revocable and reviewed by MinuteWay.
      </p>
      <ErrorNote message={error} />
      {loading ? (
        <PageLoader />
      ) : data && data.length > 0 ? (
        <div className="grid-3">
          {data.map((app) => (
            <div className="card" key={app.id}>
              <div className="row-between">
                <div className="badge badge-teal">{titleCase(app.category || 'App')}</div>
                <span className="small muted">{app.install_count} installs</span>
              </div>
              <h3 style={{ marginTop: '0.7rem' }}>{app.name}</h3>
              <p className="small muted">{app.tagline || app.description}</p>
              <div className="tag-list">
                {app.scopes.map((scope) => <span className="badge" key={scope}>{scope}</span>)}
              </div>
              <div className="row mt-2">
                <Link className="btn btn-ghost btn-sm" to="/seller/apps">Manage in seller dashboard</Link>
                {app.website_url ? (
                  <a className="btn btn-sm" href={app.website_url} target="_blank" rel="noreferrer">Website</a>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="No apps published yet">
          Approved apps will appear here. Developers can submit an app from the developer workspace.
        </EmptyState>
      )}
    </div>
  )
}
