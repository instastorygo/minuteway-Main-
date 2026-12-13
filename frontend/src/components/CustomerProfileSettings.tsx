import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatDate } from '../lib/format'
import type { User } from '../lib/types'
import { ErrorNote, SuccessNote } from './ui'

export function CustomerProfileSettings() {
  const { user, refresh } = useAuth()
  const [profile, setProfile] = useState({ name: '', phone: '' })
  const [profileBusy, setProfileBusy] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileMessage, setProfileMessage] = useState('')

  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' })
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [passwordMessage, setPasswordMessage] = useState('')

  useEffect(() => {
    setProfile({ name: user?.name ?? '', phone: user?.phone ?? '' })
  }, [user?.id, user?.name, user?.phone])

  if (!user) return null

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault()
    setProfileBusy(true)
    setProfileError('')
    setProfileMessage('')
    try {
      await api.patch<User>('/auth/me', { name: profile.name.trim(), phone: profile.phone.trim() })
      await refresh()
      setProfileMessage('Profile updated')
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Could not update profile')
    } finally {
      setProfileBusy(false)
    }
  }

  async function savePassword(event: React.FormEvent) {
    event.preventDefault()
    setPasswordError('')
    setPasswordMessage('')
    if (passwords.next !== passwords.confirm) {
      setPasswordError('The new passwords do not match')
      return
    }
    setPasswordBusy(true)
    try {
      await api.post('/auth/change-password', {
        current_password: passwords.current,
        new_password: passwords.next,
      })
      setPasswords({ current: '', next: '', confirm: '' })
      setPasswordMessage('Password updated')
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Could not update password')
    } finally {
      setPasswordBusy(false)
    }
  }

  return (
    <div className="grid-2" style={{ gap: '1rem', alignItems: 'start' }}>
      <div className="card">
        <h2 style={{ fontSize: '1.15rem' }}>Profile settings</h2>
        <p className="small muted">Your name and phone are used on orders and enquiries. Delivery address is entered at checkout.</p>
        <form className="stack" onSubmit={saveProfile}>
          <div className="field">
            <label>Full name</label>
            <input required minLength={2} value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} />
          </div>
          <div className="field">
            <label>Phone</label>
            <input value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} />
          </div>
          <div className="field">
            <label>Email</label>
            <input value={user.email} disabled />
            <span className="hint">Email cannot be changed here. Contact support if you need help.</span>
          </div>
          <ErrorNote message={profileError} />
          <SuccessNote message={profileMessage} />
          <button className="btn btn-primary" type="submit" disabled={profileBusy}>
            {profileBusy ? 'Saving…' : 'Save profile'}
          </button>
        </form>
        <div className="small muted mt-1">Member since {formatDate(user.created_at)}</div>
      </div>

      <div className="card">
        <h2 style={{ fontSize: '1.15rem' }}>Change password</h2>
        <p className="small muted">Use at least 8 characters.</p>
        <form className="stack" onSubmit={savePassword}>
          <div className="field">
            <label>Current password</label>
            <input required type="password" value={passwords.current} onChange={(event) => setPasswords({ ...passwords, current: event.target.value })} />
          </div>
          <div className="field">
            <label>New password</label>
            <input required type="password" minLength={8} value={passwords.next} onChange={(event) => setPasswords({ ...passwords, next: event.target.value })} />
          </div>
          <div className="field">
            <label>Confirm new password</label>
            <input required type="password" minLength={8} value={passwords.confirm} onChange={(event) => setPasswords({ ...passwords, confirm: event.target.value })} />
          </div>
          <ErrorNote message={passwordError} />
          <SuccessNote message={passwordMessage} />
          <button className="btn btn-ghost" type="submit" disabled={passwordBusy}>
            {passwordBusy ? 'Updating…' : 'Update password'}
          </button>
        </form>
      </div>
    </div>
  )
}
