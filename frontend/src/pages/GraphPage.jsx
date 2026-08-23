/**
 * Knowledge Graph — System Self-Map (Module 7)
 * PhD-level professional rewrite — bản đồ hệ thống tự vẽ, tự phát hiện lỗ hổng.
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Network, CheckCircle, AlertTriangle, XCircle, RefreshCw,
  ChevronDown, ChevronRight, Shield, BookOpen,
  Clock, Users, Zap, Film, Dna, ArrowRight, Satellite,
  Map, Activity, Loader2, Eye, Info, Target,
  BarChart2, Cpu, X, GitBranch, Database, Layers, Radio,
} from 'lucide-react'
import { graphApi } from '@/lib/api'
import { asArray, asObject } from '@/lib/normalize'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { BTN_PRIMARY, BTN_GHOST, ICON_BTN } from '@/lib/uiTokens'

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── Module meta (icons, paths, colors) ───────────────────────────────────────
const MODULE_META = {
  quy_tac:        { label: 'Quy Tắc',            icon: Shield,    path: '/admin',      color: 'text-yellow-400',  bg: 'bg-yellow-500/10', border: 'border-yellow-500/30'  },
  thu_vien:       { label: 'Thư Viện',            icon: BookOpen,  path: '/universe',   color: 'text-blue-400',    bg: 'bg-blue-500/10',   border: 'border-blue-500/30'    },
  dong_thoi_gian: { label: 'Dòng Thời Gian',      icon: Clock,     path: '/universe',   color: 'text-orange-400',  bg: 'bg-orange-500/10', border: 'border-orange-500/30'  },
  xa_hoi:         { label: 'Xã Hội Vạn Vật',      icon: Users,     path: '/universe',   color: 'text-green-400',   bg: 'bg-green-500/10',  border: 'border-green-500/30'   },
  nhan_vat:       { label: 'Nhân Vật',            icon: Users,     path: '/universe',   color: 'text-purple-400',  bg: 'bg-purple-500/10', border: 'border-purple-500/30'  },
  cong_nghe_loi:  { label: 'Công Nghệ Lõi',       icon: Dna,       path: '/formula',    color: 'text-violet-400',  bg: 'bg-violet-500/10', border: 'border-violet-500/30'  },
  ky_xao:         { label: 'Kỹ Xảo',              icon: Film,      path: '/technique',  color: 'text-pink-400',    bg: 'bg-pink-500/10',   border: 'border-pink-500/30'    },
  platform:       { label: 'Thuật Toán Nền Tảng', icon: Satellite, path: '/platform',   color: 'text-cyan-400',    bg: 'bg-cyan-500/10',   border: 'border-cyan-500/30'    },
}

const STATUS_CONFIG = {
  ok:      { icon: CheckCircle,   color: 'text-green-400',  bg: 'bg-green-500/10',  border: 'border-green-500/30',  label: 'OK'       },
  warning: { icon: AlertTriangle, color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/30', label: 'Cảnh báo' },
  blocker: { icon: XCircle,       color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/30',    label: 'Blocker'  },
}

const READY_CONFIG = {
  ready:   { label: 'Sẵn sàng',   color: 'text-green-400',  border: 'border-green-500/30',  bg: 'bg-green-500/5',  dot: 'bg-green-400',  gradFrom: 'from-green-500/10' },
  warning: { label: 'Cảnh báo',   color: 'text-yellow-400', border: 'border-yellow-500/30', bg: 'bg-yellow-500/5', dot: 'bg-yellow-400', gradFrom: 'from-yellow-500/10' },
  blocked: { label: 'Bị chặn',    color: 'text-red-400',    border: 'border-red-500/30',    bg: 'bg-red-500/5',    dot: 'bg-red-400',    gradFrom: 'from-red-500/10' },
}

const TABS = [
  { id: 'health', label: 'Sức Khỏe Hệ Thống', icon: Activity },
  { id: 'map',    label: 'Bản Đồ Module',       icon: Map      },
]

// ─── Universe Detail Modal ─────────────────────────────────────────────────────
function UniverseDetailModal({ report, onClose }) {
  const navigate = useNavigate()
  const [orchestratorResult, setOrchestratorResult] = useState(null)
  const [checking, setChecking] = useState(false)
  const ready = READY_CONFIG[report.readiness] || READY_CONFIG.ready

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const checkOrchestrator = async () => {
    setChecking(true)
    setOrchestratorResult(null)
    try {
      const r = await graphApi.checkReady(report.universe_id)
      setOrchestratorResult(r.data)
      if (r.data.ready) {
        toast.success('Orchestrator sẵn sàng chạy!')
      } else {
        toast.error(`Orchestrator bị chặn — ${r.data.blockers?.length || 0} điều kiện chưa đáp ứng`)
      }
    } catch {
      toast.error('Không thể kiểm tra Orchestrator')
    }
    setChecking(false)
  }

  const okCount      = report.ok_count || 0
  const warningCount = report.warning_count || 0
  const blockerCount = report.blocker_count || 0
  const totalChecks  = okCount + warningCount + blockerCount
  const progressPct  = totalChecks > 0 ? Math.round((okCount / totalChecks) * 100) : 0

  // Ordered fix steps — blockers first, then warnings
  const fixSteps = (report.checks || [])
    .filter(c => c.status !== 'ok')
    .sort((a, b) => {
      const order = { blocker: 0, warning: 1, ok: 2 }
      return order[a.status] - order[b.status]
    })

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 16 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-sm sm:max-w-md md:max-w-lg lg:max-w-2xl max-h-[90vh] flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-gray-800 flex-shrink-0">
          <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
            <div className={`w-10 h-10 rounded-xl ${ready.bg} border ${ready.border} flex items-center justify-center flex-shrink-0`}>
              <Network size={18} className={ready.color} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-0.5 flex-wrap">
                <h2 className="text-sm font-bold text-white truncate">{report.universe_name}</h2>
                <span className={`text-xs px-2 py-0.5 rounded-full border ${ready.border} ${ready.color} font-semibold`}>
                  {report.readiness === 'blocked' ? '🔴' : report.readiness === 'warning' ? '🟡' : '🟢'} {ready.label}
                </span>
              </div>
              <p className="text-xs text-gray-400">{report.genre || 'Thể loại chưa xác định'} • {report.episode_count} tập đã tạo</p>
            </div>
            <button onClick={onClose} className={`${ICON_BTN} min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0`}><X size={16} /></button>
          </div>

          {/* Progress */}
          <div className="mt-4 flex items-center gap-2 sm:gap-3 md:gap-4">
            <div className="flex-1">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-gray-400">Tiến độ hoàn thiện</span>
                <span className={`font-bold ${ready.color}`}>{progressPct}%</span>
              </div>
              <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }} animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.6, ease: 'easeOut' }}
                  className={`h-full rounded-full ${
                    report.readiness === 'blocked' ? 'bg-gradient-to-r from-red-600 to-red-400' :
                    report.readiness === 'warning' ? 'bg-gradient-to-r from-yellow-600 to-yellow-400' :
                    'bg-gradient-to-r from-green-600 to-green-400'
                  }`}
                />
              </div>
            </div>
            <div className="flex gap-3 text-xs">
              <span className="text-green-400 font-medium">{okCount} OK</span>
              {warningCount > 0 && <span className="text-yellow-400 font-medium">{warningCount} ⚠</span>}
              {blockerCount > 0 && <span className="text-red-400 font-medium">{blockerCount} 🔴</span>}
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-2 sm:space-y-3 md:space-y-4">
          {/* Guided Fix Plan */}
          {fixSteps.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Target size={12} /> Kế Hoạch Sửa ({fixSteps.length} vấn đề)
              </p>
              <div className="space-y-2 sm:space-y-3 md:space-y-4">
                {fixSteps.map((check, idx) => {
                  const meta    = MODULE_META[check.module] || {}
                  const cfg     = STATUS_CONFIG[check.status] || STATUS_CONFIG.ok
                  const CfgIcon = cfg.icon
                  const Icon    = meta.icon || Zap
                  return (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.05 }}
                      className={`rounded-xl p-3 ${cfg.bg} border ${cfg.border} flex gap-3 items-start`}
                    >
                      <div className="flex-shrink-0 w-6 h-6 rounded-full bg-gray-900 border border-gray-700 flex items-center justify-center text-xs font-bold text-gray-400">
                        {idx + 1}
                      </div>
                      <CfgIcon size={14} className={`${cfg.color} flex-shrink-0 mt-0.5`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <Icon size={11} className={meta.color || 'text-gray-400'} />
                          <p className={`text-xs font-bold ${cfg.color}`}>{check.label}</p>
                          <span className={`text-xs px-1.5 py-0 rounded-full border ${cfg.border} ${cfg.color}`}>
                            {cfg.label}
                          </span>
                        </div>
                        <p className="text-xs text-gray-400 mb-1.5">{check.detail}</p>
                        {check.action && (
                          <Tooltip text={`Nhấn để đi đến trang ${meta.label || check.label} và sửa.`} position="bottom" maxWidth={220}>
                            <button
                              onClick={() => { navigate(meta.path || '/'); onClose() }}
                              className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1 font-medium py-2"
                            >
                              <ArrowRight size={10} className="shrink-0" /> {check.action}
                            </button>
                          </Tooltip>
                        )}
                      </div>
                    </motion.div>
                  )
                })}
              </div>
            </div>
          )}

          {/* All checks */}
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <BarChart2 size={12} /> Tất Cả Kiểm Tra ({totalChecks})
            </p>
            <div className="space-y-1.5">
              {(report.checks || []).map((check, idx) => {
                const meta    = MODULE_META[check.module] || {}
                const cfg     = STATUS_CONFIG[check.status] || STATUS_CONFIG.ok
                const CfgIcon = cfg.icon
                const Icon    = meta.icon || Zap
                return (
                  <div key={idx} className={`rounded-lg px-3 py-2 flex items-center gap-2.5 border ${cfg.border} ${cfg.bg}`}>
                    <Icon size={12} className={`${meta.color || 'text-gray-400'} flex-shrink-0`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-gray-200 truncate">{check.label}</p>
                      <p className="text-xs text-gray-500 truncate">{check.detail}</p>
                    </div>
                    <Tooltip text={`Trạng thái: ${cfg.label}`} position="left" maxWidth={150}>
                      <CfgIcon size={13} className={`${cfg.color} flex-shrink-0`} />
                    </Tooltip>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Orchestrator Check Result */}
          {orchestratorResult && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <div className={`rounded-xl p-3 sm:p-4 md:p-5 border ${orchestratorResult.ready ? 'bg-green-500/10 border-green-500/30' : 'bg-red-500/10 border-red-500/30'}`}>
                <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-2">
                  {orchestratorResult.ready
                    ? <CheckCircle size={15} className="text-green-400" />
                    : <XCircle size={15} className="text-red-400" />}
                  <p className={`text-sm font-bold ${orchestratorResult.ready ? 'text-green-400' : 'text-red-400'}`}>
                    Orchestrator: {orchestratorResult.ready ? 'Sẵn sàng chạy!' : 'Chưa đủ điều kiện'}
                  </p>
                </div>
                {!orchestratorResult.ready && asArray(orchestratorResult.blockers).map((b, i) => (
                  <p key={i} className="text-xs text-red-300 mt-1">• {b.label}: {b.detail}</p>
                ))}
                {asArray(orchestratorResult.warnings).map((w, i) => (
                  <p key={i} className="text-xs text-yellow-300 mt-1">⚠ {w.label}: {w.detail}</p>
                ))}
              </div>
            </motion.div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 py-4 border-t border-gray-800 flex-shrink-0 flex flex-col sm:flex-row gap-2 sm:gap-3 md:gap-4">
          <button onClick={onClose} className={`${BTN_GHOST} w-full sm:w-auto sm:shrink-0`}>Đóng</button>
          <Tooltip
            text="Kiểm tra nhanh xem Orchestrator (hệ thống sinh kịch bản) có thể chạy cho vũ trụ này không. Nếu có Blocker thì không thể sinh tập mới."
            position="top" maxWidth={300}
            className="w-full sm:flex-1"
          >
            <button
              onClick={checkOrchestrator}
              disabled={checking}
              className={`${BTN_GHOST} w-full`}
            >
              {checking ? <Loader2 size={13} className="animate-spin" /> : <Cpu size={13} />}
              Kiểm Tra Orchestrator
            </button>
          </Tooltip>
          <Tooltip text="Đi đến trang Tàng Kinh Các để chỉnh sửa cấu hình vũ trụ này." position="top" maxWidth={240} className="w-full sm:flex-1">
            <button
              onClick={() => { navigate('/universe'); onClose() }}
              className={`${BTN_PRIMARY} w-full`}
            >
              <ArrowRight size={13} /> Vào Tàng Kinh Các
            </button>
          </Tooltip>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Universe Health Card ──────────────────────────────────────────────────────
function UniverseHealthCard({ report, onViewDetail }) {
  const [expanded, setExpanded] = useState(report.readiness !== 'ready')
  const navigate = useNavigate()
  const ready = READY_CONFIG[report.readiness] || READY_CONFIG.ready

  const okCount      = report.ok_count || 0
  const warningCount = report.warning_count || 0
  const blockerCount = report.blocker_count || 0
  const totalChecks  = okCount + warningCount + blockerCount
  const progressPct  = totalChecks > 0 ? Math.round((okCount / totalChecks) * 100) : 0

  return (
    <motion.div layout className={`rounded-xl border ${ready.border} bg-gradient-to-b ${ready.gradFrom} to-gray-900 overflow-hidden`}>
      {/* Header row */}
      <div className="px-4 pt-4 pb-3">
        <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
          {/* Left info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap mb-1">
              <Tooltip text={`Trạng thái: ${ready.label}. ${blockerCount > 0 ? `${blockerCount} blocker ngăn Orchestrator chạy.` : warningCount > 0 ? `${warningCount} cảnh báo ảnh hưởng chất lượng.` : 'Tất cả module đủ điều kiện.'}`} position="right" maxWidth={280}>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${ready.border} ${ready.color} cursor-default`}>
                  {report.readiness === 'blocked' ? '🔴' : report.readiness === 'warning' ? '🟡' : '🟢'} {ready.label}
                </span>
              </Tooltip>
              {report.episode_count > 0 && (
                <Tooltip text={`Đã có ${report.episode_count} tập. Tập gần nhất: #${report.last_episode || '?'}`} position="top" maxWidth={200}>
                  <span className="text-xs text-gray-500 cursor-default">{report.episode_count} tập</span>
                </Tooltip>
              )}
            </div>
            <h3 className="font-bold text-white text-sm truncate">{report.universe_name}</h3>
            <p className="text-xs text-gray-400">{report.genre || 'Thể loại chưa xác định'}</p>
          </div>

          {/* Right: score */}
          <div className="flex-shrink-0 flex flex-col items-end gap-1">
            <Tooltip text={`${progressPct}% module đầy đủ (${okCount}/${totalChecks} kiểm tra passed).`} position="left" maxWidth={200}>
              <div className="text-right cursor-default">
                <span className={`text-xl sm:text-2xl font-black ${ready.color}`}>{progressPct}%</span>
                <p className="text-xs text-gray-500">hoàn thiện</p>
              </div>
            </Tooltip>
            <div className="flex gap-1.5 text-xs">
              {blockerCount > 0 && <span className="text-red-400 font-medium">{blockerCount} blocker</span>}
              {warningCount > 0 && <span className="text-yellow-400 font-medium">{warningCount} warning</span>}
              {blockerCount === 0 && warningCount === 0 && <span className="text-green-400 font-medium">all good</span>}
            </div>
          </div>

          {/* Expand toggle */}
          <Tooltip text={expanded ? 'Thu gọn' : 'Xem các lỗi/cảnh báo'} position="left" maxWidth={180}>
            <button onClick={() => setExpanded(p => !p)} className={`${ICON_BTN} min-h-[44px] min-w-[44px] flex items-center justify-center flex-shrink-0`}>
              {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          </Tooltip>
        </div>

        {/* Progress bar */}
        <div className="mt-2.5 h-1.5 bg-gray-800 rounded-full overflow-hidden">
          <motion.div
            initial={{ width: 0 }} animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className={`h-full rounded-full ${
              report.readiness === 'blocked' ? 'bg-red-500' :
              report.readiness === 'warning' ? 'bg-yellow-400' : 'bg-green-400'
            }`}
          />
        </div>

        {/* Module badge row */}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {(report.checks || []).map((check, i) => {
            const meta    = MODULE_META[check.module] || {}
            const cfg     = STATUS_CONFIG[check.status] || STATUS_CONFIG.ok
            const CfgIcon = cfg.icon
            const Icon    = meta.icon || Zap
            return (
              <Tooltip key={i} text={`${meta.label || check.label}: ${cfg.label} — ${check.detail}`} position="top" maxWidth={220}>
                <div className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs border ${cfg.border} ${cfg.bg} cursor-default max-w-full`}>
                  <Icon size={9} className={`${meta.color || 'text-gray-400'} shrink-0`} />
                  <span className="text-gray-300 truncate max-w-[160px]">{meta.label || check.label}</span>
                  <CfgIcon size={8} className={`${cfg.color} shrink-0`} />
                </div>
              </Tooltip>
            )
          })}
        </div>
      </div>

      {/* Expanded: issues list + actions */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 border-t border-gray-800 pt-3 space-y-2 sm:space-y-3 md:space-y-4">
              {(report.checks || []).filter(c => c.status !== 'ok').map((check, i) => {
                const meta    = MODULE_META[check.module] || {}
                const cfg     = STATUS_CONFIG[check.status] || STATUS_CONFIG.ok
                const CfgIcon = cfg.icon
                const Icon    = meta.icon || Zap
                return (
                  <div key={i} className={`rounded-lg p-2.5 ${cfg.bg} border ${cfg.border} flex gap-2.5 items-start`}>
                    <CfgIcon size={13} className={`${cfg.color} flex-shrink-0 mt-0.5`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <Icon size={10} className={meta.color || 'text-gray-400'} />
                        <p className={`text-xs font-bold ${cfg.color}`}>{check.label}</p>
                      </div>
                      <p className="text-xs text-gray-400">{check.detail}</p>
                      {check.action && (
                        <Tooltip text={`Nhấn để đi đến ${meta.label || 'module tương ứng'} và sửa ngay.`} position="bottom" maxWidth={230}>
                          <button
                            onClick={() => navigate(meta.path || '/')}
                            className="mt-1.5 text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1 font-medium py-2"
                          >
                            <ArrowRight size={10} className="shrink-0" /> {check.action}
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

              {/* Action buttons */}
              <div className="flex gap-2 sm:gap-3 md:gap-4 pt-1">
                <Tooltip text="Xem báo cáo chi tiết đầy đủ của vũ trụ này, bao gồm kế hoạch sửa lỗi và kiểm tra Orchestrator." position="top" maxWidth={280} className="flex-1">
                  <button
                    onClick={() => onViewDetail(report)}
                    className={`${BTN_GHOST} text-xs py-1.5 w-full`}
                  >
                    <Eye size={12} /> Chi tiết đầy đủ
                  </button>
                </Tooltip>
                <Tooltip text="Đi đến Tàng Kinh Các để sửa cấu hình vũ trụ này." position="top" maxWidth={220} className="flex-1">
                  <button
                    onClick={() => navigate('/universe')}
                    className={`${BTN_GHOST} text-xs py-1.5 w-full`}
                  >
                    <ArrowRight size={12} /> Vào sửa →
                  </button>
                </Tooltip>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─── Global Module Stats cards ─────────────────────────────────────────────────
function GlobalModuleStats({ global: g }) {
  const navigate = useNavigate()
  if (!g) return null
  const stats = [
    {
      key: 'rules',     label: 'Luật Sản Xuất',  val: g.rules,          icon: Shield,    color: 'text-yellow-400', bg: 'bg-yellow-500/10', path: '/admin',
      tooltip: 'Tổng số Quy Tắc Máu đang hoạt động toàn hệ thống. Đây là Blocker — thiếu là Orchestrator không chạy được.',
    },
    {
      key: 'formulas',  label: 'Công Thức Viral', val: g.formulas,       icon: Dna,       color: 'text-violet-400', bg: 'bg-violet-500/10', path: '/formula',
      tooltip: 'Tổng số Công Thức Viral đang hoạt động. Thiếu → Layer 5 prompt trống.',
    },
    {
      key: 'techniques',label: 'Kỹ Xảo',          val: g.techniques,     icon: Film,      color: 'text-pink-400',   bg: 'bg-pink-500/10',   path: '/technique',
      tooltip: 'Tổng số Kỹ Xảo đang hoạt động. Thiếu → Layer 6 prompt trống.',
    },
    {
      key: 'platform',  label: 'Luật Nền Tảng',   val: g.platform_rules, icon: Satellite, color: 'text-cyan-400',   bg: 'bg-cyan-500/10',   path: '/platform',
      tooltip: 'Tổng số Quy Tắc Thuật Toán Nền Tảng đang active. Thiếu → Layer 8 prompt trống.',
    },
  ]
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
      {stats.map(s => {
        const Icon = s.icon
        const isLow = s.val === 0
        return (
          <Tooltip key={s.key} text={s.tooltip} position="bottom" maxWidth={250} className="w-full h-full">
            <button
              onClick={() => navigate(s.path)}
              className={`w-full text-left rounded-xl ${s.bg} border ${isLow ? 'border-red-500/40' : 'border-gray-700'} p-3 hover:border-violet-500/50 transition-colors group`}
            >
              <div className="flex items-center justify-between mb-2">
                <Icon size={14} className={s.color} />
                {isLow && <AlertTriangle size={11} className="text-red-400" />}
              </div>
              <p className={`text-xl sm:text-2xl font-black ${isLow ? 'text-red-400' : s.color}`}>{s.val}</p>
              <p className="text-xs text-gray-400 mt-0.5">{s.label}</p>
              <p className="text-xs text-violet-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity mt-0.5 flex items-center gap-1">
                <ArrowRight size={8} /> Quản lý →
              </p>
            </button>
          </Tooltip>
        )
      })}
    </div>
  )
}

// ─── System Map Panel ──────────────────────────────────────────────────────────
function SystemMapPanel({ overview }) {
  const navigate = useNavigate()

  // Aggregate per-module health across all universes
  const moduleHealth = {}
  ;(overview?.universes || []).forEach(u => {
    ;(u.checks || []).forEach(c => {
      if (!moduleHealth[c.module]) moduleHealth[c.module] = { ok: 0, warning: 0, blocker: 0, total: 0 }
      moduleHealth[c.module][c.status] = (moduleHealth[c.module][c.status] || 0) + 1
      moduleHealth[c.module].total++
    })
  })

  const getModuleStatus = (moduleKey) => {
    const h = moduleHealth[moduleKey]
    if (!h) return 'ok'
    if (h.blocker > 0) return 'blocker'
    if (h.warning > 0) return 'warning'
    return 'ok'
  }

  const NODE_ROWS = [
    [{ key: 'quy_tac' }],
    [{ key: 'thu_vien' }, { key: 'dong_thoi_gian' }, { key: 'xa_hoi' }, { key: 'nhan_vat' }],
    [{ key: 'cong_nghe_loi' }, { key: 'ky_xao' }, { key: 'platform' }],
  ]

  const ROW_LABELS = [
    'GLOBAL (toàn hệ thống)',
    'PER-UNIVERSE (từng vũ trụ)',
    'SẢN XUẤT (production tools)',
  ]

  const EDGES = [
    { from: 'quy_tac',        to: 'thu_vien',       label: 'Ràng buộc' },
    { from: 'quy_tac',        to: 'dong_thoi_gian', label: 'Ràng buộc' },
    { from: 'quy_tac',        to: 'xa_hoi',         label: 'Ràng buộc' },
    { from: 'dong_thoi_gian', to: 'xa_hoi',         label: 'Cung cấp'  },
    { from: 'xa_hoi',         to: 'nhan_vat',        label: 'Chứa'      },
    { from: 'dong_thoi_gian', to: 'cong_nghe_loi',  label: 'Yêu cầu'  },
    { from: 'cong_nghe_loi',  to: 'ky_xao',         label: 'Sử dụng'  },
    { from: 'ky_xao',         to: 'platform',        label: 'Trigger'   },
  ]

  const uniCount = overview?.total_universes || 0

  return (
    <div className="space-y-3 sm:space-y-4 md:space-y-5 lg:space-y-6">
      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs">
        {[
          { label: 'OK — Tất cả vũ trụ đạt',       color: 'text-green-400',  dot: 'bg-green-400'  },
          { label: 'Cảnh báo — Có vũ trụ thiếu',   color: 'text-yellow-400', dot: 'bg-yellow-400' },
          { label: 'Blocker — Có vũ trụ bị chặn',  color: 'text-red-400',    dot: 'bg-red-400'    },
        ].map(l => (
          <div key={l.label} className="flex items-center gap-1.5">
            <div className={`w-2 h-2 rounded-full ${l.dot} shrink-0`} />
            <span className={l.color}>{l.label}</span>
          </div>
        ))}
      </div>

      {/* Node graph */}
      <div className="bg-gray-900 rounded-2xl border border-gray-800 p-4 sm:p-6">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-5 flex items-center gap-1.5">
          <GitBranch size={12} /> Luồng Dữ Liệu — 8 Module
        </p>

        <div className="space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
          {NODE_ROWS.map((row, rowIdx) => (
            <div key={rowIdx}>
              <p className="text-xs text-gray-600 uppercase tracking-wider mb-2">{ROW_LABELS[rowIdx]}</p>
              <div className={`flex ${row.length === 1 ? 'justify-center' : 'justify-start gap-3 flex-wrap'}`}>
                {row.map(({ key }) => {
                  const meta    = MODULE_META[key] || {}
                  const status  = getModuleStatus(key)
                  const cfg     = STATUS_CONFIG[status] || STATUS_CONFIG.ok
                  const h       = moduleHealth[key] || {}
                  const Icon    = meta.icon || Zap
                  const CfgIcon = cfg.icon
                  return (
                    <Tooltip
                      key={key}
                      text={`${meta.label} — ${uniCount > 0 ? `${h.ok || 0}/${uniCount} vũ trụ đạt` : 'Chưa có vũ trụ'}. Nhấn để quản lý.`}
                      position="top"
                      maxWidth={230}
                    >
                      <button
                        onClick={() => navigate(meta.path || '/')}
                        className={`group flex flex-col items-center gap-2 sm:gap-3 md:gap-4 p-3 sm:p-4 md:p-5 rounded-xl border transition-all hover:scale-105 ${cfg.border} ${cfg.bg} min-w-[96px]`}
                      >
                        <div className={`w-10 h-10 rounded-xl ${meta.bg} border ${meta.border} flex items-center justify-center`}>
                          <Icon size={18} className={meta.color} />
                        </div>
                        <p className="text-xs font-medium text-gray-200 text-center leading-snug">{meta.label}</p>
                        <div className="flex items-center gap-1">
                          <CfgIcon size={10} className={`${cfg.color} shrink-0`} />
                          <span className={`text-xs ${cfg.color}`}>{cfg.label}</span>
                        </div>
                        {uniCount > 0 && (
                          <span className="text-xs text-gray-500">{h.ok || 0}/{uniCount}</span>
                        )}
                      </button>
                    </Tooltip>
                  )
                })}
              </div>
              {rowIdx < NODE_ROWS.length - 1 && (
                <div className="flex justify-center mt-4">
                  <div className="flex flex-col items-center gap-0.5 text-gray-600">
                    <div className="w-px h-3 bg-gray-700" />
                    <ArrowRight size={10} className="rotate-90" />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* KG center node */}
        <div className="mt-6 flex flex-col items-center">
          <div className="w-px h-4 bg-violet-500/30" />
          <div className="flex items-center gap-3 px-5 py-3 rounded-xl bg-violet-500/15 border border-violet-500/40">
            <Network size={20} className="text-violet-400 flex-shrink-0" />
            <div className="text-left">
              <p className="text-xs font-bold text-violet-300">Knowledge Graph (Module 7)</p>
              <p className="text-xs text-violet-400/70 mt-0.5">Bản đồ tự vẽ — đọc tất cả module — phát hiện lỗ hổng — chặn Orchestrator khi thiếu điều kiện</p>
            </div>
          </div>
        </div>
      </div>

      {/* Edge table */}
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <Layers size={12} /> Các Quan Hệ Phụ Thuộc
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
          {EDGES.map((edge, i) => {
            const fromMeta = MODULE_META[edge.from] || {}
            const toMeta   = MODULE_META[edge.to]   || {}
            return (
              <div key={i} className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:gap-x-3 md:gap-x-4 text-xs py-1">
                <span className={`font-medium ${fromMeta.color || 'text-gray-400'}`}>{fromMeta.label || edge.from}</span>
                <ArrowRight size={10} className="text-gray-600 flex-shrink-0" />
                <span className="text-gray-500 text-xs">{edge.label}</span>
                <ArrowRight size={10} className="text-gray-600 flex-shrink-0" />
                <span className={`font-medium ${toMeta.color || 'text-gray-400'}`}>{toMeta.label || edge.to}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Node/Edge spec legend */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Database size={11} /> Loại Node (Thực thể)
          </p>
          {[
            { label: 'Universe',  desc: 'Vũ trụ đang tồn tại',         color: 'text-violet-400' },
            { label: 'Formula',   desc: 'Công thức viral',               color: 'text-violet-400' },
            { label: 'KyXao',     desc: 'Kỹ xảo điện ảnh',             color: 'text-pink-400'   },
            { label: 'Character', desc: 'Nhân vật trong xã hội',         color: 'text-purple-400' },
            { label: 'Stage',     desc: 'Giai đoạn dòng thời gian',     color: 'text-orange-400' },
            { label: 'Rule',      desc: 'Quy tắc sản xuất',             color: 'text-yellow-400' },
          ].map(n => (
            <div key={n.label} className="flex items-center gap-2 sm:gap-3 md:gap-4 py-1">
              <div className="w-1.5 h-1.5 rounded-full bg-gray-500 flex-shrink-0" />
              <span className={`text-xs font-medium ${n.color}`}>{n.label}</span>
              <span className="text-xs text-gray-500">— {n.desc}</span>
            </div>
          ))}
        </div>
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <GitBranch size={11} /> Loại Edge (Quan hệ)
          </p>
          {[
            { label: 'CÓ',         desc: 'Universe → Giai đoạn / Xã hội'      },
            { label: 'DÙNG',       desc: 'Công thức → Kỹ xảo'                 },
            { label: 'TRIGGER',    desc: 'Kỹ xảo → FFmpeg command'            },
            { label: 'YÊU CẦU',   desc: 'Stage → Công thức cần có'           },
            { label: 'RÀNG BUỘC', desc: 'Quy tắc → Universe / Character'      },
          ].map(e => (
            <div key={e.label} className="flex items-center gap-2 sm:gap-3 md:gap-4 py-1">
              <ArrowRight size={10} className="text-gray-600 flex-shrink-0" />
              <span className="text-xs font-medium text-cyan-400">{e.label}</span>
              <span className="text-xs text-gray-500">— {e.desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── Health Tab ────────────────────────────────────────────────────────────────
function HealthTab({ overview, onViewDetail }) {
  if (!overview || overview.total_universes === 0) return null

  const universes = asArray(overview.universes)
  const blocked = universes.filter(u => u.readiness === 'blocked')
  const warning = universes.filter(u => u.readiness === 'warning')
  const readyUs = universes.filter(u => u.readiness === 'ready')

  return (
    <div className="space-y-3 sm:space-y-4 md:space-y-5 lg:space-y-6">
      <GlobalModuleStats global={overview.global} />

      {blocked.length > 0 && (
        <div>
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-3">
            <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse" />
            <p className="text-xs font-bold text-red-400 uppercase tracking-wider">
              BỊ CHẶN ({blocked.length}) — Orchestrator không thể chạy
            </p>
            <Tooltip text="Các vũ trụ này có ít nhất 1 điều kiện BLOCKER. Orchestrator sẽ từ chối sinh kịch bản cho đến khi sửa xong." position="right" maxWidth={280}>
              <Info size={12} className="text-gray-500 cursor-help" />
            </Tooltip>
          </div>
          <div className="flex flex-col gap-2 sm:gap-3 md:gap-4">
            {blocked.map(u => <UniverseHealthCard key={u.universe_id} report={u} onViewDetail={onViewDetail} />)}
          </div>
        </div>
      )}

      {warning.length > 0 && (
        <div>
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-3">
            <span className="w-2 h-2 rounded-full bg-yellow-400" />
            <p className="text-xs font-bold text-yellow-400 uppercase tracking-wider">
              CẢNH BÁO ({warning.length}) — Có thể chạy nhưng thiếu data
            </p>
            <Tooltip text="Các vũ trụ này có thể chạy Orchestrator nhưng chất lượng kịch bản sẽ thấp hơn vì thiếu một số module." position="right" maxWidth={300}>
              <Info size={12} className="text-gray-500 cursor-help" />
            </Tooltip>
          </div>
          <div className="flex flex-col gap-2 sm:gap-3 md:gap-4">
            {warning.map(u => <UniverseHealthCard key={u.universe_id} report={u} onViewDetail={onViewDetail} />)}
          </div>
        </div>
      )}

      {readyUs.length > 0 && (
        <div>
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-3">
            <span className="w-2 h-2 rounded-full bg-green-400" />
            <p className="text-xs font-bold text-green-400 uppercase tracking-wider">
              SẴN SÀNG ({readyUs.length}) — Đầy đủ module
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:gap-3 md:gap-4">
            {readyUs.map(u => <UniverseHealthCard key={u.universe_id} report={u} onViewDetail={onViewDetail} />)}
          </div>
        </div>
      )}

      {blocked.length === 0 && warning.length === 0 && readyUs.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          className="rounded-xl bg-green-500/10 border border-green-500/30 p-5 text-center"
        >
          <CheckCircle size={32} className="text-green-400 mx-auto mb-2" />
          <p className="text-green-300 font-bold text-sm">Hệ thống hoàn hảo!</p>
          <p className="text-xs text-green-400/70 mt-1">Tất cả {readyUs.length} vũ trụ đều sẵn sàng — Orchestrator có thể chạy tự do.</p>
        </motion.div>
      )}
    </div>
  )
}

// ─── MAIN PAGE ─────────────────────────────────────────────────────────────────
export default function GraphPage() {
  const [activeTab, setActiveTab]     = useState('health')
  const [overview,  setOverview]      = useState(null)
  const [loading,   setLoading]       = useState(true)
  const [detailReport, setDetail]     = useState(null)
  const [autoRefresh, setAutoRefresh] = useState(false)
  const [countdown, setCountdown]     = useState(30)
  const navigate = useNavigate()

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const data = asObject((await graphApi.overview()).data)
      setOverview({ ...data, universes: asArray(data.universes) })
    } catch { toast.error('Không thể tải Knowledge Graph') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { reload() }, [reload])

  // Auto-refresh with countdown
  useEffect(() => {
    if (!autoRefresh) { setCountdown(30); return }
    const interval = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) { reload(); return 30 }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [autoRefresh, reload])

  const overviewUniverses = asArray(overview?.universes)
  const blocked = overviewUniverses.filter(u => u.readiness === 'blocked')
  const warning = overviewUniverses.filter(u => u.readiness === 'warning')
  const readyUs = overviewUniverses.filter(u => u.readiness === 'ready')

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-gray-950">
      {/* ── Header ── */}
      <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-800 flex-shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-2 sm:mb-3 md:mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 flex items-center justify-center shrink-0">
              <Network size={20} className="text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-white truncate">Knowledge Graph</h1>
              <p className="text-xs text-gray-400 mt-0.5 mobile-hide">
                Bản đồ hệ thống tự vẽ — tự phát hiện lỗ hổng — tự báo cáo còn thiếu gì
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Tooltip
              text={autoRefresh ? `Tự động làm mới đang bật — còn ${countdown}s. Nhấn để tắt.` : 'Bật tự động làm mới mỗi 30 giây.'}
              position="bottom" maxWidth={240}
            >
              <button
                onClick={() => setAutoRefresh(p => !p)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[44px] rounded-lg text-xs font-medium border transition-colors ${
                  autoRefresh
                    ? 'bg-violet-500/15 border-violet-500/40 text-violet-300'
                    : 'bg-gray-900 border-gray-700 text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                <Radio size={11} className={`shrink-0 ${autoRefresh ? 'text-violet-400' : ''}`} />
                {autoRefresh ? `Auto ${countdown}s` : 'Auto-refresh'}
              </button>
            </Tooltip>
            <Tooltip text="Làm mới ngay Knowledge Graph — quét toàn bộ hệ thống." position="bottom" maxWidth={220}>
              <button onClick={reload} disabled={loading} className={`${ICON_BTN} min-h-[44px] min-w-[44px] flex items-center justify-center`}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Global stats banner */}
        {overview && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 md:gap-4 mb-3">
            {[
              {
                label: 'Bị chặn',  val: overview.blocked, color: 'text-red-400',    icon: XCircle,
                tooltip: 'Số vũ trụ có Blocker — Orchestrator bị chặn hoàn toàn.',
              },
              {
                label: 'Cảnh báo', val: overview.warning, color: 'text-yellow-400', icon: AlertTriangle,
                tooltip: 'Số vũ trụ có Warning — Orchestrator chạy được nhưng chất lượng giảm.',
              },
              {
                label: 'Sẵn sàng', val: overview.ready,   color: 'text-green-400',  icon: CheckCircle,
                tooltip: 'Số vũ trụ đầy đủ điều kiện — Orchestrator có thể chạy tự do.',
              },
              {
                label: 'Vũ trụ',   val: overview.total_universes, color: 'text-violet-400', icon: Network,
                tooltip: 'Tổng số vũ trụ trong hệ thống.',
              },
            ].map(s => {
              const Icon = s.icon
              return (
                <Tooltip key={s.label} text={s.tooltip} position="bottom" maxWidth={240} className="w-full h-full">
                  <div className="w-full rounded-xl bg-gray-900 border border-gray-800 p-3 flex items-center gap-3 cursor-default">
                    <Icon size={18} className={s.color} />
                    <div className="flex-1 min-w-0">
                      <p className={`text-xl font-black ${s.color}`}>{s.val}</p>
                      <p className="text-xs text-gray-500">{s.label}</p>
                    </div>
                  </div>
                </Tooltip>
              )
            })}
          </div>
        )}

        {/* System health bar */}
        {overview && overview.total_universes > 0 && (
          <Tooltip
            text={`Sức khỏe tổng thể: ${overview.ready} sẵn sàng | ${overview.warning} cảnh báo | ${overview.blocked} bị chặn`}
            position="bottom" maxWidth={320} className="w-full"
          >
            <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden flex cursor-default">
              {overview.blocked > 0 && (
                <div className="bg-red-500 h-full" style={{ width: `${(overview.blocked / overview.total_universes) * 100}%` }} />
              )}
              {overview.warning > 0 && (
                <div className="bg-yellow-400 h-full" style={{ width: `${(overview.warning / overview.total_universes) * 100}%` }} />
              )}
              {overview.ready > 0 && (
                <div className="bg-green-400 h-full" style={{ width: `${(overview.ready / overview.total_universes) * 100}%` }} />
              )}
            </div>
          </Tooltip>
        )}
      </div>

      {/* ── Tabs ── */}
      <div className="px-4 sm:px-6 pt-4 pb-0 flex-shrink-0">
        <div className="flex gap-1 bg-gray-900 rounded-xl p-1 w-full sm:w-fit overflow-x-auto">
          {TABS.map(tab => (
            <Tooltip
              key={tab.id}
              text={tab.id === 'health'
                ? 'Kiểm tra sức khỏe từng vũ trụ — blockers, warnings, kế hoạch sửa'
                : 'Bản đồ trực quan 8 module và luồng dữ liệu'}
              position="bottom" maxWidth={220}
            >
              <button
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-lg text-sm font-medium transition-colors shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-gradient-to-r from-violet-600 to-cyan-600 text-white shadow'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                <tab.icon size={14} />
                {tab.label}
                {tab.id === 'health' && blocked.length > 0 && (
                  <span className="bg-red-500 text-white text-xs font-bold px-1.5 rounded-full">
                    {blocked.length}
                  </span>
                )}
              </button>
            </Tooltip>
          ))}
        </div>
      </div>

      {/* ── Tab Content ── */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-500">
            <Loader2 size={32} className="animate-spin text-violet-400 mb-2 sm:mb-4 md:mb-5" />
            <p className="text-sm">Đang quét toàn bộ hệ thống…</p>
            <p className="text-xs text-gray-600 mt-1">
              Kiểm tra 8 module × {overview?.total_universes || '?'} vũ trụ
            </p>
          </div>
        ) : !overview || overview.total_universes === 0 ? (
          <div className="text-center py-20 text-gray-500">
            <Network size={48} className="mx-auto mb-3 sm:mb-4 md:mb-5 opacity-20" />
            <p className="font-semibold text-gray-300 mb-1">Chưa có vũ trụ nào.</p>
            <p className="text-xs mb-2 sm:mb-4 md:mb-5">Vào Tàng Kinh Các để tạo vũ trụ đầu tiên.</p>
            <Tooltip text="Đi tới trang Tàng Kinh Các để tạo vũ trụ mới." position="top" maxWidth={220}>
              <button onClick={() => navigate('/universe')} className={`${BTN_PRIMARY} text-xs`}>
                <ArrowRight size={13} /> Tạo vũ trụ đầu tiên
              </button>
            </Tooltip>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.15 }}
            >
              {activeTab === 'health' && (
                <HealthTab overview={overview} onViewDetail={setDetail} />
              )}
              {activeTab === 'map' && (
                <SystemMapPanel overview={overview} />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {/* ── Universe Detail Modal ── */}
      <AnimatePresence>
        {detailReport && (
          <UniverseDetailModal
            report={detailReport}
            onClose={() => setDetail(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}



