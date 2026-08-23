/**
 * SociologyPage — Module 15: Xã Hội Học
 * 7 vấn đề xã hội học bất biến → áp vào bất kỳ Universe nào
 * → tạo nội dung chạm sâu tâm lý khán giả ("tôn giáo số")
 *
 * Endpoints: /api/sociology/{id}, /reference, /block, /analyze, /evaluate, /evaluation-log
 * Missing in old page: upsert (save config), block preview
 */
import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Users, RefreshCw, Sparkles, Loader2,
  Scale, Crown, Eye, RotateCcw, Flame, Book,
  ChevronDown, ChevronRight,
  Clock, BookOpen, Star, Zap, Activity,
  Copy, Check, Info, AlertTriangle,
  ToggleLeft, ToggleRight, Save, Play,
  Hash, TrendingUp, Heart, Layers,
  CheckCircle2, XCircle, Target, FileText, Brain,
} from 'lucide-react'
import { sociologyApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { asArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, TEXTAREA, SELECT, BTN_PRIMARY, BTN_GHOST, LABEL } from '@/lib/uiTokens'

// ── Tooltip ───────────────────────────────────────────────────────────────────

// ── Helpers ───────────────────────────────────────────────────────────────────
function timeAgo(iso) {
  if (!iso) return '—'
  const d = (Date.now() - new Date(iso)) / 60000
  if (d < 1) return 'vừa xong'
  if (d < 60) return `${Math.floor(d)}m trước`
  const h = Math.floor(d / 60)
  if (h < 24) return `${h}h trước`
  return `${Math.floor(h / 24)}d trước`
}

function Skeleton({ rows = 3 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-xl border border-gray-800 p-4 animate-pulse space-y-3">
          <div className="h-3 w-1/3 bg-gray-800 rounded-full" />
          <div className="h-3 w-2/3 bg-gray-800 rounded-full" />
          <div className="h-3 w-full bg-gray-800 rounded-full" />
        </div>
      ))}
    </div>
  )
}

// ── Fallback issue colors per index ──────────────────────────────────────────
const ISSUE_COLORS = [
  { ring: 'border-red-500/30 hover:border-red-500/50',    badge: 'bg-red-500/10 text-red-300',    icon: 'text-red-400',    activeBg: 'bg-red-500/8'    },
  { ring: 'border-yellow-500/30 hover:border-yellow-500/50', badge: 'bg-yellow-500/10 text-yellow-300', icon: 'text-yellow-400', activeBg: 'bg-yellow-500/8' },
  { ring: 'border-blue-500/30 hover:border-blue-500/50',  badge: 'bg-blue-500/10 text-blue-300',  icon: 'text-blue-400',  activeBg: 'bg-blue-500/8'   },
  { ring: 'border-green-500/30 hover:border-green-500/50',badge: 'bg-green-500/10 text-green-300',icon: 'text-green-400', activeBg: 'bg-green-500/8'  },
  { ring: 'border-violet-500/30 hover:border-violet-500/50',badge:'bg-violet-500/10 text-violet-300',icon:'text-violet-400',activeBg:'bg-violet-500/8'},
  { ring: 'border-cyan-500/30 hover:border-cyan-500/50',  badge: 'bg-cyan-500/10 text-cyan-300',  icon: 'text-cyan-400',  activeBg: 'bg-cyan-500/8'   },
  { ring: 'border-indigo-500/30 hover:border-indigo-500/50',badge:'bg-indigo-500/10 text-indigo-300',icon:'text-indigo-400',activeBg:'bg-indigo-500/8'},
]

