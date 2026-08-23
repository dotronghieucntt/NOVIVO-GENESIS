import { useState } from 'react'
import { motion } from 'framer-motion'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Sparkles, User, Copy, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = async (e) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success('Đã copy!', { duration: 1500 })
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Không thể copy')
    }
  }
  return (
    <button
      onClick={handleCopy}
      className={cn(
        'w-6 h-6 rounded-md flex items-center justify-center transition-all flex-shrink-0',
        copied
          ? 'text-green-400 bg-green-500/10'
          : 'text-secondary hover:text-primary hover:bg-white/10'
      )}
      title={copied ? 'Đã copy!' : 'Copy nội dung'}
    >
      {copied ? <Check size={11} /> : <Copy size={11} />}
    </button>
  )
}

function formatTime(isoStr) {
  if (!isoStr) return ''
  try {
    return new Date(isoStr).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

export default function MessageBubble({ message, isStreaming }) {
  const isAI = message.role === 'assistant'
  const isSystem = message.isSystem
  const timeStr = formatTime(message.created_at)
  const hasContent = (message.content || '').trim().length > 0

  // System / context-switch notice
  if (isSystem) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex items-center justify-center"
      >
        <div className="text-[11px] text-secondary px-3 py-1 rounded-full border bg-white/3 italic flex items-center gap-1.5"
          style={{ borderColor: 'var(--border)' }}>
          <Sparkles size={9} className="text-violet-400 flex-shrink-0" />
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{ p: ({ children }) => <span>{children}</span> }}
          >
            {message.content}
          </ReactMarkdown>
        </div>
      </motion.div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={cn('flex gap-2 sm:gap-3 group/msg', isAI ? 'items-start' : 'items-start flex-row-reverse')}
    >
      {/* Avatar */}
      <div
        className={cn(
          'w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 shadow-md mt-0.5',
          isAI
            ? 'bg-gradient-to-br from-violet-500 to-purple-700'
            : 'bg-gradient-to-br from-pink-500 to-rose-600'
        )}
      >
        {isAI
          ? <Sparkles size={14} className="text-white" />
          : <User size={14} className="text-white" />
        }
      </div>

      {/* Content column */}
      <div className={cn('flex flex-col gap-1 max-w-[86%] sm:max-w-[76%]', !isAI && 'items-end')}>
        {/* Bubble */}
        <div
          className={cn(
            'rounded-2xl px-4 py-3 text-sm leading-relaxed relative',
            isAI ? 'rounded-tl-sm' : 'rounded-tr-sm'
          )}
          style={
            isAI
              ? { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' }
              : { background: 'linear-gradient(135deg, #7c3aed, #6d28d9)', color: '#fff' }
          }
        >
          {isAI ? (
            <div className="prose prose-invert prose-sm max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {message.content || ''}
              </ReactMarkdown>
              {isStreaming && !hasContent && (
                <span className="flex gap-1 mt-1">
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                </span>
              )}
              {isStreaming && hasContent && (
                <span className="inline-block w-1 h-4 bg-violet-400 ml-0.5 animate-pulse rounded-sm" />
              )}
            </div>
          ) : (
            <p className="whitespace-pre-wrap">{message.content}</p>
          )}
        </div>

        {/* Actions row — visible on hover (desktop), always visible on touch */}
        <div
          className={cn(
            'flex items-center gap-1 transition-opacity duration-150',
            'opacity-100 md:opacity-0 md:group-hover/msg:opacity-100',
            !isAI && 'flex-row-reverse'
          )}
        >
          {isAI && hasContent && <CopyButton text={message.content} />}
          {timeStr && (
            <span className="text-[10px] text-secondary px-1">{timeStr}</span>
          )}
        </div>
      </div>
    </motion.div>
  )
}
