import { useEffect, useState } from 'react'
import { ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { categoryIcon } from '../../lib/format'
import type { Category } from '../../lib/types'
import { useApi } from '../../lib/useApi'

const EMPTY = { name: '', description: '', icon: '', sort_order: '0' }

export default function AdminCategories() {
  const { data, loading, error, reload } = useApi<Category[]>('/admin/categories')
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState<Category | null>(null)
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!editing) return
    setForm({
      name: editing.name,
      description: editing.description,
      icon: editing.icon,
      sort_order: String(editing.sort_order),
    })
  }, [editing])

  function reset() {
    setEditing(null)
    setForm(EMPTY)
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setActionError('')
    try {
      const payload = {
        name: form.name,
        description: form.description,
        icon: form.icon,
        sort_order: Number(form.sort_order || 0),
      }
      if (editing) await api.patch(`/admin/categories/${editing.id}`, payload)
      else await api.post('/admin/categories', payload)
      reset()
      await reload()
      setMessage(editing ? 'Category updated.' : 'Category created.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save category')
    } finally {
      setBusy(false)
    }
  }

  async function setActive(category: Category, is_active: boolean) {
    setActionError('')
    try {
      await api.patch(`/admin/categories/${category.id}`, { is_active })
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update category')
    }
  }

  return (
    <>
      <div className="page-head"><div><h1>Categories</h1><p>Configure the category tree shown across discovery and seller tools.</p></div></div>
      <ErrorNote message={error || actionError} />
      {message ? <div className="alert alert-success mb-2">{message}</div> : null}
      <div className="split">
        <div className="card">
          <h3>All categories</h3>
          {loading ? <PageLoader /> : (
            <div className="stack" style={{ gap: '0.5rem' }}>
              {(data ?? []).map((category) => (
                <div key={category.id} className="row-between" style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: '0.5rem' }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{categoryIcon(category.icon)} {category.name}</div>
                    <div className="small muted">/{category.slug} · order {category.sort_order} · {category.description || 'No description'}</div>
                  </div>
                  <div className="row">
                    <StatusBadge status={category.is_active ? 'active' : 'archived'} />
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing(category)}>Edit</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => void setActive(category, !category.is_active)}>{category.is_active ? 'Deactivate' : 'Activate'}</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <form className="card stack sticky" onSubmit={submit}>
          <div className="row-between"><h3 style={{ margin: 0 }}>{editing ? 'Edit category' : 'New category'}</h3>{editing ? <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Cancel</button> : null}</div>
          <div className="field"><label>Name</label><input required value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /></div>
          <div className="field"><label>Description</label><input value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></div>
          <div className="field"><label>Icon key</label><input value={form.icon} onChange={(event) => setForm((current) => ({ ...current, icon: event.target.value }))} placeholder="shirt, home, factory…" /></div>
          <div className="field"><label>Sort order</label><input inputMode="numeric" value={form.sort_order} onChange={(event) => setForm((current) => ({ ...current, sort_order: event.target.value }))} /></div>
          <button className="btn btn-primary" disabled={busy} type="submit">{busy ? 'Saving…' : editing ? 'Save category' : 'Create category'}</button>
          <div className="small muted">Deactivating a category hides it from public discovery without deleting existing product links.</div>
        </form>
      </div>
    </>
  )
}
