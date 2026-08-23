// Trang Hướng Dẫn — giải thích chi tiết từng module cho người mới / tra cứu.
// Cấu trúc (nhóm + icon + label + path) lấy từ menuSchema; nội dung từ data/guideContent.
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, X, ArrowRight, BookOpen, Info } from 'lucide-react'
import { ALL_MENU_GROUPS } from '@/lib/menuSchema'
import { GUIDE_CONTENT } from '@/data/guideContent'
import { INPUT } from '@/lib/uiTokens'

// CARD giữ local — có hover:border + flex flex-col riêng cho guide cards
const CARD = 'bg-gray-900 rounded-2xl border border-gray-800 p-4 sm:p-5 hover:border-gray-700 transition-colors flex flex-col'

function Chip({ active, onClick, label, accent }) {
  const base = 'inline-flex items-center justify-center px-3 py-1.5 min-h-[40px] rounded-lg text-xs font-medium border transition-all whitespace-nowrap flex-shrink-0'
  if (active) {
    const c = accent || '#a78bfa'
    return (
      <button onClick={onClick} className={base} style={{ borderColor: c, backgroundColor: c + '20', color: c }}>
        {label}
      </button>
    )
  }
  return (
    <button onClick={onClick} className={base + ' text-gray-500 hover:text-gray-300 border-gray-800 hover:border-gray-700'}>
      {label}
    </button>
  )
}

function ModuleCard({ item, accent, onDetail }) {
  const navigate = useNavigate()
  const c = GUIDE_CONTENT[item.path]
  const Icon = item.icon
  const tagline = c?.tagline || '—'
  const description = c?.description || 'Chưa có mô tả.'
  const concepts = c?.concepts
  const module = c?.module

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
      <div className='flex items-start gap-3 mb-2.5'>
        <div className='w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0' style={{ backgroundColor: accent + '20', color: accent }}>
          <Icon size={17} />
        </div>
        <div className='flex-1 min-w-0'>
          <div className='flex items-center gap-2 flex-wrap'>
            <h3 className='text-sm font-bold text-white'>{item.label}</h3>
            {module && (
              <span className='text-xs font-bold px-1.5 py-0.5 rounded bg-gray-800 text-gray-400'>MODULE {module}</span>
            )}
          </div>
          <code className='text-xs text-gray-600 font-mono break-all'>{item.path}</code>
        </div>
      </div>

      <p className='text-xs font-semibold mb-1.5' style={{ color: accent }}>{tagline}</p>
      <p className='text-xs leading-relaxed text-gray-400'>{description}</p>

      {concepts && (
        <div className='pt-2.5 mt-2.5 border-t border-gray-800 space-y-1.5'>
          <p className='text-xs uppercase tracking-wide text-gray-600 font-semibold'>Khái niệm cốt lõi</p>
          {concepts.map((cp, i) => (
            <div key={i} className='flex gap-1.5 text-xs text-gray-500 leading-relaxed min-w-0'>
              <span className='mt-[7px] w-1 h-1 rounded-full flex-shrink-0' style={{ backgroundColor: accent }} />
              <span className='min-w-0 break-words'>{cp}</span>
            </div>
          ))}
        </div>
      )}

      <div className='mt-auto pt-3 grid grid-cols-2 gap-2'>
        <button
          onClick={onDetail}
          className='flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium text-gray-400 hover:text-white border border-gray-800 hover:bg-gray-800 transition-colors'
        >
          <Info size={12} /> Chi tiết
        </button>
        <button
          onClick={() => navigate(item.path)}
          className='flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium text-gray-400 hover:text-white border border-gray-800 hover:bg-gray-800 transition-colors'
        >
          Mở module <ArrowRight size={12} />
        </button>
      </div>
    </motion.div>
  )
}

