import pathlib

# ─── EmployeeWorkflowPage ─────────────────────────────────────────────────────
EWF = '''\
/**
 * Workflow Nhân Viên — Module 24
 * Staff dashboard, today-task, streak, badges.
 * Admin: team, templates, behavior-insights.
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  UserCheck, Briefcase, Zap, Award, TrendingUp, Users,
  PlayCircle, CheckCircle2, Loader2, RefreshCw, Plus,
  Clock, ChevronDown, ChevronUp, Brain, Star,
} from 'lucide-react'
import { employeeApi } from '@/lib/api'
import toast from 'react-hot-toast'

// ─── Tokens ───────────────────────────────────────────────────────────────────
const ICON_BTN = 'p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-colors disabled:opacity-40'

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

function Section({ title, icon: Icon, color = 'text-emerald-400', children, defaultOpen = true }) {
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

// ─── Staff View ───────────────────────────────────────────────────────────────
function StaffView({ dashboard, todayTask, streak, badges, stats, onRefresh }) {
  const [startingId, setStartingId] = useState(null)

  async function doStart(assignId) {
    setStartingId(assignId)
    try {
      await employeeApi.startAssignment(assignId)
      toast.success('Đã bắt đầu công việc!')
      onRefresh()
    } catch { toast.error('Thất bại.') }
    finally { setStartingId(null) }
  }

  return (
    <div className="space-y-4">
      {/* Streak + badges */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 flex items-center gap-3">
          <Zap size={28} className="text-amber-400 shrink-0" />
          <div>
            <div className="text-2xl font-bold text-amber-400">{streak?.current_streak ?? 0}</div>
            <div className="text-xs text-white/40">Ngày liên tiếp</div>
          </div>
        </div>
        <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/10 p-4 flex items-center gap-3">
          <Award size={28} className="text-yellow-400 shrink-0" />
          <div>
            <div className="text-2xl font-bold text-yellow-400">{badges?.length ?? 0}</div>
            <div className="text-xs text-white/40">Huy hiệu</div>
          </div>
        </div>
      </div>

      {/* Badges */}
      {badges?.length > 0 && (
        <Section title="Huy Hiệu" icon={Award} color="text-yellow-400">
          <div className="flex flex-wrap gap-2">
            {badges.map((b, i) => (
              <Tooltip key={i} text={typeof b === 'string' ? b : b.description ?? ''} position="top">
                <span className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-yellow-500/15 text-yellow-300 border border-yellow-500/20 cursor-default">
                  <Star size={11} /> {typeof b === 'string' ? b : b.name ?? JSON.stringify(b)}
                </span>
              </Tooltip>
            ))}
          </div>
        </Section>
      )}

      {/* Today task */}
      {todayTask && (
        <Section title="Công Việc Hôm Nay" icon={Clock} color="text-blue-400">
          <div className="space-y-2">
            {(Array.isArray(todayTask) ? todayTask : [todayTask]).map((task, i) => (
              <div key={i} className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 flex items-center gap-3">
                <CheckCircle2 size={14} className="text-white/30 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-white/80 truncate">{task.title ?? task.task_name ?? JSON.stringify(task)}</div>
                  {task.status && <div className="text-[10px] text-white/30 mt-0.5">{task.status}</div>}
                </div>
                {(task.status === 'assigned' || !task.status) && (
                  <Tooltip text="Bắt đầu thực hiện công việc này." position="left" maxWidth={200}>
                    <button onClick={() => doStart(task.id)} disabled={startingId === task.id}
                      className="flex items-center gap-1 px-2 py-1 rounded text-[10px] bg-blue-600/20 hover:bg-blue-600/40 text-blue-300">
                      {startingId === task.id ? <Loader2 size={10} className="animate-spin" /> : <PlayCircle size={10} />}
                      Bắt đầu
                    </button>
                  </Tooltip>
                )}
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Stats */}
      {stats && (
        <Section title="Thống Kê Cá Nhân" icon={TrendingUp} color="text-emerald-400" defaultOpen={false}>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(stats).map(([k, v]) => typeof v !== 'object' && (
              <div key={k} className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-center">
                <div className="text-lg font-bold text-emerald-400">{v}</div>
                <div className="text-[10px] text-white/30">{k.replace(/_/g, ' ')}</div>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}

// ─── Admin View ───────────────────────────────────────────────────────────────
function AdminView({ team, insights, onRefresh }) {
  return (
    <div className="space-y-4">
      <Section title={`Đội Ngũ (${team?.length ?? 0} thành viên)`} icon={Users} color="text-purple-400">
        {!team?.length ? <div className="text-xs text-white/30">Chưa có dữ liệu đội ngũ.</div>
          : <div className="space-y-2">
            {team.map((member, i) => (
              <div key={i} className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 flex items-center gap-3">
                <div className="w-7 h-7 rounded-full bg-purple-500/20 flex items-center justify-center text-xs font-bold text-purple-400">
                  {(member.name ?? member.username ?? '?')[0].toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-white/80">{member.name ?? member.username ?? member.email ?? `User #${member.id}`}</div>
                  {member.role && <div className="text-[10px] text-white/30">{member.role}</div>}
                </div>
                {member.streak != null && <span className="flex items-center gap-1 text-[10px] text-amber-400"><Zap size={10} />{member.streak}</span>}
                {member.completed_tasks != null && <span className="text-[10px] text-green-400">{member.completed_tasks} done</span>}
              </div>
            ))}
          </div>}
      </Section>

      {insights && (
        <Section title="Phân Tích Hành Vi" icon={Brain} color="text-indigo-400">
          <div className="text-xs text-white/70 whitespace-pre-wrap">
            {typeof insights === 'string' ? insights : JSON.stringify(insights, null, 2)}
          </div>
        </Section>
      )}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function EmployeeWorkflowPage() {
  const [view, setView] = useState('staff')
  const [loading, setLoading] = useState(false)
  const [dashboard, setDashboard] = useState(null)
  const [todayTask, setTodayTask] = useState(null)
  const [streak, setStreak] = useState(null)
  const [badges, setBadges] = useState([])
  const [staffStats, setStaffStats] = useState(null)
  const [team, setTeam] = useState([])
  const [insights, setInsights] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      if (view === 'staff') {
        const [db, tt, st, bg, stats] = await Promise.allSettled([
          employeeApi.dashboard(),
          employeeApi.todayTask(),
          employeeApi.streak(),
          employeeApi.badges(),
          employeeApi.stats(),
        ])
        if (db.status === 'fulfilled') setDashboard(db.value.data)
        if (tt.status === 'fulfilled') setTodayTask(tt.value.data?.tasks ?? tt.value.data)
        if (st.status === 'fulfilled') setStreak(st.value.data)
        if (bg.status === 'fulfilled') setBadges(bg.value.data?.badges ?? bg.value.data ?? [])
        if (stats.status === 'fulfilled') setStaffStats(stats.value.data)
      } else {
        const [tm, ins] = await Promise.allSettled([
          employeeApi.team(),
          employeeApi.behaviorInsights(),
        ])
        if (tm.status === 'fulfilled') setTeam(tm.value.data?.team ?? tm.value.data ?? [])
        if (ins.status === 'fulfilled') setInsights(ins.value.data)
      }
    } finally { setLoading(false) }
  }, [view])

  useEffect(() => { load() }, [load])

  return (
    <div className="flex flex-col h-full">
      <div className="flex-shrink-0 px-6 pt-6 pb-4 border-b border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2">
              <UserCheck size={22} className="text-emerald-400" /> Workflow Nhân Viên — Module 24
            </h1>
            <p className="text-xs text-white/40 mt-1">Dashboard · Streak · Huy hiệu · Quản lý đội ngũ</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
              <Tooltip text="Xem dashboard nhân viên." position="bottom">
                <button onClick={() => setView('staff')} className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all', view === 'staff' ? 'bg-emerald-600 text-white' : 'text-white/50 hover:text-white/80')}>
                  <UserCheck size={11} /> Nhân Viên
                </button>
              </Tooltip>
              <Tooltip text="Xem quản lý đội ngũ (Admin)." position="bottom">
                <button onClick={() => setView('admin')} className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all', view === 'admin' ? 'bg-purple-600 text-white' : 'text-white/50 hover:text-white/80')}>
                  <Users size={11} /> Admin
                </button>
              </Tooltip>
            </div>
            <Tooltip text="Làm mới dữ liệu." position="bottom">
              <button onClick={load} disabled={loading} className={ICON_BTN}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-6 py-4">
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 size={24} className="animate-spin text-white/30" /></div>
        ) : view === 'staff' ? (
          <StaffView dashboard={dashboard} todayTask={todayTask} streak={streak} badges={badges} stats={staffStats} onRefresh={load} />
        ) : (
          <AdminView team={team} insights={insights} onRefresh={load} />
        )}
      </div>
    </div>
  )
}
'''

