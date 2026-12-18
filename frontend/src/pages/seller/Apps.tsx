import { useMemo, useState } from 'react'
import { ErrorNote, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import { formatDate, formatINR } from '../../lib/format'
import type {
  AppCatalog,
  AppCatalogItem,
  AppConfigField,
  AppEvent,
  AppRecommendation,
} from '../../lib/types'
import { useApi } from '../../lib/useApi'

type Tab = 'foryou' | 'all' | 'installed' | 'activity'

const GOALS = [
  ['get-more-customers', 'Get more customers'],
  ['increase-aov', 'Increase order value'],
  ['reduce-cod-risk', 'Reduce COD risk'],
  ['build-trust', 'Build buyer trust'],
  ['automate-orders', 'Automate orders'],
  ['retention', 'Retain buyers'],
  ['wholesale', 'Grow wholesale'],
  ['go-global', 'Sell outside my city'],
]

const SEGMENTS = [
  ['b2c', 'Consumers (B2C)'],
  ['b2b', 'Businesses (B2B)'],
  ['d2c', 'Direct to consumer'],
]

const CHANNELS = [
  ['website', 'MinuteWay website'],
  ['whatsapp', 'WhatsApp'],
  ['external', 'External marketplace'],
  ['local', 'Local / offline'],
]

const CATEGORY_ICON: Record<string, string> = {
  'customer-acquisition': '↗',
  'marketing-communication': '◎',
  'catalogue-variants': '▤',
  'cart-checkout': '🛒',
  payments: '₹',
  'shipping-logistics': '⇢',
  'customer-crm': '☺',
  'loyalty-referrals': '★',
  'b2b-enquiries-quotations': '⌂',
  'product-authenticity': '✓',
  'order-verification': '◈',
  'warranty-after-sales': '⛨',
  'analytics-reporting': '▥',
}

function priceLabel(app: AppCatalogItem['app']) {
  if (app.pricing_model === 'free') return 'Free'
  if (app.pricing_model === 'monthly') return `${formatINR(app.price_paise)}/mo`
  if (app.pricing_model === 'commission') return `${(app.price_paise / 100).toFixed(2)}% per payment`
  if (app.pricing_model === 'one_time') return formatINR(app.price_paise)
  return 'Usage based'
}

function AppCard({
  item,
  recommendation,
  onOpen,
  onQuickInstall,
  busy,
}: {
  item: AppCatalogItem
  recommendation?: AppRecommendation
  onOpen: () => void
  onQuickInstall?: () => void
  busy: boolean
}) {
  const installed = Boolean(item.installation && item.installation.status !== 'uninstalled')
  const app = item.app
  return (
    <div className={`app-card ${item.recommended ? 'app-card-recommended' : ''}`}>
      <div className="app-card-top">
        <div className="app-icon" aria-hidden>{CATEGORY_ICON[app.category] ?? '◆'}</div>
        <div style={{ flex: 1 }}>
          <div className="row-between" style={{ gap: '0.5rem', alignItems: 'flex-start' }}>
            <div>
              <h3>{app.name}</h3>
              <p className="small muted">{app.tagline}</p>
            </div>
            <span className="app-price">{priceLabel(app)}</span>
          </div>
        </div>
      </div>
      <div className="row" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
        <span className="badge">{app.category.replace(/-/g, ' ')}</span>
        {installed ? <span className="badge badge-teal">Installed</span> : null}
        {item.recommended ? <span className="badge badge-orange">For you · {recommendation?.score ?? item.compatibility.score}</span> : null}
        {!item.compatibility.compatible ? <span className="badge badge-red">Not a fit</span> : null}
      </div>
      <p className="app-benefit">{recommendation?.benefit || app.benefits?.[0] || app.description}</p>
      {item.recommendation_reasons.length ? (
        <ul className="app-reasons">
          {item.recommendation_reasons.slice(0, 3).map((reason) => <li key={reason}>{reason}</li>)}
        </ul>
      ) : null}
      <div className="row-between app-card-foot">
        <span className="small muted">{app.install_count} installs · v{app.version}</span>
        <div className="row" style={{ gap: '0.4rem' }}>
          <button className="btn btn-ghost btn-sm" onClick={onOpen}>Details</button>
          {!installed && item.compatibility.compatible && onQuickInstall ? (
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={onQuickInstall}>Install</button>
          ) : null}
          {installed ? <button className="btn btn-ghost btn-sm" onClick={onOpen}>Manage</button> : null}
        </div>
      </div>
    </div>
  )
}

function ConfigField({
  field,
  value,
  onChange,
}: {
  field: AppConfigField
  value: string
  onChange: (value: string) => void
}) {
  if (field.type === 'boolean') {
    return (
      <label className="row small" style={{ gap: '0.5rem' }}>
        <input type="checkbox" checked={value === 'true'} onChange={(event) => onChange(event.target.checked ? 'true' : 'false')} />
        {field.label}
      </label>
    )
  }
  return (
    <label className="small">
      {field.label}
      {field.type === 'select' ? (
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="razorpay">Razorpay</option>
          <option value="payu">PayU</option>
          <option value="cashfree">Cashfree</option>
        </select>
      ) : (
        <input
          type={field.type === 'number' ? 'number' : field.type === 'password' ? 'password' : 'text'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {field.help ? <span className="small muted">{field.help}</span> : null}
    </label>
  )
}

export default function SellerApps() {
  const { data, loading, error, reload } = useApi<AppCatalog>('/seller/apps')
  const [tab, setTab] = useState<Tab>('foryou')
  const [selected, setSelected] = useState<AppCatalogItem | null>(null)
  const [config, setConfig] = useState<Record<string, string>>({})
  const [scopes, setScopes] = useState<string[]>([])
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const [goalDraft, setGoalDraft] = useState<string[] | null>(null)
  const [segmentDraft, setSegmentDraft] = useState<string[] | null>(null)
  const [channelDraft, setChannelDraft] = useState<string[] | null>(null)
  const [profileBusy, setProfileBusy] = useState(false)
  const [activity, setActivity] = useState<AppEvent[]>([])
  const [activityLoading, setActivityLoading] = useState(false)

  const recommendationByApp = useMemo(() => {
    const map = new Map<string, AppRecommendation>()
    for (const row of data?.recommendations ?? []) map.set(row.app.id, row)
    return map
  }, [data])

  function openApp(item: AppCatalogItem) {
    setSelected(item)
    setConfig({ ...(item.app.default_config ?? {}), ...(item.installation?.config ?? {}) })
    setScopes(item.installation?.scopes?.length ? item.installation.scopes : item.app.scopes)
    setActionError('')
  }

  async function refreshActivity() {
    setActivityLoading(true)
    try {
      setActivity(await api.get<AppEvent[]>('/seller/apps/events?limit=60'))
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not load app activity')
    } finally {
      setActivityLoading(false)
    }
  }

  async function selectTab(next: Tab) {
    setTab(next)
    if (next === 'activity') await refreshActivity()
  }

  async function install(item: AppCatalogItem, quick = false) {
    setBusy(item.app.slug)
    setActionError('')
    setMessage('')
    try {
      await api.post(`/seller/apps/${item.app.slug}/install`, {
        scopes: quick ? item.app.scopes : scopes,
        config: quick ? item.app.default_config : config,
      })
      await reload()
      setMessage(`${item.app.name} is installed. ${item.app.extension_slots.length ? 'It will appear on your storefront where the app supports it.' : ''}`)
      if (!quick) setSelected(null)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not install app')
    } finally {
      setBusy('')
    }
  }

  async function saveInstallation(item: AppCatalogItem) {
    setBusy(item.app.slug)
    setActionError('')
    try {
      await api.patch(`/seller/apps/${item.app.slug}/installation`, { config, scopes })
      await reload()
      setMessage(`${item.app.name} settings saved.`)
      setSelected(null)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save app settings')
    } finally {
      setBusy('')
    }
  }

  async function toggleInstallation(item: AppCatalogItem, enabled: boolean) {
    setBusy(item.app.slug)
    try {
      await api.patch(`/seller/apps/${item.app.slug}/installation`, { enabled })
      await reload()
      setMessage(`${item.app.name} ${enabled ? 'enabled' : 'disabled'}.`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update app')
    } finally {
      setBusy('')
    }
  }

  async function uninstall(item: AppCatalogItem) {
    if (!window.confirm(`Uninstall ${item.app.name}? Its storefront widgets and settings will be removed.`)) return
    setBusy(item.app.slug)
    try {
      await api.del(`/seller/apps/${item.app.slug}/install`)
      await reload()
      setMessage(`${item.app.name} uninstalled.`)
      setSelected(null)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not uninstall app')
    } finally {
      setBusy('')
    }
  }

  async function saveProfile() {
    if (!data) return
    setProfileBusy(true)
    setActionError('')
    try {
      const result = await api.post<{ summary: string }>('/seller/apps/advisor', {
        business_category: data.profile.business_category,
        target_segments: segmentDraft ?? data.profile.target_segments,
        sales_channels: channelDraft ?? data.profile.sales_channels,
        goals: goalDraft ?? data.profile.goals,
      })
      setMessage(result.summary)
      setGoalDraft(null)
      setSegmentDraft(null)
      setChannelDraft(null)
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update recommendations')
    } finally {
      setProfileBusy(false)
    }
  }

  function toggleDraft(
    value: string,
    current: string[] | null,
    fallback: string[],
    setter: (value: string[]) => void,
  ) {
    const base = current ?? fallback
    setter(base.includes(value) ? base.filter((item) => item !== value) : [...base, value])
  }

  if (loading) return <PageLoader />
  if (!data) return <ErrorNote message={error ?? 'Could not load apps'} />

  const goals = goalDraft ?? data.profile.goals
  const segments = segmentDraft ?? data.profile.target_segments
  const channels = channelDraft ?? data.profile.sales_channels
  const recommendedItems = data.recommendations
    .map((rec) => data.apps.find((item) => item.app.id === rec.app.id))
    .filter((item): item is AppCatalogItem => Boolean(item))
  const installedItems = data.apps.filter((item) => item.installation && item.installation.status !== 'uninstalled')
  const filtered = data.apps.filter((item) => {
    if (category !== 'all' && item.app.category !== category) return false
    if (!query.trim()) return true
    const haystack = `${item.app.name} ${item.app.tagline} ${item.app.description} ${item.app.category}`.toLowerCase()
    return haystack.includes(query.trim().toLowerCase())
  })

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Apps</h1>
          <p>Business-aware apps that plug into your storefront, orders and buyer trust.</p>
        </div>
        <button className="btn btn-ghost" onClick={() => void reload()}>Refresh</button>
      </div>
      <ErrorNote message={error || actionError} />
      {message ? <div className="alert alert-success mb-2">{message}</div> : null}

      <div className="app-tabs">
        <button className={tab === 'foryou' ? 'active' : ''} onClick={() => void selectTab('foryou')}>For your business</button>
        <button className={tab === 'all' ? 'active' : ''} onClick={() => void selectTab('all')}>All apps</button>
        <button className={tab === 'installed' ? 'active' : ''} onClick={() => void selectTab('installed')}>Installed ({installedItems.length})</button>
        <button className={tab === 'activity' ? 'active' : ''} onClick={() => void selectTab('activity')}>Activity</button>
      </div>

      {tab === 'foryou' ? (
        <div className="app-layout">
          <div className="stack">
            <div className="card app-advisor">
              <div className="row-between">
                <div>
                  <span className="eyebrow">AI business understanding</span>
                  <h2>What MinuteWay understands about your business</h2>
                </div>
                <span className="app-score">{data.profile.product_count} products · {data.profile.order_count} orders</span>
              </div>
              <div className="app-profile-grid">
                <div><span>Seller type</span><strong>{data.profile.seller_type.replace(/_/g, ' ')}</strong></div>
                <div><span>Business category</span><strong>{data.profile.business_category || 'Not enough data yet'}</strong></div>
                <div><span>Selling model</span><strong>{data.profile.sales_modes.join(' + ') || 'Retail'}</strong></div>
                <div><span>Website</span><strong>{data.profile.website_status || 'Not created'}</strong></div>
                <div><span>Enquiries</span><strong>{data.profile.enquiry_count}</strong></div>
                <div><span>Top categories</span><strong>{data.profile.top_categories.slice(0, 3).join(', ') || 'Add products'}</strong></div>
              </div>
              <div className="divider" />
              <div className="app-profile-edit">
                <div>
                  <span className="small muted">Goals</span>
                  <div className="app-chip-row">
                    {GOALS.map(([value, label]) => (
                      <button
                        type="button"
                        key={value}
                        className={`app-chip ${goals.includes(value) ? 'active' : ''}`}
                        onClick={() => toggleDraft(value, goalDraft, data.profile.goals, setGoalDraft)}
                      >{label}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="small muted">Buyer segments</span>
                  <div className="app-chip-row">
                    {SEGMENTS.map(([value, label]) => (
                      <button
                        type="button"
                        key={value}
                        className={`app-chip ${segments.includes(value) ? 'active' : ''}`}
                        onClick={() => toggleDraft(value, segmentDraft, data.profile.target_segments, setSegmentDraft)}
                      >{label}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="small muted">Sales channels</span>
                  <div className="app-chip-row">
                    {CHANNELS.map(([value, label]) => (
                      <button
                        type="button"
                        key={value}
                        className={`app-chip ${channels.includes(value) ? 'active' : ''}`}
                        onClick={() => toggleDraft(value, channelDraft, data.profile.sales_channels, setChannelDraft)}
                      >{label}</button>
                    ))}
                  </div>
                </div>
                <div className="row-between">
                  <span className="small muted">Recommendations update from your catalogue, orders and goals.</span>
                  <button className="btn btn-primary btn-sm" disabled={profileBusy} onClick={() => void saveProfile()}>
                    {profileBusy ? 'Updating…' : 'Update recommendations'}
                  </button>
                </div>
              </div>
              {data.profile.notes.length ? (
                <div className="app-notes">
                  {data.profile.notes.map((note) => <span key={note}>{note}</span>)}
                </div>
              ) : null}
            </div>

            <div className="section-head">
              <div>
                <span className="eyebrow">Recommended for you</span>
                <h2>Apps that close a real gap</h2>
              </div>
              <span className="small muted">Only compatible apps are shown.</span>
            </div>
            {recommendedItems.length ? (
              <div className="grid-2">
                {recommendedItems.map((item) => (
                  <AppCard
                    key={item.app.id}
                    item={item}
                    recommendation={recommendationByApp.get(item.app.id)}
                    onOpen={() => openApp(item)}
                    onQuickInstall={() => void install(item, true)}
                    busy={busy === item.app.slug}
                  />
                ))}
              </div>
            ) : (
              <div className="empty"><strong>You are covered</strong>No uninstalled app currently matches your business profile. Browse all apps or update your goals.</div>
            )}
          </div>
          <aside className="card app-side">
            <h3>How recommendations work</h3>
            <p className="small muted">MinuteWay reads your seller type, product categories, retail or wholesale model, buyer segments, channels, order history and goals. It never recommends an app that is incompatible with your business.</p>
            <div className="app-side-stat"><strong>{data.recommendations.length}</strong><span>matches now</span></div>
            <div className="app-side-stat"><strong>{data.installations.length}</strong><span>apps installed</span></div>
            <div className="app-side-stat"><strong>{data.profile.product_count}</strong><span>active products analysed</span></div>
            <button className="btn btn-ghost btn-block mt-2" onClick={() => void selectTab('all')}>Browse all apps</button>
          </aside>
        </div>
      ) : null}

      {tab === 'all' ? (
        <div className="stack">
          <div className="app-filter-bar">
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search apps, categories or outcomes…" />
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="all">All categories</option>
              {data.categories.map((item) => (
                <option key={item.slug} value={item.slug}>{item.label} ({item.app_count})</option>
              ))}
            </select>
          </div>
          <div className="app-category-strip">
            {data.categories.map((item) => (
              <button
                key={item.slug}
                className={`app-category-pill ${category === item.slug ? 'active' : ''}`}
                onClick={() => setCategory(item.slug)}
              >
                <span>{CATEGORY_ICON[item.slug] ?? '◆'}</span>
                <strong>{item.label}</strong>
                <small>{item.app_count} apps</small>
              </button>
            ))}
          </div>
          {filtered.length ? (
            <div className="grid-2">
              {filtered.map((item) => (
                <AppCard
                  key={item.app.id}
                  item={item}
                  recommendation={recommendationByApp.get(item.app.id)}
                  onOpen={() => openApp(item)}
                  onQuickInstall={() => void install(item, true)}
                  busy={busy === item.app.slug}
                />
              ))}
            </div>
          ) : <div className="empty"><strong>No apps found</strong>Try another category or search term.</div>}
        </div>
      ) : null}

      {tab === 'installed' ? (
        <div className="stack">
          {installedItems.length ? installedItems.map((item) => {
            const installation = item.installation!
            return (
              <div className="card app-installed-row" key={item.app.id}>
                <div className="app-icon" aria-hidden>{CATEGORY_ICON[item.app.category] ?? '◆'}</div>
                <div style={{ flex: 1 }}>
                  <div className="row-between">
                    <div>
                      <h3>{item.app.name}</h3>
                      <p className="small muted">{item.app.tagline}</p>
                    </div>
                    <span className={`badge ${installation.enabled ? 'badge-teal' : ''}`}>{installation.enabled ? 'Enabled' : 'Disabled'}</span>
                  </div>
                  <div className="row" style={{ gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                    <span className="badge">v{installation.installed_version || item.app.version}</span>
                    <span className="badge">{installation.subscription_status}</span>
                    {item.app.version !== installation.installed_version ? <span className="badge badge-orange">Update available</span> : null}
                    {installation.last_error ? <span className="badge badge-red">Needs attention</span> : null}
                  </div>
                  {installation.last_error ? <div className="alert alert-warning mt-2">{installation.last_error}</div> : null}
                  <div className="row mt-2" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => openApp(item)}>Configure</button>
                    <button className="btn btn-ghost btn-sm" disabled={busy === item.app.slug} onClick={() => void toggleInstallation(item, !installation.enabled)}>
                      {installation.enabled ? 'Disable' : 'Enable'}
                    </button>
                    {item.app.version !== installation.installed_version ? (
                      <button
                        className="btn btn-primary btn-sm"
                        disabled={busy === item.app.slug}
                        onClick={async () => {
                          setBusy(item.app.slug)
                          try {
                            await api.patch(`/seller/apps/${item.app.slug}/installation`, { installed_version: item.app.version })
                            await reload()
                            setMessage(`${item.app.name} updated to v${item.app.version}.`)
                          } catch (err) {
                            setActionError(err instanceof Error ? err.message : 'Could not update app')
                          } finally { setBusy('') }
                        }}
                      >Update to v{item.app.version}</button>
                    ) : null}
                    <button className="btn btn-danger btn-sm" disabled={busy === item.app.slug} onClick={() => void uninstall(item)}>Uninstall</button>
                  </div>
                </div>
              </div>
            )
          }) : <div className="empty"><strong>No apps installed</strong>Start with the recommendations on the first tab.</div>}
        </div>
      ) : null}

      {tab === 'activity' ? (
        <div className="card">
          <div className="row-between">
            <h2>App activity</h2>
            <button className="btn btn-ghost btn-sm" onClick={() => void refreshActivity()}>Refresh</button>
          </div>
          {activityLoading ? <PageLoader /> : activity.length ? (
            <div className="app-activity">
              {activity.map((event) => (
                <div key={event.id} className={`app-activity-row ${event.status === 'error' ? 'error' : ''}`}>
                  <span className="app-activity-dot" />
                  <div style={{ flex: 1 }}>
                    <div className="row-between">
                      <strong>{event.event_type.replace(/_/g, ' ')}</strong>
                      <span className="small muted">{formatDate(event.created_at)}</span>
                    </div>
                    <div className="small muted">{event.message}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : <div className="empty"><strong>No app activity yet</strong>Install an app to see installation, configuration and webhook events.</div>}
        </div>
      ) : null}

      {selected ? (
        <div className="app-drawer-backdrop" onClick={() => setSelected(null)}>
          <div className="app-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="app-drawer-head">
              <div className="app-icon large" aria-hidden>{CATEGORY_ICON[selected.app.category] ?? '◆'}</div>
              <div style={{ flex: 1 }}>
                <span className="eyebrow">{selected.app.category.replace(/-/g, ' ')}</span>
                <h2>{selected.app.name}</h2>
                <p className="muted">{selected.app.tagline}</p>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>Close</button>
            </div>
            <div className="app-drawer-body">
              <div className="row" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
                <span className="badge">{priceLabel(selected.app)}</span>
                <span className="badge">v{selected.app.version}</span>
                {selected.app.is_builtin ? <span className="badge badge-teal">MinuteWay built-in</span> : null}
                <span className={`badge ${selected.compatibility.compatible ? 'badge-teal' : 'badge-red'}`}>
                  {selected.compatibility.compatible ? `${selected.compatibility.score}% fit` : 'Not compatible'}
                </span>
              </div>
              <p>{selected.app.description}</p>
              {selected.app.benefits.length ? (
                <div>
                  <h3>What it does for you</h3>
                  <ul className="app-reasons">{selected.app.benefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>
                </div>
              ) : null}
              <div>
                <h3>Why this fits</h3>
                <ul className="app-reasons">
                  {selected.compatibility.reasons.map((reason) => <li key={reason}>{reason}</li>)}
                </ul>
                {selected.compatibility.warnings.map((warning) => <div className="alert alert-warning mt-1" key={warning}>{warning}</div>)}
              </div>
              <div>
                <h3>Permissions</h3>
                <div className="app-permission-list">
                  {selected.app.scopes.map((scope) => (
                    <label key={scope} className="row small" style={{ gap: '0.5rem' }}>
                      <input
                        type="checkbox"
                        checked={scopes.includes(scope)}
                        onChange={(event) => setScopes(event.target.checked ? [...scopes, scope] : scopes.filter((item) => item !== scope))}
                      />
                      <span><strong>{scope}</strong><div className="small muted">{selected.app.permissions_explained[scope] || 'Approved app permission.'}</div></span>
                    </label>
                  ))}
                </div>
              </div>
              {selected.app.config_schema?.fields?.length ? (
                <div>
                  <h3>Configuration</h3>
                  <div className="stack" style={{ gap: '0.6rem' }}>
                    {selected.app.config_schema.fields.map((field) => (
                      <ConfigField
                        key={field.key}
                        field={field}
                        value={config[field.key] ?? field.default ?? ''}
                        onChange={(value) => setConfig((current) => ({ ...current, [field.key]: value }))}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
              {selected.app.extension_slots.length ? (
                <div className="small muted">
                  Appears in: {selected.app.extension_slots.map((slot) => slot.replace(/_/g, ' ')).join(', ')}.
                </div>
              ) : null}
              {selected.installation ? (
                <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button className="btn btn-primary" disabled={busy === selected.app.slug} onClick={() => void saveInstallation(selected)}>Save settings</button>
                  <button className="btn btn-ghost" onClick={() => void toggleInstallation(selected, !selected.installation!.enabled)}>
                    {selected.installation.enabled ? 'Disable app' : 'Enable app'}
                  </button>
                  <button className="btn btn-danger" onClick={() => void uninstall(selected)}>Uninstall</button>
                </div>
              ) : (
                <button className="btn btn-primary" disabled={!selected.compatibility.compatible || busy === selected.app.slug} onClick={() => void install(selected)}>
                  {busy === selected.app.slug ? 'Installing…' : 'Install app'}
                </button>
              )}
              {selected.app.docs_url ? <a className="link small" href={selected.app.docs_url} target="_blank" rel="noreferrer">Developer documentation →</a> : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
