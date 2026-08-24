import pathlib

NEW = """\
/**
 * ProductionPage — Nhà Máy Lắp Ráp (Tầng 3)
 */

import { useEffect, useState, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Clapperboard, Play, CheckCircle, RefreshCw, AlertCircle, Send,
  Shield, BarChart2, Users, XCircle, AlertTriangle, ChevronDown,
  ChevronRight, GitCompare, ClipboardCheck, TrendingUp, TrendingDown,
  CheckCircle2, Info, Loader2,
} from 'lucide-react'
import { orchestratorApi, productionApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'

// ─── Tokens ───────────────────────────────────────────────────────────────────
const INPUT       = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors'
const SELECT      = `${INPUT} cursor-pointer`
const BTN_PRIMARY = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'
const BTN_GHOST   = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all disabled:opacity-40'
const ICON_BTN    = 'p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-colors disabled:opacity-40'
const CARD        = 'bg-gray-900 rounded-2xl border border-gray-800 p-4'

// ─── Tooltip ──────────────────────────────────────────────────────────────────
function Tooltip({ text, children, position = 'top', maxWidth = 240 }) {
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
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div
      className='fixed inset-0 z-[9999] flex items-center justify-center p-4'
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className='bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl'
        onClick={e => e.stopPropagation()}
      >
        <div className='flex flex-col items-center gap-3 mb-4'>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className='text-sm font-semibold text-white text-center'>{title}</h3>
          <p className='text-xs text-gray-500 text-center leading-relaxed'>{message}</p>
        </div>
        <div className='flex gap-3'>
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Constants ────────────────────────────────────────────────────────────────
const STATUS_COLORS = {
  queued:     'text-gray-400 bg-gray-500/10 border-gray-500/20',
  generating: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  scripted:   'text-blue-400 bg-blue-500/10 border-blue-500/20',
  assembling: 'text-orange-400 bg-orange-500/10 border-orange-500/20',
  rough_cut:  'text-purple-400 bg-purple-500/10 border-purple-500/20',
  approved:   'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  published:  'text-green-400 bg-green-500/10 border-green-500/20',
}

// ─── QC Panel ─────────────────────────────────────────────────────────────────
function QCPanel({ episodeId, onQCResult }) {
  const [result, setResult]   = useState(null)
  const [loading, setLoading] = useState(false)

  const run = useCallback(async () => {
    setLoading(true)
    try {
      const r = await productionApi.runQC(episodeId)
      setResult(r.data)
      onQCResult?.(r.data)
    } catch { toast.error('Không thể chạy QC') } finally { setLoading(false) }
  }, [episodeId])

  useEffect(() => { run() }, [run])

  if (loading) return (
    <div className='text-xs text-gray-500 animate-pulse flex items-center gap-1.5 py-2'>
      <RefreshCw size={11} className='animate-spin' /> Đang chạy QC checklist…
    </div>
  )
  if (!result) return null

  const criticalFailed = result.checks.filter(c => c.severity === 'critical' && !c.passed)
  const warnings       = result.checks.filter(c => c.severity === 'warning'  && !c.passed)

  return (
    <div className={`rounded-xl border p-3 text-xs ${result.passed ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-red-500/5 border-red-500/20'}`}>
      <div className='flex items-center justify-between mb-2'>
        <span className={`font-bold flex items-center gap-1.5 ${result.passed ? 'text-emerald-400' : 'text-red-400'}`}>
          {result.passed
            ? <><CheckCircle size={12} /> QC PASS — {warnings.length} cảnh báo</>
            : <><XCircle size={12} /> QC FAIL — {criticalFailed.length} điểm critical chưa đạt</>
          }
        </span>
        <Tooltip text='Chạy lại QC checklist để cập nhật kết quả.' position='left' maxWidth={220}>
          <button onClick={run} className={ICON_BTN}><RefreshCw size={10} /></button>
        </Tooltip>
      </div>
      <div className='space-y-1 max-h-40 overflow-y-auto'>
        {result.checks.map(c => (
          <Tooltip key={c.id} text={c.description || ''} position='right' maxWidth={260}>
            <div className={`flex items-start gap-1.5 w-full ${!c.passed && c.severity === 'critical' ? 'text-red-300' : !c.passed ? 'text-yellow-300' : 'text-gray-500'}`}>
              {c.passed
                ? <CheckCircle size={10} className='text-emerald-400 flex-shrink-0 mt-0.5' />
                : c.severity === 'critical'
                  ? <XCircle size={10} className='text-red-400 flex-shrink-0 mt-0.5' />
                  : <AlertTriangle size={10} className='text-yellow-400 flex-shrink-0 mt-0.5' />
              }
              <span className='leading-tight'>{c.message}</span>
            </div>
          </Tooltip>
        ))}
      </div>
      {!result.passed && (
        <p className='mt-2 text-red-400 font-semibold text-[11px]'>
          Tập này BỊ CHẶN — sửa các điểm critical và chạy lại pipeline trước khi Xuất xưởng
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
      setData(r.data)
      setOpen(true)
    } catch { toast.error('Không thể tải dữ liệu so sánh') } finally { setLoading(false) }
  }

  return (
    <div className='mt-2'>
      <Tooltip text='So sánh tập này với best performer để phát hiện sai biệt đáng chú ý.' position='top' maxWidth={280}>
        <button onClick={load} className={BTN_GHOST + ' text-xs py-1.5 w-full justify-between'}>
          <span className='flex items-center gap-1.5'>
            <GitCompare size={11} /> So sánh với tập mẫu (best performer)
          </span>
          {loading ? <Loader2 size={10} className='animate-spin' /> : open ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        </button>
      </Tooltip>
      <AnimatePresence>
        {open && data && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className='overflow-hidden'>
            <div className='pt-3 space-y-2 text-xs'>
              {!data.reference ? (
                <p className='text-gray-500 italic'>{data.note}</p>
              ) : (
                <>
                  <p className='text-gray-500'>{data.note}</p>
                  <div className='grid grid-cols-2 gap-2'>
                    {[
                      { label: 'Số cảnh',        c: data.current.scene_count,            r: data.reference.scene_count },
                      { label: 'Thời lượng',      c: `${data.current.total_duration_s}s`, r: `${data.reference.total_duration_s}s` },
                      { label: 'Khung dài nhất',  c: `${data.current.max_still_ms}ms`,    r: `${data.reference.max_still_ms}ms` },
                      { label: 'Views tham khảo', c: '—',                                  r: data.reference.views ? `${(data.reference.views/1e6).toFixed(1)}M` : '—' },
                    ].map(row => (
                      <div key={row.label} className='bg-gray-800 rounded-lg p-2'>
                        <p className='text-[10px] text-gray-500 mb-1'>{row.label}</p>
                        <div className='flex gap-1 items-center'>
                          <span className='text-violet-300 font-bold'>{row.c}</span>
                          <span className='text-gray-600'>vs</span>
                          <span className='text-emerald-400'>{row.r}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  {data.diff?.length > 0 && (
                    <div className='space-y-1 mt-1'>
                      <p className='text-[10px] font-bold text-gray-500 uppercase'>Điểm khác biệt cần kiểm tra:</p>
                      {data.diff.map((d, i) => (
                        <div key={i} className={`flex items-center gap-1.5 ${d.flag === 'critical' ? 'text-red-400' : d.flag === 'warning' ? 'text-yellow-400' : 'text-gray-500'}`}>
                          <AlertTriangle size={10} className='flex-shrink-0' />
                          <span>{d.message}</span>
                          <span className='text-[10px] opacity-60'>({d.field}: {d.current} vs {d.reference})</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {data.diff?.length === 0 && (
                    <p className='text-emerald-400 text-[11px]'>Không phát hiện điểm khác biệt đáng kể so với tập mẫu</p>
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

// ─── Episode Card ─────────────────────────────────────────────────────────────
function EpisodeProductionCard({ ep, isAdmin, onStartPipeline, onApprove, onPublish }) {
  const [jobs, setJobs]               = useState([])
  const [notes, setNotes]             = useState('')
  const [showApprove, setShowApprove] = useState(false)
  const [approving, setApproving]     = useState(false)
  const [starting, setStarting]       = useState(false)
  const [qcResult, setQcResult]       = useState(null)
  const [confirmPublish, setConfirmPublish] = useState(false)
  const [confirmForce, setConfirmForce]     = useState(false)
  const pollRef                       = useRef(null)

  const loadJobs = useCallback(async () => {
    try {
      const r = await productionApi.listJobs({ episode_id: ep.id })
      setJobs(r.data?.items ?? [])
      return r.data?.items ?? []
    } catch { return [] }
  }, [ep.id])

  useEffect(() => {
    loadJobs().then(items => {
      if (items.some(j => j.status === 'running' || j.status === 'pending')) {
        pollRef.current = setInterval(async () => {
          const updated = await loadJobs()
          if (!updated.some(j => j.status === 'running' || j.status === 'pending')) {
            clearInterval(pollRef.current)
          }
        }, 4000)
      }
    })
    return () => clearInterval(pollRef.current)
  }, [loadJobs])

  const startPipeline = async () => {
    setStarting(true)
    try {
      await onStartPipeline(ep.id)
      clearInterval(pollRef.current)
      pollRef.current = setInterval(async () => {
        const updated = await loadJobs()
        if (!updated.some(j => j.status === 'running' || j.status === 'pending')) {
          clearInterval(pollRef.current)
        }
      }, 4000)
    } finally { setStarting(false) }
  }

  const handleApprove = async (force = false) => {
    if (!qcResult?.passed && !force && !isAdmin) {
      toast.error('QC chưa pass — không thể Xuất xưởng. Sửa lỗi trước.')
      return
    }
    setApproving(true)
    try {
      await onApprove(ep.id, notes, force)
    } finally {
      setApproving(false)
      setShowApprove(false)
      setConfirmForce(false)
    }
  }

  const latestJob  = jobs[0]
  const isRoughCut = ep.status === 'rough_cut'
  const qcBlock    = qcResult?.passed === false

  return (
    <div className={CARD + ' space-y-3'}>
      {/* Header */}
      <div className='flex items-start justify-between'>
        <div className='flex-1 min-w-0'>
          <div className='flex items-center gap-2 flex-wrap mb-1'>
            <span className='text-xs font-mono text-gray-500'>Tập {ep.episode_number}</span>
            <Tooltip text={`Trạng thái: ${ep.status}`} position='right' maxWidth={160}>
              <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold border cursor-default ${STATUS_COLORS[ep.status] || 'text-gray-400 bg-gray-500/10 border-gray-500/20'}`}>
                {ep.status}
              </span>
            </Tooltip>
            {ep.review_notes?.includes('[QC PASS]') && (
              <Tooltip text='QC đã pass — tập này đã qua kiểm tra kỹ thuật.' position='right' maxWidth={200}>
                <span className='text-[10px] text-emerald-400 flex items-center gap-0.5 cursor-default'><CheckCircle size={9} /> QC</span>
              </Tooltip>
            )}
          </div>
          <h3 className='font-bold text-sm text-white'>{ep.title || '(Chưa đặt tiêu đề)'}</h3>
          {ep.hook_text && <p className='text-xs text-violet-400 italic mt-0.5 line-clamp-1'>"{ep.hook_text}"</p>}
        </div>
        <Tooltip text='Làm mới danh sách jobs của tập này.' position='left' maxWidth={200}>
          <button onClick={loadJobs} className={ICON_BTN}><RefreshCw size={12} /></button>
        </Tooltip>
      </div>

      {isRoughCut && <QCPanel episodeId={ep.id} onQCResult={setQcResult} />}
      {isRoughCut && <ComparePanel episodeId={ep.id} />}

      {/* Action Buttons */}
      <div className='flex gap-2 flex-wrap'>
        {ep.status === 'scripted' && (
          <Tooltip text='Khởi động pipeline sản xuất tự động — máy sẽ dựng cảnh, render, assembly và tạo rough cut.' position='top' maxWidth={280}>
            <button onClick={startPipeline} disabled={starting} className={BTN_PRIMARY + ' text-xs py-1.5'}>
              {starting ? <Loader2 size={12} className='animate-spin' /> : <Play size={12} />}
              {starting ? 'Đang khởi động…' : 'Chạy Pipeline'}
            </button>
          </Tooltip>
        )}

        {isRoughCut && (
          <>
            <Tooltip text={
              qcBlock && !isAdmin ? 'QC chưa pass — không được Xuất xưởng. Sửa lỗi critical trước.'
              : qcBlock && isAdmin ? 'Admin: Bỏ qua QC và approve tập này (Force). Chỉ dùng khi khẩn cấp.'
              : 'Xuất xưởng tập này — đã qua QC, chuyển sang trạng thái Approved.'
            } position='top' maxWidth={280}>
              <button
                onClick={() => { if (qcBlock && isAdmin) { setConfirmForce(true) } else { setShowApprove(p => !p) } }}
                disabled={qcBlock && !isAdmin}
                className={`text-xs inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold transition-colors
                  ${qcBlock && !isAdmin ? 'opacity-40 cursor-not-allowed bg-gray-800 text-gray-500'
                    : qcBlock && isAdmin ? 'bg-orange-500/20 text-orange-400 hover:bg-orange-500/30 border border-orange-500/30'
                    : BTN_PRIMARY + ' py-1.5 text-xs'
                  }`}
              >
                {qcBlock && !isAdmin ? <><Shield size={12} /> QC Failed — Bị chặn</>
                  : qcBlock && isAdmin ? <><AlertTriangle size={12} /> Force Approve (Admin)</>
                  : <><CheckCircle2 size={12} /> Xuất xưởng</>
                }
              </button>
            </Tooltip>

            <AnimatePresence>
              {showApprove && !qcBlock && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                  className='w-full flex gap-2 overflow-hidden'>
                  <Tooltip text='Ghi chú duyệt (tùy chọn).' position='top' maxWidth={220}>
                    <input className={INPUT + ' text-xs'} placeholder='Ghi chú (tùy chọn)…'
                      value={notes} onChange={e => setNotes(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleApprove(false)} />
                  </Tooltip>
                  <Tooltip text='Xác nhận Xuất xưởng.' position='top'>
                    <button onClick={() => handleApprove(false)} disabled={approving}
                      className={BTN_PRIMARY + ' text-xs py-1.5 whitespace-nowrap'}>
                      {approving ? <Loader2 size={11} className='animate-spin' /> : <Send size={11} />}
                      {approving ? 'Đang…' : 'Xác nhận'}
                    </button>
                  </Tooltip>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}

        {ep.status === 'approved' && isAdmin && (
          <Tooltip text='Đánh dấu tập này đã được đăng lên nền tảng.' position='top' maxWidth={220}>
            <button onClick={() => setConfirmPublish(true)}
              className='text-xs inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/15 text-emerald-400 rounded-xl hover:bg-emerald-500/25 transition-colors font-semibold border border-emerald-500/30'>
              Đánh dấu Đã đăng
            </button>
          </Tooltip>
        )}
      </div>

      {latestJob && (
        <div className='text-xs border-t border-gray-800 pt-2'>
          <div className='flex items-center justify-between'>
            <span className='text-gray-500'>Job #{latestJob.id} ({latestJob.job_type})</span>
            <span className={`font-semibold ${
              latestJob.status === 'running' ? 'text-yellow-400 animate-pulse'
              : latestJob.status === 'done' ? 'text-emerald-400'
              : latestJob.status === 'failed' ? 'text-red-400'
              : 'text-gray-500'
            }`}>
              {latestJob.status === 'running' ? `Đang chạy (${latestJob.progress}%)` : latestJob.status}
            </span>
          </div>
          {latestJob.status === 'running' && (
            <div className='w-full h-1.5 bg-gray-800 rounded-full mt-2 overflow-hidden'>
              <motion.div animate={{ width: `${latestJob.progress}%` }} transition={{ duration: 0.5 }}
                className='h-full bg-gradient-to-r from-violet-500 to-cyan-500 rounded-full' />
            </div>
          )}
          {latestJob.error_msg && (
            <p className='text-red-400 mt-1 text-[11px]'><AlertCircle size={10} className='inline mr-1' />{latestJob.error_msg}</p>
          )}
        </div>
      )}

      {ep.review_notes && (
        <p className='text-xs text-gray-500 italic border-t border-gray-800 pt-2'>Ghi chú: {ep.review_notes}</p>
      )}

      <AnimatePresence>
        {confirmPublish && (
          <ConfirmModal
            title='Đánh dấu Đã đăng?'
            message={`Tập "${ep.title || ep.episode_number}" sẽ chuyển sang trạng thái Published.`}
            onConfirm={() => { setConfirmPublish(false); onPublish(ep.id) }}
            onCancel={() => setConfirmPublish(false)}
            confirmLabel='Đã đăng'
            danger={false}
          />
        )}
        {confirmForce && (
          <ConfirmModal
            title='Force Approve — Bỏ qua QC?'
            message='Tập này chưa pass QC. Bạn đang dùng quyền Admin để bỏ qua. Thao tác này sẽ được ghi nhận. Tiếp tục?'
            onConfirm={() => handleApprove(true)}
            onCancel={() => setConfirmForce(false)}
            confirmLabel='Force Approve'
            danger={true}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Staff Report Panel ───────────────────────────────────────────────────────
function StaffReportPanel() {
  const [report, setReport]   = useState(null)
  const [loading, setLoading] = useState(false)
  const [days, setDays]       = useState(30)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await productionApi.staffReport(days)
      setReport(r.data)
    } catch { toast.error('Không thể tải báo cáo') } finally { setLoading(false) }
  }, [days])

  useEffect(() => { load() }, [load])

  return (
    <div className='flex flex-col gap-4'>
      <div className='flex items-center gap-2 flex-wrap'>
        <p className='text-sm text-gray-400'>Kỳ báo cáo:</p>
        {[7, 14, 30, 90].map(d => (
          <Tooltip key={d} text={`Xem báo cáo ${d} ngày gần nhất.`} position='bottom' maxWidth={180}>
            <button onClick={() => setDays(d)}
              className={`text-xs px-3 py-1.5 rounded-xl font-medium transition-colors ${days === d ? 'bg-violet-600 text-white' : BTN_GHOST}`}>
              {d} ngày
            </button>
          </Tooltip>
        ))}
        <Tooltip text='Tải lại báo cáo.' position='bottom'>
          <button onClick={load} className={ICON_BTN + ' ml-auto'}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
      </div>

      {loading ? (
        <p className='text-xs text-gray-500 animate-pulse py-8 text-center'>Đang tải dữ liệu nhân viên…</p>
      ) : !report ? null : report.staff.length === 0 ? (
        <div className='text-center py-16 text-gray-500'>
          <Users size={40} className='mx-auto mb-3 opacity-30' />
          <p className='text-sm'>{report.note || `Chưa có tập nào được duyệt trong ${days} ngày`}</p>
        </div>
      ) : (
        <div className='space-y-4'>
          <p className='text-xs text-gray-500'>{report.total_episodes_reviewed} tập được duyệt trong {days} ngày qua</p>
          {report.staff.map(s => (
            <div key={s.reviewer_id} className={CARD + ' space-y-3'}>
              <div className='flex items-start justify-between'>
                <div>
                  <p className='font-bold text-white'>{s.full_name || s.username}</p>
                  <p className='text-xs text-gray-500'>@{s.username} · {s.episodes_approved} tập duyệt</p>
                </div>
                <div className='text-right'>
                  {s.avg_views != null && (
                    <p className='text-sm font-bold text-emerald-400'>{(s.avg_views/1e6).toFixed(2)}M avg views</p>
                  )}
                  {s.avg_retention_3s != null && (
                    <p className='text-xs text-gray-500'>Hook retention: {s.avg_retention_3s.toFixed(1)}%</p>
                  )}
                </div>
              </div>
              {s.patterns.length > 0 && (
                <div className='space-y-1'>
                  {s.patterns.map((p, i) => (
                    <Tooltip key={i} text='Pattern lỗi được phát hiện từ dữ liệu duyệt.' position='right' maxWidth={240}>
                      <div className={`text-xs flex items-center gap-1.5 cursor-default ${p.severity === 'critical' ? 'text-red-400' : 'text-yellow-400'}`}>
                        <AlertTriangle size={10} className='flex-shrink-0' /> {p.message}
                      </div>
                    </Tooltip>
                  ))}
                </div>
              )}
              {s.patterns.length === 0 && s.episodes_with_data > 0 && (
                <p className='text-xs text-emerald-400 flex items-center gap-1'><CheckCircle size={10} /> Không phát hiện pattern lỗi</p>
              )}
              <div className='space-y-1 max-h-32 overflow-y-auto'>
                {s.episodes.slice(0, 5).map(e => (
                  <div key={e.episode_id} className='flex items-center justify-between text-xs'>
                    <span className='text-gray-500'>Tập {e.episode_number} — {e.title?.slice(0, 25) || '(chưa đặt tên)'}</span>
                    <div className='flex items-center gap-2'>
                      {e.forced && <span className='text-orange-400 text-[10px]'>FORCE</span>}
                      {e.views != null
                        ? <span className={`font-semibold ${e.views >= 500_000 ? 'text-emerald-400' : e.views >= 100_000 ? 'text-yellow-400' : 'text-red-400'}`}>
                            {e.views >= 1_000_000 ? `${(e.views/1e6).toFixed(1)}M` : `${Math.round(e.views/1000)}K`}
                          </span>
                        : <span className='text-gray-600 text-[10px]'>Chưa có data</span>
                      }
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
  const { user }                               = useAuth()
  const [universes, setUniverses]              = useState([])
  const [selectedUniverse, setSelectedUniverse] = useState('')
  const [episodes, setEpisodes]                = useState([])
  const [statusFilter, setStatusFilter]        = useState('rough_cut')
  const [loading, setLoading]                  = useState(false)
  const [tab, setTab]                          = useState('queue')

  useEffect(() => {
    universeApi.listUniverses().then(r => setUniverses(r.data ?? [])).catch(() => {})
  }, [])

  const isAdmin = user?.role === 'admin'

  const loadEpisodes = useCallback(async () => {
    setLoading(true)
    try {
      const params = { limit: 30 }
      if (selectedUniverse) params.universe_id = parseInt(selectedUniverse)
      if (statusFilter)     params.status      = statusFilter
      const r = await orchestratorApi.listEpisodes(params)
      setEpisodes(r.data?.items ?? [])
    } catch { toast.error('Không thể tải dữ liệu') } finally { setLoading(false) }
  }, [selectedUniverse, statusFilter])

  useEffect(() => { loadEpisodes() }, [loadEpisodes])

  const handleStartPipeline = async (episodeId) => {
    try {
      await productionApi.startPipeline(episodeId, { skip_assets: false })
      toast.success('Pipeline đã được khởi động (chạy nền)')
      setTimeout(loadEpisodes, 3000)
    } catch (e) { toast.error(e?.response?.data?.detail || 'Không thể khởi động pipeline') }
  }

  const handleApprove = async (episodeId, notes, force = false) => {
    try {
      await productionApi.approveEpisode(episodeId, { review_notes: notes || undefined, force })
      toast.success('Đã xuất xưởng!')
      loadEpisodes()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Không thể approve') }
  }

  const handlePublish = async (episodeId) => {
    try {
      await productionApi.publishEpisode(episodeId)
      toast.success('Đã đánh dấu Đã đăng!')
      loadEpisodes()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Không thể publish') }
  }

  const STATUS_FILTERS = [
    { value: '',           label: 'Tất cả'    },
    { value: 'scripted',   label: 'Chờ dựng'  },
    { value: 'assembling', label: 'Đang dựng' },
    { value: 'rough_cut',  label: 'Chờ duyệt' },
    { value: 'approved',   label: 'Đã duyệt'  },
    { value: 'published',  label: 'Đã đăng'   },
  ]

  return (
    <div className='flex-1 flex flex-col overflow-hidden bg-gray-950'>
      {/* Header */}
      <div className='flex items-center justify-between px-6 py-4 border-b border-gray-800 flex-shrink-0'>
        <div className='flex items-center gap-3'>
          <div className='w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center'>
            <Clapperboard size={18} className='text-violet-400' />
          </div>
          <div>
            <h1 className='text-lg font-bold text-white'>Nhà Máy Lắp Ráp</h1>
            <p className='text-xs text-gray-500'>Kiểm soát đầu ra 5 bước — máy tự kiểm trước, người chỉ duyệt sai biệt</p>
          </div>
        </div>
        <div className='flex items-center gap-2'>
          <Tooltip text='Lọc theo vũ trụ nội dung.' position='bottom' maxWidth={200}>
            <select className={`${SELECT} max-w-[180px]`} value={selectedUniverse} onChange={e => setSelectedUniverse(e.target.value)}>
              <option value=''>Tất cả vũ trụ</option>
              {(universes ?? []).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </Tooltip>
          <Tooltip text='Làm mới danh sách tập.' position='bottom'>
            <button onClick={loadEpisodes} className={ICON_BTN}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Tabs */}
      <div className='flex gap-0 px-6 pt-3 border-b border-gray-800 flex-shrink-0'>
        {[
          { key: 'queue',  label: 'Hàng chờ kiểm duyệt', icon: ClipboardCheck },
          ...(isAdmin ? [{ key: 'report', label: 'Báo cáo nhân viên', icon: BarChart2 }] : []),
        ].map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`text-xs px-4 py-2.5 flex items-center gap-1.5 font-medium transition-colors border-b-2 -mb-px
              ${tab === key ? 'border-violet-500 text-violet-400' : 'border-transparent text-gray-500 hover:text-white'}`}>
            <Icon size={12} /> {label}
          </button>
        ))}
      </div>

      <div className='flex-1 overflow-y-auto p-6'>
        {tab === 'queue' && (
          <>
            <div className='rounded-xl bg-purple-500/5 border border-purple-500/20 p-3 mb-4 text-xs text-purple-300 flex items-start gap-2'>
              <Shield size={13} className='flex-shrink-0 mt-0.5 text-purple-400' />
              <span>
                <strong>Quyền nhân viên:</strong> Chỉ được thêm transition giữa cảnh, sửa lỗi chính tả text overlay, điều chỉnh màu nhẹ, bấm Xuất xưởng.
                Không được thay đổi thời lượng, xóa cảnh, thay audio gốc, sửa cấu trúc timeline.
              </span>
            </div>

            <div className='flex gap-1.5 flex-wrap mb-4'>
              {STATUS_FILTERS.map(f => (
                <Tooltip key={f.value} text={`Lọc: ${f.label}`} position='bottom' maxWidth={140}>
                  <button onClick={() => setStatusFilter(f.value)}
                    className={`text-xs px-3 py-1.5 rounded-xl font-medium transition-colors ${statusFilter === f.value ? 'bg-violet-600 text-white shadow' : BTN_GHOST}`}>
                    {f.label}
                  </button>
                </Tooltip>
              ))}
            </div>

            {loading ? (
              <div className='grid grid-cols-1 lg:grid-cols-2 gap-4'>
                {[1,2,3,4].map(i => (
                  <div key={i} className={CARD + ' animate-pulse space-y-3'}>
                    <div className='h-4 bg-gray-800 rounded-lg w-1/4' />
                    <div className='h-5 bg-gray-800 rounded-lg w-2/3' />
                    <div className='h-3 bg-gray-800 rounded-lg w-full' />
                    <div className='h-10 bg-gray-800 rounded-xl w-full' />
                  </div>
                ))}
              </div>
            ) : (
              <div className='grid grid-cols-1 lg:grid-cols-2 gap-4'>
                {episodes.map(ep => (
                  <EpisodeProductionCard key={ep.id} ep={ep} isAdmin={isAdmin}
                    onStartPipeline={handleStartPipeline}
                    onApprove={handleApprove}
                    onPublish={handlePublish}
                  />
                ))}
                {episodes.length === 0 && (
                  <div className='col-span-2 text-center py-20 text-gray-500'>
                    <Clapperboard size={48} className='mx-auto mb-4 opacity-20' />
                    <p className='text-sm mb-1'>Không có tập nào trong trạng thái
                      <strong className='text-gray-300'> {STATUS_FILTERS.find(f => f.value === statusFilter)?.label || 'tất cả'}</strong>
                    </p>
                    <p className='text-xs text-gray-600'>Thay đổi bộ lọc hoặc kiểm tra Universe khác</p>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {tab === 'report' && isAdmin && <StaffReportPanel />}
      </div>
    </div>
  )
}
"""

pathlib.Path(r'c:\\Users\\HIEU\\Desktop\\NOVIVO GENESIS\\frontend\\src\\pages\\ProductionPage.jsx').write_text(NEW, encoding='utf-8')
print('Done', len(NEW.splitlines()), 'lines')
