/**
 * Analytics & Self-Correction — Vòng Lặp Tiến Hóa (Tầng 4)
 *
 * Rewrite:
 *  - All legacy CSS → Tailwind tokens
 *  - Tooltip on every button + label
 *  - ConfirmModal for manual self-correction (modifies DB)
 */

import { useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  BarChart2, TrendingUp, AlertTriangle, Bot, RefreshCw,
  Send, Eye, Zap, Trophy, AlertOctagon,
  Database, Search, RotateCcw, ChevronDown, ChevronRight, CheckCircle,
  Clock, Cpu, Loader2, Link2, Youtube, Trash2, Pause, Play, FileText,
} from 'lucide-react'
import { universeApi, orchestratorApi, analyticsApi, linkTrackerApi } from '@/lib/api'
import { asArray, unwrapList } from '@/lib/normalize'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, INPUT_LG, TEXTAREA, SELECT, BTN_PRIMARY, BTN_GHOST, LABEL, CARD } from '@/lib/uiTokens'

// ─── Style tokens — import từ @/lib/uiTokens ───

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[85vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-2 sm:mb-4 md:mb-5">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed break-words">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmt = n => (n == null ? '—' : Number(n).toLocaleString('vi-VN'))
const pct = n => (n == null ? '—' : `${n}%`)
const kpiColor = (val, good, bad) => {
  if (val == null) return 'text-gray-400'
  if (val >= good) return 'text-emerald-400'
  if (val < bad)  return 'text-red-400'
  return 'text-yellow-400'
}

// ─── StatCard ─────────────────────────────────────────────────────────────────
function StatCard({ label, value, icon: Icon, color = 'text-violet-400' }) {
  return (
    <div className={`${CARD} text-center`}>
      {Icon && <Icon size={18} className={`mx-auto mb-2 ${color}`} />}
      <p className={`text-xl sm:text-2xl font-bold break-words ${color}`}>{value ?? '—'}</p>
      <p className="text-xs text-gray-500 mt-1">{label}</p>
    </div>
  )
}

// ─── RetentionBar ─────────────────────────────────────────────────────────────
function RetentionBar({ label, value, good, warn }) {
  const pctVal  = Math.min(100, Math.max(0, value ?? 0))
  const barColor  = value == null ? 'bg-gray-800' : value >= good ? 'bg-emerald-500' : value >= warn ? 'bg-yellow-500' : 'bg-red-500'
  const textColor = value == null ? 'text-gray-400' : value >= good ? 'text-emerald-400' : value >= warn ? 'text-yellow-400' : 'text-red-400'
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-gray-400">{label}</span>
        <span className={textColor}>{pct(value)}</span>
      </div>
      <div className="h-2 rounded-full bg-gray-800 overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-700 ${barColor}`} style={{ width: `${pctVal}%` }} />
      </div>
    </div>
  )
}

