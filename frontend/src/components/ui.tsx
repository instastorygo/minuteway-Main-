import { Link } from 'react-router-dom'
import { formatDate, initials, titleCase } from '../lib/format'
import type { Seller } from '../lib/types'

export function Spinner({ dark = false }: { dark?: boolean }) {
  return <span className={dark ? 'spinner spinner-dark' : 'spinner'} aria-label="Loading" />
}

export function PageLoader() {
  return (
    <div className="empty">
      <Spinner dark />
      <div className="mt-1">Loading…</div>
    </div>
  )
}

export function ErrorNote({ message }: { message?: string | null }) {
  if (!message) return null
  return <div className="alert alert-error">{message}</div>
}

export function SuccessNote({ message }: { message?: string | null }) {
  if (!message) return null
  return <div className="alert alert-success">{message}</div>
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string
  children?: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}

const statusClass: Record<string, string> = {
  active: 'badge-green',
  verified: 'badge-green',
  approved: 'badge-green',
  paid: 'badge-green',
  quotation_sent: 'badge-teal',
  quoted: 'badge-teal',
  open: 'badge-teal',
  sent: 'badge-navy',
  awarded: 'badge-green',
  withdrawn: 'badge',
  contacted: 'badge-teal',
  responded: 'badge-teal',
  negotiation: 'badge-amber',
  converted_externally: 'badge-green',
  delivered_to_seller: 'badge-amber',
  viewed: 'badge-navy',
  submitted: 'badge-amber',
  draft: 'badge',
  pending: 'badge-amber',
  under_review: 'badge-amber',
  unverified: 'badge',
  rejected: 'badge-red',
  suspended: 'badge-red',
  cancelled: 'badge-red',
  spam: 'badge-red',
  closed: 'badge',
  archived: 'badge',
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${statusClass[status] ?? 'badge'}`}>{titleCase(status)}</span>
}

export function VerifiedBadge({ seller }: { seller?: Seller | null }) {
  if (!seller) return null
  if (seller.verification_status === 'verified') {
    return <span className="verified small">✓ Verified business</span>
  }
  if (seller.verification_status === 'pending') {
    return <span className="badge badge-amber">Verification pending</span>
  }
  return null
}

export function Avatar({ name, src, large = false }: { name: string; src?: string; large?: boolean }) {
  return (
    <div className={large ? 'avatar avatar-lg' : 'avatar'}>
      {src ? <img src={src} alt={name} /> : initials(name)}
    </div>
  )
}

export function Pagination({
  page,
  pages,
  onChange,
}: {
  page: number
  pages: number
  onChange: (page: number) => void
}) {
  if (pages <= 1) return null
  return (
    <div className="row" style={{ justifyContent: 'center', marginTop: '1.5rem' }}>
      <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </button>
      <span className="small muted">
        Page {page} of {pages}
      </span>
      <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next
      </button>
    </div>
  )
}

export function StatCard({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="stat-card">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {hint ? <div className="delta">{hint}</div> : null}
    </div>
  )
}

export function MetaRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="row-between" style={{ borderBottom: '1px solid #f1f5f9', padding: '0.55rem 0' }}>
      <span className="small muted">{label}</span>
      <span style={{ fontWeight: 650 }}>{value}</span>
    </div>
  )
}

export function DateText({ value }: { value?: string | null }) {
  return <span title={value ?? ''}>{formatDate(value)}</span>
}

export function BackLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="small link">
      ← {children}
    </Link>
  )
}
