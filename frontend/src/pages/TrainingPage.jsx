/**
 * TrainingPage — Chatbot Huấn Luyện (/training)
 * 3-phase pipeline: Thu thập (Pha 1) → Trích xuất (Pha 2) → Lưu DB (Pha 3)
 * + Style Bank (visual/audio/narrative/transition/branding style entries)
 * + Rules Bank (Bộ Luật Máu — viral rules AI phải tuân theo)
 */
import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  BrainCircuit, Send, Image as ImageIcon, CheckCircle, XCircle,
  Plus, Trash2, RefreshCw, Palette, Sparkles, MessageSquare,
  Search, Edit2, Save, X, BookOpen, AlertCircle,
  Clock, Globe, Target, Zap, Users, Copy, Check, Filter,
  Eye, Info, Gavel, Menu,
} from 'lucide-react'
import { trainingApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import ReactMarkdown from 'react-markdown'
import { asStringArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, TEXTAREA, BTN_PRIMARY, BTN_GHOST, LABEL } from '@/lib/uiTokens'

// ── Constants ─────────────────────────────────────────────────────────────────
const PHASE_META = {
  collecting: { label: 'Pha 1 — Thu thập',   color: 'text-blue-400 bg-blue-500/10 border border-blue-500/20',         dot: 'bg-blue-400'    },
  extracted:  { label: 'Pha 2 — Trích xuất',  color: 'text-yellow-400 bg-yellow-500/10 border border-yellow-500/20',   dot: 'bg-yellow-400'  },
  confirmed:  { label: 'Pha 3 — Đã lưu',      color: 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20', dot: 'bg-emerald-400' },
  discarded:  { label: 'Đã bỏ qua',            color: 'text-gray-500 bg-gray-500/10 border border-gray-700',            dot: 'bg-gray-600'    },
}

const CAT_META = {
  visual:     { color: 'text-purple-400 bg-purple-500/10', label: 'Visual',     tip: 'Phong cách hình ảnh: màu sắc, font, layout, ánh sáng, bố cục khung hình' },
  audio:      { color: 'text-blue-400 bg-blue-500/10',     label: 'Audio',      tip: 'Âm thanh: nhạc nền, giọng đọc, hiệu ứng, BPM, tonality' },
  narrative:  { color: 'text-yellow-400 bg-yellow-500/10', label: 'Narrative',  tip: 'Lối kể chuyện: POV, cách dẫn dắt, cấu trúc nội dung, cảm xúc chủ đạo' },
  transition: { color: 'text-cyan-400 bg-cyan-500/10',     label: 'Transition', tip: 'Chuyển cảnh: J-cut, L-cut, tốc độ cắt, hiệu ứng chuyển tiếp' },
  branding:   { color: 'text-pink-400 bg-pink-500/10',     label: 'Branding',   tip: 'Nhận diện thương hiệu: logo, watermark, CTA, màu nhận diện' },
}

const RULE_CAT_META = {
  hook:       { color: 'text-red-400 bg-red-500/10',       label: 'Hook',       tip: '3–5 giây đầu video — phải gây sốc/tò mò đủ để giữ chân người xem' },
  retention:  { color: 'text-orange-400 bg-orange-500/10', label: 'Retention',  tip: 'Kỹ thuật kéo người xem đến hết video — cliffhanger, callback, pattern interrupt' },
  pacing:     { color: 'text-yellow-400 bg-yellow-500/10', label: 'Pacing',     tip: 'Tốc độ kể chuyện: khi nào cắt, khi nào dừng, nhịp điệu cảm xúc' },
  visual:     { color: 'text-purple-400 bg-purple-500/10', label: 'Visual',     tip: 'Quy tắc hình ảnh: màu, ánh sáng, bố cục, chuyển động camera' },
  audio:      { color: 'text-blue-400 bg-blue-500/10',     label: 'Audio',      tip: 'Quy tắc âm thanh: nhạc, giọng đọc, hiệu ứng âm thanh nhấn mạnh' },
  structure:  { color: 'text-cyan-400 bg-cyan-500/10',     label: 'Structure',  tip: 'Cấu trúc kịch bản: act breaks, cliffhanger vị trí nào, kết thúc thế nào' },
  engagement: { color: 'text-green-400 bg-green-500/10',   label: 'Engagement', tip: 'Tương tác: CTA, câu hỏi kích thích comment, call-to-follow' },
}

const FILTER_OPTS = [
  { value: '',           label: 'Tất cả sessions'    },
  { value: 'collecting', label: 'Pha 1 — Thu thập'   },
  { value: 'extracted',  label: 'Pha 2 — Trích xuất' },
  { value: 'confirmed',  label: 'Pha 3 — Đã lưu'     },
  { value: 'discarded',  label: 'Đã bỏ qua'           },
]

// ── Tooltip ───────────────────────────────────────────────────────────────────

// ── Confirm Modal ─────────────────────────────────────────────────────────────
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
        initial={{ opacity: 0, scale: 0.94, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 8 }}
        className="w-full max-w-sm rounded-2xl border border-gray-700 bg-gray-950 p-6 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 mb-2 sm:mb-4 md:mb-5">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${danger ? 'bg-red-500/15' : 'bg-amber-500/15'}`}>
            <AlertCircle size={18} className={danger ? 'text-red-400' : 'text-amber-400'} />
          </div>
          <div>
            <h3 className="font-bold text-white text-sm">{title}</h3>
            {message && <p className="text-xs text-gray-400 mt-1 leading-relaxed break-words">{message}</p>}
          </div>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4 justify-end">
          <button onClick={onCancel} className={BTN_GHOST}>Hủy</button>
          <button
            onClick={onConfirm}
            className={`${BTN_PRIMARY} ${danger ? 'from-red-600 to-red-700 hover:from-red-500 hover:to-red-600' : ''}`}
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ── Copy Button ───────────────────────────────────────────────────────────────
function CopyBtn({ text }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <Tooltip text={copied ? 'Đã sao chép!' : 'Sao chép nội dung tin nhắn'}>
      <button onClick={copy} className="p-2 rounded-lg text-gray-600 hover:text-white hover:bg-gray-700 transition-all">
        {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
      </button>
    </Tooltip>
  )
}

// ── Phase Stepper ─────────────────────────────────────────────────────────────
const STEPS = [
  { key: 'collecting', n: 1, label: 'Thu thập',   sub: 'Kể ý tưởng tự do — AI hỏi khai thác liên tục cho đến khi đủ thông tin để trích xuất',  Icon: MessageSquare },
  { key: 'extracted',  n: 2, label: 'Trích xuất',  sub: 'AI tự động phân tích cuộc hội thoại → JSON có cấu trúc: luật, style, nhân vật, vũ trụ', Icon: Sparkles      },
  { key: 'confirmed',  n: 3, label: 'Lưu vào DB',  sub: 'Founder duyệt và xác nhận — dữ liệu được ghi vĩnh viễn, AI áp dụng từ lần sau',         Icon: CheckCircle   },
]
const PHASE_ORDER = { collecting: 0, extracted: 1, confirmed: 2, discarded: 1 }

function PhaseStepper({ phase }) {
  const cur = PHASE_ORDER[phase] ?? 0
  return (
    <div className="flex items-center px-5 py-3 border-b border-gray-800/80 bg-gray-950/50 flex-shrink-0">
      {STEPS.map((s, i) => {
        const done   = cur > i
        const active = cur === i && phase !== 'discarded'
        const Icon   = s.Icon
        return (
          <div key={s.key} className="flex items-center flex-1 min-w-0">
            <Tooltip text={s.sub} position="bottom" maxWidth={280}>
              <div className="flex items-center gap-2 sm:gap-3 md:gap-4 cursor-default flex-shrink-0">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 border-2 transition-all
                  ${done   ? 'bg-emerald-500 border-emerald-500 text-white'
                  : active ? 'bg-violet-500 border-violet-400 text-white shadow-lg shadow-violet-500/30'
                           : 'bg-gray-900 border-gray-700 text-gray-600'}`}>
                  {done ? <Check size={13} /> : <Icon size={12} />}
                </div>
                <div className="hidden sm:block">
                  <p className={`text-xs font-semibold ${active ? 'text-white' : done ? 'text-emerald-400' : 'text-gray-600'}`}>{s.label}</p>
                </div>
              </div>
            </Tooltip>
            {i < STEPS.length - 1 && (
              <div className={`flex-1 h-px mx-3 transition-colors ${done ? 'bg-emerald-500/50' : 'bg-gray-800'}`} />
            )}
          </div>
        )
      })}
      {phase === 'discarded' && (
        <span className="ml-4 text-xs text-gray-600 flex items-center gap-1 flex-shrink-0">
          <XCircle size={12} /> Đã bỏ qua
        </span>
      )}
    </div>
  )
}

