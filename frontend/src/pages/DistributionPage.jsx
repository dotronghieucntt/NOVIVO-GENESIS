/**
 * DistributionPage — Phân Phối & Lịch Đăng
 *
 * Quản lý toàn bộ vòng đời phân phối video lên đa nền tảng:
 *   1. Sinh kế hoạch AI (caption + hashtag + giờ vàng mỗi platform)
 *   2. Lên lịch thủ công hoặc 1-click từ kế hoạch AI
 *   3. Đánh dấu đã đăng / thất bại / huỷ / thử lại
 *   4. Chỉnh sửa lịch chưa đăng
 *   5. Gói nhiệm vụ cho nhân viên
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Calendar, Clock, Send, CheckCircle2, XCircle, RotateCcw,
  Sparkles, RefreshCw, Loader2, Globe, PlusCircle, Trash2,
  Link, AlertTriangle, Package, Copy, ClipboardCheck,
  ChevronDown, ChevronRight, Edit2, X, Check, BarChart3,
  Filter, ArrowRight, Timer, Zap, Info, FileText,
} from 'lucide-react'
import { distributionApi, universeApi, productionApi, platformApi } from '@/lib/api'
import toast from 'react-hot-toast'
import { asArray, asStringArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, INPUT_LG, TEXTAREA, SELECT, SELECT_LG, LABEL, BTN_PRIMARY, BTN_GHOST, ICON_BTN } from '@/lib/uiTokens'

// Tooltip

// ConfirmModal
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3 mb-2 sm:mb-3 md:mb-4">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm min-h-[44px] transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// Platform Config
const PLATFORM_CONFIG = {
  youtube_shorts: {
    label: 'YouTube Shorts', abbr: 'YT',
    color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/20', dot: 'bg-red-500',
    tip: 'Video ngắn dọc < 60 giây. Ưu tiên hook mạnh 3 giây đầu. Giờ vàng: 20:00–21:00.',
  },
  facebook_reels: {
    label: 'Facebook Reels', abbr: 'FB',
    color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20', dot: 'bg-blue-500',
    tip: 'Reels phân phối qua News Feed. Caption dài + hashtag cộng đồng hiệu quả.',
  },
  tiktok: {
    label: 'TikTok', abbr: 'TT',
    color: 'text-pink-400', bg: 'bg-pink-500/10', border: 'border-pink-500/20', dot: 'bg-pink-500',
    tip: 'FYP phân phối nhanh. Caption ngắn, hashtag trending. Giờ vàng: 19:00–22:00.',
  },
  instagram: {
    label: 'Instagram', abbr: 'IG',
    color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20', dot: 'bg-amber-500',
    tip: 'Reels Instagram. Visual cao, caption engagement-driven. Lý tưởng 18:00–20:00.',
  },
}
const PLATFORM_OPTIONS = Object.keys(PLATFORM_CONFIG)

// Status Config
const STATUS_CONFIG = {
  scheduled: { label: 'Chờ đăng', color: 'text-amber-400', bg: 'bg-amber-500/15', dot: 'bg-amber-400' },
  posted:    { label: 'Đã đăng',  color: 'text-green-400', bg: 'bg-green-500/15', dot: 'bg-green-400' },
  failed:    { label: 'Thất bại', color: 'text-red-400',   bg: 'bg-red-500/15',   dot: 'bg-red-400' },
  cancelled: { label: 'Đã huỷ',  color: 'text-gray-500',  bg: 'bg-gray-700/30',  dot: 'bg-gray-600' },
}

// Helpers
function formatDt(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

function formatCountdown(iso) {
  if (!iso) return null
  const diff = new Date(iso) - new Date()
  if (Math.abs(diff) < 60_000) return 'Ngay bây giờ'
  const abs  = Math.abs(diff)
  const h    = Math.floor(abs / 3_600_000)
  const m    = Math.floor((abs % 3_600_000) / 60_000)
  const past = diff < 0
  if (h === 0) return past ? `Quá ${m} phút` : `Sau ${m} phút`
  if (h < 24)  return past ? `Quá ${h}g ${m}p` : `Sau ${h}g ${m}p`
  const d = Math.floor(h / 24)
  return past ? `Quá ${d} ngày` : `Sau ${d} ngày`
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast.success('Đã sao chép!') }
  catch { toast.error('Không thể sao chép') }
}

// PlatformBadge
function PlatformBadge({ platform, size = 'sm' }) {
  const cfg = PLATFORM_CONFIG[platform] || { label: platform, abbr: '?', color: 'text-gray-400', bg: 'bg-gray-800', border: 'border-gray-700', dot: 'bg-gray-400', tip: '' }
  return (
    <Tooltip text={cfg.tip} position="right" maxWidth={260}>
      <span className={`inline-flex items-center gap-1.5 font-semibold rounded-full border cursor-default
        ${size === 'xs' ? 'text-xs px-2 py-0.5' : 'text-xs px-2 py-0.5'}
        ${cfg.bg} ${cfg.border} ${cfg.color}`}>
        <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${cfg.dot}`} />
        {cfg.label}
      </span>
    </Tooltip>
  )
}

// EditScheduleModal
function EditScheduleModal({ schedule, onClose, onSaved }) {
  const toLocalDt = iso => {
    if (!iso) return ''
    const d = new Date(iso)
    const pad = n => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }
  const [form, setForm] = useState({
    title:             schedule.title || '',
    caption:           schedule.caption || '',
    hashtags:          (schedule.hashtags || []).join(' '),
    scheduled_at:      toLocalDt(schedule.scheduled_at),
    notes:             schedule.notes || '',
    thumbnail_variant: schedule.thumbnail_variant || '',
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const save = async () => {
    if (!form.scheduled_at) { toast.error('Chọn giờ đăng'); return }
    setSaving(true)
    try {
      const r = await distributionApi.updateSchedule(schedule.id, {
        title:             form.title || null,
        caption:           form.caption || null,
        hashtags:          form.hashtags ? form.hashtags.split(/[\s,]+/).filter(Boolean) : [],
        scheduled_at:      new Date(form.scheduled_at).toISOString(),
        notes:             form.notes || null,
        thumbnail_variant: form.thumbnail_variant || null,
      })
      toast.success('Đã cập nhật lịch đăng!')
      onSaved(r.data)
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Không thể cập nhật')
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-md shadow-2xl max-h-[90vh] flex flex-col"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-gray-800 flex-shrink-0">
          <h3 className="font-bold text-white flex items-center gap-2">
            <Edit2 size={15} className="text-violet-400" /> Chỉnh sửa lịch đăng
          </h3>
          <button onClick={onClose} className={ICON_BTN}><X size={15} /></button>
        </div>
        <div className="p-5 space-y-3 flex-1 min-h-0 overflow-y-auto">
          <div>
            <label className={LABEL}>Nền tảng</label>
            <PlatformBadge platform={schedule.platform} />
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Thời gian đăng *
              <Tooltip text="Ngày giờ sẽ đăng. Nên theo giờ vàng của platform." position="right" maxWidth={220}>
                <Info size={10} className="text-gray-600 cursor-help" />
              </Tooltip>
            </label>
            <input type="datetime-local" className={INPUT_LG + ' text-xs'}
              value={form.scheduled_at} onChange={e => setForm(f => ({ ...f, scheduled_at: e.target.value }))} />
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Tiêu đề
              <Tooltip text="Tiêu đề hiển thị trên nền tảng. Nên có hook mạnh ở đầu." position="right" maxWidth={220}>
                <Info size={10} className="text-gray-600 cursor-help" />
              </Tooltip>
            </label>
            <input className={INPUT + ' text-xs'} placeholder="Tiêu đề bài đăng"
              value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Caption
              <Tooltip text="Nội dung mô tả đi kèm bài đăng. Có thể chứa CTA, câu hỏi tương tác." position="right" maxWidth={240}>
                <Info size={10} className="text-gray-600 cursor-help" />
              </Tooltip>
            </label>
            <textarea className={TEXTAREA + ' text-xs'} rows={3} placeholder="Caption…"
              value={form.caption} onChange={e => setForm(f => ({ ...f, caption: e.target.value }))} />
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Hashtag
              <Tooltip text="Cách nhau bởi dấu cách hoặc phẩy. Không cần nhập dấu #." position="right" maxWidth={220}>
                <Info size={10} className="text-gray-600 cursor-help" />
              </Tooltip>
            </label>
            <input className={INPUT + ' text-xs'} placeholder="viral shorts trending …"
              value={form.hashtags} onChange={e => setForm(f => ({ ...f, hashtags: e.target.value }))} />
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Ghi chú nội bộ
              <Tooltip text="Ghi chú cho team — không hiển thị công khai." position="right" maxWidth={200}>
                <Info size={10} className="text-gray-600 cursor-help" />
              </Tooltip>
            </label>
            <input className={INPUT + ' text-xs'} placeholder="Ghi chú cho team…"
              value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Thumbnail variant
              <Tooltip text="Phiên bản thumbnail A/B/C sẽ dùng cho bài đăng này." position="right" maxWidth={200}>
                <Info size={10} className="text-gray-600 cursor-help" />
              </Tooltip>
            </label>
            <input className={INPUT + ' text-xs'} placeholder="A, B hoặc C"
              value={form.thumbnail_variant} onChange={e => setForm(f => ({ ...f, thumbnail_variant: e.target.value }))} />
          </div>
        </div>
        <div className="flex gap-3 p-5 border-t border-gray-800 flex-shrink-0">
          <Tooltip text="Lưu tất cả thay đổi vào lịch đăng." position="top">
            <button onClick={save} disabled={saving} className={`flex-1 ${BTN_PRIMARY}`}>
              {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
              {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
            </button>
          </Tooltip>
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
        </div>
      </motion.div>
    </div>
  )
}

// ScheduleCard
function ScheduleCard({ s, onMarkPosted, onMarkFailed, onCancel, onRetry, onEdit }) {
  const [postUrl,        setPostUrl]        = useState('')
  const [showUrlInput,   setShowUrlInput]   = useState(false)
  const [confirmCancel,  setConfirmCancel]  = useState(false)
  const [confirmFailed,  setConfirmFailed]  = useState(false)
  const [expanded,       setExpanded]       = useState(false)
  const [copiedCaption,  setCopiedCaption]  = useState(false)
  const [copiedHashtags, setCopiedHashtags] = useState(false)

  const cfg       = STATUS_CONFIG[s.status] || STATUS_CONFIG.scheduled
  const countdown = s.status === 'scheduled' ? formatCountdown(s.scheduled_at) : null
  const isOverdue = countdown?.startsWith('Quá')

  const handleCopyCaption = async () => {
    await copyText(s.caption)
    setCopiedCaption(true); setTimeout(() => setCopiedCaption(false), 2000)
  }
  const handleCopyHashtags = async () => {
    await copyText((s.hashtags || []).map(h => `#${h}`).join(' '))
    setCopiedHashtags(true); setTimeout(() => setCopiedHashtags(false), 2000)
  }

  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className="bg-gray-900 rounded-2xl border border-gray-800 hover:border-gray-700 transition-colors overflow-hidden">
      <div className="p-4">
        <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.color}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                {cfg.label}
              </span>
              <PlatformBadge platform={s.platform} size="xs" />
              {countdown && (
                <Tooltip text={isOverdue ? 'Đã quá giờ đăng dự kiến — cần xử lý ngay!' : 'Thời gian còn lại đến giờ đăng dự kiến'} position="right" maxWidth={220}>
                  <span className={`inline-flex items-center gap-1 text-xs font-medium cursor-default ${isOverdue ? 'text-red-400' : 'text-gray-500'}`}>
                    <Timer size={9} /> {countdown}
                  </span>
                </Tooltip>
              )}
            </div>
            <p className="font-semibold text-white text-sm leading-snug truncate">{s.title || `Tập #${s.episode_id}`}</p>
            {s.caption && <p className="text-xs text-gray-400 mt-0.5 line-clamp-2 leading-relaxed">{s.caption}</p>}
            {asArray(s.hashtags).length > 0 && (
              <p className="text-xs text-violet-400/80 mt-1 truncate">{asArray(s.hashtags).map(h => `#${h}`).join(' ')}</p>
            )}
            <p className="text-xs text-gray-600 mt-1.5 flex items-center gap-1">
              <Clock size={10} />
              {formatDt(s.scheduled_at)}
              {s.posted_at && <span className="ml-1.5 text-green-400">→ Đã đăng: {formatDt(s.posted_at)}</span>}
            </p>
            {s.post_url && (
              <a href={s.post_url} target="_blank" rel="noopener noreferrer"
                className="text-xs text-violet-400 hover:underline flex items-center gap-1 mt-1">
                <Link size={9} /> Xem bài đã đăng
              </a>
            )}
          </div>

          <div className="flex flex-col gap-2 flex-shrink-0">
            <Tooltip text={expanded ? 'Thu gọn chi tiết' : 'Xem caption và hashtag đầy đủ'} position="left" maxWidth={200}>
              <button onClick={() => setExpanded(v => !v)} className={ICON_BTN}>
                {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>
            </Tooltip>
            {s.status === 'scheduled' && (
              <Tooltip text="Chỉnh sửa tiêu đề, caption, hashtag, giờ đăng" position="left" maxWidth={220}>
                <button onClick={() => onEdit(s)} className={ICON_BTN}><Edit2 size={12} /></button>
              </Tooltip>
            )}
            {s.status === 'scheduled' && (
              <Tooltip text="Đánh dấu bài này đã đăng thành công" position="left" maxWidth={220}>
                <button onClick={() => setShowUrlInput(v => !v)}
                  className="p-2 rounded-lg text-green-500/70 hover:text-green-400 hover:bg-green-500/10 transition-colors">
                  <CheckCircle2 size={13} />
                </button>
              </Tooltip>
            )}
            {s.status === 'scheduled' && (
              <Tooltip text="Đánh dấu lần đăng này thất bại" position="left" maxWidth={180}>
                <button onClick={() => setConfirmFailed(true)}
                  className="p-2 rounded-lg text-red-500/70 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                  <XCircle size={13} />
                </button>
              </Tooltip>
            )}
            {(s.status === 'failed' || s.status === 'cancelled') && (
              <Tooltip text="Đặt lại về Chờ đăng để thử lại" position="left" maxWidth={200}>
                <button onClick={() => onRetry(s.id)}
                  className="p-2 rounded-lg text-amber-500/70 hover:text-amber-400 hover:bg-amber-500/10 transition-colors">
                  <RotateCcw size={12} />
                </button>
              </Tooltip>
            )}
            {s.status === 'scheduled' && (
              <Tooltip text="Huỷ lịch đăng này (admin)" position="left" maxWidth={180}>
                <button onClick={() => setConfirmCancel(true)}
                  className="p-2 rounded-lg text-gray-600 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                  <Trash2 size={11} />
                </button>
              </Tooltip>
            )}
          </div>
        </div>

        {showUrlInput && s.status === 'scheduled' && (
          <div className="flex flex-col sm:flex-row gap-2 mt-3">
            <input value={postUrl} onChange={e => setPostUrl(e.target.value)}
              placeholder="URL bài đã đăng (tuỳ chọn)"
              className={INPUT + ' text-xs py-1.5'} />
            <Tooltip text="Xác nhận đã đăng thành công" position="top">
              <button onClick={() => { onMarkPosted(s.id, postUrl); setShowUrlInput(false) }}
                className="text-xs px-3 py-1.5 rounded-xl bg-green-500/20 text-green-400 hover:bg-green-500/30 whitespace-nowrap border border-green-500/20 transition-colors flex items-center gap-1">
                <Check size={11} /> Xác nhận
              </button>
            </Tooltip>
          </div>
        )}
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-gray-800">
            <div className="p-4 space-y-3 text-xs">
              {s.caption && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-gray-500">Caption đầy đủ</span>
                    <Tooltip text="Sao chép caption" position="left">
                      <button onClick={handleCopyCaption} className={ICON_BTN}>
                        {copiedCaption ? <Check size={10} className="text-green-400" /> : <Copy size={10} />}
                      </button>
                    </Tooltip>
                  </div>
                  <p className="text-gray-300 leading-relaxed bg-gray-950 rounded-xl p-2.5 border border-gray-800 whitespace-pre-wrap break-words">{s.caption}</p>
                </div>
              )}
              {asArray(s.hashtags).length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-gray-500">Hashtag ({s.hashtags.length})</span>
                    <Tooltip text="Sao chép toàn bộ hashtag" position="left">
                      <button onClick={handleCopyHashtags} className={ICON_BTN}>
                        {copiedHashtags ? <Check size={10} className="text-green-400" /> : <Copy size={10} />}
                      </button>
                    </Tooltip>
                  </div>
                  <p className="text-violet-400/80 bg-gray-950 rounded-xl p-2.5 border border-gray-800 leading-relaxed break-words">
                    {asArray(s.hashtags).map(h => `#${h}`).join(' ')}
                  </p>
                </div>
              )}
              {s.thumbnail_variant && (
                <div>
                  <span className="text-xs font-semibold text-gray-500">Thumbnail: </span>
                  <span className="text-amber-400 font-bold">Variant {s.thumbnail_variant}</span>
                </div>
              )}
              {s.notes && (
                <div>
                  <span className="text-xs font-semibold text-gray-500 block mb-1">Ghi chú nội bộ</span>
                  <p className="text-gray-400 leading-relaxed break-words">{s.notes}</p>
                </div>
              )}
              {s.created_at && (
                <p className="text-xs text-gray-700">Tạo lúc: {formatDt(s.created_at)}</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmFailed && (
          <ConfirmModal title="Đánh dấu thất bại?"
            message="Lịch đăng sẽ chuyển sang trạng thái Thất bại. Có thể thử lại sau."
            onConfirm={() => { setConfirmFailed(false); onMarkFailed(s.id) }}
            onCancel={() => setConfirmFailed(false)}
            confirmLabel="Thất bại" danger />
        )}
        {confirmCancel && (
          <ConfirmModal title="Huỷ lịch đăng?"
            message="Lịch đăng sẽ bị huỷ. Bạn có thể dùng nút Thử lại sau."
            onConfirm={() => { setConfirmCancel(false); onCancel(s.id) }}
            onCancel={() => setConfirmCancel(false)}
            confirmLabel="Huỷ lịch" danger />
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// Stats Bar
function StatsBar({ schedules }) {
  const counts = schedules.reduce((acc, s) => { acc[s.status] = (acc[s.status] || 0) + 1; return acc }, {})
  const items = [
    { label: 'Chờ đăng', val: counts.scheduled || 0, color: 'text-amber-400', tooltip: 'Số lịch đang chờ đăng' },
    { label: 'Đã đăng',  val: counts.posted    || 0, color: 'text-green-400', tooltip: 'Số bài đã đăng thành công' },
    { label: 'Thất bại', val: counts.failed    || 0, color: 'text-red-400',   tooltip: 'Số lần đăng thất bại — cần xử lý' },
    { label: 'Đã huỷ',  val: counts.cancelled || 0, color: 'text-gray-500',  tooltip: 'Số lịch đã huỷ' },
  ]
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
      {items.map(it => (
        <Tooltip key={it.label} text={it.tooltip} position="bottom" maxWidth={200}>
          <div className="text-center rounded-xl bg-gray-900 border border-gray-800 py-2 px-1 hover:border-gray-700 transition-colors cursor-default">
            <p className={`text-lg font-bold tabular-nums ${it.color}`}>{it.val}</p>
            <p className="text-xs text-gray-600">{it.label}</p>
          </div>
        </Tooltip>
      ))}
    </div>
  )
}

// AIPlanPanel
function AIPlanPanel({ episodeId, universeId, onScheduleCreated }) {
  const [plans,    setPlans]    = useState([])
  const [loading,  setLoading]  = useState(false)
  const [expanded, setExpanded] = useState(null)
  const [scheduling, setScheduling] = useState({})

  const generate = async () => {
    if (!episodeId || !universeId) { toast.error('Chọn Universe và Tập trước'); return }
    setLoading(true)
    try {
      const r = await distributionApi.generatePlan(episodeId, universeId)
      const list = r.data?.plans || Object.entries(r.data?.plan || {}).map(([pf, d]) => ({ platform: pf, ...d }))
      setPlans(list)
      setExpanded(list[0]?.platform || null)
      toast.success('AI đã sinh kế hoạch phân phối!')
    } catch { toast.error('Không thể sinh kế hoạch') }
    finally { setLoading(false) }
  }

  const scheduleFromPlan = async (plan) => {
    if (!episodeId) { toast.error('Chưa chọn tập'); return }
    setScheduling(s => ({ ...s, [plan.platform]: true }))
    try {
      const optRes = await distributionApi.optimalTimes(plan.platform)
      const bestTimes = optRes.data?.best_times || []
      const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1)
      if (bestTimes.length > 0) {
        const [h, m] = bestTimes[0].split(':').map(Number)
        tomorrow.setHours(h, m, 0, 0)
      } else {
        tomorrow.setHours(20, 0, 0, 0)
      }
      await distributionApi.createSchedule({
        episode_id:   episodeId,
        platform:     plan.platform,
        scheduled_at: tomorrow.toISOString(),
        title:        (plan.titles || [])[0] || null,
        caption:      plan.caption || null,
        hashtags:     (plan.hashtags || []).map(h => h.replace(/^#/, '')),
        thumbnail_variant: plan.thumbnail_variant || 'A',
        notes: `Lên lịch tự động từ kế hoạch AI. Giờ gợi ý: ${plan.best_time || '20:00'}.`,
      })
      toast.success(`Đã lên lịch cho ${PLATFORM_CONFIG[plan.platform]?.label || plan.platform}!`)
      onScheduleCreated?.()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Không thể tạo lịch')
    } finally { setScheduling(s => ({ ...s, [plan.platform]: false })) }
  }

  const copyAllPlan = async (plan) => {
    const text = [
      `=== ${PLATFORM_CONFIG[plan.platform]?.label || plan.platform} ===`,
      `Giờ đăng: ${plan.best_time || '—'}`,
      '',
      'TIÊU ĐỀ:',
      ...(plan.titles || []).map((t, i) => `${i + 1}. ${t}`),
      '',
      'CAPTION:',
      plan.caption || '—',
      '',
      'HASHTAG:',
      (plan.hashtags || []).join(' '),
    ].join('\n')
    await copyText(text)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-xs text-gray-500">AI sinh 3 tiêu đề, caption, hashtag, giờ vàng cho mỗi platform dựa trên nội dung tập.</p>
        <Tooltip text="Sinh kế hoạch phân phối AI. Có thể lên lịch 1-click từ kết quả." position="left" maxWidth={260}>
          <button onClick={generate} disabled={loading || !episodeId}
            className={BTN_PRIMARY + ' text-xs py-1.5 flex-shrink-0 ml-2'}>
            {loading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            {loading ? 'Đang sinh…' : 'Sinh kế hoạch'}
          </button>
        </Tooltip>
      </div>

      {plans.length > 0 && (
        <div className="space-y-2">
          {plans.map((p, i) => {
            const isOpen  = expanded === p.platform
            const pcfg    = PLATFORM_CONFIG[p.platform] || {}
            const titles  = p.titles || (p.title ? [p.title] : [])
            const isScheduling = scheduling[p.platform]
            return (
              <div key={i} className="rounded-xl border border-gray-800 bg-gray-950 overflow-hidden">
                <button onClick={() => setExpanded(isOpen ? null : p.platform)}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-bold text-left hover:bg-gray-800/40 transition-colors">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${pcfg.dot || 'bg-gray-500'}`} />
                    <span className={pcfg.color || 'text-gray-400'}>{pcfg.label || p.platform}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                    <Tooltip text="Giờ vàng đề xuất" position="left" maxWidth={180}>
                      <span className="text-gray-500 flex items-center gap-1 cursor-default">
                        <Clock size={9} /> {p.best_time || '20:00'}
                      </span>
                    </Tooltip>
                    <ChevronRight size={10} className={`text-gray-500 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                  </div>
                </button>
                <AnimatePresence>
                  {isOpen && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-gray-800">
                      <div className="px-3 pb-3 pt-2.5 space-y-2.5 text-xs">
                        {titles.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-gray-500 mb-1">Tiêu đề ({titles.length})</p>
                            {titles.map((t, ti) => (
                              <div key={ti} className="flex items-start gap-2 mb-1">
                                <span className="text-violet-400 font-bold mt-0.5 flex-shrink-0">{ti + 1}.</span>
                                <p className="text-gray-200 flex-1 min-w-0 leading-snug break-words">{t}</p>
                                <Tooltip text="Sao chép tiêu đề" position="left">
                                  <button onClick={() => copyText(t)} className={ICON_BTN}><Copy size={10} /></button>
                                </Tooltip>
                              </div>
                            ))}
                          </div>
                        )}
                        {p.caption && (
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <p className="text-xs font-semibold text-gray-500">Caption</p>
                              <Tooltip text="Sao chép caption" position="left">
                                <button onClick={() => copyText(p.caption)} className={ICON_BTN}><Copy size={10} /></button>
                              </Tooltip>
                            </div>
                            <p className="text-gray-400 leading-relaxed bg-gray-900 rounded-lg p-2 border border-gray-800 break-words">{p.caption}</p>
                          </div>
                        )}
                        {asArray(p.hashtags).length > 0 && (
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <p className="text-xs font-semibold text-gray-500">Hashtag ({p.hashtags.length})</p>
                              <Tooltip text="Sao chép hashtag" position="left">
                                <button onClick={() => copyText(p.hashtags.join(' '))} className={ICON_BTN}><Copy size={10} /></button>
                              </Tooltip>
                            </div>
                            <p className="text-violet-400/80 leading-relaxed break-words">{p.hashtags.join(' ')}</p>
                          </div>
                        )}
                        {asArray(p.post_checklist).length > 0 && (
                          <div className="border-t border-gray-800 pt-2.5">
                            <p className="text-xs font-semibold text-green-400 mb-1.5 flex items-center gap-1">
                              <ClipboardCheck size={10} /> Sau khi đăng
                            </p>
                            <ul className="space-y-0.5">
                              {asArray(p.post_checklist).map((item, idx) => (
                                <li key={idx} className="text-xs text-gray-500 flex items-start gap-1.5">
                                  <span className="text-green-400/50 mt-0.5 flex-shrink-0">✓</span>
                                  <span className="min-w-0 break-words">{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        <div className="flex gap-2 pt-1 border-t border-gray-800">
                          <Tooltip text="Sao chép toàn bộ kế hoạch platform này" position="top" maxWidth={240}>
                            <button onClick={() => copyAllPlan(p)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all disabled:opacity-40">
                              <Copy size={11} /> Copy tất cả
                            </button>
                          </Tooltip>
                          <Tooltip text="Tạo lịch đăng tự động từ kế hoạch này — giờ vàng ngày mai" position="top" maxWidth={260}>
                            <button onClick={() => scheduleFromPlan(p)} disabled={isScheduling}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold bg-violet-600/20 text-violet-400 hover:bg-violet-600/30 border border-violet-500/20 transition-all disabled:opacity-40">
                              {isScheduling ? <><Loader2 size={10} className="animate-spin" /> Đang tạo…</> : <><ArrowRight size={10} /> Lên lịch</>}
                            </button>
                          </Tooltip>
                        </div>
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
        <div className="text-center py-6 rounded-xl border border-dashed border-gray-800">
          <Sparkles size={20} className="mx-auto mb-2 text-gray-700" />
          <p className="text-xs text-gray-600">Nhấn "Sinh kế hoạch" để AI tạo caption, hashtag và giờ đăng tối ưu cho từng platform.</p>
        </div>
      )}
    </div>
  )
}

// TaskPackagePanel
function TaskPackagePanel({ episodeId, episodeNumber }) {
  const [pkg,     setPkg]     = useState(null)
  const [loading, setLoading] = useState(false)
  const [platform, setPlatform] = useState('youtube_shorts')

  const load = async () => {
    if (!episodeId) { toast.error('Chưa chọn tập'); return }
    setLoading(true)
    try {
      const r = await platformApi.getDistribution(episodeId, platform)
      setPkg(r.data)
    } catch { toast.error('Không thể tải gói nhiệm vụ') }
    finally { setLoading(false) }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
        <Tooltip text="Chọn nền tảng để tạo gói nhiệm vụ cho nhân viên." position="top" maxWidth={220} className="w-full sm:flex-1">
          <select value={platform} onChange={e => setPlatform(e.target.value)}
            className="w-full text-xs px-2 py-1.5 rounded-xl bg-gray-950 border border-gray-700 text-gray-300 cursor-pointer focus:outline-none sm:flex-1">
            {PLATFORM_OPTIONS.map(p => <option key={p} value={p}>{PLATFORM_CONFIG[p]?.label || p}</option>)}
          </select>
        </Tooltip>
        <Tooltip text="Tạo gói nhiệm vụ đầy đủ cho nhân viên: tiêu đề, caption, hashtag, giờ đăng, checklist." position="left" maxWidth={280} className="w-full sm:w-auto">
          <button onClick={load} disabled={loading || !episodeId}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 border border-amber-500/20 transition-colors disabled:opacity-40">
            {loading ? <Loader2 size={11} className="animate-spin" /> : <Package size={11} />}
            Tạo gói
          </button>
        </Tooltip>
      </div>

      {pkg && (
        <div className="space-y-3 text-xs bg-gray-950 rounded-xl border border-gray-800 p-3">
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2">
            <p className="font-bold text-amber-300 text-xs">GÓI NHIỆM VỤ #{String(episodeNumber || pkg.episode_number || '?').padStart(3, '0')}</p>
            <p className="text-gray-400 mt-0.5 break-words">{PLATFORM_CONFIG[platform]?.label} — {pkg.episode_title || 'Chưa đặt tên'}</p>
          </div>
          {pkg.posting?.timing && (
            <div>
              <p className="text-xs font-semibold text-gray-500 mb-0.5 flex items-center gap-1"><Clock size={10} /> Thời gian đăng</p>
              <p className="text-gray-200 break-words">{pkg.posting.timing}</p>
            </div>
          )}
          {asArray(pkg.title_options).length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-500 mb-1">Tiêu đề ({pkg.title_options.length})</p>
              {asArray(pkg.title_options).map((t, i) => (
                <div key={i} className="flex items-start gap-2 mb-1">
                  <span className="text-violet-400 font-bold flex-shrink-0">{i + 1}.</span>
                  <p className="flex-1 min-w-0 text-gray-200 break-words">{t}</p>
                  <Tooltip text="Sao chép tiêu đề" position="left">
                    <button onClick={() => copyText(t)} className={ICON_BTN}><Copy size={10} /></button>
                  </Tooltip>
                </div>
              ))}
            </div>
          )}
          {pkg.posting?.caption && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs font-semibold text-gray-500">Caption</p>
                <Tooltip text="Sao chép caption" position="left">
                  <button onClick={() => copyText(pkg.posting.caption)} className={ICON_BTN}><Copy size={10} /></button>
                </Tooltip>
              </div>
              <p className="text-gray-400 rounded-xl bg-gray-900 border border-gray-800 p-2 leading-relaxed break-words">{pkg.posting.caption}</p>
            </div>
          )}
          {pkg.posting?.hashtag_guidance && (
            <div>
              <p className="text-xs font-semibold text-gray-500 mb-0.5">Hướng dẫn Hashtag</p>
              <p className="text-gray-400 break-words">{pkg.posting.hashtag_guidance}</p>
            </div>
          )}
          {asArray(pkg.post_upload_checklist).length > 0 && (
            <div className="border-t border-gray-800 pt-2.5">
              <p className="text-xs font-semibold text-green-400 mb-1.5 flex items-center gap-1"><ClipboardCheck size={10} /> Checklist sau đăng</p>
              <ul className="space-y-0.5">
                {asArray(pkg.post_upload_checklist).map((item, i) => (
                  <li key={i} className="text-xs text-gray-500 flex items-start gap-1.5">
                    <span className="text-green-400/60 mt-0.5 flex-shrink-0">✓</span>
                    <span className="min-w-0 break-words">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {asArray(pkg.legal_checklist).length > 0 && (
            <div className="border-t border-gray-800 pt-2.5">
              <p className="text-xs font-semibold text-amber-300 mb-1.5">Checklist Pháp lý</p>
              <ul className="space-y-0.5">
                {asArray(pkg.legal_checklist).map((item, i) => (
                  <li key={i} className="text-xs text-gray-500 flex items-start gap-1.5">
                    <span className="text-amber-400/60 mt-0.5 flex-shrink-0">⚠</span>
                    <span className="min-w-0 break-words">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {!pkg && !loading && (
        <div className="text-center py-6 rounded-xl border border-dashed border-gray-800">
          <Package size={20} className="mx-auto mb-2 text-gray-700" />
          <p className="text-xs text-gray-600">Chọn platform rồi nhấn "Tạo gói" để xuất gói nhiệm vụ hoàn chỉnh cho nhân viên.</p>
        </div>
      )}
    </div>
  )
}

// CreateScheduleForm
function CreateScheduleForm({ episodeId, onCreated }) {
  const empty = { platform: 'youtube_shorts', scheduled_at: '', title: '', caption: '', hashtags: '', thumbnail_variant: '', notes: '' }
  const [form,         setForm]         = useState(empty)
  const [loading,      setLoading]      = useState(false)
  const [optimalTimes, setOptimalTimes] = useState(null)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  useEffect(() => {
    distributionApi.optimalTimes(form.platform)
      .then(r => setOptimalTimes(r.data)).catch(() => {})
  }, [form.platform])

  const fillTime = (time) => {
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1)
    const [h, m] = time.split(':').map(Number)
    tomorrow.setHours(h, m, 0, 0)
    const pad = n => String(n).padStart(2, '0')
    set('scheduled_at', `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth()+1)}-${pad(tomorrow.getDate())}T${pad(h)}:${pad(m)}`)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.scheduled_at) { toast.error('Chọn giờ đăng'); return }
    if (!episodeId) { toast.error('Chưa chọn tập'); return }
    setLoading(true)
    try {
      await distributionApi.createSchedule({
        episode_id:        episodeId,
        platform:          form.platform,
        scheduled_at:      new Date(form.scheduled_at).toISOString(),
        title:             form.title || undefined,
        caption:           form.caption || undefined,
        hashtags:          form.hashtags ? form.hashtags.split(/[\s,]+/).filter(Boolean) : [],
        thumbnail_variant: form.thumbnail_variant || undefined,
        notes:             form.notes || undefined,
      })
      toast.success('Đã tạo lịch đăng!')
      setForm(empty)
      onCreated?.()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Không thể tạo lịch đăng')
    } finally { setLoading(false) }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label className={LABEL + ' flex items-center gap-1'}>
            Nền tảng
            <Tooltip text="Platform sẽ đăng tập này lên. Mỗi platform nên tạo 1 lịch riêng." position="right" maxWidth={240}>
              <Info size={10} className="text-gray-600 cursor-help" />
            </Tooltip>
          </label>
          <select value={form.platform} onChange={e => set('platform', e.target.value)}
            className={SELECT_LG + ' text-xs py-1.5'}>
            {PLATFORM_OPTIONS.map(p => <option key={p} value={p}>{PLATFORM_CONFIG[p]?.label || p}</option>)}
          </select>
        </div>
        <div>
          <label className={LABEL + ' flex items-center gap-1'}>
            Thời gian đăng *
            <Tooltip text="Ngày và giờ sẽ đăng. Nhấn chip giờ vàng bên dưới để điền nhanh." position="right" maxWidth={240}>
              <Info size={10} className="text-gray-600 cursor-help" />
            </Tooltip>
          </label>
          <input type="datetime-local" value={form.scheduled_at} onChange={e => set('scheduled_at', e.target.value)}
            className={INPUT_LG + ' text-xs py-1.5'} />
        </div>
      </div>

      {asArray(optimalTimes?.best_times).length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs text-gray-600 flex items-center gap-1"><Zap size={10} className="text-amber-400" /> Giờ vàng:</span>
          {asArray(optimalTimes.best_times).map(t => (
            <Tooltip key={t} text={`Điền ngày mai ${t} vào ô thời gian đăng`} position="top" maxWidth={200}>
              <button type="button" onClick={() => fillTime(t)}
                className="text-xs px-2 py-1.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 transition-colors">
                {t}
              </button>
            </Tooltip>
          ))}
          {asStringArray(optimalTimes.peak_days).length > 0 && (
            <span className="text-xs text-gray-600">· {asStringArray(optimalTimes.peak_days).join(', ')}</span>
          )}
        </div>
      )}

      <div>
        <label className={LABEL + ' flex items-center gap-1'}>
          Tiêu đề
          <Tooltip text="Tiêu đề bài đăng. Để trống sẽ dùng tên tập phim." position="right" maxWidth={220}>
            <Info size={10} className="text-gray-600 cursor-help" />
          </Tooltip>
        </label>
        <input value={form.title} onChange={e => set('title', e.target.value)}
          placeholder="Tiêu đề (để trống = tên tập)" className={INPUT + ' text-xs py-1.5'} />
      </div>

      <div>
        <label className={LABEL + ' flex items-center gap-1'}>
          Caption
          <Tooltip text="Nội dung mô tả đi kèm. Nên có CTA và câu hỏi tương tác." position="right" maxWidth={240}>
            <Info size={10} className="text-gray-600 cursor-help" />
          </Tooltip>
        </label>
        <textarea value={form.caption} onChange={e => set('caption', e.target.value)}
          placeholder="Caption (tuỳ chọn)…" rows={2} className={TEXTAREA + ' text-xs py-1.5'} />
      </div>

      <div>
        <label className={LABEL + ' flex items-center gap-1'}>
          Hashtag
          <Tooltip text="Cách nhau bởi dấu cách hoặc phẩy. Không cần nhập dấu #." position="right" maxWidth={220}>
            <Info size={10} className="text-gray-600 cursor-help" />
          </Tooltip>
        </label>
        <input value={form.hashtags} onChange={e => set('hashtags', e.target.value)}
          placeholder="viral shorts trending …" className={INPUT + ' text-xs py-1.5'} />
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex-1">
          <label className={LABEL + ' flex items-center gap-1'}>
            Thumbnail
            <Tooltip text="Phiên bản A/B/C sẽ dùng. Để trống nếu chưa sinh." position="right" maxWidth={200}>
              <Info size={10} className="text-gray-600 cursor-help" />
            </Tooltip>
          </label>
          <input value={form.thumbnail_variant} onChange={e => set('thumbnail_variant', e.target.value)}
            placeholder="A, B hoặc C" className={INPUT + ' text-xs py-1.5'} />
        </div>
        <div className="flex-1">
          <label className={LABEL + ' flex items-center gap-1'}>
            Ghi chú nội bộ
            <Tooltip text="Ghi chú cho team — không hiển thị công khai." position="right" maxWidth={220}>
              <Info size={10} className="text-gray-600 cursor-help" />
            </Tooltip>
          </label>
          <input value={form.notes} onChange={e => set('notes', e.target.value)}
            placeholder="Ghi chú nội bộ…" className={INPUT + ' text-xs py-1.5'} />
        </div>
      </div>

      <Tooltip text="Tạo lịch đăng mới. Có thể chỉnh sửa sau." position="top" maxWidth={220} className="w-full">
        <button type="submit" disabled={loading} className={BTN_PRIMARY + ' w-full text-xs py-2'}>
          {loading ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
          {loading ? 'Đang tạo…' : 'Tạo lịch đăng'}
        </button>
      </Tooltip>
    </form>
  )
}

// Right panel tabs
const RIGHT_TABS = [
  { id: 'ai',     label: 'AI Kế Hoạch',  icon: Sparkles,   tip: 'AI sinh caption, hashtag, giờ vàng. 1-click lên lịch từ kết quả.' },
  { id: 'manual', label: 'Tạo Thủ Công', icon: PlusCircle,  tip: 'Điền form để tạo lịch đăng thủ công cho platform và giờ tùy chọn.' },
  { id: 'pkg',    label: 'Gói NV',       icon: Package,     tip: 'Xuất gói nhiệm vụ đầy đủ cho nhân viên: checklist, caption, giờ đăng.' },
]

// Main Page
export default function DistributionPage() {
  const [universes,      setUniverses]      = useState([])
  const [universeId,     setUniverseId]     = useState('')
  const [episodes,       setEpisodes]       = useState([])
  const [episodeId,      setEpisodeId]      = useState('')
  const [schedules,      setSchedules]      = useState([])
  const [loading,        setLoading]        = useState(false)
  const [filterStatus,   setFilterStatus]   = useState('')
  const [filterPlatform, setFilterPlatform] = useState('')
  const [rightTab,       setRightTab]       = useState('ai')
  const [editTarget,     setEditTarget]     = useState(null)
  const [search,         setSearch]         = useState('')

  useEffect(() => {
    universeApi.listUniverses().then(r => {
      const list = r.data || []
      setUniverses(list)
      if (list.length > 0) setUniverseId(String(list[0].id))
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!universeId) return
    productionApi.listEpisodes({ universe_id: parseInt(universeId), limit: 100 })
      .then(r => {
        const raw = r.data?.episodes ?? r.data
        const list = Array.isArray(raw) ? raw : []
        setEpisodes(list)
        if (list.length > 0) setEpisodeId(String(list[0].id))
        else setEpisodeId('')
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
    } catch { toast.error('Không thể tải lịch đăng') }
    finally { setLoading(false) }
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
    try { await distributionApi.markFailed(id); toast.success('Đã đánh dấu thất bại'); loadSchedules() }
    catch { toast.error('Không thể cập nhật') }
  }
  const handleCancel = async (id) => {
    try { await distributionApi.cancelSchedule(id); toast.success('Đã huỷ lịch'); loadSchedules() }
    catch { toast.error('Không thể huỷ') }
  }
  const handleRetry = async (id) => {
    try { await distributionApi.retrySchedule(id); toast.success('Đã đặt lại — sẵn sàng đăng lại!'); loadSchedules() }
    catch (e) { toast.error(e?.response?.data?.detail || 'Không thể thử lại') }
  }
  const handleEditSaved = (updated) => {
    setSchedules(prev => prev.map(s => s.id === updated.id ? updated : s))
    setEditTarget(null)
  }

  const selectedEp = episodes.find(e => String(e.id) === episodeId)
  const displayedSchedules = search.trim()
    ? schedules.filter(s =>
        (s.title || '').toLowerCase().includes(search.toLowerCase()) ||
        (s.caption || '').toLowerCase().includes(search.toLowerCase()) ||
        (s.platform || '').includes(search.toLowerCase()))
    : schedules

  const overdueCount = schedules.filter(s => s.status === 'scheduled' && new Date(s.scheduled_at) < new Date()).length

  return (
    <div className="flex flex-col h-full overflow-hidden bg-gray-950">
      {/* Header */}
      <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-800 flex items-center justify-between flex-shrink-0 flex-wrap gap-2">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
          <div className="w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center flex-shrink-0">
            <Calendar size={18} className="text-violet-400" />
          </div>
          <div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
              <h1 className="text-lg font-bold text-white">Phân Phối & Lịch Đăng</h1>
              {overdueCount > 0 && (
                <Tooltip text={`Có ${overdueCount} lịch đã quá giờ đăng dự kiến — cần xử lý ngay!`} position="bottom" maxWidth={260}>
                  <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 border border-red-500/20 cursor-default">
                    <AlertTriangle size={9} /> {overdueCount} quá hạn
                  </span>
                </Tooltip>
              )}
            </div>
            <p className="text-xs text-gray-500">Lên lịch đăng đa nền tảng — AI sinh caption/hashtag tối ưu</p>
          </div>
        </div>
        <Tooltip text="Tải lại danh sách lịch đăng từ server" position="bottom">
          <button onClick={loadSchedules} className={ICON_BTN}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
      </div>

      {/* Selector row */}
      <div className="px-4 sm:px-6 py-3 border-b border-gray-800 flex-shrink-0">
        <div className="flex flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center md:gap-3">
          <Tooltip text="Chọn Universe (vũ trụ nội dung) để xem các tập của nó." position="bottom" maxWidth={220} className="w-full md:w-auto">
            <select value={universeId} onChange={e => setUniverseId(e.target.value)}
              className={`${SELECT} w-full md:w-auto md:min-w-[150px] md:max-w-[180px] text-sm py-1.5`}>
              <option value="">— Chọn Universe —</option>
              {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </Tooltip>
          <Tooltip text="Chọn tập phim cần quản lý lịch đăng." position="bottom" maxWidth={220} className="w-full md:w-auto">
            <select value={episodeId} onChange={e => setEpisodeId(e.target.value)}
              className={`${SELECT} w-full md:w-auto md:min-w-[200px] md:max-w-[240px] text-sm py-1.5`}>
              <option value="">— Chọn tập —</option>
              {episodes.map(e => (
                <option key={e.id} value={e.id}>Tập #{e.episode_number} — {e.title || 'Chưa đặt tên'}</option>
              ))}
            </select>
          </Tooltip>

          <div className="grid grid-cols-2 gap-2 md:flex md:items-center md:gap-2 md:ml-auto">
            <Tooltip text="Tìm nhanh theo tiêu đề, caption hoặc platform" position="bottom" maxWidth={220} className="col-span-2 md:col-span-1 w-full md:w-auto">
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Tìm lịch…"
                className="text-xs px-3 py-1.5 rounded-xl bg-gray-900 border border-gray-700 text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors w-full md:w-36" />
            </Tooltip>
            <Tooltip text="Lọc theo trạng thái: Chờ đăng, Đã đăng, Thất bại, Đã huỷ." position="bottom" maxWidth={220} className="w-full md:w-auto">
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                className={`${SELECT} w-full md:w-auto md:max-w-[140px] text-xs py-1.5`}>
                <option value="">Tất cả TT</option>
                {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </Tooltip>
            <Tooltip text="Lọc theo nền tảng: YouTube, Facebook, TikTok, Instagram." position="bottom" maxWidth={240} className="w-full md:w-auto">
              <select value={filterPlatform} onChange={e => setFilterPlatform(e.target.value)}
                className={`${SELECT} w-full md:w-auto md:max-w-[140px] text-xs py-1.5`}>
                <option value="">Tất cả NTảng</option>
                {PLATFORM_OPTIONS.map(p => <option key={p} value={p}>{PLATFORM_CONFIG[p]?.label || p}</option>)}
              </select>
            </Tooltip>
            {(filterStatus || filterPlatform || search) && (
              <button onClick={() => { setFilterStatus(''); setFilterPlatform(''); setSearch('') }}
                className="col-span-2 md:col-span-1 text-xs px-2 py-1.5 rounded-xl text-gray-500 hover:text-white border border-gray-700 hover:bg-gray-800 transition-colors flex items-center justify-center gap-1">
                <X size={11} /> Xoá lọc
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-hidden flex">
        {!episodeId ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center text-gray-600">
              <Calendar size={36} className="mx-auto mb-3 opacity-20" />
              <p className="text-sm">Chọn Universe và Tập để quản lý lịch đăng</p>
              <p className="text-xs mt-1 opacity-60">Mỗi tập có thể có nhiều lịch đăng trên các nền tảng khác nhau</p>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
            {/* LEFT — Schedule list */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-2 sm:gap-3 md:gap-4 lg:gap-5">
              {schedules.length > 0 && <StatsBar schedules={schedules} />}

              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white flex items-center gap-2 min-w-0">
                  <BarChart3 size={14} className="text-violet-400 flex-shrink-0" />
                  <span className="truncate min-w-0">{selectedEp ? `Tập #${selectedEp.episode_number} — ${selectedEp.title || 'Chưa đặt tên'}` : `Tập #${episodeId}`}</span>
                </h2>
                <span className="text-xs text-gray-500 flex-shrink-0 whitespace-nowrap">{displayedSchedules.length} / {schedules.length} lịch</span>
              </div>

              {loading && (
                <div className="flex items-center justify-center py-12 text-gray-600">
                  <Loader2 size={20} className="animate-spin mr-2" />
                  <span className="text-sm">Đang tải…</span>
                </div>
              )}

              {!loading && schedules.length === 0 && (
                <div className="text-center py-16 rounded-2xl border border-dashed border-gray-800">
                  <Globe size={28} className="mx-auto mb-3 opacity-20" />
                  <p className="text-sm text-gray-500">Chưa có lịch đăng nào</p>
                  <p className="text-xs text-gray-600 mt-1">Sinh kế hoạch AI hoặc tạo thủ công ở panel bên phải</p>
                </div>
              )}

              {!loading && schedules.length > 0 && displayedSchedules.length === 0 && (
                <div className="text-center py-10 rounded-2xl border border-dashed border-gray-800">
                  <Filter size={20} className="mx-auto mb-2 opacity-20" />
                  <p className="text-sm text-gray-500">Không có lịch khớp với bộ lọc</p>
                </div>
              )}

              {!loading && displayedSchedules.length > 0 && (
                <div className="flex flex-col gap-2 xl:grid xl:grid-cols-2 2xl:grid-cols-3 xl:items-start xl:gap-3">
                  {displayedSchedules.map(s => (
                    <ScheduleCard
                      key={s.id} s={s}
                      onMarkPosted={handleMarkPosted}
                      onMarkFailed={handleMarkFailed}
                      onCancel={handleCancel}
                      onRetry={handleRetry}
                      onEdit={setEditTarget}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* RIGHT — Tool panel */}
            <div className="w-full md:w-96 flex-shrink-0 border-t md:border-t-0 md:border-l border-gray-800 flex flex-col overflow-hidden md:h-full max-h-[60vh] md:max-h-none">
              {/* Tab switcher */}
              <div className="flex border-b border-gray-800 flex-shrink-0">
                {RIGHT_TABS.map(tab => {
                  const Icon = tab.icon
                  return (
                    <Tooltip key={tab.id} text={tab.tip} position="bottom" maxWidth={240}>
                      <button onClick={() => setRightTab(tab.id)}
                        className={`min-w-0 flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-semibold border-b-2 transition-all
                          ${rightTab === tab.id
                            ? 'border-violet-500 text-violet-400'
                            : 'border-transparent text-gray-500 hover:text-gray-300'}`}>
                        <Icon size={12} className="flex-shrink-0" /> <span className="truncate">{tab.label}</span>
                      </button>
                    </Tooltip>
                  )
                })}
              </div>

              {/* Tab content */}
              <div className="flex-1 overflow-y-auto p-4">
                {rightTab === 'ai' && (
                  <AIPlanPanel
                    episodeId={episodeId ? parseInt(episodeId) : null}
                    universeId={universeId ? parseInt(universeId) : null}
                    onScheduleCreated={loadSchedules}
                  />
                )}
                {rightTab === 'manual' && (
                  <CreateScheduleForm
                    episodeId={episodeId ? parseInt(episodeId) : null}
                    onCreated={loadSchedules}
                  />
                )}
                {rightTab === 'pkg' && (
                  <TaskPackagePanel
                    episodeId={episodeId ? parseInt(episodeId) : null}
                    episodeNumber={selectedEp?.episode_number}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Edit modal */}
      <AnimatePresence>
        {editTarget && (
          <EditScheduleModal
            schedule={editTarget}
            onClose={() => setEditTarget(null)}
            onSaved={handleEditSaved}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
