import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate, formatINR, titleCase } from '../../lib/format'
import type { OrderTrust, PublicOrder, Warranty } from '../../lib/types'
import { useApi } from '../../lib/useApi'

const STEPS = ['pending', 'confirmed', 'packed', 'shipped', 'delivered']

export default function SiteOrderTracking() {
  const { slug = '', token = '' } = useParams()
  const { data, loading, error } = useApi<PublicOrder>(token ? `/public/orders/${token}` : null)
  const { data: trust, reload: reloadTrust } = useApi<OrderTrust>(token ? `/public/orders/${token}/trust` : null)
  const [warrantyItem, setWarrantyItem] = useState('')
  const [serialNumber, setSerialNumber] = useState('')
  const [warrantyNotes, setWarrantyNotes] = useState('')
  const [warrantyBusy, setWarrantyBusy] = useState(false)
  const [warrantyMessage, setWarrantyMessage] = useState('')
  const [warrantyError, setWarrantyError] = useState('')

  async function registerWarranty() {
    if (!warrantyItem) return
    setWarrantyBusy(true)
    setWarrantyError('')
    try {
      const row = await api.post<Warranty>(`/public/orders/${token}/warranty`, {
        order_item_id: warrantyItem,
        serial_number: serialNumber,
        notes: warrantyNotes,
      })
      setWarrantyMessage(`Warranty registered. Reference ${row.public_id}.`)
      setWarrantyItem('')
      setSerialNumber('')
      setWarrantyNotes('')
      await reloadTrust()
    } catch (err) {
      setWarrantyError(err instanceof Error ? err.message : 'Could not register warranty')
    } finally {
      setWarrantyBusy(false)
    }
  }

  if (loading) return <div className="container section"><PageLoader /></div>
  if (error || !data) return <div className="container section"><ErrorNote message={error ?? 'Order not found'} /></div>

  const { order, seller, website } = data
  const activeIndex = Math.max(0, STEPS.indexOf(order.status))
  const cancelled = ['cancelled', 'returned'].includes(order.status)
  const warrantyItemIds = new Set((trust?.warranties ?? []).map((row) => row.order_item_id).filter(Boolean))
  const warrantyEligible = order.items.filter((item) => !warrantyItemIds.has(item.id))

  return (
    <div className="container section">
      <div className="breadcrumbs">
        {website ? <Link to={`/site/${website.slug}`}>{website.name}</Link> : <span>Seller website</span>} / Order {order.number}
      </div>
      <div className="row-between mb-2">
        <div>
          <h1 style={{ marginBottom: 4 }}>Order {order.number}</h1>
          <p className="muted">Placed {formatDate(order.placed_at)} with {seller.business_name}.</p>
        </div>
        <div className="row">
          <StatusBadge status={order.status} />
          <span className="badge">{titleCase(order.payment_status)}</span>
        </div>
      </div>

      {order.verification_code ? (
        <div className="card mb-2 site-verification-card">
          <div>
            <span className="eyebrow">Handover verification</span>
            <h2>{order.verification_code}</h2>
            <p className="small muted">
              {order.verification_status === 'verified'
                ? 'The seller verified this code at handover.'
                : 'Share this one-time code with the seller or delivery person when you receive the order.'}
            </p>
          </div>
          <span className={`badge ${order.verification_status === 'verified' ? 'badge-teal' : 'badge-orange'}`}>
            {titleCase(order.verification_status)}
          </span>
        </div>
      ) : null}

      {cancelled ? (
        <div className="alert alert-warning mb-2">This order is {order.status}. Contact the seller if you need help.</div>
      ) : (
        <div className="card mb-2">
          <div className="order-steps">
            {STEPS.map((step, index) => (
              <div key={step} className={`order-step ${index <= activeIndex ? 'active' : ''}`}>
                <span>{index + 1}</span>
                <strong>{titleCase(step)}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="split">
        <div className="stack">
          <div className="card">
            <h3>Items</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td>{item.product_name}<div className="small muted">SKU {item.sku || '—'}</div></td>
                      <td>{item.quantity} {item.unit}</td>
                      <td>{formatINR(item.unit_price_paise)}</td>
                      <td>{formatINR(item.line_total_paise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divider" />
            <div className="row-between"><span>Subtotal</span><span>{formatINR(order.subtotal_paise)}</span></div>
            <div className="row-between"><span>Shipping</span><span>{order.shipping_paise ? formatINR(order.shipping_paise) : 'Seller will confirm'}</span></div>
            {order.app_fee_paise ? <div className="row-between"><span>App fees</span><span>{formatINR(order.app_fee_paise)}</span></div> : null}
            <div className="row-between" style={{ fontSize: '1.1rem', fontWeight: 800 }}><span>Total</span><span>{formatINR(order.total_paise)}</span></div>
          </div>

          <div className="card">
            <h3>Tracking</h3>
            {order.courier || order.tracking_number ? (
              <div className="stack" style={{ gap: '0.35rem' }}>
                {order.courier ? <div><span className="muted">Courier: </span><strong>{order.courier}</strong></div> : null}
                {order.tracking_number ? <div><span className="muted">Tracking number: </span><strong>{order.tracking_number}</strong></div> : null}
                {order.tracking_url ? <a className="btn btn-ghost" href={order.tracking_url} target="_blank" rel="noreferrer">Open courier tracking</a> : null}
              </div>
            ) : (
              <p className="muted">The seller has not added courier details yet. This page updates when they ship your order.</p>
            )}
          </div>

          <div className="card">
            <h3>Package ready photos</h3>
            {order.package_photos?.length ? (
              <>
                <p className="small muted">The seller photographed the packed parcel before dispatch.</p>
                <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                  {order.package_photos.map((photo, index) => (
                    <a key={photo} href={photo} target="_blank" rel="noreferrer" title={`Package photo ${index + 1}`}>
                      <img
                        src={photo}
                        alt={`Package ready ${index + 1}`}
                        style={{ width: 120, height: 120, objectFit: 'cover', borderRadius: 10, border: '1px solid #e2e8f0' }}
                      />
                    </a>
                  ))}
                </div>
              </>
            ) : (
              <p className="muted">Package photos appear here when the seller marks your parcel ready.</p>
            )}
          </div>

          <div className="card">
            <div className="row-between">
              <h3>Trust chain</h3>
              <span className="badge">{trust?.records.length ?? 0} records</span>
            </div>
            {trust?.records.length ? (
              <div className="site-trust-chain">
                {trust.records.map((record) => (
                  <div key={record.id} className="site-trust-chain-row">
                    <span className={`badge ${record.status === 'verified' ? 'badge-teal' : record.status === 'failed' ? 'badge-red' : 'badge-orange'}`}>{titleCase(record.status)}</span>
                    <div>
                      <strong>{record.title || titleCase(record.event_type)}</strong>
                      <div className="small muted">{record.summary}</div>
                      <div className="small muted">Record {record.public_id} · {formatDate(record.created_at)}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : <p className="muted">Trust records appear here as the order moves through payment, packing and handover.</p>}
          </div>

          {trust?.warranty_enabled ? (
            <div className="card">
              <h3>Warranty registration</h3>
              {trust.warranties.length ? (
                <div className="stack" style={{ gap: '0.5rem', marginBottom: '0.75rem' }}>
                  {trust.warranties.map((row) => (
                    <div key={row.id} className="row-between small">
                      <span>{row.serial_number ? `Serial ${row.serial_number}` : 'Registered item'}<div className="small muted">Ref {row.public_id}</div></span>
                      <span className="badge badge-teal">{titleCase(row.status)}</span>
                    </div>
                  ))}
                </div>
              ) : null}
              {warrantyEligible.length ? (
                <div className="stack" style={{ gap: '0.5rem' }}>
                  <label className="small">Item
                    <select value={warrantyItem} onChange={(event) => setWarrantyItem(event.target.value)}>
                      <option value="">Choose an item</option>
                      {warrantyEligible.map((item) => <option key={item.id} value={item.id}>{item.product_name}</option>)}
                    </select>
                  </label>
                  <label className="small">Serial number (optional)<input value={serialNumber} onChange={(event) => setSerialNumber(event.target.value)} /></label>
                  <label className="small">Notes<textarea rows={2} value={warrantyNotes} onChange={(event) => setWarrantyNotes(event.target.value)} /></label>
                  {warrantyError ? <div className="alert alert-warning">{warrantyError}</div> : null}
                  {warrantyMessage ? <div className="alert alert-success">{warrantyMessage}</div> : null}
                  <button className="btn btn-primary" disabled={!warrantyItem || warrantyBusy} onClick={() => void registerWarranty()}>
                    {warrantyBusy ? 'Registering…' : 'Register warranty'}
                  </button>
                </div>
              ) : <p className="small muted">Every item in this order already has a warranty record.</p>}
            </div>
          ) : null}

          <div className="card">
            <h3>Order timeline</h3>
            <div className="timeline">
              {order.events.map((event) => (
                <div className="timeline-item" key={event.id}>
                  <div className="small">{titleCase(event.event_type)}</div>
                  <div className="small muted">{event.note || 'Order updated'} · {formatDate(event.created_at)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <aside className="stack sticky">
          <div className="card">
            <h3>Delivery details</h3>
            <div className="small"><strong>{order.customer_name}</strong></div>
            <div className="small muted">{order.customer_phone}</div>
            <div className="small muted">{order.customer_email}</div>
            <div className="small muted mt-1">{order.shipping_address}<br />{order.shipping_city} {order.shipping_state} {order.shipping_pincode}</div>
          </div>
          <div className="card">
            <h3>Seller</h3>
            <div style={{ fontWeight: 700 }}>{seller.business_name}</div>
            <div className="small muted">{seller.city}</div>
            {website ? <Link className="link small" style={{ display: 'block' }} to={`/site/${website.slug}`}>Continue shopping on {website.name} →</Link> : null}
            {website ? <Link className="link small" style={{ display: 'block' }} to={`/site/${website.slug}/account`}>View all my orders →</Link> : null}
            {seller.whatsapp_number ? <a className="link small" style={{ display: 'block' }} href={`https://wa.me/${seller.whatsapp_number.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello ${seller.business_name}, I need help with order ${order.number}.`)}`} target="_blank" rel="noreferrer">Contact seller on WhatsApp →</a> : null}
            {seller.phone ? <a className="link small" style={{ display: 'block' }} href={`tel:${seller.phone}`}>Call {seller.phone}</a> : null}
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Payment</h3>
            <div className="row-between"><span>Method</span><strong>{order.payment_method === 'cod' ? 'Cash on delivery' : 'Online'}</strong></div>
            <div className="row-between"><span>Status</span><strong>{titleCase(order.payment_status)}</strong></div>
            <div className="disclaimer mt-2">This order is between you and the seller. MinuteWay provides the website and tracking tools.</div>
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Invoice and support</h3>
            <a className="btn btn-ghost btn-block" href={`/api/v1/public/orders/${order.public_token}/invoice`} target="_blank" rel="noreferrer">View invoice</a>
            <a className="link small" style={{ display: 'block', marginTop: 8 }} href={`mailto:support@minuteway.dev?subject=${encodeURIComponent(`Help with order ${order.number}`)}`}>Need help? Contact MinuteWay support →</a>
            <p className="small muted" style={{ marginTop: 8 }}>The invoice shows the seller, items, payment status and courier. Print it or save it as PDF.</p>
          </div>
        </aside>
      </div>
    </div>
  )
}
