import { useEffect, useState } from 'react'
import { ErrorNote, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate, titleCase } from '../../lib/format'
import type { IntegrationConnection, IntegrationLead, WhatsAppConnection } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface ApiKeyRow { id: string; name: string; prefix: string; created_at: string; last_used_at: string | null; revoked_at: string | null }
interface WebhookRow { id: string; url: string; events: string[]; is_active: boolean; created_at: string }

const WEBHOOK_EVENTS = ['enquiry.created', 'quotation.sent', 'enquiry.status_changed', 'product.synced', 'lead.created']
const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'closed', 'spam']

export default function SellerIntegrations() {
  const integrations = useApi<IntegrationConnection[]>('/seller/integrations')
  const keys = useApi<ApiKeyRow[]>('/seller/api-keys')
  const webhooks = useApi<WebhookRow[]>('/seller/webhooks')
  const leads = useApi<IntegrationLead[]>('/seller/integration-leads')
  const whatsapp = useApi<WhatsAppConnection>('/seller/whatsapp-connection')
  const [integrationForm, setIntegrationForm] = useState({ provider: 'website', name: '', base_url: '' })
  const [keyName, setKeyName] = useState('')
  const [webhookForm, setWebhookForm] = useState({ url: '', events: ['enquiry.created'] as string[] })
  const [whatsappForm, setWhatsappForm] = useState({ phone: '', mode: 'click_to_chat', provider_waba_id: '' })
  const [newKey, setNewKey] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!whatsapp.data) return
    setWhatsappForm({
      phone: whatsapp.data.phone ?? '',
      mode: whatsapp.data.mode ?? 'click_to_chat',
      provider_waba_id: whatsapp.data.provider_waba_id ?? '',
    })
  }, [whatsapp.data])

  async function addIntegration(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.post('/seller/integrations', integrationForm)
      setIntegrationForm({ provider: 'website', name: '', base_url: '' })
      await integrations.reload()
      setMessage('Integration connection saved. Use the API key below to sync products and leads.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add integration')
    } finally {
      setBusy(false)
    }
  }

  async function createKey(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await api.post<ApiKeyRow & { key: string }>('/seller/api-keys', { name: keyName })
      setNewKey(result.key)
      setKeyName('')
      await keys.reload()
      setMessage('API key created. Copy it now; it will not be shown again.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create API key')
    } finally {
      setBusy(false)
    }
  }

  async function removeIntegration(item: IntegrationConnection) {
    if (!confirm(`Remove ${item.name || item.provider}?`)) return
    setError('')
    try {
      await api.del(`/seller/integrations/${item.id}`)
      await integrations.reload()
      setMessage('Integration removed.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove integration')
    }
  }

  async function revokeKey(item: ApiKeyRow) {
    if (!confirm(`Revoke API key "${item.name}"?`)) return
    setError('')
    try {
      await api.del(`/seller/api-keys/${item.id}`)
      await keys.reload()
      setMessage('API key revoked.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke API key')
    }
  }

  async function disableWebhook(item: WebhookRow) {
    if (!confirm('Disable this webhook endpoint?')) return
    setError('')
    try {
      await api.del(`/seller/webhooks/${item.id}`)
      await webhooks.reload()
      setMessage('Webhook disabled.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not disable webhook')
    }
  }

  async function createWebhook(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.post('/seller/webhooks', webhookForm)
      setWebhookForm({ url: '', events: ['enquiry.created'] })
      await webhooks.reload()
      setMessage('Webhook registered. Deliveries are signed with HMAC-SHA256.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create webhook')
    } finally {
      setBusy(false)
    }
  }

  async function saveWhatsApp(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.post('/seller/whatsapp-connection', whatsappForm)
      await Promise.all([whatsapp.reload(), integrations.reload()])
      setMessage(
        whatsappForm.mode === 'cloud_api'
          ? 'WhatsApp number saved. Cloud API messaging stays pending until Meta credentials are configured.'
          : 'WhatsApp click-to-chat connection is active.',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save WhatsApp connection')
    } finally {
      setBusy(false)
    }
  }

  async function disconnectWhatsApp() {
    if (!confirm('Disable buyer WhatsApp handoff for this shop?')) return
    setError('')
    try {
      await api.del('/seller/whatsapp-connection')
      await whatsapp.reload()
      setMessage('WhatsApp connection disabled.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not disable WhatsApp')
    }
  }

  async function updateLead(lead: IntegrationLead, status: string) {
    setError('')
    try {
      await api.patch(`/seller/integration-leads/${lead.id}`, { status })
      await leads.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update lead')
    }
  }

  if (integrations.loading || keys.loading || webhooks.loading || leads.loading || whatsapp.loading) return <PageLoader />

  return (
    <>
      <div className="page-head"><div><h1>Integrations</h1><p>Connect your website, WhatsApp, API keys and signed webhooks.</p></div></div>
      <ErrorNote message={error || integrations.error || keys.error || webhooks.error || leads.error || whatsapp.error} />
      {message ? <div className="alert alert-success mb-2">{message}</div> : null}
      {newKey ? <div className="alert alert-info mb-2">API key: <code>{newKey}</code><div className="small">Store it securely. It cannot be shown again.</div></div> : null}

      <div className="grid-2">
        <div className="stack">
          <form className="card stack" onSubmit={addIntegration}>
            <h3>Website connection</h3>
            <div className="field"><label>Provider</label><select value={integrationForm.provider} onChange={(event) => setIntegrationForm((current) => ({ ...current, provider: event.target.value }))}><option value="website">Existing website</option><option value="woocommerce">WooCommerce</option><option value="custom">Custom</option></select></div>
            <div className="field"><label>Name</label><input value={integrationForm.name} onChange={(event) => setIntegrationForm((current) => ({ ...current, name: event.target.value }))} /></div>
            <div className="field"><label>Website URL</label><input placeholder="https://" value={integrationForm.base_url} onChange={(event) => setIntegrationForm((current) => ({ ...current, base_url: event.target.value }))} /></div>
            <button className="btn btn-primary btn-sm" disabled={busy} type="submit">Add connection</button>
            <div className="stack" style={{ gap: '0.4rem' }}>
              {(integrations.data ?? []).map((item) => (
                <div key={item.id} className="row-between">
                  <div>
                    <div>{item.name || item.provider}</div>
                    <div className="small muted">{item.base_url || 'No public URL'} · {item.sync_status}{item.last_synced_at ? ` · ${formatDate(item.last_synced_at)}` : ''}</div>
                  </div>
                  <div className="row">
                    <span className="badge">{item.status}</span>
                    <button className="icon-btn" title="Remove connection" onClick={() => void removeIntegration(item)}>×</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="small muted">The seller's website remains the checkout system. Product sync upserts canonical listings by external ID and never creates an order.</div>
          </form>

          <div className="card">
            <div className="row-between"><h3 style={{ margin: 0 }}>Website leads</h3><span className="small muted">{(leads.data ?? []).length} total</span></div>
            <div className="stack mt-2">
              {(leads.data ?? []).map((lead) => (
                <div key={lead.id} className="card card-flat">
                  <div className="row-between">
                    <div>
                      <div style={{ fontWeight: 700 }}>{lead.name || lead.company || lead.email || lead.phone}</div>
                      <div className="small muted">{lead.product_name || 'Website enquiry'} · {formatDate(lead.created_at)}</div>
                      <div className="small muted">{lead.email} {lead.phone}</div>
                      {lead.message ? <div className="small mt-1">{lead.message}</div> : null}
                    </div>
                    <select value={lead.status} onChange={(event) => void updateLead(lead, event.target.value)}>
                      {LEAD_STATUSES.map((status) => <option key={status} value={status}>{titleCase(status)}</option>)}
                    </select>
                  </div>
                </div>
              ))}
              {(leads.data ?? []).length === 0 ? <div className="small muted">No website leads yet. Leads posted with your API key appear here.</div> : null}
            </div>
          </div>

          <form className="card stack" onSubmit={createWebhook}>
            <h3>Webhooks</h3>
            <div className="field"><label>Endpoint URL</label><input required placeholder="https://" value={webhookForm.url} onChange={(event) => setWebhookForm((current) => ({ ...current, url: event.target.value }))} /></div>
            <div className="field">
              <label>Events</label>
              <div className="stack" style={{ gap: '0.3rem' }}>
                {WEBHOOK_EVENTS.map((eventName) => (
                  <label className="checkbox" key={eventName}>
                    <input type="checkbox" checked={webhookForm.events.includes(eventName)} onChange={(event) => setWebhookForm((current) => ({ ...current, events: event.target.checked ? [...current.events, eventName] : current.events.filter((item) => item !== eventName) }))} />
                    {eventName}
                  </label>
                ))}
              </div>
            </div>
            <button className="btn btn-primary btn-sm" disabled={busy || webhookForm.events.length === 0} type="submit">Add webhook</button>
            <div className="stack" style={{ gap: '0.4rem' }}>
              {(webhooks.data ?? []).map((item) => (
                <div key={item.id} className="row-between">
                  <span className="small" style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 260 }}>{item.url}</span>
                  <div className="row">
                    <span className="badge badge-teal">{item.events.length} events</span>
                    {item.is_active ? <button className="btn btn-ghost btn-sm" onClick={() => void disableWebhook(item)}>Disable</button> : <span className="badge">disabled</span>}
                  </div>
                </div>
              ))}
            </div>
          </form>
        </div>

        <div className="stack">
          <form className="card stack" onSubmit={saveWhatsApp}>
            <div className="row-between"><h3 style={{ margin: 0 }}>WhatsApp connection</h3><span className={`badge ${whatsapp.data?.status === 'connected' ? 'badge-green' : 'badge-amber'}`}>{titleCase(whatsapp.data?.status ?? 'disabled')}</span></div>
            <div className="field"><label>Authorised WhatsApp number</label><input value={whatsappForm.phone} onChange={(event) => setWhatsappForm((current) => ({ ...current, phone: event.target.value }))} placeholder="91XXXXXXXXXX" /></div>
            <div className="field"><label>Mode</label><select value={whatsappForm.mode} onChange={(event) => setWhatsappForm((current) => ({ ...current, mode: event.target.value }))}><option value="click_to_chat">Click-to-chat handoff</option><option value="cloud_api">WhatsApp Cloud API (credentials required)</option></select></div>
            {whatsappForm.mode === 'cloud_api' ? <div className="field"><label>WhatsApp Business Account ID (optional)</label><input value={whatsappForm.provider_waba_id} onChange={(event) => setWhatsappForm((current) => ({ ...current, provider_waba_id: event.target.value }))} /></div> : null}
            <button className="btn btn-primary btn-sm" disabled={busy} type="submit">Save WhatsApp connection</button>
            {whatsapp.data?.id ? <button className="btn btn-ghost btn-sm" type="button" onClick={() => void disconnectWhatsApp()}>Disable handoff</button> : null}
            <div className="small muted">{whatsapp.data?.note || 'A WhatsApp link is a communication handoff. MinuteWay does not claim that a message was delivered.'}</div>
          </form>

          <div className="card stack">
            <div>
              <h3 style={{ margin: 0 }}>Supplier checkout tracking</h3>
              <p className="small muted" style={{ margin: '0.35rem 0 0' }}>
                When a buyer checks out on your website, MinuteWay adds a referral ID to the link. Send order events back
                so buyers see your real order status.
              </p>
            </div>
            <div className="small">
              <div><strong>Endpoint</strong></div>
              <code>POST /api/v1/external-orders/events</code>
            </div>
            <div className="small">
              <div><strong>Headers</strong></div>
              <code>X-API-Key: mw_live_...</code>
              <br />
              <code>X-MinuteWay-Signature: HMAC-SHA256(raw body, API key)</code>
            </div>
            <pre className="small" style={{ margin: 0, padding: '0.75rem', background: '#f4f4f4', borderRadius: 4, overflowX: 'auto' }}>{`{
  "referral_id": "MW-REF-10001",
  "supplier_order_id": "SUP-ORD-501",
  "event": "order_confirmed",
  "currency": "INR",
  "occurred_at": "2026-12-10T12:00:00+05:30"
}`}</pre>
            <div className="small muted">
              Until you send an event, buyers see <strong>Redirected to supplier</strong>, not payment success.
            </div>
          </div>

          <form className="card stack" onSubmit={createKey}>
            <h3>API keys</h3>
            <div className="field"><label>Key name</label><input required value={keyName} onChange={(event) => setKeyName(event.target.value)} placeholder="Website sync" /></div>
            <button className="btn btn-primary btn-sm" disabled={busy} type="submit">Create key</button>
            <div className="stack" style={{ gap: '0.4rem' }}>
              {(keys.data ?? []).map((item) => (
                <div key={item.id} className="row-between">
                  <span>{item.name}</span>
                  <div className="row">
                    <span className="badge">{item.revoked_at ? 'revoked' : item.prefix + '…'}</span>
                    {!item.revoked_at ? <button className="btn btn-ghost btn-sm" onClick={() => void revokeKey(item)}>Revoke</button> : null}
                  </div>
                </div>
              ))}
            </div>
          </form>

          <div className="card">
            <h3>API contract</h3>
            <p className="small muted">Authenticate with <code>X-API-Key</code>. Sync products and post leads idempotently by external ID.</p>
            <pre className="small" style={{ whiteSpace: 'pre-wrap', overflowX: 'auto' }}>{`POST /api/v1/integrations/v1/products/sync
X-API-Key: mw_live_...

{"products":[{
  "external_id":"shop-101",
  "name":"Cotton Kurta",
  "sku":"KURTA-101",
  "category_slug":"apparel-textiles",
  "price_paise":99900,
  "stock_status":"in_stock"
}]}`}</pre>
            <pre className="small" style={{ whiteSpace: 'pre-wrap', overflowX: 'auto' }}>{`POST /api/v1/integrations/v1/leads
X-API-Key: mw_live_...

{"external_id":"lead-9001",
 "name":"Asha",
 "email":"asha@example.com",
 "phone":"9999999999",
 "product_external_id":"shop-101",
 "message":"Need 50 pieces"}`}</pre>
          </div>

          <div className="card">
            <h3>Webhook signature</h3>
            <p className="small muted">Each request includes <code>X-MinuteWay-Event</code> and <code>X-MinuteWay-Signature</code>, an HMAC-SHA256 of the raw body using the endpoint secret. Verify it before trusting the payload.</p>
          </div>
        </div>
      </div>
    </>
  )
}
