/**
 * CommunityPage — Tín Hiệu Cộng Đồng
 *
 * Flow chuyên nghiệp:
 *   1. Import comments từ platform (YouTube/TikTok/Facebook) hoặc nhập tay
 *   2. AI phân tích → nhận diện pattern + archetype + ý tưởng kịch bản
 *   3. Founder duyệt → Queue (Orchestrator sẽ ưu tiên)
 *   4. Orchestrator đọc Queue → sinh kịch bản phản chiếu nhu cầu cộng đồng
 */

import { useState, useEffect, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  MessageCircle, Sparkles, Loader2, CheckCircle2, XCircle, RefreshCw,
  PlusCircle, TrendingUp, Send, AlertTriangle, Inbox, ChevronRight,
  ChevronDown, Search, Copy, RotateCcw, Info, BarChart2, Zap,
} from 'lucide-react'
import { communityApi, universeApi, productionApi } from '@/lib/api'
import toast from 'react-hot-toast'
import { asStringArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, SELECT, LABEL, BTN_PRIMARY, BTN_GHOST, ICON_BTN } from '@/lib/uiTokens'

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
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-2 sm:mb-3 md:mb-4">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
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

// ─── Config ───────────────────────────────────────────────────────────────────

const ARCHETYPE_CONFIG = {
  sa_nga:             { label: 'Sa Ngã',         emoji: '🍎', color: 'text-red-400',    bg: 'bg-red-500/10',    barBg: 'bg-red-500',    border: 'border-red-500/20',    desc: 'Khán giả đang chia phe, cancel culture, tranh cãi ai đúng/sai. Kích hoạt controversy arc — tăng drama có chủ đích.' },
  phuc_sinh:          { label: 'Phục Sinh',       emoji: '⚡', color: 'text-green-400',  bg: 'bg-green-500/10',  barBg: 'bg-green-500',  border: 'border-green-500/20',  desc: 'Khán giả cổ vũ comeback, transformation, "tao tin mày sẽ vượt qua". Tăng redemption arc — khán giả cần thấy hy vọng.' },
  tien_tri:           { label: 'Tiên Tri',        emoji: '🔮', color: 'text-violet-400', bg: 'bg-violet-500/10', barBg: 'bg-violet-500', border: 'border-violet-500/20', desc: 'Khán giả đang dự đoán "tập sau sẽ...". Tạo suspense — xác nhận hoặc phản đảo kỳ vọng một cách kiểm soát.' },
  muoi_dieu_ran:      { label: 'Luật Vũ Trụ',    emoji: '⚖️', color: 'text-amber-400',  bg: 'bg-amber-500/10',  barBg: 'bg-amber-500',  border: 'border-amber-500/20',  desc: 'Khán giả giải thích lore, quy tắc ngầm cho nhau. Họ đang build world — tăng world-building depth và fan engagement.' },
  cam_do:             { label: 'Cám Dỗ',          emoji: '🐍', color: 'text-orange-400', bg: 'bg-orange-500/10', barBg: 'bg-orange-500', border: 'border-orange-500/20', desc: 'Khán giả bị split 2 phe, tranh luận nên chọn bên nào — moral dilemma đang kích hoạt mạnh. Tăng ambiguity arc.' },
  cong_dong_dau_tien: { label: 'Cộng Đồng Gốc', emoji: '✝️', color: 'text-cyan-400',   bg: 'bg-cyan-500/10',   barBg: 'bg-cyan-500',   border: 'border-cyan-500/20',   desc: 'Fan cũ tự hào là "đã xem từ đầu", identity gắn với Universe. Tăng throwback và founding story — củng cố community identity.' },
  ngay_tan_the:       { label: 'FOMO',            emoji: '🌑', color: 'text-rose-400',   bg: 'bg-rose-500/10',   barBg: 'bg-rose-500',   border: 'border-rose-500/20',   desc: 'Khán giả cảm thấy urgent, "phải xem ngay không miss". Tăng cliffhanger và real-time stakes — kích thích FOMO có chủ đích.' },
}

const STATUS_CONFIG = {
  raw:      { label: 'Thô',           color: 'text-gray-400',   bg: 'bg-gray-700/20',   dot: 'bg-gray-600',   statBg: 'bg-gray-700/20'   },
  analyzed: { label: 'Đã phân tích',  color: 'text-amber-400',  bg: 'bg-amber-500/15',  dot: 'bg-amber-400',  statBg: 'bg-amber-500/10'  },
  queued:   { label: 'Trong hàng',    color: 'text-violet-400', bg: 'bg-violet-500/15', dot: 'bg-violet-400', statBg: 'bg-violet-500/10' },
  rejected: { label: 'Từ chối',       color: 'text-red-400',    bg: 'bg-red-500/15',    dot: 'bg-red-400',    statBg: 'bg-red-500/10'    },
}

const SENTIMENT_CONFIG = {
  positive: { label: '😊 Tích cực',   color: 'text-green-400'  },
  negative: { label: '😤 Tiêu cực',   color: 'text-red-400'    },
  neutral:  { label: '😐 Trung tính', color: 'text-gray-500'   },
  confused: { label: '🤔 Bối rối',    color: 'text-amber-400'  },
  curious:  { label: '🤔 Tò mò',      color: 'text-amber-400'  },
  excited:  { label: '🔥 Phấn khích', color: 'text-orange-400' },
}

const PLATFORM_CONFIG = {
  youtube:   { label: 'YouTube',   color: 'text-red-400'  },
  facebook:  { label: 'Facebook',  color: 'text-blue-400' },
  tiktok:    { label: 'TikTok',    color: 'text-pink-400' },
  instagram: { label: 'Instagram', color: 'text-rose-400' },
  manual:    { label: 'Thủ công',  color: 'text-gray-400' },
}

