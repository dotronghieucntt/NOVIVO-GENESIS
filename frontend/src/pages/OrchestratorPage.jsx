import { useEffect, useState, useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Bot, Zap, Copy, Check, RefreshCw,
  AlertTriangle, XCircle, CheckCircle, Network,
  Trash2, ThumbsUp, ThumbsDown, Send, ChevronRight,
  ChevronDown, ChevronUp, Clock, FileText, Film,
  Layers, Scroll, Sparkles, Search, X,
  BookOpen, ArrowRight, Download, Info,
  TrendingUp, TrendingDown, Radio,
  Brain, Target, Clapperboard, Shield,
} from 'lucide-react'
import { universeApi, orchestratorApi, graphApi } from '@/lib/api'
import { asArray } from '@/lib/normalize'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'

// ── Tooltip ─────────────────────────────────────────────────────────────────

// ── Confirm Modal ────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', confirmClass = 'bg-red-600 hover:bg-red-500 text-white' }) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 8 }}
        transition={{ duration: 0.15 }}
        className="bg-gray-950 border border-gray-800 rounded-2xl p-6 w-full max-w-sm max-h-[85vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center flex-shrink-0">
            <Trash2 size={15} className="text-red-400" />
          </div>
          <h3 className="font-bold text-white text-sm">{title}</h3>
        </div>
        <p className="text-xs text-gray-400 leading-relaxed mb-5 break-words">{message}</p>
        <div className="flex flex-row gap-2 justify-end">
          <button onClick={onCancel} className="px-4 py-2 rounded-xl text-xs text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all">
            Hủy
          </button>
          <button onClick={onConfirm} className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${confirmClass}`}>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ── Constants ────────────────────────────────────────────────────────────────

const STATUS_META = {
  queued:     { label: 'Hàng chờ',    color: 'text-gray-400',    bg: 'bg-gray-500/10',    border: 'border-gray-500/20',    dot: 'bg-gray-500' },
  generating: { label: 'Đang tạo',    color: 'text-yellow-400',  bg: 'bg-yellow-500/10',  border: 'border-yellow-500/20',  dot: 'bg-yellow-400' },
  scripted:   { label: 'Có kịch bản', color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/20',    dot: 'bg-blue-400' },
  assembling: { label: 'Lắp ráp',     color: 'text-orange-400',  bg: 'bg-orange-500/10',  border: 'border-orange-500/20',  dot: 'bg-orange-400' },
  rough_cut:  { label: 'Cần sửa',     color: 'text-purple-400',  bg: 'bg-purple-500/10',  border: 'border-purple-500/20',  dot: 'bg-purple-400' },
  approved:   { label: 'Đã duyệt',    color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', dot: 'bg-emerald-400' },
  published:  { label: 'Đã xuất bản', color: 'text-green-400',   bg: 'bg-green-500/10',   border: 'border-green-500/20',   dot: 'bg-green-400' },
}

// Bốn mốc hiển thị trên thanh tiến trình.
const STATUS_PIPELINE = ['scripted', 'rough_cut', 'approved', 'published']

// Thứ tự thật của EpisodeStatus ở backend. Thanh tiến trình trước đây tra thẳng
// vào STATUS_PIPELINE, nên tập đang ở queued / generating / assembling cho ra
// index -1 và hiện như "chưa bắt đầu" ngay giữa lúc đang được sản xuất.
const STATUS_ORDER = ['queued', 'generating', 'scripted', 'assembling', 'rough_cut', 'approved', 'published']
const pipelineIdx = (status) => {
  const i = STATUS_ORDER.indexOf(status)
  if (i < 0) return -1
  // Mốc cuối cùng mà tập đã đi qua hoặc đang đứng.
  let last = -1
  STATUS_PIPELINE.forEach((s, k) => { if (STATUS_ORDER.indexOf(s) <= i) last = k })
  return last
}

const STATUS_FILTERS = [
  { key: null,        label: 'Tất cả',      icon: null },
  { key: 'scripted',  label: 'Kịch bản',    icon: '📝' },
  { key: 'rough_cut', label: 'Cần sửa',     icon: '✏️' },
  { key: 'approved',  label: 'Đã duyệt',    icon: '✅' },
  { key: 'published', label: 'Đã xuất bản', icon: '🚀' },
  // Ba trạng thái tạm thời: không có bộ lọc nào chạm tới chúng ngoài "Tất cả".
  { key: 'queued',     label: 'Chờ xử lý',   icon: '⏳' },
  { key: 'generating', label: 'Đang sinh',   icon: '⚙️' },
  { key: 'assembling', label: 'Đang dựng',   icon: '🎬' },
]

const GEN_STEPS = [
  { label: 'Đọc Bộ Luật Máu & Lore…',      icon: BookOpen,     duration: 3000 },
  { label: 'Truy vấn Sổ Sinh Tử (RAG)…',    icon: Brain,        duration: 4000 },
  { label: 'Tính toán Arc & mâu thuẫn…',     icon: Target,       duration: 3000 },
  { label: 'Sáng tác kịch bản với AI…',     icon: Sparkles,     duration: 6000 },
  { label: 'Biên dịch timeline.json…',       icon: Clapperboard, duration: 2000 },
]

const BIBLICAL_PATTERNS = [
  { id: 'sa_nga',            icon: '🐍', title: 'Sa Ngã',           subtitle: 'Cancel Culture',  color: '#ef4444', bgColor: 'bg-red-500/10',    border: 'border-red-500/30'    },
  { id: 'phuc_sinh',         icon: '✨', title: 'Phục Sinh',         subtitle: 'Comeback',        color: '#10b981', bgColor: 'bg-emerald-500/10', border: 'border-emerald-500/30'},
  { id: 'tien_tri',          icon: '🔮', title: 'Tiên Tri',          subtitle: 'Prediction',      color: '#a855f7', bgColor: 'bg-purple-500/10',  border: 'border-purple-500/30' },
  { id: 'muoi_dieu_ran',     icon: '📜', title: 'Mười Điều Răn',     subtitle: 'Community Rules', color: '#f59e0b', bgColor: 'bg-amber-500/10',   border: 'border-amber-500/30'  },
  { id: 'cam_do',            icon: '⚖️', title: 'Cám Dỗ',           subtitle: 'Temptation Arc',  color: '#f97316', bgColor: 'bg-orange-500/10',  border: 'border-orange-500/30' },
  { id: 'cong_dong_dau_tien',icon: '🕊️',title: 'Cộng Đồng ĐT',     subtitle: 'Founding Story',  color: '#0ea5e9', bgColor: 'bg-sky-500/10',     border: 'border-sky-500/30'    },
  { id: 'ngay_tan_the',      icon: '⏳', title: 'Ngày Tận Thế',      subtitle: 'FOMO',            color: '#64748b', bgColor: 'bg-slate-500/10',   border: 'border-slate-500/30'  },
]

const ARC_STAGE_META = {
  khai_sinh:  { label: 'Khai Sinh',  emoji: '🌱', color: '#4ade80', idx: 0 },
  sa_nga:     { label: 'Sa Ngã',     emoji: '🐍', color: '#f87171', idx: 1 },
  dong_hoang: { label: 'Đồng Hoang', emoji: '🏜️', color: '#fbbf24', idx: 2 },
  cuc_thinh:  { label: 'Cực Thịnh',  emoji: '👑', color: '#c084fc', idx: 3 },
  phuc_sinh:  { label: 'Phục Sinh',  emoji: '✨', color: '#34d399', idx: 4 },
  khai_huyen: { label: 'Khai Huyền', emoji: '🌌', color: '#818cf8', idx: 5 },
  troi_day:   { label: 'Trỗi Dậy',   emoji: '⚡', color: '#fb923c', idx: 1 },
  bien_co:    { label: 'Biến Cố',    emoji: '💥', color: '#f43f5e', idx: 2 },
}

// ── Utils ─────────────────────────────────────────────────────────────────────

function fmtDate(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: '2-digit' })
}
function fmtDateTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

// ── Status Badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status, size = 'sm' }) {
  const m = STATUS_META[status] || { label: status, color: 'text-gray-400', bg: 'bg-gray-500/10', dot: 'bg-gray-400' }
  const sz = size === 'sm' ? 'text-[11px] px-2 py-0.5' : 'text-xs px-2.5 py-1'
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold rounded-full ${m.color} ${m.bg} ${sz}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${m.dot} ${status === 'generating' ? 'animate-pulse' : ''}`} />
      {m.label}
    </span>
  )
}

// ── Pipeline dots ─────────────────────────────────────────────────────────────

