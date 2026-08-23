import { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Sparkles, RotateCcw, Plus, MessageSquare, Clock,
  ChevronLeft, ChevronRight, Globe, ArrowDown, Info, Trash2,
} from 'lucide-react'
import MessageBubble from './MessageBubble'
import ChatInput from './ChatInput'
import { streamChat, chatApi } from '@/lib/api'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

const WELCOME = `Xin chào! Tôi là **AI Content Agent** của NOVIVO GENESIS 🚀

Tôi có **6 nhóm kỹ năng** — bấm vào tab bên dưới để xem gợi ý:

📅 **Lập kế hoạch** — Lịch tuần, ý tưởng anti-duplicate, kế hoạch theo chủ đề
✍️ **Viết kịch bản** — Tạo mới, viết lại theo style khác (hài, drama, tutorial, POV...)
🔥 **Xu hướng** — Tìm trend thực tế từ internet, phân tích viral content
📊 **Phân tích** — Thống kê dự án, khoảng trống nội dung, ưu tiên công việc
🏷️ **Hashtag & Hook** — Tạo hashtag viral, câu hook 3 giây mạnh
🔧 **Quản lý** — Cập nhật trạng thái Kanban, xóa, tìm kiếm theo bộ lọc

Tôi có **quyền đọc và ghi dữ liệu thật** — tạo ý tưởng, lưu kịch bản, cập nhật Kanban trực tiếp từ chat.`

// Group flat messages into sessions (gap > 30 min = new session)
function groupIntoSessions(msgs) {
  if (!msgs.length) return []
  const GAP = 30 * 60 * 1000
  const sessions = []
  let current = [msgs[0]]
  for (let i = 1; i < msgs.length; i++) {
    const prev = new Date(msgs[i - 1].created_at).getTime()
    const curr = new Date(msgs[i].created_at).getTime()
    if (curr - prev > GAP) {
      sessions.push(current)
      current = []
    }
    current.push(msgs[i])
  }
  sessions.push(current)
  return sessions.map((msgs, idx) => {
    const firstUser = msgs.find((m) => m.role === 'user')
    const title = firstUser
      ? firstUser.content.slice(0, 55) + (firstUser.content.length > 55 ? '…' : '')
      : `Hội thoại ${idx + 1}`
    return {
      id: msgs[0].created_at,
      title,
      date: new Date(msgs[0].created_at),
      messages: msgs.map((m) => ({ id: m.id, role: m.role, content: m.content, created_at: m.created_at })),
    }
  }).reverse()
}

function formatSessionDate(date) {
  const now = new Date()
  const diff = now - date
  const day = 24 * 60 * 60 * 1000
  if (diff < day) return 'Hôm nay'
  if (diff < 2 * day) return 'Hôm qua'
  if (diff < 7 * day) return `${Math.floor(diff / day)} ngày trước`
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}

// Tooltip component (inline, no dependency on WorkspacePage)
function Tip({ text, children, position = 'top' }) {
  return (
    <div className="relative group/t inline-flex">
      {children}
      <div
        className={cn(
          'absolute z-50 px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap shadow-xl pointer-events-none',
          'bg-gray-950 text-gray-100 border border-white/10',
          'opacity-0 group-hover/t:opacity-100 transition-opacity duration-150',
          position === 'top'
            ? 'bottom-full mb-2 left-1/2 -translate-x-1/2'
            : 'top-full mt-2 left-1/2 -translate-x-1/2'
        )}
      >
        {text}
      </div>
    </div>
  )
}

