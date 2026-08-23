/**
 * Event Radar — Radar Sự kiện Thực tế (Module 17)
 *
 * "Không chạy theo trend — lồng vào Vũ trụ đang có sẵn."
 *
 * Layout:
 *   Top  — Scan button + summary bar (active / upcoming / pending approval)
 *   Left — Active events (detected, matched, approved) with approve/reject
 *   Right — Upcoming recurring events + catalog
 *
 * 3 tabs: Active / Upcoming / All Events
 */

import { useState, useEffect, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Radar, RefreshCw, Loader2, CheckCircle2, XCircle, Clock,
  AlertTriangle, Globe, TrendingUp, Zap, BarChart2, Calendar,
  ChevronRight, ChevronDown, ShieldAlert, Eye, PlusCircle,
  Search, Sparkles, SlidersHorizontal, ArrowUpDown, Info,
  Timer, Layers, BookOpen, Filter,
} from 'lucide-react'
import { eventRadarApi, universeApi } from '@/lib/api'
import { asArray, asObject, asString, unwrapList } from '@/lib/normalize'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { BTN_PRIMARY, BTN_GHOST } from '@/lib/uiTokens'

// ─── Style tokens ─────────────────────────────────────────────────────────────
// INPUT giữ local — focus blue (accent riêng của Event Radar)
const INPUT = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-500/50 transition-colors'

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── Config ───────────────────────────────────────────────────────────────────

const EVENT_TYPE_CONFIG = {
  recurring:        { label: 'Định kỳ',          icon: Calendar,    color: 'text-amber-400',   bg: 'bg-amber-500/15',   border: 'border-amber-500/30' },
  social_trend:     { label: 'Trend MXH',         icon: TrendingUp,  color: 'text-rose-400',    bg: 'bg-rose-500/15',    border: 'border-rose-500/30' },
  social_event:     { label: 'Sự kiện xã hội',    icon: Globe,       color: 'text-blue-400',    bg: 'bg-blue-500/15',    border: 'border-blue-500/30' },
  content_industry: { label: 'Ngành nội dung',    icon: BarChart2,   color: 'text-violet-400',  bg: 'bg-violet-500/15',  border: 'border-violet-500/30' },
}

const RESPONSE_LEVEL_CONFIG = {
  natural_integrate: { label: 'Tích hợp tự nhiên', icon: CheckCircle2,  color: 'text-green-400',  bg: 'bg-green-500/15',  badge: 'MỨC 1' },
  needs_review:      { label: 'Cần xem xét',        icon: AlertTriangle, color: 'text-amber-400',  bg: 'bg-amber-500/15',  badge: 'MỨC 2' },
  high_risk:         { label: 'Rủi ro cao',          icon: ShieldAlert,   color: 'text-red-400',    bg: 'bg-red-500/15',    badge: 'MỨC 3' },
}

const STATUS_CONFIG = {
  detected:   { label: 'Phát hiện', color: 'text-gray-400',   dot: 'bg-gray-500' },
  matched:    { label: 'Đã match',  color: 'text-blue-400',   dot: 'bg-blue-400' },
  approved:   { label: 'Đã duyệt', color: 'text-green-400',  dot: 'bg-green-400' },
  rejected:   { label: 'Từ chối',  color: 'text-red-400',    dot: 'bg-red-400' },
  integrated: { label: 'Đã dùng',  color: 'text-violet-400', dot: 'bg-violet-400' },
  expired:    { label: 'Hết hạn',  color: 'text-gray-700',   dot: 'bg-gray-700' },
}

const UPCOMING_STATUS = {
  now:      { label: 'ĐANG DIỄN RA', color: 'text-green-400', bg: 'bg-green-500/15' },
  soon:     { label: 'SẮP ĐẾN',      color: 'text-amber-400', bg: 'bg-amber-500/15' },
  upcoming: { label: 'Sắp tới',       color: 'text-gray-500',  bg: 'bg-gray-800' },
}

// ─── Help tooltip texts ────────────────────────────────────────────────────────
const EVENT_TYPE_HELP = {
  recurring:        'Sự kiện định kỳ hàng năm (Tết, lễ hội, v.v.) — lên kế hoạch trước 1-3 tháng, dễ tích hợp nhất.',
  social_trend:     'Trend đang viral trên MXH (TikTok sound, hashtag, meme) — cửa sổ ngắn 6-48h, phải phản ứng nhanh.',
  social_event:     'Sự kiện xã hội lớn (thiên tai, biến động) — nhạy cảm, cần xử lý thật thận trọng.',
  content_industry: 'Thay đổi ngành nội dung (thuật toán đổi, đối thủ ra format mới) — mục đích tình báo chiến lược.',
}

const RESPONSE_LEVEL_HELP = {
  natural_integrate: 'MỨC 1 — Khớp tự nhiên hoàn toàn với Universe. Agent tự tích hợp vào kịch bản tiếp theo trong 24h, không cần hỏi Founder.',
  needs_review:      'MỨC 2 — Có yếu tố phù hợp nhưng cần cẩn thận. Agent phác thảo ý tưởng và yêu cầu Founder duyệt trong 2h.',
  high_risk:         'MỨC 3 — Rủi ro cao: nhạy cảm chính trị, tôn giáo, hoặc thảm họa. Hệ thống BLOCK hoàn toàn, chỉ gửi báo cáo tình báo cho Founder.',
}

