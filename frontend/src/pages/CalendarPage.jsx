/**
 * CalendarPage — Lịch Vũ Trụ (Universe Calendar)
 * Xương sống của toàn bộ hành trình sáng tạo nội dung.
 *
 * 5 Tab:
 *  1. Tổng Quan    — tiến độ, mốc tiếp theo, sự kiện sắp tới, context/block agent
 *  2. Khai Sinh & Đích — Tầng 1+2: điểm bắt đầu + điểm kết thúc
 *  3. Các Mốc     — Tầng 3: timeline milestones + "Đạt Mốc"
 *  4. Lịch Tuần   — Tầng 4: weekly plans
 *  5. Sự Kiện     — Tầng 5: special events
 */
import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Calendar, Globe, Zap, Star, ChevronDown, ChevronRight,
  Plus, Trash2, Edit3, CheckCircle2, AlertTriangle,
  Sparkles, Loader2, RefreshCw, Send, Flag, Target,
  TrendingUp, Flame, X, Save, Eye, Info, Code2,
  Clipboard, ClipboardCheck,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { calendarApi, universeApi } from '@/lib/api'
import { Tooltip } from '@/components/Tooltip'
import { BTN_AMBER, BTN_GHOST, LABEL } from '@/lib/uiTokens'

// ─── Style tokens — INPUT/TEXTAREA/SELECT giữ local (amber focus) ─────────────
const INPUT    = 'w-full px-3 py-2 min-h-[40px] bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-amber-500/50 transition-colors'
const TEXTAREA = `${INPUT} resize-none`
const SELECT   = `${INPUT} cursor-pointer`

// ─── Configs ──────────────────────────────────────────────────────────────────
const STATUS_CONFIG = {
  upcoming:    { label: 'Sắp đến',  color: 'text-blue-400',   bg: 'bg-blue-500/10',   border: 'border-blue-500/30' },
  approaching: { label: 'Gần đến',  color: 'text-amber-400',  bg: 'bg-amber-500/10',  border: 'border-amber-500/30' },
  reached:     { label: 'Đã đạt',   color: 'text-green-400',  bg: 'bg-green-500/10',  border: 'border-green-500/30' },
  overdue:     { label: 'Quá hạn',  color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/30' },
}

const EVENT_TYPE_CONFIG = {
  le_khai_mac:          { label: 'Khai Mạc',       color: 'text-emerald-400', bg: 'bg-emerald-500/10',  border: 'border-emerald-500/30' },
  ky_niem:              { label: 'Kỷ Niệm',        color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-amber-500/30' },
  bien_co_lon:          { label: 'Biến Cố Lớn',    color: 'text-red-400',     bg: 'bg-red-500/10',     border: 'border-red-500/30' },
  tiet_lo_bi_mat:       { label: 'Tiết Lộ Bí Mật', color: 'text-violet-400',  bg: 'bg-violet-500/10',  border: 'border-violet-500/30' },
  ket_thuc_va_tai_sinh: { label: 'Kết & Tái Sinh',  color: 'text-pink-400',    bg: 'bg-pink-500/10',    border: 'border-pink-500/30' },
  viral_spike:          { label: 'Viral Spike',     color: 'text-orange-400',  bg: 'bg-orange-500/10',  border: 'border-orange-500/30' },
  custom:               { label: 'Tuỳ Chỉnh',      color: 'text-gray-400',    bg: 'bg-gray-800/50',    border: 'border-gray-700' },
}

const TABS = [
  { id: 'dashboard',  label: 'Tổng Quan',         icon: TrendingUp, tooltip: 'Dashboard: tiến độ hành trình, mốc tiếp theo, sự kiện sắp tới và context cho Agent AI' },
  { id: 'birth',      label: 'Khai Sinh & Đích',  icon: Globe,      tooltip: 'Tầng 1+2: Điểm bắt đầu (Khai Sinh) và điểm kết thúc lý tưởng (Đích Đến) của Vũ Trụ' },
  { id: 'milestones', label: 'Các Mốc',           icon: Flag,       tooltip: 'Tầng 3: Timeline các cột mốc quan trọng trong hành trình Vũ Trụ' },
  { id: 'weekly',     label: 'Lịch Tuần',         icon: Calendar,   tooltip: 'Tầng 4: Lịch tuần chi tiết — chủ đề, sự kiện, hạt gieo từng tuần sản xuất' },
  { id: 'events',     label: 'Sự Kiện Đặc Biệt',  icon: Star,       tooltip: 'Tầng 5: Các sự kiện đặc biệt có kế hoạch — khai mạc, tiết lộ bí mật, viral spike...' },
]

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-amber-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-amber-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-amber-600 hover:bg-amber-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Progress bar ─────────────────────────────────────────────────────────────
function ProgressBar({ current, max }) {
  const pct = max > 0 ? Math.min(100, Math.round((current / max) * 100)) : 0
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs text-gray-400">
        <span>Tập {current} / {max}</span>
        <span className="font-mono">{pct}%</span>
      </div>
      <div className="h-2.5 bg-gray-800 rounded-full overflow-hidden">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400"
          initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: 'easeOut' }}
        />
      </div>
    </div>
  )
}

