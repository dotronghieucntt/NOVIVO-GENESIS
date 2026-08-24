/**
 * ObservabilityPage — Kính hiển vi của Hệ thống (/observe)
 *
 * Layer 1 — Health Dashboard : sức khỏe tổng thể ngay lúc này
 * Layer 2 — Evolution Tracker: hệ thống đang tiến hóa thế nào
 * Layer 3 — DNA Diff         : chính xác cái gì đã thay đổi (Git-style)
 * Layer 4 — Proposals        : đề xuất nâng cấp tự động
 * Layer 5 — Prompt Stats     : báo cáo tối ưu hóa token
 * Right — Founder Override Console (admin only)
 */
import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Activity, TrendingUp, GitBranch, AlertOctagon,
  CheckCircle, AlertTriangle, XCircle, Info,
  ChevronDown, ChevronRight,
  Bot, Shield, Send, X,
  RefreshCw, Clock, ArrowUpRight, ArrowDownRight, Minus,
  Database, Cpu, Layers, Zap, Film, Satellite, Mic,
  Lightbulb, ThumbsUp, ThumbsDown, BarChart2,
  Check, AlertCircle, Target, Loader2,
} from 'lucide-react'
import { observabilityApi } from '@/lib/api'
import { asArray, asObject } from '@/lib/normalize'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { BTN_PRIMARY, BTN_GHOST } from '@/lib/uiTokens'

// ── Tooltip ───────────────────────────────────────────────────────────────────

// ── Confirm Modal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5" style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.94, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94 }}
        className="w-full max-w-sm rounded-2xl border border-gray-700 bg-gray-950 p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-3 mb-2 sm:mb-4 md:mb-5">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${danger ? 'bg-red-500/15' : 'bg-amber-500/15'}`}>
            <AlertCircle size={18} className={danger ? 'text-red-400' : 'text-amber-400'} />
          </div>
          <div>
            <h3 className="font-bold text-white text-sm">{title}</h3>
            {message && <p className="text-xs text-gray-400 mt-1 leading-relaxed">{message}</p>}
          </div>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4 justify-end">
          <button onClick={onCancel} className={BTN_GHOST}>Hủy</button>
          <button onClick={onConfirm} className={`${BTN_PRIMARY} ${danger ? 'from-red-600 to-red-700 hover:from-red-500 hover:to-red-600' : 'from-violet-600 to-purple-600'}`}>{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function timeAgo(isoStr) {
  if (!isoStr) return '—'
  const diff = Date.now() - new Date(isoStr).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1)  return 'vừa xong'
  if (m < 60) return `${m}m trước`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h trước`
  return `${Math.floor(h / 24)}d trước`
}

function DeltaBadge({ value }) {
  if (value == null) return <span className="text-gray-600 text-[10px]">—</span>
  if (value > 0) return <span className="flex items-center gap-0.5 text-emerald-400 text-[10px]"><ArrowUpRight size={10} />+{value}</span>
  if (value < 0) return <span className="flex items-center gap-0.5 text-red-400 text-[10px]"><ArrowDownRight size={10} />{value}</span>
  return <span className="flex items-center gap-0.5 text-gray-600 text-[10px]"><Minus size={10} />0</span>
}

// ── Constants ─────────────────────────────────────────────────────────────────
const STATUS_CFG = {
  healthy:  { Icon: CheckCircle, cls: 'text-emerald-400', bg: 'border-emerald-500/25 bg-emerald-500/5', label: 'Khỏe mạnh' },
  warning:  { Icon: AlertTriangle, cls: 'text-yellow-400', bg: 'border-yellow-500/25 bg-yellow-500/5', label: 'Cần chú ý' },
  critical: { Icon: XCircle, cls: 'text-red-400', bg: 'border-red-500/25 bg-red-500/5', label: 'Nguy hiểm' },
  ok:       { Icon: CheckCircle, cls: 'text-emerald-400', bg: 'border-emerald-500/15', label: 'OK' },
}
const MODULE_ICON = { rules: Layers, formula: Zap, technique: Film, platform: Satellite, voice: Mic, failure: AlertOctagon, universe: Cpu, rag: Database }
const MODULE_LABEL = { rules: 'Bộ Luật Máu', formula: 'Công Thức', technique: 'Kỹ Xảo', platform: 'Platform', voice: 'Founder Voice', failure: 'Thất Bại', universe: 'Vũ Trụ', rag: 'Vector DB', episodes: 'Tập phim' }
const MODULE_TIP = {
  rules:     'Bộ Luật Máu — AI phải tuân theo khi tạo mọi kịch bản',
  formula:   'Công thức viral đã được kiểm chứng — hook/retention/CTA',
  technique: 'Kỹ xảo điện ảnh — slow motion, J-cut, handheld...',
  platform:  'Quy tắc thuật toán nền tảng — TikTok, YouTube Shorts, Reels',
  voice:     'Triết lý thẩm mỹ của Founder — phong cách, giá trị cốt lõi',
  failure:   'Post-mortem các video thất bại — AI học để tránh lặp lại',
  universe:  'Vũ trụ nội dung — lore, nhân vật, cung bậc cảm xúc',
  rag:       'Vector DB ChromaDB — số entries đã được embed và có thể tìm kiếm',
}

const CHANGE_CFG = {
  added:            { cls: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20', label: 'THÊM'         },
  updated:          { cls: 'text-blue-400 bg-blue-500/10 border-blue-500/20',          label: 'CẬP NHẬT'     },
  removed:          { cls: 'text-red-400 bg-red-500/10 border-red-500/20',              label: 'XÓA'          },
  founder_override: { cls: 'text-violet-400 bg-violet-500/10 border-violet-500/20',    label: 'OVERRIDE'     },
  deprecated:       { cls: 'text-orange-400 bg-orange-500/10 border-orange-500/20',    label: 'BÃO HÒA'      },
  reactivated:      { cls: 'text-teal-400 bg-teal-500/10 border-teal-500/20',          label: 'TÁI KÍCH HOẠT'},
}

const PRIORITY_CFG = {
  critical: { cls: 'text-red-400 bg-red-500/10 border-red-500/25',       label: 'CRITICAL' },
  high:     { cls: 'text-orange-400 bg-orange-500/10 border-orange-500/25', label: 'HIGH'   },
  medium:   { cls: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/25', label: 'MEDIUM' },
  low:      { cls: 'text-gray-500 bg-gray-700/30 border-gray-700',          label: 'LOW'    },
}
const PROPOSAL_STATUS_CLS = { pending: 'text-blue-400', approved: 'text-emerald-400', rejected: 'text-red-400', implemented: 'text-violet-400' }

// ── Skeleton ──────────────────────────────────────────────────────────────────
function Skeleton({ rows = 3 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5 animate-pulse space-y-2 sm:space-y-3 md:space-y-4">
          <div className="flex gap-2 sm:gap-3 md:gap-4"><div className="h-3 w-24 bg-gray-800 rounded-full" /><div className="h-3 w-16 bg-gray-800 rounded-full ml-auto" /></div>
          <div className="h-3 w-2/3 bg-gray-800 rounded-full" />
          <div className="h-3 w-full bg-gray-800 rounded-full" />
        </div>
      ))}
    </div>
  )
}

// ── Layer 1: Health Dashboard ──────────────────────────────────────────────────
function EmptyState({ icon: Icon = Activity, title = 'Không có dữ liệu', sub = 'Backend offline hoặc chưa có data' }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center text-gray-600">
      <Icon size={36} className="mb-3 opacity-20" />
      <p className="text-sm font-medium">{title}</p>
      <p className="text-xs mt-1 opacity-60">{sub}</p>
    </div>
  )
}

