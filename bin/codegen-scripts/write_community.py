import pathlib

NEW = """\
/**
 * CommunityPage — Tín Hiệu Cộng Đồng (Community Signal)
 *
 * Thu thập → AI phân tích pattern → Queue cho Orchestrator
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  MessageCircle, Sparkles, Loader2, CheckCircle2, XCircle,
  RefreshCw, PlusCircle, TrendingUp, ThumbsUp, ThumbsDown,
  BarChart2, Send, AlertTriangle, Inbox, ChevronDown,
} from 'lucide-react'
import { communityApi, universeApi, productionApi } from '@/lib/api'
import toast from 'react-hot-toast'

// ─── Tokens ───────────────────────────────────────────────────────────────────
const INPUT       = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors'
const SELECT      = `${INPUT} cursor-pointer`
const BTN_PRIMARY = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'
const BTN_GHOST   = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all disabled:opacity-40'
const ICON_BTN    = 'p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-colors disabled:opacity-40'
const LABEL       = 'block text-xs font-medium text-gray-400 mb-1.5'
const CARD        = 'bg-gray-900 rounded-2xl border border-gray-800 p-4'

// ─── Tooltip ──────────────────────────────────────────────────────────────────
function Tooltip({ text, children, position = 'top', maxWidth = 240 }) {
  if (!text) return children
  const posMap = {
    top:    'bottom-full mb-2 left-1/2 -translate-x-1/2',
    bottom: 'top-full mt-2 left-1/2 -translate-x-1/2',
    left:   'right-full mr-2 top-1/2 -translate-y-1/2',
    right:  'left-full ml-2 top-1/2 -translate-y-1/2',
  }
  return (
    <div className="relative group/tt inline-flex">
      {children}
      <div
        className={`absolute ${posMap[position]} z-[9999] px-2.5 py-1.5 rounded-xl text-[11px] leading-relaxed shadow-2xl pointer-events-none bg-gray-900 text-gray-200 border border-gray-700 opacity-0 group-hover/tt:opacity-100 scale-95 group-hover/tt:scale-100 transition-all duration-150`}
        style={{ width: maxWidth, whiteSpace: 'normal', textAlign: 'center' }}
      >{text}</div>
    </div>
  )
}

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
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
        <div className='flex flex-col items-center gap-3 mb-4'>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className='text-sm font-semibold text-white text-center'>{title}</h3>
          <p className='text-xs text-gray-500 text-center leading-relaxed'>{message}</p>
        </div>
        <div className='flex gap-3'>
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

// ─── Config ───────────────────────────────────────────────────────────────────
const STATUS_CONFIG = {
  raw:      { label: 'Thô',           color: 'text-gray-500',   bg: 'bg-gray-700/30',   dot: 'bg-gray-600' },
  analyzed: { label: 'Đã phân tích',  color: 'text-amber-400',  bg: 'bg-amber-500/15',  dot: 'bg-amber-400' },
  queued:   { label: 'Trong hàng',    color: 'text-violet-400', bg: 'bg-violet-500/15', dot: 'bg-violet-400' },
  rejected: { label: 'Từ chối',       color: 'text-red-400',    bg: 'bg-red-500/15',    dot: 'bg-red-400' },
}

const SENTIMENT_CONFIG = {
  positive:  { label: '😊 Tích cực',   color: 'text-green-400'  },
  negative:  { label: '😤 Tiêu cực',   color: 'text-red-400'    },
  neutral:   { label: '😐 Trung tính', color: 'text-gray-500'   },
  confused:  { label: '🤔 Bối rối',    color: 'text-amber-400'  },
  excited:   { label: '🔥 Phấn khích', color: 'text-orange-400' },
}

const PLATFORM_LABELS = {
  youtube: 'YouTube', facebook: 'Facebook', tiktok: 'TikTok', instagram: 'Instagram', manual: 'Thủ công',
}

// ─── Signal Card ──────────────────────────────────────────────────────────────
function SignalCard({ signal, onQueue, onReject }) {
  const [confirmReject, setConfirmReject] = useState(false)
  const statusCfg = STATUS_CONFIG[signal.status] || STATUS_CONFIG.raw
  const sentCfg   = SENTIMENT_CONFIG[signal.sentiment] || {}

  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className={CARD + ' space-y-2'}>
      <div className='flex items-start gap-3'>
        <div className='flex-1 min-w-0'>
          {/* Badges */}
          <div className='flex items-center gap-2 flex-wrap mb-2'>
            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${statusCfg.bg} ${statusCfg.color}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot}`} />
              {statusCfg.label}
            </span>
            {signal.platform && (
              <span className='text-[10px] text-gray-500'>{PLATFORM_LABELS[signal.platform] || signal.platform}</span>
            )}
            {signal.sentiment && (
              <span className={`text-[10px] ${sentCfg.color || 'text-gray-400'}`}>{sentCfg.label || signal.sentiment}</span>
            )}
            {signal.priority_score != null && (
              <span className='text-[10px] font-bold text-violet-400'>
                <TrendingUp size={9} className='inline mr-0.5' />
                {signal.priority_score.toFixed(1)}
              </span>
            )}
          </div>

          {/* Original comment */}
          <p className='text-xs text-gray-200 leading-relaxed line-clamp-3 mb-1.5'>
            "{signal.comment_text}"
          </p>
          {signal.author_handle && (
            <p className='text-[10px] text-gray-500 mb-1.5'>— @{signal.author_handle}</p>
          )}

          {/* AI analysis */}
          {signal.pattern && (
            <div className='text-xs rounded-xl bg-gray-950 border border-gray-800 p-2 mb-2'>
              <p className='font-bold text-gray-500 mb-0.5'>Pattern: <span className='text-amber-400'>{signal.pattern}</span></p>
              {signal.idea_summary && (
                <p className='text-gray-300 italic'>💡 {signal.idea_summary}</p>
              )}
              {signal.topic_tags?.length > 0 && (
                <div className='flex gap-1 mt-1 flex-wrap'>
                  {signal.topic_tags.map((t, i) => (
                    <span key={i} className='text-[10px] px-1.5 py-0.5 rounded-full bg-gray-800 text-gray-400'>{t}</span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Actions */}
        {signal.status === 'analyzed' && (
          <div className='flex flex-col gap-1.5 flex-shrink-0'>
            <Tooltip text='Đưa tín hiệu này vào hàng chờ Orchestrator để xem xét ưu tiên.' position='left' maxWidth={240}>
              <button onClick={() => onQueue(signal.id)}
                className='text-xs px-2.5 py-1 rounded-xl bg-violet-500/15 text-violet-400 hover:bg-violet-500/25 flex items-center gap-1 border border-violet-500/20 transition-colors'>
                <Inbox size={11} /> Queue
              </button>
            </Tooltip>
            <Tooltip text='Từ chối tín hiệu này — không đưa vào hàng chờ.' position='left' maxWidth={220}>
              <button onClick={() => setConfirmReject(true)}
                className='text-xs px-2.5 py-1 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-500/20 flex items-center gap-1 border border-red-500/20 transition-colors'>
                <XCircle size={11} /> Bỏ
              </button>
            </Tooltip>
          </div>
        )}
      </div>

      <AnimatePresence>
        {confirmReject && (
          <ConfirmModal
            title='Từ chối tín hiệu?'
            message='Tín hiệu này sẽ bị đánh dấu Từ chối và không được đưa vào hàng chờ Orchestrator.'
            onConfirm={() => { setConfirmReject(false); onReject(signal.id) }}
            onCancel={() => setConfirmReject(false)}
            confirmLabel='Từ chối'
            danger={true}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─── Ingest Modal ─────────────────────────────────────────────────────────────
function IngestModal({ universeId, episodes, onClose, onDone }) {
  const [platform, setPlatform] = useState('manual')
  const [episodeId, setEpisodeId] = useState('')
  const [text, setText]           = useState('')
  const [loading, setLoading]     = useState(false)

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const submit = async () => {
    const lines = text.split('\\n').map(l => l.trim()).filter(Boolean)
    if (lines.length === 0) { toast.error('Dán ít nhất 1 comment'); return }
    setLoading(true)
    try {
      await communityApi.ingest({
        universe_id: universeId,
        comments:    lines.map(l => ({ comment_text: l })),
        platform,
        episode_id:  episodeId ? parseInt(episodeId) : undefined,
      })
      toast.success(`Đã import ${lines.length} comments!`)
      onDone?.()
      onClose()
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Không thể import')
    } finally { setLoading(false) }
  }

  return (
    <div
      className='fixed inset-0 z-[9999] flex items-center justify-center p-4'
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className='w-full max-w-lg bg-gray-900 border border-gray-700 rounded-2xl p-6 shadow-2xl'
        onClick={e => e.stopPropagation()}
      >
        <h2 className='text-base font-bold text-white mb-4 flex items-center gap-2'>
          <PlusCircle size={16} className='text-green-400' /> Import Comments
        </h2>

        <div className='space-y-3'>
          <div className='grid grid-cols-2 gap-3'>
            <div>
              <label className={LABEL}>Nền tảng</label>
              <Tooltip text='Chọn nền tảng nguồn của comments.' position='top' maxWidth={200}>
                <select value={platform} onChange={e => setPlatform(e.target.value)} className={SELECT + ' text-xs py-1.5'}>
                  {Object.entries(PLATFORM_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Tooltip>
            </div>
            <div>
              <label className={LABEL}>Tập liên quan (tuỳ chọn)</label>
              <Tooltip text='Gắn comments này với một tập cụ thể.' position='top' maxWidth={220}>
                <select value={episodeId} onChange={e => setEpisodeId(e.target.value)} className={SELECT + ' text-xs py-1.5'}>
                  <option value=''>— Không rõ —</option>
                  {episodes.map(ep => <option key={ep.id} value={ep.id}>Tập #{ep.episode_number}</option>)}
                </select>
              </Tooltip>
            </div>
          </div>

          <div>
            <label className={LABEL}>
              Dán comments (mỗi dòng 1 comment)
            </label>
            <Tooltip text='Mỗi dòng là 1 comment riêng biệt.' position='top' maxWidth={220}>
              <textarea
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder={'Tại sao nhân vật làm vậy?\\nTôi muốn xem tiếp phần sau\\nHook quá hay!'}
                rows={8}
                className={INPUT + ' resize-none text-xs py-2'}
              />
            </Tooltip>
            <p className='text-xs text-gray-500 mt-1'>
              {text.split('\\n').filter(l => l.trim()).length} comments
            </p>
          </div>
        </div>

        <div className='flex gap-2 mt-4'>
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <Tooltip text='Bắt đầu import các comments đã dán.' position='top' maxWidth={220}>
            <button onClick={submit} disabled={loading} className={`flex-1 ${BTN_PRIMARY}`}>
              {loading ? <Loader2 size={14} className='animate-spin' /> : <Send size={14} />}
              {loading ? 'Đang import…' : 'Import'}
            </button>
          </Tooltip>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function CommunityPage() {
  const [universes, setUniverses]   = useState([])
  const [universeId, setUniverseId] = useState('')
  const [episodes, setEpisodes]     = useState([])
  const [signals, setSignals]       = useState([])
  const [queue, setQueue]           = useState(null)
  const [loading, setLoading]       = useState(false)
  const [analyzing, setAnalyzing]   = useState(false)
  const [tab, setTab]               = useState('raw')
  const [showIngest, setShowIngest] = useState(false)

  useEffect(() => {
    universeApi.listUniverses().then(r => {
      const list = r.data || []
      setUniverses(list)
      if (list.length > 0) setUniverseId(String(list[0].id))
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!universeId) return
    productionApi.listEpisodes({ universe_id: parseInt(universeId), limit: 50 })
      .then(r => setEpisodes(r.data?.episodes || r.data || []))
      .catch(() => {})
  }, [universeId])

  const loadSignals = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const r = await communityApi.listSignals({ universe_id: parseInt(universeId), status: tab === 'all' ? undefined : tab })
      setSignals(r.data || [])
    } catch { toast.error('Không thể tải tín hiệu') } finally { setLoading(false) }
  }, [universeId, tab])

  useEffect(() => { loadSignals() }, [loadSignals])

  const loadQueue = useCallback(async () => {
    if (!universeId) return
    try {
      const r = await communityApi.getQueue(parseInt(universeId))
      setQueue(r.data ?? [])
    } catch { }
  }, [universeId])

  useEffect(() => { loadQueue() }, [loadQueue])

  const handleAnalyze = async () => {
    if (!universeId) return
    setAnalyzing(true)
    try {
      const r = await communityApi.analyze(parseInt(universeId))
      toast.success(`AI đã phân tích ${r.data?.analyzed_count || 0} tín hiệu!`)
      loadSignals()
      loadQueue()
    } catch { toast.error('Không thể phân tích') } finally { setAnalyzing(false) }
  }

  const handleQueue = async (signalId) => {
    try {
      await communityApi.promoteToQueue(signalId)
      toast.success('Đã đưa vào hàng chờ Orchestrator!')
      loadSignals()
      loadQueue()
    } catch { toast.error('Không thể queue') }
  }

  const handleReject = async (signalId) => {
    try {
      await communityApi.reject(signalId)
      loadSignals()
    } catch { toast.error('Không thể từ chối') }
  }

  const TABS = [
    { k: 'raw',      l: 'Thô' },
    { k: 'analyzed', l: 'Đã phân tích' },
    { k: 'queued',   l: 'Trong hàng' },
    { k: 'rejected', l: 'Từ chối' },
  ]

  return (
    <div className='flex flex-col h-full overflow-hidden bg-gray-950'>
      {/* Header */}
      <div className='px-6 py-4 border-b border-gray-800 flex items-center justify-between flex-shrink-0'>
        <div className='flex items-center gap-3'>
          <div className='w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center'>
            <MessageCircle size={18} className='text-violet-400' />
          </div>
          <div>
            <h1 className='text-lg font-bold text-white'>Tín Hiệu Cộng Đồng</h1>
            <p className='text-xs text-gray-500'>Thu thập comments → AI phân tích → Queue Orchestrator</p>
          </div>
        </div>
        <div className='flex gap-2'>
          <Tooltip text='Import comments từ nền tảng hoặc dán thủ công.' position='bottom' maxWidth={240}>
            <button onClick={() => setShowIngest(true)}
              className='text-sm px-3 py-1.5 rounded-xl bg-green-500/15 text-green-400 hover:bg-green-500/25 flex items-center gap-1.5 border border-green-500/20 transition-colors'>
              <PlusCircle size={14} /> Import
            </button>
          </Tooltip>
          <Tooltip text='Chạy AI phân tích toàn bộ tín hiệu Thô — nhận diện pattern, sentiment, idea.' position='bottom' maxWidth={280}>
            <button onClick={handleAnalyze} disabled={analyzing || !universeId}
              className={BTN_PRIMARY + ' text-sm py-1.5'}>
              {analyzing ? <Loader2 size={14} className='animate-spin' /> : <Sparkles size={14} />}
              {analyzing ? 'Đang phân tích…' : 'Phân tích AI'}
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Selectors */}
      <div className='px-6 py-3 border-b border-gray-800 flex items-center gap-3 flex-wrap flex-shrink-0'>
        <Tooltip text='Chọn Universe để xem tín hiệu cộng đồng.' position='bottom' maxWidth={220}>
          <select value={universeId} onChange={e => setUniverseId(e.target.value)}
            className={`${SELECT} max-w-[200px] text-sm py-1.5`}>
            <option value=''>— Chọn Universe —</option>
            {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </Tooltip>

        {queue && (
          <div className='ml-auto flex items-center gap-2 text-xs bg-violet-500/10 text-violet-400 px-3 py-1.5 rounded-xl border border-violet-500/20'>
            <Inbox size={12} />
            <span className='font-bold'>{queue.queued_count || 0} ý tưởng</span>
            <span className='text-gray-500'>đang chờ Orchestrator</span>
          </div>
        )}

        <Tooltip text='Làm mới danh sách tín hiệu.' position='bottom'>
          <button onClick={loadSignals} className={ICON_BTN}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
      </div>

      {/* Tabs */}
      <div className='px-6 pt-3 flex gap-0 border-b border-gray-800 flex-shrink-0'>
        {TABS.map(t => (
          <button key={t.k} onClick={() => setTab(t.k)}
            className={`text-xs px-4 py-2.5 font-medium transition-colors border-b-2 -mb-px
              ${tab === t.k ? 'border-violet-500 text-violet-400' : 'border-transparent text-gray-500 hover:text-white'}`}>
            {t.l}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className='flex-1 overflow-y-auto p-6'>
        {!universeId ? (
          <div className='text-center text-gray-500 py-20'>
            <MessageCircle size={32} className='mx-auto mb-3 opacity-30' />
            <p className='text-sm'>Chọn Universe để xem tín hiệu cộng đồng</p>
          </div>
        ) : loading ? (
          <div className='flex items-center justify-center gap-2 text-gray-500 py-12'>
            <Loader2 size={16} className='animate-spin' /> Đang tải…
          </div>
        ) : signals.length === 0 ? (
          <div className='text-center text-gray-500 py-16 rounded-2xl border border-dashed border-gray-800'>
            <MessageCircle size={28} className='mx-auto mb-2 opacity-30' />
            <p className='text-sm'>Chưa có tín hiệu trong tab "{TABS.find(t => t.k === tab)?.l}"</p>
            {tab === 'raw' && (
              <p className='text-xs mt-1 opacity-60'>Bấm "Import" để dán comments từ bình luận thực tế</p>
            )}
          </div>
        ) : (
          <div className='space-y-2'>
            {signals.map(s => (
              <SignalCard key={s.id} signal={s} onQueue={handleQueue} onReject={handleReject} />
            ))}
          </div>
        )}
      </div>

      {/* Ingest Modal */}
      <AnimatePresence>
        {showIngest && (
          <IngestModal
            universeId={parseInt(universeId)}
            episodes={episodes}
            onClose={() => setShowIngest(false)}
            onDone={() => { loadSignals(); loadQueue() }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
"""

pathlib.Path(r'c:\\Users\\HIEU\\Desktop\\NOVIVO GENESIS\\frontend\\src\\pages\\CommunityPage.jsx').write_text(NEW, encoding='utf-8')
print('Done', len(NEW.splitlines()), 'lines')
