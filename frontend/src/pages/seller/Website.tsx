import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorNote, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { formatINR } from '../../lib/format'
import type { AppListing, SellerSiteSafety, SellerWebsite, SellerWebsiteAnalytics } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface AppsResponse {
  apps: AppListing[]
  installations: { app_id: string; status: string; scopes: string[]; installed_at: string }[]
}

interface WebsiteForm {
  name: string
  slug: string
  description: string
  mode: 'minuteway' | 'external'
  accept_orders: boolean
  require_login: boolean
  external_url: string
  checkout_url: string
  checkout_label: string
  show_reviews: boolean
  contact_phone: string
  contact_email: string
  primary_color: string
  accent_color: string
  background_color: string
  headline: string
  subheadline: string
  about: string
  show_products: boolean
  cta_label: string
  seo_title: string
  seo_description: string
}

function formFrom(website: SellerWebsite | null, sellerName = '', sellerPhone = '', sellerEmail = ''): WebsiteForm {
  return {
    name: website?.name || sellerName,
    slug: website?.slug || '',
    description: website?.description || '',
    mode: website?.mode || 'minuteway',
    accept_orders: website ? website.accept_orders : true,
    require_login: website ? website.require_login : true,
    external_url: website?.external_url || '',
    checkout_url: website?.checkout_url || '',
    checkout_label: website?.checkout_label || 'Buy on seller website',
    show_reviews: website?.show_reviews !== false,
    contact_phone: website?.contact_phone || sellerPhone,
    contact_email: website?.contact_email || sellerEmail,
    primary_color: website?.theme?.primary_color || '#143c6b',
    accent_color: website?.theme?.accent_color || '#f26522',
    background_color: website?.theme?.background_color || '#f4f4f4',
    headline: website?.homepage?.headline || '',
    subheadline: website?.homepage?.subheadline || '',
    about: website?.homepage?.about || '',
    show_products: website?.homepage?.show_products !== false,
    cta_label: website?.homepage?.cta_label || 'Send an enquiry',
    seo_title: website?.seo?.title || '',
    seo_description: website?.seo?.description || '',
  }
}

function payloadFrom(form: WebsiteForm) {
  return {
    name: form.name,
    slug: form.slug,
    description: form.description,
    mode: form.mode,
    accept_orders: form.accept_orders,
    require_login: form.require_login,
    external_url: form.external_url,
    checkout_url: form.checkout_url,
    checkout_label: form.checkout_label,
    show_reviews: form.show_reviews,
    contact_phone: form.contact_phone,
    contact_email: form.contact_email,
    theme: {
      primary_color: form.primary_color,
      accent_color: form.accent_color,
      background_color: form.background_color,
    },
    homepage: {
      headline: form.headline,
      subheadline: form.subheadline,
      about: form.about,
      show_products: form.show_products,
      cta_label: form.cta_label,
    },
    seo: { title: form.seo_title, description: form.seo_description },
  }
}

