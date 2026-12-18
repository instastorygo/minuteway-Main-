import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Avatar, ErrorNote, PageLoader } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import type { PublicWebsite } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function SiteLogin() {
  const { slug } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { user, login, register, logout, loading } = useAuth()
  const { data, loading: siteLoading, error } = useApi<PublicWebsite>(slug ? `/public/sites/${slug}` : null)
  const [mode, setMode] = useState<'login' | 'register'>(params.get('mode') === 'register' ? 'register' : 'login')
  const [form, setForm] = useState({ email: '', password: '', name: '', phone: '' })
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const requestedNext = params.get('next') || (slug ? `/site/${slug}` : '/')
  const next = requestedNext.startsWith('/') && !requestedNext.startsWith('//') ? requestedNext : (slug ? `/site/${slug}` : '/')

  useEffect(() => {
    if (!user) return
    if (user.role === 'seller' && slug && !busy) navigate(`/site/${slug}/admin`, { replace: true })
    else if (user.role === 'customer') navigate(next, { replace: true })
  }, [busy, navigate, next, slug, user])

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setFormError('')
    setBusy(true)
    try {
      if (mode === 'login') {
        const account = await login(form.email, form.password)
        if (account.role !== 'customer') {
          await logout()
          setFormError('This is the customer sign-in. Use Website admin from your seller dashboard.')
          return
        }
        navigate(next)
      } else {
        await register({
          email: form.email,
          password: form.password,
          name: form.name,
          phone: form.phone,
          role: 'customer',
        })
        navigate(next)
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not sign in')
    } finally {
      setBusy(false)
    }
  }

  if (loading || siteLoading) return <div className="container section"><PageLoader /></div>
  if (error || !data) return <div className="container section"><ErrorNote message={error ?? 'Website not found'} /></div>

  const { website, seller } = data
  const primary = website.theme?.primary_color || '#143c6b'

  if (user) {
    return (
      <div className="container section" style={{ maxWidth: 620 }}>
        <div className="card card-lg">
          <div className="eyebrow">{website.name}</div>
          <h1>{user.role === 'seller' ? 'Seller account signed in' : 'You are signed in'}</h1>
          <p className="muted">Signed in as {user.email}.</p>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {user.role === 'seller' ? (
              <Link className="btn btn-primary" to={`/site/${website.slug}/admin`}>Open website admin</Link>
            ) : (
              <Link className="btn btn-primary" to={next}>Continue</Link>
            )}
            <Link className="btn btn-ghost" to={`/site/${website.slug}`}>Back to website</Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="container section" style={{ maxWidth: 620 }}>
      <div className="card card-lg">
        <div className="row" style={{ gap: '0.75rem', alignItems: 'center' }}>
          <Avatar name={website.name} src={website.logo_path || seller.logo_path} />
          <div>
            <div className="eyebrow">Secure checkout</div>
            <h1 style={{ margin: 0, fontSize: '1.7rem' }}>Sign in to buy from {website.name}</h1>
          </div>
        </div>
        <p className="muted">
          Create a customer account on this website so your order, tracking updates and support history stay in one place.
          Payment and delivery are handled by {seller.business_name}, not by MinuteWay.
        </p>

        <div className="tabs">
          <button className={mode === 'login' ? 'active' : ''} type="button" onClick={() => setMode('login')}>Sign in</button>
          <button className={mode === 'register' ? 'active' : ''} type="button" onClick={() => setMode('register')}>Create customer account</button>
        </div>

        <form className="stack" onSubmit={submit}>
          {mode === 'register' ? (
            <>
              <div className="field"><label>Your name</label><input required value={form.name} onChange={(event) => update('name', event.target.value)} /></div>
              <div className="field"><label>Phone</label><input value={form.phone} onChange={(event) => update('phone', event.target.value)} /></div>
            </>
          ) : null}
          <div className="field"><label>Email</label><input required type="email" value={form.email} onChange={(event) => update('email', event.target.value)} /></div>
          <div className="field">
            <label>Password</label>
            <input required type="password" minLength={8} value={form.password} onChange={(event) => update('password', event.target.value)} />
            {mode === 'register' ? <span className="hint">At least 8 characters.</span> : null}
          </div>
          <ErrorNote message={formError} />
          <button className="btn btn-primary btn-block" style={{ background: primary }} disabled={busy} type="submit">
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in and continue' : 'Create account and continue'}
          </button>
        </form>

      </div>
    </div>
  )
}
