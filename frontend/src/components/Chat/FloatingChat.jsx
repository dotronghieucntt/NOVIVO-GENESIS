import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { MessageSquare, X, Minimize2, Maximize2, Send, Loader2, Sparkles, Trash2 } from 'lucide-react'
import { streamChat } from '@/lib/api'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'
import { useLocation } from 'react-router-dom'

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function MarkdownText({ text }) {
  // Escape raw HTML first — `text` can contain AI output (including scraped web
  // content from trend search) that must never be injected as live markup.
  const html = escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code class="bg-gray-800 px-1 rounded text-violet-300 text-[11px]">$1</code>')
    .replace(/\n/g, '<br/>')
  return <span dangerouslySetInnerHTML={{ __html: html }} />
}

export default function FloatingChat() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [messages, setMessages] = useState([
    { role: 'assistant', content: 'Xin chào! Tôi là **AI Content Agent** 🚀\nHỏi tôi bất cứ điều gì về nội dung, kịch bản, hay kế hoạch.' }
  ])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [unread, setUnread] = useState(0)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    if (open) {
      setUnread(0)
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }, [open])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = async () => {
    const text = input.trim()
    if (!text || streaming) return
    setInput('')

    const userMsg = { role: 'user', content: text }
    const aiMsg  = { role: 'assistant', content: '', streaming: true }
    setMessages(prev => [...prev, userMsg, aiMsg])
    setStreaming(true)

    const history = messages
      .filter(m => !m.streaming)
      .map(m => ({ role: m.role, content: m.content }))

    try {
      for await (const chunk of streamChat({ message: text, history })) {
        // Backend JSON-encodes each chunk so embedded newlines survive the SSE
        // line-based framing intact (see routers/chat.py) — decode it back here.
        let piece
        try { piece = JSON.parse(chunk) } catch { piece = chunk }
        setMessages(prev =>
          prev.map((m, i) => i === prev.length - 1 ? { ...m, content: m.content + piece } : m)
        )
      }
      setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? { ...m, streaming: false } : m))
      if (!open) setUnread(n => n + 1)
    } catch {
      toast.error('Lỗi kết nối AI')
      setMessages(prev => prev.slice(0, -1))
    } finally {
      setStreaming(false)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleClearChat = () => {
    if (streaming) return
    if (messages.length <= 1) return
    if (!confirm('Xóa toàn bộ lịch sử chat?')) return
    setMessages([
      { role: 'assistant', content: 'Xin chào! Tôi là **AI Content Agent** 🚀\nHỏi tôi bất cứ điều gì về nội dung, kịch bản, hay kế hoạch.' }
    ])
    toast.success('Đã xóa lịch sử chat')
  }

  const panelW = expanded
    ? 'w-[calc(100vw-2rem)] sm:w-[480px] max-w-[480px]'
    : 'w-[calc(100vw-2rem)] sm:w-[360px] max-w-[360px]'
  const panelH = expanded
    ? 'h-[70vh] sm:h-[600px] max-h-[600px]'
    : 'h-[60vh] sm:h-[480px] max-h-[480px]'

  // Workspace page already embeds a full AI Content Agent chat (the "AI Agent" tab) —
  // showing the floating bubble there too duplicates it and covers the Kanban board on mobile.
  if (['/technique', '/thumbnail', '/workspace'].includes(pathname)) return null

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[9999] flex flex-col items-end gap-3">
      {/* Chat Panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className={cn(
              'flex flex-col rounded-2xl shadow-2xl border border-gray-700/60 overflow-hidden',
              panelW, panelH
            )}
            style={{ background: '#0f0f1a' }}
          >
            {/* Header */}
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-gray-800 flex-shrink-0"
                 style={{ background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)' }}>
              <div className="w-7 h-7 rounded-xl bg-violet-500/20 flex items-center justify-center flex-shrink-0">
                <Sparkles size={13} className="text-violet-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-white">AI Content Agent</div>
                <div className="text-[10px] text-green-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 inline-block" />
                  Online
                </div>
              </div>
              <button
                onClick={() => setExpanded(e => !e)}
                className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-500 hover:text-gray-300 hover:bg-white/[0.06] transition-colors"
                title={expanded ? 'Thu nhỏ' : 'Phóng to'}
              >
                {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              </button>
              <button
                onClick={handleClearChat}
                disabled={streaming || messages.length <= 1}
                className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                title="Xóa lịch sử chat"
              >
                <Trash2 size={13} />
              </button>
              <button
                onClick={() => setOpen(false)}
                className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-500 hover:text-gray-300 hover:bg-white/[0.06] transition-colors"
              >
                <X size={13} />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-gray-700">
              {messages.map((msg, i) => (
                <div key={i} className={cn('flex gap-2', msg.role === 'user' ? 'flex-row-reverse' : 'flex-row')}>
                  {msg.role === 'assistant' && (
                    <div className="w-6 h-6 rounded-xl bg-violet-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Sparkles size={10} className="text-violet-400" />
                    </div>
                  )}
                  <div
                    className={cn(
                      'max-w-[80%] rounded-xl px-3 py-2 text-xs leading-relaxed',
                      msg.role === 'user'
                        ? 'bg-violet-600/80 text-white rounded-br-sm'
                        : 'bg-gray-800/70 text-gray-200 rounded-bl-sm'
                    )}
                  >
                    <MarkdownText text={msg.content} />
                    {msg.streaming && (
                      <span className="inline-block w-1.5 h-3.5 bg-violet-400 ml-0.5 animate-pulse rounded-sm align-middle" />
                    )}
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div className="flex items-end gap-2 px-3 py-3 border-t border-gray-800 flex-shrink-0">
              <textarea
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Nhắn với AI... (Enter gửi)"
                rows={1}
                className="flex-1 resize-none bg-gray-800/60 border border-gray-700/60 rounded-xl px-3 py-2 text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-violet-500/50 transition-colors"
                style={{ maxHeight: 80 }}
                onInput={e => {
                  e.target.style.height = 'auto'
                  e.target.style.height = Math.min(e.target.scrollHeight, 80) + 'px'
                }}
              />
              <button
                onClick={handleSend}
                disabled={!input.trim() || streaming}
                className="w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {streaming
                  ? <Loader2 size={13} className="animate-spin text-white" />
                  : <Send size={13} className="text-white" />
                }
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bubble Button */}
      <motion.button
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setOpen(o => !o)}
        className="relative w-14 h-14 rounded-2xl shadow-xl flex items-center justify-center transition-colors"
        style={{
          background: open
            ? 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)'
            : 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
          boxShadow: '0 8px 32px rgba(124,58,237,0.45)',
        }}
      >
        <AnimatePresence mode="wait">
          {open ? (
            <motion.div key="close" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.15 }}>
              <X size={22} className="text-white" />
            </motion.div>
          ) : (
            <motion.div key="open" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }} transition={{ duration: 0.15 }}>
              <MessageSquare size={22} className="text-white" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Unread badge */}
        {unread > 0 && !open && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center"
          >
            {unread}
          </motion.span>
        )}

        {/* Pulse ring */}
        {!open && (
          <span className="absolute inset-0 rounded-2xl animate-ping opacity-20 bg-violet-500" style={{ animationDuration: '2.5s' }} />
        )}
      </motion.button>
    </div>
  )
}