function HealthDashboard({ health, metrics, pipeline, loading }) {
  if (!health && loading) return <Skeleton rows={4} />
  if (!health) return <EmptyState icon={Activity} title="Không tải được Health data" sub="Backend offline hoặc chưa start. Kiểm tra port 8001." />

  const sys = STATUS_CFG[health.system_status] || STATUS_CFG.ok
  const SysIcon = sys.Icon

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {/* System banner */}
      <div className={`flex items-center gap-3 p-3 sm:p-4 md:p-5 rounded-2xl border ${sys.bg}`}>
        <SysIcon size={22} className={sys.cls} />
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-bold ${sys.cls}`}>NOVIVO GENESIS SYSTEM — {sys.label.toUpperCase()}</p>
          <p className="text-xs text-gray-500 mt-0.5">
            {health.universe_summary?.ready} vũ trụ ready · {health.episode_count} tập đã sinh · Cập nhật {timeAgo(health.generated_at)}
          </p>
        </div>
        {health.last_change && (
          <Tooltip text="Lần cuối có thay đổi trong hệ thống">
            <span className="text-[10px] text-gray-600 flex items-center gap-1 flex-shrink-0 cursor-default">
              <Clock size={9} /> {timeAgo(health.last_change)}
            </span>
          </Tooltip>
        )}
      </div>

      {/* AI provider — nhà cung cấp nào đang thực sự trả lời.
          Key Anthropic bị từ chối trước đây hoàn toàn vô hình: mọi lệnh AI âm thầm
          rơi về Gemini nên Founder vẫn tưởng model đã cấu hình đang chạy. */}
      {health.ai_provider && health.ai_provider.status !== 'healthy' && (
        <div className={`flex items-start gap-3 p-3 sm:p-4 rounded-2xl border ${
          health.ai_provider.status === 'critical'
            ? 'border-red-500/30 bg-red-500/10'
            : 'border-amber-500/30 bg-amber-500/10'}`}>
          <AlertTriangle size={18} className={health.ai_provider.status === 'critical' ? 'text-red-400 mt-0.5 shrink-0' : 'text-amber-400 mt-0.5 shrink-0'} />
          <div className="min-w-0">
            <p className={`text-xs font-bold ${health.ai_provider.status === 'critical' ? 'text-red-300' : 'text-amber-300'}`}>
              AI provider: đã chọn {health.ai_provider.preferred} — đang thực chạy bằng {health.ai_provider.effective}
            </p>
            <p className="text-[11px] text-gray-400 mt-1 break-words">{health.ai_provider.note}</p>
            {health.ai_provider.retry_in_seconds > 0 && (
              <p className="text-[10px] text-gray-600 mt-1">
                Sẽ thử lại sau ~{Math.ceil(health.ai_provider.retry_in_seconds / 60)} phút.
              </p>
            )}
          </div>
        </div>
      )}

      {/* FFmpeg — bắt buộc cho khâu dựng video */}
      {health.ffmpeg_installed === false && (
        <div className="flex items-start gap-3 p-3 sm:p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10">
          <AlertTriangle size={18} className="text-amber-400 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-amber-300">Chưa cài FFmpeg — không dựng được video</p>
            <p className="text-[11px] text-gray-400 mt-1 break-words">
              Mọi khâu khác vẫn chạy (ý tưởng, kịch bản, phân phối), riêng bước lắp ráp video sẽ báo lỗi.
              Cài FFmpeg rồi thêm vào PATH, hoặc đặt biến môi trường <code>FFMPEG_BIN</code> trỏ tới ffmpeg.exe.
            </p>
          </div>
        </div>
      )}

      {/* Module grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
        {asArray(health.modules).map(mod => {
          const Icon = MODULE_ICON[mod.key] || Layers
          const st   = STATUS_CFG[mod.status] || STATUS_CFG.ok
          const StIcon = st.Icon
          return (
            <Tooltip key={mod.key} text={MODULE_TIP[mod.key] || mod.label} position="bottom" maxWidth={240} className="w-full h-full">
              <div className={`rounded-xl border p-3 w-full cursor-default transition-colors ${mod.status === 'ok' ? 'border-gray-800 bg-gray-900/40 hover:border-gray-700' : mod.status === 'warning' ? 'border-yellow-500/25 bg-yellow-500/5' : 'border-red-500/25 bg-red-500/5'}`}>
                <div className="flex items-center justify-between mb-2">
                  <Icon size={13} className="text-gray-600" />
                  <StIcon size={13} className={st.cls} />
                </div>
                <p className="text-xl font-bold text-white leading-none">{mod.count}</p>
                <p className="text-[10px] text-gray-500 mt-1 leading-snug">{mod.label}</p>
                {mod.note && <p className="text-[9px] text-gray-700 mt-1 leading-snug truncate">{mod.note}</p>}
              </div>
            </Tooltip>
          )
        })}
      </div>

      {/* Universe breakdown */}
      <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-3 sm:p-4 md:p-5">
        <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <Cpu size={11} /> Tình trạng Vũ Trụ
          <Tooltip text="Mỗi vũ trụ cần đủ: nhân vật, luật, lore, style mới được coi là 'ready'. Warning = thiếu data. Blocked = không thể sinh kịch bản.">
            <Info size={11} className="text-gray-700 cursor-help" />
          </Tooltip>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
          {[
            { label: 'Ready',   count: health.universe_summary?.ready,   cls: 'text-emerald-400', tip: 'Vũ trụ đủ data — AI có thể sinh kịch bản ngay' },
            { label: 'Warning', count: health.universe_summary?.warning,  cls: 'text-yellow-400',  tip: 'Vũ trụ thiếu một số data — kịch bản có thể kém chất lượng' },
            { label: 'Blocked', count: health.universe_summary?.blocked,  cls: 'text-red-400',     tip: 'Vũ trụ thiếu data nghiêm trọng — không thể sinh kịch bản' },
            { label: 'Total',   count: health.universe_summary?.total,    cls: 'text-gray-400',    tip: 'Tổng số vũ trụ trong hệ thống' },
          ].map(item => (
            <Tooltip key={item.label} text={item.tip} className="w-full h-full">
              <div className="text-center cursor-default w-full">
                <p className={`text-xl sm:text-2xl font-bold ${item.cls}`}>{item.count ?? '—'}</p>
                <p className="text-[10px] text-gray-600 mt-1">{item.label}</p>
              </div>
            </Tooltip>
          ))}
        </div>
      </div>

      {/* API Metrics */}
      {metrics && (
        <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-3 sm:p-4 md:p-5">
          <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <BarChart2 size={11} /> API Metrics (7 ngày gần nhất)
            <Tooltip text="Thống kê từ PromptLog — chi phí AI, tỷ lệ retry, tỷ lệ parse thất bại">
              <Info size={11} className="text-gray-700 cursor-help" />
            </Tooltip>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
            {[
              { label: 'Chi phí ước tính', value: metrics.week?.cost_usd != null ? `$${metrics.week.cost_usd.toFixed(4)}` : '—', tip: 'Tổng chi phí AI API ước tính trong 7 ngày qua dựa trên token count' },
              { label: 'Retry rate',       value: metrics.week?.retry_rate_pct != null ? `${metrics.week.retry_rate_pct}%` : '—',         cls: (metrics.week?.retry_rate_pct ?? 0) > 5 ? 'text-red-400' : 'text-white', tip: 'Tỷ lệ request phải retry — nếu > 5% là có vấn đề' },
              { label: 'Parse fail rate',  value: metrics.week?.parse_fail_pct != null ? `${metrics.week.parse_fail_pct}%` : '—', cls: (metrics.week?.parse_fail_pct ?? 0) > 3 ? 'text-red-400' : 'text-white', tip: 'Tỷ lệ AI trả về JSON không parse được — nếu > 3% cần review prompt' },
            ].map(m => (
              <Tooltip key={m.label} text={m.tip} className="w-full h-full">
                <div className="cursor-default w-full">
                  <p className="text-[10px] text-gray-600 mb-0.5">{m.label}</p>
                  <p className={`text-lg font-bold font-mono ${m.cls || 'text-white'}`}>{m.value}</p>
                </div>
              </Tooltip>
            ))}
          </div>
          {asArray(metrics.alerts).length > 0 && (
            <div className="mt-3 space-y-1">
              {asArray(metrics.alerts).map((a, i) => (
                <div key={i} className="flex items-start gap-2 sm:gap-3 md:gap-4 text-yellow-400 text-xs bg-yellow-500/10 rounded-lg px-2.5 py-1.5">
                  <AlertTriangle size={11} className="flex-shrink-0 mt-0.5" /> <span className="min-w-0 break-words">{a}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pipeline */}
      {pipeline && (
        <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-3 sm:p-4 md:p-5">
          <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Film size={11} /> Pipeline FFmpeg
            <Tooltip text="Trạng thái hàng đợi render video — assembling: đang ghép; rough_cut: bản thô; generating: đang sinh kịch bản mới">
              <Info size={11} className="text-gray-700 cursor-help" />
            </Tooltip>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
            {[
              { label: 'Assembling', count: pipeline.queue_assembling ?? 0, tip: 'Video đang được ghép từ các asset', cls: (pipeline.queue_assembling ?? 0) > 5 ? 'text-red-400' : 'text-white' },
              { label: 'Rough cut',  count: pipeline.queue_rough_cut  ?? 0, tip: 'Bản cắt thô đang chờ review', cls: 'text-white' },
              { label: 'Generating', count: pipeline.queue_generating  ?? 0, tip: 'Đang sinh kịch bản mới từ AI', cls: 'text-blue-400' },
            ].map(p => (
              <Tooltip key={p.label} text={p.tip} className="w-full h-full">
                <div className="text-center cursor-default w-full">
                  <p className={`text-xl sm:text-2xl font-bold ${p.cls}`}>{p.count}</p>
                  <p className="text-[10px] text-gray-600 mt-1">{p.label}</p>
                </div>
              </Tooltip>
            ))}
          </div>
          {asArray(pipeline.alerts).length > 0 && (
            <div className="mt-3 space-y-1">
              {asArray(pipeline.alerts).map((a, i) => (
                <div key={i} className="flex items-center gap-2 sm:gap-3 md:gap-4 text-yellow-400 text-xs bg-yellow-500/10 rounded-lg px-2.5 py-1.5">
                  <AlertTriangle size={11} className="flex-shrink-0" /> <span className="min-w-0 break-words">{a}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Layer 2: Evolution Tracker ────────────────────────────────────────────────
function EvolutionTracker({ data, days, setDays, loading }) {
  if (!data && loading) return <Skeleton rows={3} />
  if (!data) return <EmptyState icon={TrendingUp} title="Không tải được Evolution data" sub="Backend offline hoặc chưa có data lịch sử." />

  const kg = data.knowledge_growth || {}
  const evoModules = [
    { key: 'rules',     label: 'Bộ Luật',  tip: 'Số rules được thêm mới trong kỳ này so với kỳ trước'   },
    { key: 'formula',   label: 'Công thức', tip: 'Số công thức viral mới được học và xác nhận'            },
    { key: 'technique', label: 'Kỹ xảo',   tip: 'Kỹ xảo điện ảnh mới được thêm vào thư viện'             },
    { key: 'voice',     label: 'Triết lý',  tip: 'Entries mới trong Founder Voice — triết lý thẩm mỹ'     },
    { key: 'failure',   label: 'Thất bại',  tip: 'Post-mortem mới — AI học thêm từ thất bại'              },
    { key: 'episodes',  label: 'Tập phim',  tip: 'Tập phim được sinh ra trong kỳ này'                     },
  ]

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {/* Period picker */}
      <div className="flex gap-2 sm:gap-3 md:gap-4">
        {[7, 14, 30].map(d => (
          <Tooltip key={d} text={`Xem tiến hóa trong ${d} ngày gần nhất so với ${d} ngày trước đó`}>
            <button onClick={() => setDays(d)}
              className={`inline-flex items-center justify-center min-h-[40px] text-xs px-4 py-1.5 rounded-full border font-medium transition-all ${days === d ? 'border-violet-500/50 text-violet-300 bg-violet-500/10' : 'border-gray-700 text-gray-500 hover:text-gray-300 hover:border-gray-600'}`}>
              {d} ngày
            </button>
          </Tooltip>
        ))}
      </div>

      {/* Summary */}
      {data.summary_line && (
        <div className="flex items-start gap-2 sm:gap-3 md:gap-4 p-3 rounded-xl bg-violet-500/5 border border-violet-500/15 text-sm text-gray-300">
          <TrendingUp size={14} className="text-violet-400 flex-shrink-0 mt-0.5" />
          <span className="min-w-0 break-words">{data.summary_line}</span>
        </div>
      )}

      {/* Knowledge growth — table on md+, stacked cards on mobile */}
      <div className="hidden md:block rounded-xl border border-gray-800 overflow-x-auto">
        <div className="grid grid-cols-4 min-w-[480px] px-4 py-2.5 border-b border-gray-800 bg-gray-900/60 text-[10px] text-gray-600 uppercase tracking-wider">
          <span>Module</span>
          <span className="text-right">Kỳ này</span>
          <span className="text-right">Kỳ trước</span>
          <Tooltip text="Chênh lệch giữa kỳ này và kỳ trước — xanh là tăng, đỏ là giảm">
            <span className="text-right cursor-default">Delta</span>
          </Tooltip>
        </div>
        {evoModules.map(m => {
          const d = kg[m.key]
          if (!d) return null
          return (
            <Tooltip key={m.key} text={m.tip} position="right" maxWidth={260}>
              <div key={m.key} className="grid grid-cols-4 min-w-[480px] px-4 py-3 border-b border-gray-800/60 last:border-0 hover:bg-gray-800/30 cursor-default transition-colors">
                <span className="text-xs text-gray-400">{m.label}</span>
                <span className="text-xs text-white text-right font-mono font-bold">{d.this}</span>
                <span className="text-xs text-gray-600 text-right font-mono">{d.prev}</span>
                <span className="text-right"><DeltaBadge value={d.delta} /></span>
              </div>
            </Tooltip>
          )
        })}
      </div>
      <div className="md:hidden rounded-xl border border-gray-800 divide-y divide-gray-800/60 overflow-hidden">
        {evoModules.map(m => {
          const d = kg[m.key]
          if (!d) return null
          return (
            <div key={m.key} className="px-4 py-3 active:bg-gray-800/30 transition-colors">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-gray-300 font-medium">{m.label}</span>
                <DeltaBadge value={d.delta} />
              </div>
              <div className="flex items-center gap-3 mt-1 text-[11px] font-mono">
                <span className="text-white font-bold">{d.this}</span>
                <span className="text-gray-600">kỳ trước {d.prev}</span>
              </div>
            </div>
          )
        })}
      </div>

      {/* Performance */}
      {data.performance && (
        <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-3 sm:p-4 md:p-5">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Target size={11} /> Hiệu suất
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
            <Tooltip text="Tỷ lệ người xem đến hết video — AI đang cải thiện retention không?" className="w-full h-full">
              <div className="cursor-default w-full">
                <p className="text-[10px] text-gray-600 mb-1">Avg Retention</p>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-1.5">
                  <span className="text-xl font-bold text-white">
                    {data.performance.avg_retention_this != null ? `${data.performance.avg_retention_this}%` : '—'}
                  </span>
                  {data.performance.retention_delta != null && <DeltaBadge value={data.performance.retention_delta} />}
                </div>
              </div>
            </Tooltip>
            <Tooltip text="Lượt xem trung bình mỗi video được sinh ra trong kỳ này" className="w-full h-full">
              <div className="cursor-default w-full">
                <p className="text-[10px] text-gray-600 mb-1">Avg Views</p>
                <span className="text-xl font-bold text-white">
                  {data.performance.avg_views_this != null
                    ? data.performance.avg_views_this >= 1000 ? `${(data.performance.avg_views_this / 1000).toFixed(1)}K` : data.performance.avg_views_this
                    : '—'}
                </span>
              </div>
            </Tooltip>
            <Tooltip text="Số lần Founder phủ quyết quyết định của AI trong kỳ này" className="w-full h-full">
              <div className="cursor-default w-full">
                <p className="text-[10px] text-gray-600 mb-1">Founder Overrides</p>
                <span className="text-xl font-bold text-violet-400">{data.system_activity?.founder_overrides || 0}</span>
              </div>
            </Tooltip>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Layer 3: DNA Diff ──────────────────────────────────────────────────────────
function DnaDiff({ data, days, setDays, loading }) {
  const [expanded, setExpanded] = useState(null)

  if (!data && loading) return <Skeleton rows={3} />
  if (!data) return <EmptyState icon={GitBranch} title="Không tải được DNA Diff" sub="Backend offline hoặc chưa có changelog." />

  const modules = Object.keys(data.by_module || {})

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {/* Period + summary */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
        {[7, 14, 30].map(d => (
          <Tooltip key={d} text={`Xem changelog ${d} ngày gần nhất`}>
            <button onClick={() => setDays(d)}
              className={`inline-flex items-center justify-center min-h-[40px] text-xs px-4 py-1.5 rounded-full border font-medium transition-all ${days === d ? 'border-violet-500/50 text-violet-300 bg-violet-500/10' : 'border-gray-700 text-gray-500 hover:text-gray-300 hover:border-gray-600'}`}>
              {d} ngày
            </button>
          </Tooltip>
        ))}
        <Tooltip text="Tổng số thay đổi được ghi nhận trong kỳ này">
          <span className="ml-auto text-sm font-bold text-white cursor-default">{data.total} thay đổi</span>
        </Tooltip>
      </div>

      {/* Change type badges */}
      {data.by_change_type && Object.keys(data.by_change_type).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(data.by_change_type).map(([type, count]) => {
            const cfg = CHANGE_CFG[type] || { cls: 'text-gray-500 bg-gray-700/30 border-gray-700', label: type }
            return (
              <Tooltip key={type} text={`${cfg.label}: ${count} thay đổi`}>
                <span className={`text-[10px] px-2 py-0.5 rounded-full border font-bold cursor-default ${cfg.cls}`}>
                  {cfg.label} ×{count}
                </span>
              </Tooltip>
            )
          })}
        </div>
      )}

      {data.total === 0 ? (
        <div className="text-center py-16 text-gray-600">
          <GitBranch size={40} className="mx-auto mb-3 opacity-20" />
          <p className="text-sm font-medium">Chưa có thay đổi nào trong {days} ngày qua</p>
          <p className="text-xs mt-1 opacity-70">Dùng Override Console bên phải để ghi thay đổi thủ công</p>
        </div>
      ) : (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          {modules.map(mod => {
            const entries = data.by_module[mod]
            const isOpen  = expanded === mod
            return (
              <div key={mod} className="rounded-xl border border-gray-800 overflow-hidden">
                <Tooltip text={`${entries.length} thay đổi trong module ${MODULE_LABEL[mod] || mod}`} position="right">
                  <button onClick={() => setExpanded(isOpen ? null : mod)}
                    className="w-full flex items-center gap-2 sm:gap-3 md:gap-4 px-4 py-3 hover:bg-gray-800/40 transition-colors text-left">
                    <span className="text-xs font-bold text-gray-300">{MODULE_LABEL[mod] || mod}</span>
                    <span className="text-[10px] bg-gray-800 border border-gray-700 rounded-full px-1.5 py-0.5 text-gray-500">{entries.length}</span>
                    <span className="ml-auto text-gray-600">
                      {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </span>
                  </button>
                </Tooltip>

                <AnimatePresence>
                  {isOpen && (
                    <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}
                      className="overflow-hidden border-t border-gray-800/60">
                      {entries.map(e => {
                        const ccfg = CHANGE_CFG[e.change_type] || CHANGE_CFG.updated
                        return (
                          <div key={e.id} className="px-4 py-3 border-b border-gray-800/40 last:border-0 hover:bg-gray-800/20 transition-colors">
                            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
                              <span className={`text-[9px] px-1.5 py-0.5 rounded border font-bold ${ccfg.cls}`}>{ccfg.label}</span>
                              <span className="text-xs text-white flex-1 min-w-0 font-medium truncate">{e.entity_title}</span>
                              <Tooltip text="Thời điểm thay đổi được ghi nhận">
                                <span className="text-[10px] text-gray-600 flex-shrink-0 cursor-default">{timeAgo(e.created_at)}</span>
                              </Tooltip>
                            </div>
                            {e.reason && <p className="text-[11px] text-gray-500 mt-1.5 flex items-start gap-1"><ChevronRight size={10} className="flex-shrink-0 mt-0.5" /> <span className="min-w-0 break-words">{e.reason}</span></p>}
                            {e.old_value && e.new_value && (
                              <div className="mt-1.5 flex gap-2 sm:gap-3 md:gap-4 text-[10px] bg-gray-900/60 rounded-lg px-2 py-1.5">
                                <span className="text-red-400/70 line-through flex-1 min-w-0 truncate">{(typeof e.old_value === 'string' ? e.old_value : JSON.stringify(e.old_value)).slice(0, 60)}</span>
                                <span className="text-emerald-400/70 flex-1 min-w-0 truncate">→ {(typeof e.new_value === 'string' ? e.new_value : JSON.stringify(e.new_value)).slice(0, 60)}</span>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Layer 4: Proposals ────────────────────────────────────────────────────────
function ProposalsPanel({ data, isAdmin, onRefresh, loading }) {
  const [generating,    setGenerating]    = useState(false)
  const [actionId,      setActionId]      = useState(null)
  const [expanded,      setExpanded]      = useState(null)
  const [rejectReasons, setRejectReasons] = useState({})
  const [implementTarget, setImplementTarget] = useState(null)
  const [filterStatus,  setFilterStatus]  = useState('')

  const proposals = Array.isArray(data) ? data : (data?.proposals ?? data?.items ?? [])

  const filtered = filterStatus ? proposals.filter(p => p.status === filterStatus) : proposals

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      const r = await observabilityApi.generateProposals()
      toast.success(`Đã tạo ${r.data?.created ?? '?'} đề xuất mới từ phân tích data!`, { duration: 4000 })
      onRefresh?.()
    } catch { toast.error('Lỗi tạo proposals') }
    finally { setGenerating(false) }
  }

  const handleApprove = async (id) => {
    setActionId(id)
    try {
      await observabilityApi.approveProposal(id)
      toast.success('Đã phê duyệt đề xuất!')
      onRefresh?.()
    } catch { toast.error('Phê duyệt thất bại') }
    finally { setActionId(null) }
  }

  const handleReject = async (id) => {
    setActionId(id)
    try {
      await observabilityApi.rejectProposal(id, rejectReasons[id] || '')
      toast('Đã từ chối đề xuất.', { icon: '🗑️' })
      setRejectReasons(r => { const n = {...r}; delete n[id]; return n })
      onRefresh?.()
    } catch { toast.error('Từ chối thất bại') }
    finally { setActionId(null) }
  }

  const handleImplement = async () => {
    if (!implementTarget) return
    setActionId(implementTarget.id)
    try {
      await observabilityApi.implementProposal(implementTarget.id, {})
      toast.success('Đề xuất đã được đánh dấu Implemented!')
      setImplementTarget(null)
      onRefresh?.()
    } catch { toast.error('Lỗi implement') }
    finally { setActionId(null) }
  }

  if (!data && loading) return <Skeleton rows={4} />
  if (!data) return <EmptyState icon={Lightbulb} title="Không tải được Proposals" sub="Backend offline hoặc chưa có đề xuất nào." />

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {/* Toolbar */}
      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
        <p className="text-xs text-gray-600">{filtered.length} / {proposals.length} đề xuất</p>
        <div className="flex gap-1 ml-auto overflow-x-auto max-w-full">
          {['', 'pending', 'approved', 'rejected', 'implemented'].map(s => (
            <Tooltip key={s} text={s ? `Lọc: ${s}` : 'Tất cả trạng thái'}>
              <button onClick={() => setFilterStatus(s)}
                className={`inline-flex items-center justify-center min-h-[40px] text-[10px] px-2.5 py-1 rounded-full border transition-all whitespace-nowrap flex-shrink-0 ${filterStatus === s ? 'border-violet-500/50 text-violet-300 bg-violet-500/10' : 'border-gray-700 text-gray-500 hover:text-gray-300'}`}>
                {s || 'Tất cả'}
              </button>
            </Tooltip>
          ))}
        </div>
        {isAdmin && (
          <Tooltip text="AI tự phân tích toàn bộ data hệ thống → tạo đề xuất nâng cấp có ưu tiên" position="left" maxWidth={240}>
            <button onClick={handleGenerate} disabled={generating} className={`${BTN_GHOST} text-xs py-1.5`}>
              <Lightbulb size={12} className={generating ? 'text-yellow-400 animate-pulse' : ''} />
              {generating ? 'Đang phân tích…' : 'Tạo đề xuất'}
            </button>
          </Tooltip>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-600">
          <Lightbulb size={40} className="mx-auto mb-3 opacity-20" />
          <p className="text-sm font-medium">Không có đề xuất nào</p>
          {isAdmin && <p className="text-xs mt-1 opacity-70">Nhấn "Tạo đề xuất" để AI tự phân tích hệ thống</p>}
        </div>
      ) : (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          {filtered.map(p => {
            const isOpen  = expanded === p.id
            const pcfg    = PRIORITY_CFG[p.priority] || PRIORITY_CFG.low
            const scls    = PROPOSAL_STATUS_CLS[p.status] || 'text-gray-500'
            const rr      = rejectReasons[p.id] || ''
            return (
              <div key={p.id} className={`rounded-xl border overflow-hidden ${pcfg.cls}`}>
                <button onClick={() => setExpanded(isOpen ? null : p.id)}
                  className="w-full flex items-center gap-2 sm:gap-3 md:gap-4 px-4 py-3 text-left hover:bg-white/5 transition-colors">
                  <Tooltip text={`Ưu tiên ${p.priority} — ${pcfg.label === 'CRITICAL' ? 'cần xử lý ngay' : pcfg.label === 'HIGH' ? 'cần xử lý sớm' : 'xem xét khi rảnh'}`}>
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded border ${pcfg.cls} flex-shrink-0 cursor-default`}>{pcfg.label}</span>
                  </Tooltip>
                  <span className="text-xs font-semibold text-white flex-1 min-w-0 truncate">{p.title}</span>
                  <Tooltip text={`Trạng thái: ${p.status}`}>
                    <span className={`text-[10px] font-medium flex-shrink-0 cursor-default ${scls}`}>{p.status}</span>
                  </Tooltip>
                  {isOpen ? <ChevronDown size={13} className="text-gray-600 flex-shrink-0" /> : <ChevronRight size={13} className="text-gray-600 flex-shrink-0" />}
                </button>

                <AnimatePresence>
                  {isOpen && (
                    <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}
                      className="overflow-hidden border-t border-white/5">
                      <div className="px-4 py-3 space-y-2 sm:space-y-3 md:space-y-4">
                        {p.problem        && <p className="text-xs text-gray-300 leading-relaxed break-words">{p.problem}</p>}
                        {p.root_cause     && <p className="text-[11px] text-gray-500 italic flex items-start gap-1 break-words"><ChevronRight size={10} className="mt-0.5 flex-shrink-0" />{p.root_cause}</p>}
                        {p.proposal       && <div className="text-xs text-blue-300 bg-blue-500/10 rounded-lg px-3 py-2 flex items-start gap-1.5 break-words"><Lightbulb size={11} className="flex-shrink-0 mt-0.5" />{p.proposal}</div>}
                        {p.evidence       && <p className="text-[10px] text-gray-600 break-words">Evidence: {typeof p.evidence === 'string' ? p.evidence : JSON.stringify(p.evidence)}</p>}

                        {isAdmin && p.status === 'pending' && (
                          <div className="flex gap-2 sm:gap-3 md:gap-4 mt-2 flex-wrap">
                            <Tooltip text="Phê duyệt đề xuất này — đánh dấu để team implement">
                              <button onClick={() => handleApprove(p.id)} disabled={actionId === p.id}
                                className="inline-flex items-center justify-center gap-1 min-h-[40px] px-3 py-1.5 rounded-xl text-xs border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-all disabled:opacity-40">
                                <ThumbsUp size={11} /> Phê duyệt
                              </button>
                            </Tooltip>
                            <div className="flex gap-1 flex-1 min-w-[160px]">
                              <input className="flex-1 min-w-0 px-2.5 py-2 bg-gray-900 border border-gray-700 rounded-xl text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-red-500/50 transition-colors"
                                placeholder="Lý do từ chối…"
                                value={rr}
                                onChange={e => setRejectReasons(r => ({...r, [p.id]: e.target.value}))} />
                              <Tooltip text="Từ chối đề xuất này">
                                <button onClick={() => handleReject(p.id)} disabled={actionId === p.id}
                                  className="inline-flex items-center justify-center gap-1 min-h-[40px] px-3 py-1.5 rounded-xl text-xs border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-all disabled:opacity-40 flex-shrink-0">
                                  <ThumbsDown size={11} /> Từ chối
                                </button>
                              </Tooltip>
                            </div>
                          </div>
                        )}
                        {isAdmin && p.status === 'approved' && (
                          <Tooltip text="Đánh dấu đề xuất này đã được implement vào hệ thống — sẽ đo lường hiệu quả so sánh trước/sau" maxWidth={280}>
                            <button onClick={() => setImplementTarget(p)} disabled={actionId === p.id}
                              className="inline-flex items-center justify-center gap-1 min-h-[40px] px-3 py-1.5 rounded-xl text-xs border border-violet-500/30 text-violet-400 hover:bg-violet-500/10 transition-all disabled:opacity-40">
                              <Check size={11} /> Đánh dấu Implemented
                            </button>
                          </Tooltip>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      )}

      <AnimatePresence>
        {implementTarget && (
          <ConfirmModal
            title="Đánh dấu Implemented?"
            message={`"${implementTarget.title}" sẽ được chuyển sang trạng thái Implemented. AI sẽ ghi nhận như một thay đổi DNA.`}
            confirmLabel="Implemented"
            danger={false}
            onConfirm={handleImplement}
            onCancel={() => setImplementTarget(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ── Layer 5: Prompt Stats ──────────────────────────────────────────────────────
function PromptStatsPanel({ data, loading }) {
  if (!data && loading) return <Skeleton rows={3} />
  if (!data) return <EmptyState icon={BarChart2} title="Không tải được Prompt Stats" sub="Backend offline hoặc chưa có PromptLog data." />

  // Backend (prompt_optimizer_service.get_optimization_report) trả về field phẳng
  // (total_calls, avg_estimated_*_tokens, retry_rate_pct, parse_fail_rate_pct) +
  // section_avg_chars (avg ký tự mỗi section) — không có "summary"/"by_module".
  const modules = data.section_avg_chars || {}
  const hasData = !!data.total_calls

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {/* Summary cards */}
      {hasData && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
          {[
            { label: 'Tổng request',    value: data.total_calls,    tip: 'Tổng số lần gọi AI trong kỳ phân tích' },
            { label: 'Avg tokens',      value: (data.avg_estimated_input_tokens ?? 0) + (data.avg_estimated_output_tokens ?? 0), tip: 'Trung bình tokens mỗi request (input+output) — nếu tăng đều là prompt đang phình' },
            { label: 'Parse fail rate', value: `${data.parse_fail_rate_pct ?? 0}%`, tip: 'Tỷ lệ AI trả về output không thể parse — cần review prompt' },
            { label: 'Retry rate',      value: `${data.retry_rate_pct ?? 0}%`, tip: 'Tỷ lệ request phải retry do lỗi schema/format' },
          ].map(s => (
            <Tooltip key={s.label} text={s.tip} className="w-full h-full">
              <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-3 cursor-default w-full">
                <p className="text-[10px] text-gray-600">{s.label}</p>
                <p className="text-lg font-bold text-white mt-1 font-mono">{s.value ?? '—'}</p>
              </div>
            </Tooltip>
          ))}
        </div>
      )}

      {/* Optimization recommendations */}
      {asArray(data.recommendations).length > 0 && (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5"><Lightbulb size={11} /> Gợi ý tối ưu</p>
          {asArray(data.recommendations).map((r, i) => (
            <div key={i} className="flex items-start gap-2 sm:gap-3 md:gap-4 text-xs text-gray-300 bg-yellow-500/5 border border-yellow-500/15 rounded-xl px-3 py-2.5 break-words">
              <Lightbulb size={12} className="text-yellow-400 flex-shrink-0 mt-0.5" />
              {r}
            </div>
          ))}
        </div>
      )}

      {/* Per-section avg chars — table on md+, stacked cards on mobile */}
      {Object.keys(modules).length > 0 && (
        <>
          <div className="hidden md:block rounded-xl border border-gray-800 overflow-x-auto">
            <div className="grid grid-cols-2 min-w-[320px] px-4 py-2.5 border-b border-gray-800 bg-gray-900/60 text-[10px] text-gray-600 uppercase tracking-wider">
              <span>Module</span>
              <Tooltip text="Trung bình số ký tự section này chiếm trong prompt — càng lớn càng nên nén"><span className="text-right cursor-default">Avg Chars</span></Tooltip>
            </div>
            {Object.entries(modules).map(([mod, chars]) => (
              <div key={mod} className="grid grid-cols-2 min-w-[320px] px-4 py-3 border-b border-gray-800/60 last:border-0 hover:bg-gray-800/20 transition-colors">
                <span className="text-xs text-gray-400">{MODULE_LABEL[mod] || mod}</span>
                <span className="text-xs text-white text-right font-mono">{(chars ?? 0).toLocaleString()}</span>
              </div>
            ))}
          </div>
          <div className="md:hidden space-y-2">
            {Object.entries(modules).map(([mod, chars]) => (
              <div key={mod} className="rounded-xl border border-gray-800 bg-gray-900/40 p-3 flex items-center justify-between">
                <span className="text-xs font-bold text-gray-300">{MODULE_LABEL[mod] || mod}</span>
                <span className="text-xs text-gray-300 font-mono">{(chars ?? 0).toLocaleString()} chars</span>
              </div>
            ))}
          </div>
        </>
      )}

      {!hasData && (
        <div className="text-center py-12 text-gray-600">
          <BarChart2 size={36} className="mx-auto mb-3 opacity-20" />
          <p className="text-sm">{data.message || 'Chưa đủ data PromptLog để phân tích'}</p>
          <p className="text-xs mt-1 opacity-70">Cần có ít nhất một số request AI để tạo báo cáo</p>
        </div>
      )}
    </div>
  )
}

// ── Founder Override Console (Right Panel) ────────────────────────────────────
function OverrideConsole({ isAdmin }) {
  const [messages, setMessages] = useState([{
    role: 'assistant',
    content: `Tao là Override Console — mày có quyền phủ quyết bất kỳ quyết định nào của hệ thống.\n\nNói tự nhiên:\n• "Công thức F003 đang làm mất bản sắc, giảm weight xuống"\n• "Kỹ xảo slow motion dùng quá nhiều, cần nghỉ 2 tuần"\n• "Hook style X đã chết 3 lần rồi, không được dùng nữa"\n\nTao sẽ parse và áp dụng ngay.`,
  }])
  const [input,          setInput]          = useState('')
  const [loading,        setLoading]        = useState(false)
  const [pending,        setPending]        = useState(null)
  const [pendingReason,  setPendingReason]  = useState('')
  const bottomRef = useRef(null)

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const send = async () => {
    if (!input.trim() || loading) return
    const msg = input.trim()
    setInput('')
    setMessages(p => [...p, { role: 'user', content: msg }])
    setLoading(true)
    try {
      const r = await observabilityApi.overrideParse(msg)
      const d = r.data
      if (!d.ok) {
        setMessages(p => [...p, { role: 'assistant', content: 'Tao không parse được lệnh này. Thử nói cụ thể hơn:\n"[module] + [hành động] + [lý do]"' }])
        return
      }
      const parsed = d.parsed
      setPending(parsed)
      const summary = [
        `**Module:** ${MODULE_LABEL[parsed.module] || parsed.module}`,
        `**Hành động:** ${parsed.action}`,
        parsed.target ? `**Đối tượng:** ${parsed.target}` : null,
        `**Lý do:** ${parsed.reason}`,
        parsed.never_again ? `**Never again:** "${parsed.never_again}"` : null,
        parsed.voice_note  ? `**Ghi vào Founder Voice:** "${parsed.voice_note}"` : null,
        '',
        parsed.summary,
        '',
        '⚠️ Xác nhận bên dưới để áp dụng.',
      ].filter(l => l !== null).join('\n')
      setMessages(p => [...p, { role: 'assistant', content: summary }])
    } catch { toast.error('Override Console lỗi') }
    finally { setLoading(false) }
  }

  const apply = async () => {
    if (!pending) return
    setLoading(true)
    try {
      const r = await observabilityApi.overrideApply({ ...pending, reason: pendingReason || pending.reason })
      const d = r.data
      toast.success('Override đã áp dụng vào hệ thống!')
      setPending(null)
      setPendingReason('')
      const actionLines = (d.actions || []).map(a => `  • ${a}`).join('\n')
      setMessages(p => [...p, {
        role: 'assistant',
        content: `✅ Đã áp dụng thành công:\n\n${actionLines}\n\nThay đổi được ghi vào DNA Diff — kiểm tra tab "DNA Diff".`,
      }])
    } catch { toast.error('Áp dụng thất bại') }
    finally { setLoading(false) }
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
  }

  return (
    <div className="flex flex-col h-full bg-gray-950/50">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-800/80 flex-shrink-0">
        <div className="text-xs font-bold text-violet-300 flex items-center gap-1.5">
          <Shield size={12} className="text-violet-400" />
          Founder Override
          <Tooltip text="Mày luôn có tiếng nói cuối cùng. Override console cho phép phủ quyết bất kỳ quyết định nào của AI bằng ngôn ngữ tự nhiên — hệ thống sẽ parse và áp dụng ngay." position="bottom" maxWidth={260}>
            <Info size={11} className="text-gray-600 cursor-help" />
          </Tooltip>
        </div>
        {!isAdmin && <p className="text-[10px] text-gray-600 mt-0.5">Chỉ dành cho admin</p>}
      </div>

      {/* Chat history */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.map((m, i) => (
          <div key={i} className={`flex gap-2 sm:gap-3 md:gap-4 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center mt-0.5 ${m.role === 'user' ? 'bg-violet-500/25' : 'bg-gray-800'}`}>
              {m.role === 'user' ? <Shield size={11} className="text-violet-400" /> : <Bot size={11} className="text-gray-500" />}
            </div>
            <div className={`rounded-2xl px-3 py-2 text-[11px] leading-relaxed max-w-[88%] min-w-0 whitespace-pre-line break-words
              ${m.role === 'user' ? 'bg-violet-500/15 text-gray-200 rounded-tr-sm border border-violet-500/20' : 'bg-gray-800/50 text-gray-400 rounded-tl-sm border border-gray-700/40'}`}>
              {m.content}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex gap-2 sm:gap-3 md:gap-4">
            <div className="w-6 h-6 rounded-full bg-gray-800 flex items-center justify-center">
              <Loader2 size={12} className="animate-spin text-violet-400" />
            </div>
            <div className="bg-gray-800/50 rounded-2xl rounded-tl-sm px-3 py-2.5 text-xs text-gray-500 border border-gray-700/40">
              <div className="flex gap-1 items-center h-3">
                {[0, 0.2, 0.4].map(d => <div key={d} className="w-1 h-1 rounded-full bg-gray-600 animate-bounce" style={{ animationDelay: `${d}s` }} />)}
              </div>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Pending override confirm */}
      <AnimatePresence>
        {pending && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="mx-3 mb-2 overflow-hidden rounded-xl bg-violet-500/10 border border-violet-500/25">
            <div className="p-3 space-y-2 sm:space-y-3 md:space-y-4">
              <p className="text-[10px] font-bold text-violet-300 flex items-center gap-1">
                <Shield size={10} /> Xác nhận Override
              </p>
              <div className="space-y-1 text-[10px]">
                <div><span className="text-gray-500">Module:</span> <span className="text-gray-200 ml-1">{MODULE_LABEL[pending.module] || pending.module}</span></div>
                <div><span className="text-gray-500">Action:</span> <span className="text-gray-200 ml-1">{pending.action}</span></div>
                {pending.target && <div><span className="text-gray-500">Target:</span> <span className="text-gray-200 ml-1">{pending.target}</span></div>}
              </div>
              <div>
                <label className="text-[9px] text-gray-500 block mb-1">Lý do / ghi chú</label>
                <input className="w-full px-2.5 py-2 bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-200 focus:outline-none focus:border-violet-500/50 transition-colors"
                  value={pendingReason || pending.reason || ''}
                  onChange={e => setPendingReason(e.target.value)} />
              </div>
              <div className="flex gap-2 sm:gap-3 md:gap-4">
                <button onClick={apply} disabled={loading} className={`${BTN_PRIMARY} flex-1 text-xs py-1.5`}>
                  <Shield size={11} /> {loading ? 'Đang áp dụng…' : 'Áp dụng Override'}
                </button>
                <button onClick={() => { setPending(null); setPendingReason('') }}
                  aria-label="Hủy override"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-gray-700 text-gray-500 hover:text-white hover:bg-gray-800 transition-all flex-shrink-0">
                  <X size={12} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Input */}
      {isAdmin ? (
        <div className="p-3 border-t border-gray-800/80 flex-shrink-0" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <div className="flex gap-2 items-end">
            <textarea
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Lệnh override tự nhiên… (Enter gửi)"
              className="flex-1 min-w-0 px-3 py-2 bg-gray-900 border border-gray-700 rounded-xl text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors resize-none"
              rows={2}
            />
            <button onClick={send} disabled={loading || !input.trim()} aria-label="Gửi lệnh override" className={`${BTN_PRIMARY} p-2.5 flex-shrink-0`}>
              <Send size={14} />
            </button>
          </div>
        </div>
      ) : (
        <div className="p-3 border-t border-gray-800/80 text-center flex-shrink-0" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <p className="text-xs text-gray-600">Override Console chỉ dành cho admin.</p>
        </div>
      )}
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────
const TABS = [
  { key: 'health',    label: 'Health',       icon: Activity,    tip: 'Layer 1 — Sức khỏe tổng thể: module counts, universe readiness, API metrics, pipeline FFmpeg'       },
  { key: 'evolution', label: 'Evolution',    icon: TrendingUp,  tip: 'Layer 2 — So sánh kỳ này vs kỳ trước: hệ thống đang học thêm hay thoái hóa?'                        },
  { key: 'dna',       label: 'DNA Diff',     icon: GitBranch,   tip: 'Layer 3 — Git-style changelog: chính xác cái gì đã thay đổi, khi nào, tại sao'                      },
  { key: 'proposals', label: 'Đề xuất',      icon: Lightbulb,   tip: 'Layer 4 — AI tự phân tích và đề xuất nâng cấp hệ thống — Founder phê duyệt hoặc từ chối'           },
  { key: 'prompt',    label: 'Prompt Stats', icon: BarChart2,   tip: 'Layer 5 — Báo cáo tối ưu token: chi phí, retry rate, module nào đang phình prompt'                  },
]

export default function ObservabilityPage() {
  const { user } = useAuth()
  const isAdmin  = user?.role === 'admin'
  const [showOverridePanel, setShowOverridePanel] = useState(false)

  const [tab,       setTab]       = useState('health')
  const [health,    setHealth]    = useState(null)
  const [metrics,   setMetrics]   = useState(null)
  const [pipeline,  setPipeline]  = useState(null)
  const [evolution, setEvolution] = useState(null)
  const [dna,       setDna]       = useState(null)
  const [proposals, setProposals] = useState(null)
  const [prompt,    setPrompt]    = useState(null)
  const [days,      setDays]      = useState(7)
  const [loading,   setLoading]   = useState(false)
  const [lastRefresh, setLastRefresh] = useState(null)

  const loadHealth = useCallback(async () => {
    const [hRes, mRes, pRes] = await Promise.all([
      observabilityApi.health(),
      observabilityApi.metrics(7),
      observabilityApi.pipeline(),
    ])
    setHealth(asObject(hRes.data))
    const metricsData = asObject(mRes.data)
    setMetrics({ ...metricsData, alerts: asArray(metricsData.alerts) })
    setPipeline(asObject(pRes.data))
  }, [])

  const loadEvolution = useCallback(async () => {
    const r = await observabilityApi.evolution(days)
    setEvolution(asObject(r.data))
  }, [days])

  const loadDna = useCallback(async () => {
    const r = await observabilityApi.dna(days)
    setDna(asObject(r.data))
  }, [days])

  const loadProposals = useCallback(async () => {
    const r = await observabilityApi.proposals({})
    setProposals(r.data)
  }, [])

  const loadPrompt = useCallback(async () => {
    const r = await observabilityApi.promptStats(30)
    setPrompt(r.data)
  }, [])

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      if (tab === 'health')    await loadHealth()
      if (tab === 'evolution') await loadEvolution()
      if (tab === 'dna')       await loadDna()
      if (tab === 'proposals') await loadProposals()
      if (tab === 'prompt')    await loadPrompt()
      setLastRefresh(new Date())
    } catch (e) {
      toast.error('Không tải được dữ liệu')
    } finally {
      setLoading(false)
    }
  }, [tab, loadHealth, loadEvolution, loadDna, loadProposals, loadPrompt])

  useEffect(() => { refresh() }, [refresh])

  // Current system status from health
  const sysStatus = health?.system_status
  const sysCfg    = STATUS_CFG[sysStatus] || STATUS_CFG.ok

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* ── Header ── */}
      <div className="sticky top-0 z-30 flex flex-col lg:flex-row items-start lg:items-center justify-between px-4 sm:px-6 py-2.5 sm:py-3 lg:py-4 border-b border-gray-800/80 bg-gray-950/95 backdrop-blur-sm flex-shrink-0 gap-2.5 sm:gap-3 lg:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 w-full lg:w-auto">
          <div className="w-8 sm:w-9 h-8 sm:h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center flex-shrink-0 shadow-lg shadow-emerald-500/20">
            <Activity size={15} className="text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-white truncate">Observability Layer</h1>
            <p className="text-[10px] sm:text-xs text-gray-500 truncate">Kính hiển vi — xem hệ thống đang học đúng hướng không</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          {/* System health badge */}
          {health && (
            <Tooltip text={`Trạng thái hệ thống: ${sysCfg.label}. Click refresh để cập nhật`} position="bottom" maxWidth={220}>
              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border cursor-default ${sysCfg.bg}`}>
                <sysCfg.Icon size={12} className={sysCfg.cls} />
                <span className={`text-xs font-bold ${sysCfg.cls}`}>{sysCfg.label}</span>
              </div>
            </Tooltip>
          )}

          {/* Last refresh */}
          {lastRefresh && (
            <Tooltip text="Lần cuối làm mới dữ liệu">
              <span className="text-[10px] text-gray-600 flex items-center gap-1 cursor-default">
                <Clock size={9} /> {timeAgo(lastRefresh.toISOString())}
              </span>
            </Tooltip>
          )}

          <div className="flex items-center gap-2 ml-auto lg:ml-0">
            {/* Refresh button */}
            <Tooltip text="Làm mới dữ liệu tab hiện tại từ server" position="bottom">
              <button onClick={refresh} disabled={loading}
                className={BTN_GHOST}>
                <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                {loading ? 'Đang tải…' : 'Làm mới'}
              </button>
            </Tooltip>

            {/* Founder Override toggle — mobile/tablet only, desktop always shows the panel */}
            <Tooltip text={showOverridePanel ? 'Đóng Founder Override' : 'Mở Founder Override Console'} position="bottom">
              <button
                onClick={() => setShowOverridePanel(!showOverridePanel)}
                aria-label="Toggle Founder Override Console"
                className={`lg:hidden flex-shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition-all ${showOverridePanel ? 'bg-violet-500/25 border-violet-500/50 text-violet-300' : 'bg-violet-500/10 border-violet-500/25 text-violet-400 hover:bg-violet-500/20'}`}
              >
                <Shield size={14} />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      {/* ── Body: left content + right override panel ── */}
      <div className="flex-1 flex overflow-hidden">
        {/* LEFT — tabs + content */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Tab bar */}
          <div className="flex items-center gap-1 px-4 sm:px-6 pt-2.5 sm:pt-3 lg:pt-4 pb-0 flex-shrink-0 border-b border-gray-800/60 overflow-x-auto">
            {TABS.map(({ key, label, icon: Icon, tip }) => (
              <Tooltip key={key} text={tip} position="bottom" maxWidth={280}>
                <button onClick={() => setTab(key)}
                  className={`flex items-center gap-1.5 min-h-[40px] px-4 py-2.5 text-xs font-medium border-b-2 transition-all whitespace-nowrap
                    ${tab === key
                      ? 'border-violet-400 text-violet-300'
                      : 'border-transparent text-gray-500 hover:text-gray-300 hover:border-gray-700'}`}>
                  <Icon size={12} /> {label}
                </button>
              </Tooltip>
            ))}
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5">
            <AnimatePresence mode="wait">
              <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                {tab === 'health'    && <HealthDashboard health={health} metrics={metrics} pipeline={pipeline} loading={loading} />}
                {tab === 'evolution' && <EvolutionTracker data={evolution} days={days} setDays={setDays} loading={loading} />}
                {tab === 'dna'       && <DnaDiff data={dna} days={days} setDays={setDays} loading={loading} />}
                {tab === 'proposals' && <ProposalsPanel data={proposals} isAdmin={isAdmin} onRefresh={loadProposals} loading={loading} />}
                {tab === 'prompt'    && <PromptStatsPanel data={prompt} loading={loading} />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* RIGHT — Override Console: slide-in drawer from the right on mobile/tablet, pinned sidebar on desktop */}
        <AnimatePresence>
          {showOverridePanel && (
            <motion.div
              key="override-backdrop"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/50 lg:hidden"
              onClick={() => setShowOverridePanel(false)}
            />
          )}
        </AnimatePresence>
        <AnimatePresence>
          {showOverridePanel && (
            <motion.aside
              key="override-panel"
              initial={{ x: 300, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 300, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              className="fixed inset-y-0 right-0 z-50 w-[85vw] max-w-xs lg:static lg:z-auto lg:w-80 flex-shrink-0 flex flex-col border-l border-gray-800/80 bg-gray-950 shadow-2xl shadow-black/40 lg:shadow-none overflow-hidden"
            >
              <OverrideConsole isAdmin={isAdmin} />
            </motion.aside>
          )}
        </AnimatePresence>
        {!showOverridePanel && (
          <div className="hidden lg:flex w-80 flex-shrink-0 border-l border-gray-800/80 flex-col overflow-hidden">
            <OverrideConsole isAdmin={isAdmin} />
          </div>
        )}
      </div>
    </div>
  )
}



