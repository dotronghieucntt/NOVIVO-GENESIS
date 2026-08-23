/**
 * Staff Training Academy — Học viện đào tạo nhân sự (Module 13)
 *
 * 3 vai trò: Người Giao Việc + Người Thầy + Huấn Luyện Viên
 *
 * Tabs:
 *   Tab 1 — Hồ Sơ Của Tôi      : Skill radar + strengths/weaknesses + progress
 *   Tab 2 — Bài Tập             : Exercise queue + submit form + graded results
 *   Tab 3 — Quy Trình Chuẩn    : SOP assignments (start / complete)
 *   Tab 4 — Bảng Xếp Hạng      : Team leaderboard (admin only)
 *
 * Rewrite:
 *  - All legacy CSS → Tailwind tokens
 *  - Tooltip on every button + label
 *  - ConfirmModal for complete SOP (irreversible)
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  GraduationCap, BarChart2, BookOpen, Trophy, Star,
  Loader2, RefreshCw, ChevronDown, ChevronRight, Send,
  CheckCircle2, Clock, AlertTriangle, Zap, TrendingUp,
  Eye, Brain, Wrench, Lightbulb, X, Plus, Shield,
  Target, Users, Settings, Sliders, UserCheck,
} from 'lucide-react'
import { academyApi, sopApi } from '@/lib/api'
import { asArray } from '@/lib/normalize'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, TEXTAREA, SELECT, BTN_PRIMARY, BTN_GHOST, LABEL } from '@/lib/uiTokens'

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
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl"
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

// ─── Constants ─────────────────────────────────────────────────────────────────
const LEVEL_CONFIG = {
  observation: { label: 'Cấp 1 — Quan Sát',  color: 'text-blue-400',   bg: 'bg-blue-500/15',   icon: Eye,       days: 1 },
  analysis:    { label: 'Cấp 2 — Phân Tích', color: 'text-violet-400', bg: 'bg-violet-500/15', icon: Brain,     days: 2 },
  practice:    { label: 'Cấp 3 — Thực Hành', color: 'text-green-400',  bg: 'bg-green-500/15',  icon: Wrench,    days: 3 },
  creativity:  { label: 'Cấp 4 — Sáng Tạo',  color: 'text-amber-400',  bg: 'bg-amber-500/15',  icon: Lightbulb, days: 5 },
}

const STATUS_CONFIG = {
  pending:   { label: 'Chờ làm',   color: 'text-gray-500',  bg: 'bg-gray-800/60'     },
  submitted: { label: 'Đã nộp',    color: 'text-blue-400',  bg: 'bg-blue-500/15'     },
  graded:    { label: 'Đã chấm',   color: 'text-green-400', bg: 'bg-green-500/15'    },
  expired:   { label: 'Quá hạn',   color: 'text-red-400',   bg: 'bg-red-500/15'      },
}

const SKILL_EMOJIS = {
  posting_timing:     '🕐',
  thumbnail_quality:  '🖼️',
  qc_accuracy:        '🔍',
  hook_recognition:   '⚡',
  retention_analysis: '📊',
  transition_craft:   '🎬',
  comment_pattern:    '💬',
  script_structure:   '🏗️',
  data_speed:         '⚡',
  creative_judgment:  '🎯',
}

const SOP_STATUS_CFG = {
  pending:     { label: 'Chờ làm',    color: 'text-gray-500',  bg: 'bg-gray-800/60',   dot: 'bg-gray-600' },
  in_progress: { label: 'Đang làm',   color: 'text-blue-400',  bg: 'bg-blue-500/15',   dot: 'bg-blue-400' },
  completed:   { label: 'Hoàn thành', color: 'text-green-400', bg: 'bg-green-500/15',  dot: 'bg-green-400' },
  overdue:     { label: 'Quá hạn',    color: 'text-red-400',   bg: 'bg-red-500/15',    dot: 'bg-red-400' },
}

const SOP_CAT_CFG = {
  production:  { label: 'Sản Xuất',  color: 'text-violet-400' },
  qc:          { label: 'QC',         color: 'text-blue-400'   },
  publishing:  { label: 'Đăng Tải',  color: 'text-green-400'  },
  analytics:   { label: 'Phân Tích', color: 'text-amber-400'  },
  planning:    { label: 'Kế Hoạch',  color: 'text-pink-400'   },
  training:    { label: 'Đào Tạo',   color: 'text-cyan-400'   },
  other:       { label: 'Khác',       color: 'text-gray-500'   },
}

// 10 skill domains — must match backend models/academy.py SKILL_DOMAINS
const SKILL_DOMAINS = [
  { key: 'posting_timing',     label: 'Đăng đúng giờ',           emoji: '🕐' },
  { key: 'thumbnail_quality',  label: 'Chọn thumbnail',           emoji: '🖼️' },
  { key: 'qc_accuracy',        label: 'QC chính xác',             emoji: '🔍' },
  { key: 'hook_recognition',   label: 'Nhận biết Hook',           emoji: '⚡' },
  { key: 'retention_analysis', label: 'Phân tích Retention',      emoji: '📊' },
  { key: 'transition_craft',   label: 'Nhịp điệu & Transition',   emoji: '🎬' },
  { key: 'comment_pattern',    label: 'Đọc pattern comment',      emoji: '💬' },
  { key: 'script_structure',   label: 'Cấu trúc kịch bản',        emoji: '🏗️' },
  { key: 'data_speed',         label: 'Tốc độ xử lý dữ liệu',    emoji: '⚡' },
  { key: 'creative_judgment',  label: 'Phán đoán sáng tạo',       emoji: '🎯' },
]

// ─── SkillBar ─────────────────────────────────────────────────────────────────
function SkillBar({ skill }) {
  const pct   = skill.score || 50
  const color = pct >= 70 ? 'bg-green-400' : pct >= 50 ? 'bg-blue-400' : pct >= 35 ? 'bg-amber-400' : 'bg-red-400'
  const tcolor = pct >= 70 ? 'text-green-400' : pct >= 50 ? 'text-blue-400' : pct >= 35 ? 'text-amber-400' : 'text-red-400'
  return (
    <div className="flex items-center gap-2 sm:gap-3 md:gap-4 py-1">
      <span className="text-sm w-5 text-center flex-shrink-0">{skill.emoji || SKILL_EMOJIS[skill.key] || '📌'}</span>
      <span className="text-xs text-gray-500 w-20 sm:w-40 flex-shrink-0 truncate" title={skill.label}>{skill.label}</span>
      <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${color}`}
          initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.6, ease: 'easeOut' }}
        />
      </div>
      <span className={`text-xs font-mono w-10 text-right ${tcolor}`}>{pct.toFixed(0)}</span>
    </div>
  )
}

// ─── ScoreRing ────────────────────────────────────────────────────────────────
function ScoreRing({ score, size = 88 }) {
  const r     = (size - 10) / 2
  const circ  = 2 * Math.PI * r
  const pct   = Math.min(score / 100, 1)
  const color = score >= 82 ? '#f59e0b' : score >= 72 ? '#a78bfa' : score >= 55 ? '#60a5fa' : '#94a3b8'
  return (
    <svg width={size} height={size}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={8} />
      <motion.circle
        cx={size/2} cy={size/2} r={r}
        fill="none" stroke={color} strokeWidth={8} strokeLinecap="round"
        strokeDasharray={circ}
        initial={{ strokeDashoffset: circ }} animate={{ strokeDashoffset: circ * (1 - pct) }}
        transition={{ duration: 1, ease: 'easeOut' }}
        transform={`rotate(-90 ${size/2} ${size/2})`}
      />
      <text x={size/2} y={size/2} textAnchor="middle" dominantBaseline="central"
        fill={color} fontSize={20} fontWeight="bold">{Math.round(score)}</text>
    </svg>
  )
}

// ─── Tab 1: My Profile ────────────────────────────────────────────────────────
function ProfileTab({ profile, onRefresh, loading }) {
  if (!profile) return (
    <div className="flex items-center justify-center h-full">
      <Loader2 className="animate-spin text-violet-400" size={24} />
    </div>
  )

  const strengths  = profile.strengths  || []
  const weaknesses = profile.weaknesses || []
  const skills     = profile.skills     || []
  const progress   = profile.progress_series || []

  return (
    <div className="flex flex-col lg:flex-row gap-4 lg:gap-6 p-4 lg:p-6 h-full overflow-y-auto">
      {/* Left column */}
      <div className="w-full lg:w-64 lg:flex-shrink-0 space-y-2 sm:space-y-3 md:space-y-4">
        {/* Overall score */}
        <div className="p-4 rounded-2xl bg-gray-900 border border-gray-800 flex flex-col items-center gap-2 sm:gap-3 md:gap-4">
          <div className="flex items-center justify-between w-full mb-1">
            <span className="text-[10px] text-gray-600 uppercase tracking-wider">Overall Score</span>
            <Tooltip text="Tải lại hồ sơ kỹ năng." position="left" maxWidth={180}>
              <button onClick={onRefresh} className="p-1.5 rounded-lg text-gray-600 hover:text-white hover:bg-gray-800 transition-colors">
                <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
          </div>
          <ScoreRing score={profile.overall_score || 50} />
          <div className="text-center">
            <p className="text-sm font-semibold text-white">Overall Score</p>
            <p className="text-xs text-gray-600">/100</p>
          </div>
          <div className="flex gap-2 sm:gap-3 md:gap-4 w-full">
            {profile.ready_for_complex && (
              <span className="flex-1 text-center text-[10px] px-1.5 py-1 rounded-lg bg-violet-500/20 text-violet-300">
                Sẵn sàng việc phức tạp
              </span>
            )}
            {profile.can_mentor_others && (
              <span className="flex-1 text-center text-[10px] px-1.5 py-1 rounded-lg bg-amber-500/20 text-amber-300">
                🏆 Có thể dạy người mới
              </span>
            )}
          </div>
        </div>

        {/* Exercise stats */}
        <div className="p-4 rounded-2xl bg-gray-900 border border-gray-800 space-y-2 sm:space-y-3 md:space-y-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Bài Tập</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
            {[
              { label: 'Tổng',       value: profile.exercises_total      || 0,                       color: 'text-white' },
              { label: 'Hoàn thành', value: profile.exercises_completed  || 0,                       color: 'text-green-400' },
              { label: 'Đã chấm',    value: profile.exercises_graded     || 0,                       color: 'text-blue-400' },
              { label: 'Điểm TB',    value: `${(profile.avg_exercise_score || 0).toFixed(1)}/10`,   color: 'text-amber-400' },
            ].map(s => (
              <div key={s.label} className="text-center">
                <p className={`text-lg font-bold ${s.color}`}>{s.value}</p>
                <p className="text-xs text-gray-600">{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Progress chart */}
        {progress.length > 1 && (
          <div className="p-4 rounded-2xl bg-gray-900 border border-gray-800">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Tiến Bộ</p>
            <div className="flex items-end gap-1 h-12">
              {progress.slice(-6).map((p, i) => {
                const h = Math.max(4, (p.score / 100) * 48)
                return (
                  <div key={i} className="flex-1 flex flex-col items-center gap-0.5">
                    <motion.div
                      className="w-full bg-violet-500/60 rounded-sm"
                      initial={{ height: 0 }} animate={{ height: h }} transition={{ delay: i * 0.05 }}
                    />
                    <span className="text-[8px] text-gray-700">{p.month.slice(5)}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Right column — skill matrix */}
      <div className="flex-1 space-y-2 sm:space-y-3 md:space-y-4">
        {strengths.length > 0 && (
          <div className="p-4 rounded-2xl bg-green-500/5 border border-green-500/20">
            <p className="text-xs font-semibold text-green-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Star size={12} /> Điểm Mạnh
            </p>
            <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4">
              {strengths.map(s => (
                <span key={s.key} className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-green-500/20 text-green-300">
                  {s.emoji || SKILL_EMOJIS[s.key]} {s.label}
                  <span className="font-mono text-green-200/70">{s.score?.toFixed(0)}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {weaknesses.length > 0 && (
          <div className="p-4 rounded-2xl bg-red-500/5 border border-red-500/20">
            <p className="text-xs font-semibold text-red-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Target size={12} /> Đang Cải Thiện
            </p>
            <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4">
              {weaknesses.map(s => (
                <span key={s.key} className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-red-500/20 text-red-300">
                  {s.emoji || SKILL_EMOJIS[s.key]} {s.label}
                  <span className="font-mono text-red-200/70">{s.score?.toFixed(0)}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="p-4 rounded-2xl bg-gray-900/60 border border-gray-800">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Ma Trận Kỹ Năng</p>
          <div className="space-y-0.5">
            {skills.map(s => <SkillBar key={s.key} skill={s} />)}
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── ExerciseCard ─────────────────────────────────────────────────────────────
function ExerciseCard({ ex, onSubmitDone, isAdmin = false }) {
  const [expanded, setExpanded]     = useState(false)
  const [response, setResponse]     = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const [grading, setGrading]       = useState(false)

  const cfg = LEVEL_CONFIG[ex.level] || LEVEL_CONFIG.observation
  const st  = STATUS_CONFIG[ex.status] || STATUS_CONFIG.pending
  const LevelIcon = cfg.icon
  const isOverdue = ex.deadline && new Date(ex.deadline) < new Date()
  const sub = ex.submission

  async function handleSubmit() {
    if (!response.trim()) { toast.error('Hãy nhập bài làm của bạn'); return }
    setSubmitting(true); setConfirmSubmit(false)
    try {
      await academyApi.submit(ex.id, response)
      toast.success('Đã nộp! AI đang chấm điểm...')
      onSubmitDone()
      setExpanded(false)
    } catch {
      toast.error('Lỗi khi nộp bài')
    } finally { setSubmitting(false) }
  }

  async function handleAdminGrade() {
    setGrading(true)
    try {
      await academyApi.grade(ex.id)
      toast.success('Đã kích hoạt chấm điểm — tải lại sau vài giây')
      onSubmitDone()
    } catch { toast.error('Lỗi chấm bài') } finally { setGrading(false) }
  }

  const correctElements    = (() => { try { return JSON.parse(sub?.correct_elements || '[]') } catch { return [] } })()
  const improvementAreas   = (() => { try { return JSON.parse(sub?.improvement_areas || '[]') } catch { return [] } })()

  return (
    <motion.div
      layout
      className={`rounded-2xl border transition-all ${
        ex.status === 'pending' && !isOverdue ? 'bg-gray-900 border-gray-700' :
        ex.status === 'graded'               ? 'bg-green-500/5 border-green-500/20' :
        ex.status === 'expired'              ? 'bg-red-500/5 border-red-500/10 opacity-60' :
        'bg-gray-900/60 border-gray-800'
      }`}
    >
      <button className="w-full text-left p-3 sm:p-4 md:p-5" onClick={() => setExpanded(v => !v)}>
        <div className="flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap mb-1.5">
              <span className={`flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.color}`}>
                <LevelIcon size={10} /> {cfg.label}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${st.bg} ${st.color}`}>{st.label}</span>
              {isOverdue && ex.status === 'pending' && (
                <span className="text-xs text-red-400 flex items-center gap-0.5">
                  <AlertTriangle size={10} /> Quá hạn
                </span>
              )}
            </div>
            <p className="font-semibold text-gray-100 text-sm leading-snug break-words">{ex.title}</p>
            {ex.deadline && (
              <p className="text-[10px] text-gray-600 mt-1 flex items-center gap-1">
                <Clock size={10} /> Hạn: {new Date(ex.deadline).toLocaleDateString('vi-VN')}
              </p>
            )}
          </div>
          <div className="ml-2 text-gray-600 flex-shrink-0">
            {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </div>
        </div>
        {sub?.score != null && (
          <div className="mt-2 flex items-center gap-2 sm:gap-3 md:gap-4">
            <div className="flex-1 h-1 bg-gray-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${sub.score >= 7 ? 'bg-green-400' : sub.score >= 5 ? 'bg-blue-400' : 'bg-amber-400'}`}
                style={{ width: `${sub.score * 10}%` }}
              />
            </div>
            <span className={`text-xs font-bold ${sub.score >= 7 ? 'text-green-400' : 'text-blue-400'}`}>{sub.score}/10</span>
          </div>
        )}
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-0 border-t border-gray-800 space-y-2 sm:space-y-3 md:space-y-4">
              <div className="pt-4">
                <p className="text-[10px] text-gray-600 uppercase tracking-wider mb-1.5">Nhiệm vụ</p>
                <p className="text-sm text-gray-300 leading-relaxed break-words">{ex.instruction}</p>
              </div>
              {ex.hint && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                  <p className="text-[10px] text-amber-400 uppercase tracking-wider mb-1">Gợi ý</p>
                  <p className="text-xs text-amber-200/80 break-words">{ex.hint}</p>
                </div>
              )}
              {sub?.score != null && (
                <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/20 space-y-2 sm:space-y-3 md:space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-green-300">Kết quả chấm điểm</p>
                    <span className="text-lg font-bold text-green-300">{sub.score}/10</span>
                  </div>
                  <p className="text-xs text-gray-300 break-words">{sub.feedback}</p>
                  {correctElements.length > 0 && (
                    <div>
                      <p className="text-[10px] text-green-400 mb-0.5">Làm tốt:</p>
                      {correctElements.map((c, i) => <p key={i} className="text-xs text-gray-400 break-words">• {c}</p>)}
                    </div>
                  )}
                  {improvementAreas.length > 0 && (
                    <div>
                      <p className="text-[10px] text-amber-400 mb-0.5">Cải thiện:</p>
                      {improvementAreas.map((c, i) => <p key={i} className="text-xs text-gray-400 break-words">• {c}</p>)}
                    </div>
                  )}
                </div>
              )}
              {ex.status === 'pending' && !isOverdue && (
                <div className="space-y-2 sm:space-y-3 md:space-y-4">
                  <label className={LABEL}>Bài làm của bạn</label>
                  <textarea
                    value={response} onChange={e => setResponse(e.target.value)}
                    placeholder="Nhập bài làm chi tiết tại đây..." rows={6}
                    className={`${TEXTAREA}`}
                  />
                  <Tooltip text="Nộp bài — AI sẽ tự động chấm điểm và cập nhật kỹ năng." position="top" maxWidth={280}>
                    <button
                      onClick={() => setConfirmSubmit(true)} disabled={submitting}
                      className={`w-full ${BTN_PRIMARY}`}
                    >
                      {submitting
                        ? <><Loader2 size={14} className="animate-spin" /> Đang nộp...</>
                        : <><Send size={14} /> Nộp bài — AI chấm điểm</>}
                    </button>
                  </Tooltip>
                </div>
              )}
              {isAdmin && ex.status === 'submitted' && !sub?.score && (
                <Tooltip text="Kích hoạt AI chấm bài ngay (admin) — bình thường chấm tự động trong nền." position="top" maxWidth={280} className="w-full">
                  <button onClick={handleAdminGrade} disabled={grading} className={`w-full ${BTN_GHOST} text-violet-400 border-violet-500/30 hover:bg-violet-500/10 text-xs`}>
                    {grading ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />}
                    Chấm ngay (Admin)
                  </button>
                </Tooltip>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmSubmit && (
          <ConfirmModal
            title="Nộp bài tập?"
            message="Sau khi nộp, AI sẽ chấm điểm và cập nhật kỹ năng. Không thể chỉnh sửa lại bài đã nộp."
            onConfirm={handleSubmit} onCancel={() => setConfirmSubmit(false)}
            confirmLabel="Nộp bài" danger={false}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─── ExercisesTab ─────────────────────────────────────────────────────────────
function ExercisesTab({ exercises, onRefresh, loading, isAdmin = false }) {
  const [generating, setGenerating]   = useState(false)
  const [filterStatus, setFilterStatus] = useState('')
  const [confirmGen, setConfirmGen]   = useState(false)

  async function handleGenerate() {
    setGenerating(true); setConfirmGen(false)
    try {
      await academyApi.generateExercise({})
      toast.success('Bài tập mới đã được tạo!')
      onRefresh()
    } catch {
      toast.error('Không thể tạo bài tập')
    } finally { setGenerating(false) }
  }

  const filtered = filterStatus ? exercises.filter(e => e.status === filterStatus) : exercises

  const pendingCount   = exercises.filter(e => e.status === 'pending').length
  const submittedCount = exercises.filter(e => e.status === 'submitted').length
  const gradedCount    = exercises.filter(e => e.status === 'graded').length
  const expiredCount   = exercises.filter(e => e.status === 'expired').length

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 sm:px-6 pt-4 pb-3 flex flex-wrap items-center justify-between gap-2 border-b border-gray-800 shrink-0">
        <Tooltip text="Lọc bài tập theo trạng thái." position="bottom" maxWidth={200}>
          <select
            value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-gray-900 border border-gray-700 text-gray-200 text-xs focus:outline-none focus:border-violet-500/50 cursor-pointer"
          >
            <option value="" style={{ background: '#030712' }}>Tất cả</option>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => (
              <option key={k} value={k} style={{ background: '#030712' }}>{v.label}</option>
            ))}
          </select>
        </Tooltip>
        <div className="flex items-center gap-2 sm:gap-3">
          <Tooltip text="AI phân tích điểm yếu của bạn và tạo bài tập phù hợp." position="bottom" maxWidth={260}>
            <button
              onClick={() => setConfirmGen(true)} disabled={generating}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/30 text-violet-300 text-xs font-medium transition-all disabled:opacity-50 whitespace-nowrap"
            >
              {generating ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
              Tạo bài tập mới
            </button>
          </Tooltip>
          <Tooltip text="Tải lại danh sách bài tập." position="bottom">
            <button onClick={onRefresh} className="p-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-gray-500 border border-gray-700 transition-all shrink-0">
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>
      </div>
      {/* Status summary chips */}
      <div className="px-4 sm:px-6 pb-3 flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4 shrink-0">
        {[
          { key: '', label: 'Tất cả', count: exercises.length, color: 'text-gray-400', active: 'bg-gray-700/60' },
          { key: 'pending',   label: 'Chờ làm',   count: pendingCount,   color: 'text-gray-500', active: 'bg-gray-800' },
          { key: 'submitted', label: 'Đã nộp',    count: submittedCount, color: 'text-blue-400', active: 'bg-blue-500/20' },
          { key: 'graded',    label: 'Đã chấm',   count: gradedCount,   color: 'text-green-400', active: 'bg-green-500/20' },
          { key: 'expired',   label: 'Quá hạn',   count: expiredCount,  color: 'text-red-400',   active: 'bg-red-500/15' },
        ].map(chip => (
          <Tooltip key={chip.key} text={`Lọc theo trạng thái: ${chip.label}`} position="bottom" maxWidth={180}>
            <button
              onClick={() => setFilterStatus(chip.key)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all ${
                filterStatus === chip.key
                  ? `${chip.active} ${chip.color} border-current/30`
                  : 'bg-transparent border-gray-800 text-gray-600 hover:text-gray-400'
              }`}
            >
              {chip.label}
              {chip.count > 0 && <span className="font-mono">{chip.count}</span>}
            </button>
          </Tooltip>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        {loading && filtered.length === 0 && (
          <div className="flex justify-center py-12">
            <Loader2 size={20} className="animate-spin text-violet-400" />
          </div>
        )}
        {!loading && filtered.length === 0 && (
          <div className="text-center py-16 text-gray-700">
            <BookOpen size={32} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm">Không có bài tập nào</p>
            <p className="text-xs mt-1">Bấm &ldquo;Tạo bài tập mới&rdquo; để hệ thống phân tích điểm yếu và giao bài</p>
          </div>
        )}
        {filtered.length > 0 && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {filtered.map(ex => <ExerciseCard key={ex.id} ex={ex} onSubmitDone={onRefresh} isAdmin={isAdmin} />)}
          </div>
        )}
      </div>

      <AnimatePresence>
        {confirmGen && (
          <ConfirmModal
            title="Tạo bài tập mới?"
            message="AI sẽ phân tích kỹ năng của bạn và tạo bài tập phù hợp nhất. Bài tập mới sẽ được thêm vào hàng đợi."
            onConfirm={handleGenerate} onCancel={() => setConfirmGen(false)}
            confirmLabel="Tạo bài tập" danger={false}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── LeaderboardTab ───────────────────────────────────────────────────────────
function LeaderboardTab({ data, loading }) {
  if (loading) return (
    <div className="flex justify-center items-center h-full">
      <Loader2 size={20} className="animate-spin text-amber-400" />
    </div>
  )
  if (!data || data.length === 0) return (
    <div className="flex items-center justify-center h-full text-gray-700">
      <div className="text-center">
        <Trophy size={32} className="mx-auto mb-3 opacity-30" />
        <p className="text-sm">Chưa có hồ sơ nhân viên nào</p>
      </div>
    </div>
  )
  return (
    <div className="p-4 sm:p-6 space-y-3 overflow-y-auto h-full">
      {data.map((p, idx) => (
        <div
          key={p.user_id}
          className={`flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 p-3 sm:p-4 md:p-5 rounded-2xl border transition-all ${
            idx === 0 ? 'bg-amber-500/10 border-amber-500/30' :
            idx === 1 ? 'bg-gray-400/10 border-gray-400/20' :
            idx === 2 ? 'bg-amber-700/10 border-amber-700/20' :
            'bg-gray-900/60 border-gray-800'
          }`}
        >
          <div className="w-8 text-center text-lg font-bold text-gray-600">
            {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-100 truncate">{p.full_name || p.username}</p>
            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mt-0.5">
              {p.can_mentor_others && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300">🏆 Mentor</span>
              )}
              {p.ready_for_complex && !p.can_mentor_others && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-500/20 text-violet-300">Senior</span>
              )}
              {asArray(p.weaknesses).slice(0, 1).map(w => (
                <span key={w.key} className="text-[10px] text-gray-600">→ đang học {w.label}</span>
              ))}
            </div>
          </div>
          <div className="text-right">
            <p className={`text-xl font-bold ${p.overall_score >= 82 ? 'text-amber-400' : p.overall_score >= 72 ? 'text-violet-400' : 'text-blue-400'}`}>
              {p.overall_score?.toFixed(0)}
            </p>
            <p className="text-[10px] text-gray-600">{p.exercises_completed}/{p.exercises_total || '—'} bài</p>
          </div>
          <div className="w-20">
            <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${p.overall_score >= 82 ? 'bg-amber-400' : 'bg-violet-400'}`}
                style={{ width: `${p.overall_score}%` }}
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

// ─── SOPCard ──────────────────────────────────────────────────────────────────
function SOPCard({ assignment, onAction }) {
  const [expanded, setExpanded]         = useState(false)
  const [rating, setRating]             = useState(3)
  const [notes, setNotes]               = useState('')
  const [doing, setDoing]               = useState(false)
  const [confirmComplete, setConfirmComplete] = useState(false)

  const st  = SOP_STATUS_CFG[assignment.status] || SOP_STATUS_CFG.pending
  const cat = SOP_CAT_CFG[assignment.sop_category] || SOP_CAT_CFG.other
  const steps    = assignment.sop_steps || []
  const isOverdue = assignment.due_at && new Date(assignment.due_at) < new Date() && assignment.status !== 'completed'

  async function handleStart() {
    setDoing(true)
    try {
      await sopApi.start(assignment.id)
      toast.success('Bắt đầu thực hiện!')
      onAction()
    } catch { toast.error('Lỗi') } finally { setDoing(false) }
  }

  async function handleComplete() {
    setDoing(true); setConfirmComplete(false)
    try {
      await sopApi.complete(assignment.id, { self_rating: rating, notes: notes || null })
      toast.success('Hoàn thành! Kỹ năng được cập nhật.')
      onAction(); setExpanded(false)
    } catch { toast.error('Lỗi') } finally { setDoing(false) }
  }

  return (
    <motion.div
      layout
      className={`rounded-2xl border transition-all ${
        assignment.status === 'completed' ? 'bg-green-500/5 border-green-500/20' :
        isOverdue                         ? 'bg-red-500/5 border-red-500/10' :
        assignment.status === 'in_progress' ? 'bg-blue-500/5 border-blue-500/20' :
        'bg-gray-900 border-gray-700'
      }`}
    >
      <button className="w-full text-left p-3 sm:p-4 md:p-5" onClick={() => setExpanded(v => !v)}>
        <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
          <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${st.dot}`} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap mb-1">
              <span className={`text-[10px] font-semibold uppercase tracking-wider ${cat.color}`}>{cat.label}</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${st.bg} ${st.color}`}>{st.label}</span>
              {isOverdue && <span className="text-[10px] text-red-400">Quá hạn</span>}
            </div>
            <p className="font-semibold text-gray-100 text-sm break-words">{assignment.sop_title}</p>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-[10px] text-gray-600">{steps.length} bước</span>
              {assignment.due_at && (
                <span className="text-[10px] text-gray-600 flex items-center gap-0.5">
                  <Clock size={9} /> Hạn: {new Date(assignment.due_at).toLocaleDateString('vi-VN')}
                </span>
              )}
              {assignment.self_rating && (
                <span className="text-[10px] text-amber-400">{'⭐'.repeat(assignment.self_rating)}</span>
              )}
            </div>
          </div>
          {expanded ? <ChevronDown size={14} className="text-gray-600 flex-shrink-0" /> : <ChevronRight size={14} className="text-gray-600 flex-shrink-0" />}
        </div>
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden"
          >
            <div className="px-4 pb-4 border-t border-gray-800 pt-4 space-y-2 sm:space-y-3 md:space-y-4">
              {steps.length > 0 && (
                <div>
                  <p className="text-[10px] text-gray-600 uppercase tracking-wider mb-3">Các bước thực hiện</p>
                  <div className="space-y-2 sm:space-y-3 md:space-y-4">
                    {steps.map((step, i) => (
                      <div key={i} className="flex gap-2 sm:gap-3 md:gap-4">
                        <div className="w-5 h-5 rounded-full bg-violet-500/20 border border-violet-500/30 flex items-center justify-center text-[10px] font-bold text-violet-400 flex-shrink-0 mt-0.5">
                          {step.step_num || i + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-gray-200 break-words">{step.what}</p>
                          <p className="text-xs text-gray-500 mt-0.5 break-words">{step.how}</p>
                          {step.standard && <p className="text-[10px] text-green-400/70 mt-0.5 break-words">Tiêu chuẩn: {step.standard}</p>}
                          {step.duration_minutes && <p className="text-[10px] text-gray-700 mt-0.5">~{step.duration_minutes}p</p>}
                          {step.tips && <p className="text-[10px] text-amber-400/70 mt-0.5 break-words">{step.tips}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {assignment.status === 'completed' && assignment.notes && (
                <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/20">
                  <p className="text-[10px] text-green-400 mb-1">Ghi chú khi hoàn thành:</p>
                  <p className="text-xs text-gray-400 break-words">{assignment.notes}</p>
                </div>
              )}
              {assignment.status === 'pending' && (
                <Tooltip text="Bắt đầu thực hiện quy trình này — trạng thái chuyển sang Đang làm." position="top" maxWidth={280}>
                  <button
                    onClick={handleStart} disabled={doing}
                    className="w-full py-2 rounded-xl bg-blue-600/80 hover:bg-blue-500 text-white text-sm font-medium transition-all flex items-center justify-center gap-2 sm:gap-3 md:gap-4 disabled:opacity-50"
                  >
                    {doing ? <Loader2 size={13} className="animate-spin" /> : <Zap size={13} />} Bắt đầu thực hiện
                  </button>
                </Tooltip>
              )}
              {assignment.status === 'in_progress' && (
                <div className="space-y-3">
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-2">Tự đánh giá</p>
                    <div className="flex gap-2 sm:gap-3 md:gap-4">
                      {[1, 2, 3, 4, 5].map(n => (
                        <button
                          key={n} onClick={() => setRating(n)}
                          className={`flex-1 py-3 rounded-lg text-xs font-medium transition-all border ${
                            rating === n ? 'bg-amber-500/30 border-amber-500/50 text-amber-300' : 'bg-gray-900 border-gray-700 text-gray-500'
                          }`}
                        >{'⭐'.repeat(n)}</button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    value={notes} onChange={e => setNotes(e.target.value)}
                    placeholder="Ghi chú (tuỳ chọn): gặp khó khăn gì, kết quả ra sao..." rows={2}
                    className={TEXTAREA}
                  />
                  <Tooltip text="Xác nhận hoàn thành — kỹ năng sẽ được cập nhật. Không thể hoàn tác." position="top" maxWidth={300}>
                    <button
                      onClick={() => setConfirmComplete(true)} disabled={doing}
                      className="w-full py-2 rounded-xl bg-green-600/80 hover:bg-green-500 text-white text-sm font-medium transition-all flex items-center justify-center gap-2 sm:gap-3 md:gap-4 disabled:opacity-50"
                    >
                      {doing ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Xác nhận hoàn thành
                    </button>
                  </Tooltip>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmComplete && (
          <ConfirmModal
            title="Xác nhận hoàn thành SOP?"
            message={`Bạn sẽ đánh dấu hoàn thành "${assignment.sop_title}". Hệ thống sẽ cập nhật kỹ năng theo đánh giá của bạn.`}
            onConfirm={handleComplete} onCancel={() => setConfirmComplete(false)}
            confirmLabel="Hoàn thành" danger={false}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─── SOPTab ───────────────────────────────────────────────────────────────────
function SOPTab({ assignments, loading, onRefresh }) {
  const pending     = assignments.filter(a => a.status === 'pending')
  const in_progress = assignments.filter(a => a.status === 'in_progress')
  const completed   = assignments.filter(a => a.status === 'completed')

  if (loading) return (
    <div className="flex items-center justify-center h-full">
      <Loader2 className="animate-spin text-amber-400" size={22} />
    </div>
  )
  if (assignments.length === 0) return (
    <div className="flex flex-col items-center justify-center h-full text-center gap-4 text-gray-700 p-8">
      <Shield size={40} className="opacity-30" />
      <div>
        <p className="text-sm font-medium">Chưa có quy trình nào được giao</p>
        <p className="text-xs mt-1">Admin sẽ giao SOP khi có nhiệm vụ mới</p>
      </div>
    </div>
  )
  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 space-y-8">
      <div className="grid grid-cols-3 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
        {[
          { label: 'Chờ làm',    count: pending.length,     color: 'text-gray-400' },
          { label: 'Đang làm',   count: in_progress.length, color: 'text-blue-400' },
          { label: 'Hoàn thành', count: completed.length,   color: 'text-green-400' },
        ].map(s => (
          <div key={s.label} className="rounded-xl bg-gray-900 border border-gray-800 px-2 sm:px-4 py-2.5 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-3 md:gap-4 text-center">
            <span className={`text-lg font-bold ${s.color}`}>{s.count}</span>
            <span className="text-xs text-gray-500">{s.label}</span>
          </div>
        ))}
      </div>
      {in_progress.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-blue-400 uppercase tracking-wider mb-3">Đang thực hiện</p>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">{in_progress.map(a => <SOPCard key={a.id} assignment={a} onAction={onRefresh} />)}</div>
        </div>
      )}
      {pending.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Chờ làm</p>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">{pending.map(a => <SOPCard key={a.id} assignment={a} onAction={onRefresh} />)}</div>
        </div>
      )}
      {completed.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-green-400 uppercase tracking-wider mb-3">Đã hoàn thành</p>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">{completed.map(a => <SOPCard key={a.id} assignment={a} onAction={onRefresh} />)}</div>
        </div>
      )}
    </div>
  )
}

// ─── AdminTab — quản lý toàn đội (admin only) ────────────────────────────────
function AdminTab({ stats, leaderboard, onRefresh }) {
  const [teamReason, setTeamReason]     = useState('')
  const [teamDomain, setTeamDomain]     = useState('')
  const [generatingTeam, setGenerating] = useState(false)
  const [expiring, setExpiring]         = useState(false)
  const [confirmExpire, setConfirmExpire] = useState(false)

  // Manual observation
  const [obsUserId, setObsUserId] = useState('')
  const [obsDomain, setObsDomain] = useState('')
  const [obsValue, setObsValue]   = useState(0)
  const [obsNotes, setObsNotes]   = useState('')
  const [observing, setObserving] = useState(false)

  async function handleExpire() {
    setExpiring(true); setConfirmExpire(false)
    try {
      const r = await academyApi.expireOverdue()
      toast.success(`Đã expire ${r.data.expired} bài tập quá hạn`)
      onRefresh()
    } catch { toast.error('Lỗi expire') } finally { setExpiring(false) }
  }

  async function handleTeamExercise() {
    if (!teamReason.trim() || !teamDomain) { toast.error('Nhập đủ thông tin'); return }
    setGenerating(true)
    try {
      const r = await academyApi.teamExercise({ reason: teamReason, skill_domain: teamDomain })
      toast.success(`Đã giao bài tập cho ${r.data.count} nhân viên`)
      setTeamReason(''); setTeamDomain('')
      onRefresh()
    } catch { toast.error('Lỗi tạo bài tập nhóm') } finally { setGenerating(false) }
  }

  async function handleObserve() {
    if (!obsUserId || !obsDomain) { toast.error('Chọn nhân viên và kỹ năng'); return }
    setObserving(true)
    try {
      await academyApi.observe(parseInt(obsUserId), {
        user_id: parseInt(obsUserId), skill_domain: obsDomain,
        value: parseFloat(obsValue), source: 'manual',
        notes: obsNotes || undefined,
      })
      toast.success('Đã ghi nhận tín hiệu kỹ năng')
      setObsNotes(''); setObsValue(0)
    } catch { toast.error('Lỗi ghi nhận') } finally { setObserving(false) }
  }

  const obsSign = obsValue > 0.05 ? 'tích cực' : obsValue < -0.05 ? 'tiêu cực' : 'trung lập'
  const obsColor = obsValue > 0.05 ? 'text-green-400' : obsValue < -0.05 ? 'text-red-400' : 'text-gray-400'

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 space-y-3 sm:space-y-4 md:space-y-5 lg:space-y-6">
      {/* Stats cards */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
          {[
            { label: 'Tổng bài tập',      value: stats.total_exercises,               icon: BookOpen,    color: 'text-violet-400', bg: 'bg-violet-500/10', tip: 'Tổng số bài tập được tạo trong hệ thống' },
            { label: 'Tỉ lệ hoàn thành',  value: `${stats.completion_rate_pct ?? 0}%`, icon: CheckCircle2, color: 'text-green-400',  bg: 'bg-green-500/10', tip: 'Tỉ lệ bài tập được nộp / tổng bài tập' },
            { label: 'Điểm TB bài tập',   value: `${(stats.avg_exercise_score ?? 0).toFixed(1)}/10`, icon: Star, color: 'text-amber-400', bg: 'bg-amber-500/10', tip: 'Điểm trung bình AI chấm toàn bộ submissions' },
            { label: 'Mentor (score≥82)',  value: stats.staff_can_mentor ?? 0,          icon: UserCheck,   color: 'text-cyan-400',   bg: 'bg-cyan-500/10', tip: 'Số nhân viên đủ điều kiện dạy người mới (overall ≥ 82)' },
          ].map(s => (
            <Tooltip key={s.label} text={s.tip} position="bottom" maxWidth={240} className="w-full h-full">
              <div className={`p-4 rounded-2xl border border-gray-800 ${s.bg} w-full h-full`}>
                <s.icon size={14} className={`${s.color} mb-2`} />
                <p className={`text-xl sm:text-2xl font-bold ${s.color}`}>{s.value}</p>
                <p className="text-[11px] text-gray-500 mt-0.5">{s.label}</p>
              </div>
            </Tooltip>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Expire overdue */}
        <div className="p-5 rounded-2xl bg-gray-900 border border-gray-800 space-y-3">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <Clock size={12} /> Expire bài tập quá hạn
          </p>
          <p className="text-xs text-gray-600 leading-relaxed">
            Tự động chuyển tất cả bài tập <span className="text-amber-400">pending</span> đã qua deadline sang
            trạng thái <span className="text-red-400">expired</span>. Hệ thống ghi nhận tín hiệu tiêu cực (−0.2)
            cho mỗi kỹ năng tương ứng.
          </p>
          <Tooltip text="Expire tất cả bài tập quá hạn — ghi nhận tín hiệu tiêu cực vào profile nhân viên." position="top" maxWidth={300}>
            <button
              onClick={() => setConfirmExpire(true)} disabled={expiring}
              className={`w-full ${BTN_GHOST} text-red-400 border-red-500/30 hover:bg-red-500/10`}
            >
              {expiring ? <Loader2 size={13} className="animate-spin" /> : <Clock size={13} />}
              Expire bài tập quá hạn
            </button>
          </Tooltip>
        </div>

        {/* Team exercise */}
        <div className="p-5 rounded-2xl bg-gray-900 border border-gray-800 space-y-3">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <Users size={12} /> Giao bài tập toàn đội
          </p>
          <div>
            <label className={LABEL}>Lý do / ngữ cảnh</label>
            <Tooltip text="Mô tả lý do giao bài — AI dùng để tạo nội dung bài tập phù hợp." position="top" maxWidth={260} className="w-full">
              <input
                value={teamReason} onChange={e => setTeamReason(e.target.value)}
                placeholder="Vd: Toàn đội chọn thumbnail sai trong tuần này..."
                className={INPUT}
              />
            </Tooltip>
          </div>
          <div>
            <label className={LABEL}>Kỹ năng cần train</label>
            <Tooltip text="Kỹ năng này sẽ được áp dụng cho bài tập của toàn đội." position="top" maxWidth={240} className="w-full">
              <select value={teamDomain} onChange={e => setTeamDomain(e.target.value)} className={SELECT}>
                <option value="">Chọn kỹ năng...</option>
                {SKILL_DOMAINS.map(d => (
                  <option key={d.key} value={d.key}>{d.emoji} {d.label}</option>
                ))}
              </select>
            </Tooltip>
          </div>
          <Tooltip text="Tạo bài tập Cấp 1 (Quan Sát) cho toàn bộ staff — dùng sau sự cố nhóm." position="top" maxWidth={300} className="w-full">
            <button onClick={handleTeamExercise} disabled={generatingTeam} className={`w-full ${BTN_PRIMARY}`}>
              {generatingTeam ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
              Giao bài tập cho toàn đội
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Manual observation */}
      <div className="p-5 rounded-2xl bg-gray-900 border border-gray-800 space-y-2 sm:space-y-3 md:space-y-4">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
          <Eye size={12} /> Ghi nhận tín hiệu kỹ năng thủ công
        </p>
        <p className="text-xs text-gray-600 leading-relaxed">
          Dùng sau khi review trực tiếp hoặc quan sát nhân viên làm việc. Tín hiệu được cộng vào lịch sử quan sát
          và tự động cập nhật điểm kỹ năng.
        </p>

        <div className="grid grid-cols-1 gap-2 sm:gap-3 md:gap-4">
          {/* Staff selector */}
          {leaderboard.length > 0 && (
            <div>
              <label className={LABEL}>Nhân viên</label>
              <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4">
                {leaderboard.map(p => (
                  <Tooltip key={p.user_id} text={`Overall: ${p.overall_score?.toFixed(0)} | ${p.exercises_completed} bài hoàn thành`} position="top" maxWidth={220}>
                    <button
                      onClick={() => setObsUserId(String(p.user_id))}
                      className={`text-xs px-3 py-1.5 rounded-lg border transition-colors max-w-[160px] truncate ${
                        obsUserId === String(p.user_id)
                          ? 'bg-violet-500/30 border-violet-500/50 text-violet-200'
                          : 'bg-gray-800 border-gray-700 text-gray-500 hover:text-gray-300'
                      }`}
                    >
                      {p.full_name || p.username}
                    </button>
                  </Tooltip>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <label className={LABEL}>Kỹ năng quan sát</label>
              <select value={obsDomain} onChange={e => setObsDomain(e.target.value)} className={SELECT}>
                <option value="">Chọn kỹ năng...</option>
                {SKILL_DOMAINS.map(d => <option key={d.key} value={d.key}>{d.emoji} {d.label}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL}>
                Tín hiệu: <span className={obsColor}>{obsValue > 0 ? '+' : ''}{Number(obsValue).toFixed(1)} ({obsSign})</span>
              </label>
              <Tooltip text="-1.0 = rất xấu | 0 = trung lập | +1.0 = xuất sắc. Ảnh hưởng ±20 điểm kỹ năng." position="top" maxWidth={280} className="w-full">
                <input
                  type="range" min="-1" max="1" step="0.1"
                  value={obsValue} onChange={e => setObsValue(parseFloat(e.target.value))}
                  className="w-full mt-1.5 accent-violet-500 cursor-pointer"
                />
              </Tooltip>
            </div>
          </div>

          <div>
            <label className={LABEL}>Ghi chú (tuỳ chọn)</label>
            <input
              value={obsNotes} onChange={e => setObsNotes(e.target.value)}
              placeholder="Quan sát gì dẫn đến tín hiệu này? Vd: nhân viên chọn đúng thumbnail viral..."
              className={INPUT}
            />
          </div>

          <Tooltip text="Lưu tín hiệu quan sát — cập nhật điểm kỹ năng ngay lập tức." position="top" maxWidth={260} className="w-full">
            <button onClick={handleObserve} disabled={observing || !obsUserId || !obsDomain} className={`w-full ${BTN_PRIMARY}`}>
              {observing ? <Loader2 size={13} className="animate-spin" /> : <Eye size={13} />}
              Ghi nhận tín hiệu
            </button>
          </Tooltip>
        </div>
      </div>

      <AnimatePresence>
        {confirmExpire && (
          <ConfirmModal
            title="Expire bài tập quá hạn?"
            message="Tất cả bài tập pending đã qua deadline sẽ bị expire và ghi nhận tín hiệu tiêu cực. Không thể hoàn tác."
            onConfirm={handleExpire} onCancel={() => setConfirmExpire(false)}
            confirmLabel="Expire" danger
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function AcademyPage() {
  const { user } = useAuth()
  const isAdmin  = ['admin', 'superadmin', 'manager'].includes(user?.role)

  const [activeTab, setActiveTab]           = useState('profile')
  const [profile, setProfile]               = useState(null)
  const [exercises, setExercises]           = useState([])
  const [sopAssignments, setSopAssignments] = useState([])
  const [leaderboard, setLeaderboard]       = useState([])
  const [stats, setStats]                   = useState(null)
  const [loadingProfile, setLoadingProfile]         = useState(false)
  const [loadingExercises, setLoadingExercises]     = useState(false)
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false)
  const [loadingSOP, setLoadingSOP]                 = useState(false)

  const loadProfile = useCallback(() => {
    setLoadingProfile(true)
    academyApi.myProfile().then(r => setProfile(r.data)).catch(() => {}).finally(() => setLoadingProfile(false))
  }, [])

  const loadExercises = useCallback(() => {
    setLoadingExercises(true)
    academyApi.myExercises().then(r => setExercises(Array.isArray(r.data) ? r.data : [])).catch(() => {}).finally(() => setLoadingExercises(false))
  }, [])

  const loadLeaderboard = useCallback(() => {
    if (!isAdmin) return
    setLoadingLeaderboard(true)
    academyApi.leaderboard().then(r => setLeaderboard(Array.isArray(r.data) ? r.data : [])).catch(() => {}).finally(() => setLoadingLeaderboard(false))
  }, [isAdmin])

  const loadStats = useCallback(() => {
    academyApi.stats().then(r => setStats(r.data)).catch(() => {})
  }, [])

  const loadSOP = useCallback(() => {
    setLoadingSOP(true)
    sopApi.myAssignments().then(r => setSopAssignments(Array.isArray(r.data) ? r.data : [])).catch(() => {}).finally(() => setLoadingSOP(false))
  }, [])

  useEffect(() => {
    loadProfile(); loadExercises(); loadStats(); loadSOP()
    if (isAdmin) loadLeaderboard()
  }, [loadProfile, loadExercises, loadStats, loadLeaderboard, loadSOP, isAdmin])

  const pendingSOP       = sopAssignments.filter(a => a.status === 'pending' || a.status === 'in_progress').length
  const pendingExercises = exercises.filter(e => e.status === 'pending').length

  const tabs = [
    { id: 'profile',     label: 'Hồ Sơ Của Tôi',  icon: BarChart2,  tooltip: 'Kỹ năng, điểm mạnh, điểm yếu và tiến độ của bạn' },
    { id: 'exercises',   label: 'Bài Tập',          icon: BookOpen,   tooltip: 'Bài tập AI giao — nộp bài và nhận chấm điểm tự động', badge: pendingExercises },
    { id: 'sop',         label: 'Quy Trình Chuẩn', icon: Shield,     tooltip: 'SOP assignments — bắt đầu và hoàn thành quy trình', badge: pendingSOP },
    ...(isAdmin ? [
      { id: 'leaderboard', label: 'Bảng Xếp Hạng', icon: Trophy,    tooltip: 'Xếp hạng toàn đội theo overall score — chỉ admin xem được' },
      { id: 'admin',       label: 'Quản Lý Đội',   icon: Settings,  tooltip: 'Admin: giao bài tập nhóm, ghi nhận tín hiệu kỹ năng, expire bài quá hạn' },
    ] : []),
  ]

  return (
    <div className="flex flex-col h-full overflow-hidden bg-gray-950">
      {/* Header */}
      <div className="px-4 sm:px-6 pt-4 pb-0 border-b border-gray-800 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 sm:mb-4 md:mb-5">
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 min-w-0">
            <GraduationCap size={18} className="text-amber-400 shrink-0" />
            <h1 className="text-base font-bold text-white truncate">Học Viện Đào Tạo</h1>
            <span className="text-xs text-gray-600 mobile-hide">— Con người và AI cùng tiến hóa</span>
          </div>
          {stats && (
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-gray-600">
              <span className="flex items-center gap-1">
                <Zap size={10} className="text-amber-400 shrink-0" />
                {stats.total_exercises} bài tập
              </span>
              <span className="flex items-center gap-1">
                <TrendingUp size={10} className="text-green-400 shrink-0" />
                {stats.completion_rate_pct}% hoàn thành
              </span>
              {stats.staff_can_mentor > 0 && (
                <span className="flex items-center gap-1">
                  <Shield size={10} className="text-amber-400 shrink-0" />
                  {stats.staff_can_mentor} mentor
                </span>
              )}
            </div>
          )}
        </div>
        {/* Tabs */}
        <div className="flex gap-0 overflow-x-auto">
          {tabs.map(tab => {
            const Icon = tab.icon
            return (
              <Tooltip key={tab.id} text={tab.tooltip} position="bottom" maxWidth={240}>
                <button
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-all shrink-0 whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'border-amber-400 text-white'
                      : 'border-transparent text-gray-500 hover:text-gray-300'
                  }`}
                >
                  <Icon size={14} />
                  {tab.label}
                  {tab.badge > 0 && (
                    <span className="ml-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-500 text-[9px] font-bold text-white flex items-center justify-center">
                      {tab.badge}
                    </span>
                  )}
                </button>
              </Tooltip>
            )
          })}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <AnimatePresence mode="wait">
          {activeTab === 'profile' && (
            <motion.div key="profile" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="h-full">
              {loadingProfile && !profile
                ? <div className="flex justify-center items-center h-full"><Loader2 size={20} className="animate-spin text-violet-400" /></div>
                : <ProfileTab profile={profile} onRefresh={loadProfile} loading={loadingProfile} />
              }
            </motion.div>
          )}
          {activeTab === 'exercises' && (
            <motion.div key="exercises" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="h-full">
              <ExercisesTab exercises={exercises} onRefresh={loadExercises} loading={loadingExercises} isAdmin={isAdmin} />
            </motion.div>
          )}
          {activeTab === 'sop' && (
            <motion.div key="sop" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="h-full">
              <SOPTab assignments={sopAssignments} loading={loadingSOP} onRefresh={loadSOP} />
            </motion.div>
          )}
          {activeTab === 'leaderboard' && isAdmin && (
            <motion.div key="leaderboard" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="h-full">
              <LeaderboardTab data={leaderboard} loading={loadingLeaderboard} />
            </motion.div>
          )}
          {activeTab === 'admin' && isAdmin && (
            <motion.div key="admin" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="h-full">
              <AdminTab
                stats={stats}
                leaderboard={leaderboard}
                onRefresh={() => { loadExercises(); loadStats(); loadLeaderboard() }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}



