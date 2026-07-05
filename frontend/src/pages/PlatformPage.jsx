/**
 * Thuật Toán Nền Tảng — Platform Algorithm Layer (Module 8)
 *
 * "Đăng nội dung THẾ NÀO để platform đẩy" — khác hoàn toàn với công thức viral
 * (vốn là "làm nội dung THẾ NÀO"). Module này trả lời câu hỏi phân phối.
 *
 * Hai nguồn dữ liệu:
 *   Default  — Best practices đã được nghiên cứu (seed khi khởi động)
 *   Trained  — Founder tự phát hiện từ data kênh riêng qua Chatbot
 *
 * Layout: Left = rule library theo platform/loại | Right = PlatformBot chatbot
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Satellite, Youtube, Facebook, Smartphone, Instagram,
  Clock, BarChart2, FileText, Hash, MessageCircle, Zap, Target,
  ChevronDown, ChevronRight, Plus, Pencil, Trash2, RefreshCw,
  CheckCircle, Send, Bot, User, Loader2, X, AlertTriangle,
} from 'lucide-react'
import { platformApi } from '@/lib/api'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'

// ─── Style tokens ───────────────────────────────────────────────────────────
const INPUT = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-cyan-500/50 transition-colors'
const BTN_PRIMARY = 'inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'
const BTN_GHOST = 'inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-sm min-h-[44px] text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all disabled:opacity-40'
const ICON_BTN = 'p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-colors'

// ─── Tooltip ─────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận' }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-red-500/15">
            <AlertTriangle size={20} className="text-red-400" />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button onClick={onConfirm} className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-red-600 hover:bg-red-500 text-white transition-all">{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Platform config ──────────────────────────────────────────────────────────
const PLATFORMS = [
  { value: 'youtube_shorts', label: 'YouTube Shorts',  color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/20' },
  { value: 'facebook_reels', label: 'Facebook Reels',  color: 'text-blue-400',   bg: 'bg-blue-500/10',   border: 'border-blue-500/20' },
  { value: 'tiktok',         label: 'TikTok',          color: 'text-pink-400',   bg: 'bg-pink-500/10',   border: 'border-pink-500/20' },
  { value: 'instagram',      label: 'Instagram',       color: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/20' },
]

const RULE_TYPES = [
  { value: 'upload_timing',    label: 'Thời gian đăng',        icon: Clock },
  { value: 'retention',        label: 'Retention',              icon: BarChart2 },
  { value: 'caption',          label: 'Caption',                icon: FileText },
  { value: 'hashtag',          label: 'Hashtag',                icon: Hash },
  { value: 'engagement',       label: 'Engagement',             icon: MessageCircle },
  { value: 'algorithm_signal', label: 'Tín hiệu thuật toán',    icon: Zap },
  { value: 'custom',           label: 'Insight kênh (Trained)', icon: Target },
]

function ruleTypeIcon(type) {
  const found = RULE_TYPES.find(r => r.value === type)
  return found ? found.icon : Zap
}

function platformMeta(value) {
  return PLATFORMS.find(p => p.value === value) || PLATFORMS[0]
}

// ─── RuleCard ─────────────────────────────────────────────────────────────────
function RuleCard({ rule, onEdit, onDelete }) {
  const [expanded, setExpanded] = useState(false)
  const Icon = ruleTypeIcon(rule.rule_type)
  const isCustom = rule.source === 'trained'

  return (
    <div className={`rounded-xl border ${isCustom ? 'border-cyan-500/20 bg-cyan-500/5' : 'border-gray-800 bg-gray-900/50'} p-3`}>
      <div className="flex items-start gap-2">
        <Icon size={13} className={isCustom ? 'text-cyan-400 mt-0.5 flex-shrink-0' : 'text-gray-500 mt-0.5 flex-shrink-0'} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className="text-xs font-semibold text-white">{rule.title}</span>
            {isCustom && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-400 font-bold">
                FOUNDER
              </span>
            )}
            <span className="text-[10px] text-gray-500 ml-auto">P{rule.priority}</span>
          </div>
          <p className="text-[11px] text-gray-500 leading-relaxed">{rule.content}</p>
          {rule.data_point && (
            <p className="text-[10px] text-green-400 mt-1">📊 {rule.data_point}</p>
          )}
        </div>
        <div className="flex gap-1 flex-shrink-0">
          {onEdit && (
            <Tooltip text="Chỉnh sửua rule">
              <button onClick={() => onEdit(rule)} className={ICON_BTN}><Pencil size={11} /></button>
            </Tooltip>
          )}
          {onDelete && (
            <Tooltip text="Xóa rule" position="left">
              <button onClick={() => onDelete(rule.id)} className="p-1.5 rounded-lg text-red-500/60 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                <Trash2 size={11} />
              </button>
            </Tooltip>
          )}
          {rule.why && (
            <Tooltip text={expanded ? 'Thu gọn' : 'Xem lý do'}>
              <button onClick={() => setExpanded(p => !p)} className={ICON_BTN}>
                {expanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
              </button>
            </Tooltip>
          )}
        </div>
      </div>
      <AnimatePresence>
        {expanded && rule.why && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <p className="text-[10px] text-gray-600 mt-2 pl-5 border-l border-gray-800 italic">
              💡 {rule.why}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── PlatformBot ──────────────────────────────────────────────────────────────
function PlatformBot({ activePlatform }) {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: `Tao là PlatformBot — tao ghi lại những gì mày tự phát hiện về kênh của mình.\n\nVí dụ: "Tao thấy đăng thứ 3 và thứ 5 view cao hơn hẳn"\n\nMô tả insight của mày — tao parse thành quy tắc và hỏi lại trước khi lưu.`,
    },
  ])
  const [input,   setInput]   = useState('')
  const [loading, setLoading] = useState(false)
  const [draft,   setDraft]   = useState(null)
  const [platform, setPlatform] = useState(activePlatform || 'youtube_shorts')

  useEffect(() => {
    if (activePlatform) setPlatform(activePlatform)
  }, [activePlatform])

  const send = async () => {
    if (!input.trim() || loading) return
    const userMsg = input.trim()
    setInput('')
    setMessages(p => [...p, { role: 'user', content: userMsg }])
    setLoading(true)
    try {
      const r = await platformApi.chatbotParse({ description: userMsg, platform })
      const d = r.data
      setDraft(d.draft)
      setMessages(p => [...p, {
        role: 'assistant',
        content: `Tao parse ra được:\n\n**Loại:** ${d.draft.rule_type}\n**Tiêu đề:** ${d.draft.title}\n**Nội dung:** ${d.draft.content}${d.draft.why ? `\n**Tại sao:** ${d.draft.why}` : ''}${d.draft.data_point ? `\n**Số liệu:** ${d.draft.data_point}` : ''}\n\nLưu vào hệ thống không? (nút bên dưới)`,
      }])
    } catch { toast.error('PlatformBot lỗi') }
    finally { setLoading(false) }
  }

  const confirm = async () => {
    if (!draft) return
    setLoading(true)
    try {
      await platformApi.chatbotConfirm({ draft, universe_id: null })
      toast.success('Đã lưu insight vào hệ thống!')
      setDraft(null)
      setMessages(p => [...p, { role: 'assistant', content: '✅ Đã lưu! Tiếp tục mô tả insight khác hoặc đóng lại.' }])
    } catch { toast.error('Lưu thất bại') }
    finally { setLoading(false) }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Platform selector */}
      <div className="p-3 border-b border-gray-800 flex-shrink-0">
        <p className="text-[10px] text-gray-500 mb-1.5">Platform áp dụng</p>
        <div className="flex flex-wrap gap-1.5">
          {PLATFORMS.map(p => (
            <button key={p.value}
              onClick={() => setPlatform(p.value)}
              className={`text-[10px] px-2 py-1 rounded-full border transition-all ${platform === p.value ? `${p.bg} ${p.border} ${p.color} font-bold` : 'border-gray-700 text-gray-500'}`}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2 sm:gap-3 md:gap-4">
        {messages.map((m, i) => (
          <div key={i} className={`flex gap-2 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${m.role === 'user' ? 'bg-cyan-500/20' : 'bg-gray-800'}`}>
              {m.role === 'user' ? <User size={11} className="text-cyan-400" /> : <Bot size={11} className="text-gray-500" />}
            </div>
            <div className={`rounded-xl p-2.5 text-xs leading-relaxed max-w-[85%] whitespace-pre-line ${m.role === 'user' ? 'bg-cyan-500/15 text-white' : 'bg-gray-900 text-gray-400'}`}>
              {m.content}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex gap-2">
            <div className="w-6 h-6 rounded-full bg-gray-800 flex items-center justify-center">
              <Loader2 size={11} className="text-gray-500 animate-spin" />
            </div>
            <div className="bg-gray-900 rounded-xl p-2.5 text-xs text-gray-500">Đang phân tích...</div>
          </div>
        )}
      </div>

      {/* Draft confirm */}
      {draft && (
        <div className="mx-3 mb-2 p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex gap-2 items-center">
          <CheckCircle size={14} className="text-cyan-400 flex-shrink-0" />
          <p className="text-xs text-cyan-300 flex-1">Sẵn sàng lưu insight này.</p>
          <button onClick={confirm} disabled={loading} className={`${BTN_PRIMARY} text-xs px-3 py-1`}>Lưu</button>
          <button onClick={() => setDraft(null)} className={ICON_BTN}><X size={12} /></button>
        </div>
      )}

      {/* Input */}
      <div className="p-3 border-t border-gray-800 flex-shrink-0 flex gap-2">
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
          placeholder="Mô tả insight về kênh của mày..."
          className={INPUT + ' flex-1'}
        />
        <Tooltip text="Gửi">
          <button onClick={send} disabled={loading || !input.trim()} className={`${BTN_PRIMARY} px-3 py-2`}>
            <Send size={13} />
          </button>
        </Tooltip>
      </div>
    </div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function PlatformPage() {
  const [rules,           setRules]           = useState([])
  const [loading,         setLoading]         = useState(true)
  const [activePlatform,  setActivePlatform]  = useState('youtube_shorts')
  const [stats,           setStats]           = useState(null)
  const [deleteTarget,    setDeleteTarget]    = useState(null)
  const [showRightPanel,  setShowRightPanel]  = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const [rulesRes, statsRes] = await Promise.all([
        platformApi.listRules({ platform: activePlatform }),
        platformApi.stats(),
      ])
      setRules(rulesRes.data ?? [])
      setStats(statsRes.data)
    } catch { toast.error('Không thể tải Platform Rules') }
    finally { setLoading(false) }
  }, [activePlatform])

  useEffect(() => { reload() }, [reload])

  const handleDelete = async (id) => {
    setDeleteTarget(id)
  }
  const confirmDelete = async () => {
    const id = deleteTarget
    setDeleteTarget(null)
    try {
      await platformApi.deleteRule(id)
      toast.success('Đã xóa')
      reload()
    } catch { toast.error('Xóa thất bại') }
  }

  const activePlatformMeta = platformMeta(activePlatform)

  // Group rules by rule_type
  const byType = {}
  for (const r of rules) {
    byType[r.rule_type] = byType[r.rule_type] || []
    byType[r.rule_type].push(r)
  }

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* LEFT PANEL — Rule Library */}
      <div className={`flex-1 flex flex-col overflow-hidden border-r border-gray-800 ${showRightPanel ? "hidden lg:flex" : "flex"}`}>
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-gray-800 flex-shrink-0">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2 sm:mb-3 md:mb-4">
            <div>
              <h1 className="text-lg sm:text-xl font-bold bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent flex items-center gap-2">
                <Satellite size={20} className="text-cyan-400" /> Thuật Toán Nền Tảng
              </h1>
              <p className="text-xs text-gray-500 mt-0.5">
                Đăng nội dung thế nào để platform đẩy — Module 8
              </p>
            </div>
            <Tooltip text="Tải lại">
              <button onClick={reload} className={ICON_BTN}><RefreshCw size={14} /></button>
            </Tooltip>
            <button onClick={() => setShowRightPanel(v => !v)} className="lg:hidden p-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-400 transition-colors">
              <ChevronRight size={14} className={showRightPanel ? 'rotate-180' : ''} />
            </button>
          </div>

          {/* Platform tabs */}
          <div className="flex gap-2 flex-wrap">
            {PLATFORMS.map(p => (
              <button
                key={p.value}
                onClick={() => setActivePlatform(p.value)}
                className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-all font-medium ${activePlatform === p.value ? `${p.bg} ${p.border} ${p.color}` : 'border-gray-700 text-gray-500 hover:border-gray-600'}`}>
                {p.label}
                {stats?.by_platform?.[p.value] > 0 && (
                  <span className={`text-[9px] px-1 rounded-full ${activePlatform === p.value ? p.bg : 'bg-gray-800'}`}>
                    {stats.by_platform[p.value]}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Stats strip */}
          {stats && (
            <div className="mt-3 flex gap-3 text-xs text-gray-500">
              <span>{stats.total} tổng quy tắc</span>
              <span className="text-gray-600">•</span>
              <span>{stats.default} mặc định</span>
              <span className="text-gray-600">•</span>
              <span className="text-cyan-400">{stats.trained} Founder-trained</span>
            </div>
          )}
        </div>

        {/* Rules list */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {loading ? (
            <p className="text-xs text-gray-500 text-center py-16">Đang tải...</p>
          ) : rules.length === 0 ? (
            <div className="text-center py-20 text-gray-500">
              <Satellite size={40} className="mx-auto mb-4 opacity-20" />
              <p className="font-semibold">Chưa có quy tắc nào cho platform này.</p>
              <p className="text-xs mt-1">Khởi động lại app để seed quy tắc mặc định.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {RULE_TYPES.map(({ value: rtype, label }) => {
                const typeRules = byType[rtype]
                if (!typeRules?.length) return null
                const Icon = ruleTypeIcon(rtype)
                return (
                  <div key={rtype}>
                    <div className="flex items-center gap-2 mb-2">
                      <Icon size={12} className="text-gray-500" />
                      <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">{label}</p>
                      <span className="text-[10px] bg-gray-800 rounded-full px-1.5">{typeRules.length}</span>
                    </div>
                    <div className="flex flex-col gap-2">
                      {typeRules.map(r => (
                        <RuleCard
                          key={r.id}
                          rule={r}
                          onDelete={r.source === 'trained' ? handleDelete : null}
                        />
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT PANEL — PlatformBot */}
      <div className={`${showRightPanel ? "flex" : "hidden"} lg:flex w-full lg:w-[360px] lg:flex-shrink-0 flex-col overflow-hidden`}>
        <div className="p-4 border-b border-gray-800 flex-shrink-0">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Bot size={14} className="text-cyan-400" /> PlatformBot
          </h2>
          <p className="text-[10px] text-gray-500 mt-0.5">
            Mô tả insight từ data kênh của mày — tao lưu thành quy tắc riêng
          </p>
        </div>
        <div className="flex-1 overflow-hidden">
          <PlatformBot activePlatform={activePlatform} />
        </div>
      </div>

      {/* Confirm Delete Modal */}
      <AnimatePresence>
        {deleteTarget && (
          <ConfirmModal
            title="Xóa Platform Rule?"
            message="Rule này sẽ bị xóa vĩnh viễn khỏi hệ thống."
            onConfirm={confirmDelete}
            onCancel={() => setDeleteTarget(null)}
            confirmLabel="Xóa rule"
          />
        )}
      </AnimatePresence>
    </div>
  )
}
