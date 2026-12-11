import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui'
import { formatDate, formatINR } from '../../lib/format'
import { enquiryTypeLabel } from '../../lib/sellerTypes'
import type { Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface AdminEnquiry {
  id: string
  number: string
  status: string
  enquiry_type: string
  buyer_type: string
  contact_name: string
  contact_email: string
  company_name: string
  seller_id: string
  business_name: string
  customer_id: string
  customer_email: string
  estimated_total_paise: number
  created_at: string
}

export default function AdminEnquiries() {
  const [status, setStatus] = useState('')
  const { data, loading, error } = useApi<Page<AdminEnquiry>>(`/admin/enquiries?page_size=50${status ? `&status=${status}` : ''}`, [status])
  return (
    <>
      <div className="page-head"><div><h1>Enquiries</h1><p>Monitor enquiry volume, seller response and possible abuse.</p></div></div>
      <div className="pill-row mb-2">
        {[['', 'All'], ['delivered_to_seller', 'Delivered'], ['viewed', 'Viewed'], ['contacted', 'Contacted'], ['quotation_sent', 'Quoted'], ['negotiation', 'Negotiation'], ['converted_externally', 'Converted'], ['closed', 'Closed'], ['cancelled', 'Cancelled'], ['spam', 'Spam']].map(([value, label]) => (
          <button key={value} className={`pill ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)}>{label}</button>
        ))}
      </div>
      <ErrorNote message={error} />
      {loading ? <PageLoader /> : data && data.items.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Enquiry</th><th>Buyer</th><th>Seller</th><th>Type</th><th>Value</th><th>Status</th><th>Created</th></tr></thead>
            <tbody>
              {data.items.map((item) => (
                <tr key={item.id}>
                  <td><Link className="link" to={`/account/enquiries/${item.id}`}>{item.number}</Link></td>
                  <td>{item.contact_name || item.customer_email}<div className="small muted">{item.company_name || item.contact_email} · {item.buyer_type}</div></td>
                  <td>{item.business_name}</td>
                  <td>{enquiryTypeLabel(item.enquiry_type)}</td>
                  <td>{formatINR(item.estimated_total_paise)}</td>
                  <td><StatusBadge status={item.status} /></td>
                  <td className="small muted">{formatDate(item.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState title="No enquiries in this view" />}
    </>
  )
}
