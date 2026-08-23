import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Sparkles, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import logoIcon from '/logo-icon.png'
import { Tooltip } from '@/components/Tooltip'

const REMEMBER_KEY = 'novivo_remembered'

// ─── Tooltip ──────────────────────────────────────────────────────────────────

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState(() => {
    try { return JSON.parse(localStorage.getItem(REMEMBER_KEY) || '{}').username || '' } catch { return '' }
  })
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [remember, setRemember] = useState(() => {
    try { return !!JSON.parse(localStorage.getItem(REMEMBER_KEY) || '{}').username } catch { return false }
  })

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!username || !password) return
    setLoading(true)
    try {
      await login(username, password)
      if (remember) {
        localStorage.setItem(REMEMBER_KEY, JSON.stringify({ username }))
      } else {
        localStorage.removeItem(REMEMBER_KEY)
      }
      navigate('/')
    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data?.detail || 'Đăng nhập thất bại'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center relative px-4 py-6 overflow-y-auto safe-area-top safe-area-bottom"
      style={{ background: 'var(--bg-primary)' }}
    >
      {/* Ambient glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="absolute -top-40 -left-40 w-96 h-96 rounded-full blur-3xl opacity-20"
          style={{ background: 'radial-gradient(circle, #7c3aed, transparent)' }}
        />
        <div
          className="absolute -bottom-40 -right-40 w-96 h-96 rounded-full blur-3xl opacity-15"
          style={{ background: 'radial-gradient(circle, #ec4899, transparent)' }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col items-center mb-7">
            <img src={logoIcon} alt="NOVIVO GENESIS" className="w-16 h-16 object-contain mb-3" />
            <p className="text-sm text-gray-400">Đăng nhập để bắt đầu sáng tạo</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide block mb-1.5">
                Tên đăng nhập
              </label>
              <input
                className="w-full px-3 py-2.5 bg-gray-950 border min-h-[44px] border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                autoFocus
                autoComplete="username"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide block mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  className="w-full px-3 py-2.5 bg-gray-950 border min-h-[44px] border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors pr-12"
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <Tooltip text={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} position="left" maxWidth={130}>
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 p-3 flex items-center justify-center text-gray-500 hover:text-white"
                  >
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </Tooltip>
              </div>
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none w-fit py-2.5 -my-2.5">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="w-4 h-4 rounded accent-purple-500 cursor-pointer shrink-0"
              />
              <span className="text-sm text-gray-400">Ghi nhớ tài khoản</span>
            </label>

            <Tooltip text="Đăng nhập vào hệ thống NOVIVO GENESIS." position="top" maxWidth={220} className="w-full">
              <button
                type="submit"
                disabled={loading || !username || !password}
                className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-4 py-3 rounded-xl font-semibold text-sm bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white transition-all disabled:opacity-60 disabled:cursor-not-allowed mt-2"
              >
                {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
              </button>
            </Tooltip>
          </form>

          <p className="text-center text-xs text-gray-500 mt-6">
            NOVIVO GENESIS · Internal Platform
          </p>
        </div>
      </motion.div>
    </div>
  )
}



