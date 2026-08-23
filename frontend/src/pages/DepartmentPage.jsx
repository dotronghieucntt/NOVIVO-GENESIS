/**
 * Phòng Ban AI — Multi-Persona AI Department
 * 6 personas: Trend Spotter → Research Analyst → Senior Writer → QC
 *             → Content Manager → Creative Director (khi cần)
 *
 * 4 Tabs:
 *  1. Sessions        — Lịch sử phiên, xem output từng persona, chạy phiên mới
 *  2. Trend Alerts    — Cảnh báo xu hướng, scan thủ công
 *  3. Personas        — Chi tiết từng vai trò AI trong phòng ban
 *  4. Live Monitor    — Theo dõi phiên đang chạy real-time
 */
import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Bot, Play, RefreshCw, Loader2, Users, TrendingUp, ChevronDown,
  ChevronRight, Clock, Zap, BarChart2, AlertTriangle, CheckCircle2,
  XCircle, Search, Radar, Cpu, FileText, UserCheck, Flame,
  Sparkles, Info, Eye, Code2, Copy, CheckCheck, Star, Timer,
  X, Shield, Crown, Megaphone, Filter, Activity,
} from 'lucide-react'
import { departmentApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, SELECT, BTN_PRIMARY, BTN_GHOST } from '@/lib/uiTokens'