// Intensity range display
function IntensityBar({ value, max = 10, color = 'bg-violet-500' }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${(value / max) * 100}%` }} />
      </div>
      <span className="text-xs text-gray-600 w-4 text-right font-mono">{value}</span>
    </div>
  )
}

// ── Tab: Cấu Hình (Config tab) ────────────────────────────────────────────────
function ConfigTab({ data, reference, universeId, onRefresh }) {
  const catalog      = data?.issues_catalog ?? {}
  const cfg          = data?.config ?? {}
  const [saving,     setSaving]     = useState(false)
  const [primaryIssue, setPrimary]  = useState(cfg.primary_issue ?? '')
  const [issueStates,  setIssues]   = useState(() => {
    // Merge catalog keys with existing active_issues config
    return Object.keys(catalog).map(key => {
      const existing = (cfg.active_issues ?? []).find(ai => ai.issue_id === key)
      return {
        issue_id:             key,
        is_active:            existing?.is_active ?? false,
        intensity:            existing?.intensity ?? 5,
        audience_recognition: existing?.audience_recognition ?? 5,
        universe_mapping:     existing?.universe_mapping ?? '',
        current_arc_focus:    existing?.current_arc_focus ?? '',
      }
    })
  })
  const [expanded, setExpanded] = useState(null)

  // Sync when data changes
  useEffect(() => {
    setPrimary(cfg.primary_issue ?? '')
    setIssues(Object.keys(catalog).map(key => {
      const existing = (cfg.active_issues ?? []).find(ai => ai.issue_id === key)
      return {
        issue_id:             key,
        is_active:            existing?.is_active ?? false,
        intensity:            existing?.intensity ?? 5,
        audience_recognition: existing?.audience_recognition ?? 5,
        universe_mapping:     existing?.universe_mapping ?? '',
        current_arc_focus:    existing?.current_arc_focus ?? '',
      }
    }))
  }, [data])

  const updateIssue = (key, field, value) => {
    setIssues(prev => prev.map(i => i.issue_id === key ? { ...i, [field]: value } : i))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      // Include label field so backend issues_context can display issue names
      const issuesToSave = issueStates.filter(i => i.is_active).map(i => ({
        ...i,
        label: catalog[i.issue_id]?.label ?? i.issue_id,
      }))
      await sociologyApi.upsert(universeId, {
        primary_issue: primaryIssue || null,
        active_issues: issuesToSave,
      })
      toast.success('Đã lưu cấu hình Xã Hội Học!')
      onRefresh()
    } catch { toast.error('Lưu thất bại') }
    finally { setSaving(false) }
  }

  const issueKeys = Object.keys(catalog)
  const activeCount = issueStates.filter(i => i.is_active).length

  return (
    <div className="space-y-3">
      {/* Primary issue selector */}
      <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
          <Star size={13} className="text-amber-400" />
          <span className="text-xs font-bold text-gray-300">Vấn đề chủ đạo (xương sống vũ trụ)</span>
          <Tooltip text="Vấn đề chủ đạo là 'linh hồn' xuyên suốt mọi tập — tất cả nhân vật, xung đột, arc đều phản chiếu vấn đề này. Chỉ chọn 1.">
            <Info size={11} className="text-gray-600 cursor-help" />
          </Tooltip>
        </div>
        <Tooltip text="Chọn 1 trong 7 vấn đề xã hội học để làm 'linh hồn' xuyên suốt vũ trụ này" position="bottom" maxWidth={260} className="w-full">
          <select className={SELECT} value={primaryIssue} onChange={e => setPrimary(e.target.value)}>
            <option value="">— Chưa chọn —</option>
            {issueKeys.map((k, i) => {
              const cat = catalog[k]
              return <option key={k} value={k}>{cat.emoji} {cat.label}</option>
            })}
          </select>
        </Tooltip>
        {primaryIssue && catalog[primaryIssue] && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
            className="text-xs text-amber-300/70 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 leading-relaxed break-words">
            {catalog[primaryIssue].why_powerful}
          </motion.div>
        )}
      </div>

      {/* Active issues header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <span className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5 min-w-0">
          <Layers size={11} className="flex-shrink-0" />
          Vấn đề đang hoạt động ({activeCount}/7)
          <Tooltip text="Bật các vấn đề phù hợp với vũ trụ này. AI sẽ đảm bảo mỗi tập chạm vào ít nhất một vấn đề đang bật." maxWidth={260}>
            <Info size={11} className="text-gray-600 cursor-help flex-shrink-0" />
          </Tooltip>
        </span>
        <Tooltip text="Lưu cấu hình — primary issue + tất cả issues đang bật vào database">
          <button onClick={handleSave} disabled={saving} className={`${BTN_PRIMARY} w-full sm:w-auto`}>
            <Save size={13} /> {saving ? 'Đang lưu…' : 'Lưu cấu hình'}
          </button>
        </Tooltip>
      </div>

      {/* 7 issue cards */}
      <div className="space-y-3">
        {issueStates.map((iss, idx) => {
          const cat    = catalog[iss.issue_id] ?? {}
          const col    = ISSUE_COLORS[idx % ISSUE_COLORS.length]
          const isOpen = expanded === iss.issue_id
          const isPrimary = iss.issue_id === primaryIssue
          return (
            <div key={iss.issue_id} className={`rounded-xl border transition-all overflow-hidden ${iss.is_active ? `${col.ring} ${col.activeBg}` : 'border-gray-800 bg-gray-900/20 hover:border-gray-700'}`}>
              {/* Card header */}
              <div className="flex items-center gap-3 px-4 py-3">
                <Tooltip text={iss.is_active ? 'Bật — vấn đề này đang được AI theo dõi' : 'Tắt — click để kích hoạt vấn đề này'}>
                  <button onClick={() => updateIssue(iss.issue_id, 'is_active', !iss.is_active)}
                    className={`flex-shrink-0 transition-all max-lg:min-w-[44px] max-lg:min-h-[44px] max-lg:flex max-lg:items-center max-lg:justify-center ${iss.is_active ? col.icon : 'text-gray-700'}`}>
                    {iss.is_active ? <ToggleRight size={22} /> : <ToggleLeft size={22} />}
                  </button>
                </Tooltip>
                <span className="text-base shrink-0">{cat.emoji ?? '📌'}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                    <span className={`text-sm font-semibold ${iss.is_active ? 'text-white' : 'text-gray-500'}`}>{cat.label ?? iss.issue_id}</span>
                    {isPrimary && (
                      <Tooltip text="Đây là vấn đề chủ đạo — xương sống của vũ trụ">
                        <span className="text-xs px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 font-bold flex-shrink-0 cursor-default">CHỦ ĐẠO</span>
                      </Tooltip>
                    )}
                  </div>
                  {iss.is_active && (
                    <div className="mt-1">
                      <IntensityBar value={iss.intensity} color={col.icon.replace('text-', 'bg-')} />
                    </div>
                  )}
                </div>
                {iss.is_active && (
                  <Tooltip text={isOpen ? 'Đóng cấu hình chi tiết' : 'Mở cấu hình: intensity, mapping vào vũ trụ này'} position="left">
                    <button onClick={() => setExpanded(isOpen ? null : iss.issue_id)}
                      className="text-gray-600 hover:text-gray-400 transition-colors shrink-0 max-lg:min-w-[44px] max-lg:min-h-[44px] max-lg:flex max-lg:items-center max-lg:justify-center">
                      {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </button>
                  </Tooltip>
                )}
              </div>

              {/* Expandable config */}
              <AnimatePresence>
                {isOpen && iss.is_active && (
                  <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}
                    className="overflow-hidden border-t border-gray-800/60">
                    <div className="px-4 py-3 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className={LABEL}>
                            Cường độ tác động <span className={col.icon}>{iss.intensity}/10</span>
                          </label>
                          <Tooltip text="Mức độ mạnh của vấn đề này trong vũ trụ — 1 = ngầm, 10 = trung tâm mọi xung đột" position="right" maxWidth={260} className="w-full">
                            <input type="range" min={1} max={10} value={iss.intensity}
                              onChange={e => updateIssue(iss.issue_id, 'intensity', Number(e.target.value))}
                              className="w-full accent-violet-500 cursor-pointer" />
                          </Tooltip>
                        </div>
                        <div>
                          <label className={LABEL}>
                            Nhận thức khán giả <span className="text-blue-400">{iss.audience_recognition}/10</span>
                          </label>
                          <Tooltip text="Khán giả nhận ra vấn đề này rõ ràng đến mức nào — cao hơn = cần khéo léo hơn để tránh quá lộ liễu" position="left" maxWidth={260} className="w-full">
                            <input type="range" min={1} max={10} value={iss.audience_recognition}
                              onChange={e => updateIssue(iss.issue_id, 'audience_recognition', Number(e.target.value))}
                              className="w-full accent-blue-500 cursor-pointer" />
                          </Tooltip>
                        </div>
                      </div>
                      <div>
                        <label className={LABEL}>Cách vũ trụ này thể hiện vấn đề</label>
                        <Tooltip text="Ví dụ: vấn đề 'Bất bình đẳng' được thể hiện qua hệ thống giai tầng phép thuật trong vũ trụ này" position="top" maxWidth={280} className="w-full">
                          <textarea className={TEXTAREA} rows={2}
                            value={iss.universe_mapping}
                            onChange={e => updateIssue(iss.issue_id, 'universe_mapping', e.target.value)}
                            placeholder={`Vấn đề '${cat.label}' được thể hiện trong vũ trụ này như thế nào?`} />
                        </Tooltip>
                      </div>
                      <div>
                        <label className={LABEL}>Arc hiện tại đang tập trung vào điểm gì?</label>
                        <Tooltip text="Arc hiện tại đang khai thác khía cạnh nào của vấn đề này — AI sẽ nhấn mạnh điểm này trong các tập sắp tới" maxWidth={280} className="w-full">
                          <input className={INPUT}
                            value={iss.current_arc_focus}
                            onChange={e => updateIssue(iss.issue_id, 'current_arc_focus', e.target.value)}
                            placeholder="Điểm tập trung của arc hiện tại…" />
                        </Tooltip>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>

      {issueKeys.length === 0 && (
        <div className="text-center py-12 text-gray-600">
          <Scale size={36} className="mx-auto mb-3 opacity-20" />
          <p className="text-sm">Nhấn "AI Phân Tích" để tự động nhận diện 7 vấn đề cho vũ trụ này</p>
        </div>
      )}
    </div>
  )
}

// ── Tab: 7 Vấn Đề Catalog (read-only reference) ───────────────────────────────
function CatalogTab({ reference }) {
  const [expanded, setExpanded] = useState(null)

  if (!reference) return <Skeleton rows={4} />
  const catalog = reference.issues_catalog ?? reference.issues ?? {}

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-600 pb-1">7 vấn đề xã hội học vĩnh cửu — bất biến qua mọi thời đại, mọi nền văn hóa</p>
      {Object.entries(catalog).map(([key, val], idx) => {
        const col    = ISSUE_COLORS[idx % ISSUE_COLORS.length]
        const isOpen = expanded === key
        const v      = typeof val === 'string' ? { label: val } : val
        return (
          <div key={key} className={`rounded-xl border overflow-hidden transition-all ${col.ring}`}>
            <button onClick={() => setExpanded(isOpen ? null : key)}
              className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-800/30 transition-colors">
              <span className="text-lg flex-shrink-0">{v.emoji ?? '📌'}</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white">{v.label ?? key}</p>
                {v.why_powerful && <p className="text-xs text-gray-500 mt-0.5 truncate">{v.why_powerful}</p>}
              </div>
              <span className={`text-xs px-2 py-0.5 rounded-full border font-bold flex-shrink-0 ${col.badge} border-current/30`}>#{v.number ?? idx + 1}</span>
              {isOpen ? <ChevronDown size={13} className="text-gray-600 flex-shrink-0" /> : <ChevronRight size={13} className="text-gray-600 flex-shrink-0" />}
            </button>
            <AnimatePresence>
              {isOpen && (
                <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}
                  className="overflow-hidden border-t border-gray-800/60">
                  <div className="px-4 py-3 space-y-3">
                    {v.core_truth && (
                      <div>
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Sự thật cốt lõi</p>
                        <p className="text-xs text-gray-300 leading-relaxed break-words">{v.core_truth}</p>
                      </div>
                    )}
                    {asArray(v.modern_manifestation).length > 0 && (
                      <div>
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Biểu hiện hiện đại</p>
                        <ul className="space-y-1">
                          {asArray(v.modern_manifestation).map((m, i) => (
                            <li key={i} className="text-xs text-gray-400 leading-relaxed flex items-start gap-2 min-w-0">
                              <span className={`mt-1 flex-shrink-0 w-1 h-1 rounded-full ${col.icon.replace('text-', 'bg-')}`} /> <span className="break-words min-w-0">{m}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {v.universe_application && (
                      <div className={`text-xs text-gray-300 rounded-xl px-3 py-2 leading-relaxed break-words ${col.activeBg} border border-current/10`}>
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Áp vào Vũ trụ</p>
                        {v.universe_application}
                      </div>
                    )}
                    {asArray(v.trigger_emotions).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {asArray(v.trigger_emotions).map(e => (
                          <span key={e} className="text-xs px-2 py-0.5 rounded-full bg-gray-800 border border-gray-700 text-gray-400 flex items-center gap-1">
                            <Heart size={9} /> {e}
                          </span>
                        ))}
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

// ── Verdict Badge ──────────────────────────────────────────────────────────────
const VERDICT_CONFIG = {
  PROFOUND: { label: 'Profound', color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30', icon: CheckCircle2, score: '9-10' },
  DEEP:     { label: 'Deep',     color: 'text-blue-400',    bg: 'bg-blue-500/10 border-blue-500/30',       icon: Brain,        score: '7-8' },
  SURFACE:  { label: 'Surface',  color: 'text-yellow-400',  bg: 'bg-yellow-500/10 border-yellow-500/30',   icon: AlertTriangle, score: '4-6' },
  ABSENT:   { label: 'Absent',   color: 'text-red-400',     bg: 'bg-red-500/10 border-red-500/30',         icon: XCircle,      score: '0-3' },
}

function VerdictBadge({ verdict }) {
  const cfg = VERDICT_CONFIG[verdict] ?? VERDICT_CONFIG.SURFACE
  const Icon = cfg.icon
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full border ${cfg.bg} ${cfg.color} cursor-default`}>
      <Icon size={10} />{cfg.label}
    </span>
  )
}

