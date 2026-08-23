/**
 * ProductionPage — Nhà Máy Lắp Ráp (Tầng 3)
 *
 * Kiến trúc kiểm soát đầu ra 5 lớp:
 *  Layer 1 — Máy tự kiểm QC checklist kỹ thuật (tự động, block nếu critical fail)
 *  Layer 2 — Dashboard so sánh với tập mẫu (best performer)
 *  Layer 3 — Phân quyền cứng (staff không thể phá cấu trúc)
 *  Layer 4 — Ghi nhận ai duyệt + kết quả QC
 *  Layer 5 — Báo cáo tự động: ai làm tốt, ai có pattern lỗi
 */

import { useEffect, useState, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Clapperboard, Play, CheckCircle, RefreshCw, AlertCircle, Send,
  Shield, BarChart2, Users, XCircle, AlertTriangle, ChevronDown,
  ChevronRight, GitCompare, ClipboardCheck, Loader2, Info,
  Eye, Download, Layers, Film, Mic, Image, ChevronUp,
  TrendingUp, TrendingDown, CheckCircle2, Zap, Clock, Activity,
  LayoutGrid, Monitor, FileText, Plus, BarChart, Inbox, Award,
} from 'lucide-react'
import api, { orchestratorApi, productionApi, analyticsApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { asArray, asString, unwrapList } from '@/lib/normalize'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, SELECT, BTN_PRIMARY, BTN_GHOST, ICON_BTN, CARD } from '@/lib/uiTokens'