// ─── Persona config ───────────────────────────────────────────────────────────
const PERSONA_CFG = {
  trend_spotter:    { label: 'Trend Spotter',     icon: Radar,      color: 'text-orange-400',  bg: 'bg-orange-500/10',  border: 'border-orange-500/30',  step: 1 },
  research_analyst: { label: 'Research Analyst',  icon: Search,     color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/30',    step: 2 },
  senior_writer:    { label: 'Senior Writer',     icon: FileText,   color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', step: 3 },
  qc:               { label: 'QC & Checklist',    icon: Shield,     color: 'text-red-400',     bg: 'bg-red-500/10',     border: 'border-red-500/30',     step: 4 },
  content_manager:  { label: 'Content Manager',   icon: Megaphone,  color: 'text-violet-400',  bg: 'bg-violet-500/10',  border: 'border-violet-500/30',  step: 5 },
  creative_director:{ label: 'Creative Director', icon: Crown,      color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-amber-500/30',   step: 6 },
}

const SESSION_STATUS_CFG = {
  running:   { label: 'Đang chạy',   color: 'text-blue-400',   bg: 'bg-blue-500/15',   border: 'border-blue-500/30',   dot: 'bg-blue-400 animate-pulse' },
  escalated: { label: 'Escalated',   color: 'text-amber-400',  bg: 'bg-amber-500/15',  border: 'border-amber-500/30',  dot: 'bg-amber-400' },
  done:      { label: 'Hoàn thành',  color: 'text-green-400',  bg: 'bg-green-500/15',  border: 'border-green-500/30',  dot: 'bg-green-400' },
  failed:    { label: 'Thất bại',    color: 'text-red-400',    bg: 'bg-red-500/15',    border: 'border-red-500/30',    dot: 'bg-red-400' },
}

const TABS = [
  { id: 'sessions',  label: 'Sessions',       icon: Bot,        tooltip: 'Lịch sử các phiên làm việc của phòng ban — xem output từng persona, trạng thái và kết quả' },
  { id: 'trends',    label: 'Trend Alerts',   icon: TrendingUp, tooltip: 'Danh sách cảnh báo xu hướng từ Trend Spotter — scan thủ công hoặc xem tất cả alerts' },
  { id: 'personas',  label: 'Personas',       icon: Users,      tooltip: 'Hồ sơ chi tiết 6 vai trò AI trong phòng ban — tính cách, nhiệm vụ, khi nào dùng' },
  { id: 'monitor',   label: 'Live Monitor',   icon: Activity,   tooltip: 'Theo dõi phiên đang chạy hoặc phiên mới nhất theo thời gian thực' },
]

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
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-amber-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-amber-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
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

// ─── Copy button ──────────────────────────────────────────────────────────────
function CopyBtn({ text, tooltip = 'Sao chép nội dung' }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <Tooltip text={tooltip}>
      <button
        onClick={copy}
        className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-600 hover:text-gray-300 transition-colors"
      >
        {copied ? <CheckCheck size={12} className="text-green-400" /> : <Copy size={12} />}
      </button>
    </Tooltip>
  )
}

// ─── Token badge ──────────────────────────────────────────────────────────────
function TokenBadge({ input = 0, output = 0 }) {
  return (
    <Tooltip text={`Input: ${input.toLocaleString()} tokens | Output: ${output.toLocaleString()} tokens`} maxWidth={220}>
      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gray-800/60 border border-gray-700 text-[10px] text-gray-500 cursor-help">
        <Cpu size={9} />
        {(input + output).toLocaleString()}t
      </div>
    </Tooltip>
  )
}

// ─── Workflow step diagram ─────────────────────────────────────────────────────
function WorkflowDiagram({ tasks = [], session }) {
  const steps = [
    { role: 'trend_spotter',    label: 'Trend', step: 1 },
    { role: 'research_analyst', label: 'Research', step: 2 },
    { role: 'senior_writer',    label: 'Draft', step: 3 },
    { role: 'qc',               label: 'QC', step: 4 },
    { role: 'content_manager',  label: 'Brief', step: 5 },
    { role: 'creative_director',label: 'Director', step: 6 },
  ]
  const taskByRole = {}
  tasks.forEach(t => { taskByRole[t.persona_role] = t })
  const needsDirector = session?.escalated_to_director

  return (
    <div className="flex items-center gap-1 overflow-x-auto">
      {steps.map((s, idx) => {
        const task = taskByRole[s.role]
        const cfg  = PERSONA_CFG[s.role]
        const isDirector = s.role === 'creative_director'
        if (isDirector && !needsDirector && !task) {
          // show as optional/dimmed
          return (
            <div key={s.role} className="flex items-center gap-1 shrink-0">
              <div className="h-px w-4 bg-gray-800" />
              <Tooltip text="Creative Director — chỉ được gọi khi cần escalate (tập đặc biệt hoặc force)" maxWidth={220}>
                <div className="flex flex-col items-center gap-0.5 opacity-25">
                  <div className={`w-7 h-7 rounded-lg ${cfg.bg} border ${cfg.border} flex items-center justify-center`}>
                    <cfg.icon size={11} className={cfg.color} />
                  </div>
                  <span className="text-[9px] text-gray-700">{s.label}</span>
                </div>
              </Tooltip>
            </div>
          )
        }
        return (
          <div key={s.role} className="flex items-center gap-1 shrink-0">
            {idx > 0 && <div className={`h-px w-4 ${task?.status === 'done' ? 'bg-green-500/40' : 'bg-gray-800'}`} />}
            <Tooltip text={`${cfg.label} — ${task ? (task.status === 'done' ? `Hoàn thành (${task.duration_ms ? (task.duration_ms/1000).toFixed(1) + 's' : '?'})` : task.status === 'running' ? 'Đang chạy...' : task.status === 'failed' ? 'Thất bại' : 'Chờ') : 'Chưa bắt đầu'}`} maxWidth={220}>
              <div className="flex flex-col items-center gap-0.5 cursor-help">
                <div className={`w-7 h-7 rounded-lg border flex items-center justify-center relative ${
                  task?.status === 'done'    ? `${cfg.bg} ${cfg.border}` :
                  task?.status === 'running' ? 'bg-blue-500/20 border-blue-500/50' :
                  task?.status === 'failed'  ? 'bg-red-500/10 border-red-500/30' :
                  'bg-gray-800/60 border-gray-700'
                }`}>
                  {task?.status === 'running' ? (
                    <Loader2 size={11} className="animate-spin text-blue-400" />
                  ) : task?.status === 'done' ? (
                    <cfg.icon size={11} className={cfg.color} />
                  ) : task?.status === 'failed' ? (
                    <XCircle size={11} className="text-red-400" />
                  ) : (
                    <cfg.icon size={11} className="text-gray-600" />
                  )}
                </div>
                <span className={`text-[9px] ${task?.status === 'done' ? 'text-gray-400' : 'text-gray-700'}`}>{s.label}</span>
              </div>
            </Tooltip>
          </div>
        )
      })}
    </div>
  )
}

// ─── Persona output panel ─────────────────────────────────────────────────────
function PersonaOutputPanel({ sessionDetail }) {
  const [openKey, setOpenKey] = useState(null)
  const outputs = [
    { key: 'trend_report',    role: 'trend_spotter',    label: 'Trend Report' },
    { key: 'research_report', role: 'research_analyst',  label: 'Research Report' },
    { key: 'writer_draft',    role: 'senior_writer',     label: 'Writer Draft' },
    { key: 'qc_result',       role: 'qc',                label: 'QC Result' },
    { key: 'creative_brief',  role: 'content_manager',   label: 'Creative Brief (Final)' },
    { key: 'director_notes',  role: 'creative_director', label: 'Director Notes' },
  ]
  return (
    <div className="space-y-1.5">
      {outputs.map(({ key, role, label }) => {
        const content = sessionDetail?.[key]
        if (!content) return null
        const cfg    = PERSONA_CFG[role]
        const isOpen = openKey === key
        let displayContent = content
        try { const parsed = JSON.parse(content); displayContent = JSON.stringify(parsed, null, 2) } catch {}
        return (
          <div key={key} className={`rounded-xl border overflow-hidden ${cfg.border} ${cfg.bg}`}>
            <button
              onClick={() => setOpenKey(isOpen ? null : key)}
              className="w-full flex items-center justify-between px-3 py-3"
            >
              <div className="flex flex-row items-center gap-2 min-w-0 flex-1 mr-2">
                <cfg.icon size={12} className={`${cfg.color} shrink-0`} />
                <span className={`text-xs font-semibold ${cfg.color} truncate min-w-0`}>{label}</span>
                <span className="text-[10px] text-gray-600 shrink-0">
                  {typeof displayContent === 'string' ? displayContent.length.toLocaleString() : 0} ký tự
                </span>
              </div>
              {isOpen ? <ChevronDown size={12} className="text-gray-600 shrink-0" /> : <ChevronRight size={12} className="text-gray-600 shrink-0" />}
            </button>
            <AnimatePresence>
              {isOpen && (
                <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                  <div className="px-3 pb-3 relative">
                    <div className="bg-gray-950 rounded-xl p-3 font-mono text-[11px] text-gray-300 overflow-auto max-h-72 border border-gray-800 leading-relaxed">
                      <div className="flex justify-end mb-1.5">
                        <CopyBtn text={typeof displayContent === 'string' ? displayContent : JSON.stringify(displayContent)} tooltip="Sao chép output này" />
                      </div>
                      <pre className="whitespace-pre-wrap">{typeof displayContent === 'string' ? displayContent : JSON.stringify(displayContent, null, 2)}</pre>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}

// ─── Task timeline ─────────────────────────────────────────────────────────────
function TaskTimeline({ tasks = [] }) {
  const [openId, setOpenId] = useState(null)
  if (!tasks.length) return <p className="text-xs text-gray-700 py-2 text-center">Chưa có task nào trong phiên này.</p>
  const sorted = [...tasks].sort((a, b) => (a.id || 0) - (b.id || 0))
  return (
    <div className="space-y-1.5">
      {sorted.map((t) => {
        const cfg    = PERSONA_CFG[t.persona_role] || PERSONA_CFG.content_manager
        const isOpen = openId === t.id
        const dur    = t.duration_ms ? `${(t.duration_ms / 1000).toFixed(1)}s` : '?'
        const StatusIcon = t.status === 'done' ? CheckCircle2 : t.status === 'failed' ? XCircle : t.status === 'running' ? Loader2 : Clock
        const statusColor = t.status === 'done' ? 'text-green-400' : t.status === 'failed' ? 'text-red-400' : t.status === 'running' ? 'text-blue-400' : 'text-gray-600'
        return (
          <div key={t.id} className="rounded-xl border border-gray-800 bg-gray-900/50 overflow-hidden">
            <button
              onClick={() => setOpenId(isOpen ? null : t.id)}
              className="w-full flex items-center gap-2.5 px-3 py-2.5"
            >
              <StatusIcon size={12} className={`${statusColor} shrink-0 ${t.status === 'running' ? 'animate-spin' : ''}`} />
              <cfg.icon size={12} className={`${cfg.color} shrink-0`} />
              <div className="flex-1 min-w-0 text-left">
                <p className="text-xs text-gray-300 truncate">{t.task_name}</p>
                <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mt-0.5">
                  <span className={`text-[10px] font-medium ${cfg.color}`}>{cfg.label}</span>
                  <span className="text-[10px] text-gray-700">·</span>
                  <span className="text-[10px] text-gray-600">{dur}</span>
                </div>
              </div>
              <TokenBadge input={t.input_tokens || 0} output={t.output_tokens || 0} />
              {isOpen ? <ChevronDown size={11} className="text-gray-600 shrink-0" /> : <ChevronRight size={11} className="text-gray-600 shrink-0" />}
            </button>
            <AnimatePresence>
              {isOpen && t.output_text && (
                <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                  <div className="px-3 pb-3 border-t border-gray-800/50">
                    <div className="flex justify-end mt-2 mb-1">
                      <CopyBtn text={t.output_text} tooltip="Sao chép output task" />
                    </div>
                    <pre className="text-[11px] text-gray-400 whitespace-pre-wrap bg-gray-950 rounded-xl p-3 border border-gray-800 overflow-auto max-h-56 leading-relaxed font-mono">
                      {t.output_text}
                    </pre>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}

// ─── Session Card ─────────────────────────────────────────────────────────────
function SessionCard({ session, universes }) {
  const [open, setOpen]       = useState(false)
  const [detail, setDetail]   = useState(null)
  const [tasks, setTasks]     = useState([])
  const [loadingD, setLoadD]  = useState(false)
  const [viewMode, setViewMode] = useState('outputs') // 'outputs' | 'tasks'

  const cfg  = SESSION_STATUS_CFG[session.status] || SESSION_STATUS_CFG.running
  const uName = universes.find(u => String(u.id) === String(session.universe_id))?.name ?? `Universe #${session.universe_id}`
  const duration = session.started_at && session.completed_at
    ? Math.round((new Date(session.completed_at) - new Date(session.started_at)) / 1000)
    : null

  const loadDetail = async () => {
    if (detail) return
    setLoadD(true)
    try {
      const [d, t] = await Promise.allSettled([
        departmentApi.getSession(session.id),
        departmentApi.sessionTasks(session.id),
      ])
      if (d.status === 'fulfilled') setDetail(d.value.data)
      if (t.status === 'fulfilled') setTasks(t.value.data?.tasks ?? t.value.data ?? [])
    } catch {} finally { setLoadD(false) }
  }

  const handleOpen = () => {
    const next = !open
    setOpen(next)
    if (next) loadDetail()
  }

  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900/50 overflow-hidden">
      {/* Card header */}
      <button
        onClick={handleOpen}
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-800/30 transition-colors"
      >
        <div className={`w-2 h-2 rounded-full shrink-0 ${cfg.dot}`} />
        <div className="flex-1 min-w-0 text-left">
          <div className="flex flex-row flex-wrap items-center gap-1.5">
            <p className="text-sm font-medium text-white truncate min-w-0">{uName}</p>
            <span className={`text-[10px] px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.color} border ${cfg.border} shrink-0`}>
              {cfg.label}
            </span>
            {session.escalated_to_director && (
              <Tooltip text="Phiên này đã được escalate lên Creative Director để phê duyệt" maxWidth={220}>
                <Crown size={11} className="text-amber-400 shrink-0" />
              </Tooltip>
            )}
          </div>
          <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1">
            {session.session_date && (
              <span className="text-[10px] text-gray-500 flex items-center gap-1">
                <Clock size={9} /> {session.session_date}
              </span>
            )}
            {duration !== null && (
              <Tooltip text={`Tổng thời gian chạy: ${duration}s`} maxWidth={200}>
                <span className="text-[10px] text-gray-500 flex items-center gap-1 cursor-help">
                  <Timer size={9} /> {duration}s
                </span>
              </Tooltip>
            )}
            {(session.total_input_tokens > 0 || session.total_output_tokens > 0) && (
              <TokenBadge input={session.total_input_tokens || 0} output={session.total_output_tokens || 0} />
            )}
            {session.episode_id_created && (
              <Tooltip text={`Tập Episode #${session.episode_id_created} đã được tạo từ phiên này`} maxWidth={220}>
                <span className="text-[10px] text-green-400 flex items-center gap-1 cursor-help">
                  <CheckCircle2 size={9} /> Ep #{session.episode_id_created}
                </span>
              </Tooltip>
            )}
          </div>
        </div>
        {open ? <ChevronDown size={13} className="text-gray-600 shrink-0" /> : <ChevronRight size={13} className="text-gray-600 shrink-0" />}
      </button>

      {/* Expanded content */}
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 py-4 border-t border-gray-800/50 space-y-3">
              {loadingD ? (
                <div className="flex justify-center py-4"><Loader2 size={16} className="animate-spin text-gray-600" /></div>
              ) : (
                <>
                  {/* Workflow diagram */}
                  <div className="p-3 bg-gray-900 rounded-xl border border-gray-800">
                    <p className="text-[10px] text-gray-600 uppercase tracking-wider mb-2.5">Workflow Trạng Thái</p>
                    <WorkflowDiagram tasks={tasks} session={session} />
                  </div>

                  {/* Error msg */}
                  {session.error_msg && (
                    <div className="flex items-start gap-2 sm:gap-3 md:gap-4 p-3 rounded-xl bg-red-500/8 border border-red-500/25">
                      <XCircle size={13} className="text-red-400 shrink-0 mt-0.5" />
                      <p className="text-xs text-red-300 min-w-0 break-words">{session.error_msg}</p>
                    </div>
                  )}

                  {/* View mode toggle */}
                  <div className="flex gap-1 bg-gray-950 rounded-xl p-1 border border-gray-800">
                    <Tooltip text="Xem output tổng hợp của từng persona (trend_report, writer_draft, qc_result...)" position="bottom" maxWidth={260}>
                      <button
                        onClick={() => setViewMode('outputs')}
                        className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${viewMode === 'outputs' ? 'bg-violet-600/20 text-violet-300' : 'text-gray-500 hover:text-gray-300'}`}
                      >
                        Outputs Persona
                      </button>
                    </Tooltip>
                    <Tooltip text="Xem log từng task cụ thể — thời gian, tokens, output thô của từng bước" position="bottom" maxWidth={260}>
                      <button
                        onClick={() => setViewMode('tasks')}
                        className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${viewMode === 'tasks' ? 'bg-violet-600/20 text-violet-300' : 'text-gray-500 hover:text-gray-300'}`}
                      >
                        Task Log ({tasks.length})
                      </button>
                    </Tooltip>
                  </div>

                  {/* Content */}
                  {viewMode === 'outputs' ? (
                    detail
                      ? <PersonaOutputPanel sessionDetail={detail} />
                      : <p className="text-xs text-gray-700 text-center py-3">Chưa có output. Phiên có thể vẫn đang chạy.</p>
                  ) : (
                    <TaskTimeline tasks={tasks} />
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Run Session Panel ─────────────────────────────────────────────────────────
function RunSessionPanel({ universes, uid, setUid, onSuccess }) {
  const { user }                          = useAuth()
  const isAdmin                           = user?.role === 'admin'
  const [forceEscalate, setForceEscalate] = useState(false)
  const [running, setRunning]             = useState(false)
  const [showConfirm, setShowConfirm]     = useState(false)

  const doRun = async () => {
    if (!uid) { toast.error('Chọn Universe trước'); return }
    setRunning(true); setShowConfirm(false)
    try {
      await departmentApi.run(uid, { force_escalate: forceEscalate })
      const uName = universes.find(u => String(u.id) === String(uid))?.name ?? uid
      toast.success(`Phòng ban đang làm việc cho "${uName}"…`, { duration: 5000 })
      setTimeout(onSuccess, 3000)
    } catch (e) { toast.error(e?.response?.data?.detail || 'Chạy phiên thất bại — kiểm tra backend') }
    finally { setRunning(false) }
  }

  return (
    <div className="p-4 rounded-2xl bg-violet-500/8 border border-violet-500/25 space-y-3">
      <div className="flex flex-row items-center gap-2">
        <Sparkles size={14} className="text-violet-400" />
        <span className="text-sm font-semibold text-gray-200">Chạy Phiên Mới</span>
        <Tooltip text="Khởi động toàn bộ workflow phòng ban: Trend Spotter → Research Analyst → Senior Writer → QC → Content Manager → (Creative Director nếu cần). AI sẽ tạo Episode sau khi hoàn thành." maxWidth={320}>
          <Info size={11} className="text-gray-700 cursor-help" />
        </Tooltip>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <div>
          <label className="block text-xs text-gray-600 mb-1.5">Universe</label>
          <Tooltip text="Chọn Universe để phòng ban phân tích và tạo nội dung cho" position="bottom" maxWidth={220} className="w-full">
            <select
              value={uid}
              onChange={e => setUid(e.target.value)}
              className={SELECT}
            >
              <option value="" style={{ background: '#030712' }}>-- Chọn universe --</option>
              {universes.map(u => <option key={u.id} value={String(u.id)} style={{ background: '#030712' }}>{u.name}</option>)}
            </select>
          </Tooltip>
        </div>
        <div>
          <label className="block text-xs text-gray-600 mb-1.5">Tuỳ chọn</label>
          <Tooltip text="Force Escalate: bắt buộc gọi Creative Director dù không phải tập mốc — tốn thêm thời gian và tokens nhưng output có chiều sâu chiến lược cao hơn." position="bottom" maxWidth={300}>
            <label className="flex items-center gap-2 sm:gap-3 md:gap-4 px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl cursor-pointer hover:border-amber-500/40 transition-colors">
              <input
                type="checkbox"
                checked={forceEscalate}
                onChange={e => setForceEscalate(e.target.checked)}
                className="accent-amber-500"
              />
              <span className="text-xs text-gray-400">Force Creative Director</span>
              <Crown size={11} className={forceEscalate ? 'text-amber-400' : 'text-gray-700'} />
            </label>
          </Tooltip>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-[11px] text-gray-700 leading-relaxed">
          {forceEscalate
            ? '⚠️ Creative Director sẽ được gọi bất kể tập nào'
            : 'Creative Director chỉ được gọi cho tập mốc hoặc khi QC escalate'
          }
        </p>
        {isAdmin && (
          <Tooltip text={uid ? `Chạy full workflow AI cho "${universes.find(u => String(u.id) === uid)?.name ?? uid}"` : 'Chọn Universe trước'} position="top" maxWidth={260} className="w-full sm:w-auto">
            <button
              onClick={() => setShowConfirm(true)}
              disabled={running || !uid}
              className={`${BTN_PRIMARY} w-full sm:w-auto shrink-0`}
            >
              {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              {running ? 'Đang khởi động...' : 'Chạy AI Session'}
            </button>
          </Tooltip>
        )}
      </div>

      <AnimatePresence>
        {showConfirm && (
          <ConfirmModal
            title="Chạy phiên AI?"
            message={`Phòng ban sẽ làm việc cho "${universes.find(u => String(u.id) === uid)?.name ?? uid}". Workflow gồm 5-6 bước AI, mất khoảng 2-5 phút. Xác nhận chạy?`}
            confirmLabel="Chạy ngay"
            danger={false}
            onConfirm={doRun}
            onCancel={() => setShowConfirm(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Sessions Tab ─────────────────────────────────────────────────────────────
function SessionsTab({ sessions, loading, onRefresh, universes }) {
  const [uid, setUid] = useState('')
  const [filter, setFilter] = useState('all') // all|running|done|failed

  const filtered = sessions
    .filter(s => !uid || String(s.universe_id) === uid)
    .filter(s => filter === 'all' || s.status === filter)

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      <RunSessionPanel universes={universes} uid={uid} setUid={setUid} onSuccess={onRefresh} />

      {/* Filter bar */}
      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
        <Tooltip text="Lọc theo Universe" position="bottom" maxWidth={180}>
          <select
            value={uid}
            onChange={e => setUid(e.target.value)}
            className="px-3 py-1.5 bg-gray-900 border border-gray-700 rounded-xl text-xs text-gray-300 focus:outline-none focus:border-violet-500/50 cursor-pointer w-full sm:w-auto"
          >
            <option value="" style={{ background: '#030712' }}>Tất cả Universe</option>
            {universes.map(u => <option key={u.id} value={String(u.id)} style={{ background: '#030712' }}>{u.name}</option>)}
          </select>
        </Tooltip>
        {['all', 'running', 'done', 'failed', 'escalated'].map(f => {
          const cfg = f !== 'all' ? SESSION_STATUS_CFG[f] : null
          return (
            <Tooltip key={f} text={f === 'all' ? 'Xem tất cả phiên' : `Lọc phiên trạng thái: ${cfg?.label}`} position="bottom" maxWidth={200}>
              <button
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${filter === f ? (cfg ? `${cfg.bg} ${cfg.color} border ${cfg.border}` : 'bg-violet-600/20 text-violet-300 border border-violet-500/30') : 'text-gray-600 hover:text-gray-300 border border-gray-800'}`}
              >
                {f === 'all' ? 'Tất cả' : cfg?.label}
              </button>
            </Tooltip>
          )
        })}
        <div className="ml-auto">
          <Tooltip text="Tải lại danh sách phiên" position="bottom">
            <button onClick={onRefresh} disabled={loading} className={BTN_GHOST}>
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              Làm mới
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Session list */}
      {loading && !sessions.length ? (
        <div className="flex justify-center py-8"><Loader2 size={24} className="animate-spin text-gray-600" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-gray-700">
          <Bot size={36} className="mx-auto mb-3 opacity-20" />
          <p className="text-sm">{sessions.length === 0 ? 'Chưa có phiên nào — nhấn "Chạy AI Session" để bắt đầu.' : 'Không có phiên nào khớp với bộ lọc.'}</p>
        </div>
      ) : (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          {filtered.map(s => <SessionCard key={s.id} session={s} universes={universes} />)}
        </div>
      )}
    </div>
  )
}

// ─── Trend Alerts Tab ─────────────────────────────────────────────────────────
function TrendsTab({ universes }) {
  const { user }                  = useAuth()
  const isAdmin                   = user?.role === 'admin'
  const [alerts, setAlerts]       = useState([])
  const [loading, setLoading]     = useState(false)
  const [scanning, setScanning]   = useState(false)
  const [uid, setUid]             = useState('')
  const [minScore, setMinScore]   = useState(5)

  const load = async () => {
    setLoading(true)
    try {
      // departmentApi.trends()/universeTrends() không nhận params lọc theo score
      // (xem lib/api.js) — lọc min_score ở phía client để dropdown "Score tối thiểu"
      // thực sự có tác dụng thay vì luôn hiển thị nguyên danh sách server trả về.
      const endpoint = uid ? departmentApi.universeTrends(uid) : departmentApi.trends()
      const r = await endpoint
      const data = r.data
      let list = data?.alerts ?? data ?? []
      if (minScore > 0) list = list.filter(a => (a.opportunity_score ?? 0) >= minScore)
      setAlerts(list)
    } catch { toast.error('Không tải được trend alerts') }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, [uid, minScore])

  const scanAll = async () => {
    setScanning(true)
    try {
      await departmentApi.scanTrends()
      toast.success('Đang quét xu hướng toàn bộ universes — kết quả sẽ có trong vài phút', { duration: 5000 })
      setTimeout(load, 4000)
    } catch { toast.error('Scan thất bại') }
    finally { setScanning(false) }
  }

  const scanOne = async () => {
    if (!uid) { toast.error('Chọn Universe trước'); return }
    setScanning(true)
    try {
      await departmentApi.scanUniverseTrends(uid)
      const uName = universes.find(u => String(u.id) === uid)?.name ?? uid
      toast.success(`Đã quét xu hướng cho "${uName}"`, { duration: 5000 })
      setTimeout(load, 4000)
    } catch (e) {
      // scan/{universe_id} chạy đồng bộ (web search + AI) — timeout phía client
      // không có nghĩa là backend thất bại, có thể vẫn đang chạy xong.
      if (e?.code === 'ECONNABORTED' || /timeout/i.test(e?.message || '')) {
        toast('⏳ Hết thời gian chờ — có thể vẫn đang quét ở backend. Đợi rồi bấm Làm mới.', { duration: 8000 })
      } else {
        toast.error('Scan thất bại')
      }
    }
    finally { setScanning(false) }
  }

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {/* Controls */}
      <div className="p-4 rounded-2xl bg-gray-900 border border-gray-800 space-y-3">
        <div className="flex flex-row items-center gap-2">
          <Radar size={14} className="text-orange-400" />
          <span className="text-sm font-semibold text-gray-200">Trend Radar</span>
          <Tooltip text="Trend Spotter tự động chạy mỗi phiên. Bạn cũng có thể scan thủ công bất kỳ lúc nào." maxWidth={280}>
            <Info size={11} className="text-gray-700 cursor-help" />
          </Tooltip>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
          <div>
            <label className="block text-xs text-gray-600 mb-1.5">Universe</label>
            <Tooltip text="Lọc xu hướng theo Universe cụ thể. Để trống để xem tất cả." position="bottom" maxWidth={240} className="w-full">
              <select
                value={uid}
                onChange={e => setUid(e.target.value)}
                className={SELECT}
              >
                <option value="" style={{ background: '#030712' }}>Tất cả Universe</option>
                {universes.map(u => <option key={u.id} value={String(u.id)} style={{ background: '#030712' }}>{u.name}</option>)}
              </select>
            </Tooltip>
          </div>
          <div>
            <label className="block text-xs text-gray-600 mb-1.5">Score tối thiểu</label>
            <Tooltip text="Opportunity score 0-10: mức độ phù hợp của xu hướng với Universe. 5+ = đáng quan tâm, 8+ = cơ hội tốt." position="bottom" maxWidth={280} className="w-full">
              <select
                value={minScore}
                onChange={e => setMinScore(Number(e.target.value))}
                className={SELECT}
              >
                {[0, 3, 5, 7, 8, 9].map(v => <option key={v} value={v} style={{ background: '#030712' }}>Score ≥ {v}</option>)}
              </select>
            </Tooltip>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 sm:gap-3 md:gap-4 pt-1">
          {isAdmin && (
          <>
          <Tooltip text="Quét xu hướng mới nhất cho Universe đang chọn (một Universe). Nếu chưa chọn Universe, hãy chọn trước." position="top" maxWidth={280} className="w-full sm:w-auto">
            <button
              onClick={scanOne}
              disabled={scanning || !uid}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs min-h-[40px] sm:min-h-[44px] font-medium bg-orange-500/15 hover:bg-orange-500/25 text-orange-400 border border-orange-500/30 transition-all disabled:opacity-40"
            >
              {scanning ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />}
              Scan Universe này
            </button>
          </Tooltip>
          <Tooltip text="Quét xu hướng cho TẤT CẢ universes đang hoạt động — chạy nền, kết quả có sau vài phút." position="top" maxWidth={280} className="w-full sm:w-auto">
            <button
              onClick={scanAll}
              disabled={scanning}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs min-h-[40px] sm:min-h-[44px] font-medium bg-violet-500/15 hover:bg-violet-500/25 text-violet-400 border border-violet-500/30 transition-all disabled:opacity-40"
            >
              {scanning ? <Loader2 size={12} className="animate-spin" /> : <Radar size={12} />}
              Scan tất cả universes
            </button>
          </Tooltip>
          </>
          )}
          <div className="self-end sm:self-auto sm:ml-auto">
            <Tooltip text="Tải lại danh sách alerts" position="top">
              <button onClick={load} disabled={loading} className={BTN_GHOST}>
                <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      {/* Alert list */}
      {loading ? (
        <div className="flex justify-center py-8"><Loader2 size={22} className="animate-spin text-gray-600" /></div>
      ) : alerts.length === 0 ? (
        <div className="text-center py-12 text-gray-700">
          <TrendingUp size={32} className="mx-auto mb-3 opacity-20" />
          <p className="text-sm">Chưa có trend alert nào{minScore > 0 ? ` với score ≥ ${minScore}` : ''}.</p>
          <p className="text-xs text-gray-700 mt-1">Nhấn "Scan" để Trend Spotter quét xu hướng mới nhất.</p>
        </div>
      ) : (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          <p className="text-xs text-gray-600">{alerts.length} alerts</p>
          {alerts.map((a) => {
            const score     = a.opportunity_score ?? 0
            const scoreColor = score >= 8 ? 'text-orange-400' : score >= 6 ? 'text-amber-400' : score >= 4 ? 'text-blue-400' : 'text-gray-500'
            const barColor   = score >= 8 ? 'bg-orange-500' : score >= 6 ? 'bg-amber-500' : score >= 4 ? 'bg-blue-500' : 'bg-gray-600'
            const uName = universes.find(u => String(u.id) === String(a.universe_id))?.name ?? (a.universe_id ? `#${a.universe_id}` : 'Toàn cầu')
            return (
              <div key={a.id} className="p-4 rounded-2xl bg-gray-900 border border-gray-800 space-y-2 sm:space-y-3 md:space-y-4">
                <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-x-2 gap-y-1 mb-1">
                      <span className="text-[10px] px-2 py-0.5 rounded-lg bg-gray-800 text-gray-500 border border-gray-700 max-w-[220px] truncate">{uName}</span>
                      {a.used_in_session_id && (
                        <Tooltip text={`Alert này đã được sử dụng trong phiên #${a.used_in_session_id}`} maxWidth={220}>
                          <span className="text-[10px] text-green-400 flex items-center gap-0.5 cursor-help">
                            <CheckCircle2 size={9} /> Đã dùng
                          </span>
                        </Tooltip>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-white break-words">{a.trend_title}</p>
                  </div>
                  <Tooltip text={`Opportunity Score: ${score}/10 — mức độ phù hợp với Universe này`} maxWidth={220} position="left">
                    <div className="text-right shrink-0 cursor-help">
                      <p className={`text-base font-bold font-mono ${scoreColor}`}>{score.toFixed(1)}</p>
                      <p className="text-[9px] text-gray-700">/ 10</p>
                    </div>
                  </Tooltip>
                </div>

                {/* Score bar */}
                <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                  <motion.div
                    className={`h-full rounded-full ${barColor}`}
                    initial={{ width: 0 }} animate={{ width: `${score * 10}%` }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                  />
                </div>

                {a.trend_description && (
                  <p className="text-xs text-gray-400 leading-relaxed break-words">{a.trend_description}</p>
                )}
                {a.universe_fit && (
                  <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
                    <CheckCircle2 size={11} className="text-green-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-green-300/70 leading-relaxed min-w-0 break-words">{a.universe_fit}</p>
                  </div>
                )}
                {a.recommended_action && (
                  <div className="flex items-start gap-2 sm:gap-3 md:gap-4 p-2.5 bg-violet-500/8 rounded-xl border border-violet-500/20">
                    <Zap size={11} className="text-violet-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-violet-300/80 leading-relaxed min-w-0 break-words">{a.recommended_action}</p>
                  </div>
                )}
                {a.scanned_at && (
                  <p className="text-[10px] text-gray-700">Quét lúc: {new Date(a.scanned_at).toLocaleString('vi-VN')}</p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Personas Tab ─────────────────────────────────────────────────────────────
function PersonasTab({ personas }) {
  const [openId, setOpenId] = useState(null)

  const PERSONALITY_QUOTES = {
    creative_director: '"Tao không chấp nhận kịch bản chỉ đúng về mặt kỹ thuật mà thiếu linh hồn. Nếu mày không thể giải thích tại sao khán giả phải cảm thấy X ở giây thứ 15 — làm lại."',
    content_manager:   '"Tao cần kết quả đúng deadline. Sáng tạo tốt nhưng phải chạy được. Nếu cần thì tao sẽ tự viết luôn."',
    senior_writer:     '"Cho tao thêm context về tập trước. Tao muốn đảm bảo callback này có ý nghĩa thật sự chứ không phải để đó cho có."',
    research_analyst:  '"Xong rồi. Tao tìm được 5 video triệu view dùng format tương tự. Cần phân tích sâu hơn không?"',
    trend_spotter:     '"Có 3 âm thanh TikTok đang lên mạnh, 2 trong đó khớp với tone Vũ trụ này. Thời gian còn khoảng 18h."',
    qc:               '"Fail ở điểm 3: Hook giây đầu không có yếu tố âm thanh đột ngột. Fail ở điểm 7: Dead air 0.3 giây ở cảnh chuyển thứ 4."',
  }

  const WORKFLOW_POS = {
    trend_spotter:    'Bước 1 — Quét xu hướng (chạy đầu tiên)',
    research_analyst: 'Bước 2 — Phân tích nghiên cứu',
    senior_writer:    'Bước 3 — Viết draft kịch bản',
    qc:               'Bước 4 — Kiểm tra chất lượng (pass/fail)',
    content_manager:  'Bước 5 — Tổng hợp creative brief',
    creative_director:'Bước 6 — Phê duyệt chiến lược (khi cần)',
  }

  const TEMP_INSIGHT = {
    creative_director: { val: 0.3, label: 'Thấp — nghiêm ngặt, nhất quán' },
    content_manager:   { val: 0.5, label: 'Trung bình — cân bằng' },
    senior_writer:     { val: 0.85,label: 'Cao — sáng tạo, đa dạng' },
    research_analyst:  { val: 0.4, label: 'Thấp — chính xác, kỹ lưỡng' },
    trend_spotter:     { val: 0.5, label: 'Trung bình — nhanh và sắc' },
    qc:                { val: 0.1, label: 'Rất thấp — cứng nhắc, structured' },
  }

  // Merge static + server personas
  const allPersonas = Object.keys(PERSONA_CFG).map(role => {
    const srv = (Array.isArray(personas) ? personas : []).find(p => p.role === role)
    return srv || { role, display_name: PERSONA_CFG[role].label }
  })

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      <p className="text-xs text-gray-600 pb-1">
        6 nhân vật AI với tính cách và chuyên môn riêng biệt — không ai tự review output của mình.
      </p>
      {allPersonas.map((p) => {
        const role    = p.role
        const cfg     = PERSONA_CFG[role]
        const isOpen  = openId === role
        const tempCfg = TEMP_INSIGHT[role]
        const quote   = PERSONALITY_QUOTES[role]
        const wPos    = WORKFLOW_POS[role]

        return (
          <div key={role} className={`rounded-2xl border overflow-hidden ${cfg.border} ${cfg.bg}`}>
            <button
              onClick={() => setOpenId(isOpen ? null : role)}
              className="w-full flex items-center gap-3 px-4 py-3"
            >
              <div className={`w-8 h-8 rounded-xl ${cfg.bg} border ${cfg.border} flex items-center justify-center shrink-0`}>
                <cfg.icon size={14} className={cfg.color} />
              </div>
              <div className="flex-1 min-w-0 text-left">
                <p className={`text-sm font-semibold ${cfg.color}`}>{p.display_name ?? cfg.label}</p>
                <p className="text-[10px] text-gray-600 mt-0.5">{wPos}</p>
              </div>
              {tempCfg && (
                <Tooltip text={`Temperature: ${tempCfg.val} — ${tempCfg.label}`} position="left" maxWidth={220}>
                  <div className="text-right cursor-help shrink-0">
                    <p className="text-xs font-mono text-gray-500">{tempCfg.val}</p>
                    <p className="text-[9px] text-gray-700">temp</p>
                  </div>
                </Tooltip>
              )}
              {isOpen ? <ChevronDown size={13} className="text-gray-600 shrink-0" /> : <ChevronRight size={13} className="text-gray-600 shrink-0" />}
            </button>

            <AnimatePresence>
              {isOpen && (
                <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                  <div className="px-4 py-4 border-t border-gray-800/50 space-y-3">
                    {/* Quote */}
                    {quote && (
                      <div className={`px-3 py-2.5 rounded-xl ${cfg.bg} border ${cfg.border}`}>
                        <p className={`text-xs italic ${cfg.color} leading-relaxed`}>{quote}</p>
                      </div>
                    )}

                    {/* Details grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                      {p.personality && (
                        <div className="min-w-0">
                          <p className="text-[10px] text-gray-600 uppercase tracking-wider mb-1">Tính cách</p>
                          <p className="text-xs text-gray-300 break-words">{p.personality}</p>
                        </div>
                      )}
                      {p.when_used && (
                        <div className="min-w-0">
                          <p className="text-[10px] text-gray-600 uppercase tracking-wider mb-1">Khi nào dùng</p>
                          <p className="text-xs text-gray-300 break-words">{p.when_used}</p>
                        </div>
                      )}
                    </div>

                    {/* Temperature visualization */}
                    {tempCfg && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <p className="text-[10px] text-gray-600 uppercase tracking-wider">Temperature AI</p>
                          <p className={`text-[10px] font-mono font-bold ${cfg.color}`}>{tempCfg.val}</p>
                        </div>
                        <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${cfg.color.replace('text-', 'bg-').replace('-400', '-500')}`}
                            style={{ width: `${tempCfg.val * 100}%` }} />
                        </div>
                        <p className="text-[10px] text-gray-700 mt-1">{tempCfg.label}</p>
                      </div>
                    )}

                    {p.model_note && (
                      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 px-2.5 py-2 bg-gray-800/60 rounded-xl border border-gray-700">
                        <Cpu size={11} className="text-gray-500 shrink-0" />
                        <p className="text-[11px] text-gray-400 min-w-0 break-words">{p.model_note}</p>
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
  )
}

// ─── Live Monitor Tab ─────────────────────────────────────────────────────────
function LiveMonitorTab({ sessions, universes, onRefresh }) {
  const runningSession = sessions.find(s => s.status === 'running')
  const latestSession  = sessions[0]
  const target         = runningSession || latestSession
  const [detail, setDetail]     = useState(null)
  const [tasks, setTasks]       = useState([])
  const [loadingD, setLoadingD] = useState(false)
  const intervalRef             = useRef(null)

  const loadTarget = useCallback(async (s) => {
    if (!s) return
    setLoadingD(true)
    try {
      const [d, t] = await Promise.allSettled([
        departmentApi.getSession(s.id),
        departmentApi.sessionTasks(s.id),
      ])
      if (d.status === 'fulfilled') setDetail(d.value.data)
      if (t.status === 'fulfilled') setTasks(t.value.data?.tasks ?? t.value.data ?? [])
    } catch {}
    finally { setLoadingD(false) }
  }, [])

  useEffect(() => {
    if (!target) return
    loadTarget(target)
    if (target.status === 'running') {
      intervalRef.current = setInterval(() => { onRefresh(); loadTarget(target) }, 4000)
    }
    return () => clearInterval(intervalRef.current)
  }, [target?.id, target?.status])

  if (!target) {
    return (
      <div className="text-center py-16 text-gray-700">
        <Activity size={36} className="mx-auto mb-3 opacity-20" />
        <p className="text-sm">Chưa có phiên nào để theo dõi.</p>
        <p className="text-xs mt-1">Chạy một AI Session từ tab Sessions.</p>
      </div>
    )
  }

  const cfg     = SESSION_STATUS_CFG[target.status] || SESSION_STATUS_CFG.running
  const uName   = universes.find(u => String(u.id) === String(target.universe_id))?.name ?? `Universe #${target.universe_id}`
  const isLive  = target.status === 'running'
  const completedTasks = tasks.filter(t => t.status === 'done').length
  const totalTasks     = tasks.length

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {/* Status banner */}
      <div className={`p-4 rounded-2xl border ${cfg.border} ${cfg.bg}`}>
        <div className="flex flex-row items-center gap-2">
          <div className={`w-2.5 h-2.5 rounded-full ${cfg.dot} shrink-0`} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-row flex-wrap items-center gap-1.5">
              <p className="text-sm font-semibold text-white">{uName}</p>
              <span className={`text-[10px] font-medium ${cfg.color}`}>{cfg.label}</span>
              {isLive && <span className="text-[10px] text-blue-400 animate-pulse">● Live</span>}
            </div>
            <p className="text-[10px] text-gray-500 mt-0.5">
              Phiên #{target.id} · {target.session_date}
              {totalTasks > 0 && ` · ${completedTasks}/${totalTasks} tasks hoàn thành`}
            </p>
          </div>
          <Tooltip text={isLive ? 'Đang tự động cập nhật mỗi 4 giây' : 'Tải lại thủ công'} position="left">
            <button onClick={() => { onRefresh(); loadTarget(target) }} disabled={loadingD} className={BTN_GHOST}>
              <RefreshCw size={12} className={isLive || loadingD ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>

        {/* Progress bar */}
        {totalTasks > 0 && (
          <div className="mt-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] text-gray-600">
              <span>Tiến độ workflow</span>
              <span>{completedTasks}/{totalTasks} bước</span>
            </div>
            <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${isLive ? 'bg-blue-500' : 'bg-green-500'}`}
                animate={{ width: `${(completedTasks / totalTasks) * 100}%` }}
                transition={{ duration: 0.5 }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Workflow diagram */}
      {(tasks.length > 0 || loadingD) && (
        <div className="p-3 bg-gray-900 rounded-2xl border border-gray-800">
          <p className="text-[10px] text-gray-600 uppercase tracking-wider mb-3">Workflow Real-time</p>
          {loadingD ? (
            <div className="flex justify-center py-2"><Loader2 size={14} className="animate-spin text-gray-600" /></div>
          ) : (
            <WorkflowDiagram tasks={tasks} session={target} />
          )}
        </div>
      )}

      {/* Error msg */}
      {target.error_msg && (
        <div className="flex items-start gap-2 sm:gap-3 md:gap-4 p-3 rounded-xl bg-red-500/8 border border-red-500/25">
          <XCircle size={13} className="text-red-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-red-400 mb-0.5">Lỗi phiên</p>
            <p className="text-xs text-red-300 break-words">{target.error_msg}</p>
          </div>
        </div>
      )}

      {/* Task log (auto-expanded) */}
      {tasks.length > 0 && (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          <p className="text-[10px] text-gray-600 uppercase tracking-wider">Task Log</p>
          <TaskTimeline tasks={tasks} />
        </div>
      )}

      {/* Outputs (if done) */}
      {target.status !== 'running' && detail && (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          <p className="text-[10px] text-gray-600 uppercase tracking-wider">Outputs Persona</p>
          <PersonaOutputPanel sessionDetail={detail} />
        </div>
      )}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function DepartmentPage() {
  const [universes, setUniverses] = useState([])
  const [sessions, setSessions]   = useState([])
  const [personas, setPersonas]   = useState([])
  const [loading, setLoading]     = useState(false)
  const [activeTab, setActiveTab] = useState('sessions')

  useEffect(() => {
    universeApi.listUniverses()
      .then(r => {
        const list = Array.isArray(r.data) ? r.data : (r.data?.items ?? r.data?.universes ?? r.data ?? [])
        setUniverses(list)
      })
      .catch(() => {})
    departmentApi.personas()
      .then(r => setPersonas(r.data?.personas ?? r.data ?? []))
      .catch(() => {})
  }, [])

  const loadSessions = useCallback(async () => {
    setLoading(true)
    try {
      const r = await departmentApi.sessions()
      setSessions(r.data?.sessions ?? r.data ?? [])
    } catch { toast.error('Không tải được sessions') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { loadSessions() }, [loadSessions])

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-800 flex flex-col lg:flex-row items-start lg:items-center justify-between shrink-0 gap-3 lg:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 w-full lg:w-auto">
          <div className="w-7 h-7 rounded-lg bg-violet-600/20 flex items-center justify-center">
            <Bot size={14} className="text-violet-400" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-white leading-none">Phòng Ban AI</h1>
            <p className="text-[10px] text-gray-600 mt-0.5">Multi-persona · Trend radar · AI workflow</p>
          </div>
        </div>
        <div className="flex flex-row items-center gap-2 w-full lg:w-auto">
          {sessions.some(s => s.status === 'running') && (
            <Tooltip text="Đang có phiên chạy — chuyển qua tab Live Monitor để theo dõi" position="bottom" maxWidth={240}>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-500/30 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
                <span className="text-[11px] text-blue-300 whitespace-nowrap">Đang chạy</span>
              </div>
            </Tooltip>
          )}
          <Tooltip text="Tải lại danh sách phiên" position="bottom" className="ml-auto lg:ml-0 shrink-0">
            <button
              onClick={loadSessions}
              disabled={loading}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-gray-800/60 hover:bg-gray-800 text-gray-500 hover:text-gray-200 border border-gray-700 transition-all"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 gap-1 px-2 sm:px-6 py-2 border-b border-gray-800/60 shrink-0">
        {TABS.map(tab => (
          <Tooltip key={tab.id} text={tab.tooltip} position="bottom" maxWidth={300} className="w-full">
            <button
              onClick={() => setActiveTab(tab.id)}
              className={`w-full inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-1 sm:px-3 py-2 sm:py-1.5 rounded-xl text-[10px] sm:text-xs font-medium transition-all relative ${
                activeTab === tab.id
                  ? 'bg-violet-600/20 text-violet-300 border border-violet-500/30'
                  : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/60 border border-transparent'
              }`}
            >
              <tab.icon size={15} className="sm:hidden shrink-0" />
              <tab.icon size={12} className="hidden sm:block shrink-0" />
              <span className="truncate max-w-full min-w-0 leading-tight">{tab.label}</span>
              {tab.id === 'monitor' && sessions.some(s => s.status === 'running') && (
                <span className="absolute top-1 right-1/4 sm:top-0.5 sm:right-1.5 w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
              )}
            </button>
          </Tooltip>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-5">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
          >
            {activeTab === 'sessions' && (
              <SessionsTab sessions={sessions} loading={loading} onRefresh={loadSessions} universes={universes} />
            )}
            {activeTab === 'trends' && (
              <TrendsTab universes={universes} />
            )}
            {activeTab === 'personas' && (
              <PersonasTab personas={personas} />
            )}
            {activeTab === 'monitor' && (
              <LiveMonitorTab sessions={sessions} universes={universes} onRefresh={loadSessions} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}



