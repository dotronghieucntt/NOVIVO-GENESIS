/**
 * Công Nghệ Lõi — Viral Formula Library (Module 5)
 *
 * Layout:
 *   LEFT  — Formula Library: list, filters, search, saturation status, per-formula detail panels
 *   RIGHT — 3-tab panel:
 *             Tab 1: AI Chatbot intake (describe → AI parse → review → save)
 *             Tab 2: Query Simulator (test what formulas the agent would pick)
 *             Tab 3: Manual Create (admin form, all fields)
 *
 * Formula lifecycle:  fresh → warning → saturated (auto-detected from performance data)
 *
 * Backend endpoints used (all real, no demo stubs):
 *   GET  /formula/            list formulas
 *   POST /formula/            create manually (admin)
 *   GET  /formula/{id}        get single
 *   PATCH /formula/{id}       update
 *   DELETE /formula/{id}      soft-delete
 *   POST /formula/{id}/result record performance result
 *   POST /formula/chatbot/parse   AI parse free-text
 *   POST /formula/chatbot/confirm save AI draft
 *   POST /formula/reindex     rebuild ChromaDB
 *   GET  /formula/stats       stats
 *   POST /formula/query       agent query simulation
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Dna, Trash2, RefreshCw, Send, CheckCircle,
  AlertTriangle, XCircle, Edit2, X, Check,
  ChevronDown, ChevronRight, Zap, Search, Link, RotateCcw,
  TrendingUp, Plus, FlaskConical, Bot, Copy,
  ToggleLeft, ToggleRight, Hash, Clock,
  Activity, Target, Filter, Layers, PlusCircle, CheckSquare,
} from 'lucide-react'
import { formulaApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import ReactMarkdown from 'react-markdown'
import { asArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { BTN_PRIMARY, BTN_GHOST, BTN_AMBER, ICON_BTN, cn } from '@/lib/uiTokens'

// ─── Style tokens — INPUT/SELECT giữ local (amber focus) ──────────────────────
const INPUT   = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-amber-500/50 transition-colors'
const SELECT  = INPUT + ' cursor-pointer'
// Local touch-target augmentation for ICON_BTN (base token has no min-h) — keeps
// icon-only buttons tappable (~40px) on mobile without touching the shared token.
const ICON_BTN_TOUCH = cn(ICON_BTN, 'min-h-[40px] min-w-[40px] inline-flex items-center justify-center')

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
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-amber-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-amber-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-amber-600 hover:bg-amber-500 text-white'}`}>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Constants ────────────────────────────────────────────────────────────────
const TYPE_LABELS = {
  hook:        'Hook 3s',
  retention:   'Giữ chân',
  twist:       'Twist / Reveal',
  pacing:      'Nhịp độ',
  structure:   'Cấu trúc',
  cliffhanger: 'Cliffhanger',
  emotion:     'Cảm xúc',
}
const TYPE_TOOLTIPS = {
  hook:        'Công thức cho 3 giây đầu tiên — quyết định người xem có tiếp tục hay không',
  retention:   'Kỹ thuật giữ chân người xem xuyên suốt video',
  twist:       'Bẻ ngoặt kịch bản — tạo cú sốc hoặc tiết lộ bất ngờ',
  pacing:      'Nhịp độ dựng phim — fast cut, slow build, breathe points',
  structure:   'Cấu trúc tổng thể của video (Hook → Thân → Đỉnh → Đuôi)',
  cliffhanger: 'Kết thúc lửng để kéo tập sau / video sau',
  emotion:     'Khai thác cảm xúc cụ thể (tức giận, thương hại, kinh ngạc…)',
}
const TYPE_COLORS = {
  hook:        'text-red-400 bg-red-500/10 border-red-500/20',
  retention:   'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  twist:       'text-purple-400 bg-purple-500/10 border-purple-500/20',
  pacing:      'text-orange-400 bg-orange-500/10 border-orange-500/20',
  structure:   'text-green-400 bg-green-500/10 border-green-500/20',
  cliffhanger: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  emotion:     'text-pink-400 bg-pink-500/10 border-pink-500/20',
}
const SAT_CONFIG = {
  fresh:     { icon: CheckCircle,   color: 'text-green-400',  label: 'Mới & hiệu quả',         bg: 'bg-green-500/5 border-green-500/20',   bar: 'bg-green-500' },
  warning:   { icon: AlertTriangle, color: 'text-yellow-400', label: 'Đang giảm hiệu quả',      bg: 'bg-yellow-500/5 border-yellow-500/20',  bar: 'bg-yellow-500' },
  saturated: { icon: XCircle,       color: 'text-red-400',    label: 'Đã bão hòa — nên tránh', bg: 'bg-red-500/5 border-red-500/20',        bar: 'bg-red-500' },
}
const ARC_STAGE_LABELS = {
  origin:  'Khởi nguồn',
  growth:  'Tăng trưởng',
  peak:    'Đỉnh điểm',
  decline: 'Suy giảm',
  revival: 'Hồi sinh',
  legacy:  'Di sản',
}

// ─── Skeleton Card ───────────────────────────────────────────────────────────
function SkeletonCard() {
  return (
    <div className="rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5 animate-pulse space-y-2 sm:space-y-3 md:space-y-4">
      <div className="flex gap-2 sm:gap-3 md:gap-4">
        <div className="h-5 w-20 bg-gray-800 rounded-full" />
        <div className="h-5 w-24 bg-gray-800 rounded-full" />
      </div>
      <div className="h-4 w-2/3 bg-gray-800 rounded-lg" />
      <div className="h-3 w-full bg-gray-800 rounded-lg" />
      <div className="h-3 w-4/5 bg-gray-800 rounded-lg" />
    </div>
  )
}

// ─── Saturation Bar ──────────────────────────────────────────────────────────
function SaturationBar({ formula }) {
  const sat = SAT_CONFIG[formula.saturation] || SAT_CONFIG.fresh
  const pct = Math.min(100, ((formula.use_count || 0) / 10) * 100)
  return (
    <Tooltip text={`Đã dùng ${formula.use_count || 0} lần. Trạng thái: ${sat.label}. Bão hòa thường xảy ra sau ~10 lần dùng nếu hiệu quả giảm.`} position="bottom" maxWidth={260}>
      <div className="flex items-center gap-1.5 w-full">
        <div className="flex-1 h-1 bg-gray-800 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all duration-700 ${sat.bar}`} style={{ width: `${pct}%` }} />
        </div>
        <span className={`text-xs tabular-nums ${sat.color}`}>{formula.use_count || 0}×</span>
      </div>
    </Tooltip>
  )
}

// ─── FormulaCard ─────────────────────────────────────────────────────────────
function FormulaCard({ formula, onDelete, onEdit, onRecordResult, isAdmin }) {
  const [expanded, setExpanded] = useState(false)
  const sat      = SAT_CONFIG[formula.saturation] || SAT_CONFIG.fresh
  const SatIcon  = sat.icon
  const typeColor = TYPE_COLORS[formula.formula_type] || 'text-gray-400 bg-gray-500/10 border-gray-500/20'
  const usedEntries = (formula.episodes_used || []).filter(e => e.views).slice(-5).reverse()

  return (
    <motion.div layout className={`rounded-xl border p-4 sm:p-5 md:p-6 transition-colors ${sat.bg}`}>
      {/* Header row */}
      <div className="flex items-start gap-3 sm:gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap mb-2">
            <Tooltip text={TYPE_TOOLTIPS[formula.formula_type] || ''} position="right" maxWidth={220}>
              <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${typeColor}`}>
                {TYPE_LABELS[formula.formula_type] || formula.formula_type}
              </span>
            </Tooltip>
            <Tooltip text={`Trạng thái bão hòa: ${sat.label}. Hệ thống tự phát hiện dựa trên xu hướng views thực tế.`} position="right" maxWidth={260}>
              <span className={`text-xs flex items-center gap-1 ${sat.color}`}>
                <SatIcon size={10} /> {sat.label}
              </span>
            </Tooltip>
            {formula.universe_id == null && (
              <Tooltip text="Công thức toàn cục — áp dụng cho tất cả vũ trụ nội dung" position="right">
                <span className="text-xs text-amber-400/70">🌐 Toàn cục</span>
              </Tooltip>
            )}
          </div>
          <h3 className="font-bold text-gray-100 text-sm sm:text-base leading-snug break-words">{formula.name}</h3>
          <p className="text-xs text-gray-500 mt-1 line-clamp-2">{formula.psychology_mechanism}</p>
          <div className="mt-3">
            <SaturationBar formula={formula} />
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex gap-1.5 flex-shrink-0">
          <Tooltip text={expanded ? 'Thu gọn chi tiết' : 'Xem toàn bộ cấu trúc, hiệu quả thực tế và lịch sử sử dụng'} position="left" maxWidth={220}>
            <button onClick={() => setExpanded(p => !p)} className={ICON_BTN_TOUCH}>
              {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          </Tooltip>
          {isAdmin && (
            <>
              <Tooltip text="Nhập kết quả thực tế sau khi tập phim lên sóng. Hệ thống tự tính trung bình và cập nhật trạng thái bão hòa." position="left" maxWidth={260}>
                <button onClick={() => onRecordResult(formula)} className={ICON_BTN_TOUCH}>
                  <TrendingUp size={12} className="text-yellow-400" />
                </button>
              </Tooltip>
              <Tooltip text="Chỉnh sửa toàn bộ thông tin: cấu trúc, loại, giai đoạn arc, hiệu suất tham khảo, trạng thái kích hoạt" position="left" maxWidth={280}>
                <button onClick={() => onEdit(formula)} className={ICON_BTN_TOUCH}><Edit2 size={12} /></button>
              </Tooltip>
              <Tooltip text="Xóa công thức (soft delete — không thể khôi phục)" position="left">
                <button onClick={() => onDelete(formula.id)} className={ICON_BTN_TOUCH + ' hover:text-red-400'}><Trash2 size={12} /></button>
              </Tooltip>
            </>
          )}
        </div>
      </div>

      {/* Expanded detail */}
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden">
            <div className="mt-4 pt-4 border-t border-gray-700/50 flex flex-col gap-3 sm:gap-4 text-xs">

              {/* Video structure */}
              {(formula.hook_structure || formula.body_structure || formula.climax_structure || formula.tail_structure) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                  {[
                    { label: 'Hook 3s',    val: formula.hook_structure,   tooltip: 'Kỹ thuật mở đầu 3 giây đầu tiên' },
                    { label: 'Thân bài',   val: formula.body_structure,   tooltip: 'Cách xây dựng phần thân video' },
                    { label: 'Đỉnh điểm',  val: formula.climax_structure, tooltip: 'Cú twist hoặc reveal đỉnh điểm' },
                    { label: 'Đuôi / CTA', val: formula.tail_structure,   tooltip: 'Kết thúc, cliffhanger, call-to-action' },
                  ].filter(i => i.val).map(i => (
                    <Tooltip key={i.label} text={i.tooltip} position="top" maxWidth={160}>
                      <div className="bg-gray-800/40 rounded-lg p-2 w-full">
                        <span className="text-gray-500 text-xs font-semibold block mb-0.5">{i.label}</span>
                        <span className="text-gray-200 break-words">{i.val}</span>
                      </div>
                    </Tooltip>
                  ))}
                </div>
              )}

              {/* Arc stages */}
              {asArray(formula.arc_stages).length > 0 && (
                <div className="flex flex-wrap gap-1 items-center">
                  <span className="text-gray-500 font-semibold mr-1">Giai đoạn arc:</span>
                  {asArray(formula.arc_stages).map(s => (
                    <Tooltip key={s} text={`Áp dụng trong giai đoạn "${ARC_STAGE_LABELS[s] || s}" của vòng đời vũ trụ nội dung`} position="top">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                        {ARC_STAGE_LABELS[s] || s}
                      </span>
                    </Tooltip>
                  ))}
                </div>
              )}

              {/* Best for / Not for */}
              {(asArray(formula.best_for).length > 0 || asArray(formula.not_for).length > 0) && (
                <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 md:gap-4 lg:gap-5">
                  {asArray(formula.best_for).length > 0 && (
                    <div className="flex-1">
                      <Tooltip text="Loại nội dung công thức này phù hợp nhất — AI ưu tiên khi match" position="top" maxWidth={200}>
                        <span className="text-gray-500 font-semibold block mb-1">✅ Tốt cho</span>
                      </Tooltip>
                      <div className="flex flex-wrap gap-1">
                        {asArray(formula.best_for).map(t => (
                          <span key={t} className="text-xs px-1.5 py-0.5 rounded-lg bg-green-500/10 text-green-400 break-words">{t}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {asArray(formula.not_for).length > 0 && (
                    <div className="flex-1">
                      <Tooltip text="Loại nội dung KHÔNG nên áp dụng — AI tự động bỏ qua khi match những ngách này" position="top" maxWidth={220}>
                        <span className="text-gray-500 font-semibold block mb-1">⛔ Tránh</span>
                      </Tooltip>
                      <div className="flex flex-wrap gap-1">
                        {asArray(formula.not_for).map(t => (
                          <span key={t} className="text-xs px-1.5 py-0.5 rounded-lg bg-red-500/10 text-red-400 break-words">{t}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Performance numbers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                {formula.reference_views ? (
                  <Tooltip text="Số liệu từ video tham khảo (nguồn phân tích đối thủ)" position="top">
                    <div className="bg-gray-800/40 rounded-lg p-2 w-full">
                      <span className="text-gray-500 text-xs block">Tham khảo</span>
                      <span className="text-gray-100 font-semibold">{(formula.reference_views/1e6).toFixed(1)}M views</span>
                      {formula.reference_watch_rate && (
                        <span className="text-gray-500 text-xs block">Xem hết {(formula.reference_watch_rate*100).toFixed(0)}%</span>
                      )}
                    </div>
                  </Tooltip>
                ) : null}
                {formula.actual_avg_views ? (
                  <Tooltip text={`Trung bình hiệu quả thực tế từ ${formula.use_count} lần sử dụng của team`} position="top">
                    <div className={`rounded-lg p-2 w-full ${sat.bg}`}>
                      <span className="text-gray-500 text-xs block">Thực tế TB ({formula.use_count} lần)</span>
                      <span className={`font-semibold ${sat.color}`}>{(formula.actual_avg_views/1e6).toFixed(2)}M views</span>
                      {formula.actual_watch_rate && (
                        <span className="text-gray-500 text-xs block">Xem hết {(formula.actual_watch_rate*100).toFixed(0)}%</span>
                      )}
                    </div>
                  </Tooltip>
                ) : null}
              </div>

              {/* Per-use history */}
              {usedEntries.length > 0 && (
                <div>
                  <span className="text-gray-500 font-semibold flex items-center gap-1 mb-1.5">
                    <Clock size={10} /> Lịch sử ({usedEntries.length} kết quả gần nhất)
                  </span>
                  <div className="space-y-1">
                    {usedEntries.map((e, i) => (
                      <div key={i} className="flex items-center gap-2 sm:gap-3 md:gap-4 text-xs text-gray-400">
                        <span className="text-gray-600 w-12 flex-shrink-0">Ep #{e.episode_id || '?'}</span>
                        <span className="text-gray-100">{e.views ? `${(e.views/1e6).toFixed(2)}M` : '—'}</span>
                        {e.watch_rate && <span className="text-gray-500">· {(e.watch_rate*100).toFixed(0)}% xem hết</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Saturation warning */}
              {formula.saturation_detail && (
                <div className="flex items-start gap-2 sm:gap-3 md:gap-4 text-yellow-400 bg-yellow-500/5 rounded-lg p-2">
                  <AlertTriangle size={11} className="flex-shrink-0 mt-0.5" />
                  <span className="text-xs leading-relaxed break-words min-w-0">{formula.saturation_detail}</span>
                </div>
              )}

              {/* Reference link */}
              {formula.reference_url && (
                <a href={formula.reference_url} target="_blank" rel="noreferrer"
                  className="flex items-center gap-1.5 text-amber-400 hover:text-amber-300 transition-colors w-fit">
                  <Link size={10} /> Xem video tham khảo
                </a>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─── FormulaBot (AI Chatbot Intake) ──────────────────────────────────────────
function FormulaBot({ onSaved, universes }) {
  const [msgs, setMsgs] = useState([{
    role: 'ai',
    content: '**Nhập liệu Công Thức Viral bằng AI**\n\nMô tả công thức bạn vừa quan sát — từ video đối thủ, nghiên cứu tâm lý, hay thực nghiệm của chính bạn.\n\n**Ví dụ:**\n"Tao vừa xem video 50M view trên ngách dọn nhà. Nó giấu kết quả đến tận giây 45. Hook đầu chỉ hé 10%. Retention 72%."\n\nAI sẽ tự phân tích → tạo draft cấu trúc → bạn review và lưu.',
  }])
  const [input,            setInput]            = useState('')
  const [loading,          setLoading]          = useState(false)
  const [draft,            setDraft]            = useState(null)
  const [selectedUniverse, setSelectedUniverse] = useState('')
  const bottomRef = useRef(null)

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs])

  const send = async () => {
    if (!input.trim() || loading) return
    const text = input.trim()
    setInput('')
    setMsgs(p => [...p, { role: 'user', content: text }])
    setLoading(true)
    try {
      const r = await formulaApi.parse(text)
      setDraft(r.data.draft)
      setMsgs(p => [...p, {
        role: 'ai',
        content: `✅ Phân tích xong!\n\n**${r.data.draft.name}** [${TYPE_LABELS[r.data.draft.formula_type] || r.data.draft.formula_type}]\n\n*Cơ chế:* ${r.data.draft.psychology_mechanism}\n\nXem draft bên dưới, chỉnh sửa nếu cần rồi nhấn **Lưu**.`,
      }])
    } catch (e) {
      setMsgs(p => [...p, {
        role: 'ai',
        content: `❌ Lỗi phân tích: ${e?.response?.data?.detail || e.message}\n\nThử mô tả rõ hơn — thêm thông tin về ngách, hook, kỹ thuật giữ chân, kết quả views.`,
      }])
    } finally { setLoading(false) }
  }

  const confirmDraft = async () => {
    try {
      await formulaApi.confirm(draft, selectedUniverse ? parseInt(selectedUniverse) : null)
      toast.success('Đã lưu công thức vào kho!')
      setDraft(null)
      setMsgs(p => [...p, {
        role: 'ai',
        content: '✅ Công thức đã được lưu vào **Công Nghệ Lõi**.\n\nAI sẽ tự động sử dụng nó khi lên lịch các tập phù hợp về ngách và giai đoạn arc.',
      }])
      onSaved()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi lưu công thức')
    }
  }

  const DRAFT_FIELDS = [
    { k: 'name',                 label: 'Tên công thức',       type: 'input' },
    { k: 'psychology_mechanism', label: 'Cơ chế tâm lý',       type: 'textarea' },
    { k: 'hook_structure',       label: 'Cấu trúc Hook',        type: 'input' },
    { k: 'body_structure',       label: 'Cấu trúc Thân bài',   type: 'input' },
    { k: 'climax_structure',     label: 'Đỉnh điểm / Reveal',  type: 'input' },
    { k: 'tail_structure',       label: 'Đuôi / CTA',           type: 'input' },
    { k: 'reference_url',        label: 'URL tham khảo',        type: 'input' },
  ]

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto flex flex-col gap-3 p-3 sm:p-4 md:p-5 min-h-0">
        {msgs.map((m, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            className={`flex gap-2 sm:gap-3 md:gap-4 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold mt-0.5
              ${m.role === 'user' ? 'bg-amber-500/30 text-amber-300' : 'bg-violet-500/20 text-violet-300'}`}>
              {m.role === 'user' ? 'M' : <Bot size={11} />}
            </div>
            <div className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-relaxed break-words
              ${m.role === 'user' ? 'bg-amber-500/15 rounded-tr-sm' : 'bg-gray-800/60 rounded-tl-sm'}`}>
              <ReactMarkdown components={{
                p:      ({ children }) => <span className="block mb-1 last:mb-0">{children}</span>,
                strong: ({ children }) => <strong className="text-amber-400">{children}</strong>,
                em:     ({ children }) => <em className="text-gray-400">{children}</em>,
              }}>{m.content}</ReactMarkdown>
            </div>
          </motion.div>
        ))}
        {loading && (
          <div className="flex gap-2 sm:gap-3 md:gap-4">
            <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center">
              <Bot size={11} className="text-violet-300" />
            </div>
            <div className="bg-gray-800/60 rounded-2xl rounded-tl-sm px-3 py-2 text-xs text-gray-500 animate-pulse">
              Đang phân tích công thức…
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Draft review */}
      <AnimatePresence>
        {draft && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="border-t border-yellow-500/20 bg-yellow-500/5 overflow-hidden flex-shrink-0">
            <div className="p-3">
              <p className="text-xs font-bold text-yellow-300 mb-2 flex items-center gap-1">
                <Zap size={12} /> Draft AI — Chỉnh sửa trước khi lưu
              </p>
              <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 mb-3 max-h-56 overflow-y-auto pr-1">
                <div>
                  <label className="text-xs text-gray-500 block mb-0.5">Loại công thức</label>
                  <select className={SELECT + ' text-xs py-1.5'} value={draft.formula_type || 'structure'}
                    onChange={e => setDraft(p => ({ ...p, formula_type: e.target.value }))}>
                    {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                {DRAFT_FIELDS.map(({ k, label, type }) => (
                  <div key={k}>
                    <label className="text-xs text-gray-500 block mb-0.5">{label}</label>
                    {type === 'textarea'
                      ? <textarea className={INPUT + ' text-xs resize-none'} rows={2} value={draft[k] || ''}
                          onChange={e => setDraft(p => ({ ...p, [k]: e.target.value }))} />
                      : <input className={INPUT + ' text-xs py-1.5'} value={draft[k] || ''}
                          onChange={e => setDraft(p => ({ ...p, [k]: e.target.value }))} />
                    }
                  </div>
                ))}
                {/* Read-only extras */}
                {Object.entries(draft).filter(([k]) =>
                  !['name','formula_type','psychology_mechanism','hook_structure','body_structure','climax_structure','tail_structure','reference_url'].includes(k)
                ).map(([k, v]) => v != null && v !== '' && (
                  <div key={k} className="flex gap-2 sm:gap-3 md:gap-4">
                    <span className="text-gray-500 w-28 flex-shrink-0 text-xs truncate" title={k}>{k}:</span>
                    <span className="text-gray-300 text-xs flex-1 min-w-0 break-words">{Array.isArray(v) ? v.join(', ') : String(v)}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
                <Tooltip text="Gán công thức vào vũ trụ cụ thể. Để trống = toàn cục (áp dụng cho tất cả)." position="top" maxWidth={240} className="w-full">
                  <select className={SELECT + ' text-xs flex-1 py-1.5'} value={selectedUniverse}
                    onChange={e => setSelectedUniverse(e.target.value)}>
                    <option value="">🌐 Toàn cầu</option>
                    {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </Tooltip>
                <Tooltip text="Xác nhận và lưu công thức vào kho — AI sẽ dùng ngay cho tập tiếp theo" position="top">
                  <button onClick={confirmDraft} className={BTN_PRIMARY + ' text-xs px-3 py-1.5 flex-shrink-0'}>
                    <Check size={12} /> Lưu
                  </button>
                </Tooltip>
                <Tooltip text="Hủy draft, nhập lại mô tả khác" position="top">
                  <button onClick={() => setDraft(null)} className={BTN_GHOST + ' text-xs px-2 py-1.5'}>
                    <X size={12} />
                  </button>
                </Tooltip>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Input */}
      <div className="border-t border-gray-800 p-3 flex gap-2 sm:gap-3 md:gap-4 flex-shrink-0">
        <textarea
          className={INPUT + ' text-xs flex-1 resize-none'}
          rows={2}
          placeholder="Mô tả công thức — ngách, hook, kỹ thuật giữ chân, kết quả…"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
        />
        <Tooltip text="Gửi mô tả để AI phân tích và tạo draft (Enter để gửi nhanh)" position="left" maxWidth={200}>
          <button onClick={send} disabled={loading || !input.trim()} className={BTN_PRIMARY + ' p-2.5 self-end flex-shrink-0'}>
            <Send size={14} />
          </button>
        </Tooltip>
      </div>
    </div>
  )
}

// ─── Query Simulator ─────────────────────────────────────────────────────────
function QuerySimulator({ universes }) {
  const [universeId,    setUniverseId]    = useState('')
  const [hint,         setHint]          = useState('')
  const [contentTypes, setContentTypes]  = useState('')
  const [arcStage,     setArcStage]      = useState('')
  const [excludeN,     setExcludeN]      = useState(5)
  const [topK,         setTopK]          = useState(2)
  const [result,       setResult]        = useState(null)
  const [loading,      setLoading]       = useState(false)
  const [copied,       setCopied]        = useState(false)

  const run = async () => {
    setLoading(true)
    setResult(null)
    try {
      const r = await formulaApi.query({
        universe_id:   universeId ? parseInt(universeId) : null,
        hint:          hint || '',
        content_types: contentTypes ? contentTypes.split(',').map(s => s.trim()).filter(Boolean) : null,
        arc_stage:     arcStage || null,
        exclude_recent: excludeN,
        top_k:         topK,
      })
      setResult(r.data)
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi query simulation')
    } finally { setLoading(false) }
  }

  const copyPrompt = () => {
    if (!result?.prompt_block) return
    navigator.clipboard.writeText(result.prompt_block)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
    toast.success('Đã copy prompt block!')
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3 sm:p-4 md:p-5 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
      <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-xl p-3">
        <p className="text-xs text-cyan-300 font-semibold flex items-center gap-1.5 mb-1">
          <FlaskConical size={12} /> Mô phỏng Query của Agent AI
        </p>
        <p className="text-xs text-gray-500 leading-relaxed">
          Nhập ngữ cảnh tập phim → Xem AI sẽ chọn những công thức nào để inject vào prompt. Dùng để kiểm tra và debug chiến lược công thức trước khi sản xuất.
        </p>
      </div>

      <div className="space-y-3">
        <div>
          <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
            <Layers size={10} /> Vũ trụ nội dung
            <Tooltip text="Lọc theo vũ trụ. Công thức toàn cục luôn được bao gồm trong kết quả." position="right" maxWidth={220}>
              <span className="text-gray-600 cursor-help ml-1">(?)</span>
            </Tooltip>
          </label>
          <select className={SELECT + ' text-xs py-1.5'} value={universeId} onChange={e => setUniverseId(e.target.value)}>
            <option value="">🌐 Tất cả vũ trụ</option>
            {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>

        <div>
          <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
            <Target size={10} /> Hint — mô tả ngữ cảnh tập phim
            <Tooltip text="Mô tả tập phim: chủ đề, tone, ngách nội dung. AI tìm kiếm semantic trong vector DB." position="right" maxWidth={240}>
              <span className="text-gray-600 cursor-help ml-1">(?)</span>
            </Tooltip>
          </label>
          <textarea className={INPUT + ' text-xs resize-none'} rows={2}
            placeholder="Ví dụ: Tập về dọn phòng sau 30 ngày thử thách, tone hài hước, mục tiêu viral…"
            value={hint} onChange={e => setHint(e.target.value)} />
        </div>

        <div>
          <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
            <Hash size={10} /> Loại nội dung (phân cách bởi dấu phẩy)
            <Tooltip text="Khớp với trường 'best_for' của công thức. Ví dụ: timelapse, don_dep, bien_doi" position="right" maxWidth={240}>
              <span className="text-gray-600 cursor-help ml-1">(?)</span>
            </Tooltip>
          </label>
          <input className={INPUT + ' text-xs py-1.5'} placeholder="timelapse, don_dep, bien_doi"
            value={contentTypes} onChange={e => setContentTypes(e.target.value)} />
        </div>

        <div>
          <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
            <Activity size={10} /> Giai đoạn arc
            <Tooltip text="Giai đoạn trong vòng đời vũ trụ nội dung. Công thức có arc_stages khớp được ưu tiên." position="right" maxWidth={240}>
              <span className="text-gray-600 cursor-help ml-1">(?)</span>
            </Tooltip>
          </label>
          <select className={SELECT + ' text-xs py-1.5'} value={arcStage} onChange={e => setArcStage(e.target.value)}>
            <option value="">Bất kỳ</option>
            {Object.entries(ARC_STAGE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
          <div>
            <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
              <Clock size={10} /> Tránh N tập gần nhất
              <Tooltip text="Loại bỏ công thức đã dùng trong N tập gần nhất — tránh lặp lại công thức." position="right" maxWidth={220}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <input type="number" min={0} max={30} className={INPUT + ' text-xs py-1.5'}
              value={excludeN} onChange={e => setExcludeN(parseInt(e.target.value) || 0)} />
          </div>
          <div>
            <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
              <Filter size={10} /> Top K kết quả
              <Tooltip text="Số công thức tối đa trả về. Agent thường dùng 2." position="right" maxWidth={200}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <input type="number" min={1} max={10} className={INPUT + ' text-xs py-1.5'}
              value={topK} onChange={e => setTopK(parseInt(e.target.value) || 2)} />
          </div>
        </div>
      </div>

      <Tooltip text="Chạy query mô phỏng — xem AI sẽ chọn công thức nào và prompt block được inject ra sao" position="top" maxWidth={260} className="w-full">
        <button onClick={run} disabled={loading} className={BTN_PRIMARY + ' w-full'}>
          {loading ? <RefreshCw size={14} className="animate-spin" /> : <FlaskConical size={14} />}
          {loading ? 'Đang query…' : 'Chạy Query Simulation'}
        </button>
      </Tooltip>

      {/* Results */}
      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
            <p className="text-xs font-bold text-green-400 flex items-center gap-1.5">
              <CheckCircle size={13} /> {result.count} công thức được chọn
            </p>

            {(result.formulas || []).map((f, i) => (
              <div key={f.id} className="bg-gray-800/50 border border-gray-700 rounded-xl p-3">
                <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4 mb-1.5">
                  <span className="text-xs font-bold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-full">#{i+1}</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${TYPE_COLORS[f.formula_type] || 'text-gray-400 bg-gray-500/10'}`}>
                    {TYPE_LABELS[f.formula_type] || f.formula_type}
                  </span>
                  <span className={`text-xs ${(SAT_CONFIG[f.saturation] || SAT_CONFIG.fresh).color}`}>
                    {(SAT_CONFIG[f.saturation] || SAT_CONFIG.fresh).label}
                  </span>
                </div>
                <p className="text-xs font-semibold text-gray-100 mb-0.5 break-words">{f.name}</p>
                <p className="text-xs text-gray-500 leading-relaxed break-words">{f.psychology_mechanism}</p>
              </div>
            ))}

            {result.count === 0 && (
              <div className="text-center py-4 text-gray-600 text-xs">
                Không tìm được công thức phù hợp. Thử bỏ bớt filter hoặc thêm công thức mới.
              </div>
            )}

            {result.prompt_block && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs text-gray-500 font-semibold">Prompt Block inject vào AI:</span>
                  <Tooltip text="Copy toàn bộ prompt block để paste vào prompt thử nghiệm" position="left">
                    <button onClick={copyPrompt} className={ICON_BTN_TOUCH + (copied ? ' text-green-400' : '')}>
                      {copied ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                  </Tooltip>
                </div>
                <pre className="text-xs text-gray-400 bg-gray-900 border border-gray-800 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                  {result.prompt_block}
                </pre>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Manual Create Panel (Admin) ─────────────────────────────────────────────
function ManualCreatePanel({ universes, onSaved }) {
  const empty = {
    name: '', formula_type: 'structure', psychology_mechanism: '',
    hook_structure: '', body_structure: '', climax_structure: '', tail_structure: '',
    best_for: '', not_for: '', arc_stages: '',
    reference_url: '', reference_views: '', reference_watch_rate: '',
    universe_id: '',
  }
  const [form,   setForm]   = useState(empty)
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const save = async () => {
    if (!form.name.trim())                 { toast.error('Nhập tên công thức'); return }
    if (!form.psychology_mechanism.trim()) { toast.error('Nhập cơ chế tâm lý'); return }
    setSaving(true)
    try {
      const payload = {
        name:                 form.name.trim(),
        formula_type:         form.formula_type,
        psychology_mechanism: form.psychology_mechanism.trim(),
        hook_structure:       form.hook_structure   || null,
        body_structure:       form.body_structure   || null,
        climax_structure:     form.climax_structure || null,
        tail_structure:       form.tail_structure   || null,
        best_for:    form.best_for   ? form.best_for.split(',').map(s => s.trim()).filter(Boolean)   : [],
        not_for:     form.not_for    ? form.not_for.split(',').map(s => s.trim()).filter(Boolean)    : [],
        arc_stages:  form.arc_stages ? form.arc_stages.split(',').map(s => s.trim()).filter(Boolean) : [],
        reference_url:        form.reference_url || null,
        reference_views:      form.reference_views ? parseInt(form.reference_views) : null,
        reference_watch_rate: form.reference_watch_rate ? parseFloat(form.reference_watch_rate) / 100 : null,
        universe_id:          form.universe_id ? parseInt(form.universe_id) : null,
      }
      await formulaApi.create(payload)
      toast.success('Đã tạo công thức mới!')
      setForm(empty)
      onSaved()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi tạo công thức')
    } finally { setSaving(false) }
  }

  const Field = ({ label, k, type = 'input', placeholder = '', tooltip = '' }) => (
    <div>
      <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
        {label}
        {tooltip && (
          <Tooltip text={tooltip} position="right" maxWidth={220}>
            <span className="text-gray-600 cursor-help ml-1">(?)</span>
          </Tooltip>
        )}
      </label>
      {type === 'textarea'
        ? <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder={placeholder}
            value={form[k]} onChange={e => set(k, e.target.value)} />
        : <input className={INPUT + ' text-xs py-1.5'} placeholder={placeholder}
            value={form[k]} onChange={e => set(k, e.target.value)} />
      }
    </div>
  )

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3 sm:p-4 md:p-5 gap-2 sm:gap-3 md:gap-4">
      <div className="bg-violet-500/5 border border-violet-500/20 rounded-xl p-3 flex-shrink-0">
        <p className="text-xs text-violet-300 font-semibold flex items-center gap-1.5 mb-1">
          <PlusCircle size={12} /> Tạo công thức thủ công (Admin)
        </p>
        <p className="text-xs text-gray-500 leading-relaxed">
          Điền đầy đủ thông tin để tạo công thức trực tiếp — không qua AI parse. Phù hợp khi bạn đã có sẵn dữ liệu cấu trúc từ nghiên cứu.
        </p>
      </div>

      <div>
        <label className="text-xs text-gray-500 block mb-1">Loại công thức *</label>
        <select className={SELECT + ' text-xs py-1.5'} value={form.formula_type}
          onChange={e => set('formula_type', e.target.value)}>
          {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <Field label="Tên công thức *" k="name" placeholder="Ví dụ: Giấu kết quả đến phút cuối"
        tooltip="Tên ngắn gọn, dễ nhớ, mô tả kỹ thuật cốt lõi của công thức" />
      <Field label="Cơ chế tâm lý *" k="psychology_mechanism" type="textarea"
        placeholder="Vòng lặp mở — não người không chịu bỏ dở. Tạo tension bằng cách chỉ hé lộ 10%…"
        tooltip="Giải thích TẠI SAO kỹ thuật này hiệu quả về mặt tâm lý học hành vi" />
      <Field label="Cấu trúc Hook 3s" k="hook_structure" placeholder="Hé lộ 10% kết quả ở giây 1"
        tooltip="Kỹ thuật hook 3 giây đầu tiên theo công thức này" />
      <Field label="Cấu trúc Thân bài" k="body_structure" placeholder="Dẫn dắt tension, gợi ý nhưng không lộ"
        tooltip="Cách xây dựng phần thân video để giữ tension" />
      <Field label="Đỉnh điểm / Reveal" k="climax_structure" placeholder="Lộ kết quả ở giây 45–50"
        tooltip="Thời điểm và cách thức tiết lộ bất ngờ / đỉnh điểm" />
      <Field label="Đuôi / CTA" k="tail_structure" placeholder="Tease câu hỏi mới cho tập sau"
        tooltip="Kết thúc video — cliffhanger hoặc call-to-action" />
      <Field label="Tốt cho (cách nhau bởi dấu phẩy)" k="best_for" placeholder="timelapse, don_dep, bien_doi"
        tooltip="Loại nội dung công thức này phù hợp nhất. AI match với đây khi lên kế hoạch tập." />
      <Field label="Tránh (cách nhau bởi dấu phẩy)" k="not_for" placeholder="giao_duc_thuan_tuy"
        tooltip="Loại nội dung KHÔNG nên áp dụng công thức này" />
      <Field label="Giai đoạn arc (cách nhau bởi phẩy)" k="arc_stages" placeholder="origin, growth, peak"
        tooltip="Giai đoạn trong vòng đời vũ trụ nội dung phù hợp. Ví dụ: origin, growth, peak" />
      <Field label="URL video tham khảo" k="reference_url" placeholder="https://youtube.com/..."
        tooltip="Link video triệu view mà công thức này học theo" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <Field label="Views tham khảo" k="reference_views" placeholder="50000000"
          tooltip="Số lượt xem thực tế của video tham khảo" />
        <Field label="Xem hết (%)" k="reference_watch_rate" placeholder="72"
          tooltip="Completion rate của video tham khảo (0–100)" />
      </div>

      <div>
        <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
          Vũ trụ
          <Tooltip text="Gán công thức vào vũ trụ cụ thể. Để trống = toàn cục (áp dụng cho tất cả vũ trụ)." position="right" maxWidth={240}>
            <span className="text-gray-600 cursor-help ml-1">(?)</span>
          </Tooltip>
        </label>
        <select className={SELECT + ' text-xs py-1.5'} value={form.universe_id}
          onChange={e => set('universe_id', e.target.value)}>
          <option value="">🌐 Toàn cầu (tất cả vũ trụ)</option>
          {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </div>

      <Tooltip text="Lưu công thức mới vào DB và đồng bộ vào ChromaDB để AI có thể sử dụng ngay" position="top" maxWidth={240} className="w-full">
        <button onClick={save} disabled={saving} className={BTN_AMBER + ' w-full mt-1'}>
          {saving ? <RefreshCw size={14} className="animate-spin" /> : <PlusCircle size={14} />}
          {saving ? 'Đang lưu…' : 'Tạo Công Thức'}
        </button>
      </Tooltip>
    </div>
  )
}

// ─── Record Result Modal ──────────────────────────────────────────────────────
function RecordResultModal({ formula, onClose, onSaved }) {
  const [views,     setViews]     = useState('')
  const [watchRate, setWR]        = useState('')
  const [episodeId, setEpisodeId] = useState('')
  const [saving,    setSaving]    = useState(false)

  const save = async () => {
    if (!views) { toast.error('Nhập số lượt xem'); return }
    setSaving(true)
    try {
      const payload = { views: parseInt(views) }
      if (watchRate) payload.watch_rate = parseFloat(watchRate) / 100
      if (episodeId) payload.episode_id = parseInt(episodeId)
      const r = await formulaApi.recordResult(formula.id, payload)
      toast.success('Đã cập nhật kết quả thực tế!')
      onSaved(r.data)
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi cập nhật')
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 md:p-5" onClick={onClose}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-5 w-full max-w-sm max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2 sm:mb-4 md:mb-5">
          <h3 className="font-bold text-sm flex items-center gap-2 sm:gap-3 md:gap-4">
            <TrendingUp size={14} className="text-yellow-400" /> Nhập Kết Quả Thực Tế
          </h3>
          <button onClick={onClose} className={ICON_BTN_TOUCH}><X size={14} /></button>
        </div>
        <p className="text-xs text-gray-500 mb-2 sm:mb-4 md:mb-5">
          Công thức: <strong className="text-gray-100 break-words">{formula.name}</strong>
          {(formula.use_count || 0) > 0 && (
            <span className="ml-1 text-gray-600">· Đã ghi {formula.use_count} lần</span>
          )}
        </p>
        <div className="space-y-3 mb-2 sm:mb-4 md:mb-5">
          <div>
            <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
              Lượt xem thực tế *
              <Tooltip text="Số views thực tế sau khi video lên sóng. Dùng để tính rolling average và phát hiện bão hòa." position="right" maxWidth={240}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <input type="number" className={INPUT} placeholder="Ví dụ: 50000000"
              value={views} onChange={e => setViews(e.target.value)} />
          </div>
          <div>
            <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
              Tỉ lệ xem hết (%) — không bắt buộc
              <Tooltip text="Completion rate thực tế (0–100%). Hệ thống tính trung bình riêng cho watch_rate." position="right" maxWidth={240}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <input type="number" className={INPUT} placeholder="Ví dụ: 72 (không bắt buộc)"
              value={watchRate} onChange={e => setWR(e.target.value)} />
          </div>
          <div>
            <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
              ID tập phim — không bắt buộc
              <Tooltip text="Gán kết quả với tập phim cụ thể để có lịch sử chi tiết theo tập." position="right" maxWidth={220}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <input type="number" className={INPUT} placeholder="Episode ID (tùy chọn)"
              value={episodeId} onChange={e => setEpisodeId(e.target.value)} />
          </div>
          <div className="bg-gray-800/50 rounded-xl p-3 text-xs text-gray-500 leading-relaxed">
            ⚙️ Hệ thống tính rolling average và tự động cập nhật trạng thái bão hòa (fresh → warning → saturated) dựa trên xu hướng hiệu quả qua các lần dùng.
          </div>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <Tooltip text="Lưu kết quả — hệ thống tự cập nhật trạng thái bão hòa và re-index ChromaDB" position="top" maxWidth={240}>
            <button onClick={save} disabled={saving} className={BTN_PRIMARY + ' flex-1'}>
              {saving ? <RefreshCw size={13} className="animate-spin" /> : <CheckSquare size={13} />}
              {saving ? 'Đang lưu…' : 'Lưu kết quả'}
            </button>
          </Tooltip>
          <button onClick={onClose} className={BTN_GHOST + ' flex-1'}>Hủy</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Edit Formula Modal ───────────────────────────────────────────────────────
function EditFormulaModal({ formula, onClose, onSaved }) {
  const [form, setForm] = useState({
    name:                 formula.name,
    formula_type:         formula.formula_type,
    psychology_mechanism: formula.psychology_mechanism,
    hook_structure:       formula.hook_structure   || '',
    body_structure:       formula.body_structure   || '',
    climax_structure:     formula.climax_structure || '',
    tail_structure:       formula.tail_structure   || '',
    best_for:             (formula.best_for   || []).join(', '),
    not_for:              (formula.not_for    || []).join(', '),
    arc_stages:           (formula.arc_stages || []).join(', '),
    reference_url:        formula.reference_url || '',
    reference_views:      formula.reference_views || '',
    reference_watch_rate: formula.reference_watch_rate ? (formula.reference_watch_rate * 100).toFixed(0) : '',
    saturation:           formula.saturation,
    is_active:            formula.is_active !== false,
  })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const save = async () => {
    if (!form.name.trim()) { toast.error('Tên không được trống'); return }
    setSaving(true)
    try {
      const payload = {
        name:                 form.name.trim(),
        formula_type:         form.formula_type,
        psychology_mechanism: form.psychology_mechanism,
        hook_structure:       form.hook_structure   || null,
        body_structure:       form.body_structure   || null,
        climax_structure:     form.climax_structure || null,
        tail_structure:       form.tail_structure   || null,
        best_for:    form.best_for   ? form.best_for.split(',').map(s => s.trim()).filter(Boolean)   : [],
        not_for:     form.not_for    ? form.not_for.split(',').map(s => s.trim()).filter(Boolean)    : [],
        arc_stages:  form.arc_stages ? form.arc_stages.split(',').map(s => s.trim()).filter(Boolean) : [],
        reference_url:        form.reference_url || null,
        reference_views:      form.reference_views ? parseInt(form.reference_views) : null,
        reference_watch_rate: form.reference_watch_rate ? parseFloat(form.reference_watch_rate) / 100 : null,
        saturation:           form.saturation,
        is_active:            form.is_active,
      }
      const r = await formulaApi.update(formula.id, payload)
      onSaved(r.data)
    } catch { toast.error('Lỗi cập nhật') }
    finally { setSaving(false) }
  }

  const F = ({ label, k, type = 'input', placeholder = '', tooltip = '' }) => (
    <div>
      <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
        {label}
        {tooltip && (
          <Tooltip text={tooltip} position="right" maxWidth={220}>
            <span className="text-gray-600 cursor-help ml-1">(?)</span>
          </Tooltip>
        )}
      </label>
      {type === 'textarea'
        ? <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder={placeholder}
            value={form[k]} onChange={e => set(k, e.target.value)} />
        : <input className={INPUT + ' text-xs py-1.5'} placeholder={placeholder}
            value={form[k]} onChange={e => set(k, e.target.value)} />
      }
    </div>
  )

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 md:p-5" onClick={onClose}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]"
        onClick={e => e.stopPropagation()}>

        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-gray-800 flex-shrink-0">
          <h3 className="font-bold text-sm flex items-center gap-2 sm:gap-3 md:gap-4">
            <Edit2 size={14} className="text-amber-400" /> Chỉnh sửa công thức
          </h3>
          <button onClick={onClose} className={ICON_BTN_TOUCH}><X size={14} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {/* Type + Active toggle row */}
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <label className="text-xs text-gray-500 block mb-1">Loại công thức</label>
              <select className={SELECT + ' text-xs py-1.5'} value={form.formula_type}
                onChange={e => set('formula_type', e.target.value)}>
                {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="flex-shrink-0 text-center">
              <label className="text-xs text-gray-500 block mb-1">Kích hoạt</label>
              <Tooltip text={form.is_active ? 'Đang bật — AI sẽ sử dụng công thức này. Tắt để tạm thời vô hiệu hóa.' : 'Đang tắt — AI sẽ bỏ qua. Bật lại để AI dùng trở lại.'} position="left" maxWidth={260}>
                <button onClick={() => set('is_active', !form.is_active)}
                  className={`flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-xl text-xs font-semibold border transition-colors ${form.is_active ? 'bg-green-500/15 border-green-500/30 text-green-400' : 'bg-gray-800 border-gray-700 text-gray-500'}`}>
                  {form.is_active ? <ToggleRight size={14} /> : <ToggleLeft size={14} />}
                  {form.is_active ? 'Bật' : 'Tắt'}
                </button>
              </Tooltip>
            </div>
          </div>

          <F label="Tên công thức *" k="name" />
          <F label="Cơ chế tâm lý *" k="psychology_mechanism" type="textarea"
            tooltip="Giải thích tâm lý học đằng sau công thức" />
          <F label="Cấu trúc Hook 3s" k="hook_structure" tooltip="Kỹ thuật mở đầu 3 giây đầu" />
          <F label="Cấu trúc Thân bài" k="body_structure" tooltip="Cách xây dựng phần thân" />
          <F label="Đỉnh điểm / Reveal" k="climax_structure" tooltip="Cú twist hoặc tiết lộ đỉnh điểm" />
          <F label="Đuôi / CTA" k="tail_structure" tooltip="Kết thúc, cliffhanger, call-to-action" />
          <F label="Tốt cho (phân cách bởi phẩy)" k="best_for" placeholder="timelapse, don_dep"
            tooltip="Loại nội dung phù hợp nhất — dùng để AI match" />
          <F label="Tránh (phân cách bởi phẩy)" k="not_for" placeholder="giao_duc_thuan_tuy"
            tooltip="Loại nội dung không nên áp dụng" />
          <F label="Giai đoạn arc (phân cách bởi phẩy)" k="arc_stages" placeholder="origin, growth, peak"
            tooltip="Giai đoạn trong vòng đời vũ trụ nội dung" />
          <F label="URL video tham khảo" k="reference_url" placeholder="https://..."
            tooltip="Link video triệu view mà công thức học từ đó" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <F label="Views tham khảo" k="reference_views" placeholder="50000000" />
            <F label="Xem hết (%)" k="reference_watch_rate" placeholder="72" />
          </div>

          <div>
            <label className="text-xs text-gray-500 block mb-1 flex items-center gap-1">
              Trạng thái bão hòa
              <Tooltip text="Thường do hệ thống tự cập nhật sau khi nhập kết quả. Chỉ override thủ công nếu cần." position="right" maxWidth={260}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <select className={SELECT + ' text-xs py-1.5'} value={form.saturation}
              onChange={e => set('saturation', e.target.value)}>
              <option value="fresh">✅ Mới & hiệu quả</option>
              <option value="warning">⚠️ Đang giảm hiệu quả</option>
              <option value="saturated">🔴 Đã bão hòa</option>
            </select>
          </div>
        </div>

        <div className="flex gap-3 p-4 sm:p-5 border-t border-gray-800 flex-shrink-0">
          <Tooltip text="Lưu tất cả thay đổi và cập nhật ChromaDB index" position="top">
            <button onClick={save} disabled={saving} className={BTN_PRIMARY + ' flex-1'}>
              {saving ? <RefreshCw size={13} className="animate-spin" /> : <Check size={13} />}
              {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
            </button>
          </Tooltip>
          <button onClick={onClose} className={BTN_GHOST + ' flex-1'}>Hủy</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function FormulaPage() {
  const { user }                            = useAuth()
  const isAdmin                             = user?.role === 'admin'
  const [formulas,       setFormulas]       = useState([])
  const [stats,          setStats]          = useState(null)
  const [universes,      setUniverses]      = useState([])
  const [loading,        setLoading]        = useState(true)
  const [filterType,     setFilterType]     = useState('')
  const [filterSat,      setFilterSat]      = useState('')
  const [filterUniverse, setFilterUniverse] = useState('')
  const [search,         setSearch]         = useState('')
  const [editFormula,    setEditFormula]    = useState(null)
  const [recordTarget,   setRecordTarget]   = useState(null)
  const [reindexing,     setReindexing]     = useState(false)
  const [deleteTarget,   setDeleteTarget]   = useState(null)
  // 'bot' (AI Nhập) and 'create' both hit require_admin endpoints on the backend
  // (/formula/chatbot/* and POST /formula/) — default staff to 'query', the one
  // tab they can actually use, instead of landing on a tab that will 403.
  const [rightTab,       setRightTab]       = useState(isAdmin ? 'bot' : 'query')   // 'bot' | 'query' | 'create'
  const [showRightPanel, setShowRightPanel] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const [fl, st, ul] = await Promise.all([
        formulaApi.list({
          formula_type: filterType     || undefined,
          saturation:   filterSat      || undefined,
          universe_id:  filterUniverse || undefined,
        }),
        formulaApi.stats(),
        universeApi.listUniverses(),
      ])
      setFormulas(fl.data ?? [])
      if (st.data) setStats(st.data)
      setUniverses(ul.data ?? [])
    } catch { toast.error('Không thể tải dữ liệu') }
    finally { setLoading(false) }
  }, [filterType, filterSat, filterUniverse])

  useEffect(() => { reload() }, [reload])

  const deleteFormula = async (id) => {
    try {
      await formulaApi.remove(id)
      setFormulas(p => p.filter(f => f.id !== id))
      toast.success('Đã xóa công thức')
    } catch { toast.error('Lỗi xóa') }
    finally { setDeleteTarget(null) }
  }

  const handleReindex = async () => {
    setReindexing(true)
    try {
      const r = await formulaApi.reindex()
      toast.success(`Đã reindex ${r.data?.reindexed ?? '?'} công thức vào ChromaDB!`)
    } catch { toast.error('Lỗi reindex') }
    finally { setReindexing(false) }
  }

  const sq = search.toLowerCase().trim()
  const filtered = sq
    ? formulas.filter(f =>
        f.name.toLowerCase().includes(sq) ||
        (f.psychology_mechanism || '').toLowerCase().includes(sq) ||
        (f.hook_structure || '').toLowerCase().includes(sq))
    : formulas

  const statItems = stats ? [
    { label: 'Tổng',     val: stats.total,    color: 'text-gray-100',   tooltip: 'Tổng số công thức hiện có trong kho' },
    { label: 'Mới',      val: stats.fresh,    color: 'text-green-400',  tooltip: 'Công thức còn hiệu quả cao — AI ưu tiên sử dụng' },
    { label: 'Cảnh báo', val: stats.warning,  color: 'text-yellow-400', tooltip: 'Hiệu quả đang giảm — cần theo dõi thêm' },
    { label: 'Bão hòa',  val: stats.saturated,color: 'text-red-400',    tooltip: 'Đã bão hòa — AI tự tránh, cần bổ sung công thức mới' },
  ] : []

  const RIGHT_TABS = [
    {
      // Backend /formula/chatbot/parse + /confirm are both require_admin — gate
      // the tab the same way as 'create' so staff don't hit a silent 403.
      id: 'bot', icon: <Bot size={12} />, label: 'AI Nhập', adminOnly: true,
      tooltip: isAdmin ? 'Mô tả bằng ngôn ngữ tự nhiên — AI tự parse thành JSON cấu trúc để lưu vào kho' : 'Chỉ Admin mới có quyền nhập công thức bằng AI',
    },
    {
      id: 'query', icon: <FlaskConical size={12} />, label: 'Query Test',
      tooltip: 'Mô phỏng query của Agent AI — kiểm tra AI sẽ chọn công thức nào cho ngữ cảnh tập phim cụ thể',
    },
    {
      id: 'create', icon: <Plus size={12} />, label: 'Tạo Thủ Công', adminOnly: true,
      tooltip: isAdmin ? 'Điền form đầy đủ để tạo công thức trực tiếp — không qua AI parse' : 'Chỉ Admin mới có quyền tạo thủ công',
    },
  ]

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* ─── LEFT — Formula Library ─── */}
      <div className={`flex-1 flex flex-col overflow-hidden border-r border-gray-800 ${showRightPanel ? 'hidden lg:flex' : 'flex'}`}>
        {/* Header */}
        <div className="px-5 sm:px-7 py-4 sm:py-6 border-b border-gray-800 flex-shrink-0">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2 sm:mb-4 md:mb-5">
            <div>
              <h1 className="text-lg sm:text-xl font-bold bg-gradient-to-r from-amber-400 to-rose-400 bg-clip-text text-transparent flex items-center gap-2 sm:gap-3 md:gap-4">
                <Dna size={20} /> Công Nghệ Lõi
              </h1>
              <p className="text-xs text-gray-500 mt-0.5">Kho công thức viral — tự tiến hóa theo dữ liệu thực tế</p>
            </div>
            <div className="flex gap-1">
              {isAdmin && (
                <Tooltip text="Reindex ChromaDB — đồng bộ toàn bộ công thức vào vector search. Chạy khi thêm nhiều công thức cùng lúc hoặc khi tìm kiếm trả về kết quả sai." position="bottom" maxWidth={280}>
                  <button onClick={handleReindex} disabled={reindexing} className={ICON_BTN_TOUCH}>
                    <RotateCcw size={13} className={reindexing ? 'animate-spin text-yellow-400' : ''} />
                  </button>
                </Tooltip>
              )}
              <Tooltip text="Tải lại danh sách công thức từ server" position="bottom">
                <button onClick={reload} className={ICON_BTN_TOUCH}><RefreshCw size={14} /></button>
              </Tooltip>
              <button
                onClick={() => setShowRightPanel(v => !v)}
                className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center p-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 transition-all"
              >
                <ChevronRight size={14} className={showRightPanel ? 'rotate-180' : ''} />
              </button>
            </div>
          </div>

          {/* Stats */}
          {statItems.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 md:gap-5 mb-4 sm:mb-5 md:mb-6">
              {statItems.map(s => (
                <Tooltip key={s.label} text={s.tooltip} position="bottom" maxWidth={220} className="w-full h-full">
                  <div className="text-center rounded-xl bg-gray-900 border border-gray-800 p-4 sm:p-5 cursor-default hover:border-gray-700 transition-colors w-full">
                    <p className={`text-2xl sm:text-3xl font-bold tabular-nums ${s.color}`}>{s.val}</p>
                    <p className="text-xs sm:text-sm text-gray-500 mt-1">{s.label}</p>
                  </div>
                </Tooltip>
              ))}
            </div>
          )}

          {/* Search */}
          <div className="relative mb-3">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
            <Tooltip text="Tìm kiếm theo tên công thức, cơ chế tâm lý, hoặc mô tả hook" position="bottom" maxWidth={220} className="w-full">
              <input className={INPUT + ' pl-8'} placeholder="Tìm theo tên, cơ chế tâm lý…"
                value={search} onChange={e => setSearch(e.target.value)} />
            </Tooltip>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-3">
            <Tooltip text="Lọc theo loại công thức: hook 3s, giữ chân, twist, nhịp độ, cấu trúc, cliffhanger, cảm xúc" position="bottom" maxWidth={280} className="w-full">
              <select className={SELECT + ' w-full'} value={filterType} onChange={e => setFilterType(e.target.value)}>
                <option value="">Tất cả loại</option>
                {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Tooltip>
            <Tooltip text="Lọc theo trạng thái bão hòa. Ưu tiên dùng công thức 'Mới & hiệu quả'." position="bottom" maxWidth={240} className="w-full">
              <select className={SELECT + ' w-full'} value={filterSat} onChange={e => setFilterSat(e.target.value)}>
                <option value="">Tất cả trạng thái</option>
                <option value="fresh">✅ Mới</option>
                <option value="warning">⚠️ Cảnh báo</option>
                <option value="saturated">🔴 Bão hòa</option>
              </select>
            </Tooltip>
          </div>
          <Tooltip text="Lọc công thức theo vũ trụ nội dung. Công thức toàn cục luôn hiển thị ở mọi vũ trụ." position="bottom" maxWidth={260} className="w-full">
            <select className={SELECT} value={filterUniverse} onChange={e => setFilterUniverse(e.target.value)}>
              <option value="">🌐 Tất cả vũ trụ</option>
              {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </Tooltip>

          {!loading && (
            <p className="text-xs text-gray-600 mt-3">
              {filtered.length} công thức{search ? ` khớp với "${search}"` : ''}
            </p>
          )}
        </div>

        {/* Formula list */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-4 sm:py-6 flex flex-col gap-3 sm:gap-4 md:gap-5">
          {loading
            ? [1,2,3,4].map(i => <SkeletonCard key={i} />)
            : filtered.length === 0
              ? (
                <div className="text-center py-16 text-gray-500">
                  <Dna size={40} className="mx-auto mb-3 opacity-20" />
                  <p className="text-sm">{search ? `Không tìm thấy "${search}"` : 'Chưa có công thức nào.'}</p>
                  {!search && (
                    <p className="text-xs mt-1">
                      Dùng <span className="text-amber-400 font-semibold">AI Nhập</span> hoặc <span className="text-violet-400 font-semibold">Tạo Thủ Công</span> ở panel bên phải.
                    </p>
                  )}
                </div>
              )
              : filtered.map(f => (
                <FormulaCard key={f.id} formula={f} isAdmin={isAdmin}
                  onDelete={id => setDeleteTarget(id)}
                  onEdit={setEditFormula}
                  onRecordResult={setRecordTarget} />
              ))
          }
        </div>
      </div>

      {/* ─── RIGHT — Tabbed panel ─── */}
      <div className={`${showRightPanel ? 'flex' : 'hidden'} lg:flex w-full lg:w-[460px] xl:w-[480px] flex-col bg-gray-950`}>
        {/* Tab bar */}
        <div className="flex border-b border-gray-800 flex-shrink-0">
          {RIGHT_TABS.map(tab => (
            <Tooltip key={tab.id} text={tab.tooltip} position="bottom" maxWidth={260}>
              <button
                onClick={() => { if (!tab.adminOnly || isAdmin) setRightTab(tab.id) }}
                className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 py-3.5 px-1 text-xs font-semibold transition-colors border-b-2 ${
                  rightTab === tab.id
                    ? 'text-amber-400 border-amber-400 bg-amber-500/5'
                    : 'text-gray-500 border-transparent hover:text-gray-300 hover:bg-gray-900'
                } ${tab.adminOnly && !isAdmin ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
                <span className="shrink-0">{tab.icon}</span><span className="truncate">{tab.label}</span>
              </button>
            </Tooltip>
          ))}
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-hidden flex flex-col min-h-0">
          {rightTab === 'bot'    && (isAdmin ? <FormulaBot onSaved={reload} universes={universes} /> : (
            <div className="flex-1 flex items-center justify-center text-gray-600 text-sm p-8 text-center">
              <div>
                <Bot size={40} className="mx-auto mb-3 opacity-20" />
                <p>Chức năng này chỉ dành cho Admin.</p>
              </div>
            </div>
          ))}
          {rightTab === 'query'  && <QuerySimulator universes={universes} />}
          {rightTab === 'create' && isAdmin  && <ManualCreatePanel universes={universes} onSaved={reload} />}
          {rightTab === 'create' && !isAdmin && (
            <div className="flex-1 flex items-center justify-center text-gray-600 text-sm p-8 text-center">
              <div>
                <Plus size={40} className="mx-auto mb-3 opacity-20" />
                <p>Chức năng này chỉ dành cho Admin.</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─── Modals ─── */}
      <AnimatePresence>
        {deleteTarget && (
          <ConfirmModal
            title="Xóa công thức này?"
            message="Hành động này không thể hoàn tác. Lịch sử sử dụng và dữ liệu hiệu quả liên quan cũng sẽ bị xóa."
            onConfirm={() => deleteFormula(deleteTarget)}
            onCancel={() => setDeleteTarget(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editFormula && (
          <EditFormulaModal
            formula={editFormula}
            onClose={() => setEditFormula(null)}
            onSaved={(updated) => {
              setFormulas(p => p.map(f => f.id === updated.id ? updated : f))
              setEditFormula(null)
              toast.success('Đã cập nhật công thức')
            }} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {recordTarget && (
          <RecordResultModal
            formula={recordTarget}
            onClose={() => setRecordTarget(null)}
            onSaved={(updated) => {
              setFormulas(p => p.map(f => f.id === updated.id ? updated : f))
              setRecordTarget(null)
            }} />
        )}
      </AnimatePresence>
    </div>
  )
}



