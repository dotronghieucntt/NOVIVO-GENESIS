/**
 * Planning Page — Lên Kế Hoạch Nội Dung
 *
 * "AI gợi ý → chọn → tạo kịch bản → lưu vào Kanban → sản xuất."
 * 3 luồng: Generate AI topics · Quản lý ý tưởng · Xem kịch bản
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  CalendarPlus, Loader2, RefreshCw, FileText, Music, Hash,
  Mic, Wand2, Eye, Zap, Bot, Plus, Trash2, Check, X,
  ChevronDown, ChevronRight, Sparkles, BookOpen, Clock, Tag,
  AlertTriangle, Save, ArrowRight, RotateCcw, Copy, Cpu,
} from 'lucide-react'
import { planningApi, universeApi } from '@/lib/api'
import { asArray, asStringArray } from '@/lib/normalize'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { useSettings } from '@/components/Layout/RightPanel'
import { INPUT, SELECT, BTN_PRIMARY, BTN_GHOST, ICON_BTN, CARD } from '@/lib/uiTokens'

// ─── Constants ────────────────────────────────────────────────────────────────
const KANBAN_STATUSES = ['Ý tưởng', 'Đang tạo AI', 'Hoàn thiện', 'Đã đăng']
const STATUS_COLORS = {
  'Ý tưởng':     'bg-gray-500/15 text-gray-300 border-gray-500/30',
  'Đang tạo AI': 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  'Hoàn thiện':  'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  'Đã đăng':     'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
}
const CHANNELS = ['TikTok chung', 'TikTok 1', 'TikTok 2', 'YouTube Shorts', 'YouTube', 'Facebook Reels']

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xóa', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div
      className='fixed inset-0 z-[9999] flex items-center justify-center p-4'
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className='bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl'
        onClick={e => e.stopPropagation()}
      >
        <div className='flex flex-col items-center gap-3 mb-3'>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className='text-sm font-semibold text-white text-center'>{title}</h3>
          <p className='text-xs text-gray-500 text-center leading-relaxed break-words'>{message}</p>
        </div>
        <div className='flex gap-2'>
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Script Viewer Panel ───────────────────────────────────────────────────────
function CopyBtn({ text, label = 'Copy' }) {
  const [copied, setCopied] = useState(false)
  const doCopy = async () => {
    try {
      await navigator.clipboard.writeText(text || '')
      setCopied(true); toast.success('Đã sao chép'); setTimeout(() => setCopied(false), 2000)
    } catch { toast.error('Không thể sao chép') }
  }
  return (
    <button onClick={doCopy} className='relative flex items-center gap-1 text-xs px-2 py-1 bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 rounded-lg border border-violet-500/30 transition-colors flex-shrink-0 before:content-[""] before:absolute before:-inset-2.5'>
      {copied ? <Check size={11} /> : <Copy size={11} />} {label}
    </button>
  )
}

function ScriptPanel({ script, onClose }) {
  const isNew = Boolean(script.full_story || script.video_prompt)
  const shots = asArray(script.shot_list)
  const segments = asArray(script.segments)
  return (
    <div className={CARD + ' space-y-3'}>
      <div className='flex items-center gap-2 flex-wrap'>
        <FileText size={15} className='text-violet-400 flex-shrink-0' />
        <h3 className='font-bold text-sm text-white flex-1 min-w-0'>{script.title || 'Kịch bản'}</h3>
        {isNew && script.target_model && (
          <span className='text-xs px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 flex items-center gap-1'><Cpu size={10} /> {script.target_model}</span>
        )}
        {script.total_duration && (
          <Tooltip text='Tổng thời lượng kịch bản.' position='left' maxWidth={160}>
            <span className='text-xs text-gray-500 flex items-center gap-1 cursor-default'><Clock size={10} />{script.total_duration}s</span>
          </Tooltip>
        )}
        <Tooltip text='Đóng kịch bản.' position='left' maxWidth={120}>
          <button onClick={onClose} className={ICON_BTN + ' min-h-[40px] min-w-[40px]'}><X size={14} /></button>
        </Tooltip>
      </div>

      {/* NEW FORMAT — Full Story */}
      {isNew && script.full_story && (
        <div className='rounded-xl px-4 py-3 bg-amber-500/8 border border-amber-500/20 space-y-1'>
          <p className='text-xs font-semibold text-amber-300 mb-1 flex items-center gap-1.5'><Zap size={11} /> Full Story — câu chuyện đầy đủ của ý tưởng</p>
          <p className='text-sm text-gray-200 whitespace-pre-wrap leading-relaxed'>{script.full_story}</p>
        </div>
      )}

      {/* NEW FORMAT — Video Prompt (deliverable chính, có Copy) */}
      {isNew && script.video_prompt && (
        <div className='rounded-xl p-3 bg-gray-950 border border-violet-500/30 space-y-2'>
          <div className='flex items-center gap-2'>
            <p className='text-xs font-semibold text-violet-300 flex items-center gap-1.5 flex-1'><Wand2 size={11} /> Prompt cho {script.target_model || 'AI Video'} (copy & dán vào tool)</p>
            <CopyBtn text={script.video_prompt} label='Copy prompt' />
          </div>
          <pre className='text-xs text-emerald-100 whitespace-pre-wrap break-words font-mono leading-relaxed bg-gray-900 rounded-lg p-2.5 border border-gray-800 max-h-60 overflow-y-auto'>{script.video_prompt}</pre>
        </div>
      )}

      {/* NEW FORMAT — Shot list */}
      {isNew && shots.length > 0 && (
        <div className='space-y-2'>
          <p className='text-xs font-semibold text-gray-500 uppercase tracking-wide'>{shots.length} shot</p>
          <div className='space-y-2 max-h-56 overflow-y-auto pr-1'>
            {shots.map((sh, i) => (
              <div key={i} className='bg-gray-950 rounded-xl p-3.5 space-y-1 border border-gray-800'>
                <div className='flex items-center gap-2'>
                  <span className='text-xs font-bold px-2 py-0.5 rounded-md bg-violet-500/20 text-violet-300'>Shot {sh.shot || i + 1}</span>
                  {sh.duration && <span className='ml-auto text-xs text-gray-500'>{sh.duration}s</span>}
                </div>
                {sh.visual && <p className='text-xs text-gray-300'><span className='text-amber-300/80'>Visual:</span> {sh.visual}</p>}
                {sh.camera && <p className='text-xs text-gray-400'><span className='text-cyan-300/80'>Camera:</span> {sh.camera}</p>}
                {sh.motion && <p className='text-xs text-gray-400'><span className='text-cyan-300/80'>Motion:</span> {sh.motion}</p>}
                {sh.dialogue && <p className='text-xs text-violet-200'><span className='text-violet-400'>Dialogue:</span> {sh.dialogue}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* NEW FORMAT — Voiceover / Visual style / Negative prompt */}
      {isNew && script.voiceover_script && (
        <div className='rounded-xl p-3 bg-gray-950 border border-gray-800 space-y-1.5'>
          <div className='flex items-center gap-2'>
            <p className='text-xs font-semibold text-violet-300 flex items-center gap-1.5 flex-1'><Mic size={11} /> Voiceover / Narration</p>
            <CopyBtn text={script.voiceover_script} />
          </div>
          <p className='text-sm text-gray-200 whitespace-pre-wrap'>{script.voiceover_script}</p>
        </div>
      )}
      {isNew && script.visual_style && (
        <div className='bg-gray-950 rounded-xl p-3 border border-gray-800'>
          <p className='text-xs text-gray-500 mb-1 flex items-center gap-1.5'><Eye size={11} /> Visual style</p>
          <p className='text-xs text-white'>{script.visual_style}</p>
        </div>
      )}
      {isNew && script.negative_prompt && (
        <div className='bg-gray-950 rounded-xl p-3 border border-gray-800'>
          <p className='text-xs text-gray-500 mb-1'>Negative prompt</p>
          <p className='text-xs text-red-200/80'>{script.negative_prompt}</p>
        </div>
      )}

      {/* LEGACY FALLBACK — kịch bản cũ dạng segments */}
      {!isNew && script.hook && (
        <div className='rounded-xl px-4 py-3 bg-amber-500/8 border border-amber-500/20'>
          <p className='text-xs font-semibold text-amber-300 mb-1.5 flex items-center gap-1.5'>
            <Zap size={11} /> Hook (3 giây đầu)
          </p>
          <p className='text-sm text-white italic'>"{script.hook}"</p>
        </div>
      )}
      {!isNew && segments.length > 0 && (
        <div className='space-y-2'>
          <p className='text-xs font-semibold text-gray-500 uppercase tracking-wide'>{segments.length} phân đoạn</p>
          <div className='space-y-2 max-h-72 overflow-y-auto pr-1'>
            {segments.map((seg, i) => (
              <div key={i} className='bg-gray-950 rounded-xl p-3.5 space-y-2 border border-gray-800'>
                <div className='flex items-center gap-2'>
                  <span className='text-xs font-bold px-2 py-0.5 rounded-md bg-violet-500/20 text-violet-300'>Đoạn {seg.segment_number}</span>
                  <span className='ml-auto text-xs text-gray-500'>{seg.duration}s</span>
                </div>
                {seg.voiceover && (
                  <p className='text-sm'>
                    <span className='text-violet-400 text-xs flex items-center gap-1 mb-0.5'><Mic size={10} /> Lời thoại AI</span>
                    <span className='text-gray-200'>"{seg.voiceover}"</span>
                  </p>
                )}
                {seg.on_screen_text && (
                  <p className='text-sm'>
                    <span className='text-emerald-400 text-xs flex items-center gap-1 mb-0.5'><Eye size={10} /> Text màn hình</span>
                    <span className='text-emerald-200'>{seg.on_screen_text}</span>
                  </p>
                )}
                {seg.visual_prompt && (
                  <p className='text-xs italic text-amber-200/70 flex items-start gap-1'>
                    <Wand2 size={10} className='mt-0.5 flex-shrink-0 text-amber-400' />{seg.visual_prompt}
                  </p>
                )}
                {seg.transition && <p className='text-xs text-gray-600'>Chuyển cảnh: {seg.transition}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
        {script.background_music && (
          <div className='bg-gray-950 rounded-xl p-3 border border-gray-800'>
            <p className='text-xs text-gray-500 mb-1 flex items-center gap-1.5'><Music size={11} /> Nhạc nền</p>
            <p className='text-sm text-white'>{script.background_music}</p>
          </div>
        )}
        {asStringArray(script.hashtags).length > 0 && (
          <div className='bg-gray-950 rounded-xl p-3 border border-gray-800'>
            <p className='text-xs text-gray-500 mb-1 flex items-center gap-1.5'><Hash size={11} /> Hashtags</p>
            <div className='flex flex-wrap gap-1'>
              {asStringArray(script.hashtags).map(h => <span key={h} className='text-xs text-violet-300 break-all'>{h}</span>)}
            </div>
          </div>
        )}
      </div>

      {script.ai_tools && (
        <div className='rounded-xl p-3 text-xs bg-violet-500/8 border border-violet-500/20'>
          <p className='font-semibold text-violet-300 mb-1 flex items-center gap-1.5'><Bot size={11} /> Pipeline AI gợi ý</p>
          <p className='text-gray-400'>{script.ai_tools}</p>
        </div>
      )}
    </div>
  )
}

// ─── AI Topic Card ─────────────────────────────────────────────────────────────
function AiTopicCard({ topic, index, onGenScript, loading }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06 }}
      className={CARD + ' space-y-3 hover:border-violet-700/50 transition-colors'}
    >
      <div className='flex items-start justify-between gap-2'>
        <div className='flex items-center gap-2 flex-1 min-w-0'>
          <div
            className='w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold text-white flex-shrink-0'
            style={{ background: `hsl(${260 + index * 30}, 70%, 55%)` }}
          >
            {index + 1}
          </div>
          <h3 className='font-semibold text-sm text-white leading-snug'>{topic.title}</h3>
        </div>
        <Tooltip text='Tạo kịch bản đầy đủ từ ý tưởng này (lưu vào Kanban).' position='left' maxWidth={240}>
          <button
            onClick={() => onGenScript(topic)}
            disabled={loading}
            className={BTN_PRIMARY + ' text-xs py-2 flex-shrink-0'}
          >
            {loading ? <Loader2 size={11} className='animate-spin' /> : <ArrowRight size={11} />}
            {loading ? 'Đang viết...' : 'Tạo kịch bản'}
          </button>
        </Tooltip>
      </div>

      {topic.angle && (
        <p className='text-xs text-gray-400'>
          <span className='text-violet-400 font-medium'>Góc: </span>{topic.angle}
        </p>
      )}
      {topic.hook && (
        <div className='rounded-lg px-3 py-1.5 text-xs italic text-gray-300 bg-violet-500/8 border-l-2 border-violet-500/50'>
          {topic.hook}
        </div>
      )}
      {topic.knowledge_source && topic.knowledge_source !== 'Giáo dục ISO chung' && (
        <p className='text-xs text-gray-500 flex items-center gap-1'>
          <BookOpen size={9} className='text-violet-400' />{topic.knowledge_source}
        </p>
      )}
      <div className='flex items-center gap-2 flex-wrap'>
        {topic.estimated_duration && (
          <Tooltip text='Thời lượng video dự kiến.' position='bottom' maxWidth={160}>
            <span className='text-xs text-gray-500 flex items-center gap-1 cursor-default'>
              <Clock size={9} />{topic.estimated_duration}s
            </span>
          </Tooltip>
        )}
        {asStringArray(topic.tags).slice(0, 3).map(t => (
          <Tooltip key={t} text={`Tag: ${t}`} position='bottom' maxWidth={140}>
            <span className='text-xs px-1.5 py-0.5 rounded-full bg-violet-500/12 text-violet-300 border border-violet-500/20 cursor-default max-w-[140px] truncate inline-block'>{t}</span>
          </Tooltip>
        ))}
      </div>
    </motion.div>
  )
}

// ─── Idea Row ─────────────────────────────────────────────────────────────────
function IdeaRow({ idea, onUpdate, onDelete, onGenScript }) {
  const [editingTopic, setEditingTopic]   = useState(false)
  const [editingAngle, setEditingAngle]   = useState(false)
  const [draftTopic, setDraftTopic]       = useState(idea.topic)
  const [draftAngle, setDraftAngle]       = useState(idea.angle)
  const [loadingScript, setLoadingScript] = useState(false)
  const [confirmDel, setConfirmDel]       = useState(false)
  const [statusOpen, setStatusOpen]       = useState(false)

  const commitTopic = () => {
    if (draftTopic.trim() && draftTopic !== idea.topic) onUpdate(idea.id, { topic: draftTopic.trim() })
    setEditingTopic(false)
  }
  const commitAngle = () => {
    if (draftAngle !== idea.angle) onUpdate(idea.id, { angle: draftAngle.trim() })
    setEditingAngle(false)
  }
  const handleGenScript = async () => {
    setLoadingScript(true)
    try { await onGenScript(idea) } finally { setLoadingScript(false) }
  }

  const color = STATUS_COLORS[idea.status] || STATUS_COLORS['Ý tưởng']

  return (
    <div className={CARD + ' space-y-2 group'}>
      <div className='flex items-start gap-2'>
        {/* Status pill */}
        <div className='relative flex-shrink-0 pt-0.5'>
          <Tooltip text='Nhấn để đổi trạng thái ý tưởng.' position='right' maxWidth={200}>
            <button
              onClick={() => setStatusOpen(v => !v)}
              className={`relative text-xs font-semibold px-2 py-0.5 rounded-full border cursor-pointer transition-opacity hover:opacity-80 before:content-[""] before:absolute before:-inset-2.5 ${color}`}
            >
              {idea.status}
            </button>
          </Tooltip>
          <AnimatePresence>
            {statusOpen && (
              <motion.div
                initial={{ opacity: 0, y: 4, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.95 }}
                transition={{ duration: 0.1 }}
                className='absolute left-0 top-7 z-50 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl min-w-[140px] py-1 overflow-hidden'
                onClick={e => e.stopPropagation()}
              >
                {KANBAN_STATUSES.map(s => (
                  <button
                    key={s}
                    onClick={() => { onUpdate(idea.id, { status: s }); setStatusOpen(false) }}
                    className={`w-full text-left px-3 py-1.5 text-xs transition-colors hover:bg-gray-800 ${s === idea.status ? 'text-violet-300 font-semibold' : 'text-gray-400 hover:text-white'}`}
                  >
                    {s}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Content */}
        <div className='flex-1 min-w-0 space-y-1'>
          {editingTopic ? (
            <div className='flex items-center gap-1.5'>
              <input
                autoFocus
                value={draftTopic}
                onChange={e => setDraftTopic(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') commitTopic(); if (e.key === 'Escape') setEditingTopic(false) }}
                onBlur={commitTopic}
                className={INPUT + ' text-sm py-1 h-9'}
              />
              <Tooltip text='Lưu tiêu đề.' position='top' maxWidth={120}>
                <button onClick={commitTopic} className='relative p-1 text-emerald-400 hover:text-emerald-300 before:content-[""] before:absolute before:-inset-2.5'><Check size={12} /></button>
              </Tooltip>
            </div>
          ) : (
            <Tooltip text='Double-click để sửa tiêu đề ý tưởng.' position='top' maxWidth={200}>
              <p
                className='text-sm font-semibold text-white cursor-text hover:text-violet-300 transition-colors truncate'
                onDoubleClick={() => { setEditingTopic(true); setDraftTopic(idea.topic) }}
              >
                {idea.topic}
              </p>
            </Tooltip>
          )}

          {editingAngle ? (
            <div className='flex items-center gap-1.5'>
              <input
                autoFocus
                value={draftAngle}
                onChange={e => setDraftAngle(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') commitAngle(); if (e.key === 'Escape') setEditingAngle(false) }}
                onBlur={commitAngle}
                placeholder='Góc tiếp cận...'
                className={INPUT + ' text-xs py-1 h-8'}
              />
              <Tooltip text='Lưu góc tiếp cận.' position='top' maxWidth={120}>
                <button onClick={commitAngle} className='relative p-1 text-emerald-400 hover:text-emerald-300 before:content-[""] before:absolute before:-inset-2.5'><Check size={12} /></button>
              </Tooltip>
            </div>
          ) : (
            <Tooltip text='Double-click để sửa góc tiếp cận.' position='top' maxWidth={200}>
              <p
                className='text-xs text-gray-500 cursor-text hover:text-gray-400 transition-colors truncate'
                onDoubleClick={() => { setEditingAngle(true); setDraftAngle(idea.angle || '') }}
              >
                {idea.angle || <span className='italic opacity-50'>Chưa có góc tiếp cận...</span>}
              </p>
            </Tooltip>
          )}

          <div className='flex items-center gap-2'>
            {idea.channel && (
              <Tooltip text={`Kênh: ${idea.channel}`} position='bottom' maxWidth={160}>
                <span className='text-xs text-gray-600 flex items-center gap-1 cursor-default'><Tag size={9} />{idea.channel}</span>
              </Tooltip>
            )}
            <span className='text-xs text-gray-700 flex items-center gap-1'>
              <Clock size={9} />
              {idea.created_at ? new Date(idea.created_at).toLocaleDateString('vi-VN') : ''}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className='flex items-center gap-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity flex-shrink-0'>
          <Tooltip text='Tạo kịch bản đầy đủ từ ý tưởng này.' position='left' maxWidth={220}>
            <button onClick={handleGenScript} disabled={loadingScript} className={ICON_BTN + ' text-violet-400 hover:text-violet-300 min-h-[40px] min-w-[40px]'}>
              {loadingScript ? <Loader2 size={13} className='animate-spin' /> : <Sparkles size={13} />}
            </button>
          </Tooltip>
          <Tooltip text='Xóa ý tưởng này. Không thể khôi phục.' position='left' maxWidth={200}>
            <button onClick={() => setConfirmDel(true)} className={ICON_BTN + ' text-red-400 hover:text-red-300 min-h-[40px] min-w-[40px]'}>
              <Trash2 size={13} />
            </button>
          </Tooltip>
        </div>
      </div>

      <AnimatePresence>
        {confirmDel && (
          <ConfirmModal
            title='Xóa ý tưởng?'
            message={`"${idea.topic}" sẽ bị xóa vĩnh viễn. Thao tác này không thể khôi phục.`}
            onConfirm={() => { setConfirmDel(false); onDelete(idea.id) }}
            onCancel={() => setConfirmDel(false)}
            confirmLabel='Xóa'
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function PlanningPage() {
  const { aiStyle, voiceTone } = useSettings()
  const [universes, setUniverses]         = useState([])
  const [universeId, setUniverseId]       = useState('')
  const [channel, setChannel]             = useState('TikTok chung')
  const [numTopics, setNumTopics]         = useState(3)
  const [duration, setDuration]           = useState(60)

  const [aiTopics, setAiTopics]           = useState([])
  const [loadingTopics, setLoadingTopics] = useState(false)
  const [showAiSection, setShowAiSection] = useState(true)

  const [ideas, setIdeas]                 = useState([])
  const [loadingIdeas, setLoadingIdeas]   = useState(true)
  const [filterStatus, setFilterStatus]   = useState('all')
  const [showAddForm, setShowAddForm]     = useState(false)

  const [newTopic, setNewTopic]           = useState('')
  const [newAngle, setNewAngle]           = useState('')
  const [newChannel, setNewChannel]       = useState('TikTok chung')
  const [addLoading, setAddLoading]       = useState(false)

  const [script, setScript]               = useState(null)
  const [loadingScript, setLoadingScript] = useState(false)
  const [scriptingFor, setScriptingFor]   = useState(null)

  useEffect(() => {
    universeApi.listUniverses()
      .then(r => {
        const list = Array.isArray(r.data) ? r.data : (r.data?.items || [])
        setUniverses(list)
        if (list.length > 0) setUniverseId(String(list[0].id))
      })
      .catch(() => {})
  }, [])

  const loadIdeas = useCallback(async (uId) => {
    setLoadingIdeas(true)
    try {
      const params = { limit: 100 }
      if (uId) params.universe_id = parseInt(uId)
      const res = await planningApi.listIdeas(params)
      setIdeas(res.data.items || [])
    } catch { toast.error('Không thể tải ý tưởng') } finally { setLoadingIdeas(false) }
  }, [])

  useEffect(() => { loadIdeas(universeId) }, [loadIdeas, universeId])

  const handleGenerate = async () => {
    setLoadingTopics(true)
    setAiTopics([])
    setScript(null)
    setShowAiSection(true)
    try {
      const res = await planningApi.generateTopics({
        channel,
        num_topics: numTopics,
        extra_context: '',
        duration_seconds: duration,
        universe_id: universeId ? parseInt(universeId) : undefined,
      })
      const topics = res.data.topics || []
      setAiTopics(topics)
      const saved = []
      let duplicates = 0
      let failures = 0
      for (const t of topics) {
        try {
          const r = await planningApi.createIdea({ topic: t.title, angle: t.angle || '', channel, universe_id: universeId ? parseInt(universeId) : undefined })
          saved.push(r.data)
        } catch (e) {
          if (e.response?.status === 409) duplicates += 1
          else failures += 1
        }
      }
      if (saved.length > 0) {
        setIdeas(prev => [...saved, ...prev])
        toast.success(`Đã lưu ${saved.length} ý tưởng vào danh sách!`)
      }
      if (duplicates > 0) toast(`Bỏ qua ${duplicates} ý tưởng bị trùng lịch sử.`)
      // Previously silent: a non-409 failure (network blip, 500) here just vanished the
      // topic — no error shown — while the success toast above still fired for the rest,
      // making it look like everything generated was saved.
      if (failures > 0) toast.error(`Không thể lưu ${failures} ý tưởng do lỗi kết nối.`)
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Không thể tạo chủ đề. Kiểm tra API key.')
    } finally { setLoadingTopics(false) }
  }

  const handleAddIdea = async () => {
    if (!newTopic.trim()) return
    setAddLoading(true)
    try {
      const res = await planningApi.createIdea({ topic: newTopic.trim(), angle: newAngle.trim(), channel: newChannel })
      setIdeas(prev => [res.data, ...prev])
      setNewTopic(''); setNewAngle(''); setShowAddForm(false)
      toast.success('Đã thêm ý tưởng!')
    } catch { toast.error('Không thể thêm ý tưởng') } finally { setAddLoading(false) }
  }

  const handleUpdateIdea = async (id, data) => {
    try {
      const res = await planningApi.updateIdea(id, data)
      setIdeas(prev => prev.map(i => i.id === id ? res.data : i))
    } catch { toast.error('Không thể cập nhật') }
  }

  const handleDeleteIdea = async (id) => {
    try {
      await planningApi.deleteIdea(id)
      setIdeas(prev => prev.filter(i => i.id !== id))
      toast.success('Đã xóa')
    } catch { toast.error('Không thể xóa') }
  }

  const handleGenScript = async (item) => {
    const topicText = item.title || item.topic
    setScriptingFor(topicText)
    setScript(null)
    setLoadingScript(true)
    try {
      const res = await planningApi.createScript({
        topic: topicText,
        angle: item.angle || '',
        duration_seconds: duration,
        channel,
        target_model: aiStyle,
        style_notes: voiceTone,
        save: true,
        universe_id: universeId ? parseInt(universeId) : undefined,
      })
      setScript(res.data.script)
      toast.success('Đã tạo Prompt AI Video + Full Story, lưu vào Kanban!')
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Không thể tạo kịch bản.')
    } finally { setLoadingScript(false); setScriptingFor(null) }
  }

  const filteredIdeas = filterStatus === 'all' ? ideas : ideas.filter(i => i.status === filterStatus)
  const statusCounts  = KANBAN_STATUSES.reduce((acc, s) => { acc[s] = ideas.filter(i => i.status === s).length; return acc }, {})

  return (
    <div className='flex-1 flex flex-col overflow-hidden bg-gray-950'>
      {/* ─── Header ─── */}
      <div className='flex flex-col lg:flex-row items-start lg:items-center justify-between px-4 sm:px-6 py-3 border-b border-gray-800 flex-shrink-0 gap-3'>
        <div className='flex items-center gap-2 w-full lg:w-auto'>
          <div className='w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center flex-shrink-0'>
            <CalendarPlus size={16} className='text-violet-400' />
          </div>
          <div className='min-w-0'>
            <h1 className='text-base font-bold text-white'>Lên Kế Hoạch Nội Dung</h1>
            <p className='text-xs text-gray-500'>AI gợi ý → tạo kịch bản → lưu vào Kanban sản xuất</p>
          </div>
        </div>

        <div className='flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto'>
          <div className='grid grid-cols-2 sm:flex sm:flex-row gap-2 flex-1'>
            <Tooltip text='Vũ trụ context — canvas gap sẽ được inject vào kịch bản AI tạo.' position='bottom' maxWidth={260} className='min-w-0'>
              <select className={`${SELECT} w-full sm:w-[140px] text-xs py-2 truncate`} value={universeId} onChange={e => setUniverseId(e.target.value)}>
                <option value=''>Không có Universe</option>
                {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </Tooltip>
            <Tooltip text='Kênh ảnh hưởng đến style AI tạo chủ đề và kịch bản.' position='bottom' maxWidth={240} className='min-w-0'>
              <select className={`${SELECT} w-full sm:w-[130px] text-xs py-2 truncate`} value={channel} onChange={e => setChannel(e.target.value)}>
                {CHANNELS.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </Tooltip>
            <Tooltip text='Số lượng ý tưởng AI tạo ra mỗi lần nhấn Generate.' position='bottom' maxWidth={220} className='min-w-0'>
              <select className={`${SELECT} w-full sm:w-[120px] text-xs py-2 truncate`} value={numTopics} onChange={e => setNumTopics(Number(e.target.value))}>
                {[2, 3, 4, 5].map(n => <option key={n} value={n}>{n} ý tưởng</option>)}
              </select>
            </Tooltip>
            <Tooltip text='Thời lượng video mặc định khi AI viết kịch bản.' position='bottom' maxWidth={220} className='min-w-0'>
              <select className={`${SELECT} w-full sm:w-[100px] text-xs py-2 truncate`} value={duration} onChange={e => setDuration(Number(e.target.value))}>
                {[30, 45, 60, 90, 120, 180].map(d => <option key={d} value={d}>{d}s</option>)}
              </select>
            </Tooltip>
          </div>
          <div className='grid grid-cols-2 sm:flex gap-2'>
            <Tooltip text='Thêm ý tưởng thủ công (không cần AI).' position='bottom' maxWidth={200} className='w-full sm:w-auto'>
              <button onClick={() => setShowAddForm(v => !v)} className={BTN_GHOST + ' w-full sm:w-auto text-xs py-2'}>
                <Plus size={13} /> Thêm thủ công
              </button>
            </Tooltip>
            <Tooltip text={`AI tạo ${numTopics} ý tưởng mới cho kênh "${channel}" — tránh trùng với 30 ngày gần nhất.`} position='bottom' maxWidth={280} className='w-full sm:w-auto'>
              <button onClick={handleGenerate} disabled={loadingTopics} className={BTN_PRIMARY + ' w-full sm:w-auto text-xs py-2'}>
                {loadingTopics ? <Loader2 size={13} className='animate-spin' /> : <CalendarPlus size={13} />}
                {loadingTopics ? 'Đang tạo...' : 'Tạo ý tưởng AI'}
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      {/* ─── Body ─── */}
      <div className='flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4'>

        {/* Add Idea Form */}
        <AnimatePresence>
          {showAddForm && (
            <motion.div
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className={CARD + ' space-y-3 border-violet-700/40'}
            >
              <div className='flex items-center justify-between'>
                <p className='text-xs font-semibold text-violet-300 uppercase tracking-wide'>Thêm ý tưởng thủ công</p>
                <Tooltip text='Đóng form.' position='left' maxWidth={100}>
                  <button onClick={() => setShowAddForm(false)} className={ICON_BTN + ' min-h-[40px] min-w-[40px]'}><X size={14} /></button>
                </Tooltip>
              </div>
              <Tooltip text='Nhập tiêu đề / chủ đề của video.' position='top' maxWidth={200} className="w-full">
                <input
                  autoFocus
                  value={newTopic}
                  onChange={e => setNewTopic(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleAddIdea()}
                  placeholder='Tiêu đề / chủ đề video...'
                  className={INPUT}
                />
              </Tooltip>
              <Tooltip text='Góc tiếp cận: POV, so sánh, tiết lộ... (tùy chọn).' position='top' maxWidth={240} className="w-full">
                <input
                  value={newAngle}
                  onChange={e => setNewAngle(e.target.value)}
                  placeholder='Góc tiếp cận (tùy chọn)...'
                  className={INPUT}
                />
              </Tooltip>
              <Tooltip text='Kênh sẽ đăng video này.' position='top' maxWidth={160} className="w-full">
                <select className={SELECT} value={newChannel} onChange={e => setNewChannel(e.target.value)}>
                  {CHANNELS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </Tooltip>
              <div className='flex gap-2 justify-end'>
                <button onClick={() => setShowAddForm(false)} className={BTN_GHOST + ' text-xs'}>Hủy</button>
                <Tooltip text='Lưu ý tưởng vào danh sách.' position='top' maxWidth={180}>
                  <button onClick={handleAddIdea} disabled={!newTopic.trim() || addLoading} className={BTN_PRIMARY + ' text-xs'}>
                    {addLoading ? <Loader2 size={12} className='animate-spin' /> : <Save size={12} />}
                    Thêm
                  </button>
                </Tooltip>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Script Loading */}
        <AnimatePresence>
          {loadingScript && !script && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className='flex items-center gap-3 py-6 text-gray-500 justify-center px-4'
            >
              <Loader2 size={18} className='animate-spin text-violet-400 flex-shrink-0' />
              <span className='text-sm min-w-0 break-words'>Đang viết kịch bản cho "{scriptingFor}"...</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Script Panel */}
        <AnimatePresence>
          {script && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <ScriptPanel script={script} onClose={() => setScript(null)} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* AI Suggestions */}
        <AnimatePresence>
          {(aiTopics.length > 0 || loadingTopics) && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className='flex items-center justify-between mb-3'>
                <Tooltip text='Thu gọn / mở rộng phần gợi ý AI.' position='right' maxWidth={200}>
                  <button
                    onClick={() => setShowAiSection(v => !v)}
                    className='flex items-center gap-2 text-sm font-semibold text-white hover:text-violet-300 transition-colors'
                  >
                    <Sparkles size={14} className='text-violet-400' />
                    {loadingTopics ? 'Đang tạo ý tưởng...' : `${aiTopics.length} gợi ý AI mới`}
                    {showAiSection ? <ChevronDown size={13} className='text-gray-500' /> : <ChevronRight size={13} className='text-gray-500' />}
                  </button>
                </Tooltip>
                {!loadingTopics && aiTopics.length > 0 && (
                  <Tooltip text='Tạo lại bộ ý tưởng mới.' position='left' maxWidth={160}>
                    <button onClick={handleGenerate} className={BTN_GHOST + ' text-xs py-1.5'}>
                      <RotateCcw size={11} /> Tạo lại
                    </button>
                  </Tooltip>
                )}
              </div>

              {showAiSection && (
                <div className='grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3'>
                  {loadingTopics
                    ? [1, 2, 3].map(i => (
                        <div key={i} className={CARD + ' animate-pulse space-y-2'}>
                          <div className='h-3 rounded bg-gray-800 w-3/4' />
                          <div className='h-2 rounded bg-gray-800 w-1/2' />
                          <div className='h-2 rounded bg-gray-800 w-2/3' />
                        </div>
                      ))
                    : aiTopics.map((t, i) => (
                        <AiTopicCard
                          key={i}
                          topic={t}
                          index={i}
                          onGenScript={handleGenScript}
                          loading={scriptingFor === t.title && loadingScript}
                        />
                      ))
                  }
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Ideas List */}
        <div>
          <div className='flex items-center gap-2 mb-3'>
            <div className='flex items-center gap-2 flex-1 min-w-0 overflow-x-auto scrollbar-hide -mx-0.5 px-0.5 py-0.5'>
              <Tooltip text='Xem tất cả ý tưởng.' position='bottom' maxWidth={160}>
                <button
                  onClick={() => setFilterStatus('all')}
                  className={`flex-shrink-0 whitespace-nowrap text-xs px-3 py-2 min-h-[40px] rounded-xl font-medium border transition-colors ${filterStatus === 'all' ? 'bg-violet-600 text-white border-violet-600' : 'text-gray-400 hover:text-white border-gray-700 hover:bg-gray-800'}`}
                >
                  Tất cả ({ideas.length})
                </button>
              </Tooltip>
              {KANBAN_STATUSES.map(s => (
                <Tooltip key={s} text={`Lọc: chỉ xem ý tưởng "${s}".`} position='bottom' maxWidth={160}>
                  <button
                    onClick={() => setFilterStatus(s)}
                    className={`flex-shrink-0 whitespace-nowrap text-xs px-3 py-2 min-h-[40px] rounded-xl font-medium border transition-colors ${filterStatus === s ? 'bg-violet-600 text-white border-violet-600' : 'text-gray-400 hover:text-white border-gray-700 hover:bg-gray-800'}`}
                  >
                    {s} ({statusCounts[s] || 0})
                  </button>
                </Tooltip>
              ))}
            </div>
            <Tooltip text='Tải lại danh sách ý tưởng từ server.' position='bottom' maxWidth={200}>
              <button onClick={() => loadIdeas(universeId)} className={ICON_BTN + ' flex-shrink-0 min-h-[40px] min-w-[40px]'}>
                <RefreshCw size={13} className={loadingIdeas ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
          </div>

          {loadingIdeas ? (
            <div className='flex items-center justify-center py-14 gap-2 text-gray-500'>
              <Loader2 size={16} className='animate-spin text-violet-400' />
              <span className='text-sm'>Đang tải ý tưởng...</span>
            </div>
          ) : filteredIdeas.length === 0 ? (
            <div className='flex flex-col items-center justify-center py-20 text-gray-500'>
              <div className='w-14 h-14 rounded-2xl bg-violet-600/10 flex items-center justify-center mb-3'>
                <CalendarPlus size={24} className='text-violet-400 opacity-60' />
              </div>
              <p className='font-semibold text-gray-400 text-sm mb-1'>
                {filterStatus === 'all' ? 'Chưa có ý tưởng nào' : `Không có ý tưởng "${filterStatus}"`}
              </p>
              <p className='text-xs text-gray-600 text-center max-w-xs'>
                Nhấn <span className='text-violet-400'>Tạo ý tưởng AI</span> để AI gợi ý, hoặc <span className='text-violet-400'>Thêm thủ công</span>.
              </p>
            </div>
          ) : (
            <div className='space-y-3'>
              <AnimatePresence>
                {filteredIdeas.map(idea => (
                  <motion.div
                    key={idea.id}
                    layout
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                  >
                    <IdeaRow
                      idea={idea}
                      onUpdate={handleUpdateIdea}
                      onDelete={handleDeleteIdea}
                      onGenScript={handleGenScript}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>

      </div>
    </div>
  )
}