// ─── Field wrapper ────────────────────────────────────────────────────────────
function Field({ label, tooltip, hint, children }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline gap-1.5">
        <Tooltip text={tooltip} position="right" maxWidth={260}>
          <label className={LABEL + (tooltip ? ' cursor-help' : '')}>{label}</label>
        </Tooltip>
        {hint && <span className="text-xs text-gray-700">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

// ─── Dashboard Tab ────────────────────────────────────────────────────────────
function DashboardTab({ data, uid }) {
  const [mode, setMode]           = useState(null)
  const [payload, setPayload]     = useState(null)
  const [loadingView, setLoading] = useState(false)
  const [copied, setCopied]       = useState(false)

  const { calendar, milestones = [], special_events = [], weekly_plans = [], current_ep } = data
  const tap_den_dich = calendar.tap_den_dich || 0
  const nextMs       = milestones.find(m => m.status === 'approaching' || m.status === 'upcoming')
  const overdueMs    = milestones.filter(m => m.status === 'overdue')
  const currentWeek  = weekly_plans.find(w => w.tap_bat_dau <= current_ep && w.tap_ket_thuc >= current_ep)
  const soonEvents   = special_events
    .filter(e => !e.is_complete && e.tap > current_ep && (e.tap - current_ep) <= 20)
    .sort((a, b) => a.tap - b.tap)

  // Journey stats
  const ngayKhaiSinh = calendar.ngay_khai_sinh ? new Date(calendar.ngay_khai_sinh) : null
  const ngayDenDich  = calendar.ngay_den_dich  ? new Date(calendar.ngay_den_dich)  : null
  const today        = new Date()
  const daysElapsed  = ngayKhaiSinh ? Math.floor((today - ngayKhaiSinh) / 86400000) : null
  const daysLeft     = ngayDenDich  ? Math.floor((ngayDenDich - today)  / 86400000) : null
  const epsLeft      = tap_den_dich > 0 ? tap_den_dich - current_ep : null
  const paceNeeded   = (daysLeft > 0 && epsLeft > 0) ? (epsLeft / Math.max(1, daysLeft / 7)).toFixed(1) : null

  const handleCopy = () => {
    if (!payload) return
    const text = mode === 'block' ? payload : JSON.stringify(payload, null, 2)
    navigator.clipboard.writeText(text)
      .then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
      .catch(() => toast.error('Không copy được'))
  }

  const loadView = async (viewMode) => {
    setLoading(true); setPayload(null)
    try {
      if (viewMode === 'context') {
        const r = await calendarApi.getContext(uid)
        setPayload(r.data)
      } else {
        const r = await calendarApi.getBlock(uid)
        setPayload(r.data.block)
      }
      setMode(viewMode)
    } catch { toast.error('Không tải được') }
    finally { setLoading(false) }
  }

  return (
    <div className="space-y-3">
      {/* Journey progress */}
      <div className="p-4 rounded-2xl bg-gray-900 border border-gray-800">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <TrendingUp size={14} className="text-amber-400 shrink-0" />
            <span className="text-sm font-semibold text-gray-200 truncate">Tiến Độ Hành Trình</span>
          </div>
          <Tooltip text="Tập hiện tại / tổng số tập đến đích. Được tính từ số Episode đã có trong vũ trụ." maxWidth={260}>
            <span className="text-xs text-gray-500 cursor-help">Tập {current_ep} / {tap_den_dich || '?'}</span>
          </Tooltip>
        </div>
        {tap_den_dich > 0
          ? <ProgressBar current={current_ep} max={tap_den_dich} />
          : <p className="text-sm text-gray-600 italic">Chưa cài đặt Đích Đến — vào tab "Khai Sinh & Đích" để bắt đầu.</p>
        }
        {(daysElapsed !== null || daysLeft !== null || paceNeeded) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-3">
            {daysElapsed !== null && (
              <Tooltip text="Số ngày kể từ ngày Khai Sinh vũ trụ" position="bottom" maxWidth={200} className="w-full h-full">
                <div className="p-2.5 rounded-xl bg-gray-800/50 border border-gray-800 cursor-default text-center w-full">
                  <p className="text-lg font-bold text-amber-400">{daysElapsed}</p>
                  <p className="text-xs text-gray-600">ngày đã đi</p>
                </div>
              </Tooltip>
            )}
            {daysLeft !== null && (
              <Tooltip text="Số ngày còn lại đến Ngày Đến Đích dự kiến" position="bottom" maxWidth={200} className="w-full h-full">
                <div className="p-2.5 rounded-xl bg-gray-800/50 border border-gray-800 cursor-default text-center w-full">
                  <p className={`text-lg font-bold ${daysLeft < 0 ? 'text-red-400' : daysLeft < 30 ? 'text-red-400' : daysLeft < 90 ? 'text-amber-400' : 'text-blue-400'}`}>
                    {Math.abs(daysLeft)}{daysLeft < 0 ? ' (trễ)' : ''}
                  </p>
                  <p className="text-xs text-gray-600">ngày {daysLeft < 0 ? 'đã trễ' : 'còn lại'}</p>
                </div>
              </Tooltip>
            )}
            {paceNeeded && (
              <Tooltip text={`Cần sản xuất ${paceNeeded} tập/tuần để đến đích đúng kế hoạch`} position="bottom" maxWidth={240} className="w-full h-full">
                <div className="p-2.5 rounded-xl bg-gray-800/50 border border-gray-800 cursor-default text-center w-full">
                  <p className="text-lg font-bold text-violet-400">{paceNeeded}</p>
                  <p className="text-xs text-gray-600">tập/tuần cần</p>
                </div>
              </Tooltip>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {/* Next Milestone */}
        <Tooltip text={nextMs ? `Còn ${nextMs.tap_moc - current_ep} tập nữa đến mốc này` : 'Chưa có mốc nào được lập kế hoạch'} maxWidth={200} className="w-full h-full">
          <div className={`p-4 rounded-2xl border ${nextMs ? 'border-amber-500/30 bg-amber-500/5' : 'border-gray-800 bg-gray-900'} cursor-default w-full h-full`}>
            <div className="flex items-center gap-2 mb-2">
              <Flag size={13} className="text-amber-400" />
              <span className="text-xs md:text-sm font-medium text-gray-400">Mốc Tiếp Theo</span>
            </div>
            {nextMs ? (
              <>
                <p className="text-sm font-semibold text-white mb-0.5">{nextMs.ten_moc}</p>
                <p className="text-xs text-gray-500">Tập {nextMs.tap_moc}</p>
                <p className="text-xs text-amber-400 mt-1">Còn {nextMs.tap_moc - current_ep} tập</p>
                {nextMs.hat_gieo_truoc && (
                  <p className="text-xs text-gray-600 mt-1.5 italic line-clamp-2">🌱 {nextMs.hat_gieo_truoc}</p>
                )}
              </>
            ) : (
              <p className="text-sm text-gray-600 italic">Chưa có mốc nào</p>
            )}
          </div>
        </Tooltip>

        {/* Current Week */}
        <Tooltip text={currentWeek ? `Tuần ${currentWeek.tuan_so} — tập ${currentWeek.tap_bat_dau} đến ${currentWeek.tap_ket_thuc}` : 'Không có lịch tuần cho tập hiện tại'} maxWidth={220} className="w-full h-full">
          <div className={`p-4 rounded-2xl border ${currentWeek ? 'border-blue-500/30 bg-blue-500/5' : 'border-gray-800 bg-gray-900'} cursor-default w-full h-full`}>
            <div className="flex items-center gap-2 mb-2">
              <Calendar size={13} className="text-blue-400" />
              <span className="text-xs md:text-sm font-medium text-gray-400">Tuần Hiện Tại</span>
            </div>
            {currentWeek ? (
              <>
                <p className="text-sm font-semibold text-white mb-0.5">{currentWeek.chu_de}</p>
                <p className="text-xs text-gray-500">Tuần {currentWeek.tuan_so} · Tập {currentWeek.tap_bat_dau}–{currentWeek.tap_ket_thuc}</p>
                {currentWeek.chan_ly_tuan && (
                    <p className="text-xs text-amber-400/70 mt-1 italic line-clamp-1">"{currentWeek.chan_ly_tuan}"</p>                )}
              </>
            ) : (
              <p className="text-sm text-gray-600 italic">Không có lịch tuần cho tập này</p>
            )}
          </div>
        </Tooltip>
      </div>

      {/* Today's Action Card */}
      {currentWeek && (
        <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/8 to-orange-500/5 border border-amber-500/20">
          <div className="flex items-center gap-2 mb-3">
            <Flame size={14} className="text-amber-400" />
            <span className="text-sm font-semibold text-amber-300">Hôm Nay Tôi Cần Làm Gì?</span>
            <Tooltip text="Hành động cụ thể cần làm hôm nay — dựa trên Lịch Tuần hiện tại và Mốc tiếp theo sắp đến" position="right" maxWidth={280}>
              <Info size={11} className="text-gray-600 cursor-help" />
            </Tooltip>
          </div>
          <div className="space-y-1.5">
            {currentWeek.chu_de && (
              <div className="flex gap-2.5 text-xs">
                <span className="text-gray-500 shrink-0 w-24">Chủ đề:</span>
                <span className="text-gray-200 font-medium min-w-0 break-words">{currentWeek.chu_de}</span>
              </div>
            )}
            {currentWeek.muc_tieu_cam_xuc && (
              <div className="flex gap-2.5 text-xs">
                <span className="text-gray-500 shrink-0 w-24">🎭 Cảm xúc:</span>
                <span className="text-gray-300 min-w-0 break-words">{currentWeek.muc_tieu_cam_xuc}</span>
              </div>
            )}
            {currentWeek.hat_gieo && (
              <div className="flex gap-2.5 text-xs">
                <span className="text-gray-500 shrink-0 w-24">🌱 Hạt gieo:</span>
                <span className="text-amber-300/80 min-w-0 break-words">{currentWeek.hat_gieo}</span>
              </div>
            )}
            {currentWeek.chan_ly_tuan && (
              <div className="flex gap-2.5 text-xs">
                <span className="text-gray-500 shrink-0 w-24">Chân lý:</span>
                <span className="text-amber-400 italic min-w-0 break-words">"{currentWeek.chan_ly_tuan}"</span>
              </div>
            )}
            {nextMs && (nextMs.tap_moc - current_ep) > 0 && (nextMs.tap_moc - current_ep) <= 5 && (
              <div className="mt-2 pt-2 border-t border-amber-500/20 space-y-1">
                <p className="text-xs text-orange-400 font-medium">⚡ Còn {nextMs.tap_moc - current_ep} tập đến {nextMs.ten_moc} — tăng tension ngay!</p>
                {nextMs.hat_gieo_truoc && (
                  <p className="text-xs text-gray-500">🌱 Cần gieo: {nextMs.hat_gieo_truoc}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Overdue alert */}
      {overdueMs.length > 0 && (
        <div className="p-3 rounded-2xl bg-red-500/8 border border-red-500/30">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={13} className="text-red-400" />
            <span className="text-xs font-semibold text-red-400">Mốc Quá Hạn ({overdueMs.length})</span>
          </div>
          {overdueMs.map(m => (
            <p key={m.id} className="text-xs text-gray-400 mt-0.5">⚠️ {m.ten_moc} — nên đạt ở Tập {m.tap_moc}</p>
          ))}
        </div>
      )}

      {/* Approaching events */}
      {soonEvents.length > 0 && (
        <div className="p-3 rounded-2xl bg-orange-500/8 border border-orange-500/30">
          <div className="flex items-center gap-2 mb-2">
            <Zap size={13} className="text-orange-400" />
            <span className="text-xs font-semibold text-orange-400">Sự Kiện Sắp Tới</span>
          </div>
          <div className="space-y-3">
            {soonEvents.map(ev => {
              const cfg = EVENT_TYPE_CONFIG[ev.loai] || EVENT_TYPE_CONFIG.custom
              const dist = ev.tap - current_ep
              return (
                <div key={ev.id} className={`flex items-center gap-2.5 px-3 py-2 rounded-xl ${cfg.bg} ${cfg.border} border`}>
                  <span className={`text-xs font-medium ${cfg.color} shrink-0`}>{cfg.label}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-white truncate">{ev.ten}</p>
                    <p className="text-xs text-gray-500">Tập {ev.tap}</p>
                  </div>
                  <span className="text-xs text-orange-400 shrink-0">Còn {dist} tập</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Agent context + block viewer */}
      <div className="p-4 rounded-2xl bg-gray-900 border border-gray-800">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Sparkles size={13} className="text-violet-400 shrink-0" />
            <span className="text-sm font-semibold text-gray-200">Context Cho Agent</span>
            <Tooltip text="Xem dữ liệu Lịch Vũ Trụ dưới dạng mà Agent AI đọc và sử dụng khi sinh kịch bản." maxWidth={280}>
              <Info size={11} className="text-gray-700 cursor-help" />
            </Tooltip>
          </div>
          <div className="flex items-center flex-wrap gap-2">
            <Tooltip text="Xem toàn bộ context JSON — cấu trúc dữ liệu đầy đủ mà Agent nhận được" position="bottom" maxWidth={240}>
              <button
                onClick={() => mode === 'context' ? setMode(null) : loadView('context')}
                disabled={loadingView}
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 min-h-[40px] rounded-xl text-xs border transition-all ${
                  mode === 'context'
                    ? 'border-violet-500/50 bg-violet-500/15 text-violet-300'
                    : 'border-gray-700 text-gray-500 hover:text-gray-200 hover:bg-gray-800'
                }`}
              >
                {loadingView && mode !== 'block' ? <Loader2 size={11} className="animate-spin" /> : <Eye size={11} />}
                Context JSON
              </button>
            </Tooltip>
            <Tooltip text="Xem Calendar Block dạng text — đây là đoạn text chính xác được inject vào prompt của Orchestrator" position="bottom" maxWidth={280}>
              <button
                onClick={() => mode === 'block' ? setMode(null) : loadView('block')}
                disabled={loadingView}
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 min-h-[40px] rounded-xl text-xs border transition-all ${
                  mode === 'block'
                    ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                    : 'border-gray-700 text-gray-500 hover:text-gray-200 hover:bg-gray-800'
                }`}
              >
                {loadingView && mode !== 'context' ? <Loader2 size={11} className="animate-spin" /> : <Code2 size={11} />}
                Agent Block
              </button>
            </Tooltip>
            {payload && mode && (
              <Tooltip text={copied ? 'Đã copy vào clipboard!' : 'Copy nội dung ra clipboard'} position="bottom">
                <button
                  onClick={handleCopy}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 min-h-[40px] rounded-xl text-xs border transition-all ${
                    copied ? 'border-green-500/40 bg-green-500/10 text-green-400' : 'border-gray-700 text-gray-500 hover:text-gray-200 hover:bg-gray-800'
                  }`}
                >
                  {copied ? <ClipboardCheck size={11} /> : <Clipboard size={11} />}
                  {copied ? 'Đã copy' : 'Copy'}
                </button>
              </Tooltip>
            )}
          </div>
        </div>
        <AnimatePresence>
          {mode && payload && (
            <motion.div
              initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }} className="overflow-hidden"
            >
              <div className="bg-gray-950 rounded-xl p-3 font-mono text-xs text-gray-300 overflow-auto max-h-72 border border-gray-800 mt-2">
                {mode === 'block'
                  ? <pre className="whitespace-pre-wrap">{payload}</pre>
                  : <pre>{JSON.stringify(payload, null, 2)}</pre>
                }
              </div>
              <p className="text-xs text-gray-700 mt-1">
                {mode === 'block'
                  ? '↑ Text này được inject trực tiếp vào Layer DÒNG THỜI GIAN của Orchestrator prompt'
                  : '↑ Context JSON đầy đủ — bao gồm calendar, milestones, weekly plans, special events'
                }
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

// ─── Khai Sinh & Đích Đến Tab ─────────────────────────────────────────────────
function BirthDestTab({ data, uid, onRefresh }) {
  const { calendar } = data
  const _tbd = calendar.trang_thai_ban_dau || {}
  const [form, setForm] = useState({
    ngay_khai_sinh:           calendar.ngay_khai_sinh || '',
    tap_dau_tien:             calendar.tap_dau_tien || 1,
    cam_xuc_khan_gia_mo_dau:  calendar.cam_xuc_khan_gia_mo_dau || '',
    chan_ly_mo_dau:            calendar.chan_ly_mo_dau || '',
    ly_do_khai_sinh:           calendar.ly_do_khai_sinh || '',
    tbd_the_gioi:              _tbd.the_gioi              || '',
    tbd_can_bang:              _tbd.can_bang_quyen_luc    || '',
    tbd_bi_an:                 _tbd.bi_an_chua_giai       || '',
    tbd_cam_xuc:               _tbd.cam_xuc_khan_gia_muc_tieu || '',
    tap_den_dich:              calendar.tap_den_dich || '',
    ngay_den_dich:             calendar.ngay_den_dich || '',
    mo_ta_dich_den:            calendar.mo_ta_dich_den || '',
    cam_xuc_khan_gia_khi_den:  calendar.cam_xuc_khan_gia_khi_den || '',
    chan_ly_cuoi_cung:         calendar.chan_ly_cuoi_cung || '',
    dieu_kien_raw:             (calendar.dieu_kien_den_dich || []).join('\n'),
  })
  const [saving, setSaving]         = useState(false)
  const [generating, setGenerating] = useState(false)
  const [template, setTemplate]     = useState(null)
  const [applying, setApplying]     = useState(false)

  const set = (k) => (v) => setForm(f => ({ ...f, [k]: v }))

  const save = async () => {
    setSaving(true)
    try {
      const body = {
        ...form,
        tap_dau_tien:  form.tap_dau_tien  ? Number(form.tap_dau_tien) : undefined,
        tap_den_dich:  form.tap_den_dich  ? Number(form.tap_den_dich) : undefined,
        dieu_kien_den_dich: form.dieu_kien_raw.split('\n').map(s => s.trim()).filter(Boolean),
        trang_thai_ban_dau: {
          the_gioi:                  form.tbd_the_gioi  || undefined,
          can_bang_quyen_luc:        form.tbd_can_bang  || undefined,
          bi_an_chua_giai:           form.tbd_bi_an     || undefined,
          cam_xuc_khan_gia_muc_tieu: form.tbd_cam_xuc   || undefined,
        },
      }
      delete body.dieu_kien_raw
      delete body.tbd_the_gioi
      delete body.tbd_can_bang
      delete body.tbd_bi_an
      delete body.tbd_cam_xuc
      await calendarApi.upsert(uid, body)
      toast.success('Đã lưu Khai Sinh & Đích Đến')
      onRefresh()
    } catch { toast.error('Lưu thất bại') }
    finally { setSaving(false) }
  }

  const generate = async () => {
    setGenerating(true); setTemplate(null)
    try {
      const r = await calendarApi.generate(uid)
      setTemplate(r.data.template)
      toast.success('AI đã tạo xong — xem bên dưới và Áp Dụng nếu ổn')
    } catch (e) { toast.error(e?.response?.data?.detail || 'AI generate thất bại') }
    finally { setGenerating(false) }
  }

  const applyTemplate = async () => {
    if (!template) return
    setApplying(true)
    try {
      await calendarApi.applyTemplate(uid, template)
      toast.success('Đã áp dụng template từ AI!')
      setTemplate(null); onRefresh()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Áp dụng thất bại') }
    finally { setApplying(false) }
  }

  return (
    <div className="space-y-3">
      {/* AI generate banner */}
      <div className="flex flex-col sm:flex-row items-start gap-3 p-4 rounded-2xl bg-violet-500/8 border border-violet-500/25">
        <Sparkles size={16} className="text-violet-400 mt-0.5 shrink-0" />
        <div className="flex-1">
          <p className="text-sm text-gray-300 font-medium">AI có thể tạo toàn bộ Lịch Vũ Trụ</p>
          <p className="text-xs text-gray-600 mt-0.5">
            Tạo Khai Sinh, Đích Đến, 6+ Mốc, 4 Tuần đầu và các Sự kiện đặc biệt. <strong className="text-amber-400/80">Sẽ ghi đè dữ liệu cũ.</strong>
          </p>
        </div>
        <Tooltip text="AI đọc thông tin vũ trụ và tự động tạo toàn bộ lịch — bao gồm milestone, weekly plan, special events. Bạn sẽ xem trước trước khi áp dụng." position="left" maxWidth={280}>
          <button
            onClick={generate}
            disabled={generating}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold bg-violet-600/20 hover:bg-violet-600/30 text-violet-300 border border-violet-500/30 transition-all disabled:opacity-40"
          >
            {generating ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            Tạo Bằng AI
          </button>
        </Tooltip>
      </div>

      {/* Template preview */}
      <AnimatePresence>
        {template && (
          <motion.div
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            className="p-4 rounded-2xl bg-amber-500/8 border border-amber-500/25 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-sm font-semibold text-amber-400">AI đề xuất — Xem trước</span>
              <div className="flex gap-2">
                <Tooltip text="Hủy bỏ template — không áp dụng gì cả">
                  <button onClick={() => setTemplate(null)} className={BTN_GHOST}>Huỷ</button>
                </Tooltip>
                <Tooltip text="Áp dụng template này — ghi đè tất cả milestones, weekly plans, special events hiện tại">
                  <button
                    onClick={applyTemplate}
                    disabled={applying}
                    className={`${BTN_AMBER} text-xs py-1.5`}
                  >
                    {applying ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                    Áp Dụng
                  </button>
                </Tooltip>
              </div>
            </div>
            <div className="bg-gray-950 rounded-xl p-3 font-mono text-xs text-gray-400 overflow-auto max-h-56 border border-gray-800">
              <pre>{JSON.stringify(template, null, 2)}</pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Khai Sinh */}
        <div className="space-y-4 p-4 rounded-2xl bg-gray-900 border border-gray-800">
          <h3 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
            <Globe size={14} className="text-green-400" /> Tầng 1 — Khai Sinh
          </h3>
          <Field label="Ngày Khai Sinh" tooltip="Ngày thực tế vũ trụ bắt đầu đăng tập đầu tiên.">
            <input type="date" value={form.ngay_khai_sinh} onChange={e => set('ngay_khai_sinh')(e.target.value)} className={INPUT} />
          </Field>
          <Field label="Tập Đầu Tiên" tooltip="Số tập bắt đầu — thường là 1.">
            <input type="number" value={form.tap_dau_tien} onChange={e => set('tap_dau_tien')(e.target.value)} placeholder="1" className={INPUT} />
          </Field>
          <Field label="Cảm Xúc Khán Giả Mở Đầu" tooltip="Trạng thái cảm xúc mong muốn khi khán giả xem những tập đầu tiên.">
            <input value={form.cam_xuc_khan_gia_mo_dau} onChange={e => set('cam_xuc_khan_gia_mo_dau')(e.target.value)} placeholder="to_mo_va_kinh_ngac" className={INPUT} />
          </Field>
          <Field label="Chân Lý Mở Đầu" tooltip="Câu hỏi hoặc chân lý đầu tiên được gieo vào tâm trí khán giả.">
            <textarea value={form.chan_ly_mo_dau} onChange={e => set('chan_ly_mo_dau')(e.target.value)} placeholder="Mọi cái chết đều để lại dấu vết..." rows={2} className={TEXTAREA} />
          </Field>
          <Field label="Lý Do Khai Sinh (Trend Insight)" tooltip="Tại sao vũ trụ này cần tồn tại ngay lúc này? Insight về xu hướng, nhu cầu xã hội.">
            <textarea value={form.ly_do_khai_sinh} onChange={e => set('ly_do_khai_sinh')(e.target.value)} placeholder="Vì sao vũ trụ này tồn tại ngay lúc này?" rows={2} className={TEXTAREA} />
          </Field>
          <div className="border-t border-gray-800/50 pt-3 space-y-3">
            <p className="text-xs text-gray-600 uppercase tracking-wider">Trạng Thái Thế Giới Ban Đầu</p>
            <Field label="Thế giới ban đầu" tooltip="Mô tả bối cảnh, không khí của thế giới khi vũ trụ bắt đầu — khán giả nhìn vào cảm nhận gì đầu tiên?">
              <textarea value={form.tbd_the_gioi} onChange={e => set('tbd_the_gioi')(e.target.value)} placeholder="VD: Biển thự bị bỏ hoang 30 năm, cây cỏ mọc um tùm khắp nơi..." rows={2} className={TEXTAREA} />
            </Field>
            <Field label="Cân bằng quyền lực" tooltip="Ai nắm quyền? Ai mất quyền? Cán cân quyền lực ban đầu trước khi câu chuyện bắt đầu thay đổi">
              <input value={form.tbd_can_bang} onChange={e => set('tbd_can_bang')(e.target.value)} placeholder="VD: Không có ai — chỉ có sự hoang tàn và quá khứ" className={INPUT} />
            </Field>
            <Field label="Bí ẩn chưa giải" tooltip="Câu hỏi lớn nhất chưa được giải đáp ngay từ đầu — đây là hook giữ khán giả xem đến tập cuối">
              <input value={form.tbd_bi_an} onChange={e => set('tbd_bi_an')(e.target.value)} placeholder="VD: Tại sao chủ nhà đột ngột bỏ đi?" className={INPUT} />
            </Field>
            <Field label="Cảm xúc KG mục tiêu" tooltip="Cảm xúc ban đầu muốn khơi gợi cho khán giả khi họ nhìn vào thế giới này lần đầu tiên">
              <input value={form.tbd_cam_xuc} onChange={e => set('tbd_cam_xuc')(e.target.value)} placeholder="VD: to_mo_va_kinh_ngac" className={INPUT} />
            </Field>
          </div>
        </div>

        {/* Đích Đến */}
        <div className="space-y-4 p-4 rounded-2xl bg-gray-900 border border-gray-800">
          <h3 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
            <Target size={14} className="text-red-400" /> Tầng 2 — Đích Đến
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Field label="Tập Đích" tooltip="Số tập dự kiến kết thúc vũ trụ — mốc đích cuối cùng.">
              <input type="number" value={form.tap_den_dich} onChange={e => set('tap_den_dich')(e.target.value)} placeholder="200" className={INPUT} />
            </Field>
            <Field label="Ngày Đến Đích" tooltip="Ngày dự kiến đăng tập cuối.">
              <input type="date" value={form.ngay_den_dich} onChange={e => set('ngay_den_dich')(e.target.value)} className={INPUT} />
            </Field>
          </div>
          <Field label="Cảm Xúc Khán Giả Khi Đến" tooltip="Cảm xúc khán giả nên cảm nhận khi vũ trụ kết thúc.">
            <input value={form.cam_xuc_khan_gia_khi_den} onChange={e => set('cam_xuc_khan_gia_khi_den')(e.target.value)} placeholder="man_nguyen_va_truyen_cam_hung" className={INPUT} />
          </Field>
          <Field label="Mô Tả Đích Đến" tooltip="Kết thúc lý tưởng trông như thế nào?">
            <textarea value={form.mo_ta_dich_den} onChange={e => set('mo_ta_dich_den')(e.target.value)} placeholder="Kết thúc lý tưởng của vũ trụ này là..." rows={2} className={TEXTAREA} />
          </Field>
          <Field label="Chân Lý Cuối Cùng" tooltip="Điều khán giả phải cảm nhận và mang theo sau khi xem hết vũ trụ.">
            <textarea value={form.chan_ly_cuoi_cung} onChange={e => set('chan_ly_cuoi_cung')(e.target.value)} placeholder="Chân lý được trao đến khán giả ở cuối hành trình..." rows={2} className={TEXTAREA} />
          </Field>
          <Field label="Điều Kiện Đến Đích" hint="mỗi dòng = 1 điều kiện" tooltip="Liệt kê các điều kiện phải hoàn thành trước khi vũ trụ kết thúc. Mỗi dòng là một điều kiện.">
            <textarea value={form.dieu_kien_raw} onChange={e => set('dieu_kien_raw')(e.target.value)} placeholder={"Bí ẩn được giải đáp\nNhân vật hoàn thành arc\nKhán giả được trao chân lý"} rows={3} className={TEXTAREA} />
          </Field>
        </div>
      </div>

      <div className="flex justify-end">
        <Tooltip text="Lưu cài đặt Khai Sinh & Đích Đến — Agent sẽ dùng thông tin này để biết vũ trụ bắt đầu từ đâu và kết thúc như thế nào." position="top" maxWidth={300}>
          <button onClick={save} disabled={saving} className={BTN_AMBER}>
            {saving ? <><Loader2 size={13} className="animate-spin" /> Đang lưu...</> : <><Save size={13} /> Lưu Khai Sinh & Đích Đến</>}
          </button>
        </Tooltip>
      </div>
    </div>
  )
}

// ─── Milestone Card ───────────────────────────────────────────────────────────
function MilestoneCard({ m, uid, onRefresh, currentEp, tapDenDich, onDeleteRequest }) {
  const [open, setOpen]     = useState(false)
  const [editing, setEdit]  = useState(false)
  const [form, setForm]     = useState({ ...m })
  const [saving, setSaving] = useState(false)
  const [reaching, setReaching] = useState(false)
  const [reachEp, setReachEp]   = useState('')
  const [reachNote, setReachNote] = useState('')

  const cfg  = STATUS_CONFIG[m.status] || STATUS_CONFIG.upcoming
  const dist = m.tap_moc - currentEp

  const save = async () => {
    setSaving(true)
    try {
      const body = { ...form }
      if (body.tap_moc) body.tap_moc = Number(body.tap_moc)
      await calendarApi.updateMilestone(uid, m.id, body)
      toast.success('Đã cập nhật mốc')
      setEdit(false); onRefresh()
    } catch { toast.error('Cập nhật thất bại') }
    finally { setSaving(false) }
  }

  const reach = async () => {
    if (!reachEp) { toast.error('Nhập tập đã đạt được'); return }
    setReaching(true)
    try {
      await calendarApi.reachMilestone(uid, m.id, { dat_duoc_o_tap: Number(reachEp), ghi_chu: reachNote })
      toast.success('Đã đánh dấu đạt mốc!')
      onRefresh()
    } catch { toast.error('Thất bại') }
    finally { setReaching(false) }
  }

  return (
    <div className={`rounded-2xl border overflow-hidden ${cfg.border} ${cfg.bg}`}>
      <div className="flex items-center gap-3 px-4 py-3 cursor-pointer" onClick={() => setOpen(!open)}>
        <div className={`w-2 h-2 rounded-full shrink-0 ${m.status === 'reached' ? 'bg-green-400' : m.status === 'approaching' ? 'bg-amber-400' : m.status === 'overdue' ? 'bg-red-400' : 'bg-blue-400'}`} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white truncate">{m.ten_moc}</p>
          <p className="text-xs text-gray-500">
            Tập {m.tap_moc}
            {m.status !== 'reached' && dist > 0 && <span className="ml-2 text-amber-400">còn {dist} tập</span>}
            {m.dat_duoc_o_tap && <span className="ml-2 text-green-400">✓ đạt ở Tập {m.dat_duoc_o_tap}</span>}
          </p>
        </div>
        <span className={`text-xs px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.color} border ${cfg.border} shrink-0`}>{cfg.label}</span>
        {open ? <ChevronDown size={13} className="text-gray-600 shrink-0" /> : <ChevronRight size={13} className="text-gray-600 shrink-0" />}
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 py-4 border-t border-gray-800/50 space-y-3">
              {!editing ? (
                <>
                  {m.mo_ta && <p className="text-sm text-gray-300">{m.mo_ta}</p>}
                  {m.su_kien_chinh && (
                    <div className="bg-gray-900/60 rounded-xl p-3 border border-gray-800">
                      <p className="text-xs text-gray-600 uppercase tracking-wider mb-1">Sự kiện chính (không thể đảo ngược)</p>
                      <p className="text-sm text-white">{m.su_kien_chinh}</p>
                    </div>
                  )}
                  {m.tac_dong_cam_xuc && <p className="text-xs text-gray-500">🎭 {m.tac_dong_cam_xuc}</p>}
                  {m.hat_gieo_truoc && <p className="text-xs text-gray-500">🌱 Hạt gieo: {m.hat_gieo_truoc}</p>}
                  {m.chan_ly_moc && <p className="text-xs text-amber-400/70 italic">"{m.chan_ly_moc}"</p>}
                  {m.ghi_chu && <p className="text-xs text-gray-600">📝 {m.ghi_chu}</p>}

                  {/* Reach milestone */}
                  {m.status !== 'reached' && (
                    <div className="pt-2 space-y-3">
                      <p className="text-xs text-gray-600">Đánh dấu đã đạt mốc này:</p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Tooltip text="Nhập số tập mà mốc này đã được đạt" position="top" className="w-full sm:w-28">
                          <input
                            type="number"
                            value={reachEp}
                            onChange={e => setReachEp(e.target.value)}
                            placeholder="Tập số..."
                            className="w-full sm:w-28 px-3 py-2 sm:py-1.5 min-h-[40px] bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-700 outline-none focus:border-green-500/50"
                          />
                        </Tooltip>
                        <Tooltip text="Ghi chú thêm về việc đạt mốc này" position="top" className="w-full sm:flex-1">
                          <input
                            value={reachNote}
                            onChange={e => setReachNote(e.target.value)}
                            placeholder="Ghi chú..."
                            className="w-full px-3 py-2 sm:py-1.5 min-h-[40px] bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-700 outline-none focus:border-green-500/50"
                          />
                        </Tooltip>
                        <Tooltip text="Xác nhận mốc này đã được đạt ở tập vừa nhập" className="w-full sm:w-auto">
                          <button
                            onClick={reach}
                            disabled={reaching || !reachEp}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[40px] rounded-xl text-xs font-medium bg-green-600/20 hover:bg-green-600/30 text-green-400 border border-green-500/30 transition-all disabled:opacity-40 w-full sm:w-auto"
                          >
                            {reaching ? <Loader2 size={11} className="animate-spin" /> : <CheckCircle2 size={11} />}
                            Đã Đạt
                          </button>
                        </Tooltip>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2 pt-1">
                    <Tooltip text="Chỉnh sửa thông tin mốc này">
                      <button onClick={() => { setForm({ ...m }); setEdit(true) }} className={BTN_GHOST}>
                        <Edit3 size={12} /> Sửa
                      </button>
                    </Tooltip>
                    <Tooltip text="Xóa mốc này khỏi timeline">
                      <button
                        onClick={() => onDeleteRequest(m)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs min-h-[40px] sm:min-h-[44px] text-red-400 border border-red-500/20 hover:bg-red-500/10 transition-all"
                      >
                        <Trash2 size={12} /> Xóa
                      </button>
                    </Tooltip>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Field label="Tên Mốc" tooltip="Tên mô tả ngắn gọn của cột mốc">
                      <input value={form.ten_moc} onChange={e => setForm(f => ({...f, ten_moc: e.target.value}))} className={INPUT} />
                    </Field>
                    <Field label="Tập Mốc" tooltip="Số tập dự kiến đạt mốc này">
                      <input type="number" value={form.tap_moc} onChange={e => setForm(f => ({...f, tap_moc: e.target.value}))} className={INPUT} />
                    </Field>
                  </div>
                  <Field label="Mô Tả" tooltip="Mô tả chi tiết chuyện gì xảy ra tại mốc này">
                    <textarea value={form.mo_ta || ''} onChange={e => setForm(f => ({...f, mo_ta: e.target.value}))} rows={2} className={TEXTAREA} />
                  </Field>
                  <Field label="Sự Kiện Chính (không thể đảo ngược)" tooltip="Sự kiện làm thay đổi hoàn toàn hướng đi — một khi xảy ra không thể hoàn tác">
                    <textarea value={form.su_kien_chinh || ''} onChange={e => setForm(f => ({...f, su_kien_chinh: e.target.value}))} rows={2} className={TEXTAREA} />
                  </Field>
                  <Field label="Tác Động Cảm Xúc" tooltip="Cảm xúc mà khán giả trải qua tại mốc này">
                    <input value={form.tac_dong_cam_xuc || ''} onChange={e => setForm(f => ({...f, tac_dong_cam_xuc: e.target.value}))} className={INPUT} />
                  </Field>
                  <Field label="Hạt Gieo Trước Mốc" tooltip="Chi tiết cần được chuẩn bị và gieo trước khi đến mốc này">
                    <textarea value={form.hat_gieo_truoc || ''} onChange={e => setForm(f => ({...f, hat_gieo_truoc: e.target.value}))} rows={2} className={TEXTAREA} />
                  </Field>
                  <Field label="Chân Lý Mốc" tooltip="Chân lý hoặc revelation được tiết lộ tại mốc này">
                    <textarea value={form.chan_ly_moc || ''} onChange={e => setForm(f => ({...f, chan_ly_moc: e.target.value}))} rows={2} className={TEXTAREA} />
                  </Field>
                  <div className="flex gap-2">
                    <Tooltip text="Lưu thay đổi cho mốc này">
                      <button onClick={save} disabled={saving} className={BTN_AMBER}>
                        {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Lưu
                      </button>
                    </Tooltip>
                    <button onClick={() => setEdit(false)} className={BTN_GHOST}>Huỷ</button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

const EMPTY_MS = { ten_moc: '', tap_moc: '', mo_ta: '', su_kien_chinh: '', tac_dong_cam_xuc: '', hat_gieo_truoc: '', chan_ly_moc: '' }

// ─── Milestones Tab ───────────────────────────────────────────────────────────
function MilestonesTab({ data, uid, onRefresh }) {
  const { milestones = [], calendar, current_ep } = data
  const [adding, setAdding]         = useState(false)
  const [form, setForm]             = useState({ ...EMPTY_MS })
  const [saving, setSaving]         = useState(false)
  const [pushingPool, setPushPool]  = useState(false)
  const [toDelete, setToDelete]     = useState(null)

  const set = (k) => (v) => setForm(f => ({ ...f, [k]: v }))
  const tapDenDich = calendar.tap_den_dich || 0
  const sortedMs   = [...milestones].sort((a, b) => a.tap_moc - b.tap_moc)

  const addMilestone = async () => {
    if (!form.ten_moc || !form.tap_moc) { toast.error('Nhập tên mốc và tập mốc'); return }
    setSaving(true)
    try {
      await calendarApi.addMilestone(uid, { ...form, tap_moc: Number(form.tap_moc) })
      toast.success('Đã thêm mốc')
      setAdding(false); setForm({ ...EMPTY_MS }); onRefresh()
    } catch { toast.error('Thêm thất bại') }
    finally { setSaving(false) }
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    try {
      await calendarApi.deleteMilestone(uid, toDelete.id)
      toast.success('Đã xóa mốc')
      onRefresh()
    } catch { toast.error('Xóa thất bại') }
    finally { setToDelete(null) }
  }

  const pushPool = async () => {
    setPushPool(true)
    try {
      const r = await calendarApi.pushPool(uid)
      toast.success(`Đã đẩy ${r.data?.pushed_count ?? 0} signals vào Pool`)
    } catch { toast.error('Đẩy pool thất bại') }
    finally { setPushPool(false) }
  }

  return (
    <div className="space-y-3">
      {/* Mini timeline */}
      {tapDenDich > 0 && sortedMs.length > 0 && (() => {
        const nodes = []
        let nowInserted = false
        sortedMs.forEach(m => {
          if (!nowInserted && current_ep < m.tap_moc) {
            nodes.push({ type: 'now', ep: current_ep })
            nowInserted = true
          }
          nodes.push({ type: 'milestone', data: m })
        })
        if (!nowInserted) nodes.push({ type: 'now', ep: current_ep })
        return (
          <div className="p-3 rounded-2xl bg-gray-900 border border-gray-800 overflow-x-auto">
            <p className="text-xs text-gray-600 uppercase tracking-wider mb-3">Timeline Tổng Quan</p>
            <div className="flex items-center gap-1 min-w-max">
              <div className="flex flex-col items-center gap-1">
                <div className="w-2.5 h-2.5 rounded-full bg-green-400" />
                <span className="text-xs text-green-400">Tập 1</span>
              </div>
              {nodes.map((node, i) => {
                if (node.type === 'now') {
                  const pct = tapDenDich > 0 ? Math.round((node.ep / tapDenDich) * 100) : 0
                  return (
                    <div key={`now-${i}`} className="flex items-center gap-1">
                      <div className="h-px bg-amber-500/40" style={{ width: Math.max(12, pct / 4) }} />
                      <Tooltip text={`Bạn đang ở đây — Tập ${node.ep} (${pct}% hành trình)`} position="top" maxWidth={200}>
                        <div className="flex flex-col items-center gap-0.5 shrink-0 cursor-help">
                          <div className="w-3 h-3 rounded-full bg-amber-400 ring-2 ring-amber-400/40 ring-offset-1 ring-offset-gray-900 animate-pulse" />
                          <span className="text-xs text-amber-400 font-bold">NOW</span>
                        </div>
                      </Tooltip>
                    </div>
                  )
                }
                const m = node.data
                const cfg = STATUS_CONFIG[m.status] || STATUS_CONFIG.upcoming
                const pct = tapDenDich > 0 ? Math.round((m.tap_moc / tapDenDich) * 100) : 0
                return (
                  <div key={m.id} className="flex items-center gap-1">
                    <div className={`h-px ${m.status === 'reached' ? 'bg-green-500/50' : 'bg-gray-700'}`} style={{ width: Math.max(16, pct / 2) }} />
                    <Tooltip text={`${m.ten_moc} — Tập ${m.tap_moc} (${cfg.label})`} position="top" maxWidth={200}>
                      <div className="flex flex-col items-center gap-0.5 shrink-0 cursor-help">
                        <div className={`w-2.5 h-2.5 rounded-full ${m.status === 'reached' ? 'bg-green-400' : m.status === 'approaching' ? 'bg-amber-400' : m.status === 'overdue' ? 'bg-red-400' : 'bg-blue-400'}`} />
                        <span className="text-xs text-gray-600">{m.tap_moc}</span>
                      </div>
                    </Tooltip>
                  </div>
                )
              })}
              <div className="h-px bg-gray-700 min-w-8" style={{ flex: 1 }} />
              <div className="flex flex-col items-center gap-1">
                <div className="w-2.5 h-2.5 rounded-full bg-red-400" />
                <span className="text-xs text-red-400">Tập {tapDenDich}</span>
              </div>
            </div>
          </div>
        )
      })()}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <span className="text-xs text-gray-500">{milestones.length} mốc</span>
        <div className="grid grid-cols-1 sm:flex gap-2">
          <Tooltip text="Đẩy các mốc sắp đến (trong 10 tập tới) vào Pool — Orchestrator sẽ tự động thêm context vào prompt" position="bottom" maxWidth={280}>
            <button
              onClick={pushPool}
              disabled={pushingPool}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium bg-violet-500/15 hover:bg-violet-500/25 text-violet-400 border border-violet-500/30 transition-all disabled:opacity-40 w-full sm:w-auto"
            >
              {pushingPool ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
              Đẩy Mốc Sắp Đến → Pool
            </button>
          </Tooltip>
          <Tooltip text="Thêm cột mốc mới vào timeline">
            <button onClick={() => setAdding(!adding)} className={`${BTN_AMBER} w-full sm:w-auto`}>
              <Plus size={13} /> Thêm Mốc
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Add form */}
      <AnimatePresence>
        {adding && (
          <motion.div
            initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            className="p-4 rounded-2xl bg-gray-900 border border-amber-500/25 space-y-3"
          >
            <h4 className="text-sm font-semibold text-gray-200">Thêm Mốc Mới</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Field label="Tên Mốc *" tooltip="Tên ngắn gọn, dễ nhận biết cho cột mốc này">
                <input value={form.ten_moc} onChange={e => set('ten_moc')(e.target.value)} placeholder="Mốc 1 — ..." className={INPUT} />
              </Field>
              <Field label="Tập Mốc *" tooltip="Số tập dự kiến sự kiện này xảy ra">
                <input type="number" value={form.tap_moc} onChange={e => set('tap_moc')(e.target.value)} placeholder="30" className={INPUT} />
              </Field>
            </div>
            <Field label="Mô Tả" tooltip="Mô tả ngắn gọn những gì xảy ra tại mốc này">
              <textarea value={form.mo_ta} onChange={e => set('mo_ta')(e.target.value)} placeholder="Chuyện gì xảy ra tại mốc này..." rows={2} className={TEXTAREA} />
            </Field>
            <Field label="Sự Kiện Chính (không thể đảo ngược)" tooltip="Sự kiện cốt lõi không thể hoàn tác — VD: nhân vật qua đời, bí mật bị tiết lộ">
              <textarea value={form.su_kien_chinh} onChange={e => set('su_kien_chinh')(e.target.value)} placeholder="Sự kiện làm thay đổi hoàn toàn..." rows={2} className={TEXTAREA} />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Field label="Tác Động Cảm Xúc" tooltip="Cảm xúc khán giả trải qua tại mốc này">
                <input value={form.tac_dong_cam_xuc} onChange={e => set('tac_dong_cam_xuc')(e.target.value)} placeholder="Tất cả tưởng đã biết — nhưng sai hoàn toàn" className={INPUT} />
              </Field>
              <Field label="Chân Lý Mốc" tooltip="Chân lý được tiết lộ tại mốc này">
                <input value={form.chan_ly_moc} onChange={e => set('chan_ly_moc')(e.target.value)} placeholder="Chân lý được tiết lộ..." className={INPUT} />
              </Field>
            </div>
            <Field label="Hạt Gieo Trước Mốc" tooltip="Chi tiết nhỏ cần được gieo trước để mốc này có impact — bao nhiêu tập trước?">
              <textarea value={form.hat_gieo_truoc} onChange={e => set('hat_gieo_truoc')(e.target.value)} placeholder="Chi tiết cần được gieo từ tập nào..." rows={2} className={TEXTAREA} />
            </Field>
            <div className="flex gap-2">
              <Tooltip text="Thêm mốc này vào timeline">
                <button onClick={addMilestone} disabled={saving} className={BTN_AMBER}>
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Thêm
                </button>
              </Tooltip>
              <button onClick={() => { setAdding(false); setForm({ ...EMPTY_MS }) }} className={BTN_GHOST}>Huỷ</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Milestone list */}
      <div className="space-y-3">
        {sortedMs.length === 0 && (
          <div className="text-center py-12 text-gray-700">
            <Flag size={28} className="mx-auto mb-2 opacity-20" />
            <p className="text-sm">Chưa có mốc nào — thêm mốc đầu tiên!</p>
          </div>
        )}
        {sortedMs.map(m => (
          <MilestoneCard key={m.id} m={m} uid={uid} onRefresh={onRefresh} currentEp={current_ep} tapDenDich={tapDenDich} onDeleteRequest={setToDelete} />
        ))}
      </div>

      <AnimatePresence>
        {toDelete && (
          <ConfirmModal
            title={`Xóa mốc "${toDelete.ten_moc}"?`}
            message="Hành động này không thể hoàn tác. Mốc sẽ bị xóa khỏi timeline."
            confirmLabel="Xóa mốc"
            onConfirm={confirmDelete}
            onCancel={() => setToDelete(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Weekly Card ──────────────────────────────────────────────────────────────
function WeeklyCard({ w, uid, currentEp, onRefresh, onDeleteRequest }) {
  const isCurrent = w.tap_bat_dau <= currentEp && w.tap_ket_thuc >= currentEp
  const [open, setOpen]     = useState(isCurrent)
  const [editing, setEdit]  = useState(false)
  const [form, setForm]     = useState({ ...w })
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    try {
      await calendarApi.updateWeekly(uid, w.id, { ...form, tap_bat_dau: Number(form.tap_bat_dau), tap_ket_thuc: Number(form.tap_ket_thuc) })
      toast.success('Đã cập nhật tuần')
      setEdit(false); onRefresh()
    } catch { toast.error('Cập nhật thất bại') }
    finally { setSaving(false) }
  }

  return (
    <div className={`rounded-2xl border overflow-hidden ${isCurrent ? 'border-blue-500/40 bg-blue-500/5' : 'border-gray-800 bg-gray-900/50'}`}>
      <div className="flex items-center gap-3 px-4 py-3 cursor-pointer" onClick={() => setOpen(!open)}>
        <div className={`text-xs font-bold px-2 py-0.5 rounded-lg shrink-0 ${isCurrent ? 'bg-blue-500/20 text-blue-300' : 'bg-gray-800 text-gray-500'}`}>
          T{w.tuan_so}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm text-white truncate">{w.chu_de}</p>
          <p className="text-xs text-gray-500">Tập {w.tap_bat_dau}–{w.tap_ket_thuc}{w.thang ? ` · ${w.thang}` : ''}</p>
        </div>
        {w.is_complete && <CheckCircle2 size={13} className="text-green-400 shrink-0" />}
        {isCurrent && <span className="text-xs text-blue-400 shrink-0">Đang diễn ra</span>}
        {open ? <ChevronDown size={13} className="text-gray-600 shrink-0" /> : <ChevronRight size={13} className="text-gray-600 shrink-0" />}
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 py-4 border-t border-gray-800/50 space-y-3">
              {!editing ? (
                <>
                  {w.muc_tieu_cam_xuc && <p className="text-xs text-gray-400">🎭 Mục tiêu CX: {w.muc_tieu_cam_xuc}</p>}
                  {w.su_kien_chinh && <p className="text-xs text-gray-400">⚡ {w.su_kien_chinh}</p>}
                  {w.hat_gieo && <p className="text-xs text-gray-400">🌱 Hạt gieo: {w.hat_gieo}</p>}
                  {w.chan_ly_tuan && <p className="text-xs text-amber-400/70 italic">"{w.chan_ly_tuan}"</p>}
                  {w.ghi_chu_san_xuat && <p className="text-xs text-gray-500">📋 {w.ghi_chu_san_xuat}</p>}
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id={`wc-${w.id}`}
                      checked={w.is_complete || false}
                      onChange={async e => {
                        try {
                          await calendarApi.updateWeekly(uid, w.id, { is_complete: e.target.checked })
                          onRefresh()
                        } catch { toast.error('Lỗi') }
                      }}
                      className="accent-amber-500"
                    />
                    <label htmlFor={`wc-${w.id}`} className="text-xs text-gray-500 cursor-pointer">Tuần hoàn thành</label>
                  </div>
                  <div className="flex gap-2">
                    <Tooltip text="Chỉnh sửa kế hoạch tuần này">
                      <button onClick={() => { setForm({ ...w }); setEdit(true) }} className={BTN_GHOST}>
                        <Edit3 size={12} /> Sửa
                      </button>
                    </Tooltip>
                    <Tooltip text="Xóa kế hoạch tuần này">
                      <button
                        onClick={() => onDeleteRequest(w)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs min-h-[40px] sm:min-h-[44px] text-red-400 border border-red-500/20 hover:bg-red-500/10 transition-all"
                      >
                        <Trash2 size={12} /> Xóa
                      </button>
                    </Tooltip>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    <Field label="Tuần số" tooltip="Số thứ tự của tuần sản xuất">
                      <input type="number" value={form.tuan_so || ''} onChange={e => setForm(f=>({...f,tuan_so:e.target.value}))} className={INPUT} />
                    </Field>
                    <Field label="Tập bắt đầu" tooltip="Số tập bắt đầu của tuần này">
                      <input type="number" value={form.tap_bat_dau || ''} onChange={e => setForm(f=>({...f,tap_bat_dau:e.target.value}))} className={INPUT} />
                    </Field>
                    <Field label="Tập kết thúc" tooltip="Số tập kết thúc của tuần này">
                      <input type="number" value={form.tap_ket_thuc || ''} onChange={e => setForm(f=>({...f,tap_ket_thuc:e.target.value}))} className={INPUT} />
                    </Field>
                  </div>
                  <Field label="Chủ đề tuần" tooltip="Chủ đề hoặc narrative arc chính của tuần này">
                    <input value={form.chu_de || ''} onChange={e => setForm(f=>({...f,chu_de:e.target.value}))} className={INPUT} />
                  </Field>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Field label="Mục tiêu cảm xúc" tooltip="Cảm xúc mục tiêu cần đạt trong tuần này">
                      <input value={form.muc_tieu_cam_xuc || ''} onChange={e => setForm(f=>({...f,muc_tieu_cam_xuc:e.target.value}))} className={INPUT} />
                    </Field>
                    <Field label="Hạt gieo" tooltip="Chi tiết hoặc hint cần gieo trong tuần này để chuẩn bị cho mốc tiếp theo">
                      <input value={form.hat_gieo || ''} onChange={e => setForm(f=>({...f,hat_gieo:e.target.value}))} className={INPUT} />
                    </Field>
                  </div>
                  <Field label="Sự kiện chính" tooltip="Sự kiện hoặc turning point nổi bật trong tuần">
                    <textarea value={form.su_kien_chinh || ''} onChange={e => setForm(f=>({...f,su_kien_chinh:e.target.value}))} rows={2} className={TEXTAREA} />
                  </Field>
                  <Field label="Chân lý tuần" tooltip="Chân lý hoặc câu message được truyền tải trong tuần này">
                    <input value={form.chan_ly_tuan || ''} onChange={e => setForm(f=>({...f,chan_ly_tuan:e.target.value}))} className={INPUT} />
                  </Field>
                  <Field label="Ghi chú sản xuất" tooltip="Ghi chú kỹ thuật, yêu cầu đặc biệt cho team sản xuất tuần này">
                    <textarea value={form.ghi_chu_san_xuat || ''} onChange={e => setForm(f=>({...f,ghi_chu_san_xuat:e.target.value}))} rows={2} className={TEXTAREA} />
                  </Field>
                  <div className="flex gap-2">
                    <Tooltip text="Lưu thay đổi kế hoạch tuần này">
                      <button onClick={save} disabled={saving} className={BTN_AMBER}>
                        {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Lưu
                      </button>
                    </Tooltip>
                    <button onClick={() => setEdit(false)} className={BTN_GHOST}>Huỷ</button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

const EMPTY_WP = { tuan_so: '', tap_bat_dau: '', tap_ket_thuc: '', chu_de: '', muc_tieu_cam_xuc: '', su_kien_chinh: '', hat_gieo: '', chan_ly_tuan: '', ghi_chu_san_xuat: '' }

// ─── Weekly Tab ───────────────────────────────────────────────────────────────
function WeeklyTab({ data, uid, onRefresh }) {
  const { weekly_plans = [], current_ep } = data
  const [adding, setAdding]     = useState(false)
  const [form, setForm]         = useState({ ...EMPTY_WP })
  const [saving, setSaving]     = useState(false)
  const [toDelete, setToDelete] = useState(null)

  const set = (k) => (v) => setForm(f => ({ ...f, [k]: v }))
  const sorted = [...weekly_plans].sort((a, b) => a.tap_bat_dau - b.tap_bat_dau)

  const add = async () => {
    if (!form.chu_de || !form.tap_bat_dau || !form.tap_ket_thuc) {
      toast.error('Nhập chủ đề và phạm vi tập'); return
    }
    setSaving(true)
    try {
      await calendarApi.addWeekly(uid, {
        ...form,
        tuan_so:     form.tuan_so     ? Number(form.tuan_so) : (weekly_plans.length + 1),
        tap_bat_dau: Number(form.tap_bat_dau),
        tap_ket_thuc: Number(form.tap_ket_thuc),
      })
      toast.success('Đã thêm lịch tuần')
      setAdding(false); setForm({ ...EMPTY_WP }); onRefresh()
    } catch { toast.error('Thêm thất bại') }
    finally { setSaving(false) }
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    try {
      await calendarApi.deleteWeekly(uid, toDelete.id)
      toast.success('Đã xóa kế hoạch tuần')
      onRefresh()
    } catch { toast.error('Xóa thất bại') }
    finally { setToDelete(null) }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-500">{weekly_plans.length} tuần</span>
        <Tooltip text="Thêm kế hoạch cho một tuần sản xuất mới — định nghĩa chủ đề, mục tiêu cảm xúc và hạt gieo">
          <button onClick={() => setAdding(!adding)} className={BTN_AMBER}>
            <Plus size={13} /> Thêm Tuần
          </button>
        </Tooltip>
      </div>

      <AnimatePresence>
        {adding && (
          <motion.div
            initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            className="p-4 rounded-2xl bg-gray-900 border border-amber-500/25 space-y-3"
          >
            <h4 className="text-sm font-semibold text-gray-200">Thêm Kế Hoạch Tuần Mới</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              <Field label="Tuần số" tooltip="Số thứ tự của tuần trong kế hoạch sản xuất">
                <input type="number" value={form.tuan_so} onChange={e => set('tuan_so')(e.target.value)} placeholder={String(weekly_plans.length + 1)} className={INPUT} />
              </Field>
              <Field label="Tập bắt đầu *" tooltip="Số tập đầu tiên của tuần này">
                <input type="number" value={form.tap_bat_dau} onChange={e => set('tap_bat_dau')(e.target.value)} placeholder="1" className={INPUT} />
              </Field>
              <Field label="Tập kết thúc *" tooltip="Số tập cuối cùng của tuần này">
                <input type="number" value={form.tap_ket_thuc} onChange={e => set('tap_ket_thuc')(e.target.value)} placeholder="7" className={INPUT} />
              </Field>
            </div>
            <Field label="Chủ đề tuần *" tooltip="Narrative arc hoặc chủ đề trung tâm của tuần này">
              <input value={form.chu_de} onChange={e => set('chu_de')(e.target.value)} placeholder="VD: Căng thẳng đạt đỉnh — sự phản bội được tiết lộ" className={INPUT} />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Field label="Mục tiêu cảm xúc" tooltip="Cảm xúc mà khán giả sẽ trải qua chủ yếu trong tuần này">
                <input value={form.muc_tieu_cam_xuc} onChange={e => set('muc_tieu_cam_xuc')(e.target.value)} placeholder="Lo lắng + tức giận" className={INPUT} />
              </Field>
              <Field label="Hạt gieo tuần" tooltip="Chi tiết hay hint cần gieo trong tuần để chuẩn bị cho tương lai">
                <input value={form.hat_gieo} onChange={e => set('hat_gieo')(e.target.value)} placeholder="Nhân vật X đột ngột biến mất..." className={INPUT} />
              </Field>
            </div>
            <Field label="Sự kiện chính" tooltip="Turning point hoặc sự kiện nổi bật nhất trong tuần">
              <textarea value={form.su_kien_chinh} onChange={e => set('su_kien_chinh')(e.target.value)} placeholder="Sự kiện lớn xảy ra..." rows={2} className={TEXTAREA} />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Field label="Chân lý tuần" tooltip="Message hoặc chân lý được truyền tải trong tuần này">
                <input value={form.chan_ly_tuan} onChange={e => set('chan_ly_tuan')(e.target.value)} placeholder='"Tin tưởng là con dao hai lưỡi"' className={INPUT} />
              </Field>
              <Field label="Ghi chú sản xuất" tooltip="Yêu cầu đặc biệt cho team kỹ thuật, âm thanh, hình ảnh...">
                <input value={form.ghi_chu_san_xuat} onChange={e => set('ghi_chu_san_xuat')(e.target.value)} placeholder="Cần 2 diễn viên mới..." className={INPUT} />
              </Field>
            </div>
            <div className="flex gap-2">
              <Tooltip text="Thêm kế hoạch tuần này vào lịch sản xuất">
                <button onClick={add} disabled={saving} className={BTN_AMBER}>
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Thêm Tuần
                </button>
              </Tooltip>
              <button onClick={() => { setAdding(false); setForm({ ...EMPTY_WP }) }} className={BTN_GHOST}>Huỷ</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="space-y-3">
        {sorted.length === 0 && (
          <div className="text-center py-12 text-gray-700">
            <Calendar size={28} className="mx-auto mb-2 opacity-20" />
            <p className="text-sm">Chưa có kế hoạch tuần — thêm tuần đầu tiên!</p>
          </div>
        )}
        {sorted.map(w => (
          <WeeklyCard key={w.id} w={w} uid={uid} currentEp={current_ep} onRefresh={onRefresh} onDeleteRequest={setToDelete} />
        ))}
      </div>

      <AnimatePresence>
        {toDelete && (
          <ConfirmModal
            title={`Xóa Tuần ${toDelete.tuan_so}?`}
            message={`Kế hoạch tuần "${toDelete.chu_de}" sẽ bị xóa. Hành động này không thể hoàn tác.`}
            confirmLabel="Xóa tuần"
            onConfirm={confirmDelete}
            onCancel={() => setToDelete(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Event Card ───────────────────────────────────────────────────────────────
function EventCard({ ev, uid, onRefresh, onDeleteRequest }) {
  const cfg = EVENT_TYPE_CONFIG[ev.loai] || EVENT_TYPE_CONFIG.custom
  const [open, setOpen]     = useState(false)
  const [editing, setEdit]  = useState(false)
  const [form, setForm]     = useState({ ...ev })
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    try {
      const body = { ...form }
      if (body.tap) body.tap = Number(body.tap)
      await calendarApi.updateEvent(uid, ev.id, body)
      toast.success('Đã cập nhật sự kiện')
      setEdit(false); onRefresh()
    } catch { toast.error('Cập nhật thất bại') }
    finally { setSaving(false) }
  }

  return (
    <div className={`rounded-2xl border overflow-hidden ${ev.is_complete ? 'border-green-500/30 bg-green-500/5' : `${cfg.border} ${cfg.bg}`}`}>
      <div className="flex items-center gap-3 px-4 py-3 cursor-pointer" onClick={() => setOpen(!open)}>
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-lg shrink-0 ${cfg.bg} ${cfg.color} border ${cfg.border}`}>{cfg.label}</span>
        <div className="flex-1 min-w-0">
          <p className="text-sm text-white truncate">{ev.ten}</p>
          <p className="text-xs text-gray-500">Tập {ev.tap}</p>
        </div>
        {ev.is_complete && <CheckCircle2 size={13} className="text-green-400 shrink-0" />}
        {open ? <ChevronDown size={13} className="text-gray-600 shrink-0" /> : <ChevronRight size={13} className="text-gray-600 shrink-0" />}
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 py-4 border-t border-gray-800/50 space-y-3">
              {!editing ? (
                <>
                  {ev.mo_ta && <p className="text-sm text-gray-400">{ev.mo_ta}</p>}
                  {ev.muc_tieu && <p className="text-xs text-gray-500">🎯 Mục tiêu: {ev.muc_tieu}</p>}
                  {ev.yeu_cau_san_xuat && <p className="text-xs text-gray-500">🎬 Sản xuất: {ev.yeu_cau_san_xuat}</p>}
                  {ev.chuan_bi_truoc_bao_nhieu_tap > 0 && (
                    <p className="text-xs text-gray-600">⏱ Cần chuẩn bị trước {ev.chuan_bi_truoc_bao_nhieu_tap} tập</p>
                  )}
                  {ev.ket_qua_thuc_te && <p className="text-xs text-green-400/80">✅ Kết quả: {ev.ket_qua_thuc_te}</p>}
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox" id={`ev-${ev.id}`} checked={ev.is_complete || false}
                      onChange={async e => {
                        try { await calendarApi.updateEvent(uid, ev.id, { is_complete: e.target.checked }); onRefresh() }
                        catch { toast.error('Lỗi') }
                      }}
                      className="accent-green-500"
                    />
                    <label htmlFor={`ev-${ev.id}`} className="text-xs text-gray-500 cursor-pointer">Sự kiện đã hoàn thành</label>
                  </div>
                  <div className="flex gap-2">
                    <Tooltip text="Chỉnh sửa thông tin sự kiện này">
                      <button onClick={() => { setForm({ ...ev }); setEdit(true) }} className={BTN_GHOST}>
                        <Edit3 size={12} /> Sửa
                      </button>
                    </Tooltip>
                    <Tooltip text="Xóa sự kiện này">
                      <button
                        onClick={() => onDeleteRequest(ev)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs min-h-[40px] sm:min-h-[44px] text-red-400 border border-red-500/20 hover:bg-red-500/10 transition-all"
                      >
                        <Trash2 size={12} /> Xóa
                      </button>
                    </Tooltip>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Field label="Tên sự kiện" tooltip="Tên ngắn gọn của sự kiện đặc biệt này">
                      <input value={form.ten || ''} onChange={e => setForm(f=>({...f,ten:e.target.value}))} className={INPUT} />
                    </Field>
                    <Field label="Tập" tooltip="Số tập sự kiện này diễn ra">
                      <input type="number" value={form.tap || ''} onChange={e => setForm(f=>({...f,tap:e.target.value}))} className={INPUT} />
                    </Field>
                  </div>
                  <Field label="Loại sự kiện" tooltip="Phân loại sự kiện để Agent hiểu tầm quan trọng và cách xử lý">
                    <select value={form.loai || 'custom'} onChange={e => setForm(f=>({...f,loai:e.target.value}))} className={SELECT}>
                      {Object.entries(EVENT_TYPE_CONFIG).map(([v, c]) => (
                        <option key={v} value={v} style={{ background: '#030712' }}>{c.label}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Mô tả" tooltip="Mô tả chi tiết sự kiện này">
                    <textarea value={form.mo_ta || ''} onChange={e => setForm(f=>({...f,mo_ta:e.target.value}))} rows={2} className={TEXTAREA} />
                  </Field>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Field label="Mục tiêu" tooltip="Mục tiêu muốn đạt được thông qua sự kiện này">
                      <input value={form.muc_tieu || ''} onChange={e => setForm(f=>({...f,muc_tieu:e.target.value}))} className={INPUT} />
                    </Field>
                    <Field label="Chuẩn bị trước (tập)" tooltip="Số tập cần chuẩn bị trước để sự kiện này có impact tối đa">
                      <input type="number" value={form.chuan_bi_truoc_bao_nhieu_tap || ''} onChange={e => setForm(f=>({...f,chuan_bi_truoc_bao_nhieu_tap:e.target.value}))} className={INPUT} />
                    </Field>
                  </div>
                  <Field label="Yêu cầu sản xuất" tooltip="Yêu cầu đặc biệt về kỹ thuật, diễn viên, đạo cụ cho sự kiện này">
                    <textarea value={form.yeu_cau_san_xuat || ''} onChange={e => setForm(f=>({...f,yeu_cau_san_xuat:e.target.value}))} rows={2} className={TEXTAREA} />
                  </Field>
                  {(ev.is_complete || form.is_complete) && (
                    <Field label="Kết quả thực tế" tooltip="Ghi lại kết quả thực tế sau khi sự kiện đã diễn ra — để học hỏi cho lần sau">
                      <textarea value={form.ket_qua_thuc_te || ''} onChange={e => setForm(f=>({...f,ket_qua_thuc_te:e.target.value}))} rows={2} className={TEXTAREA} />
                    </Field>
                  )}
                  <div className="flex gap-2">
                    <Tooltip text="Lưu thay đổi sự kiện này">
                      <button onClick={save} disabled={saving} className={BTN_AMBER}>
                        {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Lưu
                      </button>
                    </Tooltip>
                    <button onClick={() => setEdit(false)} className={BTN_GHOST}>Huỷ</button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

const EMPTY_EV = { ten: '', tap: '', loai: 'custom', mo_ta: '', muc_tieu: '', yeu_cau_san_xuat: '', chuan_bi_truoc_bao_nhieu_tap: 5 }

// ─── Events Tab ───────────────────────────────────────────────────────────────
function EventsTab({ data, uid, onRefresh }) {
  const { special_events = [] } = data
  const [adding, setAdding]     = useState(false)
  const [form, setForm]         = useState({ ...EMPTY_EV })
  const [saving, setSaving]     = useState(false)
  const [toDelete, setToDelete] = useState(null)

  const set = (k) => (v) => setForm(f => ({ ...f, [k]: v }))
  const sorted = [...special_events].sort((a, b) => a.tap - b.tap)

  const add = async () => {
    if (!form.ten || !form.tap) { toast.error('Nhập tên và số tập'); return }
    setSaving(true)
    try {
      await calendarApi.addEvent(uid, { ...form, tap: Number(form.tap), chuan_bi_truoc_bao_nhieu_tap: Number(form.chuan_bi_truoc_bao_nhieu_tap) })
      toast.success('Đã thêm sự kiện')
      setAdding(false); setForm({ ...EMPTY_EV }); onRefresh()
    } catch { toast.error('Thêm thất bại') }
    finally { setSaving(false) }
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    try {
      await calendarApi.deleteEvent(uid, toDelete.id)
      toast.success('Đã xóa sự kiện')
      onRefresh()
    } catch { toast.error('Xóa thất bại') }
    finally { setToDelete(null) }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-500">{special_events.length} sự kiện</span>
        <Tooltip text="Thêm sự kiện đặc biệt có kế hoạch — khai mạc, tiết lộ bí mật, viral spike, biến cố lớn...">
          <button onClick={() => setAdding(!adding)} className={BTN_AMBER}>
            <Plus size={13} /> Thêm Sự Kiện
          </button>
        </Tooltip>
      </div>

      <AnimatePresence>
        {adding && (
          <motion.div
            initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            className="p-4 rounded-2xl bg-gray-900 border border-amber-500/25 space-y-3"
          >
            <h4 className="text-sm font-semibold text-gray-200">Thêm Sự Kiện Đặc Biệt</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Field label="Tên sự kiện *" tooltip="Tên dễ nhớ cho sự kiện — VD: 'Tiết lộ cha Moses', 'Viral Spike tập 100'">
                <input value={form.ten} onChange={e => set('ten')(e.target.value)} placeholder="VD: Tiết lộ bí mật lớn..." className={INPUT} />
              </Field>
              <Field label="Tập *" tooltip="Số tập mà sự kiện này được lên kế hoạch diễn ra">
                <input type="number" value={form.tap} onChange={e => set('tap')(e.target.value)} placeholder="50" className={INPUT} />
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Field label="Loại sự kiện" tooltip="Phân loại giúp Agent và team sản xuất hiểu mức độ quan trọng">
                <select value={form.loai} onChange={e => set('loai')(e.target.value)} className={SELECT}>
                  {Object.entries(EVENT_TYPE_CONFIG).map(([v, c]) => (
                    <option key={v} value={v} style={{ background: '#030712' }}>{c.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Chuẩn bị trước (tập)" tooltip="Bao nhiêu tập trước cần bắt đầu chuẩn bị cho sự kiện này">
                <input type="number" value={form.chuan_bi_truoc_bao_nhieu_tap} onChange={e => set('chuan_bi_truoc_bao_nhieu_tap')(e.target.value)} placeholder="5" className={INPUT} />
              </Field>
            </div>
            <Field label="Mô tả" tooltip="Mô tả chi tiết chuyện gì sẽ xảy ra trong sự kiện này">
              <textarea value={form.mo_ta} onChange={e => set('mo_ta')(e.target.value)} placeholder="Chuyện gì sẽ xảy ra..." rows={2} className={TEXTAREA} />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Field label="Mục tiêu" tooltip="Mục tiêu narrative và engagement muốn đạt được">
                <input value={form.muc_tieu} onChange={e => set('muc_tieu')(e.target.value)} placeholder="Tăng retention, viral..." className={INPUT} />
              </Field>
              <Field label="Yêu cầu sản xuất" tooltip="Yêu cầu đặc biệt: diễn viên, đạo cụ, kỹ thuật">
                <input value={form.yeu_cau_san_xuat} onChange={e => set('yeu_cau_san_xuat')(e.target.value)} placeholder="Cần quay cảnh ngoại..." className={INPUT} />
              </Field>
            </div>
            <div className="flex gap-2">
              <Tooltip text="Thêm sự kiện này vào lịch vũ trụ">
                <button onClick={add} disabled={saving} className={BTN_AMBER}>
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Thêm
                </button>
              </Tooltip>
              <button onClick={() => { setAdding(false); setForm({ ...EMPTY_EV }) }} className={BTN_GHOST}>Huỷ</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="space-y-3">
        {sorted.length === 0 && (
          <div className="text-center py-12 text-gray-700">
            <Star size={28} className="mx-auto mb-2 opacity-20" />
            <p className="text-sm">Chưa có sự kiện đặc biệt nào</p>
          </div>
        )}
        {sorted.map(ev => (
          <EventCard key={ev.id} ev={ev} uid={uid} onRefresh={onRefresh} onDeleteRequest={setToDelete} />
        ))}
      </div>

      <AnimatePresence>
        {toDelete && (
          <ConfirmModal
            title={`Xóa sự kiện "${toDelete.ten}"?`}
            message="Sự kiện sẽ bị xóa khỏi lịch vũ trụ. Hành động này không thể hoàn tác."
            confirmLabel="Xóa sự kiện"
            onConfirm={confirmDelete}
            onCancel={() => setToDelete(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function CalendarPage() {
  const [universes, setUniverses] = useState([])
  const [uid, setUid]             = useState('')
  const [data, setData]           = useState(null)
  const [loading, setLoading]     = useState(false)
  const [activeTab, setActiveTab] = useState('dashboard')

  useEffect(() => {
    universeApi.listUniverses()
      .then(r => {
        const list = Array.isArray(r.data) ? r.data : (r.data?.items ?? r.data?.universes ?? [])
        setUniverses(list)
        if (list.length) setUid(prev => prev || String(list[0].id))
      })
      .catch(() => {})
  }, [])

  const load = useCallback(async () => {
    if (!uid) return
    setLoading(true)
    try {
      const r = await calendarApi.get(uid)
      setData(r.data)
    } catch { toast.error('Không tải được lịch vũ trụ') }
    finally { setLoading(false) }
  }, [uid])

  useEffect(() => { load() }, [load])

  return (
    <div className="flex flex-col h-full bg-gray-950">
      {/* Header */}
      <div className="px-3 sm:px-4 py-3 border-b border-gray-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-600/20 flex items-center justify-center shrink-0">
            <Calendar size={14} className="text-amber-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-white leading-none truncate">Lịch Vũ Trụ</h1>
            <p className="text-xs text-gray-600 mt-0.5 truncate">Xương sống hành trình sáng tạo</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Tooltip text="Chọn vũ trụ để xem và quản lý lịch — mỗi vũ trụ có lịch hành trình riêng biệt" position="bottom" maxWidth={260} className="flex-1 sm:flex-none min-w-0">
            <select
              value={uid}
              onChange={e => setUid(e.target.value)}
              className="w-full sm:w-auto sm:min-w-[160px] px-3 py-2 min-h-[40px] rounded-xl bg-gray-900 border border-gray-700 text-gray-200 text-sm focus:outline-none focus:border-amber-500/50 cursor-pointer transition-colors truncate"
            >
              <option value="" style={{ background: '#030712' }}>-- Chọn vũ trụ --</option>
              {universes.map(u => <option key={u.id} value={u.id} style={{ background: '#030712' }}>{u.name}</option>)}
            </select>
          </Tooltip>
          <Tooltip text="Tải lại dữ liệu lịch mới nhất" position="bottom">
            <button
              onClick={load}
              disabled={loading || !uid}
              className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-gray-800/60 hover:bg-gray-800 text-gray-500 hover:text-gray-200 border border-gray-700 transition-all shrink-0"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>
      </div>

      {!uid ? (
        <div className="flex-1 flex items-center justify-center text-gray-700">
          <div className="text-center">
            <Calendar size={36} className="mx-auto mb-3 opacity-20" />
            <p className="text-sm">Chọn một vũ trụ để xem lịch hành trình</p>
          </div>
        </div>
      ) : loading ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 size={22} className="animate-spin text-amber-400" />
        </div>
      ) : (
        <>
          {/* Tabs */}
          <div className="flex items-center gap-1 px-3 sm:px-4 py-2 border-b border-gray-800/60 shrink-0 overflow-x-auto scrollbar-hide">
            {TABS.map(tab => (
              <Tooltip key={tab.id} text={tab.tooltip} position="bottom" maxWidth={280}>
                <button
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
                    activeTab === tab.id
                      ? 'bg-amber-600/20 text-amber-300 border border-amber-500/30'
                      : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/60 border border-transparent'
                  }`}
                >
                  <tab.icon size={12} className="shrink-0" />
                  {tab.label}
                </button>
              </Tooltip>
            ))}
          </div>

          {/* Tab content */}
          {data && (
            <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.15 }}
                >
                  {activeTab === 'dashboard'  && <DashboardTab  data={data} uid={uid} />}
                  {activeTab === 'birth'      && <BirthDestTab  data={data} uid={uid} onRefresh={load} />}
                  {activeTab === 'milestones' && <MilestonesTab data={data} uid={uid} onRefresh={load} />}
                  {activeTab === 'weekly'     && <WeeklyTab     data={data} uid={uid} onRefresh={load} />}
                  {activeTab === 'events'     && <EventsTab     data={data} uid={uid} onRefresh={load} />}
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </>
      )}
    </div>
  )
}



