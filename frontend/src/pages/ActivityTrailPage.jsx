/**
 * Activity Trail — Dấu vết hoạt động (Module 22)
 *
 * Professional rewrite:
 *  - Timeline grouped by day (GitHub-style)
 *  - Actor name + role badge on each event card
 *  - Action meta loaded from API (/trail/meta/actions)
 *  - Admin: RecordModal (POST /trail/record)
 *  - Admin: LinkOutcomeModal (POST /trail/link-outcome/:id)
 *  - ActorProfileModal: stats + recent trail per actor
 *  - Override accuracy predictive warning
 *  - Weekly report with per-actor outcome bars + event breakdown
 *  - Load more pagination
 *  - Tooltips on every interactive element
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Footprints, RefreshCw, AlertTriangle, CheckCircle2,
  Loader2, ChevronDown, ChevronRight, Calendar, User2,
  TrendingUp, TrendingDown, Minus, Zap, Clock,
  ShieldAlert, ArrowRight, Plus, X, Link2, Globe2,
  Activity, Hash, Edit3, SlidersHorizontal,
  AlertCircle, Users, Target, BarChart2, Settings,
} from 'lucide-react'
import { trailApi, adminApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, SELECT, BTN_PRIMARY, BTN_GHOST, ICON_BTN, LABEL, cn } from '@/lib/uiTokens'

// ─── Style tokens — import từ @/lib/uiTokens ───
// TEXTAREA giữ local (có thêm font-mono)
const TEXTAREA = `${INPUT} resize-none font-mono`

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── Config ───────────────────────────────────────────────────────────────────
const OUTCOME_CFG = {
  good:    { label: 'Tốt',        color: 'text-emerald-400',  bg: 'bg-emerald-500/15 border-emerald-500/20',   icon: TrendingUp,   dot: 'bg-emerald-400' },
  neutral: { label: 'Trung bình', color: 'text-gray-400',     bg: 'bg-gray-800/50 border-gray-700',            icon: Minus,        dot: 'bg-gray-500' },
  bad:     { label: 'Xấu',        color: 'text-red-400',      bg: 'bg-red-500/15 border-red-500/20',           icon: TrendingDown, dot: 'bg-red-400' },
  pending: { label: 'Chờ KQ',     color: 'text-amber-400/60', bg: 'bg-gray-900/50 border-gray-800',            icon: Clock,        dot: 'bg-gray-700' },
}

const ROLE_CFG = {
  founder: { label: 'Founder',    color: 'text-amber-400',  bg: 'bg-amber-500/15' },
  trainer: { label: 'Trainer',    color: 'text-violet-400', bg: 'bg-violet-500/15' },
  staff:   { label: 'Nhân viên',  color: 'text-blue-400',   bg: 'bg-blue-500/15' },
  system:  { label: 'Hệ thống',   color: 'text-gray-500',   bg: 'bg-gray-800/50' },
}

const ACTION_COLORS = {
  training_session: 'text-violet-400',
  ai_override:      'text-amber-400',
  idea_submitted:   'text-blue-400',
  founder_note:     'text-amber-300',
  failure_entry:    'text-red-400',
  staff_confirm:    'text-emerald-400',
  checkin_answer:   'text-blue-300',
  exercise_submit:  'text-violet-300',
  error_report:     'text-red-300',
  lesson_promoted:  'text-amber-400',
  canvas_piece:     'text-teal-400',
  system_edit:      'text-gray-500',
  script_generated: 'text-purple-400',
  module_edit:      'text-cyan-400',
  event_approved:   'text-emerald-400',
  event_rejected:   'text-red-400',
  audience_trained: 'text-pink-400',
}

const ACTION_META_FALLBACK = [
  { value: 'training_session',  label: '🧠 Huấn luyện chatbot' },
  { value: 'ai_override',       label: '⚡ Override AI' },
  { value: 'idea_submitted',    label: '💡 Nạp ý tưởng' },
  { value: 'founder_note',      label: '🎤 Nạp voice note' },
  { value: 'failure_entry',     label: '📕 Ghi nhận thất bại' },
  { value: 'system_edit',       label: '⚙️ Chỉnh hệ thống' },
  { value: 'staff_confirm',     label: '✅ Xác nhận đăng tập' },
  { value: 'checkin_answer',    label: '💬 Trả lời check-in' },
  { value: 'exercise_submit',   label: '📝 Nộp bài tập' },
  { value: 'error_report',      label: '🚨 Báo lỗi' },
  { value: 'lesson_promoted',   label: '🏆 Bài học lên Rule' },
  { value: 'canvas_piece',      label: '🎨 Cập nhật Canvas' },
  { value: 'script_generated',  label: '🎬 Sinh kịch bản AI' },
  { value: 'module_edit',       label: '🗺️ Chỉnh module' },
  { value: 'event_approved',    label: '✅ Duyệt sự kiện' },
  { value: 'event_rejected',    label: '❌ Từ chối sự kiện' },
  { value: 'audience_trained',  label: '👥 Train nhân khẩu học' },
]

// ─── Helper: group events by local date ───────────────────────────────────────
function groupByDay(events) {
  const groups = []
  const seen = new Map()
  for (const ev of events) {
    const day = new Date(ev.created_at).toLocaleDateString('vi-VN', {
      weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric',
    })
    if (!seen.has(day)) {
      const g = { day, events: [] }
      groups.push(g)
      seen.set(day, g)
    }
    seen.get(day).events.push(ev)
  }
  return groups
}

// ─── Outcome mini-bar ─────────────────────────────────────────────────────────
function OutcomeBar({ good = 0, neutral = 0, bad = 0, pending = 0 }) {
  const total = good + neutral + bad + pending
  if (total === 0) return null
  const pct = v => Math.round(v / total * 100)
  return (
    <div className="flex h-1.5 rounded-full overflow-hidden gap-px w-full">
      {good    > 0 && <div style={{ width: `${pct(good)}%` }}    className="bg-emerald-500 rounded-full" />}
      {neutral > 0 && <div style={{ width: `${pct(neutral)}%` }} className="bg-gray-500 rounded-full" />}
      {bad     > 0 && <div style={{ width: `${pct(bad)}%` }}     className="bg-red-500 rounded-full" />}
      {pending > 0 && <div style={{ width: `${pct(pending)}%` }} className="bg-gray-700 rounded-full" />}
    </div>
  )
}

// ─── Record Event Modal (admin) ───────────────────────────────────────────────
function RecordModal({ onClose, onSaved, users, actionMeta }) {
  const [actorId, setActorId]       = useState('')
  const [actionType, setAction]     = useState('system_edit')
  const [summary, setSummary]       = useState('')
  const [detailStr, setDetail]      = useState('{}')
  const [universeId, setUniverse]   = useState('')
  const [episodeId, setEpisode]     = useState('')
  const [saving, setSaving]         = useState(false)

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  async function handleSave() {
    if (!actorId) return toast.error('Chọn actor.')
    let detail = {}
    try { detail = JSON.parse(detailStr) } catch { return toast.error('Detail JSON không hợp lệ.') }
    setSaving(true)
    try {
      await trailApi.record({
        actor_id:   Number(actorId),
        action_type: actionType,
        summary:    summary.trim() || null,
        detail,
        universe_id: universeId ? Number(universeId) : null,
        episode_id:  episodeId  ? Number(episodeId)  : null,
      })
      toast.success('Đã ghi sự kiện!')
      onSaved()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Thất bại.')
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-[9990] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-md max-h-[85vh] flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-white/[0.06] shrink-0">
          <h2 className="text-sm font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Edit3 size={14} className="text-violet-400" /> Ghi sự kiện thủ công
          </h2>
          <button onClick={onClose} className={cn(ICON_BTN, 'p-3')}><X size={16} /></button>
        </div>
        <div className="p-5 space-y-2 sm:space-y-3 md:space-y-4 flex-1 overflow-y-auto">
          <div>
            <label className={LABEL}>Actor *</label>
            <select value={actorId} onChange={e => setActorId(e.target.value)} className={SELECT}>
              <option value="">Chọn người dùng...</option>
              {users.map(u => <option key={u.id} value={u.id}>{u.full_name || u.username} ({u.role})</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL}>Loại hành động *</label>
            <select value={actionType} onChange={e => setAction(e.target.value)} className={SELECT}>
              {actionMeta.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL}>Mô tả (summary)</label>
            <input value={summary} onChange={e => setSummary(e.target.value)} className={INPUT} placeholder="Tóm tắt hành động..." />
          </div>
          <div>
            <label className={LABEL}>Chi tiết (JSON)</label>
            <textarea value={detailStr} onChange={e => setDetail(e.target.value)} rows={3} className={TEXTAREA} placeholder='{"key": "value"}' />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <label className={LABEL}>Universe ID</label>
              <input type="number" value={universeId} onChange={e => setUniverse(e.target.value)} className={INPUT} placeholder="tuỳ chọn" />
            </div>
            <div>
              <label className={LABEL}>Episode ID</label>
              <input type="number" value={episodeId} onChange={e => setEpisode(e.target.value)} className={INPUT} placeholder="tuỳ chọn" />
            </div>
          </div>
        </div>
        <div className="p-5 border-t border-white/[0.06] flex gap-2 sm:gap-3 md:gap-4 shrink-0">
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button onClick={handleSave} disabled={saving} className={`flex-1 ${BTN_PRIMARY}`}>
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Edit3 size={14} />}
            Ghi sự kiện
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Link Outcome Modal (admin) ───────────────────────────────────────────────
function LinkOutcomeModal({ event, onClose, onSaved }) {
  const [rating, setRating]    = useState('neutral')
  const [detailStr, setDetail] = useState('{}')
  const [saving, setSaving]    = useState(false)

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  async function handleSave() {
    let outcome_data = {}
    try { outcome_data = JSON.parse(detailStr) } catch { return toast.error('JSON không hợp lệ.') }
    setSaving(true)
    try {
      await trailApi.linkOutcome(event.id, { outcome_data, rating })
      toast.success('Đã liên kết kết quả!')
      onSaved()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Thất bại.')
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-[9990] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-sm max-h-[85vh] flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-white/[0.06] shrink-0">
          <h2 className="text-sm font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Link2 size={14} className="text-blue-400" /> Liên kết kết quả
          </h2>
          <button onClick={onClose} className={cn(ICON_BTN, 'p-3')}><X size={16} /></button>
        </div>
        <div className="p-5 space-y-2 sm:space-y-3 md:space-y-4 flex-1 overflow-y-auto">
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
            <p className="text-xs text-white/50">Sự kiện</p>
            <p className="text-sm text-white/80 mt-0.5">{event.action_emoji} {event.action_label}</p>
            <p className="text-xs text-white/30">{event.actor_name} · {new Date(event.created_at).toLocaleString('vi-VN')}</p>
          </div>
          <div>
            <label className={LABEL}>Đánh giá kết quả</label>
            <div className="flex gap-2 sm:gap-3 md:gap-4">
              {[
                ['good',    '✅ Tốt',        'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'],
                ['neutral', '➡️ Trung bình', 'border-gray-600 bg-gray-800 text-gray-300'],
                ['bad',     '❌ Xấu',        'border-red-500/40 bg-red-500/10 text-red-400'],
              ].map(([v, l, activeClass]) => (
                <button key={v} onClick={() => setRating(v)}
                  className={cn('flex-1 py-2 rounded-xl border text-xs font-medium transition-all',
                    rating === v ? activeClass : 'border-gray-700 text-gray-500 hover:border-gray-600')}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={LABEL}>Dữ liệu kết quả (JSON)</label>
            <textarea value={detailStr} onChange={e => setDetail(e.target.value)} rows={3} className={TEXTAREA}
              placeholder='{"view_2h": 5000, "ratio": 1.2}' />
          </div>
        </div>
        <div className="p-5 border-t border-white/[0.06] flex gap-2 sm:gap-3 md:gap-4 shrink-0">
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button onClick={handleSave} disabled={saving} className={`flex-1 ${BTN_PRIMARY}`}>
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />}
            Liên kết
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Actor Profile Modal ──────────────────────────────────────────────────────
function ActorProfileModal({ actorId, actorName, onClose }) {
  const [stats, setStats]     = useState(null)
  const [trail, setTrail]     = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  useEffect(() => {
    setLoading(true)
    Promise.allSettled([
      trailApi.actorStats(actorId, 30),
      trailApi.actorTrail(actorId, { limit: 20 }),
    ]).then(([s, t]) => {
      if (s.status === 'fulfilled') setStats(s.value.data)
      if (t.status === 'fulfilled') setTrail(Array.isArray(t.value.data) ? t.value.data : [])
    }).finally(() => setLoading(false))
  }, [actorId])

  const oc  = stats?.outcome_counts || {}
  const acc = stats?.accuracy_pct

  return (
    <div className="fixed inset-0 z-[9990] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 p-5 border-b border-white/[0.06]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-violet-500/20 flex items-center justify-center text-sm font-bold text-violet-400 shrink-0">
              {(actorName || '?')[0].toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">{actorName}</h2>
              <p className="text-xs text-white/30">Hồ sơ hoạt động — 30 ngày qua</p>
            </div>
          </div>
          <button onClick={onClose} className={cn(ICON_BTN, 'p-3 shrink-0')}><X size={16} /></button>
        </div>

        {loading ? (
          <div className="flex justify-center py-12"><Loader2 size={20} className="animate-spin text-white/30" /></div>
        ) : (
          <div className="flex-1 overflow-auto p-5 space-y-2 sm:space-y-3 md:space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
              <Tooltip text="Tổng số hành động trong 30 ngày." position="bottom" maxWidth={180} className="w-full h-full">
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-center w-full cursor-default h-full">
                  <p className="text-xl font-bold text-white">{stats?.total_actions ?? 0}</p>
                  <p className="text-xs text-white/30">Hành động</p>
                </div>
              </Tooltip>
              <Tooltip text="Tỷ lệ hành động dẫn đến kết quả tốt sau đối chiếu." position="bottom" maxWidth={220} className="w-full h-full">
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-center w-full cursor-default h-full">
                  <p className={cn('text-xl font-bold', acc == null ? 'text-white/20' : acc >= 70 ? 'text-emerald-400' : acc >= 50 ? 'text-amber-400' : 'text-red-400')}>
                    {acc != null ? `${acc}%` : '—'}
                  </p>
                  <p className="text-xs text-white/30">Kết quả tốt</p>
                </div>
              </Tooltip>
              <Tooltip text="Số lần override AI trong kỳ." position="bottom" maxWidth={180} className="w-full h-full">
                <div className={cn('rounded-xl border p-3 text-center w-full cursor-default h-full', stats?.override?.warning ? 'border-red-500/20 bg-red-500/[0.06]' : 'border-white/[0.07] bg-white/[0.03]')}>
                  <p className={cn('text-xl font-bold', stats?.override?.warning ? 'text-red-400' : 'text-white/50')}>
                    {stats?.override?.total_overrides ?? 0}
                  </p>
                  <p className="text-xs text-white/30">Override</p>
                </div>
              </Tooltip>
            </div>

            {stats?.override?.warning && (
              <div className="flex items-start gap-2 sm:gap-3 md:gap-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                <ShieldAlert size={14} className="shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold">⚠️ Cảnh báo Override</p>
                  <p className="mt-0.5 text-red-300/70 break-words">{stats.override.warning_message}</p>
                  <p className="mt-0.5 text-red-300/50">{stats.override.good}/{stats.override.graded} lần override dẫn đến kết quả tốt</p>
                </div>
              </div>
            )}

            {(oc.good||0)+(oc.neutral||0)+(oc.bad||0)+(oc.pending||0) > 0 && (
              <div className="space-y-2 sm:space-y-3 md:space-y-4">
                <p className="text-xs text-white/30 uppercase tracking-wider">Phân tích kết quả</p>
                {['good', 'neutral', 'bad', 'pending'].map(r => {
                  const cfg   = OUTCOME_CFG[r]
                  const count = oc[r] || 0
                  const total = (oc.good||0)+(oc.neutral||0)+(oc.bad||0)+(oc.pending||0)
                  const pct   = total > 0 ? Math.round(count / total * 100) : 0
                  return (
                    <div key={r} className="flex items-center gap-2">
                      <span className={cn('text-xs w-20 text-right shrink-0 truncate', cfg.color)}>{cfg.label}</span>
                      <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                        <motion.div className={cn('h-full rounded-full', cfg.dot)}
                          initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.5 }} />
                      </div>
                      <span className="text-xs text-white/30 w-6 shrink-0">{count}</span>
                    </div>
                  )
                })}
              </div>
            )}

            {stats?.action_counts && Object.keys(stats.action_counts).length > 0 && (
              <div>
                <p className="text-xs text-white/30 uppercase tracking-wider mb-2">Top hành động</p>
                {Object.entries(stats.action_counts).sort(([, a], [, b]) => b - a).slice(0, 6).map(([type, count]) => (
                  <div key={type} className="flex justify-between items-center gap-2 text-xs py-0.5">
                    <span className={cn('truncate min-w-0', ACTION_COLORS[type] || 'text-white/30')}>{type.replace(/_/g, ' ')}</span>
                    <span className="text-white/30 shrink-0">{count}×</span>
                  </div>
                ))}
              </div>
            )}

            {trail.length > 0 && (
              <div>
                <p className="text-xs text-white/30 uppercase tracking-wider mb-2">20 sự kiện gần nhất</p>
                <div className="space-y-1.5">
                  {trail.map(ev => {
                    const o = OUTCOME_CFG[ev.outcome_rating] || OUTCOME_CFG.pending
                    return (
                      <div key={ev.id} className="flex items-center gap-2 sm:gap-3 md:gap-4 px-3 py-1.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                        <div className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', o.dot)} />
                        <span className={cn('text-xs flex-1 truncate', ACTION_COLORS[ev.action_type] || 'text-white/50')}>
                          {ev.action_emoji} {ev.action_label}
                        </span>
                        <span className="text-xs text-white/20 flex-shrink-0">
                          {new Date(ev.created_at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </motion.div>
    </div>
  )
}

// ─── Event Card ───────────────────────────────────────────────────────────────
function EventCard({ event, isAdmin, onLinkOutcome, onViewActor, showActor }) {
  const [expanded, setExpanded] = useState(false)
  const outcome      = OUTCOME_CFG[event.outcome_rating] || OUTCOME_CFG.pending
  const OutcomeIcon  = outcome.icon
  const actionColor  = ACTION_COLORS[event.action_type] || 'text-gray-400'
  const roleCfg      = ROLE_CFG[event.actor_role] || ROLE_CFG.staff

  const hasDetail    = event.action_detail && Object.keys(event.action_detail).length > 0
  const hasOutcome   = event.outcome_data  && Object.keys(event.outcome_data).length > 0
  const canExpand    = hasDetail || hasOutcome
  const isPending    = event.outcome_rating === 'pending'
  const isBadOverride = event.action_type === 'ai_override' && event.outcome_rating === 'bad'

  return (
    <div className="flex gap-3 group">
      <div className="flex flex-col items-center pt-1 flex-shrink-0">
        <Tooltip text={outcome.label} position="right" maxWidth={100}>
          <div className={cn('w-2.5 h-2.5 rounded-full border-2 flex-shrink-0 transition-all',
            event.outcome_rating === 'good'    ? 'border-emerald-400 bg-emerald-400' :
            event.outcome_rating === 'bad'     ? 'border-red-400 bg-red-400' :
            event.outcome_rating === 'neutral' ? 'border-gray-500 bg-gray-500' :
            'border-gray-700 bg-gray-800'
          )} />
        </Tooltip>
        <div className="w-px flex-1 bg-gray-800/80 mt-1" />
      </div>

      <div className="flex-1 pb-3 min-w-0">
        <div
          className={cn('rounded-xl border bg-white/[0.02] px-3 py-2.5 transition-all',
            isBadOverride ? 'border-red-500/20 bg-red-500/[0.04]' :
            event.outcome_rating === 'good' ? 'border-emerald-500/10' :
            'border-white/[0.06]',
            canExpand && 'cursor-pointer hover:bg-white/[0.04]'
          )}
          onClick={() => canExpand && setExpanded(v => !v)}
        >
          <div className="flex items-center justify-between gap-2 sm:gap-3 md:gap-4 mb-1">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              {showActor && (
                <>
                  <Tooltip text={`Vai trò: ${roleCfg.label}`} position="top" maxWidth={120}>
                    <span className={cn('text-xs px-1.5 py-0.5 rounded-full font-medium flex-shrink-0', roleCfg.bg, roleCfg.color)}>
                      {roleCfg.label}
                    </span>
                  </Tooltip>
                  <Tooltip text={`Xem hồ sơ hoạt động của ${event.actor_name}`} position="top" maxWidth={200}>
                    <button onClick={e => { e.stopPropagation(); onViewActor(event.actor_id, event.actor_name) }}
                      className="text-xs text-white/60 hover:text-white transition-colors truncate max-w-[100px] flex-shrink-0">
                      {event.actor_name}
                    </button>
                  </Tooltip>
                </>
              )}
              <span className={cn('text-xs font-medium truncate min-w-0 flex-1', actionColor)}>
                {event.action_emoji} {event.action_label}
              </span>
              {isBadOverride && (
                <Tooltip text="Override này dẫn đến kết quả xấu — đã ghi vào hồ sơ." position="top" maxWidth={240}>
                  <ShieldAlert size={11} className="text-red-400 flex-shrink-0" />
                </Tooltip>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <Tooltip text={`Kết quả: ${outcome.label}${event.outcome_linked_at ? ' · Đã đối chiếu ' + new Date(event.outcome_linked_at).toLocaleDateString('vi-VN') : ''}`}
                position="left" maxWidth={240}>
                <span className={cn('flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded-full border', outcome.bg, outcome.color)}>
                  <OutcomeIcon size={9} /> {outcome.label}
                </span>
              </Tooltip>
              {isAdmin && isPending && event.episode_id && (
                <Tooltip text="Liên kết kết quả thủ công cho sự kiện này." position="left" maxWidth={220}>
                  <button onClick={e => { e.stopPropagation(); onLinkOutcome(event) }}
                    className="p-1 rounded text-blue-400/50 hover:text-blue-400 hover:bg-blue-500/10 transition-colors">
                    <Link2 size={10} />
                  </button>
                </Tooltip>
              )}
              {canExpand && (
                <span className="text-white/20 group-hover:text-white/40">
                  {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </span>
              )}
            </div>
          </div>

          {event.summary && (
            <p className="text-xs text-white/40 leading-snug mb-1 break-words">{event.summary}</p>
          )}

          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
            <p className="text-xs text-white/20">
              {new Date(event.created_at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
            </p>
            {event.episode_id && (
              <Tooltip text={`Sự kiện liên kết với tập phim #${event.episode_id}`} position="top" maxWidth={200}>
                <span className="text-xs text-white/20 flex items-center gap-0.5">
                  <Hash size={8} /> Tập {event.episode_id}
                </span>
              </Tooltip>
            )}
            {event.universe_id && (
              <Tooltip text={`Thuộc vũ trụ nội dung ID ${event.universe_id}`} position="top" maxWidth={180}>
                <span className="text-xs text-white/20 flex items-center gap-0.5">
                  <Globe2 size={8} /> Universe {event.universe_id}
                </span>
              </Tooltip>
            )}
          </div>
        </div>

        <AnimatePresence>
          {expanded && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="mt-1.5 p-3 rounded-xl bg-gray-900/60 border border-gray-800 space-y-3 text-xs">
                {hasDetail && (
                  <div>
                    <p className="text-xs text-white/20 uppercase tracking-wider mb-1.5">Chi tiết hành động</p>
                    <div className="space-y-0.5">
                      {Object.entries(event.action_detail).map(([k, v]) =>
                        v != null && (
                          <div key={k} className="flex gap-2 sm:gap-3 md:gap-4">
                            <span className="text-white/20 w-28 flex-shrink-0 truncate">{k}:</span>
                            <span className="text-white/50 min-w-0 break-words">{String(v)}</span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}
                {hasOutcome && (
                  <div className="border-t border-white/[0.06] pt-2">
                    <p className="text-xs text-white/20 uppercase tracking-wider mb-1.5">Kết quả đối chiếu</p>
                    <div className="space-y-0.5">
                      {Object.entries(event.outcome_data).map(([k, v]) => (
                        <div key={k} className="flex gap-2 sm:gap-3 md:gap-4">
                          <span className="text-white/20 w-28 flex-shrink-0 truncate">{k}:</span>
                          <span className={cn(outcome.color, 'min-w-0 break-words')}>{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

// ─── Day group header ─────────────────────────────────────────────────────────
function DayHeader({ day, count }) {
  return (
    <div className="flex items-center gap-3 py-2 sticky top-0 z-10 bg-gray-950/90 backdrop-blur-sm">
      <div className="flex items-center gap-1.5 text-xs text-white/30 uppercase tracking-wider">
        <Calendar size={10} />
        <span>{day}</span>
      </div>
      <div className="flex-1 h-px bg-gray-800/60" />
      <span className="text-xs text-white/20">{count} sự kiện</span>
    </div>
  )
}

// ─── My Stats Panel ───────────────────────────────────────────────────────────
function MyStatPanel({ stats }) {
  if (!stats) return (
    <div className="flex justify-center py-8"><Loader2 size={16} className="animate-spin text-white/20" /></div>
  )
  if (!stats.total_actions) return (
    <div className="text-center py-8 text-white/20 text-xs">Chưa có hoạt động trong 30 ngày</div>
  )

  const oc    = stats.outcome_counts || {}
  const total = (oc.good||0)+(oc.neutral||0)+(oc.bad||0)+(oc.pending||0)
  const acc   = stats.accuracy_pct

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <Tooltip text="Tổng số hành động ghi nhận trong 30 ngày." position="bottom" maxWidth={200} className="w-full h-full">
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-center w-full cursor-default h-full">
            <p className="text-xl font-bold text-white">{stats.total_actions}</p>
            <p className="text-xs text-white/30">Hành động</p>
          </div>
        </Tooltip>
        <Tooltip text="Tỷ lệ hành động dẫn đến kết quả tốt (sau đối chiếu kết quả)." position="bottom" maxWidth={240} className="w-full h-full">
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-center w-full cursor-default h-full">
            <p className={cn('text-xl font-bold', acc == null ? 'text-white/20' : acc >= 70 ? 'text-emerald-400' : acc >= 50 ? 'text-amber-400' : 'text-red-400')}>
              {acc != null ? `${acc}%` : '—'}
            </p>
            <p className="text-xs text-white/30">Kết quả tốt</p>
          </div>
        </Tooltip>
      </div>

      {total > 0 && (
        <div className="space-y-1.5">
          {['good', 'neutral', 'bad', 'pending'].map(r => {
            const cfg   = OUTCOME_CFG[r]
            const count = oc[r] || 0
            const pct   = total > 0 ? Math.round(count / total * 100) : 0
            return (
              <div key={r} className="flex items-center gap-2">
                <span className={cn('text-xs w-20 text-right shrink-0 truncate', cfg.color)}>{cfg.label}</span>
                <div className="flex-1 h-1 bg-gray-800 rounded-full overflow-hidden">
                  <motion.div className={cn('h-full rounded-full', cfg.dot)}
                    initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.5 }} />
                </div>
                <span className="text-xs text-white/20 w-5 text-right shrink-0">{count}</span>
              </div>
            )
          })}
        </div>
      )}

      {stats.override?.warning && (
        <div className="flex items-start gap-2 sm:gap-3 md:gap-4 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          <ShieldAlert size={12} className="shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-semibold text-xs">Cảnh báo override của bạn</p>
            <p className="text-red-300/70 text-xs mt-0.5 break-words">{stats.override.warning_message}</p>
          </div>
        </div>
      )}

      {Object.keys(stats.action_counts || {}).length > 0 && (
        <div>
          <p className="text-xs text-white/20 uppercase tracking-wider mb-1.5">Top hành động</p>
          {Object.entries(stats.action_counts).sort(([, a], [, b]) => b - a).slice(0, 5).map(([type, count]) => (
            <div key={type} className="flex justify-between items-center gap-2 py-0.5">
              <span className={cn('text-xs truncate min-w-0', ACTION_COLORS[type] || 'text-white/30')}>
                {type.replace(/_/g, ' ')}
              </span>
              <span className="text-xs text-white/20 shrink-0">{count}×</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Weekly Report Panel ──────────────────────────────────────────────────────
function WeeklyReport({ report, loading, onViewActor }) {
  if (loading) return (
    <div className="flex justify-center py-8"><Loader2 size={18} className="animate-spin text-white/30" /></div>
  )
  if (!report || !report.actors?.length) return (
    <div className="text-center py-8 text-white/20 text-xs">Tuần này chưa có hoạt động</div>
  )

  const breakdown = report.event_breakdown || {}

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-white/30">
        <span>Tuần bắt đầu {new Date(report.week_start).toLocaleDateString('vi-VN')}</span>
        <span>{report.total_events} sự kiện</span>
      </div>

      {Object.keys(breakdown).length > 0 && (
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
          <p className="text-xs text-white/20 uppercase tracking-wider mb-2">Breakdown hành động</p>
          {Object.entries(breakdown).sort(([, a], [, b]) => b - a).slice(0, 6).map(([type, count]) => (
            <div key={type} className="flex items-center gap-2 sm:gap-3 md:gap-4 py-0.5">
              <span className={cn('text-xs flex-1 truncate', ACTION_COLORS[type] || 'text-white/30')}>
                {type.replace(/_/g, ' ')}
              </span>
              <div className="w-16 h-1 bg-gray-800 rounded-full overflow-hidden">
                <div className={cn('h-full rounded-full', (ACTION_COLORS[type] || 'text-gray-600').replace('text-', 'bg-'))}
                  style={{ width: `${Math.round(count / report.total_events * 100)}%` }} />
              </div>
              <span className="text-xs text-white/20 w-4 text-right">{count}</span>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2 sm:space-y-3 md:space-y-4">
        {report.actors.map(actor => {
          const role = ROLE_CFG[actor.role] || ROLE_CFG.staff
          const oc   = actor.outcome_counts || {}
          return (
            <div key={actor.actor_id}
              className={cn('rounded-xl border p-3 transition-all',
                actor.has_warning ? 'border-red-500/30 bg-red-500/[0.05]' : 'border-white/[0.07] bg-white/[0.02]')}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className={cn('text-xs px-1.5 py-0.5 rounded-full flex-shrink-0', role.bg, role.color)}>
                    {role.label}
                  </span>
                  <Tooltip text={`Xem hồ sơ hoạt động của ${actor.full_name}`} position="top" maxWidth={200}>
                    <button onClick={() => onViewActor(actor.actor_id, actor.full_name)}
                      className="text-xs text-white/70 hover:text-white transition-colors truncate max-w-[120px] flex-shrink-0">
                      {actor.full_name}
                    </button>
                  </Tooltip>
                  {actor.has_warning && (
                    <Tooltip text="Tỷ lệ override xấu > 50%. Cần xem xét lại quyết định override của người này." position="top" maxWidth={260}>
                      <ShieldAlert size={10} className="text-red-400 flex-shrink-0" />
                    </Tooltip>
                  )}
                </div>
                <span className="text-xs text-white/30 flex-shrink-0">{actor.total_actions} HĐ</span>
              </div>
              <OutcomeBar good={oc.good||0} neutral={oc.neutral||0} bad={oc.bad||0} pending={oc.pending||0} />
              <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mt-1.5 flex-wrap">
                {actor.accuracy_pct != null && (
                  <span className={cn('text-xs',
                    actor.accuracy_pct >= 70 ? 'text-emerald-400' :
                    actor.accuracy_pct >= 50 ? 'text-amber-400' : 'text-red-400')}>
                    {actor.accuracy_pct}% tốt
                  </span>
                )}
                {Object.entries(actor.action_counts || {}).slice(0, 2).map(([t, n]) => (
                  <span key={t} className={cn('text-xs', ACTION_COLORS[t] || 'text-white/20')}>
                    {n}× {t.replace(/_/g, ' ')}
                  </span>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ActivityTrailPage() {
  const { user } = useAuth()
  const isAdmin  = ['admin', 'superadmin', 'manager'].includes(user?.role)

  // Data
  const [events, setEvents]         = useState([])
  const [myStats, setMyStats]       = useState(null)
  const [trailStats, setTrailStats] = useState(null)
  const [weeklyReport, setWeekly]   = useState(null)
  const [actionMeta, setActionMeta] = useState(ACTION_META_FALLBACK)
  const [users, setUsers]           = useState([])

  // UI
  const [loading, setLoading]         = useState(false)
  const [weekLoading, setWeekLoading] = useState(false)
  const [viewMode, setViewMode]       = useState('mine')
  const [filterType, setFilterType]   = useState('')
  const [filterOutcome, setFilterOut] = useState('')
  const [filterRole, setFilterRole]   = useState('')
  const [filterActor, setFilterActor] = useState('')
  const [limit, setLimit]             = useState(50)
  const [hasMore, setHasMore]         = useState(false)
  const [weeksBack, setWeeksBack]     = useState(0)
  const [linking, setLinking]         = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [rightTab, setRightTab]       = useState('stats')

  // Modals
  const [recordModal, setRecordModal] = useState(false)
  const [linkModal, setLinkModal]     = useState(null)
  const [actorModal, setActorModal]   = useState(null)

  // ── Load events ──────────────────────────────────────────────────────────────
  const loadEvents = useCallback(async (newLimit = limit) => {
    setLoading(true)
    const params = { limit: newLimit }
    if (filterType)    params.action_type = filterType
    if (filterOutcome) params.outcome     = filterOutcome
    if (isAdmin && viewMode === 'system') {
      if (filterRole)  params.actor_role  = filterRole
      if (filterActor) params.actor_id    = Number(filterActor)
    }
    try {
      const r = await (isAdmin && viewMode === 'system'
        ? trailApi.systemTrail(params) : trailApi.myTrail(params))
      const data = Array.isArray(r.data) ? r.data : []
      setEvents(data)
      setHasMore(data.length === newLimit)
    } catch {
      setEvents([])
    } finally { setLoading(false) }
  }, [filterType, filterOutcome, filterRole, filterActor, viewMode, isAdmin, limit])

  // ── Sidebar + meta ────────────────────────────────────────────────────────────
  const loadSidebar = useCallback(() => {
    trailApi.myStats(30).then(r => setMyStats(r.data)).catch(() => {})
    trailApi.stats().then(r => setTrailStats(r.data)).catch(() => {})
    trailApi.actionMeta().then(r => {
      const meta = r.data || []
      if (meta.length > 0) {
        setActionMeta(meta.map(m => ({ value: m.value, label: `${m.emoji || ''} ${m.label}`.trim() })))
      }
    }).catch(() => {})
    if (isAdmin) {
      adminApi.listUsers().then(r => {
        const list = r.data?.users ?? r.data ?? []
        setUsers(Array.isArray(list) ? list : [])
      }).catch(() => {})
    }
  }, [isAdmin])

  // ── Weekly ────────────────────────────────────────────────────────────────────
  const loadWeekly = useCallback(() => {
    setWeekLoading(true)
    trailApi.weekly(weeksBack).then(r => setWeekly(r.data)).catch(() => {}).finally(() => setWeekLoading(false))
  }, [weeksBack])

  useEffect(() => { loadEvents() }, [loadEvents])
  useEffect(() => { loadSidebar() }, [loadSidebar])
  useEffect(() => { loadWeekly()  }, [loadWeekly])

  async function handleAutoLink() {
    setLinking(true)
    try {
      const r = await trailApi.autoLink()
      toast.success(`🔗 Đã đối chiếu kết quả cho ${r.data.linked} sự kiện`)
      loadEvents()
    } catch {
      toast.error('Lỗi khi đối chiếu kết quả')
    } finally { setLinking(false) }
  }

  function loadMore() {
    const nl = limit + 50
    setLimit(nl)
    loadEvents(nl)
  }

  const grouped      = groupByDay(events)
  const weekActors   = weeklyReport?.actors ?? []

  return (
    <div className="flex flex-col md:flex-row h-full overflow-hidden bg-gray-950">
      {/* ══ Left: Timeline ═══════════════════════════════════════════════════ */}
      <div className="flex-1 flex flex-col min-w-0 md:border-r border-gray-800/60">

        {/* Header */}
        <div className="px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-gray-800/60 shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-2 sm:gap-3 md:gap-4 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-blue-500/15 flex items-center justify-center shrink-0">
                <Footprints size={16} className="text-blue-400" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm font-bold text-white truncate">Activity Trail</h1>
                <p className="text-xs text-white/30 truncate">Dấu vết mọi hành động trong hệ thống</p>
              </div>
            </div>

            {/* System stats chips */}
            {trailStats && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <Tooltip text="Tổng sự kiện đã ghi nhận." position="bottom" maxWidth={180}>
                  <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.03] border border-white/[0.06] text-xs text-white/30 cursor-default">
                    <Activity size={9} />{trailStats.total_events?.toLocaleString()}
                  </div>
                </Tooltip>
                <Tooltip text="Sự kiện được ghi hôm nay." position="bottom" maxWidth={180}>
                  <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.03] border border-white/[0.06] text-xs text-white/30 cursor-default">
                    <Clock size={9} />{trailStats.events_today} hôm nay
                  </div>
                </Tooltip>
                {trailStats.pending_outcome > 0 && (
                  <Tooltip text="Sự kiện đang chờ đối chiếu kết quả (có tập phim nhưng chưa có view)." position="bottom" maxWidth={280}>
                    <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-400 cursor-default">
                      <Clock size={9} />{trailStats.pending_outcome} chờ KQ
                    </div>
                  </Tooltip>
                )}
                {trailStats.bad_overrides > 0 && (
                  <Tooltip text="Override AI dẫn đến kết quả xấu — cần chú ý." position="bottom" maxWidth={240}>
                    <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-400 cursor-default">
                      <ShieldAlert size={9} />{trailStats.bad_overrides} override xấu
                    </div>
                  </Tooltip>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5 flex-shrink-0">
              {isAdmin && (
                <Tooltip text="Tự động quét và đối chiếu kết quả tập phim với các sự kiện xác nhận đang chờ. Chạy sau khi có dữ liệu view mới từ TikTok/YouTube." position="bottom" maxWidth={320}>
                  <button onClick={handleAutoLink} disabled={linking} className={`${BTN_GHOST} text-xs py-1.5`}>
                    {linking ? <Loader2 size={11} className="animate-spin" /> : <ArrowRight size={11} />}
                    Đối chiếu KQ
                  </button>
                </Tooltip>
              )}
              {isAdmin && (
                <Tooltip text="Ghi sự kiện thủ công vào trail của một người dùng (dùng khi hành động không được tự động log)." position="bottom" maxWidth={300}>
                  <button onClick={() => setRecordModal(true)} className={`${BTN_GHOST} text-xs py-1.5`}>
                    <Plus size={11} /> Ghi sự kiện
                  </button>
                </Tooltip>
              )}
              <Tooltip text="Hiển thị / ẩn bộ lọc nâng cao." position="bottom" maxWidth={180}>
                <button onClick={() => setShowFilters(v => !v)}
                  className={cn(ICON_BTN, showFilters && 'bg-violet-500/10 text-violet-400 border border-violet-500/20')}>
                  <SlidersHorizontal size={14} />
                </button>
              </Tooltip>
              <Tooltip text="Tải lại danh sách sự kiện." position="bottom" maxWidth={160}>
                <button onClick={() => loadEvents()} className={ICON_BTN}>
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                </button>
              </Tooltip>
            </div>
          </div>

          {/* Filter bar */}
          <AnimatePresence>
            {showFilters && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4 pt-1">
                  {isAdmin && (
                    <div className="flex rounded-xl overflow-hidden border border-gray-700">
                      {[
                        ['mine',   'Của tôi',       'Chỉ xem dấu vết của bạn.'],
                        ['system', 'Toàn hệ thống', 'Xem dấu vết tất cả người dùng (Admin).'],
                      ].map(([v, l, tip]) => (
                        <Tooltip key={v} text={tip} position="bottom" maxWidth={220}>
                          <button onClick={() => { setViewMode(v); setFilterActor(''); setFilterRole('') }}
                            className={cn('px-2.5 py-1.5 text-xs transition-all',
                              viewMode === v ? 'bg-gray-800 text-white' : 'text-gray-500 hover:text-gray-300')}>
                            {l}
                          </button>
                        </Tooltip>
                      ))}
                    </div>
                  )}

                  {isAdmin && viewMode === 'system' && (
                    <Tooltip text="Lọc theo vai trò: Founder, Trainer, Nhân viên, Hệ thống." position="bottom" maxWidth={240}>
                      <select value={filterRole} onChange={e => setFilterRole(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl bg-gray-900 border border-gray-700 text-gray-200 text-xs focus:outline-none focus:border-violet-500/50">
                        <option value="">Tất cả vai trò</option>
                        <option value="founder">Founder</option>
                        <option value="trainer">Trainer</option>
                        <option value="staff">Nhân viên</option>
                        <option value="system">Hệ thống</option>
                      </select>
                    </Tooltip>
                  )}

                  {isAdmin && viewMode === 'system' && weekActors.length > 0 && (
                    <Tooltip text="Lọc sự kiện của một người dùng cụ thể." position="bottom" maxWidth={200}>
                      <select value={filterActor} onChange={e => setFilterActor(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl bg-gray-900 border border-gray-700 text-gray-200 text-xs focus:outline-none focus:border-violet-500/50">
                        <option value="">Tất cả người dùng</option>
                        {weekActors.map(a => <option key={a.actor_id} value={a.actor_id}>{a.full_name}</option>)}
                      </select>
                    </Tooltip>
                  )}

                  <Tooltip text="Lọc theo loại hành động cụ thể." position="bottom" maxWidth={200}>
                    <select value={filterType} onChange={e => setFilterType(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-gray-900 border border-gray-700 text-gray-200 text-xs focus:outline-none focus:border-violet-500/50">
                      <option value="">Tất cả hành động</option>
                      {actionMeta.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                    </select>
                  </Tooltip>

                  <div className="flex rounded-xl overflow-hidden border border-gray-700">
                    {[['', 'Tất cả'], ['good', '✅ Tốt'], ['bad', '❌ Xấu'], ['pending', '⏳ Chờ']].map(([v, l]) => (
                      <Tooltip key={v} text={`Chỉ hiện sự kiện kết quả ${l.replace(/[✅❌⏳]/g, '').trim() || 'bất kỳ'}.`} position="bottom" maxWidth={180}>
                        <button onClick={() => setFilterOut(v)}
                          className={cn('px-2.5 py-1.5 text-xs transition-all',
                            filterOutcome === v ? 'bg-gray-800 text-white' : 'text-gray-500 hover:text-gray-300')}>
                          {l}
                        </button>
                      </Tooltip>
                    ))}
                  </div>

                  <Tooltip text="Số sự kiện tải mỗi lần." position="bottom" maxWidth={180}>
                    <select value={limit} onChange={e => setLimit(Number(e.target.value))}
                      className="px-2.5 py-1.5 rounded-xl bg-gray-900 border border-gray-700 text-gray-200 text-xs focus:outline-none focus:border-violet-500/50">
                      {[25, 50, 100, 200].map(n => <option key={n} value={n}>{n} sự kiện</option>)}
                    </select>
                  </Tooltip>

                  {(filterType || filterOutcome || filterRole || filterActor) && (
                    <Tooltip text="Xoá tất cả bộ lọc đang áp dụng." position="bottom" maxWidth={200}>
                      <button onClick={() => { setFilterType(''); setFilterOut(''); setFilterRole(''); setFilterActor('') }}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs text-red-400/60 hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition-all">
                        <X size={10} /> Xoá lọc
                      </button>
                    </Tooltip>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Timeline */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 pt-2 pb-6">
          {loading && events.length === 0 && (
            <div className="flex justify-center py-16"><Loader2 size={20} className="animate-spin text-white/20" /></div>
          )}
          {!loading && events.length === 0 && (
            <div className="text-center py-20 text-white/20">
              <Footprints size={32} className="mx-auto mb-3 opacity-20" />
              <p className="text-sm">Chưa có dấu vết nào</p>
              <p className="text-xs mt-1">Mọi hành động trong hệ thống sẽ xuất hiện ở đây</p>
            </div>
          )}

          {grouped.map(group => (
            <div key={group.day}>
              <DayHeader day={group.day} count={group.events.length} />
              {group.events.map(ev => (
                <EventCard
                  key={ev.id}
                  event={ev}
                  isAdmin={isAdmin}
                  showActor={isAdmin && viewMode === 'system'}
                  onLinkOutcome={setLinkModal}
                  onViewActor={(id, name) => setActorModal({ id, name })}
                />
              ))}
            </div>
          ))}

          {events.length > 0 && (
            <div className="text-center py-4">
              {hasMore ? (
                <Tooltip text={`Tải thêm ${limit} sự kiện tiếp theo.`} position="top" maxWidth={200}>
                  <button onClick={loadMore} disabled={loading} className={`${BTN_GHOST} text-xs`}>
                    {loading ? <Loader2 size={12} className="animate-spin" /> : <ChevronDown size={12} />}
                    Tải thêm
                  </button>
                </Tooltip>
              ) : (
                <p className="text-xs text-white/10">— Đã hiển thị tất cả {events.length} sự kiện —</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ══ Right: Sidebar ════════════════════════════════════════════════════ */}
      <div className="w-full md:w-72 flex-shrink-0 flex flex-col overflow-hidden border-t md:border-t-0 border-gray-800/60">
        {/* Tab switcher */}
        <div className="flex border-b border-gray-800/60">
          {[
            ['stats',  'Hồ sơ', 'Thống kê cá nhân 30 ngày của bạn.'],
            ['weekly', 'Tuần',  'Báo cáo hoạt động theo tuần.'],
          ].map(([tab, label, tip]) => (
            <Tooltip key={tab} text={tip} position="bottom" maxWidth={200}>
              <button onClick={() => setRightTab(tab)}
                className={cn('flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-medium transition-all border-b-2',
                  rightTab === tab
                    ? 'border-violet-500 text-violet-400'
                    : 'border-transparent text-white/30 hover:text-white/60')}>
                {tab === 'stats' ? <User2 size={11} /> : <Calendar size={11} />}
                {label}
              </button>
            </Tooltip>
          ))}
        </div>

        {rightTab === 'stats' && (
          <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-5">
            <p className="text-xs text-white/20 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <User2 size={10} /> Hoạt động 30 ngày của tôi
            </p>
            <MyStatPanel stats={myStats} />
          </div>
        )}

        {rightTab === 'weekly' && (
          <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs text-white/20 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar size={10} /> Báo cáo tuần
              </p>
              <div className="flex items-center gap-0.5">
                <Tooltip text="Xem tuần trước." position="left" maxWidth={120}>
                  <button onClick={() => setWeeksBack(w => w + 1)}
                    className="w-6 h-6 flex items-center justify-center text-white/30 hover:text-white hover:bg-gray-800 rounded transition-all text-xs">←</button>
                </Tooltip>
                <span className="text-xs text-white/20 w-16 text-center">
                  {weeksBack === 0 ? 'Tuần này' : `${weeksBack} tuần trước`}
                </span>
                <Tooltip text="Xem tuần sau." position="right" maxWidth={120}>
                  <button onClick={() => setWeeksBack(w => Math.max(0, w - 1))} disabled={weeksBack === 0}
                    className="w-6 h-6 flex items-center justify-center text-white/30 hover:text-white hover:bg-gray-800 rounded transition-all text-xs disabled:opacity-30">→</button>
                </Tooltip>
              </div>
            </div>
            <WeeklyReport report={weeklyReport} loading={weekLoading}
              onViewActor={(id, name) => setActorModal({ id, name })} />
          </div>
        )}
      </div>

      {/* ══ Modals ════════════════════════════════════════════════════════════ */}
      <AnimatePresence>
        {recordModal && (
          <RecordModal key="record" users={users} actionMeta={actionMeta}
            onClose={() => setRecordModal(false)}
            onSaved={() => { setRecordModal(false); loadEvents() }} />
        )}
        {linkModal && (
          <LinkOutcomeModal key="link" event={linkModal}
            onClose={() => setLinkModal(null)}
            onSaved={() => { setLinkModal(null); loadEvents() }} />
        )}
        {actorModal && (
          <ActorProfileModal key={actorModal.id} actorId={actorModal.id} actorName={actorModal.name}
            onClose={() => setActorModal(null)} />
        )}
      </AnimatePresence>
    </div>
  )
}