// ─── SignalCard ───────────────────────────────────────────────────────────────
function SignalCard({ signal, onQueue, onReject, onRestore }) {
  const [expanded, setExpanded]       = useState(false)
  const [confirmReject, setConfirmReject] = useState(false)
  const [copying, setCopying]         = useState(false)

  const statusCfg = STATUS_CONFIG[signal.status]     || STATUS_CONFIG.raw
  const sentCfg   = SENTIMENT_CONFIG[signal.sentiment] || {}
  const platCfg   = PLATFORM_CONFIG[signal.platform]  || PLATFORM_CONFIG.manual
  const archCfg   = signal.archetype_signal ? ARCHETYPE_CONFIG[signal.archetype_signal] : null

  const score      = signal.priority_score ?? 0
  const scoreColor = score >= 7 ? 'text-red-400' : score >= 4 ? 'text-amber-400' : 'text-gray-600'
  const barColor   = score >= 7 ? 'bg-red-500'   : score >= 4 ? 'bg-amber-500'   : 'bg-gray-700'
  const barWidth   = Math.min(100, score * 10)

  const copyIdea = async () => {
    if (!signal.idea_summary) return
    try {
      await navigator.clipboard.writeText(signal.idea_summary)
      setCopying(true)
      toast.success('Đã sao chép ý tưởng')
      setTimeout(() => setCopying(false), 1500)
    } catch { toast.error('Không thể sao chép') }
  }

  const isLong = (signal.comment_text?.length ?? 0) > 160

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`bg-gray-900 rounded-xl border overflow-hidden transition-all ${
        signal.status === 'rejected' ? 'border-gray-800 opacity-55' :
        signal.status === 'queued'   ? 'border-violet-500/30 hover:border-violet-500/50' :
                                       'border-gray-800 hover:border-gray-700'
      }`}
    >
      {/* Priority bar */}
      {score > 0 && signal.status !== 'rejected' && (
        <Tooltip
          text={`Điểm ưu tiên: ${score.toFixed(1)}/10 — tính từ số lượt like (×0.3), mức tò mò (×3) và cường độ cảm xúc (×4). Điểm cao = cần xử lý trước.`}
          position="bottom" maxWidth={300}
        >
          <div className="h-0.5 bg-gray-800 cursor-help">
            <div className={`h-full ${barColor} ${score >= 7 ? 'animate-pulse' : ''}`} style={{ width: `${barWidth}%` }} />
          </div>
        </Tooltip>
      )}

      <div className="p-4">
        {/* Top badges row */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Tooltip text={`Trạng thái: ${statusCfg.label} — ${
              signal.status === 'raw'      ? 'Chưa AI phân tích. Bấm "Phân tích AI" để xử lý.' :
              signal.status === 'analyzed' ? 'AI đã phân tích. Có thể Queue hoặc Từ chối.' :
              signal.status === 'queued'   ? 'Đã Queue — Orchestrator ưu tiên khi sinh kịch bản.' :
                                             'Đã từ chối — có thể khôi phục nếu cần.'
            }`} maxWidth={270}>
              <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full ${statusCfg.bg} ${statusCfg.color} cursor-help`}>
                <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot}`} />
                {statusCfg.label}
              </span>
            </Tooltip>

            <Tooltip text={`Nguồn comment: ${platCfg.label}`}>
              <span className={`text-xs font-medium ${platCfg.color} cursor-help`}>{platCfg.label}</span>
            </Tooltip>

            {signal.sentiment && sentCfg.label && (
              <Tooltip text={`Cảm xúc chủ đạo: ${sentCfg.label} — AI nhận diện từ nội dung và ngữ điệu comment.`} maxWidth={240}>
                <span className={`text-xs ${sentCfg.color} cursor-help`}>{sentCfg.label}</span>
              </Tooltip>
            )}

            {archCfg && (
              <Tooltip text={`Archetype "${archCfg.label}": ${archCfg.desc}`} maxWidth={300} position="bottom">
                <span className={`inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded-full font-medium ${archCfg.bg} ${archCfg.color} border ${archCfg.border} cursor-help`}>
                  {archCfg.emoji} {archCfg.label}
                </span>
              </Tooltip>
            )}
          </div>

          {score > 0 && (
            <Tooltip text={`Điểm ưu tiên ${score.toFixed(1)}/10 — điểm cao nghĩa là tín hiệu này có ảnh hưởng lớn với cộng đồng.`} position="left" maxWidth={240}>
              <div className={`flex items-center gap-1 text-xs font-bold ${scoreColor} cursor-help shrink-0`}>
                <TrendingUp size={10} /> {score.toFixed(1)}
              </div>
            </Tooltip>
          )}
        </div>

        {/* Comment text */}
        <div className="mb-2.5">
          <p className={`text-xs text-gray-200 leading-relaxed break-words ${expanded ? '' : 'line-clamp-3'}`}>
            "{signal.comment_text}"
          </p>
          {isLong && (
            <button
              onClick={() => setExpanded(e => !e)}
              className="text-xs text-gray-600 hover:text-gray-400 mt-0.5 py-1 -my-1 flex items-center gap-0.5 transition-colors"
            >
              <ChevronRight size={9} className={`transition-transform ${expanded ? 'rotate-90' : ''}`} />
              {expanded ? 'Thu gọn' : 'Xem đầy đủ'}
            </button>
          )}
        </div>

        {/* Meta: author / likes / cluster / episode */}
        <div className="flex items-center gap-3 text-xs text-gray-600 mb-2.5 flex-wrap">
          {signal.author_handle && <span className="break-all">@{signal.author_handle}</span>}
          {(signal.likes_on_comment ?? 0) > 0 && (
            <Tooltip text={`${signal.likes_on_comment} lượt thích comment này — ảnh hưởng đến priority_score.`}>
              <span className="cursor-help">👍 {signal.likes_on_comment}</span>
            </Tooltip>
          )}
          {(signal.comment_count ?? 1) > 1 && (
            <Tooltip text={`${signal.comment_count} người có comment tương tự đã được gộp thành 1 tín hiệu — đây là cluster.`} maxWidth={260}>
              <span className="text-violet-400 cursor-help font-medium">×{signal.comment_count} người</span>
            </Tooltip>
          )}
          {signal.episode_id && <span className="text-gray-700">Tập #{signal.episode_id}</span>}
          {signal.scraped_at && (
            <span className="text-gray-700 ml-auto">
              {new Date(signal.scraped_at).toLocaleDateString('vi-VN')}
            </span>
          )}
        </div>

        {/* AI Analysis box */}
        {signal.pattern && (
          <div className="bg-gray-950 border border-gray-800 rounded-lg p-3 mb-3 space-y-1.5">
            <Tooltip text="Pattern = AI nhận diện đây là loại yêu cầu gì từ cộng đồng. Dùng để hiểu khán giả đang muốn xem gì." maxWidth={270} position="right">
              <p className="text-xs cursor-help break-words">
                <span className="text-gray-600 font-semibold">Pattern: </span>
                <span className="text-amber-400 font-medium">{signal.pattern}</span>
              </p>
            </Tooltip>

            {signal.idea_summary && (
              <div className="flex items-start justify-between gap-2">
                <Tooltip text="Ý tưởng kịch bản cụ thể mà AI đề xuất từ comment này. Sao chép để dùng ngay hoặc Queue để Orchestrator ưu tiên." maxWidth={280} position="right" className="flex-1 min-w-0">
                  <p className="text-xs text-gray-300 italic leading-relaxed break-words cursor-help">💡 {signal.idea_summary}</p>
                </Tooltip>
                <Tooltip text="Sao chép ý tưởng vào clipboard" position="left" maxWidth={180}>
                  <button onClick={copyIdea} className="p-2 -m-1 rounded text-gray-600 hover:text-violet-400 transition-colors shrink-0">
                    {copying ? <CheckCircle2 size={10} className="text-green-400" /> : <Copy size={10} />}
                  </button>
                </Tooltip>
              </div>
            )}

            {asStringArray(signal.topic_tags).length > 0 && (
              <div className="flex gap-1 flex-wrap pt-0.5">
                {signal.topic_tags.map((t, i) => (
                  <Tooltip key={i} text={`Tag chủ đề "${t}" — AI tự gán theo nội dung comment.`} maxWidth={200} position="bottom">
                    <span className="text-xs px-1.5 py-0.5 rounded-full bg-gray-800 text-gray-500 border border-gray-700/50 cursor-help break-words max-w-[200px]">{t}</span>
                  </Tooltip>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Action buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {signal.status === 'analyzed' && (
            <>
              <Tooltip
                text="Queue — đưa vào hàng chờ Orchestrator. Khi AI sinh kịch bản tiếp theo, tín hiệu này sẽ được ưu tiên xem xét."
                maxWidth={300} position="top"
              >
                <button
                  onClick={() => onQueue(signal.id)}
                  className="flex-1 text-xs px-2.5 py-1.5 rounded-lg bg-violet-500/15 text-violet-400 hover:bg-violet-500/25 flex items-center justify-center gap-1 border border-violet-500/20 transition-colors font-medium"
                >
                  <Inbox size={11} /> Queue
                </button>
              </Tooltip>
              <Tooltip text="Từ chối — không đưa vào hàng chờ. Có thể khôi phục sau." position="top" maxWidth={220}>
                <button
                  onClick={() => setConfirmReject(true)}
                  className="flex-1 text-xs px-2.5 py-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 flex items-center justify-center gap-1 border border-red-500/20 transition-colors"
                >
                  <XCircle size={11} /> Bỏ qua
                </button>
              </Tooltip>
            </>
          )}

          {signal.status === 'queued' && (
            <div className="flex-1 flex items-center gap-1.5 text-xs text-violet-400">
              <CheckCircle2 size={11} /> Đã Queue — Orchestrator sẽ ưu tiên ý tưởng này
            </div>
          )}

          {signal.status === 'rejected' && (
            <Tooltip text="Khôi phục về trạng thái 'Đã phân tích' để xem xét lại." maxWidth={240} position="top">
              <button
                onClick={() => onRestore(signal.id)}
                className="text-xs px-2.5 py-1.5 rounded-lg bg-gray-700/30 text-gray-400 hover:bg-gray-700/60 flex items-center gap-1 border border-gray-600/20 transition-colors"
              >
                <RotateCcw size={11} /> Khôi phục
              </button>
            </Tooltip>
          )}

          {signal.status === 'raw' && (
            <p className="flex-1 text-xs text-gray-700 italic">Chưa phân tích — bấm "Phân tích AI" để xử lý</p>
          )}
        </div>
      </div>

      <AnimatePresence>
        {confirmReject && (
          <ConfirmModal
            title="Từ chối tín hiệu?"
            message="Tín hiệu sẽ bị đánh dấu 'Từ chối' và không vào hàng chờ. Có thể khôi phục sau."
            onConfirm={() => { setConfirmReject(false); onReject(signal.id) }}
            onCancel={() => setConfirmReject(false)}
            confirmLabel="Từ chối" danger
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─── ArchetypePanel ───────────────────────────────────────────────────────────
function ArchetypePanel({ signals }) {
  const archCounts = useMemo(() => {
    const counts = {}
    signals.forEach(s => {
      if (s.archetype_signal) counts[s.archetype_signal] = (counts[s.archetype_signal] || 0) + 1
    })
    return Object.entries(counts).sort((a, b) => b[1] - a[1])
  }, [signals])

  if (archCounts.length === 0) return null
  const maxCount = archCounts[0][1]

  return (
    <div className="bg-gray-900 rounded-xl border border-gray-800 p-4 mb-2 sm:mb-3 md:mb-4">
      <div className="flex items-center gap-2 mb-3">
        <BarChart2 size={13} className="text-violet-400" />
        <span className="text-xs font-semibold text-gray-300">Archetype Đang Resonating</span>
        <Tooltip
          text="Archetype là công thức cảm xúc tập thể đang kích hoạt trong cộng đồng. Xác định đúng archetype giúp Orchestrator sinh kịch bản trúng tâm lý khán giả. Click vào từng archetype để đọc giải thích."
          maxWidth={320} position="bottom"
        >
          <Info size={11} className="text-gray-600 cursor-help" />
        </Tooltip>
      </div>

      <div className="space-y-2">
        {archCounts.map(([key, count]) => {
          const cfg = ARCHETYPE_CONFIG[key]
          if (!cfg) return null
          return (
            <Tooltip key={key} text={cfg.desc} maxWidth={300} position="right">
              <div className="flex items-center gap-2.5 cursor-help group">
                <span className="text-xs w-28 sm:w-32 shrink-0 flex items-center gap-1.5">
                  <span>{cfg.emoji}</span>
                  <span className={`${cfg.color} font-medium text-xs truncate min-w-0`}>{cfg.label}</span>
                </span>
                <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${cfg.barBg} opacity-70 group-hover:opacity-100 transition-opacity`}
                    style={{ width: `${(count / maxCount) * 100}%` }}
                  />
                </div>
                <span className={`text-xs font-bold w-4 text-right ${cfg.color}`}>{count}</span>
              </div>
            </Tooltip>
          )
        })}
      </div>
    </div>
  )
}

// ─── OrchestratorBlockPanel ───────────────────────────────────────────────────
function OrchestratorBlockPanel({ block }) {
  const [open, setOpen] = useState(false)
  if (!block) return null
  return (
    <div className="bg-violet-500/5 border border-violet-500/20 rounded-xl mb-4 overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-violet-500/5 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Zap size={13} className="text-violet-400 shrink-0" />
          <span className="text-xs font-semibold text-violet-300 truncate">Xem Orchestrator Block</span>
          <Tooltip
            text="Đây là đoạn text sẽ được inject vào Orchestrator khi sinh kịch bản — giúp AI biết khán giả đang muốn gì và ưu tiên ý tưởng nào."
            maxWidth={320} position="bottom" className="shrink-0"
          >
            <Info size={11} className="text-gray-600 cursor-help" />
          </Tooltip>
        </div>
        <ChevronDown size={13} className={`text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}
            transition={{ duration: 0.15 }} className="overflow-hidden"
          >
            <pre className="px-4 pb-4 text-xs text-gray-400 leading-relaxed whitespace-pre-wrap break-words font-mono max-h-48 overflow-y-auto">{block}</pre>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── IngestModal ──────────────────────────────────────────────────────────────
function IngestModal({ universeId, episodes, onClose, onDone }) {
  const [platform, setPlatform]   = useState('manual')
  const [episodeId, setEpisodeId] = useState('')
  const [text, setText]           = useState('')
  const [urls, setUrls]           = useState('')
  const [loading, setLoading]     = useState(false)
  const [mode, setMode]           = useState('bulk') // 'bulk' | 'single'

  // Single-entry fields
  const [sText,   setSText]   = useState('')
  const [sAuthor, setSAuthor] = useState('')
  const [sLikes,  setSLikes]  = useState('')
  const [sCount,  setSCount]  = useState('')

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const lineCount = text.split('\n').filter(l => l.trim()).length
  const urlCount  = urls.split('\n').map(s => s.trim()).filter(s => s.startsWith('http')).length

  const submitBulk = async () => {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean)
    if (lines.length === 0) { toast.error('Dán ít nhất 1 comment'); return }
    setLoading(true)
    try {
      await communityApi.ingest({
        universe_id: universeId,
        comments:    lines.map(l => ({ text: l })),  // FIX: API uses "text" not "comment_text"
        platform,
        episode_id: episodeId ? parseInt(episodeId) : undefined,
      })
      toast.success(`Đã import ${lines.length} comments!`)
      onDone?.()
      onClose()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Không thể import')
    } finally { setLoading(false) }
  }

  const submitSingle = async () => {
    if (!sText.trim()) { toast.error('Nhập nội dung comment'); return }
    setLoading(true)
    try {
      await communityApi.ingest({
        universe_id: universeId,
        comments: [{
          text:   sText.trim(),
          author: sAuthor.trim() || undefined,
          likes:  sLikes ? parseInt(sLikes) : 0,
          count:  sCount ? parseInt(sCount) : 1,
        }],
        platform,
        episode_id: episodeId ? parseInt(episodeId) : undefined,
      })
      toast.success('Đã thêm tín hiệu!')
      onDone?.()
      onClose()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Không thể import')
    } finally { setLoading(false) }
  }

  const submitUrls = async () => {
    const list = urls.split('\n').map(s => s.trim()).filter(s => s.startsWith('http'))
    if (list.length === 0) { toast.error('Dán ít nhất 1 link hợp lệ (bắt đầu bằng http)'); return }
    setLoading(true)
    try {
      const r = await communityApi.ingestUrls({
        universe_id: universeId,
        episode_id:  episodeId ? parseInt(episodeId) : undefined,
        urls: list,
      })
      const d = r.data || {}
      const failed = (d.url_results || []).filter(u => !u.ok)
      if (d.total_comments > 0) {
        toast.success(
          `Đã lấy ${d.total_comments} comment từ ${d.ok_urls}/${d.total_urls} link, AI đã phân tích ${d.analyzed} tín hiệu!`,
          { duration: 6000 }
        )
      } else {
        toast.error('Không lấy được comment từ link nào — kiểm tra lại link hoặc cookie nền tảng')
      }
      if (failed.length > 0) {
        const sample = failed[0].error || 'Lỗi không xác định'
        toast(`${failed.length} link thất bại: ${sample}`, { icon: '⚠️', duration: 6000 })
      }
      onDone?.()
      onClose()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Không thể đọc link — thử lại sau')
    } finally { setLoading(false) }
  }

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-gray-900 border border-gray-700 rounded-2xl p-6 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 rounded-xl bg-green-500/15 flex items-center justify-center shrink-0">
            <PlusCircle size={18} className="text-green-400" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">Import Tín Hiệu Cộng Đồng</h2>
            <p className="text-xs text-gray-500 mt-0.5">Nhập comment → AI phân tích pattern và ý tưởng kịch bản</p>
          </div>
        </div>

        {/* Mode toggle */}
        <div className="flex gap-1 mb-4 bg-gray-950 rounded-xl p-1">
          <Tooltip text="Dán hàng loạt comment từ YouTube/TikTok — mỗi dòng = 1 tín hiệu. Nhanh hơn khi import nhiều." position="bottom" maxWidth={260}>
            <button
              onClick={() => setMode('bulk')}
              className={`flex-1 text-xs py-1.5 rounded-lg transition-colors ${mode === 'bulk' ? 'bg-gray-800 text-white' : 'text-gray-500 hover:text-gray-300'}`}
            >
              Dán hàng loạt
            </button>
          </Tooltip>
          <Tooltip text="Nhập 1 comment chi tiết với author, likes và số người tương tự (cluster)." position="bottom" maxWidth={260}>
            <button
              onClick={() => setMode('single')}
              className={`flex-1 text-xs py-1.5 rounded-lg transition-colors ${mode === 'single' ? 'bg-gray-800 text-white' : 'text-gray-500 hover:text-gray-300'}`}
            >
              Nhập chi tiết
            </button>
          </Tooltip>
          <Tooltip text="Dán danh sách link (YouTube/TikTok/Facebook/webpage) — AI tự vào từng link đọc comment, import rồi phân tích luôn. Mất 30-90 giây." position="bottom" maxWidth={320}>
            <button
              onClick={() => setMode('url')}
              className={`flex-1 text-xs py-1.5 rounded-lg transition-colors ${mode === 'url' ? 'bg-gray-800 text-white' : 'text-gray-500 hover:text-gray-300'}`}
            >
              Dán link
            </button>
          </Tooltip>
        </div>

        <div className="space-y-3">
          {/* Platform + Episode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              {mode === 'url' ? (
                <Tooltip text="Ở chế độ dán link, nền tảng được tự nhận diện theo từng link (YouTube/TikTok/Facebook/webpage)." position="top" maxWidth={280}>
                  <label className={`${LABEL} cursor-help flex items-center gap-1`}>Nền tảng <Info size={9} className="opacity-50" /></label>
                </Tooltip>
              ) : (
                <Tooltip text="Nguồn của comments — ảnh hưởng đến cách AI phân tích context và pattern." position="top" maxWidth={240}>
                  <label className={`${LABEL} cursor-help flex items-center gap-1`}>Nền tảng <Info size={9} className="opacity-50" /></label>
                </Tooltip>
              )}
              {mode === 'url' ? (
                <div className={`${SELECT} text-xs py-1.5 text-gray-500 italic`}>Tự nhận diện theo link</div>
              ) : (
                <select value={platform} onChange={e => setPlatform(e.target.value)} className={`${SELECT} text-xs py-1.5`}>
                  {Object.entries(PLATFORM_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              )}
            </div>
            <div>
              <Tooltip text="Gắn comments với tập phim cụ thể — giúp AI phân tích chính xác hơn theo context tập đó." position="top" maxWidth={260}>
                <label className={`${LABEL} cursor-help flex items-center gap-1`}>Tập phim <Info size={9} className="opacity-50" /></label>
              </Tooltip>
              <select value={episodeId} onChange={e => setEpisodeId(e.target.value)} className={`${SELECT} text-xs py-1.5`}>
                <option value="">— Không rõ —</option>
                {episodes.map(ep => <option key={ep.id} value={ep.id}>Tập #{ep.episode_number}</option>)}
              </select>
            </div>
          </div>

          {mode === 'bulk' ? (
            <div>
              <Tooltip text="Dán trực tiếp từ section comment của YouTube, TikTok, Facebook. Mỗi dòng = 1 tín hiệu riêng. Không cần định dạng đặc biệt." position="top" maxWidth={300}>
                <label className={`${LABEL} cursor-help flex items-center gap-1`}>
                  Nội dung comments <span className="text-red-400">*</span> <Info size={9} className="opacity-50" />
                </label>
              </Tooltip>
              <textarea
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder={'Dán comments vào đây — mỗi dòng 1 comment\n\nVD:\nTại sao nhân vật lại làm vậy??\nHook hay quá tôi xem lại 3 lần\nCần tập tiếp ngay bây giờ!!!'}
                rows={7}
                className={`${INPUT} resize-none text-xs py-2`}
              />
              <div className="flex justify-between mt-1">
                <p className="text-xs text-gray-700">Mỗi dòng = 1 tín hiệu riêng</p>
                <p className={`text-xs font-medium ${lineCount > 0 ? 'text-violet-400' : 'text-gray-700'}`}>{lineCount} comments</p>
              </div>
            </div>
          ) : mode === 'url' ? (
            <div>
              <Tooltip text="Dán link video/bài viết — hệ thống tự vào đọc comment hoặc nội dung. YouTube dùng yt-dlp (tin cậy nhất); TikTok/Facebook dùng AI best-effort; webpage crawl HTML." position="top" maxWidth={320}>
                <label className={`${LABEL} cursor-help flex items-center gap-1`}>
                  Danh sách link <span className="text-red-400">*</span> <Info size={9} className="opacity-50" />
                </label>
              </Tooltip>
              <textarea
                value={urls}
                onChange={e => setUrls(e.target.value)}
                placeholder={'Dán mỗi link 1 dòng — YouTube, TikTok, Facebook, webpage\n\nVD:\nhttps://youtube.com/watch?v=...\nhttps://tiktok.com/@user/video/...\nhttps://example.com/blog/...'}
                rows={7}
                className={`${INPUT} resize-none text-xs py-2`}
              />
              <div className="flex justify-between mt-1">
                <p className="text-xs text-gray-700">AI tự đọc comment → tự phân tích luôn</p>
                <p className={`text-xs font-medium ${urlCount > 0 ? 'text-violet-400' : 'text-gray-700'}`}>{urlCount} link</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div>
                <Tooltip text="Nội dung comment — có thể là 1 comment đại diện hoặc tổng hợp của nhiều comment tương tự." position="top" maxWidth={280}>
                  <label className={`${LABEL} cursor-help flex items-center gap-1`}>Nội dung <span className="text-red-400">*</span> <Info size={9} className="opacity-50" /></label>
                </Tooltip>
                <textarea
                  value={sText} onChange={e => setSText(e.target.value)}
                  placeholder="Nhập nội dung comment..."
                  rows={3} className={`${INPUT} resize-none text-xs`}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                <div>
                  <Tooltip text="@username của người comment — tùy chọn." position="top" maxWidth={180}>
                    <label className={`${LABEL} cursor-help flex items-center gap-1`}>Author <Info size={9} className="opacity-50" /></label>
                  </Tooltip>
                  <input value={sAuthor} onChange={e => setSAuthor(e.target.value)} placeholder="@user" className={`${INPUT} text-xs py-1.5`} />
                </div>
                <div>
                  <Tooltip text="Số lượt thích — dùng để tính priority_score. Likes cao = ưu tiên cao hơn." position="top" maxWidth={230}>
                    <label className={`${LABEL} cursor-help flex items-center gap-1`}>Likes <Info size={9} className="opacity-50" /></label>
                  </Tooltip>
                  <input type="number" min="0" value={sLikes} onChange={e => setSLikes(e.target.value)} placeholder="0" className={`${INPUT} text-xs py-1.5`} />
                </div>
                <div>
                  <Tooltip text="Số người có comment tương tự — gộp cluster nhiều comment cùng ý nghĩa vào 1 tín hiệu." position="top" maxWidth={270}>
                    <label className={`${LABEL} cursor-help flex items-center gap-1`}>Cluster <Info size={9} className="opacity-50" /></label>
                  </Tooltip>
                  <input type="number" min="1" value={sCount} onChange={e => setSCount(e.target.value)} placeholder="1" className={`${INPUT} text-xs py-1.5`} />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2 mt-5">
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <Tooltip
            text={mode === 'url'
              ? "AI tự vào từng link đọc comment/nội dung, import rồi phân tích luôn. Mất 30-90 giây tùy số link."
              : "Import vào hệ thống với trạng thái 'Thô'. Sau đó bấm 'Phân tích AI' để AI xử lý và sinh ý tưởng."}
            position="top" maxWidth={300}
          >
            <button
              onClick={mode === 'bulk' ? submitBulk : mode === 'url' ? submitUrls : submitSingle}
              disabled={loading}
              className={`flex-1 ${BTN_PRIMARY}`}
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              {loading
                ? (mode === 'url' ? 'Đang đọc link…' : 'Đang import…')
                : `Import${
                    mode === 'bulk' && lineCount > 0 ? ` (${lineCount})` :
                    mode === 'url' && urlCount > 0 ? ` (${urlCount})` : ''
                  }`}
            </button>
          </Tooltip>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function CommunityPage() {
  const [universes, setUniverses]   = useState([])
  const [universeId, setUniverseId] = useState('')
  const [episodes, setEpisodes]     = useState([])
  const [signals, setSignals]       = useState([])
  const [stats, setStats]           = useState(null)
  const [queueData, setQueueData]   = useState(null)
  const [loading, setLoading]       = useState(false)
  const [analyzing, setAnalyzing]   = useState(false)
  const [tab, setTab]               = useState('analyzed')
  const [showIngest, setShowIngest] = useState(false)

  // Client-side filters
  const [search, setSearch]               = useState('')
  const [platformFilter, setPlatformFilter] = useState('')
  const [limit, setLimit]                 = useState(200)

  const TABS = [
    { k: 'raw',      l: 'Thô',          tooltip: 'Comments vừa import — chưa AI phân tích. Bấm "Phân tích AI" để xử lý toàn bộ.' },
    { k: 'analyzed', l: 'Đã phân tích', tooltip: 'AI đã nhận diện pattern, sentiment, archetype và ý tưởng kịch bản. Queue những tín hiệu tốt.' },
    { k: 'queued',   l: 'Trong hàng',   tooltip: 'Đã được Queue — Orchestrator sẽ ưu tiên các ý tưởng này khi sinh kịch bản tiếp theo.' },
    { k: 'rejected', l: 'Từ chối',      tooltip: 'Đã bị từ chối — không đưa vào hàng chờ. Có thể khôi phục nếu cần.' },
  ]

  useEffect(() => {
    universeApi.listUniverses().then(r => {
      const list = r.data || []
      setUniverses(list)
      if (list.length > 0) setUniverseId(String(list[0].id))
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!universeId) return
    productionApi.listEpisodes({ universe_id: parseInt(universeId), limit: 50 })
      .then(r => setEpisodes(r.data?.items || r.data?.episodes || r.data || []))
      .catch(() => {})
  }, [universeId])

  const loadSignals = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const r = await communityApi.listSignals({ universe_id: parseInt(universeId), status: tab, limit })
      setSignals(r.data || [])
    } catch { toast.error('Không thể tải tín hiệu') }
    setLoading(false)
  }, [universeId, tab, limit])

  // Reset trang khi đổi universe hoặc tab — tránh "Tải thêm" của tab trước bị mang sang tab mới
  useEffect(() => { setLimit(200) }, [universeId, tab])

  const loadStats = useCallback(async () => {
    if (!universeId) return
    try {
      const r = await communityApi.stats(parseInt(universeId))
      setStats(r.data)
    } catch { }
  }, [universeId])

  const loadQueue = useCallback(async () => {
    if (!universeId || tab !== 'queued') return
    try {
      const r = await communityApi.getQueue(parseInt(universeId))
      setQueueData(r.data)
    } catch { }
  }, [universeId, tab])

  useEffect(() => { loadSignals() }, [loadSignals])
  useEffect(() => { loadStats() },   [loadStats])
  useEffect(() => { loadQueue() },   [loadQueue])

  const handleAnalyze = async () => {
    if (!universeId) return
    setAnalyzing(true)
    try {
      const r = await communityApi.analyze(parseInt(universeId))
      const count = r.data?.analyzed ?? r.data?.analyzed_count ?? 0  // FIX: handle both field names
      toast.success(`AI đã phân tích ${count} tín hiệu!`)
      await loadSignals()
      await loadStats()
    } catch { toast.error('Không thể phân tích — kiểm tra cấu hình AI trong Settings') }
    setAnalyzing(false)
  }

  const handleQueue = async (id) => {
    try {
      await communityApi.promoteToQueue(id)
      toast.success('Đã Queue — Orchestrator sẽ ưu tiên ý tưởng này!')
      loadSignals(); loadStats(); loadQueue()
    } catch { toast.error('Không thể queue') }
  }

  const handleReject = async (id) => {
    try {
      await communityApi.reject(id)
      toast.success('Đã từ chối tín hiệu')
      loadSignals(); loadStats()
    } catch { toast.error('Không thể từ chối') }
  }

  const handleRestore = async (id) => {
    try {
      await communityApi.restore(id)
      toast.success('Đã khôi phục về "Đã phân tích"')
      loadSignals(); loadStats()
    } catch { toast.error('Không thể khôi phục') }
  }

  // Client-side filter
  const filteredSignals = useMemo(() =>
    signals.filter(s => {
      if (platformFilter && s.platform !== platformFilter) return false
      if (search) {
        const q = search.toLowerCase()
        if (
          !s.comment_text?.toLowerCase().includes(q) &&
          !s.pattern?.toLowerCase().includes(q) &&
          !s.idea_summary?.toLowerCase().includes(q)
        ) return false
      }
      return true
    }),
    [signals, search, platformFilter]
  )

  const hasFilters    = search || platformFilter
  const queuedCount   = stats?.queued ?? queueData?.queue_size ?? 0  // FIX: was queued_count

  const refresh = () => { loadSignals(); loadStats(); loadQueue() }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-gray-950">
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-800 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center shrink-0">
              <MessageCircle size={18} className="text-violet-400" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-white truncate">Tín Hiệu Cộng Đồng</h1>
              <p className="text-xs text-gray-500">Comment → AI phân tích pattern & archetype → Queue Orchestrator</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Tooltip text="Làm mới danh sách tín hiệu và thống kê." position="bottom">
              <button onClick={refresh} disabled={loading} className={`${ICON_BTN} min-h-[40px] min-w-[40px] flex items-center justify-center`}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>

            <Tooltip
              text="Import comments từ platform hoặc nhập tay. Sau khi import, bấm 'Phân tích AI' để xử lý."
              position="bottom" maxWidth={280}
            >
              <button
                onClick={() => setShowIngest(true)}
                className="text-sm px-3 py-1.5 rounded-xl bg-green-500/15 text-green-400 hover:bg-green-500/25 flex items-center justify-center gap-1.5 border border-green-500/20 transition-colors min-h-[44px]"
              >
                <PlusCircle size={14} /> Import
              </button>
            </Tooltip>

            <Tooltip
              text="Chạy AI phân tích toàn bộ tín hiệu 'Thô': nhận diện pattern, sentiment, archetype và sinh ý tưởng kịch bản. Mất 10-30 giây tùy số lượng."
              position="bottom" maxWidth={340}
            >
              <button
                onClick={handleAnalyze}
                disabled={analyzing || !universeId}
                className={`${BTN_PRIMARY} text-sm py-1.5`}
              >
                {analyzing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {analyzing ? 'Đang phân tích…' : 'Phân tích AI'}
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Universe selector + queue chip */}
        <div className="flex items-center gap-2 sm:gap-3 mt-3 flex-wrap">
          <Tooltip text="Chọn Universe để xem tín hiệu cộng đồng riêng của Universe đó." position="bottom" maxWidth={240} className="w-full sm:w-auto flex-1 sm:flex-none min-w-[160px]">
            <select
              value={universeId}
              onChange={e => { setUniverseId(e.target.value); setSearch(''); setPlatformFilter('') }}
              className={`${SELECT} w-full sm:w-auto sm:max-w-[220px] text-sm py-1.5`}
            >
              <option value="">— Chọn Universe —</option>
              {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </Tooltip>

          {queuedCount > 0 && (
            <Tooltip
              text={`${queuedCount} tín hiệu đang chờ — Orchestrator sẽ ưu tiên những ý tưởng này khi sinh kịch bản tiếp theo. Click để xem.`}
              position="bottom" maxWidth={320}
            >
              <button
                onClick={() => setTab('queued')}
                className="flex items-center gap-2 text-xs bg-violet-500/10 text-violet-400 px-3 py-1.5 rounded-xl border border-violet-500/20 hover:bg-violet-500/15 transition-colors"
              >
                <Inbox size={12} />
                <span className="font-bold">{queuedCount}</span>
                <span className="text-gray-500">trong hàng chờ</span>
              </button>
            </Tooltip>
          )}
        </div>
      </div>

      {/* ── Stats bar ───────────────────────────────────────────────────────── */}
      {stats && universeId && (
        <div className="px-4 sm:px-6 py-3 border-b border-gray-800 shrink-0">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {[
              { k: 'raw',      label: 'Thô',          tooltip: 'Vừa import — chưa AI phân tích. Bấm "Phân tích AI" để xử lý.' },
              { k: 'analyzed', label: 'Đã phân tích', tooltip: 'AI đã xử lý — đang chờ duyệt Queue hoặc Từ chối.' },
              { k: 'queued',   label: 'Trong hàng',   tooltip: 'Đã Queue — Orchestrator sẽ ưu tiên khi sinh kịch bản.' },
              { k: 'rejected', label: 'Từ chối',       tooltip: 'Đã từ chối — không vào hàng chờ. Có thể khôi phục.' },
            ].map(item => {
              const cfg = STATUS_CONFIG[item.k]
              return (
                <Tooltip key={item.k} text={item.tooltip} position="bottom" maxWidth={240} className="w-full h-full">
                  <button
                    onClick={() => setTab(item.k)}
                    className={`${cfg.statBg} rounded-xl p-2.5 border ${tab === item.k ? 'border-gray-600' : 'border-transparent'} text-center hover:brightness-110 transition-all cursor-pointer w-full h-full`}
                  >
                    <div className={`text-xl sm:text-2xl font-bold ${cfg.color}`}>{stats[item.k] ?? 0}</div>
                    <div className="text-xs text-gray-600 mt-0.5">{item.label}</div>
                  </button>
                </Tooltip>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Tabs ────────────────────────────────────────────────────────────── */}
      <div className="px-4 sm:px-6 pt-3 flex gap-0 border-b border-gray-800 shrink-0 overflow-x-auto">
        {TABS.map(t => (
          <Tooltip key={t.k} text={t.tooltip} position="bottom" maxWidth={280}>
            <button
              onClick={() => setTab(t.k)}
              className={`text-xs px-3 sm:px-4 py-2.5 font-medium transition-colors border-b-2 -mb-px whitespace-nowrap ${
                tab === t.k ? 'border-violet-500 text-violet-400' : 'border-transparent text-gray-500 hover:text-white'
              }`}
            >
              {t.l}
              {stats && (
                <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full ${tab === t.k ? 'bg-violet-500/30 text-violet-300' : 'bg-gray-800 text-gray-600'}`}>
                  {stats[t.k] ?? 0}
                </span>
              )}
            </button>
          </Tooltip>
        ))}
      </div>

      {/* ── Body ────────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto">
        {!universeId ? (
          <div className="text-center text-gray-500 py-20">
            <MessageCircle size={36} className="mx-auto mb-3 opacity-20" />
            <p className="font-medium">Chọn Universe để xem tín hiệu cộng đồng</p>
            <p className="text-xs mt-1 text-gray-700">Mỗi Universe có hàng đợi tín hiệu riêng biệt</p>
          </div>
        ) : (
          <div className="p-4 sm:p-6">
            {/* Queued tab: archetype resonance + orchestrator block */}
            {tab === 'queued' && signals.length > 0 && (
              <>
                <ArchetypePanel signals={signals} />
                {queueData?.orchestrator_block && (
                  <OrchestratorBlockPanel block={queueData.orchestrator_block} />
                )}
              </>
            )}

            {/* Filter row */}
            <div className="flex items-center gap-2 mb-4 flex-wrap">
              <Tooltip text="Tìm kiếm theo nội dung comment, pattern AI nhận diện, hoặc ý tưởng kịch bản." position="bottom" maxWidth={280} className="flex-1 min-w-[160px] sm:max-w-xs">
                <div className="relative w-full">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
                  <input
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Tìm kiếm comment, pattern, ý tưởng..."
                    className={`${INPUT} pl-8 text-xs py-1.5 w-full`}
                  />
                </div>
              </Tooltip>

              <Tooltip text="Lọc theo nền tảng nguồn của comment." position="bottom" maxWidth={200} className="w-full sm:w-auto">
                <select
                  value={platformFilter}
                  onChange={e => setPlatformFilter(e.target.value)}
                  className="w-full sm:w-auto text-xs bg-gray-900 border border-gray-700 rounded-lg px-2.5 py-1.5 text-gray-300 focus:outline-none focus:border-violet-500/50 transition-colors"
                >
                  <option value="">Tất cả nền tảng</option>
                  {Object.entries(PLATFORM_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </Tooltip>

              {hasFilters && (
                <Tooltip text="Xoá tất cả bộ lọc" position="bottom" maxWidth={140}>
                  <button
                    onClick={() => { setSearch(''); setPlatformFilter('') }}
                    className="text-xs text-gray-600 hover:text-gray-400 transition-colors flex items-center gap-1"
                  >
                    <XCircle size={11} /> Xoá lọc
                  </button>
                </Tooltip>
              )}

              <span className="text-gray-700 text-xs ml-auto">
                {filteredSignals.length}{signals.length !== filteredSignals.length ? `/${signals.length}` : ''} tín hiệu
              </span>
            </div>

            {/* Content */}
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 size={24} className="animate-spin text-violet-400" />
              </div>
            ) : filteredSignals.length === 0 ? (
              <div className="text-center text-gray-500 py-16">
                <Inbox size={32} className="mx-auto mb-3 opacity-20" />
                <p className="font-medium">
                  {hasFilters ? 'Không tìm thấy tín hiệu phù hợp' : `Không có tín hiệu trong tab "${TABS.find(t => t.k === tab)?.l}"`}
                </p>
                <p className="text-xs mt-1 text-gray-700">
                  {hasFilters ? 'Thử thay đổi từ khoá hoặc xoá bộ lọc.' :
                   tab === 'raw'      ? 'Import comments sẽ xuất hiện ở đây.' :
                   tab === 'analyzed' ? 'Chạy "Phân tích AI" để xử lý tín hiệu thô.' :
                   tab === 'queued'   ? 'Queue tín hiệu đã phân tích để Orchestrator ưu tiên.' :
                                       'Không có tín hiệu nào bị từ chối.'}
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                  <AnimatePresence>
                    {filteredSignals.map(sig => (
                      <SignalCard
                        key={sig.id}
                        signal={sig}
                        onQueue={handleQueue}
                        onReject={handleReject}
                        onRestore={handleRestore}
                      />
                    ))}
                  </AnimatePresence>
                </div>
                {stats && (stats[tab] ?? 0) > signals.length && (
                  <div className="flex justify-center mt-4">
                    <button
                      onClick={() => setLimit(l => l + 200)}
                      className="text-xs px-4 py-2 rounded-xl border border-gray-700 text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
                    >
                      Tải thêm ({signals.length}/{stats[tab]})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* ── IngestModal ────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {showIngest && (
          <IngestModal
            universeId={parseInt(universeId)}
            episodes={episodes}
            onClose={() => setShowIngest(false)}
            onDone={() => { loadSignals(); loadStats() }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
