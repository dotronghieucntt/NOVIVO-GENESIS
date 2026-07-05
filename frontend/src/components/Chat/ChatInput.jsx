import { useState, useRef } from 'react'
import {
  Send, Calendar, PenLine, TrendingUp, BarChart2,
  Tag, ChevronDown, Eraser,
} from 'lucide-react'
import { cn } from '@/lib/utils'

// Dynamic prompts — always show current month/year
const CURRENT_MONTH = new Date().toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })

function getSkillCategories(selectedUniverse) {
  const genre = selectedUniverse?.genre || ''
  const uName = selectedUniverse?.name || ''
  const ctx = uName ? ` trong vũ trụ "${uName}"` : ''
  const genreCtx = genre ? ` về chủ đề ${genre}` : ''

  return [
    {
      id: 'plan',
      label: 'Lập kế hoạch',
      icon: Calendar,
      color: 'text-blue-400',
      bg: 'rgba(59,130,246,0.12)',
      border: 'rgba(59,130,246,0.25)',
      tooltip: 'Tạo lịch nội dung tuần/tháng, gợi ý chủ đề anti-duplicate, kế hoạch theo mùa vụ',
      prompts: uName ? [
        `Lên lịch nội dung 7 ngày${ctx}`,
        `Tạo 5 ý tưởng video mới${genreCtx} chưa từng làm`,
        `Lên kế hoạch nội dung tháng theo chủ đề ${genre || uName}`,
        'Gợi ý 3 chủ đề độc đáo chưa có trong hệ thống',
      ] : [
        'Lên lịch nội dung 7 ngày cho dự án hiện tại',
        'Tạo 5 ý tưởng video mới chưa từng làm tuần này',
        'Gợi ý 3 chủ đề độc đáo chưa có trong hệ thống',
        'Phân tích khoảng trống nội dung — chủ đề nào chưa khai thác?',
      ],
    },
    {
      id: 'script',
      label: 'Viết kịch bản',
      icon: PenLine,
      color: 'text-purple-400',
      bg: 'rgba(139,92,246,0.12)',
      border: 'rgba(139,92,246,0.25)',
      tooltip: 'Tạo kịch bản mới, viết lại theo style khác, tối ưu hook và lời thoại',
      prompts: uName ? [
        `Viết kịch bản POV${genreCtx}${ctx}`,
        'Viết lại kịch bản gần nhất theo style hài hước hơn',
        `Viết kịch bản tutorial 60s${genreCtx}`,
        `Viết kịch bản storytelling${genreCtx}`,
      ] : [
        'Viết kịch bản POV: khách hàng gặp vấn đề và tìm ra giải pháp',
        'Viết lại kịch bản gần nhất theo style hài hước hơn',
        'Viết kịch bản tutorial 60s cho chủ đề tôi đang làm',
        'Viết kịch bản storytelling: hành trình trước và sau khi dùng sản phẩm/dịch vụ',
      ],
    },
    {
      id: 'trend',
      label: 'Xu hướng',
      icon: TrendingUp,
      color: 'text-orange-400',
      bg: 'rgba(251,146,60,0.12)',
      border: 'rgba(251,146,60,0.25)',
      tooltip: 'Tìm trend thực tế từ internet, phân tích viral content B2B, xu hướng nền tảng',
      prompts: uName ? [
        `Tìm trend TikTok đang viral nhất ${CURRENT_MONTH}${genreCtx}`,
        `Tìm xu hướng content${genreCtx} trên mạng xã hội`,
        'Tìm trend video giáo dục/kiến thức đang hot trên Reels',
        'Phân tích các dạng video nào đang có tỉ lệ tương tác cao',
      ] : [
        `Tìm trend TikTok đang viral nhất ${CURRENT_MONTH}`,
        'Tìm xu hướng content ngắn đang hot trên TikTok và Reels',
        'Tìm trend video giáo dục/kiến thức đang hot trên Reels',
        'Phân tích các dạng video nào đang có tỉ lệ tương tác cao',
      ],
    },
    {
      id: 'analyze',
      label: 'Phân tích',
      icon: BarChart2,
      color: 'text-green-400',
      bg: 'rgba(34,197,94,0.12)',
      border: 'rgba(34,197,94,0.25)',
      tooltip: 'Thống kê dự án, tìm khoảng trống nội dung, phân tích hiệu suất Kanban',
      prompts: [
        'Thống kê tổng quan dự án: bao nhiêu kịch bản, trạng thái ra sao',
        'Tìm khoảng trống nội dung — chủ đề chưa được khai thác',
        'Kịch bản nào chưa được tạo AI? Liệt kê và sắp xếp ưu tiên',
        'Phân tích phân bổ nội dung theo kênh và trạng thái',
      ],
    },
    {
      id: 'hashtag',
      label: 'Hashtag & Hook',
      icon: Tag,
      color: 'text-pink-400',
      bg: 'rgba(236,72,153,0.12)',
      border: 'rgba(236,72,153,0.25)',
      tooltip: 'Tạo bộ hashtag viral, câu hook 3 giây mạnh, biến thể caption cho từng loại video',
      prompts: uName ? [
        `Gợi ý 15 hashtag viral${genreCtx}`,
        `Viết 5 câu hook 3 giây mạnh${genreCtx}`,
        `Gợi ý hashtag trending kết hợp ${genre || uName} + TikTok Vietnam`,
        'Viết 3 biến thể hook: sốc, tò mò, đồng cảm cho cùng 1 chủ đề',
      ] : [
        'Gợi ý 15 hashtag viral cho chủ đề tôi đang làm',
        'Viết 5 câu hook 3 giây mạnh cho video của tôi',
        'Gợi ý hashtag trending phù hợp với nội dung dự án',
        'Viết 3 biến thể hook: sốc, tò mò, đồng cảm cho cùng 1 chủ đề',
      ],
    },
  ]
}

