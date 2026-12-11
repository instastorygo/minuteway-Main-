import { useState } from 'react'
import { ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import type { Page } from '../../lib/types'
import { titleCase } from '../../lib/format'
import { useApi } from '../../lib/useApi'

interface AdminSeller {
  id: string
  slug: string
  business_name: string
  owner_name: string
  seller_type: string
  city: string
  verification_status: string
  status: string
  total_enquiries: number
  response_rate: number
  product_count: number
  website_slug: string
  website_url: string
  website_status: string
  website_mode: string
  website_checkout_label: string
  open_reports: number
  plan: string
  is_sponsored: boolean
  created_at: string
}

export default function AdminSellers() {
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const { data, loading, error, reload } = useApi<Page<AdminSeller>>(
    `/admin/sellers?page_size=50${status ? `&status=${status}` : ''}${search ? `&q=${encodeURIComponent(search)}` : ''}`,
    [status, search],
  )
  const [actionError, setActionError] = useState('')

  async function setPlan(seller: AdminSeller, plan: string, is_sponsored: boolean) {
    setActionError('')
    try {
      await api.post(`/admin/sellers/${seller.id}/plan`, { plan, is_sponsored })
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update seller plan')
    }
  }

  async function setSellerStatus(seller: AdminSeller, next: 'active' | 'suspended') {
    const reason = next === 'suspended' ? prompt('Reason for suspension') ?? '' : 'Reactivated'
    if (next === 'suspended' && reason === null) return
    try {
      await api.post(`/admin/sellers/${seller.id}/status`, { status: next, reason })
      await reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update seller')
    }
  }

  return (
    <>
      <div className="page-head"><div><h1>Sellers</h1><p>Review shops, verification state and enforcement history.</p></div></div>
      <div className="row mb-2">
        <form className="row grow" onSubmit={(event) => { event.preventDefault(); setSearch(q) }}>
          <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search business, city or slug" style={{ border: '1px solid var(--light-grey)', borderRadius: 10, padding: '0.65rem 0.85rem', flex: 1 }} />
          <button className="btn btn-primary btn-sm">Search</button>
        </form>
      </div>
      <div className="pill-row mb-2">
        {[['', 'All'], ['active', 'Active'], ['suspended', 'Suspended'], ['pending', 'Pending']].map(([value, label]) => (
          <button key={value} className={`pill ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)}>{label}</button>
        ))}
      </div>
      <ErrorNote message={error || actionError} />
      {loading ? <PageLoader /> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Business</th><th>Type</th><th>City</th><th>Verification</th><th>Status</th><th>Shop</th><th>Plan</th><th>Products</th><th>Reports</th><th></th></tr></thead>
            <tbody>
              {(data?.items ?? []).map((seller) => (
                <tr key={seller.id}>
                  <td>{seller.business_name}<div className="small muted">{seller.owner_name} · {seller.slug}</div></td>
                  <td>{titleCase(seller.seller_type)}</td>
                  <td>{seller.city}</td>
                  <td><StatusBadge status={seller.verification_status} /></td>
                  <td><StatusBadge status={seller.status} /></td>
                  <td>
                    {seller.website_slug ? (
                      <>
                        <StatusBadge status={seller.website_status} />
                        <div className="small muted">/site/{seller.website_slug}</div>
                        <div className="small muted">{seller.website_checkout_label || seller.website_mode}</div>
                      </>
                    ) : seller.website_url ? (
                      <>
                        <span className="badge badge-amber">External</span>
                        <div className="small muted" style={{ wordBreak: 'break-all' }}>{seller.website_url}</div>
                      </>
                    ) : (
                      <span className="small muted">No shop</span>
                    )}
                  </td>
                  <td>
                    <div className="row">
                      <span className="badge">{seller.plan || 'free'}</span>
                      {seller.is_sponsored ? <span className="badge badge-amber">Sponsored</span> : null}
                    </div>
                  </td>
                  <td>{seller.product_count}</td>
                  <td>{seller.open_reports > 0 ? <span className="badge badge-red">{seller.open_reports}</span> : '0'}</td>
                  <td>
                    <div className="row">
                      <button className="btn btn-ghost btn-sm" onClick={() => void setPlan(seller, seller.plan === 'premium' ? 'free' : 'premium', seller.is_sponsored)}>{seller.plan === 'premium' ? 'Downgrade' : 'Premium'}</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => void setPlan(seller, seller.plan, !seller.is_sponsored)}>{seller.is_sponsored ? 'Unsponsor' : 'Sponsor'}</button>
                      {seller.status === 'suspended' ? (
                        <button className="btn btn-ghost btn-sm" onClick={() => void setSellerStatus(seller, 'active')}>Reactivate</button>
                      ) : (
                        <button className="btn btn-ghost btn-sm" onClick={() => void setSellerStatus(seller, 'suspended')}>Suspend</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
