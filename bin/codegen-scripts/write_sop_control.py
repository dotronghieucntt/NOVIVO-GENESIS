import pathlib

# ─── SopPage ──────────────────────────────────────────────────────────────────
SOP = '''\
/**
 * Standard Operating Procedures — SOP
 * Admin: tạo/sửa SOP, phân công. Staff: xem, bắt đầu, hoàn thành.
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ClipboardList, Plus, Trash2, RefreshCw, Loader2, CheckCircle2,
  PlayCircle, UserCheck, BarChart3, ChevronDown, ChevronUp, Users, AlertTriangle,
} from 'lucide-react'
import { sopApi } from '@/lib/api'
import toast from 'react-hot-toast'

// ─── Tokens ───────────────────────────────────────────────────────────────────
const INPUT     = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors'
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
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

function Section({ title, icon: Icon, color = 'text-blue-400', children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] overflow-hidden">
      <button className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/[0.03]" onClick={() => setOpen(o => !o)}>
        <div className={cn('flex items-center gap-2 text-sm font-semibold', color)}><Icon size={16} /> {title}</div>
        {open ? <ChevronUp size={14} className="text-white/30" /> : <ChevronDown size={14} className="text-white/30" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── SOP Card ─────────────────────────────────────────────────────────────────
function SopCard({ sop, onDelete, onAssign }) {
  const [expanded, setExpanded] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)

  async function doDelete() {
    setDeleting(true)
    try {
      await sopApi.delete(sop.id)
      toast.success('Đã xóa SOP.')
      onDelete()
    } catch { toast.error('Xóa thất bại.') }
    finally { setDeleting(false); setConfirmDel(false) }
  }

  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] overflow-hidden">
      <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/[0.04] text-left" onClick={() => setExpanded(p => !p)}>
        <ClipboardList size={14} className="text-blue-400 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-medium text-white/90 truncate">{sop.title ?? sop.name ?? `SOP #${sop.id}`}</div>
          {sop.category && <div className="text-[10px] text-white/30">{sop.category}</div>}
        </div>
        {sop.steps && <span className="text-[10px] text-white/30">{Array.isArray(sop.steps) ? sop.steps.length : 0} bước</span>}
        {expanded ? <ChevronUp size={14} className="text-white/30" /> : <ChevronDown size={14} className="text-white/30" />}
      </button>
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4 space-y-3">
              {sop.description && <p className="text-xs text-white/50">{sop.description}</p>}
              {Array.isArray(sop.steps) && sop.steps.length > 0 && (
                <div className="space-y-1">
                  {sop.steps.map((step, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-white/60">
                      <span className="text-white/25 shrink-0">{i + 1}.</span>
                      <span>{typeof step === 'string' ? step : step.title ?? step.name ?? JSON.stringify(step)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <Tooltip text="Phân công SOP này cho nhân viên." position="top" maxWidth={200}>
                  <button onClick={() => onAssign(sop)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-blue-600/20 hover:bg-blue-600/40 text-blue-300">
                    <Users size={11} /> Phân công
                  </button>
                </Tooltip>
                <Tooltip text="Xóa SOP này vĩnh viễn." position="top" maxWidth={180}>
                  <button onClick={() => setConfirmDel(true)} disabled={deleting} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 disabled:opacity-50">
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
            title="Xóa SOP này?"
            message={`SOP "${sop.title ?? sop.name}" sẽ bị xóa vĩnh viễn.`}
            onConfirm={doDelete}
            onCancel={() => setConfirmDel(false)}
            confirmLabel="Xóa"
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Assignment Card ──────────────────────────────────────────────────────────
function AssignmentCard({ assignment, isMyView, onRefresh }) {
  const [starting, setStarting] = useState(false)
  const [completing, setCompleting] = useState(false)

  async function doStart() {
    setStarting(true)
    try {
      await sopApi.start(assignment.id)
      toast.success('Đã bắt đầu!')
      onRefresh()
    } catch { toast.error('Thất bại.') }
    finally { setStarting(false) }
  }

  async function doComplete() {
    setCompleting(true)
    try {
      await sopApi.complete(assignment.id)
      toast.success('Đã hoàn thành!')
      onRefresh()
    } catch { toast.error('Thất bại.') }
    finally { setCompleting(false) }
  }

  const status = assignment.status ?? 'assigned'
  const statusColor = { assigned: 'text-white/40', in_progress: 'text-amber-400', completed: 'text-green-400' }[status] ?? 'text-white/40'

  return (
    <div className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-4 py-3 flex items-center gap-3">
      <CheckCircle2 size={14} className={statusColor} />
      <div className="flex-1 min-w-0">
        <div className="text-xs text-white/80 truncate">{assignment.sop_title ?? assignment.title ?? `Assignment #${assignment.id}`}</div>
        {!isMyView && assignment.assignee_name && <div className="text-[10px] text-white/30 mt-0.5">→ {assignment.assignee_name}</div>}
        <div className={cn('text-[10px] mt-0.5', statusColor)}>{status.replace('_', ' ')}</div>
      </div>
      <div className="flex gap-2">
        {status === 'assigned' && isMyView && (
          <Tooltip text="Bắt đầu thực hiện nhiệm vụ này." position="left" maxWidth={200}>
            <button onClick={doStart} disabled={starting} className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] bg-amber-600/20 hover:bg-amber-600/40 text-amber-300 disabled:opacity-50">
              {starting ? <Loader2 size={10} className="animate-spin" /> : <PlayCircle size={10} />} Bắt đầu
            </button>
          </Tooltip>
        )}
        {status === 'in_progress' && isMyView && (
          <Tooltip text="Đánh dấu đã hoàn thành nhiệm vụ." position="left" maxWidth={200}>
            <button onClick={doComplete} disabled={completing} className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] bg-green-600/20 hover:bg-green-600/40 text-green-300 disabled:opacity-50">
              {completing ? <Loader2 size={10} className="animate-spin" /> : <CheckCircle2 size={10} />} Xong
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  )
}

// ─── Assign Modal ─────────────────────────────────────────────────────────────
function AssignModal({ sop, onClose, onDone }) {
  const [staffId, setStaffId] = useState('')
  const [loading, setLoading] = useState(false)

  async function doAssign(e) {
    e.preventDefault()
    if (!staffId.trim()) return toast.error('Nhập ID nhân viên.')
    setLoading(true)
    try {
      await sopApi.assign(sop.id, { staff_id: staffId, assignee_id: staffId })
      toast.success('Đã phân công!')
      onDone()
    } catch { toast.error('Phân công thất bại.') }
    finally { setLoading(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <form onSubmit={doAssign} className="rounded-2xl border border-gray-700 bg-gray-900 p-6 space-y-4 w-80" onClick={e => e.stopPropagation()}>
        <h3 className="text-sm font-semibold text-white">Phân Công SOP</h3>
        <p className="text-xs text-gray-400">SOP: <span className="text-gray-200">{sop.title ?? sop.name}</span></p>
        <Tooltip text="Nhập ID nhân viên cần phân công." position="top">
          <input className={INPUT + ' text-xs'} placeholder="ID nhân viên *" value={staffId} onChange={e => setStaffId(e.target.value)} />
        </Tooltip>
        <div className="flex gap-2">
          <Tooltip text="Xác nhận phân công SOP." position="top">
            <button type="submit" disabled={loading} className={BTN_PRIMARY + ' text-xs py-1.5'}>
              {loading ? <Loader2 size={12} className="animate-spin" /> : <UserCheck size={12} />} Phân công
            </button>
          </Tooltip>
          <button type="button" onClick={onClose} className={BTN_GHOST + ' text-xs py-1.5'}>Huỷ</button>
        </div>
      </form>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function SopPage() {
  const [sops, setSops] = useState([])
  const [myAssignments, setMyAssignments] = useState([])
  const [allAssignments, setAllAssignments] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState('admin')
  const [showAdd, setShowAdd] = useState(false)
  const [assignTarget, setAssignTarget] = useState(null)
  const [newSop, setNewSop] = useState({ title: '', category: '', description: '', steps: '' })
  const [addLoading, setAddLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [ss, ma, aa, st] = await Promise.allSettled([
        sopApi.list(),
        sopApi.myAssignments(),
        sopApi.allAssignments(),
        sopApi.stats(),
      ])
      if (ss.status === 'fulfilled') setSops(ss.value.data?.sops ?? ss.value.data ?? [])
      if (ma.status === 'fulfilled') setMyAssignments(ma.value.data?.assignments ?? ma.value.data ?? [])
      if (aa.status === 'fulfilled') setAllAssignments(aa.value.data?.assignments ?? aa.value.data ?? [])
      if (st.status === 'fulfilled') setStats(st.value.data)
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  async function addSop(e) {
    e.preventDefault()
    if (!newSop.title.trim()) return toast.error('Cần nhập tên SOP.')
    setAddLoading(true)
    try {
      const steps = newSop.steps.split('\\n').map(s => s.trim()).filter(Boolean)
      await sopApi.create({ ...newSop, steps })
      toast.success('Đã tạo SOP!')
      setNewSop({ title: '', category: '', description: '', steps: '' })
      setShowAdd(false)
      load()
    } catch { toast.error('Tạo thất bại.') }
    finally { setAddLoading(false) }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex-shrink-0 px-6 pt-6 pb-4 border-b border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2">
              <ClipboardList size={22} className="text-blue-400" /> Quy Trình Chuẩn — SOP
            </h1>
            <p className="text-xs text-white/40 mt-1">Standard Operating Procedures · Phân công · Theo dõi thực hiện</p>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip text="Làm mới dữ liệu SOP." position="bottom">
              <button onClick={load} disabled={loading} className={ICON_BTN}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
            <Tooltip text="Tạo SOP mới." position="bottom">
              <button onClick={() => setShowAdd(p => !p)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600/30 hover:bg-blue-600/50 text-xs text-blue-300">
                <Plus size={12} /> Tạo SOP
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-6 py-4 space-y-4">
        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Tổng SOP', value: stats.total_sops ?? sops.length, color: 'text-blue-400' },
              { label: 'Đang Làm', value: stats.in_progress ?? 0, color: 'text-amber-400' },
              { label: 'Hoàn Thành', value: stats.completed ?? 0, color: 'text-green-400' },
            ].map(s => (
              <div key={s.label} className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-center">
                <div className={cn('text-2xl font-bold', s.color)}>{s.value}</div>
                <div className="text-[10px] text-white/40 mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 w-fit">
          {[
            { id: 'admin', label: 'Quản Lý SOP', icon: ClipboardList },
            { id: 'my',    label: `Của Tôi (${myAssignments.length})`, icon: UserCheck },
            { id: 'all',   label: `Tất Cả (${allAssignments.length})`, icon: BarChart3 },
          ].map(t => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <Tooltip key={t.id} text={t.label} position="bottom">
                <button onClick={() => setTab(t.id)}
                  className={cn('flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium transition-all',
                    active ? 'bg-blue-600 text-white' : 'text-white/50 hover:text-white/80')}>
                  <Icon size={12} /> {t.label}
                </button>
              </Tooltip>
            )
          })}
        </div>

        {/* Add SOP Form */}
        <AnimatePresence>
          {showAdd && tab === 'admin' && (
            <motion.form onSubmit={addSop} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input className={INPUT + ' text-xs'} placeholder="Tên SOP *" value={newSop.title} onChange={e => setNewSop(p => ({ ...p, title: e.target.value }))} />
                <input className={INPUT + ' text-xs'} placeholder="Danh mục" value={newSop.category} onChange={e => setNewSop(p => ({ ...p, category: e.target.value }))} />
              </div>
              <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder="Mô tả..." value={newSop.description} onChange={e => setNewSop(p => ({ ...p, description: e.target.value }))} />
              <textarea className={INPUT + ' text-xs resize-none'} rows={4} placeholder="Các bước (mỗi bước 1 dòng)..." value={newSop.steps} onChange={e => setNewSop(p => ({ ...p, steps: e.target.value }))} />
              <div className="flex gap-2">
                <Tooltip text="Lưu SOP mới." position="top">
                  <button type="submit" disabled={addLoading} className={BTN_PRIMARY + ' text-xs py-1.5'}>
                    {addLoading ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Tạo
                  </button>
                </Tooltip>
                <button type="button" onClick={() => setShowAdd(false)} className={BTN_GHOST + ' text-xs py-1.5'}>Huỷ</button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* SOP list / assignments */}
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 size={24} className="animate-spin text-white/30" /></div>
        ) : tab === 'admin' ? (
          sops.length === 0
            ? <div className="text-center py-8 text-white/25 text-sm">Chưa có SOP. Nhấn "Tạo SOP".</div>
            : <div className="space-y-2">{sops.map(s => <SopCard key={s.id} sop={s} onDelete={load} onAssign={setAssignTarget} />)}</div>
        ) : tab === 'my' ? (
          myAssignments.length === 0
            ? <div className="text-center py-8 text-white/25 text-sm">Chưa có phân công nào.</div>
            : <div className="space-y-2">{myAssignments.map(a => <AssignmentCard key={a.id} assignment={a} isMyView={true} onRefresh={load} />)}</div>
        ) : (
          allAssignments.length === 0
            ? <div className="text-center py-8 text-white/25 text-sm">Chưa có dữ liệu.</div>
            : <div className="space-y-2">{allAssignments.map(a => <AssignmentCard key={a.id} assignment={a} isMyView={false} onRefresh={load} />)}</div>
        )}
      </div>

      {assignTarget && (
        <AssignModal sop={assignTarget} onClose={() => setAssignTarget(null)} onDone={() => { setAssignTarget(null); load() }} />
      )}
    </div>
  )
}
'''

