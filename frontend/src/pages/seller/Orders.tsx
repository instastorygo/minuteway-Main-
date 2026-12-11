import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api, queryString } from '../../lib/api'
import { formatDate, formatINR, titleCase } from '../../lib/format'
import type { Order, Page, SellerWebsite } from '../../lib/types'
import { useApi } from '../../lib/useApi'

const STATUSES = ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'returned']
const PAYMENT_STATUSES = ['pending', 'paid', 'cod_pending', 'refunded', 'failed']

export default function SellerOrders() {
  const [params] = useSearchParams()
  const [status, setStatus] = useState('')
  const [source, setSource] = useState(params.get('source') || '')
  const [q, setQ] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const filters = { status, source, q, date_from: dateFrom, date_to: dateTo, page_size: 50 }
  const path = `/seller/orders${queryString(filters)}`
  const exportPath = `/api/v1/seller/website/orders/export${queryString({ status, source, q, date_from: dateFrom, date_to: dateTo })}`
  const { data, loading, error, reload } = useApi<Page<Order>>(path, [status, source, q, dateFrom, dateTo])
  const { data: selected, reload: reloadSelected } = useApi<Order>(selectedId ? `/seller/orders/${selectedId}` : null)
  const { data: website } = useApi<SellerWebsite | null>('/seller/website')
  const [form, setForm] = useState({ status: '', payment_status: '', courier: '', tracking_number: '', tracking_url: '', internal_notes: '' })
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)

  useEffect(() => {
    if (!selected) return
    setForm({
      status: selected.status,
      payment_status: selected.payment_status,
      courier: selected.courier,
      tracking_number: selected.tracking_number,
      tracking_url: selected.tracking_url,
      internal_notes: selected.internal_notes,
    })
  }, [selected])

  async function save() {
    if (!selected) return
    setBusy(true)
    setActionError('')
    setMessage('')
    try {
      await api.patch(`/seller/orders/${selected.id}`, form)
      await Promise.all([reload(), reloadSelected()])
      setMessage('Order updated. The customer tracking page shows the new status.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update order')
    } finally {
      setBusy(false)
    }
  }

  async function quick(next: string) {
    if (!selected) return
    setBusy(true)
    setActionError('')
    try {
      await api.patch(`/seller/orders/${selected.id}`, { status: next })
      await Promise.all([reload(), reloadSelected()])
      setMessage(`Order marked ${next}.`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update order')
    } finally {
      setBusy(false)
    }
  }

  async function uploadPhoto(file: File | undefined) {
    if (!selected || !file) return
    setPhotoBusy(true)
    setActionError('')
    try {
      const body = new FormData()
      body.append('file', file)
      await api.upload<Order>(`/seller/orders/${selected.id}/package-photos`, body)
      await Promise.all([reload(), reloadSelected()])
      setMessage('Package photo added. The customer can see it on the tracking page.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not upload package photo')
    } finally {
      setPhotoBusy(false)
    }
  }

  async function removePhoto(index: number) {
    if (!selected) return
    setPhotoBusy(true)
    setActionError('')
    try {
      await api.del<Order>(`/seller/orders/${selected.id}/package-photos/${index}`)
      await Promise.all([reload(), reloadSelected()])
      setMessage('Package photo removed.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not remove package photo')
    } finally {
      setPhotoBusy(false)
    }
  }

  return (
    <div>
      <div className="row-between mb-2">
        <div>
          <h1 style={{ marginBottom: 4 }}>Orders</h1>
          <p className="muted">Orders placed on your MinuteWay website or handed off from an enquiry. The website admin page shows the same website orders.</p>
        </div>
        {website?.status === 'published' ? (
          <a className="btn btn-ghost" href={`/site/${website.slug}/admin`} target="_blank" rel="noreferrer">Website admin</a>
        ) : null}
      </div>

      <div className="card mb-2">
        <div className="row" style={{ gap: '0.6rem', flexWrap: 'wrap' }}>
          <input className="grow" placeholder="Search order, customer, email, phone or tracking" value={q} onChange={(event) => setQ(event.target.value)} />
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
          </select>
          <select value={source} onChange={(event) => setSource(event.target.value)}>
            <option value="">All sources</option>
            <option value="website">Website orders</option>
            <option value="handoff">Enquiry handoff</option>
          </select>
          <label className="small">From<input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
          <label className="small">To<input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
          <a className="btn btn-ghost btn-sm" href={exportPath}>Export CSV</a>
        </div>
      </div>

      <ErrorNote message={error ?? ''} />

      <div className="split" style={{ alignItems: 'start' }}>
        <div className="card">
          {loading ? <PageLoader /> : null}
          {!loading && !data?.items.length ? (
            <div className="empty-state">
              <h3>No orders yet</h3>
              <p>Enable orders on your website. Customers can then checkout there, and enquiry items can be handed off into the same cart.</p>
            </div>
          ) : null}
          <div className="table-wrap">
            <table>
              <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Placed</th></tr></thead>
              <tbody>
                {(data?.items ?? []).map((order) => (
                  <tr key={order.id} onClick={() => setSelectedId(order.id)} style={{ cursor: 'pointer' }}>
                    <td><strong>{order.number}</strong><div className="small muted">{order.items.length} item(s) · {order.source}{order.website_name ? ` · ${order.website_name}` : ''}</div></td>
                    <td>{order.customer_name}<div className="small muted">{order.customer_phone}</div></td>
                    <td>{formatINR(order.total_paise)}</td>
                    <td><StatusBadge status={order.status} /><div className="small muted">{titleCase(order.payment_status)}</div></td>
                    <td className="small">{formatDate(order.placed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="card sticky order-panel" style={{ minWidth: 330 }}>
          {!selected ? (
            <div className="empty-state"><h3>Select an order</h3><p>Open an order to update fulfilment, payment and tracking.</p></div>
          ) : (
            <div className="stack">
              <div className="row-between">
                <div>
                  <h2 style={{ margin: 0 }}>{selected.number}</h2>
                  <div className="small muted">{formatDate(selected.placed_at)} · {selected.source}</div>
                </div>
                <StatusBadge status={selected.status} />
              </div>
              <ErrorNote message={actionError} />
              {message ? <div className="alert alert-success">{message}</div> : null}

              <div className="stack" style={{ gap: '0.35rem' }}>
                {selected.items.map((item) => (
                  <div key={item.id} className="row-between small">
                    <span>{item.product_name} × {item.quantity}</span>
                    <strong>{formatINR(item.line_total_paise)}</strong>
                  </div>
                ))}
                <div className="divider" />
                <div className="row-between"><strong>Total</strong><strong>{formatINR(selected.total_paise)}</strong></div>
              </div>

              <div className="card" style={{ boxShadow: 'none', background: '#f8fafc' }}>
                <div className="small"><strong>{selected.customer_name}</strong></div>
                <div className="small muted">{selected.customer_phone} · {selected.customer_email}</div>
                <div className="small muted">{selected.shipping_address}, {selected.shipping_city} {selected.shipping_pincode}</div>
              </div>

              <div className="row" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
                {selected.status === 'pending' ? <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void quick('confirmed')}>Confirm</button> : null}
                {selected.status === 'confirmed' ? <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void quick('packed')}>Mark packed</button> : null}
                {selected.status === 'packed' ? <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void quick('shipped')}>Mark shipped</button> : null}
                {selected.status === 'shipped' ? <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void quick('delivered')}>Mark delivered</button> : null}
              </div>

              <label className="small">Order status
                <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                  {STATUSES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
                </select>
              </label>
              <label className="small">Payment status
                <select value={form.payment_status} onChange={(event) => setForm({ ...form, payment_status: event.target.value })}>
                  {PAYMENT_STATUSES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
                </select>
              </label>
              <label className="small">Courier<input value={form.courier} onChange={(event) => setForm({ ...form, courier: event.target.value })} placeholder="Delhivery, India Post..." /></label>
              <label className="small">Tracking number<input value={form.tracking_number} onChange={(event) => setForm({ ...form, tracking_number: event.target.value })} /></label>
              <label className="small">Tracking URL<input value={form.tracking_url} onChange={(event) => setForm({ ...form, tracking_url: event.target.value })} placeholder="https://..." /></label>
              <label className="small">Internal notes<textarea rows={3} value={form.internal_notes} onChange={(event) => setForm({ ...form, internal_notes: event.target.value })} /></label>
              <button className="btn btn-primary" disabled={busy} onClick={() => void save()}>Save order</button>

              <div className="card" style={{ boxShadow: 'none', background: '#f8fafc' }}>
                <div className="row-between">
                  <strong className="small">Package ready photos</strong>
                  <span className="small muted">{selected.package_photos?.length ?? 0}/8</span>
                </div>
                <p className="small muted">Customers see these photos on the tracking page, so they know what was packed.</p>
                {(selected.package_photos?.length ?? 0) > 0 ? (
                  <div className="row" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
                    {selected.package_photos.map((photo, index) => (
                      <div key={photo} style={{ position: 'relative' }}>
                        <img src={photo} alt={`Package ready ${index + 1}`} style={{ width: 74, height: 74, objectFit: 'cover', borderRadius: 8, border: '1px solid #e2e8f0' }} />
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={photoBusy}
                          onClick={() => void removePhoto(index)}
                          style={{ position: 'absolute', top: -8, right: -8, padding: '0 6px', minWidth: 0 }}
                          title="Remove photo"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
                <label className="btn btn-ghost btn-sm" style={{ display: 'inline-block', marginTop: 6 }}>
                  {photoBusy ? 'Uploading…' : 'Add package photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={photoBusy}
                    style={{ display: 'none' }}
                    onChange={(event) => {
                      void uploadPhoto(event.target.files?.[0])
                      event.target.value = ''
                    }}
                  />
                </label>
              </div>

              <div className="row" style={{ gap: '0.6rem', flexWrap: 'wrap' }}>
                <a className="link small" href={`/api/v1/seller/orders/${selected.id}/invoice`} target="_blank" rel="noreferrer">Invoice →</a>
                <a className="link small" href={`/site/${selected.website_slug}/order/${selected.public_token}`} target="_blank" rel="noreferrer">Customer tracking →</a>
              </div>

              <div>
                <div className="small muted">Timeline</div>
                <div className="timeline">
                  {selected.events.map((event) => (
                    <div className="timeline-item" key={event.id}>
                      <div className="small">{titleCase(event.event_type)}</div>
                      <div className="small muted">{event.note} · {formatDate(event.created_at)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
