import pathlib

NEW = """\
/**
 * DistributionPage — Phân Phối & Lịch Đăng
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Calendar, Clock, Send, CheckCircle2, XCircle, RotateCcw,
  Sparkles, RefreshCw, Loader2, Globe, PlusCircle, Trash2,
  ChevronDown, Link, AlertTriangle, Package, Copy, ClipboardCheck,
  ChevronRight,
} from 'lucide-react'
import { distributionApi, universeApi, productionApi, platformApi } from '@/lib/api'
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
  scheduled:  { label: 'Chờ đăng',  color: 'text-amber-400',   bg: 'bg-amber-500/15',  dot: 'bg-amber-400' },
  posted:     { label: 'Đã đăng',   color: 'text-green-400',   bg: 'bg-green-500/15',  dot: 'bg-green-400' },
  failed:     { label: 'Thất bại',  color: 'text-red-400',     bg: 'bg-red-500/15',    dot: 'bg-red-400' },
  cancelled:  { label: 'Đã huỷ',   color: 'text-gray-500',    bg: 'bg-gray-700/30',   dot: 'bg-gray-600' },
}

const PLATFORM_OPTIONS = ['youtube_shorts', 'facebook_reels', 'tiktok', 'instagram']
const PLATFORM_LABELS = {
  youtube_shorts: 'YouTube Shorts',
  facebook_reels: 'Facebook Reels',
  tiktok:         'TikTok',
  instagram:      'Instagram',
}

function formatDt(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function copyText(text) {
  navigator.clipboard.writeText(text).then(() => toast.success('Đã sao chép!')).catch(() => toast.error('Không thể sao chép'))
}

// ─── Schedule Card ────────────────────────────────────────────────────────────
function ScheduleCard({ s, onMarkPosted, onMarkFailed, onCancel }) {
  const [postUrl, setPostUrl]         = useState('')
  const [showUrlInput, setShowUrlInput] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [confirmFailed, setConfirmFailed] = useState(false)
  const cfg = STATUS_CONFIG[s.status] || STATUS_CONFIG.scheduled

  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className={CARD + ' space-y-2'}>
      <div className='flex items-start justify-between gap-3'>
        <div className='flex-1 min-w-0'>
          <div className='flex items-center gap-2 mb-1 flex-wrap'>
            <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.color}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
              {cfg.label}
            </span>
            <span className='text-xs text-gray-500'>{PLATFORM_LABELS[s.platform] || s.platform}</span>
          </div>
          <p className='font-semibold text-white truncate'>{s.title || `Tập #${s.episode_id}`}</p>
          {s.caption && <p className='text-xs text-gray-400 line-clamp-2 mt-0.5'>{s.caption}</p>}
          {s.hashtags?.length > 0 && (
            <p className='text-xs text-violet-400 mt-0.5 truncate'>{s.hashtags.map(h => `#${h}`).join(' ')}</p>
          )}
          <p className='text-xs text-gray-500 mt-1 flex items-center gap-1'>
            <Clock size={10} />{formatDt(s.scheduled_at)}
          </p>
          {s.post_url && (
            <a href={s.post_url} target='_blank' rel='noopener noreferrer'
              className='text-xs text-violet-400 hover:underline flex items-center gap-1 mt-0.5'>
              <Link size={10} /> Xem bài đã đăng
            </a>
          )}
        </div>

        {s.status === 'scheduled' && (
          <div className='flex flex-col gap-1.5 flex-shrink-0'>
            <Tooltip text='Đánh dấu bài này đã được đăng lên nền tảng.' position='left' maxWidth={220}>
              <button onClick={() => setShowUrlInput(v => !v)}
                className='text-xs px-2.5 py-1 rounded-xl bg-green-500/15 text-green-400 hover:bg-green-500/25 flex items-center gap-1 border border-green-500/20 transition-colors'>
                <CheckCircle2 size={11} /> Đã đăng
              </button>
            </Tooltip>
            <Tooltip text='Đánh dấu lịch đăng này bị thất bại.' position='left' maxWidth={200}>
              <button onClick={() => setConfirmFailed(true)}
                className='text-xs px-2.5 py-1 rounded-xl bg-red-500/15 text-red-400 hover:bg-red-500/25 flex items-center gap-1 border border-red-500/20 transition-colors'>
                <XCircle size={11} /> Thất bại
              </button>
            </Tooltip>
            <Tooltip text='Huỷ lịch đăng này.' position='left' maxWidth={180}>
              <button onClick={() => setConfirmCancel(true)}
                className='text-xs px-2.5 py-1 rounded-xl bg-gray-700/40 text-gray-400 hover:bg-gray-700 flex items-center gap-1 border border-gray-700 transition-colors'>
                <Trash2 size={11} /> Huỷ
              </button>
            </Tooltip>
          </div>
        )}
      </div>

      {showUrlInput && s.status === 'scheduled' && (
        <div className='flex gap-2'>
          <Tooltip text='URL bài đã đăng (tuỳ chọn).' position='top' maxWidth={200}>
            <input value={postUrl} onChange={e => setPostUrl(e.target.value)}
              placeholder='URL bài đã đăng (tuỳ chọn)'
              className={INPUT + ' text-xs py-1.5'} />
          </Tooltip>
          <Tooltip text='Xác nhận bài đã đăng.' position='top'>
            <button onClick={() => { onMarkPosted(s.id, postUrl); setShowUrlInput(false) }}
              className='text-xs px-3 py-1.5 rounded-xl bg-green-500/20 text-green-400 hover:bg-green-500/30 whitespace-nowrap border border-green-500/20 transition-colors'>
              Xác nhận
            </button>
          </Tooltip>
        </div>
      )}

      <AnimatePresence>
        {confirmFailed && (
          <ConfirmModal
            title='Đánh dấu thất bại?'
            message='Lịch đăng này sẽ được chuyển sang trạng thái Thất bại.'
            onConfirm={() => { setConfirmFailed(false); onMarkFailed(s.id) }}
            onCancel={() => setConfirmFailed(false)}
            confirmLabel='Thất bại'
            danger={true}
          />
        )}
        {confirmCancel && (
          <ConfirmModal
            title='Huỷ lịch đăng?'
            message='Lịch đăng này sẽ bị huỷ và không thể khôi phục.'
            onConfirm={() => { setConfirmCancel(false); onCancel(s.id) }}
            onCancel={() => setConfirmCancel(false)}
            confirmLabel='Huỷ lịch'
            danger={true}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─── AI Plan Panel ────────────────────────────────────────────────────────────
function AIPlanPanel({ episodeId, universeId, onCreated }) {
  const [plans, setPlans]     = useState([])
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState(null)

  const generate = async () => {
    setLoading(true)
    try {
      const r = await distributionApi.generatePlan(episodeId, universeId)
      const list = r.data?.plans || Object.entries(r.data?.plan || {}).map(([pf, d]) => ({ platform: pf, ...d }))
      setPlans(list)
      setExpanded(list[0]?.platform || null)
      toast.success('AI đã sinh kế hoạch phân phối!')
      onCreated?.()
    } catch { toast.error('Không thể sinh kế hoạch') } finally { setLoading(false) }
  }

  return (
    <div className={CARD + ' space-y-3'}>
      <div className='flex items-center justify-between'>
        <h3 className='text-sm font-bold text-white flex items-center gap-2'>
          <Sparkles size={14} className='text-violet-400' /> Kế hoạch AI
        </h3>
        <Tooltip text='AI sinh 3 tiêu đề lựa chọn, caption, hashtag, giờ đăng và checklist hậu đăng cho mỗi platform.' position='left' maxWidth={280}>
          <button onClick={generate} disabled={loading}
            className={BTN_PRIMARY + ' text-xs py-1.5'}>
            {loading ? <Loader2 size={12} className='animate-spin' /> : <Sparkles size={12} />}
            {loading ? 'Đang sinh…' : 'Sinh kế hoạch'}
          </button>
        </Tooltip>
      </div>

      {plans.length > 0 && (
        <div className='space-y-2'>
          {plans.map((p, i) => {
            const isOpen = expanded === p.platform
            const label  = PLATFORM_LABELS[p.platform] || p.platform
            const titles = p.titles || (p.title ? [p.title] : [])
            return (
              <div key={i} className='rounded-xl border border-gray-800 bg-gray-950'>
                <button onClick={() => setExpanded(isOpen ? null : p.platform)}
                  className='w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-left'>
                  <span className='text-violet-400'>{label}</span>
                  <div className='flex items-center gap-2'>
                    <Clock size={10} className='text-gray-500' />
                    <span className='text-gray-500'>{p.best_time || '20:00'}</span>
                    <ChevronRight size={10} className={`text-gray-500 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                  </div>
                </button>

                <AnimatePresence>
                  {isOpen && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      className='overflow-hidden border-t border-gray-800'>
                      <div className='px-3 pb-3 pt-2.5 space-y-2.5 text-xs'>
                        {titles.length > 0 && (
                          <div>
                            <p className='text-[10px] font-semibold text-gray-500 mb-1'>Tiêu đề ({titles.length} lựa chọn)</p>
                            {titles.map((t, ti) => (
                              <div key={ti} className='flex items-start gap-2 mb-1'>
                                <span className='text-violet-400 font-bold mt-0.5'>{ti + 1}.</span>
                                <p className='text-gray-200 flex-1'>{t}</p>
                                <Tooltip text='Sao chép tiêu đề này.' position='left'>
                                  <button onClick={() => copyText(t)} className={ICON_BTN}><Copy size={10} /></button>
                                </Tooltip>
                              </div>
                            ))}
                          </div>
                        )}

                        {p.caption && (
                          <div>
                            <div className='flex items-center justify-between mb-1'>
                              <p className='text-[10px] font-semibold text-gray-500'>Caption</p>
                              <Tooltip text='Sao chép caption.' position='left'>
                                <button onClick={() => copyText(p.caption)} className={ICON_BTN}><Copy size={10} /></button>
                              </Tooltip>
                            </div>
                            <p className='text-gray-400 leading-relaxed'>{p.caption}</p>
                          </div>
                        )}

                        {p.hashtags?.length > 0 && (
                          <div>
                            <div className='flex items-center justify-between mb-1'>
                              <p className='text-[10px] font-semibold text-gray-500'>Hashtag</p>
                              <Tooltip text='Sao chép hashtag.' position='left'>
                                <button onClick={() => copyText(p.hashtags.join(' '))} className={ICON_BTN}><Copy size={10} /></button>
                              </Tooltip>
                            </div>
                            <p className='text-violet-400/80'>{p.hashtags.join(' ')}</p>
                          </div>
                        )}

                        {p.thumbnail_variant && (
                          <p className='text-xs text-amber-400'>Thumbnail: dùng bản {p.thumbnail_variant}</p>
                        )}

                        {p.post_checklist?.length > 0 && (
                          <div className='border-t border-gray-800 pt-2.5'>
                            <p className='text-[10px] font-semibold text-green-400 mb-1.5 flex items-center gap-1'>
                              <ClipboardCheck size={10} /> Sau khi đăng
                            </p>
                            <ul className='space-y-0.5'>
                              {p.post_checklist.map((item, idx) => (
                                <li key={idx} className='text-[11px] text-gray-500 flex items-start gap-1.5'>
                                  <span className='text-green-400/50 mt-0.5'>✓</span>{item}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {p.legal_checklist?.length > 0 && (
                          <div className='border-t border-gray-800 pt-2.5'>
                            <p className='text-[10px] font-semibold text-amber-300 mb-1.5'>Checklist Pháp lý</p>
                            <ul className='space-y-0.5'>
                              {p.legal_checklist.map((item, idx) => (
                                <li key={idx} className='text-[11px] text-gray-500 list-disc list-inside'>{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      )}

      {plans.length === 0 && !loading && (
        <p className='text-xs text-gray-500 italic'>AI sẽ sinh 3 tiêu đề lựa chọn, caption, hashtag, giờ đăng và checklist hậu đăng cho mỗi platform.</p>
      )}
    </div>
  )
}

// ─── Task Package Panel ───────────────────────────────────────────────────────
function TaskPackagePanel({ episodeId, episodeNumber }) {
  const [pkg, setPkg]         = useState(null)
  const [loading, setLoading] = useState(false)
  const [platform, setPlatform] = useState('youtube_shorts')

  const load = async () => {
    setLoading(true)
    try {
      const r = await platformApi.getDistribution(episodeId, platform)
      setPkg(r.data)
    } catch { toast.error('Không thể tải gói nhiệm vụ') } finally { setLoading(false) }
  }

  return (
    <div className={CARD + ' space-y-3'}>
      <div className='flex items-center justify-between'>
        <h3 className='text-sm font-bold text-white flex items-center gap-2'>
          <Package size={14} className='text-amber-400' /> Gói Nhiệm Vụ
        </h3>
        <div className='flex items-center gap-2'>
          <Tooltip text='Chọn nền tảng để tạo gói nhiệm vụ.' position='top' maxWidth={200}>
            <select value={platform} onChange={e => setPlatform(e.target.value)}
              className='text-[11px] px-2 py-1 rounded-lg bg-gray-950 border border-gray-700 text-gray-300 cursor-pointer focus:outline-none'>
              {PLATFORM_OPTIONS.map(p => <option key={p} value={p}>{PLATFORM_LABELS[p]}</option>)}
            </select>
          </Tooltip>
          <Tooltip text='Tạo gói nhiệm vụ cho nền tảng đã chọn.' position='left' maxWidth={220}>
            <button onClick={load} disabled={loading}
              className='text-xs px-2.5 py-1 rounded-xl bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 flex items-center gap-1 disabled:opacity-50 border border-amber-500/20 transition-colors'>
              {loading ? <Loader2 size={11} className='animate-spin' /> : <Package size={11} />}
              Tạo gói
            </button>
          </Tooltip>
        </div>
      </div>

      {pkg && (
        <div className='space-y-3 text-xs'>
          <div className='rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2'>
            <p className='font-bold text-amber-300 text-[11px]'>GÓI NHIỆM VỤ #{String(episodeNumber || pkg.episode_number).padStart(3, '0')}</p>
            <p className='text-gray-400 mt-0.5'>{pkg.platform_label} — {pkg.episode_title}</p>
          </div>

          {pkg.posting?.timing && (
            <div>
              <p className='text-[10px] font-semibold text-gray-500 mb-1 flex items-center gap-1'><Clock size={10} /> Thời gian đăng</p>
              <p className='text-gray-200'>{pkg.posting.timing}</p>
            </div>
          )}

          {pkg.title_options?.length > 0 && (
            <div>
              <p className='text-[10px] font-semibold text-gray-500 mb-1'>Tiêu đề ({pkg.title_options.length} lựa chọn)</p>
              {pkg.title_options.map((t, i) => (
                <div key={i} className='flex items-start gap-2 mb-1'>
                  <span className='text-violet-400 font-bold'>{i + 1}.</span>
                  <p className='flex-1 text-gray-200'>{t}</p>
                  <Tooltip text='Sao chép tiêu đề.' position='left'>
                    <button onClick={() => copyText(t)} className={ICON_BTN + ' flex-shrink-0'}><Copy size={10} /></button>
                  </Tooltip>
                </div>
              ))}
            </div>
          )}

          {pkg.posting?.caption && (
            <div>
              <div className='flex items-center justify-between mb-1'>
                <p className='text-[10px] font-semibold text-gray-500'>Caption (copy paste nguyên)</p>
                <Tooltip text='Sao chép caption.' position='left'>
                  <button onClick={() => copyText(pkg.posting.caption)} className={ICON_BTN}><Copy size={10} /></button>
                </Tooltip>
              </div>
              <p className='text-gray-400 rounded-xl bg-gray-950 border border-gray-800 p-2 leading-relaxed'>{pkg.posting.caption}</p>
            </div>
          )}

          {pkg.posting?.hashtag_guidance && (
            <div>
              <p className='text-[10px] font-semibold text-gray-500 mb-1'>Hướng dẫn Hashtag</p>
              <p className='text-gray-400'>{pkg.posting.hashtag_guidance}</p>
            </div>
          )}

          {pkg.post_upload_checklist?.length > 0 && (
            <div className='border-t border-gray-800 pt-2.5'>
              <p className='text-[10px] font-semibold text-green-400 mb-1.5 flex items-center gap-1'>
                <ClipboardCheck size={10} /> Checklist sau đăng
              </p>
              <ul className='space-y-0.5'>
                {pkg.post_upload_checklist.map((item, i) => (
                  <li key={i} className='text-[11px] text-gray-500 flex items-start gap-1.5'>
                    <span className='text-green-400/60 mt-0.5'>✓</span>{item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {pkg.legal_checklist?.length > 0 && (
            <div className='border-t border-gray-800 pt-2.5'>
              <p className='text-[10px] font-semibold text-amber-300 mb-1.5'>Checklist Pháp lý</p>
              <ul className='space-y-0.5'>
                {pkg.legal_checklist.map((item, i) => (
                  <li key={i} className='text-[11px] text-gray-500 flex items-start gap-1.5'>
                    <span className='text-amber-400/60 mt-0.5'>⚠</span>{item}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {!pkg && !loading && (
        <p className='text-xs text-gray-500 italic'>Tạo gói nhiệm vụ hoàn chỉnh cho nhân viên: tiêu đề, caption, hashtag, giờ đăng, checklist hậu đăng.</p>
      )}
    </div>
  )
}

// ─── Create Schedule Form ─────────────────────────────────────────────────────
function CreateScheduleForm({ episodeId, onCreated }) {
  const [form, setForm]               = useState({
    platform: 'youtube_shorts', scheduled_at: '', title: '', caption: '', hashtags: '', thumbnail_variant: '',
  })
  const [loading, setLoading]         = useState(false)
  const [optimalTimes, setOptimalTimes] = useState(null)

  useEffect(() => {
    distributionApi.optimalTimes(form.platform).then(r => setOptimalTimes(r.data)).catch(() => {})
  }, [form.platform])

  const submit = async (e) => {
    e.preventDefault()
    if (!form.scheduled_at) { toast.error('Chọn giờ đăng'); return }
    setLoading(true)
    try {
      await distributionApi.createSchedule({
        episode_id:        episodeId,
        platform:          form.platform,
        scheduled_at:      new Date(form.scheduled_at).toISOString(),
        title:             form.title || undefined,
        caption:           form.caption || undefined,
        hashtags:          form.hashtags ? form.hashtags.split(/[\\s,]+/).filter(Boolean) : [],
        thumbnail_variant: form.thumbnail_variant || undefined,
      })
      toast.success('Đã tạo lịch đăng!')
      onCreated?.()
      setForm(f => ({ ...f, scheduled_at: '', title: '', caption: '', hashtags: '' }))
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không thể tạo lịch đăng')
    } finally { setLoading(false) }
  }

  return (
    <form onSubmit={submit} className={CARD + ' space-y-3'}>
      <h3 className='text-sm font-bold text-white flex items-center gap-2'>
        <PlusCircle size={14} className='text-green-400' /> Tạo lịch đăng
      </h3>

      <div className='grid grid-cols-2 gap-2'>
        <div>
          <label className={LABEL}>Nền tảng</label>
          <Tooltip text='Chọn nền tảng để đăng tập này.' position='top' maxWidth={200}>
            <select value={form.platform} onChange={e => setForm(f => ({ ...f, platform: e.target.value }))}
              className={SELECT + ' text-xs py-1.5'}>
              {PLATFORM_OPTIONS.map(p => <option key={p} value={p}>{PLATFORM_LABELS[p]}</option>)}
            </select>
          </Tooltip>
        </div>
        <div>
          <label className={LABEL}>Thời gian đăng</label>
          <Tooltip text='Chọn ngày và giờ đăng bài.' position='top' maxWidth={200}>
            <input type='datetime-local' value={form.scheduled_at}
              onChange={e => setForm(f => ({ ...f, scheduled_at: e.target.value }))}
              className={INPUT + ' text-xs py-1.5'} />
          </Tooltip>
        </div>
      </div>

      {optimalTimes?.best_times?.length > 0 && (
        <div className='text-xs text-amber-400/80 bg-amber-500/10 border border-amber-500/20 rounded-xl px-2.5 py-1.5 flex items-center gap-1'>
          <Clock size={10} />
          Giờ vàng: {optimalTimes.best_times.join(', ')}
          {optimalTimes.peak_days?.length > 0 && ` — ${optimalTimes.peak_days.join(', ')}`}
        </div>
      )}

      <Tooltip text='Tiêu đề bài đăng trên nền tảng.' position='top' maxWidth={200}>
        <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
          placeholder='Tiêu đề bài đăng' className={INPUT + ' text-xs py-1.5'} />
      </Tooltip>

      <Tooltip text='Caption đi kèm bài đăng (tuỳ chọn).' position='top' maxWidth={200}>
        <textarea value={form.caption} onChange={e => setForm(f => ({ ...f, caption: e.target.value }))}
          placeholder='Caption (tuỳ chọn)' rows={2}
          className={INPUT + ' text-xs py-1.5 resize-none'} />
      </Tooltip>

      <Tooltip text='Hashtag, cách nhau bởi dấu cách hoặc dấu phẩy.' position='top' maxWidth={240}>
        <input value={form.hashtags} onChange={e => setForm(f => ({ ...f, hashtags: e.target.value }))}
          placeholder='Hashtag (cách nhau bởi dấu cách hoặc dấu phẩy)'
          className={INPUT + ' text-xs py-1.5'} />
      </Tooltip>

      <Tooltip text='Tạo lịch đăng cho tập này.' position='top'>
        <button type='submit' disabled={loading} className={BTN_PRIMARY + ' w-full text-xs py-2'}>
          {loading ? <Loader2 size={12} className='animate-spin' /> : <Send size={12} />}
          {loading ? 'Đang tạo…' : 'Tạo lịch đăng'}
        </button>
      </Tooltip>
    </form>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function DistributionPage() {
  const [universes, setUniverses]         = useState([])
  const [universeId, setUniverseId]       = useState('')
  const [episodes, setEpisodes]           = useState([])
  const [episodeId, setEpisodeId]         = useState('')
  const [schedules, setSchedules]         = useState([])
  const [loading, setLoading]             = useState(false)
  const [filterStatus, setFilterStatus]   = useState('')
  const [filterPlatform, setFilterPlatform] = useState('')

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
      .then(r => {
        const list = r.data?.episodes || r.data || []
        setEpisodes(list)
        if (list.length > 0) setEpisodeId(String(list[0].id))
      }).catch(() => {})
  }, [universeId])

  const loadSchedules = useCallback(async () => {
    if (!episodeId) return
    setLoading(true)
    try {
      const params = { episode_id: parseInt(episodeId) }
      if (filterStatus)   params.status   = filterStatus
      if (filterPlatform) params.platform = filterPlatform
      const r = await distributionApi.listSchedules(params)
      setSchedules(r.data || [])
    } catch { toast.error('Không thể tải lịch đăng') } finally { setLoading(false) }
  }, [episodeId, filterStatus, filterPlatform])

  useEffect(() => { loadSchedules() }, [loadSchedules])

  const handleMarkPosted = async (id, url) => {
    try {
      await distributionApi.markPosted(id, url ? { post_url: url } : {})
      toast.success('Đã đánh dấu đã đăng!')
      loadSchedules()
    } catch { toast.error('Không thể cập nhật') }
  }

  const handleMarkFailed = async (id) => {
    try {
      await distributionApi.markFailed(id)
      toast.success('Đã đánh dấu thất bại')
      loadSchedules()
    } catch { toast.error('Không thể cập nhật') }
  }

  const handleCancel = async (id) => {
    try {
      await distributionApi.cancelSchedule(id)
      toast.success('Đã huỷ lịch')
      loadSchedules()
    } catch { toast.error('Không thể huỷ') }
  }

  const selectedEp = episodes.find(e => String(e.id) === episodeId)

  return (
    <div className='flex flex-col h-full overflow-hidden bg-gray-950'>
      {/* Header */}
      <div className='px-6 py-4 border-b border-gray-800 flex items-center justify-between flex-shrink-0'>
        <div className='flex items-center gap-3'>
          <div className='w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center'>
            <Calendar size={18} className='text-violet-400' />
          </div>
          <div>
            <h1 className='text-lg font-bold text-white'>Phân Phối & Lịch Đăng</h1>
            <p className='text-xs text-gray-500'>Lên lịch đăng đa nền tảng — AI sinh caption/hashtag tối ưu</p>
          </div>
        </div>
        <Tooltip text='Làm mới danh sách lịch đăng.' position='bottom'>
          <button onClick={loadSchedules} className={ICON_BTN}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
      </div>

      {/* Selectors Row */}
      <div className='px-6 py-3 border-b border-gray-800 flex items-center gap-3 flex-wrap flex-shrink-0'>
        <Tooltip text='Chọn Universe để xem các tập.' position='bottom' maxWidth={200}>
          <select value={universeId} onChange={e => setUniverseId(e.target.value)}
            className={`${SELECT} max-w-[180px] text-sm py-1.5`}>
            <option value=''>— Chọn Universe —</option>
            {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </Tooltip>

        <Tooltip text='Chọn tập cần quản lý lịch đăng.' position='bottom' maxWidth={220}>
          <select value={episodeId} onChange={e => setEpisodeId(e.target.value)}
            className={`${SELECT} max-w-[220px] text-sm py-1.5`}>
            <option value=''>— Chọn tập —</option>
            {episodes.map(e => <option key={e.id} value={e.id}>Tập #{e.episode_number} — {e.title || 'Chưa đặt tên'}</option>)}
          </select>
        </Tooltip>

        <Tooltip text='Lọc theo trạng thái lịch đăng.' position='bottom' maxWidth={200}>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
            className={`${SELECT} max-w-[160px] text-sm py-1.5`}>
            <option value=''>Tất cả trạng thái</option>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </Tooltip>

        <Tooltip text='Lọc theo nền tảng đăng.' position='bottom' maxWidth={180}>
          <select value={filterPlatform} onChange={e => setFilterPlatform(e.target.value)}
            className={`${SELECT} max-w-[160px] text-sm py-1.5`}>
            <option value=''>Tất cả nền tảng</option>
            {PLATFORM_OPTIONS.map(p => <option key={p} value={p}>{PLATFORM_LABELS[p]}</option>)}
          </select>
        </Tooltip>
      </div>

      {/* Body */}
      <div className='flex-1 overflow-y-auto p-6'>
        {!episodeId ? (
          <div className='text-center text-gray-500 py-20'>
            <Calendar size={32} className='mx-auto mb-3 opacity-30' />
            <p className='text-sm'>Chọn Universe và Tập để quản lý lịch đăng</p>
          </div>
        ) : (
          <div className='grid grid-cols-1 lg:grid-cols-3 gap-6'>
            {/* Left: Schedules */}
            <div className='lg:col-span-2 space-y-3'>
              <div className='flex items-center justify-between mb-1'>
                <h2 className='text-sm font-bold text-white'>
                  Lịch đăng — {selectedEp ? `Tập #${selectedEp.episode_number}` : `Tập #${episodeId}`}
                </h2>
                <span className='text-xs text-gray-500'>{schedules.length} lịch</span>
              </div>

              {loading && (
                <div className='flex items-center gap-2 text-xs text-gray-500 py-4'>
                  <Loader2 size={14} className='animate-spin' /> Đang tải…
                </div>
              )}

              {!loading && schedules.length === 0 && (
                <div className='text-center text-gray-500 py-12 rounded-2xl border border-dashed border-gray-800'>
                  <Globe size={24} className='mx-auto mb-2 opacity-30' />
                  <p className='text-sm'>Chưa có lịch đăng nào</p>
                  <p className='text-xs mt-1 opacity-60'>Tạo lịch đăng hoặc sinh kế hoạch AI bên phải</p>
                </div>
              )}

              <div className='space-y-2'>
                {schedules.map(s => (
                  <ScheduleCard
                    key={s.id}
                    s={s}
                    onMarkPosted={handleMarkPosted}
                    onMarkFailed={handleMarkFailed}
                    onCancel={handleCancel}
                  />
                ))}
              </div>
            </div>

            {/* Right: AI Plan + Task Package + Create Form */}
            <div className='space-y-4'>
              <AIPlanPanel
                episodeId={parseInt(episodeId)}
                universeId={parseInt(universeId)}
                onCreated={loadSchedules}
              />
              <TaskPackagePanel
                episodeId={parseInt(episodeId)}
                episodeNumber={selectedEp?.episode_number}
              />
              <CreateScheduleForm
                episodeId={parseInt(episodeId)}
                onCreated={loadSchedules}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
"""

pathlib.Path(r'c:\Users\HIEU\Desktop\NOVIVO GENESIS\frontend\src\pages\DistributionPage.jsx').write_text(NEW, encoding='utf-8')
print('Done', len(NEW.splitlines()), 'lines')
