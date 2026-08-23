import { createContext, useContext, useEffect, useState } from 'react'
import { authApi, goToLogin } from '@/lib/api'

const AuthContext = createContext(null)

// Normalize user object from NOVIVO GENESIS API response
function extractUser(data) {
  return data?.user || data?.data?.user || data?.data || data
}

function extractToken(data) {
  return data?.token || data?.access_token || data?.data?.token || data?.data?.access_token
}

function isExpiredJwt(token) {
  try {
    const [, payload] = token.split('.')
    if (!payload) return false
    const data = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
    return typeof data.exp === 'number' && data.exp * 1000 <= Date.now()
  } catch {
    return false
  }
}

// Gộp company_tier + permissions từ local shadow user (NOVIVO GENESIS vẫn là nguồn role/full_name/email)
// Nếu backend offline → giữ nguyên NOVIVO GENESIS user (fallback permissive)
async function enrichUser(novivoUser) {
  if (!novivoUser) return novivoUser
  try {
    const res = await authApi.localMe()
    const local = res.data || {}
    return {
      ...novivoUser,
      company_tier: local.company_tier ?? novivoUser.company_tier ?? 4,
      permissions: local.permissions ?? novivoUser.permissions,
    }
  } catch {
    return { ...novivoUser, company_tier: novivoUser.company_tier ?? 4 }
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token || isExpiredJwt(token)) {
      if (token) localStorage.removeItem('token')
      setLoading(false)
      return
    }

    // AbortController prevents duplicate requests in React StrictMode
    // (StrictMode mounts → unmounts → remounts in dev; abort cancels the first call)
    const controller = new AbortController()
    let active = true

    authApi.me({ signal: controller.signal })
      .then(async (res) => { if (active) setUser(await enrichUser(extractUser(res.data))) })
      .catch((err) => {
        if (!active || err.code === 'ERR_CANCELED') return
        localStorage.removeItem('token')
        // Only redirect if it's actually a 401 (expired), not a network error
        if (err.response?.status === 401) goToLogin()
        else setLoading(false)
      })
      .finally(() => { if (active) setLoading(false) })

    return () => {
      active = false
      controller.abort()
    }
  }, [])

  const login = async (username, password) => {
    const res = await authApi.login(username, password)
    const token = extractToken(res.data)
    if (!token) throw new Error('Không nhận được token từ server')
    localStorage.setItem('token', token)
    const me = await authApi.me()
    const userData = await enrichUser(extractUser(me.data))
    setUser(userData)
    return userData
  }

  const logout = () => {
    localStorage.removeItem('token')
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  // Return safe fallback during HMR / before AuthProvider mounts
  if (!ctx) return { user: null, loading: true, login: async () => {}, logout: () => {} }
  return ctx
}
