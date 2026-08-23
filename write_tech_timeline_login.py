import pathlib

# ─── TechResearchPage ─────────────────────────────────────────────────────────
TECH = '''\
/**
 * Nghiên Cứu Công Nghệ — Module 14
 * Quản lý R&D entries, đánh giá, test plan, tích hợp.
 * Status flow: discovered → evaluated → testing → integrated
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  FlaskConical, Plus, RefreshCw, Loader2, Sparkles, Trash2,
  ChevronDown, ChevronRight, TrendingUp, BookOpen, Filter,
  TestTube, Cpu, CheckCircle2, Clock, Eye, AlertTriangle,
} from 'lucide-react'
import { techResearchApi } from '@/lib/api'
import toast from 'react-hot-toast'

// ─── Tokens ───────────────────────────────────────────────────────────────────
const INPUT      = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors'
const SELECT     = `${INPUT} cursor-pointer`
const BTN_PRIMARY = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'
const BTN_GHOST  = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all disabled:opacity-40'
const ICON_BTN   = 'p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-colors disabled:opacity-40'

function cn(...c) { return c.filter(Boolean).join(' ') }

// ─── Tooltip ──────────────────────────────────────────────────────────────────
function Tooltip({ text, children, position = 'top', maxWidth = 220 }) {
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
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xóa', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className='fixed inset-0 z-[9999] flex items-center justify-center p-4'
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className='bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl'
        onClick={e => e.stopPropagation()}>
        <div className='flex flex-col items-center gap-3 mb-4'>
          <div className='w-10 h-10 rounded-xl flex items-center justify-center bg-red-500/15'>
            <AlertTriangle size={20} className='text-red-400' />
          </div>
          <h3 className='text-sm font-semibold text-white text-center'>{title}</h3>
          <p className='text-xs text-gray-500 text-center leading-relaxed'>{message}</p>
        </div>
        <div className='flex gap-3'>
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button onClick={onConfirm} className='flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-red-600 hover:bg-red-500 text-white transition-all'>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

const STATUS_CFG = {
  discovered:  { label: 'Discovered',  color: 'text-blue-400',   bg: 'bg-blue-500/10' },
  evaluated:   { label: 'Evaluated',   color: 'text-amber-400',  bg: 'bg-amber-500/10' },
  testing:     { label: 'Testing',     color: 'text-violet-400', bg: 'bg-violet-500/10' },
  integrated:  { label: 'Integrated',  color: 'text-green-400',  bg: 'bg-green-500/10' },
}

function StatusBadge({ status }) {
  const cfg = STATUS_CFG[status] ?? { label: status, color: 'text-white/50', bg: 'bg-white/5' }
  return <span className={cn('text-[10px] px-2 py-0.5 rounded-full', cfg.color, cfg.bg)}>{cfg.label}</span>
}

// ─── Entry Detail Panel ───────────────────────────────────────────────────────
function EntryDetail({ entry, onClose, onRefresh }) {
  const [loading, setLoading] = useState({})
  const [result, setResult] = useState(null)

  async function runAI(action) {
    setLoading(p => ({ ...p, [action]: true }))
    try {
      let res
      if (action === 'evaluate')  res = await techResearchApi.evaluate(entry.id)
      if (action === 'testPlan')  res = await techResearchApi.testPlan(entry.id)
      if (action === 'impact')    res = await techResearchApi.impact(entry.id)
      if (action === 'integrate') res = await techResearchApi.integrate(entry.id)
      setResult({ action, data: res.data })
      toast.success('AI hoàn thành!')
      onRefresh()
    } catch { toast.error('Thao tác thất bại.') }
    finally { setLoading(p => ({ ...p, [action]: false })) }
  }

  const aiActions = [
    { key: 'evaluate',  label: 'AI Đánh Giá',     icon: Eye,       tip: 'AI đánh giá tiềm năng của công nghệ này.' },
    { key: 'testPlan',  label: 'Test Plan',        icon: TestTube,  tip: 'Tạo kế hoạch test tự động.' },
    { key: 'impact',    label: 'Phân Tích Impact', icon: TrendingUp, tip: 'Phân tích tác động nếu tích hợp công nghệ.' },
    { key: 'integrate', label: 'Integrate',        icon: Cpu,       tip: 'Đánh dấu đã tích hợp vào hệ thống.' },
  ]

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-sm font-bold text-white/90">{entry.title}</div>
          <div className="flex items-center gap-2 mt-1">
            <StatusBadge status={entry.status} />
            {entry.domain && <span className="text-[10px] text-white/30">{entry.domain}</span>}
          </div>
        </div>
        <Tooltip text="Đóng panel chi tiết." position="left">
          <button onClick={onClose} className={ICON_BTN + ' text-xs'}>✕</button>
        </Tooltip>
      </div>
      {entry.description && <div className="text-xs text-white/50 leading-relaxed">{entry.description}</div>}

      <div className="flex flex-wrap gap-2">
        {aiActions.map(({ key, label, icon: Icon, tip }) => (
          <Tooltip key={key} text={tip} position="top" maxWidth={220}>
            <button onClick={() => runAI(key)} disabled={loading[key]}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-white/[0.07] hover:bg-white/[0.12] text-white/70 disabled:opacity-50 transition-colors">
              {loading[key] ? <Loader2 size={11} className="animate-spin" /> : <Icon size={11} />}
              {label}
            </button>
          </Tooltip>
        ))}
      </div>

      {result && (
        <div className="rounded-lg border border-white/[0.07] bg-white/[0.03] p-3">
          <div className="text-[10px] font-semibold text-white/40 uppercase mb-2">{result.action}</div>
          <div className="text-xs text-white/70 whitespace-pre-wrap">
            {typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2)}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function TechResearchPage() {
  const [entries, setEntries] = useState([])
  const [stats, setStats] = useState(null)
  const [reference, setReference] = useState(null)
  const [loading, setLoading] = useState(false)
  const [filterStatus, setFilterStatus] = useState('')
  const [filterDomain, setFilterDomain] = useState('')
  const [selected, setSelected] = useState(null)
  const [showAdd, setShowAdd] = useState(false)
  const [newEntry, setNewEntry] = useState({ title: '', domain: '', description: '', source_url: '' })
  const [addLoading, setAddLoading] = useState(false)
  const [deleteLoading, setDeleteLoading] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      if (filterStatus) params.status = filterStatus
      if (filterDomain) params.domain = filterDomain
      const [ents, st, ref] = await Promise.allSettled([
        techResearchApi.list(params),
        techResearchApi.stats(),
        techResearchApi.reference(),
      ])
      if (ents.status === 'fulfilled') setEntries(ents.value.data?.entries ?? ents.value.data ?? [])
      if (st.status === 'fulfilled') setStats(st.value.data)
      if (ref.status === 'fulfilled') setReference(ref.value.data)
    } finally { setLoading(false) }
  }, [filterStatus, filterDomain])

  useEffect(() => { load() }, [load])

  async function addEntry(e) {
    e.preventDefault()
    if (!newEntry.title.trim()) return toast.error('Cần nhập tên công nghệ.')
    setAddLoading(true)
    try {
      await techResearchApi.create(newEntry)
      toast.success('Đã thêm entry!')
      setNewEntry({ title: '', domain: '', description: '', source_url: '' })
      setShowAdd(false)
      load()
    } catch { toast.error('Thêm thất bại.') }
    finally { setAddLoading(false) }
  }

  async function deleteEntry(id) {
    setDeleteLoading(id)
    try {
      await techResearchApi.delete(id)
      toast.success('Đã xóa.')
      if (selected?.id === id) setSelected(null)
      load()
    } catch { toast.error('Xóa thất bại.') }
    finally { setDeleteLoading(null); setConfirmDeleteId(null) }
  }

  const domains = reference?.domains ?? []

  return (
    <div className="flex flex-col h-full">
      <div className="flex-shrink-0 px-6 pt-6 pb-4 border-b border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2">
              <FlaskConical size={22} className="text-violet-400" /> Nghiên Cứu Công Nghệ — Module 14
            </h1>
            <p className="text-xs text-white/40 mt-1">R&D entries · Đánh giá · Test plan · Tích hợp</p>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip text="Làm mới dữ liệu." position="bottom">
              <button onClick={load} disabled={loading} className={ICON_BTN}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
            <Tooltip text="Thêm công nghệ R&D mới." position="bottom">
              <button onClick={() => setShowAdd(p => !p)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-violet-600/30 hover:bg-violet-600/50 text-xs text-violet-300">
                <Plus size={12} /> Thêm Entry
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-6 py-4 space-y-4">
        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Object.entries(STATUS_CFG).map(([key, cfg]) => (
              <Tooltip key={key} text={`Lọc theo: ${cfg.label}`} position="bottom">
                <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-center cursor-pointer hover:border-white/20 w-full" onClick={() => setFilterStatus(filterStatus === key ? '' : key)}>
                  <div className={cn('text-2xl font-bold', cfg.color)}>{stats.by_status?.[key] ?? stats[key] ?? 0}</div>
                  <div className="text-[10px] text-white/40 mt-0.5">{cfg.label}</div>
                </div>
              </Tooltip>
            ))}
          </div>
        )}

        {/* Add form */}
        <AnimatePresence>
          {showAdd && (
            <motion.form onSubmit={addEntry} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input className={INPUT + ' text-xs'} placeholder="Tên công nghệ *" value={newEntry.title} onChange={e => setNewEntry(p => ({ ...p, title: e.target.value }))} />
                <select className="w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-violet-500/50 transition-colors cursor-pointer" value={newEntry.domain} onChange={e => setNewEntry(p => ({ ...p, domain: e.target.value }))}>
                  <option value="">-- Chọn domain --</option>
                  {(Array.isArray(domains) ? domains : Object.keys(domains)).map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <textarea className={INPUT + ' text-xs resize-none'} rows={3} placeholder="Mô tả chi tiết..." value={newEntry.description} onChange={e => setNewEntry(p => ({ ...p, description: e.target.value }))} />
              <input className={INPUT + ' text-xs'} placeholder="Nguồn (URL)" value={newEntry.source_url} onChange={e => setNewEntry(p => ({ ...p, source_url: e.target.value }))} />
              <div className="flex gap-2">
                <Tooltip text="Lưu entry mới." position="top">
                  <button type="submit" disabled={addLoading} className={BTN_PRIMARY + ' text-xs py-1.5'}>
                    {addLoading ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Thêm
                  </button>
                </Tooltip>
                <button type="button" onClick={() => setShowAdd(false)} className={BTN_GHOST + ' text-xs py-1.5'}>Huỷ</button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <Filter size={12} className="text-white/30" />
          <Tooltip text="Lọc theo trạng thái." position="right">
            <select className="w-36 px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-violet-500/50 transition-colors cursor-pointer" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
              <option value="">Tất cả status</option>
              {Object.entries(STATUS_CFG).map(([v, c]) => <option key={v} value={v}>{c.label}</option>)}
            </select>
          </Tooltip>
          <Tooltip text="Lọc theo domain." position="right">
            <select className="w-36 px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-violet-500/50 transition-colors cursor-pointer" value={filterDomain} onChange={e => setFilterDomain(e.target.value)}>
              <option value="">Tất cả domain</option>
              {(Array.isArray(domains) ? domains : Object.keys(domains)).map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </Tooltip>
        </div>

        {/* Entries list */}
        {loading ? <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-white/30" /></div>
          : entries.length === 0 ? <div className="text-center py-8 text-white/25 text-xs">Chưa có entry nào. Nhấn "Thêm Entry".</div>
          : (
            <div className="space-y-2">
              {entries.map(entry => (
                <div key={entry.id}>
                  <div
                    onClick={() => setSelected(selected?.id === entry.id ? null : entry)}
                    className="rounded-xl border border-white/[0.07] bg-white/[0.03] hover:bg-white/[0.06] px-4 py-3 flex items-center gap-3 cursor-pointer transition-colors">
                    <FlaskConical size={14} className="text-violet-400 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-white/90 truncate">{entry.title}</div>
                      {entry.domain && <div className="text-[10px] text-white/30">{entry.domain}</div>}
                    </div>
                    <StatusBadge status={entry.status} />
                    {selected?.id === entry.id ? <ChevronDown size={13} className="text-white/30" /> : <ChevronRight size={13} className="text-white/30" />}
                    <Tooltip text="Xóa entry này." position="left">
                      <button
                        onClick={e => { e.stopPropagation(); setConfirmDeleteId(entry.id) }}
                        disabled={deleteLoading === entry.id}
                        className="text-white/20 hover:text-rose-400 transition-colors p-1">
                        {deleteLoading === entry.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                      </button>
                    </Tooltip>
                  </div>
                  {selected?.id === entry.id && (
                    <div className="mt-2">
                      <EntryDetail entry={entry} onClose={() => setSelected(null)} onRefresh={load} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
      </div>

      <AnimatePresence>
        {confirmDeleteId != null && (
          <ConfirmModal
            title="Xóa entry này?"
            message="Entry R&D sẽ bị xóa vĩnh viễn."
            onConfirm={() => deleteEntry(confirmDeleteId)}
            onCancel={() => setConfirmDeleteId(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
'''