function StatusPipeline({ status }) {
  const currentIdx = pipelineIdx(status)
  return (
    <div className="flex flex-row flex-wrap items-center gap-1">
      {STATUS_PIPELINE.map((s, i) => {
        const m = STATUS_META[s]
        const done = i <= currentIdx
        return (
          <div key={s} className="flex flex-row flex-wrap items-center gap-1">
            <div className={`w-1.5 h-1.5 rounded-full transition-all ${done ? m.dot : 'bg-gray-700'}`} />
            {i < STATUS_PIPELINE.length - 1 && (
              <div className={`w-4 h-px ${done && i < currentIdx ? 'bg-gray-500' : 'bg-gray-800'}`} />
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── JSON Viewer ───────────────────────────────────────────────────────────────

function JsonViewer({ data }) {
  const [copied, setCopied] = useState(false)
  const text = JSON.stringify(data, null, 2)
  const copy = () => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000) }
  return (
    <div className="relative h-full min-h-[400px]">
      <button
        onClick={copy}
        className="absolute right-3 top-3 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-800/90 border border-gray-700 text-xs text-gray-300 hover:text-white hover:bg-gray-700 transition-colors"
      >
        {copied ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
        {copied ? 'Đã copy' : 'Copy JSON'}
      </button>
      <pre className="text-xs text-emerald-300/80 bg-black/40 rounded-xl p-4 pt-10 overflow-auto h-full whitespace-pre-wrap font-mono leading-relaxed">
        {text}
      </pre>
    </div>
  )
}

// ── Generation Steps ──────────────────────────────────────────────────────────

function RunningSteps({ step }) {
  return (
    <div className="space-y-2 mt-4">
      {GEN_STEPS.map((s, i) => {
        const Icon = s.icon
        const done = i < step
        const active = i === step
        return (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.08 }}
            className={`flex items-center gap-3 text-xs transition-all duration-500 ${
              done ? 'text-emerald-400' : active ? 'text-amber-400' : 'text-gray-600'
            }`}
          >
            <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${
              done ? 'bg-emerald-500/20 border border-emerald-500/40' :
              active ? 'bg-amber-500/20 border border-amber-500/40' :
              'bg-gray-800 border border-gray-700'
            }`}>
              {done   ? <Check size={10} className="text-emerald-400" />
              : active ? <RefreshCw size={10} className="animate-spin text-amber-400" />
              :          <Icon size={10} className="text-gray-600" />}
            </div>
            <span className={active ? 'font-medium' : ''}>{s.label}</span>
            {done   && <span className="ml-auto text-emerald-400/50 text-[10px]">✓</span>}
            {active && <span className="ml-auto text-amber-400/60 text-[10px] animate-pulse">●</span>}
          </motion.div>
        )
      })}
    </div>
  )
}

// ── Conflict Indicator ────────────────────────────────────────────────────────

function ConflictIndicator({ delta }) {
  if (delta === undefined || delta === null || delta === 0) return null
  const up = delta > 0
  return (
    <span className={`flex items-center gap-0.5 text-[11px] font-semibold ${up ? 'text-orange-400' : 'text-blue-400'}`}>
      {up ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
      {up ? '+' : ''}{delta}
    </span>
  )
}

// ── Episode Card ──────────────────────────────────────────────────────────────

function EpisodeCard({ ep, onClick, onDelete, isNew }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.2 }}
      whileHover={{ scale: 1.004 }}
      className={`group relative rounded-xl border cursor-pointer transition-all duration-150 overflow-hidden ${
        isNew
          ? 'border-amber-500/50 bg-amber-500/5 shadow-lg shadow-amber-500/10'
          : 'border-gray-800 bg-gray-900/60 hover:border-gray-700 hover:bg-gray-900'
      }`}
      onClick={onClick}
    >
      {isNew && <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-amber-500 to-rose-500" />}
      <div className="p-4">
        {/* Top row */}
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-mono font-semibold text-gray-500 bg-gray-800 px-2 py-0.5 rounded">
              T{String(ep.episode_number).padStart(3, '0')}
            </span>
            <StatusBadge status={ep.status} />
            {isNew && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 font-semibold">
                ✦ Mới
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <StatusPipeline status={ep.status} />
            <span className="text-[11px] text-gray-600">{fmtDate(ep.created_at)}</span>
            {/* Delete button on episode card */}
            <button
              onClick={e => { e.stopPropagation(); onDelete(ep) }}
              className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center justify-center w-10 h-10 -my-2 -mr-2 sm:w-auto sm:h-auto sm:p-1.5 sm:my-0 sm:mr-0 rounded-lg hover:bg-red-500/10 text-gray-600 hover:text-red-400"
              title="Xóa vĩnh viễn tập này — không thể khôi phục"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
        {/* Title */}
        <h3 className="font-bold text-white text-sm leading-snug mb-1.5 line-clamp-1">
          {ep.title || <span className="text-gray-500 italic">Chưa có tiêu đề</span>}
        </h3>
        {/* Hook */}
        {ep.hook_text && (
          <p className="text-xs text-amber-400/80 italic line-clamp-1 mb-2.5">
            "{ep.hook_text}"
          </p>
        )}
        {/* Meta */}
        <div className="flex items-center gap-3 text-[11px]">
          <ConflictIndicator delta={ep.conflict_delta} />
          {ep.voice_speed && ep.voice_speed !== 1.0 && (
            <span className="text-purple-400 font-medium">×{ep.voice_speed}</span>
          )}
          {ep.review_notes && (
            <span className="text-amber-400/60 flex items-center gap-1"><FileText size={10} /> Ghi chú</span>
          )}
          {ep.published_at && (
            <span className="text-green-400/70 flex items-center gap-1 ml-auto"><Film size={10} /> {fmtDate(ep.published_at)}</span>
          )}
          <ChevronRight size={13} className="text-gray-700 group-hover:text-gray-500 ml-auto transition-colors flex-shrink-0" />
        </div>
      </div>
    </motion.div>
  )
}

// ── Episode Detail Drawer ─────────────────────────────────────────────────────

function EpisodeDetailDrawer({ ep: initialEp, onClose, onRefresh }) {
  const [ep, setEp] = useState(initialEp)
  const [tab, setTab] = useState('narrative')
  const [reviewNotes, setReviewNotes] = useState(initialEp.review_notes || '')
  const [saving, setSaving] = useState(false)

  // Keyboard: Escape closes drawer
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  const downloadJson = (data, filename) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = filename; a.click()
    URL.revokeObjectURL(url)
  }

  const copyText = (text) => {
    navigator.clipboard.writeText(text).then(() => toast.success('Đã sao chép!'))
  }

  const doUpdate = async (patch) => {
    setSaving(true)
    try {
      const r = await orchestratorApi.updateEpisode(ep.id, { ...patch, review_notes: reviewNotes })
      setEp(r.data)
      if (patch.status) toast.success(`✅ ${STATUS_META[patch.status]?.label || patch.status}`)
      else toast.success('Đã lưu ghi chú')
      onRefresh()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Cập nhật thất bại')
    } finally { setSaving(false) }
  }

  const TABS = [
    { key: 'narrative', label: 'Kịch Bản',   icon: BookOpen },
    { key: 'analysis',  label: 'Phân Tích',   icon: Brain },
    { key: 'script',    label: 'Script JSON', icon: FileText },
    { key: 'timeline',  label: 'Timeline',    icon: Layers },
    { key: 'review',    label: 'Duyệt',       icon: Shield, dot: ep.status !== 'published' },
  ]

  const scenes            = ep.script_json?.scenes || []
  const activatedArche    = ep.script_json?.activated_archetypes || []
  const predictionHook    = ep.script_json?.prediction_hook
  const fomoLink          = ep.script_json?.fomo_link
  const lawViolated       = ep.script_json?.law_violated
  const temptationA       = ep.script_json?.temptation_choice_a
  const temptationB       = ep.script_json?.temptation_choice_b
  const easterEgg         = ep.script_json?.easter_egg
  const callbackDetail    = ep.script_json?.callback_detail
  const archetypeMatch    = BIBLICAL_PATTERNS.filter(p => activatedArche.includes(p.id))

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="flex-1 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      {/* Drawer */}
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="w-full max-w-sm sm:max-w-md md:max-w-lg lg:max-w-2xl bg-gray-950 border-l border-gray-800 flex flex-col h-full"
      >
        {/* Safe-area spacer for notch phones — drawer is edge-to-edge on mobile */}
        <div className="shrink-0 safe-area-top" />

        {/* Header */}
        <div className="flex-shrink-0 border-b border-gray-800 px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4 lg:gap-5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="text-xs font-mono font-semibold text-gray-500 bg-gray-800 px-2 py-0.5 rounded">
                  TẬP {ep.episode_number}
                </span>
                <StatusBadge status={ep.status} size="md" />
                {archetypeMatch.map(a => (
                  <span key={a.id} className="text-[10px] px-2 py-0.5 rounded-full border font-medium"
                    style={{ borderColor: a.color + '50', backgroundColor: a.color + '15', color: a.color }}>
                    {a.icon} {a.title}
                  </span>
                ))}
              </div>
              <h2 className="text-lg font-bold text-white leading-snug break-words">
                {ep.title || <span className="text-gray-500 italic">Chưa có tiêu đề</span>}
              </h2>
              {ep.hook_text && (
                <p className="text-sm text-amber-400/80 italic mt-1.5 line-clamp-2">"{ep.hook_text}"</p>
              )}
            </div>
            <Tooltip text="Nhấn Escape hoặc click ra ngoài để đóng" position="left">
              <button onClick={onClose} className="flex-shrink-0 p-2 rounded-xl hover:bg-gray-800 text-gray-400 hover:text-white transition-colors">
                <X size={18} />
              </button>
            </Tooltip>
          </div>
          <div className="flex items-center gap-4 mt-3 text-[11px] text-gray-500 flex-wrap">
            {ep.created_at && <span className="flex flex-row items-center gap-1"><Clock size={10} /> {fmtDateTime(ep.created_at)}</span>}
            {ep.conflict_delta !== undefined && ep.conflict_delta !== 0 && <ConflictIndicator delta={ep.conflict_delta} />}
            {ep.voice_speed && ep.voice_speed !== 1.0 && <span className="text-purple-400">Speed ×{ep.voice_speed}</span>}
            {ep.reviewed_at && <span>Duyệt {fmtDate(ep.reviewed_at)}</span>}
            {ep.published_at && <span className="text-green-400">✓ Xuất bản {fmtDate(ep.published_at)}</span>}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex-shrink-0 flex gap-1 px-4 pt-3 pb-0 border-b border-gray-800 overflow-x-auto">
          {TABS.map(t => {
            const Icon = t.icon
            return (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`relative flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-t-lg whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors ${
                  tab === t.key
                    ? 'text-white border-amber-500 bg-gray-900'
                    : 'text-gray-500 border-transparent hover:text-gray-300 hover:bg-gray-900/50'
                }`}
              >
                <Icon size={12} />
                {t.label}
                {t.dot && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 absolute -top-0.5 -right-0.5" />}
              </button>
            )
          })}
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="h-full">

              {/* Kịch Bản */}
              {tab === 'narrative' && (
                <div className="p-4 sm:p-6 space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
                  {/* Mô tả video ngắn */}
                  {ep.narrative ? (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Mô tả video</h3>
                        <div className="flex items-center gap-2">
                          <Tooltip text="Sao chép mô tả vào clipboard">
                            <button onClick={() => copyText(ep.narrative)} className="flex items-center gap-1.5 text-[11px] text-gray-500 hover:text-white px-2 py-1 rounded-lg hover:bg-gray-800 transition-all">
                              <Copy size={11} /> Sao chép
                            </button>
                          </Tooltip>
                          <Tooltip text="Tải xuống mô tả">
                            <button onClick={() => downloadJson({ narrative: ep.narrative, title: ep.title, episode: ep.episode_number }, `ep${ep.episode_number}_narrative.json`)}
                              className="flex items-center gap-1.5 text-[11px] text-gray-500 hover:text-white px-2 py-1 rounded-lg hover:bg-gray-800 transition-all">
                              <Download size={11} /> Tải xuống
                            </button>
                          </Tooltip>
                        </div>
                      </div>
                      <div className="text-sm text-gray-200 whitespace-pre-wrap break-words leading-relaxed bg-gray-900 rounded-xl p-4 border border-gray-800">
                        {ep.narrative}
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-16 text-gray-600">
                      <BookOpen size={32} className="mx-auto mb-3 opacity-30" />
                      <p>Chưa có mô tả video</p>
                    </div>
                  )}
                  {/* Danh sách cảnh — visual prompt cho Seedance/Grok */}
                  {scenes.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{scenes.length} Cảnh video</h3>
                        <Tooltip text="Sao chép toàn bộ visual prompt để dán vào Seedance/Grok">
                          <button
                            onClick={() => copyText(scenes.map((s, i) => `[Cảnh ${i + 1}] ${s.visual_prompt || ''}`).join('\n\n'))}
                            className="flex items-center gap-1.5 text-[11px] text-gray-500 hover:text-white px-2 py-1 rounded-lg hover:bg-gray-800 transition-all"
                          >
                            <Copy size={11} /> Copy visual prompts
                          </button>
                        </Tooltip>
                      </div>
                      <div className="space-y-2">
                        {scenes.map((sc, i) => (
                          <div key={i} className="rounded-xl bg-gray-900 border border-gray-800 overflow-hidden">
                            <div className="flex items-stretch">
                              <div className="flex-shrink-0 w-10 flex items-center justify-center bg-gray-800/50 text-gray-500 font-mono font-bold text-sm">
                                {i + 1}
                              </div>
                              <div className="min-w-0 flex-1 p-3 space-y-2">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-amber-400 font-medium text-xs">{(sc.duration_ms / 1000).toFixed(1)}s</span>
                                  {sc.visual_type && <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-800 text-gray-400 break-words">{sc.visual_type}</span>}
                                  {sc.emotion_target && <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 break-words">{sc.emotion_target}</span>}
                                  {sc.transition_to_next && <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 break-words">→ {sc.transition_to_next}</span>}
                                </div>
                                {sc.visual_prompt && (
                                  <div className="rounded-lg bg-amber-500/5 border border-amber-500/15 p-2">
                                    <p className="text-[9px] font-semibold text-amber-400/80 uppercase tracking-wider mb-0.5">Visual prompt · Seedance/Grok</p>
                                    <p className="text-gray-200 text-xs leading-snug break-words">{sc.visual_prompt}</p>
                                  </div>
                                )}
                                {sc.dialogue && (
                                  <p className="text-xs text-gray-300 leading-relaxed break-words">
                                    <span className="text-[9px] font-semibold text-gray-500 uppercase mr-1">Lời thoại:</span>"{sc.dialogue}"
                                  </p>
                                )}
                                {sc.text_overlay && (
                                  <p className="text-xs text-cyan-300 leading-snug break-words">
                                    <span className="text-[9px] font-semibold text-cyan-500 uppercase mr-1">Text màn hình:</span>{sc.text_overlay}
                                  </p>
                                )}
                                {sc.sfx && (
                                  <p className="text-xs text-gray-500 leading-snug break-words">
                                    <span className="text-[9px] font-semibold text-gray-600 uppercase mr-1">SFX:</span>{sc.sfx}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Phân Tích */}
              {tab === 'analysis' && (
                <div className="p-4 sm:p-6 space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
                  <div>
                    <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                      <Scroll size={12} /> 7 Giao Thoa Kích Hoạt
                    </h3>
                    {archetypeMatch.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {archetypeMatch.map(a => (
                          <div key={a.id} className={`flex items-start gap-2.5 p-3 rounded-xl border ${a.bgColor} ${a.border}`}>
                            <span className="text-xl flex-shrink-0 mt-0.5">{a.icon}</span>
                            <div>
                              <p className="text-xs font-semibold text-white">{a.title}</p>
                              <p className="text-[10px] text-gray-400">{a.subtitle}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-600 italic">Không có archetype được kích hoạt (script_json cũ)</p>
                    )}
                  </div>
                  {predictionHook && (
                    <div className="p-4 rounded-xl bg-purple-500/5 border border-purple-500/20">
                      <p className="text-[10px] font-semibold text-purple-400 uppercase tracking-wider mb-1.5">🔮 Tiên Tri Hook</p>
                      <p className="text-sm text-gray-200 break-words">"{predictionHook}"</p>
                    </div>
                  )}
                  {fomoLink && (
                    <div className="p-4 rounded-xl bg-slate-500/5 border border-slate-500/20">
                      <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">⏳ FOMO Link</p>
                      <p className="text-sm text-gray-200 break-words">{fomoLink}</p>
                    </div>
                  )}
                  {lawViolated && (
                    <div className="p-4 rounded-xl bg-red-500/5 border border-red-500/20">
                      <p className="text-[10px] font-semibold text-red-400 uppercase tracking-wider mb-1.5">🐍 Luật Bị Vi Phạm</p>
                      <p className="text-sm text-gray-200 break-words">{lawViolated}</p>
                    </div>
                  )}
                  {(temptationA || temptationB) && (
                    <div className="p-4 rounded-xl bg-orange-500/5 border border-orange-500/20">
                      <p className="text-[10px] font-semibold text-orange-400 uppercase tracking-wider mb-3">⚖️ Cám Dỗ</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                        {temptationA && (
                          <div className="p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/20">
                            <p className="text-[10px] text-blue-400 mb-1">Lựa chọn A</p>
                            <p className="text-xs text-gray-200 break-words">{temptationA}</p>
                          </div>
                        )}
                        {temptationB && (
                          <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20">
                            <p className="text-[10px] text-rose-400 mb-1">Lựa chọn B</p>
                            <p className="text-xs text-gray-200 break-words">{temptationB}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                    {easterEgg && (
                      <div className="p-3 rounded-xl bg-yellow-500/5 border border-yellow-500/20">
                        <p className="text-[10px] font-semibold text-yellow-400 mb-1">🥚 Easter Egg</p>
                        <p className="text-xs text-gray-300 break-words">{easterEgg}</p>
                      </div>
                    )}
                    {callbackDetail && (
                      <div className="p-3 rounded-xl bg-sky-500/5 border border-sky-500/20">
                        <p className="text-[10px] font-semibold text-sky-400 mb-1">🔁 Callback</p>
                        <p className="text-xs text-gray-300 break-words">{callbackDetail}</p>
                      </div>
                    )}
                  </div>
                  {!predictionHook && !fomoLink && !lawViolated && !temptationA && archetypeMatch.length === 0 && (
                    <div className="text-center py-12 text-gray-600">
                      <Brain size={32} className="mx-auto mb-3 opacity-30" />
                      <p className="text-sm">Không có dữ liệu phân tích</p>
                      <p className="text-xs mt-1 text-gray-700">Chạy lại Orchestrator để có dữ liệu đầy đủ</p>
                    </div>
                  )}
                </div>
              )}

              {/* Script JSON */}
              {tab === 'script' && (
                <div className="p-4 sm:p-6 h-full min-h-[500px]">
                  {ep.script_json ? (
                    <div>
                      <div className="flex justify-end mb-2">
                        <Tooltip text="Tải xuống script_json dạng file .json">
                          <button onClick={() => downloadJson(ep.script_json, `ep${ep.episode_number}_script.json`)}
                            className="flex items-center gap-1.5 text-[11px] text-gray-500 hover:text-white px-2 py-1 rounded-lg hover:bg-gray-800 transition-all">
                            <Download size={11} /> Tải xuống
                          </button>
                        </Tooltip>
                      </div>
                      <JsonViewer data={ep.script_json} />
                    </div>
                  ) : (
                    <div className="text-center py-16 text-gray-600">
                      <FileText size={32} className="mx-auto mb-3 opacity-30" />
                      <p>Chưa có Script JSON</p>
                    </div>
                  )}
                </div>
              )}

              {/* Timeline */}
              {tab === 'timeline' && (
                <div className="p-4 sm:p-6 h-full min-h-[500px]">
                  {ep.timeline_json ? (
                    <div>
                      <div className="flex justify-end mb-2">
                        <Tooltip text="Tải xuống timeline.json — file dùng cho production pipeline">
                          <button onClick={() => downloadJson(ep.timeline_json, `ep${ep.episode_number}_timeline.json`)}
                            className="flex items-center gap-1.5 text-[11px] text-gray-500 hover:text-white px-2 py-1 rounded-lg hover:bg-gray-800 transition-all">
                            <Download size={11} /> Tải xuống timeline.json
                          </button>
                        </Tooltip>
                      </div>
                      <JsonViewer data={ep.timeline_json} />
                    </div>
                  ) : (
                    <div className="text-center py-16 text-gray-600">
                      <Layers size={32} className="mx-auto mb-3 opacity-30" />
                      <p>Chưa có Timeline JSON</p>
                    </div>
                  )}
                </div>
              )}

              {/* Duyệt */}
              {tab === 'review' && (
                <div className="p-4 sm:p-6 space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
                  {/* Stats */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
                    {[
                      { label: 'Mâu thuẫn', val: (ep.conflict_delta > 0 ? '+' : '') + (ep.conflict_delta ?? 0), cls: ep.conflict_delta > 0 ? 'text-orange-400' : ep.conflict_delta < 0 ? 'text-blue-400' : 'text-gray-400' },
                      { label: 'Voice Speed', val: '×' + (ep.voice_speed ?? 1.0), cls: 'text-purple-400' },
                      { label: 'Cảnh quay', val: scenes.length, cls: 'text-sky-400' },
                    ].map(s => (
                      <div key={s.label} className="p-3 rounded-xl bg-gray-900 border border-gray-800 text-center">
                        <p className="text-[10px] text-gray-500 mb-1">{s.label}</p>
                        <p className={`font-bold text-lg ${s.cls}`}>{s.val}</p>
                      </div>
                    ))}
                  </div>
                  {/* Notes */}
                  <div>
                    <label className="text-xs md:text-sm font-medium text-gray-400 block mb-2">Ghi chú duyệt</label>
                    <textarea
                      className="w-full px-3 py-2.5 bg-gray-900 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-amber-500/50 resize-none transition-colors"
                      placeholder="Nhập ghi chú cho reviewer / biên tập…"
                      rows={4}
                      value={reviewNotes}
                      onChange={e => setReviewNotes(e.target.value)}
                      disabled={ep.status === 'published'}
                    />
                    {ep.status !== 'published' && (
                      <button
                        onClick={() => doUpdate({})}
                        disabled={saving || reviewNotes === (ep.review_notes || '')}
                        className="mt-2 flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300 disabled:opacity-40 transition-colors"
                      >
                        {saving ? <RefreshCw size={12} className="animate-spin" /> : <Check size={12} />}
                        Lưu ghi chú
                      </button>
                    )}
                  </div>
                  {/* Workflow */}
                  {ep.status !== 'published' ? (
                    <div className="border-t border-gray-800 pt-5 space-y-2 sm:space-y-3 md:space-y-4">
                      <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Quy trình duyệt</p>
                      {/* Pipeline viz */}
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {STATUS_PIPELINE.map((s, i) => {
                          const m = STATUS_META[s]
                          const currIdx = pipelineIdx(ep.status)
                          const done = i < currIdx
                          const curr = i === currIdx
                          return (
                            <div key={s} className="flex items-center gap-2 flex-shrink-0">
                              <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-all ${
                                curr ? `${m.color} ${m.bg} ${m.border}` : done ? 'text-gray-500 bg-gray-800/50 border-gray-700' : 'text-gray-700 border-gray-800'
                              }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${done ? 'bg-gray-500' : curr ? m.dot : 'bg-gray-700'}`} />
                                {m.label}
                              </div>
                              {i < STATUS_PIPELINE.length - 1 && <ArrowRight size={12} className={done ? 'text-gray-600' : 'text-gray-800'} />}
                            </div>
                          )
                        })}
                      </div>
                      {/* Action buttons */}
                      <div className="flex flex-wrap gap-2">
                        {(ep.status === 'scripted' || ep.status === 'rough_cut') && (
                          <>
                            <Tooltip text="Duyệt tập này — chuyển sang trạng thái Đã duyệt, sẵn sàng xuất bản" position="top">
                              <button onClick={() => doUpdate({ status: 'approved' })} disabled={saving}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 text-sm font-medium transition-all disabled:opacity-40">
                                {saving ? <RefreshCw size={13} className="animate-spin" /> : <ThumbsUp size={13} />}
                                Duyệt tập này
                              </button>
                            </Tooltip>
                            <Tooltip text="Trả về để chỉnh sửa — đánh dấu rough_cut, ghi chú sẽ được đính kèm để biên tập" position="top">
                              <button onClick={() => doUpdate({ status: 'rough_cut' })} disabled={saving || ep.status === 'rough_cut'}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400 hover:bg-purple-500/20 text-sm font-medium transition-all disabled:opacity-40">
                                <ThumbsDown size={13} /> Yêu cầu sửa
                              </button>
                            </Tooltip>
                          </>
                        )}
                        {ep.status === 'approved' && (
                          <Tooltip text="Xuất bản chính thức — sẽ tự động tạo lịch check-in học tập T+7, T+14, T+30 và câu hỏi T+0" position="top" maxWidth={300}>
                            <button onClick={() => doUpdate({ status: 'published' })} disabled={saving}
                              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-sm font-bold shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-40">
                              {saving ? <RefreshCw size={13} className="animate-spin" /> : <Send size={13} />}
                              Xuất bản → Kích hoạt Learning Loop
                            </button>
                          </Tooltip>
                        )}
                      </div>
                      {ep.status === 'approved' && (
                        <p className="text-[10px] text-gray-600">Xuất bản sẽ tự động tạo lịch check-in học tập và câu hỏi T+0.</p>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 p-4 rounded-xl bg-green-500/5 border border-green-500/20">
                      <CheckCircle size={16} className="text-green-400 flex-shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-green-400">Đã xuất bản thành công</p>
                        {ep.published_at && (
                          <p className="text-xs text-green-400/60 mt-0.5">{fmtDateTime(ep.published_at)} — Learning loop đã được kích hoạt</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

            </motion.div>
          </AnimatePresence>
        </div>

        {/* Safe-area spacer — keeps content clear of the home indicator on mobile */}
        <div className="shrink-0 safe-area-bottom" />
      </motion.div>
    </div>
  )
}

// ── Biblical Pattern Selector ─────────────────────────────────────────────────

const BIBLICAL_TOOLTIP = {
  sa_nga:             'Nhân vật/vũ trụ vi phạm luật, bị cộng đồng lên án. Tạo sóng tranh cãi, viral nhanh.',
  phuc_sinh:          'Nhân vật đã thất bại bất ngờ trở lại mạnh mẽ hơn. Cảm xúc hy vọng, lạc quan.',
  tien_tri:           'AI tiên đoán sự kiện tương lai trong video, tạo sự tò mò và trở lại xem tiếp.',
  muoi_dieu_ran:      'Thiết lập hoặc vi phạm các luật bất thành văn của cộng đồng vũ trụ.',
  cam_do:             'Nhân vật đứng trước 2 lựa chọn trái ngược. Cộng đồng bình luận chọn phe.',
  cong_dong_dau_tien: 'Kể lại câu chuyện khởi đầu, tạo bản sắc cộng đồng và sự gắn kết.',
  ngay_tan_the:       'Tạo cảm giác khan hiếm/giới hạn thời gian để thúc đẩy hành động ngay lập tức.',
}

function BiblicalPatternSelector({ selected, onSelect }) {
  return (
    <div className="grid grid-cols-1 gap-1.5">
      {BIBLICAL_PATTERNS.map(p => {
        const active = selected === p.id
        return (
          <Tooltip key={p.id} text={BIBLICAL_TOOLTIP[p.id]} position="left" maxWidth={220}>
            <button onClick={() => onSelect(active ? null : p.id)}
              className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all ${
                active ? `${p.bgColor} ${p.border}` : 'border-gray-800 hover:border-gray-700 hover:bg-gray-900/60'
              }`}
            >
              <span className="text-base flex-shrink-0">{p.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white leading-none">{p.title}</p>
                <p className="text-[10px] text-gray-500 mt-0.5">{p.subtitle}</p>
              </div>
              {active && (
                <div className="w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center"
                  style={{ backgroundColor: p.color + '25', border: `1px solid ${p.color}50` }}>
                  <Check size={10} style={{ color: p.color }} />
                </div>
              )}
            </button>
          </Tooltip>
        )
      })}
    </div>
  )
}

// ── Readiness Panel ───────────────────────────────────────────────────────────

function ReadinessPanel({ readiness }) {
  if (!readiness) return null
  const blocked = readiness.readiness === 'blocked'
  const warning = readiness.readiness === 'warning'
  return (
    <div className={`rounded-xl border p-3 text-xs ${
      readiness.ready ? 'border-emerald-500/20 bg-emerald-500/5' :
      warning ? 'border-yellow-500/20 bg-yellow-500/5' : 'border-red-500/20 bg-red-500/5'
    }`}>
      <div className="flex items-center gap-2 mb-2">
        {readiness.ready ? <CheckCircle size={13} className="text-emerald-400 flex-shrink-0" />
        : warning ? <AlertTriangle size={13} className="text-yellow-400 flex-shrink-0" />
        : <XCircle size={13} className="text-red-400 flex-shrink-0" />}
        <span className={`font-semibold ${readiness.ready ? 'text-emerald-400' : warning ? 'text-yellow-400' : 'text-red-400'}`}>
          {readiness.ready ? 'Knowledge Graph sẵn sàng' : warning ? 'Cảnh báo — có thể chạy' : 'Bị chặn — không thể chạy'}
        </span>
      </div>
      {asArray(readiness.blockers).map((b, i) => (
        <div key={i} className="flex items-start gap-1.5 text-red-300 mt-1">
          <XCircle size={9} className="text-red-400 flex-shrink-0 mt-0.5" />
          <span className="leading-snug break-words min-w-0">{b.label}: {b.detail}</span>
        </div>
      ))}
      {asArray(readiness.warnings).map((w, i) => (
        <div key={i} className="flex items-start gap-1.5 text-yellow-300 mt-1">
          <AlertTriangle size={9} className="text-yellow-400 flex-shrink-0 mt-0.5" />
          <span className="leading-snug break-words min-w-0">{w.label}: {w.detail}</span>
        </div>
      ))}
      {blocked && (
        <button onClick={() => { window.location.hash = '#/graph' }}
          className="mt-2 flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300 transition-colors">
          <Network size={9} /> Xem Knowledge Graph →
        </button>
      )}
    </div>
  )
}

// ── Arc State Bar ─────────────────────────────────────────────────────────────

function ArcStateBar({ universe }) {
  if (!universe) return null
  // macro_arc_stage comes from listUniverses extended in previous session
  const arcStage = universe.macro_arc_stage || universe.arc_stage || 'khai_sinh'
  const stageMeta = ARC_STAGE_META[arcStage]
  const stages = ['khai_sinh', 'sa_nga', 'dong_hoang', 'cuc_thinh', 'phuc_sinh', 'khai_huyen']
  const currentIdx = stages.indexOf(arcStage)
  return (
    <div className="rounded-xl bg-gray-900 border border-gray-800 p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-gray-400">Giai Đoạn Arc</span>
        {stageMeta && (
          <span className="text-xs font-bold" style={{ color: stageMeta.color }}>
            {stageMeta.emoji} {stageMeta.label}
          </span>
        )}
      </div>
      <div className="flex items-center gap-0.5 mb-3">
        {stages.map((s, i) => {
          const meta = ARC_STAGE_META[s]
          const done = i <= currentIdx
          return (
            <Tooltip key={s} text={`Giai đoạn: ${meta?.label || s}`} position="top">
              <div className="flex-1 h-2 rounded-full transition-all first:rounded-l-full last:rounded-r-full cursor-default"
                style={{ backgroundColor: done ? (meta?.color || '#6b7280') + '70' : '#1f2937' }}
              />
            </Tooltip>
          )
        })}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-[10px] text-gray-500">Tập</p>
          <p className="text-sm font-bold text-white">{universe.episode_count ?? 0}</p>
        </div>
        <div>
          <p className="text-[10px] text-gray-500">Mâu thuẫn</p>
          <p className="text-sm font-bold text-orange-400">{universe.conflict_level ?? 0}<span className="text-gray-600">/10</span></p>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] text-gray-500">Thể loại</p>
          <p className="text-sm font-bold text-gray-300 truncate">{universe.genre || '—'}</p>
        </div>
      </div>
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function OrchestratorPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [searchParams] = useSearchParams()
  const urlUniverseId = searchParams.get('universe_id')
  const urlEpisodeId = searchParams.get('episode_id')
  const validUrlEpisodeId = /^\d+$/.test(urlEpisodeId || '') ? urlEpisodeId : null
  const urlStatus = searchParams.get('status')
  const [universes, setUniverses]               = useState([])
  const [selectedUniverse, setSelectedUniverse] = useState('')
  const [episodes, setEpisodes]                 = useState([])
  const [loading, setLoading]                   = useState(false)
  const [running, setRunning]                   = useState(false)
  const [runStep, setRunStep]                   = useState(0)
  const [extraInstructions, setExtraInstructions] = useState('')
  const [targetDuration, setTargetDuration]     = useState(60)
  const [selectedPattern, setSelectedPattern]   = useState(null)
  const [showPatternPanel, setShowPatternPanel] = useState(false)
  const [selectedEp, setSelectedEp]             = useState(null)
  const [newEpId, setNewEpId]                   = useState(null)
  const [episodesPage, setEpisodesPage]         = useState({ total: 0, skip: 0 })
  const [statusFilter, setStatusFilter]         = useState(null)
  const [searchQuery, setSearchQuery]           = useState('')
  const [searchInput, setSearchInput]           = useState('')
  const [sacrifice, setSacrifice]               = useState(null)
  const [archetypes, setArchetypes]             = useState(null)
  const [emotionMap, setEmotionMap]             = useState(null)
  const [readiness, setReadiness]               = useState(null)
  const [contextExpanded, setContextExpanded]   = useState(false)
  const [confirmDelete, setConfirmDelete]       = useState(null) // episode to confirm delete
  const searchDebounce                          = useRef(null)

  useEffect(() => {
    universeApi.listUniverses({ status: 'active' })
      .then(r => {
        // API returns either {items:[...]} or flat array
        const list = r.data?.items ?? (Array.isArray(r.data) ? r.data : [])
        setUniverses(list)
        if (urlUniverseId) setSelectedUniverse(urlUniverseId)
      })
      .catch(() => {})
  }, [urlUniverseId])

  useEffect(() => {
    if (!selectedUniverse) {
      setEpisodes([]); setSacrifice(null); setReadiness(null)
      setArchetypes(null); setEmotionMap(null)
      return
    }
    loadEpisodes(0)
    graphApi.checkReady(selectedUniverse).then(r => setReadiness(r.data)).catch(() => setReadiness(null))
    universeApi.getArcState(selectedUniverse).then(r => { if (r.data) setSacrifice(r.data.sacrifice || null) }).catch(() => setSacrifice(null))
    universeApi.archetypes(selectedUniverse).then(r => setArchetypes(r.data)).catch(() => setArchetypes(null))
    universeApi.emotions(selectedUniverse).then(r => setEmotionMap(r.data)).catch(() => setEmotionMap(null))
  }, [selectedUniverse])

  useEffect(() => {
    if (urlStatus) setStatusFilter(urlStatus)
  }, [urlStatus])

  useEffect(() => { if (selectedUniverse) loadEpisodes(0) }, [statusFilter, searchQuery])

  useEffect(() => {
    if (!validUrlEpisodeId) return
    orchestratorApi.getEpisode(validUrlEpisodeId)
      .then(r => {
        setSelectedEp(r.data)
        setNewEpId(Number(validUrlEpisodeId))
      })
      .catch(() => toast.error('Không mở được tập vừa tạo từ Pool'))
  }, [validUrlEpisodeId])

  const loadEpisodes = async (skip = 0) => {
    setLoading(true)
    try {
      const params = { universe_id: selectedUniverse, skip, limit: 20 }
      if (statusFilter) params.status = statusFilter
      if (searchQuery) params.search = searchQuery
      const r = await orchestratorApi.listEpisodes(params)
      setEpisodes(r.data?.items ?? [])
      setEpisodesPage({ total: r.data?.total ?? 0, skip })
    } catch { toast.error('Không thể tải tập phim') }
    finally { setLoading(false) }
  }


  // Step ticker
  useEffect(() => {
    if (!running) { setRunStep(0); return }
    setRunStep(0)
    const timers = GEN_STEPS.map((s, i) => {
      const delay = GEN_STEPS.slice(0, i).reduce((sum, st) => sum + st.duration, 0)
      return setTimeout(() => setRunStep(i), delay)
    })
    return () => timers.forEach(clearTimeout)
  }, [running])

  const runOrchestrator = async () => {
    if (!selectedUniverse) { toast.error('Chọn vũ trụ trước'); return }
    setRunning(true); setNewEpId(null)
    try {
      let instructions = extraInstructions
      if (selectedPattern) {
        const pat = BIBLICAL_PATTERNS.find(p => p.id === selectedPattern)
        if (pat) instructions = `[PATTERN FOCUS: ${pat.title} — ${pat.subtitle}] ` + instructions
      }
      const r = await orchestratorApi.run(selectedUniverse, { extra_instructions: instructions, target_duration_seconds: Number(targetDuration) })
      const newEp = r.data
      toast.success(`✅ Đã tạo Tập ${newEp.episode_number}: ${newEp.title || ''}`)
      setExtraInstructions('')
      setNewEpId(newEp.id)
      await loadEpisodes(0)
      try { const full = await orchestratorApi.getEpisode(newEp.id); setSelectedEp(full.data) }
      catch { setSelectedEp(newEp) }
    } catch (e) {
      // Frontend request timeout ≠ backend failure — Orchestrator can take 20-60s+
      // and may still complete after the client gives up. Don't report "thất bại".
      if (e?.code === 'ECONNABORTED' || /timeout/i.test(e?.message || '')) {
        toast('⏳ Hết thời gian chờ phản hồi — Orchestrator có thể vẫn đang chạy ở backend. Đợi 1-2 phút rồi bấm "Làm mới".', { duration: 8000 })
        return
      }
      const detail = e?.response?.data?.detail
      if (detail?.blocked) {
        toast.error(`🔴 Bị chặn: ${asArray(detail.blockers).map(b => b.label).join(', ')}`)
        graphApi.checkReady(selectedUniverse).then(r => setReadiness(r.data)).catch(() => {})
      } else {
        toast.error(typeof detail === 'string' ? detail : (detail?.message || 'Orchestrator thất bại'))
      }
    } finally { setRunning(false) }
  }

  const handleDelete = (ep) => {
    setConfirmDelete(ep)
  }

  const doDelete = async () => {
    const ep = confirmDelete
    setConfirmDelete(null)
    try {
      await orchestratorApi.deleteEpisode(ep.id)
      toast.success(`Đã xoá Tập ${ep.episode_number}`)
      loadEpisodes(episodesPage.skip)
    } catch (e) { toast.error(e?.response?.data?.detail || 'Xoá thất bại') }
  }

  const openEpisode = async (ep) => {
    try { const r = await orchestratorApi.getEpisode(ep.id); setSelectedEp(r.data) }
    catch { setSelectedEp(ep) }
  }

  // Search debounce
  const handleSearchInput = (val) => {
    setSearchInput(val)
    if (searchDebounce.current) clearTimeout(searchDebounce.current)
    searchDebounce.current = setTimeout(() => setSearchQuery(val), 400)
  }

  const activeUniverse    = universes.find(u => u.id === Number(selectedUniverse))
  const statusCounts      = episodes.reduce((acc, ep) => { acc[ep.status] = (acc[ep.status] || 0) + 1; return acc }, {})
  const totalPublished    = statusCounts['published'] || 0
  const totalApproved     = statusCounts['approved'] || 0
  const totalPending      = (statusCounts['scripted'] || 0) + (statusCounts['rough_cut'] || 0)
  const selectedPatternMeta = selectedPattern ? BIBLICAL_PATTERNS.find(p => p.id === selectedPattern) : null

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-gray-950">

      {/* Header */}
      <div className="flex-shrink-0 bg-gray-950 border-b border-gray-800 px-4 sm:px-6 py-3 sm:py-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-2.5 min-w-0 sm:flex-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-rose-500 flex items-center justify-center flex-shrink-0 shadow-lg shadow-amber-500/20">
              <Bot size={18} className="text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-white leading-tight">Bộ Não Điều Phối</h1>
              <p className="text-xs text-gray-500 truncate">Orchestrator Agent — Sinh kịch bản & timeline.json</p>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap sm:flex-shrink-0">
            {selectedUniverse && (
              <div className="hidden sm:flex items-center gap-3 text-xs text-gray-500">
                <span className="flex items-center gap-1.5"><Film size={11} /> <span className="text-white font-semibold">{episodesPage.total}</span> tập</span>
                <span className="flex items-center gap-1.5"><CheckCircle size={11} className="text-emerald-400" /> <span className="text-emerald-400 font-semibold">{totalPublished}</span> xuất bản</span>
                {totalPending > 0 && <span className="flex items-center gap-1.5"><Clock size={11} className="text-amber-400" /> <span className="text-amber-400 font-semibold">{totalPending}</span> chờ</span>}
              </div>
            )}
            <select
              className="w-full sm:w-auto px-3 py-2 bg-gray-900 border border-gray-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500/50 transition-colors min-h-[44px] sm:min-h-[40px] sm:min-w-[180px] sm:max-w-[260px]"
              value={selectedUniverse}
              onChange={e => setSelectedUniverse(e.target.value)}
              title="Chọn vũ trụ để xem và tạo tập phìm. Mỗi vũ trụ có Lore, Bộ Luật và Arc riêng."
            >
              <option value="">— Chọn vũ trụ —</option>
              {universes.map(u => <option key={u.id} value={u.id}>{u.name}{u.macro_arc_stage ? ` [• ${u.macro_arc_stage}]` : ''}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4 sm:gap-6">

          {/* ── Left Sidebar ── */}
          <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 lg:gap-5">

            {/* Arc context */}
            {activeUniverse && <ArcStateBar universe={activeUniverse} />}

            {/* Generation Panel */}
            <div className="rounded-2xl border border-gray-800 bg-gray-900/50 overflow-visible">
              <div className="px-4 pt-4 pb-3 border-b border-gray-800">
                <div className="flex flex-row items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/15 flex items-center justify-center">
                    <Zap size={13} className="text-amber-400" />
                  </div>
                  <h2 className="text-sm font-bold text-white">Tạo Tập Mới</h2>
                </div>
              </div>
              <div className="p-4 space-y-2 sm:space-y-3 md:space-y-4">

                {/* Biblical pattern */}
                <div>
                  <div className="flex items-start justify-between gap-2 flex-wrap mb-2">
                    <label className="text-xs font-medium text-gray-400 flex items-center gap-1.5 flex-wrap">
                      Giao Thoa Kinh Thánh
                      <Tooltip text="7 pattern hành vi cộng đồng tâm linh-hiện đại. Chọn 1 pattern để AI tập trung vào góc đó khi sáng tác kịch bản." position="right" maxWidth={220}>
                        <Info size={11} className="text-gray-600 cursor-help" />
                      </Tooltip>
                      <span className="text-gray-600 text-[10px] whitespace-nowrap">(tùy chọn)</span>
                    </label>
                    <Tooltip text={showPatternPanel ? 'Thu gọn danh sách pattern' : 'Mở danh sách chọn pattern'} position="left">
                    <button
                      onClick={() => setShowPatternPanel(v => !v)}
                      className="flex items-center gap-1 text-[10px] text-gray-500 hover:text-gray-300 transition-colors py-2 -my-2 px-1 -mx-1"
                    >
                      {showPatternPanel ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                      {showPatternPanel ? 'Thu gọn' : 'Chọn'}
                    </button>
                    </Tooltip>
                  </div>

                  {selectedPatternMeta && !showPatternPanel && (
                    <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${selectedPatternMeta.bgColor} ${selectedPatternMeta.border} text-xs`}>
                      <span>{selectedPatternMeta.icon}</span>
                      <span className="font-semibold text-white">{selectedPatternMeta.title}</span>
                      <span className="text-gray-400">{selectedPatternMeta.subtitle}</span>
                      <button onClick={() => setSelectedPattern(null)} className="ml-auto flex items-center justify-center w-8 h-8 -my-2 -mr-1.5 rounded-lg hover:bg-white/5 text-gray-500 hover:text-white transition-colors"><X size={11} /></button>
                    </div>
                  )}
                  {!selectedPatternMeta && !showPatternPanel && (
                    <button
                      onClick={() => setShowPatternPanel(true)}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-gray-700 text-xs text-gray-600 hover:text-gray-400 hover:border-gray-600 transition-colors"
                    >
                      <Scroll size={12} /> Chọn pattern để AI focus…
                    </button>
                  )}

                  <AnimatePresence>
                    {showPatternPanel && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden mt-2"
                      >
                        <BiblicalPatternSelector
                          selected={selectedPattern}
                          onSelect={(id) => { setSelectedPattern(id); setShowPatternPanel(false) }}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Target duration */}
                <div>
                  <label className="text-xs md:text-sm font-medium text-gray-400 block mb-2 flex items-center gap-1.5">
                    Thời lượng tập
                    <Tooltip text="Orchestrator sẽ chia cảnh và scale timeline_json theo tổng thời lượng này." position="right" maxWidth={240}>
                      <Info size={11} className="text-gray-600 cursor-help" />
                    </Tooltip>
                  </label>
                  <select
                    className="w-full px-3 py-2.5 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 focus:outline-none focus:border-amber-500/50 transition-colors"
                    value={targetDuration}
                    onChange={e => setTargetDuration(Number(e.target.value))}
                    disabled={running}
                  >
                    <option value={30}>30s</option>
                    <option value={45}>45s</option>
                    <option value={60}>60s</option>
                    <option value={90}>90s</option>
                    <option value={120}>120s</option>
                    <option value={180}>180s</option>
                  </select>
                </div>

                {/* Extra instructions */}
                <div>
                  <label className="text-xs md:text-sm font-medium text-gray-400 block mb-2 flex items-center gap-1.5">
                    Chỉ dẫn từ Founder
                    <Tooltip text="Ghi bất kỳ hướng dẫn bổ sung cho AI. VD: nhân vật cần xuất hiện, điều kiện đặc biệt, tông cảm xúc, sự kiện thật để lồng ghép…" position="right" maxWidth={240}>
                      <Info size={11} className="text-gray-600 cursor-help" />
                    </Tooltip>
                    <span className="text-[10px] text-gray-600">(tùy chọn)</span>
                  </label>
                  <textarea
                    className="w-full px-3 py-2.5 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-amber-500/50 resize-none transition-colors"
                    placeholder="VD: Nhân vật A phải xuất hiện lại sau 5 tập vắng mặt, tạo shock lớn…"
                    rows={3}
                    value={extraInstructions}
                    onChange={e => setExtraInstructions(e.target.value)}
                    disabled={running}
                  />
                </div>

                {/* Readiness */}
                <AnimatePresence>
                  {readiness && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                      <ReadinessPanel readiness={readiness} />
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Run button */}
                <Tooltip text={!isAdmin ? 'Chỉ admin mới có thể chạy Orchestrator' : !selectedUniverse ? 'Chọn vũ trụ trước' : readiness?.readiness === 'blocked' ? 'Knowledge Graph chưa đủ để chạy Orchestrator' : 'Kích hoạt AI đọc toàn bộ Lore, Arc và Bộ Luật rồi sáng tác tập tiếp theo. Quá trình có thể mất 20-60 giây.'} position="top" maxWidth={260} className="w-full">
                <button
                  onClick={runOrchestrator}
                  disabled={running || !isAdmin || !selectedUniverse || readiness?.readiness === 'blocked'}
                  className={`w-full flex items-center justify-center gap-2.5 py-3 rounded-xl font-bold text-sm transition-all ${
                    running ? 'bg-amber-500/10 border border-amber-500/30 text-amber-400 cursor-not-allowed'
                    : !isAdmin ? 'bg-gray-800 border border-gray-700 text-gray-500 cursor-not-allowed'
                    : readiness?.readiness === 'blocked' ? 'bg-red-500/10 border border-red-500/20 text-red-400 cursor-not-allowed'
                    : !selectedUniverse ? 'bg-gray-800 border border-gray-700 text-gray-500 cursor-not-allowed'
                    : 'bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 text-white shadow-lg shadow-amber-500/20'
                  }`}
                >
                  {running ? <><RefreshCw size={15} className="animate-spin" /> Đang sáng tác…</>
                  : readiness?.readiness === 'blocked' ? <><XCircle size={15} /> Bị chặn</>
                  : <><Sparkles size={15} /> Chạy Orchestrator</>}
                </button>
                </Tooltip>

                {/* Step progress */}
                <AnimatePresence>
                  {running && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                      <div className="rounded-xl bg-gray-950 border border-gray-800 p-3">
                        <div className="flex items-center gap-2 mb-3">
                          <Radio size={11} className="text-amber-400 animate-pulse" />
                          <span className="text-[11px] font-semibold text-amber-400">AI đang làm việc</span>
                        </div>
                        <RunningSteps step={runStep} />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Sacrifice warning */}
            <AnimatePresence>
              {sacrifice?.sacrifice_ok && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle size={13} className="text-amber-400 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-semibold text-amber-400 mb-1">{sacrifice.stage_label} — Giai đoạn Hy sinh View</p>
                      <p className="text-xs text-amber-300/70 leading-snug break-words">{sacrifice.soul}</p>
                      <p className="text-[10px] text-gray-600 mt-1.5 leading-snug">View có thể thấp hơn — Agent giữ arc dài hạn.</p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Linh Hồn & Cảm Xúc */}
            {(archetypes || emotionMap) && (
              <div className="rounded-2xl border border-gray-800 bg-gray-900/50 overflow-hidden">
                <Tooltip text="Linh hồn nguyên thủy (archetype) và bản đồ cảm xúc của vũ trụ này. AI dùng dữ liệu này để giữ đúng tone khi sáng tác." position="right" maxWidth={240}>
                <button
                  className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold text-gray-400 hover:text-white transition-colors"
                  onClick={() => setContextExpanded(v => !v)}
                >
                  <span className="flex flex-row items-center gap-2"><Brain size={13} className="text-purple-400" /> Linh Hồn & Cảm Xúc</span>
                  {contextExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
                </Tooltip>
                <AnimatePresence initial={false}>
                  {contextExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden border-t border-gray-800 p-4 space-y-2 sm:space-y-3 md:space-y-4"
                    >
                      {archetypes?.all && (
                        <div>
                          <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold mb-2">🧬 Linh Hồn Nguyên Thủy</p>
                          <div className="space-y-1.5">
                            {archetypes.all.map(arch => (
                              <div key={arch.key} className={`flex items-center gap-2.5 p-2 rounded-xl border transition-all ${arch.is_active ? 'border-white/15 bg-white/[0.04]' : 'border-transparent opacity-30'}`}>
                                <span className="text-base">{arch.emoji}</span>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold truncate" style={{ color: arch.is_active ? arch.color : '#ffffff30' }}>{arch.label}</p>
                                  {arch.is_active && arch.soul && <p className="text-[10px] text-gray-500 line-clamp-1">{arch.soul}</p>}
                                </div>
                                {arch.is_active && <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/10 text-white/40 flex-shrink-0">✓</span>}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {emotionMap && (
                        <div>
                          <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold mb-2">🧠 Cảm Xúc Chủ Đạo</p>
                          <div className="flex flex-wrap gap-1.5 mb-2">
                            {asArray(emotionMap.dominant_keys).map(key => {
                              const em = emotionMap.emotions?.find(e => e.key === key)
                              if (!em) return null
                              return (
                                <span key={key} className="flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium border"
                                  style={{ borderColor: em.color + '50', backgroundColor: em.color + '15', color: em.color }}>
                                  {em.emoji} {em.label}
                                </span>
                              )
                            })}
                          </div>
                          {asArray(emotionMap.avoid_keys).length > 0 && (
                            <div>
                              <p className="text-[10px] text-gray-600 mb-1">Cần tránh:</p>
                              <div className="flex flex-wrap gap-1">
                                {asArray(emotionMap.avoid_keys).map(key => {
                                  const em = emotionMap.emotions?.find(e => e.key === key)
                                  if (!em) return null
                                  return <span key={key} className="text-[10px] text-gray-600 px-1.5 py-0.5 rounded-full border border-gray-800">{em.emoji} {em.label}</span>
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Lore snippet */}
            {activeUniverse?.lore_summary && (
              <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-4">
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-2">📖 Lore Gần Nhất</p>
                <p className="text-xs text-gray-400 leading-relaxed line-clamp-4 break-words">
                  {activeUniverse.lore_summary.split('\n').slice(-3).join('\n')}
                </p>
              </div>
            )}
          </div>

          {/* ── Right: Episode Pipeline ── */}
          <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 lg:gap-5">

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-sm font-bold text-white">
                  {selectedUniverse ? 'Pipeline Tập Phim' : 'Chọn vũ trụ để xem tập phim'}
                </h2>
                {selectedUniverse && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    {episodesPage.total} tập · {totalPublished} xuất bản · {totalApproved} đã duyệt · {totalPending} chờ duyệt
                  </p>
                )}
              </div>
              {selectedUniverse && (
                <Tooltip text="Tải lại danh sách tập phìm" position="bottom">
                <button onClick={() => loadEpisodes(0)}
                  className="flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg border border-gray-700 text-xs text-gray-400 hover:text-white hover:bg-gray-800 transition-all min-h-[40px] sm:min-h-[auto]">
                  <RefreshCw size={11} /> <span className="hidden sm:inline">Làm mới</span>
                </button>
                </Tooltip>
              )}
            </div>

            {/* Status filter tabs */}
            {selectedUniverse && (
              <div className="space-y-2">
                {/* Search */}
                <div className="relative">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={e => handleSearchInput(e.target.value)}
                    placeholder="Tìm theo tiêu đề hoặc hook…"
                    className="w-full pl-9 pr-10 py-2.5 sm:py-2 bg-gray-900 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-amber-500/50 transition-colors min-h-[44px] sm:min-h-[auto]"
                  />
                  {searchInput && (
                    <button onClick={() => { setSearchInput(''); setSearchQuery('') }}
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 flex items-center justify-center w-9 h-9 rounded-lg hover:bg-gray-800 text-gray-500 hover:text-white transition-colors">
                      <X size={13} />
                    </button>
                  )}
                </div>
                {/* Filters */}
                <div className="flex gap-1 overflow-x-auto pb-1">
                  {STATUS_FILTERS.map(f => (
                    <Tooltip key={String(f.key)} text={{
                      null: 'Hiển thị tất cả tập phìm',
                      scripted: 'Tập đã có kịch bản, chưa duyệt',
                      rough_cut: 'Tập được trả về để chỉnh sửa',
                      approved: 'Tập đã được duyệt, sẵn sàng xuất bản',
                      published: 'Tập đã xuất bản, Learning Loop đã chạy',
                    }[String(f.key)]} position="bottom">
                      <button key={String(f.key)} onClick={() => setStatusFilter(f.key)}
                        className={`flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl font-medium transition-all shrink-0 whitespace-nowrap ${
                          statusFilter === f.key
                            ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            : 'text-gray-500 hover:text-gray-300 border border-transparent hover:border-gray-700 hover:bg-gray-900/60'
                        }`}
                      >
                        {f.icon && <span>{f.icon}</span>}
                        {f.label}
                        {f.key && statusCounts[f.key] > 0 && (
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${statusFilter === f.key ? 'bg-amber-500/20 text-amber-400' : 'bg-gray-800 text-gray-500'}`}>
                            {statusCounts[f.key]}
                          </span>
                        )}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </div>
            )}

            {/* Empty — no universe */}
            {!selectedUniverse && (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-gray-800 to-gray-900 border border-gray-700 flex items-center justify-center mb-2 sm:mb-3 md:mb-4">
                  <Bot size={28} className="text-gray-600" />
                </div>
                <h3 className="text-base font-semibold text-gray-400 mb-2">Chọn Vũ Trụ để Bắt Đầu</h3>
                <p className="text-xs text-gray-600 max-w-xs leading-relaxed">
                  Orchestrator đọc toàn bộ Lore, Bộ Luật Máu và Sổ Sinh Tử trước khi sinh kịch bản.
                </p>
              </div>
            )}

            {/* Skeleton */}
            {loading && selectedUniverse && (
              <div className="space-y-3">
                {[1, 2, 3].map(i => <div key={i} className="h-24 rounded-xl bg-gray-900 border border-gray-800 animate-pulse" />)}
              </div>
            )}

            {/* Episode list */}
            {!loading && selectedUniverse && (
              <AnimatePresence mode="popLayout">
                {episodes.length === 0 ? (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    className="flex flex-col items-center justify-center py-20 text-center">
                    <div className="w-14 h-14 rounded-2xl bg-gray-900 border border-gray-800 flex items-center justify-center mb-2 sm:mb-3 md:mb-4">
                      <Clapperboard size={22} className="text-gray-600" />
                    </div>
                    <p className="text-sm font-medium text-gray-500">
                      {statusFilter ? `Không có tập nào với trạng thái "${STATUS_META[statusFilter]?.label}"` : 'Chưa có tập phim nào'}
                    </p>
                    {!statusFilter && <p className="text-xs text-gray-700 mt-1">Nhấn "Chạy Orchestrator" để tạo tập đầu tiên</p>}
                  </motion.div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
                    {episodes.map(ep => (
                      <EpisodeCard
                        key={ep.id}
                        ep={ep}
                        isNew={ep.id === newEpId}
                        onClick={() => openEpisode(ep)}
                        onDelete={handleDelete}
                      />
                    ))}
                  </div>
                )}
              </AnimatePresence>
            )}

            {/* Pagination */}
            {episodesPage.total > 20 && !loading && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <button onClick={() => loadEpisodes(Math.max(0, episodesPage.skip - 20))} disabled={episodesPage.skip === 0}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-700 text-xs text-gray-400 hover:text-white hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed transition-all">
                  ← Trước
                </button>
                <span className="text-xs text-gray-600">
                  {Math.floor(episodesPage.skip / 20) + 1} / {Math.ceil(episodesPage.total / 20)}
                </span>
                <button onClick={() => loadEpisodes(episodesPage.skip + 20)} disabled={episodesPage.skip + 20 >= episodesPage.total}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-700 text-xs text-gray-400 hover:text-white hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed transition-all">
                  Sau →
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Episode Drawer */}
      <AnimatePresence>
        {selectedEp && (
          <EpisodeDetailDrawer
            key={selectedEp.id}
            ep={selectedEp}
            onClose={() => setSelectedEp(null)}
            onRefresh={() => loadEpisodes(episodesPage.skip)}
          />
        )}
      </AnimatePresence>

      {/* Delete Confirm Modal */}
      <AnimatePresence>
        {confirmDelete && (
          <ConfirmModal
            title={`Xóa Tập ${confirmDelete.episode_number}?`}
            message={`Tập "${confirmDelete.title || 'Chưa có tiêu đề'}" sẽ bị xóa vĩnh viễn khỏi hệ thống. Hành động này không thể hoàn tác.`}
            confirmLabel="Xóa vĩnh viễn"
            onConfirm={doDelete}
            onCancel={() => setConfirmDelete(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