// ─── Episode status metadata ──────────────────────────────────────────────────
const STATUS_META = {
  queued:     { label: 'Chờ xử lý',   color: 'text-gray-400   bg-gray-500/10   border-gray-500/20',   dot: 'bg-gray-400'   },
  generating: { label: 'Đang tạo AI', color: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20', dot: 'bg-yellow-400' },
  scripted:   { label: 'Có kịch bản', color: 'text-blue-400   bg-blue-500/10   border-blue-500/20',   dot: 'bg-blue-400'   },
  assembling: { label: 'Đang dựng',   color: 'text-orange-400 bg-orange-500/10 border-orange-500/20', dot: 'bg-orange-400' },
  rough_cut:  { label: 'Chờ duyệt',   color: 'text-purple-400 bg-purple-500/10 border-purple-500/20', dot: 'bg-purple-400' },
  approved:   { label: 'Đã duyệt',    color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20', dot: 'bg-emerald-400' },
  published:  { label: 'Đã đăng',     color: 'text-green-400  bg-green-500/10  border-green-500/20',  dot: 'bg-green-400'  },
}

const PIPELINE_STEPS = [
  { key: 'queued',     label: 'Chờ xử lý',  icon: Inbox },
  { key: 'scripted',   label: 'Kịch bản',   icon: FileText },
  { key: 'assembling', label: 'Đang dựng',  icon: Layers },
  { key: 'rough_cut',  label: 'Kiểm duyệt', icon: Eye },
  { key: 'approved',   label: 'Đã duyệt',   icon: CheckCircle2 },
  { key: 'published',  label: 'Đã đăng',    icon: Zap },
]
const STEP_ORDER = ['queued','generating','scripted','assembling','rough_cut','approved','published']

const ASSET_ICONS = { image: Image, audio: Mic, video: Film, rough_cut: Film }

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className='fixed inset-0 z-[9999] flex items-center justify-center p-4'
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className='bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[85vh] overflow-y-auto shadow-2xl' onClick={e => e.stopPropagation()}>
        <div className='flex flex-col items-center gap-3 mb-2 sm:mb-3 md:mb-4'>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className='text-sm font-semibold text-white text-center'>{title}</h3>
          <p className='text-xs text-gray-500 text-center leading-relaxed break-words'>{message}</p>
        </div>
        <div className='flex gap-2 sm:gap-3 md:gap-4'>
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── KPI Stats Bar ────────────────────────────────────────────────────────────
function KpiBar({ episodes }) {
  const counts = episodes.reduce((acc, ep) => {
    acc[ep.status] = (acc[ep.status] || 0) + 1
    return acc
  }, {})
  const items = [
    { key: 'rough_cut',  label: 'Chờ duyệt',  color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/20' },
    { key: 'assembling', label: 'Đang dựng',   color: 'text-orange-400', bg: 'bg-orange-500/10 border-orange-500/20' },
    { key: 'scripted',   label: 'Có kịch bản', color: 'text-blue-400',   bg: 'bg-blue-500/10 border-blue-500/20'    },
    { key: 'approved',   label: 'Đã duyệt',    color: 'text-emerald-400',bg: 'bg-emerald-500/10 border-emerald-500/20' },
    { key: 'published',  label: 'Đã đăng',     color: 'text-green-400',  bg: 'bg-green-500/10 border-green-500/20'  },
  ]
  return (
    <div className='flex gap-2 sm:gap-3 md:gap-4 flex-wrap px-4 sm:px-6 pt-3 pb-0'>
      {items.map(({ key, label, color, bg }) => (
        <Tooltip key={key} text={`${counts[key] ?? 0} tập đang ở trạng thái "${label}"`} position='bottom' maxWidth={200}>
          <div className={`flex items-center gap-2 sm:gap-3 md:gap-4 rounded-xl border px-3 py-1.5 cursor-default ${bg}`}>
            <span className={`text-lg font-black ${color}`}>{counts[key] ?? 0}</span>
            <span className='text-[10px] text-gray-500'>{label}</span>
          </div>
        </Tooltip>
      ))}
    </div>
  )
}

// ─── Pipeline Progress Stepper ────────────────────────────────────────────────
function PipelineStepper({ status }) {
  const currentIdx = STEP_ORDER.indexOf(status)
  const steps = PIPELINE_STEPS
  return (
    <div className='flex items-center gap-0 w-full'>
      {steps.map((step, i) => {
        const stepIdx = STEP_ORDER.indexOf(step.key)
        const done    = stepIdx < currentIdx
        const active  = stepIdx === currentIdx
        return (
          <div key={step.key} className='flex items-center flex-1 min-w-0'>
            <Tooltip text={step.label} position='top' maxWidth={120}>
              <div className='flex flex-col items-center gap-0.5 cursor-default shrink-0'>
                <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] transition-all
                  ${done   ? 'bg-emerald-500 text-white'
                  : active ? 'bg-violet-500 text-white ring-2 ring-violet-500/30'
                           : 'bg-gray-800 text-gray-600'}`}>
                  {done ? <CheckCircle size={10} /> : <step.icon size={9} />}
                </div>
              </div>
            </Tooltip>
            {i < steps.length - 1 && (
              <div className={`flex-1 h-px mx-0.5 transition-all ${done ? 'bg-emerald-500/60' : 'bg-gray-800'}`} />
            )}
          </div>
        )
      })}
    </div>
  )
}

// ─── QC Panel ─────────────────────────────────────────────────────────────────
function QCPanel({ episodeId, onQCResult }) {
  const [result, setResult]   = useState(null)
  const [loading, setLoading] = useState(false)

  const run = useCallback(async () => {
    setLoading(true)
    try {
      const r = await productionApi.runQC(episodeId)
      const d = r.data ?? r
      setResult(d)
      onQCResult?.(d)
    } catch { toast.error('Không thể chạy QC') } finally { setLoading(false) }
  }, [episodeId, onQCResult])

  useEffect(() => { run() }, [run])

  if (loading) return (
    <div className='text-xs text-gray-500 animate-pulse flex items-center gap-1.5 py-2'>
      <RefreshCw size={11} className='animate-spin' /> Đang chạy QC checklist tự động…
    </div>
  )
  if (!result) return null

  const criticalFailed = asArray(result.checks).filter(c => c.severity === 'critical' && !c.passed)
  const warnings       = asArray(result.checks).filter(c => c.severity === 'warning'  && !c.passed)

  return (
    <div className={`rounded-xl border p-3 text-xs ${result.passed ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-red-500/5 border-red-500/20'}`}>
      <div className='flex items-center justify-between mb-2'>
        <span className={`font-bold flex items-center gap-1.5 ${result.passed ? 'text-emerald-400' : 'text-red-400'}`}>
          {result.passed
            ? <><CheckCircle size={12} /> QC PASS{warnings.length > 0 ? ` — ${warnings.length} cảnh báo` : ' — Hoàn hảo'}</>
            : <><XCircle size={12} /> QC FAIL — {criticalFailed.length} điểm critical chưa đạt</>
          }
        </span>
        <Tooltip text='Chạy lại QC checklist để cập nhật kết quả. Nên chạy sau khi sửa lỗi.' position='left' maxWidth={240}>
          <button onClick={run} className={`${ICON_BTN} min-w-[40px] min-h-[40px] flex items-center justify-center`}><RefreshCw size={10} /></button>
        </Tooltip>
      </div>
      <div className='space-y-1 max-h-44 overflow-y-auto pr-1'>
        {(result.checks ?? []).map(c => (
          <Tooltip key={c.id} text={c.description || `Tiêu chí: ${c.name} (${c.severity})`} position='right' maxWidth={280}>
            <div className={`flex items-start gap-1.5 w-full ${!c.passed && c.severity === 'critical' ? 'text-red-300' : !c.passed ? 'text-yellow-300' : 'text-gray-500'}`}>
              {c.passed
                ? <CheckCircle size={10} className='text-emerald-400 flex-shrink-0 mt-0.5' />
                : c.severity === 'critical'
                  ? <XCircle size={10} className='text-red-400 flex-shrink-0 mt-0.5' />
                  : <AlertTriangle size={10} className='text-yellow-400 flex-shrink-0 mt-0.5' />
              }
              <span className='leading-snug'>{c.message}</span>
            </div>
          </Tooltip>
        ))}
      </div>
      {!result.passed && (
        <p className='mt-2 text-red-400 font-semibold text-[11px] flex items-center gap-1'>
          <Shield size={10} /> Tập bị CHẶN — sửa các điểm critical trước khi Xuất xưởng
        </p>
      )}
    </div>
  )
}

// ─── Compare Panel ────────────────────────────────────────────────────────────
function ComparePanel({ episodeId }) {
  const [data, setData]       = useState(null)
  const [loading, setLoading] = useState(false)
  const [open, setOpen]       = useState(false)

  const load = async () => {
    if (data) { setOpen(p => !p); return }
    setLoading(true)
    try {
      const r = await productionApi.compareEpisode(episodeId)
      setData(r.data ?? r)
      setOpen(true)
    } catch { toast.error('Không thể tải dữ liệu so sánh') } finally { setLoading(false) }
  }

  return (
    <div>
      <Tooltip text='So sánh tập này với tập mẫu (best performer) để phát hiện sai biệt về nhịp, cảnh, cliffhanger, thời lượng.' position='top' maxWidth={300} className="w-full">
        <button onClick={load} className={`${BTN_GHOST} text-xs py-1.5 w-full justify-between`}>
          <span className='flex items-center gap-1.5'>
            <GitCompare size={11} /> So sánh với tập mẫu best performer
          </span>
          {loading ? <Loader2 size={10} className='animate-spin' /> : open ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
        </button>
      </Tooltip>
      <AnimatePresence>
        {open && data && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className='overflow-hidden'>
            <div className='pt-3 space-y-3 text-xs'>
              {!data.reference ? (
                <p className='text-gray-500 italic text-center py-2 break-words'>{data.note || 'Chưa có tập mẫu — cần ít nhất 1 tập đã đăng với view data.'}</p>
              ) : (
                <>
                  <p className='text-gray-600 italic break-words'>{data.note}</p>
                  <div className='grid grid-cols-1 sm:grid-cols-2 gap-1.5'>
                    {[
                      { label: 'Số cảnh',        c: data.current?.scene_count,             r: data.reference?.scene_count },
                      { label: 'Thời lượng',      c: `${data.current?.total_duration_s ?? 0}s`, r: `${data.reference?.total_duration_s ?? 0}s` },
                      { label: 'Still dài nhất',  c: `${data.current?.max_still_ms ?? 0}ms`,   r: `${data.reference?.max_still_ms ?? 0}ms`   },
                      { label: 'Views tham khảo', c: '—', r: data.reference?.views ? `${(data.reference.views / 1e6).toFixed(1)}M` : '—' },
                    ].map(row => (
                      <Tooltip key={row.label} text={`${row.label}: Tập này = ${row.c} | Mẫu = ${row.r}`} position='top' maxWidth={200} className="w-full h-full">
                        <div className='bg-gray-800/60 rounded-lg p-2 w-full'>
                          <p className='text-[10px] text-gray-500 mb-0.5'>{row.label}</p>
                          <div className='flex gap-1.5 items-center flex-wrap'>
                            <span className='text-violet-300 font-bold'>{row.c}</span>
                            <span className='text-gray-600 text-[9px]'>vs</span>
                            <span className='text-emerald-400'>{row.r}</span>
                          </div>
                        </div>
                      </Tooltip>
                    ))}
                  </div>
                  {asArray(data.diff).length > 0 ? (
                    <div className='space-y-1.5 rounded-xl bg-gray-800/40 p-2'>
                      <p className='text-[10px] font-bold text-gray-500 uppercase tracking-wider'>Điểm khác biệt cần kiểm tra:</p>
                      {asArray(data.diff).map((d, i) => (
                        <Tooltip key={i} text={`${d.field}: tập này ${d.current} | mẫu ${d.reference}`} position='right' maxWidth={260}>
                          <div className={`flex items-start gap-1.5 cursor-default ${d.flag === 'critical' ? 'text-red-400' : d.flag === 'warning' ? 'text-yellow-400' : 'text-gray-500'}`}>
                            <AlertTriangle size={10} className='flex-shrink-0 mt-0.5' />
                            <span className='break-words min-w-0'>{d.message}</span>
                          </div>
                        </Tooltip>
                      ))}
                    </div>
                  ) : (
                    <p className='text-emerald-400 text-[11px] flex items-center gap-1'>
                      <CheckCircle size={10} /> Không phát hiện điểm khác biệt đáng kể với tập mẫu
                    </p>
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

// ─── Assets Panel ─────────────────────────────────────────────────────────────
function AssetsPanel({ episodeId }) {
  const [assets, setAssets]   = useState(null)
  const [loading, setLoading] = useState(false)
  const [open, setOpen]       = useState(false)

  const load = async () => {
    if (assets) { setOpen(p => !p); return }
    setLoading(true)
    try {
      const r = await productionApi.listAssets(episodeId)
      setAssets(Array.isArray(r.data) ? r.data : r.data?.items ?? [])
      setOpen(true)
    } catch { toast.error('Không thể tải assets') } finally { setLoading(false) }
  }

  return (
    <div>
      <Tooltip text='Xem toàn bộ assets từng cảnh: hình ảnh, audio, video segment đã dựng. Mỗi cảnh có trạng thái riêng.' position='top' maxWidth={300} className="w-full">
        <button onClick={load} className={`${BTN_GHOST} text-xs py-1.5 w-full justify-between`}>
          <span className='flex items-center gap-1.5'>
            <Layers size={11} /> Assets từng cảnh {assets ? `(${assets.length})` : ''}
          </span>
          {loading ? <Loader2 size={10} className='animate-spin' /> : open ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
        </button>
      </Tooltip>
      <AnimatePresence>
        {open && assets && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className='overflow-hidden'>
            <div className='pt-2 max-h-48 overflow-y-auto pr-1 space-y-1'>
              {assets.length === 0 ? (
                <p className='text-xs text-gray-600 text-center py-3'>Chưa có asset — chạy pipeline trước.</p>
              ) : assets.map((a, idx) => {
                const Icon = ASSET_ICONS[a.asset_type] ?? Layers
                const statusColor = a.status === 'ready' ? 'text-emerald-400' : a.status === 'failed' ? 'text-red-400' : 'text-yellow-400'
                return (
                  <Tooltip key={a.id ?? idx} text={a.file_path ? `File: ${a.file_path}` : 'Chưa có file'} position='right' maxWidth={320}>
                    <div className='flex items-center gap-2 sm:gap-3 md:gap-4 text-xs bg-gray-800/40 rounded-lg px-2 py-1.5 w-full'>
                      <Icon size={11} className='text-gray-500 shrink-0' />
                      <span className='text-gray-400 font-mono text-[10px] shrink-0'>
                        {a.asset_type}{a.scene_index != null ? ` #${a.scene_index}` : ''}
                      </span>
                      {a.duration_ms != null && (
                        <span className='text-gray-600 text-[10px]'>{a.duration_ms}ms</span>
                      )}
                      <span className={`ml-auto font-semibold text-[10px] ${statusColor}`}>{a.status}</span>
                      {a.error_msg && (
                        <Tooltip text={a.error_msg} position='left' maxWidth={260}>
                          <AlertCircle size={10} className='text-red-400 shrink-0' />
                        </Tooltip>
                      )}
                    </div>
                  </Tooltip>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Job Log Viewer ───────────────────────────────────────────────────────────
function JobLogViewer({ jobs }) {
  const [open, setOpen]       = useState(false)
  const [selectedJob, setJob] = useState(null)

  if (!jobs?.length) return null

  return (
    <div>
      <Tooltip text='Xem log chi tiết của từng job pipeline — giúp debug khi có lỗi.' position='top' maxWidth={280}>
        <button onClick={() => { setOpen(p => !p); if (!selectedJob) setJob(jobs[0]) }}
          className={`${BTN_GHOST} text-xs py-1.5 w-full justify-between`}>
          <span className='flex items-center gap-1.5'>
            <FileText size={11} /> Nhật ký jobs ({jobs.length})
          </span>
          {open ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
        </button>
      </Tooltip>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className='overflow-hidden'>
            <div className='pt-2 space-y-2 sm:space-y-3 md:space-y-4'>
              <div className='flex gap-1 flex-wrap'>
                {jobs.slice(0, 5).map(j => (
                  <Tooltip key={j.id} text={`Job #${j.id} — ${j.job_type} — ${j.status}`} position='top' maxWidth={200}>
                    <button onClick={() => setJob(j)}
                      className={`text-[10px] px-2 py-1 min-h-[40px] inline-flex items-center rounded-lg border transition-all ${selectedJob?.id === j.id ? 'border-violet-500/50 text-violet-300 bg-violet-500/10' : 'border-gray-700 text-gray-500 hover:text-gray-300'}`}>
                      #{j.id} {j.job_type}
                    </button>
                  </Tooltip>
                ))}
              </div>
              {selectedJob && (
                <div className='rounded-xl bg-gray-950 border border-gray-800 p-3 space-y-1.5'>
                  <div className='flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap text-[10px] text-gray-500'>
                    <span className={`font-bold ${
                      selectedJob.status === 'running' ? 'text-yellow-400'
                      : selectedJob.status === 'done'  ? 'text-emerald-400'
                      : selectedJob.status === 'failed'? 'text-red-400'
                      : 'text-gray-400'}`}>{selectedJob.status?.toUpperCase()}</span>
                    {selectedJob.started_at  && <span>Bắt đầu: {new Date(selectedJob.started_at).toLocaleString('vi-VN')}</span>}
                    {selectedJob.finished_at && <span>Kết thúc: {new Date(selectedJob.finished_at).toLocaleString('vi-VN')}</span>}
                    <span className='ml-auto'>Tiến độ: {selectedJob.progress ?? 0}%</span>
                  </div>
                  {selectedJob.status === 'running' && (
                    <div className='w-full h-1.5 bg-gray-800 rounded-full overflow-hidden'>
                      <motion.div animate={{ width: `${selectedJob.progress ?? 0}%` }} transition={{ duration: 0.5 }}
                        className='h-full bg-gradient-to-r from-violet-500 to-cyan-500 rounded-full' />
                    </div>
                  )}
                  {selectedJob.error_msg && (
                    <div className='text-[11px] text-red-400 bg-red-500/5 rounded-lg p-2 flex items-start gap-1.5'>
                      <AlertCircle size={10} className='mt-0.5 shrink-0' /> <span className='break-words min-w-0'>{selectedJob.error_msg}</span>
                    </div>
                  )}
                  {selectedJob.log ? (
                    <pre className='text-[10px] text-gray-500 whitespace-pre-wrap break-all max-h-32 overflow-y-auto font-mono leading-relaxed'>
                      {selectedJob.log}
                    </pre>
                  ) : (
                    <p className='text-[10px] text-gray-600 italic'>Không có log.</p>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Rough Cut Preview ────────────────────────────────────────────────────────
function RoughCutPreview({ episodeId }) {
  const [info, setInfo]       = useState(null)
  const [loading, setLoading] = useState(false)
  const [open, setOpen]       = useState(false)
  const [videoBusy, setVideoBusy] = useState(false)

  const load = async () => {
    if (info) { setOpen(p => !p); return }
    setLoading(true)
    try {
      const r = await productionApi.getRoughCut(episodeId)
      setInfo(r.data ?? r)
      setOpen(true)
    } catch (e) {
      if (e?.response?.status === 404) toast.error('Chưa có rough cut — pipeline chưa chạy xong.')
      else toast.error('Không tải được thông tin rough cut')
    } finally { setLoading(false) }
  }

  // Video route requires the Authorization header (Bearer token) like every other
  // API call — a plain <a href> browser navigation never sends it, so it 401s.
  // Fetch it as a blob through the shared axios instance (which attaches the
  // header) and hand the browser an object URL instead.
  const fetchVideoBlob = async () => {
    const r = await api.get(`/production/episodes/${episodeId}/video`, { responseType: 'blob' })
    return r.data
  }

  const handleView = async () => {
    if (videoBusy) return
    setVideoBusy(true)
    // Open the tab synchronously (still inside the click gesture) so popup
    // blockers don't kill it once we `await` the blob fetch below.
    const win = window.open('', '_blank')
    try {
      const blob = await fetchVideoBlob()
      const url = URL.createObjectURL(blob)
      if (win) win.location.href = url
      else window.open(url, '_blank', 'noopener,noreferrer')
    } catch (e) {
      win?.close()
      toast.error(e?.response?.status === 404 ? 'Chưa có file video trên server' : 'Không thể mở video')
    } finally { setVideoBusy(false) }
  }

  const handleDownload = async () => {
    if (videoBusy) return
    setVideoBusy(true)
    try {
      const blob = await fetchVideoBlob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `episode_${episodeId}_rough_cut.mp4`
      document.body.appendChild(a); a.click(); a.remove()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Không thể tải video')
    } finally { setVideoBusy(false) }
  }

  return (
    <div>
      <Tooltip text='Xem thông tin file rough cut và mở video để xem trước tập dựng. Cần pipeline đã chạy xong.' position='top' maxWidth={280} className="w-full">
        <button onClick={load} className={`${BTN_GHOST} text-xs py-1.5 w-full justify-between`}>
          <span className='flex items-center gap-1.5'>
            <Film size={11} /> Rough Cut / Xem trước video
          </span>
          {loading ? <Loader2 size={10} className='animate-spin' /> : open ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
        </button>
      </Tooltip>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className='overflow-hidden'>
            <div className='pt-2 space-y-2 sm:space-y-3 md:space-y-4 text-xs'>
              {info ? (
                <>
                  <div className='rounded-xl bg-gray-950 border border-gray-800 p-3 space-y-1.5'>
                    <div className='flex items-center gap-2 sm:gap-3 md:gap-4 text-gray-500 text-[10px]'>
                      <Film size={10} className='shrink-0' />
                      <span className='font-mono truncate flex-1 min-w-0'>{info.file_path || 'Đường dẫn không xác định'}</span>
                    </div>
                    <div className='flex items-center gap-2 sm:gap-3 md:gap-4 text-[10px]'>
                      <span className={`font-semibold ${info.status === 'ready' ? 'text-emerald-400' : 'text-yellow-400'}`}>
                        {info.status}
                      </span>
                      {info.created_at && (
                        <span className='text-gray-600'>Tạo lúc: {new Date(info.created_at).toLocaleString('vi-VN')}</span>
                      )}
                    </div>
                  </div>
                  <div className='flex gap-2'>
                    <Tooltip text='Mở video rough cut trong tab mới để xem trực tiếp trong trình duyệt.' position='top' maxWidth={250}>
                      <button type='button' onClick={handleView} disabled={videoBusy}
                        className={`${BTN_PRIMARY} text-xs py-1.5 flex-1`}>
                        {videoBusy ? <Loader2 size={11} className='animate-spin' /> : <Eye size={11} />} Xem trực tuyến
                      </button>
                    </Tooltip>
                    <Tooltip text='Tải về file rough_cut.mp4 về máy để review offline hoặc chỉnh sửa.' position='top' maxWidth={250}>
                      <button type='button' onClick={handleDownload} disabled={videoBusy}
                        className={`${BTN_GHOST} text-xs py-1.5 flex-1`}>
                        {videoBusy ? <Loader2 size={11} className='animate-spin' /> : <Download size={11} />} Tải về
                      </button>
                    </Tooltip>
                  </div>
                </>
              ) : (
                <p className='text-gray-600 text-center py-2 italic'>Chưa có rough cut.</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Performance Metrics Input (for published episodes) ───────────────────────
function MetricsInput({ episodeId }) {
  const [open, setOpen]     = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm]     = useState({ views: '', retention_3s: '', retention_30s: '' })

  const handleSave = async () => {
    const views = parseInt(form.views)
    if (!views || isNaN(views) || views < 0) { toast.error('View count phải là số nguyên dương'); return }
    setSaving(true)
    try {
      await analyticsApi.ingestMetric(episodeId, {
        views,
        retention_3s:    form.retention_3s    ? parseFloat(form.retention_3s)    : undefined,
        retention_30s:   form.retention_30s   ? parseFloat(form.retention_30s)   : undefined,
      })
      toast.success('Đã lưu metrics! Hệ thống sẽ cập nhật báo cáo nhân viên.')
      setOpen(false)
      setForm({ views: '', retention_3s: '', retention_30s: '' })
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Không thể lưu metrics')
    } finally { setSaving(false) }
  }

  return (
    <div>
      <Tooltip text='Nhập view count và retention từ nền tảng sau khi đăng. Dùng để cải thiện báo cáo nhân viên và chọn tập mẫu so sánh.' position='top' maxWidth={320} className="w-full">
        <button onClick={() => setOpen(p => !p)} className={`${BTN_GHOST} text-xs py-1.5 w-full justify-between`}>
          <span className='flex items-center gap-1.5'>
            <BarChart size={11} /> Nhập View & Retention
          </span>
          {open ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
        </button>
      </Tooltip>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className='overflow-hidden'>
            <div className='pt-3 space-y-2 sm:space-y-3 md:space-y-4'>
              <div className='grid grid-cols-1 sm:grid-cols-2 gap-2'>
                <div>
                  <Tooltip text='Tổng số lượt xem thực tế từ nền tảng (TikTok/YouTube/…).' position='top' maxWidth={220}>
                    <label className='text-[10px] text-gray-500 mb-1 block cursor-default'>Views *</label>
                  </Tooltip>
                  <input type='number' min={0} placeholder='VD: 1250000'
                    className={INPUT + ' text-xs'} value={form.views}
                    onChange={e => setForm(p => ({ ...p, views: e.target.value }))} />
                </div>
                <div>
                  <Tooltip text='Tỷ lệ giữ chân tại 3 giây đầu (%). Ví dụ: 78.5 = 78.5%.' position='top' maxWidth={220}>
                    <label className='text-[10px] text-gray-500 mb-1 block cursor-default'>Retention 3s (%)</label>
                  </Tooltip>
                  <input type='number' min={0} max={100} step={0.1} placeholder='VD: 78.5'
                    className={INPUT + ' text-xs'} value={form.retention_3s}
                    onChange={e => setForm(p => ({ ...p, retention_3s: e.target.value }))} />
                </div>
                <div>
                  <Tooltip text='Tỷ lệ giữ chân tại 30 giây. Thấp = video không hấp dẫn sau hook.' position='top' maxWidth={240}>
                    <label className='text-[10px] text-gray-500 mb-1 block cursor-default'>Retention 30s (%)</label>
                  </Tooltip>
                  <input type='number' min={0} max={100} step={0.1} placeholder='VD: 45.2'
                    className={INPUT + ' text-xs'} value={form.retention_30s}
                    onChange={e => setForm(p => ({ ...p, retention_30s: e.target.value }))} />
                </div>
              </div>
              <Tooltip text='Lưu metrics. Dùng để tính điểm reviewer và chọn tập mẫu cho lần so sánh tiếp theo.' position='top' maxWidth={320} className="w-full">
                <button onClick={handleSave} disabled={saving} className={`${BTN_PRIMARY} text-xs py-1.5 w-full`}>
                  {saving ? <><Loader2 size={12} className='animate-spin' /> Đang lưu…</> : <><Plus size={12} /> Lưu Metrics</>}
                </button>
              </Tooltip>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Episode Card ─────────────────────────────────────────────────────────────
function EpisodeProductionCard({ ep, universes, isAdmin, onStartPipeline, onApprove, onPublish, onRefresh }) {
  const [jobs, setJobs]               = useState([])
  const [notes, setNotes]             = useState('')
  const [showApprove, setShowApprove] = useState(false)
  const [approving, setApproving]     = useState(false)
  const [starting, setStarting]       = useState(false)
  const [qcResult, setQcResult]       = useState(null)
  const [confirmPublish, setConfirmPublish]   = useState(false)
  const [confirmForce, setConfirmForce]       = useState(false)
  const [confirmPipeline, setConfirmPipeline] = useState(false)
  const pollRef = useRef(null)

  const universeName = universes?.find(u => u.id === ep.universe_id)?.name ?? `Vũ trụ #${ep.universe_id}`

  const loadJobs = useCallback(async () => {
    try {
      const r = await productionApi.listJobs({ episode_id: ep.id })
      const items = r.data?.items ?? []
      setJobs(items)
      return items
    } catch { return [] }
  }, [ep.id])

  useEffect(() => {
    loadJobs().then(items => {
      if (items.some(j => j.status === 'running' || j.status === 'pending')) {
        pollRef.current = setInterval(async () => {
          const updated = await loadJobs()
          if (!updated.some(j => j.status === 'running' || j.status === 'pending')) {
            clearInterval(pollRef.current)
            onRefresh?.()
          }
        }, 4000)
      }
    })
    return () => clearInterval(pollRef.current)
  }, [loadJobs, onRefresh])

  const doStart = async () => {
    setStarting(true)
    try {
      // Re-running from rough_cut ("Render Lại") only needs to redo the FFmpeg
      // assembly — assets were already generated on the first pass. Re-generating
      // them would duplicate every ProductionAsset row for no reason.
      await onStartPipeline(ep.id, isRoughCut)
      clearInterval(pollRef.current)
      pollRef.current = setInterval(async () => {
        const updated = await loadJobs()
        if (!updated.some(j => j.status === 'running' || j.status === 'pending')) {
          clearInterval(pollRef.current)
          onRefresh?.()
        }
      }, 4000)
    } finally { setStarting(false); setConfirmPipeline(false) }
  }

  const handleApprove = async (force = false) => {
    setApproving(true)
    try {
      await onApprove(ep.id, notes, force)
    } finally {
      setApproving(false)
      setShowApprove(false)
      setConfirmForce(false)
    }
  }

  const isRoughCut  = ep.status === 'rough_cut'
  const isPublished = ep.status === 'published'
  const qcPending   = isRoughCut && qcResult === null   // QCPanel auto-runs but hasn't resolved yet
  const qcBlock     = qcResult?.passed === false
  const latestJob   = jobs[0]
  const statusMeta  = STATUS_META[ep.status] || STATUS_META.queued

  return (
    <motion.div layout className={CARD + ' space-y-3 hover:border-gray-700 transition-colors'}>
      {/* ── Header ── */}
      <div className='flex items-start gap-2'>
        <div className='flex-1 min-w-0'>
          <div className='flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap mb-1.5'>
            <Tooltip text={`Tập số ${ep.episode_number}`} position='right' maxWidth={100}>
              <span className='text-[10px] font-mono text-gray-600 cursor-default'>Tập {ep.episode_number}</span>
            </Tooltip>
            <Tooltip text={`Trạng thái: ${statusMeta.label}. Quy trình: Scripted → Pipeline → Rough Cut → Duyệt → Đăng`} position='right' maxWidth={260}>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border cursor-default flex items-center gap-1 ${statusMeta.color}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                {statusMeta.label}
              </span>
            </Tooltip>
            {ep.review_notes?.includes('[QC PASS]') && (
              <Tooltip text='Tập này đã qua QC checklist đầy đủ.' position='right' maxWidth={200}>
                <span className='text-[10px] text-emerald-400 flex items-center gap-0.5 cursor-default'>
                  <CheckCircle size={9} /> QC ✓
                </span>
              </Tooltip>
            )}
            <Tooltip text={`Vũ trụ: ${universeName}`} position='top' maxWidth={200}>
              <span className='text-[10px] text-gray-600 cursor-default ml-auto'>{universeName}</span>
            </Tooltip>
          </div>
          <h3 className='font-bold text-sm text-white leading-snug break-words'>{ep.title || '(Chưa đặt tiêu đề)'}</h3>
          {ep.hook_text && (
            <Tooltip text='Hook 3 giây — câu mở đầu gây shock/tò mò.' position='bottom' maxWidth={280}>
              <p className='text-xs text-violet-400 italic mt-0.5 line-clamp-1 cursor-default'>"{ep.hook_text}"</p>
            </Tooltip>
          )}
          {ep.reviewer_id && ep.reviewed_at && (
            <p className='text-[10px] text-gray-600 mt-0.5'>
              Duyệt: {new Date(ep.reviewed_at).toLocaleDateString('vi-VN')}
            </p>
          )}
        </div>
        <Tooltip text='Làm mới danh sách jobs của tập này.' position='left' maxWidth={200}>
          <button onClick={loadJobs} className={`${ICON_BTN} min-w-[40px] min-h-[40px] flex items-center justify-center`}><RefreshCw size={12} /></button>
        </Tooltip>
      </div>

      {/* ── Pipeline stepper ── */}
      <PipelineStepper status={ep.status} />

      {/* ── QC + Compare + Rough Cut — rough_cut only ── */}
      {isRoughCut && (
        <div className='space-y-2 sm:space-y-3 md:space-y-4 pt-1 border-t border-gray-800'>
          <QCPanel episodeId={ep.id} onQCResult={setQcResult} />
          <ComparePanel episodeId={ep.id} />
          <RoughCutPreview episodeId={ep.id} />
        </div>
      )}

      {/* ── Assets — assembling, rough_cut, approved, published ── */}
      {['assembling', 'rough_cut', 'approved', 'published'].includes(ep.status) && (
        <div className='border-t border-gray-800 pt-2'>
          <AssetsPanel episodeId={ep.id} />
        </div>
      )}

      {/* ── Published: performance metrics ── */}
      {isPublished && (
        <div className='border-t border-gray-800 pt-2'>
          <MetricsInput episodeId={ep.id} />
        </div>
      )}

      {/* ── Job logs ── */}
      {jobs.length > 0 && (
        <div className='border-t border-gray-800 pt-2'>
          <JobLogViewer jobs={jobs} />
        </div>
      )}

      {/* ── Action buttons ── */}
      <div className='flex gap-2 sm:gap-3 md:gap-4 flex-wrap pt-1 border-t border-gray-800'>
        {/* Start pipeline — scripted + admin (backend /pipeline/{id} is require_admin) */}
        {ep.status === 'scripted' && isAdmin && (
          <Tooltip text='Kích hoạt pipeline sản xuất tự động. Máy sẽ dựng cảnh, render assets, chạy FFmpeg assembly và tạo rough cut. Chạy nền.' position='top' maxWidth={320}>
            <button onClick={() => setConfirmPipeline(true)} disabled={starting}
              className={`${BTN_PRIMARY} text-xs py-1.5`}>
              {starting ? <Loader2 size={12} className='animate-spin' /> : <Play size={12} />}
              {starting ? 'Đang khởi động…' : 'Chạy Pipeline Sản Xuất'}
            </button>
          </Tooltip>
        )}

        {/* Re-run — rough_cut + admin */}
        {isRoughCut && isAdmin && (
          <Tooltip text='Admin: Chạy lại pipeline để render lại rough cut (dùng khi cần sửa lỗi kỹ thuật).' position='top' maxWidth={280}>
            <button onClick={() => setConfirmPipeline(true)} disabled={starting}
              className={`${BTN_GHOST} text-xs py-1.5`}>
              {starting ? <Loader2 size={12} className='animate-spin' /> : <RefreshCw size={12} />}
              Render Lại
            </button>
          </Tooltip>
        )}

        {/* Approve — rough_cut */}
        {isRoughCut && (
          <>
            <Tooltip text={
              qcPending ? 'Đang chờ kết quả QC checklist tự động…'
              : qcBlock && !isAdmin ? 'QC chưa pass — tập đang bị CHẶN. Sửa các điểm critical và chạy lại QC.'
              : qcBlock && isAdmin ? 'Admin: Force approve bỏ qua QC. Được ghi nhận vào Activity Trail. Chỉ dùng khi khẩn cấp.'
              : 'Xuất xưởng tập này — đã qua QC, chuyển sang Approved. Có thể thêm ghi chú.'
            } position='top' maxWidth={300}>
              <button
                onClick={() => { if (qcBlock && isAdmin) setConfirmForce(true); else setShowApprove(p => !p) }}
                disabled={qcPending || (qcBlock && !isAdmin)}
                className={`text-xs inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold min-h-[44px] transition-all
                  ${qcPending ? 'opacity-40 cursor-not-allowed bg-gray-800 text-gray-500 border border-gray-700'
                  : qcBlock && !isAdmin ? 'opacity-40 cursor-not-allowed bg-gray-800 text-gray-500 border border-gray-700'
                  : qcBlock && isAdmin  ? 'bg-orange-500/15 text-orange-400 hover:bg-orange-500/25 border border-orange-500/30'
                                        : 'bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white'}`}>
                {qcPending ? <><Loader2 size={12} className='animate-spin' /> Đang chờ QC…</>
                 : qcBlock && !isAdmin ? <><Shield size={12} /> QC Failed — Bị chặn</>
                 : qcBlock && isAdmin ? <><AlertTriangle size={12} /> Force Approve (Admin)</>
                 : <><CheckCircle2 size={12} /> Xuất xưởng</>}
              </button>
            </Tooltip>

            <AnimatePresence>
              {showApprove && !qcBlock && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                  className='w-full flex gap-2 sm:gap-3 md:gap-4 overflow-hidden'>
                  <Tooltip text='Ghi chú khi duyệt (tùy chọn) — lưu vào hồ sơ tập.' position='top' maxWidth={220} className="w-full">
                    <input className={INPUT + ' text-xs'} placeholder='Ghi chú duyệt (tùy chọn)…'
                      value={notes} onChange={e => setNotes(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleApprove(false)} />
                  </Tooltip>
                  <Tooltip text='Xác nhận xuất xưởng. Không thể hoàn tác.' position='top'>
                    <button onClick={() => handleApprove(false)} disabled={approving}
                      className={`${BTN_PRIMARY} text-xs py-1.5 whitespace-nowrap`}>
                      {approving ? <Loader2 size={11} className='animate-spin' /> : <Send size={11} />}
                      {approving ? 'Đang…' : 'Xác nhận'}
                    </button>
                  </Tooltip>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}

        {/* Publish — approved + admin */}
        {ep.status === 'approved' && isAdmin && (
          <Tooltip text='Đánh dấu tập đã được đăng lên nền tảng. Sau đó nhớ nhập view/retention để hệ thống học.' position='top' maxWidth={300}>
            <button onClick={() => setConfirmPublish(true)}
              className='text-xs inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] bg-green-500/15 text-green-400 rounded-xl hover:bg-green-500/25 transition-colors font-semibold border border-green-500/30'>
              <Zap size={11} /> Đánh dấu Đã đăng
            </button>
          </Tooltip>
        )}
      </div>

      {/* Running job progress */}
      {latestJob?.status === 'running' && (
        <div className='rounded-xl bg-yellow-500/5 border border-yellow-500/20 p-2.5 space-y-1.5'>
          <div className='flex items-center justify-between text-[10px]'>
            <span className='text-yellow-400 font-semibold flex items-center gap-1'>
              <Activity size={10} className='animate-pulse' /> Đang chạy: {latestJob.job_type}
            </span>
            <span className='text-gray-500'>{latestJob.progress ?? 0}%</span>
          </div>
          <div className='w-full h-1.5 bg-gray-800 rounded-full overflow-hidden'>
            <motion.div animate={{ width: `${latestJob.progress ?? 0}%` }} transition={{ duration: 0.5 }}
              className='h-full bg-gradient-to-r from-violet-500 to-cyan-500 rounded-full' />
          </div>
        </div>
      )}

      {/* Failed job */}
      {latestJob?.status === 'failed' && (
        <div className='rounded-xl bg-red-500/5 border border-red-500/20 p-2.5 text-xs flex items-start gap-1.5'>
          <AlertCircle size={12} className='text-red-400 shrink-0 mt-0.5' />
          <div>
            <p className='text-red-400 font-semibold'>Job thất bại</p>
            {latestJob.error_msg && <p className='text-red-300/70 mt-0.5 break-words'>{latestJob.error_msg}</p>}
          </div>
        </div>
      )}

      {/* Review notes */}
      {ep.review_notes && (
        <Tooltip text='Ghi chú được lưu khi duyệt tập này.' position='top' maxWidth={280}>
          <div className='text-xs text-gray-500 italic border-t border-gray-800 pt-2 cursor-default break-words'>
            <Info size={10} className='inline mr-1' /> {ep.review_notes}
          </div>
        </Tooltip>
      )}

      {/* Confirm modals */}
      <AnimatePresence>
        {confirmPublish && (
          <ConfirmModal title='Đánh dấu Đã đăng?'
            message={`Tập "${ep.title || `#${ep.episode_number}`}" sẽ chuyển sang Published. Nhớ nhập view/retention sau để hệ thống học.`}
            onConfirm={() => { setConfirmPublish(false); onPublish(ep.id) }}
            onCancel={() => setConfirmPublish(false)}
            confirmLabel='Đã đăng' danger={false} />
        )}
        {confirmForce && (
          <ConfirmModal title='Force Approve — Bỏ qua QC?'
            message='Tập chưa pass QC. Bạn đang dùng quyền Admin để override. Thao tác được ghi nhận vào Activity Trail.'
            onConfirm={() => handleApprove(true)}
            onCancel={() => setConfirmForce(false)}
            confirmLabel='Force Approve' danger={true} />
        )}
        {confirmPipeline && (
          <ConfirmModal title='Chạy Pipeline Sản Xuất?'
            message={`Tập "${ep.title || `#${ep.episode_number}`}" sẽ được đưa vào hàng đợi render. Quá trình có thể mất vài phút.`}
            onConfirm={doStart}
            onCancel={() => setConfirmPipeline(false)}
            confirmLabel='Bắt đầu Pipeline' danger={false} />
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─── Global Job Monitor ───────────────────────────────────────────────────────
function JobMonitorTab() {
  const [jobs, setJobs]                   = useState([])
  const [loading, setLoading]             = useState(false)
  const [statusFilter, setStatusFilter]   = useState('running')
  const pollRef = useRef(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await productionApi.listJobs({ status: statusFilter || undefined, limit: 50 })
      setJobs(r.data?.items ?? [])
    } catch { } finally { setLoading(false) }
  }, [statusFilter])

  useEffect(() => {
    load()
    if (statusFilter === 'running') {
      pollRef.current = setInterval(load, 5000)
    }
    return () => clearInterval(pollRef.current)
  }, [load, statusFilter])

  const JOB_FILTERS = [
    { value: 'running', label: 'Đang chạy' },
    { value: 'pending', label: 'Chờ xử lý' },
    { value: 'done',    label: 'Hoàn tất'  },
    { value: 'failed',  label: 'Thất bại'  },
    { value: '',        label: 'Tất cả'    },
  ]

  return (
    <div className='space-y-2 sm:space-y-3 md:space-y-4'>
      <div className='flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap'>
        <span className='text-xs text-gray-500'>Lọc:</span>
        {JOB_FILTERS.map(f => (
          <Tooltip key={f.value} text={`Hiển thị các job: ${f.label.toLowerCase()}`} position='bottom' maxWidth={160}>
            <button onClick={() => setStatusFilter(f.value)}
              className={`text-xs px-3 py-1.5 min-h-[40px] rounded-xl font-medium border transition-colors ${statusFilter === f.value ? 'bg-violet-600 text-white border-violet-600' : 'text-gray-400 hover:text-white border-gray-700 hover:bg-gray-800'}`}>
              {f.label}
            </button>
          </Tooltip>
        ))}
        <Tooltip text='Tải lại danh sách jobs.' position='bottom'>
          <button onClick={load} className={`${ICON_BTN} ml-auto min-w-[40px] min-h-[40px] flex items-center justify-center`}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
        {statusFilter === 'running' && (
          <span className='text-[10px] text-yellow-400 flex items-center gap-1'>
            <Activity size={10} className='animate-pulse' /> Tự động cập nhật mỗi 5 giây
          </span>
        )}
      </div>

      {loading && jobs.length === 0 ? (
        <div className='space-y-2 sm:space-y-3 md:space-y-4'>
          {[1,2,3].map(i => <div key={i} className={CARD + ' h-16 animate-pulse bg-gray-800/40'} />)}
        </div>
      ) : jobs.length === 0 ? (
        <div className='text-center py-16 text-gray-600'>
          <Monitor size={40} className='mx-auto mb-3 opacity-20' />
          <p className='text-sm'>Không có job nào — {JOB_FILTERS.find(f => f.value === statusFilter)?.label || 'tất cả'}</p>
        </div>
      ) : (
        <div className='space-y-2 sm:space-y-3 md:space-y-4'>
          {jobs.map(j => {
            const sc = j.status === 'running' ? 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20'
              : j.status === 'done'   ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
              : j.status === 'failed' ? 'text-red-400 bg-red-500/10 border-red-500/20'
              : 'text-gray-400 bg-gray-500/10 border-gray-500/20'
            return (
              <div key={j.id} className={CARD + ' space-y-2 sm:space-y-3 md:space-y-4'}>
                <div className='flex items-center gap-3 flex-wrap'>
                  <Tooltip text={`Job #${j.id} — loại: ${j.job_type}`} position='right' maxWidth={200}>
                    <span className='text-xs font-mono text-gray-500 cursor-default'>#{j.id}</span>
                  </Tooltip>
                  <span className='text-xs font-medium text-gray-300'>{j.job_type}</span>
                  <Tooltip text={`Tập ID: ${j.episode_id}`} position='top' maxWidth={140}>
                    <span className='text-[10px] text-gray-600 cursor-default'>Episode #{j.episode_id}</span>
                  </Tooltip>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ml-auto ${sc}`}>{j.status}</span>
                </div>
                {j.status === 'running' && (
                  <div className='space-y-1'>
                    <div className='flex justify-between text-[10px] text-gray-600'>
                      <span>Tiến độ</span><span>{j.progress ?? 0}%</span>
                    </div>
                    <div className='w-full h-1.5 bg-gray-800 rounded-full overflow-hidden'>
                      <motion.div animate={{ width: `${j.progress ?? 0}%` }} transition={{ duration: 0.5 }}
                        className='h-full bg-gradient-to-r from-violet-500 to-cyan-500 rounded-full' />
                    </div>
                  </div>
                )}
                {j.error_msg && (
                  <div className='text-[11px] text-red-400 flex items-start gap-1.5'>
                    <AlertCircle size={10} className='shrink-0 mt-0.5' /> <span className='break-words min-w-0'>{j.error_msg}</span>
                  </div>
                )}
                <div className='flex gap-3 text-[10px] text-gray-600'>
                  {j.started_at  && <span>Bắt đầu: {new Date(j.started_at).toLocaleTimeString('vi-VN')}</span>}
                  {j.finished_at && <span>Kết thúc: {new Date(j.finished_at).toLocaleTimeString('vi-VN')}</span>}
                </div>
                {j.log && (
                  <details className='text-[10px] text-gray-600 cursor-pointer'>
                    <summary className='hover:text-gray-400 transition-colors'>Xem log chi tiết</summary>
                    <pre className='mt-1 text-gray-500 whitespace-pre-wrap break-all max-h-24 overflow-y-auto font-mono bg-gray-950 rounded-lg p-2'>{j.log}</pre>
                  </details>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Staff Report ─────────────────────────────────────────────────────────────
function StaffReportPanel() {
  const [report, setReport]   = useState(null)
  const [loading, setLoading] = useState(false)
  const [days, setDays]       = useState(30)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await productionApi.staffReport(days)
      setReport(r.data ?? r)
    } catch { toast.error('Không thể tải báo cáo') } finally { setLoading(false) }
  }, [days])

  useEffect(() => { load() }, [load])

  return (
    <div className='flex flex-col gap-2 sm:gap-3 md:gap-4 lg:gap-5'>
      <div className='flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap'>
        <p className='text-sm text-gray-400 flex items-center gap-1.5'><Clock size={13} /> Kỳ báo cáo:</p>
        {[7, 14, 30, 90].map(d => (
          <Tooltip key={d} text={`Báo cáo hiệu suất duyệt tập trong ${d} ngày gần nhất.`} position='bottom' maxWidth={220}>
            <button onClick={() => setDays(d)}
              className={`text-xs px-3 py-1.5 min-h-[40px] rounded-xl font-medium border transition-colors ${days === d ? 'bg-violet-600 text-white border-violet-600' : 'text-gray-400 hover:text-white border-gray-700 hover:bg-gray-800'}`}>
              {d} ngày
            </button>
          </Tooltip>
        ))}
        <Tooltip text='Tải lại báo cáo nhân viên.' position='bottom'>
          <button onClick={load} className={`${ICON_BTN} ml-auto min-w-[40px] min-h-[40px] flex items-center justify-center`}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
      </div>

      <div className='rounded-xl border border-gray-800 bg-gray-900/40 px-4 py-3 text-xs text-gray-500 space-y-1'>
        <p className='font-semibold text-gray-400'>Cách đọc báo cáo:</p>
        <p>• <span className='text-emerald-400'>Avg Views</span> = trung bình lượt xem các tập người này đã duyệt</p>
        <p>• <span className='text-red-400'>Pattern lỗi</span> = hành vi lặp lại như bỏ qua lỗi âm thanh, hook thiếu</p>
        <p>• <span className='text-orange-400'>FORCE</span> = admin override bỏ qua QC — cần kiểm tra lý do</p>
      </div>

      {loading ? (
        <div className='space-y-3'>
          {[1,2].map(i => <div key={i} className={CARD + ' h-28 animate-pulse bg-gray-800/40'} />)}
        </div>
      ) : !report ? null : !report.staff?.length ? (
        <div className='text-center py-16 text-gray-600'>
          <Award size={40} className='mx-auto mb-3 opacity-20' />
          <p className='text-sm break-words'>{report.note || `Chưa có tập nào được duyệt trong ${days} ngày`}</p>
          <p className='text-xs mt-1 text-gray-700'>Dữ liệu sẽ xuất hiện sau khi nhân viên bắt đầu xuất xưởng</p>
        </div>
      ) : (
        <div className='space-y-2 sm:space-y-3 md:space-y-4'>
          <p className='text-xs text-gray-500'>
            <span className='text-white font-bold'>{report.total_episodes_reviewed}</span> tập được duyệt trong {days} ngày qua
          </p>
          {asArray(report.staff).map(s => (
            <div key={s.reviewer_id} className={CARD + ' space-y-3'}>
              <div className='flex items-start justify-between gap-2 sm:gap-3 md:gap-4'>
                <div>
                  <p className='font-bold text-white flex items-center gap-1.5'>
                    <span className='w-7 h-7 rounded-full bg-violet-500/20 flex items-center justify-center text-xs font-bold text-violet-400 shrink-0'>
                      {(s.full_name || s.username || '?')[0].toUpperCase()}
                    </span>
                    {s.full_name || s.username}
                  </p>
                  <p className='text-xs text-gray-500 mt-0.5 break-words'>@{s.username} · <span className='text-violet-300'>{s.episodes_approved}</span> tập đã duyệt</p>
                </div>
                <div className='text-right'>
                  {s.avg_views != null ? (
                    <Tooltip text='Trung bình lượt xem tất cả tập người này đã xuất xưởng.' position='left' maxWidth={240}>
                      <p className={`text-lg font-black cursor-default ${s.avg_views >= 1e6 ? 'text-emerald-400' : s.avg_views >= 5e5 ? 'text-yellow-400' : 'text-gray-400'}`}>
                        {s.avg_views >= 1e6 ? `${(s.avg_views/1e6).toFixed(2)}M` : `${Math.round(s.avg_views/1000)}K`}
                        <span className='text-xs font-normal text-gray-600 ml-1'>avg views</span>
                      </p>
                    </Tooltip>
                  ) : (
                    <p className='text-xs text-gray-600 italic'>Chưa có view data</p>
                  )}
                  {s.avg_retention_3s != null && (
                    <Tooltip text='Tỷ lệ giữ chân trung bình tại giây 3 của các tập người này duyệt.' position='left' maxWidth={260}>
                      <p className='text-xs text-gray-500 cursor-default'>Hook retention: {s.avg_retention_3s.toFixed(1)}%</p>
                    </Tooltip>
                  )}
                </div>
              </div>

              {asArray(s.patterns).length > 0 && (
                <div className='rounded-xl bg-red-500/5 border border-red-500/15 p-2.5 space-y-1'>
                  <p className='text-[10px] font-bold text-red-400/70 uppercase tracking-wider'>Pattern lỗi phát hiện:</p>
                  {s.patterns.map((pt, i) => (
                    <Tooltip key={i} text='Hành vi lỗi lặp lại được phát hiện tự động từ dữ liệu duyệt.' position='right' maxWidth={280}>
                      <div className={`text-xs flex items-start gap-1.5 cursor-default ${pt.severity === 'critical' ? 'text-red-400' : 'text-yellow-400'}`}>
                        <AlertTriangle size={10} className='shrink-0 mt-0.5' /> <span className='break-words min-w-0'>{pt.message}</span>
                      </div>
                    </Tooltip>
                  ))}
                </div>
              )}
              {s.patterns?.length === 0 && s.episodes_with_data > 0 && (
                <p className='text-xs text-emerald-400 flex items-center gap-1'>
                  <CheckCircle size={10} /> Không phát hiện pattern lỗi — hiệu suất tốt
                </p>
              )}

              <div className='space-y-1 max-h-36 overflow-y-auto'>
                {asArray(s.episodes).slice(0, 6).map(e => (
                  <div key={e.episode_id} className='flex items-center justify-between text-xs rounded-lg px-2 py-1 hover:bg-gray-800/40 transition-colors'>
                    <span className='text-gray-500 truncate min-w-0 flex-1 sm:max-w-[180px]'>
                      Tập {e.episode_number} — {asString(e.title, '(chưa đặt tên)').slice(0, 24) || '(chưa đặt tên)'}
                    </span>
                    <div className='flex items-center gap-2 sm:gap-3 md:gap-4 shrink-0 ml-2'>
                      {e.forced && (
                        <Tooltip text='Tập này được force approve — admin bypass QC.' position='left' maxWidth={240}>
                          <span className='text-orange-400 text-[10px] font-bold cursor-default'>FORCE</span>
                        </Tooltip>
                      )}
                      {e.views != null ? (
                        <Tooltip text={`${e.views.toLocaleString()} lượt xem`} position='left' maxWidth={160}>
                          <span className={`font-bold cursor-default ${e.views >= 1e6 ? 'text-emerald-400' : e.views >= 5e5 ? 'text-yellow-400' : 'text-red-400'}`}>
                            {e.views >= 1e6 ? `${(e.views/1e6).toFixed(1)}M` : `${Math.round(e.views/1000)}K`}
                          </span>
                        </Tooltip>
                      ) : (
                        <span className='text-gray-600 text-[10px]'>Chưa có data</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function ProductionPage() {
  const { user } = useAuth()
  const isAdmin  = ['admin', 'superadmin', 'manager'].includes(user?.role)

  const [universes, setUniverses]               = useState([])
  const [selectedUniverse, setSelectedUniverse] = useState('')
  const [episodes, setEpisodes]                 = useState([])
  const [statusFilter, setStatusFilter]         = useState('rough_cut')
  const [loading, setLoading]                   = useState(false)
  const [tab, setTab]                           = useState('queue')

  useEffect(() => {
    universeApi.listUniverses().then(r => setUniverses(r.data ?? [])).catch(() => {})
  }, [])

  const loadEpisodes = useCallback(async () => {
    setLoading(true)
    try {
      const params = { limit: 50 }
      if (selectedUniverse) params.universe_id = parseInt(selectedUniverse)
      if (statusFilter)     params.status      = statusFilter
      const r = await orchestratorApi.listEpisodes(params)
      setEpisodes(r.data?.items ?? [])
    } catch { toast.error('Không thể tải dữ liệu') } finally { setLoading(false) }
  }, [selectedUniverse, statusFilter])

  useEffect(() => { if (tab === 'queue') loadEpisodes() }, [loadEpisodes, tab])

  const handleStartPipeline = async (episodeId, skipAssets = false) => {
    try {
      await productionApi.startPipeline(episodeId, { skip_assets: skipAssets })
      toast.success('Pipeline đã khởi động — chạy nền. Theo dõi trong tab Giám Sát Jobs.')
      setTimeout(loadEpisodes, 3000)
    } catch (e) { toast.error(e?.response?.data?.detail || 'Không thể khởi động pipeline') }
  }

  const handleApprove = async (episodeId, notes, force = false) => {
    try {
      await productionApi.approveEpisode(episodeId, { review_notes: notes || undefined, force })
      toast.success(force ? '⚡ Force Approve — đã ghi nhận vào Trail' : '✅ Xuất xưởng thành công!')
      loadEpisodes()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Không thể approve') }
  }

  const handlePublish = async (episodeId) => {
    try {
      await productionApi.publishEpisode(episodeId)
      toast.success('🎉 Đã đánh dấu Đã đăng! Hệ thống lên lịch check-in học tập.')
      loadEpisodes()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Không thể publish') }
  }

  const STATUS_FILTERS = [
    { value: '',           label: 'Tất cả'     },
    { value: 'scripted',   label: 'Chờ dựng'   },
    { value: 'assembling', label: 'Đang dựng'  },
    { value: 'rough_cut',  label: 'Chờ duyệt'  },
    { value: 'approved',   label: 'Đã duyệt'   },
    { value: 'published',  label: 'Đã đăng'    },
  ]

  const TABS = [
    { key: 'queue',  label: 'Hàng Chờ & Kiểm Duyệt', icon: ClipboardCheck },
    { key: 'jobs',   label: 'Giám Sát Jobs',           icon: Monitor        },
    ...(isAdmin ? [{ key: 'report', label: 'Báo Cáo Nhân Viên', icon: BarChart2 }] : []),
  ]

  return (
    <div className='flex-1 flex flex-col overflow-hidden bg-gray-950'>
      {/* ── Header ── */}
      <div className='flex items-center justify-between flex-wrap gap-2 px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-800 flex-shrink-0'>
        <div className='flex items-center gap-2 sm:gap-3 md:gap-4'>
          <div className='w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center'>
            <Clapperboard size={18} className='text-violet-400' />
          </div>
          <div>
            <h1 className='text-base sm:text-lg font-bold text-white'>Nhà Máy Lắp Ráp</h1>
            <p className='text-xs text-gray-500'>Kiểm soát đầu ra 5 lớp — máy tự kiểm, người chỉ duyệt sai biệt</p>
          </div>
        </div>
        <div className='flex items-center gap-2'>
          <Tooltip text='Lọc theo vũ trụ nội dung — chỉ hiện các tập của vũ trụ này.' position='bottom' maxWidth={240} className="w-full">
            <select className={`${SELECT} w-full sm:max-w-[180px]`} value={selectedUniverse} onChange={e => setSelectedUniverse(e.target.value)}>
              <option value=''>Tất cả vũ trụ</option>
              {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </Tooltip>
          <Tooltip text='Làm mới toàn bộ danh sách tập.' position='bottom' maxWidth={180}>
            <button onClick={loadEpisodes} className={`${ICON_BTN} min-w-[40px] min-h-[40px] flex items-center justify-center`}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* ── KPI Bar ── */}
      {tab === 'queue' && episodes.length > 0 && <KpiBar episodes={episodes} />}

      {/* ── Permission Banner ── */}
      {tab === 'queue' && (
        <div className='mx-4 sm:mx-6 mt-3 max-w-3xl rounded-xl border border-purple-500/20 bg-purple-500/5 p-3 text-xs text-purple-300 flex items-start gap-2 sm:gap-3 md:gap-4 flex-shrink-0'>
          <Shield size={13} className='shrink-0 mt-0.5 text-purple-400' />
          <span>
            <strong className='text-purple-200'>Quyền nhân viên (Layer 3):</strong> Chỉ được thêm transition, sửa lỗi chính tả text overlay, điều chỉnh màu nhẹ và bấm Xuất xưởng.
            Không được thay đổi thời lượng, xóa cảnh, thay audio gốc hay sửa cấu trúc timeline.
          </span>
        </div>
      )}

      {/* ── Tabs ── */}
      <div className='flex gap-0 px-4 sm:px-6 pt-3 border-b border-gray-800 flex-shrink-0 overflow-x-auto'>
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`text-xs px-4 py-2.5 min-h-[44px] flex items-center gap-1.5 font-medium transition-colors border-b-2 -mb-px shrink-0 whitespace-nowrap
              ${tab === key ? 'border-violet-500 text-violet-400' : 'border-transparent text-gray-500 hover:text-white'}`}>
            <Icon size={12} /> {label}
          </button>
        ))}
      </div>

      {/* ── Content ── */}
      <div className='flex-1 overflow-y-auto p-4 sm:p-6'>
        <AnimatePresence mode='wait'>

          {/* Queue tab */}
          {tab === 'queue' && (
            <motion.div key='queue' initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className='flex gap-1.5 flex-wrap mb-5'>
                {STATUS_FILTERS.map(f => (
                  <Tooltip key={f.value} text={`Lọc: ${f.label}`} position='bottom' maxWidth={160}>
                    <button onClick={() => setStatusFilter(f.value)}
                      className={`text-xs px-3 py-1.5 min-h-[40px] rounded-xl font-medium border transition-colors ${statusFilter === f.value ? 'bg-violet-600 text-white border-violet-600 shadow' : 'text-gray-400 hover:text-white border-gray-700 hover:bg-gray-800'}`}>
                      {f.label}
                    </button>
                  </Tooltip>
                ))}
              </div>

              {loading ? (
                <div className='grid grid-cols-1 xl:grid-cols-2 gap-2 sm:gap-3 md:gap-4 lg:gap-5'>
                  {[1,2,3,4].map(i => (
                    <div key={i} className={CARD + ' animate-pulse space-y-3'}>
                      <div className='h-4 bg-gray-800 rounded-lg w-1/4' />
                      <div className='h-5 bg-gray-800 rounded-lg w-2/3' />
                      <div className='h-10 bg-gray-800 rounded-xl w-full' />
                      <div className='h-8 bg-gray-800 rounded-xl w-1/3' />
                    </div>
                  ))}
                </div>
              ) : episodes.length === 0 ? (
                <div className='text-center py-20 text-gray-600'>
                  <Clapperboard size={48} className='mx-auto mb-3 sm:mb-4 md:mb-5 opacity-20' />
                  <p className='text-sm mb-1'>Không có tập nào trong trạng thái
                    <strong className='text-gray-400'> {STATUS_FILTERS.find(f => f.value === statusFilter)?.label || 'tất cả'}</strong>
                  </p>
                  <p className='text-xs text-gray-700'>Thay đổi bộ lọc hoặc kiểm tra Universe khác</p>
                </div>
              ) : (
                <div className='grid grid-cols-1 xl:grid-cols-2 gap-2 sm:gap-3 md:gap-4 lg:gap-5'>
                  {episodes.map(ep => (
                    <EpisodeProductionCard
                      key={ep.id}
                      ep={ep}
                      universes={universes}
                      isAdmin={isAdmin}
                      onStartPipeline={handleStartPipeline}
                      onApprove={handleApprove}
                      onPublish={handlePublish}
                      onRefresh={loadEpisodes}
                    />
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* Jobs tab */}
          {tab === 'jobs' && (
            <motion.div key='jobs' initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <JobMonitorTab />
            </motion.div>
          )}

          {/* Report tab */}
          {tab === 'report' && isAdmin && (
            <motion.div key='report' initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <StaffReportPanel />
            </motion.div>
          )}

        </AnimatePresence>
      </div>
    </div>
  )
}



