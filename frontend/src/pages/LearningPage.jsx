/**
 * LearningPage — Vòng Lặp Học Tập Chủ Động (Module 12)
 *
 * "Không hỏi = không học = chỉ là công cụ tự động"
 *
 * Kiến trúc:
 *   Left panel:  Check-in Queue — T+0, T+24h, T+7d theo từng tập
 *   Right panel: Thư Viện Bài Học — hypothesis → emerging → rule → law
 *
 * Tính năng mới:
 *   - Universe selector
 *   - Lịch sử check-in (đã trả lời / bỏ qua)
 *   - Tạo bài học thủ công (Admin)
 *   - Lên lịch check-in cho tập cụ thể
 *   - Xóa bài học sai
 *   - Overdue filter
 *   - Loop Health dashboard chi tiết
 */

import { useState, useEffect, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Brain, MessageCircle, CheckCircle2, Clock, AlertTriangle,
  ChevronDown, ChevronRight, Send, Loader2, RefreshCw,
  TrendingUp, BookOpen, Shield, ArrowRight, X, Info,
  Plus, Trash2, History, Calendar, Search, Zap, Award,
  RotateCcw, Edit2, Filter, Activity,
} from 'lucide-react'
import { learningApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { asArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, INPUT_LG, TEXTAREA, TEXTAREA_LG, SELECT, BTN_PRIMARY, BTN_GHOST, ICON_BTN, LABEL } from '@/lib/uiTokens'

// ─── Constants ────────────────────────────────────────────────────────────────

const CONFIDENCE_TIERS = [
  {
    status: 'hypothesis',
    label: 'Giả thuyết',
    color: 'text-slate-400',
    bg: 'bg-slate-500/20',
    border: 'border-slate-500/30',
    bar: 'bg-slate-400',
    min: 1, max: 2,
    desc: '1–2 lần — ghi nhận, chờ đối chứng. Hệ thống quan sát thêm trước khi tin.',
  },
  {
    status: 'emerging',
    label: 'Đang hình thành',
    color: 'text-blue-400',
    bg: 'bg-blue-500/20',
    border: 'border-blue-500/30',
    bar: 'bg-blue-400',
    min: 3, max: 4,
    desc: '3–4 lần — pattern bắt đầu rõ. AI tăng trọng số khi sinh kịch bản.',
  },
  {
    status: 'rule',
    label: 'Thành Rule',
    color: 'text-violet-400',
    bg: 'bg-violet-500/20',
    border: 'border-violet-500/30',
    bar: 'bg-violet-400',
    min: 5, max: 9,
    desc: '5–9 lần — đã đủ bằng chứng, tự động chuyển thành ViralRule draft khi promote.',
  },
  {
    status: 'law',
    label: 'Luật Bất Biến',
    color: 'text-amber-400',
    bg: 'bg-amber-500/20',
    border: 'border-amber-500/30',
    bar: 'bg-amber-400',
    min: 10, max: 99,
    desc: '≥10 lần — tích hợp vào Bộ Luật Máu. AI áp dụng cứng cho mọi kịch bản.',
  },
]

const CATEGORY_CONFIG = {
  hook:        { label: 'Hook 3s',      emoji: '⚡', color: 'text-yellow-400' },
  retention:   { label: 'Retention',    emoji: '📊', color: 'text-blue-400'   },
  thumbnail:   { label: 'Thumbnail',    emoji: '🖼️', color: 'text-pink-400'   },
  timing:      { label: 'Thời điểm',   emoji: '🕐', color: 'text-cyan-400'   },
  emotion:     { label: 'Cảm xúc',     emoji: '❤️', color: 'text-red-400'    },
  cliffhanger: { label: 'Cliffhanger',  emoji: '🎣', color: 'text-orange-400' },
  structure:   { label: 'Cấu trúc',    emoji: '🏗️', color: 'text-slate-400'  },
  platform:    { label: 'Platform',     emoji: '📱', color: 'text-green-400'  },
  other:       { label: 'Khác',         emoji: '📝', color: 'text-gray-400'   },
}

const TIMING_CONFIG = {
  post:  { label: 'Ngay sau đăng', emoji: '📮', color: 'text-green-400',  desc: 'Thu thập vấn đề vận hành, lý do thumbnail, phản ứng đầu tiên.' },
  day_1: { label: 'Sau 24 giờ',    emoji: '📅', color: 'text-blue-400',   desc: 'Dữ liệu hiệu suất sớm, điểm nhấn nội dung, tín hiệu bất thường.' },
  day_7: { label: 'Sau 7 ngày',    emoji: '📆', color: 'text-violet-400', desc: 'So sánh dọc với tập trước, độ trung thành khán giả, bài học đúc kết.' },
}

const CHECKIN_HISTORY_STATUS_CONFIG = {
  answered: { label: '✓ Đã trả lời', color: 'text-green-400', border: 'border-green-500/15 bg-green-500/5' },
  skipped:  { label: '⊘ Bỏ qua',      color: 'text-gray-500',  border: 'border-gray-800 bg-gray-900/50' },
  expired:  { label: '⏱ Hết hạn',    color: 'text-red-400',   border: 'border-red-500/15 bg-red-500/5' },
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
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-2 sm:mb-4 md:mb-5">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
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

// ─── ConfidenceBar ────────────────────────────────────────────────────────────
function ConfidenceBar({ count }) {
  const milestones = [{ at: 3, label: '3' }, { at: 5, label: '5' }, { at: 10, label: '10' }]
  const pct = Math.min((count / 10) * 100, 100)
  const tier = CONFIDENCE_TIERS.find(t => count >= t.min && count <= t.max) || CONFIDENCE_TIERS[3]

  return (
    <Tooltip
      text={`${count}/10 lần xác nhận — ${tier.desc}`}
      position="bottom" maxWidth={280}
    >
      <div className="relative h-2 bg-gray-800 rounded-full overflow-visible mt-1.5 cursor-help w-full">
        <motion.div
          className={`h-full rounded-full ${tier.bar}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        />
        {milestones.map(m => (
          <div
            key={m.at}
            className="absolute top-0 h-full flex flex-col items-center"
            style={{ left: `${(m.at / 10) * 100}%` }}
          >
            <div className="w-px h-full bg-gray-600" />
            <span className="absolute -bottom-4 text-[9px] text-gray-600 -translate-x-1/2">{m.label}</span>
          </div>
        ))}
      </div>
    </Tooltip>
  )
}

// ─── ConfidenceBadge ──────────────────────────────────────────────────────────
function ConfidenceBadge({ status, count }) {
  const tier = CONFIDENCE_TIERS.find(t => t.status === status) || CONFIDENCE_TIERS[0]
  return (
    <Tooltip text={`${tier.label} — ${tier.desc}`} position="top" maxWidth={260}>
      <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border cursor-help ${tier.bg} ${tier.color} ${tier.border}`}>
        {tier.label} ×{count}
      </span>
    </Tooltip>
  )
}

// ─── Loop Health Card ─────────────────────────────────────────────────────────
function LoopHealthCard({ stats }) {
  if (!stats) return null
  const { checkins, lessons, loop_health } = stats

  const healthMap = {
    healthy:  { color: 'text-green-400',  bg: 'bg-green-500/10',  border: 'border-green-500/20',  label: '🟢 Khoẻ mạnh',   msg: 'Nhân viên trả lời đều — hệ thống học tốt.' },
    warning:  { color: 'text-amber-400',  bg: 'bg-amber-500/10',  border: 'border-amber-500/20',  label: '🟡 Cảnh báo',    msg: 'Tỷ lệ trả lời thấp — AI không đủ dữ liệu học.' },
    critical: { color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/20',    label: '🔴 Nguy hiểm',   msg: 'Vòng lặp gần như chết — cần trả lời check-in ngay.' },
  }
  const h = healthMap[loop_health] || healthMap.warning

  return (
    <div className={`rounded-xl border p-3 sm:p-4 md:p-5 ${h.bg} ${h.border}`}>
      <div className="flex items-center justify-between mb-3">
        <Tooltip text="Chỉ số sức khoẻ của vòng lặp học tập — tính từ tỷ lệ trả lời check-in. Trả lời đều = AI học nhanh hơn." position="bottom" maxWidth={280}>
          <p className={`text-sm font-bold ${h.color} cursor-help`}>{h.label}</p>
        </Tooltip>
        <Tooltip text={h.msg} position="left" maxWidth={220}>
          <Info size={13} className={`${h.color} opacity-60 cursor-help`} />
        </Tooltip>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        {[
          {
            value: `${checkins?.answer_rate ?? 0}%`,
            label: 'Tỷ lệ trả lời',
            color: h.color,
            tooltip: `${checkins?.answered ?? 0}/${checkins?.total ?? 0} check-in đã trả lời. Mục tiêu: ≥70%.`,
          },
          {
            value: lessons?.total ?? 0,
            label: 'Tổng bài học',
            color: 'text-white',
            tooltip: 'Tổng số bài học đã được AI rút ra từ câu trả lời của nhân viên.',
          },
          {
            value: lessons?.rule ?? 0,
            label: 'Thành Rule',
            color: 'text-violet-400',
            tooltip: `${lessons?.rule ?? 0} bài học đã đủ 5+ lần xác nhận — sẵn sàng promote lên ViralRule.`,
          },
          {
            value: lessons?.law ?? 0,
            label: 'Luật bất biến',
            color: 'text-amber-400',
            tooltip: `${lessons?.law ?? 0} bài học đã được tích hợp vào Bộ Luật Máu (≥10 lần xác nhận).`,
          },
        ].map((item, i) => (
          <Tooltip key={i} text={item.tooltip} position="bottom" maxWidth={240} className="w-full h-full">
            <div className="text-center bg-gray-900/50 rounded-lg p-2 cursor-help w-full">
              <p className={`text-xl font-bold ${item.color}`}>{item.value}</p>
              <p className="text-xs text-gray-500 mt-1 leading-tight">{item.label}</p>
            </div>
          </Tooltip>
        ))}
      </div>

      {/* Confidence breakdown bar */}
      {lessons && lessons.total > 0 && (
        <div className="mt-3">
          <div className="h-1.5 rounded-full overflow-hidden flex bg-gray-800">
            {CONFIDENCE_TIERS.map(t => {
              const cnt = lessons[t.status] || 0
              const pct = (cnt / lessons.total) * 100
              if (pct === 0) return null
              return <div key={t.status} title={`${t.label}: ${cnt}`} style={{ width: `${pct}%` }} className={`h-full ${t.bar}`} />
            })}
          </div>
          <div className="flex gap-3 mt-1 flex-wrap">
            {CONFIDENCE_TIERS.map(t => (
              <span key={t.status} className={`text-[10px] ${t.color}`}>
                {t.label}: {lessons[t.status] ?? 0}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── CheckInAnswerPanel ───────────────────────────────────────────────────────
function CheckInAnswerPanel({ checkin, onDone, onSkip }) {
  const [answers, setAnswers]       = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [questions, setQuestions]   = useState(checkin.questions || [])

  const timing = TIMING_CONFIG[checkin.timing] || TIMING_CONFIG.post

  async function handleGenerate() {
    setGenerating(true)
    try {
      const r = await learningApi.generateQuestions(checkin.id)
      setQuestions(r.data.questions || [])
      toast.success('Câu hỏi đã được tạo!')
    } catch {
      toast.error('Không thể tạo câu hỏi — kiểm tra cấu hình AI trong Settings')
    } finally { setGenerating(false) }
  }

  async function handleSubmit() {
    const filled = Object.values(answers).filter(v => v.trim()).length
    if (filled === 0) { toast.error('Hãy trả lời ít nhất 1 câu hỏi'); return }
    setSubmitting(true)
    try {
      await learningApi.submitAnswers(checkin.id, answers)
      toast.success('✅ Đã lưu! AI đang rút ra bài học ở nền...')
      onDone()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi khi lưu câu trả lời')
    } finally { setSubmitting(false) }
  }

  const filledCount = Object.values(answers).filter(v => v.trim()).length

  return (
    <div className="p-4 rounded-xl bg-gray-900 border border-violet-500/25">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-sm font-semibold ${timing.color}`}>{timing.emoji} {timing.label}</span>
            <span className="text-xs text-gray-600">· Tập #{checkin.episode_id}</span>
          </div>
          <Tooltip text={timing.desc} position="bottom" maxWidth={260}>
            <p className="text-[10px] text-gray-600 mt-0.5 cursor-help">
              {checkin.context?.formula_name || checkin.context?.arc_stage || 'Bấm tạo câu hỏi để bắt đầu'}
            </p>
          </Tooltip>
        </div>
        <Tooltip text="Bỏ qua check-in này — không trả lời lần này. Ảnh hưởng đến tỷ lệ trả lời." position="left" maxWidth={220}>
          <button onClick={onSkip} className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-600 hover:text-red-400 hover:bg-red-500/10 transition-colors">
            <X size={13} />
          </button>
        </Tooltip>
      </div>

      {/* Questions */}
      {questions.length === 0 ? (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          <Tooltip
            text="AI tạo câu hỏi context-aware dựa trên khoảng trống trong Failure Library và công thức đang thử nghiệm. Không phải câu hỏi cố định."
            position="top" maxWidth={320}
          >
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="w-full py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-300 text-sm transition-all flex items-center justify-center gap-2 sm:gap-3 md:gap-4"
            >
              {generating
                ? <><Loader2 size={14} className="animate-spin" /> Đang tạo câu hỏi context-aware...</>
                : <><Brain size={14} className="text-violet-400" /> Tạo câu hỏi AI (context-aware)</>}
            </button>
          </Tooltip>
          <p className="text-[10px] text-gray-700 text-center">AI hỏi dựa trên khoảng trống dữ liệu, không hỏi theo mẫu cố định</p>
        </div>
      ) : (
        <div className="space-y-3">
          {questions.map((q, i) => (
            <div key={i}>
              <Tooltip text={`Câu hỏi ${i + 1}/${questions.length} — AI đặt câu hỏi này vì phát hiện khoảng trống dữ liệu cần lấp đầy.`} position="top" maxWidth={280}>
                <p className="text-xs text-gray-300 mb-1.5 leading-relaxed cursor-help">
                  <span className="text-violet-400 font-bold mr-1">{i + 1}.</span> {q}
                </p>
              </Tooltip>
              <textarea
                value={answers[i] || ''}
                onChange={e => setAnswers(prev => ({ ...prev, [i]: e.target.value }))}
                placeholder="Nhập câu trả lời của bạn..."
                rows={2}
                className={`${TEXTAREA} text-xs`}
              />
            </div>
          ))}

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
            <Tooltip
              text={`Gửi ${filledCount}/${questions.length} câu trả lời → AI phân tích và rút ra bài học có cấu trúc. Chạy ở nền, không ảnh hưởng tốc độ.`}
              position="top" maxWidth={320}
            >
              <button
                onClick={handleSubmit}
                disabled={submitting || filledCount === 0}
                className={`flex-1 ${BTN_PRIMARY} py-2`}
              >
                {submitting
                  ? <><Loader2 size={13} className="animate-spin" /> Đang lưu...</>
                  : <><Send size={13} /> Gửi ({filledCount}/{questions.length}) — Rút ra bài học</>}
              </button>
            </Tooltip>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── LessonCard ───────────────────────────────────────────────────────────────
function LessonCard({ lesson, onDelete, onEdit }) {
  const [expanded, setExpanded]     = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const cat  = CATEGORY_CONFIG[lesson.category]  || CATEGORY_CONFIG.other
  const tier = CONFIDENCE_TIERS.find(t => t.status === lesson.status) || CONFIDENCE_TIERS[0]

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-xl border transition-all hover:border-gray-700 ${
        lesson.status === 'law'  ? 'border-amber-500/25 bg-amber-500/5' :
        lesson.status === 'rule' ? 'border-violet-500/20 bg-violet-500/5' :
                                    'border-gray-800 bg-gray-900/50'
      }`}
    >
      <div className="p-3.5">
        {/* Top row */}
        <div
          className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4 cursor-pointer"
          onClick={() => setExpanded(v => !v)}
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
              <Tooltip text={`Danh mục: ${cat.label}`} position="top" maxWidth={160}>
                <span className={`text-[10px] font-medium ${cat.color} cursor-help`}>{cat.emoji} {cat.label}</span>
              </Tooltip>
              <ConfidenceBadge status={lesson.status} count={lesson.do_tin_cay} />
              {lesson.promoted_to_rule_id && (
                <Tooltip text={`Đã thăng cấp thành ViralRule #${lesson.promoted_to_rule_id} — đang áp dụng trong Bộ Luật Máu.`} position="top" maxWidth={260}>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-green-500/15 text-green-300 border border-green-500/25 flex items-center gap-0.5 cursor-help">
                    <Shield size={8} /> Rule #{lesson.promoted_to_rule_id}
                  </span>
                </Tooltip>
              )}
            </div>
            <p className="text-sm font-medium text-white leading-snug">{lesson.bai_hoc}</p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onEdit && (
              <Tooltip text="Chỉnh sửa nội dung bài học (chỉ Admin)." position="left" maxWidth={200}>
                <button
                  onClick={e => { e.stopPropagation(); onEdit(lesson) }}
                  className={`${ICON_BTN} min-w-[40px] min-h-[40px] flex items-center justify-center`}
                >
                  <Edit2 size={11} />
                </button>
              </Tooltip>
            )}
            {onDelete && (
              <Tooltip text="Xóa bài học này — nếu bài học sai hoặc trùng lặp. Chỉ Admin." position="left" maxWidth={220}>
                <button
                  onClick={e => { e.stopPropagation(); setConfirmDelete(true) }}
                  className={`${ICON_BTN} text-red-500/40 hover:text-red-400 hover:bg-red-500/10 min-w-[40px] min-h-[40px] flex items-center justify-center`}
                >
                  <Trash2 size={11} />
                </button>
              </Tooltip>
            )}
            <div className="text-gray-600">
              {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </div>
          </div>
        </div>

        {/* Confidence progress bar */}
        <div className="mt-2 mb-1">
          <ConfidenceBar count={lesson.do_tin_cay} />
        </div>
      </div>

      {/* Expanded details */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-gray-800"
          >
            <div className="px-3.5 py-3 space-y-2 sm:space-y-3 md:space-y-4">
              <div>
                <Tooltip text="Bằng chứng thực tế hỗ trợ bài học này — dữ liệu metrics hoặc quan sát." position="top" maxWidth={260}>
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1 cursor-help">📊 Bằng chứng</p>
                </Tooltip>
                <p className="text-xs text-gray-300 leading-relaxed">{lesson.chung_minh}</p>
              </div>
              <div>
                <Tooltip text="Hành động cụ thể AI sẽ ưu tiên khi bài học này đạt đủ độ tin cậy." position="top" maxWidth={260}>
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1 cursor-help">✅ Hành động</p>
                </Tooltip>
                <p className="text-xs text-green-300 leading-relaxed">{lesson.hanh_dong}</p>
              </div>
              {asArray(lesson.ap_dung_cho).length > 0 && (
                <div>
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">🏷️ Áp dụng cho</p>
                  <div className="flex flex-wrap gap-1">
                    {asArray(lesson.ap_dung_cho).map((ctx, i) => (
                      <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-gray-800 border border-gray-700 text-gray-400">{ctx}</span>
                    ))}
                  </div>
                </div>
              )}
              {asArray(lesson.episode_ids).length > 0 && (
                <p className="text-[10px] text-gray-600">
                  Xuất hiện trong {lesson.episode_ids.length} tập: #{lesson.episode_ids.join(', #')}
                </p>
              )}
              {lesson.promoted_at && (
                <p className="text-[10px] text-green-600">
                  Thăng cấp: {new Date(lesson.promoted_at).toLocaleDateString('vi-VN')}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmDelete && (
          <ConfirmModal
            title="Xóa bài học?"
            message={`"${lesson.bai_hoc.slice(0, 60)}..." sẽ bị xóa vĩnh viễn. Không thể khôi phục.`}
            onConfirm={() => { setConfirmDelete(false); onDelete(lesson.id) }}
            onCancel={() => setConfirmDelete(false)}
            confirmLabel="Xóa bài học" danger
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─── ManualLessonModal ────────────────────────────────────────────────────────
function ManualLessonModal({ universeId, onClose, onSaved }) {
  const [form, setForm] = useState({
    bai_hoc: '', chung_minh: '', hanh_dong: '',
    ap_dung_cho: '', category: 'other',
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const handleSave = async () => {
    if (!form.bai_hoc.trim() || !form.chung_minh.trim() || !form.hanh_dong.trim()) {
      toast.error('Hãy điền đủ 3 trường: Bài học, Bằng chứng, Hành động')
      return
    }
    setSaving(true)
    try {
      await learningApi.createLesson({
        universe_id: universeId || undefined,
        bai_hoc:     form.bai_hoc.trim(),
        chung_minh:  form.chung_minh.trim(),
        hanh_dong:   form.hanh_dong.trim(),
        ap_dung_cho: form.ap_dung_cho ? form.ap_dung_cho.split(',').map(s => s.trim()).filter(Boolean) : [],
        category:    form.category,
      })
      toast.success('✅ Bài học đã được tạo và đưa vào thư viện!')
      onSaved()
      onClose()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi khi tạo bài học')
    } finally { setSaving(false) }
  }

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-gray-900 border border-gray-700 rounded-2xl p-6 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center">
            <Brain size={18} className="text-violet-400" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">Tạo Bài Học Thủ Công</h2>
            <p className="text-[11px] text-gray-500 mt-0.5">Founder nhập trực tiếp — AI sẽ kiểm tra trùng lặp và merge nếu cần</p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <Tooltip text="Ngắn gọn, súc tích — đây là điều AI học được. VD: 'Cliffhanger tốt nhưng hook yếu'" position="top" maxWidth={280}>
              <label className={`${LABEL} cursor-help flex items-center gap-1`}>Bài học <span className="text-red-400">*</span> <Info size={9} className="opacity-50" /></label>
            </Tooltip>
            <input
              value={form.bai_hoc}
              onChange={e => setForm(p => ({ ...p, bai_hoc: e.target.value }))}
              placeholder="VD: Hook 3 giây quyết định 60% retention"
              className={INPUT_LG}
            />
          </div>

          <div>
            <Tooltip text="Dữ liệu hoặc quan sát thực tế chứng minh bài học này đúng. VD: 'Comment cao + View thấp ở Tập 42'" position="top" maxWidth={300}>
              <label className={`${LABEL} cursor-help flex items-center gap-1`}>Bằng chứng <span className="text-red-400">*</span> <Info size={9} className="opacity-50" /></label>
            </Tooltip>
            <textarea
              value={form.chung_minh}
              onChange={e => setForm(p => ({ ...p, chung_minh: e.target.value }))}
              placeholder="VD: Tập 42 — Comment cao nhưng View thấp dù cliffhanger mạnh. Hook 3s đầu bị cắt."
              rows={2}
              className={TEXTAREA_LG}
            />
          </div>

          <div>
            <Tooltip text="Hành động cụ thể AI cần thực hiện. VD: 'Giữ cliffhanger, sửa hook 3s đầu'" position="top" maxWidth={280}>
              <label className={`${LABEL} cursor-help flex items-center gap-1`}>Hành động <span className="text-red-400">*</span> <Info size={9} className="opacity-50" /></label>
            </Tooltip>
            <input
              value={form.hanh_dong}
              onChange={e => setForm(p => ({ ...p, hanh_dong: e.target.value }))}
              placeholder="VD: Giữ cliffhanger, ưu tiên sửa hook 3s trong Tập tiếp theo"
              className={INPUT_LG}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <Tooltip text="Danh mục giúp AI lọc bài học theo context đang cần xử lý." position="top" maxWidth={240}>
                <label className={`${LABEL} cursor-help flex items-center gap-1`}>Danh mục <Info size={9} className="opacity-50" /></label>
              </Tooltip>
              <select value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))} className={`${SELECT} text-sm`}>
                {Object.entries(CATEGORY_CONFIG).map(([k, v]) => (
                  <option key={k} value={k}>{v.emoji} {v.label}</option>
                ))}
              </select>
            </div>
            <div>
              <Tooltip text="Context áp dụng — phân cách bằng dấu phẩy. VD: hook_yeu, video_doc" position="top" maxWidth={250}>
                <label className={`${LABEL} cursor-help flex items-center gap-1`}>Áp dụng cho <Info size={9} className="opacity-50" /></label>
              </Tooltip>
              <input
                value={form.ap_dung_cho}
                onChange={e => setForm(p => ({ ...p, ap_dung_cho: e.target.value }))}
                placeholder="hook_yeu, video_doc"
                className={INPUT}
              />
            </div>
          </div>
        </div>

        <div className="flex gap-2 sm:gap-3 md:gap-4 mt-5">
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <Tooltip text="AI sẽ kiểm tra xem bài học này có trùng với bài học đã có không. Nếu trùng thì merge, nếu mới thì tạo mới với độ tin cậy = 1." position="top" maxWidth={320}>
            <button onClick={handleSave} disabled={saving} className={`flex-1 ${BTN_PRIMARY}`}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Brain size={14} />}
              {saving ? 'Đang lưu...' : 'Tạo bài học'}
            </button>
          </Tooltip>
        </div>
      </motion.div>
    </div>
  )
}

// ─── ScheduleCheckinPanel ─────────────────────────────────────────────────────
function ScheduleCheckinPanel({ onDone }) {
  const [episodeId, setEpisodeId] = useState('')
  const [loading, setLoading]     = useState(false)

  const handle = async () => {
    if (!episodeId.trim()) { toast.error('Nhập ID tập phim'); return }
    setLoading(true)
    try {
      const r = await learningApi.scheduleCheckins(parseInt(episodeId))
      toast.success(`✅ Đã tạo ${r.data.created} check-in cho Tập #${episodeId}!`)
      setEpisodeId('')
      onDone?.()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi khi tạo check-in')
    } finally { setLoading(false) }
  }

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-3">
      <Tooltip text="Tạo thủ công 3 check-in (T+0, T+24h, T+7d) cho tập phim. Thường được trigger tự động khi tập mới được đăng." position="top" maxWidth={320}>
        <p className="text-[11px] font-semibold text-gray-500 mb-2 cursor-help flex items-center gap-1.5">
          <Calendar size={11} className="text-blue-400" /> Lên lịch Check-in cho Tập <Info size={9} className="opacity-50" />
        </p>
      </Tooltip>
      <div className="flex gap-2 sm:gap-3 md:gap-4">
        <input
          type="number"
          value={episodeId}
          onChange={e => setEpisodeId(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handle()}
          placeholder="ID tập phim"
          className={`${INPUT} text-xs py-1.5 flex-1`}
        />
        <Tooltip text="Tạo 3 check-in: Ngay sau đăng, sau 24h và sau 7 ngày. Nhân viên sẽ thấy trong Queue." position="top" maxWidth={280}>
          <button onClick={handle} disabled={loading} className="px-3 py-1.5 rounded-xl bg-blue-500/15 text-blue-400 hover:bg-blue-500/25 border border-blue-500/20 text-xs transition-colors flex items-center gap-1.5 disabled:opacity-40">
            {loading ? <Loader2 size={11} className="animate-spin" /> : <Calendar size={11} />}
            Tạo
          </button>
        </Tooltip>
      </div>
    </div>
  )
}

// ─── CheckInHistoryList ───────────────────────────────────────────────────────
function CheckInHistoryList({ universeId }) {
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await learningApi.checkinHistory({ universe_id: universeId || undefined, limit: 30 })
      setHistory(r.data || [])
    } catch { toast.error('Không thể tải lịch sử') }
    setLoading(false)
  }, [universeId])

  useEffect(() => { load() }, [load])

  if (loading) return <div className="flex justify-center py-8"><Loader2 size={18} className="animate-spin text-violet-400" /></div>

  if (history.length === 0) return (
    <div className="text-center py-10 text-gray-600">
      <History size={24} className="mx-auto mb-2 opacity-30" />
      <p className="text-xs">Chưa có lịch sử check-in</p>
    </div>
  )

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {history.map(ci => {
        const timing = TIMING_CONFIG[ci.timing] || TIMING_CONFIG.post
        const isAnswered = ci.status === 'answered'
        const stCfg = CHECKIN_HISTORY_STATUS_CONFIG[ci.status] || CHECKIN_HISTORY_STATUS_CONFIG.skipped
        return (
          <div key={ci.id} className={`p-3 rounded-xl border text-xs ${stCfg.border}`}>
            <div className="flex items-center justify-between mb-1">
              <span className={`font-medium ${timing.color}`}>{timing.emoji} {timing.label} · Tập #{ci.episode_id}</span>
              <span className={`text-[10px] ${stCfg.color}`}>
                {stCfg.label}
              </span>
            </div>
            {isAnswered && ci.answered_at && (
              <p className="text-gray-600 text-[10px]">{new Date(ci.answered_at).toLocaleString('vi-VN')}</p>
            )}
            {asArray(ci.questions).length > 0 && (
              <p className="text-gray-600 text-[10px] mt-0.5">{asArray(ci.questions).length} câu hỏi · {Object.keys(ci.answers || {}).length} câu đã trả lời</p>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function LearningPage() {
  const { user } = useAuth()
  const isAdmin  = ['admin', 'superadmin', 'manager'].includes(user?.role)
  const [universes, setUniverses]   = useState([])
  const [universeId, setUniverseId] = useState('')
  const [checkins, setCheckins]     = useState([])
  const [activeCheckin, setActiveCheckin] = useState(null)
  const [lessons, setLessons]       = useState([])
  const [stats, setStats]           = useState(null)
  const [loadingCheckins, setLoadingCheckins] = useState(false)
  const [loadingLessons, setLoadingLessons]   = useState(false)
  const [promoting, setPromoting]   = useState(false)
  const [filterStatus, setFilterStatus] = useState('')
  const [filterCat, setFilterCat]       = useState('')
  const [searchLesson, setSearchLesson] = useState('')
  const [showManualLesson, setShowManualLesson] = useState(false)
  const [leftTab, setLeftTab]       = useState('queue')  // 'queue' | 'history'
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)

  // Load universes
  useEffect(() => {
    universeApi.listUniverses().then(r => {
      const list = r.data || []
      setUniverses(list)
      if (list.length > 0) setUniverseId(String(list[0].id))
    }).catch(() => {})
  }, [])

  const uid = universeId ? parseInt(universeId) : undefined

  const loadCheckins = useCallback(async () => {
    setLoadingCheckins(true)
    try {
      const params = {}
      if (uid) params.universe_id = uid
      if (overdueOnly) params.overdue_only = true
      const r = await learningApi.pendingCheckins(params)
      setCheckins(Array.isArray(r.data) ? r.data : [])
    } catch { } finally { setLoadingCheckins(false) }
  }, [uid, overdueOnly])

  const loadLessons = useCallback(async () => {
    setLoadingLessons(true)
    try {
      const params = { limit: 100 }
      if (uid) params.universe_id = uid
      if (filterStatus) params.status = filterStatus
      if (filterCat)    params.category = filterCat
      const r = await learningApi.lessons(params)
      setLessons(Array.isArray(r.data) ? r.data : [])
    } catch { } finally { setLoadingLessons(false) }
  }, [uid, filterStatus, filterCat])

  const loadStats = useCallback(async () => {
    try {
      const params = {}
      if (uid) params.universe_id = uid
      const r = await learningApi.stats(params)
      setStats(r.data)
    } catch { }
  }, [uid])

  useEffect(() => { loadCheckins() }, [loadCheckins])
  useEffect(() => { loadLessons() },  [loadLessons])
  useEffect(() => { loadStats() },    [loadStats])

  const handlePromote = async () => {
    setPromoting(true)
    try {
      const r = await learningApi.runPromotion()
      const events = r.data?.events || []
      if (events.length > 0) {
        toast.success(`🏆 ${events.length} bài học đã thăng cấp thành ViralRule!`)
      } else {
        toast('Chưa có bài học nào đủ điều kiện thăng cấp', { icon: '📊' })
      }
      loadLessons(); loadStats()
    } catch { toast.error('Lỗi khi chạy promotion') }
    setPromoting(false)
  }

  const handleCheckinDone = () => {
    setActiveCheckin(null)
    loadCheckins(); loadStats()
    setTimeout(loadLessons, 3000)
  }

  const handleSkip = async (ci) => {
    try {
      await learningApi.skipCheckin(ci.id)
      setActiveCheckin(null)
      loadCheckins()
    } catch { toast.error('Lỗi khi bỏ qua') }
  }

  const handleDeleteLesson = async (id) => {
    try {
      await learningApi.deleteLesson(id)
      toast.success('Đã xóa bài học')
      loadLessons(); loadStats()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Không thể xóa — chỉ Admin mới có quyền này')
    }
    setConfirmDelete(null)
  }

  const handleUpdateLesson = async (id, body) => {
    try {
      await learningApi.updateLesson(id, body)
      toast.success('Đã cập nhật bài học')
      loadLessons()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Không thể cập nhật')
    }
    setEditTarget(null)
  }

  // Group checkins by episode
  const groupedCheckins = useMemo(() => checkins.reduce((acc, ci) => {
    const key = ci.episode_id
    if (!acc[key]) acc[key] = []
    acc[key].push(ci)
    return acc
  }, {}), [checkins])

  // Filter lessons client-side
  const filteredLessons = useMemo(() =>
    lessons.filter(l => {
      if (searchLesson) {
        const q = searchLesson.toLowerCase()
        return l.bai_hoc?.toLowerCase().includes(q) ||
               l.chung_minh?.toLowerCase().includes(q) ||
               l.hanh_dong?.toLowerCase().includes(q)
      }
      return true
    }),
    [lessons, searchLesson]
  )

  const overdueCount = checkins.filter(ci => new Date(ci.due_at) < new Date()).length

  return (
    <div className="flex flex-col lg:flex-row lg:h-full lg:overflow-hidden bg-gray-950">

      {/* ── Left Panel: Check-in + Tools ─────────────────────────────────── */}
      <div className="w-full lg:w-[400px] lg:shrink-0 flex flex-col border-b lg:border-b-0 lg:border-r border-gray-800">

        {/* Header */}
        <div className="px-4 py-3.5 border-b border-gray-800 shrink-0">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-violet-500/15 flex items-center justify-center shrink-0">
                <Brain size={16} className="text-violet-400" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm font-bold text-white truncate">Vòng Lặp Học Tập</h1>
                <p className="text-[10px] text-gray-600">Chủ động hỏi → rút ra bài học → tích lũy luật</p>
              </div>
            </div>
            <Tooltip text="Làm mới check-in và thống kê." position="bottom">
              <button onClick={() => { loadCheckins(); loadStats() }} disabled={loadingCheckins} className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white transition-colors ${loadingCheckins ? 'opacity-50' : ''}`}>
                <RefreshCw size={13} className={loadingCheckins ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
          </div>

          {/* Universe selector */}
          <Tooltip text="Chọn Universe để xem check-in và bài học riêng của Universe đó." position="bottom" maxWidth={240} className="w-full">
            <select
              value={universeId}
              onChange={e => { setUniverseId(e.target.value); setActiveCheckin(null) }}
              className={`${SELECT} text-xs py-1.5`}
            >
              <option value="">— Tất cả Universe —</option>
              {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </Tooltip>
        </div>

        {/* Loop Health */}
        <div className="px-4 py-3 shrink-0">
          <LoopHealthCard stats={stats} />
        </div>

        {/* Schedule panel */}
        <div className="px-4 pb-3 shrink-0">
          <ScheduleCheckinPanel onDone={loadCheckins} />
        </div>

        {/* Left tab switcher */}
        <div className="px-4 flex gap-1 shrink-0 mb-2">
          <Tooltip text="Danh sách check-in đang chờ trả lời — các câu hỏi AI cần bạn phản hồi." position="bottom" maxWidth={240}>
            <button
              onClick={() => setLeftTab('queue')}
              className={`flex-1 text-xs py-1.5 rounded-lg transition-colors ${leftTab === 'queue' ? 'bg-violet-500/20 text-violet-300' : 'text-gray-500 hover:text-gray-300'}`}
            >
              <MessageCircle size={11} className="inline mr-1" />
              Queue ({checkins.length})
              {overdueCount > 0 && (
                <span className="ml-1 bg-red-500 text-white text-[9px] px-1 rounded-full">{overdueCount}</span>
              )}
            </button>
          </Tooltip>
          <Tooltip text="Xem lại các check-in đã trả lời hoặc đã bỏ qua." position="bottom" maxWidth={220}>
            <button
              onClick={() => setLeftTab('history')}
              className={`flex-1 text-xs py-1.5 rounded-lg transition-colors ${leftTab === 'history' ? 'bg-blue-500/20 text-blue-300' : 'text-gray-500 hover:text-gray-300'}`}
            >
              <History size={11} className="inline mr-1" /> Lịch sử
            </button>
          </Tooltip>
        </div>

        {/* Overdue toggle (only in queue tab) */}
        {leftTab === 'queue' && (
          <div className="px-4 mb-2 shrink-0">
            <Tooltip text="Chỉ hiện check-in đã quá hạn — cần xử lý ngay." position="bottom" maxWidth={220}>
              <button
                onClick={() => setOverdueOnly(o => !o)}
                className={`text-[11px] px-2.5 py-1 rounded-lg border transition-colors flex items-center gap-1.5 ${overdueOnly ? 'bg-red-500/15 border-red-500/30 text-red-400' : 'border-gray-700 text-gray-500 hover:text-gray-300'}`}
              >
                <AlertTriangle size={10} />
                {overdueOnly ? 'Quá hạn (đang lọc)' : 'Quá hạn only'}
                {!overdueOnly && overdueCount > 0 && <span className="text-red-400 font-bold">{overdueCount}</span>}
              </button>
            </Tooltip>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {leftTab === 'history' ? (
            <CheckInHistoryList universeId={uid} />
          ) : (
            <>
              {loadingCheckins && checkins.length === 0 && (
                <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-violet-400" /></div>
              )}

              {!loadingCheckins && checkins.length === 0 && (
                <div className="text-center py-10 text-gray-600">
                  <CheckCircle2 size={28} className="mx-auto mb-2 opacity-20" />
                  <p className="text-sm">Không có check-in đang chờ</p>
                  <p className="text-xs mt-1">Khi tập mới được đăng, hệ thống tự tạo check-in. Hoặc dùng "Lên lịch" ở trên.</p>
                </div>
              )}

              <div className="space-y-3">
                {Object.entries(groupedCheckins).map(([episodeId, cis]) => (
                  <div key={episodeId}>
                    <p className="text-[10px] font-semibold text-gray-500 mb-1.5 uppercase tracking-wider">
                      Tập #{episodeId}
                    </p>
                    <div className="space-y-1.5">
                      {cis.map(ci => {
                        const timing   = TIMING_CONFIG[ci.timing] || TIMING_CONFIG.post
                        const isActive = activeCheckin?.id === ci.id
                        const isOverdue = new Date(ci.due_at) < new Date()

                        return (
                          <div key={ci.id}>
                            <Tooltip
                              text={`${timing.desc} — Bấm để trả lời các câu hỏi AI đã tạo cho check-in này.`}
                              position="right" maxWidth={280}
                            >
                              <button
                                onClick={() => setActiveCheckin(isActive ? null : ci)}
                                className={`w-full text-left p-3 rounded-xl border transition-all ${
                                  isActive
                                    ? 'bg-violet-600/15 border-violet-500/40'
                                    : 'bg-gray-900 border-gray-800 hover:border-gray-700'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className={`text-sm font-medium ${timing.color}`}>
                                    {timing.emoji} {timing.label}
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {isOverdue && (
                                      <Tooltip text="Check-in đã quá hạn — cần trả lời ngay để không ảnh hưởng tỷ lệ vòng lặp." position="left" maxWidth={260}>
                                        <span className="text-[10px] text-red-400 flex items-center gap-0.5 cursor-help">
                                          <AlertTriangle size={9} /> Quá hạn
                                        </span>
                                      </Tooltip>
                                    )}
                                    {!isOverdue && (
                                      <span className="text-[10px] text-gray-600 flex items-center gap-0.5">
                                        <Clock size={9} />
                                        {new Date(ci.due_at).toLocaleDateString('vi-VN')}
                                      </span>
                                    )}
                                    <ChevronRight size={12} className={`text-gray-600 transition-transform ${isActive ? 'rotate-90' : ''}`} />
                                  </div>
                                </div>
                                {!ci.has_questions && (
                                  <p className="text-[10px] text-gray-600 mt-0.5">Chưa có câu hỏi — bấm để AI tạo câu hỏi context-aware</p>
                                )}
                                {ci.has_questions && asArray(ci.questions).length > 0 && (
                                  <p className="text-[10px] text-gray-500 mt-0.5">{asArray(ci.questions).length} câu hỏi đang chờ trả lời</p>
                                )}
                              </button>
                            </Tooltip>

                            <AnimatePresence>
                              {isActive && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  className="overflow-hidden mt-1.5"
                                >
                                  <CheckInAnswerPanel
                                    checkin={ci}
                                    onDone={handleCheckinDone}
                                    onSkip={() => handleSkip(ci)}
                                  />
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Right Panel: Lesson Library ─────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0">

        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-gray-800 shrink-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <BookOpen size={16} className="text-amber-400 shrink-0" />
              <h2 className="text-sm font-bold text-white truncate">Thư Viện Bài Học</h2>
              <Tooltip text="Bài học tích lũy từ câu trả lời check-in. Độ tin cậy tăng dần qua mỗi lần xác nhận cho đến khi trở thành Luật Bất Biến." position="bottom" maxWidth={280}>
                <span className="text-xs text-gray-600 cursor-help">{filteredLessons.length} bài học</span>
              </Tooltip>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
              {/* Search */}
              <Tooltip text="Tìm kiếm trong bài học, bằng chứng và hành động." position="bottom" maxWidth={240} className="w-full sm:w-auto">
                <div className="relative">
                  <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-600" />
                  <input
                    value={searchLesson}
                    onChange={e => setSearchLesson(e.target.value)}
                    placeholder="Tìm bài học..."
                    className="text-xs px-2.5 py-1.5 pl-7 bg-gray-900 border border-gray-700 rounded-lg text-gray-200 focus:outline-none focus:border-violet-500/50 w-full sm:w-36 transition-colors"
                  />
                </div>
              </Tooltip>

              {/* Category filter */}
              <Tooltip text="Lọc theo danh mục bài học." position="bottom" maxWidth={180} className="w-full sm:w-auto">
                <select value={filterCat} onChange={e => setFilterCat(e.target.value)} className="text-xs bg-gray-900 border border-gray-700 rounded-lg px-2 py-1.5 text-gray-300 focus:outline-none focus:border-violet-500/50">
                  <option value="">Tất cả danh mục</option>
                  {Object.entries(CATEGORY_CONFIG).map(([k, v]) => (
                    <option key={k} value={k}>{v.emoji} {v.label}</option>
                  ))}
                </select>
              </Tooltip>

              {/* Promote — Admin only (backend: require_admin) */}
              {isAdmin && (
                <Tooltip text="Tự động thăng cấp bài học đủ ≥5 lần xác nhận thành ViralRule draft. Bài học ≥10 lần thành Luật Bất Biến (tích hợp Bộ Luật Máu)." position="bottom" maxWidth={320}>
                  <button
                    onClick={handlePromote}
                    disabled={promoting}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/25 text-amber-400 text-xs font-medium transition-all disabled:opacity-50"
                  >
                    {promoting ? <Loader2 size={11} className="animate-spin" /> : <TrendingUp size={11} />}
                    Thăng cấp
                  </button>
                </Tooltip>
              )}

              {/* Add manual lesson — Admin only (backend: require_admin) */}
              {isAdmin && (
                <Tooltip text="Founder tạo bài học thủ công — không cần check-in. AI sẽ kiểm tra trùng lặp và merge nếu cần." position="bottom" maxWidth={280}>
                  <button
                    onClick={() => setShowManualLesson(true)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-green-500/15 hover:bg-green-500/25 border border-green-500/25 text-green-400 text-xs font-medium transition-all"
                  >
                    <Plus size={11} /> Thêm thủ công
                  </button>
                </Tooltip>
              )}
            </div>
          </div>

          {/* Confidence tier tabs */}
          <div className="flex gap-0 mt-3 border-b border-gray-800 -mb-3.5 overflow-x-auto scrollbar-thin">
            <Tooltip text="Xem tất cả bài học không lọc theo độ tin cậy." position="bottom" maxWidth={200}>
              <button
                onClick={() => setFilterStatus('')}
                className={`text-xs px-3 py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 -mb-px ${!filterStatus ? 'border-violet-500 text-violet-400' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
              >
                Tất cả <span className="opacity-60">({lessons.length})</span>
              </button>
            </Tooltip>
            {CONFIDENCE_TIERS.map(t => {
              const count = lessons.filter(l => l.status === t.status).length
              return (
                <Tooltip key={t.status} text={t.desc} position="bottom" maxWidth={260}>
                  <button
                    onClick={() => setFilterStatus(filterStatus === t.status ? '' : t.status)}
                    className={`text-xs px-3 py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 -mb-px ${
                      filterStatus === t.status ? `border-current ${t.color}` : 'border-transparent text-gray-500 hover:text-gray-300'
                    }`}
                  >
                    {t.label} <span className="opacity-60">({count})</span>
                  </button>
                </Tooltip>
              )
            })}
          </div>
        </div>

        {/* Category quick-filter chips */}
        <div className="px-5 pt-3 pb-2 shrink-0 flex gap-1.5 flex-wrap">
          {Object.entries(CATEGORY_CONFIG).map(([k, v]) => {
            const count = lessons.filter(l => l.category === k).length
            if (count === 0) return null
            return (
              <Tooltip key={k} text={`${count} bài học danh mục ${v.label}`} position="bottom" maxWidth={180}>
                <button
                  onClick={() => setFilterCat(filterCat === k ? '' : k)}
                  className={`text-xs px-2 py-0.5 rounded-full border transition-colors ${
                    filterCat === k
                      ? `bg-gray-700 border-gray-600 ${v.color}`
                      : 'border-gray-800 text-gray-600 hover:text-gray-400 hover:border-gray-700'
                  }`}
                >
                  {v.emoji} {v.label} ({count})
                </button>
              </Tooltip>
            )
          })}
          {(filterCat || filterStatus || searchLesson) && (
            <button
              onClick={() => { setFilterCat(''); setFilterStatus(''); setSearchLesson('') }}
              className="text-xs px-2 py-0.5 rounded-full border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-colors flex items-center gap-1"
            >
              <X size={8} /> Xóa lọc
            </button>
          )}
        </div>

        {/* Lesson list */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 pb-5">
          {loadingLessons ? (
            <div className="flex justify-center py-12"><Loader2 size={22} className="animate-spin text-amber-400" /></div>
          ) : filteredLessons.length === 0 ? (
            <div className="text-center py-14 text-gray-600">
              <Brain size={32} className="mx-auto mb-3 opacity-20" />
              <p className="text-sm">
                {searchLesson || filterCat || filterStatus
                  ? 'Không tìm thấy bài học phù hợp'
                  : 'Chưa có bài học nào'}
              </p>
              <p className="text-xs mt-1">
                {!searchLesson && !filterCat && !filterStatus
                  ? 'Trả lời check-in để AI bắt đầu rút ra bài học, hoặc thêm thủ công.'
                  : 'Thử thay đổi bộ lọc hoặc từ khoá tìm kiếm.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2 sm:space-y-3 md:space-y-4 pt-1">
              <AnimatePresence>
                {filteredLessons.map(lesson => (
                  <LessonCard
                    key={lesson.id}
                    lesson={lesson}
                    onDelete={isAdmin ? (id => handleDeleteLesson(id)) : undefined}
                    onEdit={isAdmin ? (l => setEditTarget(l)) : undefined}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}

          {/* Confidence guide */}
          {filteredLessons.length > 0 && (
            <div className="mt-6 p-3 rounded-xl bg-gray-900 border border-gray-800">
              <Tooltip text="Hệ thống tự động theo dõi số lần bài học được xác nhận và thăng cấp dần dần khi đủ bằng chứng." position="top" maxWidth={300}>
                <p className="text-[10px] text-gray-600 font-semibold mb-2 cursor-help flex items-center gap-1">
                  <Activity size={9} /> Thang độ tin cậy — Confidence Level Matrix <Info size={9} className="opacity-50" />
                </p>
              </Tooltip>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {CONFIDENCE_TIERS.map(t => (
                  <div key={t.status} className="flex items-start gap-1.5">
                    <div className={`w-2 h-2 rounded-full mt-0.5 shrink-0 ${t.bar}`} />
                    <div>
                      <span className={`text-[10px] font-medium ${t.color}`}>{t.label}</span>
                      <p className="text-[9px] text-gray-700 leading-snug">{t.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Modals ─────────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {showManualLesson && (
          <ManualLessonModal
            universeId={uid}
            onClose={() => setShowManualLesson(false)}
            onSaved={() => { loadLessons(); loadStats() }}
          />
        )}
      </AnimatePresence>

      {/* Edit lesson modal (inline simple) */}
      <AnimatePresence>
        {editTarget && (
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
            style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }}
            onClick={() => setEditTarget(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-gray-900 border border-gray-700 rounded-2xl p-5 shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <h3 className="text-sm font-semibold text-white mb-3 sm:mb-4 md:mb-5 flex items-center gap-2 sm:gap-3 md:gap-4">
                <Edit2 size={14} className="text-violet-400" /> Chỉnh sửa bài học
              </h3>
              <EditLessonInner
                lesson={editTarget}
                onSave={(id, body) => handleUpdateLesson(id, body)}
                onCancel={() => setEditTarget(null)}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── EditLessonInner ──────────────────────────────────────────────────────────
function EditLessonInner({ lesson, onSave, onCancel }) {
  const [form, setForm] = useState({
    bai_hoc:    lesson.bai_hoc    || '',
    chung_minh: lesson.chung_minh || '',
    hanh_dong:  lesson.hanh_dong  || '',
    category:   lesson.category   || 'other',
  })
  const [saving, setSaving] = useState(false)

  const handle = async () => {
    setSaving(true)
    await onSave(lesson.id, form)
    setSaving(false)
  }

  return (
    <div className="space-y-3">
      <div>
        <label className={LABEL}>Bài học</label>
        <input value={form.bai_hoc} onChange={e => setForm(p => ({ ...p, bai_hoc: e.target.value }))} className={INPUT_LG} />
      </div>
      <div>
        <label className={LABEL}>Bằng chứng</label>
        <textarea value={form.chung_minh} onChange={e => setForm(p => ({ ...p, chung_minh: e.target.value }))} rows={2} className={TEXTAREA_LG} />
      </div>
      <div>
        <label className={LABEL}>Hành động</label>
        <input value={form.hanh_dong} onChange={e => setForm(p => ({ ...p, hanh_dong: e.target.value }))} className={INPUT_LG} />
      </div>
      <div>
        <label className={LABEL}>Danh mục</label>
        <select value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))} className={`${SELECT} text-sm`}>
          {Object.entries(CATEGORY_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
        </select>
      </div>
      <div className="flex gap-2 sm:gap-3 md:gap-4 pt-1">
        <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
        <button onClick={handle} disabled={saving} className={`flex-1 ${BTN_PRIMARY}`}>
          {saving ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
          Lưu
        </button>
      </div>
    </div>
  )
}