// ── Tab: Evaluate ─────────────────────────────────────────────────────────────
function EvaluateTab({ universeId, onEvalComplete }) {
  const [text,    setText]    = useState('')
  const [epNum,   setEpNum]   = useState(1)
  const [loading, setLoading] = useState(false)
  const [result,  setResult]  = useState(null)

  const REFLECTION_LABELS = [
    'Vấn đề xã hội học nào được phản chiếu?',
    'Khán giả đang sống vấn đề này ở mức nào?',
    'Vũ trụ có tôn trọng sự phức tạp không?',
    'Khán giả xem xong sẽ nghĩ gì về cuộc sống của chính họ?',
  ]

  const run = async () => {
    if (!text.trim()) return toast.error('Nhập nội dung kịch bản để đánh giá.')
    if (text.trim().length < 20) return toast.error('Kịch bản cần ít nhất 20 ký tự')
    setLoading(true)
    setResult(null)
    try {
      const r = await sociologyApi.evaluate(universeId, { episode_num: epNum, script_text: text })
      setResult(r.data)
      // Backend returns 200 with { skipped: true, error } when the AI call itself
      // failed (e.g. bad/empty response) — don't report that as a success.
      if (r.data?.skipped) {
        toast.error(r.data?.error || 'AI đánh giá thất bại — thử lại sau')
      } else {
        toast.success('AI đánh giá xong!', { duration: 3000 })
        onEvalComplete?.()
      }
    } catch { toast.error('Đánh giá thất bại') }
    finally { setLoading(false) }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-4 space-y-3">
        <p className="text-xs text-gray-500 leading-relaxed">
          AI kiểm tra kịch bản theo 4 câu hỏi phản chiếu: vấn đề xã hội học nào đang chạm, khán giả sống vấn đề này ở mức nào, vũ trụ có tôn trọng sự phức tạp không, và liệu khán giả sẽ chia sẻ không.
        </p>
        <div className="flex gap-2">
          <div className="flex-1">
            <label className={LABEL}>Số tập</label>
            <Tooltip text="Số tập sẽ được ghi vào lịch sử đánh giá để theo dõi tiến triển" className="w-full">
              <input type="number" min={1} className={`${INPUT} w-24`} value={epNum} onChange={e => setEpNum(Number(e.target.value))} />
            </Tooltip>
          </div>
        </div>
        <div>
          <label className={LABEL}>Nội dung kịch bản hoặc tóm tắt tập</label>
          <Tooltip text="Dán kịch bản đầy đủ hoặc tóm tắt nội dung tập. AI sẽ phân tích mức độ phản chiếu xã hội học." position="bottom" maxWidth={280} className="w-full">
            <textarea className={TEXTAREA} rows={6} value={text} onChange={e => setText(e.target.value)}
              placeholder="Dán kịch bản hoặc tóm tắt nội dung tập vào đây…" />
          </Tooltip>
        </div>
        <Tooltip text="AI phân tích chiều sâu xã hội học của kịch bản — mất 5-15 giây" position="right" maxWidth={220}>
          <button onClick={run} disabled={loading || !text.trim()} className={BTN_PRIMARY}>
            {loading ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
            {loading ? 'Đang đánh giá…' : 'Đánh giá chiều sâu xã hội học'}
          </button>
        </Tooltip>
      </div>

      {/* Results */}
      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="space-y-3">

            {/* Verdict banner */}
            {result.verdict && (
              <div className={`rounded-xl border p-4 flex items-center justify-between ${VERDICT_CONFIG[result.verdict]?.bg ?? 'bg-gray-900 border-gray-800'}`}>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <VerdictBadge verdict={result.verdict} />
                    {result.depth_avg != null && (
                      <span className="text-sm font-bold text-white">{Number(result.depth_avg).toFixed(1)}/10</span>
                    )}
                  </div>
                  {result.verdict_reason && <p className="text-xs text-gray-400 leading-relaxed break-words">{result.verdict_reason}</p>}
                </div>
              </div>
            )}

            {/* 4 reflection answers */}
            {(result.reflection_answers ?? []).length > 0 && (
              <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-4 space-y-3">
                <p className="text-xs font-bold text-violet-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Brain size={11} /> 4 Câu hỏi phản chiếu
                </p>
                {result.reflection_answers.map((ans, i) => (
                  <div key={i}>
                    <p className="text-xs font-semibold text-gray-500 mb-0.5 break-words">{i + 1}. {REFLECTION_LABELS[i] ?? `Câu hỏi ${i + 1}`}</p>
                    <p className="text-xs text-gray-300 leading-relaxed break-words">{ans}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Per-issue scores */}
            {(result.issue_scores ?? []).length > 0 && (
              <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-4 space-y-3">
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Target size={11} /> Điểm từng vấn đề
                </p>
                {result.issue_scores.map((iss, i) => {
                  const col = ISSUE_COLORS[i % ISSUE_COLORS.length]
                  return (
                    <div key={i} className={`p-3 rounded-xl border ${col.ring}`}>
                      <div className="flex items-center justify-between flex-wrap gap-2 mb-1.5">
                        <span className="text-xs font-semibold text-gray-200 truncate min-w-0">{iss.issue_id?.replace(/_/g, ' ')}</span>
                        <span className={`text-sm font-bold shrink-0 ${col.icon}`}>{iss.depth_score}/10</span>
                      </div>
                      <IntensityBar value={iss.depth_score} color={col.icon.replace('text-', 'bg-')} />
                      {iss.evidence && (
                        <p className="text-xs text-gray-400 mt-2 leading-relaxed break-words">
                          <span className="text-gray-600 font-semibold">Bằng chứng: </span>{iss.evidence}
                        </p>
                      )}
                      {iss.missing && (
                        <p className="text-xs text-amber-400/70 mt-1 leading-relaxed break-words">
                          <span className="text-amber-500 font-semibold">⚠️ Thiếu: </span>{iss.missing}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {/* Audience mirror */}
            {result.audience_mirror && (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
                <p className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-1">🧐 Khả năng chia sẻ</p>
                <p className="text-xs text-gray-300 leading-relaxed break-words">{result.audience_mirror}</p>
              </div>
            )}

            {/* Improvement */}
            {result.improvement && (
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3">
                <p className="text-xs font-bold text-blue-400 uppercase tracking-wider mb-1">💡 Cải thiện tập tiếp theo</p>
                <p className="text-xs text-gray-300 leading-relaxed break-words">{result.improvement}</p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── Tab: History ──────────────────────────────────────────────────────────────
function HistoryTab({ universeId }) {
  const [log, setLog]         = useState([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await sociologyApi.evalLog(universeId)
      setLog(r.data?.evaluation_log ?? [])
    } catch {} finally { setLoading(false) }
  }, [universeId])

  useEffect(() => { load() }, [load])

  if (loading) return <Skeleton rows={3} />
  if (!log.length) return (
    <div className="text-center py-12 text-gray-600">
      <Clock size={36} className="mx-auto mb-3 opacity-20" />
      <p className="text-sm">Chưa có đánh giá nào được thực hiện</p>
      <p className="text-xs mt-1 opacity-70">Qua tab "Đánh Giá" để chạy đánh giá đầu tiên</p>
    </div>
  )

  const REFLECTION_LABELS_HIST = [
    'Vấn đề xã hội học được phản chiếu',
    'Khán giả sống vấn đề này ở mức nào',
    'Vũ trụ tôn trọng sự phức tạp',
    'Khán giả nghĩ gì về cuộc sống của mình',
  ]

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
        <p className="text-xs text-gray-600">{log.length} lượt đánh giá gần đây nhất</p>
        <Tooltip text="Làm mới lịch sử đánh giá" position="left">
          <button onClick={load} className="p-1.5 rounded-lg border border-gray-700 text-gray-600 hover:text-white hover:bg-gray-800 transition-all max-lg:min-w-[44px] max-lg:min-h-[44px] max-lg:flex max-lg:items-center max-lg:justify-center">
            <RefreshCw size={11} />
          </button>
        </Tooltip>
      </div>
      {log.slice(0, 20).map((entry, i) => {
        const isOpen  = expanded === i
        const score   = entry.depth_avg ?? entry.score ?? null
        const verdict = entry.verdict ?? null
        const issueScores = entry.issue_scores ?? []
        return (
          <div key={i} className="rounded-xl border border-gray-800 overflow-hidden">
            <button onClick={() => setExpanded(isOpen ? null : i)}
              className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-800/30 transition-colors text-left">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {entry.episode_num != null && (
                    <span className="text-xs px-1.5 py-0.5 rounded bg-gray-800 border border-gray-700 text-gray-500 font-mono flex-shrink-0">
                      Ep #{entry.episode_num}
                    </span>
                  )}
                  {verdict && <VerdictBadge verdict={verdict} />}
                  {(entry.issues_detected ?? []).slice(0, 2).map((id, j) => (
                    <span key={j} className="text-xs px-1.5 py-0.5 rounded-full bg-gray-800 border border-gray-700 text-gray-500">
                      {id.replace(/_/g, ' ')}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-gray-600 mt-0.5">{timeAgo(entry.recorded_at)}</p>
              </div>
              {score != null && (
                <Tooltip text={`Điểm chiều sâu xã hội học: ${Number(score).toFixed(1)}/10`}>
                  <span className={`text-sm font-bold flex-shrink-0 cursor-default ${score >= 7 ? 'text-emerald-400' : score >= 5 ? 'text-yellow-400' : 'text-red-400'}`}>
                    {Number(score).toFixed(1)}/10
                  </span>
                </Tooltip>
              )}
              {isOpen ? <ChevronDown size={13} className="text-gray-600 flex-shrink-0" /> : <ChevronRight size={13} className="text-gray-600 flex-shrink-0" />}
            </button>
            <AnimatePresence>
              {isOpen && (
                <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}
                  className="overflow-hidden border-t border-gray-800/60">
                  <div className="px-4 py-3 space-y-3">

                    {/* Reflection answers */}
                    {(entry.reflection_answers ?? []).length > 0 && (
                      <div className="space-y-3">
                        {entry.reflection_answers.map((ans, j) => (
                          <div key={j}>
                            <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide break-words">{REFLECTION_LABELS_HIST[j] ?? `Câu ${j+1}`}</p>
                            <p className="text-xs text-gray-400 leading-relaxed mt-0.5 break-words">{ans}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Issue scores */}
                    {issueScores.length > 0 && (
                      <div className="space-y-1.5">
                        {issueScores.map((iss, j) => {
                          const col = ISSUE_COLORS[j % ISSUE_COLORS.length]
                          return (
                            <div key={j} className="flex items-center gap-2">
                              <span className="text-xs text-gray-500 w-24 sm:w-32 truncate shrink-0">{iss.issue_id?.replace(/_/g, ' ')}</span>
                              <div className="flex-1 min-w-0"><IntensityBar value={iss.depth_score ?? 0} color={col.icon.replace('text-', 'bg-')} /></div>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {entry.audience_mirror && (
                      <p className="text-xs text-amber-300/70 bg-amber-500/5 border border-amber-500/15 rounded-lg px-3 py-2 leading-relaxed break-words">
                        {entry.audience_mirror}
                      </p>
                    )}
                    {entry.improvement && (
                      <p className="text-xs text-blue-300/70 bg-blue-500/5 border border-blue-500/15 rounded-lg px-3 py-2 leading-relaxed break-words">
                        💡 {entry.improvement}
                      </p>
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

// ── Right panel: Orchestrator Block Preview ───────────────────────────────────
function BlockPreview({ universeId }) {
  const [block,   setBlock]   = useState(null)
  const [loading, setLoading] = useState(false)
  const [copied,  setCopied]  = useState(false)

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const r = await sociologyApi.block(universeId)
      setBlock(r.data)
    } catch { setBlock(null) }
    finally { setLoading(false) }
  }, [universeId])

  useEffect(() => { load() }, [load])

  const copy = () => {
    if (!block?.block) return
    navigator.clipboard.writeText(block.block)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b border-gray-800/80 flex-shrink-0 flex items-center justify-between flex-wrap gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-gray-400 flex items-center gap-1.5">
            <Zap size={11} className="text-violet-400 shrink-0" /> <span className="truncate min-w-0">Orchestrator Block</span>
            <Tooltip text="Đây là đoạn text được inject vào prompt Orchestrator — AI dùng để đảm bảo kịch bản phản chiếu đúng vấn đề xã hội học đã cấu hình." position="bottom" maxWidth={260}>
              <Info size={11} className="text-gray-600 cursor-help" />
            </Tooltip>
          </div>
          <p className="text-xs text-gray-600 mt-0.5">Layer 2 prompt injection</p>
        </div>
        <div className="flex gap-1.5">
          <Tooltip text="Làm mới block từ server" position="left">
            <button onClick={load} disabled={loading} className="p-1.5 rounded-lg border border-gray-700 text-gray-500 hover:text-white hover:bg-gray-800 transition-all max-lg:min-w-[44px] max-lg:min-h-[44px] max-lg:flex max-lg:items-center max-lg:justify-center">
              <RefreshCw size={11} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
          <Tooltip text="Copy toàn bộ block để dùng thủ công" position="left">
            <button onClick={copy} disabled={!block?.block} className="p-1.5 rounded-lg border border-gray-700 text-gray-500 hover:text-white hover:bg-gray-800 transition-all disabled:opacity-30 max-lg:min-w-[44px] max-lg:min-h-[44px] max-lg:flex max-lg:items-center max-lg:justify-center">
              {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
            </button>
          </Tooltip>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {loading && <Skeleton rows={4} />}
        {!loading && !block && (
          <div className="text-center py-8 text-gray-600">
            <Zap size={28} className="mx-auto mb-2 opacity-20" />
            <p className="text-xs">Không tải được block</p>
          </div>
        )}
        {!loading && block && !block.has_content && (
          <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-3 text-xs text-yellow-300 flex items-start gap-2">
            <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Chưa có cấu hình</p>
              <p className="text-yellow-400/70 mt-0.5">Cấu hình vấn đề xã hội học rồi nhấn "AI Phân Tích" hoặc "Lưu cấu hình"</p>
            </div>
          </div>
        )}
        {!loading && block?.has_content && (
          <pre className="text-xs text-gray-400 leading-relaxed whitespace-pre-wrap break-words font-mono bg-gray-950/60 rounded-xl border border-gray-800 p-3 select-all">
            {block.block}
          </pre>
        )}
      </div>
    </div>
  )
}

// ── Main Page ──────────────────────────────────────────────────────────────────
const LEFT_TABS = [
  { key: 'config',   label: 'Cấu Hình',    icon: Scale,     tip: 'Chọn primary issue + bật/tắt từng vấn đề với intensity và universe mapping' },
  { key: 'catalog',  label: '7 Vấn Đề',   icon: BookOpen,  tip: '7 vấn đề xã hội học bất biến — sự thật cốt lõi, biểu hiện hiện đại, cách áp vào vũ trụ' },
  { key: 'evaluate', label: 'Đánh Giá',   icon: Eye,       tip: 'AI đánh giá chiều sâu xã hội học của 1 tập kịch bản theo 4 câu hỏi phản chiếu' },
  { key: 'history',  label: 'Lịch Sử',    icon: Clock,     tip: 'Lịch sử tất cả đánh giá — theo dõi xem AI đang cải thiện chiều sâu xã hội học không' },
]

export default function SociologyPage() {
  const { user }    = useAuth()
  const [universes, setUniverses] = useState([])
  const [universeId, setUniverseId] = useState('')
  const [data,      setData]      = useState(null)
  const [reference, setReference] = useState(null)
  const [loading,   setLoading]   = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [tab,       setTab]       = useState('config')
  const [blockKey,  setBlockKey]  = useState(0)  // force block reload

  // Load universes + reference on mount
  useEffect(() => {
    universeApi.listUniverses({ status: 'active' }).then(r => {
      const list = r.data?.universes ?? r.data ?? []
      setUniverses(list)
      if (list.length) setUniverseId(String(list[0].id))
    }).catch(() => {})
    sociologyApi.reference().then(r => setReference(r.data)).catch(() => {})
  }, [])

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const r = await sociologyApi.get(universeId)
      setData(r.data)
    } catch (e) {
      toast.error('Không tải được cấu hình')
    } finally { setLoading(false) }
  }, [universeId])

  useEffect(() => { load() }, [load])

  const handleAnalyze = async () => {
    if (!universeId) return
    setAnalyzing(true)
    try {
      await sociologyApi.analyze(universeId)
      // analyze() trả về shape khác get_config() (thiếu issues_catalog) — reload để đồng bộ đúng shape
      await load()
      setBlockKey(k => k + 1)
      toast.success('AI đã phân tích và map 7 vấn đề xã hội học vào vũ trụ này!')
    } catch { toast.error('Phân tích thất bại') }
    finally { setAnalyzing(false) }
  }

  const handleRefresh = () => {
    load()
    setBlockKey(k => k + 1)
  }

  const cfg = data?.config ?? {}
  const primaryLabel = cfg.primary_issue_label ?? (data?.issues_catalog?.[cfg.primary_issue]?.label ?? null)

  return (
    <div className="flex-1 flex flex-col lg:overflow-hidden">
      {/* ── Header ── */}
      <div className="sticky top-0 z-30 flex items-center justify-between px-4 py-2 sm:py-3 border-b border-gray-800/80 bg-gray-950/95 backdrop-blur-sm flex-shrink-0 flex-wrap gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center flex-shrink-0 shadow-lg shadow-amber-500/20">
            <Users size={15} className="sm:size-[17px] text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-white truncate">Xã Hội Học — Module 15</h1>
            <p className="text-[11px] sm:text-xs text-gray-500 truncate mobile-hide">7 vấn đề xã hội học bất biến · Biến nội dung thành tôn giáo số</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Universe selector */}
          {universes.length > 0 && (
            <Tooltip text="Chọn Universe để xem và cấu hình xã hội học" position="bottom" className="w-full sm:w-auto">
              <select className={`${SELECT} w-full sm:w-auto sm:min-w-[180px]`}
                value={universeId} onChange={e => setUniverseId(e.target.value)}>
                {universes.map(u => (
                  <option key={u.id} value={u.id}>{u.name ?? u.title ?? `Universe #${u.id}`}</option>
                ))}
              </select>
            </Tooltip>
          )}

          {/* Primary issue badge */}
          {primaryLabel && (
            <Tooltip text={`Vấn đề chủ đạo hiện tại của vũ trụ này`} position="bottom">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 cursor-default">
                <Star size={11} className="text-amber-400" />
                <span className="text-xs font-semibold text-amber-300">{primaryLabel}</span>
              </div>
            </Tooltip>
          )}

          {/* Refresh */}
          <Tooltip text="Làm mới dữ liệu từ server" position="bottom">
            <button onClick={handleRefresh} disabled={loading} className={BTN_GHOST}>
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>

          {/* AI Analyze */}
          {universeId && (
            <Tooltip text="AI đọc toàn bộ vũ trụ (mô tả, xã hội, nhân vật) → tự map 7 vấn đề xã hội học → gợi ý primary issue + intensity. Tự động lưu." position="bottom" maxWidth={280}>
              <button onClick={handleAnalyze} disabled={analyzing} className={`${BTN_PRIMARY} from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500`}>
                {analyzing ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                {analyzing ? 'AI đang phân tích…' : 'AI Phân Tích'}
              </button>
            </Tooltip>
          )}
        </div>
      </div>

      {/* ── No universe state ── */}
      {!universeId ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center text-gray-600">
            <Users size={48} className="mx-auto mb-3 opacity-20" />
            <p className="text-sm font-medium">Chưa có Universe nào</p>
            <p className="text-xs mt-1 opacity-70">Tạo Universe trước trong trang Universe</p>
          </div>
        </div>
      ) : (
        /* ── Body: left (tabs) + right (block preview) ── */
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          {/* LEFT */}
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Tab bar */}
            <div className="flex items-center gap-1 px-4 sm:px-6 pt-4 pb-0 flex-shrink-0 border-b border-gray-800/60 overflow-x-auto">
              {LEFT_TABS.map(({ key, label, icon: Icon, tip }) => (
                <Tooltip key={key} text={tip} position="bottom" maxWidth={280}>
                  <button onClick={() => setTab(key)}
                    className={`flex items-center gap-1.5 px-3 sm:px-4 py-2.5 text-xs font-medium border-b-2 transition-all shrink-0 whitespace-nowrap ${tab === key ? 'border-amber-400 text-amber-300' : 'border-transparent text-gray-500 hover:text-gray-300 hover:border-gray-700'}`}>
                    <Icon size={12} /> {label}
                  </button>
                </Tooltip>
              ))}
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5">
              {loading ? <Skeleton rows={4} /> : (
                <AnimatePresence mode="wait">
                  <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                    {tab === 'config'   && <ConfigTab   data={data} reference={reference} universeId={universeId} onRefresh={handleRefresh} />}
                    {tab === 'catalog'  && <CatalogTab  reference={reference} />}
                    {tab === 'evaluate' && <EvaluateTab universeId={universeId} onEvalComplete={handleRefresh} />}
                    {tab === 'history'  && <HistoryTab  universeId={universeId} />}
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
          </div>

          {/* RIGHT — Block Preview */}
          <div className="w-full lg:w-72 flex-shrink-0 border-t lg:border-t-0 lg:border-l border-gray-800/80 flex flex-col overflow-hidden lg:h-full">
            <BlockPreview key={`${universeId}-${blockKey}`} universeId={universeId} />
          </div>
        </div>
      )}
    </div>
  )
}