export default function ChatInterface({ scriptId = null, scriptContext = '', selectedUniverse = null }) {
  const [messages, setMessages] = useState([
    { id: 0, role: 'assistant', content: WELCOME },
  ])
  const [isStreaming, setIsStreaming] = useState(false)
  const [sessions, setSessions] = useState([])
  const [activeSession, setActiveSession] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024)
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [showScrollBtn, setShowScrollBtn] = useState(false)
  const [prevUniverseId, setPrevUniverseId] = useState(null)
  const bottomRef = useRef(null)
  const scrollRef = useRef(null)

  // Auto-scroll to bottom
  const scrollToBottom = useCallback((behavior = 'smooth') => {
    bottomRef.current?.scrollIntoView({ behavior })
  }, [])

  useEffect(() => {
    if (isStreaming) scrollToBottom('smooth')
  }, [messages, isStreaming, scrollToBottom])

  // Track scroll position for "jump to bottom" button
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const handler = () => {
      const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
      setShowScrollBtn(distFromBottom > 120)
    }
    el.addEventListener('scroll', handler)
    return () => el.removeEventListener('scroll', handler)
  }, [])

  // When universe changes — inject a context switch notice
  useEffect(() => {
    const newId = selectedUniverse?.id ?? null
    if (newId === prevUniverseId) return
    setPrevUniverseId(newId)
    if (messages.length <= 1) return // only welcome msg — no need to notify
    const notice = selectedUniverse
      ? `_[Bối cảnh đã chuyển sang vũ trụ **${selectedUniverse.name}**. Các tin nhắn tiếp theo sẽ ưu tiên ngữ cảnh vũ trụ này.]_`
      : `_[Bối cảnh đã chuyển về **toàn bộ hệ thống**. AI không bị giới hạn theo vũ trụ nào.]_`
    setMessages(prev => [...prev, { id: Date.now(), role: 'assistant', content: notice, isSystem: true }])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUniverse])

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true)
    try {
      const r = await chatApi.getHistory(200)
      const grouped = groupIntoSessions(r.data || [])
      setSessions(grouped)
    } catch {
      // silent
    } finally {
      setLoadingHistory(false)
    }
  }, [])

  useEffect(() => { loadHistory() }, [loadHistory])

  const openSession = (session) => {
    setActiveSession(session.id)
    setMessages(session.messages)
    setTimeout(() => scrollToBottom('auto'), 50)
  }

  const newChat = () => {
    setActiveSession(null)
    setMessages([{ id: 0, role: 'assistant', content: WELCOME }])
  }

  const deleteSession = async (e, session) => {
    e.stopPropagation()
    if (!confirm(`Xóa phiên chat "${session.title}"?`)) return
    const ids = session.messages.map((m) => m.id).filter(Boolean)
    try {
      if (ids.length) await chatApi.deleteMessages(ids)
      setSessions((prev) => prev.filter((s) => s.id !== session.id))
      if (activeSession === session.id) newChat()
      toast.success('Đã xóa phiên chat')
    } catch {
      toast.error('Không thể xóa phiên chat')
    }
  }

  const clearAllHistory = async () => {
    if (sessions.length === 0) return
    if (!confirm('Xóa TOÀN BỘ lịch sử chat? Hành động này không thể hoàn tác.')) return
    try {
      await chatApi.clearHistory()
      setSessions([])
      if (activeSession !== null) newChat()
      toast.success('Đã xóa toàn bộ lịch sử chat')
    } catch {
      toast.error('Không thể xóa lịch sử')
    }
  }

  const handleSend = async (text) => {
    if (!text.trim() || isStreaming) return
    if (activeSession !== null) {
      setActiveSession(null)
      setMessages([{ id: 0, role: 'assistant', content: WELCOME }])
      await new Promise((r) => setTimeout(r, 0))
    }
    const userMsg = { id: Date.now(), role: 'user', content: text, created_at: new Date().toISOString() }
    const aiMsg  = { id: Date.now() + 1, role: 'assistant', content: '', created_at: new Date().toISOString() }
    setMessages((prev) => [...prev, userMsg, aiMsg])
    setIsStreaming(true)

    const history = messages
      .filter((m) => m.id !== 0 && !m.isSystem)
      .map((m) => ({ role: m.role, content: m.content }))

    try {
      for await (const chunk of streamChat({
        message: text,
        history,
        scriptId,
        scriptContext,
        universeId: selectedUniverse?.id ?? null,
      })) {
        // Backend JSON-encodes each chunk so embedded newlines survive the SSE
        // line-based framing intact (see routers/chat.py) — decode it back here.
        let piece
        try { piece = JSON.parse(chunk) } catch { piece = chunk }
        setMessages((prev) =>
          prev.map((m) => m.id === aiMsg.id ? { ...m, content: m.content + piece } : m)
        )
      }
      loadHistory()
    } catch {
      toast.error('Lỗi kết nối AI. Vui lòng kiểm tra backend.')
      setMessages((prev) => prev.filter((m) => m.id !== aiMsg.id))
    } finally {
      setIsStreaming(false)
    }
  }

  const clearChat = () => {
    setActiveSession(null)
    setMessages([{ id: 0, role: 'assistant', content: WELCOME }])
  }

  const sessionsByDate = sessions.reduce((acc, s) => {
    const label = formatSessionDate(s.date)
    if (!acc[label]) acc[label] = []
    acc[label].push(s)
    return acc
  }, {})

  const streamingMsg = messages[messages.length - 1]

  return (
    <div className="flex h-full overflow-hidden relative">
      {/* ── Mobile backdrop ──────────────────────────────────── */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── History Sidebar ───────────────────────────────────── */}
      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.div
            key="history-sidebar"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 236, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="flex-shrink-0 border-r flex flex-col overflow-hidden absolute lg:relative inset-y-0 left-0 z-50 lg:z-auto"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-secondary)' }}
          >
            {/* Header */}
            <div className="px-3 pt-3 pb-2 flex-shrink-0">
              <Tip text="Bắt đầu cuộc trò chuyện mới với AI — lịch sử cũ vẫn được lưu lại" position="bottom">
                <button
                  onClick={newChat}
                  className="w-full flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-xl bg-brand-600/20 hover:bg-brand-600/30 text-brand-300 transition-all border border-brand-500/30"
                >
                  <Plus size={13} />
                  Chat mới
                </button>
              </Tip>
            </div>

            {/* Session list */}
            <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-3">
              {loadingHistory ? (
                <div className="flex items-center justify-center py-8">
                  <div className="w-4 h-4 border-2 border-brand-400 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : sessions.length === 0 ? (
                <div className="text-center py-8 px-3">
                  <MessageSquare size={24} className="text-secondary mx-auto mb-2 opacity-40" />
                  <p className="text-xs text-secondary leading-relaxed">Chưa có lịch sử chat. Gửi tin nhắn đầu tiên để bắt đầu.</p>
                </div>
              ) : (
                Object.entries(sessionsByDate).map(([label, group]) => (
                  <div key={label}>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-secondary px-2 mb-1.5 flex items-center gap-1">
                      <Clock size={9} /> {label}
                    </p>
                    {group.map((session) => (
                      <button
                        key={session.id}
                        onClick={() => openSession(session)}
                        className={cn(
                          'w-full text-left px-3 py-2 rounded-xl text-xs transition-all mb-0.5 flex items-start gap-2 group/sess',
                          activeSession === session.id
                            ? 'bg-brand-500/15 text-brand-300 border border-brand-500/30'
                            : 'text-secondary hover:bg-white/5 hover:text-primary border border-transparent'
                        )}
                      >
                        <MessageSquare size={11} className="flex-shrink-0 mt-0.5 opacity-50" />
                        <span className="line-clamp-2 leading-relaxed flex-1">{session.title}</span>
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => deleteSession(e, session)}
                          onKeyDown={(e) => { if (e.key === 'Enter') deleteSession(e, session) }}
                          className="flex-shrink-0 mt-0.5 opacity-0 group-hover/sess:opacity-100 text-secondary hover:text-red-400 transition-all p-0.5 cursor-pointer"
                          title="Xóa phiên này"
                        >
                          <Trash2 size={11} />
                        </span>
                      </button>
                    ))}
                  </div>
                ))
              )}
            </div>

            {/* Bottom info */}
            <div className="px-3 py-2 border-t flex-shrink-0 flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
              <p className="text-[10px] text-secondary flex items-center gap-1">
                <Info size={9} />
                {sessions.length} phiên · lưu tự động
              </p>
              {sessions.length > 0 && (
                <button
                  onClick={clearAllHistory}
                  className="text-[10px] text-secondary hover:text-red-400 flex items-center gap-1 transition-colors"
                  title="Xóa toàn bộ lịch sử chat"
                >
                  <Trash2 size={10} /> Xóa tất cả
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Main Chat ─────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Header */}
        <div
          className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b flex-shrink-0"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <Tip text={sidebarOpen ? 'Ẩn lịch sử trò chuyện' : 'Hiện lịch sử trò chuyện'} position="bottom">
              <button
                onClick={() => setSidebarOpen((v) => !v)}
                className="btn-icon text-secondary hover:text-primary flex-shrink-0"
              >
                {sidebarOpen ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
              </button>
            </Tip>

            <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center shadow-md shadow-violet-700/30 flex-shrink-0">
              <Sparkles size={13} className="text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-sm text-primary truncate">AI Content Agent</span>
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse flex-shrink-0" title="Online" />
              </div>
              {activeSession !== null && (
                <p className="text-[10px] text-secondary leading-none mt-0.5">Đang xem lại hội thoại cũ</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            {/* Universe badge */}
            {selectedUniverse && (
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-violet-300 border border-violet-500/30 bg-violet-500/8">
                <Globe size={11} className="text-violet-400" />
                <span className="max-w-[120px] truncate">{selectedUniverse.name}</span>
              </div>
            )}
            <Tip text="Bắt đầu cuộc hội thoại mới — lịch sử cũ được lưu tự động" position="bottom">
              <button onClick={clearChat} className="btn-ghost text-xs flex items-center gap-1.5 text-secondary hover:text-primary">
                <RotateCcw size={12} />
                <span className="hidden sm:inline">Chat mới</span>
              </button>
            </Tip>
          </div>
        </div>

        {/* Messages area */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto px-3 py-4 sm:px-5 sm:py-5 flex flex-col gap-4 relative"
        >
          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                isStreaming={isStreaming && msg.id === streamingMsg?.id && msg.role === 'assistant'}
              />
            ))}
          </AnimatePresence>
          <div ref={bottomRef} />
        </div>

        {/* Scroll to bottom button */}
        <AnimatePresence>
          {showScrollBtn && (
            <motion.button
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={() => scrollToBottom()}
              className="absolute bottom-24 right-4 sm:right-8 z-10 w-10 h-10 rounded-full shadow-xl flex items-center justify-center transition-colors border"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
              title="Cuộn xuống cuối"
            >
              <ArrowDown size={15} />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Input area */}
        {activeSession === null ? (
          <div className="flex-shrink-0 px-3 py-3 sm:px-4 sm:py-4 border-t" style={{ borderColor: 'var(--border)' }}>
            <ChatInput onSend={handleSend} disabled={isStreaming} selectedUniverse={selectedUniverse} />
          </div>
        ) : (
          <div
            className="flex-shrink-0 px-3 py-3 sm:px-4 sm:py-4 border-t flex items-center justify-center gap-3"
            style={{ borderColor: 'var(--border)' }}
          >
            <p className="text-xs text-secondary">Đang xem lại hội thoại cũ — không thể nhắn tin</p>
            <button
              onClick={newChat}
              className="text-xs px-3 py-1.5 rounded-lg bg-brand-600/20 text-brand-300 hover:bg-brand-600/30 flex items-center gap-1.5 border border-brand-500/30"
            >
              <Plus size={12} /> Chat mới
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