function DetailModal({ item, accent, onClose }) {
  const navigate = useNavigate()
  const c = GUIDE_CONTENT[item.path]
  const Icon = item.icon
  const detail = c?.detail || []

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <motion.div
      className='fixed inset-0 z-[9999] flex items-center justify-center p-4'
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <div className='absolute inset-0 bg-black/70 backdrop-blur-sm' />
      <motion.div
        onClick={e => e.stopPropagation()}
        initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }}
        className='relative w-full max-w-2xl max-h-[85vh] flex flex-col bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl overflow-hidden'
      >
        <div className='flex items-start gap-3 p-5 border-b border-gray-800 flex-shrink-0'>
          <div className='w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0' style={{ backgroundColor: accent + '20', color: accent }}>
            <Icon size={20} />
          </div>
          <div className='flex-1 min-w-0'>
            <div className='flex items-center gap-2 flex-wrap'>
              <h2 className='text-base font-bold text-white'>{item.label}</h2>
              {c?.module && <span className='text-xs font-bold px-1.5 py-0.5 rounded bg-gray-800 text-gray-400'>MODULE {c.module}</span>}
            </div>
            <code className='text-xs text-gray-600 font-mono break-all'>{item.path}</code>
            {c?.tagline && <p className='text-xs font-semibold mt-1' style={{ color: accent }}>{c.tagline}</p>}
          </div>
          <button onClick={onClose} className='min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-colors flex-shrink-0'>
            <X size={16} />
          </button>
        </div>

        <div className='flex-1 overflow-y-auto p-5 space-y-4'>
          {detail.length === 0 ? (
            <p className='text-sm text-gray-600'>Chưa có nội dung chi tiết.</p>
          ) : detail.map((s, i) => (
            <div key={i}>
              {s.title && <h3 className='text-xs font-bold text-white uppercase tracking-wide mb-1.5'>{s.title}</h3>}
              {s.body && (Array.isArray(s.body)
                ? s.body.map((p, j) => <p key={j} className='text-[13px] leading-relaxed text-gray-300 mb-1.5'>{p}</p>)
                : <p className='text-[13px] leading-relaxed text-gray-300'>{s.body}</p>
              )}
              {s.list && (
                <ul className='space-y-1 mt-1'>
                  {s.list.map((li, j) => (
                    <li key={j} className='flex gap-2 text-[13px] leading-relaxed text-gray-400 min-w-0'>
                      <span className='mt-[7px] w-1 h-1 rounded-full flex-shrink-0' style={{ backgroundColor: accent }} />
                      <span className='min-w-0 break-words'>{li}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        <div className='p-4 border-t border-gray-800 flex-shrink-0 flex justify-end gap-2'>
          <button onClick={onClose} className='px-4 py-2 min-h-[40px] rounded-xl text-xs font-medium text-gray-400 hover:text-white border border-gray-800 hover:bg-gray-800 transition-colors'>Đóng</button>
          <button onClick={() => { onClose(); navigate(item.path) }} className='px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 transition-all flex items-center gap-1.5'>
            Mở module <ArrowRight size={12} />
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}

export default function GuidePage() {
  const [q, setQ] = useState('')
  const [activeGroup, setActiveGroup] = useState('all')
  const [detail, setDetail] = useState(null)
  const term = q.trim().toLowerCase()

  const itemMatches = (it) => {
    if (!term) return true
    const c = GUIDE_CONTENT[it.path]
    const hay = `${it.label} ${c?.tagline || ''} ${c?.description || ''}`.toLowerCase()
    return hay.includes(term)
  }

  const visibleGroups = ALL_MENU_GROUPS
    .filter(g => activeGroup === 'all' || g.id === activeGroup)
    .map(g => ({ ...g, items: g.items.filter(itemMatches) }))
    .filter(g => g.items.length > 0)

  return (
    <div className='flex flex-col h-full'>
      {/* Sticky header */}
      <div className='flex-shrink-0 border-b border-gray-800 bg-gray-950/80 backdrop-blur px-4 sm:px-6 py-4'>
        <div className='flex items-center gap-3 mb-3'>
          <div className='w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-cyan-600 flex items-center justify-center'>
            <BookOpen size={20} className='text-white' />
          </div>
          <div>
            <h1 className='text-lg font-bold text-white'>Hướng Dẫn Sử Dụng</h1>
            <p className='text-xs text-gray-500'>Tra cứu nhanh mọi module — chọn nhóm hoặc gõ tìm</p>
          </div>
        </div>

        <div className='relative max-w-md'>
          <Search size={14} className='absolute left-3 top-1/2 -translate-y-1/2 text-gray-600' />
          <input
            className={INPUT + ' pl-9 pr-10 min-h-[40px]'}
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder='Tìm module... (vd: quyền lực, audience, review)'
          />
          {q && (
            <button onClick={() => setQ('')} className='absolute right-0 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-gray-600 hover:text-white'>
              <X size={14} />
            </button>
          )}
        </div>

        <div className='flex items-center gap-1.5 mt-3 overflow-x-auto flex-nowrap pb-1 -mx-1 px-1'>
          <Chip active={activeGroup === 'all' && !term} onClick={() => { setActiveGroup('all'); setQ('') }} label='Tất cả' />
          {ALL_MENU_GROUPS.map(g => (
            <Chip
              key={g.id}
              active={activeGroup === g.id && !term}
              accent={g.accent}
              onClick={() => { setActiveGroup(g.id); setQ('') }}
              label={g.label}
            />
          ))}
        </div>
      </div>

      {/* Body */}
      <div className='flex-1 overflow-y-auto p-4 sm:p-6'>
        <div className='space-y-8 max-w-6xl mx-auto'>
          {visibleGroups.length === 0 ? (
            <div className='text-center py-20 text-gray-600 text-sm px-4 break-words'>Không tìm thấy module nào cho "{q}".</div>
          ) : (
            visibleGroups.map(g => (
              <section key={g.id}>
                <div className='flex items-center gap-2 mb-3'>
                  <span className='w-2 h-2 rounded-full' style={{ backgroundColor: g.accent }} />
                  <h2 className='text-sm font-bold text-white'>{g.label}</h2>
                  <span className='text-xs text-gray-600'>{g.items.length} module</span>
                </div>
                <div className='grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4'>
                  {g.items.map(it => (
                    <ModuleCard key={it.path} item={it} accent={g.accent} onDetail={() => setDetail({ item: it, accent: g.accent })} />
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </div>

      <AnimatePresence>
        {detail && (
          <DetailModal
            key={detail.item.path}
            item={detail.item}
            accent={detail.accent}
            onClose={() => setDetail(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