# ─── OpenSystemPage ───────────────────────────────────────────────────────────
OPENSYS = '''\
/**
 * Hệ Thống Mở — Module 16
 * External signals + AI-generated creative proposals.
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Rss, Lightbulb, Plus, Trash2, RefreshCw, Loader2, Sparkles,
  CheckCircle2, XCircle, Clock, Link2, Filter, ThumbsUp, ThumbsDown, Pause, AlertTriangle,
} from 'lucide-react'
import { openSystemApi, universeApi } from '@/lib/api'
import toast from 'react-hot-toast'

// ─── Tokens ───────────────────────────────────────────────────────────────────
const INPUT      = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors'
const SELECT     = `${INPUT} cursor-pointer`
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

const VERDICT_CFG = {
  PENDING:        { label: 'Chờ duyệt',      icon: Clock,         color: 'text-white/50',   bg: 'bg-white/5' },
  HAY:            { label: 'Hay!',             icon: ThumbsUp,      color: 'text-green-400',  bg: 'bg-green-500/10' },
  KHONG_HAY:      { label: 'Không hay',        icon: ThumbsDown,    color: 'text-rose-400',   bg: 'bg-rose-500/10' },
  CHUA_PHAI_LUC:  { label: 'Chưa phải lúc',   icon: Pause,         color: 'text-amber-400',  bg: 'bg-amber-500/10' },
}

function VerdictBadge({ verdict }) {
  const cfg = VERDICT_CFG[verdict] ?? VERDICT_CFG.PENDING
  const Icon = cfg.icon
  return <span className={cn('flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full', cfg.color, cfg.bg)}><Icon size={10} />{cfg.label}</span>
}

// ─── Signal Card ──────────────────────────────────────────────────────────────
function SignalCard({ signal, onDelete }) {
  const [deleting, setDeleting] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)

  async function doDelete() {
    setDeleting(true)
    try {
      await openSystemApi.deleteSignal(signal.id)
      toast.success('Đã xóa.')
      onDelete()
    } catch { toast.error('Xóa thất bại.') }
    finally { setDeleting(false); setConfirmDel(false) }
  }

  return (
    <div className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 flex items-start gap-3 hover:bg-white/[0.05] transition-colors">
      <Rss size={14} className="text-cyan-400 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-xs font-medium text-white/90 truncate">{signal.title ?? signal.content ?? 'Signal'}</div>
        {signal.source && <div className="text-[10px] text-white/30 mt-0.5">{signal.source}</div>}
        {signal.category && <span className="text-[10px] text-white/40 italic">{signal.category}</span>}
      </div>
      <Tooltip text="Xóa signal này." position="left">
        <button onClick={() => setConfirmDel(true)} disabled={deleting} className="text-white/20 hover:text-rose-400 transition-colors p-1">
          {deleting ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
        </button>
      </Tooltip>
      <AnimatePresence>
        {confirmDel && (
          <ConfirmModal
            title="Xóa signal này?"
            message={`Signal "${signal.title ?? signal.content}" sẽ bị xóa.`}
            onConfirm={doDelete}
            onCancel={() => setConfirmDel(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Proposal Card ────────────────────────────────────────────────────────────
function ProposalCard({ proposal, universes, onRefresh }) {
  const [judging, setJudging] = useState(false)

  async function judge(verdict) {
    setJudging(true)
    try {
      await openSystemApi.judgeProposal(proposal.id, { verdict })
      toast.success(`Đã đánh giá: ${VERDICT_CFG[verdict]?.label}`)
      onRefresh()
    } catch { toast.error('Đánh giá thất bại.') }
    finally { setJudging(false) }
  }

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1">
          <div className="text-sm font-semibold text-white/90">{proposal.title ?? 'Ý tưởng'}</div>
          {proposal.description && <div className="text-xs text-white/50 mt-1">{proposal.description}</div>}
        </div>
        <VerdictBadge verdict={proposal.verdict} />
      </div>
      {proposal.inspiration && (
        <div className="text-[10px] text-white/30 border-l-2 border-cyan-500/30 pl-2">
          Cảm hứng từ: {proposal.inspiration}
        </div>
      )}
      {proposal.verdict === 'PENDING' && (
        <div className="flex gap-2">
          <Tooltip text="Đánh giá ý tưởng này là hay." position="top">
            <button onClick={() => judge('HAY')} disabled={judging} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-green-600/30 hover:bg-green-600/50 text-green-300 disabled:opacity-50 transition-colors">
              <ThumbsUp size={12} /> Hay!
            </button>
          </Tooltip>
          <Tooltip text="Ý tưởng này không phù hợp." position="top">
            <button onClick={() => judge('KHONG_HAY')} disabled={judging} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-rose-600/30 hover:bg-rose-600/50 text-rose-300 disabled:opacity-50 transition-colors">
              <ThumbsDown size={12} /> Không hay
            </button>
          </Tooltip>
          <Tooltip text="Ý tưởng chưa phù hợp thời điểm này." position="top" maxWidth={200}>
            <button onClick={() => judge('CHUA_PHAI_LUC')} disabled={judging} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-amber-600/30 hover:bg-amber-600/50 text-amber-300 disabled:opacity-50 transition-colors">
              <Pause size={12} /> Chưa phải lúc
            </button>
          </Tooltip>
        </div>
      )}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function OpenSystemPage() {
  const [universes, setUniverses] = useState([])
  const [tab, setTab] = useState('proposals')
  const [signals, setSignals] = useState([])
  const [proposals, setProposals] = useState([])
  const [pendingCount, setPendingCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [filterVerdict, setFilterVerdict] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [newSignal, setNewSignal] = useState({ title: '', source: '', category: '', content: '' })
  const [addLoading, setAddLoading] = useState(false)

  useEffect(() => {
    universeApi.listUniverses({ status: 'active' }).then(r => {
      setUniverses(r.data?.universes ?? r.data ?? [])
    }).catch(() => {})
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [s, p, pc] = await Promise.allSettled([
        openSystemApi.listSignals(),
        openSystemApi.listProposals({ verdict: filterVerdict || undefined }),
        openSystemApi.pendingCount(),
      ])
      if (s.status === 'fulfilled') setSignals(s.value.data?.signals ?? s.value.data ?? [])
      if (p.status === 'fulfilled') setProposals(p.value.data?.proposals ?? p.value.data ?? [])
      if (pc.status === 'fulfilled') setPendingCount(pc.value.data?.count ?? 0)
    } finally { setLoading(false) }
  }, [filterVerdict])

  useEffect(() => { load() }, [load])

  async function doGenerate() {
    setGenerating(true)
    try {
      await openSystemApi.generate()
      toast.success('AI đang sinh ý tưởng sáng tạo…')
      setTimeout(load, 2000)
    } catch { toast.error('Sinh thất bại.') }
    finally { setGenerating(false) }
  }

  async function addSignal(e) {
    e.preventDefault()
    if (!newSignal.title.trim()) return toast.error('Cần nhập tiêu đề.')
    setAddLoading(true)
    try {
      await openSystemApi.addSignal(newSignal)
      toast.success('Đã thêm signal!')
      setNewSignal({ title: '', source: '', category: '', content: '' })
      setShowAdd(false)
      load()
    } catch { toast.error('Thêm thất bại.') }
    finally { setAddLoading(false) }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-shrink-0 px-6 pt-6 pb-4 border-b border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2">
              <Rss size={22} className="text-cyan-400" /> Hệ Thống Mở — Module 16
            </h1>
            <p className="text-xs text-white/40 mt-1">Tín hiệu bên ngoài · AI sinh ý tưởng · Founder duyệt</p>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip text="Làm mới dữ liệu." position="bottom">
              <button onClick={load} disabled={loading} className={ICON_BTN}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
            <Tooltip text="AI sinh ý tưởng sáng tạo mới từ các tín hiệu bên ngoài." position="bottom" maxWidth={240}>
              <button onClick={doGenerate} disabled={generating} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 text-xs text-cyan-300 transition-colors">
                {generating ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} AI Sinh Ý Tưởng
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-6 py-4 space-y-4">
        {/* Tab switcher */}
        <div className="flex gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 w-fit">
          {[
            { id: 'proposals', label: `Ý Tưởng AI${pendingCount > 0 ? ` (${pendingCount} chờ)` : ''}`, icon: Lightbulb },
            { id: 'signals',   label: `Tín Hiệu (${signals.length})`, icon: Rss },
          ].map(t => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <Tooltip key={t.id} text={t.label} position="bottom">
                <button onClick={() => setTab(t.id)}
                  className={cn('flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium transition-all',
                    active ? 'bg-cyan-600 text-white' : 'text-white/50 hover:text-white/80')}>
                  <Icon size={12} /> {t.label}
                </button>
              </Tooltip>
            )
          })}
        </div>

        {tab === 'proposals' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Filter size={12} className="text-white/30" />
              <Tooltip text="Lọc ý tưởng theo kết quả đánh giá." position="right" maxWidth={200}>
                <select className="w-40 px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-violet-500/50 transition-colors cursor-pointer" value={filterVerdict} onChange={e => setFilterVerdict(e.target.value)}>
                  <option value="">Tất cả</option>
                  {Object.keys(VERDICT_CFG).map(v => <option key={v} value={v}>{VERDICT_CFG[v].label}</option>)}
                </select>
              </Tooltip>
            </div>
            {loading ? <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-white/30" /></div>
              : proposals.length === 0 ? <div className="text-center py-8 text-white/25 text-xs">Chưa có ý tưởng. Nhấn "AI Sinh Ý Tưởng".</div>
              : <div className="space-y-3">{proposals.map(p => <ProposalCard key={p.id} proposal={p} universes={universes} onRefresh={load} />)}</div>}
          </div>
        )}

        {tab === 'signals' && (
          <div className="space-y-3">
            <Tooltip text="Thêm tín hiệu bên ngoài thủ công." position="right" maxWidth={200}>
              <button onClick={() => setShowAdd(p => !p)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/40 text-xs text-cyan-300 transition-colors">
                <Plus size={12} /> Thêm tín hiệu thủ công
              </button>
            </Tooltip>
            <AnimatePresence>
              {showAdd && (
                <motion.form onSubmit={addSignal} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input className={INPUT + ' text-xs'} placeholder="Tiêu đề *" value={newSignal.title} onChange={e => setNewSignal(p => ({ ...p, title: e.target.value }))} />
                    <input className={INPUT + ' text-xs'} placeholder="Nguồn" value={newSignal.source} onChange={e => setNewSignal(p => ({ ...p, source: e.target.value }))} />
                  </div>
                  <input className={INPUT + ' text-xs'} placeholder="Danh mục" value={newSignal.category} onChange={e => setNewSignal(p => ({ ...p, category: e.target.value }))} />
                  <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder="Nội dung chi tiết..." value={newSignal.content} onChange={e => setNewSignal(p => ({ ...p, content: e.target.value }))} />
                  <div className="flex gap-2">
                    <Tooltip text="Lưu tín hiệu mới." position="top">
                      <button type="submit" disabled={addLoading} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-cyan-600/30 hover:bg-cyan-600/50 text-cyan-300 disabled:opacity-50">
                        {addLoading ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />} Thêm
                      </button>
                    </Tooltip>
                    <button type="button" onClick={() => setShowAdd(false)} className={BTN_GHOST + ' text-xs py-1.5'}>Huỷ</button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
            {loading ? <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-white/30" /></div>
              : signals.length === 0 ? <div className="text-center py-8 text-white/25 text-xs">Chưa có tín hiệu nào.</div>
              : <div className="space-y-2">{signals.map(s => <SignalCard key={s.id} signal={s} onDelete={load} />)}</div>}
          </div>
        )}
      </div>
    </div>
  )
}
'''

base = pathlib.Path(r'c:\Users\HIEU\Desktop\NOVIVO GENESIS\frontend\src\pages')
(base / 'EmployeeWorkflowPage.jsx').write_text(EWF, encoding='utf-8')
print('EmployeeWorkflowPage done', len(EWF.splitlines()), 'lines')
(base / 'OpenSystemPage.jsx').write_text(OPENSYS, encoding='utf-8')
print('OpenSystemPage done', len(OPENSYS.splitlines()), 'lines')