# ─── TimelinePage ─────────────────────────────────────────────────────────────
TIMELINE = '''\
/**
 * Mạng Lưới Sống — Living Timeline
 * Visual node tree, power balance, seeds, branching choices.
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  GitBranch, Plus, RefreshCw, Loader2, Sparkles, CheckCircle2,
  Circle, Leaf, Flame, Zap, ChevronDown, ChevronUp, Trash2,
  Scale, Navigation, TreePine, AlertTriangle,
} from 'lucide-react'
import { timelineApi, universeApi } from '@/lib/api'
import toast from 'react-hot-toast'

// ─── Tokens ───────────────────────────────────────────────────────────────────
const INPUT      = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors'
const BTN_GHOST  = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all disabled:opacity-40'
const ICON_BTN   = 'p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-colors disabled:opacity-40'

function cn(...c) { return c.filter(Boolean).join(' ') }

// ─── Tooltip ──────────────────────────────────────────────────────────────────
function Tooltip({ text, children, position = 'top', maxWidth = 220 }) {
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
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xóa', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className='fixed inset-0 z-[9999] flex items-center justify-center p-4'
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className='bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl'
        onClick={e => e.stopPropagation()}>
        <div className='flex flex-col items-center gap-3 mb-4'>
          <div className='w-10 h-10 rounded-xl flex items-center justify-center bg-red-500/15'>
            <AlertTriangle size={20} className='text-red-400' />
          </div>
          <h3 className='text-sm font-semibold text-white text-center'>{title}</h3>
          <p className='text-xs text-gray-500 text-center leading-relaxed'>{message}</p>
        </div>
        <div className='flex gap-3'>
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button onClick={onConfirm} className='flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-red-600 hover:bg-red-500 text-white transition-all'>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

const NODE_STATUS = {
  seed:      { label: 'Hạt Giống',  color: 'text-amber-400',  bg: 'bg-amber-500/10',  icon: Leaf },
  growing:   { label: 'Đang Lớn',   color: 'text-green-400',  bg: 'bg-green-500/10',  icon: TreePine },
  bloomed:   { label: 'Đã Nở',      color: 'text-rose-400',   bg: 'bg-rose-500/10',   icon: Flame },
  withered:  { label: 'Tàn Lụi',    color: 'text-white/30',   bg: 'bg-white/5',        icon: Circle },
  chosen:    { label: 'Đã Chọn',    color: 'text-violet-400', bg: 'bg-violet-500/10', icon: CheckCircle2 },
  potential: { label: 'Tiềm Năng',  color: 'text-blue-400',   bg: 'bg-blue-500/10',   icon: Sparkles },
}

function NodeStatusBadge({ status }) {
  const cfg = NODE_STATUS[status] ?? { label: status, color: 'text-white/50', bg: 'bg-white/5', icon: Circle }
  const Icon = cfg.icon
  return (
    <span className={cn('flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full', cfg.color, cfg.bg)}>
      <Icon size={9} /> {cfg.label}
    </span>
  )
}

// ─── Node Card ────────────────────────────────────────────────────────────────
function NodeCard({ node, onRefresh, universeId }) {
  const [completing, setCompleting] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)

  async function doComplete() {
    setCompleting(true)
    try {
      await timelineApi.completeNode(node.id)
      toast.success('Đã hoàn thành node!')
      onRefresh()
    } catch { toast.error('Thất bại.') }
    finally { setCompleting(false) }
  }

  async function doChoose() {
    setChoosing(true)
    try {
      await timelineApi.chooseNode(node.id)
      toast.success('Đã chọn hướng phát triển này!')
      onRefresh()
    } catch { toast.error('Thất bại.') }
    finally { setChoosing(false) }
  }

  async function doDelete() {
    setDeleting(true)
    try {
      await timelineApi.deleteNode(node.id)
      toast.success('Đã xóa.')
      onRefresh()
    } catch { toast.error('Xóa thất bại.') }
    finally { setDeleting(false); setConfirmDel(false) }
  }

  const status = node.status ?? 'seed'

  return (
    <div className={cn('rounded-xl border bg-white/[0.03] overflow-hidden',
      status === 'chosen' ? 'border-violet-500/40' : status === 'bloomed' ? 'border-rose-500/30' : 'border-white/[0.07]')}>
      <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/[0.04] text-left" onClick={() => setExpanded(p => !p)}>
        <GitBranch size={14} className={NODE_STATUS[status]?.color ?? 'text-white/40'} />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-white/90 truncate">{node.title ?? node.name ?? `Node #${node.id}`}</div>
          {node.description && <div className="text-[10px] text-white/30 mt-0.5 truncate">{node.description}</div>}
        </div>
        <NodeStatusBadge status={status} />
        {expanded ? <ChevronUp size={13} className="text-white/30" /> : <ChevronDown size={13} className="text-white/30" />}
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4 space-y-3">
              {node.description && <p className="text-xs text-white/50">{node.description}</p>}
              {node.power_tags && node.power_tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {node.power_tags.map((t, i) => <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-300">{t}</span>)}
                </div>
              )}
              {node.seeds_planted && (
                <div className="text-[10px] text-amber-400/70 flex items-center gap-1"><Leaf size={10} /> Seeds: {node.seeds_planted}</div>
              )}
              <div className="flex flex-wrap gap-2">
                {(status === 'growing' || status === 'seed') && (
                  <Tooltip text="Đánh dấu node đã hoàn thành." position="top">
                    <button onClick={doComplete} disabled={completing}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-green-600/20 hover:bg-green-600/40 text-green-300 disabled:opacity-50">
                      {completing ? <Loader2 size={11} className="animate-spin" /> : <CheckCircle2 size={11} />} Hoàn thành
                    </button>
                  </Tooltip>
                )}
                {status === 'potential' && (
                  <Tooltip text="Chọn hướng phát triển này cho universe." position="top" maxWidth={220}>
                    <button onClick={doChoose} disabled={choosing}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-violet-600/20 hover:bg-violet-600/40 text-violet-300 disabled:opacity-50">
                      {choosing ? <Loader2 size={11} className="animate-spin" /> : <Navigation size={11} />} Chọn hướng này
                    </button>
                  </Tooltip>
                )}
                <Tooltip text="Xóa node này." position="top">
                  <button onClick={() => setConfirmDel(true)} disabled={deleting}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-rose-600/10 hover:bg-rose-600/30 text-rose-400/70 disabled:opacity-50">
                    {deleting ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />} Xóa
                  </button>
                </Tooltip>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {confirmDel && (
          <ConfirmModal
            title="Xóa node này?"
            message={`Node "${node.title ?? node.name}" sẽ bị xóa vĩnh viễn.`}
            onConfirm={doDelete}
            onCancel={() => setConfirmDel(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function TimelinePage() {
  const [universes, setUniverses] = useState([])
  const [universeId, setUniverseId] = useState('')
  const [treeData, setTreeData] = useState(null)
  const [currentNode, setCurrentNode] = useState(null)
  const [powerBalance, setPowerBalance] = useState(null)
  const [seeds, setSeeds] = useState([])
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)
  const [newNode, setNewNode] = useState({ title: '', description: '', status: 'seed' })
  const [addLoading, setAddLoading] = useState(false)

  useEffect(() => {
    universeApi.listUniverses({ status: 'active' }).then(r => {
      const list = r.data?.universes ?? r.data ?? []
      setUniverses(list)
      if (list.length) setUniverseId(String(list[0].id))
    }).catch(() => {})
  }, [])

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const [tree, curr, pb, sd] = await Promise.allSettled([
        timelineApi.getTree(universeId),
        timelineApi.getCurrent(universeId),
        timelineApi.powerBalance(universeId),
        timelineApi.getSeeds(universeId),
      ])
      if (tree.status === 'fulfilled') setTreeData(tree.value.data)
      if (curr.status === 'fulfilled') setCurrentNode(curr.value.data)
      if (pb.status === 'fulfilled') setPowerBalance(pb.value.data)
      if (sd.status === 'fulfilled') setSeeds(sd.value.data?.seeds ?? sd.value.data ?? [])
    } finally { setLoading(false) }
  }, [universeId])

  useEffect(() => { load() }, [load])

  async function doGenerate() {
    setGenerating(true)
    try {
      await timelineApi.generatePotentials(universeId)
      toast.success('AI đang sinh các hướng phát triển tiềm năng…')
      setTimeout(load, 2000)
    } catch { toast.error('Sinh thất bại.') }
    finally { setGenerating(false) }
  }

  async function addNode(e) {
    e.preventDefault()
    if (!newNode.title.trim()) return toast.error('Cần nhập tên node.')
    setAddLoading(true)
    try {
      await timelineApi.createNode(universeId, newNode)
      toast.success('Đã thêm node!')
      setNewNode({ title: '', description: '', status: 'seed' })
      setShowAddForm(false)
      load()
    } catch { toast.error('Thêm thất bại.') }
    finally { setAddLoading(false) }
  }

  const nodes = treeData?.nodes ?? treeData?.timeline ?? []
  const potentials = currentNode?.next_directions ?? currentNode?.potentials ?? []

  return (
    <div className="flex flex-col h-full">
      <div className="flex-shrink-0 px-6 pt-6 pb-4 border-b border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2">
              <GitBranch size={22} className="text-green-400" /> Mạng Lưới Sống — Living Timeline
            </h1>
            <p className="text-xs text-white/40 mt-1">Cây quyết định · Hạt giống · Phân nhánh · Power balance</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {universes.length > 0 && (
              <Tooltip text="Chọn Universe để xem timeline." position="bottom" maxWidth={200}>
                <select className="min-w-[180px] px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 focus:outline-none focus:border-violet-500/50 transition-colors cursor-pointer" value={universeId} onChange={e => setUniverseId(e.target.value)}>
                  {universes.map(u => <option key={u.id} value={u.id}>{u.name ?? u.title ?? `Universe #${u.id}`}</option>)}
                </select>
              </Tooltip>
            )}
            <Tooltip text="Làm mới dữ liệu." position="bottom">
              <button onClick={load} disabled={loading} className={ICON_BTN}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
            {universeId && (
              <>
                <Tooltip text="Thêm node thủ công vào timeline." position="bottom">
                  <button onClick={() => setShowAddForm(p => !p)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-green-600/20 hover:bg-green-600/40 text-xs text-green-300">
                    <Plus size={12} /> Thêm Node
                  </button>
                </Tooltip>
                <Tooltip text="AI tự sinh các hướng phát triển tiềm năng cho Universe." position="bottom" maxWidth={240}>
                  <button onClick={doGenerate} disabled={generating} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-violet-600/20 hover:bg-violet-600/40 text-xs text-violet-300">
                    {generating ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} AI Sinh Hướng
                  </button>
                </Tooltip>
              </>
            )}
          </div>
        </div>
      </div>

      {!universeId ? (
        <div className="flex-1 flex items-center justify-center text-white/25">
          <div className="text-center"><GitBranch size={40} className="mx-auto opacity-20 mb-2" /><div className="text-sm">Chưa có Universe nào.</div></div>
        </div>
      ) : (
        <div className="flex-1 overflow-auto px-6 py-4 space-y-4">
          {/* Power Balance */}
          {powerBalance && (
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 flex items-center gap-4 flex-wrap">
              <Scale size={16} className="text-violet-400 shrink-0" />
              <div className="text-xs text-white/60">
                <span className="font-semibold text-violet-400">Power Balance: </span>
                {typeof powerBalance === 'object'
                  ? Object.entries(powerBalance).map(([k, v]) => `${k}: ${v}`).join(' · ')
                  : String(powerBalance)}
              </div>
            </div>
          )}

          {/* Current node */}
          {currentNode?.node && (
            <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-green-400 mb-2"><Navigation size={14} /> Node Hiện Tại</div>
              <div className="text-sm font-medium text-white/90">{currentNode.node.title ?? currentNode.node.name}</div>
              {currentNode.node.description && <div className="text-xs text-white/50 mt-1">{currentNode.node.description}</div>}
            </div>
          )}

          {/* Potential branches */}
          {potentials.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-blue-400 flex items-center gap-2"><Sparkles size={13} /> Hướng Tiềm Năng ({potentials.length})</div>
              {potentials.map((p, i) => (
                <NodeCard key={p.id ?? i} node={{ ...p, status: p.status ?? 'potential' }} universeId={universeId} onRefresh={load} />
              ))}
            </div>
          )}

          {/* Add form */}
          <AnimatePresence>
            {showAddForm && (
              <motion.form onSubmit={addNode} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-2">
                <input className={INPUT + ' text-xs'} placeholder="Tên node *" value={newNode.title} onChange={e => setNewNode(p => ({ ...p, title: e.target.value }))} />
                <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder="Mô tả..." value={newNode.description} onChange={e => setNewNode(p => ({ ...p, description: e.target.value }))} />
                <select className="w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-violet-500/50 transition-colors cursor-pointer" value={newNode.status} onChange={e => setNewNode(p => ({ ...p, status: e.target.value }))}>
                  {Object.entries(NODE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
                <div className="flex gap-2">
                  <Tooltip text="Lưu node mới vào timeline." position="top">
                    <button type="submit" disabled={addLoading} className="flex items-center gap-2 rounded-lg px-4 py-2 text-xs bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white">
                      {addLoading ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Thêm
                    </button>
                  </Tooltip>
                  <button type="button" onClick={() => setShowAddForm(false)} className={BTN_GHOST + ' text-xs py-1.5'}>Huỷ</button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Seeds */}
          {seeds.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-amber-400 flex items-center gap-2"><Leaf size={13} /> Hạt Giống ({seeds.length})</div>
              <div className="flex flex-wrap gap-2">
                {seeds.map((s, i) => (
                  <span key={i} className="text-xs px-3 py-1.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">
                    {typeof s === 'string' ? s : s.content ?? s.title ?? JSON.stringify(s)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* All nodes */}
          {loading ? (
            <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-white/30" /></div>
          ) : nodes.length === 0 ? (
            <div className="text-center py-8 text-white/25 text-sm">Chưa có nodes nào trong timeline.</div>
          ) : (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-white/40 flex items-center gap-2"><GitBranch size={13} /> Tất Cả Nodes ({nodes.length})</div>
              {nodes.map((n, i) => (
                <NodeCard key={n.id ?? i} node={n} universeId={universeId} onRefresh={load} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
'''

