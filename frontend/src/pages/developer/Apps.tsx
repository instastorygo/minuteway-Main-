import { useState } from 'react'
import { ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import type { AppListing } from '../../lib/types'
import { useApi } from '../../lib/useApi'

const SCOPES = ['catalogue:read', 'enquiries:read', 'enquiries:write', 'profile:read', 'webhooks:manage']

export default function DeveloperApps() {
  const { user, refresh } = useAuth()
  const { data, loading, error, reload } = useApi<AppListing[]>('/developer/apps')
  const [form, setForm] = useState({ name: '', tagline: '', description: '', category: '', website_url: '', scopes: [] as string[] })
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [clientSecret, setClientSecret] = useState('')

  function resetForm() {
    setForm({ name: '', tagline: '', description: '', category: '', website_url: '', scopes: [] })
    setEditing(null)
  }

  function startEdit(app: AppListing) {
    setEditing(app.id)
    setForm({
      name: app.name,
      tagline: app.tagline,
      description: app.description,
      category: app.category,
      website_url: app.website_url,
      scopes: app.scopes,
    })
  }

  async function enable() {
    try {
      await api.post('/developer/enable')
      await refresh()
      setMessage('Developer access enabled.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not enable developer access')
    }
  }

  async function create(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setActionError('')
    const wasEditing = editing !== null
    try {
      if (editing) await api.patch(`/developer/apps/${editing}`, form)
      else await api.post('/developer/apps', form)
      resetForm()
      await reload()
      setMessage(wasEditing ? 'App updated.' : 'Draft app created. Submit it for review when ready.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save app')
    } finally {
      setBusy(false)
    }
  }

  async function submitApp(app: AppListing) {
    try {
      await api.post(`/developer/apps/${app.id}/submit`)
      await reload()
      setMessage('App submitted for review.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not submit app')
    }
  }

  async function createOAuth(app: AppListing) {
    const redirect = prompt('Redirect URI (https://…)')
    if (!redirect) return
    try {
      const result = await api.post<{ client_id: string; client_secret: string }>(`/developer/apps/${app.id}/oauth-clients`, {
        redirect_uris: [redirect],
        scopes: app.scopes,
      })
      setClientSecret(`client_id: ${result.client_id}\nclient_secret: ${result.client_secret}`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not create OAuth client')
    }
  }

  if (loading) return <PageLoader />
  const isDeveloper = user?.role === 'developer' || user?.role === 'admin'

  return (
    <>
      <div className="page-head">
        <div><h1>My apps</h1><p>Publish apps for the MinuteWay marketplace with explicit scopes.</p></div>
        {!isDeveloper ? <button className="btn btn-primary" onClick={() => void enable()}>Enable developer access</button> : null}
      </div>
      <ErrorNote message={error || actionError} />
      {message ? <div className="alert alert-success mb-2">{message}</div> : null}
      {clientSecret ? (
        <div className="alert alert-info mb-2"><pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{clientSecret}</pre>Save the secret now. It is shown once.</div>
      ) : null}

      {isDeveloper ? (
        <div className="split">
          <div className="stack">
            {(data ?? []).map((app) => (
              <div className="card" key={app.id}>
                <div className="row-between">
                  <div>
                    <div className="row"><strong>{app.name}</strong><StatusBadge status={app.status} /></div>
                    <div className="small muted">{app.tagline || app.category} · {app.install_count} installs</div>
                  </div>
                  <div className="row">
                    {['draft', 'rejected'].includes(app.status) ? (
                      <>
                        <button className="btn btn-ghost btn-sm" onClick={() => startEdit(app)}>Edit</button>
                        <button className="btn btn-primary btn-sm" onClick={() => void submitApp(app)}>Submit for review</button>
                      </>
                    ) : null}
                    {app.status === 'approved' ? (
                      <button className="btn btn-ghost btn-sm" onClick={() => void createOAuth(app)}>Create OAuth client</button>
                    ) : null}
                  </div>
                </div>
                <div className="tag-list mt-2">
                  {app.scopes.map((scope) => <span className="badge" key={scope}>{scope}</span>)}
                </div>
              </div>
            ))}
            {(data ?? []).length === 0 ? <div className="empty"><strong>No apps yet</strong>Create a draft app to begin.</div> : null}
          </div>
          <form className="card stack" onSubmit={create}>
            <h3>{editing ? 'Edit app' : 'New app'}</h3>
            <div className="field"><label>Name</label><input required value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /></div>
            <div className="field"><label>Tagline</label><input value={form.tagline} onChange={(event) => setForm((current) => ({ ...current, tagline: event.target.value }))} /></div>
            <div className="field"><label>Category</label><input value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} /></div>
            <div className="field"><label>Website</label><input placeholder="https://" value={form.website_url} onChange={(event) => setForm((current) => ({ ...current, website_url: event.target.value }))} /></div>
            <div className="field"><label>Description</label><textarea value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></div>
            <div className="field">
              <label>Scopes</label>
              <div className="stack" style={{ gap: '0.3rem' }}>
                {SCOPES.map((scope) => (
                  <label className="checkbox" key={scope}>
                    <input
                      type="checkbox"
                      checked={form.scopes.includes(scope)}
                      onChange={(event) => setForm((current) => ({
                        ...current,
                        scopes: event.target.checked ? [...current.scopes, scope] : current.scopes.filter((item) => item !== scope),
                      }))}
                    />
                    {scope}
                  </label>
                ))}
              </div>
            </div>
            <div className="row">
              <button className="btn btn-primary" disabled={busy} type="submit">
                {busy ? 'Saving…' : editing ? 'Save changes' : 'Create draft'}
              </button>
              {editing ? <button className="btn btn-ghost" type="button" onClick={resetForm}>Cancel</button> : null}
            </div>
          </form>
        </div>
      ) : (
        <div className="empty"><strong>Developer access required</strong>Enable developer access to create apps.</div>
      )}
    </>
  )
}