// ─── CorrectionLog ────────────────────────────────────────────────────────────
function CorrectionLog({ log }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={`${CARD} border-l-2 ${log.applied ? 'border-l-emerald-400' : 'border-l-yellow-400'}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-1">
            {log.applied
              ? <CheckCircle size={12} className="text-emerald-400 shrink-0" />
              : <Clock size={12} className="text-yellow-400 shrink-0" />}
            <span className="text-xs font-semibold text-gray-200 truncate min-w-0">{log.rule_changed || 'Thay đổi quy tắc'}</span>
          </div>
          <p className="text-xs text-gray-400 leading-relaxed break-words">{log.analysis}</p>
          {(log.old_value !== undefined && log.new_value !== undefined) && (
            <p className="text-xs mt-1">
              <span className="text-red-400 break-all">{log.old_value != null ? (typeof log.old_value === 'object' ? JSON.stringify(log.old_value) : String(log.old_value)) : '—'}</span>
              {' → '}
              <span className="text-emerald-400 break-all">{log.new_value != null ? (typeof log.new_value === 'object' ? JSON.stringify(log.new_value) : String(log.new_value)) : '—'}</span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 ml-3 shrink-0">
          <span className="text-xs text-gray-500">{new Date(log.created_at).toLocaleDateString('vi-VN')}</span>
          <button onClick={() => setOpen(v => !v)} className="p-1.5 rounded-lg text-gray-500 hover:text-gray-200 hover:bg-gray-800 transition-all">
            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-2 text-xs text-gray-400 border-t border-gray-800 pt-2 space-y-1">
          <p><span className="text-gray-500">Episode ID:</span> {log.episode_id ?? '—'}</p>
          <p><span className="text-gray-500">Universe ID:</span> {log.universe_id ?? '—'}</p>
          <span className={`inline-block px-1.5 py-0.5 rounded text-xs ${log.applied ? 'bg-emerald-500/10 text-emerald-400' : 'bg-yellow-500/10 text-yellow-400'}`}>
            {log.applied ? 'Đã áp dụng' : 'Chưa áp dụng'}
          </span>
        </div>
      )}
    </div>
  )
}

// ─── EpisodeMetricsHistory ────────────────────────────────────────────────────
function EpisodeMetricsHistory({ episode, onClose }) {
  const [metrics, setMetrics] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    analyticsApi.getMetrics(episode.id)
      .then(r => setMetrics(Array.isArray(r.data) ? r.data : []))
      .catch(() => setMetrics([]))
      .finally(() => setLoading(false))
  }, [episode.id])

  return (
    <div className={CARD}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="font-bold text-sm text-white min-w-0 truncate">
          Lịch Sử Metrics — Tập {episode.episode_number}: {episode.title || '(chưa tên)'}
        </h3>
        <button onClick={onClose} className="px-2 py-1.5 rounded-lg text-gray-500 hover:text-gray-200 hover:bg-gray-800 text-xs shrink-0 transition-all">✕ Đóng</button>
      </div>
      {loading ? (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">{[1,2].map(i => <div key={i} className="h-10 animate-pulse bg-gray-800 rounded-xl" />)}</div>
      ) : metrics.length === 0 ? (
        <p className="text-xs text-gray-500 text-center py-6">Chưa có dữ liệu metrics cho tập này.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm md:text-base">
            <thead>
              <tr className="border-b border-gray-800 text-gray-500">
                <th className="text-left p-2">Nền tảng</th>
                <th className="text-right p-2">Views</th>
                <th className="text-right p-2">Likes</th>
                <th className="text-right p-2">3s%</th>
                <th className="text-right p-2">30s%</th>
                <th className="text-right p-2">Ngày</th>
              </tr>
            </thead>
            <tbody>
              {metrics.map(m => (
                <tr key={m.id} className="border-b border-gray-800 last:border-0 hover:bg-gray-800/30">
                  <td className="p-2 text-gray-400">{m.platform}</td>
                  <td className="p-2 text-right text-gray-200">{fmt(m.views)}</td>
                  <td className="p-2 text-right text-pink-400">{fmt(m.likes)}</td>
                  <td className={`p-2 text-right ${kpiColor(m.retention_3s, 70, 50)}`}>{pct(m.retention_3s)}</td>
                  <td className={`p-2 text-right ${kpiColor(m.retention_30s, 40, 25)}`}>{pct(m.retention_30s)}</td>
                  <td className="p-2 text-right text-gray-500">
                    {m.scraped_at ? new Date(m.scraped_at).toLocaleDateString('vi-VN') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ─── MemoryPanel ──────────────────────────────────────────────────────────────
function MemoryPanel({ isAdmin, selectedUniverse }) {
  const [stats, setStats]           = useState(null)
  const [loading, setLoading]       = useState(false)
  const [reindexing, setReindexing] = useState(false)
  const [query, setQuery]           = useState('')
  const [queryResults, setQR]       = useState(null)
  const [querying, setQuerying]     = useState(false)

  const loadStats = useCallback(() => {
    setLoading(true)
    analyticsApi.memoryStats()
      .then(r => { if (r.data) setStats(r.data) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { if (isAdmin) loadStats() }, [isAdmin, loadStats])

  const handleReindex = async (universeId) => {
    setReindexing(true)
    try {
      if (universeId) {
        await analyticsApi.memoryReindex(universeId)
        toast.success('Đã reindex vũ trụ này!')
      } else {
        await analyticsApi.memoryReindexAll()
        toast.success('Đã reindex toàn bộ bộ nhớ!')
      }
      loadStats()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi reindex')
    } finally { setReindexing(false) }
  }

  const handleQuery = async () => {
    if (!query.trim()) return
    setQuerying(true)
    try {
      const r = await analyticsApi.memoryQuery(query, selectedUniverse || undefined)
      setQR(r.data)
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi query bộ nhớ')
    } finally { setQuerying(false) }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 lg:gap-5">
        {/* Stats */}
        <div className={CARD}>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-sm text-white flex items-center gap-2 sm:gap-3 md:gap-4">
              <Database size={14} className="text-purple-400" /> Thống Kê Bộ Nhớ RAG
            </h3>
            <Tooltip text="Tải lại thống kê bộ nhớ RAG." position="bottom">
              <button onClick={loadStats} disabled={loading}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all disabled:opacity-40">
                <RotateCcw size={13} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
          </div>
          {loading ? (
            <div className="space-y-2 sm:space-y-3 md:space-y-4">{[1,2,3].map(i => <div key={i} className="h-7 animate-pulse bg-gray-800 rounded-lg" />)}</div>
          ) : stats ? (
            <div className="space-y-1 text-xs">
              {Object.entries(stats).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2 py-1.5 border-b border-gray-800 last:border-0">
                  <span className="text-gray-400 shrink-0">{k}</span>
                  <span className="text-gray-200 font-mono text-right break-all min-w-0">{typeof v === 'object' ? (Array.isArray(v) ? `[${v.length} items]` : JSON.stringify(v)) : String(v)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-500 text-center py-4">Chưa tải được thống kê.</p>
          )}
        </div>
        {/* Reindex */}
        <div className={CARD}>
          <h3 className="font-bold text-sm mb-3 text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Cpu size={14} className="text-blue-400" /> Reindex Bộ Nhớ
          </h3>
          <div className="flex flex-col gap-2 sm:gap-3 md:gap-4">
            {selectedUniverse && (
              <Tooltip text="Reindex bộ nhớ của vũ trụ đang chọn — cập nhật ChromaDB để AI tìm kiếm chính xác hơn." position="right" maxWidth={260}>
                <button onClick={() => handleReindex(selectedUniverse)} disabled={reindexing}
                  className={`w-full ${BTN_GHOST} text-xs justify-center`}>
                  <RotateCcw size={12} className={reindexing ? 'animate-spin' : ''} />
                  Reindex vũ trụ đang chọn
                </button>
              </Tooltip>
            )}
            <Tooltip text="Reindex toàn bộ bộ nhớ AI — có thể mất vài phút." position="right" maxWidth={240}>
              <button onClick={() => handleReindex(null)} disabled={reindexing}
                className={`w-full ${BTN_GHOST} text-xs justify-center`}>
                <RotateCcw size={12} className={reindexing ? 'animate-spin' : ''} />
                Reindex toàn bộ
              </button>
            </Tooltip>
          </div>
        </div>
      </div>
      {/* Semantic query */}
      <div className={`lg:col-span-2 ${CARD}`}>
        <h3 className="font-bold text-sm mb-3 text-white flex items-center gap-2 sm:gap-3 md:gap-4">
          <Search size={14} className="text-yellow-400" /> Truy Vấn Ngữ Nghĩa (Debug)
        </h3>
        <div className="flex gap-2 sm:gap-3 md:gap-4 mb-2 sm:mb-4 md:mb-5">
          <input
            className={`${INPUT_LG} flex-1 min-w-0`}
            placeholder="Nhập câu hỏi về bộ nhớ vũ trụ…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleQuery()}
          />
          <Tooltip text="Tìm kiếm ngữ nghĩa trong ChromaDB — kết quả là các đoạn memory gần nhất." position="left" maxWidth={240}>
            <button onClick={handleQuery} disabled={querying || !query.trim()} className={BTN_PRIMARY}>
              <Search size={13} /> {querying ? '…' : 'Tìm'}
            </button>
          </Tooltip>
        </div>
        {queryResults ? (
          (queryResults.results ?? []).length === 0 ? (
            <p className="text-xs text-gray-500 text-center py-8">Không tìm thấy kết quả.</p>
          ) : (
            <div className="space-y-3">
              {(queryResults.results ?? []).map((r, i) => (
                <div key={i} className="p-3 bg-gray-900/60 rounded-xl text-xs border border-gray-800">
                  <div className="flex justify-between mb-1">
                    <span className="text-purple-400 font-semibold">{r.doc_type || 'doc'}</span>
                    {r.distance != null && <span className="text-gray-500 font-mono">d={r.distance.toFixed(3)}</span>}
                  </div>
                  <p className="text-gray-400 leading-relaxed line-clamp-4 break-words">{r.content ?? r.text ?? r.title ?? r.description ?? r.doc_type ?? '[Không có nội dung]'}</p>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="text-center py-12 text-gray-600">
            <Search size={40} className="mx-auto mb-3 opacity-20" />
            <p className="text-sm">Nhập câu hỏi để tìm kiếm trong bộ nhớ ngữ nghĩa</p>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── MetricIngestForm ─────────────────────────────────────────────────────────
function MetricIngestForm({ episodes, onIngested }) {
  const [form, setForm] = useState({
    episode_id: '', platform: 'youtube_shorts', views: '', likes: '',
    dislikes: '', comments: '', negative_comment_count: '', shares: '',
    retention_3s: '70', retention_30s: '40',
    avg_watch_seconds: '15', drop_second: '10',
    video_url: '', trigger_correction: true,
  })
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!form.episode_id) { toast.error('Chọn tập phim trước'); return }
    setSaving(true)
    const payload = {
      platform:               form.platform,
      video_url:              form.video_url || undefined,
      views:                  Number(form.views) || 0,
      likes:                  Number(form.likes) || 0,
      dislikes:               form.dislikes !== '' ? Number(form.dislikes) : undefined,
      comments:               Number(form.comments) || 0,
      negative_comment_count: form.negative_comment_count !== '' ? Number(form.negative_comment_count) : undefined,
      shares:                 Number(form.shares) || 0,
      retention_3s:           form.retention_3s !== '' ? Number(form.retention_3s) : undefined,
      retention_30s:          form.retention_30s !== '' ? Number(form.retention_30s) : undefined,
      avg_watch_seconds:      form.avg_watch_seconds !== '' ? Number(form.avg_watch_seconds) : undefined,
      drop_second:            form.drop_second !== '' ? Number(form.drop_second) : undefined,
      trigger_correction:     form.trigger_correction,
    }
    try {
      await analyticsApi.ingestMetric(form.episode_id, payload)
      toast.success('Đã nạp dữ liệu! Hệ thống sẽ kiểm tra KPI và tự động flag nếu có vấn đề.')
      onIngested()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi nạp dữ liệu') }
    finally { setSaving(false) }
  }

  const F = ({ label, field, type = 'number', suffix, hint }) => (
    <div>
      <label className={LABEL}>{label}</label>
      <input type={type} className={INPUT} value={form[field]}
        onChange={e => setForm(p => ({ ...p, [field]: e.target.value }))}
        placeholder={suffix || '0'} />
          {hint && <p className="text-xs text-gray-600 mt-0.5">{hint}</p>}
    </div>
  )

  return (
    <div className={CARD}>
      <h3 className="font-bold mb-3 flex items-center gap-2 sm:gap-3 md:gap-4 text-sm text-white">
        <TrendingUp size={14} className="text-green-400" /> Nạp Dữ Liệu Hiệu Suất
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
        <div className="col-span-2">
          <label className={LABEL}>Chọn tập phim</label>
          <Tooltip text="Chọn tập phim để nạp số liệu." position="right" maxWidth={200} className="w-full">
            <select className={SELECT} value={form.episode_id} onChange={e => setForm(p => ({ ...p, episode_id: e.target.value }))}>
              <option value="" style={{ background: '#030712' }}>-- Chọn tập --</option>
              {episodes.map(ep => <option key={ep.id} value={ep.id} style={{ background: '#030712' }}>Tập {ep.episode_number}: {ep.title || '(chưa đặt tên)'}</option>)}
            </select>
          </Tooltip>
        </div>
        <div>
          <label className={LABEL}>Nền tảng</label>
          <select className={SELECT} value={form.platform} onChange={e => setForm(p => ({ ...p, platform: e.target.value }))}>
            <option value="youtube_shorts" style={{ background: '#030712' }}>YouTube Shorts</option>
            <option value="facebook_reels" style={{ background: '#030712' }}>Facebook Reels</option>
            <option value="tiktok" style={{ background: '#030712' }}>TikTok</option>
          </select>
        </div>
        <F label="URL video (tùy chọn)" field="video_url" type="text" suffix="https://..." />
        <F label="Lượt xem" field="views" />
        <F label="Likes" field="likes" />
        <F label="Dislikes" field="dislikes" hint="→ Auto-flag nếu > 5% views" />
        <F label="Comments (tổng)" field="comments" />
        <F label="Comment tiêu cực" field="negative_comment_count" hint="→ Auto-flag nếu > 20% tổng hoặc > 10" />
        <F label="Shares" field="shares" />
        <F label="Giữ chân 3 giây (%)" field="retention_3s" suffix="70" hint="→ Auto-flag nếu < 70%" />
        <F label="Giữ chân 30 giây (%)" field="retention_30s" suffix="40" hint="→ Auto-flag nếu < 40%" />
        <F label="Thời gian xem TB (giây)" field="avg_watch_seconds" suffix="15" />
        <F label="Giây có drop cao nhất" field="drop_second" suffix="10" />
      </div>
      <label className="flex items-center gap-2 sm:gap-3 md:gap-4 text-xs text-gray-400 mb-3 cursor-pointer">
        <input type="checkbox" checked={form.trigger_correction}
          onChange={e => setForm(p => ({ ...p, trigger_correction: e.target.checked }))} />
        Tự động chạy Self-Correction + Failure Flag nếu KPI thấp
      </label>
      <Tooltip text="Nạp số liệu vào hệ thống — AI sẽ tự phân tích và flag các tập có KPI thấp." position="top" maxWidth={300} className="w-full">
        <button onClick={submit} disabled={saving} className={`w-full ${BTN_PRIMARY}`}>
          {saving ? <><Loader2 size={14} className="animate-spin" /> Đang nạp…</> : <><Send size={14} /> Nạp dữ liệu</>}
        </button>
      </Tooltip>
    </div>
  )
}

// ─── LinkTrackerPanel ─────────────────────────────────────────────────────────
const PLATFORM_META = {
  youtube:   { icon: Youtube,   label: 'YouTube',   color: 'text-red-400' },
  tiktok:    { icon: Link2,     label: 'TikTok',    color: 'text-pink-400' },
  facebook:  { icon: Link2,     label: 'Facebook',  color: 'text-blue-400' },
  instagram: { icon: Link2,     label: 'Instagram', color: 'text-purple-400' },
  article:   { icon: FileText,  label: 'Bài viết',  color: 'text-gray-400' },
  unknown:   { icon: Link2,     label: 'Link',      color: 'text-gray-400' },
}
const KIND_LABEL = { own: 'Video của mình', competitor: 'Đối thủ / Viral', script: 'Kịch bản / Text' }

function LinkCard({ link, universes, onChanged }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const meta = PLATFORM_META[link.platform] || PLATFORM_META.unknown
  const Icon = meta.icon
  const latest = link.latest_lesson

  const handleReanalyze = async () => {
    setBusy(true)
    try {
      await linkTrackerApi.reanalyze(link.id)
      toast.success('Đã phân tích lại!')
      onChanged()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi phân tích lại') }
    finally { setBusy(false) }
  }
  const handleToggleStatus = async () => {
    const next = link.status === 'active' ? 'paused' : 'active'
    try {
      await linkTrackerApi.update(link.id, { status: next })
      toast.success(next === 'active' ? 'Đã tiếp tục theo dõi' : 'Đã tạm dừng')
      onChanged()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi') }
  }
  const handleDelete = async () => {
    setConfirmDelete(false)
    try {
      await linkTrackerApi.remove(link.id)
      toast.success('Đã xóa')
      onChanged()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi') }
  }

  const scoreColor = latest?.score == null ? 'text-gray-500' : latest.score >= 7 ? 'text-emerald-400' : latest.score >= 5 ? 'text-yellow-400' : 'text-red-400'

  return (
    <div className={`${CARD} ${link.status !== 'active' ? 'opacity-60' : ''}`}>
      <div className="flex items-start gap-2 sm:gap-3">
        <div className="mt-0.5 shrink-0"><Icon size={16} className={meta.color} /></div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <span className="text-xs sm:text-sm font-semibold text-gray-100 truncate min-w-0">{link.title || '(chưa có tiêu đề)'}</span>
            {latest?.score != null && (
              <span className={`text-xs font-bold ${scoreColor}`}>{latest.score}/10</span>
            )}
          </div>
          <a href={link.url} target="_blank" rel="noreferrer"
             className="text-xs text-gray-500 hover:text-violet-400 truncate block max-w-full">{link.url}</a>
          <div className="flex items-center gap-2 sm:gap-3 mt-1 flex-wrap text-xs text-gray-600">
            <span className={`px-1.5 py-0.5 rounded ${link.status === 'active' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-gray-500/10 text-gray-400'}`}>
              {link.status === 'active' ? 'Đang theo dõi' : 'Đã tạm dừng'}
            </span>
            <span>{KIND_LABEL[link.kind] || link.kind}</span>
            {link.last_analyzed_at && <span>• AI xem: {new Date(link.last_analyzed_at).toLocaleDateString('vi-VN')}</span>}
            {link.last_error && <span className="text-red-500">• {link.last_error.slice(0, 40)}</span>}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Tooltip text="AI xem lại transcript & rút bài học mới" position="bottom" maxWidth={200}>
            <button onClick={handleReanalyze} disabled={busy}
              className="p-1.5 rounded-lg text-gray-400 hover:text-violet-400 hover:bg-gray-800 transition-all disabled:opacity-40">
              {busy ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            </button>
          </Tooltip>
          <Tooltip text={link.status === 'active' ? 'Tạm dừng theo dõi' : 'Tiếp tục theo dõi'} position="bottom">
            <button onClick={handleToggleStatus} className="p-1.5 rounded-lg text-gray-400 hover:text-yellow-400 hover:bg-gray-800 transition-all">
              {link.status === 'active' ? <Pause size={13} /> : <Play size={13} />}
            </button>
          </Tooltip>
          <Tooltip text="Xóa" position="bottom">
            <button onClick={() => setConfirmDelete(true)} className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-gray-800 transition-all">
              <Trash2 size={13} />
            </button>
          </Tooltip>
          {latest?.analysis && (
            <button onClick={() => setOpen(v => !v)} className="p-1.5 rounded-lg text-gray-500 hover:text-gray-200">
              {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          )}
        </div>
      </div>
      {open && latest && (
        <div className="mt-3 border-t border-gray-800 pt-3 space-y-2">
          <p className="text-xs text-gray-300 leading-relaxed break-words">{latest.analysis}</p>
          {Array.isArray(latest.lessons) && latest.lessons.length > 0 && (
            <ul className="space-y-1">
              {latest.lessons.map((l, i) => (
                <li key={i} className="text-xs text-violet-300 flex items-start gap-2">
                  <Zap size={11} className="mt-0.5 shrink-0 text-yellow-400" /> <span className="break-words min-w-0">{l}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-gray-600 pt-1">{link.lessons?.length || 0} lần phân tích</p>
        </div>
      )}
      <AnimatePresence>
        {confirmDelete && (
          <ConfirmModal
            title="Xóa link theo dõi?"
            message="Link này sẽ bị xóa khỏi danh sách theo dõi và không còn được AI tự động phân tích lại."
            onConfirm={handleDelete}
            onCancel={() => setConfirmDelete(false)}
            confirmLabel="Xóa"
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function LinkTrackerPanel({ universes }) {
  const [links, setLinks]                 = useState([])
  const [loading, setLoading]             = useState(true)
  const [url, setUrl]                     = useState('')
  const [kind, setKind]                   = useState('competitor')
  const [universeId, setUniverseId]       = useState('')
  const [creating, setCreating]           = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    linkTrackerApi.list()
      .then(r => setLinks(Array.isArray(r.data) ? r.data : []))
      .catch(() => setLinks([]))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  const handleCreate = async () => {
    if (!url.trim()) { toast.error('Nhập link video hoặc bài viết'); return }
    if (!/^https?:\/\//.test(url.trim())) { toast.error('Link phải bắt đầu bằng http:// hoặc https://'); return }
    setCreating(true)
    try {
      await linkTrackerApi.create({
        url: url.trim(),
        kind,
        universe_id: universeId || undefined,
      })
      toast.success('Đã thêm! AI đang xem transcript & rút bài học…')
      setUrl('')
      load()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi khi thêm link')
    } finally { setCreating(false) }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="flex flex-col gap-5">
        <div className={CARD}>
          <h3 className="font-bold text-sm mb-3 text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Link2 size={14} className="text-violet-400" /> Dán Link Để AI Tự Xem
          </h3>
          <p className="text-xs text-gray-500 mb-3 leading-relaxed">
            Hệ thống sẽ tự lấy transcript/subtitle, AI phân tích rút bài học. Tự theo dõi lại mỗi ngày để cập nhật.
            Hỗ trợ YouTube, TikTok, Facebook Reels, hoặc link bài viết/kịch bản.
          </p>
          <label className={LABEL}>Link video / bài viết</label>
          <input className={INPUT_LG} value={url}
            onChange={e => setUrl(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !creating && handleCreate()}
            placeholder="https://youtube.com/shorts/…" />
          <label className={`${LABEL} mt-3`}>Loại nội dung</label>
          <select className={SELECT} value={kind} onChange={e => setKind(e.target.value)}>
            <option value="competitor" style={{ background: '#030712' }}>Đối thủ / Viral (rút công thức)</option>
            <option value="own" style={{ background: '#030712' }}>Video của mình (chấm theo luật viral)</option>
            <option value="script" style={{ background: '#030712' }}>Kịch bản / Bài viết</option>
          </select>
          <label className={`${LABEL} mt-3`}>Vũ trụ (tùy chọn)</label>
          <select className={SELECT} value={universeId} onChange={e => setUniverseId(e.target.value)}>
            <option value="" style={{ background: '#030712' }}>-- Học chung (không gắn vũ trụ) --</option>
            {asArray(universes).map(u => <option key={u.id} value={u.id} style={{ background: '#030712' }}>{u.name}</option>)}
          </select>
          <Tooltip text="AI sẽ lấy transcript và phân tích ngay — có thể mất 10-30 giây." position="top" maxWidth={280} className="w-full">
            <button onClick={handleCreate} disabled={creating || !url.trim()}
              className={`w-full ${BTN_PRIMARY} mt-3`}>
              {creating ? <><Loader2 size={14} className="animate-spin" /> AI đang xem…</> : <><Zap size={14} /> Thêm & Phân tích</>}
            </button>
          </Tooltip>
        </div>
      </div>

      <div className="lg:col-span-2">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-sm text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Eye size={14} className="text-blue-400" /> Link Đang Theo Dõi
          </h3>
          <span className="text-xs text-gray-500">{links.length} link</span>
        </div>
        {loading ? (
          <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-20 animate-pulse bg-gray-800 rounded-xl" />)}</div>
        ) : links.length === 0 ? (
          <div className="text-center py-16 text-gray-600">
            <Link2 size={48} className="mx-auto mb-3 sm:mb-4 md:mb-5 opacity-20" />
            <p>Chưa có link nào.</p>
            <p className="text-xs mt-2">Dán link bên trái để AI tự xem và rút bài học.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {links.map(link => <LinkCard key={link.id} link={link} universes={universes} onChanged={load} />)}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── MAIN PAGE ──────────────────────────────────────────────────────────────────
const TABS = [
  { id: 'perf',    label: '📊 Hiệu Suất',     tooltip: 'Xem số liệu views, retention, tập tốt/xấu nhất' },
  { id: 'links',   label: '🔗 Link Tracker',   tooltip: 'Dán link video/article → AI tự xem transcript và rút bài học. Tự theo dõi hằng ngày.' },
  { id: 'correct', label: '🤖 Tự Kiểm Điểm',  tooltip: 'Lịch sử AI tự kiểm điểm và đề xuất thay đổi quy tắc' },
  { id: 'memory',  label: '🧠 Bộ Nhớ AI',      tooltip: 'Thống kê ChromaDB và truy vấn ngữ nghĩa (admin only)', adminOnly: true },
]

export default function AnalyticsPage() {
  const { user }                               = useAuth()
  const isAdmin                                = user?.role === 'admin' || user?.role === 'superadmin' || user?.role === 'manager'
  const [tab, setTab]                          = useState('perf')
  const [universes, setUniverses]              = useState([])
  const [selectedUniverse, setSelectedUniverse] = useState('')
  const [globalStats, setGlobalStats]          = useState(null)
  const [universeStats, setUniverseStats]      = useState(null)
  const [corrections, setCorrections]          = useState([])
  const [episodes, setEpisodes]                = useState([])
  const [loadingUni, setLoadingUni]            = useState(false)
  const [selectedEpisode, setSelectedEpisode]  = useState(null)
  const [selfCorrecting, setSelfCorrecting]    = useState(false)
  const [confirmSelfCorrect, setConfirmSelfCorrect] = useState(false)

  useEffect(() => {
    Promise.all([
      universeApi.listUniverses(),
      analyticsApi.globalAnalytics(),
      analyticsApi.listCorrections({ limit: 30 }),
    ]).then(([u, g, c]) => {
      setUniverses(unwrapList(u.data))
      if (g.data) setGlobalStats(g.data)
      setCorrections(unwrapList(c.data))
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!selectedUniverse) { setUniverseStats(null); setEpisodes([]); setSelectedEpisode(null); return }
    setLoadingUni(true)
    setSelectedEpisode(null)
    Promise.all([
      analyticsApi.universeAnalytics(selectedUniverse),
      orchestratorApi.listEpisodes({ universe_id: selectedUniverse, limit: 100 }),
      analyticsApi.listCorrections({ universe_id: selectedUniverse, limit: 30 }),
    ]).then(([s, e, c]) => {
      if (s.data) setUniverseStats(s.data)
      setEpisodes(unwrapList(e.data))
      setCorrections(unwrapList(c.data))
    }).catch(() => {}).finally(() => setLoadingUni(false))
  }, [selectedUniverse])

  const reload = useCallback(() => {
    analyticsApi.globalAnalytics().then(r => { if (r.data) setGlobalStats(r.data) }).catch(() => {})
    const corrParams = selectedUniverse ? { universe_id: selectedUniverse, limit: 30 } : { limit: 30 }
    analyticsApi.listCorrections(corrParams).then(r => setCorrections(unwrapList(r.data))).catch(() => {})
    if (selectedUniverse) {
      analyticsApi.universeAnalytics(selectedUniverse).then(r => { if (r.data) setUniverseStats(r.data) }).catch(() => {})
    }
  }, [selectedUniverse])

  const handleManualSelfCorrect = async () => {
    if (!selectedEpisode) return
    setSelfCorrecting(true); setConfirmSelfCorrect(false)
    try {
      await analyticsApi.manualSelfCorrect(selectedEpisode.id)
      toast.success('Self-Correction đã chạy! Xem kết quả trong tab Tự Kiểm Điểm.')
      reload()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi khi chạy Self-Correction')
    } finally { setSelfCorrecting(false) }
  }

  const visibleTabs = TABS.filter(t => !t.adminOnly || isAdmin)

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-gray-950">
      {/* Header */}
      <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-violet-400 flex items-center gap-2 sm:gap-3 md:gap-4">
            <BarChart2 size={24} /> Vòng Lặp Tiến Hóa
          </h1>
          <p className="text-sm text-gray-400 mt-1">Analytics & Self-Correction — Tầng 4</p>
        </div>
        <Tooltip text="Làm mới toàn bộ dữ liệu analytics." position="bottom">
          <button onClick={reload}
            className={`${BTN_GHOST} text-xs`}>
            <RefreshCw size={13} /> Làm mới
          </button>
        </Tooltip>
      </div>

      {/* Global stats row */}
      {globalStats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <StatCard label="Vũ trụ" value={globalStats.total_universes} icon={BarChart2} color="text-violet-400" />
          <StatCard label="Tổng tập phim" value={fmt(globalStats.total_episodes)} icon={Eye} color="text-blue-400" />
          <StatCard label="Đã đăng" value={fmt(globalStats.published_episodes)} icon={CheckCircle} color="text-emerald-400" />
          <StatCard label="Tổng lượt xem" value={fmt(globalStats.total_views)} icon={TrendingUp} color="text-yellow-400" />
        </div>
      )}

      {/* Universe selector */}
      <div className="mb-5">
        <Tooltip text="Chọn vũ trụ để xem analytics chi tiết, hoặc để trống để xem tổng hợp." position="right" maxWidth={260} className="w-full">
          <select className={`${SELECT} max-w-sm`} value={selectedUniverse}
            onChange={e => setSelectedUniverse(e.target.value)}>
            <option value="" style={{ background: '#030712' }}>-- Chọn vũ trụ để lọc --</option>
            {asArray(universes).map(u => <option key={u.id} value={u.id} style={{ background: '#030712' }}>{u.name}</option>)}
          </select>
        </Tooltip>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-5 border-b border-gray-800 overflow-x-auto">
        {visibleTabs.map(t => (
          <Tooltip key={t.id} text={t.tooltip} position="bottom" maxWidth={240}>
            <button onClick={() => setTab(t.id)}
              className={`shrink-0 whitespace-nowrap px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
                tab === t.id
                  ? 'bg-violet-500/15 text-violet-400 border-b-2 border-violet-500'
                  : 'text-gray-500 hover:text-gray-200'
              }`}>
              {t.label}
            </button>
          </Tooltip>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {/* ── Tab: Hiệu Suất ── */}
        {tab === 'perf' && (
          <motion.div key="perf" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 lg:gap-5">
                {loadingUni ? (
                  <div className={`${CARD} space-y-2 sm:space-y-3 md:space-y-4 animate-pulse`}>
                    {[1,2,3].map(i => <div key={i} className="h-6 bg-gray-800 rounded-lg" />)}
                  </div>
                ) : universeStats?.metrics && Object.keys(universeStats.metrics).length > 0 ? (
                  <div className={CARD}>
                    <h3 className="font-bold text-sm mb-3 text-white">Hiệu Suất Vũ Trụ</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-center text-xs mb-2 sm:mb-3 md:mb-4">
                      <div>
                        <p className="text-xl font-bold text-yellow-400">{fmt(universeStats.metrics.total_views)}</p>
                        <p className="text-gray-500">Tổng views</p>
                      </div>
                      <div>
                        <p className="text-xl font-bold text-pink-400">{fmt(universeStats.metrics.total_likes)}</p>
                        <p className="text-gray-500">Likes</p>
                      </div>
                      <div>
                        <p className="text-xl font-bold text-blue-400">{fmt(universeStats.metrics.total_comments)}</p>
                        <p className="text-gray-500">Comments</p>
                      </div>
                      <div>
                        <p className="text-xl font-bold text-emerald-400">{fmt(universeStats.metrics.total_shares)}</p>
                        <p className="text-gray-500">Shares</p>
                      </div>
                    </div>
                    <div className="space-y-2 sm:space-y-3 md:space-y-4 mb-2 sm:mb-4 md:mb-5">
                      <RetentionBar label="Giữ chân 3 giây" value={universeStats.metrics.avg_retention_3s} good={70} warn={50} />
                      <RetentionBar label="Giữ chân 30 giây" value={universeStats.metrics.avg_retention_30s} good={40} warn={25} />
                    </div>
                    {universeStats.metrics.best_episode && (
                      <div className="text-xs p-2 rounded-xl bg-emerald-500/5 border border-emerald-500/20 mb-2">
                        <p className="text-emerald-400 font-semibold flex items-center gap-1"><Trophy size={11} /> Tập tốt nhất</p>
                        <p className="text-gray-300 break-words">Tập {universeStats.metrics.best_episode.number}: {universeStats.metrics.best_episode.title || '(chưa tên)'}</p>
                        <p className="text-gray-500">{fmt(universeStats.metrics.best_episode.views)} views</p>
                      </div>
                    )}
                    {universeStats.metrics.worst_episode && (
                      <div className="text-xs p-2 rounded-xl bg-red-500/5 border border-red-500/20">
                        <p className="text-red-400 font-semibold flex items-center gap-1"><AlertOctagon size={11} /> Tập yếu nhất</p>
                        <p className="text-gray-300 break-words">Tập {universeStats.metrics.worst_episode.number}: {universeStats.metrics.worst_episode.title || '(chưa tên)'}</p>
                        <p className="text-gray-500">{fmt(universeStats.metrics.worst_episode.views)} views</p>
                      </div>
                    )}
                  </div>
                ) : null}

                {episodes.length > 0 && (
                  <div className={CARD}>
                    <h3 className="font-bold text-sm mb-2 text-white flex items-center gap-2 sm:gap-3 md:gap-4">
                      <Eye size={13} className="text-blue-400" /> Xem Metrics Tập
                    </h3>
                    <Tooltip text="Chọn tập để xem lịch sử số liệu." position="right" maxWidth={200} className="w-full">
                      <select className={`${SELECT} text-xs mb-2`}
                        value={selectedEpisode?.id ?? ''}
                        onChange={e => setSelectedEpisode(episodes.find(x => String(x.id) === e.target.value) ?? null)}>
                        <option value="" style={{ background: '#030712' }}>-- Chọn tập để xem --</option>
                        {asArray(episodes).map(ep => (
                          <option key={ep.id} value={ep.id} style={{ background: '#030712' }}>Tập {ep.episode_number}: {ep.title || '(chưa tên)'}</option>
                        ))}
                      </select>
                    </Tooltip>
                    {selectedEpisode && isAdmin && (
                      <Tooltip text="AI phân tích metrics tập này và đề xuất thay đổi quy tắc nếu KPI thấp." position="right" maxWidth={280}>
                        <button onClick={() => setConfirmSelfCorrect(true)} disabled={selfCorrecting}
                          className={`w-full ${BTN_GHOST} text-xs justify-center mt-1`}>
                          {selfCorrecting ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} className="text-yellow-400" />}
                          {selfCorrecting ? 'Đang chạy…' : 'Chạy Self-Correction thủ công'}
                        </button>
                      </Tooltip>
                    )}
                  </div>
                )}

                <MetricIngestForm episodes={episodes} onIngested={reload} />
              </div>

              <div className="lg:col-span-2 flex flex-col gap-5">
                {selectedEpisode && (
                  <EpisodeMetricsHistory episode={selectedEpisode} onClose={() => setSelectedEpisode(null)} />
                )}

                {asArray(globalStats?.universes).length > 0 && (
                  <div>
                    <h3 className="font-bold text-sm mb-3 text-white">Hiệu Suất Theo Vũ Trụ</h3>
                    <div className={`${CARD} p-0 overflow-hidden`}>
                      <div className="overflow-x-auto">
                      <table className="w-full text-xs sm:text-sm md:text-base">
                        <thead>
                          <tr className="border-b border-gray-800">
                            <th className="text-left p-3 text-gray-500">Vũ trụ</th>
                            <th className="text-right p-3 text-gray-500">Tập</th>
                            <th className="text-right p-3 text-gray-500">Views</th>
                            <th className="text-right p-3 text-gray-500">Mâu thuẫn</th>
                            <th className="text-right p-3 text-gray-500">Trạng thái</th>
                          </tr>
                        </thead>
                        <tbody>
                          {asArray(globalStats?.universes).map(u => (
                            <tr key={u.id}
                              className={`border-b border-gray-800 last:border-0 hover:bg-gray-800/30 cursor-pointer ${String(selectedUniverse) === String(u.id) ? 'bg-violet-500/5' : ''}`}
                              onClick={() => setSelectedUniverse(String(u.id))}>
                              <td className="p-3 font-medium text-gray-200">{u.name}</td>
                              <td className="p-3 text-right text-gray-400">{u.episodes}</td>
                              <td className="p-3 text-right text-yellow-400">{fmt(u.views)}</td>
                              <td className="p-3 text-right">
                                <span className={`font-bold ${u.conflict_level >= 7 ? 'text-red-400' : u.conflict_level >= 4 ? 'text-yellow-400' : 'text-emerald-400'}`}>
                                  {u.conflict_level}/10
                                </span>
                              </td>
                              <td className="p-3 text-right">
                                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                  u.status === 'active' ? 'text-emerald-400 bg-emerald-500/10' :
                                  u.status === 'paused' ? 'text-yellow-400 bg-yellow-500/10' :
                                  'text-gray-400 bg-gray-500/10'
                                }`}>{u.status}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      </div>
                    </div>
                  </div>
                )}

                {!selectedUniverse && !asArray(globalStats?.universes).length && (
                  <div className="text-center py-16 text-gray-600">
                    <BarChart2 size={48} className="mx-auto mb-3 sm:mb-4 md:mb-5 opacity-20" />
                    <p>Chọn vũ trụ để xem analytics chi tiết</p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* ── Tab: Tự Kiểm Điểm ── */}
        {tab === 'correct' && (
          <motion.div key="correct" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 lg:gap-5">
                <div className={CARD}>
                  <h3 className="font-bold text-sm mb-3 text-white flex items-center gap-2 sm:gap-3 md:gap-4">
                    <Zap size={14} className="text-yellow-400" /> Kích Hoạt Thủ Công
                  </h3>
                  {!isAdmin ? (
                    <p className="text-xs text-gray-500">Chỉ Admin mới có thể kích hoạt Self-Correction thủ công.</p>
                  ) : episodes.length === 0 ? (
                    <p className="text-xs text-gray-500">Chọn vũ trụ ở trên để chọn tập phim.</p>
                  ) : (
                    <>
                      <Tooltip text="Chọn tập để chạy self-correction." position="right" maxWidth={200} className="w-full">
                        <select className={`${SELECT} text-xs mb-2`}
                          value={selectedEpisode?.id ?? ''}
                          onChange={e => setSelectedEpisode(episodes.find(x => String(x.id) === e.target.value) ?? null)}>
                          <option value="" style={{ background: '#030712' }}>-- Chọn tập --</option>
                          {asArray(episodes).map(ep => (
                            <option key={ep.id} value={ep.id} style={{ background: '#030712' }}>Tập {ep.episode_number}: {ep.title || '(chưa tên)'}</option>
                          ))}
                        </select>
                      </Tooltip>
                      <Tooltip text="AI phân tích metrics và đề xuất thay đổi quy tắc sáng tạo nếu cần." position="top" maxWidth={280}>
                        <button onClick={() => selectedEpisode && setConfirmSelfCorrect(true)}
                          disabled={!selectedEpisode || selfCorrecting}
                          className={`w-full ${BTN_PRIMARY} text-xs justify-center`}>
                          {selfCorrecting ? <><Loader2 size={12} className="animate-spin" /> Đang phân tích…</> : <><Zap size={12} /> Chạy Self-Correction</>}
                        </button>
                      </Tooltip>
                      <p className="text-xs text-gray-600 mt-2">* Tập phải có ít nhất 1 bản ghi metrics đã nạp.</p>
                    </>
                  )}
                </div>
                <div className={`${CARD} text-xs`}>
                  <h3 className="font-bold text-sm mb-3 text-white flex items-center gap-2 sm:gap-3 md:gap-4">
                    <AlertTriangle size={14} className="text-orange-400" /> Ngưỡng KPI
                  </h3>
                  {[
                    ['Giữ chân 3s', '< 70% → Flag'],
                    ['Giữ chân 30s', '< 40% → Flag'],
                    ['Dislikes', '> 5% views → Flag'],
                    ['Comment tiêu cực', '> 20% hoặc >10 → Flag'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between py-1.5 border-b border-gray-800 last:border-0">
                      <span className="text-gray-400">{k}</span>
                      <span className="text-red-400">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="lg:col-span-2">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
                    <Bot size={16} className="text-yellow-400" /> Lịch Sử Tự Kiểm Điểm
                    {selectedUniverse && <span className="text-xs text-gray-500 font-normal">(vũ trụ này)</span>}
                  </h3>
                  <span className="text-xs text-gray-500">{corrections.length} bản ghi</span>
                </div>
                {corrections.length === 0 ? (
                  <div className="text-center py-16 text-gray-600">
                    <Bot size={48} className="mx-auto mb-3 sm:mb-4 md:mb-5 opacity-30" />
                    <p>Chưa có lần tự kiểm điểm nào.</p>
                    <p className="text-xs mt-2">Nạp dữ liệu KPI thấp để kích hoạt tự động, hoặc dùng nút thủ công.</p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 sm:gap-3 md:gap-4">
                    {corrections.map(c => <CorrectionLog key={c.id} log={c} />)}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* ── Tab: Link Tracker ── */}
        {tab === 'links' && (
          <motion.div key="links" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <LinkTrackerPanel universes={universes} />
          </motion.div>
        )}

        {/* ── Tab: Bộ Nhớ AI (admin only) ── */}
        {tab === 'memory' && isAdmin && (
          <motion.div key="memory" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <MemoryPanel isAdmin={isAdmin} selectedUniverse={selectedUniverse} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ConfirmModal for Self-Correction */}
      <AnimatePresence>
        {confirmSelfCorrect && selectedEpisode && (
          <ConfirmModal
            title="Chạy Self-Correction?"
            message={`AI sẽ phân tích metrics của Tập ${selectedEpisode.episode_number} và có thể tự động thay đổi quy tắc sáng tạo. Kết quả được ghi lại vào lịch sử.`}
            onConfirm={handleManualSelfCorrect} onCancel={() => setConfirmSelfCorrect(false)}
            confirmLabel="Chạy phân tích" danger={false}
          />
        )}
      </AnimatePresence>
    </div>
  )
}



