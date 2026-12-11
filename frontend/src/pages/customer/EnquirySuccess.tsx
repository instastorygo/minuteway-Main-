import { Link, useLocation } from 'react-router-dom'
import { api } from '../../lib/api'
import { formatINR } from '../../lib/format'
import type { Enquiry } from '../../lib/types'

export default function EnquirySuccess() {
  const location = useLocation()
  const state = location.state as { enquiries?: Enquiry[] } | null
  let enquiries = state?.enquiries ?? []
  if (enquiries.length === 0) {
    try {
      enquiries = JSON.parse(sessionStorage.getItem('mw:last-enquiries') ?? '[]')
    } catch {
      enquiries = []
    }
  }

  function share(enquiry: Enquiry) {
    const url = `${window.location.origin}/account/enquiries/${enquiry.id}`
    const text = `I sent an enquiry on MinuteWay: ${enquiry.number}. Track it here: ${url}`
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noreferrer')
  }

  return (
    <div className="container section" style={{ maxWidth: 940 }}>
      <div className="card card-lg">
        <div className="badge badge-green">Enquiry sent</div>
        <h1 style={{ marginTop: '0.6rem' }}>The sellers have your request.</h1>
        <p>
          MinuteWay created {enquiries.length} separate enquir{enquiries.length === 1 ? 'y' : 'ies'},
          one per seller. Each seller can see only their own items. This is not an order — confirm
          the final price and delivery directly.
        </p>

        <div className="success-steps mt-2">
          <div><span>1</span><strong>Seller responds</strong><small>Most sellers reply within 2–24 hours.</small></div>
          <div><span>2</span><strong>Compare quotes</strong><small>Check price, GST, freight and delivery together.</small></div>
          <div><span>3</span><strong>Continue on WhatsApp</strong><small>Confirm samples, payment terms and dispatch.</small></div>
        </div>

        <div className="stack mt-3">
          {enquiries.map((enquiry) => (
            <div key={enquiry.id} className="card card-flat">
              <div className="row-between">
                <div>
                  <div style={{ fontWeight: 800 }}>{enquiry.number}</div>
                  <div className="small muted">
                    {enquiry.seller?.business_name} · {enquiry.item_count} {enquiry.item_count === 1 ? 'item' : 'items'} · indicative {formatINR(enquiry.estimated_total_paise)}
                  </div>
                </div>
                <div className="row">
                  <button className="btn btn-ghost btn-sm" onClick={() => share(enquiry)}>Share on WhatsApp</button>
                  {enquiry.whatsapp_url ? (
                    <a
                      className="btn btn-primary btn-sm"
                      href={enquiry.whatsapp_url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => void api.post(`/enquiries/${enquiry.id}/whatsapp-clicked`).catch(() => undefined)}
                    >
                      Continue on WhatsApp
                    </a>
                  ) : null}
                  <Link className="btn btn-ghost btn-sm" to={`/account/enquiries/${enquiry.id}`}>
                    View enquiry
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="trust-panel mt-3">
          <strong>What MinuteWay does not do</strong>
          <div>We do not collect payment, hold stock or guarantee the seller's price.</div>
          <div>We keep your enquiry record so you can compare quotes and follow up.</div>
        </div>

        <div className="row mt-3">
          <Link className="btn btn-primary" to="/account/enquiries">My enquiries</Link>
          <Link className="btn btn-ghost" to="/discover">Keep discovering</Link>
        </div>
      </div>
    </div>
  )
}
