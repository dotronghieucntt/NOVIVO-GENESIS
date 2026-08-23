import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Sparkles, Eye, EyeOff, Loader2, User, Lock, AlertCircle,
  ShieldCheck, Workflow, Orbit, Check, ArrowRight,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import logoIcon from '/logo-icon.png'
import { Tooltip } from '@/components/Tooltip'

const REMEMBER_KEY = 'novivo_remembered'

// Điểm nhấn hiển thị ở cột thương hiệu (chỉ hiện từ lg trở lên)
const HIGHLIGHTS = [
  {
    icon: Orbit,
    title: 'Universe Engine',
    desc: 'Vũ trụ nội dung, nhân vật và dòng thời gian trong một hệ thống duy nhất.',
  },
  {
    icon: Workflow,
    title: 'Pipeline sản xuất',
    desc: 'Từ ý tưởng → kịch bản → sản xuất → phân phối, liền mạch trên một nền tảng.',
  },
  {
    icon: ShieldCheck,
    title: 'Hạ tầng nội bộ',
    desc: 'Dữ liệu vận hành được lưu trữ và xử lý trong hệ thống nội bộ NOVIVO.',
  },
]

// Trên thiết bị cảm ứng, autoFocus sẽ bật bàn phím ảo che mất form → chỉ focus trên desktop
const isTouchDevice =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(hover: none) and (pointer: coarse)').matches

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const [username, setUsername] = useState(() => {
    try { return JSON.parse(localStorage.getItem(REMEMBER_KEY) || '{}').username || '' } catch { return '' }
  })
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [capsLock, setCapsLock] = useState(false)
  const [remember, setRemember] = useState(() => {
    try { return !!JSON.parse(localStorage.getItem(REMEMBER_KEY) || '{}').username } catch { return false }
  })

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (loading) return
    if (!username || !password) {
      setError('Vui lòng nhập tên đăng nhập và mật khẩu.')
      return
    }
    setLoading(true)
    setError('')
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
      setError(typeof msg === 'string' ? msg : 'Đăng nhập thất bại')
    } finally {
      setLoading(false)
    }
  }

  const trackCapsLock = (e) => {
    try { setCapsLock(e.getModifierState('CapsLock')) } catch { /* trình duyệt không hỗ trợ */ }
  }

  const fade = (delay = 0) =>
    reduceMotion
      ? { initial: false }
      : {
          initial: { opacity: 0, y: 16 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] },
        }

  return (
    <div className="login-viewport relative w-full">
      {/* ─── Nền: aurora + lưới + vignette ─────────────────────────────────── */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="login-blob login-blob-a -left-[18%] -top-[22%] h-[46vw] w-[46vw] min-h-[300px] min-w-[300px] opacity-40"
          style={{ background: 'radial-gradient(circle, #7c3aed, transparent 70%)' }}
        />
        <div
          className="login-blob login-blob-b -bottom-[26%] -right-[16%] h-[44vw] w-[44vw] min-h-[280px] min-w-[280px] opacity-30"
          style={{ background: 'radial-gradient(circle, #ec4899, transparent 70%)' }}
        />
        <div
          className="login-blob login-blob-c left-[38%] top-[42%] h-[34vw] w-[34vw] min-h-[220px] min-w-[220px] opacity-20"
          style={{ background: 'radial-gradient(circle, #06b6d4, transparent 70%)' }}
        />
        <div className="login-grid-lines absolute inset-0" />
        <div className="login-vignette absolute inset-0" />
      </div>

      {/* ─── Bố cục: 1 cột trên mobile, 2 cột từ lg ────────────────────────── */}
      <div className="login-shell relative z-10 mx-auto grid w-full max-w-[1440px] grid-cols-1 lg:grid-cols-[1.05fr_minmax(0,0.95fr)]">

        {/* Cột thương hiệu — chỉ desktop */}
        <section className="relative hidden flex-col justify-between px-12 py-12 xl:px-16 xl:py-14 lg:flex">
          <motion.div {...fade(0)} className="flex items-center gap-3">
            <img src={logoIcon} alt="" className="h-10 w-10 object-contain" />
            <div className="leading-tight">
              <div className="text-primary text-[15px] font-bold tracking-[0.2em]">NOVIVO</div>
              <div className="gradient-text text-[11px] font-semibold tracking-[0.3em]">GENESIS</div>
            </div>
          </motion.div>

          <div className="max-w-[540px] py-10">
            <motion.h1
              {...fade(0.06)}
              className="text-primary text-[38px] font-bold leading-[1.14] tracking-tight xl:text-[46px]"
            >
              Vận hành cả một{' '}
              <span className="gradient-text">vũ trụ nội dung</span>{' '}
              từ một nơi duy nhất.
            </motion.h1>

            <motion.p {...fade(0.12)} className="text-secondary mt-5 text-[15px] leading-relaxed">
              NOVIVO GENESIS hợp nhất kế hoạch, kịch bản, sản xuất và phân phối —
              được dẫn dắt bởi AI, quyết định bởi con người.
            </motion.p>

            <ul className="mt-10 space-y-6">
              {HIGHLIGHTS.map((item, i) => (
                <motion.li key={item.title} {...fade(0.18 + i * 0.07)} className="flex gap-4">
                  <span
                    className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      borderColor: 'var(--border)',
                      background: 'linear-gradient(135deg, rgba(139,92,246,0.18), rgba(6,182,212,0.10))',
                      color: 'var(--brand-light)',
                    }}
                  >
                    <item.icon size={18} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-primary text-[14px] font-semibold">{item.title}</div>
                    <div className="text-secondary mt-1 text-[13px] leading-relaxed">{item.desc}</div>
                  </div>
                </motion.li>
              ))}
            </ul>
          </div>

          <motion.div {...fade(0.4)} className="text-secondary flex items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
              Hệ thống nội bộ
            </span>
            <span className="opacity-40">·</span>
            <span>© 2026 NOVIVO GENESIS</span>
          </motion.div>
        </section>

        {/* Cột form */}
        <section className="safe-area-top safe-area-bottom flex items-center justify-center px-4 py-8 sm:px-6 sm:py-10 lg:px-10">
          <motion.div {...fade(0.05)} className="w-full max-w-[420px]">

            {/* Header thương hiệu — chỉ mobile/tablet */}
            <div className="mb-7 flex flex-col items-center text-center lg:hidden">
              <div className="login-orb mb-4 h-[76px] w-[76px]">
                <img src={logoIcon} alt="NOVIVO GENESIS" className="h-12 w-12 object-contain" />
              </div>
              <h1 className="text-primary text-xl font-bold tracking-tight sm:text-2xl">
                NOVIVO <span className="gradient-text">GENESIS</span>
              </h1>
              <p className="text-secondary mt-1.5 text-[13px]">
                Nền tảng nội dung AI nội bộ
              </p>
            </div>

            <div className="login-card p-5 sm:p-7">
              <div className="mb-5 sm:mb-6">
                <h2 className="text-primary text-[19px] font-semibold tracking-tight sm:text-xl">
                  Chào mừng trở lại
                </h2>
                <p className="text-secondary mt-1 text-[13px]">
                  Đăng nhập để bắt đầu sáng tạo.
                </p>
              </div>

              {/* Báo lỗi ngay trong form, không cần chờ toast */}
              {error && (
                <motion.div
                  role="alert"
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={reduceMotion ? false : { opacity: 1, x: [0, -7, 6, -4, 3, 0] }}
                  transition={{ duration: 0.4 }}
                  className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-[13px] leading-relaxed text-rose-300"
                >
                  <AlertCircle size={16} className="mt-px shrink-0" />
                  <span className="min-w-0 break-words">{error}</span>
                </motion.div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {/* Tên đăng nhập */}
                <div>
                  <label
                    htmlFor="login-username"
                    className="text-secondary mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.1em]"
                  >
                    Tên đăng nhập
                  </label>
                  <div className="login-field" data-invalid={Boolean(error) && !username ? 'true' : 'false'}>
                    <span className="login-field-icon pointer-events-none flex h-12 w-11 shrink-0 items-center justify-center">
                      <User size={16} />
                    </span>
                    <input
                      id="login-username"
                      className="login-input pr-3.5"
                      value={username}
                      onChange={(e) => { setUsername(e.target.value); if (error) setError('') }}
                      placeholder="admin"
                      autoFocus={!isTouchDevice}
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="next"
                      disabled={loading}
                    />
                  </div>
                </div>

                {/* Mật khẩu */}
                <div>
                  <label
                    htmlFor="login-password"
                    className="text-secondary mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.1em]"
                  >
                    Mật khẩu
                  </label>
                  <div className="login-field" data-invalid={Boolean(error) && !password ? 'true' : 'false'}>
                    <span className="login-field-icon pointer-events-none flex h-12 w-11 shrink-0 items-center justify-center">
                      <Lock size={16} />
                    </span>
                    <input
                      id="login-password"
                      className="login-input pr-1"
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); if (error) setError('') }}
                      onKeyUp={trackCapsLock}
                      onKeyDown={trackCapsLock}
                      onBlur={() => setCapsLock(false)}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      enterKeyHint="go"
                      disabled={loading}
                    />
                    <Tooltip text={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} position="top" maxWidth={130}>
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        aria-pressed={showPw}
                        className="login-eye-btn mr-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"
                      >
                        {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </Tooltip>
                  </div>

                  {capsLock && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-amber-400/90">
                      <AlertCircle size={13} className="shrink-0" />
                      Caps Lock đang bật
                    </p>
                  )}
                </div>

                {/* Ghi nhớ + trợ giúp */}
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-0.5">
                  <label className="flex cursor-pointer select-none items-center gap-2.5 py-2 -my-2 whitespace-nowrap">
                    <span className="login-check">
                      <input
                        type="checkbox"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                      />
                      <span className="login-check-box">
                        <Check size={12} strokeWidth={3.5} />
                      </span>
                    </span>
                    <span className="text-secondary text-[12.5px] sm:text-[13px]">Ghi nhớ tài khoản</span>
                  </label>

                  <Tooltip text="Quản trị viên hệ thống sẽ đặt lại mật khẩu cho bạn." position="top" maxWidth={210}>
                    <button
                      type="button"
                      onClick={() => toast('Liên hệ quản trị viên hệ thống để đặt lại mật khẩu.', { icon: '🔑' })}
                      className="login-link py-2 -my-2 whitespace-nowrap text-[12.5px] sm:text-[13px]"
                    >
                      Quên mật khẩu?
                    </button>
                  </Tooltip>
                </div>

                {/* Nút đăng nhập */}
                <Tooltip text="Đăng nhập vào hệ thống NOVIVO GENESIS." position="top" maxWidth={220} className="w-full">
                  <button
                    type="submit"
                    disabled={loading}
                    className="login-submit mt-1 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-[15px] font-semibold text-white"
                  >
                    <span className="login-submit-shine" />
                    {loading ? (
                      <>
                        <Loader2 size={17} className="animate-spin" />
                        Đang đăng nhập...
                      </>
                    ) : (
                      <>
                        <Sparkles size={17} />
                        Đăng nhập
                        <ArrowRight size={16} className="opacity-70" />
                      </>
                    )}
                  </button>
                </Tooltip>
              </form>

              <div className="mt-6 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
                <p className="text-secondary flex items-center justify-center gap-1.5 text-[11px]">
                  <ShieldCheck size={12} className="shrink-0" />
                  Kết nối nội bộ được bảo vệ
                </p>
                <p className="text-secondary mt-1 text-center text-[10px] tracking-wide opacity-70">
                  NOVIVO GENESIS · Internal Platform
                </p>
              </div>
            </div>

            {/* Footer mobile */}
            <p className="text-secondary mt-6 text-center text-[11px] lg:hidden">
              © 2026 NOVIVO GENESIS
            </p>
          </motion.div>
        </section>
      </div>
    </div>
  )
}