# ─── LoginPage ────────────────────────────────────────────────────────────────
LOGIN = '''\
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Sparkles, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import logoIcon from '/logo-icon.png'

const REMEMBER_KEY = 'novivo_remembered'

// ─── Tooltip ──────────────────────────────────────────────────────────────────
function Tooltip({ text, children, position = 'top', maxWidth = 200 }) {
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

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState(() => {
    try { return JSON.parse(localStorage.getItem(REMEMBER_KEY) || '{}').username || '' } catch { return '' }
  })
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [remember, setRemember] = useState(() => {
    try { return !!JSON.parse(localStorage.getItem(REMEMBER_KEY) || '{}').username } catch { return false }
  })

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!username || !password) return
    setLoading(true)
    try {
      await login(username, password)
      if (remember) {
        localStorage.setItem(REMEMBER_KEY, JSON.stringify({ username }))
      } else {
        localStorage.removeItem(REMEMBER_KEY)
      }
      navigate('/')
    } catch (err) {
      const msg = err.response?.data?.detail || 'Đăng nhập thất bại'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center relative overflow-hidden"
      style={{ background: 'var(--bg-primary)' }}
    >
      {/* Ambient glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="absolute -top-40 -left-40 w-96 h-96 rounded-full blur-3xl opacity-20"
          style={{ background: 'radial-gradient(circle, #7c3aed, transparent)' }}
        />
        <div
          className="absolute -bottom-40 -right-40 w-96 h-96 rounded-full blur-3xl opacity-15"
          style={{ background: 'radial-gradient(circle, #ec4899, transparent)' }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative z-10 w-full max-w-md mx-4"
      >
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8">
          <div className="flex flex-col items-center mb-8">
            <img src={logoIcon} alt="NOVIVO GENESIS" className="w-20 h-20 object-contain mb-4" />
            <p className="text-sm text-gray-400">Đăng nhập để bắt đầu sáng tạo</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide block mb-1.5">
                Tên đăng nhập
              </label>
              <input
                className="w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                autoFocus
                autoComplete="username"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide block mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  className="w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors pr-10"
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <Tooltip text={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} position="left" maxWidth={130}>
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"
                  >
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </Tooltip>
              </div>
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none w-fit">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="w-4 h-4 rounded accent-purple-500 cursor-pointer"
              />
              <span className="text-sm text-gray-400">Ghi nhớ tài khoản</span>
            </label>

            <Tooltip text="Đăng nhập vào hệ thống NOVIVO GENESIS." position="top" maxWidth={220}>
              <button
                type="submit"
                disabled={loading || !username || !password}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white transition-all disabled:opacity-60 disabled:cursor-not-allowed w-full mt-2"
              >
                {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
              </button>
            </Tooltip>
          </form>

          <p className="text-center text-xs text-gray-500 mt-4">
            NOVIVO GENESIS · Internal Platform
          </p>
        </div>
      </motion.div>
    </div>
  )
}
'''

base = pathlib.Path(r'c:\Users\HIEU\Desktop\NOVIVO GENESIS\frontend\src\pages')
(base / 'TechResearchPage.jsx').write_text(TECH, encoding='utf-8')
print('TechResearchPage done', len(TECH.splitlines()), 'lines')
(base / 'TimelinePage.jsx').write_text(TIMELINE, encoding='utf-8')
print('TimelinePage done', len(TIMELINE.splitlines()), 'lines')
(base / 'LoginPage.jsx').write_text(LOGIN, encoding='utf-8')
print('LoginPage done', len(LOGIN.splitlines()), 'lines')