const STATUS_HELP = {
  detected:   'Hệ thống vừa phát hiện từ web scan. Đang chờ phân tích và match với Universe.',
  matched:    'Đã phân tích và tìm thấy Universe phù hợp để tích hợp. Sẵn sàng hành động.',
  approved:   'Founder đã duyệt — sẵn sàng đưa vào kịch bản ngay lập tức.',
  rejected:   'Founder từ chối — sự kiện này sẽ không được tích hợp vào bất kỳ kịch bản nào.',
  integrated: 'Đã được tích hợp thành công vào kịch bản. Nhiệm vụ hoàn thành.',
  expired:    'Đã quá cửa sổ thời gian — trend đã hạ nhiệt, không còn giá trị tích hợp.',
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function timeAgo(isoStr) {
  if (!isoStr) return ''
  const diff = Date.now() - new Date(isoStr).getTime()
  const h = Math.floor(diff / 3600000)
  const d = Math.floor(h / 24)
  if (d > 0) return `${d}d trước`
  if (h > 0) return `${h}h trước`
  return 'vừa xong'
}

function windowLabel(hours) {
  if (!hours) return '?'
  if (hours >= 24) return `${Math.round(hours / 24)}d`
  return `${hours}h`
}

function calcTimeRemaining(expiresAt, windowHours) {
  if (!expiresAt) return null
  const diff = new Date(expiresAt).getTime() - Date.now()
  if (diff <= 0) return { text: 'Hết hạn', urgent: true, pct: 0, expired: true }
  const h = Math.floor(diff / 3600000)
  const m = Math.floor((diff % 3600000) / 60000)
  const totalMs = (windowHours || 48) * 3600000
  const pct = Math.min(100, Math.max(0, (diff / totalMs) * 100))
  return {
    text: h > 24 ? `còn ${Math.floor(h / 24)}d ${h % 24}h` : h > 0 ? `còn ${h}h ${m}m` : `còn ${m}m`,
    urgent: h < 6,
    soon: h < 24,
    pct,
    expired: false,
  }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SummaryBar({ active, upcoming, pendingApproval }) {
  const items = [
    {
      label: 'Sự kiện đang hoạt động',
      value: active,
      color: 'text-green-400',
      bg: 'bg-green-500/10',
      border: 'border-green-500/20',
      icon: Radar,
      tooltip: 'Tổng số sự kiện đang trong cửa sổ thời gian — chưa hết hạn và chưa bị từ chối.',
    },
    {
      label: 'Sắp diễn ra (30 ngày)',
      value: upcoming,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10',
      border: 'border-amber-500/20',
      icon: Calendar,
      tooltip: 'Sự kiện định kỳ sắp đến trong 30 ngày tới — đang ở trạng thái ĐANG DIỄN RA hoặc SẮP ĐẾN.',
    },
    {
      label: 'Chờ phê duyệt (Mức 2)',
      value: pendingApproval,
      color: 'text-rose-400',
      bg: 'bg-rose-500/10',
      border: 'border-rose-500/20',
      icon: AlertTriangle,
      tooltip: 'Sự kiện Mức 2 (cần xem xét) đang chờ Founder duyệt. Cần xử lý trong 2h để không bỏ lỡ cửa sổ thời gian.',
    },
  ]
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
      {items.map(({ label, value, color, bg, border, icon: Icon, tooltip }) => (
        <Tooltip key={label} text={tooltip} maxWidth={260} position="bottom" className="w-full h-full">
          <div className={`${bg} rounded-xl p-3 sm:p-4 md:p-5 border ${border} w-full cursor-help hover:brightness-110 transition-all`}>
            <div className="flex items-center justify-between mb-1">
              <div className={`text-xl sm:text-2xl font-bold ${color}`}>{value}</div>
              <Icon size={16} className={`${color} opacity-50`} />
            </div>
            <div className="text-gray-500 text-xs">{label}</div>
          </div>
        </Tooltip>
      ))}
    </div>
  )
}

function EventCard({ event, onApprove, onReject, approvingId, rejectingId, universes }) {
  const typeConf   = EVENT_TYPE_CONFIG[event.event_type]   || EVENT_TYPE_CONFIG.social_trend
  const levelConf  = RESPONSE_LEVEL_CONFIG[event.response_level] || RESPONSE_LEVEL_CONFIG.needs_review
  const statusConf = STATUS_CONFIG[event.status] || STATUS_CONFIG.detected
  const TypeIcon   = typeConf.icon
  const LevelIcon  = levelConf.icon

  const isPending    = event.status === 'detected' || event.status === 'matched'
  const isLevel1     = event.response_level === 'natural_integrate'
  const isLevel2     = event.response_level === 'needs_review'
  const isLevel3     = event.response_level === 'high_risk'
  const isRejected   = event.status === 'rejected'
  const isApproved   = event.status === 'approved'
  const isIntegrated = event.status === 'integrated'
  const isExpired    = event.status === 'expired'

  // Can generate a script manually:
  // - Level 1 events at any active status (auto-integrated, but manual is allowed)
  // - Level 2 events ONLY after Founder approval
  // Mirrors the backend's guard in generate_script_from_event (realworld_event.py):
  // blocks high_risk, blocks needs_review-without-approval, and blocks rejected/expired.
  const canGenerateScript = !isRejected && !isExpired && !isLevel3 && (isLevel1 ? !isIntegrated : isApproved)

  const [expanded, setExpanded]         = useState(false)
  const [scriptUniverseId, setScriptUniverseId] = useState('')
  const [scriptUrgency, setScriptUrgency]       = useState(2)
  const [generatingScript, setGeneratingScript] = useState(false)
  const [showScriptForm, setShowScriptForm]     = useState(false)

  const timeRemaining = useMemo(
    () => calcTimeRemaining(event.expires_at, event.time_window_hours),
    [event.expires_at, event.time_window_hours],
  )

  const handleGenerateScript = async () => {
    if (!scriptUniverseId) { toast.error('Chọn Universe trước'); return }
    setGeneratingScript(true)
    try {
      const r = await eventRadarApi.generateScript(event.id, {
        universe_id:   parseInt(scriptUniverseId),
        urgency_hours: scriptUrgency,
      })
      toast.success(`Kịch bản đã sinh! Episode #${r.data?.episode_id || '?'}`)
      setShowScriptForm(false)
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Không thể sinh kịch bản — kiểm tra Universe đã có Arc và Nhân vật chưa.')
    } finally { setGeneratingScript(false) }
  }

  const urgencyBarColor = timeRemaining?.urgent ? 'bg-red-500'
    : timeRemaining?.soon  ? 'bg-amber-500'
    : 'bg-blue-500'

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`bg-gray-900 rounded-xl border overflow-hidden transition-all ${
        isRejected   ? 'border-gray-800 opacity-40' :
        isLevel3     ? 'border-red-900/40 hover:border-red-800/60' :
        isIntegrated ? 'border-violet-700/30 hover:border-violet-600/40' :
                       `${typeConf.border} hover:border-opacity-80`
      }`}
    >
      {/* Urgency bar — visual countdown of time window */}
      {timeRemaining && !isRejected && (
        <Tooltip text={`Cửa sổ thời gian: ${timeRemaining.text} — ${timeRemaining.urgent ? 'CẦN XỬ LÝ NGAY!' : timeRemaining.soon ? 'Còn ít thời gian' : 'Còn thời gian'}`} position="bottom" maxWidth={260}>
          <div className="h-1 bg-gray-800 cursor-help">
            <div
              className={`h-full transition-all ${urgencyBarColor} ${timeRemaining.urgent ? 'animate-pulse' : ''}`}
              style={{ width: `${timeRemaining.pct}%` }}
            />
          </div>
        </Tooltip>
      )}

      <div className="p-4">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4 mb-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Tooltip text={EVENT_TYPE_HELP[event.event_type] || typeConf.label} maxWidth={270}>
              <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${typeConf.bg} ${typeConf.color} cursor-help`}>
                <TypeIcon size={11} /> {typeConf.label}
              </span>
            </Tooltip>
            <Tooltip text={RESPONSE_LEVEL_HELP[event.response_level] || levelConf.label} maxWidth={280}>
              <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${levelConf.bg} ${levelConf.color} cursor-help`}>
                <LevelIcon size={11} /> {levelConf.badge} — {levelConf.label}
              </span>
            </Tooltip>
            {event.is_sensitive && (
              <Tooltip text="Nội dung nhạy cảm — cần cực kỳ thận trọng khi tích hợp. Đảm bảo không gây phản cảm hoặc hiểu sai ý.">
                <span className="text-xs px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 font-medium cursor-help">⚠️ nhạy cảm</span>
              </Tooltip>
            )}
            {event.is_political && (
              <Tooltip text="Liên quan đến chính trị — rủi ro cao về brand safety. Hệ thống đã chặn tự động.">
                <span className="text-xs px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-400 font-medium cursor-help">🏛️ chính trị</span>
              </Tooltip>
            )}
          </div>
          <Tooltip text={STATUS_HELP[event.status] || ''} maxWidth={220} position="left">
            <div className="flex items-center gap-1 text-gray-600 text-xs cursor-help shrink-0">
              <span className={`w-1.5 h-1.5 rounded-full ${statusConf.dot}`} />
              <span className={statusConf.color}>{statusConf.label}</span>
            </div>
          </Tooltip>
        </div>

        {/* Title */}
        <h3 className="text-gray-100 font-semibold text-sm leading-snug mb-1.5 break-words">{event.title}</h3>

        {/* Summary */}
        {event.summary && (
          <p className="text-gray-500 text-xs leading-relaxed mb-2.5 line-clamp-2">{event.summary}</p>
        )}

        {/* Meta row */}
        <div className="flex items-center gap-3 text-gray-600 text-xs mb-2.5 flex-wrap">
          <Tooltip text={`Cửa sổ thời gian tổng cộng: ${event.time_window_hours}h. Sau khoảng này, trend sẽ hạ nhiệt và không còn giá trị tích hợp.`} maxWidth={260}>
            <span className="flex items-center gap-1 cursor-help">
              <Timer size={10} /> Cửa sổ: {windowLabel(event.time_window_hours)}
            </span>
          </Tooltip>
          {event.social_emotion && (
            <Tooltip text="Cảm xúc đang lan tràn trên mạng xã hội liên quan đến sự kiện này — dùng để match với Universe đang cần cảm xúc tương tự.">
              <span className="cursor-help">💬 {event.social_emotion}</span>
            </Tooltip>
          )}
          <span className="text-gray-700">{timeAgo(event.detected_at)}</span>
          {timeRemaining && !timeRemaining.expired && (
            <Tooltip text={`Còn lại ${timeRemaining.text} trong cửa sổ trend. ${timeRemaining.urgent ? '⚠️ Hành động ngay!' : ''}`} maxWidth={220}>
              <span className={`font-medium cursor-help flex items-center gap-1 ${timeRemaining.urgent ? 'text-red-400' : timeRemaining.soon ? 'text-amber-400' : 'text-gray-600'}`}>
                <Clock size={10} /> {timeRemaining.text}
              </span>
            </Tooltip>
          )}
          {timeRemaining?.expired && (
            <span className="text-gray-700 italic text-xs">hết hạn</span>
          )}
        </div>

        {/* Universe matches */}
        {asArray(event.universe_matches).length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2.5">
            {event.universe_matches.slice(0, 3).map((m, i) => (
              <Tooltip
                key={i}
                text={`Match score: ${m.match_score?.toFixed(1)} điểm | Lý do: ${m.match_reason || 'Phân tích tự động'} | Angle: ${m.suggested_angle || '—'}`}
                maxWidth={300}
                position={i === 0 ? 'bottom' : 'bottom'}
              >
                <span className="inline-flex items-center gap-1 max-w-[200px] text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded-full cursor-help">
                  <span className="truncate min-w-0">🌐 {m.universe_name}</span>
                  <span className="opacity-60 shrink-0">({m.match_score?.toFixed(1)})</span>
                </span>
              </Tooltip>
            ))}
            {event.universe_matches.length > 3 && (
              <span className="text-xs text-gray-700 self-center">+{event.universe_matches.length - 3} Universe nữa</span>
            )}
          </div>
        )}

        {/* Suggested angle — top match */}
        {event.universe_matches?.[0]?.suggested_angle && (
          <div className="bg-gray-800/60 rounded-lg p-2.5 text-gray-400 text-xs mb-3 border border-gray-700/60 break-words">
            <span className="text-gray-600">💡 Angle gợi ý: </span>
            {event.universe_matches[0].suggested_angle}
          </div>
        )}

        {/* No universe match notice */}
        {event.universe_matches?.length === 0 && (
          <div className="text-xs text-gray-700 italic mb-2">
            Chưa tìm được Universe phù hợp — chọn thủ công khi sinh kịch bản.
          </div>
        )}

        {/* ── Expand panel ─────────────────────────────────────────── */}
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden"
            >
              <div className="mt-0.5 mb-3 space-y-2 sm:space-y-3 md:space-y-4">
                {/* All match details */}
                {event.universe_matches?.length > 1 && (
                  <div className="bg-blue-500/5 border border-blue-500/15 rounded-lg p-3 text-xs space-y-1.5">
                    <div className="text-blue-400 font-semibold mb-1 flex items-center gap-1.5">
                      <Layers size={11} /> Tất cả Universe phù hợp:
                    </div>
                    {asArray(event.universe_matches).map((m, i) => (
                      <div key={i} className="flex items-start gap-2 sm:gap-3 md:gap-4 py-0.5 border-b border-blue-500/10 last:border-0">
                        <span className="text-blue-300 font-medium shrink-0 w-28 truncate">{m.universe_name}</span>
                        <span className="text-gray-600 flex-1 min-w-0 leading-relaxed break-words">{m.match_reason || 'match tự động'}</span>
                        <span className="text-blue-400 shrink-0 font-bold">{m.match_score?.toFixed(1)}pt</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* All angles from first match */}
                {event.universe_matches?.[0] && (
                  <div className="bg-gray-800/50 rounded-lg p-2.5 text-xs border border-gray-700/50">
                    <div className="text-gray-500 font-semibold mb-1 flex items-center gap-1"><BookOpen size={10} /> Angle tích hợp gợi ý:</div>
                    <div className="text-gray-400 break-words">{event.universe_matches[0].suggested_angle || 'Chưa có gợi ý cụ thể'}</div>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Expand toggle */}
        <button
          onClick={() => setExpanded(e => !e)}
          className="text-xs text-gray-600 hover:text-gray-400 transition-colors mb-3 flex items-center gap-1"
        >
          <ChevronRight size={10} className={`transition-transform ${expanded ? 'rotate-90' : ''}`} />
          {expanded ? 'Thu gọn' : `Xem chi tiết${event.universe_matches?.length > 1 ? ` (${event.universe_matches.length} Universe)` : ''}`}
        </button>

        {/* ── Level 3 warning ──────────────────────────────────────── */}
        {isLevel3 && (
          <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-3 text-xs mb-3">
            <div className="text-red-400 font-semibold flex items-center gap-1.5 mb-1">
              <ShieldAlert size={12} /> MỨC 3 — Hệ thống KHÔNG tự sinh kịch bản
            </div>
            <div className="text-gray-500 leading-relaxed">
              Đây là sự kiện rủi ro cao. Hệ thống đã block hoàn toàn việc ăn theo. Đây chỉ là báo cáo tình báo — Founder tự quyết định có phản ứng không và như thế nào.
            </div>
          </div>
        )}

        {/* ── Approve / Reject (Level 2 pending) ──────────────────── */}
        {isLevel2 && isPending && (
          <div className="flex gap-2 sm:gap-3 md:gap-4 mb-2">
            <Tooltip
              text="Phê duyệt — Bạn xác nhận sự kiện này phù hợp để tích hợp vào kịch bản. Agent sẽ thực hiện trong vòng 2h."
              maxWidth={260}
            >
              <button
                onClick={() => onApprove(event.id)}
                disabled={approvingId === event.id}
                className="flex-1 flex items-center justify-center gap-1.5 py-1.5 min-h-[40px] rounded-lg bg-green-500/15 border border-green-500/30 text-green-400 text-xs font-medium hover:bg-green-500/25 transition-colors disabled:opacity-50"
              >
                {approvingId === event.id ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                Duyệt — tích hợp
              </button>
            </Tooltip>
            <Tooltip
              text="Từ chối — Sự kiện này không phù hợp hoặc rủi ro. Sẽ không được đưa vào bất kỳ kịch bản nào."
              maxWidth={240}
            >
              <button
                onClick={() => onReject(event.id)}
                disabled={rejectingId === event.id}
                className="flex-1 flex items-center justify-center gap-1.5 py-1.5 min-h-[40px] rounded-lg bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-medium hover:bg-red-500/25 transition-colors disabled:opacity-50"
              >
                {rejectingId === event.id ? <Loader2 size={12} className="animate-spin" /> : <XCircle size={12} />}
                Từ chối
              </button>
            </Tooltip>
          </div>
        )}

        {/* ── Generate Script (Level 1 always, Level 2 after approval) */}
        {canGenerateScript && (
          <div className="mt-1">
            {!showScriptForm ? (
              <Tooltip
                text={
                  isLevel1
                    ? 'Mức 1 không cần duyệt — sinh kịch bản ngay. AI lồng ghép sự kiện này vào Universe một cách tự nhiên.'
                    : 'Đã được Founder phê duyệt — sinh kịch bản đặc biệt ngay bây giờ.'
                }
                maxWidth={280}
              >
                <button
                  onClick={() => setShowScriptForm(true)}
                  className={`w-full flex items-center justify-center gap-1.5 py-1.5 min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                    isApproved
                      ? 'bg-violet-500/15 border border-violet-500/30 text-violet-400 hover:bg-violet-500/25'
                      : 'bg-blue-500/10 border border-blue-500/20 text-blue-400 hover:bg-blue-500/20'
                  }`}
                >
                  <Sparkles size={12} />
                  {isLevel1 ? 'Sinh Kịch Bản Ngay' : 'Sinh Kịch Bản Đặc Biệt'}
                </button>
              </Tooltip>
            ) : (
              <div className="bg-violet-500/5 border border-violet-500/20 rounded-lg p-3 space-y-2 sm:space-y-3 md:space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-violet-400 flex items-center gap-1.5">
                    <Sparkles size={11} /> Sinh kịch bản từ sự kiện này
                  </p>
                  <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${levelConf.bg} ${levelConf.color}`}>
                    {levelConf.badge}
                  </span>
                </div>
                <Tooltip text="Chọn Universe mà kịch bản sẽ được sinh ra. Sự kiện sẽ được lồng ghép tự nhiên vào lore của Universe đó." maxWidth={280} position="top" className="w-full">
                  <select
                    value={scriptUniverseId}
                    onChange={e => setScriptUniverseId(e.target.value)}
                    className={INPUT + ' text-xs'}
                  >
                    <option value="">— Chọn Universe để sinh kịch bản —</option>
                    {(universes || []).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </Tooltip>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
                  <Tooltip text="Urgency (giờ): độ khẩn cấp của kịch bản. Thấp hơn = AI sinh nhanh hơn và ưu tiên lồng trend. Khuyến nghị: 2-6h cho trend nóng, 24h cho sự kiện định kỳ." position="top" maxWidth={280}>
                    <label className="text-xs text-gray-400 flex-shrink-0 cursor-help flex items-center gap-1">
                      <Timer size={10} /> Urgency:
                    </label>
                  </Tooltip>
                  <input
                    type="number" min="1" max="72" value={scriptUrgency}
                    onChange={e => setScriptUrgency(parseInt(e.target.value) || 2)}
                    className="w-16 px-2 py-1 min-h-[40px] bg-gray-950 border border-gray-700 rounded-lg text-xs text-gray-200 text-center focus:outline-none focus:border-blue-500/50"
                  />
                  <span className="text-xs text-gray-500">giờ</span>
                  <span className="text-xs text-gray-700 sm:ml-auto">(1-72h)</span>
                </div>
                <div className="flex gap-2 sm:gap-3 md:gap-4">
                  <button
                    onClick={() => setShowScriptForm(false)}
                    className="flex-1 text-xs py-1.5 min-h-[40px] rounded-lg text-gray-400 hover:bg-gray-800 border border-gray-700 transition-colors"
                  >Huỷ</button>
                  <button
                    onClick={handleGenerateScript}
                    disabled={generatingScript || !scriptUniverseId}
                    className="flex-1 text-xs py-1.5 min-h-[40px] rounded-lg bg-violet-500/20 text-violet-400 hover:bg-violet-500/30 flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                  >
                    {generatingScript ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
                    {generatingScript ? 'Đang sinh...' : 'Sinh ngay'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Integrated indicator */}
        {isIntegrated && (
          <div className="mt-2 flex items-center gap-1.5 text-xs text-violet-400">
            <CheckCircle2 size={11} /> Đã tích hợp thành công vào kịch bản
          </div>
        )}

        {/* Source link */}
        {event.source_url && (
          <a href={event.source_url} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-gray-700 text-xs hover:text-gray-400 transition-colors mt-2">
            <Eye size={10} /> xem nguồn gốc
          </a>
        )}
      </div>
    </motion.div>
  )
}

function UpcomingCard({ event }) {
  const cfg = UPCOMING_STATUS[event.status] || UPCOMING_STATUS.upcoming
  const [expanded, setExpanded] = useState(false)
  const hasDetails = (asArray(event.content_angles).length > 0) || (asArray(event.genre_fit).length > 0)

  return (
    <div className="flex items-start gap-3 py-3 border-b border-gray-800 last:border-0">
      <div className="w-1 rounded-full shrink-0 self-stretch" style={{ background: event.color, minHeight: 36 }} />
      <div className="flex-1 min-w-0">
        {/* Row 1: name + status badge */}
        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-0.5 flex-wrap">
          <span className="text-gray-200 text-sm font-medium break-words">{event.name}</span>
          <Tooltip text={`Trạng thái: ${cfg.label} — ${event.days_until > 0 ? `Còn ${event.days_until} ngày` : 'Đang diễn ra'}`} position="right">
            <span className={`text-xs px-1.5 py-0.5 rounded font-bold ${cfg.color} ${cfg.bg} cursor-help shrink-0`}>
              {cfg.label}
            </span>
          </Tooltip>
          {event.is_sensitive && (
            <Tooltip text="Cần xử lý cực kỳ nhạy cảm khi tích hợp vào nội dung — xem kỹ trước khi làm.">
              <span className="text-xs px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 font-medium cursor-help shrink-0">⚠️ nhạy cảm</span>
            </Tooltip>
          )}
        </div>

        {/* Row 2: days info */}
        <div className="flex items-center gap-3 text-gray-500 text-xs mb-0.5 flex-wrap">
          <span>{event.days_until > 0 ? `${event.days_until} ngày nữa` : 'Đang diễn ra'}</span>
          <Tooltip text={`Sự kiện kéo dài ${event.duration_days} ngày — bắt đầu chuẩn bị nội dung trước ${event.plan_ahead_days ?? 21} ngày.`}>
            <span className="cursor-help">· kéo dài {event.duration_days} ngày</span>
          </Tooltip>
          <Tooltip text={`Ngày điển hình hàng năm: tháng ${event.typical_month}${event.typical_day ? `/${event.typical_day}` : ''}`}>
            <span className="text-gray-700 cursor-help">📅 {event.typical_month}/{event.typical_day || '?'}</span>
          </Tooltip>
        </div>

        {/* Row 3: social emotion */}
        {event.social_emotion && (
          <Tooltip text="Cảm xúc xã hội chủ đạo liên quan đến sự kiện này — dùng để match với Universe đang cần cảm xúc tương ứng.">
            <div className="text-gray-600 text-xs mb-1 cursor-help">💬 {event.social_emotion}</div>
          </Tooltip>
        )}

        {/* Arc stage fit pills */}
        {asArray(event.arc_stage_fit).length > 0 && (
          <div className="flex gap-1 mt-1 flex-wrap">
            {asArray(event.arc_stage_fit).map(s => (
              <Tooltip key={s} text={`Arc stage "${s}" phù hợp với sự kiện này — Universe đang ở stage này nên ưu tiên làm.`} position="bottom">
                <span className="text-xs text-gray-600 bg-gray-800 px-1.5 py-0.5 rounded cursor-help">{s}</span>
              </Tooltip>
            ))}
          </div>
        )}

        {/* Expand toggle */}
        {hasDetails && (
          <>
            <button
              onClick={() => setExpanded(e => !e)}
              className="text-xs text-gray-600 hover:text-gray-400 mt-1.5 flex items-center gap-0.5 transition-colors"
            >
              <ChevronRight size={9} className={`transition-transform ${expanded ? 'rotate-90' : ''}`} />
              {expanded ? 'Thu gọn' : 'Xem angle & thể loại'}
            </button>

            <AnimatePresence initial={false}>
              {expanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="overflow-hidden"
                >
                  <div className="mt-2 space-y-2 sm:space-y-3 md:space-y-4">
                    {/* Genre fit */}
                    {asArray(event.genre_fit).length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs text-gray-600">Thể loại phù hợp:</span>
                        {asArray(event.genre_fit).map(g => (
                          <span key={g} className="text-xs bg-violet-500/10 text-violet-400 px-1.5 py-0.5 rounded border border-violet-500/20">{g}</span>
                        ))}
                      </div>
                    )}
                    {/* Content angles */}
                    {asArray(event.content_angles).length > 0 && (
                      <div className="space-y-1">
                        <div className="text-xs text-gray-600 font-semibold">💡 Angle tích hợp gợi ý:</div>
                        {event.content_angles.map((a, i) => (
                          <div key={i} className="text-xs text-gray-500 flex items-start gap-1.5 leading-relaxed">
                            <span className="text-gray-700 shrink-0 mt-0.5">•</span>
                            <span className="min-w-0 break-words">{a}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </div>
    </div>
  )
}

// ─── Create Event Modal ───────────────────────────────────────────────────────

function CreateEventModal({ onClose, onCreated }) {
  const [form, setForm] = useState({
    title: '', summary: '', event_type: 'social_trend',
    social_emotion: '', time_window_hours: 48,
    source_url: '', is_political: false, is_sensitive: false,
  })
  const [saving, setSaving] = useState(false)

  const handleSubmit = async () => {
    if (!form.title.trim()) { toast.error('Nhập tiêu đề sự kiện'); return }
    setSaving(true)
    try {
      await eventRadarApi.create(form)
      toast.success('Đã ghi nhận sự kiện — hệ thống sẽ match với Universe và phân tích phản ứng.')
      onCreated()
      onClose()
    } catch (e) {
      const detail = e?.response?.data?.detail
      toast.error(typeof detail === 'string' ? detail : 'Không thể tạo sự kiện — kiểm tra kết nối backend.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 md:p-5">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl"
      >
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center shrink-0">
            <PlusCircle className="text-blue-400" size={18} />
          </div>
          <div>
            <h2 className="text-white font-bold text-base">📡 Ghi nhận sự kiện thủ công</h2>
            <p className="text-gray-600 text-xs mt-0.5">Thêm sự kiện bên ngoài không qua AI scan. Hệ thống sẽ tự phân tích và match Universe.</p>
          </div>
        </div>

        <div className="space-y-3">
          {/* Title */}
          <div>
            <Tooltip text="Tiêu đề mô tả ngắn gọn sự kiện — ví dụ: 'TikTok sound Việt Nam đang viral tháng 4/2026'" maxWidth={300} position="right">
              <label className="text-xs text-gray-500 mb-1 flex items-center gap-1 cursor-help">
                Tiêu đề sự kiện <span className="text-red-400">*</span> <Info size={10} className="opacity-50" />
              </label>
            </Tooltip>
            <input
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2 text-gray-200 text-sm placeholder-gray-600 focus:outline-none focus:border-blue-500/50 transition-colors"
              placeholder="Ví dụ: Hashtag #XYZ đang viral trên TikTok Việt Nam"
              value={form.title}
              onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
            />
          </div>

          {/* Summary */}
          <div>
            <Tooltip text="Mô tả thêm bối cảnh, nguyên nhân hoặc ảnh hưởng của sự kiện. Càng chi tiết thì AI match Universe càng chính xác." maxWidth={300} position="right">
              <label className="text-xs text-gray-500 mb-1 flex items-center gap-1 cursor-help">
                Mô tả ngắn <Info size={10} className="opacity-50" />
              </label>
            </Tooltip>
            <textarea
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2 text-gray-200 text-sm placeholder-gray-600 focus:outline-none focus:border-blue-500/50 resize-none transition-colors"
              rows={3}
              placeholder="Bối cảnh, nguyên nhân, ảnh hưởng... (tùy chọn nhưng khuyến nghị)"
              value={form.summary}
              onChange={e => setForm(p => ({ ...p, summary: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            {/* Event type */}
            <div>
              <Tooltip text="Phân loại xác định cách hệ thống phản ứng: Định kỳ & Trend MXH → tự động; Xã hội & Ngành → cần xem xét." maxWidth={280} position="right">
                <label className="text-xs text-gray-500 mb-1 flex items-center gap-1 cursor-help">
                  Loại sự kiện <Info size={10} className="opacity-50" />
                </label>
              </Tooltip>
              <select
                className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2 text-gray-200 text-sm focus:outline-none focus:border-blue-500/50 transition-colors"
                value={form.event_type}
                onChange={e => setForm(p => ({ ...p, event_type: e.target.value }))}
              >
                <option value="recurring">🗓️ Định kỳ (lễ, Tết…)</option>
                <option value="social_trend">🔥 Trend MXH (viral)</option>
                <option value="social_event">🌍 Sự kiện xã hội</option>
                <option value="content_industry">📊 Ngành nội dung</option>
              </select>
            </div>

            {/* Time window */}
            <div>
              <Tooltip text="Cửa sổ thời gian: bao nhiêu giờ sự kiện còn 'nóng'? Sau đó trend sẽ hạ nhiệt. Trend TikTok: 6-24h. Lễ lớn: 168h+" maxWidth={280} position="left">
                <label className="text-xs text-gray-500 mb-1 flex items-center gap-1 cursor-help">
                  Cửa sổ thời gian (giờ) <Info size={10} className="opacity-50" />
                </label>
              </Tooltip>
              <input
                type="number"
                className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2 text-gray-200 text-sm focus:outline-none focus:border-blue-500/50 transition-colors"
                placeholder="48"
                value={form.time_window_hours}
                onChange={e => setForm(p => ({ ...p, time_window_hours: parseInt(e.target.value) || 48 }))}
              />
            </div>
          </div>

          {/* Social emotion */}
          <div>
            <Tooltip text="Cảm xúc tập thể đang lan trên MXH liên quan sự kiện — ví dụ: 'Lo lắng / Đồng cảm', 'Hứng thú / Tò mò'. AI dùng để match Universe." maxWidth={300} position="right">
              <label className="text-xs text-gray-500 mb-1 flex items-center gap-1 cursor-help">
                Cảm xúc xã hội <Info size={10} className="opacity-50" />
              </label>
            </Tooltip>
            <input
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2 text-gray-200 text-sm placeholder-gray-600 focus:outline-none focus:border-blue-500/50 transition-colors"
              placeholder="VD: Lo lắng / Đồng cảm  |  Hứng thú / Tò mò  |  Tự hào / Phấn khích"
              value={form.social_emotion}
              onChange={e => setForm(p => ({ ...p, social_emotion: e.target.value }))}
            />
          </div>

          {/* Source URL */}
          <div>
            <Tooltip text="Link nguồn để tra cứu sau — bài báo, post TikTok, tweet, v.v. Không bắt buộc." maxWidth={280} position="right">
              <label className="text-xs text-gray-500 mb-1 flex items-center gap-1 cursor-help">
                Link nguồn <Info size={10} className="opacity-50" />
              </label>
            </Tooltip>
            <input
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2 text-gray-200 text-sm placeholder-gray-600 focus:outline-none focus:border-blue-500/50 transition-colors"
              placeholder="https://... (tùy chọn)"
              value={form.source_url}
              onChange={e => setForm(p => ({ ...p, source_url: e.target.value }))}
            />
          </div>

          {/* Risk flags */}
          <div className="bg-gray-800/40 rounded-xl p-3 border border-gray-700/50">
            <div className="text-xs text-gray-500 mb-2 font-medium">🛡️ Cờ rủi ro (ảnh hưởng đến cấp độ phản ứng)</div>
            <div className="flex gap-4 sm:gap-5 flex-wrap">
              <Tooltip text="Bật nếu sự kiện có liên quan đến chính trị, chính phủ, đảng phái. Hệ thống sẽ tự động xếp Mức 3 (High Risk) và KHÔNG tự làm gì." maxWidth={280} position="top">
                <label className="flex items-center gap-2 text-gray-400 text-xs sm:text-sm cursor-pointer hover:text-gray-300 transition-colors">
                  <input type="checkbox" className="accent-rose-500 w-3.5 h-3.5 shrink-0"
                    checked={form.is_political} onChange={e => setForm(p => ({ ...p, is_political: e.target.checked }))} />
                  ⚠️ Liên quan chính trị
                </label>
              </Tooltip>
              <Tooltip text="Bật nếu nội dung nhạy cảm (thảm họa, scandal, v.v.). Hệ thống sẽ tự động xếp Mức 3 và chỉ báo cáo cho Founder." maxWidth={280} position="top">
                <label className="flex items-center gap-2 text-gray-400 text-xs sm:text-sm cursor-pointer hover:text-gray-300 transition-colors">
                  <input type="checkbox" className="accent-rose-500 w-3.5 h-3.5 shrink-0"
                    checked={form.is_sensitive} onChange={e => setForm(p => ({ ...p, is_sensitive: e.target.checked }))} />
                  🚨 Nội dung nhạy cảm
                </label>
              </Tooltip>
            </div>
          </div>
        </div>

        <div className="flex gap-3 mt-5">
          <button onClick={onClose}
            className="flex-1 py-2 min-h-[44px] rounded-xl border border-gray-700 text-gray-400 text-sm hover:border-gray-600 hover:text-gray-300 transition-colors">
            Hủy
          </button>
          <Tooltip text="Ghi nhận và hệ thống sẽ tự động: 1) Phân tích cấp độ rủi ro 2) Match với Universe phù hợp 3) Đề xuất phản ứng." maxWidth={280} position="top">
            <button onClick={handleSubmit} disabled={saving}
              className="flex-1 py-2 min-h-[44px] rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-500 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 sm:gap-3 md:gap-4">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <PlusCircle size={14} />}
              {saving ? 'Đang ghi nhận...' : 'Ghi nhận & Phân tích'}
            </button>
          </Tooltip>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function EventRadarPage() {
  const [tab, setTab]               = useState('active') // 'active' | 'upcoming' | 'all'
  const [activeEvents, setActive]   = useState([])
  const [upcoming, setUpcoming]     = useState([])
  const [allEvents, setAll]         = useState({ total: 0, items: [] })
  const [loading, setLoading]       = useState(true)
  const [scanning, setScanning]     = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [approvingId, setApprovingId] = useState(null)
  const [rejectingId, setRejectingId] = useState(null)
  const [showCreate, setShowCreate] = useState(false)
  const [universes, setUniverses]   = useState([])
  const [loadingMoreAll, setLoadingMoreAll] = useState(false)

  // Active tab controls
  const [activeSort, setActiveSort]                   = useState('newest')
  const [activeUniverseFilter, setActiveUniverseFilter] = useState('')

  // All tab controls
  const [search, setSearch]           = useState('')
  const [allTypeFilter, setAllTypeFilter]     = useState('')
  const [allStatusFilter, setAllStatusFilter] = useState('')

  useEffect(() => {
    universeApi.listUniverses().then(r => setUniverses(unwrapList(r.data))).catch(() => {})
  }, [])

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const [activeRes, upcomingRes, allRes] = await Promise.all([
        eventRadarApi.active(),
        eventRadarApi.upcoming(60),
        eventRadarApi.list({ limit: 100 }),
      ])
      setActive(unwrapList(activeRes.data))
      setUpcoming(unwrapList(upcomingRes.data))
      const allData = asObject(allRes.data)
      setAll({ ...allData, total: allData.total ?? 0, items: unwrapList(allRes.data) })
    } catch {
      toast.error('Không thể tải dữ liệu sự kiện')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  const handleLoadMoreAll = async () => {
    setLoadingMoreAll(true)
    try {
      const r = await eventRadarApi.list({ limit: 100, skip: allEvents.items.length })
      const more = unwrapList(r.data)
      setAll(prev => ({ ...prev, items: [...prev.items, ...more] }))
    } catch {
      toast.error('Không thể tải thêm sự kiện')
    } finally {
      setLoadingMoreAll(false)
    }
  }

  const handleScan = async () => {
    setScanning(true)
    try {
      const res = await eventRadarApi.scan()
      const count = res.data?.scanned || 0
      toast.success(`Đã quét xong: phát hiện ${count} sự kiện mới`)
      await fetchData(true)
    } catch (e) {
      const status = e?.response?.status
      if (status === 403) toast.error('Chỉ Admin mới có thể quét Radar — liên hệ quản trị viên')
      else if (status === 422) toast.error(e?.response?.data?.detail || 'Lỗi cấu hình Tavily API key')
      else toast.error('Scan thất bại — kiểm tra Tavily API key trong Settings')
    } finally {
      setScanning(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await fetchData(true)
      toast.success('Dữ liệu đã được làm mới')
    } finally {
      setRefreshing(false)
    }
  }

  const handleApprove = async (id) => {
    setApprovingId(id)
    try {
      await eventRadarApi.approve(id)
      toast.success('Đã phê duyệt — Agent sẽ tích hợp vào kịch bản tiếp theo trong 2h')
      await fetchData(true)
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Không thể phê duyệt')
      await fetchData(true)
    } finally {
      setApprovingId(null)
    }
  }

  const handleReject = async (id) => {
    setRejectingId(id)
    try {
      await eventRadarApi.reject(id)
      toast.success('Đã từ chối — sự kiện sẽ không được đưa vào kịch bản')
      await fetchData(true)
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Không thể từ chối')
      await fetchData(true)
    } finally {
      setRejectingId(null)
    }
  }

  // ── Derived state ────────────────────────────────────────────────────────────
  const pendingApproval = asArray(activeEvents).filter(
    e => e.response_level === 'needs_review' && (e.status === 'detected' || e.status === 'matched')
  ).length
  const upcomingSoon = asArray(upcoming).filter(u => u.status !== 'upcoming').length

  // Sorted & filtered active events
  const sortedActive = useMemo(() => {
    let filtered = activeUniverseFilter
      ? asArray(activeEvents).filter(e =>
          asArray(e.universe_matches).some(m => m.universe_id === parseInt(activeUniverseFilter))
        )
      : asArray(activeEvents)
    switch (activeSort) {
      case 'urgency':
        return [...filtered].sort((a, b) => {
          const expA = a.expires_at ? new Date(a.expires_at).getTime() : Infinity
          const expB = b.expires_at ? new Date(b.expires_at).getTime() : Infinity
          return expA - expB
        })
      case 'level': {
        const order = { natural_integrate: 0, needs_review: 1, high_risk: 2 }
        return [...filtered].sort((a, b) => (order[a.response_level] || 0) - (order[b.response_level] || 0))
      }
      default: // newest
        return filtered
    }
  }, [activeEvents, activeUniverseFilter, activeSort])

  // Filtered all-tab events (client-side)
  const filteredAll = useMemo(() =>
    asArray(allEvents.items).filter(e => {
      if (search && !asString(e.title).toLowerCase().includes(search.toLowerCase())) return false
      if (allTypeFilter && e.event_type !== allTypeFilter) return false
      if (allStatusFilter && e.status !== allStatusFilter) return false
      return true
    }),
    [allEvents.items, search, allTypeFilter, allStatusFilter]
  )

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="px-4 sm:px-6 pt-4 sm:pt-5 pb-4 border-b border-gray-800 shrink-0">
        <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center shrink-0">
              <Radar className="text-blue-400" size={18} />
            </div>
            <div className="min-w-0">
              <h1 className="text-white font-bold text-lg leading-tight truncate">Radar Thực Tế</h1>
              <p className="text-white/30 text-xs">Module 17 — Không chạy theo trend — lồng trend vào Vũ trụ đang có sẵn</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <Tooltip text="Làm mới dữ liệu mà không quét web — tải lại từ database." position="bottom" maxWidth={220}>
              <button
                onClick={handleRefresh}
                disabled={refreshing || loading}
                className="flex items-center justify-center gap-1.5 min-h-[40px] min-w-[40px] px-2.5 py-1.5 rounded-lg border border-gray-700 text-gray-500 text-sm hover:bg-gray-800 hover:text-gray-300 transition-colors disabled:opacity-40"
              >
                <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
            <Tooltip text="Ghi nhận sự kiện thủ công — nhập thông tin sự kiện không qua AI scan. Hệ thống sẽ tự phân tích và match Universe." position="bottom" maxWidth={280}>
              <button
                onClick={() => setShowCreate(true)}
                className="flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 text-xs sm:text-sm hover:bg-gray-700 transition-colors"
              >
                <PlusCircle size={14} />
                <span className="hidden sm:inline">Ghi nhận thủ công</span>
                <span className="sm:hidden">Thêm</span>
              </button>
            </Tooltip>
            <Tooltip
              text="AI quét Google Trends, TikTok Trends, và tin tức để phát hiện sự kiện đang viral — tự động phân tích và đề xuất cách lồng ghép vào Universe."
              position="bottom"
              maxWidth={300}
            >
              <button
                onClick={handleScan}
                disabled={scanning}
                className="flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-blue-600/80 text-white text-xs sm:text-sm font-medium hover:bg-blue-600 transition-colors disabled:opacity-60"
              >
                {scanning ? <Loader2 size={14} className="animate-spin" /> : <Radar size={14} />}
                {scanning ? 'Đang quét...' : 'Quét Radar'}
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1.5 mt-3 sm:mt-4 overflow-x-auto pb-1">
          {[
            {
              id: 'active',   label: 'Đang hoạt động', count: activeEvents.length,
              tooltip: 'Sự kiện đang trong cửa sổ thời gian — chưa hết hạn, chưa từ chối. Đây là danh sách hành động chính.',
            },
            {
              id: 'upcoming', label: 'Sắp diễn ra',     count: upcomingSoon,
              tooltip: 'Sự kiện định kỳ sắp đến trong 60 ngày tới — chuẩn bị kế hoạch nội dung trước.',
            },
            {
              id: 'all',      label: 'Tất cả',           count: allEvents.total,
              tooltip: 'Toàn bộ lịch sử sự kiện (bao gồm đã dùng, đã từ chối, đã hết hạn). Dùng để tìm kiếm và tra cứu.',
            },
          ].map(t => (
            <Tooltip key={t.id} text={t.tooltip} position="bottom" maxWidth={260}>
              <button
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 shrink-0 px-2.5 sm:px-3 py-1.5 min-h-[40px] rounded-lg text-xs sm:text-sm transition-colors ${
                  tab === t.id
                    ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                    : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'
                }`}
              >
                {t.label}
                {t.count > 0 && (
                  <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                    tab === t.id ? 'bg-blue-500/30 text-blue-300' : 'bg-gray-800 text-gray-500'
                  }`}>
                    {t.count}
                  </span>
                )}
              </button>
            </Tooltip>
          ))}
        </div>
      </div>

      {/* ── Body ─────────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <Loader2 className="animate-spin text-white/30" size={24} />
          </div>
        ) : (
          <div className="p-4 sm:p-6">

            {/* Active tab */}
            {tab === 'active' && (
              <>
                <SummaryBar
                  active={activeEvents.length}
                  upcoming={upcomingSoon}
                  pendingApproval={pendingApproval}
                />

                {/* Sort + filter controls */}
                <div className="flex items-center gap-2 sm:gap-3 mb-3 sm:mb-4 md:mb-5 flex-wrap">
                  <Tooltip text="Lọc chỉ hiển thị sự kiện đã match với Universe cụ thể" position="bottom" maxWidth={240}>
                    <div className="flex items-center gap-1.5">
                      <Filter size={12} className="text-gray-600 shrink-0" />
                      <select
                        value={activeUniverseFilter}
                        onChange={e => setActiveUniverseFilter(e.target.value)}
                        className="text-xs bg-gray-900 border border-gray-700 rounded-lg px-2.5 py-1.5 text-gray-300 focus:outline-none focus:border-blue-500/50 transition-colors max-w-[140px] sm:max-w-none"
                      >
                        <option value="">Tất cả Universe</option>
                        {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                      </select>
                    </div>
                  </Tooltip>

                  <Tooltip text="Sắp xếp: Mới nhất = theo thời gian phát hiện | Sắp hết hạn = ưu tiên trend sắp nguội | Cấp độ = Mức 1 trước" position="bottom" maxWidth={300}>
                    <div className="flex items-center gap-1.5">
                      <ArrowUpDown size={12} className="text-gray-600 shrink-0" />
                      <select
                        value={activeSort}
                        onChange={e => setActiveSort(e.target.value)}
                        className="text-xs bg-gray-900 border border-gray-700 rounded-lg px-2.5 py-1.5 text-gray-300 focus:outline-none focus:border-blue-500/50 transition-colors"
                      >
                        <option value="newest">Mới nhất</option>
                        <option value="urgency">⚡ Sắp hết hạn</option>
                        <option value="level">Cấp độ (1→3)</option>
                      </select>
                    </div>
                  </Tooltip>

                  {(activeUniverseFilter || activeSort !== 'newest') && (
                    <button
                      onClick={() => { setActiveUniverseFilter(''); setActiveSort('newest') }}
                      className="text-xs text-gray-600 hover:text-gray-400 transition-colors flex items-center gap-1"
                    >
                      <XCircle size={11} /> Xoá bộ lọc
                    </button>
                  )}

                  <span className="text-gray-700 text-xs w-full sm:w-auto sm:ml-auto text-left sm:text-right">
                    {sortedActive.length}/{activeEvents.length} sự kiện
                  </span>
                </div>

                {sortedActive.length === 0 ? (
                  <div className="text-center text-white/30 py-16">
                    <Radar size={36} className="mx-auto mb-3 opacity-30" />
                    <p className="font-medium">
                      {activeUniverseFilter ? 'Không có sự kiện match với Universe này' : 'Chưa có sự kiện nào đang hoạt động'}
                    </p>
                    <p className="text-xs mt-1">
                      {activeUniverseFilter
                        ? 'Thử chọn Universe khác hoặc quét radar để tìm thêm sự kiện.'
                        : 'Bấm "Quét Radar" để AI scan xu hướng hiện tại hoặc "Ghi nhận thủ công" để thêm sự kiện.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                    <AnimatePresence>
                      {sortedActive.map(ev => (
                        <EventCard
                          key={ev.id}
                          event={ev}
                          onApprove={handleApprove}
                          onReject={handleReject}
                          approvingId={approvingId}
                          rejectingId={rejectingId}
                          universes={universes}
                        />
                      ))}
                    </AnimatePresence>
                  </div>
                )}
              </>
            )}

            {/* Upcoming tab */}
            {tab === 'upcoming' && (
              <div className="max-w-2xl xl:max-w-4xl 2xl:max-w-5xl">
                <div className="mb-3 sm:mb-4 md:mb-5">
                  <div className="text-white/70 text-sm font-semibold mb-0.5">
                    Lịch sự kiện định kỳ — 60 ngày tới
                  </div>
                  <div className="text-white/30 text-xs">
                    "Họ không chạy theo trend — họ chuẩn bị sẵn rồi chờ thời điểm."
                  </div>
                </div>

                {upcoming.length === 0 ? (
                  <div className="text-center text-gray-500 py-12">
                    <Calendar size={32} className="mx-auto mb-3 opacity-30" />
                    <p>Không có sự kiện định kỳ nào trong 60 ngày tới</p>
                    <p className="text-xs mt-1 text-gray-700">Xem tab "Tất cả" để xem lịch sử sự kiện</p>
                  </div>
                ) : (
                  <div className="bg-gray-900 rounded-xl border border-gray-800 px-3 sm:px-5 py-2 mb-3 sm:mb-4 md:mb-5 lg:mb-6">
                    {upcoming.map((ev, i) => (
                      <UpcomingCard key={`${ev.key}-${i}`} event={ev} />
                    ))}
                  </div>
                )}

                {/* Philosophy box */}
                <div className="bg-blue-500/5 border border-blue-500/15 rounded-xl p-3 sm:p-4 md:p-5 mb-5">
                  <div className="text-blue-400 font-semibold text-sm mb-2">🔮 Triết lý chuẩn bị trước</div>
                  <div className="text-gray-500 text-xs leading-relaxed space-y-1.5">
                    <p>• Disney ra Frozen 2 đúng lúc phong trào nữ quyền đang đỉnh điểm → không phải ngẫu nhiên</p>
                    <p>• MrBeast làm video về nước sạch đúng lúc trend môi trường bùng nổ → không phải ngẫu nhiên</p>
                    <p>• Netflix release Squid Game toàn cầu đúng lúc bất bình đẳng kinh tế được bàn tán nhiều nhất</p>
                  </div>
                </div>

                {/* Legend */}
                <div className="bg-gray-900/50 border border-gray-800 rounded-xl p-3 sm:p-4 md:p-5">
                  <div className="text-gray-600 text-xs font-semibold mb-3 flex items-center gap-1.5">
                    <BookOpen size={11} /> Cách đọc lịch sự kiện:
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:gap-3 md:gap-4 text-xs">
                    <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
                      <span className="text-green-400 font-bold shrink-0">ĐANG DIỄN RA</span>
                      <span className="text-gray-600">→ Lên kịch bản ngay hôm nay. Đừng để lỡ cửa sổ.</span>
                    </div>
                    <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
                      <span className="text-amber-400 font-bold shrink-0">SẮP ĐẾN</span>
                      <span className="text-gray-600">→ Chuẩn bị nội dung trong tuần này. Phải có kịch bản trước ngày sự kiện.</span>
                    </div>
                    <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
                      <span className="text-gray-500 font-bold shrink-0">Sắp tới</span>
                      <span className="text-gray-600">→ Ghi chú vào lịch. Tham khảo arc_stage và angle gợi ý để lên chiến lược.</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* All events tab */}
            {tab === 'all' && (
              <>
                {/* Filter controls row */}
                <div className="flex items-center gap-2 sm:gap-3 mb-3 sm:mb-4 md:mb-5 flex-wrap">
                  <div className="relative flex-1 min-w-[180px] max-w-xs">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input
                      className="w-full bg-gray-950 border border-gray-700 rounded-lg pl-8 pr-3 py-2 text-gray-200 text-sm placeholder-gray-600 focus:outline-none focus:border-blue-500/50 transition-colors"
                      placeholder="Tìm kiếm tên sự kiện..."
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                    />
                  </div>

                  <Tooltip text="Lọc theo loại sự kiện — Định kỳ / Trend / Xã hội / Ngành" position="bottom" maxWidth={220} className="w-full sm:w-auto">
                    <select
                      value={allTypeFilter}
                      onChange={e => setAllTypeFilter(e.target.value)}
                      className="w-full sm:w-auto text-xs bg-gray-900 border border-gray-700 rounded-lg px-2.5 py-2 text-gray-300 focus:outline-none focus:border-blue-500/50 transition-colors"
                    >
                      <option value="">Tất cả loại</option>
                      <option value="recurring">🗓️ Định kỳ</option>
                      <option value="social_trend">🔥 Trend MXH</option>
                      <option value="social_event">🌍 Sự kiện xã hội</option>
                      <option value="content_industry">📊 Ngành nội dung</option>
                    </select>
                  </Tooltip>

                  <Tooltip text="Lọc theo trạng thái xử lý của sự kiện" position="bottom" maxWidth={220} className="w-full sm:w-auto">
                    <select
                      value={allStatusFilter}
                      onChange={e => setAllStatusFilter(e.target.value)}
                      className="w-full sm:w-auto text-xs bg-gray-900 border border-gray-700 rounded-lg px-2.5 py-2 text-gray-300 focus:outline-none focus:border-blue-500/50 transition-colors"
                    >
                      <option value="">Tất cả trạng thái</option>
                      <option value="detected">🔍 Phát hiện</option>
                      <option value="matched">🔗 Đã match</option>
                      <option value="approved">✅ Đã duyệt</option>
                      <option value="rejected">❌ Từ chối</option>
                      <option value="integrated">💎 Đã dùng</option>
                      <option value="expired">⏰ Hết hạn</option>
                    </select>
                  </Tooltip>

                  {(allTypeFilter || allStatusFilter || search) && (
                    <button
                      onClick={() => { setSearch(''); setAllTypeFilter(''); setAllStatusFilter('') }}
                      className="text-xs text-gray-600 hover:text-gray-400 transition-colors flex items-center gap-1"
                    >
                      <XCircle size={11} /> Xoá bộ lọc
                    </button>
                  )}

                  <span className="text-gray-600 text-xs w-full sm:w-auto sm:ml-auto text-left sm:text-right">
                    {filteredAll.length}/{allEvents.total} sự kiện
                  </span>
                </div>

                {filteredAll.length === 0 ? (
                  <div className="text-center text-gray-500 py-12">
                    <Globe size={32} className="mx-auto mb-3 opacity-30" />
                    <p>Không tìm thấy sự kiện phù hợp</p>
                    <p className="text-xs mt-1 text-gray-700">Thử thay đổi bộ lọc hoặc từ khoá tìm kiếm</p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                      {filteredAll.map(ev => (
                        <EventCard
                          key={ev.id}
                          event={ev}
                          onApprove={handleApprove}
                          onReject={handleReject}
                          approvingId={approvingId}
                          rejectingId={rejectingId}
                          universes={universes}
                        />
                      ))}
                    </div>
                    {allEvents.items.length < allEvents.total && (
                      <div className="flex justify-center mt-4">
                        <button
                          onClick={handleLoadMoreAll}
                          disabled={loadingMoreAll}
                          className="flex items-center gap-1.5 text-xs px-4 py-2 rounded-xl border border-gray-700 text-gray-400 hover:text-white hover:bg-gray-800 transition-colors disabled:opacity-50"
                        >
                          {loadingMoreAll ? <Loader2 size={12} className="animate-spin" /> : null}
                          Tải thêm ({allEvents.items.length}/{allEvents.total})
                        </button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* 3-tier explanation footer */}
      <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-gray-800 bg-gray-950">
        <div className="flex items-start sm:items-center gap-3 sm:gap-6 text-xs flex-wrap">
          {[
            { label: 'MỨC 1 — Tích hợp tự nhiên', desc: 'Agent tự làm, đăng trong 24h', color: 'text-green-400' },
            { label: 'MỨC 2 — Cần xem xét', desc: 'Hỏi Founder, quyết định trong 2h', color: 'text-amber-400' },
            { label: 'MỨC 3 — Rủi ro cao', desc: 'Chỉ báo cáo, KHÔNG tự làm', color: 'text-red-400' },
          ].map(({ label, desc, color }) => (
            <div key={label} className="flex items-center gap-1.5 sm:gap-2">
              <div className={`font-bold ${color}`}>{label}</div>
              <ChevronRight size={10} className="text-gray-700 hidden sm:block" />
              <div className="text-gray-600 hidden sm:block">{desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Create modal */}
      {showCreate && (
        <CreateEventModal onClose={() => setShowCreate(false)} onCreated={fetchData} />
      )}
    </div>
  )
}



