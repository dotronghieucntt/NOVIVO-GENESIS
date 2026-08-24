/**
 * Founder Voice — Tiếng Nói Founder (Module 15)
 *
 * "Hồn của mày trong hệ thống" — không phải rule, không phải công thức.
 * Đây là cách mày cảm nhận cái đẹp, cái dở, cái cần tránh — được RAG-indexed
 * và inject vào Orchestrator để Agent "nghe thấy tiếng nói" của mày trước khi viết.
 *
 * Features:
 *  - Voice Journal: CRUD entries theo 7 category, filter, search full-text
 *  - VoiceBot: AI parse ngôn ngữ tự nhiên → structured entry có cấu trúc
 *  - Quick Add: form thêm trực tiếp không qua chatbot
 *  - RAG Query: semantic search trong Voice Memory (tìm triết lý phù hợp)
 *  - Stats Bar: biểu đồ phân bố 7 category
 *  - Edit Modal: chỉnh sửa entry bất kỳ in-place
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Mic, Palette, Drama, Zap, Heart, Star, Eye, BookOpen,
  ChevronDown, ChevronUp, ChevronRight, Trash2, Edit2, Plus, X,
  Bot, User, Send, Loader2, CheckCircle, RefreshCw,
  Search, RotateCcw, AlertTriangle, Info, Tag,
  Clock, BarChart2, Sparkles, Check, Copy, Globe,
} from 'lucide-react'
import { founderVoiceApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, INPUT_LG, SELECT, SELECT_LG, TEXTAREA, TEXTAREA_LG, BTN_GHOST, ICON_BTN, LABEL } from '@/lib/uiTokens'

// ─── Style tokens ───────────────────────────────────────────────────────────
// BTN_PRIMARY giữ local — gradient violet→purple (accent riêng của Founder Voice)
// min-h-[40px] đảm bảo touch target tối thiểu trên mobile, khớp với BTN_GHOST/ICON_BTN
const BTN_PRIMARY = 'inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[40px] bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'

// ─── Tooltip ─────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xóa' }) {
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
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-red-500/15">
            <AlertTriangle size={20} className="text-red-400" />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button onClick={onConfirm} className="flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm bg-red-600 hover:bg-red-500 text-white transition-all">
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Category config ──────────────────────────────────────────────────────────
const CATEGORIES = [
  { value: 'aesthetics',   label: 'Thẩm mỹ',           icon: Palette,  color: 'text-purple-400', bg: 'bg-purple-500/10',  border: 'border-purple-500/25',  tip: 'Cảm nhận về vẻ đẹp — màu sắc, hình ảnh, phong cách trực quan của kịch bản' },
  { value: 'tone',         label: 'Giọng điệu',         icon: Drama,    color: 'text-blue-400',   bg: 'bg-blue-500/10',    border: 'border-blue-500/25',    tip: 'Cách nói chuyện, tone của kịch bản — nghiêm túc, hài hước, bí ẩn, thơ ca' },
  { value: 'pacing',       label: 'Nhịp độ',            icon: Zap,      color: 'text-yellow-400', bg: 'bg-yellow-500/10',  border: 'border-yellow-500/25',  tip: 'Nhịp điệu kể chuyện — nhanh chậm, căng thẳng hay thư thái, khi nào cần accelerate' },
  { value: 'emotion',      label: 'Cảm xúc mục tiêu',  icon: Heart,    color: 'text-red-400',    bg: 'bg-red-500/10',     border: 'border-red-500/25',     tip: 'Cảm xúc muốn khán giả trải nghiệm — rùng mình, xúc động, phấn khích, ám ảnh' },
  { value: 'values',       label: 'Giá trị cốt lõi',   icon: Star,     color: 'text-amber-400',  bg: 'bg-amber-500/10',   border: 'border-amber-500/25',   tip: 'Những điều Founder tin sâu sắc về ý nghĩa và mục đích sáng tạo — kim chỉ nam' },
  { value: 'visual',       label: 'Thị giác',           icon: Eye,      color: 'text-green-400',  bg: 'bg-green-500/10',   border: 'border-green-500/25',   tip: 'Triết lý về hình ảnh, cinematography, visual composition, ánh sáng và màu sắc' },
  { value: 'storytelling', label: 'Triết lý kể chuyện', icon: BookOpen, color: 'text-orange-400', bg: 'bg-orange-500/10',  border: 'border-orange-500/25',  tip: 'Cách xây dựng câu chuyện, arc nhân vật, cấu trúc kịch bản, hook và reveal' },
  // Ba mục dưới đây có trong enum VoiceCategory của backend và có dữ liệu thật,
  // nhưng thiếu ở đây — nên mọi entry thuộc chúng đều rơi vào nhánh fallback và
  // bị hiển thị nhầm thành "Thẩm mỹ".
  { value: 'belief',       label: 'Niềm tin cốt lõi',   icon: Star,     color: 'text-cyan-400',   bg: 'bg-cyan-500/10',    border: 'border-cyan-500/25',    tip: 'Điều Founder tin là đúng về con người, khán giả và cách vận hành thế giới' },
  { value: 'style',        label: 'Phong cách',          icon: Palette,  color: 'text-pink-400',   bg: 'bg-pink-500/10',    border: 'border-pink-500/25',    tip: 'Phong cách sản xuất và trình bày tổng thể — dấu vân tay nhận ra ngay' },
  { value: 'value',        label: 'Giá trị (cũ)',       icon: Star,     color: 'text-amber-400',  bg: 'bg-amber-500/10',   border: 'border-amber-500/25',   tip: 'Bí danh cũ của "Giá trị cốt lõi" — giữ lại để các entry cũ vẫn hiển thị đúng' },
]

function catMeta(value) {
  // Trả về undefined-safe: entry mang danh mục lạ sẽ hiện đúng slug của nó thay vì
  // âm thầm đội lốt danh mục đầu tiên.
  return CATEGORIES.find(c => c.value === value) || { ...CATEGORIES[0], label: value || '?' }
}

// ─── Weight bar visual ────────────────────────────────────────────────────────
function WeightBar({ weight }) {
  const pct = ((weight || 5) / 10) * 100
  const color = weight >= 8 ? 'bg-red-500' : weight >= 5 ? 'bg-amber-500' : 'bg-gray-500'
  return (
    <Tooltip text={`Trọng số ưu tiên: ${weight}/10 — AI sẽ chú trọng triết lý này nhiều hơn khi sinh kịch bản. Cao = ưu tiên inject nhiều hơn.`} position="left" maxWidth={270}>
      <div className="flex items-center gap-1 cursor-help">
        <div className="w-10 h-1 bg-gray-700 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
        </div>
        <span className="text-[10px] text-gray-500">×{weight}</span>
      </div>
    </Tooltip>
  )
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function SkeletonCard() {
  return (
    <div className="rounded-xl border border-gray-800 p-3 animate-pulse space-y-2 sm:space-y-3 md:space-y-4">
      <div className="flex gap-2 sm:gap-3 md:gap-4">
        <div className="h-4 w-4 bg-gray-800 rounded" />
        <div className="h-4 w-32 bg-gray-800 rounded-lg" />
        <div className="h-4 w-8 bg-gray-800 rounded-full ml-auto" />
      </div>
      <div className="h-3 w-full bg-gray-800 rounded-lg" />
      <div className="h-3 w-3/4 bg-gray-800 rounded-lg" />
    </div>
  )
}

// ─── VoiceEntryCard ───────────────────────────────────────────────────────────
function VoiceEntryCard({ entry, onDelete, onEdit, isAdmin }) {
  const [expanded, setExpanded] = useState(false)
  const [copied, setCopied]     = useState(false)
  const meta = catMeta(entry.category)
  const Icon = meta.icon

  const copy = async () => {
    const text = [
      entry.title,
      entry.content,
      entry.reasoning    && `→ Vì: ${entry.reasoning}`,
      entry.example      && `→ Ví dụ tốt: ${entry.example}`,
      entry.anti_example && `→ Tránh: ${entry.anti_example}`,
    ].filter(Boolean).join('\n')
    await navigator.clipboard.writeText(text).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const hasDetail = entry.reasoning || entry.example || entry.anti_example

  return (
    <div className={`rounded-xl border ${meta.border} ${meta.bg} overflow-hidden`}>
      <div className="p-3">
        <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
          <Tooltip text={meta.tip} position="right" maxWidth={240}>
            <Icon size={13} className={`${meta.color} flex-shrink-0 mt-0.5 cursor-help`} />
          </Tooltip>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-0.5 flex-wrap">
              <span className="text-xs font-semibold text-white break-words">{entry.title}</span>
              {entry.universe_id == null && (
                <Tooltip text="Áp dụng toàn cục — inject vào tất cả vũ trụ khi Orchestrator sinh kịch bản" position="top" maxWidth={240}>
                  <span className="text-[9px] text-purple-400/60 flex items-center gap-0.5 cursor-help">
                    <Globe size={8} /> Global
                  </span>
                </Tooltip>
              )}
              {entry.applies_to_genre && (
                <Tooltip text={`Chỉ áp dụng cho thể loại: "${entry.applies_to_genre}" — các thể loại khác không nhận triết lý này`} position="top" maxWidth={240}>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-gray-800 border border-gray-700 text-gray-400 flex items-center gap-0.5 cursor-help break-words">
                    <Tag size={8} className="flex-shrink-0" />{entry.applies_to_genre}
                  </span>
                </Tooltip>
              )}
            </div>
            <p className="text-xs text-gray-400 leading-relaxed break-words">{entry.content}</p>
          </div>

          <div className="flex items-center gap-0.5 flex-shrink-0 ml-1">
            <WeightBar weight={entry.weight ?? 5} />
            <Tooltip text="Sao chép nội dung entry vào clipboard" position="left" maxWidth={200}>
              <button onClick={copy} className={ICON_BTN}>
                {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
              </button>
            </Tooltip>
            {isAdmin && onEdit && (
              <Tooltip text="Chỉnh sửa entry — tiêu đề, nội dung, category, trọng số, ví dụ và điều cần tránh" position="left" maxWidth={260}>
                <button onClick={() => onEdit(entry)} className={ICON_BTN}><Edit2 size={11} /></button>
              </Tooltip>
            )}
            {isAdmin && onDelete && (
              <Tooltip text="Xóa entry này vĩnh viễn khỏi Voice Journal và ChromaDB RAG index" position="left" maxWidth={240}>
                <button onClick={() => onDelete(entry.id)} className="p-1.5 rounded-lg text-red-500/50 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                  <Trash2 size={11} />
                </button>
              </Tooltip>
            )}
            {hasDetail && (
              <Tooltip text={expanded ? 'Thu gọn chi tiết' : 'Xem lý do, ví dụ tốt và điều cần tránh'} position="left" maxWidth={220}>
                <button onClick={() => setExpanded(p => !p)} className={ICON_BTN}>
                  {expanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                </button>
              </Tooltip>
            )}
          </div>
        </div>

        {entry.created_at && (
          <div className="flex items-center gap-1 mt-1 pl-5">
            <Clock size={9} className="text-gray-700" />
            <span className="text-[10px] text-gray-700">{new Date(entry.created_at).toLocaleDateString('vi-VN')}</span>
          </div>
        )}
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-gray-800/40"
          >
            <div className="px-3 py-2.5 pl-8 flex flex-col gap-1.5 text-[11px] bg-gray-950/30">
              {entry.reasoning && (
                <div className="flex items-start gap-1.5">
                  <span className="text-yellow-500/70 mt-0.5 flex-shrink-0">💡</span>
                  <p className="text-gray-500 break-words min-w-0"><span className="text-gray-500 font-medium">Vì: </span>{entry.reasoning}</p>
                </div>
              )}
              {entry.example && (
                <div className="flex items-start gap-1.5">
                  <span className="text-emerald-500/70 mt-0.5 flex-shrink-0">✅</span>
                  <p className="text-gray-500 break-words min-w-0"><span className="text-emerald-400/70 font-medium">Ví dụ tốt: </span>{entry.example}</p>
                </div>
              )}
              {entry.anti_example && (
                <div className="flex items-start gap-1.5">
                  <span className="text-red-500/70 mt-0.5 flex-shrink-0">⛔</span>
                  <p className="text-gray-500 break-words min-w-0"><span className="text-red-400/70 font-medium">Tránh: </span>{entry.anti_example}</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Reusable Entry Form (Add & Edit) ─────────────────────────────────────────
function EntryForm({ initial, onSave, onCancel, saveLabel = 'Lưu', saving }) {
  const BLANK = { category: 'aesthetics', title: '', content: '', reasoning: '', example: '', anti_example: '', weight: 5, applies_to_genre: '', is_active: true }
  const [form, setForm] = useState({ ...BLANK, ...initial })
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const submit = () => {
    if (!form.title.trim())   return toast.error('Tiêu đề không được để trống')
    if (!form.content.trim()) return toast.error('Nội dung không được để trống')
    onSave({ ...form, weight: Number(form.weight) || 5 })
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <div>
          <Tooltip text="Chọn danh mục phù hợp — AI nhóm triết lý theo category để inject đúng ngữ cảnh trong Orchestrator" position="top" maxWidth={290} className="w-full">
            <label className={LABEL}>Danh mục *</label>
          </Tooltip>
          <select value={form.category} onChange={e => set('category', e.target.value)} className={SELECT_LG}>
            {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div>
          <Tooltip text="Trọng số 1–10: AI ưu tiên inject triết lý có trọng số cao hơn vào Layer 3.5 của Orchestrator. 8–10 = luôn inject, 1–3 = inject khi có không gian." position="top" maxWidth={310} className="w-full">
            <label className={LABEL}>Trọng số (1–10) *</label>
          </Tooltip>
          <input type="number" min={1} max={10} value={form.weight}
            onChange={e => set('weight', e.target.value)} className={INPUT_LG} />
        </div>
      </div>

      <div>
        <Tooltip text="Tóm tắt ngắn gọn quan điểm — tối đa 60 ký tự, AI dùng để index và semantic search trong ChromaDB" position="top" maxWidth={280} className="w-full">
          <label className={LABEL}>Tiêu đề *</label>
        </Tooltip>
        <input value={form.title} onChange={e => set('title', e.target.value)}
          placeholder="VD: Không bao giờ giải thích cảm xúc bằng lời thoại trực tiếp" className={INPUT_LG} />
        <div className="flex justify-end mt-1">
          <span className={`text-[10px] ${form.title.length > 50 ? 'text-yellow-400' : 'text-gray-700'}`}>{form.title.length}/60</span>
        </div>
      </div>

      <div>
        <Tooltip text="Diễn đạt đầy đủ quan điểm — càng cụ thể và chi tiết, AI càng hiểu chính xác để áp dụng đúng ngữ cảnh" position="top" maxWidth={280} className="w-full">
          <label className={LABEL}>Nội dung *</label>
        </Tooltip>
        <textarea value={form.content} onChange={e => set('content', e.target.value)} rows={3}
          placeholder="Mô tả chi tiết triết lý của bạn — điều bạn cảm nhận mạnh mẽ nhất về sáng tạo..." className={TEXTAREA_LG} />
      </div>

      <div>
        <Tooltip text="Giải thích TẠI SAO bạn tin vào điều này — AI dùng để hiểu bối cảnh sâu hơn và áp dụng chính xác hơn" position="top" maxWidth={270} className="w-full">
          <label className={LABEL}>💡 Lý do (tùy chọn)</label>
        </Tooltip>
        <input value={form.reasoning} onChange={e => set('reasoning', e.target.value)}
          placeholder="Tại sao bạn tin vào điều này? Trải nghiệm gì hình thành niềm tin?" className={INPUT_LG} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <div>
          <Tooltip text="Ví dụ cụ thể khi áp dụng thành công — AI học pattern tốt từ đây để biết khi nào nên áp dụng" position="top" maxWidth={260} className="w-full">
            <label className={LABEL}>✅ Ví dụ tốt (tùy chọn)</label>
          </Tooltip>
          <input value={form.example} onChange={e => set('example', e.target.value)}
            placeholder="Khi nào, ở đâu làm đúng?" className={INPUT_LG} />
        </div>
        <div>
          <Tooltip text="Điều cụ thể cần tránh — AI check output để đảm bảo không vi phạm nguyên tắc này trước khi xuất kịch bản" position="top" maxWidth={270} className="w-full">
            <label className={LABEL}>⛔ Điều cần tránh (tùy chọn)</label>
          </Tooltip>
          <input value={form.anti_example} onChange={e => set('anti_example', e.target.value)}
            placeholder="Điều gì bạn ghét nhất trong kịch bản?" className={INPUT_LG} />
        </div>
      </div>

      <div>
        <Tooltip text="Giới hạn phạm vi áp dụng theo thể loại — để trống = áp dụng mọi thể loại. VD: romance, thriller, comedy" position="top" maxWidth={290} className="w-full">
          <label className={LABEL}>Thể loại áp dụng (tùy chọn)</label>
        </Tooltip>
        <input value={form.applies_to_genre} onChange={e => set('applies_to_genre', e.target.value)}
          placeholder="VD: romance, thriller, mystery... để trống = tất cả thể loại" className={INPUT_LG} />
      </div>

      <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 pt-1">
        <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
        <Tooltip text="Lưu entry vào SQLite + tự động index vào ChromaDB RAG để AI tìm kiếm ngữ nghĩa" position="top" maxWidth={280} className="flex-1 w-full">
          <button onClick={submit} disabled={saving || !form.title.trim() || !form.content.trim()} className={`w-full ${BTN_PRIMARY} whitespace-nowrap`}>
            {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
            {saveLabel}
          </button>
        </Tooltip>
      </div>
    </div>
  )
}

// ─── Add Entry Modal ──────────────────────────────────────────────────────────
function AddModal({ onClose, onSaved, universes }) {
  const [saving, setSaving]     = useState(false)
  const [universeId, setUni]    = useState('')

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const handleSave = async (data) => {
    setSaving(true)
    try {
      await founderVoiceApi.createEntry({ ...data, universe_id: universeId ? parseInt(universeId) : null })
      toast.success('Đã thêm vào Voice Journal!')
      onSaved()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi khi thêm entry') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }} onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2 sm:mb-4 md:mb-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Plus size={15} className="text-purple-400" /> Thêm Triết Lý Mới
          </h3>
          <Tooltip text="Đóng (ESC)" position="left"><button onClick={onClose} className={ICON_BTN}><X size={16} /></button></Tooltip>
        </div>
        <div className="mb-2 sm:mb-4 md:mb-5">
          <Tooltip text="Gắn vào vũ trụ cụ thể — chỉ inject khi sinh kịch bản trong vũ trụ đó. Để trống = áp dụng toàn cục." position="top" maxWidth={280} className="w-full">
            <label className={LABEL}>Vũ trụ áp dụng</label>
          </Tooltip>
          <select value={universeId} onChange={e => setUni(e.target.value)} className={SELECT_LG}>
            <option value="">🌐 Toàn cầu (tất cả vũ trụ)</option>
            {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <EntryForm onSave={handleSave} onCancel={onClose} saveLabel="Thêm vào Journal" saving={saving} />
      </motion.div>
    </div>
  )
}

// ─── Edit Entry Modal ─────────────────────────────────────────────────────────
function EditModal({ entry, onClose, onSaved }) {
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const handleSave = async (data) => {
    setSaving(true)
    try {
      await founderVoiceApi.updateEntry(entry.id, data)
      toast.success('Đã cập nhật entry!')
      onSaved()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi khi cập nhật') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }} onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2 sm:mb-4 md:mb-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Edit2 size={15} className="text-purple-400" /> Chỉnh Sửa Triết Lý
          </h3>
          <Tooltip text="Đóng (ESC)" position="left"><button onClick={onClose} className={ICON_BTN}><X size={16} /></button></Tooltip>
        </div>
        <EntryForm initial={entry} onSave={handleSave} onCancel={onClose} saveLabel="Lưu thay đổi" saving={saving} />
      </motion.div>
    </div>
  )
}

// ─── Stats Bar ────────────────────────────────────────────────────────────────
function StatsBar({ stats }) {
  if (!stats || !stats.total) return null
  const total = stats.total
  return (
    <div className="px-4 sm:px-5 py-2">
      <div className="flex items-start justify-between flex-wrap gap-y-1.5 mb-1.5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-1.5">
          <BarChart2 size={11} className="text-gray-600" />
          <span className="text-[10px] text-gray-600 uppercase tracking-wider font-medium">{total} triết lý đang active</span>
        </div>
        <div className="flex flex-wrap gap-1.5 sm:gap-3 md:gap-4">
          {CATEGORIES.map(cat => {
            const count = stats.by_category?.[cat.value] || 0
            if (!count) return null
            const Icon = cat.icon
            return (
              <Tooltip key={cat.value} text={`${cat.label}: ${count}`} position="bottom" maxWidth={160}>
                <div className="flex items-center gap-0.5 cursor-help">
                  <Icon size={9} className={cat.color} />
                  <span className="text-[10px] text-gray-600">{count}</span>
                </div>
              </Tooltip>
            )
          })}
        </div>
      </div>
      <Tooltip text="Phân bố triết lý theo danh mục — mỗi màu đại diện một category" position="bottom" maxWidth={260} className="w-full">
        <div className="w-full h-1.5 rounded-full overflow-hidden flex bg-gray-900 cursor-help">
          {CATEGORIES.map(cat => {
            const count = stats.by_category?.[cat.value] || 0
            if (!count) return null
            const pct = (count / total) * 100
            const bgMap = {
              aesthetics:   'bg-purple-500', tone: 'bg-blue-500', pacing: 'bg-yellow-500',
              emotion:      'bg-red-500',    values: 'bg-amber-500', visual: 'bg-green-500',
              storytelling: 'bg-orange-500',
            }
            return <div key={cat.value} className={`h-full ${bgMap[cat.value] || 'bg-gray-500'}`} style={{ width: `${pct}%`, minWidth: '2px' }} />
          })}
        </div>
      </Tooltip>
    </div>
  )
}

// ─── RAG Semantic Search Panel ────────────────────────────────────────────────
function RagQueryPanel({ filterUniverse }) {
  const [query,   setQuery]   = useState('')
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)

  const search = async () => {
    if (!query.trim()) return
    setLoading(true)
    try {
      const params = {}
      if (filterUniverse) params.universe_id = parseInt(filterUniverse)
      const r = await founderVoiceApi.queryVoice(query.trim(), params)
      setResults(r.data || [])
    } catch { toast.error('Lỗi RAG search') }
    finally { setLoading(false) }
  }

  return (
    <div className="border-t border-gray-800 p-3 flex-shrink-0">
      <div className="flex items-center gap-1.5 mb-2">
        <Sparkles size={11} className="text-purple-400" />
        <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">RAG Semantic Search</p>
        <Tooltip text="Tìm kiếm ngữ nghĩa (vector similarity) bằng AI — nhập mô tả kịch bản, AI tìm các triết lý Founder phù hợp nhất để inject vào Orchestrator. Kết quả dùng để preview trước khi chạy Engine." position="top" maxWidth={320}>
          <Info size={10} className="text-gray-600 cursor-help" />
        </Tooltip>
      </div>
      <div className="flex gap-2 sm:gap-3 md:gap-4 mb-2">
        <Tooltip text="Nhập mô tả kịch bản, cảnh quay, hoặc cảm xúc — AI dùng vector similarity để tìm triết lý liên quan nhất (Enter để tìm)" position="top" maxWidth={310} className="flex-1">
          <input
            value={query} onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && search()}
            placeholder="VD: cảnh chia tay cần cảm xúc gì?"
            className={`${INPUT} text-xs py-1.5`}
          />
        </Tooltip>
        <Tooltip text="Chạy tìm kiếm AI (vector similarity trong ChromaDB)" position="left" maxWidth={220}>
          <button onClick={search} disabled={loading || !query.trim()} className={`${BTN_PRIMARY} px-2.5 py-1.5`}>
            {loading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
          </button>
        </Tooltip>
        {results !== null && (
          <Tooltip text="Xóa kết quả tìm kiếm" position="left" maxWidth={160}>
            <button onClick={() => { setResults(null); setQuery('') }} className={ICON_BTN}><X size={12} /></button>
          </Tooltip>
        )}
      </div>
      {results !== null && (
        <div className="space-y-1.5 max-h-40 overflow-y-auto">
          {results.length === 0 ? (
            <p className="text-[11px] text-gray-600 text-center py-2">Không tìm thấy triết lý phù hợp</p>
          ) : results.map((r, i) => {
            const meta = catMeta(r.category)
            const Icon = meta.icon
            return (
              <div key={i} className={`p-2 rounded-lg ${meta.bg} border ${meta.border}`}>
                <div className="flex items-center gap-1.5 mb-0.5">
                  <Icon size={9} className={meta.color} />
                  <span className="text-[10px] font-semibold text-white truncate min-w-0 flex-1">{r.title}</span>
                  <span className="text-[9px] text-gray-600 ml-auto">×{r.weight}</span>
                </div>
                <p className="text-[10px] text-gray-500 pl-3.5 leading-relaxed line-clamp-2 break-words">{r.content}</p>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Quick Add Panel (right panel Tab 2) ─────────────────────────────────────
function QuickAddPanel({ onSaved, universes }) {
  const [saving, setSaving]   = useState(false)
  const [universeId, setUni]  = useState('')

  const handleSave = async (data) => {
    setSaving(true)
    try {
      await founderVoiceApi.createEntry({ ...data, universe_id: universeId ? parseInt(universeId) : null })
      toast.success('Đã thêm vào Voice Journal!')
      onSaved()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi khi thêm') }
    finally { setSaving(false) }
  }

  return (
    <div className="p-3 flex-1 overflow-y-auto min-h-0">
      <div className="mb-3">
        <Tooltip text="Gắn entry vào vũ trụ cụ thể hoặc để áp dụng toàn cầu — tất cả vũ trụ đều nhận triết lý này" position="top" maxWidth={270} className="w-full">
          <label className={LABEL}>Vũ trụ áp dụng</label>
        </Tooltip>
        <select value={universeId} onChange={e => setUni(e.target.value)} className={SELECT_LG}>
          <option value="">🌐 Toàn cầu</option>
          {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </div>
      <EntryForm onSave={handleSave} onCancel={() => {}} saveLabel="Thêm vào Journal" saving={saving} />
    </div>
  )
}

// ─── VoiceBot ─────────────────────────────────────────────────────────────────
function VoiceBot({ onSaved, universes }) {
  const [messages, setMessages] = useState([{
    role: 'assistant',
    content: `Tao là VoiceBot — tao lưu lại triết lý thẩm mỹ của mày.\n\nKhông phải luật, không phải công thức — chỉ là "mày thấy cái gì đẹp, cái gì dở và tại sao".\n\nThử nói thật với tao một điều mày tin vào trong sáng tác.`,
  }])
  const [input,   setInput]   = useState('')
  const [loading, setLoading] = useState(false)
  const [draft,   setDraft]   = useState(null)
  const [selUni,  setSelUni]  = useState('')
  const bottomRef             = useRef(null)

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading, draft])

  const send = async () => {
    if (!input.trim() || loading) return
    const userMsg = input.trim()
    setInput('')
    setMessages(p => [...p, { role: 'user', content: userMsg }])
    setLoading(true)
    try {
      const r = await founderVoiceApi.chatbotParse({ observation: userMsg })
      const d = r.data
      setDraft(d.draft)
      const catLabel = catMeta(d.draft.category)?.label || d.draft.category
      setMessages(p => [...p, {
        role: 'assistant',
        content: `Tao capture được:\n\n**[${catLabel}]** ${d.draft.title}\n"${d.draft.content}"${d.draft.reasoning ? `\n\n→ Vì: ${d.draft.reasoning}` : ''}${d.draft.example ? `\n→ Ví dụ tốt: ${d.draft.example}` : ''}${d.draft.anti_example ? `\n→ Tránh: ${d.draft.anti_example}` : ''}\n\nChỉnh sửa bên dưới nếu cần, rồi lưu vào Voice Journal.`,
      }])
    } catch { toast.error('VoiceBot lỗi — hãy thử lại') }
    finally { setLoading(false) }
  }

  const confirm = async () => {
    if (!draft) return
    setLoading(true)
    try {
      await founderVoiceApi.chatbotConfirm({ draft, universe_id: selUni ? parseInt(selUni) : null })
      toast.success('Đã lưu vào Voice Journal!')
      setDraft(null)
      setSelUni('')
      setMessages(p => [...p, { role: 'assistant', content: '✅ Lưu rồi. Triết lý này sẽ theo Agent trong mỗi tập. Mày có muốn chia sẻ thêm gì không?' }])
      onSaved?.()
    } catch { toast.error('Lưu thất bại') }
    finally { setLoading(false) }
  }

  const clearChat = () => {
    setMessages([{ role: 'assistant', content: 'Bắt đầu lại — chia sẻ một điều mày tin vào trong sáng tác.' }])
    setDraft(null)
    setInput('')
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3 min-h-0">
        {messages.map((m, i) => (
          <div key={i} className={`flex gap-2 sm:gap-3 md:gap-4 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${m.role === 'user' ? 'bg-purple-500/20' : 'bg-gray-800'}`}>
              {m.role === 'user' ? <User size={11} className="text-purple-400" /> : <Bot size={11} className="text-gray-500" />}
            </div>
            <div className={`rounded-xl p-2.5 text-xs leading-relaxed max-w-[85%] min-w-0 whitespace-pre-line break-words ${m.role === 'user' ? 'bg-purple-500/15 text-white' : 'bg-gray-900 text-gray-400'}`}>
              {m.content}
            </div>
          </div>
        ))}
        {loading && !draft && (
          <div className="flex gap-2 sm:gap-3 md:gap-4">
            <div className="w-6 h-6 rounded-full bg-gray-800 flex items-center justify-center flex-shrink-0">
              <Loader2 size={11} className="text-gray-500 animate-spin" />
            </div>
            <div className="bg-gray-900 rounded-xl p-2.5 text-xs text-gray-500 flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-gray-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 bg-gray-600 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-1.5 h-1.5 bg-gray-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Draft editor */}
      <AnimatePresence>
        {draft && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="mx-3 mb-2 p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 overflow-hidden flex-shrink-0"
          >
            <p className="text-[10px] font-bold text-purple-300 mb-2 flex items-center gap-1">
              <CheckCircle size={11} /> Draft — Chỉnh sửa trước khi lưu
            </p>
            <div className="space-y-2 sm:space-y-3 md:space-y-4 mb-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                <div>
                  <label className="text-[10px] text-gray-500 block mb-0.5">Danh mục</label>
                  <select className={SELECT + ' py-1 text-xs'} value={draft.category || 'aesthetics'}
                    onChange={e => setDraft(p => ({ ...p, category: e.target.value }))}>
                    {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-gray-500 block mb-0.5">Trọng số (1-10)</label>
                  <input type="number" min={1} max={10} className={INPUT + ' py-1 text-xs'}
                    value={draft.weight ?? 5} onChange={e => setDraft(p => ({ ...p, weight: parseInt(e.target.value) || 5 }))} />
                </div>
              </div>
              <div>
                <label className="text-[10px] text-gray-500 block mb-0.5">Tiêu đề</label>
                <input className={INPUT + ' py-1 text-xs'} value={draft.title || ''}
                  onChange={e => setDraft(p => ({ ...p, title: e.target.value }))} />
              </div>
              <div>
                <label className="text-[10px] text-gray-500 block mb-0.5">Nội dung</label>
                <textarea rows={2} className={TEXTAREA + ' py-1 text-xs'} value={draft.content || ''}
                  onChange={e => setDraft(p => ({ ...p, content: e.target.value }))} />
              </div>
              <div>
                <label className="text-[10px] text-gray-500 block mb-0.5">💡 Lý do</label>
                <input className={INPUT + ' py-1 text-xs'} value={draft.reasoning || ''}
                  onChange={e => setDraft(p => ({ ...p, reasoning: e.target.value }))} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                <div>
                  <label className="text-[10px] text-emerald-500/70 block mb-0.5">✅ Ví dụ tốt</label>
                  <input className={INPUT + ' py-1 text-xs'} value={draft.example || ''}
                    onChange={e => setDraft(p => ({ ...p, example: e.target.value }))} />
                </div>
                <div>
                  <label className="text-[10px] text-red-500/70 block mb-0.5">⛔ Tránh</label>
                  <input className={INPUT + ' py-1 text-xs'} value={draft.anti_example || ''}
                    onChange={e => setDraft(p => ({ ...p, anti_example: e.target.value }))} />
                </div>
              </div>
              <Tooltip text="Gắn vào vũ trụ cụ thể — hoặc để toàn cầu để mọi vũ trụ đều nhận triết lý này" position="top" maxWidth={270} className="w-full">
                <select className={SELECT + ' py-1 text-xs'} value={selUni} onChange={e => setSelUni(e.target.value)}>
                  <option value="">🌐 Toàn cầu (tất cả vũ trụ)</option>
                  {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </Tooltip>
            </div>
            <div className="flex gap-2 sm:gap-3 md:gap-4">
              <Tooltip text="Lưu triết lý đã capture vào Voice Journal — tự động index vào RAG ChromaDB" position="top" maxWidth={260} className="flex-1 w-full">
                <button onClick={confirm} disabled={loading} className={`${BTN_PRIMARY} text-xs px-3 py-1.5 w-full`}>
                  <CheckCircle size={11} /> {loading ? 'Đang lưu…' : 'Lưu vào Journal'}
                </button>
              </Tooltip>
              <Tooltip text="Bỏ draft — không lưu, AI có thể ghi lại nếu bạn mô tả lại" position="top" maxWidth={220}>
                <button onClick={() => setDraft(null)} className={ICON_BTN}><X size={12} /></button>
              </Tooltip>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Input area */}
      <div className="p-3 border-t border-gray-800 flex-shrink-0">
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <Tooltip text="Nói bất cứ điều gì bạn thấy đẹp hoặc dở trong sáng tạo — VoiceBot sẽ phân tích và capture thành triết lý có cấu trúc. Nhấn Enter để gửi, Shift+Enter xuống dòng." position="top" maxWidth={320} className="flex-1">
            <textarea
              value={input} onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), send())}
              placeholder="Nói thật — mày thấy cái gì đẹp/dở và tại sao? (Enter gửi)"
              className={INPUT + ' flex-1 resize-none text-xs'} rows={2}
            />
          </Tooltip>
          <div className="flex flex-col gap-1">
            <Tooltip text="Gửi để VoiceBot phân tích và capture triết lý (hoặc nhấn Enter)" position="left" maxWidth={240}>
              <button onClick={send} disabled={loading || !input.trim()} className={`${BTN_PRIMARY} px-2.5 py-2`}>
                <Send size={13} />
              </button>
            </Tooltip>
            <Tooltip text="Xóa lịch sử chat và bắt đầu cuộc hội thoại mới" position="left" maxWidth={220}>
              <button onClick={clearChat} className={ICON_BTN}><RotateCcw size={12} /></button>
            </Tooltip>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function FounderVoicePage() {
  const { user }                            = useAuth()
  const isAdmin                             = ['admin', 'superadmin', 'manager'].includes(user?.role)
  const [entries,        setEntries]        = useState([])
  const [loading,        setLoading]        = useState(true)
  const [universes,      setUniverses]      = useState([])
  const [activeCategory, setActiveCategory] = useState(null)
  const [filterUniverse, setFilterUniverse] = useState('')
  const [search,         setSearch]         = useState('')
  const [stats,          setStats]          = useState(null)
  const [reindexing,     setReindexing]     = useState(false)
  const [deleteTarget,   setDeleteTarget]   = useState(null)
  const [editTarget,     setEditTarget]     = useState(null)
  const [showAddModal,   setShowAddModal]   = useState(false)
  const [rightTab,       setRightTab]       = useState('bot') // 'bot' | 'add'
  const [showRightPanel, setShowRightPanel] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const [eRes, sRes, uRes] = await Promise.all([
        founderVoiceApi.listEntries({
          ...(activeCategory ? { category: activeCategory } : {}),
          ...(filterUniverse ? { universe_id: parseInt(filterUniverse) } : {}),
        }),
        founderVoiceApi.stats(),
        universeApi.listUniverses(),
      ])
      setEntries(eRes.data ?? [])
      setStats(sRes.data)
      const uList = uRes.data?.items ?? uRes.data ?? []
      setUniverses(Array.isArray(uList) ? uList : [])
    } catch { toast.error('Không thể tải Voice Journal') }
    finally { setLoading(false) }
  }, [activeCategory, filterUniverse])

  useEffect(() => { reload() }, [reload])

  const confirmDelete = async () => {
    const id = deleteTarget
    setDeleteTarget(null)
    try {
      await founderVoiceApi.deleteEntry(id)
      toast.success('Đã xóa')
      setEntries(p => p.filter(e => e.id !== id))
      reload() // refresh stats
    } catch { toast.error('Xóa thất bại') }
  }

  const handleReindex = async () => {
    setReindexing(true)
    try {
      const r = await founderVoiceApi.reindex()
      toast.success(`Đã reindex ${r.data?.indexed ?? '?'} entries vào ChromaDB!`)
    } catch { toast.error('Lỗi reindex') }
    finally { setReindexing(false) }
  }

  // Client-side search
  const sq = search.toLowerCase().trim()
  const filtered = sq
    ? entries.filter(e =>
        e.title?.toLowerCase().includes(sq) ||
        (e.content || '').toLowerCase().includes(sq) ||
        (e.reasoning || '').toLowerCase().includes(sq)
      )
    : entries

  // Group by category
  const byCategory = {}
  for (const e of filtered) {
    byCategory[e.category] = byCategory[e.category] || []
    byCategory[e.category].push(e)
  }

  const RIGHT_TABS = [
    { id: 'bot', label: 'VoiceBot',     icon: Bot,  tip: 'Chat với AI để capture triết lý từ ngôn ngữ tự nhiên — AI phân tích và tạo entry có cấu trúc tự động' },
    { id: 'add', label: 'Thêm Nhanh',   icon: Plus, tip: 'Điền form trực tiếp để thêm triết lý không cần qua chatbot — nhanh hơn khi bạn đã biết rõ muốn ghi gì' },
  ]

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* ── LEFT — Voice Journal ─────────────────────────────── */}
      <div className={`flex-1 flex flex-col overflow-hidden border-r border-gray-800 min-w-0 ${showRightPanel ? 'hidden lg:flex' : 'flex'}`}>

        {/* Header */}
        <div className="p-4 sm:p-5 pb-3 border-b border-gray-800 flex-shrink-0">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent flex items-center gap-2 sm:gap-3 md:gap-4">
                <Mic size={20} className="text-purple-400" /> Tiếng Nói Founder
              </h1>
              <p className="text-xs text-gray-500 mt-0.5">Triết lý thẩm mỹ — hồn của mày trong từng tập kịch bản</p>
            </div>
            <div className="flex gap-1 items-center">
              {isAdmin && (
                <>
                  <Tooltip text="Thêm triết lý mới bằng form trực tiếp (không qua chatbot) — nhập đầy đủ tiêu đề, lý do, ví dụ tốt và điều cần tránh" position="bottom" maxWidth={280}>
                    <button
                      onClick={() => setShowAddModal(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-300 text-xs font-medium transition-colors"
                    >
                      <Plus size={12} /> Thêm
                    </button>
                  </Tooltip>
                  <Tooltip text="Reindex toàn bộ Voice Journal vào ChromaDB — chạy sau khi import hàng loạt hoặc khi RAG search trả kết quả không chính xác. Có thể mất vài giây." position="bottom" maxWidth={320}>
                    <button onClick={handleReindex} disabled={reindexing} className={ICON_BTN}>
                      <RotateCcw size={13} className={reindexing ? 'animate-spin text-yellow-400' : ''} />
                    </button>
                  </Tooltip>
                </>
              )}
              <Tooltip text="Tải lại danh sách entries từ server — dùng khi có người khác vừa thêm triết lý mới" position="bottom" maxWidth={240}>
                <button onClick={reload} disabled={loading} className={ICON_BTN}>
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                </button>
              </Tooltip>
              <button
                onClick={() => setShowRightPanel(v => !v)}
                className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-300 transition-all"
              >
                <ChevronRight size={14} className={showRightPanel ? 'rotate-180' : ''} />
              </button>
            </div>
          </div>

          {/* Search */}
          <div className="relative mb-2">
            <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
            <Tooltip text="Tìm kiếm text thông thường trong tiêu đề, nội dung và lý do. Dùng RAG Search ở dưới để tìm kiếm bằng AI." position="bottom" maxWidth={280} className="w-full">
              <input
                className={INPUT_LG + ' pl-8 pr-8'}
                placeholder="Tìm theo tiêu đề, nội dung, lý do…"
                value={search} onChange={e => setSearch(e.target.value)}
              />
            </Tooltip>
            {search && (
              <Tooltip text="Xóa tìm kiếm" position="right" maxWidth={140}>
                <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-600 hover:text-white transition-colors">
                  <X size={12} />
                </button>
              </Tooltip>
            )}
          </div>

          {/* Universe filter */}
          <div className="mb-2">
            <Tooltip text="Lọc entries theo vũ trụ. Khi chọn một vũ trụ, sẽ hiển thị cả entries toàn cầu (global) + entries riêng của vũ trụ đó." position="bottom" maxWidth={280} className="w-full">
              <select className={SELECT_LG + ' text-sm'} value={filterUniverse} onChange={e => setFilterUniverse(e.target.value)}>
                <option value="">🌐 Tất cả vũ trụ</option>
                {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </Tooltip>
          </div>

          {/* Category filter chips */}
          <div className="flex flex-wrap gap-1.5">
            <Tooltip text="Hiển thị tất cả entries từ mọi danh mục" position="bottom" maxWidth={200}>
              <button
                onClick={() => setActiveCategory(null)}
                className={`text-xs px-3 py-1.5 rounded-full border transition-all ${!activeCategory ? 'border-gray-600 text-white bg-gray-800' : 'border-gray-700 text-gray-500 hover:text-gray-300'}`}
              >
                Tất cả {stats?.total ? `(${stats.total})` : ''}
              </button>
            </Tooltip>
            {CATEGORIES.map(cat => {
              const Icon = cat.icon
              const count = stats?.by_category?.[cat.value] || 0
              return (
                <Tooltip key={cat.value} text={`${cat.tip}${count > 0 ? ` — ${count} entries` : ' — chưa có entry'}`} position="bottom" maxWidth={240}>
                  <button
                    onClick={() => setActiveCategory(activeCategory === cat.value ? null : cat.value)}
                    className={`flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-full border transition-all ${activeCategory === cat.value ? `${cat.bg} border-gray-600 ${cat.color}` : 'border-gray-700 text-gray-500 hover:text-gray-300'}`}
                  >
                    <Icon size={10} /> {cat.label} {count > 0 && `(${count})`}
                  </button>
                </Tooltip>
              )
            })}
          </div>
        </div>

        {/* Stats bar */}
        <StatsBar stats={stats} />

        {/* Entry list */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 pb-5">
          {loading ? (
            <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 pt-2">
              {[1, 2, 3, 4, 5].map(i => <SkeletonCard key={i} />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20 text-gray-500 px-4">
              <Mic size={40} className="mx-auto mb-3 sm:mb-4 md:mb-5 opacity-20" />
              <p className="font-semibold text-sm break-words">
                {search ? `Không tìm thấy "${search}"` : 'Voice Journal còn trống.'}
              </p>
              {!search && (
                <p className="text-xs mt-1.5 text-gray-600">
                  {isAdmin ? 'Nói với VoiceBot hoặc nhấn "+ Thêm" để bắt đầu.' : 'Chưa có triết lý nào được ghi lại.'}
                </p>
              )}
            </div>
          ) : activeCategory ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-3 md:gap-4 pt-2">
              {filtered.map(e => (
                <VoiceEntryCard key={e.id} entry={e} isAdmin={isAdmin}
                  onDelete={id => setDeleteTarget(id)} onEdit={setEditTarget} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-6 pt-2">
              {CATEGORIES.map(cat => {
                const catEntries = byCategory[cat.value]
                if (!catEntries?.length) return null
                const Icon = cat.icon
                return (
                  <div key={cat.value}>
                    <Tooltip text={cat.tip} position="right" maxWidth={240}>
                      <div
                        className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-2 cursor-pointer"
                        onClick={() => setActiveCategory(cat.value)}
                      >
                        <Icon size={12} className={cat.color} />
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">{cat.label}</p>
                        <span className="text-[10px] bg-gray-800 rounded-full px-1.5 py-0.5 text-gray-500">{catEntries.length}</span>
                      </div>
                    </Tooltip>
                    <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
                      {catEntries.map(e => (
                        <VoiceEntryCard key={e.id} entry={e} isAdmin={isAdmin}
                          onDelete={id => setDeleteTarget(id)} onEdit={setEditTarget} />
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── RIGHT — VoiceBot / Quick Add + RAG ───────────────── */}
      <div className={`${showRightPanel ? 'flex' : 'hidden'} lg:flex w-full lg:w-[380px] lg:flex-shrink-0 flex-col overflow-hidden`}>

        {/* Tab switcher */}
        <div className="p-3 border-b border-gray-800 flex-shrink-0">
          <div className="flex gap-1 p-0.5 bg-gray-900 rounded-xl">
            {RIGHT_TABS.map(tab => {
              const Icon = tab.icon
              return (
                <Tooltip key={tab.id} text={tab.tip} position="bottom" maxWidth={270} className="flex-1">
                  <button
                    onClick={() => setRightTab(tab.id)}
                    className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                      rightTab === tab.id
                        ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow'
                        : 'text-gray-400 hover:text-white hover:bg-gray-800'
                    }`}
                  >
                    <Icon size={12} className="flex-shrink-0" /><span className="truncate">{tab.label}</span>
                  </button>
                </Tooltip>
              )
            })}
          </div>
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-hidden flex flex-col min-h-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={rightTab}
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.15 }}
              className="flex-1 flex flex-col overflow-hidden min-h-0"
            >
              {rightTab === 'bot'
                ? <VoiceBot onSaved={reload} universes={universes} />
                : <QuickAddPanel onSaved={() => { reload(); setRightTab('bot') }} universes={universes} />
              }
            </motion.div>
          </AnimatePresence>
        </div>

        {/* RAG Semantic Search (always visible at bottom of right panel) */}
        <RagQueryPanel filterUniverse={filterUniverse} />
      </div>

      {/* ── Modals ───────────────────────────────────────────── */}
      <AnimatePresence>
        {showAddModal && (
          <AddModal
            onClose={() => setShowAddModal(false)}
            onSaved={() => { setShowAddModal(false); reload() }}
            universes={universes}
          />
        )}
        {editTarget && (
          <EditModal
            entry={editTarget}
            onClose={() => setEditTarget(null)}
            onSaved={() => { setEditTarget(null); reload() }}
          />
        )}
        {deleteTarget && (
          <ConfirmModal
            title="Xóa Voice Entry?"
            message="Entry triết lý này sẽ bị xóa vĩnh viễn khỏi Voice Journal và ChromaDB RAG index. Thao tác không thể hoàn tác."
            onConfirm={confirmDelete}
            onCancel={() => setDeleteTarget(null)}
            confirmLabel="Xóa entry"
          />
        )}
      </AnimatePresence>
    </div>
  )
}