# ─── ControlCenterPage ────────────────────────────────────────────────────────
CONTROL = '''\
/**
 * Control Center — Anti-Hardcore Rule Engine
 * Preview → Toggle → History → Undo.
 * Admin-only page (Founder/Tier 1).
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Sliders, Eye, ToggleLeft, ToggleRight, RotateCcw,
  RefreshCw, Loader2, AlertTriangle, Clock, Shield,
  ChevronDown, ChevronUp,
} from 'lucide-react'
import { controlCenterApi } from '@/lib/api'
import toast from 'react-hot-toast'

// ─── Tokens ───────────────────────────────────────────────────────────────────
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
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

function Section({ title, icon: Icon, color = 'text-orange-400', children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] overflow-hidden">
      <button className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/[0.03]" onClick={() => setOpen(o => !o)}>
        <div className={cn('flex items-center gap-2 text-sm font-semibold', color)}><Icon size={16} />{title}</div>
        {open ? <ChevronUp size={14} className="text-white/30" /> : <ChevronDown size={14} className="text-white/30" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Rule Row ─────────────────────────────────────────────────────────────────
function RuleRow({ rule, onToggle }) {
  const [previewing, setPreviewing] = useState(false)
  const [preview, setPreview] = useState(null)
  const [toggling, setToggling] = useState(false)
  const enabled = rule.enabled ?? rule.active ?? false

  async function doPreview() {
    setPreviewing(true)
    try {
      const res = await controlCenterApi.preview({ rule_id: rule.id, action: enabled ? 'disable' : 'enable' })
      setPreview(res.data)
    } catch { toast.error('Preview thất bại.') }
    finally { setPreviewing(false) }
  }

  async function doToggle() {
    setToggling(true)
    try {
      await controlCenterApi.toggle({ rule_id: rule.id, enabled: !enabled })
      toast.success(`Rule "${rule.name ?? rule.id}" ${!enabled ? 'bật' : 'tắt'} thành công!`)
      setPreview(null)
      onToggle()
    } catch { toast.error('Toggle thất bại.') }
    finally { setToggling(false) }
  }

  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className={cn('w-2 h-2 rounded-full mt-1.5 shrink-0', enabled ? 'bg-green-400' : 'bg-white/20')} />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-white/90">{rule.name ?? rule.id ?? 'Rule'}</div>
          {rule.description && <div className="text-xs text-white/40 mt-0.5">{rule.description}</div>}
          {rule.category && <span className="text-[10px] text-orange-400/70 mt-1 inline-block">{rule.category}</span>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={cn('text-[10px] px-2 py-0.5 rounded-full', enabled ? 'text-green-400 bg-green-500/10' : 'text-white/30 bg-white/5')}>
            {enabled ? 'BẬT' : 'TẮT'}
          </span>
        </div>
      </div>

      <div className="flex gap-2">
        <Tooltip text="Xem trước tác động của việc bật/tắt rule này." position="top" maxWidth={240}>
          <button onClick={doPreview} disabled={previewing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-white/[0.07] hover:bg-white/[0.12] text-white/60 disabled:opacity-50 transition-colors">
            {previewing ? <Loader2 size={11} className="animate-spin" /> : <Eye size={11} />} Preview
          </button>
        </Tooltip>
        <Tooltip text={enabled ? 'Tắt rule này.' : 'Bật rule này.'} position="top" maxWidth={160}>
          <button onClick={doToggle} disabled={toggling}
            className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs disabled:opacity-50 transition-colors',
              enabled ? 'bg-rose-600/20 hover:bg-rose-600/40 text-rose-300' : 'bg-green-600/20 hover:bg-green-600/40 text-green-300')}>
            {toggling ? <Loader2 size={11} className="animate-spin" /> : enabled ? <ToggleRight size={11} /> : <ToggleLeft size={11} />}
            {enabled ? 'Tắt' : 'Bật'}
          </button>
        </Tooltip>
      </div>

      <AnimatePresence>
        {preview && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs space-y-1">
              <div className="flex items-center gap-1.5 text-amber-400 font-semibold"><AlertTriangle size={12} /> Impact Preview</div>
              <div className="text-white/60 whitespace-pre-wrap">
                {typeof preview === 'string' ? preview : JSON.stringify(preview, null, 2)}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── History Row ──────────────────────────────────────────────────────────────
function HistoryRow({ entry, onUndo }) {
  const [undoing, setUndoing] = useState(false)
  const [confirmUndo, setConfirmUndo] = useState(false)

  async function doUndo() {
    setUndoing(true)
    try {
      await controlCenterApi.undo({ history_id: entry.id })
      toast.success('Đã hoàn tác!')
      onUndo()
    } catch { toast.error('Hoàn tác thất bại.') }
    finally { setUndoing(false); setConfirmUndo(false) }
  }

  return (
    <div className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-4 py-3 flex items-center gap-3">
      <Clock size={13} className="text-white/30 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-xs text-white/80 truncate">
          {entry.action ?? entry.rule_name ?? JSON.stringify(entry)}
        </div>
        {entry.created_at && (
          <div className="text-[10px] text-white/30 mt-0.5">{new Date(entry.created_at).toLocaleString('vi-VN')}</div>
        )}
      </div>
      {entry.can_undo !== false && (
        <Tooltip text="Hoàn tác thay đổi này." position="left" maxWidth={180}>
          <button onClick={() => setConfirmUndo(true)} disabled={undoing}
            className="flex items-center gap-1 px-2 py-1 rounded text-[10px] bg-white/[0.07] hover:bg-white/[0.12] text-white/50 disabled:opacity-50">
            {undoing ? <Loader2 size={10} className="animate-spin" /> : <RotateCcw size={10} />} Undo
          </button>
        </Tooltip>
      )}
      <AnimatePresence>
        {confirmUndo && (
          <ConfirmModal
            title="Hoàn tác thay đổi?"
            message="Hành động này sẽ đảo ngược thay đổi đã thực hiện trên rule."
            onConfirm={doUndo}
            onCancel={() => setConfirmUndo(false)}
            confirmLabel="Hoàn tác"
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ControlCenterPage() {
  const [rules, setRules] = useState([])
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState('rules')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [p, h] = await Promise.allSettled([
        controlCenterApi.preview({}),
        controlCenterApi.history(),
      ])
      if (p.status === 'fulfilled') {
        const d = p.value.data
        setRules(d?.rules ?? d?.preview?.rules ?? (Array.isArray(d) ? d : []))
      }
      if (h.status === 'fulfilled') {
        const d = h.value.data
        setHistory(d?.history ?? d?.logs ?? (Array.isArray(d) ? d : []))
      }
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  return (
    <div className="flex flex-col h-full">
      <div className="flex-shrink-0 px-6 pt-6 pb-4 border-b border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2">
              <Sliders size={22} className="text-orange-400" /> Control Center
            </h1>
            <p className="text-xs text-white/40 mt-1">Anti-hardcore rule engine · Preview · Toggle · Undo</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-400">
              <Shield size={12} /> Admin Only
            </div>
            <Tooltip text="Làm mới danh sách rules." position="bottom">
              <button onClick={load} disabled={loading} className={ICON_BTN}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-6 py-4 space-y-4">
        {/* Tabs */}
        <div className="flex gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 w-fit">
          {[
            { id: 'rules',   label: `Rules (${rules.length})`,     icon: Sliders },
            { id: 'history', label: `Lịch Sử (${history.length})`, icon: Clock },
          ].map(t => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <Tooltip key={t.id} text={t.label} position="bottom">
                <button onClick={() => setTab(t.id)}
                  className={cn('flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium transition-all',
                    active ? 'bg-orange-600 text-white' : 'text-white/50 hover:text-white/80')}>
                  <Icon size={12} /> {t.label}
                </button>
              </Tooltip>
            )
          })}
        </div>

        {loading ? (
          <div className="flex justify-center py-12"><Loader2 size={24} className="animate-spin text-white/30" /></div>
        ) : tab === 'rules' ? (
          rules.length === 0 ? (
            <div className="text-center py-8 text-white/25 text-sm">Không có rules. Backend chưa trả data.</div>
          ) : (
            <div className="space-y-3">{rules.map(r => <RuleRow key={r.id ?? r.name} rule={r} onToggle={load} />)}</div>
          )
        ) : (
          history.length === 0 ? (
            <div className="text-center py-8 text-white/25 text-sm">Chưa có lịch sử thay đổi.</div>
          ) : (
            <div className="space-y-2">{history.map((e, i) => <HistoryRow key={e.id ?? i} entry={e} onUndo={load} />)}</div>
          )
        )}
      </div>
    </div>
  )
}
'''

base = pathlib.Path(r'c:\Users\HIEU\Desktop\NOVIVO GENESIS\frontend\src\pages')
(base / 'SopPage.jsx').write_text(SOP, encoding='utf-8')
print('SopPage done', len(SOP.splitlines()), 'lines')
(base / 'ControlCenterPage.jsx').write_text(CONTROL, encoding='utf-8')
print('ControlCenterPage done', len(CONTROL.splitlines()), 'lines')