// ── Chat Bubble ───────────────────────────────────────────────────────────────
function Bubble({ msg }) {
  const isUser = msg.role === 'user'
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex gap-2.5 group ${isUser ? 'flex-row-reverse' : ''}`}
    >
      <div className={`w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center text-[11px] font-bold mt-1
        ${isUser ? 'bg-violet-500/30 text-violet-300' : 'bg-yellow-500/20 text-yellow-300'}`}>
        {isUser ? 'M' : 'AI'}
      </div>
      <div className={`max-w-[78%] min-w-0 relative ${isUser ? 'items-end' : 'items-start'} flex flex-col`}>
        {msg.image_path && (
          <div className="mb-1.5 text-xs text-gray-500 flex items-center gap-1 bg-gray-800 px-2 py-1 rounded-lg">
            <ImageIcon size={11} className="text-violet-400" />
            <span>Ảnh đính kèm</span>
          </div>
        )}
        <div className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words
          ${isUser
            ? 'bg-violet-500/15 text-gray-200 rounded-tr-sm border border-violet-500/20'
            : 'bg-gray-800/60 text-gray-200 rounded-tl-sm border border-gray-700/50'}`}>
          <ReactMarkdown components={{
            p: ({ children }) => <span>{children}</span>,
            strong: ({ children }) => <strong className="text-white font-semibold">{children}</strong>,
          }}>
            {msg.content}
          </ReactMarkdown>
          {msg.is_extraction_trigger && (
            <span className="ml-2 text-[10px] text-yellow-400 bg-yellow-500/10 px-1.5 py-0.5 rounded-full">⚡ kích hoạt trích xuất</span>
          )}
        </div>
        <div className={`flex items-center gap-2 sm:gap-3 md:gap-4 mt-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity ${isUser ? 'flex-row-reverse' : ''}`}>
          {msg.created_at && (
            <span className="text-[10px] text-gray-700">
              {new Date(msg.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          <CopyBtn text={msg.content} />
        </div>
      </div>
    </motion.div>
  )
}

// ── Session Sidebar ───────────────────────────────────────────────────────────
function SessionSidebar({ sessions, activeId, onSelect, onCreate, onDelete, loading, filter, onFilter, search, onSearch, isAdmin }) {
  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-gray-800/80 space-y-2 sm:space-y-3 md:space-y-4 flex-shrink-0">
        <Tooltip
          text="Tạo cuộc hội thoại huấn luyện mới — AI sẽ hỏi khai thác ý tưởng rồi tự động trích xuất thành Luật Máu, Lore và Style"
          position="right" maxWidth={260}
        >
          <button onClick={onCreate} className={`${BTN_PRIMARY} text-xs w-full py-2`}>
            <Plus size={13} /> Session mới
          </button>
        </Tooltip>
        <div className="relative">
          <Search size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-600" />
          <input
            placeholder="Tìm session..."
            value={search}
            onChange={e => onSearch(e.target.value)}
            className="w-full pl-7 pr-3 py-1.5 min-h-[40px] bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors"
          />
        </div>
        <div className="relative">
          <Filter size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-600 pointer-events-none" />
          <select
            value={filter}
            onChange={e => onFilter(e.target.value)}
            className="w-full pl-7 pr-3 py-1.5 min-h-[40px] bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 focus:outline-none focus:border-violet-500/50 transition-colors appearance-none"
          >
            {FILTER_OPTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {loading && (
          <div className="space-y-2 sm:space-y-3 md:space-y-4 p-1">
            {[1, 2, 3].map(i => <div key={i} className="h-14 bg-gray-800 rounded-xl animate-pulse" />)}
          </div>
        )}
        {!loading && sessions.length === 0 && (
          <div className="text-center py-8 text-gray-600">
            <BrainCircuit size={28} className="mx-auto mb-2 opacity-30" />
            <p className="text-xs">Chưa có session nào</p>
          </div>
        )}
        {sessions.map(s => {
          const pm = PHASE_META[s.status] || PHASE_META.collecting
          return (
            <div
              key={s.id}
              onClick={() => onSelect(s.id)}
              className={`group/item relative rounded-xl px-3 py-2.5 cursor-pointer transition-all
                ${activeId === s.id
                  ? 'bg-violet-500/15 border border-violet-500/30'
                  : 'hover:bg-gray-800/60 border border-transparent hover:border-gray-700/50'}`}
            >
              <div className="flex items-start justify-between gap-1">
                <p className="text-xs font-medium text-gray-200 truncate pr-1 flex-1 min-w-0 leading-snug">
                  {s.title || `Session #${s.id}`}
                </p>
                {isAdmin && (
                <Tooltip text="Xóa session vĩnh viễn (cần quyền admin)" position="right">
                  <button
                    onClick={e => { e.stopPropagation(); onDelete(s) }}
                    className="opacity-100 lg:opacity-0 lg:group-hover/item:opacity-100 p-1.5 rounded text-red-400 hover:text-red-300 flex-shrink-0 transition-all"
                  >
                    <Trash2 size={11} />
                  </button>
                </Tooltip>
                )}
              </div>
              <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mt-1.5 flex-wrap">
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${pm.color}`}>
                  {pm.label}
                </span>
                {s.message_count > 0 && (
                  <span className="text-[10px] text-gray-600 flex items-center gap-0.5">
                    <MessageSquare size={9} /> {s.message_count}
                  </span>
                )}
                {s.created_at && (
                  <span className="text-[10px] text-gray-700 flex items-center gap-0.5 ml-auto">
                    <Clock size={9} />
                    {new Date(s.created_at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Extraction Review (Pha 2 result) ──────────────────────────────────────────
function ExtractionReview({ extractedJson, onConfirm, onDiscard, universes, loading }) {
  const [selUniverse, setSelUniverse] = useState('')
  const [reviewTab,   setReviewTab]   = useState('overview')
  const [showRaw,     setShowRaw]     = useState(false)

  const j      = extractedJson || {}
  const rules  = j.viral_rules || []
  const styles = j.styles      || []
  const chars  = j.characters  || []
  const u      = j.universe    || {}

  const RTABS = [
    { key: 'overview',   label: 'Tổng quan', count: null          },
    { key: 'rules',      label: 'Luật',      count: rules.length  },
    { key: 'styles',     label: 'Style',     count: styles.length },
    { key: 'characters', label: 'Nhân vật',  count: chars.length  },
  ]

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-4 mb-3 sm:mb-4 md:mb-5 rounded-2xl border border-yellow-500/25 bg-yellow-500/4 overflow-hidden"
    >
      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 px-4 py-3 border-b border-yellow-500/15">
        <Sparkles size={15} className="text-yellow-400" />
        <h3 className="font-bold text-yellow-300 text-sm flex-1">Pha 2 — Kết quả trích xuất AI</h3>
        <Tooltip text="Xem dữ liệu JSON thô mà AI trích xuất được từ cuộc hội thoại">
          <button
            onClick={() => setShowRaw(v => !v)}
            className="p-2 rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-all flex items-center gap-1 text-xs"
          >
            <Eye size={11} /> {showRaw ? 'Ẩn JSON' : 'Raw JSON'}
          </button>
        </Tooltip>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 px-4 pt-3 overflow-x-auto">
        {RTABS.map(t => (
          <button key={t.key} onClick={() => setReviewTab(t.key)}
            className={`text-xs px-3 py-1.5 rounded-t-lg font-medium transition-colors flex items-center gap-1 flex-shrink-0 whitespace-nowrap
              ${reviewTab === t.key ? 'bg-yellow-500/15 text-yellow-300 border-b-2 border-yellow-400' : 'text-gray-500 hover:text-gray-300'}`}
          >
            {t.label}
            {t.count !== null && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full ml-1 ${t.count > 0 ? 'bg-yellow-500/20 text-yellow-400' : 'bg-gray-800 text-gray-600'}`}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="p-4">
        {showRaw && (
          <div className="mb-3 sm:mb-4 md:mb-5 rounded-xl bg-black/50 border border-gray-800 overflow-auto max-h-48">
            <pre className="text-[11px] text-emerald-300 p-3 font-mono">{JSON.stringify(extractedJson, null, 2)}</pre>
          </div>
        )}

        {/* Overview */}
        {reviewTab === 'overview' && (
          <div className="space-y-3">
            {u.name && (
              <div className="bg-gray-900/60 rounded-xl p-3 border border-gray-800">
                <p className="text-xs text-gray-500 mb-1">Vũ trụ được tạo mới</p>
                <p className="font-bold text-white break-words">{u.name}</p>
                {u.genre && <p className="text-xs text-gray-500 mt-1 break-words">{u.genre} · {u.target_platform || '?'}</p>}
                {u.lore_bible && <p className="text-xs text-gray-400 mt-1.5 line-clamp-3">{u.lore_bible}</p>}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
              {[
                { icon: Zap,    label: 'Bộ Luật Máu',  count: rules.length,  color: 'text-red-400',    tip: 'Luật viral được trích xuất — AI áp dụng khi tạo kịch bản'    },
                { icon: Palette,label: 'Style entries', count: styles.length, color: 'text-purple-400', tip: 'Style entries — phong cách âm thanh, hình ảnh, lối kể chuyện' },
                { icon: Users,  label: 'Nhân vật',      count: chars.length,  color: 'text-blue-400',   tip: 'Nhân vật được thêm vào thư viện lore của vũ trụ'             },
              ].map(item => (
                <Tooltip key={item.label} text={item.tip}>
                  <div className="bg-gray-900/60 rounded-xl p-3 text-center border border-gray-800 cursor-default w-full">
                    <item.icon size={18} className={`mx-auto mb-1 ${item.color}`} />
                    <p className="text-xl font-bold text-white">{item.count}</p>
                    <p className="text-[10px] text-gray-500">{item.label}</p>
                  </div>
                </Tooltip>
              ))}
            </div>
            {j.extraction_notes && j.extraction_notes !== 'null' && (
              <div className="flex items-start gap-2 sm:gap-3 md:gap-4 bg-yellow-500/8 rounded-xl p-3 border border-yellow-500/15">
                <AlertCircle size={13} className="text-yellow-400 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-yellow-300 min-w-0 break-words">{j.extraction_notes}</p>
              </div>
            )}
          </div>
        )}

        {/* Rules */}
        {reviewTab === 'rules' && (
          <div className="space-y-2 sm:space-y-3 md:space-y-4">
            {rules.length === 0 && <p className="text-gray-600 text-xs text-center py-4">Không có luật nào được trích xuất</p>}
            {rules.map((r, i) => {
              const rm = RULE_CAT_META[r.category] || {}
              return (
                <div key={i} className="bg-gray-900/60 rounded-xl p-3 border border-gray-800">
                  <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-1.5 flex-wrap">
                    <Tooltip text={rm.tip}><span className={`text-[10px] px-2 py-0.5 rounded-full font-bold cursor-default ${rm.color || 'text-gray-400 bg-gray-700'}`}>{r.category?.toUpperCase()}</span></Tooltip>
                    {r.is_mandatory && (
                      <Tooltip text="Luật bắt buộc — AI luôn áp dụng trong mọi kịch bản, không có ngoại lệ">
                        <span className="text-[10px] px-2 py-0.5 rounded-full text-red-400 bg-red-500/10 font-bold border border-red-500/20 cursor-default">BẮT BUỘC</span>
                      </Tooltip>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-white break-words">{r.title}</p>
                  <p className="text-xs text-gray-400 mt-0.5 break-words">{r.description}</p>
                </div>
              )
            })}
          </div>
        )}

        {/* Styles */}
        {reviewTab === 'styles' && (
          <div className="space-y-2 sm:space-y-3 md:space-y-4">
            {styles.length === 0 && <p className="text-gray-600 text-xs text-center py-4">Không có style entry nào</p>}
            {styles.map((s, i) => {
              const cm = CAT_META[s.category] || {}
              return (
                <div key={i} className="bg-gray-900/60 rounded-xl p-3 border border-gray-800 flex items-start gap-2 sm:gap-3 md:gap-4">
                  <Tooltip text={cm.tip}>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold flex-shrink-0 cursor-default ${cm.color || 'text-gray-400 bg-gray-700'}`}>{s.category?.toUpperCase()}</span>
                  </Tooltip>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white break-words">{s.key}</p>
                    <p className="text-xs text-gray-400 mt-0.5 break-words">{s.value}</p>
                    {s.is_global && <span className="text-[10px] text-emerald-400">🌐 Global</span>}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Characters */}
        {reviewTab === 'characters' && (
          <div className="space-y-2 sm:space-y-3 md:space-y-4">
            {chars.length === 0 && <p className="text-gray-600 text-xs text-center py-4">Không có nhân vật nào</p>}
            {chars.map((c, i) => (
              <div key={i} className="bg-gray-900/60 rounded-xl p-3 border border-gray-800">
                <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-1.5 flex-wrap">
                  <p className="font-bold text-white text-sm min-w-0 break-words">{c.name}</p>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 capitalize border border-blue-500/20 flex-shrink-0">{c.role}</span>
                </div>
                {c.backstory   && <p className="text-xs text-gray-400 mb-1 break-words">{c.backstory}</p>}
                {c.catchphrase && <p className="text-xs text-violet-300 italic break-words">"{c.catchphrase}"</p>}
                {asStringArray(c.personality_traits).length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {c.personality_traits.map((t, ti) => (
                      <span key={ti} className="text-[10px] px-1.5 py-0.5 bg-gray-800 rounded-full text-gray-500 break-words">{t}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Confirm / Discard */}
        <div className="mt-4 pt-4 border-t border-yellow-500/15 space-y-3">
          <div>
            <label className={LABEL}>
              Lưu vào vũ trụ
              <Tooltip text="Chọn vũ trụ có sẵn để bổ sung thêm luật/style, hoặc để trống để AI tạo vũ trụ mới từ dữ liệu trích xuất" position="right" maxWidth={260}>
                <Info size={11} className="inline ml-1 text-gray-600 cursor-help" />
              </Tooltip>
            </label>
            <select className={INPUT} value={selUniverse} onChange={e => setSelUniverse(e.target.value)}>
              <option value="">✨ Tạo vũ trụ mới từ dữ liệu trích xuất</option>
              {universes.map(uu => <option key={uu.id} value={uu.id}>{uu.name}</option>)}
            </select>
          </div>
          <div className="flex gap-2 sm:gap-3 md:gap-4">
            <Tooltip text="Ghi toàn bộ luật, style, nhân vật và vũ trụ vào cơ sở dữ liệu — AI áp dụng ngay từ lần tạo kịch bản tiếp theo" position="top" maxWidth={300}>
              <button onClick={() => onConfirm(selUniverse || null)} disabled={loading} className={`${BTN_PRIMARY} flex-1`}>
                <CheckCircle size={14} /> {loading ? 'Đang lưu…' : 'Lưu vào DB'}
              </button>
            </Tooltip>
            <Tooltip text="Bỏ qua session này — không có dữ liệu nào được ghi vào hệ thống" position="top">
              <button onClick={onDiscard} disabled={loading} className={`${BTN_GHOST} text-red-400 hover:text-red-300 border-red-500/30`}>
                <XCircle size={14} /> Bỏ qua
              </button>
            </Tooltip>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

// ── Style Bank Tab ────────────────────────────────────────────────────────────
function StyleBankTab({ universes }) {
  const [filterUniverse, setFilterUniverse] = useState('')
  const [filterCat,      setFilterCat]      = useState('')
  const [search,         setSearch]         = useState('')
  const [styles,         setStyles]         = useState([])
  const [loading,        setLoading]        = useState(false)
  const [showAddForm,    setShowAddForm]    = useState(false)
  const [editingId,      setEditingId]      = useState(null)
  const [editValue,      setEditValue]      = useState('')
  const [editConf,       setEditConf]       = useState(100)
  const [addForm,        setAddForm]        = useState({ category: 'visual', key: '', value: '', is_global: false })
  const [savingAdd,      setSavingAdd]      = useState(false)
  const [deleteTarget,   setDeleteTarget]   = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await trainingApi.listStyles(filterUniverse || null)
      setStyles(r.data?.items ?? [])
    } catch {} finally { setLoading(false) }
  }, [filterUniverse])

  useEffect(() => { load() }, [load])

  const doDelete = async () => {
    try {
      await trainingApi.deleteStyle(deleteTarget.id)
      toast.success('Đã xóa style entry')
      setDeleteTarget(null)
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi xóa') }
  }

  const startEdit = (s) => { setEditingId(s.id); setEditValue(s.value); setEditConf(s.confidence) }
  const saveEdit  = async (id) => {
    try {
      await trainingApi.updateStyle(id, { value: editValue, confidence: editConf })
      toast.success('Đã cập nhật style')
      setEditingId(null)
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi') }
  }

  const addStyle = async () => {
    if (!addForm.key.trim() || !addForm.value.trim()) { toast.error('Điền đủ Key và Value'); return }
    setSavingAdd(true)
    try {
      await trainingApi.createStyle({
        category: addForm.category, key: addForm.key, value: addForm.value,
        is_global: addForm.is_global, universe_id: filterUniverse || undefined,
      })
      toast.success('Đã thêm style entry')
      setShowAddForm(false)
      setAddForm({ category: 'visual', key: '', value: '', is_global: false })
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi') }
    finally { setSavingAdd(false) }
  }

  const filtered = styles.filter(s => {
    if (filterCat && s.category !== filterCat) return false
    if (search) {
      const q = search.toLowerCase()
      return s.key.toLowerCase().includes(q) || s.value.toLowerCase().includes(q)
    }
    return true
  })

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Filter bar */}
      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 px-4 py-3 border-b border-gray-800/80 flex-shrink-0 flex-wrap">
        <div className="relative flex-1 min-w-[140px]">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-600" />
          <input placeholder="Tìm key / value…" value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 min-h-[40px] bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors" />
        </div>
        <Tooltip text="Lọc theo vũ trụ — xem style riêng của từng vũ trụ, hoặc xem tất cả">
          <select value={filterUniverse} onChange={e => setFilterUniverse(e.target.value)}
            className="px-2 py-1.5 min-h-[40px] bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 focus:outline-none focus:border-violet-500/50 transition-colors">
            <option value="">Tất cả vũ trụ</option>
            {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </Tooltip>
        <Tooltip text="Visual: màu/font · Audio: nhạc/giọng · Narrative: lối kể · Transition: chuyển cảnh · Branding: nhận diện" maxWidth={280}>
          <select value={filterCat} onChange={e => setFilterCat(e.target.value)}
            className="px-2 py-1.5 min-h-[40px] bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 focus:outline-none focus:border-violet-500/50 transition-colors">
            <option value="">Tất cả danh mục</option>
            {Object.entries(CAT_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </Tooltip>
        <Tooltip text="Làm mới danh sách style">
          <button onClick={load} className="p-2 rounded-lg border border-gray-700 text-gray-500 hover:text-white hover:bg-gray-800 transition-all">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
        <Tooltip text="Thêm thủ công một style entry vào Style Bank — không cần qua training session">
          <button onClick={() => setShowAddForm(v => !v)} className={`${BTN_PRIMARY} text-xs py-1.5 px-3`}>
            <Plus size={12} /> Thêm style
          </button>
        </Tooltip>
      </div>

      {/* Add form */}
      <AnimatePresence>
        {showAddForm && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-gray-800/80"
          >
            <div className="p-4 bg-gray-900/30 grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
              <div>
                <label className={LABEL}>
                  Danh mục
                  <Tooltip text="Visual: màu/font · Audio: nhạc/giọng · Narrative: lối kể · Transition: chuyển cảnh · Branding: logo/CTA" position="right" maxWidth={260}>
                    <Info size={10} className="inline ml-1 text-gray-600 cursor-help" />
                  </Tooltip>
                </label>
                <select value={addForm.category} onChange={e => setAddForm(f => ({...f, category: e.target.value}))} className={INPUT}>
                  {Object.entries(CAT_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
              <div>
                <label className={LABEL}>
                  Key
                  <Tooltip text="Tên định danh: background_music_style, primary_color, hook_duration_seconds..." position="right" maxWidth={260}>
                    <Info size={10} className="inline ml-1 text-gray-600 cursor-help" />
                  </Tooltip>
                </label>
                <input placeholder="vd: hook_visual_style" value={addForm.key}
                  onChange={e => setAddForm(f => ({...f, key: e.target.value}))} className={INPUT} />
              </div>
              <div className="md:col-span-2">
                <label className={LABEL}>
                  Value
                  <Tooltip text="Mô tả chi tiết — càng cụ thể AI càng áp dụng chính xác hơn" position="right">
                    <Info size={10} className="inline ml-1 text-gray-600 cursor-help" />
                  </Tooltip>
                </label>
                <textarea placeholder="vd: Lo-fi hip hop, BPM 85-95, không lời, có tiếng mưa nhẹ"
                  value={addForm.value} onChange={e => setAddForm(f => ({...f, value: e.target.value}))}
                  className={TEXTAREA} rows={2} />
              </div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
                <label className="flex items-center gap-2 sm:gap-3 md:gap-4 py-2 cursor-pointer">
                  <input type="checkbox" checked={addForm.is_global}
                    onChange={e => setAddForm(f => ({...f, is_global: e.target.checked}))}
                    className="rounded border-gray-600 bg-gray-800 text-violet-500" />
                  <span className="text-xs text-gray-400">
                    Áp dụng Global (tất cả vũ trụ)
                    <Tooltip text="Style Global được AI áp dụng cho mọi vũ trụ, không chỉ vũ trụ đang chọn" position="right">
                      <Info size={10} className="inline ml-1 text-gray-600 cursor-help" />
                    </Tooltip>
                  </span>
                </label>
              </div>
              <div className="flex gap-2 sm:gap-3 md:gap-4 justify-end">
                <button onClick={() => setShowAddForm(false)} className={BTN_GHOST}>Hủy</button>
                <button onClick={addStyle} disabled={savingAdd} className={`${BTN_PRIMARY} text-xs`}>
                  <Save size={12} /> {savingAdd ? 'Đang lưu…' : 'Lưu style'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stats */}
      <div className="px-4 py-2 flex items-center gap-3 flex-shrink-0 border-b border-gray-800/40">
        <p className="text-xs text-gray-600">{filtered.length} / {styles.length} entries</p>
        {filterCat && (
          <span className={`text-[10px] px-2 py-0.5 rounded-full ${CAT_META[filterCat]?.color}`}>
            {CAT_META[filterCat]?.label}
          </span>
        )}
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 pt-3">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            {[1,2,3,4,5,6].map(i => <div key={i} className="h-24 bg-gray-800 rounded-xl animate-pulse" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-gray-600">
            <Palette size={40} className="mx-auto mb-3 opacity-20" />
            <p className="text-sm font-medium">Chưa có style entry nào</p>
            <p className="text-xs mt-1 opacity-70">Xác nhận một training session hoặc thêm thủ công bên trên</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            {filtered.map(s => {
              const cm       = CAT_META[s.category] || {}
              const isEditing = editingId === s.id
              return (
                <motion.div key={s.id} layout
                  className="min-w-0 rounded-xl border border-gray-800 bg-gray-900/60 p-3 sm:p-4 md:p-5 flex flex-col gap-2 sm:gap-3 md:gap-4 group/card hover:border-gray-700 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
                    <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
                      <Tooltip text={cm.tip || cm.label}>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold cursor-default ${cm.color || 'text-gray-400 bg-gray-700'}`}>
                          {s.category?.toUpperCase()}
                        </span>
                      </Tooltip>
                      {s.is_global && (
                        <Tooltip text="Style Global — AI áp dụng cho tất cả vũ trụ">
                          <span className="text-[10px] px-2 py-0.5 rounded-full text-emerald-400 bg-emerald-500/10 flex items-center gap-0.5 cursor-default border border-emerald-500/20">
                            <Globe size={9} /> Global
                          </span>
                        </Tooltip>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 opacity-100 lg:opacity-0 lg:group-hover/card:opacity-100 transition-opacity">
                      {!isEditing ? (
                        <>
                          <Tooltip text="Chỉnh sửa value và độ tin cậy" position="left">
                            <button onClick={() => startEdit(s)} className="p-2 rounded-lg text-gray-500 hover:text-white hover:bg-gray-700 transition-all">
                              <Edit2 size={12} />
                            </button>
                          </Tooltip>
                          <Tooltip text="Xóa style entry này vĩnh viễn" position="left">
                            <button onClick={() => setDeleteTarget(s)} className="p-2 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-all">
                              <Trash2 size={12} />
                            </button>
                          </Tooltip>
                        </>
                      ) : (
                        <>
                          <Tooltip text="Lưu thay đổi" position="left">
                            <button onClick={() => saveEdit(s.id)} className="p-2 rounded-lg text-emerald-400 hover:bg-emerald-500/10 transition-all">
                              <Save size={12} />
                            </button>
                          </Tooltip>
                          <Tooltip text="Hủy chỉnh sửa" position="left">
                            <button onClick={() => setEditingId(null)} className="p-2 rounded-lg text-gray-500 hover:text-white hover:bg-gray-700 transition-all">
                              <X size={12} />
                            </button>
                          </Tooltip>
                        </>
                      )}
                    </div>
                  </div>

                  <p className="text-sm font-semibold text-white leading-snug break-words">{s.key}</p>

                  {isEditing ? (
                    <textarea value={editValue} onChange={e => setEditValue(e.target.value)}
                      className={`${TEXTAREA} text-xs`} rows={2} autoFocus />
                  ) : (
                    <p className="text-xs text-gray-400 leading-relaxed line-clamp-3">{s.value}</p>
                  )}

                  <div>
                    {isEditing ? (
                      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
                        <span className="text-[10px] text-gray-500">Độ tin cậy</span>
                        <input type="range" min="0" max="100" value={editConf}
                          onChange={e => setEditConf(+e.target.value)} className="flex-1 h-1 accent-violet-500" />
                        <span className="text-[10px] font-bold text-white w-8">{editConf}%</span>
                      </div>
                    ) : (
                      <Tooltip text={`Độ tin cậy ${s.confidence}% — AI bám theo style này ${s.confidence >= 80 ? 'rất chặt' : s.confidence >= 50 ? 'ở mức trung bình' : 'nhẹ nhàng'}`}>
                        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 cursor-default">
                          <div className="flex-1 h-1 bg-gray-800 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full transition-all ${s.confidence >= 80 ? 'bg-emerald-500' : s.confidence >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`}
                              style={{ width: `${s.confidence}%` }} />
                          </div>
                          <span className="text-[10px] text-gray-600 w-8 text-right">{s.confidence}%</span>
                        </div>
                      </Tooltip>
                    )}
                  </div>
                </motion.div>
              )
            })}
          </div>
        )}
      </div>

      <AnimatePresence>
        {deleteTarget && (
          <ConfirmModal
            title="Xóa style entry?"
            message={`"${deleteTarget.key}" sẽ bị xóa vĩnh viễn. AI sẽ không còn áp dụng style này nữa.`}
            confirmLabel="Xóa"
            onConfirm={doDelete}
            onCancel={() => setDeleteTarget(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ── Rules Bank Tab (NEW) ──────────────────────────────────────────────────────
function RulesBankTab() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [filterCat,    setFilterCat]    = useState('')
  const [search,       setSearch]       = useState('')
  const [rules,        setRules]        = useState([])
  const [loading,      setLoading]      = useState(false)
  const [showAdd,      setShowAdd]      = useState(false)
  const [editingId,    setEditingId]    = useState(null)
  const [editForm,     setEditForm]     = useState({})
  const [addForm,      setAddForm]      = useState({ category: 'hook', title: '', description: '', is_mandatory: false, priority: 5 })
  const [savingAdd,    setSavingAdd]    = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await universeApi.listRules()
      const items = r.data?.items ?? (Array.isArray(r.data) ? r.data : [])
      setRules(items)
    } catch {} finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const doDelete = async () => {
    try {
      await universeApi.deleteRule(deleteTarget.id)
      toast.success('Đã xóa luật')
      setDeleteTarget(null)
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi xóa') }
  }

  const startEdit = (r) => { setEditingId(r.id); setEditForm({ title: r.title, description: r.description || '', priority: r.priority ?? 5, is_active: r.is_active !== false }) }
  const saveEdit  = async () => {
    try {
      await universeApi.updateRule(editingId, editForm)
      toast.success('Đã cập nhật luật')
      setEditingId(null)
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi') }
  }

  const addRule = async () => {
    if (!addForm.title.trim()) { toast.error('Cần có tiêu đề luật'); return }
    setSavingAdd(true)
    try {
      await universeApi.createRule({
        category: addForm.category, title: addForm.title, description: addForm.description,
        // Backend không có cột is_mandatory riêng — "bắt buộc" được suy ra từ priority >= 8,
        // đúng convention đã dùng ở training_service.confirm_session (priority=10 khi is_mandatory).
        priority: addForm.is_mandatory ? 10 : addForm.priority, is_active: true,
      })
      toast.success('Đã thêm luật mới')
      setShowAdd(false)
      setAddForm({ category: 'hook', title: '', description: '', is_mandatory: false, priority: 5 })
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi') }
    finally { setSavingAdd(false) }
  }

  const filtered = rules.filter(r => {
    if (filterCat && r.category !== filterCat) return false
    if (search) {
      const q = search.toLowerCase()
      return r.title.toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q)
    }
    return true
  })

  const mandatoryCount = rules.filter(r => r.is_mandatory || r.priority >= 8).length
  const activeCount    = rules.filter(r => r.is_active !== false).length

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Filter bar */}
      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 px-4 py-3 border-b border-gray-800/80 flex-shrink-0 flex-wrap">
        <div className="relative flex-1 min-w-[140px]">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-600" />
          <input placeholder="Tìm luật…" value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 min-h-[40px] bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors" />
        </div>
        <Tooltip text="Hook: 3s đầu · Retention: giữ người xem · Pacing: nhịp điệu · Visual: hình ảnh · Audio: âm thanh · Structure: cấu trúc kịch bản · Engagement: tương tác" maxWidth={300}>
          <select value={filterCat} onChange={e => setFilterCat(e.target.value)}
            className="px-2 py-1.5 min-h-[40px] bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 focus:outline-none focus:border-violet-500/50 transition-colors">
            <option value="">Tất cả danh mục</option>
            {Object.entries(RULE_CAT_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </Tooltip>
        <Tooltip text="Làm mới danh sách luật">
          <button onClick={load} className="p-2 rounded-lg border border-gray-700 text-gray-500 hover:text-white hover:bg-gray-800 transition-all">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
        {isAdmin && (
        <Tooltip text="Thêm thủ công một luật mới vào Bộ Luật Máu — AI phải tuân theo khi tạo kịch bản (cần quyền admin)">
          <button onClick={() => setShowAdd(v => !v)} className={`${BTN_PRIMARY} text-xs py-1.5 px-3`}>
            <Plus size={12} /> Thêm luật
          </button>
        </Tooltip>
        )}
      </div>

      {/* Add form */}
      <AnimatePresence>
        {showAdd && isAdmin && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-gray-800/80"
          >
            <div className="p-4 bg-gray-900/30 grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
              <div>
                <label className={LABEL}>Danh mục</label>
                <select value={addForm.category} onChange={e => setAddForm(f => ({...f, category: e.target.value}))} className={INPUT}>
                  {Object.entries(RULE_CAT_META).map(([k, v]) => <option key={k} value={k}>{v.label} — {v.tip.slice(0, 40)}…</option>)}
                </select>
              </div>
              <div>
                <label className={LABEL}>
                  Ưu tiên (1–10)
                  <Tooltip text="1=thấp, 5=trung bình, 8+=bắt buộc. AI xử lý luật ưu tiên cao hơn trước khi có xung đột." position="right" maxWidth={240}>
                    <Info size={10} className="inline ml-1 text-gray-600 cursor-help" />
                  </Tooltip>
                </label>
                <input type="number" min="1" max="10" value={addForm.priority}
                  onChange={e => setAddForm(f => ({...f, priority: +e.target.value}))} className={INPUT} />
              </div>
              <div className="md:col-span-2">
                <label className={LABEL}>Tiêu đề luật</label>
                <input placeholder="vd: Hook bằng âm thanh bất ngờ trong 3 giây đầu"
                  value={addForm.title} onChange={e => setAddForm(f => ({...f, title: e.target.value}))} className={INPUT} />
              </div>
              <div className="md:col-span-2">
                <label className={LABEL}>Mô tả chi tiết</label>
                <textarea placeholder="Giải thích cụ thể luật này: khi nào áp dụng, ví dụ thực tế, lý do hiệu quả…"
                  value={addForm.description} onChange={e => setAddForm(f => ({...f, description: e.target.value}))}
                  className={TEXTAREA} rows={2} />
              </div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
                <label className="flex items-center gap-2 sm:gap-3 md:gap-4 py-2 cursor-pointer">
                  <input type="checkbox" checked={addForm.is_mandatory}
                    onChange={e => setAddForm(f => ({...f, is_mandatory: e.target.checked}))}
                    className="rounded border-gray-600 bg-gray-800 text-violet-500" />
                  <span className="text-xs text-gray-400">
                    Bắt buộc
                    <Tooltip text="Luật bắt buộc không thể tắt — AI phải áp dụng trong mọi kịch bản, không ngoại lệ" position="right">
                      <Info size={10} className="inline ml-1 text-gray-600 cursor-help" />
                    </Tooltip>
                  </span>
                </label>
              </div>
              <div className="flex gap-2 sm:gap-3 md:gap-4 justify-end">
                <button onClick={() => setShowAdd(false)} className={BTN_GHOST}>Hủy</button>
                <button onClick={addRule} disabled={savingAdd} className={`${BTN_PRIMARY} text-xs`}>
                  <Save size={12} /> {savingAdd ? 'Đang lưu…' : 'Lưu luật'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stats */}
      <div className="px-4 py-2 flex items-center gap-4 flex-shrink-0 border-b border-gray-800/40">
        <p className="text-xs text-gray-600">{filtered.length} / {rules.length} luật</p>
        <Tooltip text={`${activeCount} luật đang hoạt động — AI sẽ tham chiếu khi tạo kịch bản`}>
          <span className="text-xs text-emerald-500 cursor-default">{activeCount} active</span>
        </Tooltip>
        <Tooltip text={`${mandatoryCount} luật bắt buộc — không thể tắt, AI luôn áp dụng`}>
          <span className="text-xs text-red-400 cursor-default">{mandatoryCount} bắt buộc</span>
        </Tooltip>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 pt-3">
        {loading ? (
          <div className="space-y-2 sm:space-y-3 md:space-y-4">
            {[1,2,3,4].map(i => <div key={i} className="h-20 bg-gray-800 rounded-xl animate-pulse" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-gray-600">
            <Gavel size={40} className="mx-auto mb-3 opacity-20" />
            <p className="text-sm font-medium">Chưa có luật nào trong Bộ Luật Máu</p>
            <p className="text-xs mt-1 opacity-70">Xác nhận một training session hoặc thêm thủ công bên trên</p>
          </div>
        ) : (
          <div className="space-y-2 sm:space-y-3 md:space-y-4">
            {filtered.map(r => {
              const rm       = RULE_CAT_META[r.category] || {}
              const isEditing = editingId === r.id
              return (
                <motion.div key={r.id} layout
                  className={`rounded-xl border p-3 sm:p-4 md:p-5 group/rule transition-colors ${r.is_active !== false ? 'border-gray-800 bg-gray-900/60 hover:border-gray-700' : 'border-gray-800/40 bg-gray-900/20 opacity-50'}`}
                >
                  <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
                    <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
                      <Tooltip text={rm.tip}>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold cursor-default ${rm.color || 'text-gray-400 bg-gray-700'}`}>
                          {r.category?.toUpperCase()}
                        </span>
                      </Tooltip>
                      {(r.is_mandatory || r.priority >= 8) && (
                        <Tooltip text="Luật bắt buộc — AI luôn áp dụng, không ngoại lệ">
                          <span className="text-[10px] px-2 py-0.5 rounded-full text-red-400 bg-red-500/10 font-bold border border-red-500/20 cursor-default">BẮT BUỘC</span>
                        </Tooltip>
                      )}
                      {r.is_active === false && <span className="text-[10px] text-gray-600">(đã tắt)</span>}
                    </div>
                    <div className="flex items-center gap-1.5 opacity-100 lg:opacity-0 lg:group-hover/rule:opacity-100 transition-opacity">
                      {!isEditing ? (
                        isAdmin && (
                        <>
                          <Tooltip text="Chỉnh sửa luật này (cần quyền admin)" position="left">
                            <button onClick={() => startEdit(r)} className="p-2 rounded-lg text-gray-500 hover:text-white hover:bg-gray-700 transition-all"><Edit2 size={12} /></button>
                          </Tooltip>
                          <Tooltip text="Xóa luật này vĩnh viễn — AI sẽ không còn áp dụng (cần quyền admin)" position="left">
                            <button onClick={() => setDeleteTarget(r)} className="p-2 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-all"><Trash2 size={12} /></button>
                          </Tooltip>
                        </>
                        )
                      ) : (
                        <>
                          <Tooltip text="Lưu thay đổi" position="left">
                            <button onClick={saveEdit} className="p-2 rounded-lg text-emerald-400 hover:bg-emerald-500/10 transition-all"><Save size={12} /></button>
                          </Tooltip>
                          <Tooltip text="Hủy chỉnh sửa" position="left">
                            <button onClick={() => setEditingId(null)} className="p-2 rounded-lg text-gray-500 hover:text-white hover:bg-gray-700 transition-all"><X size={12} /></button>
                          </Tooltip>
                        </>
                      )}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="mt-2 space-y-2 sm:space-y-3 md:space-y-4">
                      <input value={editForm.title} onChange={e => setEditForm(f => ({...f, title: e.target.value}))} className={INPUT} placeholder="Tiêu đề luật" />
                      <textarea value={editForm.description} onChange={e => setEditForm(f => ({...f, description: e.target.value}))} className={`${TEXTAREA} text-xs`} rows={2} placeholder="Mô tả chi tiết" />
                      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4 lg:gap-5">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
                          <span className="text-xs text-gray-500">Ưu tiên:</span>
                          <input type="number" min="1" max="10" value={editForm.priority ?? 5}
                            onChange={e => setEditForm(f => ({...f, priority: +e.target.value}))}
                            className="w-16 px-2 py-1 bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-200 focus:outline-none focus:border-violet-500/50" />
                        </div>
                        <label className="flex items-center gap-1.5 py-2 cursor-pointer">
                          <input type="checkbox" checked={editForm.is_active !== false}
                            onChange={e => setEditForm(f => ({...f, is_active: e.target.checked}))}
                            className="rounded border-gray-600 bg-gray-800 text-violet-500" />
                          <span className="text-xs text-gray-400">Đang hoạt động</span>
                        </label>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-white mt-1.5 break-words">{r.title}</p>
                      {r.description && <p className="text-xs text-gray-400 mt-0.5 leading-relaxed break-words">{r.description}</p>}
                      <div className="flex items-center gap-3 mt-2">
                        <Tooltip text={`Mức ưu tiên ${r.priority ?? 5}/10 — AI xử lý luật có ưu tiên cao hơn trước khi xung đột giữa các luật`}>
                          <div className="flex items-center gap-1.5 cursor-default">
                            <div className="w-16 h-1 bg-gray-800 rounded-full overflow-hidden">
                              <div className="h-full bg-violet-500/60 rounded-full" style={{ width: `${((r.priority ?? 5) / 10) * 100}%` }} />
                            </div>
                            <span className="text-[10px] text-gray-600">P{r.priority ?? 5}</span>
                          </div>
                        </Tooltip>
                      </div>
                    </>
                  )}
                </motion.div>
              )
            })}
          </div>
        )}
      </div>

      <AnimatePresence>
        {deleteTarget && (
          <ConfirmModal
            title="Xóa luật khỏi Bộ Luật Máu?"
            message={`"${deleteTarget.title}" sẽ bị xóa vĩnh viễn. AI sẽ không còn tuân theo luật này khi tạo kịch bản.`}
            confirmLabel="Xóa luật"
            onConfirm={doDelete}
            onCancel={() => setDeleteTarget(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function TrainingPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [tab, setTab]                           = useState('chat')
  const [sessions, setSessions]                 = useState([])
  const [sessLoading, setSessLoading]           = useState(false)
  const [activeId, setActiveId]                 = useState(null)
  const [messages, setMessages]                 = useState([])
  const [phase, setPhase]                       = useState('collecting')
  const [extractedJson, setExtractedJson]       = useState(null)
  const [extractionSummary, setExtractionSummary] = useState('')
  const [universes, setUniverses]               = useState([])
  const [input, setInput]                       = useState('')
  const [imageFile, setImageFile]               = useState(null)
  const [imagePreview, setImagePreview]         = useState(null)
  const [sending, setSending]                   = useState(false)
  const [confirming, setConfirming]             = useState(false)
  const [sessFilter, setSessFilter]             = useState('')
  const [sessSearch, setSessSearch]             = useState('')
  const [deleteTarget, setDeleteTarget]         = useState(null)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const bottomRef = useRef(null)
  const fileRef   = useRef(null)

  useEffect(() => {
    // Session list load nằm ở effect [sessFilter] bên dưới (chạy sẵn lần đầu mount) —
    // gọi lại ở đây sẽ tạo 2 request /training/sessions song song mỗi lần vào trang.
    universeApi.listUniverses().then(r => {
      const list = r.data?.items ?? (Array.isArray(r.data) ? r.data : [])
      setUniverses(list)
    }).catch(() => {})
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, phase])

  const loadSessions = async () => {
    setSessLoading(true)
    try {
      const params = { limit: 50 }
      if (sessFilter) params.status = sessFilter
      const r = await trainingApi.listSessions(params)
      setSessions(r.data?.items ?? [])
    } catch {} finally { setSessLoading(false) }
  }

  useEffect(() => { loadSessions() }, [sessFilter])

  const openSession = async (id) => {
    setActiveId(id)
    setMessages([])
    setExtractedJson(null)
    setExtractionSummary('')
    try {
      const r = await trainingApi.getSession(id)
      setMessages(r.data.messages || [])
      setPhase(r.data.status || 'collecting')
      setExtractionSummary(r.data.extraction_summary || '')
      setExtractedJson(r.data.extracted_json || null)
    } catch { toast.error('Không thể mở session') }
  }

  const newSession = async () => {
    try {
      const r = await trainingApi.createSession(null)
      await loadSessions()
      await openSession(r.data.id)
      toast.success('Đã tạo session mới!', { icon: '🧠' })
    } catch { toast.error('Không thể tạo session') }
  }

  const doDeleteSession = async () => {
    try {
      await trainingApi.deleteSession(deleteTarget.id)
      toast.success('Đã xóa session')
      if (activeId === deleteTarget.id) { setActiveId(null); setMessages([]) }
      setDeleteTarget(null)
      loadSessions()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Cần quyền admin để xóa session') }
  }

  const sendMessage = async () => {
    if (!input.trim() || !activeId || sending) return
    const text = input.trim()
    setInput('')
    setSending(true)
    setMessages(m => [...m, { id: Date.now(), role: 'user', content: text, image_path: imageFile?.name || null }])
    const imgToSend = imageFile
    setImageFile(null)
    setImagePreview(null)

    try {
      const r = await trainingApi.sendMessage(activeId, text, imgToSend)
      const { role, content, phase: newPhase, extracted_json, extraction_summary } = r.data
      setMessages(m => [...m, { id: Date.now() + 1, role, content }])
      setPhase(newPhase)
      if (newPhase === 'extracted') {
        setExtractedJson(extracted_json)
        setExtractionSummary(extraction_summary)
        toast.success('AI đã trích xuất xong! Kiểm tra bên dưới.', { duration: 4000, icon: '⚡' })
      }
      loadSessions()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi gửi tin nhắn')
      setMessages(m => m.slice(0, -1))
      setInput(text) // khôi phục nội dung đã gõ — tránh mất tin nhắn khi AI timeout/lỗi
    } finally { setSending(false) }
  }

  const handleConfirm = async (universeId) => {
    setConfirming(true)
    try {
      const r = await trainingApi.confirmSession(activeId, universeId || null)
      const c = r.data.created
      toast.success(
        `Đã lưu! ${c.rules || 0} luật · ${c.styles || 0} style · ${c.characters || 0} nhân vật${c.universe ? ' · 1 vũ trụ mới' : ''}`,
        { duration: 5000, icon: '✅' }
      )
      setPhase('confirmed')
      loadSessions()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi xác nhận') }
    finally { setConfirming(false) }
  }

  const handleDiscard = async () => {
    try {
      await trainingApi.discardSession(activeId)
      toast('Session đã bị bỏ qua.', { icon: '🗑️' })
      setPhase('discarded')
      loadSessions()
    } catch { toast.error('Lỗi') }
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() }
  }

  const onImageChange = (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    setImageFile(f)
    const reader = new FileReader()
    reader.onload = ev => setImagePreview(ev.target.result)
    reader.readAsDataURL(f)
  }

  const removeImage = () => {
    setImageFile(null)
    setImagePreview(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const canChat = activeId && phase === 'collecting'

  const confirmed  = sessions.filter(s => s.status === 'confirmed').length
  const collecting = sessions.filter(s => s.status === 'collecting').length

  const filteredSessions = sessions.filter(s => {
    if (!sessSearch) return true
    const q = sessSearch.toLowerCase()
    return (s.title || '').toLowerCase().includes(q) || String(s.id).includes(q)
  })

  const TABS = [
    { key: 'chat',   label: 'Hội thoại',  icon: MessageSquare, tip: 'Kể ý tưởng tự do — AI khai thác, trích xuất thành Luật Máu, Lore, Style' },
    { key: 'styles', label: 'Style Bank',  icon: Palette,       tip: 'Quản lý kho phong cách: visual, audio, narrative, transition, branding' },
    { key: 'rules',  label: 'Luật Máu',   icon: Gavel,          tip: 'Quản lý Bộ Luật Máu — quy tắc hook/retention/pacing AI phải tuân theo khi tạo kịch bản' },
  ]

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* ── Header ── */}
      <div className="sticky top-0 z-30 flex flex-col lg:flex-row items-start lg:items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-800/80 bg-gray-950/95 backdrop-blur-sm flex-shrink-0 gap-3 lg:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 w-full lg:w-auto">
          <div className="w-8 sm:w-9 h-8 sm:h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center flex-shrink-0 shadow-lg shadow-violet-500/20">
            <BrainCircuit size={15} className="text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-white truncate">Chatbot Huấn Luyện</h1>
            <p className="text-[10px] sm:text-xs text-gray-500 truncate">Kể ý tưởng → AI khai thác → Bộ Luật Máu · Lore · Style Bank</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-2 w-full lg:w-auto">
          {/* Stats - hidden on mobile */}
          <div className="hidden lg:flex items-center gap-2 sm:gap-3 md:gap-4">
            <Tooltip text={`${sessions.length} training sessions tổng cộng`}>
              <div className="text-center cursor-default px-2">
                <p className="text-lg font-bold text-white leading-none">{sessions.length}</p>
                <p className="text-[10px] text-gray-600">Sessions</p>
              </div>
            </Tooltip>
            <div className="w-px h-8 bg-gray-800" />
            <Tooltip text={`${confirmed} sessions đã xác nhận và ghi dữ liệu vào DB`}>
              <div className="text-center cursor-default px-2">
                <p className="text-lg font-bold text-emerald-400 leading-none">{confirmed}</p>
                <p className="text-[10px] text-gray-600">Đã lưu</p>
              </div>
            </Tooltip>
            <div className="w-px h-8 bg-gray-800" />
            <Tooltip text={`${collecting} sessions đang thu thập ý tưởng — chưa trích xuất`}>
              <div className="text-center cursor-default px-2">
                <p className="text-lg font-bold text-blue-400 leading-none">{collecting}</p>
                <p className="text-[10px] text-gray-600">Thu thập</p>
              </div>
            </Tooltip>
          </div>

          {/* Tab switcher */}
          <div className="flex gap-1 p-1 bg-gray-900 rounded-xl border border-gray-800 w-full sm:w-auto">
            {TABS.map(({ key, label, icon: Icon, tip }) => (
              <Tooltip key={key} text={tip} position="bottom" maxWidth={260}>
                <button onClick={() => setTab(key)}
                  className={`text-xs px-2 sm:px-3 py-2 sm:py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 flex-1 sm:flex-none justify-center sm:justify-start min-h-[40px] sm:min-h-auto
                    ${tab === key
                      ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30'
                      : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'}`}
                >
                  <Icon size={12} className="sm:size-[13px]" /> <span className="hidden sm:inline">{label}</span>
                </button>
              </Tooltip>
            ))}
          </div>
        </div>
      </div>

      {/* ── Style Bank ── */}
      {tab === 'styles' && (
        <div className="flex-1 overflow-hidden">
          <StyleBankTab universes={universes} />
        </div>
      )}

      {/* ── Rules Bank ── */}
      {tab === 'rules' && (
        <div className="flex-1 overflow-hidden">
          <RulesBankTab />
        </div>
      )}

      {/* ── Chat ── */}
      {tab === 'chat' && (
        <div className="flex-1 flex overflow-hidden">
          {/* Sidebar */}
          <div className="hidden lg:flex w-64 flex-shrink-0 border-r border-gray-800/80 overflow-hidden flex-col">
            <SessionSidebar
              sessions={filteredSessions}
              activeId={activeId}
              onSelect={openSession}
              onCreate={newSession}
              onDelete={s => setDeleteTarget(s)}
              isAdmin={isAdmin}
              loading={sessLoading}
              filter={sessFilter}
              onFilter={setSessFilter}
              search={sessSearch}
              onSearch={setSessSearch}
            />
          </div>

          {/* Main chat */}
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Mobile session bar */}
            <div className="lg:hidden flex-shrink-0 flex items-center gap-2 px-3 py-2 border-b border-gray-800/80 bg-gray-950/60">
              <button
                onClick={() => setMobileSidebarOpen(true)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-gray-700 text-gray-300 hover:text-white hover:bg-gray-800 transition-all flex-shrink-0 min-h-[40px]"
              >
                <Menu size={14} />
                <span className="text-xs font-medium">Sessions</span>
                {sessions.length > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-500/20 text-violet-300 font-bold">{sessions.length}</span>
                )}
              </button>
              <p className="text-xs text-gray-500 truncate flex-1 min-w-0">
                {activeId
                  ? (sessions.find(s => s.id === activeId)?.title || `Session #${activeId}`)
                  : 'Chưa chọn session'}
              </p>
            </div>

            {!activeId ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="text-center max-w-sm px-4">
                  <div className="w-20 h-20 rounded-2xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center mx-auto mb-5">
                    <BrainCircuit size={36} className="text-violet-400" />
                  </div>
                  <h2 className="text-lg font-bold text-white mb-2">Bắt đầu huấn luyện AI</h2>
                  <p className="text-sm text-gray-500 mb-3 sm:mb-4 md:mb-5 leading-relaxed">
                    Kể ý tưởng tự do — AI sẽ đặt câu hỏi khai thác cho đến khi đủ thông tin để tạo <strong className="text-white">Bộ Luật Máu</strong>, <strong className="text-white">Lore</strong> và <strong className="text-white">Style Bank</strong> cho vũ trụ.
                  </p>
                  <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 text-xs text-left bg-gray-900 rounded-xl p-3 sm:p-4 md:p-5 border border-gray-800 mb-3 sm:mb-4 md:mb-5 lg:mb-6">
                    <div className="flex items-start gap-2 sm:gap-3 md:gap-4 text-gray-400">
                      <Zap size={12} className="text-yellow-400 mt-0.5 flex-shrink-0" />
                      <span><strong className="text-white">Pha 1:</strong> AI hỏi chuyện, mày kể tự nhiên — tên vũ trụ, nhân vật, hook idea…</span>
                    </div>
                    <div className="flex items-start gap-2 sm:gap-3 md:gap-4 text-gray-400">
                      <Sparkles size={12} className="text-purple-400 mt-0.5 flex-shrink-0" />
                      <span><strong className="text-white">Pha 2:</strong> AI tự động trích xuất → JSON có cấu trúc: luật, style, nhân vật</span>
                    </div>
                    <div className="flex items-start gap-2 sm:gap-3 md:gap-4 text-gray-400">
                      <CheckCircle size={12} className="text-emerald-400 mt-0.5 flex-shrink-0" />
                      <span><strong className="text-white">Pha 3:</strong> Duyệt và lưu vào DB — AI áp dụng từ lần tạo kịch bản tiếp theo</span>
                    </div>
                  </div>
                  <button onClick={newSession} className={`${BTN_PRIMARY} mx-auto`}>
                    <Plus size={14} /> Tạo session huấn luyện mới
                  </button>
                </div>
              </div>
            ) : (
              <>
                <PhaseStepper phase={phase} />

                {/* Messages */}
                <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-2 sm:gap-3 md:gap-4 lg:gap-5">
                  {messages.length === 0 && phase === 'collecting' && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-12">
                      <div className="w-12 h-12 rounded-2xl bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-center mx-auto mb-3">
                        <BrainCircuit size={24} className="text-yellow-400" />
                      </div>
                      <p className="font-medium text-white text-sm">AI đang chờ mày kể…</p>
                      <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto leading-relaxed">
                        Bắt đầu bằng bất cứ điều gì: tên vũ trụ, concept, nhân vật, hook idea… AI sẽ hỏi thêm.
                      </p>
                    </motion.div>
                  )}

                  {messages.map(m => <Bubble key={m.id} msg={m} />)}

                  {sending && (
                    <div className="flex gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-yellow-500/20 text-yellow-300 flex items-center justify-center text-[11px] font-bold">AI</div>
                      <div className="bg-gray-800/60 rounded-2xl rounded-tl-sm px-4 py-2.5 border border-gray-700/50">
                        <div className="flex gap-1 items-center h-4">
                          {[0, 0.15, 0.3].map(d => (
                            <div key={d} className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-bounce" style={{ animationDelay: `${d}s` }} />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Pha 2 — Extraction review */}
                  {phase === 'extracted' && extractedJson && (
                    <ExtractionReview
                      extractedJson={extractedJson}
                      onConfirm={handleConfirm}
                      onDiscard={handleDiscard}
                      universes={universes}
                      loading={confirming}
                    />
                  )}

                  {phase === 'confirmed' && (
                    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-3 sm:p-4 md:p-5 flex items-center gap-2 sm:gap-3 md:gap-4">
                      <CheckCircle size={18} className="text-emerald-400 flex-shrink-0" />
                      <div>
                        <p className="font-semibold text-emerald-300 text-sm">Đã lưu thành công vào hệ thống</p>
                        <p className="text-xs text-gray-500 mt-0.5">Luật, style và nhân vật đã áp dụng cho vũ trụ. Tạo session mới để tiếp tục huấn luyện.</p>
                      </div>
                    </motion.div>
                  )}
                  {phase === 'discarded' && (
                    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      className="rounded-2xl border border-gray-700 bg-gray-900/40 p-3 sm:p-4 md:p-5 flex items-center gap-2 sm:gap-3 md:gap-4">
                      <XCircle size={18} className="text-gray-600 flex-shrink-0" />
                      <div>
                        <p className="font-semibold text-gray-500 text-sm">Session đã bị bỏ qua</p>
                        <p className="text-xs text-gray-600 mt-0.5">Không có dữ liệu nào được lưu. Tạo session mới để bắt đầu lại.</p>
                      </div>
                    </motion.div>
                  )}

                  <div ref={bottomRef} />
                </div>

                {/* Input bar (Pha 1 only) */}
                {canChat && (
                  <div className="flex-shrink-0 p-3 border-t border-gray-800/80 bg-gray-950/50">
                    {imagePreview && (
                      <div className="mb-2 relative inline-block">
                        <img src={imagePreview} alt="preview" className="h-16 w-16 object-cover rounded-xl border border-gray-700" />
                        <button onClick={removeImage} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 flex items-center justify-center shadow">
                          <X size={10} className="text-white" />
                        </button>
                      </div>
                    )}
                    <div className="flex items-end gap-2 sm:gap-3 md:gap-4">
                      <Tooltip text="Đính kèm ảnh — screenshot video đối thủ, style ref, moodboard... AI sẽ phân tích và trích xuất thông tin" position="top" maxWidth={240}>
                        <button onClick={() => fileRef.current?.click()}
                          className="p-2.5 rounded-xl border border-gray-700 text-gray-500 hover:text-white hover:bg-gray-800 transition-all flex-shrink-0">
                          <ImageIcon size={16} />
                        </button>
                      </Tooltip>
                      <input type="file" ref={fileRef} className="hidden" accept="image/*" onChange={onImageChange} />
                      <textarea
                        className="flex-1 px-3 py-2.5 bg-gray-900 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors resize-none min-h-[42px] max-h-32 leading-relaxed"
                        rows={1}
                        placeholder="Kể ý tưởng… (Enter gửi · Shift+Enter xuống dòng)"
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        onKeyDown={onKeyDown}
                      />
                      <Tooltip text="Gửi tin nhắn (hoặc nhấn Enter)" position="top">
                        <button onClick={sendMessage} disabled={!input.trim() || sending}
                          className={`${BTN_PRIMARY} p-2.5 flex-shrink-0`}>
                          <Send size={16} />
                        </button>
                      </Tooltip>
                    </div>
                  </div>
                )}

                {/* CTA after session ends */}
                {(phase === 'confirmed' || phase === 'discarded') && (
                  <div className="flex-shrink-0 p-3 border-t border-gray-800/80 flex justify-center">
                    <button onClick={newSession} className={`${BTN_PRIMARY} text-sm`}>
                      <Plus size={14} /> Tạo session huấn luyện mới
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Mobile session drawer */}
          <AnimatePresence>
            {mobileSidebarOpen && (
              <>
                <motion.div
                  className="lg:hidden fixed inset-0 bg-black/60 z-40"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  onClick={() => setMobileSidebarOpen(false)}
                />
                <motion.div
                  className="lg:hidden fixed inset-y-0 left-0 z-50 w-[85%] max-w-xs bg-gray-950 border-r border-gray-800/80 shadow-2xl flex flex-col safe-area-top safe-area-bottom"
                  initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
                  transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                >
                  <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-800/80 flex-shrink-0">
                    <p className="text-sm font-semibold text-white">Training sessions</p>
                    <button onClick={() => setMobileSidebarOpen(false)} className="p-2 rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-all">
                      <X size={16} />
                    </button>
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <SessionSidebar
                      sessions={filteredSessions}
                      activeId={activeId}
                      onSelect={id => { openSession(id); setMobileSidebarOpen(false) }}
                      onCreate={() => { newSession(); setMobileSidebarOpen(false) }}
                      onDelete={s => setDeleteTarget(s)}
                      isAdmin={isAdmin}
                      loading={sessLoading}
                      filter={sessFilter}
                      onFilter={setSessFilter}
                      search={sessSearch}
                      onSearch={setSessSearch}
                    />
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Delete session confirm */}
      <AnimatePresence>
        {deleteTarget && (
          <ConfirmModal
            title="Xóa session huấn luyện?"
            message={`Session "${deleteTarget.title || `#${deleteTarget.id}`}" sẽ bị xóa vĩnh viễn cùng toàn bộ tin nhắn. Hành động này không thể hoàn tác.`}
            confirmLabel="Xóa session"
            onConfirm={doDeleteSession}
            onCancel={() => setDeleteTarget(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}



