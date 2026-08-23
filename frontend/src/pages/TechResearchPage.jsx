/**
 * TechResearchPage — Nghiên Cứu Công Nghệ R&D (Module 14)
 *
 * Quét thế giới bên ngoài → phát hiện công nghệ mới → đánh giá → test → tích hợp vào pipeline.
 *
 * Tabs:
 *   1. Danh Sách   — pipeline board với filter, entry detail, AI actions, test results
 *   2. Thêm Nhanh  — chatbot parse (mô tả bằng ngôn ngữ tự nhiên) + form thủ công
 *   3. Scan URL    — crawl URL → AI extract discoveries → review & confirm
 *   4. Thống Kê   — domain breakdown + status pipeline chart
 *   5. Lịch Sử    — scan history log
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  FlaskConical, Plus, RefreshCw, Loader2, Sparkles, Trash2,
  ChevronDown, ChevronRight, TrendingUp, BookOpen, Filter,
  TestTube, Cpu, CheckCircle2, Clock, Eye, AlertTriangle,
  Link2, Tag, Star, Brain, Globe, ArrowRight, Zap, BarChart2,
  History, X, Edit2, CheckSquare, PlusCircle, ExternalLink,
  ArrowUpRight, Info, Target, BookMarked, MessageSquarePlus,
  Layers, Award, Activity, Shield,
} from 'lucide-react'
import { techResearchApi } from '@/lib/api'
import toast from 'react-hot-toast'
import { asArray, asString } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, SELECT, BTN_PRIMARY, BTN_GHOST, ICON_BTN, LABEL, CARD, cn } from '@/lib/uiTokens'

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xóa', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3 mb-2 sm:mb-4 md:mb-5">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-red-500/15">
            <AlertTriangle size={20} className="text-red-400" />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button onClick={onConfirm}
            className={cn('flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm transition-all',
              danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white')}>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Status Config (matches backend exactly) ──────────────────────────────────
const STATUS_CFG = {
  discovered:      { label: 'Vừa phát hiện',   color: 'text-blue-400',   bg: 'bg-blue-500/12',   border: 'border-blue-500/30',   icon: Sparkles },
  evaluating:      { label: 'Đang đánh giá',   color: 'text-amber-400',  bg: 'bg-amber-500/12',  border: 'border-amber-500/30',  icon: Eye },
  watching:        { label: 'Theo dõi',         color: 'text-cyan-400',   bg: 'bg-cyan-500/12',   border: 'border-cyan-500/30',   icon: BookMarked },
  sandbox_testing: { label: 'Đang test',        color: 'text-violet-400', bg: 'bg-violet-500/12', border: 'border-violet-500/30', icon: TestTube },
  integrated:      { label: 'Đã tích hợp',     color: 'text-green-400',  bg: 'bg-green-500/12',  border: 'border-green-500/30',  icon: CheckCircle2 },
  rejected:        { label: 'Đã loại',          color: 'text-gray-500',   bg: 'bg-gray-800/40',   border: 'border-gray-700/50',   icon: X },
}

// Pipeline order for stat display
const STATUS_PIPELINE = ['discovered', 'evaluating', 'watching', 'sandbox_testing', 'integrated', 'rejected']

// Status transition options
const STATUS_TRANSITIONS = {
  discovered:      ['evaluating', 'watching', 'rejected'],
  evaluating:      ['sandbox_testing', 'watching', 'rejected'],
  watching:        ['evaluating', 'sandbox_testing', 'rejected'],
  sandbox_testing: ['integrated', 'watching', 'rejected'],
  integrated:      [],
  rejected:        ['watching'],
}

// ─── Domain Config ────────────────────────────────────────────────────────────
const DOMAIN_CFG = {
  production:   { label: 'Sản xuất AI',      color: 'text-violet-400', bg: 'bg-violet-500/12', icon: Cpu },
  platform:     { label: 'Platform',         color: 'text-cyan-400',   bg: 'bg-cyan-500/12',   icon: Globe },
  storytelling: { label: 'Storytelling',     color: 'text-pink-400',   bg: 'bg-pink-500/12',   icon: BookOpen },
  analytics:    { label: 'Analytics',        color: 'text-amber-400',  bg: 'bg-amber-500/12',  icon: BarChart2 },
}

function StatusBadge({ status }) {
  const cfg = STATUS_CFG[status] ?? { label: status, color: 'text-gray-400', bg: 'bg-gray-800/40', icon: Info }
  const Icon = cfg.icon
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full shrink-0', cfg.color, cfg.bg)}>
      <Icon size={9} /> {cfg.label}
    </span>
  )
}

function DomainBadge({ domain }) {
  const cfg = DOMAIN_CFG[domain] ?? { label: domain, color: 'text-gray-400', bg: 'bg-gray-800/40', icon: Tag }
  const Icon = cfg.icon
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full shrink-0', cfg.color, cfg.bg)}>
      <Icon size={9} /> {cfg.label}
    </span>
  )
}

// ─── Priority Stars ────────────────────────────────────────────────────────────
function PriorityStars({ priority, onSet, readonly = false }) {
  const inv = 11 - (priority ?? 5) // invert: priority 1 = 5 stars (highest importance)
  const stars = Math.max(1, Math.min(5, Math.round(inv / 2)))
  return (
    <Tooltip text={readonly ? `Độ ưu tiên ${priority}/10 (1=cao nhất, 10=thấp nhất)` : 'Click để đặt độ ưu tiên (1=cao nhất)'} maxWidth={240} position="top">
      <div className="flex items-center gap-0.5">
        {[1,2,3,4,5].map(i => (
          <Star key={i} size={11}
            className={cn('transition-colors', i <= stars ? 'text-amber-400' : 'text-gray-700', !readonly && 'cursor-pointer hover:text-amber-300 p-1 -m-1')}
            fill={i <= stars ? 'currentColor' : 'none'}
            onClick={readonly ? undefined : () => onSet?.(11 - i * 2)}
          />
        ))}
      </div>
    </Tooltip>
  )
}

// ─── Status Transition Buttons ────────────────────────────────────────────────
function StatusTransitionButtons({ entry, onUpdated }) {
  const [loading, setLoading] = useState('')
  const transitions = STATUS_TRANSITIONS[entry.status] ?? []
  if (transitions.length === 0) return null

  const advance = async (newStatus) => {
    setLoading(newStatus)
    try {
      await techResearchApi.update(entry.id, { status: newStatus })
      toast.success(`Đã chuyển → ${STATUS_CFG[newStatus]?.label ?? newStatus}`)
      onUpdated?.()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Cập nhật trạng thái thất bại')
      onUpdated?.()
    }
    finally { setLoading('') }
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {transitions.map(s => {
        const cfg = STATUS_CFG[s]
        const Icon = cfg?.icon ?? ArrowRight
        return (
          <Tooltip key={s} text={`Chuyển sang trạng thái: ${cfg?.label ?? s}`} maxWidth={200} position="top">
            <button disabled={!!loading} onClick={() => advance(s)}
              className={cn('inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all border disabled:opacity-50',
                cfg?.color ?? 'text-gray-400', cfg?.bg ?? 'bg-gray-800/40', cfg?.border ?? 'border-gray-700/50',
                'hover:brightness-125')}>
              {loading === s ? <Loader2 size={10} className="animate-spin" /> : <Icon size={10} />}
              {cfg?.label ?? s}
            </button>
          </Tooltip>
        )
      })}
    </div>
  )
}

// ─── Test Result Form ─────────────────────────────────────────────────────────
function TestResultForm({ entryId, onSaved }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ metric: '', baseline: '', result: '', notes: '' })
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!form.metric.trim()) { toast.error('Nhập tên metric'); return }
    setLoading(true)
    try {
      await techResearchApi.testResult(entryId, {
        metric:   form.metric,
        baseline: form.baseline ? parseFloat(form.baseline) : undefined,
        result:   form.result   ? parseFloat(form.result)   : undefined,
        notes:    form.notes    || undefined,
      })
      toast.success('Đã ghi nhận kết quả test!')
      setForm({ metric: '', baseline: '', result: '', notes: '' })
      setOpen(false)
      onSaved?.()
    } catch { toast.error('Ghi test result thất bại') }
    finally { setLoading(false) }
  }

  return (
    <div>
      <Tooltip text="Ghi nhận kết quả test sandbox: metric đo lường, baseline (cũ) vs result (mới). Hệ thống tự tính % cải thiện." maxWidth={280} position="top">
        <button onClick={() => setOpen(p => !p)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] text-cyan-400 bg-cyan-500/10 hover:bg-cyan-500/20 transition-colors border border-cyan-500/20">
          {open ? <ChevronDown size={11} /> : <PlusCircle size={11} />}
          {open ? 'Đóng' : 'Ghi kết quả test'}
        </button>
      </Tooltip>
      <AnimatePresence>
        {open && (
          <motion.form onSubmit={submit} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="mt-2 p-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 space-y-2 sm:space-y-3 md:space-y-4 overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
              <div className="col-span-3">
                <Tooltip text="Tên metric đo lường. Ví dụ: 'View rate', 'CTR', 'Watch time'." maxWidth={220} position="top" className="w-full">
                  <input className={INPUT + ' text-xs'} placeholder="Metric đo lường *" value={form.metric}
                    onChange={e => setForm(p => ({ ...p, metric: e.target.value }))} />
                </Tooltip>
              </div>
              <Tooltip text="Baseline: giá trị trước khi dùng công nghệ mới (chỉ số cũ)." maxWidth={220} position="top" className="w-full">
                <input className={INPUT + ' text-xs'} placeholder="Baseline (cũ)" type="number" step="any"
                  value={form.baseline} onChange={e => setForm(p => ({ ...p, baseline: e.target.value }))} />
              </Tooltip>
              <Tooltip text="Result: giá trị sau khi dùng công nghệ mới (chỉ số mới). Hệ thống tự tính % cải thiện." maxWidth={240} position="top" className="w-full">
                <input className={INPUT + ' text-xs'} placeholder="Result (mới)" type="number" step="any"
                  value={form.result} onChange={e => setForm(p => ({ ...p, result: e.target.value }))} />
              </Tooltip>
              <Tooltip text="Ngưỡng thành công mặc định: +20%. Nếu cải thiện ≥20% thì PASS." maxWidth={240} position="top" className="w-full">
                <input className={INPUT + ' text-xs text-gray-600'} value="+20% threshold" readOnly />
              </Tooltip>
            </div>
            <Tooltip text="Ghi chú thêm về điều kiện test, quan sát đặc biệt." maxWidth={220} position="top" className="w-full">
              <input className={INPUT + ' text-xs'} placeholder="Ghi chú (tuỳ chọn)"
                value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} />
            </Tooltip>
            <div className="flex gap-2 sm:gap-3 md:gap-4">
              <Tooltip text="Lưu kết quả test vào hệ thống. Hệ thống tự tính improvement % và PASS/FAIL." maxWidth={260} position="top">
                <button type="submit" disabled={loading} className={BTN_PRIMARY + ' text-xs py-1.5'}>
                  {loading ? <Loader2 size={11} className="animate-spin" /> : <CheckCircle2 size={11} />} Lưu kết quả
                </button>
              </Tooltip>
              <button type="button" onClick={() => setOpen(false)} className={BTN_GHOST + ' text-xs py-1.5'}>Huỷ</button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── AI Action Panel ──────────────────────────────────────────────────────────
function AIPanel({ entry, onRefresh }) {
  const [loading, setLoading] = useState({})
  const [results, setResults] = useState({})  // action → result data

  const AI_ACTIONS = [
    {
      key: 'evaluate',
      label: 'AI Đánh Giá',
      icon: Eye,
      tip: 'AI trả lời 4 câu hỏi: (1) Áp dụng được không? (2) Output có tốt hơn? (3) Chi phí xứng không? (4) Đối thủ đã dùng chưa? → Tự động đề xuất bước tiếp theo.',
      color: 'text-blue-400 bg-blue-500/10 border-blue-500/20 hover:bg-blue-500/20',
    },
    {
      key: 'testPlan',
      label: 'Tạo Test Plan',
      icon: TestTube,
      tip: 'AI tạo kế hoạch test sandbox cụ thể: chọn video test, metric đo lường, ngưỡng thành công, timeline. Status tự động → sandbox_testing.',
      color: 'text-violet-400 bg-violet-500/10 border-violet-500/20 hover:bg-violet-500/20',
    },
    {
      key: 'impact',
      label: 'Phân Tích Impact',
      icon: Layers,
      tip: 'AI xác định công nghệ này ảnh hưởng đến module nào trong hệ thống NOVIVO GENESIS, mức độ tác động cụ thể.',
      color: 'text-pink-400 bg-pink-500/10 border-pink-500/20 hover:bg-pink-500/20',
    },
  ]

  const runAI = async (key) => {
    setLoading(p => ({ ...p, [key]: true }))
    try {
      let res
      if (key === 'evaluate') res = await techResearchApi.evaluate(entry.id)
      if (key === 'testPlan')  res = await techResearchApi.testPlan(entry.id)
      if (key === 'impact')    res = await techResearchApi.impact(entry.id)
      // Backend returns the full updated entry — surface just the field this action produced
      // (entry.evaluation / entry.test_plan / entry.affected_modules) instead of dumping everything.
      const resultField = { evaluate: 'evaluation', testPlan: 'test_plan', impact: 'affected_modules' }[key]
      setResults(p => ({ ...p, [key]: res.data?.[resultField] ?? res.data }))
      toast.success('AI hoàn thành!')
      onRefresh()
    } catch { toast.error('AI xử lý thất bại. Thử lại.') }
    finally { setLoading(p => ({ ...p, [key]: false })) }
  }

  const runIntegrate = async () => {
    setLoading(p => ({ ...p, integrate: true }))
    try {
      await techResearchApi.integrate(entry.id, {})
      toast.success('Đã tích hợp thành công!')
      onRefresh()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Tích hợp thất bại.')
      onRefresh()
    }
    finally { setLoading(p => ({ ...p, integrate: false })) }
  }

  const formatAIResult = (data) => {
    if (!data) return ''
    if (typeof data === 'string') return data
    // Try common result fields
    const text = data.content ?? data.text ?? data.output ?? data.result ?? data.summary ?? data.analysis
    if (text) return typeof text === 'string' ? text : JSON.stringify(text, null, 2)
    return JSON.stringify(data, null, 2)
  }

  return (
    <div className="space-y-3">
      <p className="text-[11px] font-bold text-gray-500 flex items-center gap-1.5">
        <Brain size={11} className="text-violet-400" /> AI Actions
      </p>

      <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4">
        {AI_ACTIONS.map(({ key, label, icon: Icon, tip, color }) => (
          <Tooltip key={key} text={tip} position="top" maxWidth={280}>
            <button onClick={() => runAI(key)} disabled={loading[key]}
              className={cn('inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors border disabled:opacity-50', color)}>
              {loading[key] ? <Loader2 size={11} className="animate-spin" /> : <Icon size={11} />}
              {label}
            </button>
          </Tooltip>
        ))}

        {entry.status === 'sandbox_testing' && (
          <Tooltip text="Đánh dấu công nghệ đã qua test thành công và chính thức tích hợp vào pipeline sản xuất. Không thể hoàn tác." maxWidth={280} position="top">
            <button onClick={runIntegrate} disabled={loading.integrate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium text-green-400 bg-green-500/10 border border-green-500/20 hover:bg-green-500/20 transition-colors disabled:opacity-50">
              {loading.integrate ? <Loader2 size={11} className="animate-spin" /> : <Award size={11} />}
              Tích Hợp Chính Thức
            </button>
          </Tooltip>
        )}
      </div>

      {/* AI Result Display */}
      <AnimatePresence>
        {Object.entries(results).map(([key, data]) => (
          <motion.div key={key} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold text-violet-400 uppercase">
                {AI_ACTIONS.find(a => a.key === key)?.label ?? key}
              </span>
              <button onClick={() => setResults(p => { const n = {...p}; delete n[key]; return n })}
                className="p-1.5 -m-1.5 rounded-lg text-gray-600 hover:text-gray-300 hover:bg-gray-800/60 transition-colors">
                <X size={11} />
              </button>
            </div>
            <pre className="text-xs text-gray-300 leading-relaxed whitespace-pre-wrap break-words font-sans">
              {formatAIResult(data)}
            </pre>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

// ─── Entry Detail ─────────────────────────────────────────────────────────────
function EntryDetail({ entry, onClose, onRefresh }) {
  return (
    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className={CARD + ' p-3 sm:p-4 md:p-5 space-y-4 border-t-2 border-violet-500/30'}>

      {/* Header */}
      <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
            <h3 className="text-sm font-bold text-white break-words">{entry.name}</h3>
            <StatusBadge status={entry.status} />
            <DomainBadge domain={entry.domain} />
            <span className="text-[10px] text-gray-600">
              {entry.source === 'chatbot' ? '🤖 Chatbot' : entry.source === 'crawl' ? '🔗 URL Scan' : entry.source === 'auto_scan' ? '⚙️ Auto Scan' : '✏️ Manual'}
            </span>
          </div>
          {entry.url && (
            <a href={entry.url} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 mt-1 transition-colors">
              <ExternalLink size={10} /> {entry.url.slice(0, 60)}{entry.url.length > 60 ? '…' : ''}
            </a>
          )}
        </div>
        <Tooltip text="Đóng panel chi tiết." position="left">
          <button onClick={onClose} className={ICON_BTN}><X size={13} /></button>
        </Tooltip>
      </div>

      {/* Description + Key Info */}
      <div className="grid grid-cols-1 gap-2 sm:gap-3 md:gap-4">
        {entry.description && (
          <div>
            <p className="text-[10px] font-bold text-gray-600 mb-1">Mô tả</p>
            <p className="text-xs text-gray-300 leading-relaxed">{entry.description}</p>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
          {entry.why_interesting && (
            <div className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
              <p className="text-[10px] font-bold text-amber-400 mb-1 flex items-center gap-1">
                <Sparkles size={9} /> Tại sao thú vị?
              </p>
              <p className="text-xs text-gray-300 leading-relaxed break-words">{entry.why_interesting}</p>
            </div>
          )}
          {entry.potential_use && (
            <div className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
              <p className="text-[10px] font-bold text-green-400 mb-1 flex items-center gap-1">
                <Target size={9} /> Áp dụng như thế nào?
              </p>
              <p className="text-xs text-gray-300 leading-relaxed break-words">{entry.potential_use}</p>
            </div>
          )}
        </div>
      </div>

      {/* Priority + Tags */}
      <div className="flex items-center gap-3 flex-wrap">
        <PriorityStars priority={entry.priority} readonly />
        {asArray(entry.tags).length > 0 && (
          <div className="flex flex-wrap gap-1">
            {asArray(entry.tags).map(t => (
              <span key={t} className="text-[10px] px-1.5 py-0.5 bg-gray-800 rounded text-gray-500 break-words">{t}</span>
            ))}
          </div>
        )}
        {entry.integrated_at && (
          <span className="text-[10px] text-green-400 flex items-center gap-1">
            <CheckCircle2 size={9} /> Integrated {asString(entry.integrated_at).slice(0, 10)}
          </span>
        )}
      </div>

      {/* Evaluation */}
      {entry.evaluation && (
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
          <p className="text-[10px] font-bold text-blue-400 mb-2 flex items-center gap-1.5">
            <Eye size={10} /> Kết quả đánh giá AI
          </p>
          {typeof entry.evaluation === 'object' ? (
            <div className="space-y-1">
              {Object.entries(entry.evaluation).map(([k, v]) => (
                <div key={k} className="flex items-start gap-2 sm:gap-3 md:gap-4 text-xs">
                  <span className="text-gray-600 shrink-0 w-32 break-words">{k}</span>
                  <span className="text-gray-300 leading-relaxed min-w-0 flex-1 break-words">
                    {typeof v === 'boolean' ? (v ? '✅ Có' : '❌ Không') : String(v)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-300 leading-relaxed break-words">{String(entry.evaluation)}</p>
          )}
        </div>
      )}

      {/* Test Plan */}
      {entry.test_plan && (
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
          <p className="text-[10px] font-bold text-violet-400 mb-2 flex items-center gap-1.5">
            <TestTube size={10} /> Test Plan
          </p>
          {typeof entry.test_plan === 'object' ? (
            <div className="space-y-1">
              {Object.entries(entry.test_plan).map(([k, v]) => (
                <div key={k} className="flex items-start gap-2 sm:gap-3 md:gap-4 text-xs">
                  <span className="text-gray-600 shrink-0 w-32 break-words">{k.replace(/_/g,' ')}</span>
                  <span className="text-gray-300 min-w-0 flex-1 break-words">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-300 leading-relaxed break-words">{String(entry.test_plan)}</p>
          )}
        </div>
      )}

      {/* Affected Modules */}
      {asArray(entry.affected_modules).length > 0 && (
        <div>
          <p className="text-[10px] font-bold text-pink-400 mb-2 flex items-center gap-1.5">
            <Layers size={10} /> Module bị ảnh hưởng
          </p>
          <div className="flex flex-wrap gap-1.5">
            {asArray(entry.affected_modules).map((m, i) => (
              <Tooltip key={i}
                text={typeof m === 'object'
                  ? `${m.module_name ?? m.module_id}: ${m.impact ?? m.description ?? ''}`
                  : String(m)}
                maxWidth={240} position="top">
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-pink-500/10 text-pink-400 border border-pink-500/20 cursor-default break-words">
                  {typeof m === 'object' ? (m.module_name ?? `Module ${m.module_id}`) : String(m)}
                </span>
              </Tooltip>
            ))}
          </div>
        </div>
      )}

      {/* Test Results */}
      {asArray(entry.test_results).length > 0 && (
        <div>
          <p className="text-[10px] font-bold text-cyan-400 mb-2 flex items-center gap-1.5">
            <Activity size={10} /> Kết quả test ({entry.test_results.length} lần)
          </p>
          <div className="space-y-2 sm:space-y-3 md:space-y-4">
            {asArray(entry.test_results).map((r, i) => (
              <div key={i} className="rounded-xl border border-cyan-500/15 bg-cyan-500/5 px-3 py-2">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-gray-300 min-w-0 break-words">
                    Round {r.round} — {r.metric}
                  </span>
                  <div className="flex items-center flex-wrap gap-2 sm:gap-3 md:gap-4">
                    {r.improvement_pct != null && (
                      <Tooltip text="% cải thiện so với baseline. ≥20% = PASS." maxWidth={200} position="left">
                        <span className={cn('text-[11px] font-black', r.pass ? 'text-green-400' : 'text-red-400')}>
                          {r.improvement_pct > 0 ? '+' : ''}{r.improvement_pct?.toFixed(1)}%
                        </span>
                      </Tooltip>
                    )}
                    {r.pass != null && (
                      <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full font-bold',
                        r.pass ? 'bg-green-500/15 text-green-400' : 'bg-red-500/15 text-red-400')}>
                        {r.pass ? 'PASS' : 'FAIL'}
                      </span>
                    )}
                  </div>
                </div>
                {(r.baseline != null || r.result != null) && (
                  <p className="text-[10px] text-gray-600 mt-0.5 break-words">
                    {r.baseline ?? '?'} → {r.result ?? '?'}
                    {r.notes && ` · ${r.notes}`}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Status Transitions + Test Result + AI Actions */}
      <div className="space-y-3 pt-1 border-t border-white/[0.05]">
        <div>
          <p className="text-[10px] font-bold text-gray-600 mb-1.5">Chuyển trạng thái</p>
          <StatusTransitionButtons entry={entry} onUpdated={onRefresh} />
        </div>
        <TestResultForm entryId={entry.id} onSaved={onRefresh} />
        <AIPanel entry={entry} onRefresh={onRefresh} />
      </div>
    </motion.div>
  )
}

// ─── Entries Tab ──────────────────────────────────────────────────────────────
function EntriesTab({ stats, onStatsRefresh }) {
  const [entries, setEntries]           = useState([])
  const [totalEntries, setTotalEntries] = useState(0)
  const [loading, setLoading]           = useState(false)
  const [filterStatus, setFilterStatus] = useState('')
  const [filterDomain, setFilterDomain] = useState('')
  const [selected, setSelected]         = useState(null)
  const [confirmDel, setConfirmDel]     = useState(null)
  const [delLoading, setDelLoading]     = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      if (filterStatus) params.status = filterStatus
      if (filterDomain) params.domain = filterDomain
      const r = await techResearchApi.list(params)
      const data = r.data
      // Backend returns {total, items}
      setEntries(Array.isArray(data) ? data : (data?.items ?? []))
      setTotalEntries(data?.total ?? (Array.isArray(data) ? data.length : 0))
    } catch { toast.error('Không thể tải danh sách') }
    finally { setLoading(false) }
  }, [filterStatus, filterDomain])

  useEffect(() => { load() }, [load])

  const handleDelete = async () => {
    if (!confirmDel) return
    setDelLoading(confirmDel)
    try {
      await techResearchApi.delete(confirmDel)
      toast.success('Đã xóa entry.')
      if (selected?.id === confirmDel) setSelected(null)
      load(); onStatsRefresh?.()
    } catch { toast.error('Xóa thất bại.') }
    finally { setDelLoading(null); setConfirmDel(null) }
  }

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {/* Status Pipeline Summary */}
      {stats && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-3 md:gap-4">
          {STATUS_PIPELINE.map(key => {
            const cfg = STATUS_CFG[key]
            const Icon = cfg.icon
            const count = stats.by_status?.[key] ?? 0
            const active = filterStatus === key
            return (
              <Tooltip key={key} text={`Lọc theo: ${cfg.label}. Hiện có ${count} entry.`} position="bottom" maxWidth={200} className="w-full h-full">
                <button onClick={() => setFilterStatus(active ? '' : key)}
                  className={cn('rounded-xl border px-2 py-2.5 text-center w-full h-full transition-all hover:brightness-110 cursor-pointer',
                    active ? `${cfg.bg} ${cfg.border} ring-1 ring-current` : 'border-gray-800 bg-gray-900 hover:border-gray-700')}>
                  <div className={cn('text-xl font-black', cfg.color)}>{count}</div>
                  <div className="flex items-center justify-center gap-1 mt-0.5">
                    <Icon size={9} className={cfg.color} />
                    <div className={cn('text-[9px] font-medium', active ? cfg.color : 'text-gray-500')}>
                      {cfg.label}
                    </div>
                  </div>
                </button>
              </Tooltip>
            )
          })}
        </div>
      )}

      {/* Filters row */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4">
        <Filter size={12} className="text-gray-600" />
        <Tooltip text="Lọc theo domain nghiên cứu: Sản xuất AI, Platform, Storytelling, Analytics." maxWidth={240} position="bottom" className="w-full">
          <select className="px-3 py-1.5 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 cursor-pointer focus:outline-none focus:border-violet-500/50"
            value={filterDomain} onChange={e => setFilterDomain(e.target.value)}>
            <option value="" style={{ background: '#030712' }}>Tất cả domain</option>
            {Object.entries(DOMAIN_CFG).map(([k, v]) => (
              <option key={k} value={k} style={{ background: '#030712' }}>{v.label}</option>
            ))}
          </select>
        </Tooltip>
        {(filterStatus || filterDomain) && (
          <Tooltip text="Xóa tất cả bộ lọc." position="right">
            <button onClick={() => { setFilterStatus(''); setFilterDomain('') }}
              className="text-[11px] text-gray-600 hover:text-white transition-colors flex items-center gap-1 py-2 -my-2">
              <X size={11} /> Xóa filter
            </button>
          </Tooltip>
        )}
        <span className="ml-auto text-[10px] text-gray-600">{totalEntries} entries</span>
        <Tooltip text="Làm mới danh sách." position="left">
          <button onClick={load} disabled={loading} className={ICON_BTN}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
      </div>

      {/* Entry List */}
      {loading ? (
        <div className="flex justify-center py-12"><Loader2 size={20} className="animate-spin text-gray-600" /></div>
      ) : entries.length === 0 ? (
        <div className="text-center py-12 text-gray-600 border border-dashed border-gray-800 rounded-2xl">
          <FlaskConical size={28} className="mx-auto mb-2 opacity-25" />
          <p className="text-sm">Chưa có entry nào{filterStatus || filterDomain ? ' với bộ lọc này' : ''}.</p>
          <p className="text-xs mt-1">Dùng tab "Thêm Nhanh" hoặc "Scan URL" để bắt đầu.</p>
        </div>
      ) : (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          {entries.map(entry => {
            const cfg = STATUS_CFG[entry.status] ?? {}
            const isOpen = selected?.id === entry.id
            return (
              <div key={entry.id}>
                <div
                  onClick={() => setSelected(isOpen ? null : entry)}
                  className={cn(
                    'rounded-2xl border px-4 py-3 flex items-center gap-3 cursor-pointer transition-all hover:bg-gray-800/60',
                    isOpen ? 'bg-gray-800/60 border-violet-500/30' : 'bg-gray-900 border-gray-800'
                  )}>
                  <FlaskConical size={14} className="text-violet-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
                      <span className="text-xs font-semibold text-gray-200 truncate max-w-xs">{entry.name}</span>
                      {entry.url && (
                        <Tooltip text={`Nguồn: ${entry.url}`} position="top" maxWidth={280}>
                          <a href={entry.url} target="_blank" rel="noopener noreferrer"
                            onClick={e => e.stopPropagation()}
                            className="text-cyan-500 hover:text-cyan-400 transition-colors">
                            <Link2 size={11} />
                          </a>
                        </Tooltip>
                      )}
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mt-0.5">
                      <DomainBadge domain={entry.domain} />
                      {entry.description && (
                        <span className="text-[10px] text-gray-600 truncate min-w-0 flex-1 sm:max-w-[200px]">{entry.description}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3 md:gap-4 shrink-0">
                    <StatusBadge status={entry.status} />
                    <PriorityStars priority={entry.priority} readonly />
                    {isOpen ? <ChevronDown size={13} className="text-gray-500" /> : <ChevronRight size={13} className="text-gray-600" />}
                    <Tooltip text="Xóa entry R&D này vĩnh viễn." position="left">
                      <button
                        onClick={e => { e.stopPropagation(); setConfirmDel(entry.id) }}
                        disabled={delLoading === entry.id}
                        className="p-1.5 -m-1.5 rounded-lg text-gray-700 hover:text-red-400 hover:bg-gray-800/60 transition-colors">
                        {delLoading === entry.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                      </button>
                    </Tooltip>
                  </div>
                </div>
                <AnimatePresence>
                  {isOpen && (
                    <div className="mt-1">
                      <EntryDetail
                        entry={entry}
                        onClose={() => setSelected(null)}
                        onRefresh={() => { load(); onStatsRefresh?.() }}
                      />
                    </div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      )}

      <AnimatePresence>
        {confirmDel != null && (
          <ConfirmModal
            title="Xóa entry R&D?"
            message="Entry nghiên cứu này sẽ bị xóa khỏi hệ thống (soft delete). Không thể hoàn tác."
            onConfirm={handleDelete}
            onCancel={() => setConfirmDel(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Add Quickly Tab ──────────────────────────────────────────────────────────
function AddQuickTab({ reference, onCreated }) {
  const [mode, setMode]       = useState('manual')  // 'manual' | 'chatbot'
  // Manual form
  const [form, setForm]       = useState({ name: '', domain: 'production', description: '', url: '', why_interesting: '', potential_use: '', priority: 5 })
  const [addLoading, setAddLoading] = useState(false)
  // Chatbot
  const [chatText, setChatText]   = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [chatDraft, setChatDraft]   = useState(null)  // parsed draft
  const [confirmLoading, setConfirmLoading] = useState(false)

  const domains = reference ? Object.keys(DOMAIN_CFG) : ['production', 'platform', 'storytelling', 'analytics']

  const submitManual = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) { toast.error('Cần nhập tên công nghệ.'); return }
    setAddLoading(true)
    try {
      await techResearchApi.create({
        name:            form.name.trim(),
        domain:          form.domain,
        description:     form.description || undefined,
        url:             form.url || undefined,
        why_interesting: form.why_interesting || undefined,
        potential_use:   form.potential_use || undefined,
        priority:        form.priority,
      })
      toast.success('Đã thêm entry R&D!')
      setForm({ name: '', domain: 'production', description: '', url: '', why_interesting: '', potential_use: '', priority: 5 })
      onCreated?.()
    } catch (err) { toast.error(err?.response?.data?.detail || 'Thêm thất bại.') }
    finally { setAddLoading(false) }
  }

  const runChatbotParse = async () => {
    if (!chatText.trim() || chatText.trim().length < 5) { toast.error('Nhập ít nhất 5 ký tự mô tả công nghệ.'); return }
    setChatLoading(true)
    setChatDraft(null)
    try {
      const r = await techResearchApi.chatbotParse({ text: chatText.trim() })
      setChatDraft(r.data)
      toast.success('AI đã phân tích xong. Xem xét và xác nhận.')
    } catch (err) { toast.error(err?.response?.data?.detail || 'Chatbot parse thất bại.') }
    finally { setChatLoading(false) }
  }

  const confirmChatbot = async () => {
    if (!chatDraft?.scan_id) { toast.error('Không có draft để xác nhận.'); return }
    setConfirmLoading(true)
    try {
      await techResearchApi.chatbotConfirm({ scan_id: chatDraft.scan_id })
      toast.success('Đã lưu entry từ chatbot!')
      setChatText('')
      setChatDraft(null)
      onCreated?.()
    } catch (err) { toast.error(err?.response?.data?.detail || 'Xác nhận thất bại.') }
    finally { setConfirmLoading(false) }
  }

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {/* Mode Toggle */}
      <div className="flex gap-1 p-1 bg-gray-900 rounded-xl border border-gray-800 w-fit">
        <Tooltip text="Điền form thủ công với đầy đủ thông tin về công nghệ mới phát hiện." maxWidth={240} position="bottom">
          <button onClick={() => setMode('manual')}
            className={cn('px-4 py-1.5 rounded-lg text-xs font-medium transition-all',
              mode === 'manual' ? 'bg-violet-600 text-white' : 'text-gray-500 hover:text-gray-300')}>
            ✏️ Form thủ công
          </button>
        </Tooltip>
        <Tooltip text="Mô tả bằng ngôn ngữ tự nhiên — AI tự phân tích và điền form. Ví dụ: 'Tao vừa thấy Kling AI 2.0 có thể tạo video 4K từ text cực mịn'." maxWidth={300} position="bottom">
          <button onClick={() => setMode('chatbot')}
            className={cn('px-4 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5',
              mode === 'chatbot' ? 'bg-violet-600 text-white' : 'text-gray-500 hover:text-gray-300')}>
            <Brain size={11} /> Chatbot Parse
          </button>
        </Tooltip>
      </div>

      {/* Manual Form */}
      {mode === 'manual' && (
        <form onSubmit={submitManual} className={CARD + ' p-3 sm:p-4 md:p-5 space-y-3'}>
          <h3 className="text-sm font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <FlaskConical size={14} className="text-violet-400" /> Thêm entry R&D thủ công
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <label className={LABEL}>Tên công nghệ / tool *</label>
              <Tooltip text="Tên công nghệ, tool, hoặc phát hiện mới. Ví dụ: 'Kling AI 2.0', 'YouTube Shorts monetization'." maxWidth={280} position="right" className="w-full">
                <input className={INPUT + ' text-xs'} placeholder="Ví dụ: Sora 1.5, ElevenLabs Flash v3..." value={form.name}
                  onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
              </Tooltip>
            </div>
            <div>
              <label className={LABEL}>Domain</label>
              <Tooltip text="Phân loại theo 4 lĩnh vực: Sản xuất AI, Platform (YouTube/TikTok...), Storytelling, Analytics." maxWidth={280} position="right" className="w-full">
                <select className={SELECT + ' text-xs'} value={form.domain}
                  onChange={e => setForm(p => ({ ...p, domain: e.target.value }))}>
                  {domains.map(d => <option key={d} value={d} style={{ background: '#030712' }}>{DOMAIN_CFG[d]?.label ?? d}</option>)}
                </select>
              </Tooltip>
            </div>
          </div>

          <div>
            <label className={LABEL}>URL nguồn</label>
            <Tooltip text="Link bài viết, release note, hoặc trang chính thức. Ví dụ: https://kling.ai/release-2.0" maxWidth={280} position="right" className="w-full">
              <input className={INPUT + ' text-xs'} placeholder="https://..." value={form.url}
                onChange={e => setForm(p => ({ ...p, url: e.target.value }))} />
            </Tooltip>
          </div>

          <div>
            <label className={LABEL}>Mô tả ngắn</label>
            <Tooltip text="Tóm tắt công nghệ này làm được gì, tính năng chính." maxWidth={260} position="right" className="w-full">
              <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder="Tóm tắt công nghệ, tính năng chính..."
                value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
            </Tooltip>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <label className={LABEL}>Tại sao thú vị?</label>
              <Tooltip text="Điều gì khiến công nghệ này đặc biệt hơn những thứ đang có? Breakthrough là gì?" maxWidth={280} position="right" className="w-full">
                <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder="Điểm khác biệt / breakthrough..."
                  value={form.why_interesting} onChange={e => setForm(p => ({ ...p, why_interesting: e.target.value }))} />
              </Tooltip>
            </div>
            <div>
              <label className={LABEL}>Áp dụng vào NOVIVO GENESIS như thế nào?</label>
              <Tooltip text="Cụ thể có thể dùng vào đâu trong pipeline: thay thế bước nào, tiết kiệm gì, nâng cao gì?" maxWidth={300} position="right" className="w-full">
                <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder="Module nào, bước nào, thay thế gì..."
                  value={form.potential_use} onChange={e => setForm(p => ({ ...p, potential_use: e.target.value }))} />
              </Tooltip>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2 sm:gap-3 md:gap-4">
            <label className={LABEL + ' mb-0'}>Độ ưu tiên</label>
            <PriorityStars priority={form.priority} onSet={(p) => setForm(f => ({ ...f, priority: p }))} />
            <span className="text-[10px] text-gray-600">{form.priority}/10 (1=cao nhất)</span>
          </div>

          <Tooltip text="Lưu entry vào R&D database với status 'discovered'. Có thể chạy AI đánh giá sau." maxWidth={280} position="top">
            <button type="submit" disabled={addLoading} className={BTN_PRIMARY + ' text-xs'}>
              {addLoading ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
              {addLoading ? 'Đang lưu...' : 'Thêm Entry R&D'}
            </button>
          </Tooltip>
        </form>
      )}

      {/* Chatbot Mode */}
      {mode === 'chatbot' && (
        <div className={CARD + ' p-3 sm:p-4 md:p-5 space-y-2 sm:space-y-3 md:space-y-4'}>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4 mb-1">
              <Brain size={14} className="text-violet-400" /> Mô tả bằng ngôn ngữ tự nhiên
            </h3>
            <p className="text-xs text-gray-600">AI sẽ tự phân tích, điền form, đánh giá sơ bộ và đề xuất bước tiếp theo.</p>
          </div>
          <Tooltip text="Mô tả tự nhiên về công nghệ vừa phát hiện. Ví dụ: 'Tao vừa thấy Kling AI 2.0 có thể tạo video 4K từ text với motion control tuyệt vời, dùng được không?'" maxWidth={340} position="top" className="w-full">
            <textarea className={INPUT + ' text-xs resize-none'} rows={4}
              placeholder={`Ví dụ:\n"Tao vừa thấy ElevenLabs ra tính năng Voice Design — tạo giọng custom từ text description. Cực kỳ chính xác cảm xúc. Áp vào nhân vật NOVIVO GENESIS được không?"`}
              value={chatText} onChange={e => setChatText(e.target.value)} />
          </Tooltip>
          <Tooltip text="Gửi đến AI để phân tích và tạo entry draft. AI sẽ tự đánh giá 4 câu hỏi và đề xuất độ ưu tiên." maxWidth={280} position="top">
            <button onClick={runChatbotParse} disabled={chatLoading || chatText.trim().length < 5}
              className={BTN_PRIMARY + ' text-xs'}>
              {chatLoading ? <Loader2 size={13} className="animate-spin" /> : <Brain size={13} />}
              {chatLoading ? 'AI đang phân tích...' : 'Phân Tích với AI'}
            </button>
          </Tooltip>

          {/* Chatbot Draft Preview */}
          <AnimatePresence>
            {chatDraft && (
              <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-3 sm:p-4 md:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-violet-400 flex items-center gap-1.5">
                    <CheckSquare size={12} /> Draft từ AI — xem xét trước khi lưu
                  </p>
                  <button onClick={() => setChatDraft(null)} className={ICON_BTN + ' text-xs'}><X size={12} /></button>
                </div>

                {chatDraft.parsed && (
                  <div className="space-y-1.5">
                    {[
                      { k: 'name',            label: 'Tên',          v: chatDraft.parsed.name },
                      { k: 'domain',          label: 'Domain',       v: DOMAIN_CFG[chatDraft.parsed.domain]?.label ?? chatDraft.parsed.domain },
                      { k: 'description',     label: 'Mô tả',        v: chatDraft.parsed.description },
                      { k: 'why_interesting', label: 'Tại sao thú vị', v: chatDraft.parsed.why_interesting },
                      { k: 'potential_use',   label: 'Cách áp dụng', v: chatDraft.parsed.potential_use },
                    ].filter(r => r.v).map(row => (
                      <div key={row.k} className="text-xs flex gap-2 sm:gap-3 md:gap-4">
                        <span className="text-gray-600 w-24 shrink-0">{row.label}</span>
                        <span className="text-gray-300 leading-relaxed min-w-0 flex-1 break-words">{row.v}</span>
                      </div>
                    ))}
                    {chatDraft.parsed.evaluation?.recommendation && (
                      <div className="text-xs flex gap-2 sm:gap-3 md:gap-4">
                        <span className="text-gray-600 w-24 shrink-0">Đề xuất AI</span>
                        <span className="text-amber-400 font-medium leading-relaxed min-w-0 flex-1 break-words">{chatDraft.parsed.evaluation.recommendation}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-2 sm:gap-3 md:gap-4">
                  <Tooltip text="Lưu entry này vào R&D database theo đúng draft của AI." maxWidth={240} position="top">
                    <button onClick={confirmChatbot} disabled={confirmLoading} className={BTN_PRIMARY + ' text-xs'}>
                      {confirmLoading ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                      Xác nhận & Lưu
                    </button>
                  </Tooltip>
                  <button onClick={() => setChatDraft(null)} className={BTN_GHOST + ' text-xs'}>Huỷ</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}

// ─── Scan URL Tab ─────────────────────────────────────────────────────────────
function ScanUrlTab({ reference, onCreated }) {
  const [url, setUrl]                 = useState('')
  const [domainHint, setDomainHint]   = useState('')
  const [scanLoading, setScanLoading] = useState(false)
  const [scanResult, setScanResult]   = useState(null)
  const [saving, setSaving]           = useState({})

  const domains = Object.keys(DOMAIN_CFG)

  const runScan = async () => {
    if (!url.trim().startsWith('http')) { toast.error('URL phải bắt đầu bằng http:// hoặc https://'); return }
    setScanLoading(true)
    setScanResult(null)
    try {
      const r = await techResearchApi.scanUrl({ url: url.trim(), domain_hint: domainHint || undefined })
      setScanResult(r.data)
      toast.success(`Scan xong! Tìm thấy ${r.data.entries?.length ?? 0} phát hiện.`)
    } catch (err) { toast.error(err?.response?.data?.detail || 'Scan URL thất bại. Kiểm tra URL.') }
    finally { setScanLoading(false) }
  }

  const confirmEntry = async (idx) => {
    if (!scanResult?.scan_id) return
    setSaving(p => ({ ...p, [idx]: true }))
    try {
      await techResearchApi.scanConfirm({ scan_id: scanResult.scan_id, entry_idx: idx })
      toast.success('Đã lưu entry!')
      onCreated?.()
      // Mark this entry as saved
      setScanResult(r => ({
        ...r,
        entries: r.entries.map((e, i) => i === idx ? { ...e, _saved: true } : e)
      }))
    } catch (err) { toast.error(err?.response?.data?.detail || 'Lưu thất bại.') }
    finally { setSaving(p => ({ ...p, [idx]: false })) }
  }

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      <div className={CARD + ' p-3 sm:p-4 md:p-5 space-y-3'}>
        <h3 className="text-sm font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
          <Globe size={14} className="text-cyan-400" /> Crawl URL → AI Trích xuất Phát hiện
        </h3>
        <p className="text-xs text-gray-600">
          Dán URL bài viết / blog / release note → AI sẽ đọc nội dung và tự trích xuất danh sách công nghệ mới.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
          <div className="col-span-2">
            <label className={LABEL}>URL cần scan</label>
            <Tooltip text="URL bài viết về công nghệ AI mới, blog engineering, release notes, Product Hunt, GitHub... AI sẽ đọc và phân tích." maxWidth={300} position="right" className="w-full">
              <input className={INPUT + ' text-xs'} placeholder="https://..."
                value={url} onChange={e => setUrl(e.target.value)} />
            </Tooltip>
          </div>
          <div>
            <label className={LABEL}>Domain hint (tuỳ chọn)</label>
            <Tooltip text="Gợi ý domain để AI phân loại chính xác hơn. Nếu bỏ trống, AI tự xác định." maxWidth={260} position="right" className="w-full">
              <select className={SELECT + ' text-xs'} value={domainHint} onChange={e => setDomainHint(e.target.value)}>
                <option value="" style={{ background: '#030712' }}>-- AI tự xác định --</option>
                {domains.map(d => <option key={d} value={d} style={{ background: '#030712' }}>{DOMAIN_CFG[d].label}</option>)}
              </select>
            </Tooltip>
          </div>
        </div>

        <Tooltip text="Gửi URL đến AI để crawl và phân tích. Có thể mất 15-30 giây tùy độ dài bài viết." maxWidth={280} position="top">
          <button onClick={runScan} disabled={scanLoading || !url.trim().startsWith('http')}
            className={BTN_PRIMARY + ' text-xs'}>
            {scanLoading ? <Loader2 size={13} className="animate-spin" /> : <Globe size={13} />}
            {scanLoading ? 'Đang scan...' : 'Scan & Phân Tích'}
          </button>
        </Tooltip>
      </div>

      {/* Scan Results */}
      <AnimatePresence>
        {scanResult && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-gray-400">
                Kết quả scan — {scanResult.entries?.length ?? 0} phát hiện từ{' '}
                <span className="text-cyan-400">{url.slice(0, 50)}{url.length > 50 ? '…' : ''}</span>
              </p>
              <button onClick={() => setScanResult(null)} className={ICON_BTN}><X size={13} /></button>
            </div>

            {scanResult.entries?.length === 0 ? (
              <div className="text-center py-8 text-gray-600 border border-dashed border-gray-800 rounded-xl">
                <p className="text-sm">Không tìm thấy công nghệ đáng chú ý trong URL này.</p>
              </div>
            ) : (
              scanResult.entries.map((entry, idx) => (
                <div key={idx} className={cn(CARD, ' p-4', entry._saved ? 'opacity-50' : '')}>
                  <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-1">
                        <span className="text-xs font-bold text-gray-200 break-words">{entry.name}</span>
                        <DomainBadge domain={entry.domain} />
                      </div>
                      {entry.description && <p className="text-xs text-gray-400 leading-relaxed break-words">{entry.description}</p>}
                      {entry.why_interesting && (
                        <p className="text-xs text-amber-400 mt-1.5 flex items-start gap-1 break-words">
                          <Sparkles size={9} className="mt-0.5 shrink-0" /> {entry.why_interesting}
                        </p>
                      )}
                      {entry.potential_use && (
                        <p className="text-xs text-green-400 mt-1 flex items-start gap-1 break-words">
                          <Target size={9} className="mt-0.5 shrink-0" /> {entry.potential_use}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0">
                      {entry._saved ? (
                        <span className="text-[11px] text-green-400 flex items-center gap-1">
                          <CheckCircle2 size={12} /> Đã lưu
                        </span>
                      ) : (
                        <Tooltip text="Lưu phát hiện này vào R&D database với status 'discovered'." maxWidth={220} position="left">
                          <button onClick={() => confirmEntry(idx)} disabled={saving[idx]}
                            className={BTN_PRIMARY + ' text-xs py-1.5'}>
                            {saving[idx] ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />}
                            Lưu
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Stats Tab ────────────────────────────────────────────────────────────────
function StatsTab({ stats, reference }) {
  if (!stats) return (
    <div className="text-center py-12 text-gray-600">
      <BarChart2 size={28} className="mx-auto mb-2 opacity-25" />
      <p>Chưa có dữ liệu thống kê.</p>
    </div>
  )

  const byStatus = stats.by_status ?? {}
  const byDomain = stats.by_domain ?? {}
  const maxStatusCount = Math.max(...Object.values(byStatus), 1)
  const maxDomainCount = Math.max(...Object.values(byDomain), 1)

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
        {[
          { label: 'Tổng entries', value: stats.total ?? 0, icon: FlaskConical, color: 'text-violet-400', tip: 'Tổng số entry R&D đang theo dõi trong hệ thống.' },
          { label: 'Đã tích hợp', value: stats.integrated_count ?? 0, icon: CheckCircle2, color: 'text-green-400', tip: 'Số công nghệ đã qua test và chính thức tích hợp vào pipeline sản xuất.' },
          { label: 'Đang test',    value: stats.testing_count ?? 0,    icon: TestTube,     color: 'text-violet-400', tip: 'Số công nghệ đang trong giai đoạn test sandbox.' },
          { label: 'Theo dõi',    value: stats.watching_count ?? 0,   icon: BookMarked,   color: 'text-cyan-400', tip: 'Số công nghệ đang theo dõi (chưa sẵn sàng test).' },
        ].map(({ label, value, icon: Icon, color, tip }) => (
          <Tooltip key={label} text={tip} position="bottom" maxWidth={240} className="w-full h-full">
            <div className={CARD + ' p-3 sm:p-4 md:p-5 cursor-default w-full h-full'}>
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[11px] text-gray-600">{label}</p>
                  <p className={cn('text-xl sm:text-2xl font-black', color)}>{value}</p>
                </div>
                <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center', color.replace('text-', 'bg-').replace('-400', '-500/15'))}>
                  <Icon size={16} className={color} />
                </div>
              </div>
            </div>
          </Tooltip>
        ))}
      </div>

      {/* Status Pipeline Funnel */}
      <div className={CARD + ' p-3 sm:p-4 md:p-5'}>
        <p className="text-xs font-bold text-gray-500 mb-3 sm:mb-4 md:mb-5 flex items-center gap-2 sm:gap-3 md:gap-4">
          <Activity size={12} className="text-violet-400" /> Pipeline Trạng Thái
          <Tooltip text="Biểu đồ phễu: từ Discovered → Integrated. Công nghệ tốt sẽ đi qua toàn bộ pipeline." maxWidth={300} position="right">
            <Info size={11} className="text-gray-600 cursor-help" />
          </Tooltip>
        </p>
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          {STATUS_PIPELINE.map(key => {
            const cfg = STATUS_CFG[key]
            const count = byStatus[key] ?? 0
            const pct = maxStatusCount > 0 ? (count / maxStatusCount * 100) : 0
            const Icon = cfg.icon
            return (
              <Tooltip key={key} text={`${cfg.label}: ${count} entry`} position="right" maxWidth={200} className="w-full">
                <div className="flex items-center gap-3 w-full">
                  <div className="flex items-center gap-1.5 w-28 sm:w-32 shrink-0">
                    <Icon size={11} className={cfg.color} />
                    <span className={cn('text-[11px] font-medium', cfg.color)}>{cfg.label}</span>
                  </div>
                  <div className="flex-1 h-2 rounded-full bg-gray-800 overflow-hidden">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.6 }}
                      className={cn('h-full rounded-full', cfg.bg.replace('/12', '/80').replace('bg-', 'bg-'))}
                      style={{ backgroundColor: undefined }}
                    >
                      <div className={cn('h-full rounded-full', key === 'integrated' ? 'bg-green-500' : key === 'rejected' ? 'bg-gray-600' : key === 'sandbox_testing' ? 'bg-violet-500' : key === 'watching' ? 'bg-cyan-500' : key === 'evaluating' ? 'bg-amber-500' : 'bg-blue-500')} />
                    </motion.div>
                  </div>
                  <span className={cn('text-xs font-black w-6 text-right shrink-0', cfg.color)}>{count}</span>
                </div>
              </Tooltip>
            )
          })}
        </div>
      </div>

      {/* Domain Breakdown */}
      <div className={CARD + ' p-3 sm:p-4 md:p-5'}>
        <p className="text-xs font-bold text-gray-500 mb-3 sm:mb-4 md:mb-5 flex items-center gap-2 sm:gap-3 md:gap-4">
          <Layers size={12} className="text-cyan-400" /> Phân bổ theo Domain
        </p>
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          {Object.entries(DOMAIN_CFG).map(([key, cfg]) => {
            const count = byDomain[key] ?? 0
            const pct = maxDomainCount > 0 ? (count / maxDomainCount * 100) : 0
            const Icon = cfg.icon
            return (
              <Tooltip key={key} text={`${cfg.label}: ${count} entry. ${reference?.domain_catalog?.[key]?.description ?? ''}`} position="right" maxWidth={280} className="w-full">
                <div className="flex items-center gap-3 w-full">
                  <div className="flex items-center gap-1.5 w-28 shrink-0">
                    <Icon size={11} className={cfg.color} />
                    <span className={cn('text-[11px] font-medium', cfg.color)}>{cfg.label}</span>
                  </div>
                  <div className="flex-1 h-2 rounded-full bg-gray-800 overflow-hidden">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.6 }}
                      className={cn('h-full rounded-full', key === 'production' ? 'bg-violet-500' : key === 'platform' ? 'bg-cyan-500' : key === 'storytelling' ? 'bg-pink-500' : 'bg-amber-500')} />
                  </div>
                  <span className={cn('text-xs font-black w-6 text-right shrink-0', cfg.color)}>{count}</span>
                </div>
              </Tooltip>
            )
          })}
        </div>
      </div>

      {/* Domain Guide */}
      {reference?.domain_catalog && (
        <div className={CARD + ' p-3 sm:p-4 md:p-5'}>
          <p className="text-xs font-bold text-gray-500 mb-3 sm:mb-4 md:mb-5 flex items-center gap-2 sm:gap-3 md:gap-4">
            <BookOpen size={12} className="text-amber-400" /> Hướng dẫn các lĩnh vực nghiên cứu
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
            {Object.entries(reference.domain_catalog).map(([key, domain]) => {
              const cfg = DOMAIN_CFG[key]
              const Icon = cfg?.icon ?? FlaskConical
              return (
                <div key={key} className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
                  <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-2">
                    <Icon size={12} className={cfg?.color ?? 'text-gray-400'} />
                    <span className={cn('text-xs font-bold', cfg?.color ?? 'text-gray-300')}>{domain.label}</span>
                  </div>
                  <p className="text-[10px] text-gray-600 mb-2 break-words">{domain.description}</p>
                  {asArray(domain.sub_areas).length > 0 && (
                    <ul className="space-y-0.5">
                      {domain.sub_areas.map((a, i) => (
                        <li key={i} className="text-[10px] text-gray-500 flex items-start gap-1.5 break-words">
                          <span className="text-gray-700 mt-0.5 shrink-0">•</span>{a}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── History Tab ──────────────────────────────────────────────────────────────
function HistoryTab() {
  const [scans, setScans]   = useState([])
  const [total, setTotal]   = useState(0)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await techResearchApi.listScans({ limit: 30 })
      setScans(r.data?.items ?? [])
      setTotal(r.data?.total ?? 0)
    } catch { toast.error('Không thể tải lịch sử scan') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-bold text-gray-300 flex items-center gap-2 sm:gap-3 md:gap-4">
            <History size={14} className="text-violet-400" /> Lịch Sử Scan
          </p>
          <p className="text-xs text-gray-600 mt-0.5">{total} bản ghi</p>
        </div>
        <Tooltip text="Làm mới lịch sử scan." position="left">
          <button onClick={load} disabled={loading} className={ICON_BTN}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 size={20} className="animate-spin text-gray-600" /></div>
      ) : scans.length === 0 ? (
        <div className="text-center py-12 text-gray-600 border border-dashed border-gray-800 rounded-2xl">
          <History size={28} className="mx-auto mb-2 opacity-25" />
          <p className="text-sm">Chưa có lịch sử scan nào.</p>
          <p className="text-xs mt-1">Dùng "Thêm Nhanh" (Chatbot) hoặc "Scan URL" để tạo bản ghi đầu tiên.</p>
        </div>
      ) : (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          {scans.map(scan => {
            const isChatbot = scan.scan_type === 'chatbot'
            const isCrawl   = scan.scan_type === 'crawl'
            const isAuto    = isCrawl && scan.initiated_by == null
            const icon      = isChatbot ? '🤖' : isAuto ? '⚙️' : isCrawl ? '🔗' : '📄'
            const rawInput  = scan.raw_input ?? ''
            const label     = isChatbot
              ? `Chatbot: "${rawInput.slice(0, 50)}${rawInput.length > 50 ? '…' : ''}"`
              : isCrawl
                ? `${isAuto ? 'Auto Scan' : 'URL Scan'}: ${rawInput}`
                : `Scan #${scan.id}`
            // Chatbot scans store a single parsed draft directly in ai_analysis;
            // crawl scans store a list under ai_analysis.entries.
            const foundEntries = isChatbot
              ? (scan.ai_analysis ? [scan.ai_analysis] : [])
              : asArray(scan.ai_analysis?.entries)
            return (
              <div key={scan.id} className={CARD + ' px-4 py-3'}>
                <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 sm:gap-3 md:gap-4 min-w-0">
                      <Tooltip text={`Loại scan: ${scan.scan_type ?? 'unknown'}`} position="top">
                        <span className="text-base shrink-0">{icon}</span>
                      </Tooltip>
                      <span className="text-xs font-medium text-gray-200 truncate min-w-0 flex-1">
                        {label}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-[10px] text-gray-600">
                        {scan.created_at ? new Date(scan.created_at).toLocaleString('vi-VN') : ''}
                      </span>
                      <Tooltip text="Số phát hiện được trích xuất trong scan này." maxWidth={200} position="top">
                        <span className="text-[10px] text-violet-400">
                          {foundEntries.length} phát hiện
                        </span>
                      </Tooltip>
                    </div>
                    {foundEntries.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {foundEntries.slice(0, 3).map((e, i) => (
                          <span key={i} className="text-[10px] px-1.5 py-0.5 bg-gray-800 rounded text-gray-500 break-words">
                            {typeof e === 'string' ? e : (e.name ?? `Entry ${i+1}`)}
                          </span>
                        ))}
                        {foundEntries.length > 3 && (
                          <span className="text-[10px] text-gray-600">+{foundEntries.length - 3} nữa</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function TechResearchPage() {
  const [tab, setTab]           = useState('entries')
  const [stats, setStats]       = useState(null)
  const [reference, setReference] = useState(null)
  const [statsKey, setStatsKey] = useState(0)

  const loadMeta = useCallback(async () => {
    try {
      const [st, ref] = await Promise.allSettled([
        techResearchApi.stats(),
        techResearchApi.reference(),
      ])
      if (st.status === 'fulfilled')  setStats(st.value.data)
      if (ref.status === 'fulfilled') setReference(ref.value.data)
    } catch {}
  }, [statsKey])

  useEffect(() => { loadMeta() }, [loadMeta])

  const TABS = [
    { id: 'entries',  label: 'Danh Sách',   icon: FlaskConical,
      tip: 'Danh sách tất cả entry R&D. Xem chi tiết, chuyển trạng thái, ghi test results, chạy AI đánh giá.' },
    { id: 'add',      label: 'Thêm Nhanh',  icon: PlusCircle,
      tip: 'Thêm entry thủ công hoặc mô tả bằng ngôn ngữ tự nhiên — AI tự phân tích và điền form.' },
    { id: 'scan',     label: 'Scan URL',    icon: Globe,
      tip: 'Dán URL bài viết / blog / release note → AI crawl và trích xuất tất cả công nghệ đáng chú ý.' },
    { id: 'stats',    label: 'Thống Kê',    icon: BarChart2,
      tip: 'Biểu đồ pipeline status, phân bổ domain, hướng dẫn 4 lĩnh vực nghiên cứu.' },
    { id: 'history',  label: 'Lịch Sử',     icon: History,
      tip: 'Log toàn bộ các lần scan: chatbot, URL scan, auto scan — với nội dung và kết quả.' },
  ]

  const onDataChanged = () => setStatsKey(k => k + 1)

  return (
    <div className="flex flex-col h-full overflow-hidden bg-gray-950">
      {/* Header */}
      <div className="flex-shrink-0 px-4 sm:px-6 pt-4 sm:pt-5 pb-4 border-b border-gray-800/80">
        <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3 md:gap-4">
          <div>
            <h1 className="text-lg font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2 sm:gap-3 md:gap-4">
              <FlaskConical size={20} className="text-violet-400" /> Nghiên Cứu Công Nghệ R&D
            </h1>
            <p className="text-xs text-gray-600 mt-0.5">
              Quét thế giới bên ngoài · Đánh giá · Test sandbox · Tích hợp vào pipeline
            </p>
          </div>

          {/* Quick stats strip */}
          {stats && (
            <div className="flex items-center flex-wrap gap-2 sm:gap-3 md:gap-4">
              {[
                { key: 'total',      label: 'Tổng',     value: stats.total ?? 0, color: 'text-gray-300', tip: 'Tổng entry đang theo dõi.' },
                { key: 'integrated', label: 'Integrated', value: stats.integrated_count ?? 0, color: 'text-green-400', tip: 'Đã tích hợp.' },
                { key: 'testing',    label: 'Testing',  value: stats.testing_count ?? 0, color: 'text-violet-400', tip: 'Đang test sandbox.' },
              ].map(({ key, label, value, color, tip }) => (
                <Tooltip key={key} text={tip} position="bottom" maxWidth={160}>
                  <div className="text-center cursor-default">
                    <div className={cn('text-base font-black', color)}>{value}</div>
                    <div className="text-[9px] text-gray-600">{label}</div>
                  </div>
                </Tooltip>
              ))}
              <Tooltip text="Làm mới tất cả dữ liệu." position="left">
                <button onClick={onDataChanged} className={ICON_BTN}>
                  <RefreshCw size={13} />
                </button>
              </Tooltip>
            </div>
          )}
        </div>

        {/* Tab bar */}
        <div className="flex gap-1 mt-4 overflow-x-auto pb-1">
          {TABS.map(t => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <Tooltip key={t.id} text={t.tip} position="bottom" maxWidth={260}>
                <button onClick={() => setTab(t.id)}
                  className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0',
                    active
                      ? 'bg-gradient-to-r from-violet-600 to-cyan-600 text-white shadow'
                      : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/60')}>
                  <Icon size={12} /> {t.label}
                </button>
              </Tooltip>
            )
          })}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-5">
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
            {tab === 'entries'  && <EntriesTab stats={stats} onStatsRefresh={onDataChanged} />}
            {tab === 'add'      && <AddQuickTab reference={reference} onCreated={onDataChanged} />}
            {tab === 'scan'     && <ScanUrlTab reference={reference} onCreated={onDataChanged} />}
            {tab === 'stats'    && <StatsTab stats={stats} reference={reference} />}
            {tab === 'history'  && <HistoryTab />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}



