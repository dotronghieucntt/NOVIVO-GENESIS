import pathlib

NEW = """\
/**
 * Knowledge Graph — System Self-Map (Module 7)
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Network, CheckCircle, AlertTriangle, XCircle, RefreshCw,
  ChevronDown, ChevronRight, Shield, BookOpen,
  Clock, Users, Zap, Film, Dna, ArrowRight, Satellite,
} from 'lucide-react'
import { graphApi } from '@/lib/api'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'

// ─── Tokens ───────────────────────────────────────────────────────────────────
const BTN_PRIMARY = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'
const BTN_GHOST   = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all disabled:opacity-40'
const ICON_BTN    = 'p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-colors disabled:opacity-40'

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

// ─── Module meta ──────────────────────────────────────────────────────────────
const MODULE_META = {
  quy_tac:        { label: 'Quy Tắc',            icon: Shield,    path: '/admin',     color: 'text-yellow-400' },
  thu_vien:       { label: 'Thư Viện',            icon: BookOpen,  path: '/universe',  color: 'text-blue-400'   },
  dong_thoi_gian: { label: 'Dòng Thời Gian',      icon: Clock,     path: '/universe',  color: 'text-orange-400' },
  xa_hoi:         { label: 'Xã Hội Vạn Vật',      icon: Users,     path: '/universe',  color: 'text-green-400'  },
  nhan_vat:       { label: 'Nhân Vật',            icon: Users,     path: '/universe',  color: 'text-purple-400' },
  cong_nghe_loi:  { label: 'Công Nghệ Lõi',       icon: Dna,       path: '/formula',   color: 'text-violet-400' },
  ky_xao:         { label: 'Kỹ Xảo',              icon: Film,      path: '/technique', color: 'text-pink-400'   },
  platform:       { label: 'Thuật Toán Nền Tảng', icon: Satellite, path: '/platform',  color: 'text-cyan-400'   },
}

const STATUS_CONFIG = {
  ok:      { icon: CheckCircle,   color: 'text-green-400',  bg: 'bg-green-500/10',  label: 'OK' },
  warning: { icon: AlertTriangle, color: 'text-yellow-400', bg: 'bg-yellow-500/10', label: 'Cảnh báo' },
  blocker: { icon: XCircle,       color: 'text-red-400',    bg: 'bg-red-500/10',    label: 'Blocker' },
}

const READY_CONFIG = {
  ready:   { label: 'Sẵn sàng', color: 'text-green-400',  border: 'border-green-500/20',  bg: 'bg-green-500/5' },
  warning: { label: 'Cảnh báo', color: 'text-yellow-400', border: 'border-yellow-500/20', bg: 'bg-yellow-500/5' },
  blocked: { label: 'Bị chặn',  color: 'text-red-400',    border: 'border-red-500/20',    bg: 'bg-red-500/5' },
}

// ─── UniverseHealthCard ───────────────────────────────────────────────────────
function UniverseHealthCard({ report }) {
  const [expanded, setExpanded] = useState(report.readiness !== 'ready')
  const navigate = useNavigate()
  const ready = READY_CONFIG[report.readiness] || READY_CONFIG.ready

  const okCount      = report.ok_count || 0
  const warningCount = report.warning_count || 0
  const blockerCount = report.blocker_count || 0
  const totalChecks  = okCount + warningCount + blockerCount
  const progressPct  = totalChecks > 0 ? Math.round((okCount / totalChecks) * 100) : 0

  return (
    <motion.div layout className={`rounded-xl border ${ready.border} ${ready.bg} p-4`}>
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <Tooltip text={`Trạng thái vũ trụ: ${ready.label}`} position='right' maxWidth={180}>
              <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${ready.border} ${ready.color} cursor-default`}>
                {report.readiness === 'blocked' ? '🔴' : report.readiness === 'warning' ? '🟡' : '🟢'} {ready.label}
              </span>
            </Tooltip>
            {report.episode_count > 0 && (
              <span className="text-[10px] text-gray-500">{report.episode_count} tập đã tạo</span>
            )}
          </div>
          <h3 className="font-bold text-white">{report.universe_name}</h3>
          <p className="text-xs text-gray-400">{report.genre || 'Thể loại chưa xác định'}</p>
        </div>

        <div className="flex-shrink-0 flex flex-col items-end gap-1">
          <div className="text-right">
            <span className={`text-2xl font-black ${ready.color}`}>{progressPct}%</span>
            <p className="text-[10px] text-gray-500">hoàn thiện</p>
          </div>
          <div className="flex gap-1 text-[10px]">
            {blockerCount > 0 && <span className="text-red-400">{blockerCount} blocker</span>}
            {warningCount > 0 && <span className="text-yellow-400">{warningCount} warning</span>}
            {blockerCount === 0 && warningCount === 0 && <span className="text-green-400">all good</span>}
          </div>
        </div>

        <Tooltip text={expanded ? 'Thu gọn chi tiết' : 'Xem chi tiết các lỗi/cảnh báo của vũ trụ này.'} position='left' maxWidth={200}>
          <button onClick={() => setExpanded(p => !p)} className={ICON_BTN + ' flex-shrink-0'}>
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        </Tooltip>
      </div>

      {/* Progress bar */}
      <div className="mt-3 h-1.5 bg-gray-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            report.readiness === 'blocked' ? 'bg-red-500' :
            report.readiness === 'warning' ? 'bg-yellow-400' : 'bg-green-400'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Module grid */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {(report.checks || []).map((check, i) => {
          const meta    = MODULE_META[check.module] || {}
          const cfg     = STATUS_CONFIG[check.status] || STATUS_CONFIG.ok
          const Icon    = meta.icon || Zap
          const CfgIcon = cfg.icon
          return (
            <Tooltip key={i} text={`${meta.label || check.label}: ${cfg.label}`} position='top' maxWidth={160}>
              <div className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${cfg.bg} cursor-default`}>
                <Icon size={9} className={meta.color || 'text-gray-400'} />
                <span className={cfg.color}>{meta.label || check.label}</span>
                <CfgIcon size={8} className={cfg.color} />
              </div>
            </Tooltip>
          )
        })}
      </div>

      {/* Expanded detail */}
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-3 pt-3 border-t border-gray-800 flex flex-col gap-2">
              {(report.checks || []).filter(c => c.status !== 'ok').map((check, i) => {
                const meta    = MODULE_META[check.module] || {}
                const cfg     = STATUS_CONFIG[check.status] || STATUS_CONFIG.ok
                const CfgIcon = cfg.icon
                return (
                  <div key={i} className={`rounded-lg p-2.5 ${cfg.bg} flex gap-2.5 items-start`}>
                    <CfgIcon size={13} className={`${cfg.color} flex-shrink-0 mt-0.5`} />
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs font-bold ${cfg.color}`}>{check.label}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{check.detail}</p>
                      {check.action && (
                        <Tooltip text={`Đi đến trang: ${meta.label}`} position='bottom' maxWidth={180}>
                          <button
                            onClick={() => navigate(meta.path || '/')}
                            className="mt-1.5 text-[11px] text-violet-400 hover:text-violet-300 flex items-center gap-1"
                          >
                            <ArrowRight size={10} /> {check.action}
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  </div>
                )
              })}
              {report.checks?.every(c => c.status === 'ok') && (
                <p className="text-xs text-green-400 text-center py-2">
                  ✅ Tất cả module đầy đủ — Orchestrator có thể chạy tự do
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function GraphPage() {
  const [overview, setOverview] = useState(null)
  const [loading,  setLoading]  = useState(true)
  const navigate = useNavigate()

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const r = await graphApi.overview()
      setOverview(r.data)
    } catch { toast.error('Không thể tải Knowledge Graph') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { reload() }, [reload])

  const blocked = overview?.universes?.filter(u => u.readiness === 'blocked') || []
  const warning = overview?.universes?.filter(u => u.readiness === 'warning') || []
  const readyUs = overview?.universes?.filter(u => u.readiness === 'ready')   || []

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-gray-950">
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-800 flex-shrink-0">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center">
              <Network size={18} className="text-violet-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white flex items-center gap-2">
                Knowledge Graph
              </h1>
              <p className="text-xs text-gray-400 mt-0.5">
                Bản đồ hệ thống tự vẽ — tự phát hiện lỗ hổng — tự báo cáo còn thiếu gì
              </p>
            </div>
          </div>
          <Tooltip text="Làm mới Knowledge Graph." position="bottom" maxWidth={180}>
            <button onClick={reload} className={ICON_BTN}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>

        {/* Global stats banner */}
        {overview && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'Bị chặn',    val: overview.blocked,         color: 'text-red-400',    icon: XCircle },
              { label: 'Cảnh báo',   val: overview.warning,         color: 'text-yellow-400', icon: AlertTriangle },
              { label: 'Sẵn sàng',   val: overview.ready,           color: 'text-green-400',  icon: CheckCircle },
              { label: 'Vũ trụ',     val: overview.total_universes, color: 'text-white',      icon: Network },
            ].map(s => {
              const Icon = s.icon
              return (
                <div key={s.label} className="rounded-xl bg-gray-900 border border-gray-800 p-3 flex items-center gap-3">
                  <Icon size={20} className={s.color} />
                  <div>
                    <p className={`text-2xl font-black ${s.color}`}>{s.val}</p>
                    <p className="text-[10px] text-gray-500">{s.label}</p>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Global module counts */}
        {overview?.global && (
          <div className="mt-3 flex gap-3 text-xs text-gray-400">
            <span className="text-yellow-400 flex items-center gap-1"><Shield size={10} /> {overview.global.rules} luật</span>
            <span className="text-violet-400 flex items-center gap-1"><Dna size={10} /> {overview.global.formulas} công thức</span>
            <span className="text-purple-400 flex items-center gap-1"><Film size={10} /> {overview.global.techniques} kỹ xảo</span>
          </div>
        )}
      </div>

      {/* Universe list */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <p className="text-xs text-gray-500 text-center py-16 animate-pulse">Đang quét hệ thống…</p>
        ) : !overview || overview.total_universes === 0 ? (
          <div className="text-center py-20 text-gray-500">
            <Network size={48} className="mx-auto mb-4 opacity-20" />
            <p className="font-semibold text-gray-300">Chưa có vũ trụ nào.</p>
            <p className="text-xs mt-1">Vào Tàng Kinh Các để tạo vũ trụ đầu tiên.</p>
            <Tooltip text="Đi tới trang Tàng Kinh Các để tạo vũ trụ." position="bottom" maxWidth={220}>
              <button onClick={() => navigate('/universe')} className={BTN_PRIMARY + ' mt-4 text-xs'}>
                Tạo vũ trụ đầu tiên →
              </button>
            </Tooltip>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {blocked.length > 0 && (
              <div>
                <p className="text-xs font-bold text-red-400 mb-2 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse inline-block" />
                  BỊ CHẶN ({blocked.length}) — Orchestrator không thể chạy
                </p>
                <div className="flex flex-col gap-3">
                  {blocked.map(u => <UniverseHealthCard key={u.universe_id} report={u} />)}
                </div>
              </div>
            )}

            {warning.length > 0 && (
              <div>
                <p className="text-xs font-bold text-yellow-400 mb-2 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-yellow-400 inline-block" />
                  CẢNH BÁO ({warning.length}) — Có thể chạy nhưng thiếu data
                </p>
                <div className="flex flex-col gap-3">
                  {warning.map(u => <UniverseHealthCard key={u.universe_id} report={u} />)}
                </div>
              </div>
            )}

            {readyUs.length > 0 && (
              <div>
                <p className="text-xs font-bold text-green-400 mb-2 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-green-400 inline-block" />
                  SẴN SÀNG ({readyUs.length}) — Đầy đủ module
                </p>
                <div className="flex flex-col gap-3">
                  {readyUs.map(u => <UniverseHealthCard key={u.universe_id} report={u} />)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
"""

pathlib.Path(r'c:\\Users\\HIEU\\Desktop\\NOVIVO GENESIS\\frontend\\src\\pages\\GraphPage.jsx').write_text(NEW, encoding='utf-8')
print('Done', len(NEW.splitlines()), 'lines')
