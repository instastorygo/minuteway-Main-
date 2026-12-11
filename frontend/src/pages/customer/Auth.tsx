import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ErrorNote } from '../../components/ui'
import { useAuth } from '../../lib/auth'

export default function Auth() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { user, login, register, logout } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>(params.get('mode') === 'register' ? 'register' : 'login')
  const [role, setRole] = useState<'customer' | 'seller'>(params.get('role') === 'seller' ? 'seller' : 'customer')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({
    email: '',
    password: '',
    name: '',
    phone: '',
    business_name: '',
    seller_type: 'retailer',
    city: '',
  })

  function update(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      if (mode === 'login') {
        const account = await login(form.email, form.password)
        const requested = params.get('next') || ''
        const next = requested.startsWith('/') && !requested.startsWith('//') ? requested : ''
        navigate(next || (account.role === 'admin' ? '/admin' : account.role === 'developer' ? '/developer' : account.role === 'seller' ? '/seller' : '/'))
      } else {
        const account = await register({
          email: form.email,
          password: form.password,
          name: form.name,
          phone: form.phone,
          role,
          business_name: role === 'seller' ? form.business_name : '',
          seller_type: form.seller_type,
          city: form.city,
        })
        navigate(role === 'seller' ? '/seller' : params.get('next') || '/')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in')
    } finally {
      setSubmitting(false)
    }
  }

  if (user) {
    return (
      <div className="container section" style={{ maxWidth: 640 }}>
        <div className="card card-lg">
          <h1>You are signed in</h1>
          <p className="muted">Signed in as {user.email} ({user.role}).</p>
          <div className="row">
            {user.role === 'seller' ? (
              <Link className="btn btn-primary" to="/seller">Seller dashboard</Link>
            ) : user.role === 'admin' ? (
              <Link className="btn btn-primary" to="/admin">Admin</Link>
            ) : user.role === 'developer' ? (
              <Link className="btn btn-primary" to="/developer">Developer</Link>
            ) : (
              <Link className="btn btn-primary" to="/account/enquiries">My enquiries</Link>
            )}
            <Link className="btn btn-ghost" to="/discover">Discover products</Link>
            <button className="btn btn-ghost" onClick={() => void logout()}>Sign out</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="container section" style={{ maxWidth: 980 }}>
      <div className="split">
        <div className="card card-lg">
          <div className="tabs">
            <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Sign in</button>
            <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Create account</button>
          </div>
          <form className="stack" onSubmit={submit}>
            {mode === 'register' ? (
              <>
                <div className="row">
                  <button type="button" className={`pill ${role === 'customer' ? 'active' : ''}`} onClick={() => setRole('customer')}>
                    I am a buyer
                  </button>
                  <button type="button" className={`pill ${role === 'seller' ? 'active' : ''}`} onClick={() => setRole('seller')}>
                    I am a seller
                  </button>
                </div>
                <div className="field">
                  <label>Your name</label>
                  <input required value={form.name} onChange={(event) => update('name', event.target.value)} />
                </div>
                <div className="field">
                  <label>Phone</label>
                  <input value={form.phone} onChange={(event) => update('phone', event.target.value)} />
                </div>
                {role === 'seller' ? (
                  <>
                    <div className="field">
                      <label>Business name</label>
                      <input required value={form.business_name} onChange={(event) => update('business_name', event.target.value)} />
                    </div>
                    <div className="row">
                      <div className="field grow">
                        <label>Business type</label>
                        <select value={form.seller_type} onChange={(event) => update('seller_type', event.target.value)}>
                          <option value="retailer">Retailer</option>
                          <option value="wholesaler">Wholesaler</option>
                          <option value="manufacturer">Manufacturer</option>
                          <option value="artisan">Artisan</option>
                          <option value="service">Service provider</option>
                        </select>
                      </div>
                      <div className="field grow">
                        <label>City</label>
                        <input required value={form.city} onChange={(event) => update('city', event.target.value)} />
                      </div>
                    </div>
                  </>
                ) : null}
              </>
            ) : null}
            <div className="field">
              <label>Email</label>
              <input required type="email" value={form.email} onChange={(event) => update('email', event.target.value)} />
            </div>
            <div className="field">
              <label>Password</label>
              <input required type="password" minLength={8} value={form.password} onChange={(event) => update('password', event.target.value)} />
              {mode === 'register' ? <span className="hint">At least 8 characters.</span> : null}
            </div>
            <ErrorNote message={error} />
            <button className="btn btn-primary btn-block" disabled={submitting} type="submit">
              {submitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
            <div className="small muted center">
              {mode === 'login' ? (
                <>New to MinuteWay? <button type="button" className="link" onClick={() => setMode('register')}>Create an account</button></>
              ) : (
                <>Already have an account? <button type="button" className="link" onClick={() => setMode('login')}>Sign in</button></>
              )}
            </div>
          </form>
        </div>
        <div className="card card-dark card-lg">
          <div className="eyebrow" style={{ color: '#ffb27a' }}>Why MinuteWay</div>
          <h2 style={{ color: 'white' }}>One account. Every business conversation.</h2>
          <div className="stack mt-2">
            {[
              ['Structured enquiries', 'Quantities, variants and price snapshots are preserved.'],
              ['Seller-only visibility', 'Each seller sees only their own enquiry.'],
              ['Trust signals', 'Verification, response history and moderation records.'],
              ['No payment risk', 'MinuteWay never collects payment or forces checkout.'],
            ].map(([title, body]) => (
              <div key={title}>
                <div style={{ fontWeight: 750, color: 'white' }}>{title}</div>
                <div className="small" style={{ color: '#cbd5e1' }}>{body}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
