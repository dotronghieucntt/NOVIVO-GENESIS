/**
 * Evolution Map — Cơ Cấu Tiến Hóa (Module 20)
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Dna, TrendingUp, Users, Scale, Sparkles, RefreshCw, Save,
  Loader2, X, PlusCircle, Trash2, ChevronDown, ChevronUp,
  AlertTriangle, CheckCircle2, Clock, Zap, BookOpen, ArrowRight,
  Sunrise, Info, BarChart2, History, Activity, GitBranch,
} from 'lucide-react'
import { evolutionApi, universeApi } from '@/lib/api'
import toast from 'react-hot-toast'
import { asArray, asStringArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { LABEL, BTN_PRIMARY, BTN_GHOST, ICON_BTN } from '@/lib/uiTokens'

// Local INPUT kept: amber focus (intentional page accent), not the shared violet token.
const INPUT    = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-amber-500/50 transition-colors'
const TEXTAREA = `${INPUT} resize-none`
const SELECT   = `${INPUT} cursor-pointer`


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
        className="bg-gray-900 border border-gray-700 rounded-2xl p-4 sm:p-6 w-full max-w-sm shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-2 sm:mb-4 md:mb-5">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-amber-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-amber-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed break-words">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-amber-600 hover:bg-amber-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// 6-stage Biblical arc (matches backend EvolutionStage enum)
const STAGES = [
  { id: 'khai_sinh',  label: 'Khai Sinh',  emoji: '🌱', color: 'text-green-400',  bg: 'bg-green-500/10',  border: 'border-green-500/30'  },
  { id: 'sa_nga',     label: 'Sa Ngã',     emoji: '🐍', color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/30'    },
  { id: 'dong_hoang', label: 'Đồng Hoang', emoji: '🏜️', color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/30' },
  { id: 'cuc_thinh',  label: 'Cực Thịnh',  emoji: '🏛', color: 'text-amber-400',  bg: 'bg-amber-500/10',  border: 'border-amber-500/30'  },
  { id: 'phuc_sinh',  label: 'Phục Sinh',  emoji: '🌅', color: 'text-violet-400', bg: 'bg-violet-500/10', border: 'border-violet-500/30' },
  { id: 'khai_huyen', label: 'Khải Huyền', emoji: '✨', color: 'text-cyan-400',   bg: 'bg-cyan-500/10',   border: 'border-cyan-500/30'   },
]
// Legacy stage alias map (backend still stores old names in some records)
const STAGE_ALIAS = { troi_day: 'sa_nga', bien_co: 'dong_hoang' }
const STAGE_ORDER = ['khai_sinh', 'sa_nga', 'dong_hoang', 'cuc_thinh', 'phuc_sinh', 'khai_huyen']
function resolveStage(id) { return STAGE_ALIAS[id] || id }
function findStage(id) { return STAGES.find(s => s.id === resolveStage(id)) }

const LAW_STATUS_CONFIG = {
  active:     { label: 'Đang hiệu lực', color: 'text-green-400',  bg: 'bg-green-500/10',  border: 'border-green-500/30'  },
  challenged: { label: 'Bị thách thức', color: 'text-amber-400',  bg: 'bg-amber-500/10',  border: 'border-amber-500/30'  },
  reformed:   { label: 'Đã cải cách',   color: 'text-blue-400',   bg: 'bg-blue-500/10',   border: 'border-blue-500/30'   },
  abolished:  { label: 'Đã xóa bỏ',    color: 'text-gray-600',   bg: 'bg-gray-800/40',   border: 'border-gray-700'      },
}

const SIGNAL_URGENCY = {
  low:       { color: 'text-green-400',  icon: Clock          },
  medium:    { color: 'text-amber-400',  icon: AlertTriangle  },
  high:      { color: 'text-orange-400', icon: AlertTriangle  },
  critical:  { color: 'text-rose-400',   icon: Zap            },
  strategic: { color: 'text-violet-400', icon: Sparkles       },
}

function TextInput({ value = '', onChange, placeholder, multiline, rows = 3 }) {
  if (multiline) return (
    <textarea
      className={TEXTAREA}
      style={{ minHeight: rows * 28 }}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
    />
  )
  return <input className={INPUT} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
}

function Field({ label, hint, tooltip, children }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline gap-2 sm:gap-3 md:gap-4">
        <Tooltip text={tooltip} position="right" maxWidth={260}>
          <label className={LABEL + (tooltip ? ' cursor-help' : '')}>{label}</label>
        </Tooltip>
        {hint && <span className="text-xs text-gray-700">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

function CollapsibleCard({ icon: Icon, title, color, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900 overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-800/50 transition-colors"
      >
        <div className="flex flex-row items-center gap-2">
          <Icon size={13} className={color} />
          <span className="text-xs font-medium text-gray-300">{title}</span>
        </div>
        {open ? <ChevronUp size={12} className="text-gray-700" /> : <ChevronDown size={12} className="text-gray-700" />}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-3 border-t border-gray-800 space-y-2 sm:space-y-3 md:space-y-4 text-xs text-gray-500 leading-relaxed break-words">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function ConfidenceBar({ score = 0 }) {
  const color = score >= 70 ? 'bg-amber-500' : score >= 40 ? 'bg-blue-500' : score >= 10 ? 'bg-violet-500' : 'bg-gray-700'
  const label = score >= 70 ? 'Evolution map đầy đủ' : score >= 40 ? 'Cơ bản — dùng được' : score >= 10 ? 'Mới bắt đầu' : 'Chưa có cấu trúc'
  return (
    <Tooltip
      text={`Điểm hoàn thiện Evolution Map. ≥ 40 điểm: Agent có thể dùng. ≥ 70: Map đầy đủ. Tiêu chí: có character arcs (+20), luật lệ (+15), episode rules (+10), DNA thế hệ (+10), ký ức (+10).`}
      position="top" maxWidth={320}
    >
      <div className="flex items-center gap-3 cursor-help">
        <div className="flex-1 h-2 rounded-full bg-gray-800 overflow-hidden">
          <motion.div className={`h-full rounded-full ${color}`} initial={{ width: 0 }} animate={{ width: `${score}%` }} transition={{ duration: 0.7 }} />
        </div>
        <span className="text-xs text-gray-600 w-44 text-right shrink-0">{score}% — {label}</span>
      </div>
    </Tooltip>
  )
}

function StageVisualizer({ currentStage, progress = 0, onAdvance, advancing }) {
  const resolved   = resolveStage(currentStage)
  const currentIdx = STAGE_ORDER.indexOf(resolved)
  return (
    <div className="space-y-3">
      <div className="flex flex-row flex-wrap items-center gap-0.5">
        {STAGES.map((s, i) => {
          const done   = i < currentIdx
          const active = i === currentIdx
          return (
            <div key={s.id} className="flex items-center flex-1">
              <div className="flex-1 flex flex-col items-center gap-1 px-0.5">
                <div className={`text-sm ${done ? 'opacity-50' : !active ? 'opacity-15' : ''}`}>{s.emoji}</div>
                <div className={`text-[10px] font-medium text-center leading-snug ${active ? s.color : done ? 'text-gray-500' : 'text-gray-800'}`}>{s.label}</div>
                <div className={`h-1 w-full rounded-full ${active ? 'bg-amber-500/60' : done ? 'bg-gray-600' : 'bg-gray-800'}`} />
              </div>
              {i < STAGES.length - 1 && <ArrowRight size={8} className={`shrink-0 ${done ? 'text-gray-600' : 'text-gray-800'}`} />}
            </div>
          )
        })}
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <Tooltip text={`Giai đoạn hiện tại: ${findStage(currentStage)?.label || currentStage} — ${STAGES.find(s=>s.id===resolved)?.emoji || ''}`} position="right" maxWidth={220}>
            <span className="text-[10px] text-gray-600 cursor-help">Tiến độ: {findStage(currentStage)?.label || currentStage}</span>
          </Tooltip>
          <div className="flex flex-row flex-wrap items-center gap-2">
            <span className="text-[10px] text-gray-500">{progress}%</span>
            {currentIdx < STAGE_ORDER.length - 1 && (
              <Tooltip text={`Chuyển sang giai đoạn: ${STAGES[currentIdx + 1]?.label}. Sẽ ghi vào lịch sử giai đoạn. Không thể hoàn tác.`} position="left" maxWidth={260}>
                <button
                  onClick={onAdvance} disabled={advancing}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] border border-gray-700 hover:bg-gray-800 text-gray-500 hover:text-gray-200 disabled:opacity-40 transition-all"
                >
                  {advancing ? <Loader2 size={9} className="animate-spin" /> : <ArrowRight size={9} />} Advance Stage
                </button>
              </Tooltip>
            )}
            {currentIdx >= STAGE_ORDER.length - 1 && (
              <Tooltip text="Universe đã đến Khải Huyền — dùng Cấp 5 (Thế hệ mới) để khai sinh lại." position="left" maxWidth={260}>
                <span className="text-[10px] text-cyan-400/70 cursor-help">✨ Hoàn thành chu kỳ</span>
              </Tooltip>
            )}
          </div>
        </div>
        <div className="h-1.5 rounded-full bg-gray-800 overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-amber-500/60"
            initial={{ width: 0 }} animate={{ width: `${progress}%` }} transition={{ duration: 0.5 }}
          />
        </div>
      </div>
    </div>
  )
}

function SocialTab({ data, onChange, stageInfo }) {
  const tensions = data.social_tensions || []
  const curStage = findStage(data.current_stage)

  function set(key, val) { onChange({ ...data, [key]: val }) }
  function addTension() {
    onChange({ ...data, social_tensions: [...tensions, { id: Date.now(), description: '', faction: '', intensity: 5 }] })
  }
  function updateTension(idx, field, val) {
    onChange({ ...data, social_tensions: tensions.map((t, i) => i === idx ? { ...t, [field]: val } : t) })
  }
  function removeTension(idx) {
    onChange({ ...data, social_tensions: tensions.filter((_, i) => i !== idx) })
  }

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
      {stageInfo && (
        <div className={`rounded-xl border p-3 sm:p-4 md:p-5 break-words ${curStage?.border || 'border-gray-800'} ${curStage?.bg || ''}`}>
          <p className="text-xs font-semibold text-gray-200 mb-1">{stageInfo.description}</p>
          <p className="text-[11px] text-gray-500">{stageInfo.dramatic_potential}</p>
          <p className="text-[10px] text-gray-700 mt-1 italic">→ Trigger: {stageInfo.signal_to_advance}</p>
        </div>
      )}
      <Field label="Tiến độ giai đoạn" hint="0-100%" tooltip="% tiến độ trong giai đoạn hiện tại. Khi đủ điều kiện hãy Advance Stage.">
        <div className="flex flex-row items-center gap-2">
          <input
            type="range" min={0} max={100} value={data.stage_progress || 0}
            onChange={e => set('stage_progress', Number(e.target.value))}
            className="flex-1 accent-amber-500"
          />
          <span className="text-xs text-gray-400 w-8">{data.stage_progress || 0}%</span>
        </div>
      </Field>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Tooltip text="Các căng thẳng xã hội đang hoạt động — nguồn conflict và drama tiềm năng." position="right" maxWidth={240}>
            <span className="text-xs sm:text-xs md:text-sm font-medium text-gray-400 cursor-help">Căng thẳng xã hội đang hoạt động</span>
          </Tooltip>
          <Tooltip text="Thêm social tension mới." position="left" maxWidth={200}>
            <button
              onClick={addTension}
              className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1.5 rounded-lg border border-gray-700 hover:bg-gray-800 text-gray-500 hover:text-gray-200 transition-all"
            >
              <PlusCircle size={11} /> Thêm tension
            </button>
          </Tooltip>
        </div>
        {tensions.length === 0 && (
          <p className="text-center text-gray-700 text-xs py-4">Chưa có social tension. Thêm mới hoặc Generate với AI.</p>
        )}
        {tensions.map((t, idx) => (
          <div key={idx} className="rounded-xl border border-gray-800 bg-gray-900/60 p-3 space-y-2 sm:space-y-3 md:space-y-4">
            <div className="flex flex-row items-center gap-2">
              <span className="text-[10px] text-gray-600 font-medium">TENSION #{idx + 1}</span>
              <div className="flex items-center gap-1 ml-auto">
                <span className="text-[10px] text-gray-600">Cường độ:</span>
                <input
                  type="number" min={1} max={10}
                  className="w-10 bg-gray-950 border border-gray-700 rounded-lg text-[11px] text-center text-gray-200 outline-none px-1 py-1.5"
                  value={t.intensity || 5} onChange={e => updateTension(idx, 'intensity', Number(e.target.value))}
                />
                <span className="text-[10px] text-gray-700">/10</span>
              </div>
              <Tooltip text="Xóa tension này" position="left">
                <button onClick={() => removeTension(idx)} className="p-1.5 rounded-lg text-red-500/40 hover:text-red-400 hover:bg-red-500/10 transition-colors ml-1">
                  <Trash2 size={12} />
                </button>
              </Tooltip>
            </div>
            <TextInput value={t.description} onChange={v => updateTension(idx, 'description', v)} placeholder="Mô tả căng thẳng..." multiline rows={2} />
            <TextInput value={t.faction} onChange={v => updateTension(idx, 'faction', v)} placeholder="Phe gây ra / chịu ảnh hưởng" />
          </div>
        ))}
      </div>

      {/* Stage History — lịch sử giai đoạn đã qua */}
      {(data.stage_history || []).length > 0 && (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          <Tooltip text="Lịch sử các giai đoạn xã hội đã hoàn thành. Mỗi mục được ghi lại khi bấm Advance Stage." position="right" maxWidth={280}>
            <div className="flex items-center gap-1.5 cursor-help">
              <History size={11} className="text-gray-600" />
              <span className="text-xs font-medium text-gray-500">Lịch sử giai đoạn đã qua ({(data.stage_history || []).length})</span>
            </div>
          </Tooltip>
          <div className="space-y-1.5">
            {(data.stage_history || []).map((h, i) => {
              const s = findStage(h.stage)
              return (
                <div key={i} className={`rounded-xl border px-3 py-2 flex items-center gap-2.5 ${s?.border || 'border-gray-800'} ${s?.bg || 'bg-gray-900/40'}`}>
                  <span className="text-sm shrink-0">{s?.emoji || '📍'}</span>
                  <span className={`text-[11px] font-medium ${s?.color || 'text-gray-400'}`}>{s?.label || h.stage}</span>
                  <div className="ml-auto flex items-center gap-2 sm:gap-3 md:gap-4 shrink-0">
                    {h.progress_at_transition !== undefined && (
                      <span className="text-[10px] text-gray-600">{h.progress_at_transition}% khi rời</span>
                    )}
                    {h.completed_at && (
                      <span className="text-[9px] text-gray-700 bg-gray-800 px-1.5 py-0.5 rounded-lg">
                        {new Date(h.completed_at).toLocaleDateString('vi-VN')}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function CharacterArcsTab({ data, onChange }) {
  const arcs = data.character_arcs || []

  function addArc() {
    onChange({ ...data, character_arcs: [...arcs, { character_name: '', initial_state: '', catalyst: '', current_state: '', evolution_pct: 0, milestones: [], is_complete: false }] })
  }
  function updateArc(idx, field, val) {
    onChange({ ...data, character_arcs: arcs.map((a, i) => i === idx ? { ...a, [field]: val } : a) })
  }
  function removeArc(idx) { onChange({ ...data, character_arcs: arcs.filter((_, i) => i !== idx) }) }
  function addMilestone(arcIdx) {
    const milestones = [...(arcs[arcIdx].milestones || []), { episode_num: 0, event: '', state_change: '' }]
    updateArc(arcIdx, 'milestones', milestones)
  }
  function updateMilestone(arcIdx, msIdx, field, val) {
    const milestones = (arcs[arcIdx].milestones || []).map((m, i) => i === msIdx ? { ...m, [field]: val } : m)
    updateArc(arcIdx, 'milestones', milestones)
  }
  function removeMilestone(arcIdx, msIdx) {
    updateArc(arcIdx, 'milestones', (arcs[arcIdx].milestones || []).filter((_, i) => i !== msIdx))
  }

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
      <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
        <p className="text-[11px] text-gray-600 leading-relaxed">Nhân vật không được đứng yên — dù chỉ thay đổi nhỏ.</p>
        <Tooltip text="Thêm nhân vật để theo dõi hành trình tiến hóa." position="left" maxWidth={220}>
          <button
            onClick={addArc}
            className="inline-flex items-center gap-1.5 text-[11px] px-3 py-1.5 rounded-xl border border-gray-700 hover:bg-gray-800 text-gray-500 hover:text-gray-200 transition-all shrink-0"
          >
            <PlusCircle size={11} /> Thêm nhân vật
          </button>
        </Tooltip>
      </div>
      {arcs.length === 0 && (
        <p className="text-center text-gray-700 text-xs py-8">Chưa có character arc. Thêm mới hoặc Generate với AI.</p>
      )}
      {arcs.map((arc, idx) => (
        <div key={idx} className="rounded-2xl border border-gray-800 bg-gray-900/60 overflow-hidden">
          <div className="px-4 py-3 flex items-center gap-3 bg-gray-800/30">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-gray-300 truncate min-w-0 flex-1">{arc.character_name || `Nhân vật ${idx + 1}`}</span>
                {arc.is_complete && <CheckCircle2 size={12} className="text-green-400 shrink-0" />}
              </div>
              <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mt-0.5">
                <div className="flex-1 h-1.5 rounded-full bg-gray-800 overflow-hidden">
                  <div className="h-full rounded-full bg-amber-500/70" style={{ width: `${arc.evolution_pct || 0}%` }} />
                </div>
                <span className="text-[10px] text-gray-600">{arc.evolution_pct || 0}%</span>
              </div>
            </div>
            <Tooltip text="Xóa nhân vật này" position="left">
              <button onClick={() => removeArc(idx)} className="p-1.5 rounded-lg text-red-500/40 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                <Trash2 size={13} />
              </button>
            </Tooltip>
          </div>
          <div className="px-4 pb-4 pt-3 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
              <Field label="Tên nhân vật" tooltip="Tên nhân vật — phải nhất quán với canvas và drama.">
                <TextInput value={arc.character_name} onChange={v => updateArc(idx, 'character_name', v)} placeholder="Moses..." />
              </Field>
              <Field label="% Tiến hóa" hint="0-100" tooltip="Phần trăm hoàn thành arc. 100% = arc kết thúc.">
                <input type="number" min={0} max={100} className={INPUT} value={arc.evolution_pct || 0} onChange={e => updateArc(idx, 'evolution_pct', Number(e.target.value))} />
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
              <Field label="Trạng thái ban đầu" tooltip="Nhân vật xuất phát từ đâu?">
                <TextInput value={arc.initial_state} onChange={v => updateArc(idx, 'initial_state', v)} placeholder="Kẻ sát nhân bỏ trốn..." multiline rows={2} />
              </Field>
              <Field label="Trạng thái hiện tại" tooltip="Nhân vật đang ở đâu trong hành trình?">
                <TextInput value={arc.current_state} onChange={v => updateArc(idx, 'current_state', v)} placeholder="Người lãnh đạo đang hình thành..." multiline rows={2} />
              </Field>
            </div>
            <Field label="Catalyst" tooltip="Sự kiện nào kích hoạt hành trình tiến hóa?">
              <TextInput value={arc.catalyst} onChange={v => updateArc(idx, 'catalyst', v)} placeholder="Chứng kiến bất công / Mất người thân..." />
            </Field>
            <div className="space-y-2 sm:space-y-3 md:space-y-4">
              <div className="flex items-center justify-between">
                <Tooltip text="Cột mốc trong hành trình — mỗi milestone là một tập quan trọng." position="right" maxWidth={240}>
                  <span className="text-[11px] text-gray-500 cursor-help">Milestones</span>
                </Tooltip>
                <button
                  onClick={() => addMilestone(idx)}
                  className="text-[10px] px-2.5 py-1.5 rounded-lg border border-gray-700 hover:bg-gray-800 text-gray-600 hover:text-gray-200 transition-all"
                >+ Milestone</button>
              </div>
              {(arc.milestones || []).map((ms, msIdx) => (
                <div key={msIdx} className="grid grid-cols-1 sm:grid-cols-[60px_1fr_1fr_28px] gap-2 sm:gap-3 md:gap-4 items-start">
                  <div>
                    <div className="text-[9px] text-gray-700 mb-1">Tập</div>
                    <input type="number"
                      className="w-full rounded-xl bg-gray-950 border border-gray-700 px-2 py-1.5 text-[11px] text-center text-gray-200 outline-none"
                      value={ms.episode_num || 0} onChange={e => updateMilestone(idx, msIdx, 'episode_num', Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <div className="text-[9px] text-gray-700 mb-1">Sự kiện</div>
                    <TextInput value={ms.event} onChange={v => updateMilestone(idx, msIdx, 'event', v)} placeholder="Điều gì xảy ra..." />
                  </div>
                  <div>
                    <div className="text-[9px] text-gray-700 mb-1">Thay đổi</div>
                    <TextInput value={ms.state_change} onChange={v => updateMilestone(idx, msIdx, 'state_change', v)} placeholder="Nhân vật trở thành..." />
                  </div>
                  <button onClick={() => removeMilestone(idx, msIdx)} className="mt-5 p-1.5 rounded-lg text-red-500/40 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                    <X size={11} />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 pt-1">
              <input type="checkbox" id={`complete-${idx}`} checked={arc.is_complete || false}
                onChange={e => updateArc(idx, 'is_complete', e.target.checked)} className="accent-amber-500" />
              <label htmlFor={`complete-${idx}`} className="text-[11px] text-gray-500 cursor-pointer">Arc hoàn tất</label>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function LawsTab({ data, onChange }) {
  const laws = data.universe_laws || []

  function addLaw() {
    onChange({ ...data, universe_laws: [...laws, { law_id: Date.now(), name: '', status: 'active', description: '', origin_stage: 'khai_sinh', conflict_level: 3, who_benefits: '', who_suffers: '', challenge_reason: '' }] })
  }
  function updateLaw(idx, field, val) {
    onChange({ ...data, universe_laws: laws.map((l, i) => i === idx ? { ...l, [field]: val } : l) })
  }
  function removeLaw(idx) { onChange({ ...data, universe_laws: laws.filter((_, i) => i !== idx) }) }

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
      <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
        <p className="text-[11px] text-gray-600 leading-relaxed">Luật lệ không bất biến — phức tạp hóa, mâu thuẫn, bị lợi dụng, bị cải cách.</p>
        <Tooltip text="Thêm luật lệ mới trong vũ trụ." position="left" maxWidth={220}>
          <button
            onClick={addLaw}
            className="inline-flex items-center gap-1.5 text-[11px] px-3 py-1.5 rounded-xl border border-gray-700 hover:bg-gray-800 text-gray-500 hover:text-gray-200 transition-all shrink-0"
          >
            <PlusCircle size={11} /> Thêm luật
          </button>
        </Tooltip>
      </div>
      {laws.length === 0 && (
        <p className="text-center text-gray-700 text-xs py-8">Chưa có luật lệ. Thêm mới hoặc Generate với AI.</p>
      )}
      {laws.map((law, idx) => {
        const statusCfg = LAW_STATUS_CONFIG[law.status] || LAW_STATUS_CONFIG.active
        return (
          <div key={idx} className={`rounded-2xl border p-3 sm:p-4 md:p-5 space-y-3 ${statusCfg.border} ${statusCfg.bg}`}>
            <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
              <div className="flex-1 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px_80px] gap-2 sm:gap-3 md:gap-4">
                  <Field label="Tên luật" tooltip="Tên ngắn gọn — VD: Luật im lặng, Luật máu.">
                    <TextInput value={law.name} onChange={v => updateLaw(idx, 'name', v)} placeholder="Luật im lặng / Luật máu..." />
                  </Field>
                  <Field label="Trạng thái" tooltip="Trạng thái hiện tại. Challenged = đang bị ai đó thách thức.">
                    <select className={SELECT} value={law.status} onChange={e => updateLaw(idx, 'status', e.target.value)}>
                      {Object.entries(LAW_STATUS_CONFIG).map(([v, c]) => (
                        <option key={v} value={v} style={{ background: '#030712' }}>{c.label}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Xung đột" hint="/10" tooltip="Mức độ conflict — 10 = gây xung đột mạnh nhất.">
                    <input type="number" min={1} max={10} className={INPUT} value={law.conflict_level || 3} onChange={e => updateLaw(idx, 'conflict_level', Number(e.target.value))} />
                  </Field>
                </div>
                <Field label="Nội dung luật" tooltip="Luật quy định điều gì, áp dụng cho ai, hình thức xử phạt?">
                  <TextInput value={law.description} onChange={v => updateLaw(idx, 'description', v)} placeholder="Luật quy định điều gì..." multiline rows={2} />
                </Field>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                  <Field label="Ai hưởng lợi" tooltip="Phe nào được lợi từ luật này?">
                    <TextInput value={law.who_benefits} onChange={v => updateLaw(idx, 'who_benefits', v)} placeholder="Tầng trên / Giai cấp cầm quyền..." />
                  </Field>
                  <Field label="Ai bị thiệt" tooltip="Ai phải chịu thiệt thòi?">
                    <TextInput value={law.who_suffers} onChange={v => updateLaw(idx, 'who_suffers', v)} placeholder="Tầng dưới / Người yếu thế..." />
                  </Field>
                </div>
                {(law.status === 'challenged' || law.status === 'reformed') && (
                  <Field label="Lý do bị thách thức / cải cách" tooltip="Ai hoặc điều gì đang thách thức luật này?">
                    <TextInput value={law.challenge_reason} onChange={v => updateLaw(idx, 'challenge_reason', v)} placeholder="Tại sao luật này đang bị chống đối..." multiline rows={2} />
                  </Field>
                )}
              </div>
              <Tooltip text="Xóa luật này" position="left">
                <button onClick={() => removeLaw(idx)} className="p-1.5 rounded-lg text-red-500/40 hover:text-red-400 hover:bg-red-500/10 transition-colors mt-1">
                  <Trash2 size={13} />
                </button>
              </Tooltip>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function GenerationTab({ data, onChange, currentStage, onNextGeneration, nextGenLoading }) {
  const dna    = data.generation_dna   || {}
  const memory = data.evolution_memory || []
  const ep     = data.episode_rules    || {}

  function set(key, val)  { onChange({ ...data, [key]: val }) }
  function setDna(f, val) { onChange({ ...data, generation_dna:  { ...dna, [f]: val } }) }
  function setEp(f, val)  { onChange({ ...data, episode_rules:   { ...ep,  [f]: val } }) }
  function addMemory() {
    onChange({ ...data, evolution_memory: [...memory, { tag: '', content: '', episode_num: 0, importance: 'medium' }] })
  }
  function updateMemory(idx, field, val) {
    onChange({ ...data, evolution_memory: memory.map((m, i) => i === idx ? { ...m, [field]: val } : m) })
  }
  function removeMemory(idx) { onChange({ ...data, evolution_memory: memory.filter((_, i) => i !== idx) }) }

  return (
    <div className="space-y-3 sm:space-y-4 md:space-y-5 lg:space-y-6">
      <div className="rounded-2xl border border-gray-800 bg-gray-900/60 p-3 sm:p-4 md:p-5 space-y-2 sm:space-y-3 md:space-y-4">
        <div>
          <div className="text-xs font-semibold text-gray-300 mb-0.5">Cấp 1 — Luật Tiến Hóa Từng Tập</div>
          <p className="text-[10px] text-gray-600">Mỗi tập: 1 thêm / 1 cải thiện / 1 bỏ. Chỉ cần 1% tốt hơn.</p>
        </div>
        <Field label="Thêm mới (Add)" hint="chưa từng có" tooltip="Điều gì hoàn toàn mới trong tập này?">
          <TextInput value={ep.add_focus || ''} onChange={v => setEp('add_focus', v)} placeholder="Hook format mới / nhân vật phụ lần đầu..." />
        </Field>
        <Field label="Cải thiện (Improve)" hint="tốt hơn" tooltip="Thứ đang làm nhưng cần nâng cấp.">
          <TextInput value={ep.improve_focus || ''} onChange={v => setEp('improve_focus', v)} placeholder="Cliffhanger sharp hơn / transition mượt hơn..." />
        </Field>
        <Field label="Bỏ đi (Remove)" hint="đã bão hòa" tooltip="Thứ không còn hiệu quả — cắt để nhường chỗ cho tốt hơn.">
          <TextInput value={ep.remove_focus || ''} onChange={v => setEp('remove_focus', v)} placeholder="Narration dài / cảnh giải thích thừa..." />
        </Field>
      </div>

      {/* Episode History — Cấp 1 log */}
      {(data.episode_history || []).length > 0 && (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          <Tooltip text="Lịch sử tiến hóa từng tập — tự động ghi khi Agent tạo script. Founder có thể thêm result_note sau khi xem kết quả thực tế." position="right" maxWidth={290}>
            <div className="flex items-center gap-1.5 cursor-help">
              <Activity size={11} className="text-gray-600" />
              <span className="text-xs font-medium text-gray-500">Lịch sử tiến hóa tập ({(data.episode_history || []).length} tập)</span>
            </div>
          </Tooltip>
          <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
            {[...(data.episode_history || [])].reverse().map((ep, i) => {
              const stg = findStage(ep.stage)
              return (
                <div key={i} className="rounded-xl border border-gray-800 bg-gray-900/60 p-2.5 flex items-start gap-2 sm:gap-3 md:gap-4">
                  <span className={`text-[10px] font-mono font-bold ${stg?.color || 'text-gray-500'} shrink-0 mt-0.5 w-8`}>T.{ep.episode_num}</span>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[9px] text-gray-600">{stg?.emoji} {stg?.label || ep.stage}</span>
                      {ep.evolution_rule?.add_focus && (
                        <span className="text-[9px] bg-green-500/10 text-green-400 px-1.5 py-0.5 rounded-lg border border-green-500/20">
                          +{ep.evolution_rule.add_focus.slice(0, 22)}{ep.evolution_rule.add_focus.length > 22 ? '…' : ''}
                        </span>
                      )}
                      {ep.evolution_rule?.remove_focus && (
                        <span className="text-[9px] bg-red-500/10 text-red-400 px-1.5 py-0.5 rounded-lg border border-red-500/20">
                          −{ep.evolution_rule.remove_focus.slice(0, 22)}{ep.evolution_rule.remove_focus.length > 22 ? '…' : ''}
                        </span>
                      )}
                    </div>
                    {ep.result_note && <p className="text-[10px] text-gray-600 truncate">{ep.result_note}</p>}
                  </div>
                  {ep.recorded_at && (
                    <span className="text-[9px] text-gray-700 shrink-0">{new Date(ep.recorded_at).toLocaleDateString('vi-VN')}</span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Next Generation CTA — chỉ hiện khi ở Khải Huyền */}
      {currentStage === 'khai_huyen' && (
        <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-500/5 to-violet-500/5 p-3 sm:p-4 md:p-5">
          <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 flex items-center justify-center shrink-0">
              <GitBranch size={16} className="text-cyan-400" />
            </div>
            <div className="flex-1">
              <p className="text-xs font-semibold text-cyan-300 mb-0.5">✨ Universe đã đến Khải Huyền — sẵn sàng chuyển thế hệ</p>
              <p className="text-[11px] text-gray-500 mb-3 leading-relaxed">
                Chu kỳ hoàn chỉnh. DNA cốt lõi sẽ được kế thừa, thứ bão hòa bị loại bỏ, tầng sâu mới được thêm vào.
                Thế hệ {(data.current_generation || 1) + 1} bắt đầu từ Khai Sinh — nhưng mạnh hơn.
              </p>
              <Tooltip text="Khai Sinh thế hệ mới (Gen +1). Giữ lại DNA cốt lõi từ bảng Keep, loại bỏ thứ bão hòa trong Drop, thêm depth mới từ Add. KHÔNG THỂ HOÀN TÁC." position="top" maxWidth={320}>
                <button
                  onClick={onNextGeneration} disabled={nextGenLoading}
                  className="inline-flex items-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-cyan-700 to-violet-700 hover:from-cyan-600 hover:to-violet-600 text-white transition-all disabled:opacity-40 shadow-lg shadow-cyan-500/10"
                >
                  {nextGenLoading
                    ? <><Loader2 size={12} className="animate-spin" /> Đang khai sinh thế hệ mới...</>
                    : <><Sparkles size={12} /> Kích hoạt Thế hệ {(data.current_generation || 1) + 1}</>
                  }
                </button>
              </Tooltip>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-violet-500/20 bg-violet-500/5 p-3 sm:p-4 md:p-5 space-y-2 sm:space-y-3 md:space-y-4">
        <div>
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-0.5">
            <span className="text-xs font-semibold text-violet-400">Cấp 5 — DNA Thế Hệ</span>
            <span className="text-[10px] text-gray-600">Thế hệ {data.current_generation || 1}</span>
          </div>
          <p className="text-[10px] text-gray-600">Khi Universe hoàn thành chu kỳ → tiến hóa hình thái mới. Cựu Ước → Tân Ước.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
          <Field label="Số thế hệ hiện tại" tooltip="Vũ trụ đang ở thế hệ thứ mấy?">
            <input type="number" min={1} className={INPUT} value={data.current_generation || 1} onChange={e => set('current_generation', Number(e.target.value))} />
          </Field>
          <Field label="Theme thế hệ" tooltip="Chủ đề cốt lõi — VD: Từ Hỗn Loạn → Trật Tự.">
            <TextInput value={data.generation_theme || ''} onChange={v => set('generation_theme', v)} placeholder="Từ Hỗn Loạn đến Trật Tự Mới..." />
          </Field>
        </div>
        <div className="space-y-3">
          <Field label="🔒 GIỮ LẠI (Keep)" hint="DNA bất biến" tooltip="Yếu tố phải được giữ qua thế hệ tiếp. 1 dòng = 1 item.">
            <textarea className={TEXTAREA} style={{ minHeight: 70 }}
              value={(dna.keep || []).join('\n')}
              onChange={e => setDna('keep', e.target.value.split('\n').filter(Boolean))}
              placeholder="Nhân vật cốt lõi / Lore quan trọng (1 dòng = 1 item)" />
          </Field>
          <Field label="🗑 BỎ ĐI (Drop)" hint="đã bão hòa" tooltip="Thứ cần drop khi chuyển thế hệ. 1 dòng = 1 item.">
            <textarea className={TEXTAREA} style={{ minHeight: 70 }}
              value={(dna.drop || []).join('\n')}
              onChange={e => setDna('drop', e.target.value.split('\n').filter(Boolean))}
              placeholder="Format đã bão hòa / Nhân vật hết vai trò (1 dòng = 1 item)" />
          </Field>
          <Field label="✨ THÊM MỚI (Add)" hint="chưa khai phá" tooltip="Depth mới sẽ thêm vào thế hệ tiếp. 1 dòng = 1 item.">
            <textarea className={TEXTAREA} style={{ minHeight: 70 }}
              value={(dna.add || []).join('\n')}
              onChange={e => setDna('add', e.target.value.split('\n').filter(Boolean))}
              placeholder="Tầng sâu mới / Xung đột mới (1 dòng = 1 item)" />
          </Field>
          <Field label="Ghi chú chuyển giao thế hệ" tooltip="Context khi bước sang thế hệ mới.">
            <TextInput value={dna.transition_note || ''} onChange={v => setDna('transition_note', v)} placeholder="Nhân vật X giờ là legend..." multiline rows={2} />
          </Field>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <Tooltip text="Ghi lại các bài học, quyết định quan trọng — evolution có ký ức mới có thể học từ lịch sử." position="right" maxWidth={260}>
              <span className="text-xs sm:text-xs md:text-sm font-medium text-gray-400 cursor-help">Ký Ức Tiến Hóa</span>
            </Tooltip>
            <p className="text-[10px] text-gray-600 mt-0.5">Tiến hóa không có ký ức = đột biến ngẫu nhiên.</p>
          </div>
          <Tooltip text="Thêm ký ức tiến hóa mới." position="left">
            <button
              onClick={addMemory}
              className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1.5 rounded-lg border border-gray-700 hover:bg-gray-800 text-gray-500 hover:text-gray-200 transition-all"
            >
              <PlusCircle size={11} /> Thêm
            </button>
          </Tooltip>
        </div>
        {memory.map((m, idx) => (
          <div key={idx} className="rounded-xl border border-gray-800 bg-gray-900/60 p-3 space-y-2 sm:space-y-3 md:space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_80px_90px_28px] gap-2 sm:gap-3 md:gap-4 items-center">
              <TextInput value={m.tag} onChange={v => updateMemory(idx, 'tag', v)} placeholder="Tag / tiêu đề ngắn" />
              <input type="number" className={INPUT + ' text-center'} value={m.episode_num || 0} placeholder="Tập #" onChange={e => updateMemory(idx, 'episode_num', Number(e.target.value))} />
              <select className={SELECT} value={m.importance || 'medium'} onChange={e => updateMemory(idx, 'importance', e.target.value)}>
                <option value="high" style={{ background: '#030712' }}>Cao</option>
                <option value="medium" style={{ background: '#030712' }}>Trung bình</option>
                <option value="low" style={{ background: '#030712' }}>Thấp</option>
              </select>
              <button onClick={() => removeMemory(idx)} className="p-1.5 rounded-lg text-red-500/40 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                <Trash2 size={12} />
              </button>
            </div>
            <TextInput value={m.content} onChange={v => updateMemory(idx, 'content', v)} placeholder="Điều gì đã xảy ra, bài học rút ra..." multiline rows={2} />
          </div>
        ))}
      </div>

      {/* Generation History */}
      {(data.generation_history || []).length > 0 && (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          <Tooltip text="Các thế hệ Universe đã hoàn thành — mỗi thế hệ là một chu kỳ tiến hóa đầy đủ 6 giai đoạn." position="right" maxWidth={280}>
            <div className="flex items-center gap-1.5 cursor-help">
              <GitBranch size={11} className="text-gray-600" />
              <span className="text-xs font-medium text-gray-500">Lịch sử thế hệ ({(data.generation_history || []).length} thế hệ)</span>
            </div>
          </Tooltip>
          <div className="space-y-1.5">
            {(data.generation_history || []).map((g, i) => {
              const finalStage = findStage(g.final_stage)
              return (
                <div key={i} className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-3 space-y-1 break-words">
                  <div className="flex flex-row flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-violet-400">Gen {g.gen_num}</span>
                    {finalStage && (
                      <span className="text-[10px] text-gray-600">
                        {finalStage.emoji} kết thúc ở {finalStage.label}
                      </span>
                    )}
                    {g.completed_at && (
                      <span className="text-[9px] text-gray-700 bg-gray-800 px-1.5 py-0.5 rounded-lg ml-auto">
                        {new Date(g.completed_at).toLocaleDateString('vi-VN')}
                      </span>
                    )}
                  </div>
                  {g.summary && <p className="text-[11px] text-gray-500 leading-relaxed">{g.summary}</p>}
                  {(g.stages_completed || []).length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap">
                      {g.stages_completed.map((s, j) => {
                        const st = findStage(s)
                        return st ? <span key={j} className="text-[10px]">{st.emoji}</span> : null
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function SignalsPanel({ signals = [], guide = null }) {
  if (!signals.length && !guide) {
    return (
      <div className="flex flex-col items-center justify-center h-40 gap-2 sm:gap-3 md:gap-4 text-gray-700">
        <Dna size={22} />
        <p className="text-xs text-center">Chưa có tín hiệu. Inject analytics để xem gợi ý tiến hóa.</p>
      </div>
    )
  }
  const crossMod = guide?.cross_module || {}
  const darwin   = guide?.darwin_summary || null
  const stgInfo  = guide?.stage_info    || null
  const failures = crossMod.failure_library?.lessons || []
  const audience = crossMod.audience_demographics?.data || null
  const power    = crossMod.power_map?.data || null

  return (
    <div className="space-y-3">
      {/* Active signals */}
      {signals.length > 0 && (
        <CollapsibleCard icon={AlertTriangle} title={`Tín hiệu đang hoạt động (${signals.length})`} color="text-amber-400">
          {signals.map((s, i) => {
            const cfg  = SIGNAL_URGENCY[s.urgency] || SIGNAL_URGENCY.medium
            const Icon = cfg.icon
            return (
              <div key={i} className="space-y-0.5 pb-1.5 border-b border-gray-800 last:border-0 last:pb-0">
                <div className={`flex items-center gap-1.5 font-medium ${cfg.color}`}><Icon size={11} /> Cấp {s.level}: {s.label}</div>
                <div>{s.desc}</div>
                <div className="text-gray-600 italic">→ {s.recommendation}</div>
              </div>
            )
          })}
        </CollapsibleCard>
      )}

      {/* Darwin Summary — Biến Dị / Chọn Lọc / Kế Thừa */}
      {darwin && (
        <CollapsibleCard icon={Dna} title="Darwin Framework" color="text-amber-400">
          <div className="space-y-1.5">
            <div>
              <span className="font-semibold text-green-400">🧬 Biến Dị (Variation)</span>
              <p className="mt-0.5 text-gray-400">{darwin.variation}</p>
            </div>
            <div>
              <span className="font-semibold text-amber-400">⚡ Chọn Lọc (Selection)</span>
              <p className="mt-0.5 text-gray-400">{darwin.selection}</p>
            </div>
            <div>
              <span className="font-semibold text-violet-400">🔒 Kế Thừa (Inheritance)</span>
              <p className="mt-0.5 text-gray-400">{darwin.inheritance}</p>
            </div>
          </div>
        </CollapsibleCard>
      )}

      {/* Writing Guide */}
      {guide?.status === 'ok' && (
        <>
          {stgInfo && asArray(stgInfo.characteristics).length > 0 && (
            <CollapsibleCard icon={TrendingUp} title={`Đặc điểm: ${stgInfo.label || ''}`} color="text-cyan-400" defaultOpen={false}>
              {stgInfo.characteristics.map((c, i) => (
                <div key={i} className="before:content-['•'] before:mr-1.5 before:text-cyan-400/50">{c}</div>
              ))}
              {stgInfo.audience_emotion && (
                <div className="mt-1.5 pt-1.5 border-t border-gray-800">
                  <span className="text-gray-300 font-medium">Cảm xúc khán giả: </span>{stgInfo.audience_emotion}
                </div>
              )}
              {stgInfo.content_strategy && (
                <div className="mt-0.5">
                  <span className="text-gray-300 font-medium">Strategy: </span>{stgInfo.content_strategy}
                </div>
              )}
              {stgInfo.signal_to_advance && (
                <div className="mt-1 text-gray-700 italic">→ Advance khi: {stgInfo.signal_to_advance}</div>
              )}
            </CollapsibleCard>
          )}
          <CollapsibleCard icon={BookOpen} title="Writing Guide" color="text-blue-400">
            {asArray(guide.writing_rules).map((r, i) => (
              <div key={i} className="before:content-['→'] before:mr-1.5 before:text-blue-400/60">{r}</div>
            ))}
          </CollapsibleCard>
          {asArray(guide.characters_to_evolve).length > 0 && (
            <CollapsibleCard icon={Users} title="Nhân vật cần được đẩy" color="text-violet-400" defaultOpen={false}>
              {guide.characters_to_evolve.map((c, i) => (
                <div key={i} className="space-y-0.5 pb-1.5 border-b border-gray-800 last:border-0 last:pb-0">
                  <div className="flex flex-row flex-wrap items-center gap-1.5">
                    <span className="text-gray-300 font-medium">{c.name}</span>
                    <span className="text-[10px] text-gray-600 ml-auto">{c.evolution_pct}%</span>
                  </div>
                  <div className="text-gray-500">{c.current_state}</div>
                  {c.catalyst && <div className="text-gray-700 italic">Catalyst: {c.catalyst}</div>}
                </div>
              ))}
            </CollapsibleCard>
          )}
          {asArray(guide.hot_laws).length > 0 && (
            <CollapsibleCard icon={Scale} title="Luật nóng — tạo conflict ngay" color="text-amber-400" defaultOpen={false}>
              {guide.hot_laws.map((l, i) => (
                <div key={i} className="space-y-0.5 pb-1.5 border-b border-gray-800 last:border-0 last:pb-0">
                  <div className="flex flex-row flex-wrap items-center gap-1.5">
                    <span className="text-amber-300/80 font-medium">{l.name}</span>
                    <span className="text-[10px] text-gray-600 ml-auto">xung đột {l.conflict_level}/10</span>
                  </div>
                  {l.challenge_reason && <div className="text-gray-600">{l.challenge_reason}</div>}
                  {l.who_suffers     && <div className="text-gray-700 italic">Ai chịu: {l.who_suffers}</div>}
                </div>
              ))}
            </CollapsibleCard>
          )}
        </>
      )}

      {/* Cross-module: Failure Library */}
      {failures.length > 0 && (
        <CollapsibleCard icon={BookOpen} title={`Bài học Failure Library (${failures.length})`} color="text-red-400" defaultOpen={false}>
          <p className="text-gray-700 mb-1.5">Tiến hóa đúng hướng — không lặp lại lỗi cũ:</p>
          {failures.map((f, i) => (
            <div key={i} className="space-y-0.5 pb-1.5 border-b border-gray-800 last:border-0 last:pb-0">
              {f.lesson && <div className="text-gray-400">{f.lesson}</div>}
              {f.avoid  && <div className="text-red-400/70 italic">→ Tránh: {f.avoid}</div>}
            </div>
          ))}
        </CollapsibleCard>
      )}

      {/* Cross-module: Audience Demographics */}
      {audience && (
        <CollapsibleCard icon={Users} title="Nhân khẩu học → Môi trường tiến hóa" color="text-pink-400" defaultOpen={false}>
          <p className="text-gray-700 mb-1.5">Môi trường quyết định tiến hóa nào sống, tiến hóa nào chết:</p>
          {audience.age_range  && <div><span className="text-gray-400 font-medium">Độ tuổi:</span> {audience.age_range}</div>}
          {asStringArray(audience.platforms).length > 0 && <div><span className="text-gray-400 font-medium">Platform:</span> {asStringArray(audience.platforms).join(', ')}</div>}
          {audience.evolution_hint && <div className="mt-1 text-gray-500 italic leading-relaxed">{audience.evolution_hint}</div>}
        </CollapsibleCard>
      )}

      {/* Cross-module: Power Map */}
      {power && (
        <CollapsibleCard icon={Zap} title="Power Map → Động lực tiến hóa xã hội" color="text-orange-400" defaultOpen={false}>
          {power.conflict_type   && <div><span className="text-gray-400 font-medium">Loại xung đột:</span> {power.conflict_type}</div>}
          {power.conflict_stakes && <div><span className="text-gray-400 font-medium">Cổ phần:</span> {power.conflict_stakes}</div>}
          {power.evolution_driver && <div className="mt-1 text-gray-500 italic leading-relaxed">{power.evolution_driver}</div>}
        </CollapsibleCard>
      )}
    </div>
  )
}

function GenerateModal({ universeId, onClose, onSuccess }) {
  const [text, setText]       = useState('')
  const [aspect, setAspect]   = useState('all')
  const [loading, setLoading] = useState(false)
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    const h = (e) => {
      if (e.key === 'Escape') { if (confirm) setConfirm(false); else onClose() }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose, confirm])

  async function handle() {
    setLoading(true); setConfirm(false)
    try {
      await evolutionApi.generate(universeId, text.trim(), aspect)
      toast.success('AI đã phân tích và xây dựng Evolution Map!')
      onSuccess(); onClose()
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Lỗi phân tích')
    } finally { setLoading(false) }
  }

  const ASPECTS = [
    { val: 'all',        label: 'Tất cả'   },
    { val: 'social',     label: 'Xã hội'   },
    { val: 'characters', label: 'Nhân vật' },
    { val: 'laws',       label: 'Luật lệ'  },
    { val: 'generation', label: 'Thế hệ'   },
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <AnimatePresence>
        {confirm && (
          <ConfirmModal
            title="Generate sẽ ghi đè dữ liệu hiện tại"
            message={`AI sẽ điền lại toàn bộ phần "${aspect === 'all' ? 'tất cả' : aspect}". Dữ liệu hiện tại sẽ bị thay thế.`}
            onConfirm={handle} onCancel={() => setConfirm(false)}
            confirmLabel="Tiến hành Generate" danger={false}
          />
        )}
      </AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-lg bg-gray-900 border border-gray-700 rounded-2xl p-4 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-3">
          <div className="w-8 h-8 rounded-lg bg-amber-600/20 flex items-center justify-center shrink-0">
            <Sparkles size={14} className="text-amber-400" />
          </div>
          <h3 className="text-sm font-semibold text-white min-w-0">Generate Evolution Map với AI</h3>
          <button onClick={onClose} className={`ml-auto shrink-0 ${ICON_BTN}`}><X size={16} /></button>
        </div>
        <p className="text-xs text-gray-500 mb-3 sm:mb-4 md:mb-5 leading-relaxed">
          Mô tả Vũ trụ và hành trình tiến hóa — AI phân tích và điền vào 5 cấp.{' '}
          <strong className="text-amber-400/80">Sẽ ghi đè dữ liệu cũ.</strong>
        </p>
        <div className="flex gap-2 sm:gap-3 md:gap-4 flex-wrap mb-3">
          {ASPECTS.map(opt => (
            <Tooltip key={opt.val} text={`Chỉ generate phần "${opt.label}".`} position="bottom" maxWidth={180}>
              <button
                onClick={() => setAspect(opt.val)}
                className={`px-3 py-1.5 rounded-xl text-[11px] border transition-all ${
                  aspect === opt.val
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    : 'border-gray-700 text-gray-500 hover:text-gray-300 hover:bg-gray-800'
                }`}
              >{opt.label}</button>
            </Tooltip>
          ))}
        </div>
        <textarea
          className={`${TEXTAREA} h-44`}
          placeholder="VD: Vũ trụ đang ở giai đoạn Cực Thịnh — giai cấp cứng hoàn toàn. 3 nhân vật: A (nô lệ → lãnh đạo cách mạng 60%)..."
          value={text} onChange={e => setText(e.target.value)}
        />
        <p className="text-[10px] text-gray-700 mt-1 mb-2 sm:mb-4 md:mb-5">{text.length} ký tự</p>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <Tooltip text="AI sẽ phân tích và ghi đè dữ liệu cũ." position="top" maxWidth={220}>
            <button onClick={() => setConfirm(true)} disabled={loading || text.trim().length < 10} className={`flex-1 ${BTN_PRIMARY}`}>
              {loading ? <><Loader2 size={13} className="animate-spin" /> Phân tích...</> : <><Zap size={13} /> Generate AI</>}
            </button>
          </Tooltip>
        </div>
      </motion.div>
    </div>
  )
}

function SignalModal({ universeId, onClose, onSuccess }) {
  const [form, setForm] = useState({
    view_drop_pct: '',
    consecutive_below_avg: '',
    monthly_decline: false,
    engagement_drop_pct: '',
    all_stages_complete: false,
  })
  const [loading, setLoading]   = useState(false)
  const [detecting, setDetecting] = useState(false)

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  async function handleManual() {
    const analytics = {}
    if (form.view_drop_pct !== '')        analytics.view_drop_pct         = parseFloat(form.view_drop_pct)
    if (form.consecutive_below_avg !== '') analytics.consecutive_below_avg = parseInt(form.consecutive_below_avg)
    if (form.monthly_decline)             analytics.monthly_decline        = true
    if (form.engagement_drop_pct !== '')  analytics.engagement_drop_pct   = parseFloat(form.engagement_drop_pct)
    if (form.all_stages_complete)         analytics.all_stages_complete    = true
    if (Object.keys(analytics).length === 0) { toast.error('Nhập ít nhất 1 chỉ số analytics'); return }
    setLoading(true)
    try {
      const res = await evolutionApi.signal(universeId, analytics)
      const count = res.data.count || 0
      toast.success(count > 0 ? `Inject thành công — ${count} tín hiệu được phát hiện!` : 'Không có tín hiệu mới với chỉ số này.')
      onSuccess(); onClose()
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Lỗi inject analytics')
    } finally { setLoading(false) }
  }

  async function handleAutoDetect() {
    setDetecting(true)
    try {
      const res = await evolutionApi.autoDetect(universeId)
      if (res.data.status === 'ok') {
        const count = res.data.trigger_count || 0
        if (count > 0) {
          toast.success(`Phát hiện ${count} tín hiệu tiến hóa từ dữ liệu thực!`)
        } else {
          toast('Không có tín hiệu mới — Universe đang ổn định.')
        }
        onSuccess(); onClose()
      } else if (res.data.status === 'no_episodes') {
        toast('Chưa có tập nào — cần tạo episode trước khi auto-detect.')
      } else {
        toast('Chưa có dữ liệu performance metrics.')
      }
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Lỗi auto-detect')
    } finally { setDetecting(false) }
  }

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-md bg-gray-900 border border-gray-700 rounded-2xl p-4 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-2 sm:mb-4 md:mb-5">
          <div className="w-8 h-8 rounded-lg bg-cyan-600/20 flex items-center justify-center shrink-0">
            <BarChart2 size={14} className="text-cyan-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white leading-snug">Analytics &amp; Evolution Signals</h3>
            <p className="text-[10px] text-gray-600 mt-0.5">Đưa dữ liệu thực vào để hệ thống tính tín hiệu tiến hóa</p>
          </div>
          <button onClick={onClose} className={`ml-auto shrink-0 ${ICON_BTN}`}><X size={16} /></button>
        </div>

        {/* Auto-detect card */}
        <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3 mb-2 sm:mb-4 md:mb-5">
          <div className="flex items-start gap-2 sm:gap-3 md:gap-4 mb-2">
            <Activity size={13} className="text-cyan-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-cyan-300">Auto-Detect từ dữ liệu thực</p>
              <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                Hệ thống tự kéo PerformanceMetric từ DB, tính view drop, engagement drop và phát hiện tín hiệu — không cần nhập tay.
                Chỉ hoạt động khi đã có episode và metrics.
              </p>
            </div>
          </div>
          <button
            onClick={handleAutoDetect} disabled={detecting || loading}
            className="w-full inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-3 py-2 rounded-xl text-xs min-h-[40px] sm:min-h-[44px] font-semibold bg-cyan-800/60 hover:bg-cyan-700/60 border border-cyan-500/30 text-cyan-300 transition-all disabled:opacity-40"
          >
            {detecting ? <><Loader2 size={12} className="animate-spin" /> Đang phân tích DB...</> : <><Activity size={12} /> Auto-Detect từ Performance DB</>}
          </button>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-2 sm:mb-4 md:mb-5">
          <div className="flex-1 h-px bg-gray-800" />
          <span className="text-[10px] text-gray-600">hoặc nhập thủ công</span>
          <div className="flex-1 h-px bg-gray-800" />
        </div>

        <div className="space-y-3 mb-5">
          <Tooltip text="% view giảm so với trung bình rolling của Universe. Đạt ≥15% sẽ kích hoạt Tín hiệu Cấp 1 (tweak tập đơn)." position="right" maxWidth={280}>
            <div className="space-y-1.5">
              <label className={LABEL + ' cursor-help'}>
                View Drop <span className="text-gray-700 font-normal">(≥15% → Cấp 1 Tập đơn)</span>
              </label>
              <div className="flex flex-row items-center gap-2">
                <input
                  type="number" min={0} max={100} step={0.1} className={INPUT}
                  value={form.view_drop_pct}
                  onChange={e => set('view_drop_pct', e.target.value)}
                  placeholder="VD: 20 (= giảm 20% so với trung bình)"
                />
                <span className="text-xs text-gray-600 shrink-0">%</span>
              </div>
            </div>
          </Tooltip>

          <Tooltip text="Số tập liên tiếp có view dưới mức trung bình. ≥3 tập trigger Cấp 2 (cần thay đổi kịch bản)." position="right" maxWidth={280}>
            <div className="space-y-1.5">
              <label className={LABEL + ' cursor-help'}>
                Số tập liên tiếp yếu <span className="text-gray-700 font-normal">(≥3 tập → Cấp 2 Kịch bản)</span>
              </label>
              <input
                type="number" min={0} className={INPUT}
                value={form.consecutive_below_avg}
                onChange={e => set('consecutive_below_avg', e.target.value)}
                placeholder="VD: 3"
              />
            </div>
          </Tooltip>

          <Tooltip text="Bật khi view tháng này thấp hơn tháng trước liên tục. Trigger Cấp 3 — cần tiến hóa cấu trúc xã hội Vũ trụ." position="right" maxWidth={280}>
            <label className="flex items-center gap-2.5 cursor-pointer py-1">
              <input
                type="checkbox" checked={form.monthly_decline}
                onChange={e => set('monthly_decline', e.target.checked)}
                className="accent-amber-500 w-4 h-4 rounded"
              />
              <span className="text-xs text-gray-400 cursor-help">
                View giảm đều cả tháng <span className="text-gray-700 font-normal">(→ Cấp 3 Xã hội)</span>
              </span>
            </label>
          </Tooltip>

          <Tooltip text="% engagement (like+comment+share) giảm so với trung bình. ≥50% kích hoạt Cấp 4 — Biến Cố khẩn cấp." position="right" maxWidth={280}>
            <div className="space-y-1.5">
              <label className={LABEL + ' cursor-help'}>
                Engagement Drop <span className="text-gray-700 font-normal">(≥50% → Cấp 4 Biến Cố)</span>
              </label>
              <div className="flex flex-row items-center gap-2">
                <input
                  type="number" min={0} max={100} step={0.1} className={INPUT}
                  value={form.engagement_drop_pct}
                  onChange={e => set('engagement_drop_pct', e.target.value)}
                  placeholder="VD: 55"
                />
                <span className="text-xs text-gray-600 shrink-0">%</span>
              </div>
            </div>
          </Tooltip>

          <Tooltip text="Bật khi Universe đã đi qua toàn bộ 6 giai đoạn Biblical và đang ở Khải Huyền. Trigger Cấp 5 — chuyển sang thế hệ mới." position="right" maxWidth={280}>
            <label className="flex items-center gap-2.5 cursor-pointer py-1">
              <input
                type="checkbox" checked={form.all_stages_complete}
                onChange={e => set('all_stages_complete', e.target.checked)}
                className="accent-violet-500 w-4 h-4 rounded"
              />
              <span className="text-xs text-gray-400 cursor-help">
                Đã hoàn thành 6 giai đoạn (Khải Huyền) <span className="text-gray-700 font-normal">(→ Cấp 5 Thế hệ mới)</span>
              </span>
            </label>
          </Tooltip>
        </div>

        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button
            onClick={handleManual} disabled={loading || detecting}
            className="flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] bg-gradient-to-r from-cyan-700 to-blue-700 hover:from-cyan-600 hover:to-blue-600 text-white transition-all disabled:opacity-40"
          >
            {loading ? <><Loader2 size={13} className="animate-spin" /> Đang tính...</> : <><BarChart2 size={13} /> Inject thủ công</>}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

const MAIN_TABS = [
  { id: 'social',     label: 'Xã Hội',   sub: 'Cấp 3',   icon: TrendingUp, tooltip: 'Social stage progress + các căng thẳng xã hội đang hoạt động (Cấp 3)' },
  { id: 'characters', label: 'Nhân Vật', sub: 'Cấp 2',   icon: Users,      tooltip: 'Character arc tracker — theo dõi hành trình tiến hóa từng nhân vật (Cấp 2)' },
  { id: 'laws',       label: 'Luật Lệ',  sub: 'Cấp 4',   icon: Scale,      tooltip: 'Vòng đời luật lệ — active, challenged, reformed, abolished (Cấp 4)' },
  { id: 'generation', label: 'Thế Hệ',   sub: 'Cấp 1+5', icon: Sunrise,    tooltip: 'Generation DNA + Episode evolution rules (Cấp 1 + 5)' },
]

export default function EvolutionPage() {
  const [universes, setUniverses]           = useState([])
  const [universeId, setUniverseId]         = useState('')
  const [mapData, setMapData]               = useState(null)
  const [formData, setFormData]             = useState({})
  const [guide, setGuide]                   = useState(null)
  const [activeTab, setActiveTab]           = useState('social')
  const [saving, setSaving]                 = useState(false)
  const [loading, setLoading]               = useState(false)
  const [advancing, setAdvancing]           = useState(false)
  const [showGenerate, setShowGenerate]     = useState(false)
  const [showSignal, setShowSignal]         = useState(false)
  const [dirty, setDirty]                   = useState(false)
  const [confirmAdvance, setConfirmAdvance] = useState(false)
  const [confirmNextGen, setConfirmNextGen] = useState(false)
  const [nextGenLoading, setNextGenLoading] = useState(false)

  useEffect(() => {
    universeApi.listUniverses({ status: 'active' })
      .then(r => {
        const list = Array.isArray(r.data) ? r.data : (r.data?.universes ?? r.data?.items ?? [])
        setUniverses(list)
        if (list.length) setUniverseId(prev => prev || String(list[0].id))
      })
      .catch(() => {})
  }, [])

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const mapRes = await evolutionApi.map(universeId)
      const data = mapRes.data || {}
      setMapData(data)
      // Extract editable form fields — exclude read-only metadata keys
      const { has_map, reference, current_stage_info, ...formFields } = data
      setFormData(data.has_map ? formFields : {})
      setDirty(false)
      if (data.has_map) {
        evolutionApi.guide(universeId).then(r => setGuide(r.data)).catch(() => setGuide(null))
      } else {
        setGuide(null)
      }
    } catch {
      setMapData(null); setFormData({}); setGuide(null)
    } finally { setLoading(false) }
  }, [universeId])

  useEffect(() => { load() }, [load])

  function handleFormChange(patch) { setFormData(f => ({ ...f, ...patch })); setDirty(true) }

  async function handleSave() {
    setSaving(true)
    try {
      await evolutionApi.update(universeId, formData)
      toast.success('Evolution Map đã được lưu!')
      await load()
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Lỗi lưu')
    } finally { setSaving(false) }
  }

  async function handleAdvance() {
    setAdvancing(true); setConfirmAdvance(false)
    try {
      const res = await evolutionApi.advanceStage(universeId)
      if (res.data.status === 'advanced') {
        const newLabel = findStage(res.data.new)?.label || res.data.new
        toast.success(`Tiến sang: ${newLabel}`)
        await load()
      } else toast(res.data.message || res.data.status)
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Lỗi advance stage')
    } finally { setAdvancing(false) }
  }

  async function handleNextGeneration() {
    setNextGenLoading(true); setConfirmNextGen(false)
    try {
      const res = await evolutionApi.nextGeneration(universeId)
      if (res.data.status === 'generation_advanced') {
        toast.success(`✨ Thế hệ ${res.data.to_gen} bắt đầu! Khai Sinh lại từ đầu với DNA kế thừa.`)
        await load()
      } else {
        toast(res.data.message || res.data.status)
      }
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Lỗi chuyển thế hệ')
    } finally { setNextGenLoading(false) }
  }

  const confidence    = mapData?.confidence_score ?? 0
  const currentStage  = resolveStage(formData.current_stage || 'khai_sinh')
  const stageProgress = formData.stage_progress || 0
  const activeSignals = formData.active_signals || mapData?.active_signals || []
  const stageInfo     = mapData?.current_stage_info || mapData?.reference?.stages?.[currentStage]

  return (
    <div className="flex flex-col h-full bg-gray-950">
      {/* Header */}
      <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
        <div className="flex flex-row items-center justify-between sm:justify-start gap-2">
          <div className="flex flex-row items-center gap-2">
            <div className="w-6 sm:w-7 h-6 sm:h-7 rounded-lg bg-amber-600/20 flex items-center justify-center">
              <Dna size={12} className="sm:size-[14px] text-amber-400" />
            </div>
            <div>
              <h1 className="text-xs sm:text-sm font-semibold text-white leading-none">Cơ Cấu Tiến Hóa</h1>
              <p className="text-[9px] sm:text-[10px] text-gray-600 mt-0.5">Module 20 — 5 cấp tiến hóa</p>
            </div>
          </div>
          <Tooltip text="Tải lại dữ liệu mới nhất" position="bottom">
            <button
              onClick={load} disabled={loading || !universeId}
              className="sm:hidden p-2 rounded-xl bg-gray-800/60 hover:bg-gray-800 text-gray-500 hover:text-gray-200 border border-gray-700 transition-all disabled:opacity-40"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <Tooltip text="Chọn vũ trụ để xem và chỉnh sửa Evolution Map" position="bottom" maxWidth={220}>
            <select
              value={universeId} onChange={e => setUniverseId(e.target.value)}
              className="px-3 py-2 sm:py-1.5 rounded-xl bg-gray-900 border border-gray-700 text-gray-200 text-sm focus:outline-none focus:border-amber-500/50 cursor-pointer transition-colors w-full sm:w-auto sm:min-w-[140px] min-h-[40px] sm:min-h-0"
            >
              <option value="" style={{ background: '#030712' }}>-- Chọn vũ trụ --</option>
              {universes.map(u => <option key={u.id} value={u.id} style={{ background: '#030712' }}>{u.name}</option>)}
            </select>
          </Tooltip>
          {universeId && (
            <div className="grid grid-cols-2 sm:flex sm:flex-row items-center gap-2">
              <Tooltip text="Phân tích tự động tín hiệu tiến hóa từ dữ liệu Performance DB — không cần nhập tay." position="bottom" maxWidth={280}>
                <button
                  onClick={() => setShowSignal(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-medium min-h-[40px] sm:min-h-0 text-cyan-300 border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 transition-all"
                >
                  <BarChart2 size={12} /> Analytics
                </button>
              </Tooltip>
              <Tooltip text="Generate Evolution Map với AI — ghi đè dữ liệu cũ." position="bottom" maxWidth={260}>
                <button
                  onClick={() => setShowGenerate(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-medium min-h-[40px] sm:min-h-0 text-amber-300 border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 transition-all"
                >
                  <Sparkles size={12} /> Generate AI
                </button>
              </Tooltip>
            </div>
          )}
          <Tooltip text="Tải lại dữ liệu mới nhất" position="bottom">
            <button
              onClick={load} disabled={loading || !universeId}
              className="hidden sm:inline-flex p-1.5 rounded-xl bg-gray-800/60 hover:bg-gray-800 text-gray-500 hover:text-gray-200 border border-gray-700 transition-all disabled:opacity-40"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>
      </div>

      {!universeId ? (
        <div className="flex-1 flex items-center justify-center text-gray-700">
          <div className="text-center">
            <Dna size={36} className="mx-auto mb-3 opacity-20" />
            <p className="text-sm">Chọn một vũ trụ để bắt đầu</p>
          </div>
        </div>
      ) : loading ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 size={22} className="animate-spin text-amber-400" />
        </div>
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          {/* Left: editor */}
          <div className="flex flex-col min-w-0 lg:flex-1 lg:border-r border-gray-800">
            {/* Stage strip */}
            <div className="px-4 py-3 border-b border-gray-800/60 space-y-3 shrink-0">
              <StageVisualizer
                currentStage={currentStage} progress={stageProgress}
                onAdvance={() => setConfirmAdvance(true)} advancing={advancing}
              />
              <ConfidenceBar score={confidence} />
              {confidence >= 40 && <p className="text-[11px] text-green-500/70">Đủ để Agent dùng</p>}
            </div>
            {/* Tabs */}
            <div className="flex border-b border-gray-800 shrink-0">
              {MAIN_TABS.map(tab => (
                <Tooltip key={tab.id} text={tab.tooltip} position="bottom" maxWidth={280}>
                  <button
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex-1 flex flex-col items-center py-2.5 px-2 border-b-2 transition-all text-center ${
                      activeTab === tab.id
                        ? 'border-amber-500 bg-amber-500/10 text-amber-300'
                        : 'border-transparent text-gray-600 hover:text-gray-400 hover:bg-gray-800/40'
                    }`}
                  >
                    <tab.icon size={13} />
                    <span className="text-[10px] font-medium mt-0.5">{tab.label}</span>
                    <span className="text-[9px] text-gray-700 hidden sm:block">{tab.sub}</span>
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
                  {activeTab === 'social'     && <SocialTab data={formData} onChange={handleFormChange} stageInfo={stageInfo} />}
                  {activeTab === 'characters' && <CharacterArcsTab data={formData} onChange={handleFormChange} />}
                  {activeTab === 'laws'       && <LawsTab data={formData} onChange={handleFormChange} />}
                  {activeTab === 'generation' && (
                    <GenerationTab
                      data={formData}
                      onChange={handleFormChange}
                      currentStage={currentStage}
                      onNextGeneration={() => setConfirmNextGen(true)}
                      nextGenLoading={nextGenLoading}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
            {/* Save footer */}
            <div className="px-4 py-3 border-t border-gray-800 flex items-center justify-between shrink-0">
              <span className={`text-xs ${dirty ? 'text-amber-400' : 'text-gray-700'}`}>
                {dirty ? 'Có thay đổi chưa lưu' : 'Đã lưu'}
              </span>
              <Tooltip text="Lưu toàn bộ Evolution Map — Agent dùng dữ liệu mới trong lần tiếp theo." position="top" maxWidth={280}>
                <button onClick={handleSave} disabled={saving || !dirty} className={BTN_PRIMARY}>
                  {saving
                    ? <><Loader2 size={13} className="animate-spin" /> Đang lưu...</>
                    : <><Save size={13} /> Lưu Evolution Map</>
                  }
                </button>
              </Tooltip>
            </div>
          </div>

          {/* Right: signals panel */}
          <div className="w-full lg:w-80 lg:shrink-0 flex flex-col lg:max-h-full lg:overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-800 shrink-0">
              <div className="flex flex-row items-center gap-1.5">
                <AlertTriangle size={13} className="text-gray-600" />
                <span className="text-xs font-medium text-gray-500">Tín hiệu &amp; Writing Guide</span>
                <Tooltip text="Signals tính từ analytics + writing guide từ giai đoạn hiện tại." position="left" maxWidth={240}>
                  <Info size={11} className="text-gray-700 cursor-help ml-auto" />
                </Tooltip>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              <SignalsPanel signals={activeSignals} guide={guide} />
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <AnimatePresence>
        {confirmAdvance && (
          <ConfirmModal
            title="Advance sang giai đoạn tiếp?"
            message={`Vũ trụ sẽ chuyển từ “${findStage(currentStage)?.label || currentStage}” sang giai đoạn tiếp. Hành động này không thể hoàn tác.`}
            onConfirm={handleAdvance} onCancel={() => setConfirmAdvance(false)}
            confirmLabel="Advance Stage" danger
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showGenerate && <GenerateModal universeId={universeId} onClose={() => setShowGenerate(false)} onSuccess={load} />}
      </AnimatePresence>
      <AnimatePresence>
        {showSignal && <SignalModal universeId={universeId} onClose={() => setShowSignal(false)} onSuccess={load} />}
      </AnimatePresence>
      <AnimatePresence>
        {confirmNextGen && (
          <ConfirmModal
            title={`Khai sinh Thế hệ ${(formData.current_generation || 1) + 1}?`}
            message={`Universe sẽ chuyển sang Thế hệ ${(formData.current_generation || 1) + 1}. DNA cốt lõi được giữ lại, thứ bão hòa bị xóa, giai đoạn xã hội reset về Khai Sinh. Hành động này không thể hoàn tác.`}
            onConfirm={handleNextGeneration}
            onCancel={() => setConfirmNextGen(false)}
            confirmLabel={`✨ Khai sinh Thế hệ mới`}
            danger={false}
          />
        )}
      </AnimatePresence>
    </div>
  )
}



