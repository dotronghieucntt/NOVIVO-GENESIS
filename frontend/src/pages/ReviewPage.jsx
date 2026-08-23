/**
 * ReviewPage.jsx
 * Kiến trúc Review Tự Động — Module 40
 * Worker → Aggregator → Judge (3-Tier LLM pipeline)
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ShieldCheck, Play, RefreshCw, Loader2, ChevronDown, ChevronRight,
  AlertTriangle, FileText, Brain, Gavel, ThumbsUp, ThumbsDown,
  Activity, Sparkles,
} from 'lucide-react'
import { reviewApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { asArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { BTN_PRIMARY, BTN_GHOST } from '@/lib/uiTokens'

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── Helpers ──────────────────────────────────────────────────────────────────
const SEV_CFG = {
  critical: { label: 'CRITICAL', cls: 'text-red-400 border-red-500/30 bg-red-500/10' },
  warning:  { label: 'WARNING',  cls: 'text-yellow-400 border-yellow-500/30 bg-yellow-500/10' },
  info:     { label: 'INFO',     cls: 'text-blue-400 border-blue-500/30 bg-blue-500/10' },
  ok:       { label: 'OK',       cls: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' },
}

// overall_health is a string enum from the Judge LLM (healthy|warning|critical),
// NOT a numeric score — see review_judge_service.py's _JUDGE_SYSTEM schema.
const HEALTH_CFG = {
  healthy:  { label: 'Khoẻ mạnh', cls: 'text-emerald-400' },
  warning:  { label: 'Cảnh báo',  cls: 'text-yellow-400' },
  critical: { label: 'Nguy cấp',  cls: 'text-red-400' },
}

// Keys must match backend CycleStatus enum values (models/review.py): running, aggregating, judging, done, failed.
const CYCLE_STATUS = {
  running:     { label: 'Đang chạy', cls: 'text-blue-400 border-blue-500/30 bg-blue-500/10' },
  aggregating: { label: 'Tổng hợp',  cls: 'text-yellow-400 border-yellow-500/30 bg-yellow-500/10' },
  judging:     { label: 'Phán xét',  cls: 'text-violet-400 border-violet-500/30 bg-violet-500/10' },
  done:        { label: 'Hoàn tất',  cls: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' },
  failed:      { label: 'Lỗi',       cls: 'text-red-400 border-red-500/30 bg-red-500/10' },
}

function SeverityBadge({ sev }) {
  const c = SEV_CFG[sev] ?? SEV_CFG.info
  return <span className={`text-xs px-2 py-0.5 rounded-full border font-bold ${c.cls}`}>{c.label}</span>
}

function CycleStatusBadge({ status }) {
  const c = CYCLE_STATUS[status] ?? { label: status ?? '—', cls: 'text-gray-400 border-gray-500/30 bg-gray-500/10' }
  return <span className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${c.cls}`}>{c.label}</span>
}

function timeAgo(iso) {
  if (!iso) return '—'
  const secs = Math.floor((Date.now() - new Date(iso)) / 1000)
  if (secs < 60) return `${secs}s trước`
  if (secs < 3600) return `${Math.floor(secs / 60)}p trước`
  if (secs < 86400) return `${Math.floor(secs / 3600)}h trước`
  return `${Math.floor(secs / 86400)}d trước`
}

// ─── StatusCard ───────────────────────────────────────────────────────────────
function StatusCard({ status, onRun, running, isAdmin }) {
  const latest = status?.latest_cycle
  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900/60 p-5 space-y-2 sm:space-y-3 md:space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <ShieldCheck size={18} className="text-violet-400 shrink-0" />
          <h2 className="text-sm font-bold text-white truncate">Trạng Thái Hệ Thống Review</h2>
        </div>
        <Tooltip text={!isAdmin ? 'Chỉ Admin mới có quyền chạy review thủ công.' : 'Kích hoạt 1 chu trình review toàn bộ code, log và metrics (Worker → Aggregator → Judge)'} position="left" maxWidth={260}>
          <button onClick={onRun} disabled={running || !status?.enabled || !isAdmin} className={`${BTN_PRIMARY} shrink-0`}>
            {running ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
            {running ? 'Đang chạy...' : 'Chạy Review'}
          </button>
        </Tooltip>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
        <div className="rounded-xl border border-gray-800 bg-gray-950 p-3 text-center">
          <div className={`text-xl font-bold ${status?.enabled ? 'text-emerald-400' : 'text-red-400'}`}>
            {status?.enabled ? 'BẬT' : 'TẮT'}
          </div>
          <div className="text-xs text-gray-500 mt-0.5">Trạng thái</div>
        </div>
        <div className="rounded-xl border border-gray-800 bg-gray-950 p-3 text-center">
          <div className="text-xl font-bold text-violet-400">{status?.total_cycles ?? 0}</div>
          <div className="text-xs text-gray-500 mt-0.5">Tổng chu trình</div>
        </div>
        <div className="rounded-xl border border-gray-800 bg-gray-950 p-3 text-center">
          <div className="text-xl font-bold text-red-400">{latest?.critical_count ?? 0}</div>
          <div className="text-xs text-gray-500 mt-0.5">Critical mới nhất</div>
        </div>
        <div className="rounded-xl border border-gray-800 bg-gray-950 p-3 text-center">
          <div className="text-xl font-bold text-yellow-400">{latest?.warning_count ?? 0}</div>
          <div className="text-xs text-gray-500 mt-0.5">Warning mới nhất</div>
        </div>
      </div>

      {latest && (
        <div className="rounded-xl border border-gray-800 bg-gray-950/60 px-4 py-3 flex items-center gap-3 flex-wrap">
          <span className="text-xs text-gray-500">Chu trình gần nhất:</span>
          <span className="text-xs text-white font-medium">#{latest.cycle_number}</span>
          <CycleStatusBadge status={latest.status} />
          <span className="text-xs text-gray-600">{timeAgo(latest.completed_at ?? latest.started_at)}</span>
          {latest.telegram_sent && (
            <span className="text-xs text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 rounded-full px-2 py-0.5">
              Đã gửi Telegram
            </span>
          )}
        </div>
      )}

      <div className="flex gap-4 text-xs text-gray-600 flex-wrap">
        <span>Worker: <span className="text-gray-400 break-words">{status?.worker_model ?? '—'}</span></span>
        <span>Judge: <span className="text-gray-400 break-words">{status?.judge_model ?? '—'}</span></span>
        <span>Tự động mỗi: <span className="text-gray-400">{status?.cycle_hours ?? '—'}h</span></span>
        <span>
          Telegram:{' '}
          <span className={status?.telegram_configured ? 'text-emerald-400' : 'text-red-400'}>
            {status?.telegram_configured ? 'Đã cấu hình' : 'Chưa cấu hình'}
          </span>
        </span>
      </div>
    </div>
  )
}

// ─── CycleRow ─────────────────────────────────────────────────────────────────
function CycleRow({ cycle, selected, onSelect }) {
  const isSelected = cycle.id === selected?.id
  return (
    <button
      onClick={() => onSelect(isSelected ? null : cycle)}
      className={`w-full text-left rounded-xl border px-4 py-3 transition-all ${isSelected ? 'border-violet-500/50 bg-violet-500/10' : 'border-gray-800 bg-gray-900/40 hover:border-gray-700'}`}
    >
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-bold text-gray-400">#{cycle.cycle_number}</span>
        <CycleStatusBadge status={cycle.status} />
        <div className="flex items-center flex-wrap gap-y-1 gap-2 sm:gap-3 md:gap-4 ml-auto">
          {cycle.critical_count > 0 && (
            <span className="text-xs text-red-400 flex items-center gap-1">
              <AlertTriangle size={10} />{cycle.critical_count}
            </span>
          )}
          {cycle.warning_count > 0 && (
            <span className="text-xs text-yellow-400 flex items-center gap-1">
              <AlertTriangle size={10} />{cycle.warning_count}
            </span>
          )}
          <span className="text-xs text-gray-600">{cycle.files_scanned ?? 0} files</span>
          <span className="text-xs text-gray-600">{timeAgo(cycle.completed_at ?? cycle.started_at)}</span>
          {isSelected
            ? <ChevronDown size={12} className="text-gray-500" />
            : <ChevronRight size={12} className="text-gray-500" />
          }
        </div>
      </div>
      {cycle.status === 'failed' && cycle.error_msg && (
        <div className="text-xs text-red-400/70 mt-1.5 break-words">{cycle.error_msg}</div>
      )}
    </button>
  )
}

// ─── CycleDetail ─────────────────────────────────────────────────────────────
function CycleDetail({ cycle, isAdmin, onLearn }) {
  const [tab, setTab] = useState('verdict')
  const [findings, setFindings] = useState(null)
  const [summary, setSummary] = useState(null)
  const [verdict, setVerdict] = useState(null)
  const [loading, setLoading] = useState(false)
  const [sevFilter, setSevFilter] = useState('')
  const [learnLoading, setLearnLoading] = useState(false)

  const load = useCallback(async (t) => {
    if (!cycle) return
    setLoading(true)
    try {
      if (t === 'findings') {
        const d = await reviewApi.findings(cycle.id)
        setFindings(Array.isArray(d) ? d : d.data ?? [])
      } else if (t === 'summary') {
        if (!cycle.has_summary) return
        const d = await reviewApi.summary(cycle.id)
        setSummary(d.data ?? d)
      } else if (t === 'verdict') {
        if (!cycle.has_verdict) return
        const d = await reviewApi.verdict(cycle.id)
        setVerdict(d.data ?? d)
      }
    } catch {
      // 404 = data not yet available
    } finally {
      setLoading(false)
    }
  }, [cycle])

  useEffect(() => { load(tab) }, [tab, load])

  async function handleLearn(proposalId, outcome) {
    setLearnLoading(true)
    try {
      await reviewApi.learn(proposalId, { outcome })
      toast.success(outcome === 'approved_fixed' ? 'Đã ghi nhận: đã sửa!' : 'Đã ghi nhận: false positive')
      onLearn?.()
    } catch { toast.error('Lỗi ghi nhận') }
    finally { setLearnLoading(false) }
  }

  const tabs = [
    { id: 'verdict',  label: 'Kết Luận', icon: Gavel },
    { id: 'summary',  label: 'Tổng Hợp', icon: Brain },
    { id: 'findings', label: 'Chi Tiết', icon: FileText },
  ]

  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900/60 mt-2 overflow-hidden">
      {/* Tab bar */}
      <div className="flex overflow-x-auto border-b border-gray-800 px-4 pt-3 gap-1">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-3 py-2.5 rounded-t-lg text-xs font-medium transition-all shrink-0 ${tab === id ? 'text-violet-300 border-b-2 border-violet-500 bg-violet-500/10' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <Icon size={12} /> {label}
          </button>
        ))}
        {loading && <Loader2 size={12} className="text-gray-600 animate-spin self-center ml-auto shrink-0" />}
      </div>

      <div className="p-4">
        <AnimatePresence mode="wait">

          {/* ── VERDICT ── */}
          {tab === 'verdict' && (
            <motion.div key="verdict" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-2 sm:space-y-3 md:space-y-4">
              {!verdict && !loading && (
                <div className="text-xs text-gray-600 py-6 text-center">
                  {cycle.status !== 'done' ? 'Chu trình chưa hoàn tất — Judge chưa chạy xong.' : 'Không có verdict.'}
                </div>
              )}
              {verdict && (
                <>
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className={`text-xl sm:text-2xl font-black ${(HEALTH_CFG[verdict.overall_health] ?? HEALTH_CFG.warning).cls}`}>
                      {HEALTH_CFG[verdict.overall_health]?.label ?? verdict.overall_health ?? '—'}
                    </div>
                    <div className="text-xs text-gray-500">Sức khoẻ hệ thống</div>
                    <div className="ml-auto flex gap-2 sm:gap-3 md:gap-4 text-xs">
                      <span className="text-red-400">{verdict.critical_count ?? 0} critical</span>
                      <span className="text-yellow-400">{verdict.warning_count ?? 0} warning</span>
                      <span className="text-blue-400">{verdict.info_count ?? 0} info</span>
                    </div>
                  </div>

                  {verdict.executive_summary && (
                    <div className="rounded-xl border border-gray-800 bg-gray-950 p-3 sm:p-4 md:p-5 text-sm text-gray-300 whitespace-pre-wrap break-words leading-relaxed">
                      {verdict.executive_summary}
                    </div>
                  )}

                  {['critical', 'warning', 'info'].map(sev => {
                    const items = verdict[sev]
                    if (!items?.length) return null
                    return (
                      <div key={sev}>
                        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-2">
                          <SeverityBadge sev={sev} />
                          <span className="text-xs text-gray-600">{items.length} vấn đề</span>
                        </div>
                        <div className="space-y-2 sm:space-y-3 md:space-y-4">
                          {items.map((item, i) => (
                            <div key={i} className="rounded-lg border border-gray-800 bg-gray-950/60 px-3 py-2">
                              <div className="text-xs text-white font-medium break-words">{item.title ?? item.issue ?? String(item)}</div>
                              {item.description && <div className="text-xs text-gray-500 mt-0.5 break-words">{item.description}</div>}
                              {item.effort && <div className="text-xs text-violet-400 mt-0.5 break-words">Effort: {item.effort}</div>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  })}

                  {asArray(verdict.proposals).length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-2">
                        <Sparkles size={12} className="text-violet-400" />
                        <span className="text-xs font-bold text-white">Đề xuất hành động</span>
                        <span className="text-xs text-gray-600">{verdict.proposals.length} đề xuất</span>
                      </div>
                      <div className="space-y-2 sm:space-y-3 md:space-y-4">
                        {verdict.proposals.map(p => (
                          <div key={p.id} className="rounded-xl border border-gray-800 bg-gray-950/60 px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
                            <div className="flex-1 min-w-0 w-full">
                              <div className="text-xs text-white font-medium truncate">{p.title}</div>
                              <div className="text-xs text-gray-500 mt-0.5">{p.priority} · {p.status}</div>
                            </div>
                            {isAdmin && p.status === 'pending' && (
                              <div className="flex gap-1 shrink-0">
                                <Tooltip text="Vấn đề thực — đã hoặc sẽ sửa. Hệ thống học để phát hiện lần sau." position="left" maxWidth={220}>
                                  <button
                                    onClick={() => handleLearn(p.id, 'approved_fixed')}
                                    disabled={learnLoading}
                                    className="flex items-center gap-1 px-2.5 py-2.5 rounded-lg text-xs bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 disabled:opacity-40"
                                  >
                                    <ThumbsUp size={10} /> Đã sửa
                                  </button>
                                </Tooltip>
                                <Tooltip text="False positive — không cần làm. Hệ thống học để tránh báo lần sau." position="left" maxWidth={220}>
                                  <button
                                    onClick={() => handleLearn(p.id, 'rejected')}
                                    disabled={learnLoading}
                                    className="flex items-center gap-1 px-2.5 py-2.5 rounded-lg text-xs bg-red-600/20 hover:bg-red-600/40 text-red-300 disabled:opacity-40"
                                  >
                                    <ThumbsDown size={10} /> Bỏ qua
                                  </button>
                                </Tooltip>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </motion.div>
          )}

          {/* ── SUMMARY ── */}
          {tab === 'summary' && (
            <motion.div key="summary" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-2 sm:space-y-3 md:space-y-4">
              {!summary && !loading && (
                <div className="text-xs text-gray-600 py-6 text-center">
                  {cycle.status === 'running' ? 'Đang quét — chưa có tổng hợp.' : 'Không có tổng hợp.'}
                </div>
              )}
              {summary && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                    <div className="rounded-xl border border-gray-800 bg-gray-950 p-3 text-center">
                      <div className="text-xl sm:text-2xl font-bold text-violet-400">{summary.total_findings ?? 0}</div>
                      <div className="text-xs text-gray-600">Tổng findings</div>
                    </div>
                    <div className="rounded-xl border border-gray-800 bg-gray-950 p-3 text-center">
                      <div className="text-xl sm:text-2xl font-bold text-amber-400">{summary.unique_issues ?? 0}</div>
                      <div className="text-xs text-gray-600">Vấn đề duy nhất</div>
                    </div>
                  </div>
                  {asArray(summary.top_patterns).length > 0 && (
                    <div>
                      <div className="text-xs font-bold text-white mb-2">Patterns Nổi Bật</div>
                      <div className="space-y-2 sm:space-y-3 md:space-y-4">
                        {asArray(summary.top_patterns).map((p, i) => (
                          <div key={i} className="rounded-lg border border-gray-800 bg-gray-950/60 px-3 py-2">
                            <div className="text-xs text-white break-words">
                              {typeof p === 'string' ? p : p.pattern ?? p.title ?? p.description ?? '—'}
                            </div>
                            {p.count && <div className="text-xs text-gray-600 mt-0.5">Xuất hiện {p.count} lần</div>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </motion.div>
          )}

          {/* ── FINDINGS ── */}
          {tab === 'findings' && (
            <motion.div key="findings" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
              <div className="flex gap-1 flex-wrap items-center">
                {['', 'critical', 'warning', 'info', 'ok'].map(s => (
                  <Tooltip key={s} text={s ? `Lọc: ${s}` : 'Tất cả mức độ'} position="bottom">
                    <button
                      onClick={() => setSevFilter(s)}
                      className={`text-xs px-2.5 py-1.5 rounded-full border transition-all ${sevFilter === s ? 'border-violet-500/50 text-violet-300 bg-violet-500/10' : 'border-gray-700 text-gray-500 hover:text-gray-300'}`}
                    >
                      {s || 'Tất cả'}
                    </button>
                  </Tooltip>
                ))}
                <span className="text-xs text-gray-600 ml-auto mt-1 sm:mt-0">
                  {findings
                    ? (sevFilter ? findings.filter(f => f.severity === sevFilter).length : findings.length)
                    : 0} kết quả
                </span>
              </div>

              {!findings && !loading && (
                <div className="text-xs text-gray-600 py-6 text-center">Không có findings.</div>
              )}

              {findings && (
                <div className="space-y-2 sm:space-y-3 md:space-y-4 max-h-[420px] overflow-y-auto pr-1">
                  {findings
                    .filter(f => !sevFilter || f.severity === sevFilter)
                    .map(f => (
                      <div key={f.id} className="rounded-xl border border-gray-800 bg-gray-950/60 px-4 py-3 space-y-1.5">
                        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
                          <SeverityBadge sev={f.severity} />
                          <span className="text-xs text-gray-500 font-mono truncate w-full sm:max-w-[200px]">{f.source_path}</span>
                          <span className="text-xs text-gray-700 ml-auto">{f.item_type}</span>
                        </div>
                        {f.summary_text && <div className="text-xs text-gray-300 break-words">{f.summary_text}</div>}
                        {asArray(f.findings).length > 0 && (
                          <div className="space-y-1 mt-1">
                            {f.findings.map((fi, i) => (
                              <div key={i} className="text-xs text-gray-500 pl-2 border-l border-gray-800 break-words">
                                {typeof fi === 'string' ? fi : fi.issue ?? fi.description ?? fi.text ?? '—'}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </motion.div>
          )}

        </AnimatePresence>
      </div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ReviewPage() {
  const { user } = useAuth()
  const isAdmin = ['admin', 'superadmin', 'manager'].includes(user?.role)

  const [status, setStatus]               = useState(null)
  const [cycles, setCycles]               = useState([])
  const [selectedCycle, setSelectedCycle] = useState(null)
  const [loading, setLoading]             = useState(false)
  const [running, setRunning]             = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [s, c] = await Promise.all([reviewApi.status(), reviewApi.cycles()])
      setStatus(s.data ?? s)
      const list = Array.isArray(c) ? c : c.data ?? []
      setCycles(list)
      if (list.length && !selectedCycle) setSelectedCycle(list[0])
    } catch {
      toast.error('Không tải được dữ liệu review')
    } finally {
      setLoading(false)
    }
  }, [selectedCycle])

  useEffect(() => { load() }, [])

  async function handleRun() {
    setRunning(true)
    try {
      const res = await reviewApi.run()
      if (res?.data?.status === 'skipped') {
        toast.error(res?.data?.reason === 'Review disabled' ? 'Hệ thống review đang tắt.' : 'Chu trình đã bị bỏ qua.')
      } else {
        toast.success('Đã kích hoạt chu trình review! Worker đang chạy...')
      }
      setTimeout(load, 3000)
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Không thể chạy review')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto px-4 sm:px-6 py-6 space-y-3 sm:space-y-4 md:space-y-5 lg:space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-violet-500/20 flex items-center justify-center shrink-0">
            <ShieldCheck size={18} className="text-violet-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-white truncate">Review Tự Động</h1>
            <p className="text-xs text-gray-600 truncate">Kiến trúc 3 tầng: Worker → Aggregator → Judge LLM</p>
          </div>
        </div>
        <Tooltip text="Làm mới dữ liệu" position="bottom">
          <button onClick={load} disabled={loading} className={`${BTN_GHOST} shrink-0`}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
      </div>

      {/* Status Card */}
      {status
        ? <StatusCard status={status} onRun={handleRun} running={running} isAdmin={isAdmin} />
        : loading
          ? (
            <div className="rounded-2xl border border-gray-800 bg-gray-900/40 h-40 flex items-center justify-center">
              <Loader2 size={18} className="text-gray-700 animate-spin" />
            </div>
          )
          : (
            <div className="text-xs text-gray-600 text-center py-10 rounded-2xl border border-gray-800 border-dashed">
              Không tải được trạng thái hệ thống.
            </div>
          )
      }

      {/* Cycle history */}
      <div>
        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-3">
          <Activity size={14} className="text-gray-500" />
          <h2 className="text-sm font-bold text-white">Lịch Sử Chu Trình</h2>
          <span className="text-xs text-gray-600 bg-gray-800 rounded-full px-2 py-0.5">{cycles.length}</span>
        </div>

        {cycles.length === 0 && !loading && (
          <div className="text-xs text-gray-600 text-center py-10 rounded-2xl border border-gray-800 border-dashed">
            Chưa có chu trình nào. Nhấn "Chạy Review" để bắt đầu.
          </div>
        )}

        <div className="space-y-1.5">
          {cycles.map(c => (
            <div key={c.id}>
              <CycleRow cycle={c} selected={selectedCycle} onSelect={setSelectedCycle} />
              <AnimatePresence>
                {selectedCycle?.id === c.id && (
                  <motion.div
                    key={`detail-${c.id}`}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <CycleDetail cycle={c} isAdmin={isAdmin} onLearn={load} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}



