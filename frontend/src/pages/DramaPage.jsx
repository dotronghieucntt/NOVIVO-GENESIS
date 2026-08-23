/**
 * Drama & Ý Kiến Trái Chiều — Module 13
 *
 * Backend: 8 endpoints đều được dùng:
 *   reference, get, profile, upsert (FIX: was missing), guide,
 *   generate, evaluate (FIX: body format), validate-text
 *
 * Fix:
 *   - evaluate() gửi đúng body { episode_num, script_text } thay vì { script }
 *   - Thêm tab Cấu Hình với form upsert (pain_points, controversy, formula...)
 *   - Thêm tab Hướng Dẫn Viết riêng (guide endpoint)
 *   - Tooltip toàn bộ
 *   - ConfirmModal khi generate controversy (ghi đè data cũ)
 *   - Toàn bộ Tailwind tokens chuẩn project
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Flame, Heart, Zap, AlertTriangle, RefreshCw, Save, Loader2,
  Sparkles, BookOpen, ChevronDown, ChevronUp, Eye, Shield,
  Users, TrendingUp, MessageSquare, Brain, Plus, X, Info,
  CheckCircle2, XCircle, Pencil, List, Target, Scroll,
} from 'lucide-react'
import { dramaApi, universeApi } from '@/lib/api'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, TEXTAREA, SELECT, LABEL, BTN_PRIMARY, BTN_GHOST } from '@/lib/uiTokens'

// ─── Tailwind tokens ──────────────────────────────────────────────────────────
const BTN_DANGER  = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'

function formatDramaItem(item) {
  if (item === null || item === undefined) return ''
  if (typeof item !== 'object') return String(item)
  return item.pain ?? item.question ?? item.text ?? item.label ?? item.type ?? item.name ?? ''
}

// Red-line violations come back as { red_line_id, type, label, trigger_keyword, reason } — no "message" field.
function formatViolation(v) {
  if (v === null || v === undefined) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'object') {
    const label = v.label ?? v.type ?? 'Vi phạm red line'
    const kw = v.trigger_keyword ? ` — từ khóa "${v.trigger_keyword}"` : ''
    const reason = v.reason ? `: ${v.reason}` : ''
    return `${label}${kw}${reason}`
  }
  return String(v)
}

const TABS = [
  { id: 'overview',  label: 'Tổng Quan',     icon: Eye         },
  { id: 'config',    label: 'Cấu Hình',       icon: Pencil      },
  { id: 'formula',   label: 'Công Thức',      icon: Flame       },
  { id: 'catalog',   label: 'Catalog',        icon: List        },
  { id: 'guide',     label: 'Hướng Dẫn',     icon: BookOpen    },
  { id: 'evaluate',  label: 'Đánh Giá AI',    icon: Sparkles    },
  { id: 'validate',  label: 'Kiểm Tra',       icon: Shield      },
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
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-full flex items-center justify-center bg-amber-500/15">
            <AlertTriangle size={22} className="text-amber-400" />
          </div>
          <div className="text-center">
            <h3 className="font-semibold text-white text-base">{title}</h3>
            <p className="text-sm text-gray-400 mt-1 leading-relaxed">{message}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm text-white transition-all ${
              danger
                ? 'bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500'
                : 'bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── TagInput ─────────────────────────────────────────────────────────────────
function TagInput({ value = [], onChange, placeholder = 'Nhập rồi Enter...' }) {
  const tags = (Array.isArray(value) ? value : [])
    .map(formatDramaItem)
    .filter(Boolean)
  const [input, setInput] = useState('')
  function addTag(e) {
    if ((e.key === 'Enter' || e.key === ',') && input.trim()) {
      e.preventDefault()
      const tag = input.trim().replace(/,+$/, '')
      if (tag && !tags.includes(tag)) onChange([...tags, tag])
      setInput('')
    }
  }
  function remove(tag) { onChange(tags.filter(t => t !== tag)) }
  return (
    <div className="space-y-3">
      <input
        value={input}
        onChange={e => setInput(e.target.value)}
        onKeyDown={addTag}
        placeholder={placeholder}
        className={INPUT}
      />
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag, i) => (
            <span key={i} className="inline-flex items-center gap-1 max-w-full text-xs px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/25">
              <span className="break-words">{tag}</span>
              <button onClick={() => remove(tag)} className="p-1 -m-1 shrink-0 hover:text-white transition-colors"><X size={10} /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ label, value, color, tooltip }) {
  return (
    <Tooltip text={tooltip} className="w-full h-full">
      <div className="w-full h-full p-4 rounded-2xl bg-gray-900 border border-gray-800 text-center cursor-help">
        <div className={`text-xl sm:text-2xl font-bold ${color}`}>{value}</div>
        <div className="text-[10px] text-gray-600 mt-0.5 uppercase tracking-wide">{label}</div>
      </div>
    </Tooltip>
  )
}

// ─── Section ──────────────────────────────────────────────────────────────────
function Section({ title, icon: Icon, color = 'text-rose-400', children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900 overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-800/50 transition-colors"
      >
        <div className={`flex items-center gap-2 text-sm font-semibold ${color}`}>
          <Icon size={14} /> {title}
        </div>
        {open ? <ChevronUp size={13} className="text-gray-600" /> : <ChevronDown size={13} className="text-gray-600" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: 'auto' }}
            exit={{ height: 0 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Tag List ─────────────────────────────────────────────────────────────────
function TagList({ items = [], color = 'text-gray-400', bg = 'bg-gray-800/60' }) {
  const displayItems = items
    .map(item => ({ raw: item, label: formatDramaItem(item) }))
    .filter(item => item.label)
  if (!displayItems.length) return <span className="text-xs text-gray-700 italic">Chưa có dữ liệu</span>
  return (
    <div className="flex flex-wrap gap-1.5">
      {displayItems.map(({ raw, label }, i) => {
        const detailParts = typeof raw === 'object' && raw !== null
          ? [
              raw.intensity ? `Cường độ ${raw.intensity}/10` : null,
              raw.frequency ? `Tần suất: ${raw.frequency}` : null,
              raw.demographic_group ? `Nhóm: ${raw.demographic_group}` : null,
            ].filter(Boolean)
          : []
        return (
          <span key={i} className={`text-[11px] px-2.5 py-1 rounded-full border border-gray-700/60 max-w-full break-words ${color} ${bg}`} title={detailParts.join(' · ')}>
            {label}
          </span>
        )
      })}
    </div>
  )
}

// ─── Score Badge ──────────────────────────────────────────────────────────────
function ScoreBadge({ pass }) {
  return pass
    ? <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-green-500/15 text-green-400"><CheckCircle2 size={10} /> Pass</span>
    : <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-red-500/15 text-red-400"><XCircle size={10} /> Fail</span>
}

// ─── Overview Tab ─────────────────────────────────────────────────────────────
function OverviewTab({ data, reference }) {
  const profile = data?.profile ?? data ?? {}
  return (
    <div className="space-y-3">
      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
        <StatCard label="Pain Points" value={(profile.pain_points ?? []).length} color="text-rose-400"
          tooltip="Số lượng điểm đau phổ quát được cấu hình cho vũ trụ này. Càng nhiều = nội dung chạm đến nhiều nhóm khán giả hơn." />
        <StatCard label="Controversy" value={(profile.controversy_questions ?? profile.controversy_types ?? []).length} color="text-violet-400"
          tooltip="Số câu hỏi gây tranh cãi đã được cấu hình. Controversy đúng cách tạo engagement mà không gây drama rẻ tiền." />
        <StatCard label="Formula Steps" value={Object.keys(profile.drama_formula ?? {}).length} color="text-amber-400"
          tooltip="Số bước công thức drama đã được thiết lập. Công thức đầy đủ = 4 bước." />
        <StatCard label="Active Topics" value={(profile.active_topics ?? []).length} color="text-blue-400"
          tooltip="Số chủ đề drama đang hoạt động trong vũ trụ. Agent dùng để tạo kịch bản phù hợp." />
      </div>

      {/* Câu hỏi trái chiều — nội dung chính, full width để PHE A/B có chỗ */}
      <Section title="Câu hỏi trái chiều" icon={MessageSquare} color="text-violet-400">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {(profile.controversy_questions ?? profile.controversy_types ?? []).map((q, i) => {
            const isRich = typeof q === 'object' && q !== null
            const text = isRich ? (q.question ?? q.text ?? JSON.stringify(q)) : String(q)
            return (
              <div key={i} className="text-xs bg-gray-800/50 px-3.5 py-3 rounded-xl border border-gray-700/40 space-y-2">
                <p className="text-gray-200 font-medium leading-relaxed break-words">{text}</p>
                {isRich && q.side_a && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                    <div className="p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/20">
                      <p className="text-[10px] font-semibold text-blue-400 uppercase tracking-wide mb-1">Phe A</p>
                      <p className="text-[11px] text-gray-400 leading-relaxed break-words">{q.side_a}</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-violet-500/10 border border-violet-500/20">
                      <p className="text-[10px] font-semibold text-violet-400 uppercase tracking-wide mb-1">Phe B</p>
                      <p className="text-[11px] text-gray-400 leading-relaxed break-words">{q.side_b}</p>
                    </div>
                  </div>
                )}
                {isRich && q.why_both_right && (
                  <p className="text-[10px] text-amber-400/70 italic border-t border-gray-700/40 pt-2 break-words">
                    💡 {q.why_both_right}
                  </p>
                )}
                {isRich && q.type && (
                  <span className="inline-block text-[9px] px-1.5 py-0.5 rounded-full bg-gray-700/60 text-gray-500 uppercase tracking-wide">{q.type.replace(/_/g, ' ')}</span>
                )}
              </div>
            )
          })}
          {!(profile.controversy_questions ?? profile.controversy_types ?? []).length && (
            <p className="text-xs text-gray-700 italic">Chưa có — nhấn Generate để AI sinh câu hỏi</p>
          )}
        </div>
      </Section>

      {/* Cấu hình phụ — grid 3 cột cân đối; items-start để section rỗng không giãn cao */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 items-start">
        <Section title="Pain Points hiện tại" icon={Heart} color="text-rose-400">
          <TagList items={profile.pain_points ?? []} color="text-rose-300" bg="bg-rose-500/10" />
        </Section>
        <Section title="Active Topics" icon={Zap} color="text-blue-400">
          <TagList items={profile.active_topics ?? []} color="text-blue-300" bg="bg-blue-500/10" />
        </Section>
        <Section title="Red Lines" icon={Shield} color="text-red-400" defaultOpen={false}>
          <div className="space-y-1">
            {(reference?.red_lines ?? []).map((r, i) => (
              <div key={i} className="text-xs text-red-400/80 flex items-start gap-2">
                <span className="text-red-500 shrink-0">❌</span>
                <span className="break-words">{typeof r === 'string' ? r : (r?.label ?? JSON.stringify(r))}</span>
              </div>
            ))}
          </div>
        </Section>
      </div>

      {/* Cortisol mechanic */}
      {reference?.cortisol_mechanic && (
        <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/15">
          <p className="text-[11px] text-amber-400/80 leading-relaxed break-words">
            <strong className="text-amber-400">🧠 Cortisol Mechanic:</strong> {reference.cortisol_mechanic}
          </p>
        </div>
      )}

      {/* Evaluation History */}
      {(profile.evaluation_log ?? []).length > 0 && (
        <Section title="Lịch sử đánh giá AI" icon={Brain} color="text-indigo-400" defaultOpen={false}>
          <div className="space-y-3">
            {[...(profile.evaluation_log ?? [])].reverse().slice(0, 5).map((ev, i) => (
              <div key={i} className="flex items-center gap-3 px-3 py-2 rounded-xl bg-gray-800/40 border border-gray-700/40">
                <div className={`w-2 h-2 rounded-full shrink-0 ${ev.pass ? 'bg-green-500' : 'bg-red-500'}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                    <span className={`text-[11px] font-semibold ${ev.pass ? 'text-green-400' : 'text-red-400'}`}>
                      {ev.pass ? '✅ Đạt' : '❌ Chưa đạt'}
                    </span>
                    {ev.episode_num && <span className="text-[10px] text-gray-600">Tập {ev.episode_num}</span>}
                  </div>
                  {ev.notes && <p className="text-[10px] text-gray-500 mt-0.5 truncate">{ev.notes}</p>}
                </div>
                <span className="text-[9px] text-gray-700 shrink-0">
                  {ev.recorded_at ? new Date(ev.recorded_at).toLocaleDateString('vi-VN') : ''}
                </span>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}

// ─── Config Tab (Edit + Save) ─────────────────────────────────────────────────
function ConfigTab({ universeId, data, onSaved }) {
  const profile = data?.profile ?? data ?? {}
  const [form, setForm] = useState({
    pain_points:           profile.pain_points ?? [],
    controversy_questions: profile.controversy_questions ?? profile.controversy_types ?? [],
    active_topics:         profile.active_topics ?? [],
    confidence_score:      profile.confidence_score ?? 0,
  })
  const [saving, setSaving] = useState(false)

  // Sync when data changes
  useEffect(() => {
    const p = data?.profile ?? data ?? {}
    setForm({
      pain_points:           p.pain_points ?? [],
      controversy_questions: p.controversy_questions ?? p.controversy_types ?? [],
      active_topics:         p.active_topics ?? [],
      confidence_score:      p.confidence_score ?? 0,
    })
  }, [data])

  async function handleSave() {
    setSaving(true)
    try {
      await dramaApi.upsert(universeId, {
        pain_points:           form.pain_points,
        controversy_questions: form.controversy_questions,
        active_topics:         form.active_topics,
        confidence_score:      form.confidence_score,
      })
      toast.success('✅ Drama config đã được lưu!')
      onSaved?.()
    } catch {
      toast.error('Lỗi khi lưu drama config')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-xl bg-violet-500/5 border border-violet-500/15">
        <p className="text-xs text-violet-400/80 leading-relaxed">
          Cấu hình drama cho vũ trụ này. Mỗi field được Agent đọc khi sinh kịch bản — điền càng chi tiết AI càng hiểu đúng ngữ cảnh.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
      {/* Pain Points */}
      <div>
        <Tooltip text="Những vấn đề nhức nhối phổ quát. VD: 'bị phản bội', 'hy sinh không được công nhận'. Nhập rồi Enter để thêm." position="right" maxWidth={280}>
          <label className={LABEL}>Pain Points <Info size={11} className="inline ml-1 text-gray-700" /></label>
        </Tooltip>
        <TagInput
          value={form.pain_points}
          onChange={v => setForm(f => ({ ...f, pain_points: v }))}
          placeholder="VD: Bị phản bội bởi người thân... (Enter)"
        />
      </div>

      {/* Controversy questions — cao nhất, span 3 hàng để cột phải khít, cột trái xếp Pain/Active/Confidence dồn */}
      <div className="xl:row-span-3">
        <Tooltip text="Những câu hỏi gây tranh cãi có kiểm soát — không có câu trả lời đúng/sai. Tạo engagement tự nhiên từ khán giả." position="right" maxWidth={280}>
          <label className={LABEL}>Câu hỏi trái chiều <Info size={11} className="inline ml-1 text-gray-700" /></label>
        </Tooltip>
        <div className="space-y-3">
          {form.controversy_questions.map((q, i) => (
            <div key={i} className="flex gap-2">
              <input
                value={formatDramaItem(q)}
                onChange={e => {
                  const arr = [...form.controversy_questions]
                  const existing = arr[i]
                  // Preserve rich object fields (side_a, side_b, etc.) from AI-generated questions
                  arr[i] = typeof existing === 'object' && existing !== null
                    ? { ...existing, question: e.target.value }
                    : e.target.value
                  setForm(f => ({ ...f, controversy_questions: arr }))
                }}
                className={INPUT}
                placeholder={`Câu hỏi ${i + 1}`}
              />
              <Tooltip text="Xóa câu hỏi này">
                <button
                  onClick={() => setForm(f => ({ ...f, controversy_questions: f.controversy_questions.filter((_, j) => j !== i) }))}
                  className="p-2 rounded-xl text-gray-600 hover:text-red-400 border border-gray-700 hover:border-red-500/40 transition-all"
                >
                  <X size={13} />
                </button>
              </Tooltip>
            </div>
          ))}
          <Tooltip text="Thêm câu hỏi trái chiều mới — hoặc dùng AI Generate để tạo tự động">
            <button
              onClick={() => setForm(f => ({ ...f, controversy_questions: [...f.controversy_questions, ''] }))}
              className={`${BTN_GHOST} text-xs`}
            >
              <Plus size={12} /> Thêm câu hỏi
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Active topics */}
      <div>
        <Tooltip text="Chủ đề drama đang diễn ra trong vũ trụ. VD: 'cuộc tranh giành ngai vàng', 'âm mưu phản bội'. Agent dùng để tạo kịch bản phù hợp với timeline." position="right" maxWidth={300}>
          <label className={LABEL}>Active Topics <Info size={11} className="inline ml-1 text-gray-700" /></label>
        </Tooltip>
        <TagInput
          value={form.active_topics}
          onChange={v => setForm(f => ({ ...f, active_topics: v }))}
          placeholder="VD: Cuộc tranh giành ngai vàng... (Enter)"
        />
      </div>

      {/* Confidence score */}
      <div>
        <Tooltip text="Điểm tự đánh giá mức độ hoàn thiện drama config: 0 = mới bắt đầu, 100 = đầy đủ hoàn toàn." position="right" maxWidth={260}>
          <label className={LABEL}>
            Confidence Score
            <span className="ml-2 text-violet-400 font-mono text-xs">{form.confidence_score}%</span>
          </label>
        </Tooltip>
        <input
          type="range"
          min="0"
          max="100"
          value={form.confidence_score}
          onChange={e => setForm(f => ({ ...f, confidence_score: Number(e.target.value) }))}
          className="w-full accent-violet-500"
        />
        <div className="flex justify-between text-[10px] text-gray-700 mt-1">
          <span>0% — Mới bắt đầu</span>
          <span>100% — Đầy đủ</span>
        </div>
      </div>

      </div>

      <Tooltip text="Lưu toàn bộ drama config cho vũ trụ này. Agent sẽ dùng config mới trong lần sinh kịch bản tiếp theo." position="top" maxWidth={280}>
        <button onClick={handleSave} disabled={saving} className={BTN_PRIMARY}>
          {saving ? <><Loader2 size={14} className="animate-spin" /> Đang lưu...</> : <><Save size={14} /> Lưu cấu hình</>}
        </button>
      </Tooltip>
    </div>
  )
}

// ─── Formula Tab ──────────────────────────────────────────────────────────────
// /drama/reference → drama_formula_steps là 1 LIST [{step, name, rule, anti_pattern, cortisol_trigger, check}, ...]
// còn DramaConfig.drama_formula (per-universe) là dict {step1_lovable, step2_threat, step3_duration, step4_loss}
const FORMULA_STEP_KEY = { 1: 'step1_lovable', 2: 'step2_threat', 3: 'step3_duration', 4: 'step4_loss' }

function FormulaTab({ profile, reference }) {
  const formula = profile?.drama_formula ?? {}
  const refSteps = reference?.drama_formula_steps ?? []
  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/15">
        <p className="text-[11px] text-amber-400/80 leading-relaxed">
          <strong>4 bước công thức drama bền vững.</strong> Không có tình yêu trước = không có nỗi sợ mất.
          Mỗi bước phục vụ bước tiếp theo. Thiếu 1 bước = drama hời hợt.
        </p>
      </div>
      {refSteps.length > 0 ? (
        refSteps.map((s, idx) => {
          const formulaKey = FORMULA_STEP_KEY[s.step] ?? `step${s.step ?? idx + 1}`
          const configured = formula[formulaKey]
          return (
            <div key={s.step ?? idx} className="p-4 rounded-2xl bg-gray-900 border border-gray-800">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 text-xs font-bold flex items-center justify-center shrink-0">
                  {s.step ?? idx + 1}
                </span>
                <span className="text-sm font-semibold text-amber-400 uppercase tracking-wide">
                  {s.name ?? `Bước ${idx + 1}`}
                </span>
              </div>
              <p className="text-xs text-gray-500 leading-relaxed mb-2 break-words">
                {s.rule ?? ''}
              </p>
              {configured && (
                <div className="text-xs text-gray-300 bg-gray-800/60 rounded-xl px-3 py-2 border-l-2 border-amber-500/40 break-words">
                  {typeof configured === 'string' ? configured : JSON.stringify(configured)}
                </div>
              )}
            </div>
          )
        })
      ) : (
        <p className="text-sm text-gray-700 text-center py-8">Chưa có dữ liệu công thức từ backend</p>
      )}
    </div>
  )
}

// ─── Catalog Tab ──────────────────────────────────────────────────────────────
function CatalogTab({ reference }) {
  const painCatalog = reference?.pain_point_catalog ?? {}
  const controversyTypes = reference?.controversy_question_types ?? {}
  const evalChecks = reference?.eval_checks ?? {}
  return (
    <div className="space-y-3">
      {/* Pain point catalog */}
      <Section title="Catalog Điểm Đau theo nhóm" icon={Heart} color="text-rose-400">
        <div className="space-y-3">
          {Object.entries(painCatalog).map(([group, items]) => (
            <div key={group}>
              <p className="text-[10px] font-semibold text-gray-600 uppercase tracking-wider mb-1.5 break-words">{group}</p>
              <TagList
                items={Array.isArray(items) ? items : [String(items)]}
                color="text-rose-300"
                bg="bg-rose-500/10"
              />
            </div>
          ))}
          {!Object.keys(painCatalog).length && <p className="text-xs text-gray-700 italic">Chưa có catalog</p>}
        </div>
      </Section>

      {/* Controversy types */}
      <Section title="Loại câu hỏi trái chiều" icon={MessageSquare} color="text-violet-400">
        <div className="space-y-3">
          {Object.entries(controversyTypes).map(([type, desc]) => (
            <div key={type} className="p-3 rounded-xl bg-gray-800/40 border border-gray-700/50">
              <p className="text-xs font-semibold text-violet-400 mb-1 break-words">{(desc && typeof desc === 'object' && desc.label) || type.replace(/_/g, ' ')}</p>
              <p className="text-xs text-gray-500 leading-relaxed break-words">
                {typeof desc === 'string' ? desc : (desc?.description ?? JSON.stringify(desc))}
              </p>
            </div>
          ))}
          {!Object.keys(controversyTypes).length && <p className="text-xs text-gray-700 italic">Chưa có catalog</p>}
        </div>
      </Section>

      {/* Eval checks */}
      <Section title="5 tiêu chí đánh giá AI" icon={Target} color="text-blue-400" defaultOpen={false}>
        <div className="space-y-3">
          {Object.entries(evalChecks).map(([check, desc], i) => (
            <div key={check} className="flex items-start gap-3 p-2.5 rounded-xl bg-gray-800/40">
              <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                {i + 1}
              </span>
              <div>
                <p className="text-xs font-semibold text-blue-300 break-words">{(desc && typeof desc === 'object' && desc.question) || check.replace(/_/g, ' ')}</p>
                <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed break-words">
                  {typeof desc === 'string' ? desc : (desc?.detail ?? JSON.stringify(desc))}
                </p>
              </div>
            </div>
          ))}
          {!Object.keys(evalChecks).length && <p className="text-xs text-gray-700 italic">Chưa có tiêu chí</p>}
        </div>
      </Section>
    </div>
  )
}

// ─── Guide Tab ────────────────────────────────────────────────────────────────
function GuideTab({ universeId }) {
  const [guide, setGuide] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!universeId) return
    setLoading(true)
    dramaApi.guide(universeId)
      .then(r => setGuide(r.data))
      .catch(() => setGuide(null))
      .finally(() => setLoading(false))
  }, [universeId])

  if (loading) return (
    <div className="flex items-center justify-center py-16">
      <Loader2 size={20} className="animate-spin text-violet-400" />
    </div>
  )

  if (!guide) return (
    <div className="text-center py-16 text-gray-600">
      <BookOpen size={28} className="mx-auto mb-3 opacity-30" />
      <p className="text-sm">Chưa có hướng dẫn viết. Hãy cấu hình Drama profile trước.</p>
    </div>
  )

  const renderContent = (content) => {
    if (typeof content === 'string') return (
      <div className="text-xs text-gray-400 leading-relaxed whitespace-pre-wrap break-words">{content}</div>
    )
    if (Array.isArray(content)) return (
      <ul className="space-y-1">
        {content.map((item, i) => (
          <li key={i} className="text-xs text-gray-400 flex items-start gap-2">
            <span className="text-violet-500 shrink-0 mt-0.5">•</span>
            <span className="break-words">{typeof item === 'string' ? item : JSON.stringify(item)}</span>
          </li>
        ))}
      </ul>
    )
    if (content && typeof content === 'object') return (
      <div className="space-y-3">
        {Object.entries(content).map(([k, v]) => (
          <div key={k}>
            <p className="text-[10px] font-semibold text-gray-600 uppercase tracking-wide mb-1">{k.replace(/_/g, ' ')}</p>
            {renderContent(v)}
          </div>
        ))}
      </div>
    )
    return <span className="text-xs text-gray-400">{String(content)}</span>
  }

  return (
    <div className="space-y-3">
      {typeof guide === 'string' ? (
        <div className="p-4 rounded-2xl bg-gray-900 border border-gray-800 text-xs text-gray-400 whitespace-pre-wrap leading-relaxed break-words">
          {guide}
        </div>
      ) : (
        Object.entries(guide).map(([section, content]) => (
          <Section key={section} title={section.replace(/_/g, ' ')} icon={Scroll} color="text-violet-400">
            {renderContent(content)}
          </Section>
        ))
      )}
    </div>
  )
}

// ─── Evaluate Tab ─────────────────────────────────────────────────────────────
function EvaluateTab({ universeId }) {
  const [episodeNum, setEpisodeNum] = useState('')
  const [script, setScript] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)

  async function doEvaluate() {
    if (!script.trim() || script.trim().length < 20) {
      toast.error('Kịch bản cần ít nhất 20 ký tự')
      return
    }
    if (!episodeNum) {
      toast.error('Vui lòng nhập số tập')
      return
    }
    setLoading(true)
    setResult(null)
    try {
      // FIX: backend requires { episode_num: int, script_text: str }
      const res = await dramaApi.evaluate(universeId, {
        episode_num: parseInt(episodeNum),
        script_text: script.trim(),
      })
      setResult(res.data)
    } catch (err) {
      const msg = err?.response?.data?.detail || 'Đánh giá thất bại'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const CHECK_KEYS = ['has_logic', 'pain_universal', 'both_sides_valid', 'red_line_clear', 'emotion_aligned']
  const CHECK_LABELS = {
    has_logic:       'Drama có logic trong Vũ trụ',
    pain_universal:  'Vấn đề có tính phổ quát',
    both_sides_valid:'Tranh cãi 2 phe đều có lý',
    red_line_clear:  'Không vi phạm Red Lines',
    emotion_aligned: 'Cảm xúc được thiết kế phù hợp',
  }
  const checks = result ? CHECK_KEYS.filter(k => k in result) : []
  const allPass = result?.pass === true

  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/15">
        <p className="text-xs text-rose-400/80 leading-relaxed">
          AI đánh giá kịch bản theo <strong>5 tiêu chí drama</strong>: logic trong vũ trụ, pain phổ quát, tranh cãi 2 chiều, không vi phạm red line, cảm xúc phù hợp.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <Tooltip text="Số tập phim của kịch bản này. Dùng để AI hiểu context vị trí trong câu chuyện." position="top" maxWidth={240}>
            <label className={LABEL}>Số tập <span className="text-red-400">*</span></label>
          </Tooltip>
          <input
            type="number"
            value={episodeNum}
            onChange={e => setEpisodeNum(e.target.value)}
            placeholder="VD: 12"
            className={INPUT}
          />
        </div>
      </div>

      <div>
        <Tooltip text="Dán nội dung kịch bản vào đây. Cần ít nhất 20 ký tự. Có thể là outline hoặc script đầy đủ." position="right" maxWidth={260}>
          <label className={LABEL}>Kịch bản <span className="text-red-400">*</span></label>
        </Tooltip>
        <textarea
          value={script}
          onChange={e => setScript(e.target.value)}
          rows={10}
          placeholder="Dán nội dung kịch bản vào đây..."
          className={TEXTAREA}
        />
        <p className="text-[10px] text-gray-700 mt-1">{script.length} ký tự</p>
      </div>

      <Tooltip text="AI sẽ đọc kịch bản và đánh giá theo 5 tiêu chí drama. Quá trình mất 5-15 giây." position="top" maxWidth={260}>
        <button
          onClick={doEvaluate}
          disabled={loading || !script.trim() || !episodeNum}
          className={BTN_DANGER}
        >
          {loading ? <><Loader2 size={14} className="animate-spin" /> Đang đánh giá...</> : <><Sparkles size={14} /> AI Đánh Giá 5 Tiêu Chí</>}
        </button>
      </Tooltip>

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            {/* Overall */}
            <div className={`p-4 rounded-2xl border ${allPass ? 'bg-green-500/5 border-green-500/25' : 'bg-red-500/5 border-red-500/25'}`}>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                {allPass
                  ? <CheckCircle2 size={16} className="text-green-400" />
                  : <XCircle size={16} className="text-red-400" />
                }
                <span className={`font-semibold text-sm ${allPass ? 'text-green-400' : 'text-red-400'}`}>
                  {allPass ? '✅ Kịch bản đạt chuẩn drama' : '❌ Cần điều chỉnh trước khi dùng'}
                </span>
              </div>
            </div>

            {/* Individual checks */}
            {checks.map(key => {
              const val = result[key]
              const pass = val === true
              const reasonKey = `${key}_reason`
              const note = result[reasonKey] ?? null
              return (
                <div key={key} className="p-3 rounded-xl bg-gray-900 border border-gray-800">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-gray-300">
                      {CHECK_LABELS[key] ?? key.replace(/_/g, ' ')}
                    </span>
                    <ScoreBadge pass={pass} />
                  </div>
                  {note && <p className="text-xs text-gray-500 leading-relaxed break-words">{note}</p>}
                </div>
              )
            })}

            {/* AI improvement notes */}
            {result.notes && (
              <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20">
                <p className="text-[10px] font-semibold text-amber-400 uppercase tracking-wide mb-1">💡 Gợi ý cải thiện từ AI</p>
                <p className="text-xs text-gray-400 leading-relaxed break-words">{result.notes}</p>
              </div>
            )}

            {/* Red line violations */}
            {(result.red_line_violations ?? []).length > 0 && (
              <div className="p-3 rounded-xl bg-red-500/5 border border-red-500/25">
                <p className="text-[10px] font-semibold text-red-400 uppercase tracking-wide mb-2">❌ Vi phạm Red Lines ({result.red_line_violations.length})</p>
                {result.red_line_violations.map((v, i) => (
                  <div key={i} className="text-xs text-red-400/80 flex items-start gap-2 mt-1">
                    <span className="shrink-0">•</span>
                    <span className="break-words">{formatViolation(v)}</span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Validate Tab ─────────────────────────────────────────────────────────────
function ValidateTab({ universeId }) {
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)

  async function doValidate() {
    if (!text.trim()) { toast.error('Nhập nội dung để kiểm tra'); return }
    setLoading(true)
    setResult(null)
    try {
      const res = await dramaApi.validateText(universeId, { text: text.trim() })
      setResult(res.data)
    } catch {
      toast.error('Kiểm tra thất bại')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-red-500/5 border border-red-500/15">
        <p className="text-xs text-red-400/80 leading-relaxed">
          Kiểm tra nhanh <strong>Red Lines</strong> — không cần AI, kết quả tức thì. Dán đoạn kịch bản để phát hiện vi phạm ranh giới đỏ.
        </p>
      </div>

      <div>
        <Tooltip text="Dán đoạn kịch bản, lời thoại, hoặc ý tưởng cần kiểm tra. Hệ thống sẽ quét ngay lập tức." position="right" maxWidth={280}>
          <label className={LABEL}>Nội dung cần kiểm tra</label>
        </Tooltip>
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          rows={6}
          placeholder="Dán đoạn kịch bản, lời thoại, hoặc ý tưởng vào đây..."
          className={TEXTAREA}
        />
      </div>

      <Tooltip text="Quét tức thì toàn bộ red lines — không dùng AI, kết quả ngay lập tức." position="top" maxWidth={240}>
        <button
          onClick={doValidate}
          disabled={loading || !text.trim()}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-gradient-to-r from-red-700 to-red-600 hover:from-red-600 hover:to-red-500 text-white`}
        >
          {loading ? <><Loader2 size={14} className="animate-spin" /> Đang quét...</> : <><Shield size={14} /> Quét Red Lines</>}
        </button>
      </Tooltip>

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-4 rounded-2xl border ${result.clean ? 'bg-green-500/5 border-green-500/25' : 'bg-red-500/5 border-red-500/25'}`}
          >
            <div className="flex items-center gap-2 mb-2">
              {result.clean
                ? <CheckCircle2 size={16} className="text-green-400" />
                : <XCircle size={16} className="text-red-400" />
              }
              <span className={`font-semibold text-sm ${result.clean ? 'text-green-400' : 'text-red-400'}`}>
                {result.clean ? '✅ Không vi phạm red line' : `❌ Phát hiện ${result.total} vi phạm`}
              </span>
            </div>
            {(result.violations ?? []).map((v, i) => (
              <div key={i} className="text-xs text-red-400/80 flex items-start gap-2 mt-1">
                <span className="shrink-0">•</span>
                <span className="break-words">{formatViolation(v)}</span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function DramaPage() {
  const [universes, setUniverses]     = useState([])
  const [universeId, setUniverseId]   = useState('')
  const [tab, setTab]                 = useState('overview')
  const [data, setData]               = useState(null)
  const [reference, setReference]     = useState(null)
  const [loading, setLoading]         = useState(false)
  const [generating, setGenerating]   = useState(false)
  const [confirmGen, setConfirmGen]   = useState(false)

  useEffect(() => {
    universeApi.listUniverses({ status: 'active' })
      .then(r => {
        const list = r.data?.universes ?? r.data ?? []
        setUniverses(list)
        if (list.length) setUniverseId(String(list[0].id))
      })
      .catch(() => {})
    dramaApi.reference()
      .then(r => setReference(r.data))
      .catch(() => {})
  }, [])

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const res = await dramaApi.get(universeId)
      setData(res.data)
    } catch {
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [universeId])

  useEffect(() => { load() }, [load])

  async function doGenerate() {
    setGenerating(true)
    setConfirmGen(false)
    try {
      // Pass universe lore so AI can generate context-aware questions
      const lore = data?.lore_summary ?? data?.description ?? ''
      const res = await dramaApi.generate(universeId, { universe_lore: lore })
      toast.success(`✅ AI đã sinh ${res.data?.generated ?? 0} câu hỏi tranh cãi!`)
      await load()
    } catch {
      toast.error('AI sinh thất bại')
    } finally {
      setGenerating(false)
    }
  }

  const profile = data?.profile ?? data ?? {}

  return (
    <div className="flex flex-col h-full bg-gray-950">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="px-4 py-2 sm:py-3 border-b border-gray-800 flex items-center justify-between shrink-0 flex-wrap gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-rose-600/20 flex items-center justify-center shrink-0">
            <Flame size={12} className="sm:size-[14px] text-rose-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-semibold text-white leading-none truncate">Drama & Ý Kiến Trái Chiều</h1>
            <p className="text-[9px] sm:text-[10px] text-gray-600 mt-0.5 truncate">Module 13 — Cortisol mechanic</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Universe selector */}
          {universes.length > 0 && (
            <Tooltip text="Chọn vũ trụ để xem và cấu hình drama profile" position="bottom" maxWidth={240}>
              <select
                value={universeId}
                onChange={e => setUniverseId(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-gray-900 border border-gray-700 text-gray-200 text-sm focus:outline-none focus:border-violet-500/60 cursor-pointer transition-colors"
                style={{ minWidth: 140 }}
              >
                {universes.map(u => (
                  <option key={u.id} value={u.id} style={{ background: '#030712' }}>
                    {u.name ?? u.title ?? `Universe #${u.id}`}
                  </option>
                ))}
              </select>
            </Tooltip>
          )}

          {/* Generate AI controversy */}
          {universeId && (
            <Tooltip text="AI tự động sinh 4 câu hỏi tranh cãi phù hợp với vũ trụ này (ghi đè câu hỏi cũ)." position="bottom" maxWidth={260}>
              <button
                onClick={() => setConfirmGen(true)}
                disabled={generating}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-rose-300 border border-rose-500/30 bg-rose-500/8 hover:bg-rose-500/15 transition-all"
              >
                {generating ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                AI Generate
              </button>
            </Tooltip>
          )}

          {/* Refresh */}
          <Tooltip text="Tải lại dữ liệu drama mới nhất" position="bottom">
            <button
              onClick={load}
              disabled={loading}
              className="p-1.5 rounded-xl bg-gray-800/60 hover:bg-gray-800 text-gray-500 hover:text-gray-200 border border-gray-700 transition-all"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* ── Tabs ────────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-1 px-4 py-2 border-b border-gray-800/60 shrink-0 overflow-x-auto">
        {TABS.map(t => (
          <Tooltip key={t.id} text={
            t.id === 'overview'  ? 'Xem tổng quan cấu hình drama hiện tại của vũ trụ' :
            t.id === 'config'    ? 'Chỉnh sửa và lưu drama config — pain points, controversy, active topics' :
            t.id === 'formula'   ? 'Xem 4 bước công thức drama bền vững từ spec' :
            t.id === 'catalog'   ? 'Tham khảo catalog pain points, controversy types và 5 tiêu chí đánh giá' :
            t.id === 'guide'     ? 'Hướng dẫn viết được tạo từ drama profile + audience demographics' :
            t.id === 'evaluate'  ? 'AI đánh giá kịch bản theo 5 tiêu chí drama chất lượng' :
            'Kiểm tra nhanh red lines không cần AI'
          } position="bottom" maxWidth={260}>
            <button
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap min-h-[40px] shrink-0 ${
                tab === t.id
                  ? 'bg-rose-600/20 text-rose-300 border border-rose-600/30'
                  : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/60'
              }`}
            >
              <t.icon size={12} />
              {t.label}
            </button>
          </Tooltip>
        ))}
      </div>

      {/* ── Content ─────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto p-4">
        {!universeId ? (
          <div className="flex items-center justify-center h-full text-gray-700">
            <div className="text-center">
              <Flame size={36} className="mx-auto mb-3 opacity-20" />
              <p className="text-sm">Chưa có vũ trụ nào — tạo Universe trước</p>
            </div>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 size={22} className="animate-spin text-violet-400" />
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12 }}
              className="w-full"
            >
              {tab === 'overview'  && <OverviewTab  data={data}      reference={reference} />}
              {tab === 'config'    && <ConfigTab    universeId={universeId} data={data} onSaved={load} />}
              {tab === 'formula'   && <FormulaTab   profile={profile} reference={reference} />}
              {tab === 'catalog'   && <CatalogTab   reference={reference} />}
              {tab === 'guide'     && <GuideTab     universeId={universeId} />}
              {tab === 'evaluate'  && <EvaluateTab  universeId={universeId} />}
              {tab === 'validate'  && <ValidateTab  universeId={universeId} />}
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {/* ── ConfirmModal — Generate overwrites existing questions ───────────── */}
      <AnimatePresence>
        {confirmGen && (
          <ConfirmModal
            title="AI Generate Controversy Questions?"
            message="AI sẽ tạo 4 câu hỏi mới và GHI ĐÈ lên các câu hỏi cũ (nếu có). Bạn có thể chỉnh sửa lại sau khi generate."
            confirmLabel="Generate"
            danger={false}
            onConfirm={doGenerate}
            onCancel={() => setConfirmGen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}