export default function SellerWebsitePage() {
  const { data: website, loading, error, reload } = useApi<SellerWebsite | null>('/seller/website')
  const { data: appsData } = useApi<AppsResponse>('/seller/apps')
  const { data: safetyData } = useApi<SellerSiteSafety>(website ? '/seller/website/safety' : null)
  const { data: analytics } = useApi<SellerWebsiteAnalytics>(website ? '/seller/website/analytics?days=30' : null)
  const { seller } = useAuth()
  const [form, setForm] = useState<WebsiteForm>(() => formFrom(null))
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState('')
  const [slugState, setSlugState] = useState('')

  useEffect(() => {
    setForm(formFrom(website, seller?.business_name, seller?.phone, seller?.notification_email))
  }, [website, seller])

  function update<K extends keyof WebsiteForm>(field: K, value: WebsiteForm[K]) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function persist(): Promise<SellerWebsite | null> {
    if (!form.name.trim()) {
      setActionError('Add a website name first')
      return null
    }
    if (!form.slug.trim()) {
      setActionError('Choose a website address first')
      return null
    }
    if (form.mode === 'external' && !form.external_url.trim()) {
      setActionError('Add the external website URL, or switch to a MinuteWay website')
      return null
    }
    const body = payloadFrom(form)
    const saved = website
      ? await api.patch<SellerWebsite>('/seller/website', body)
      : await api.post<SellerWebsite>('/seller/website', body)
    await reload()
    return saved
  }

  async function save() {
    setBusy('save')
    setActionError('')
    setMessage('')
    try {
      await persist()
      setMessage('Website saved as a draft. Preview it before publishing.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save website')
    } finally {
      setBusy('')
    }
  }

  async function publish() {
    setBusy('publish')
    setActionError('')
    setMessage('')
    try {
      const saved = await persist()
      if (!saved) return
      await api.post('/seller/website/publish')
      await reload()
      setMessage('Website published. Buyers can now visit your MinuteWay website.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not publish website')
    } finally {
      setBusy('')
    }
  }

  async function unpublish() {
    setBusy('unpublish')
    setActionError('')
    try {
      await api.post('/seller/website/unpublish')
      await reload()
      setMessage('Website unpublished. Buyers can no longer see it.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not unpublish website')
    } finally {
      setBusy('')
    }
  }

  async function remove() {
    if (!window.confirm('Delete this website? Your seller profile and products stay unchanged.')) return
    setBusy('delete')
    try {
      await api.del('/seller/website')
      await reload()
      setMessage('Website deleted.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete website')
    } finally {
      setBusy('')
    }
  }

  async function checkSlug() {
    if (!form.slug.trim()) return
    setSlugState('Checking…')
    try {
      const result = await api.get<{ available: boolean; reason: string }>(`/seller/website/slug-available?slug=${encodeURIComponent(form.slug.trim())}`)
      setSlugState(result.available ? 'Available ✓' : result.reason)
    } catch (err) {
      setSlugState(err instanceof Error ? err.message : 'Could not check')
    }
  }

  if (loading) return <PageLoader />
  if (error) return <ErrorNote message={error} />

  const publicUrl = website ? `${window.location.origin}/site/${website.slug}` : ''
  const installedIds = new Set((appsData?.installations ?? []).map((item) => item.app_id))
  const installedApps = (appsData?.apps ?? []).filter((app) => installedIds.has(app.id))

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Website</h1>
          <p>Give buyers a branded place to browse, review and buy directly from you.</p>
        </div>
        {website ? (
          <div className="row">
            <Link className="btn btn-ghost" to="/seller/website/preview">Preview</Link>
            {website.status === 'published' ? (
              <>
                <a className="btn btn-ghost" href={`/site/${website.slug}`} target="_blank" rel="noreferrer">Open website</a>
                <a className="btn btn-ghost" href={`/site/${website.slug}/admin`} target="_blank" rel="noreferrer">Website admin</a>
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      <ErrorNote message={actionError} />
      {message ? <div className="alert alert-success mb-2">{message}</div> : null}

      <div className="card card-lg mb-2" style={{ background: 'linear-gradient(135deg, #143c6b, #1f4e8c)', color: 'white', border: 0 }}>
        <div className="row-between">
          <div style={{ maxWidth: 720 }}>
            <span className="badge" style={{ background: 'rgba(255,255,255,0.18)', color: 'white' }}>Optional · free with your seller account</span>
            <h2 style={{ color: 'white', marginTop: '0.6rem' }}>A storefront that is yours to sell on.</h2>
            <p style={{ color: '#ffd8c2', marginBottom: 0 }}>
              Publish a branded storefront with products, reviews, safety checks and checkout on your own link.
              Buyers can chat, review and buy without leaving your website.
            </p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '2rem', fontWeight: 800 }}>{website?.status === 'published' ? 'Live' : website ? 'Draft' : 'Not set up'}</div>
            <div className="small" style={{ color: '#ffd8c2' }}>{website ? `/site/${website.slug}` : 'Create in 2 minutes'}</div>
          </div>
        </div>
      </div>

      {form.mode === 'minuteway' && !form.accept_orders ? (
        <div className="alert alert-warning mb-2">
          Your website is enquiry-only. Buyers can chat or send an enquiry, but they cannot place an order.
          Turn on <strong>Website orders</strong> below to show Buy now, cart and checkout.
        </div>
      ) : null}

      <div className="split">
        <form className="card stack" onSubmit={(event) => { event.preventDefault(); void save() }}>
          <div>
            <h2 style={{ fontSize: '1.35rem' }}>{website ? 'Website settings' : 'Create your website'}</h2>
            <p className="small muted">Your storefront. Buyers buy from you directly.</p>
          </div>

          <div className="form-grid">
            <div className="field full"><label>Website name</label><input required value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="Weave Craft Studio" /></div>
            <div className="field"><label>Website address</label><input required value={form.slug} onChange={(event) => update('slug', event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} placeholder="weave-craft" /><div className="small muted">/site/{form.slug || 'your-shop'}</div></div>
            <div className="field"><label>Website type</label><select value={form.mode} onChange={(event) => update('mode', event.target.value as WebsiteForm['mode'])}><option value="minuteway">Build a free MinuteWay website</option><option value="external">I already have a website</option></select></div>
            {form.mode === 'external' ? <div className="field full"><label>Existing website URL</label><input value={form.external_url} onChange={(event) => update('external_url', event.target.value)} placeholder="https://" /></div> : null}
            <div className="field full">
              <label>External checkout link (optional)</label>
              <input value={form.checkout_url} onChange={(event) => update('checkout_url', event.target.value)} placeholder="https://your-store.com/checkout" />
              <div className="small muted">Buy buttons open this link with a MinuteWay referral ID. Leave empty to use MinuteWay checkout when website orders are enabled. Send order events to the tracking API so buyers see the synced status.</div>
            </div>
            <div className="field"><label>Checkout button label</label><input value={form.checkout_label} onChange={(event) => update('checkout_label', event.target.value)} placeholder="Buy on seller website" /></div>
            <div className="field"><label>Buyer reviews</label><select value={form.show_reviews ? 'yes' : 'no'} onChange={(event) => update('show_reviews', event.target.value === 'yes')}><option value="yes">Show reviews and feedback</option><option value="no">Hide reviews</option></select></div>
            {form.mode === 'minuteway' ? (
              <div className="field full">
                <label>Website orders</label>
                <select value={form.accept_orders ? 'yes' : 'no'} onChange={(event) => update('accept_orders', event.target.value === 'yes')}>
                  <option value="no">Enquiries only — no cart or checkout</option>
                  <option value="yes">Accept orders — show cart and checkout on this website</option>
                </select>
                <div className="small muted">The MinuteWay marketplace stays enquiry-only. Orders happen on this seller website.</div>
              </div>
            ) : null}
            {form.mode === 'minuteway' && form.accept_orders ? (
              <div className="field full">
                <label>Buyer login</label>
                <select value={form.require_login ? 'yes' : 'no'} onChange={(event) => update('require_login', event.target.value === 'yes')}>
                  <option value="yes">Require customer login before checkout</option>
                  <option value="no">Allow guest checkout</option>
                </select>
                <div className="small muted">Customer accounts are separate from the seller account. Every signed-in order appears in the buyer's My orders page. Seller admin is always a separate login.</div>
              </div>
            ) : null}
            <div className="field full"><label>Short description</label><textarea value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="What you sell, who you serve and what makes your business different." /></div>
            <div className="field"><label>Contact phone</label><input value={form.contact_phone} onChange={(event) => update('contact_phone', event.target.value)} /></div>
            <div className="field"><label>Contact email</label><input type="email" value={form.contact_email} onChange={(event) => update('contact_email', event.target.value)} /></div>
          </div>

          <div className="row-between">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void checkSlug()}>Check address</button>
            {slugState ? <span className="small muted">{slugState}</span> : null}
          </div>

          <h3 style={{ fontSize: '1.05rem' }}>Homepage</h3>
          <div className="form-grid">
            <div className="field full"><label>Headline</label><input value={form.headline} onChange={(event) => update('headline', event.target.value)} placeholder="Handmade textiles for modern homes" /></div>
            <div className="field full"><label>Subheadline</label><input value={form.subheadline} onChange={(event) => update('subheadline', event.target.value)} placeholder="Small-batch fabrics from Jaipur." /></div>
            <div className="field full"><label>About section</label><textarea value={form.about} onChange={(event) => update('about', event.target.value)} placeholder="Tell buyers about your craft, process and service." /></div>
            <div className="field"><label>Call to action</label><input value={form.cta_label} onChange={(event) => update('cta_label', event.target.value)} /></div>
            <div className="field"><label>Show products</label><select value={form.show_products ? 'yes' : 'no'} onChange={(event) => update('show_products', event.target.value === 'yes')}><option value="yes">Yes, show my active products</option><option value="no">No, keep the site informational</option></select></div>
          </div>

          <h3 style={{ fontSize: '1.05rem' }}>Theme and SEO</h3>
          <div className="form-grid">
            <div className="field"><label>Primary colour</label><input type="color" value={form.primary_color} onChange={(event) => update('primary_color', event.target.value)} /></div>
            <div className="field"><label>Accent colour</label><input type="color" value={form.accent_color} onChange={(event) => update('accent_color', event.target.value)} /></div>
            <div className="field"><label>Page background</label><input type="color" value={form.background_color} onChange={(event) => update('background_color', event.target.value)} /></div>
            <div className="field"><label>SEO title</label><input value={form.seo_title} onChange={(event) => update('seo_title', event.target.value)} placeholder="Weave Craft Studio · Handmade textiles" /></div>
            <div className="field full"><label>SEO description</label><textarea value={form.seo_description} onChange={(event) => update('seo_description', event.target.value)} placeholder="Browse handmade textiles from Weave Craft Studio on MinuteWay." /></div>
          </div>

          <div className="row">
            <button className="btn btn-primary" type="submit" disabled={busy !== ''}>{busy === 'save' ? 'Saving…' : website ? 'Save changes' : 'Create website'}</button>
            {website && website.status !== 'published' ? <button className="btn btn-amber" type="button" disabled={busy !== ''} onClick={() => void publish()}>{busy === 'publish' ? 'Publishing…' : 'Publish website'}</button> : null}
            {website?.status === 'published' ? <button className="btn btn-ghost" type="button" disabled={busy !== ''} onClick={() => void unpublish()}>{busy === 'unpublish' ? 'Unpublishing…' : 'Unpublish'}</button> : null}
          </div>
          {website ? <button className="btn btn-ghost btn-sm" type="button" style={{ justifySelf: 'start', color: 'var(--red)' }} disabled={busy !== ''} onClick={() => void remove()}>Delete website</button> : null}
        </form>

        <aside className="stack">
          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>Your public link</h3>
            {website ? (
              <>
                <div className="small muted">Website status</div>
                <div className="mb-2"><span className="badge badge-teal">{website.status}</span></div>
                <a className="link small" style={{ display: 'block', wordBreak: 'break-all' }} href={`/site/${website.slug}`} target="_blank" rel="noreferrer">{publicUrl || `/site/${website.slug}`}</a>
                <div className="small muted mt-2">Buyers who receive a quotation or enquiry from you can open this site from their enquiry page.</div>
              </>
            ) : (
              <div className="small muted">Create the website to get a public link. You can preview it before publishing.</div>
            )}
          </div>

          {analytics ? (
            <div className="card">
              <div className="row-between">
                <h3 style={{ fontSize: '1rem' }}>Website activity</h3>
                <span className="badge">{analytics.days} days</span>
              </div>
              <div className="grid-2" style={{ gap: '0.6rem' }}>
                <div><div className="small muted">Visitors</div><strong>{analytics.unique_visitors}</strong></div>
                <div><div className="small muted">Page views</div><strong>{analytics.visits}</strong></div>
                <div><div className="small muted">Orders</div><strong>{analytics.orders}</strong></div>
                <div><div className="small muted">Cancelled</div><strong>{analytics.cancelled + analytics.returned}</strong></div>
                <div><div className="small muted">Revenue</div><strong>{formatINR(analytics.revenue_paise)}</strong></div>
                <div><div className="small muted">Conversion</div><strong>{analytics.conversion_rate}%</strong></div>
              </div>
              {analytics.recent_cancelled.length ? (
                <div className="mt-2">
                  <div className="small muted">Recent cancellations</div>
                  {analytics.recent_cancelled.slice(0, 3).map((order) => (
                    <div key={order.id} className="small">{order.number} · {order.customer_name} · {order.customer_phone}</div>
                  ))}
                </div>
              ) : null}
              <div className="row mt-2" style={{ gap: '0.6rem', flexWrap: 'wrap' }}>
                <Link className="link small" to="/seller/orders?source=website">Open website orders →</Link>
                <a className="link small" href="/api/v1/seller/website/orders/export">Export CSV</a>
              </div>
            </div>
          ) : null}

          {safetyData ? (
            <div className="card">
              <div className="row-between">
                <h3 style={{ fontSize: '1rem' }}>Site safety</h3>
                <span className="badge badge-teal">{safetyData.safety.score}/100</span>
              </div>
              <div className="small muted mb-2">
                {safetyData.safety.level === 'strong' ? 'Strong signals' : safetyData.safety.level === 'good' ? 'Good signals' : 'Basic signals'}
                {' · '}{safetyData.review_summary.count} reviews · {safetyData.review_summary.average || '—'} average
              </div>
              <div className="stack" style={{ gap: '0.45rem' }}>
                {safetyData.safety.checks.map((check) => (
                  <div key={check.key} className="row-between small" style={{ gap: '0.6rem' }}>
                    <span>{check.status === 'pass' ? '✓' : '•'} {check.label}</span>
                    <span className="muted">{check.status === 'pass' ? `+${check.points}` : 'todo'}</span>
                  </div>
                ))}
              </div>
              <div className="small muted mt-2">Fix the todo items to improve buyer trust on your website.</div>
            </div>
          ) : null}

          <div className="card">
            <div className="row-between"><h3 style={{ fontSize: '1rem' }}>Apps on your website</h3><Link className="link small" to="/seller/apps">Browse apps →</Link></div>
            {installedApps.length ? (
              <div className="stack" style={{ gap: '0.6rem' }}>
                {installedApps.map((app) => (
                  <div key={app.id}>
                    <strong className="small">{app.name}</strong>
                    <div className="small muted">{app.tagline || app.category}</div>
                    <div className="tag-list">{app.scopes.map((scope) => <span className="badge" key={scope}>{scope}</span>)}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="small muted">No apps installed. Apps can add catalogue, enquiry or webhook capabilities to your website workflow.</p>
            )}
          </div>

          <div className="card">
            <h3 style={{ fontSize: '1rem' }}>What buyers get</h3>
            <ul className="small muted" style={{ paddingLeft: '1.1rem', margin: 0 }}>
              <li>Your logo, story and contact details in one link.</li>
              <li>Active products with prices and MOQ.</li>
              <li>Buyer reviews and site safety checks.</li>
              <li>A chatbot that helps buyers purchase or track orders.</li>
              <li>Checkout on your own link, or MinuteWay checkout when enabled.</li>
              <li>Installed apps add catalogue, enquiry or webhook capabilities.</li>
            </ul>
          </div>
        </aside>
      </div>
    </>
  )
}
