import { useState } from 'react'
import { ErrorNote, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import type { AppListing } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface AppsResponse {
  apps: AppListing[]
  installations: { app_id: string; status: string; scopes: string[]; installed_at: string }[]
}

export default function SellerApps() {
  const { data, loading, error, reload } = useApi<AppsResponse>('/seller/apps')
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState('')

  async function install(app: AppListing) {
    setBusy(app.slug)
    setActionError('')
    try {
      await api.post(`/seller/apps/${app.slug}/install`, { scopes: app.scopes })
      await reload()
      setMessage(`${app.name} installed with the approved scopes.`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not install app')
    } finally {
      setBusy('')
    }
  }

  async function uninstall(app: AppListing) {
    setBusy(app.slug)
    try {
      await api.del(`/seller/apps/${app.slug}/install`)
      await reload()
      setMessage(`${app.name} uninstalled.`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not uninstall app')
    } finally {
      setBusy('')
    }
  }

  if (loading) return <PageLoader />
  const installed = new Set((data?.installations ?? []).map((item) => item.app_id))

  return (
    <>
      <div className="page-head"><div><h1>Apps</h1><p>Install approved apps with explicit, scoped permissions.</p></div></div>
      <ErrorNote message={error || actionError} />
      {message ? <div className="alert alert-success mb-2">{message}</div> : null}
      {data && data.apps.length > 0 ? (
        <div className="grid-3">
          {data.apps.map((app) => (
            <div className="card" key={app.id}>
              <div className="row-between"><span className="badge badge-teal">{app.category || 'App'}</span><span className="small muted">{app.install_count} installs</span></div>
              <h3 style={{ marginTop: '0.6rem' }}>{app.name}</h3>
              <p className="small muted">{app.tagline || app.description}</p>
              <div className="tag-list">{app.scopes.map((scope) => <span className="badge" key={scope}>{scope}</span>)}</div>
              <div className="row mt-2">
                {installed.has(app.id) ? (
                  <button className="btn btn-ghost btn-sm" disabled={busy === app.slug} onClick={() => void uninstall(app)}>Uninstall</button>
                ) : (
                  <button className="btn btn-primary btn-sm" disabled={busy === app.slug} onClick={() => void install(app)}>Install</button>
                )}
                {app.website_url ? <a className="btn btn-ghost btn-sm" href={app.website_url} target="_blank" rel="noreferrer">Website</a> : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty"><strong>No approved apps yet</strong>Approved apps from the marketplace will appear here.</div>
      )}
    </>
  )
}
