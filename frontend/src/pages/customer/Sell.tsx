import { Link } from 'react-router-dom'

export default function Sell() {
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="hero-eyebrow">For sellers</span>
            <h1>Your business, discovered by the right buyers.</h1>
            <p className="lead">
              Publish a catalogue, receive structured enquiries and keep the conversation,
              quotation and order in your own hands. MinuteWay does not take payment or force checkout.
            </p>
            <div className="row">
              <Link className="btn btn-primary" to="/auth?mode=register&role=seller">Open a shop</Link>
              <Link className="btn btn-ghost" to="/seller">Seller dashboard</Link>
            </div>
          </div>
          <div className="hero-card">
            <h3 style={{ color: 'white' }}>What you get</h3>
            {[
              ['Catalogue', 'Products, variants, MOQs and wholesale pricing.'],
              ['Enquiry inbox', 'One structured request per buyer, not a chat pile.'],
              ['Quotations', 'Send a priced quote with validity and shipping.'],
              ['Trust', 'Verification, response rate and moderation history.'],
              ['Integrations', 'Website, API keys, webhooks and app marketplace.'],
            ].map(([title, body]) => (
              <div className="stat" key={title} style={{ display: 'block' }}>
                <strong style={{ fontSize: '1rem' }}>{title}</strong>
                <div className="small" style={{ color: '#cbd5e1' }}>{body}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div><div className="eyebrow">Three ways to connect</div><h2>Bring your existing business</h2></div>
          </div>
          <div className="grid-3">
            {[
              ['Existing website', 'Add a website connection and keep your own checkout. Orders and enquiries can be synchronised.'],
              ['WhatsApp-first', 'Publish your catalogue on MinuteWay and hand off conversations to WhatsApp.'],
              ['New shop', 'Create a MinuteWay shop from scratch with products, MOQs and a public profile.'],
            ].map(([title, body]) => (
              <div className="card" key={title}>
                <h3>{title}</h3>
                <p className="small muted">{body}</p>
              </div>
            ))}
          </div>
          <div className="disclaimer mt-3">
            MinuteWay is an enquiry and discovery platform. Sellers own quotations, payments,
            shipping, refunds and returns. We do not promise transaction protection for sales
            completed outside MinuteWay.
          </div>
        </div>
      </section>
    </>
  )
}
