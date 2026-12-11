import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from './api'
import type { Seller, User } from './types'

interface AuthContextValue {
  user: User | null
  seller: Seller | null
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  register: (payload: Record<string, unknown>) => Promise<User>
  logout: () => Promise<void>
  refresh: () => Promise<void>
  setSeller: (seller: Seller | null) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [seller, setSeller] = useState<Seller | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const data = await api.get<{ user: User; seller: Seller | null }>('/auth/me')
      setUser(data.user)
      setSeller(data.seller)
    } catch {
      setUser(null)
      setSeller(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const login = useCallback(async (email: string, password: string) => {
    const data = await api.post<{ user: User }>('/auth/login', { email, password })
    await refresh()
    return data.user
  }, [refresh])

  const register = useCallback(async (payload: Record<string, unknown>) => {
    const data = await api.post<{ user: User }>('/auth/register', payload)
    await refresh()
    return data.user
  }, [refresh])

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      setUser(null)
      setSeller(null)
    }
  }, [])

  const value = useMemo(
    () => ({ user, seller, loading, login, register, logout, refresh, setSeller }),
    [user, seller, loading, login, register, logout, refresh],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
