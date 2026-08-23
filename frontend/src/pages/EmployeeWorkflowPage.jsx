/**
 * Workflow Nhân Viên — Module 24 (Anti-Hardcore UI)
 * Triết lý: Hệ thống phức tạp → Giao diện cực kỳ đơn giản.
 * Staff: Chào buổi sáng, nhiệm vụ hôm nay, từng bước, streak, huy hiệu.
 * Admin: Templates, giao việc, team overview, behavior insights, utilities.
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  UserCheck, Briefcase, TrendingUp, Users,
  PlayCircle, CheckCircle2, Loader2, RefreshCw, Plus,
  Clock, ChevronDown, ChevronUp, Brain, Trash2,
  Copy, Check, Link2, Eye, UploadCloud, HelpCircle,
  ListChecks, Edit2, X, Calendar, AlertTriangle,
  ClipboardList, Settings, Target, Layers,
  BarChart3, Flame, Trophy, ArrowRight,
  Info,
  Wrench, ShieldCheck, Bell, Hash,
} from 'lucide-react'
import { employeeApi, universeApi } from '@/lib/api'
import { asArray, asObject, unwrapList } from '@/lib/normalize'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, SELECT, TEXTAREA, LABEL, BTN_PRIMARY, BTN_GHOST, ICON_BTN, cn } from '@/lib/uiTokens'

// ─── Status Config ─────────────────────────────────────────────────────────────
const STATUS_CFG = {
  PENDING:     { label: 'Chờ thực hiện', color: 'text-white/40',  bg: 'bg-white/5',          dot: 'bg-gray-400' },
  IN_PROGRESS: { label: 'Đang làm',      color: 'text-blue-400',  bg: 'bg-blue-500/10',      dot: 'bg-blue-400' },
  COMPLETED:   { label: 'Hoàn thành',    color: 'text-emerald-400', bg: 'bg-emerald-500/10', dot: 'bg-emerald-400' },
  OVERDUE:     { label: 'Trễ hạn',       color: 'text-red-400',   bg: 'bg-red-500/10',       dot: 'bg-red-400' },
}

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className='fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto'
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)' }} onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className='bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl max-h-[90vh] overflow-y-auto my-6' onClick={e => e.stopPropagation()}>
        <div className='flex flex-col items-center gap-3 mb-2 sm:mb-3 md:mb-4'>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className='text-sm font-semibold text-white text-center'>{title}</h3>
          <p className='text-xs text-gray-500 text-center leading-relaxed'>{message}</p>
        </div>
        <div className='flex gap-2 sm:gap-3 md:gap-4'>
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Section ──────────────────────────────────────────────────────────────────
function Section({ title, icon: Icon, color = 'text-emerald-400', badge, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] overflow-hidden">
      <button className="w-full flex items-center justify-between gap-2 px-4 py-3 hover:bg-white/[0.03]" onClick={() => setOpen(o => !o)}>
        <div className={cn('flex items-center gap-2 sm:gap-3 md:gap-4 text-sm font-semibold min-w-0', color)}>
          <Icon size={16} className="shrink-0" /><span className="truncate min-w-0">{title}</span>
          {badge != null && badge > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-violet-600 text-white font-bold shrink-0">{badge}</span>
          )}
        </div>
        {open ? <ChevronUp size={14} className="text-white/30 shrink-0" /> : <ChevronDown size={14} className="text-white/30 shrink-0" />}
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

// ─── StepCard — type-specific UI ──────────────────────────────────────────────
function StepCard({ step, onComplete, isCompleted, isActive, assignmentId }) {
  const [copied, setCopied]             = useState(false)
  const [selectedOption, setSelected]   = useState(null)
  const [completing, setCompleting]     = useState(false)
  const [dynOptions, setDynOptions]     = useState(null)
  const [loadingDyn, setLoadingDyn]     = useState(false)
  const fetchedDyn                      = useRef(false)

  // Fetch dynamic question options for question-type steps
  useEffect(() => {
    if (step.step_type !== 'question' || !isActive || fetchedDyn.current) return
    fetchedDyn.current = true
    setLoadingDyn(true)
    employeeApi.dynamicOptions(assignmentId, step.id)
      .then(r => { if (r?.data?.options?.length) setDynOptions(r.data.options) })
      .catch(() => {}) // fallback to static options
      .finally(() => setLoadingDyn(false))
  }, [step.step_type, step.id, isActive, assignmentId])

  async function handleComplete(response = null) {
    setCompleting(true)
    try {
      await onComplete(step.id, response)
      // Log the action
      employeeApi.logAction({ action: 'step_completed', step_id: step.id, assignment_id: assignmentId }).catch(() => {})
    } finally { setCompleting(false) }
  }

  function handleCopy() {
    navigator.clipboard.writeText(step.content || '')
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
    toast.success('Đã copy vào clipboard!')
    employeeApi.logAction({ action: 'copy_clicked', step_id: step.id, assignment_id: assignmentId }).catch(() => {})
  }

  const STEP_ICONS = {
    copy_paste: Copy, question: HelpCircle, checklist: ListChecks,
    upload: UploadCloud, review: Eye, link: Link2, post_check: Clock,
  }
  const STEP_LABELS = {
    copy_paste: 'Sao chép', question: 'Câu hỏi', checklist: 'Checklist',
    upload: 'Upload', review: 'Xem lại', link: 'Link ngoài', post_check: 'Kiểm tra sau',
  }
  const StepIcon = STEP_ICONS[step.step_type] || Briefcase
  const displayOptions = asArray(dynOptions ?? step.options)

  return (
    <div className={cn(
      'rounded-xl border p-3 sm:p-4 md:p-5 transition-all',
      isCompleted ? 'border-emerald-500/30 bg-emerald-500/5'
        : isActive  ? 'border-violet-500/40 bg-violet-500/5 shadow-lg shadow-violet-900/10'
        : 'border-white/[0.07] bg-white/[0.02] opacity-55'
    )}>
      <div className="flex items-start gap-3 mb-3">
        <div className={cn('w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5',
          isCompleted ? 'bg-emerald-500/20' : isActive ? 'bg-violet-500/20' : 'bg-white/5')}>
          {isCompleted
            ? <CheckCircle2 size={14} className="text-emerald-400" />
            : <StepIcon size={14} className={isActive ? 'text-violet-400' : 'text-white/30'} />}
        </div>
        <div className="flex-1 min-w-0">
          <div className={cn('text-sm font-semibold break-words', isCompleted ? 'text-emerald-300 line-through decoration-emerald-500/40' : isActive ? 'text-white' : 'text-white/60')}>
            {step.title}
          </div>
          {step.instruction && (
            <div className="text-xs text-white/45 mt-1 leading-relaxed break-words">{step.instruction}</div>
          )}
        </div>
        <Tooltip text={`Loại bước: ${STEP_LABELS[step.step_type] ?? step.step_type}`} position="left" maxWidth={180}>
          <span className="text-[9px] px-2 py-1 rounded-full bg-white/5 text-white/30 flex-shrink-0 border border-white/[0.06]">
            {STEP_LABELS[step.step_type] ?? step.step_type}
          </span>
        </Tooltip>
      </div>

      {!isCompleted && isActive && (
        <div className="mt-3 space-y-3">
          {/* Copy-paste content box */}
          {step.step_type === 'copy_paste' && step.content && (
            <div className="rounded-xl bg-gray-950 border border-white/10 p-3 sm:p-4 md:p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-white/30 font-mono">NỘI DUNG CẦN COPY</span>
                <Tooltip text="Copy toàn bộ nội dung này vào clipboard." position="left" maxWidth={200}>
                  <button onClick={handleCopy}
                    className={cn('flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs transition-all min-h-[40px]',
                      copied ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 hover:bg-white/10 text-white/50 hover:text-white')}>
                    {copied ? <Check size={11} /> : <Copy size={11} />} {copied ? 'Đã copy!' : 'Copy'}
                  </button>
                </Tooltip>
              </div>
              <pre className="text-xs text-white/75 whitespace-pre-wrap font-mono leading-relaxed overflow-auto max-h-52 select-all">
                {step.content}
              </pre>
            </div>
          )}

          {/* Question options */}
          {step.step_type === 'question' && (
            <div className="space-y-2 sm:space-y-3 md:space-y-4">
              {loadingDyn ? (
                <div className="flex items-center gap-2 sm:gap-3 md:gap-4 text-xs text-white/30">
                  <Loader2 size={12} className="animate-spin" /> Đang tải câu hỏi cá nhân hoá...
                </div>
              ) : (
                <>
                  <p className="text-xs text-white/50 font-medium">Chọn một đáp án:</p>
                  {displayOptions.map((opt, i) => (
                    <button key={i} onClick={() => setSelected(opt.value ?? opt.label)}
                      className={cn('w-full text-left px-3.5 py-2.5 rounded-xl border text-sm transition-all flex items-center gap-2 sm:gap-3 md:gap-4',
                        selectedOption === (opt.value ?? opt.label)
                          ? 'border-violet-500/60 bg-violet-500/15 text-white shadow-md shadow-violet-900/20'
                          : 'border-white/[0.08] bg-white/[0.03] text-white/65 hover:border-white/20 hover:text-white/85 hover:bg-white/[0.05]')}>
                      {opt.emoji && <span className="text-lg leading-none">{opt.emoji}</span>}
                      <span className="flex-1 min-w-0 break-words">{opt.label}</span>
                      {selectedOption === (opt.value ?? opt.label) && (
                        <CheckCircle2 size={14} className="text-violet-400 shrink-0" />
                      )}
                    </button>
                  ))}
                  {displayOptions.length === 0 && (
                    <div className="text-xs text-white/30 py-2">Không có lựa chọn nào.</div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Checklist */}
          {step.step_type === 'checklist' && displayOptions.length > 0 && (
            <div className="rounded-xl bg-white/[0.02] border border-white/[0.07] divide-y divide-white/[0.05]">
              {displayOptions.map((item, i) => (
                <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                  <div className={cn('w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0',
                    item.auto_check ? 'bg-emerald-500/20' : 'bg-white/5 border border-white/10')}>
                    {item.auto_check && <CheckCircle2 size={10} className="text-emerald-400" />}
                  </div>
                  <span className="text-xs text-white/70 flex-1 min-w-0 break-words">{item.label}</span>
                  {item.auto_check && (
                    <Tooltip text="Máy tự kiểm tra — không cần làm thủ công." position="left" maxWidth={200}>
                      <span className="text-[10px] text-emerald-400/60 bg-emerald-500/10 px-1.5 py-0.5 rounded">auto</span>
                    </Tooltip>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* External link */}
          {step.step_type === 'link' && step.external_url && (
            <Tooltip text={`Mở: ${step.external_url}`} position="top" maxWidth={300}>
              <a href={step.external_url} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 sm:gap-3 md:gap-4 px-4 py-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-sm text-blue-400 hover:bg-blue-500/15 hover:border-blue-500/40 transition-colors">
                <Link2 size={14} /> Mở link ngay →
              </a>
            </Tooltip>
          )}

          {/* Review content */}
          {step.step_type === 'review' && step.content && (
            <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 p-3">
              <p className="text-xs text-amber-400/70 font-medium mb-1.5 flex items-center gap-1">
                <Eye size={11} /> Nội dung cần xem lại:
              </p>
              <div className="text-xs text-white/65 leading-relaxed whitespace-pre-wrap break-words">{step.content}</div>
            </div>
          )}

          {/* Upload reminder */}
          {step.step_type === 'upload' && (
            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 px-3 py-2 rounded-xl bg-violet-500/10 border border-violet-500/20 text-xs text-violet-300">
              <UploadCloud size={14} /> Upload file sau khi đã chuẩn bị xong.
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4 pt-1">
            {step.step_type === 'copy_paste' && (
              <Tooltip text="Copy lại nội dung vào clipboard." position="top" maxWidth={200}>
                <button onClick={handleCopy}
                  className={cn(BTN_GHOST, 'text-xs py-1.5', copied && 'text-emerald-400 border-emerald-500/30')}>
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? 'Đã copy xong!' : 'Copy lại'}
                </button>
              </Tooltip>
            )}
            <Tooltip text={
              step.step_type === 'question' && !selectedOption
                ? 'Hãy chọn một đáp án trước khi tiếp tục.'
                : 'Xác nhận bước này đã hoàn thành và chuyển sang bước tiếp theo.'
            } position="top" maxWidth={280}>
              <button
                onClick={() => handleComplete(
                  step.step_type === 'question'
                    ? { value: selectedOption, label: displayOptions.find(o => (o.value ?? o.label) === selectedOption)?.label }
                    : null
                )}
                disabled={completing || (step.step_type === 'question' && !selectedOption)}
                className={cn(BTN_PRIMARY, 'text-xs py-1.5 ml-auto')}>
                {completing ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                {step.step_type === 'copy_paste' ? 'Đã dán xong — Bước tiếp' : 'Hoàn thành bước này'}
              </button>
            </Tooltip>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Assignment Detail Modal ───────────────────────────────────────────────────
function AssignmentDetailModal({ assignId, onClose, onRefresh }) {
  const [assignment, setAssignment] = useState(null)
  const [loading, setLoading]       = useState(true)
  const [completing, setCompleting] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const r = await employeeApi.getAssignment(assignId)
      setAssignment(asObject(r?.data))
    } catch { toast.error('Không tải được chi tiết.') }
    finally { setLoading(false) }
  }

  useEffect(() => { if (assignId) load() }, [assignId])
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  async function handleCompleteStep(stepId, response) {
    try {
      await employeeApi.completeStep(assignment.id, stepId, { response, hesitation_seconds: 0, retry_count: 0 })
      toast.success('✅ Bước hoàn thành!')
      await load()
      onRefresh()
    } catch (e) { toast.error(e?.response?.data?.detail ?? 'Thất bại.') }
  }

  async function handleCompleteAssignment() {
    setCompleting(true)
    try {
      const r = await employeeApi.completeAssignment(assignment.id)
      // Backend (employee_workflow_service.complete_assignment) returns
      // {streak: {current_streak, ...}, newly_awarded_badges: [...]} — not new_streak/new_badges.
      const newStreak = r?.data?.streak?.current_streak
      const newBadges = r?.data?.newly_awarded_badges ?? []
      if (newBadges.length > 0) {
        toast.success(`🏆 Nhận ${newBadges.length} huy hiệu mới!`, { duration: 4000 })
      } else {
        toast.success(`🎉 Hoàn thành! Streak: ${newStreak ?? '?'} ngày 🔥`, { duration: 3000 })
      }
      onClose(); onRefresh()
    } catch (e) { toast.error(e?.response?.data?.detail ?? 'Thất bại.') }
    finally { setCompleting(false) }
  }

  const steps = asArray(assignment?.steps)
  const completedSteps   = steps.filter(s => s.completed)
  const currentStepIdx   = steps.findIndex(s => !s.completed)
  const allDone          = steps.length > 0 && completedSteps.length === steps.length
  const progress         = steps.length > 0 ? Math.round(completedSteps.length / steps.length * 100) : 0

  return (
    <div className='fixed inset-0 z-[9990] flex items-center justify-center p-4'
      style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)' }} onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className='bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-sm sm:max-w-md md:max-w-lg lg:max-w-2xl max-h-[88vh] flex flex-col shadow-2xl'
        onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-start justify-between gap-2 p-4 sm:p-5 border-b border-white/[0.06]">
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4 min-w-0">
              <Briefcase size={16} className="text-violet-400 shrink-0" />
              <span className="truncate min-w-0">{assignment?.template_title ?? 'Chi tiết nhiệm vụ'}</span>
            </h2>
            {assignment?.assigned_date && (
              <p className="text-xs text-white/35 mt-0.5 flex items-center gap-1"><Calendar size={10} /> {assignment.assigned_date}</p>
            )}
          </div>
          <Tooltip text="Đóng cửa sổ chi tiết (hoặc nhấn Esc)." position="left" maxWidth={200}>
            <button onClick={onClose} className={cn(ICON_BTN, 'shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center')}><X size={16} /></button>
          </Tooltip>
        </div>

        {/* Progress bar */}
        {!loading && steps.length > 0 && (
          <div className="px-4 sm:px-5 pt-3.5 pb-1">
            <div className="flex items-center justify-between text-xs text-white/35 mb-2">
              <span className="flex flex-row items-center gap-1.5"><Layers size={11} /> {completedSteps.length}/{steps.length} bước đã xong</span>
              <span className="font-semibold">{progress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/[0.08]">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-500"
                animate={{ width: `${progress}%` }} transition={{ duration: 0.5, ease: 'easeOut' }} />
            </div>
          </div>
        )}

        {/* Steps */}
        <div className="flex-1 overflow-auto p-4 sm:p-5 space-y-3">
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 size={24} className="animate-spin text-white/30" /></div>
          ) : steps.length === 0 ? (
            <div className="text-center py-8 text-white/25 text-sm">Nhiệm vụ này chưa có bước nào.</div>
          ) : steps.map((step, idx) => (
            <StepCard key={step.id} step={step}
              isCompleted={!!step.completed} isActive={idx === currentStepIdx}
              onComplete={handleCompleteStep} assignmentId={assignId} />
          ))}
        </div>

        {/* Footer */}
        {!loading && allDone && assignment?.status !== 'COMPLETED' && (
          <div className="p-4 sm:p-5 border-t border-white/[0.06] bg-emerald-500/5">
            <Tooltip text="Tất cả bước đã xong. Nhấn để xác nhận hoàn thành và nhận điểm streak + huy hiệu." position="top" maxWidth={320} className="w-full">
              <button onClick={handleCompleteAssignment} disabled={completing} className={`w-full ${BTN_PRIMARY} py-3 text-sm`}>
                {completing ? <Loader2 size={14} className="animate-spin" /> : <Trophy size={14} />}
                🎉 Xác nhận hoàn thành nhiệm vụ!
              </button>
            </Tooltip>
          </div>
        )}
        {!loading && assignment?.status === 'COMPLETED' && (
          <div className="p-4 sm:p-5 border-t border-white/[0.06]">
            <div className="flex items-center justify-center gap-2 sm:gap-3 md:gap-4 py-2 text-sm text-emerald-400 font-medium">
              <CheckCircle2 size={16} /> Nhiệm vụ đã hoàn thành!
            </div>
          </div>
        )}
      </motion.div>
    </div>
  )
}

// ─── Morning Greeting ─────────────────────────────────────────────────────────
function MorningGreeting({ dashboard, badges, onStart }) {
  if (!dashboard) return null
  const greeting    = dashboard.greeting ?? 'Chào bạn!'
  const taskCount   = dashboard.has_task ? 1 : 0
  const streakDays  = dashboard.streak?.current ?? 0
  const badgesCount = badges?.length ?? 0

  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-500/10 to-cyan-500/10 p-4 sm:p-5 relative overflow-hidden">
      {/* Deco */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-violet-500/10 rounded-full -translate-y-1/2 translate-x-1/2 pointer-events-none" />

      <div className="relative">
        <div className="text-lg font-bold text-white mb-1 break-words">
          {greeting} 👋
        </div>
        <div className="text-sm text-white/60 mb-3">
          {taskCount > 0
            ? `Hôm nay có ${taskCount} nhiệm vụ cần hoàn thành.`
            : 'Hôm nay chưa có nhiệm vụ nào được giao.'}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4">
          {streakDays > 0 && (
            <Tooltip text={`Bạn đã hoàn thành nhiệm vụ ${streakDays} ngày liên tiếp. Đừng phá streak!`} position="bottom" maxWidth={240}>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/25 text-amber-300 text-xs font-medium cursor-default">
                <Flame size={13} /> {streakDays} ngày streak 🔥
              </div>
            </Tooltip>
          )}
          {badgesCount > 0 && (
            <Tooltip text={`Bạn đang có ${badgesCount} huy hiệu. Tiếp tục phấn đấu!`} position="bottom" maxWidth={200}>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-yellow-500/15 border border-yellow-500/25 text-yellow-300 text-xs cursor-default">
                <Trophy size={13} /> {badgesCount} huy hiệu
              </div>
            </Tooltip>
          )}
        </div>
      </div>
    </motion.div>
  )
}

// ─── Task Card ────────────────────────────────────────────────────────────────
function TaskCard({ task, onStart, onOpenDetail, startingId }) {
  const cfg = STATUS_CFG[task.status] ?? STATUS_CFG.PENDING
  const isStarted = task.status === 'IN_PROGRESS' || task.status === 'COMPLETED'
  const stepsPct  = task.steps_count > 0 ? Math.round((task.steps_completed ?? 0) / task.steps_count * 100) : 0

  return (
    <div className={cn('rounded-xl border p-3 sm:p-4 md:p-5 space-y-3 transition-all',
      task.status === 'OVERDUE' ? 'border-red-500/30 bg-red-500/5' : 'border-white/[0.08] bg-white/[0.03] hover:border-white/[0.14]')}>
      {/* Top row */}
      <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
        <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0', cfg.bg)}>
          {task.status === 'COMPLETED' && <CheckCircle2 size={15} className="text-emerald-400" />}
          {task.status === 'IN_PROGRESS' && <PlayCircle size={15} className="text-blue-400" />}
          {task.status === 'PENDING' && <Clock size={15} className="text-white/40" />}
          {task.status === 'OVERDUE' && <AlertTriangle size={15} className="text-red-400" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-white/90 truncate">
            {task.template_title ?? task.title ?? task.task_name ?? task.name ?? '(nhiệm vụ)'}
          </div>
          <div className="flex items-center flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
            {task.assigned_date && (
              <span className="text-[10px] text-white/30 flex items-center gap-1"><Calendar size={9} />{task.assigned_date}</span>
            )}
            {task.estimated_minutes > 0 && (
              <span className="text-[10px] text-white/30 flex items-center gap-1"><Clock size={9} />~{task.estimated_minutes}min</span>
            )}
            {task.complexity_level > 0 && (
              <span className="text-[10px] text-white/30 flex items-center gap-1"><Target size={9} />Cấp {task.complexity_level}</span>
            )}
          </div>
        </div>
        <Tooltip text={cfg.label} position="left" maxWidth={120}>
          <span className={cn('text-[10px] px-2 py-0.5 rounded-full flex-shrink-0 flex items-center gap-1', cfg.color, cfg.bg)}>
            <span className={cn('w-1.5 h-1.5 rounded-full', cfg.dot)} />{cfg.label}
          </span>
        </Tooltip>
      </div>

      {/* Progress bar */}
      {task.steps_count > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-white/30">
            <span>{task.steps_completed ?? 0}/{task.steps_count} bước</span>
            <span>{stepsPct}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/[0.08]">
            <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-500 transition-all"
              style={{ width: `${stepsPct}%` }} />
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4">
        {!isStarted && (
          <Tooltip text="Bắt đầu thực hiện nhiệm vụ này — chuyển trạng thái sang 'Đang làm'." position="top" maxWidth={240}>
            <button onClick={() => onStart(task.id)} disabled={startingId === task.id}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 transition-colors disabled:opacity-50 min-h-[40px]">
              {startingId === task.id ? <Loader2 size={10} className="animate-spin" /> : <PlayCircle size={10} />}
              Bắt đầu
            </button>
          </Tooltip>
        )}
        {isStarted && task.status !== 'COMPLETED' && task.id && (
          <Tooltip text="Mở chi tiết từng bước và thực hiện lần lượt theo hướng dẫn." position="top" maxWidth={240}>
            <button onClick={() => onOpenDetail(task.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-600/20 hover:bg-violet-600/40 text-violet-300 transition-colors min-h-[40px]">
              <Layers size={10} /> Làm từng bước
            </button>
          </Tooltip>
        )}
        {task.id && (
          <Tooltip text="Xem toàn bộ chi tiết và tiến độ của nhiệm vụ này." position="top" maxWidth={200}>
            <button onClick={() => onOpenDetail(task.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-white/[0.06] hover:bg-white/[0.12] text-white/45 transition-colors min-h-[40px]">
              <Eye size={10} /> Chi tiết
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  )
}

// ─── Pending Reviews Section ──────────────────────────────────────────────────
function PendingReviewsSection({ onRefresh }) {
  const [data, setData]     = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    employeeApi.pendingReviews()
      .then(r => setData(r?.data ?? null))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return null
  const episodes = data?.rough_cut_episodes ?? data?.my_review_tasks ?? []
  if (!episodes.length && !data?.total_pending_review) return null

  return (
    <Section title={`Cần Duyệt (${data?.total_pending_review ?? episodes.length})`}
      icon={ShieldCheck} color="text-amber-400" badge={data?.total_pending_review ?? episodes.length} defaultOpen={false}>
      <p className="text-xs text-white/35 mb-3">Các tập video đang chờ bạn xem và duyệt.</p>
      {episodes.length === 0 ? (
        <div className="text-xs text-white/25 py-2">Không có tập nào cần duyệt.</div>
      ) : (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          {episodes.map((ep, i) => (
            <div key={ep.id ?? i} className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 flex items-center gap-2 sm:gap-3 md:gap-4">
              <div className="w-7 h-7 rounded-lg bg-amber-500/15 flex items-center justify-center flex-shrink-0">
                <Eye size={13} className="text-amber-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-white/80 truncate">
                  {ep.title ?? ep.name ?? `Tập #${ep.id}`}
                </div>
                {ep.universe_name && <div className="text-[10px] text-white/35 truncate">{ep.universe_name}</div>}
              </div>
              <Tooltip text="Xem QC và duyệt tập này." position="left" maxWidth={180}>
                <span className="text-[10px] text-amber-300 flex items-center gap-1">
                  <ArrowRight size={10} /> Cần duyệt
                </span>
              </Tooltip>
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}

// ─── Staff Stats ──────────────────────────────────────────────────────────────
function StaffStatsSection({ stats }) {
  if (!stats) return null

  // employee_workflow_service.get_my_stats() returns nested objects
  // ({streak: {...}, recent_30_days: {...}}), not flat top-level fields —
  // read the actual shape explicitly instead of flattening Object.entries()
  // (which silently dropped every nested value here before).
  const streak = stats.streak ?? {}
  const recent = stats.recent_30_days ?? {}

  const STAT_ITEMS = [
    { key: 'total_completed', label: 'Task hoàn thành',    color: 'text-emerald-400', icon: CheckCircle2, value: streak.total_tasks_completed },
    { key: 'current_streak',  label: 'Streak hiện tại',    color: 'text-amber-400',   icon: Flame,        value: streak.current_streak },
    { key: 'longest_streak',  label: 'Streak dài nhất',    color: 'text-yellow-400',  icon: Trophy,       value: streak.longest_streak },
    // accuracy_rate is already a 0-100 percent from _streak_to_dict() — don't re-multiply.
    { key: 'accuracy_rate',   label: 'Độ chính xác',       color: 'text-blue-400',    icon: Target,       value: streak.accuracy_rate != null ? `${streak.accuracy_rate}%` : null },
    { key: 'avg_time',        label: 'TB thời gian (min)', color: 'text-violet-400',  icon: Clock,        value: stats.avg_completion_minutes != null ? `${Math.round(stats.avg_completion_minutes)}min` : null },
    { key: 'completion_rate', label: 'Tỷ lệ hoàn thành 30 ngày', color: 'text-cyan-400', icon: BarChart3, value: recent.completion_rate != null ? `${recent.completion_rate}%` : null },
  ].filter(s => s.value != null)

  if (!STAT_ITEMS.length) return null

  return (
    <Section title="Thống Kê Cá Nhân" icon={BarChart3} color="text-emerald-400" defaultOpen={false}>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
        {STAT_ITEMS.map(s => {
          const Icon = s.icon
          return (
            <Tooltip key={s.key} text={s.label} position="top" maxWidth={180} className="w-full h-full">
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-3 text-center cursor-default w-full h-full">
                <Icon size={14} className={cn('mx-auto mb-1.5', s.color)} />
                <div className={cn('text-xl font-bold', s.color)}>{s.value}</div>
                <div className="text-[10px] text-white/30 mt-0.5 leading-snug">{s.label}</div>
              </div>
            </Tooltip>
          )
        })}
      </div>
    </Section>
  )
}

// ─── Staff View ────────────────────────────────────────────────────────────────
function StaffView({ dashboard, todayTask, streak, badges, stats, onRefresh }) {
  const [detailId, setDetailId]   = useState(null)
  const [startingId, setStarting] = useState(null)
  const tasks = Array.isArray(todayTask) ? todayTask : todayTask ? [todayTask] : []

  async function doStart(assignId) {
    setStarting(assignId)
    try {
      await employeeApi.startAssignment(assignId)
      toast.success('Đã bắt đầu công việc hôm nay!')
      onRefresh()
    } catch (e) { toast.error(e?.response?.data?.detail ?? 'Thất bại.') }
    finally { setStarting(null) }
  }

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {/* Morning greeting */}
      <MorningGreeting dashboard={dashboard} badges={badges} />

      {/* Streak + Badges stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <Tooltip text="Số ngày liên tiếp hoàn thành nhiệm vụ. Streak tăng phần thưởng và huy hiệu." position="bottom" maxWidth={240} className="w-full h-full">
          <div className="rounded-xl border border-amber-500/20 bg-gradient-to-br from-amber-500/10 to-orange-500/5 p-3 sm:p-4 md:p-5 flex items-center gap-3 w-full h-full cursor-default">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center">
              <Flame size={20} className="text-amber-400" />
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-bold text-amber-400">{streak?.current_streak ?? 0}</div>
              <div className="text-xs text-white/40">Ngày liên tiếp</div>
              {streak?.longest_streak > 0 && (
                <div className="text-[10px] text-white/25 mt-0.5">Kỷ lục: {streak.longest_streak}</div>
              )}
            </div>
          </div>
        </Tooltip>
        <Tooltip text="Tổng số huy hiệu đã nhận. Nhấn để xem danh sách." position="bottom" maxWidth={200} className="w-full h-full">
          <div className="rounded-xl border border-yellow-500/20 bg-gradient-to-br from-yellow-500/10 to-amber-500/5 p-3 sm:p-4 md:p-5 flex items-center gap-3 w-full h-full cursor-default">
            <div className="w-10 h-10 rounded-xl bg-yellow-500/15 flex items-center justify-center">
              <Trophy size={20} className="text-yellow-400" />
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-bold text-yellow-400">{badges?.length ?? 0}</div>
              <div className="text-xs text-white/40">Huy hiệu</div>
              {streak?.accuracy_rate > 0 && (
                // employee_workflow_service._streak_to_dict() already returns accuracy_rate
                // as a 0-100 percent (round(streak.accuracy_rate * 100, 1)) — don't re-multiply.
                <div className="text-[10px] text-white/25 mt-0.5">Chính xác: {Math.round(streak.accuracy_rate)}%</div>
              )}
            </div>
          </div>
        </Tooltip>
      </div>

      {/* Badges */}
      {asArray(badges).length > 0 && (
        <Section title="Huy Hiệu Đã Nhận" icon={Trophy} color="text-yellow-400" defaultOpen={false}>
          <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4">
            {badges.map((b, i) => (
              <Tooltip key={i} text={typeof b === 'string' ? b : (b.description ?? b.criteria ?? '')} position="top" maxWidth={220}>
                <span className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-yellow-500/10 text-yellow-300 border border-yellow-500/20 cursor-default max-w-full break-words">
                  {b.emoji && <span>{b.emoji}</span>}
                  {typeof b === 'string' ? b : (b.name ?? b.label ?? b.title ?? '(huy hiệu)')}
                </span>
              </Tooltip>
            ))}
          </div>
        </Section>
      )}

      {/* Today's tasks */}
      <Section title="Nhiệm Vụ Hôm Nay" icon={Clock} color="text-blue-400"
        badge={tasks.filter(t => t.status !== 'COMPLETED').length}>
        {tasks.length === 0 ? (
          <div className="flex flex-col items-center gap-2 sm:gap-3 md:gap-4 py-6 text-center">
            <CheckCircle2 size={28} className="text-emerald-400/40" />
            <div className="text-xs text-white/30">Không có nhiệm vụ nào cho hôm nay. Nghỉ ngơi đi! ☕</div>
          </div>
        ) : (
          <div className="space-y-3">
            {tasks.map((task, i) => (
              <TaskCard key={task.id ?? i} task={task}
                onStart={doStart} onOpenDetail={setDetailId} startingId={startingId} />
            ))}
          </div>
        )}
      </Section>

      {/* Pending reviews */}
      <PendingReviewsSection onRefresh={onRefresh} />

      {/* Stats */}
      <StaffStatsSection stats={stats} />

      <AnimatePresence>
        {detailId && (
          <AssignmentDetailModal key={detailId} assignId={detailId}
            onClose={() => setDetailId(null)} onRefresh={onRefresh} />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Template Builder Modal ────────────────────────────────────────────────────
function TemplateModal({ template, universes, onSave, onClose }) {
  const editing = !!template
  const [title, setTitle]                 = useState(template?.title ?? '')
  const [description, setDescription]     = useState(template?.description ?? '')
  const [universeId, setUniverseId]       = useState(template?.universe_id ?? '')
  const [estimatedMins, setEstMins]       = useState(template?.estimated_minutes ?? 45)
  const [complexity, setComplexity]       = useState(template?.complexity_level ?? 1)
  const [steps, setSteps]                 = useState(template?.steps ?? [])
  const [saving, setSaving]               = useState(false)

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  function addStep() {
    setSteps(s => [...s, { step_type: 'copy_paste', title: '', instruction: '', content: '', options: [], external_url: '', is_required: true }])
  }
  function removeStep(idx) { setSteps(s => s.filter((_, i) => i !== idx)) }
  function updateStep(idx, field, value) {
    setSteps(s => s.map((step, i) => i === idx ? { ...step, [field]: value } : step))
  }

  async function handleSave() {
    if (!title.trim()) return toast.error('Vui lòng nhập tiêu đề template.')
    setSaving(true)
    try {
      const body = {
        title: title.trim(), description: description.trim() || null,
        universe_id: universeId ? Number(universeId) : null,
        estimated_minutes: Number(estimatedMins), complexity_level: Number(complexity),
        steps: steps.map(s => ({
          step_type: s.step_type, title: s.title, instruction: s.instruction || null,
          content: s.content || null,
          options: (s.step_type === 'question' || s.step_type === 'checklist')
            ? (typeof s.options === 'string' ? (() => { try { return JSON.parse(s.options) } catch { return [] } })() : (s.options ?? []))
            : [],
          external_url: s.external_url || null,
          is_required: s.is_required !== false,
        })),
      }
      if (editing) {
        await employeeApi.updateTemplate(template.id, body)
        toast.success('Đã cập nhật template!')
      } else {
        await employeeApi.createTemplate(body)
        toast.success('Đã tạo template mới!')
      }
      onSave()
    } catch (e) { toast.error(e?.response?.data?.detail ?? 'Thất bại.') }
    finally { setSaving(false) }
  }

  const STEP_TYPES = [
    { value: 'copy_paste', label: 'Copy-Paste', tip: 'Nhân viên copy nội dung và dán vào nơi quy định.' },
    { value: 'question',   label: 'Câu hỏi',    tip: 'Thu thập phản hồi / cảm nhận của nhân viên.' },
    { value: 'checklist',  label: 'Checklist',  tip: 'Máy tự kiểm tra hoặc nhân viên tick từng mục.' },
    { value: 'upload',     label: 'Upload',     tip: 'Nhân viên upload file/hình ảnh.' },
    { value: 'review',     label: 'Xem lại',    tip: 'Nhân viên xem nội dung và xác nhận.' },
    { value: 'link',       label: 'Link ngoài', tip: 'Mở link ngoài (YouTube Studio, Drive, ...).' },
    { value: 'post_check', label: 'Post-Check', tip: 'Kiểm tra sau khi đăng (comment, view ...).' },
  ]

  return (
    <div className='fixed inset-0 z-[9990] flex items-start justify-center p-3 sm:p-4 md:p-5 overflow-y-auto'
      style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)' }} onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className='bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-sm sm:max-w-md md:max-w-lg lg:max-w-2xl max-h-[92vh] flex flex-col shadow-2xl my-6'
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 p-4 sm:p-5 border-b border-white/[0.06]">
          <h2 className="text-sm font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4 min-w-0">
            <ClipboardList size={15} className="text-violet-400 shrink-0" />
            <span className="truncate min-w-0">{editing ? 'Sửa Template Quy Trình' : 'Tạo Template Mới'}</span>
          </h2>
          <Tooltip text="Đóng (Esc)." position="left"><button onClick={onClose} className={cn(ICON_BTN, 'shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center')}><X size={16} /></button></Tooltip>
        </div>

        <div className="flex-1 overflow-auto p-4 sm:p-5 space-y-2 sm:space-y-3 md:space-y-4">
          {/* Basic info */}
          <div className="space-y-3">
            <div>
              <label className={LABEL}>Tiêu đề quy trình *</label>
              <Tooltip text="Tên rõ ràng, ngắn gọn. VD: Đăng video TikTok hàng ngày." position="right" maxWidth={260} className="w-full">
                <input value={title} onChange={e => setTitle(e.target.value)} className={INPUT} placeholder="VD: Đăng video TikTok hàng ngày" />
              </Tooltip>
            </div>
            <div>
              <label className={LABEL}>Mô tả</label>
              <Tooltip text="Giải thích mục đích và phạm vi áp dụng của quy trình." position="right" maxWidth={240} className="w-full">
                <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} className={TEXTAREA} placeholder="Mục đích quy trình này..." />
              </Tooltip>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
              <div>
                <label className={LABEL}>Vũ trụ (Universe)</label>
                <Tooltip text="Gắn quy trình này với 1 Universe cụ thể, hoặc để trống cho tất cả." position="top" maxWidth={240} className="w-full">
                  <select value={universeId} onChange={e => setUniverseId(e.target.value)} className={SELECT}>
                    <option value="">Chung (tất cả)</option>
                    {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </Tooltip>
              </div>
              <div>
                <label className={LABEL}>Thời gian ước tính</label>
                <Tooltip text="Bao nhiêu phút nhân viên cần để hoàn thành quy trình." position="top" maxWidth={220}>
                  <div className="relative">
                    <input type="number" value={estimatedMins} onChange={e => setEstMins(e.target.value)} min={5} max={480} className={INPUT} />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-white/30">phút</span>
                  </div>
                </Tooltip>
              </div>
              <div>
                <label className={LABEL}>Độ phức tạp (1-5)</label>
                <Tooltip text="1 = rất đơn giản, 5 = phức tạp / cần kỹ năng cao." position="top" maxWidth={220} className="w-full">
                  <input type="number" value={complexity} onChange={e => setComplexity(e.target.value)} min={1} max={5} className={INPUT} />
                </Tooltip>
              </div>
            </div>
          </div>

          {/* Steps */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-semibold text-gray-400 flex items-center gap-1.5">
                <Layers size={12} /> Các bước ({steps.length})
                <Tooltip text="Nhân viên thực hiện từng bước theo thứ tự. Không thể bỏ qua hoặc đảo thứ tự." maxWidth={260}>
                  <Info size={11} className="text-gray-600 hover:text-gray-400 cursor-help" />
                </Tooltip>
              </label>
              <Tooltip text="Thêm bước mới vào cuối quy trình." position="left" maxWidth={200}>
                <button onClick={addStep} className={`${BTN_GHOST} text-xs py-1`}><Plus size={12} /> Thêm bước</button>
              </Tooltip>
            </div>

            {steps.length === 0 && (
              <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-white/25">
                Chưa có bước nào. Nhấn "+ Thêm bước" để bắt đầu.
              </div>
            )}

            <div className="space-y-3">
              {steps.map((step, idx) => (
                <div key={idx} className="rounded-xl border border-white/10 bg-white/[0.02] p-3 sm:p-4 md:p-5 space-y-3">
                  <div className="flex flex-row items-center gap-2">
                    <span className="text-[10px] font-bold text-white/25 w-5 text-center">#{idx + 1}</span>
                    <Tooltip text={STEP_TYPES.find(t => t.value === step.step_type)?.tip ?? ''} position="top" maxWidth={220} className="w-full">
                      <select value={step.step_type} onChange={e => updateStep(idx, 'step_type', e.target.value)}
                        className={`${SELECT} text-xs py-1.5 min-h-[40px]`} style={{ maxWidth: 150 }}>
                        {STEP_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </select>
                    </Tooltip>
                    <Tooltip text="Xóa bước này khỏi quy trình." position="top" maxWidth={160}>
                      <button onClick={() => removeStep(idx)} className="ml-auto p-1.5 rounded-lg text-red-400/50 hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center">
                        <Trash2 size={12} />
                      </button>
                    </Tooltip>
                  </div>
                  <Tooltip text="Tiêu đề ngắn hiển thị cho nhân viên khi làm bước này." position="right" maxWidth={240} className="w-full">
                    <input value={step.title} onChange={e => updateStep(idx, 'title', e.target.value)}
                      className={`${INPUT} text-xs py-1.5`} placeholder="Tiêu đề bước *" />
                  </Tooltip>
                  <Tooltip text="Hướng dẫn chi tiết hơn, nhân viên đọc để hiểu phải làm gì." position="right" maxWidth={260} className="w-full">
                    <input value={step.instruction ?? ''} onChange={e => updateStep(idx, 'instruction', e.target.value)}
                      className={`${INPUT} text-xs py-1.5`} placeholder="Hướng dẫn bổ sung (tùy chọn)" />
                  </Tooltip>
                  {(step.step_type === 'copy_paste' || step.step_type === 'review') && (
                    <Tooltip text="Nội dung nhân viên cần copy hoặc xem lại." position="right" maxWidth={220} className="w-full">
                      <textarea value={step.content ?? ''} onChange={e => updateStep(idx, 'content', e.target.value)}
                        rows={3} className={`${TEXTAREA} text-xs`} placeholder="Nội dung cần copy / review..." />
                    </Tooltip>
                  )}
                  {step.step_type === 'link' && (
                    <Tooltip text="URL đầy đủ để mở link trong trình duyệt (vd: https://studio.youtube.com)." position="right" maxWidth={260} className="w-full">
                      <input value={step.external_url ?? ''} onChange={e => updateStep(idx, 'external_url', e.target.value)}
                        className={`${INPUT} text-xs py-1.5`} placeholder="https://..." />
                    </Tooltip>
                  )}
                  {(step.step_type === 'question' || step.step_type === 'checklist') && (
                    <div>
                      <label className="text-[10px] text-white/30 mb-1 flex items-center gap-1">
                        Options (JSON)
                        <Tooltip text='Mảng JSON các lựa chọn. Ví dụ: [{"emoji":"✅","label":"Đã làm","value":"done"}]' maxWidth={280} position="top">
                          <Info size={10} className="text-gray-600 cursor-help" />
                        </Tooltip>
                      </label>
                      <textarea
                        value={typeof step.options === 'string' ? step.options : JSON.stringify(step.options || [], null, 2)}
                        onChange={e => { try { updateStep(idx, 'options', JSON.parse(e.target.value)) } catch { updateStep(idx, 'options', e.target.value) } }}
                        rows={3} className={`${TEXTAREA} text-xs font-mono`}
                        placeholder='[{"emoji":"✅","label":"Đã làm","value":"done"}]' />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 border-t border-white/[0.06] flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <Tooltip text={editing ? 'Lưu thay đổi cho template.' : 'Tạo template mới với các bước đã cấu hình.'} position="top" maxWidth={240}>
            <button onClick={handleSave} disabled={saving} className={`flex-1 ${BTN_PRIMARY}`}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              {editing ? 'Cập nhật template' : 'Tạo template'}
            </button>
          </Tooltip>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Assign Task Modal ─────────────────────────────────────────────────────────
function AssignModal({ templates, team, onSave, onClose }) {
  const [templateId, setTemplateId]   = useState('')
  const [userId, setUserId]           = useState('')
  const [assignedDate, setDate]       = useState(new Date().toISOString().slice(0, 10))
  const [saving, setSaving]           = useState(false)

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  async function handleSave() {
    if (!templateId) return toast.error('Chọn template quy trình.')
    if (!userId) return toast.error('Chọn nhân viên cần giao việc.')
    setSaving(true)
    try {
      await employeeApi.assignTask({ template_id: Number(templateId), user_id: Number(userId), assigned_date: assignedDate || null })
      toast.success('Đã giao việc thành công!')
      onSave()
    } catch (e) { toast.error(e?.response?.data?.detail ?? 'Thất bại.') }
    finally { setSaving(false) }
  }

  const selectedTemplate = templates.find(t => String(t.id) === String(templateId))

  return (
    <div className='fixed inset-0 z-[9990] flex items-center justify-center p-4 overflow-y-auto'
      style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)' }} onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className='bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-sm shadow-2xl max-h-[90vh] overflow-y-auto my-6' onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 p-4 sm:p-5 border-b border-white/[0.06]">
          <h2 className="text-sm font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <UserCheck size={15} className="text-violet-400 shrink-0" /> Giao Việc Cho Nhân Viên
          </h2>
          <button onClick={onClose} className={cn(ICON_BTN, 'shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center')}><X size={16} /></button>
        </div>
        <div className="p-4 sm:p-5 space-y-2 sm:space-y-3 md:space-y-4">
          <div>
            <label className={LABEL}>Template quy trình *</label>
            <Tooltip text="Chọn quy trình chuẩn sẽ giao cho nhân viên." position="right" maxWidth={240} className="w-full">
              <select value={templateId} onChange={e => setTemplateId(e.target.value)} className={SELECT}>
                <option value="">— Chọn template —</option>
                {templates.map(t => <option key={t.id} value={t.id}>{t.title} ({t.step_count ?? 0} bước · {t.estimated_minutes}min)</option>)}
              </select>
            </Tooltip>
            {selectedTemplate && (
              <div className="mt-2 px-3 py-2 rounded-lg bg-violet-500/10 border border-violet-500/20 text-xs text-white/60 break-words">
                📋 {selectedTemplate.description ?? 'Không có mô tả.'} · Cấp {selectedTemplate.complexity_level}
              </div>
            )}
          </div>
          <div>
            <label className={LABEL}>Nhân viên nhận việc *</label>
            <Tooltip text="Chọn nhân viên sẽ thực hiện quy trình này." position="right" maxWidth={220} className="w-full">
              <select value={userId} onChange={e => setUserId(e.target.value)} className={SELECT}>
                <option value="">— Chọn nhân viên —</option>
                {team.map(m => <option key={m.user_id} value={m.user_id}>{m.full_name ?? m.username ?? `User #${m.user_id}`} {m.current_streak > 0 ? `🔥${m.current_streak}` : ''}</option>)}
              </select>
            </Tooltip>
          </div>
          <div>
            <label className={LABEL}>Ngày thực hiện</label>
            <Tooltip text="Ngày nhân viên cần hoàn thành nhiệm vụ. Mặc định hôm nay." position="right" maxWidth={240} className="w-full">
              <input type="date" value={assignedDate} onChange={e => setDate(e.target.value)} className={INPUT} />
            </Tooltip>
          </div>
        </div>
        <div className="p-4 sm:p-5 border-t border-white/[0.06] flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <Tooltip text="Xác nhận giao việc. Nhân viên sẽ thấy nhiệm vụ này trong dashboard." position="top" maxWidth={280}>
            <button onClick={handleSave} disabled={saving} className={`flex-1 ${BTN_PRIMARY}`}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <UserCheck size={14} />}
              Giao việc
            </button>
          </Tooltip>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Behavior Insights ────────────────────────────────────────────────────────
function BehaviorInsights({ insights }) {
  if (!insights) return <div className="text-xs text-white/30 py-2">Chưa có dữ liệu phân tích.</div>

  if (typeof insights === 'string') {
    return <div className="text-xs text-white/65 whitespace-pre-wrap break-words leading-relaxed font-mono bg-gray-950 rounded-xl p-3 border border-white/[0.06]">{insights}</div>
  }

  // Structured rendering — field names must match employee_workflow_service.get_behavior_insights():
  // {problem_steps: [...], fastest_employees: [...]}. Backend has no "suggestions" field.
  const stuck      = insights.problem_steps ?? []
  const fastUsers  = insights.fastest_employees ?? []
  const suggestions = insights.suggestions ?? []

  return (
    <div className="space-y-3">
      {stuck.length > 0 && (
        <div className="rounded-xl bg-red-500/5 border border-red-500/20 p-3">
          <h4 className="text-xs font-semibold text-red-400 mb-2 flex items-center gap-1.5"><AlertTriangle size={11} /> Bước hay bị stuck</h4>
          <div className="space-y-1">
            {stuck.map((s, i) => (
              <div key={i} className="flex items-center gap-2 sm:gap-3 md:gap-4 text-xs text-white/60">
                <Hash size={10} className="text-red-400/50" />
                <span className="flex-1 min-w-0 truncate">{s.step_title ?? s.title ?? `Step #${s.step_id ?? i}`}</span>
                <span className="text-red-400/70 shrink-0">{s.avg_retries ?? s.retry_count ?? '?'} retry TB</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {fastUsers.length > 0 && (
        <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-3">
          <h4 className="text-xs font-semibold text-emerald-400 mb-2 flex items-center gap-1.5"><TrendingUp size={11} /> Nhân viên hiệu suất cao</h4>
          <div className="space-y-1">
            {fastUsers.map((u, i) => (
              <div key={i} className="flex items-center gap-2 sm:gap-3 md:gap-4 text-xs text-white/60">
                <div className="w-5 h-5 rounded-full bg-emerald-500/15 flex items-center justify-center text-[9px] font-bold text-emerald-400">{i + 1}</div>
                <span className="flex-1 min-w-0 truncate">{u.full_name ?? u.username ?? `User #${u.user_id}`}</span>
                <span className="text-emerald-400/70">{u.avg_minutes ?? '?'}min TB</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {suggestions.length > 0 && (
        <div className="rounded-xl bg-blue-500/5 border border-blue-500/20 p-3">
          <h4 className="text-xs font-semibold text-blue-400 mb-2 flex items-center gap-1.5"><Brain size={11} /> Gợi ý cải thiện</h4>
          <div className="space-y-1.5">
            {suggestions.map((s, i) => (
              <div key={i} className="flex items-start gap-2 sm:gap-3 md:gap-4 text-xs text-white/60">
                <ArrowRight size={10} className="text-blue-400/50 mt-0.5 shrink-0" />
                <span className="flex-1 min-w-0 break-words">{typeof s === 'string' ? s : s.text ?? s.suggestion ?? JSON.stringify(s)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {(!stuck.length && !fastUsers.length && !suggestions.length) && (
        <div className="text-xs text-white/65 whitespace-pre-wrap break-words leading-relaxed bg-gray-950 rounded-xl p-3 border border-white/[0.06] font-mono">
          {JSON.stringify(insights, null, 2)}
        </div>
      )}
    </div>
  )
}

// ─── Admin View ────────────────────────────────────────────────────────────────
function AdminView({ team, insights, onRefresh }) {
  const [templates,       setTemplates]       = useState([])
  const [allAssignments,  setAllAssignments]  = useState([])
  const [universes,       setUniverses]       = useState([])
  const [loadingTpl,      setLoadingTpl]      = useState(false)
  const [loadingAsgn,     setLoadingAsgn]     = useState(false)
  const [showTplModal,    setShowTplModal]    = useState(false)
  const [editingTpl,      setEditingTpl]      = useState(null)
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [filterStatus,    setFilterStatus]    = useState('')
  const [filterUser,      setFilterUser]      = useState('')
  const [confirmDelete,   setConfirmDelete]   = useState(null)
  const [detailId,        setDetailId]        = useState(null)
  const [utilLoading,     setUtilLoading]     = useState({})

  async function loadTemplates() {
    setLoadingTpl(true)
    try {
      const r = await employeeApi.templates()
      setTemplates(Array.isArray(r?.data) ? r.data : (r?.data?.templates ?? []))
    } catch { toast.error('Không tải được templates.') }
    finally { setLoadingTpl(false) }
  }

  async function loadAssignments() {
    setLoadingAsgn(true)
    try {
      const params = {}
      if (filterStatus) params.status = filterStatus
      if (filterUser)   params.user_id = Number(filterUser)
      const r = await employeeApi.allAssignments(params)
      setAllAssignments(Array.isArray(r?.data) ? r.data : (r?.data?.assignments ?? []))
    } catch { toast.error('Không tải được danh sách assignments.') }
    finally { setLoadingAsgn(false) }
  }

  useEffect(() => {
    loadTemplates()
    universeApi.listUniverses({ limit: 50 }).then(r => {
      const list = r?.data?.items ?? r?.data ?? []
      setUniverses(Array.isArray(list) ? list : [])
    }).catch(() => {})
  }, [])

  useEffect(() => { loadAssignments() }, [filterStatus, filterUser])

  async function deleteTemplate(id) {
    try {
      await employeeApi.deleteTemplate(id)
      toast.success('Đã xóa template.')
      loadTemplates()
    } catch (e) { toast.error(e?.response?.data?.detail ?? 'Xóa thất bại.') }
    finally { setConfirmDelete(null) }
  }

  // Admin utilities
  async function runUtil(key, fn, successMsg) {
    setUtilLoading(p => ({ ...p, [key]: true }))
    try {
      const r = await fn()
      toast.success(successMsg + (r?.data ? ` (${JSON.stringify(r.data)})` : ''))
    } catch (e) { toast.error(e?.response?.data?.detail ?? 'Thất bại.') }
    finally { setUtilLoading(p => ({ ...p, [key]: false })) }
  }

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {/* ── Templates ── */}
      <Section title={`Templates (${templates.length})`} icon={ClipboardList} color="text-violet-400">
        <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
          <p className="text-xs text-white/30">Quy trình chuẩn dùng để giao việc cho nhân viên.</p>
          <Tooltip text="Tạo template quy trình mới với các bước tùy chỉnh." position="left" maxWidth={240}>
            <button onClick={() => { setEditingTpl(null); setShowTplModal(true) }} className={`${BTN_GHOST} text-xs py-1 shrink-0`}>
              <Plus size={12} /> Tạo template
            </button>
          </Tooltip>
        </div>
        {loadingTpl ? (
          <div className="flex justify-center py-4"><Loader2 size={18} className="animate-spin text-white/30" /></div>
        ) : templates.length === 0 ? (
          <div className="text-xs text-white/25 py-3 text-center rounded-xl border border-dashed border-white/[0.07]">Chưa có template. Tạo cái đầu tiên!</div>
        ) : (
          <div className="space-y-2 sm:space-y-3 md:space-y-4">
            {templates.map(t => (
              <div key={t.id} className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 flex items-center gap-2 sm:gap-3 md:gap-4">
                <div className="w-7 h-7 rounded-lg bg-violet-500/15 flex items-center justify-center flex-shrink-0">
                  <ClipboardList size={13} className="text-violet-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
                    <span className="text-xs font-semibold text-white/85 truncate min-w-0">{t.title}</span>
                    {!t.is_active && (
                      <Tooltip text="Template này đang tắt, không thể giao việc." position="top" maxWidth={200}>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-gray-700 text-gray-500">Tắt</span>
                      </Tooltip>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-[10px] text-white/30 mt-0.5">
                    <span className="flex flex-row items-center gap-0.5"><Layers size={9} /> {t.step_count ?? 0} bước</span>
                    <span className="flex flex-row items-center gap-0.5"><Clock size={9} /> ~{t.estimated_minutes}min</span>
                    <span className="flex flex-row items-center gap-0.5"><Target size={9} /> Cấp {t.complexity_level}</span>
                  </div>
                </div>
                <div className="flex flex-row items-center gap-1">
                  <Tooltip text="Sửa nội dung và các bước của template này." position="left" maxWidth={200}>
                    <button onClick={() => { setEditingTpl(t); setShowTplModal(true) }} className={cn(ICON_BTN, 'min-h-[40px] min-w-[40px] flex items-center justify-center')}><Edit2 size={13} /></button>
                  </Tooltip>
                  <Tooltip text="Xóa vĩnh viễn template này." position="left" maxWidth={160}>
                    <button onClick={() => setConfirmDelete(t)} className="p-1.5 rounded-lg text-red-400/40 hover:text-red-400 hover:bg-red-500/10 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center">
                      <Trash2 size={13} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* ── All Assignments ── */}
      <Section title={`Tất Cả Assignments (${allAssignments.length})`} icon={Briefcase} color="text-blue-400" defaultOpen={false}>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4 mb-3">
          {/* Status filter */}
          <div className="flex gap-1 flex-wrap">
            {[
              { v: '', l: 'Tất cả' }, { v: 'PENDING', l: 'Chờ' },
              { v: 'IN_PROGRESS', l: 'Đang làm' }, { v: 'COMPLETED', l: 'Xong' }, { v: 'OVERDUE', l: 'Trễ' },
            ].map(s => (
              <Tooltip key={s.v} text={`Lọc trạng thái: ${s.l}.`} position="top" maxWidth={140}>
                <button onClick={() => setFilterStatus(s.v)}
                  className={cn('px-2.5 py-1 rounded-lg text-xs transition-all min-h-[40px]',
                    filterStatus === s.v ? 'bg-blue-600 text-white' : 'bg-white/5 text-white/50 hover:bg-white/10')}>
                  {s.l}
                </button>
              </Tooltip>
            ))}
          </div>
          <Tooltip text="Lọc theo nhân viên cụ thể." position="top" maxWidth={180} className="w-full">
            <select value={filterUser} onChange={e => setFilterUser(e.target.value)}
              className="px-2.5 py-1 bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 focus:outline-none focus:border-violet-500/50 cursor-pointer min-h-[40px]">
              <option value="">Tất cả NV</option>
              {team.map(m => <option key={m.user_id} value={m.user_id}>{m.full_name ?? m.username ?? `User #${m.user_id}`}</option>)}
            </select>
          </Tooltip>
          <Tooltip text="Giao nhiệm vụ mới cho nhân viên từ template có sẵn." position="left" maxWidth={240}>
            <button onClick={() => setShowAssignModal(true)} className={`${BTN_GHOST} text-xs py-1 ml-auto`}>
              <Plus size={12} /> Giao việc
            </button>
          </Tooltip>
        </div>

        {loadingAsgn ? (
          <div className="flex justify-center py-4"><Loader2 size={18} className="animate-spin text-white/30" /></div>
        ) : allAssignments.length === 0 ? (
          <div className="text-xs text-white/25 py-3 text-center">Không có assignment nào.</div>
        ) : (
          <div className="space-y-2 sm:space-y-3 md:space-y-4">
            {allAssignments.map((a, i) => {
              const cfg = STATUS_CFG[a.status] ?? STATUS_CFG.PENDING
              // _assignment_to_dict() only returns assigned_to_id (no name) — resolve
              // the display name from the already-loaded team roster.
              const assignee = team.find(m => m.user_id === a.assigned_to_id)
              return (
                <div key={a.id ?? i} className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 flex items-center gap-2 sm:gap-3 md:gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-white/80 truncate">{a.template_title ?? a.title ?? `Assignment #${a.id}`}</div>
                    <div className="flex items-center flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                      <span className="flex flex-row items-center gap-1 text-[10px] text-white/30 min-w-0"><Users size={9} className="shrink-0" /><span className="truncate">{assignee?.full_name ?? assignee?.username ?? `User #${a.assigned_to_id}`}</span></span>
                      {a.assigned_date && <span className="flex flex-row items-center gap-1 text-[10px] text-white/30 shrink-0"><Calendar size={9} />{a.assigned_date}</span>}
                    </div>
                  </div>
                  <div className="flex flex-row items-center gap-2">
                    <Tooltip text={cfg.label} position="left" maxWidth={100}>
                      <span className={cn('text-[10px] px-2 py-0.5 rounded-full flex items-center gap-1', cfg.color, cfg.bg)}>
                        <span className={cn('w-1.5 h-1.5 rounded-full', cfg.dot)} />{cfg.label}
                      </span>
                    </Tooltip>
                    <Tooltip text="Xem chi tiết từng bước của assignment." position="left" maxWidth={200}>
                      <button onClick={() => setDetailId(a.id)} className={cn(ICON_BTN, 'min-h-[40px] min-w-[40px] flex items-center justify-center')}><Eye size={13} /></button>
                    </Tooltip>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Section>

      {/* ── Team Overview ── */}
      <Section title={`Đội Ngũ (${team?.length ?? 0})`} icon={Users} color="text-purple-400" defaultOpen={false}>
        {!team?.length ? (
          <div className="text-xs text-white/25">Chưa có dữ liệu đội ngũ.</div>
        ) : (
          <div className="space-y-2 sm:space-y-3 md:space-y-4">
            {team.map((member, i) => (
              <div key={member.user_id ?? i} className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 flex items-center gap-2 sm:gap-3 md:gap-4">
                <div className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center text-xs font-bold text-purple-400 shrink-0">
                  {(member.full_name ?? member.username ?? '?')[0].toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-white/80 truncate">
                    {member.full_name ?? member.username ?? `User #${member.user_id}`}
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3 md:gap-4 text-[10px] text-white/30 mt-0.5">
                    {member.role && <span>{member.role}</span>}
                    {member.total_completed != null && (
                      <Tooltip text={`Đã hoàn thành ${member.total_completed} task.`} position="top" maxWidth={160}>
                        <span className="text-emerald-400/70 flex items-center gap-0.5">
                          <CheckCircle2 size={9} /> {member.total_completed} done
                        </span>
                      </Tooltip>
                    )}
                  </div>
                </div>
                <div className="flex flex-row flex-wrap items-center gap-2">
                  {member.current_streak > 0 && (
                    <Tooltip text={`Streak: ${member.current_streak} ngày liên tiếp.`} position="left" maxWidth={180}>
                      <span className="flex items-center gap-1 text-[11px] text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">
                        <Flame size={10} />{member.current_streak}
                      </span>
                    </Tooltip>
                  )}
                  {member.accuracy_pct > 0 && (
                    <Tooltip text={`Độ chính xác: ${member.accuracy_pct}%.`} position="left" maxWidth={160}>
                      <span className="text-[10px] text-blue-400/70">{member.accuracy_pct}%</span>
                    </Tooltip>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* ── Behavior Insights ── */}
      <Section title="Phân Tích Hành Vi Nhân Viên" icon={Brain} color="text-indigo-400" defaultOpen={false}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="text-xs text-white/30">Bước nào hay bị stuck, ai làm nhanh nhất, gợi ý cải thiện.</p>
          <Tooltip text="Áp dụng gợi ý vào templates — tự động thêm hints vào bước hay bị stuck." position="left" maxWidth={280}>
            <button onClick={() => runUtil('apply', employeeApi.applyBehaviorSuggestions, 'Đã áp dụng gợi ý!')}
              disabled={!!utilLoading.apply}
              className={`${BTN_GHOST} text-xs py-1 shrink-0`}>
              {utilLoading.apply ? <Loader2 size={11} className="animate-spin" /> : <Brain size={11} />} Áp dụng gợi ý
            </button>
          </Tooltip>
        </div>
        <BehaviorInsights insights={insights} />
      </Section>

      {/* ── Admin Utilities ── */}
      <Section title="Tiện Ích Quản Trị" icon={Wrench} color="text-gray-400" defaultOpen={false}>
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          {[
            {
              key: 'seedBadges', icon: Trophy, label: 'Seed Huy Hiệu Mặc Định',
              tip: 'Tạo lại tất cả badge mặc định trong hệ thống (streak, accuracy, ...). Idempotent — an toàn khi chạy nhiều lần.',
              action: () => employeeApi.seedBadges(),
              success: 'Đã seed huy hiệu!',
            },
            {
              key: 'markOverdue', icon: Bell, label: 'Đánh Dấu Quá Hạn',
              tip: 'Trigger thủ công việc đánh dấu assignment quá hạn. Hệ thống tự chạy hàng ngày, dùng khi muốn cập nhật ngay.',
              action: () => employeeApi.markOverdue(),
              success: 'Đã đánh dấu quá hạn!',
            },
          ].map(util => {
            const Icon = util.icon
            return (
              <div key={util.key} className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 flex items-center gap-2 sm:gap-3 md:gap-4">
                <div className="w-8 h-8 rounded-lg bg-gray-700/60 flex items-center justify-center shrink-0">
                  <Icon size={14} className="text-gray-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-white/70">{util.label}</div>
                  <div className="text-[10px] text-white/30 mt-0.5 leading-relaxed">{util.tip}</div>
                </div>
                <Tooltip text={util.tip} position="left" maxWidth={260}>
                  <button onClick={() => runUtil(util.key, util.action, util.success)}
                    disabled={!!utilLoading[util.key]}
                    className={`${BTN_GHOST} text-xs py-1.5 shrink-0`}>
                    {utilLoading[util.key] ? <Loader2 size={12} className="animate-spin" /> : <ArrowRight size={12} />}
                    Chạy
                  </button>
                </Tooltip>
              </div>
            )
          })}
        </div>
      </Section>

      {/* Modals */}
      <AnimatePresence>
        {showTplModal && (
          <TemplateModal template={editingTpl} universes={universes}
            onSave={() => { setShowTplModal(false); loadTemplates(); onRefresh() }}
            onClose={() => setShowTplModal(false)} />
        )}
        {showAssignModal && (
          <AssignModal templates={templates.filter(t => t.is_active !== false)} team={team}
            onSave={() => { setShowAssignModal(false); loadAssignments(); onRefresh() }}
            onClose={() => setShowAssignModal(false)} />
        )}
        {confirmDelete && (
          <ConfirmModal title={`Xóa template "${confirmDelete.title}"?`}
            message="Template và tất cả bước sẽ bị xóa vĩnh viễn. Assignments đã tạo không bị ảnh hưởng."
            onConfirm={() => deleteTemplate(confirmDelete.id)} onCancel={() => setConfirmDelete(null)} />
        )}
        {detailId && (
          <AssignmentDetailModal key={detailId} assignId={detailId}
            onClose={() => setDetailId(null)} onRefresh={loadAssignments} />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function EmployeeWorkflowPage() {
  const { user } = useAuth()
  const isAdmin  = ['admin', 'superadmin', 'manager'].includes(user?.role)

  const [view,       setView]     = useState('staff')
  const [loading,    setLoading]  = useState(false)
  const [dashboard,  setDashboard] = useState(null)
  const [todayTask,  setTodayTask] = useState([])
  const [streak,     setStreak]   = useState(null)
  const [badges,     setBadges]   = useState([])
  const [staffStats, setStats]    = useState(null)
  const [team,       setTeam]     = useState([])
  const [insights,   setInsights] = useState(null)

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
        if (db.status === 'fulfilled') setDashboard(db.value?.data ?? null)

        // FIX: backend returns {has_task: bool, assignment: {...}} not {tasks: [...]}
        if (tt.status === 'fulfilled') {
          const d = tt.value?.data
          if (d?.has_task && d?.assignment) {
            setTodayTask([d.assignment])
          } else if (Array.isArray(d)) {
            setTodayTask(d)
          } else {
            setTodayTask([])
          }
        }

        if (st.status === 'fulfilled') setStreak(st.value?.data ?? null)
        if (bg.status === 'fulfilled') {
          const raw = bg.value?.data
          setBadges(Array.isArray(raw) ? raw : (raw?.badges ?? []))
        }
        if (stats.status === 'fulfilled') setStats(stats.value?.data ?? null)
      } else {
        const [tm, ins] = await Promise.allSettled([
          employeeApi.team(),
          employeeApi.behaviorInsights(),
        ])
        if (tm.status === 'fulfilled') {
          const raw = tm.value?.data
          setTeam(Array.isArray(raw) ? raw : (raw?.team ?? []))
        }
        if (ins.status === 'fulfilled') setInsights(ins.value?.data ?? null)
      }
    } finally { setLoading(false) }
  }, [view])

  useEffect(() => { load() }, [load])

  return (
    <div className="flex flex-col h-full">
      {/* ── Header ── */}
      <div className="flex-shrink-0 px-4 sm:px-6 pt-4 sm:pt-6 pb-3 sm:pb-4 border-b border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 md:gap-4 lg:gap-5">
          <div className="min-w-0">
            <h1 className="text-xl font-bold flex items-center gap-2 sm:gap-3 md:gap-4 min-w-0">
              <UserCheck size={22} className="text-emerald-400 shrink-0" />
              <span className="bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent truncate min-w-0">Workflow Nhân Viên</span>
            </h1>
            <p className="text-xs text-white/40 mt-1 mobile-hide">Dashboard · Streak · Huy hiệu · Giao việc · Templates · Phân tích hành vi</p>
          </div>

          <div className="flex flex-row flex-wrap items-center gap-2">
            {/* View switcher */}
            <div className="flex gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
              <Tooltip text="Dashboard cá nhân: nhiệm vụ hôm nay, streak, huy hiệu và tiến độ từng bước." position="bottom" maxWidth={280}>
                <button onClick={() => setView('staff')}
                  className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all min-h-[40px]',
                    view === 'staff' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-900/30' : 'text-white/50 hover:text-white/80')}>
                  <UserCheck size={11} /> Nhân Viên
                </button>
              </Tooltip>
              {isAdmin && (
                <Tooltip text="Quản lý đội ngũ, tạo template quy trình và giao việc (chỉ Admin)." position="bottom" maxWidth={280}>
                  <button onClick={() => setView('admin')}
                    className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all min-h-[40px]',
                      view === 'admin' ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/30' : 'text-white/50 hover:text-white/80')}>
                    <Settings size={11} /> Admin
                  </button>
                </Tooltip>
              )}
            </div>

            <Tooltip text="Làm mới dữ liệu từ server." position="bottom" maxWidth={160}>
              <button onClick={load} disabled={loading} className={cn(ICON_BTN, 'min-h-[40px] min-w-[40px] flex items-center justify-center')}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      {/* ── Content ── */}
      <div className="flex-1 overflow-auto px-4 sm:px-6 py-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-2 sm:gap-3 md:gap-4">
            <Loader2 size={28} className="animate-spin text-white/25" />
            <span className="text-xs text-white/25">Đang tải dữ liệu...</span>
          </div>
        ) : view === 'staff' ? (
          <StaffView
            dashboard={dashboard} todayTask={todayTask}
            streak={streak} badges={badges} stats={staffStats}
            onRefresh={load} />
        ) : (
          <AdminView team={team} insights={insights} onRefresh={load} />
        )}
      </div>
    </div>
  )
}