function Tip({ text, children }) {
  return (
    <div className="relative group/tip inline-flex">
      {children}
      <div
        className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-50 px-2.5 py-1.5 rounded-lg text-[11px] leading-relaxed shadow-xl pointer-events-none
          bg-gray-950 text-gray-100 border border-white/10
          opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 whitespace-nowrap"
      >
        {text}
      </div>
    </div>
  )
}

export default function ChatInput({ onSend, disabled, selectedUniverse }) {
  const [value, setValue] = useState('')
  const [activeSkill, setActiveSkill] = useState(null)
  const textareaRef = useRef(null)

  const charCount = value.length
  const MAX_CHARS = 4000

  const submit = () => {
    if (!value.trim() || disabled || charCount > MAX_CHARS) return
    onSend(value.trim())
    setValue('')
    // reset height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
    textareaRef.current?.focus()
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  const selectPrompt = (p) => {
    // If a universe is selected, append universe name context to the prompt
    const finalPrompt = selectedUniverse
      ? `${p} (vũ trụ: ${selectedUniverse.name})`
      : p
    setValue(finalPrompt)
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + 'px'
    }
    textareaRef.current?.focus()
    setActiveSkill(null)
  }

  const clearInput = () => {
    setValue('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    textareaRef.current?.focus()
  }

  const toggleSkill = (id) => setActiveSkill(prev => prev === id ? null : id)
  const SKILL_CATEGORIES = getSkillCategories(selectedUniverse)
  const activeCategory = SKILL_CATEGORIES.find(c => c.id === activeSkill)

  return (
    <div className="space-y-2">
      {/* ── Skill tabs ──────────────────────────────────────── */}
      <div className="flex gap-1.5 flex-wrap items-center">
        {SKILL_CATEGORIES.map((cat) => {
          const Icon = cat.icon
          const isActive = activeSkill === cat.id
          return (
            <Tip key={cat.id} text={cat.tooltip}>
              <button
                onClick={() => toggleSkill(cat.id)}
                disabled={disabled}
                className={cn(
                  'flex items-center gap-1.5 text-[11px] px-3 py-2 rounded-lg transition-all font-medium disabled:opacity-40 select-none',
                  isActive ? cat.color : 'text-secondary hover:text-primary'
                )}
                style={{
                  background: isActive ? cat.bg : 'var(--bg-card)',
                  border: `1px solid ${isActive ? cat.border : 'var(--border)'}`,
                }}
              >
                <Icon size={11} />
                {cat.label}
                <ChevronDown size={10} className={cn('transition-transform duration-150', isActive && 'rotate-180')} />
              </button>
            </Tip>
          )
        })}
      </div>

      {/* ── Prompt suggestions ──────────────────────────────── */}
      {activeCategory && (
        <div
          className="flex flex-col gap-0.5 p-2 rounded-xl"
          style={{ background: activeCategory.bg, border: `1px solid ${activeCategory.border}` }}
        >
          <p className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 opacity-60" style={{ color: activeCategory.color.replace('text-', '') }}>
            {activeCategory.label} — chọn một gợi ý hoặc tự gõ
          </p>
          {activeCategory.prompts.map((p) => (
            <button
              key={p}
              onClick={() => selectPrompt(p)}
              disabled={disabled}
              className="text-left text-xs px-2 py-2 rounded-lg transition-all disabled:opacity-40 flex items-start gap-2"
              style={{ color: 'var(--text-secondary)' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.07)'; e.currentTarget.style.color = 'var(--text-primary)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-secondary)' }}
            >
              <span className="mt-0.5 opacity-50 text-[10px]">↵</span>
              {p}
            </button>
          ))}
        </div>
      )}

      {/* ── Input row ───────────────────────────────────────── */}
      <div
        className="flex items-end gap-2 rounded-2xl px-3 py-2 transition-all"
        style={{
          background: 'var(--bg-card)',
          border: `1px solid ${value ? 'rgba(139,92,246,0.4)' : 'rgba(139,92,246,0.2)'}`,
          boxShadow: value ? '0 0 0 3px rgba(139,92,246,0.08)' : 'none',
        }}
      >
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => {
            if (e.target.value.length <= MAX_CHARS) {
              setValue(e.target.value)
            }
            e.target.style.height = 'auto'
            e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            selectedUniverse
              ? `Nhắn tin về vũ trụ "${selectedUniverse.name}"… (Enter gửi · Shift+Enter xuống dòng)`
              : 'Nhắn tin với AI Agent… (Enter để gửi, Shift+Enter xuống dòng)'
          }
          disabled={disabled}
          rows={1}
          className="flex-1 bg-transparent resize-none text-sm outline-none px-1 py-1.5 disabled:opacity-50 placeholder:text-secondary"
          style={{ color: 'var(--text-primary)', minHeight: '36px', maxHeight: '120px' }}
        />

        {/* Clear button — visible when text exists */}
        {value && !disabled && (
          <Tip text="Xóa nội dung đang nhập">
            <button
              onClick={clearInput}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-secondary hover:text-primary hover:bg-white/8 transition-all flex-shrink-0"
            >
              <Eraser size={13} />
            </button>
          </Tip>
        )}

        {/* Send button */}
        <Tip text={disabled ? 'AI đang trả lời…' : 'Gửi tin nhắn (Enter)'}>
          <button
            onClick={submit}
            disabled={!value.trim() || disabled || charCount > MAX_CHARS}
            className={cn(
              'w-10 h-10 rounded-xl flex items-center justify-center transition-all flex-shrink-0',
              value.trim() && !disabled && charCount <= MAX_CHARS
                ? 'bg-gradient-to-br from-violet-600 to-purple-700 text-white shadow-lg shadow-violet-600/30 hover:shadow-violet-600/50 hover:scale-105'
                : 'text-secondary cursor-not-allowed'
            )}
            style={!value.trim() || disabled ? { background: 'var(--bg-secondary)' } : {}}
          >
            {disabled
              ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              : <Send size={15} />
            }
          </button>
        </Tip>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between px-1">
        <p className="text-[11px] text-secondary flex items-center gap-1">
          <span className="opacity-60">AI có thể mắc lỗi. Luôn xem xét trước khi đăng.</span>
        </p>
        {charCount > 0 && (
          <p className={cn('text-[10px] font-mono tabular-nums', charCount > MAX_CHARS * 0.9 ? 'text-orange-400' : 'text-secondary')}>
            {charCount}/{MAX_CHARS}
          </p>
        )}
      </div>
    </div>
  )
}
