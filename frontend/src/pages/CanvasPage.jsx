/**
 * Canvas Intelligence — Bức tranh ghép của mỗi Vũ trụ
 *
 * Left panel : Chọn vũ trụ + bức tranh tổng thể (10 chiều cảm xúc)
 *              + Lịch sử mảnh ghép + Gap analysis
 * Right panel: Tab 1 — Xác nhận sau đăng (Staff Confirmation)
 *              Tab 2 — Thêm mảnh ghép thủ công (Admin / Founder)
 *
 * Features mới:
 *  ✅ Tooltip trên từng nút & input
 *  ✅ ConfirmModal cho Daily Pulse (ảnh hưởng toàn bộ vũ trụ)
 *  ✅ UI thêm mảnh ghép Founder Note (tab riêng, admin-only)
 *  ✅ getConfirm — pre-fill form nếu tập đã có xác nhận
 *  ✅ dailyPulse — nút admin trong header
 *  ✅ getGaps tab — chi tiết gap analysis riêng biệt
 *  ✅ Toàn bộ Tailwind tokens chuẩn project
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  PenTool, PlusCircle, CheckCircle2, AlertTriangle, Clock,
  ThumbsUp, ThumbsDown, Minus, Eye, Share2, Send, Loader2,
  RefreshCw, ChevronDown, Layers, BarChart2,
  Smile, Frown, Meh, Calendar, Zap, Target, TrendingUp,
  Search, Info, LayoutGrid, History, List, Plus, Trash2,
} from 'lucide-react'
import { canvasApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, TEXTAREA, SELECT, LABEL, BTN_PRIMARY, BTN_GHOST } from '@/lib/uiTokens'

// ─── Dimension configuration (mirrors backend CANVAS_DIMENSIONS) ──────────────
const DIMENSIONS = [
  { key: 'cam_xuc_buon', label: 'Nỗi buồn / Mất mát',    emoji: '😢', target: 0.6 },
  { key: 'cam_xuc_vui',  label: 'Chiến thắng / Niềm vui', emoji: '🎉', target: 0.6 },
  { key: 'cam_xuc_cang', label: 'Căng thẳng / Lo âu',    emoji: '😰', target: 0.7 },
  { key: 'cam_xuc_hai',  label: 'Hài hước / Nhẹ nhàng',   emoji: '😄', target: 0.4 },
  { key: 'xung_dot',     label: 'Xung đột / Drama',       emoji: '⚔️', target: 0.8 },
  { key: 'bi_an',        label: 'Bí ẩn / Tiết lộ',        emoji: '🔍', target: 0.7 },
  { key: 'tang_truong',  label: 'Tăng trưởng / Biến đổi', emoji: '🌱', target: 0.6 },
  { key: 'lien_ket',     label: 'Kết nối / Đồng cảm',     emoji: '🤝', target: 0.5 },
  { key: 'thi_giac',     label: 'Đa dạng thị giác',       emoji: '🎨', target: 0.5 },
  { key: 'nhip_do',      label: 'Đa dạng nhịp độ',        emoji: '⚡', target: 0.5 },
]

const DIM_MAP = Object.fromEntries(DIMENSIONS.map(d => [d.key, d]))

const PIECE_SOURCES = [
  { value: 'video_performance',  label: 'Video Performance',  cls: 'bg-blue-500/20 text-blue-300' },
  { value: 'staff_confirmation', label: 'Xác nhận NV',        cls: 'bg-violet-500/20 text-violet-300' },
  { value: 'time_passage',       label: 'Thời gian',          cls: 'bg-slate-500/20 text-slate-300' },
  { value: 'founder_note',       label: 'Founder',            cls: 'bg-amber-500/20 text-amber-300' },
  { value: 'system_analysis',    label: 'Hệ thống',           cls: 'bg-cyan-500/20 text-cyan-300' },
]

const SRC_MAP = Object.fromEntries(PIECE_SOURCES.map(s => [s.value, s]))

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
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[85vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className={`w-12 h-12 rounded-full flex items-center justify-center ${danger ? 'bg-amber-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={22} className={danger ? 'text-amber-400' : 'text-violet-400'} />
          </div>
          <div className="text-center">
            <h3 className="font-semibold text-white text-base">{title}</h3>
            <p className="text-sm text-gray-400 mt-1 leading-relaxed">{message}</p>
          </div>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] transition-all ${
              danger
                ? 'bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white'
                : 'bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── PieceSourceBadge ─────────────────────────────────────────────────────────
function PieceSourceBadge({ source }) {
  const s = SRC_MAP[source] || { label: source, cls: 'bg-gray-700/50 text-gray-400' }
  return (
    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${s.cls}`}>{s.label}</span>
  )
}

// ─── ColorDot ─────────────────────────────────────────────────────────────────
function ColorDot({ color }) {
  const map = { bright: 'bg-green-400', dim: 'bg-red-400', neutral: 'bg-slate-500' }
  return <span className={`inline-block w-2 h-2 rounded-full shrink-0 mt-0.5 ${map[color] || 'bg-slate-500'}`} />
}

// ─── Completion Ring ──────────────────────────────────────────────────────────
function CompletionRing({ pct }) {
  const r = 36
  const circ = 2 * Math.PI * r
  const offset = circ - (pct / 100) * circ
  const color = pct >= 70 ? '#22c55e' : pct >= 40 ? '#3b82f6' : '#f59e0b'
  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      <svg width="88" height="88" viewBox="0 0 88 88">
        <circle cx="44" cy="44" r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="6" />
        <motion.circle
          cx="44" cy="44" r={r} fill="none"
          stroke={color} strokeWidth="6"
          strokeDasharray={circ} strokeDashoffset={offset}
          strokeLinecap="round" transform="rotate(-90 44 44)"
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute text-center">
        <p className="text-lg font-bold text-white leading-none">{pct.toFixed(0)}%</p>
        <p className="text-[10px] text-gray-500 mt-0.5">hoàn thành</p>
      </div>
    </div>
  )
}

// ─── Dimension Bar ────────────────────────────────────────────────────────────
function DimensionBar({ dim, fill = 0, target = 0.6, pctComplete, status }) {
  const barColor = status === 'complete' ? 'bg-green-500' : status === 'good' ? 'bg-blue-500' : 'bg-amber-500'
  const gap = Math.max(0, target - fill)
  return (
    <div className="mb-3">
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm text-gray-300">
          {dim.emoji} {dim.label}
        </span>
        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 text-xs text-gray-500">
          {status === 'complete' && <CheckCircle2 size={11} className="text-green-400" />}
          {status === 'low' && <AlertTriangle size={11} className="text-amber-400" />}
          <span className="font-mono">{pctComplete.toFixed(0)}%</span>
        </div>
      </div>
      <div className="relative h-2 bg-gray-800 rounded-full overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${barColor}`}
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(pctComplete, 100)}%` }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
        />
        <div
          className="absolute top-0 h-full w-px bg-gray-500/60"
          style={{ left: `${target * 100}%` }}
          title={`Target: ${(target * 100).toFixed(0)}%`}
        />
      </div>
      {status === 'low' && gap > 0.1 && (
        <p className="text-[10px] text-amber-400/70 mt-0.5">
          Còn thiếu {(gap * 100).toFixed(0)}% — ưu tiên lấp đầy hôm nay
        </p>
      )}
    </div>
  )
}

// ─── Pieces Timeline ──────────────────────────────────────────────────────────
function PiecesTimeline({ pieces }) {
  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {pieces.map((p, i) => {
        const dim = DIM_MAP[p.dimension] || { emoji: '•', label: p.dimension }
        const isPos = p.delta > 0
        return (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.035 }}
            className="flex items-start gap-2.5 p-2.5 rounded-xl bg-gray-800/50 border border-gray-700/50"
          >
            <ColorDot color={p.color} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-gray-300">{dim.emoji} {dim.label}</span>
                <PieceSourceBadge source={p.source} />
                <span className={`text-xs font-mono ${isPos ? 'text-green-400' : 'text-red-400'}`}>
                  {isPos ? '+' : ''}{(p.delta * 100).toFixed(1)}%
                </span>
              </div>
              {p.reason && (
                <p className="text-[11px] text-gray-500 mt-0.5 leading-snug line-clamp-2">{p.reason}</p>
              )}
            </div>
            <span className="text-[10px] text-gray-600 shrink-0">
              {new Date(p.created_at).toLocaleDateString('vi-VN', { month: 'short', day: 'numeric' })}
            </span>
          </motion.div>
        )
      })}
    </div>
  )
}

// ─── Gap Card ─────────────────────────────────────────────────────────────────
function GapCard({ gap, index }) {
  const urgency = gap.gap > 0.4 ? 'high' : gap.gap > 0.2 ? 'medium' : 'low'
  const urgencyColors = {
    high:   { border: 'border-red-500/30',    bg: 'bg-red-500/5',    badge: 'bg-red-500/15 text-red-300',    label: 'Khẩn cấp' },
    medium: { border: 'border-amber-500/30',  bg: 'bg-amber-500/5',  badge: 'bg-amber-500/15 text-amber-300', label: 'Trung bình' },
    low:    { border: 'border-gray-700/50',   bg: 'bg-gray-800/30',  badge: 'bg-gray-700/50 text-gray-400',   label: 'Thấp' },
  }
  const c = urgencyColors[urgency]
  const fillPct = (gap.fill * 100).toFixed(0)
  const targetPct = (gap.target * 100).toFixed(0)
  const gapPct = (gap.gap * 100).toFixed(0)

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className={`p-3 rounded-xl border ${c.border} ${c.bg}`}
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4 mb-2">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-1.5">
          <span className="text-base">{gap.emoji}</span>
          <span className="text-sm font-medium text-gray-200">{gap.label}</span>
        </div>
        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${c.badge}`}>
          {c.label}
        </span>
      </div>
      <div className="flex items-center gap-3 text-xs text-gray-500">
        <span>Hiện tại: <span className="text-gray-300 font-mono">{fillPct}%</span></span>
        <span>Target: <span className="text-gray-300 font-mono">{targetPct}%</span></span>
        <span className="text-amber-400">Gap: <span className="font-mono">{gapPct}%</span></span>
      </div>
      <div className="mt-2 h-1.5 bg-gray-700 rounded-full overflow-hidden">
        <div
          className="h-full bg-amber-500 rounded-full transition-all duration-700"
          style={{ width: `${Math.min((gap.fill / Math.max(gap.target, 0.01)) * 100, 100)}%` }}
        />
      </div>
      {gap.recommendation && (
        <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">{gap.recommendation}</p>
      )}
    </motion.div>
  )
}

// ─── Staff Confirmation Form ──────────────────────────────────────────────────
function ConfirmForm({ onSubmit }) {
  const [episodeSearch, setEpisodeSearch] = useState('')
  const [searchLoading, setSearchLoading] = useState(false)
  const [existingConf, setExistingConf]   = useState(null)
  const [form, setForm] = useState({
    episode_id:         '',
    posted_on_time:     null,
    thumbnail_chosen:   '',
    thumbnail_notes:    '',
    view_2h:            '',
    view_target_2h:     '',
    view_velocity:      '',
    comment_sentiment:  '',
    comment_notes:      '',
    questions_about:    '',
    issues_encountered: '',
    what_worked:        '',
  })
  const [submitting, setSubmitting] = useState(false)

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }))

  // Load existing confirmation to pre-fill
  async function loadExisting() {
    if (!episodeSearch) return
    const epId = parseInt(episodeSearch)
    if (isNaN(epId)) { toast.error('Episode ID phải là số'); return }
    setSearchLoading(true)
    try {
      const r = await canvasApi.getConfirm(epId)
      const c = r.data
      setExistingConf(c)
      setForm(f => ({
        ...f,
        episode_id:         String(c.episode_id || epId),
        posted_on_time:     c.posted_on_time ?? null,
        thumbnail_chosen:   c.thumbnail_chosen || '',
        thumbnail_notes:    c.thumbnail_notes || '',
        view_2h:            c.view_2h != null ? String(c.view_2h) : '',
        view_target_2h:     c.view_target_2h != null ? String(c.view_target_2h) : '',
        view_velocity:      c.view_velocity || '',
        comment_sentiment:  c.comment_sentiment || '',
        comment_notes:      c.comment_notes || '',
        questions_about:    c.questions_about || '',
        issues_encountered: c.issues_encountered || '',
        what_worked:        c.what_worked || '',
      }))
      toast.success(`Đã tải xác nhận tập #${epId}`)
    } catch {
      // 404 means no existing confirmation — just set the episode_id
      setExistingConf(null)
      setForm(f => ({ ...f, episode_id: String(epId) }))
      toast('Tập này chưa có xác nhận — điền mới', { icon: 'ℹ️' })
    } finally {
      setSearchLoading(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.episode_id) { toast.error('Vui lòng nhập Episode ID'); return }
    setSubmitting(true)
    try {
      await canvasApi.submitConfirm({
        episode_id:          parseInt(form.episode_id),
        posted_on_time:      form.posted_on_time,
        thumbnail_chosen:    form.thumbnail_chosen  || undefined,
        thumbnail_notes:     form.thumbnail_notes   || undefined,
        view_2h:             form.view_2h           ? parseInt(form.view_2h) : undefined,
        view_target_2h:      form.view_target_2h    ? parseInt(form.view_target_2h) : undefined,
        view_velocity:       form.view_velocity     || undefined,
        comment_sentiment:   form.comment_sentiment || undefined,
        comment_notes:       form.comment_notes     || undefined,
        questions_about:     form.questions_about   || undefined,
        issues_encountered:  form.issues_encountered || undefined,
        what_worked:         form.what_worked        || undefined,
      })
      toast.success('✅ Xác nhận đã lưu — canvas đang cập nhật!')
      setExistingConf(null)
      setEpisodeSearch('')
      setForm({
        episode_id: '', posted_on_time: null, thumbnail_chosen: '',
        thumbnail_notes: '', view_2h: '', view_target_2h: '',
        view_velocity: '', comment_sentiment: '', comment_notes: '',
        questions_about: '', issues_encountered: '', what_worked: '',
      })
      onSubmit?.()
    } catch {
      toast.error('Lỗi khi lưu xác nhận')
    } finally {
      setSubmitting(false)
    }
  }

  function ToggleGroup({ label, options, value, onChange, tooltip }) {
    return (
      <div>
        <div className="flex items-center gap-1.5 mb-2">
          <label className="text-xs font-semibold text-gray-300">{label}</label>
          {tooltip && (
            <Tooltip text={tooltip} position="right" maxWidth={260}>
              <Info size={11} className="text-gray-600 cursor-help" />
            </Tooltip>
          )}
        </div>
        <div className="flex gap-2">
          {options.map(([val, lbl, activeClass]) => (
            <button
              key={val}
              type="button"
              onClick={() => onChange(value === val ? null : val)}
              className={`flex-1 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-all border ${
                value === val
                  ? `${activeClass} border-transparent text-white shadow-sm`
                  : 'border-gray-700/80 bg-gray-900/60 text-gray-500 hover:bg-gray-800 hover:text-gray-300 hover:border-gray-600'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>
    )
  }

  const SectionCard = ({ children, className = '' }) => (
    <div className={`p-3.5 rounded-2xl bg-gray-900/60 border border-gray-800/80 space-y-3.5 ${className}`}>
      {children}
    </div>
  )

  const FieldLabel = ({ children, tooltip, tooltipWidth = 260 }) => (
    <div className="flex items-center gap-1.5 mb-1.5">
      <label className="text-xs font-semibold text-gray-300">{children}</label>
      {tooltip && (
        <Tooltip text={tooltip} position="right" maxWidth={tooltipWidth}>
          <Info size={11} className="text-gray-600 cursor-help" />
        </Tooltip>
      )}
    </div>
  )

  return (
    <form onSubmit={handleSubmit} className="space-y-3">

      {/* ── Section 1: Episode ─────────────────────────────────────────────── */}
      <SectionCard>
        {/* Search row */}
        <div>
          <FieldLabel tooltip="Nhập ID tập phim. Nhấn nút tìm để tải xác nhận cũ (nếu đã có) hoặc điền mới.">
            Tìm / nhập Episode ID
          </FieldLabel>
          <div className="flex gap-2">
            <input
              type="number"
              value={episodeSearch}
              onChange={e => setEpisodeSearch(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), loadExisting())}
              placeholder="VD: 123"
              className={INPUT}
            />
            <Tooltip text="Tải xác nhận cũ nếu tập này đã được xác nhận trước đây">
              <button
                type="button"
                onClick={loadExisting}
                disabled={searchLoading || !episodeSearch}
                className={BTN_GHOST}
              >
                {searchLoading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
              </button>
            </Tooltip>
          </div>
          {existingConf && (
            <p className="text-[11px] text-emerald-400 mt-1.5 flex items-center gap-1">
              <span>✅</span> Đã tải — có thể chỉnh sửa và lưu lại
            </p>
          )}
        </div>

        {/* Episode ID controlled */}
        <div>
          <FieldLabel tooltip="ID của tập phim cần xác nhận. Điền Episode ID trước khi lưu." tooltipWidth={240}>
            Episode ID <span className="text-red-400 ml-0.5">*</span>
          </FieldLabel>
          <input
            type="number"
            value={form.episode_id}
            onChange={e => set('episode_id', e.target.value)}
            placeholder="123"
            className={INPUT}
          />
        </div>

        {/* Posted on time */}
        <ToggleGroup
          label="Đăng đúng giờ?"
          tooltip="Ghi nhận việc đăng đúng/trễ giờ giúp hệ thống học được nhịp sản xuất thực tế và tự điều chỉnh lịch buffer."
          value={form.posted_on_time}
          onChange={v => set('posted_on_time', v)}
          options={[
            [true,  '✅ Đúng giờ', 'bg-emerald-600'],
            [false, '⏰ Trễ',      'bg-red-600'],
          ]}
        />
      </SectionCard>

      {/* ── Section 2: Thumbnail ───────────────────────────────────────────── */}
      <SectionCard>
        <div>
          <FieldLabel tooltip="Hệ thống học được thumbnail A hay B hiệu quả hơn với Universe này — dữ liệu quý giá để cải thiện thiết kế sau." tooltipWidth={260}>
            Thumbnail đã chọn
          </FieldLabel>
          <div className="flex gap-2 mb-2.5">
            {['A', 'B', 'custom'].map(v => (
              <button
                key={v}
                type="button"
                onClick={() => set('thumbnail_chosen', form.thumbnail_chosen === v ? '' : v)}
                className={`flex-1 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-all border ${
                  form.thumbnail_chosen === v
                    ? 'bg-amber-600 border-transparent text-white shadow-sm shadow-amber-600/20'
                    : 'border-gray-700/80 bg-gray-900/60 text-gray-500 hover:bg-gray-800 hover:text-gray-300 hover:border-gray-600'
                }`}
              >
                {v === 'custom' ? '🎨 Tùy chỉnh' : `Thumbnail ${v}`}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={form.thumbnail_notes}
            onChange={e => set('thumbnail_notes', e.target.value)}
            placeholder="Ghi chú về thumbnail..."
            className={INPUT}
          />
        </div>
      </SectionCard>

      {/* ── Section 3: Views ──────────────────────────────────────────────── */}
      <SectionCard>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <FieldLabel tooltip="Số view thực tế 2 giờ sau khi đăng. So sánh với target để đánh giá hiệu suất." tooltipWidth={220}>
              View thực tế (2h)
            </FieldLabel>
            <input
              type="number"
              value={form.view_2h}
              onChange={e => set('view_2h', e.target.value)}
              placeholder="15000"
              className={INPUT}
            />
          </div>
          <div>
            <FieldLabel tooltip="Target view kỳ vọng trong 2h đầu. Dùng để tính tỷ lệ đạt target." tooltipWidth={220}>
              View target (2h)
            </FieldLabel>
            <input
              type="number"
              value={form.view_target_2h}
              onChange={e => set('view_target_2h', e.target.value)}
              placeholder="12000"
              className={INPUT}
            />
          </div>
        </div>

        <ToggleGroup
          label="Tốc độ view"
          tooltip="Đánh giá nhanh: video đang vượt target, đúng track, hay dưới kỳ vọng? Giúp Agent điều chỉnh kế hoạch nội dung ngày tiếp theo."
          value={form.view_velocity}
          onChange={v => set('view_velocity', v)}
          options={[
            ['above',    '🚀 Vượt', 'bg-emerald-600'],
            ['on_track', '✅ Đúng', 'bg-blue-600'],
            ['below',    '📉 Dưới', 'bg-red-600'],
          ]}
        />
      </SectionCard>

      {/* ── Section 4: Comments ───────────────────────────────────────────── */}
      <SectionCard>
        <ToggleGroup
          label="Cảm xúc comment"
          tooltip="Hệ thống đọc sentiment comment để hiểu phản ứng cảm xúc của khán giả — dữ liệu quan trọng để điều chỉnh chiều cảm xúc canvas."
          value={form.comment_sentiment}
          onChange={v => set('comment_sentiment', v)}
          options={[
            ['positive', '😊 Tích cực',   'bg-emerald-600'],
            ['neutral',  '😐 Bình thường', 'bg-slate-600'],
            ['negative', '😠 Tiêu cực',    'bg-red-600'],
          ]}
        />

        <div>
          <FieldLabel tooltip="Ghi lại comment nổi bật, bình luận đáng chú ý, hoặc trending topic trong phần comment." tooltipWidth={260}>
            Ghi chú comment
          </FieldLabel>
          <textarea
            value={form.comment_notes}
            onChange={e => set('comment_notes', e.target.value)}
            placeholder="Comment nổi bật, bình luận đáng chú ý..."
            rows={2}
            className={TEXTAREA}
          />
        </div>

        <div>
          <FieldLabel tooltip="Khán giả đang hỏi gì trong comment? VD: 'Ai là cha của X?', 'Bao giờ có tập tiếp?'... Hệ thống dùng để điền vào chiều Bí ẩn của canvas." tooltipWidth={280}>
            Khán giả đang hỏi về gì?
          </FieldLabel>
          <textarea
            value={form.questions_about}
            onChange={e => set('questions_about', e.target.value)}
            placeholder="VD: Ai là cha của nhân vật X? Khi nào có tập tiếp?"
            rows={2}
            className={TEXTAREA}
          />
        </div>
      </SectionCard>

      {/* ── Section 5: Retrospective ──────────────────────────────────────── */}
      <SectionCard>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <FieldLabel tooltip="Hook tốt, nhạc phù hợp, cảnh quay ấn tượng... Hệ thống học từ điều này để lặp lại thành công." tooltipWidth={240}>
              Cái gì hoạt động tốt?
            </FieldLabel>
            <textarea
              value={form.what_worked}
              onChange={e => set('what_worked', e.target.value)}
              placeholder="Hook tốt, nhạc phù hợp..."
              rows={3}
              className={TEXTAREA}
            />
          </div>
          <div>
            <FieldLabel tooltip="Render lỗi, voice sai giọng, đăng trễ... Hệ thống ghi nhận để tránh lặp lại trong tương lai." tooltipWidth={240}>
              Vấn đề gặp phải?
            </FieldLabel>
            <textarea
              value={form.issues_encountered}
              onChange={e => set('issues_encountered', e.target.value)}
              placeholder="Render lỗi, voice sai giọng..."
              rows={3}
              className={TEXTAREA}
            />
          </div>
        </div>
      </SectionCard>

      {/* ── Submit ────────────────────────────────────────────────────────── */}
      <button
        type="submit"
        disabled={submitting || !form.episode_id}
        className={`w-full ${BTN_PRIMARY} py-2.5`}
      >
        {submitting
          ? <><Loader2 size={15} className="animate-spin" /> Đang lưu...</>
          : <><Send size={15} /> {existingConf ? 'Cập nhật xác nhận' : 'Lưu xác nhận — cập nhật canvas'}</>
        }
      </button>
    </form>
  )
}

// ─── Add Piece Form (Admin / Founder Note) ────────────────────────────────────
function AddPieceForm({ universeId, onDone }) {
  const [form, setForm] = useState({
    universe_id:   universeId || '',
    dimension_key: 'xung_dot',
    value_delta:   '0.05',
    reason:        '',
    source:        'founder_note',
    color:         'neutral',
    episode_id:    '',
  })
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (universeId) setForm(f => ({ ...f, universe_id: universeId }))
  }, [universeId])

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.reason.trim()) { toast.error('Vui lòng nhập lý do'); return }
    const delta = parseFloat(form.value_delta)
    if (isNaN(delta) || delta === 0) { toast.error('Delta phải là số khác 0 (VD: 0.05 hoặc -0.05)'); return }
    setSubmitting(true)
    try {
      await canvasApi.addPiece({
        universe_id:   parseInt(form.universe_id) || universeId,
        dimension_key: form.dimension_key,
        value_delta:   delta,
        reason:        form.reason.trim(),
        source:        form.source,
        color:         form.color,
        episode_id:    form.episode_id ? parseInt(form.episode_id) : undefined,
      })
      toast.success('✅ Mảnh ghép đã được thêm vào canvas!')
      setForm(f => ({ ...f, reason: '', value_delta: '0.05', episode_id: '' }))
      onDone?.()
    } catch (err) {
      const msg = err?.response?.data?.detail || 'Lỗi khi thêm mảnh ghép'
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const deltaVal = parseFloat(form.value_delta) || 0

  return (
    <form onSubmit={handleSubmit} className="space-y-2 sm:space-y-3 md:space-y-4">
      <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20">
        <p className="text-xs text-amber-400 leading-relaxed">
          <strong>Founder Note</strong> — Thêm thủ công mảnh ghép vào canvas. Dùng khi bạn có insight quan sát bên ngoài mà hệ thống chưa tự ghi nhận.
        </p>
      </div>

      {/* Dimension */}
      <div>
        <Tooltip text="Chọn chiều cảm xúc bạn muốn tác động. Mỗi chiều có giá trị từ 0 đến 1." position="right" maxWidth={260} className="block w-full">
          <label className={LABEL}>Chiều cảm xúc</label>
        </Tooltip>
        <select value={form.dimension_key} onChange={e => set('dimension_key', e.target.value)} className={SELECT}>
          {DIMENSIONS.map(d => (
            <option key={d.key} value={d.key} style={{ background: '#030712' }}>
              {d.emoji} {d.label}
            </option>
          ))}
        </select>
      </div>

      {/* Delta */}
      <div>
        <Tooltip text="Giá trị thay đổi. Dương (+) = tăng chiều này. Âm (-) = giảm. Phạm vi thực tế: ±0.01 đến ±0.10 mỗi mảnh ghép." position="right" maxWidth={280} className="block w-full">
          <label className={LABEL}>
            Delta (thay đổi)
            <span className={`ml-2 text-[11px] font-mono px-1.5 rounded ${deltaVal > 0 ? 'text-green-400' : deltaVal < 0 ? 'text-red-400' : 'text-gray-500'}`}>
              {deltaVal > 0 ? '+' : ''}{(deltaVal * 100).toFixed(1)}%
            </span>
          </label>
        </Tooltip>
        <input
          type="number"
          step="0.01"
          min="-1"
          max="1"
          value={form.value_delta}
          onChange={e => set('value_delta', e.target.value)}
          placeholder="0.05"
          className={INPUT}
        />
      </div>

      {/* Source */}
      <div>
        <Tooltip text="Nguồn gốc của mảnh ghép. Founder Note = quan sát trực tiếp của founder." position="right" maxWidth={240} className="block w-full">
          <label className={LABEL}>Nguồn</label>
        </Tooltip>
        <select value={form.source} onChange={e => set('source', e.target.value)} className={SELECT}>
          {PIECE_SOURCES.map(s => (
            <option key={s.value} value={s.value} style={{ background: '#030712' }}>{s.label}</option>
          ))}
        </select>
      </div>

      {/* Color */}
      <div>
        <Tooltip text="Màu sắc biểu thị tính chất mảnh ghép: Sáng = tốt/tích cực, Tối = xấu/tiêu cực, Trung lập = thông tin." position="right" maxWidth={280} className="block w-full">
          <label className={LABEL}>Màu mảnh ghép</label>
        </Tooltip>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          {[
            ['bright',  '🟢 Sáng',    'border-green-600 bg-green-600/15 text-green-300'],
            ['neutral', '⚪ Trung lập', 'border-gray-600 bg-gray-700/40 text-gray-300'],
            ['dim',     '🔴 Tối',      'border-red-600 bg-red-600/15 text-red-300'],
          ].map(([val, lbl, activeClass]) => (
            <button
              key={val}
              type="button"
              onClick={() => set('color', val)}
              className={`flex-1 py-2 min-h-[40px] rounded-xl text-xs font-medium transition-all border ${
                form.color === val ? activeClass : 'border-gray-700 bg-gray-900 text-gray-500 hover:bg-gray-800'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Episode ID (optional) */}
      <div>
        <Tooltip text="Liên kết mảnh ghép với một tập phim cụ thể (tùy chọn). Để trống nếu không liên quan đến tập nào." position="right" maxWidth={260} className="block w-full">
          <label className={LABEL}>Episode ID (tùy chọn)</label>
        </Tooltip>
        <input
          type="number"
          value={form.episode_id}
          onChange={e => set('episode_id', e.target.value)}
          placeholder="Để trống nếu không liên quan"
          className={INPUT}
        />
      </div>

      {/* Reason */}
      <div>
        <Tooltip text="Mô tả lý do thêm mảnh ghép này. VD: 'Khán giả phản hồi mạnh về cảnh X — Universe cần thêm chiều cảm xúc này'" position="right" maxWidth={280} className="block w-full">
          <label className={LABEL}>Lý do / Ghi chú <span className="text-red-400">*</span></label>
        </Tooltip>
        <textarea
          value={form.reason}
          onChange={e => set('reason', e.target.value)}
          placeholder="VD: Khán giả phản hồi mạnh về cảnh X — cần tăng chiều cảm xúc này..."
          rows={3}
          className={TEXTAREA}
        />
      </div>

      <Tooltip text="Thêm mảnh ghép thủ công vào canvas của vũ trụ đang chọn. Yêu cầu quyền Admin." position="top" maxWidth={280}>
        <button
          type="submit"
          disabled={submitting || !form.reason.trim()}
          className={`w-full ${BTN_PRIMARY} py-2.5`}
        >
          {submitting
            ? <><Loader2 size={15} className="animate-spin" /> Đang thêm...</>
            : <><Plus size={15} /> Thêm mảnh ghép Founder Note</>
          }
        </button>
      </Tooltip>
    </form>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function CanvasPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [universes, setUniverses]   = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [canvas, setCanvas]         = useState(null)
  const [gaps, setGaps]             = useState([])
  const [loading, setLoading]       = useState(false)
  const [gapsLoading, setGapsLoading] = useState(false)
  const [globalStats, setGlobalStats] = useState(null)
  const [showPieces, setShowPieces] = useState(false)
  const [leftTab, setLeftTab]       = useState('canvas')  // 'canvas' | 'gaps'
  const [rightTab, setRightTab]     = useState('confirm') // 'confirm' | 'add'
  const [confirmPulse, setConfirmPulse] = useState(false)
  const [pulseLoading, setPulseLoading] = useState(false)
  const [showRightPanel, setShowRightPanel] = useState(false)

  // Load universe list
  useEffect(() => {
    universeApi.listUniverses()
      .then(r => {
        const list = Array.isArray(r.data) ? r.data : (r.data?.items || [])
        setUniverses(list)
        if (list.length > 0) setSelectedId(prev => prev || list[0].id)
      })
      .catch(() => {})
    canvasApi.stats()
      .then(r => setGlobalStats(r.data))
      .catch(() => {})
  }, [])

  // Load canvas state
  const loadCanvas = useCallback(() => {
    if (!selectedId) return
    setLoading(true)
    canvasApi.getCanvas(selectedId)
      .then(r => setCanvas(r.data))
      .catch(() => toast.error('Không tải được canvas'))
      .finally(() => setLoading(false))
  }, [selectedId])

  // Load gaps
  const loadGaps = useCallback(() => {
    if (!selectedId) return
    setGapsLoading(true)
    canvasApi.getGaps(selectedId)
      .then(r => setGaps(Array.isArray(r.data) ? r.data : []))
      .catch(() => {})
      .finally(() => setGapsLoading(false))
  }, [selectedId])

  useEffect(() => {
    loadCanvas()
    loadGaps()
  }, [loadCanvas, loadGaps])

  const handleRefresh = () => { loadCanvas(); loadGaps() }

  const handlePulse = async () => {
    setPulseLoading(true)
    try {
      const r = await canvasApi.dailyPulse()
      toast.success(`✅ Daily Pulse xong — ${r.data?.universes_processed ?? 0} vũ trụ đã được cập nhật`)
      loadCanvas()
      loadGaps()
    } catch {
      toast.error('Lỗi khi kích hoạt Daily Pulse')
    } finally {
      setPulseLoading(false)
      setConfirmPulse(false)
    }
  }

  // Derived state
  const dayCount     = canvas?.day_count ?? 0
  const pieceCount   = canvas?.piece_count ?? 0
  const dimensions   = canvas?.dimensions ?? []
  const gapAnalysis  = canvas?.gap_analysis ?? []
  const recentPieces = canvas?.recent_pieces ?? []
  const uniStats     = canvas?.stats ?? {}
  const topGaps      = (gaps.length > 0 ? gaps : gapAnalysis).filter(g => g.gap > 0.05)
  const strengths    = (gaps.length > 0 ? gaps : gapAnalysis).filter(g => g.pct_complete >= 70)
  const selectedUni  = universes.find(u => u.id === selectedId)

  // GET /canvas/state's total_completion is already a 0-100 percentage
  // (canvas_service.get_canvas_state multiplies the 0-1 ratio by 100 server-side).
  const completionPct = canvas?.total_completion ?? 0

  const LEFT_TABS = [
    { id: 'canvas', label: 'Bức tranh', icon: LayoutGrid, tooltip: 'Xem tổng quan canvas — 10 chiều cảm xúc và mức độ hoàn thành của vũ trụ' },
    { id: 'gaps',   label: 'Khoảng trống', icon: Target,  tooltip: 'Phân tích chi tiết các chiều cảm xúc đang thiếu — ưu tiên lấp đầy theo mức độ khẩn cấp' },
    { id: 'pieces', label: 'Lịch sử',   icon: History,    tooltip: 'Xem lịch sử tất cả mảnh ghép đã được thêm vào canvas' },
  ]

  const RIGHT_TABS = [
    { id: 'confirm', label: 'Xác nhận NV', icon: CheckCircle2, tooltip: 'Xác nhận sau khi đăng video — mỗi field là 1 data point để AI học' },
    // Founder Note ghi thẳng vào canvas — backend yêu cầu admin, ẩn tab với user thường để khớp quyền.
    ...(isAdmin ? [{ id: 'add', label: 'Founder Note', icon: Plus, tooltip: 'Thêm mảnh ghép thủ công (Yêu cầu quyền Admin)' }] : []),
  ]

  return (
    <div className="flex flex-col lg:flex-row h-full overflow-hidden bg-gray-950">
      {/* ══ Mobile panel switcher ═══════════════════════════════════════════ */}
      <div className="lg:hidden shrink-0 flex items-center gap-1 mx-3 mt-3 mb-1 p-1 rounded-2xl bg-gray-900 border border-gray-800">
        <button
          onClick={() => setShowRightPanel(false)}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold transition-all ${
            !showRightPanel ? 'bg-violet-600/20 text-violet-300' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <LayoutGrid size={14} /> Canvas
        </button>
        <button
          onClick={() => setShowRightPanel(true)}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold transition-all ${
            showRightPanel ? 'bg-violet-600/20 text-violet-300' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <PenTool size={14} /> Nhập liệu
        </button>
      </div>

      {/* ══ Left Panel ═══════════════════════════════════════════════════════ */}
      <div className={`flex-1 flex flex-col min-w-0 border-r border-gray-800 ${showRightPanel ? 'hidden lg:flex' : 'flex'}`}>

        {/* Header */}
        <div className="px-4 py-3 border-b border-gray-800 flex items-center justify-between flex-wrap gap-2 shrink-0">
          <div className="flex flex-row items-center gap-2.5 min-w-0 shrink">
            <div className="w-7 h-7 rounded-lg bg-violet-600/20 flex items-center justify-center">
              <PenTool size={14} className="text-violet-400" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-white leading-none">Canvas Intelligence</h1>
              <p className="text-[10px] text-gray-600 mt-0.5">Bức tranh ghép tích lũy</p>
            </div>
          </div>

          <div className="flex flex-row items-center gap-1.5">
            {/* Global stats chip */}
            {globalStats && (
              <Tooltip text={`Tổng toàn hệ thống: ${globalStats.total_universes} vũ trụ, ${globalStats.total_pieces} mảnh ghép, ${globalStats.total_staff_confirmations} xác nhận`} maxWidth={280}>
                <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-800/80 border border-gray-700/60">
                  <Layers size={11} className="text-violet-400" />
                  <span className="text-[11px] text-gray-400 font-mono">{globalStats.total_pieces ?? 0} mảnh</span>
                </div>
              </Tooltip>
            )}

            {/* Universe selector */}
            <Tooltip text="Chọn vũ trụ để xem canvas tích lũy — mỗi vũ trụ có bức tranh riêng biệt" position="bottom" maxWidth={260}>
              <select
                value={selectedId || ''}
                onChange={e => setSelectedId(Number(e.target.value))}
                className="px-2 sm:px-3 py-2 min-h-[40px] rounded-xl bg-gray-900 border border-gray-700 text-gray-200 text-xs sm:text-sm focus:outline-none focus:border-violet-500/60 cursor-pointer transition-colors w-[112px] sm:w-[150px]"
              >
                {universes.map(u => (
                  <option key={u.id} value={u.id} style={{ background: '#030712' }}>{u.name}</option>
                ))}
              </select>
            </Tooltip>

            {/* Daily Pulse — admin only (backend requires admin; hide for non-admins to match) */}
            {isAdmin && (
            <Tooltip text="[Admin] Kích hoạt Daily Pulse — ghi nhận ngày trôi qua cho TẤT CẢ vũ trụ, tạo mảnh ghép time_passage" position="bottom" maxWidth={280}>
              <button
                onClick={() => setConfirmPulse(true)}
                disabled={pulseLoading}
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] p-2.5 rounded-xl text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all disabled:opacity-40"
              >
                {pulseLoading ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
              </button>
            </Tooltip>
            )}

            {/* Refresh */}
            <Tooltip text="Tải lại dữ liệu canvas mới nhất từ server" position="bottom">
              <button
                onClick={handleRefresh}
                disabled={loading}
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] p-2.5 rounded-xl bg-gray-800/60 hover:bg-gray-800 text-gray-500 hover:text-gray-200 border border-gray-700 transition-all"
              >
                <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Left Tabs */}
        <div className="flex items-center gap-1 px-4 py-2 border-b border-gray-800/60 shrink-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {LEFT_TABS.map(tab => (
            <Tooltip key={tab.id} text={tab.tooltip} position="bottom" maxWidth={260}>
              <button
                onClick={() => setLeftTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
                  leftTab === tab.id
                    ? 'bg-violet-600/20 text-violet-300 border border-violet-600/30'
                    : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/60'
                }`}
              >
                <tab.icon size={12} />
                {tab.label}
              </button>
            </Tooltip>
          ))}

          {/* Gap count badge */}
          {topGaps.length > 0 && (
            <span className="ml-auto shrink-0 whitespace-nowrap text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/20 font-medium">
              {topGaps.length} khoảng trống
            </span>
          )}
        </div>

        {/* Left Content */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-5 space-y-2 sm:space-y-3 md:space-y-4" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          {loading && !canvas && (
            <div className="flex items-center justify-center py-24">
              <div className="text-center">
                <Loader2 size={24} className="animate-spin text-violet-400 mx-auto mb-3" />
                <p className="text-sm text-gray-600">Đang tải canvas...</p>
              </div>
            </div>
          )}

          {/* ── Tab: Canvas ───────────────────────────────────────────────── */}
          {leftTab === 'canvas' && canvas && (
            <AnimatePresence mode="wait">
              <motion.div key="canvas-tab" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-2 sm:space-y-3 md:space-y-4">
                {/* Hero stats card */}
                <div className="p-4 rounded-2xl bg-gray-900 border border-gray-800">
                  <div className="flex items-start gap-2 sm:gap-3 md:gap-4 lg:gap-5">
                    <Tooltip text={`Tiến độ hoàn thành tổng thể của canvas vũ trụ này. 100% = bức tranh hoàn chỉnh → sẵn sàng nhân bản (Cloning).`} position="right" maxWidth={260}>
                      <CompletionRing pct={completionPct} />
                    </Tooltip>
                    <div className="flex-1 min-w-0">
                      <h2 className="font-semibold text-white text-base truncate">{selectedUni?.name || 'Universe'}</h2>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1">
                        <Tooltip text="Số ngày kể từ khi vũ trụ bắt đầu. Mỗi ngày = 1 data point dù có đăng video hay không.">
                          <span className="text-xs text-gray-500 cursor-help">📅 Ngày {dayCount}</span>
                        </Tooltip>
                        <Tooltip text="Tổng số mảnh ghép đã được thêm vào canvas — từ video, xác nhận NV và thời gian.">
                          <span className="text-xs text-gray-500 cursor-help">🧩 {pieceCount} mảnh ghép</span>
                        </Tooltip>
                      </div>

                      {/* Universe accumulation stats */}
                      <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                        <Tooltip text="Tổng số tập đã đăng trong vũ trụ này">
                          <span className="text-xs text-gray-500 cursor-help">📹 {uniStats.episode_count ?? 0} video</span>
                        </Tooltip>
                        {uniStats.avg_views > 0 && (
                          <Tooltip text="View trung bình mỗi video">
                            <span className="text-xs text-gray-500 cursor-help">
                              👁 {uniStats.avg_views >= 1000 ? `${(uniStats.avg_views / 1000).toFixed(0)}K` : uniStats.avg_views} TB
                            </span>
                          </Tooltip>
                        )}
                        <Tooltip text="Số bài học đã học từ dữ liệu thực tế">
                          <span className="text-xs text-green-500/70 cursor-help">✅ {uniStats.lessons_learned ?? 0} bài học</span>
                        </Tooltip>
                        <Tooltip text="Số điều cần tránh đã được ghi nhận">
                          <span className="text-xs text-red-500/60 cursor-help">❌ {uniStats.failures_recorded ?? 0} điều tránh</span>
                        </Tooltip>
                      </div>
                    </div>
                  </div>

                  {/* Top gaps alert */}
                  {topGaps.length > 0 && (
                    <div className="mt-3 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                      <p className="text-xs font-semibold text-amber-300 mb-1.5 flex items-center gap-1">
                        <Target size={11} />
                        Hôm nay nên lấp đầy:
                      </p>
                      {topGaps.slice(0, 3).map(g => (
                        <div key={g.key} className="flex items-center gap-2 sm:gap-3 md:gap-4 text-xs text-gray-400 mb-0.5">
                          <span>{g.emoji}</span>
                          <span className="text-gray-300">{g.label}</span>
                          <span className="ml-auto font-mono text-amber-400">
                            {g.pct_complete != null ? g.pct_complete.toFixed(0) : ((g.fill / Math.max(g.target, 0.01)) * 100).toFixed(0)}% / {(g.target * 100).toFixed(0)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Strengths */}
                  {strengths.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {strengths.map(s => (
                        <Tooltip key={s.key} text={`${s.label} đã đạt ${s.pct_complete?.toFixed(0) ?? '?'}% target — chiều mạnh của vũ trụ này`}>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-500/15 text-green-400 border border-green-500/20 cursor-help">
                            {s.emoji} {s.label} ✅
                          </span>
                        </Tooltip>
                      ))}
                    </div>
                  )}
                </div>

                {/* 10 Dimension bars */}
                <div className="p-4 rounded-2xl bg-gray-900 border border-gray-800">
                  <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 sm:mb-4 md:mb-5 flex items-center gap-1.5">
                    <BarChart2 size={12} className="text-violet-400" />
                    10 Chiều Cảm Xúc
                    <Tooltip text="Mỗi chiều có target riêng (đường kẻ trắng). Màu thanh: Xanh lá = đạt, Xanh dương = tốt, Vàng = đang thiếu." position="right" maxWidth={280}>
                      <Info size={11} className="text-gray-700 ml-1 cursor-help" />
                    </Tooltip>
                  </h3>
                  {dimensions.length > 0 ? (
                    dimensions.map(d => {
                      const meta = DIM_MAP[d.key] || { emoji: '•', label: d.key, target: 0.5 }
                      const pct = d.pct_complete != null ? d.pct_complete : ((d.fill / Math.max(d.target || meta.target, 0.01)) * 100)
                      return (
                        <DimensionBar
                          key={d.key}
                          dim={meta}
                          fill={d.fill}
                          target={d.target || meta.target}
                          pctComplete={pct}
                          status={d.status}
                        />
                      )
                    })
                  ) : (
                    <p className="text-sm text-gray-600 text-center py-4">Chưa có dữ liệu chiều cảm xúc</p>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          )}

          {/* ── Tab: Gaps ─────────────────────────────────────────────────── */}
          {leftTab === 'gaps' && (
            <AnimatePresence mode="wait">
              <motion.div key="gaps-tab" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Target size={12} className="text-amber-400" />
                    Khoảng Trống Ưu Tiên
                  </h3>
                  <Tooltip text="Tải lại phân tích gap từ server">
                    <button
                      onClick={loadGaps}
                      disabled={gapsLoading}
                      className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] p-2 rounded-lg text-gray-600 hover:text-gray-300 transition-colors"
                    >
                      <RefreshCw size={12} className={gapsLoading ? 'animate-spin' : ''} />
                    </button>
                  </Tooltip>
                </div>

                {gapsLoading && (
                  <div className="flex items-center justify-center py-10">
                    <Loader2 size={18} className="animate-spin text-violet-400" />
                  </div>
                )}

                {!gapsLoading && topGaps.length === 0 && (
                  <div className="text-center py-12 text-gray-600">
                    <Target size={28} className="mx-auto mb-3 opacity-30" />
                    <p className="text-sm">Canvas đang cân bằng tốt — không có khoảng trống đáng kể</p>
                  </div>
                )}

                {topGaps.map((g, i) => (
                  <GapCard key={g.key} gap={g} index={i} />
                ))}

                {/* Completed dimensions */}
                {strengths.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2 mt-4">Chiều đã hoàn thành</p>
                    <div className="space-y-1.5">
                      {strengths.map(s => (
                        <div key={s.key} className="flex items-center gap-2 sm:gap-3 md:gap-4 px-3 py-2 rounded-xl bg-green-500/5 border border-green-500/15">
                          <span>{s.emoji}</span>
                          <span className="text-xs text-gray-400 flex-1">{s.label}</span>
                          <CheckCircle2 size={12} className="text-green-400" />
                          <span className="text-xs font-mono text-green-400">
                            {s.pct_complete?.toFixed(0) ?? '?'}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          )}

          {/* ── Tab: Pieces ───────────────────────────────────────────────── */}
          {leftTab === 'pieces' && (
            <AnimatePresence mode="wait">
              <motion.div key="pieces-tab" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
                <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                  <History size={12} className="text-violet-400" />
                  Mảnh ghép gần nhất ({recentPieces.length})
                </h3>
                {recentPieces.length > 0
                  ? <PiecesTimeline pieces={recentPieces} />
                  : (
                    <div className="text-center py-12 text-gray-600">
                      <Layers size={28} className="mx-auto mb-3 opacity-30" />
                      <p className="text-sm">Chưa có mảnh ghép nào</p>
                    </div>
                  )
                }
              </motion.div>
            </AnimatePresence>
          )}

          {!canvas && !loading && (
            <div className="text-center py-24 text-gray-600">
              <PenTool size={32} className="mx-auto mb-3 opacity-20" />
              <p className="text-sm">Chọn một vũ trụ để xem canvas</p>
            </div>
          )}
        </div>
      </div>

      {/* ══ Right Panel ══════════════════════════════════════════════════════ */}
      <div className={`${showRightPanel ? 'flex' : 'hidden'} lg:flex w-full lg:w-[390px] lg:shrink-0 flex-col bg-gray-950`}>
        {/* Right Header */}
        <div className="px-4 py-3 border-b border-gray-800 shrink-0">
          <div className="flex gap-1 items-center">
            {RIGHT_TABS.map(tab => (
              <Tooltip key={tab.id} text={tab.tooltip} position="bottom" maxWidth={260}>
                <button
                  onClick={() => setRightTab(tab.id)}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 min-h-[40px] rounded-xl text-xs font-medium transition-all ${
                    rightTab === tab.id
                      ? 'bg-violet-600/20 text-violet-300 border border-violet-600/30'
                      : 'text-gray-500 hover:text-gray-300 border border-transparent hover:bg-gray-800/60'
                  }`}
                >
                  <tab.icon size={12} />
                  {tab.label}
                </button>
              </Tooltip>
            ))}
          </div>

          {rightTab === 'confirm' && (
            <p className="text-[11px] text-gray-600 mt-2 leading-relaxed">
              Mỗi field bạn điền = 1 data point quý giá → AI học từ thực tế thị trường
            </p>
          )}
          {rightTab === 'add' && (
            <p className="text-[11px] text-amber-600/80 mt-2 leading-relaxed">
              Founder Note — thêm mảnh ghép thủ công (yêu cầu quyền Admin)
            </p>
          )}
        </div>

        {/* Right Content */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-5" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <AnimatePresence mode="wait">
            {rightTab === 'confirm' && (
              <motion.div key="confirm" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
                <ConfirmForm onSubmit={handleRefresh} />
              </motion.div>
            )}
            {rightTab === 'add' && isAdmin && (
              <motion.div key="add" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
                <AddPieceForm universeId={selectedId} onDone={handleRefresh} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ── Daily Pulse ConfirmModal ───────────────────────────────────────── */}
      <AnimatePresence>
        {confirmPulse && (
          <ConfirmModal
            title="Kích hoạt Daily Pulse?"
            message="Hành động này sẽ ghi nhận 'ngày trôi qua' cho TẤT CẢ vũ trụ đang hoạt động và tạo mảnh ghép time_passage. Chỉ nên chạy 1 lần mỗi ngày."
            confirmLabel="Kích hoạt"
            danger={true}
            onConfirm={handlePulse}
            onCancel={() => setConfirmPulse(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}



