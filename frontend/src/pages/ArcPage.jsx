/**
 * ArcPage — Dòng Thời Gian (MacroArc + SeasonArc)
 *
 * Rewrite:
 *  - All legacy CSS → Tailwind tokens
 *  - Tooltip on every button
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  GitBranch, ChevronRight, CheckCircle2, AlertTriangle, Lock,
  Plus, BookOpen, RefreshCw, ChevronDown, ChevronUp,
  Eye, Flag, Shield, Clipboard, ClipboardCheck, Edit3, Save,
  Sparkles, X, Info,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { arcApi, universeApi } from '@/lib/api'
import { asArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, TEXTAREA, SELECT, BTN_PRIMARY, BTN_GHOST, LABEL } from '@/lib/uiTokens'

// ─── Style tokens — import từ @/lib/uiTokens ───

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── Stage config — 6-stage Biblical arc ────────────────────────────────────
const STAGE_CFG = {
  khai_sinh:  { bg: 'bg-emerald-500/15', border: 'border-emerald-500/40', text: 'text-emerald-400', dot: '#4ade80', emoji: '🌱' },
  sa_nga:     { bg: 'bg-red-500/15',     border: 'border-red-500/40',     text: 'text-red-400',    dot: '#f87171', emoji: '🐍' },
  dong_hoang: { bg: 'bg-orange-500/15',  border: 'border-orange-500/40',  text: 'text-orange-400', dot: '#f97316', emoji: '🏜️' },
  phuc_sinh:  { bg: 'bg-violet-500/15',  border: 'border-violet-500/40',  text: 'text-violet-400', dot: '#a78bfa', emoji: '🌅' },
  cuc_thinh:  { bg: 'bg-yellow-500/15',  border: 'border-yellow-500/40',  text: 'text-yellow-400', dot: '#fbbf24', emoji: '👑' },
  khai_huyen: { bg: 'bg-purple-900/30',  border: 'border-purple-500/50',  text: 'text-purple-300', dot: '#8b5cf6', emoji: '✨' },
  // Legacy backward-compat
  troi_day:   { bg: 'bg-blue-500/15',    border: 'border-blue-500/40',    text: 'text-blue-400',   dot: '#60a5fa', emoji: '📈' },
  bien_co:    { bg: 'bg-orange-500/15',  border: 'border-orange-500/40',  text: 'text-orange-400', dot: '#fb923c', emoji: '⚡' },
}
const getCfg = (key) => STAGE_CFG[key] || STAGE_CFG.khai_sinh

// ─── Overall Arc Progress Bar ────────────────────────────────────────────────
function OverallArcBar({ stages = [], currentStage, stageProgress }) {
  if (!stages.length) return null
  const currentIdx = stages.findIndex(s => s.key === currentStage)
  const fillPct = stages.length <= 1 ? 0
    : Math.min(100, ((currentIdx + (stageProgress || 0)) / (stages.length - 1)) * 100)

  return (
    <div className="bg-gray-900/60 border border-gray-800 rounded-2xl p-3 sm:p-4 md:p-5">
      <div className="flex items-center justify-between mb-4">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Hành Trình Vũ Trụ</p>
        <p className="text-xs text-gray-500">
          Giai đoạn {currentIdx + 1}/{stages.length}
          {stageProgress > 0 && <> · {Math.round(stageProgress * 100)}% tiến độ</>}
        </p>
      </div>
      {/* Track with nodes */}
      <div className="relative flex items-center justify-between px-3.5">
        {/* Background line */}
        <div className="absolute inset-x-3.5 top-1/2 -translate-y-1/2 h-0.5 bg-gray-800" />
        {/* Fill line */}
        <div
          className="absolute left-3.5 top-1/2 -translate-y-1/2 h-0.5 rounded-full transition-all duration-700"
          style={{
            width: `calc((100% - 28px) * ${fillPct / 100})`,
            background: `linear-gradient(to right, ${getCfg(stages[0]?.key).dot}, ${getCfg(stages[Math.min(currentIdx, stages.length - 1)]?.key).dot})`,
          }}
        />
        {/* Stage nodes */}
        {stages.map((stage, i) => {
          const cfg       = getCfg(stage.key)
          const isPast    = i < currentIdx
          const isCurrent = i === currentIdx
          const isFuture  = i > currentIdx
          return (
            <Tooltip key={stage.key}
              text={`${stage.label}${stage.from_ep ? ` · T.${stage.from_ep}${stage.to_ep ? `–${stage.to_ep}` : '+'}` : ''}`}
              position="bottom" maxWidth={180}>
              <div className="relative flex flex-col items-center" style={{ zIndex: isCurrent ? 10 : 5 }}>
                <div
                  className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-sm transition-all duration-500
                    ${isPast    ? 'bg-gray-800 border-gray-600' : ''}
                    ${isFuture  ? 'bg-gray-900 border-gray-700 opacity-40' : ''}
                  `}
                  style={isCurrent ? {
                    background: cfg.dot + '22', borderColor: cfg.dot,
                    boxShadow: `0 0 14px ${cfg.dot}55`,
                  } : {}}>
                  {isPast ? <CheckCircle2 size={13} className="text-gray-400" /> : <span className="text-base leading-none">{cfg.emoji}</span>}
                  {isCurrent && (
                    <div className="absolute inset-0 rounded-full animate-ping opacity-20"
                      style={{ background: cfg.dot }} />
                  )}
                </div>
                <p className={`absolute top-full mt-1.5 text-[9px] font-medium text-center break-words
                  ${isCurrent ? cfg.text : isFuture ? 'text-gray-700' : 'text-gray-500'}`}
                  style={{ maxWidth: 52, whiteSpace: 'normal', lineHeight: 1.2 }}>
                  {stage.label}
                </p>
              </div>
            </Tooltip>
          )
        })}
      </div>
      <div className="h-8" />
    </div>
  )
}

// ─── Stage timeline strip ─────────────────────────────────────────────────────
function StageTimeline({ stages, currentStage, onSelectStage, selectedStage }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-2.5">
      {stages.map((stage, i) => {
        const cfg      = getCfg(stage.key)
        const isActive   = stage.key === currentStage
        const isSelected = stage.key === selectedStage
        const isPast     = stage.is_past
        const isFuture   = stage.is_future

        return (
          <Tooltip key={stage.key} text={stage.description || stage.label} position="bottom" maxWidth={220} className="w-full h-full">
            <button onClick={() => onSelectStage(stage.key)}
              className={`w-full h-full rounded-xl p-3 border transition-all text-left flex flex-col
                ${isSelected ? `${cfg.bg} ${cfg.border} ring-1 ring-white/5` : 'border-gray-800 hover:border-gray-700 bg-gray-900/30 hover:bg-gray-900/60'}
                ${isFuture ? 'opacity-40' : ''}
              `}>
              <div className="flex items-center gap-1.5 mb-1.5">
                <span className="text-lg flex-shrink-0 leading-none">{cfg.emoji}</span>
                {isActive && (
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0 ${cfg.bg} ${cfg.text}`}>
                    NOW
                  </span>
                )}
                {isPast && <CheckCircle2 size={11} className="text-gray-400 flex-shrink-0" />}
                {stage.sacrifice_ok && isActive && (
                  <AlertTriangle size={11} className="text-orange-400 flex-shrink-0" />
                )}
              </div>
              <p className={`text-xs font-semibold leading-tight truncate ${isActive ? cfg.text : 'text-gray-300'}`}>{stage.label}</p>
              {isPast && stage.from_ep && (
                <p className="text-[10px] text-gray-500 mt-1">T.{stage.from_ep}–{stage.to_ep}</p>
              )}
              {isActive && (
                <p className="text-[10px] text-gray-400 mt-1">Từ tập {stage.from_ep}</p>
              )}
            </button>
          </Tooltip>
        )
      })}
    </div>
  )
}

// ─── Stage detail panel ───────────────────────────────────────────────────────
function StageDetail({ stage, isCurrent, progress, stageStartedEp, episodeCount, stageNotes, onSaveNotes, onAdvance, loading }) {
  const [notes, setNotes]             = useState(stageNotes || '')
  const [showAdvConfirm, setShowAdvConfirm] = useState(false)
  const cfg = getCfg(stage.key)
  const isFinalStage = stage.index >= 6   // khai_huyen

  useEffect(() => { setNotes(stageNotes || '') }, [stageNotes])

  const progressPct = isCurrent ? Math.round((progress || 0) * 100) : (stage.is_past ? 100 : 0)

  return (
    <div className={`rounded-2xl border p-5 ${cfg.bg} ${cfg.border}`}>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 mb-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
          <span className="text-3xl leading-none">{cfg.emoji}</span>
          <div>
            <h3 className={`text-lg font-bold ${cfg.text}`}>{stage.label}</h3>
            <p className="text-xs text-gray-400 mt-0.5">{stage.description}</p>
          </div>
        </div>
        <div className="text-right flex-shrink-0">
          {isCurrent && (
            <>
              <p className="text-xs text-gray-500">Tiến độ</p>
              <p className={`text-xl sm:text-2xl font-bold ${cfg.text}`}>{progressPct}%</p>
              <p className="text-[10px] text-gray-500">Từ Tập {stageStartedEp}</p>
            </>
          )}
          {stage.is_past && (
            <span className="text-xs text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-full">✓ Hoàn thành</span>
          )}
          {stage.is_future && (
            <Tooltip text="Giai đoạn này chưa được mở khóa. Universe cần tiến hóa qua các giai đoạn trước." position="left" maxWidth={240}>
              <span className="inline-flex items-center gap-1 text-xs text-gray-500 bg-gray-800/50 px-2 py-1 rounded-full cursor-help">
                <Lock size={9} /> Chưa đến
              </span>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Progress bar */}
      {isCurrent && (
        <div className="mb-4">
          <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
            <motion.div className="h-full rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              style={{ background: `linear-gradient(to right, ${cfg.dot}88, ${cfg.dot})` }} />
          </div>
          <div className="flex justify-between text-[10px] text-gray-500 mt-1">
            <span>Tập {stageStartedEp}</span>
            <span>Tập {episodeCount} (hiện tại)</span>
          </div>
        </div>
      )}

      {/* Episode range for completed stages */}
      {stage.is_past && stage.from_ep != null && (
        <div className="mb-4 flex items-center gap-2 text-xs text-gray-500">
          <CheckCircle2 size={11} className="text-emerald-400 flex-shrink-0" />
          <span>Hoàn thành: Tập {stage.from_ep} → {stage.to_ep}</span>
          {stage.completed_at && (
            <span className="text-gray-600">· {new Date(stage.completed_at).toLocaleDateString('vi-VN')}</span>
          )}
        </div>
      )}

      {/* Soul + Audience */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-2 sm:mb-3 md:mb-5">
        <div className="bg-gray-800/50 rounded-xl p-3">
          <p className="text-[10px] font-semibold text-gray-500 mb-1.5 uppercase tracking-wider">✦ Linh hồn giai đoạn</p>
          <p className="text-xs text-gray-200 italic leading-relaxed">"{stage.soul}"</p>
        </div>
        <div className="bg-gray-800/50 rounded-xl p-3">
          <p className="text-[10px] font-semibold text-gray-500 mb-1.5 uppercase tracking-wider">👁 Khán giả đang ở đâu</p>
          <p className="text-xs text-gray-300 leading-relaxed">{stage.audience}</p>
        </div>
      </div>

      {/* Required / Forbidden */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-2 sm:mb-3 md:mb-5">
        <Tooltip text="Loại nội dung BẮT BUỘC xuất hiện trong giai đoạn này. AI sẽ ưu tiên những yếu tố này." position="top" maxWidth={280}>
          <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-3 h-full cursor-help">
            <p className="text-xs font-semibold text-emerald-400 mb-2">✅ BẮT BUỘC CÓ</p>
            <ul className="space-y-1">
              {(stage.required || []).map(r => (
                <li key={r} className="text-xs text-gray-400 flex items-start gap-1.5">
                  <span className="text-emerald-500/40 mt-0.5 flex-shrink-0">·</span>{r}
                </li>
              ))}
            </ul>
          </div>
        </Tooltip>
        <Tooltip text="Loại nội dung BỊ CẤM dù công thức đó đang có view cao. Vi phạm sẽ phá vỡ arc dài hạn." position="top" maxWidth={280}>
          <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-3 h-full cursor-help">
            <p className="text-xs font-semibold text-red-400 mb-2">🚫 CẤM TUYỆT ĐỐI</p>
            <ul className="space-y-1">
              {(stage.forbidden || []).map(f => (
                <li key={f} className="text-xs text-gray-400 flex items-start gap-1.5">
                  <span className="text-red-500/40 mt-0.5 flex-shrink-0">·</span>{f}
                </li>
              ))}
            </ul>
          </div>
        </Tooltip>
      </div>

      {/* Sacrifice warning */}
      {isCurrent && stage.sacrifice_ok && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
          className="border border-orange-500/40 rounded-xl p-3.5 mb-4"
          style={{ background: 'linear-gradient(135deg, rgba(249,115,22,0.09), rgba(249,115,22,0.04))' }}>
          <p className="text-xs font-bold text-orange-400 mb-1.5 flex items-center gap-1.5">
            <AlertTriangle size={13} /> CHO PHÉP HY SINH VIEW NGẮN HẠN
          </p>
          <p className="text-xs text-gray-300 leading-relaxed">
            Giai đoạn này được phép có view thấp hơn bình thường — đây là <strong>đúng</strong>, không phải lỗi.
            Người ở lại qua giai đoạn này là fan thật có backbone thật.<br />
            <span className="text-orange-400/70 mt-1 block">Không được tối ưu ngắn hạn bằng công thức Eden — sẽ phá vỡ arc dài hạn.</span>
          </p>
        </motion.div>
      )}

      {/* Founder notes — only for current stage */}
      {isCurrent && (
        <div className="mb-4">
          <Tooltip text="Ghi chú này sẽ tự động được inject vào Orchestrator prompt mỗi khi AI sinh kịch bản — AI sẽ đọc và tuân thủ." position="top" maxWidth={320}>
            <label className={`${LABEL} cursor-help inline-flex items-center gap-1`}>
              <Info size={10} className="opacity-60" />
              Ghi chú Founder — được inject vào Orchestrator
            </label>
          </Tooltip>
          <textarea className={TEXTAREA} rows={2}
            placeholder="VD: Giai đoạn này tập trung nhân vật X xuống đáy, Y bắt đầu trỗi dậy..."
            value={notes} onChange={e => setNotes(e.target.value)} />
          <Tooltip text="Lưu vào DB — Orchestrator sẽ đọc khi sinh kịch bản tiếp theo." position="right" maxWidth={260}>
            <button onClick={() => onSaveNotes(notes)} disabled={loading || notes === (stageNotes || '')}
              className={`mt-2 ${BTN_PRIMARY} text-xs`}>
              <Save size={11} /> Lưu ghi chú
            </button>
          </Tooltip>
        </div>
      )}

      {/* Advance stage button — non-final stages only */}
      {isCurrent && !isFinalStage && (
        <div>
          {!showAdvConfirm ? (
            <Tooltip text="Chuyển Universe sang giai đoạn tiếp theo trong cung bậc Biblical arc. Không thể hoàn tác — AI sẽ tạo nội dung theo giai đoạn mới ngay lập tức." position="top" maxWidth={320}>
              <button onClick={() => setShowAdvConfirm(true)}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs min-h-[40px] sm:min-h-[44px] text-orange-400 border border-orange-500/30 hover:bg-orange-500/10 transition-all">
                <ChevronRight size={13} /> Chuyển sang giai đoạn tiếp theo
              </button>
            </Tooltip>
          ) : (
            <div className="bg-orange-500/10 border border-orange-500/30 rounded-xl p-3">
              <p className="text-xs text-orange-300 mb-2 font-medium">
                ⚠️ Xác nhận chuyển sang giai đoạn tiếp theo? Hành động này không thể hoàn tác.
              </p>
              <div className="flex gap-2">
                <button onClick={() => { onAdvance(); setShowAdvConfirm(false) }} disabled={loading}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm min-h-[40px] sm:min-h-[44px] bg-orange-600 hover:bg-orange-500 text-white transition-all disabled:opacity-40">
                  {loading ? 'Đang chuyển...' : 'Xác nhận chuyển'}
                </button>
                <button onClick={() => setShowAdvConfirm(false)} className={BTN_GHOST}>Hủy</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Rebirth prompt — only shown at khai_huyen */}
      {isCurrent && isFinalStage && (
        <div className="rounded-xl border border-purple-500/30 p-3 sm:p-4 md:p-5"
          style={{ background: 'linear-gradient(135deg, rgba(139,92,246,0.10), rgba(139,92,246,0.04))' }}>
          <p className="text-sm font-bold text-purple-300 flex items-center gap-2 mb-1.5">
            ✨ Universe đã hoàn thành sứ mệnh
          </p>
          <p className="text-xs text-gray-400 leading-relaxed">
            Trời cũ đất cũ qua đi. DNA của Universe này sẽ được truyền sang hành trình mới ở tầm cao hơn.
            Nhân vật, xã hội, quy tắc và lore kế thừa hoàn toàn — câu chuyện bắt đầu lại từ Khai Sinh.
          </p>
          <p className="text-[10px] text-gray-600 mt-1.5">
            → Sử dụng nút <span className="text-purple-400 font-medium">✨ Khởi Đầu Lại</span> ở góc trên trang để thực hiện Rebirth.
          </p>
        </div>
      )}
    </div>
  )
}

// ─── Season card ──────────────────────────────────────────────────────────────
function SeasonCard({ season, isActive, onEdit }) {
  const [expanded, setExpanded] = useState(isActive)
  return (
    <div className={`rounded-xl border transition-all ${isActive ? 'border-violet-500/40 bg-violet-500/5' : 'border-gray-800 bg-gray-900/30'}`}>
      <button className="w-full flex items-center justify-between p-3 text-left"
        onClick={() => setExpanded(v => !v)}>
        <div className="flex items-center gap-3 min-w-0">
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${isActive ? 'bg-violet-500/20 text-violet-300' : 'bg-gray-800/50 text-gray-500'}`}>
            S{season.season_number}
          </span>
          <span className="text-sm font-medium text-gray-200 truncate flex-1 min-w-0">{season.title}</span>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {isActive    && <span className="text-[9px] text-emerald-400 bg-emerald-500/10 px-1.5 rounded-full">Đang chạy</span>}
            {season.is_complete && <span className="text-[9px] text-gray-500 bg-gray-800/50 px-1.5 rounded-full">Done</span>}
          </div>
        </div>
        <div className="flex items-center gap-1.5 ml-2 flex-shrink-0">
          {!season.is_complete && onEdit && (
            <Tooltip text="Chỉnh sửa tiêu đề, premise, boss conflict, số tập mục tiêu của Season." position="left" maxWidth={240}>
              <div role="button" onClick={e => { e.stopPropagation(); onEdit(season) }}
                className="p-2.5 -m-1 text-gray-600 hover:text-gray-300 transition-colors rounded-lg cursor-pointer">
                <Edit3 size={12} />
              </div>
            </Tooltip>
          )}
          {expanded ? <ChevronUp size={14} className="text-gray-500" /> : <ChevronDown size={14} className="text-gray-500" />}
        </div>
      </button>

      {/* Season arc progress bar */}
      {isActive && season.arc_progress > 0 && (
        <div className="px-3 pb-1.5">
          <Tooltip text={`Arc progress: ${Math.round(season.arc_progress * 100)}% / ${season.target_episodes} tập mục tiêu`} position="top" maxWidth={240}>
            <div className="cursor-help">
              <div className="h-1 bg-gray-800 rounded-full overflow-hidden">
                <div className="h-full bg-violet-500 rounded-full transition-all duration-500"
                  style={{ width: `${Math.round(season.arc_progress * 100)}%` }} />
              </div>
              <p className="text-[9px] text-gray-600 mt-0.5">{Math.round(season.arc_progress * 100)}% arc tiến độ</p>
            </div>
          </Tooltip>
        </div>
      )}

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="px-3 pb-3 grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {season.premise && (
                <div className="bg-gray-800/50 rounded-xl p-2.5">
                  <p className="text-[10px] font-semibold text-gray-500 mb-1">Premise</p>
                  <p className="text-xs text-gray-200 break-words">{season.premise}</p>
                </div>
              )}
              {season.boss_conflict && (
                <div className="bg-gray-800/50 rounded-xl p-2.5">
                  <p className="text-[10px] font-semibold text-gray-500 mb-1">Boss Conflict</p>
                  <p className="text-xs text-gray-200 break-words">{season.boss_conflict}</p>
                </div>
              )}
              {season.resolution && (
                <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-2.5 md:col-span-2">
                  <p className="text-[10px] font-semibold text-emerald-400 mb-1">Kết thúc</p>
                  <p className="text-xs text-gray-200 break-words">{season.resolution}</p>
                </div>
              )}
              <div className="md:col-span-2 flex flex-wrap items-center gap-3 text-[10px] text-gray-500 pt-1 border-t border-gray-800/50">
                <span>Tập {season.start_episode}{season.end_episode ? `–${season.end_episode}` : '→'}</span>
                <Tooltip text="Số tập mục tiêu dự kiến cho mùa này." position="top">
                  <span className="cursor-help">Mục tiêu: {season.target_episodes} tập</span>
                </Tooltip>
                <span>Arc: {Math.round((season.arc_progress || 0) * 100)}%</span>
                {season.tone_start && (
                  <Tooltip text="Tone cảm xúc diễn biến từ đầu đến cuối mùa." position="top" maxWidth={200}>
                    <span className="cursor-help break-words">Tone: {season.tone_start} → {season.tone_end || '?'}</span>
                  </Tooltip>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Create season modal ──────────────────────────────────────────────────────
function CreateSeasonModal({ onClose, onCreate, loading }) {
  const [form, setForm] = useState({ title: '', premise: '', boss_conflict: '', target_episodes: 40, tone_start: '', tone_end: '' })
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const submit = () => {
    if (!form.title.trim() || !form.premise.trim() || !form.boss_conflict.trim()) {
      toast.error('Điền đầy đủ tiêu đề, premise và boss conflict')
      return
    }
    onCreate({ ...form, target_episodes: parseInt(form.target_episodes) || 40 })
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onClose}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-4 sm:p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}>
        <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
          <Plus size={16} className="text-violet-400" /> Tạo Season mới
        </h3>
        <div className="space-y-3">
          <div>
            <label className={LABEL}>Tiêu đề Season *</label>
            <input className={INPUT} placeholder="VD: Season 2 — Mở rộng lãnh thổ"
              value={form.title} onChange={e => set('title', e.target.value)} />
          </div>
          <div>
            <label className={LABEL}>Premise *</label>
            <textarea className={TEXTAREA} rows={2} placeholder="Mùa này kể về điều gì?"
              value={form.premise} onChange={e => set('premise', e.target.value)} />
          </div>
          <div>
            <label className={LABEL}>Boss Conflict *</label>
            <textarea className={TEXTAREA} rows={2} placeholder="Thử thách / kẻ thù chính của mùa này"
              value={form.boss_conflict} onChange={e => set('boss_conflict', e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            <div>
              <label className={LABEL}>Số tập mục tiêu</label>
              <input type="number" className={INPUT} value={form.target_episodes} onChange={e => set('target_episodes', e.target.value)} />
            </div>
            <div>
              <label className={LABEL}>Tone đầu mùa</label>
              <input className={INPUT} placeholder="nghèo, sợ" value={form.tone_start} onChange={e => set('tone_start', e.target.value)} />
            </div>
            <div>
              <label className={LABEL}>Tone cuối mùa</label>
              <input className={INPUT} placeholder="mạnh, tự tin" value={form.tone_end} onChange={e => set('tone_end', e.target.value)} />
            </div>
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <button onClick={submit} disabled={loading} className={`flex-1 ${BTN_PRIMARY}`}>
            {loading ? 'Đang tạo...' : 'Tạo Season'}
          </button>
          <button onClick={onClose} className={BTN_GHOST}>Hủy</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Complete season modal ────────────────────────────────────────────────────
function CompleteSeasonModal({ season, onClose, onComplete, loading }) {
  const [resolution, setResolution] = useState('')

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onClose}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-4 sm:p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}>
        <h3 className="text-base font-bold text-white mb-2 flex items-center gap-2 break-words">
          <Flag size={16} className="text-emerald-400 flex-shrink-0" /> Kết thúc {season?.title}
        </h3>
        <p className="text-xs text-gray-500 mb-4">Nhập kết thúc của mùa này để lưu vào lịch sử.</p>
        <textarea className={TEXTAREA} rows={3}
          placeholder="Mô tả cách boss conflict được giải quyết, nhân vật thay đổi như thế nào..."
          value={resolution} onChange={e => setResolution(e.target.value)} />
        <div className="flex gap-2 mt-4">
          <button onClick={() => resolution.trim() && onComplete(resolution)} disabled={loading || !resolution.trim()}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm min-h-[40px] sm:min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white transition-all disabled:opacity-40">
            {loading ? 'Đang lưu...' : 'Kết thúc Season'}
          </button>
          <button onClick={onClose} className={BTN_GHOST}>Hủy</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Edit season modal ────────────────────────────────────────────────────────
function EditSeasonModal({ season, onClose, onSave, loading }) {
  const [form, setForm] = useState({
    title:           season.title           || '',
    premise:         season.premise         || '',
    boss_conflict:   season.boss_conflict   || '',
    target_episodes: season.target_episodes || 40,
    tone_start:      season.tone_start      || '',
    tone_end:        season.tone_end        || '',
  })
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onClose}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-4 sm:p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Edit3 size={16} className="text-violet-400" /> Chỉnh sửa Season {season.season_number}
          </h3>
          <button onClick={onClose} className="p-2 -m-2 text-gray-600 hover:text-gray-300 transition-colors rounded-lg"><X size={16} /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label className={LABEL}>Tiêu đề Season</label>
            <input className={INPUT} value={form.title} onChange={e => set('title', e.target.value)} />
          </div>
          <div>
            <Tooltip text="Mùa này kể về điều gì? Mục tiêu cốt truyện lớn nhất?" position="right" maxWidth={260}>
              <label className={`${LABEL} cursor-help`}>Premise</label>
            </Tooltip>
            <textarea className={TEXTAREA} rows={2} value={form.premise} onChange={e => set('premise', e.target.value)} />
          </div>
          <div>
            <Tooltip text="Kẻ thù / thử thách chính phải vượt qua. Đây là 'bài thi' của mùa này." position="right" maxWidth={260}>
              <label className={`${LABEL} cursor-help`}>Boss Conflict</label>
            </Tooltip>
            <textarea className={TEXTAREA} rows={2} value={form.boss_conflict} onChange={e => set('boss_conflict', e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            <div>
              <Tooltip text="Số tập dự kiến — khuyến nghị 30–50 tập/mùa." position="top">
                <label className={`${LABEL} cursor-help`}>Số tập mục tiêu</label>
              </Tooltip>
              <input type="number" className={INPUT} min={10} max={200}
                value={form.target_episodes} onChange={e => set('target_episodes', e.target.value)} />
            </div>
            <div>
              <Tooltip text="Tone/cảm xúc nhân vật lúc mùa bắt đầu." position="top">
                <label className={`${LABEL} cursor-help`}>Tone đầu</label>
              </Tooltip>
              <input className={INPUT} placeholder="nghèo, sợ" value={form.tone_start} onChange={e => set('tone_start', e.target.value)} />
            </div>
            <div>
              <Tooltip text="Tone/cảm xúc nhân vật lúc mùa kết thúc." position="top">
                <label className={`${LABEL} cursor-help`}>Tone cuối</label>
              </Tooltip>
              <input className={INPUT} placeholder="mạnh, tự tin" value={form.tone_end} onChange={e => set('tone_end', e.target.value)} />
            </div>
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <Tooltip text="Lưu thay đổi vào DB — có hiệu lực ngay với Orchestrator." position="top" maxWidth={260}>
            <button onClick={() => onSave(season.id, { ...form, target_episodes: parseInt(form.target_episodes) || 40 })}
              disabled={loading} className={`flex-1 ${BTN_PRIMARY}`}>
              {loading ? 'Đang lưu...' : <><Save size={13} /> Lưu thay đổi</>}
            </button>
          </Tooltip>
          <button onClick={onClose} className={BTN_GHOST}>Hủy</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Universe Rebirth modal ───────────────────────────────────────────────────
function RebirthModal({ universeName, onClose, onRebirth, loading }) {
  const [form, setForm] = useState({ new_name: '', new_description: '', new_genre: '', new_platform: '' })
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.88)', backdropFilter: 'blur(8px)' }} onClick={onClose}>
      <motion.div initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-lg rounded-2xl overflow-x-hidden overflow-y-auto max-h-[90vh] shadow-2xl border border-purple-500/40"
        style={{ background: 'linear-gradient(135deg, #0a0a18, #0d0d1c)' }}
        onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="relative p-4 sm:p-6 pb-3 sm:pb-4"
          style={{ background: 'linear-gradient(135deg, rgba(139,92,246,0.18), rgba(139,92,246,0.04))' }}>
          <div className="flex items-start justify-between">
            <div>
              <div className="text-4xl mb-2 leading-none">✨</div>
              <h3 className="text-lg sm:text-xl font-bold text-purple-200">Khải Huyền — Tái Sinh Vũ Trụ</h3>
              <p className="text-xs text-gray-400 mt-1">Trời cũ đất cũ qua đi. Hành trình mới bắt đầu ở tầm cao hơn.</p>
            </div>
            <button onClick={onClose} className="p-2 -m-2 text-gray-600 hover:text-gray-300 transition-colors rounded-lg">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 pt-4 space-y-3">
          {/* Warning */}
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
            <p className="text-xs text-amber-300 font-semibold mb-1">⚠️ Hành động không thể hoàn tác</p>
            <p className="text-xs text-gray-400 leading-relaxed break-words">
              Universe <strong className="text-white">"{universeName}"</strong> sẽ được{' '}
              <strong className="text-amber-300">lưu trữ (archived)</strong> — không bị xóa, toàn bộ lịch sử và lore giữ nguyên.
              Universe mới sẽ kế thừa DNA đầy đủ và bắt đầu từ giai đoạn Khai Sinh.
            </p>
          </div>

          {/* DNA preview */}
          <div className="bg-purple-500/5 border border-purple-500/20 rounded-xl p-3">
            <p className="text-xs font-semibold text-purple-300 mb-2">🧬 DNA được kế thừa sang Universe mới</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1 gap-x-3 text-[10px] text-gray-400">
              {['Nhân vật & tính cách', 'Xã hội 7 tầng', 'Quy tắc Viral', 'Công thức sáng tạo', 'Kỹ xảo điện ảnh', 'Lore & Universe memory'].map(d => (
                <div key={d} className="flex flex-col sm:flex-row items-start sm:items-center gap-1">
                  <CheckCircle2 size={9} className="text-purple-400 flex-shrink-0" /> {d}
                </div>
              ))}
            </div>
          </div>

          {/* Form */}
          <div className="space-y-3">
            <div>
              <Tooltip text="Tên của Universe thế hệ mới. Thường thêm 'II', 'Reborn', hoặc định hướng mới." position="right" maxWidth={280}>
                <label className={`${LABEL} cursor-help`}>Tên Universe mới *</label>
              </Tooltip>
              <input className={INPUT} placeholder={`VD: ${universeName || 'Universe'} II — Thế Giới Mới`}
                value={form.new_name} onChange={e => set('new_name', e.target.value)} autoFocus />
            </div>
            <div>
              <Tooltip text="Mô tả định hướng mới. Để trống → tự động ghi nhận nguồn gốc từ Universe cũ." position="right" maxWidth={280}>
                <label className={`${LABEL} cursor-help`}>Mô tả mới (tùy chọn)</label>
              </Tooltip>
              <textarea className={TEXTAREA} rows={2}
                placeholder="Điều gì sẽ khác so với hành trình trước?"
                value={form.new_description} onChange={e => set('new_description', e.target.value)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <Tooltip text="Thể loại content mới. Để trống = giữ nguyên thể loại cũ." position="top">
                  <label className={`${LABEL} cursor-help`}>Thể loại mới</label>
                </Tooltip>
                <input className={INPUT} placeholder="Để trống = giữ nguyên"
                  value={form.new_genre} onChange={e => set('new_genre', e.target.value)} />
              </div>
              <div>
                <Tooltip text="Platform: tiktok, youtube, instagram. Để trống = giữ nguyên." position="top">
                  <label className={`${LABEL} cursor-help`}>Platform mới</label>
                </Tooltip>
                <input className={INPUT} placeholder="tiktok / youtube"
                  value={form.new_platform} onChange={e => set('new_platform', e.target.value)} />
              </div>
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <Tooltip text="Archive Universe cũ và khai sinh Universe mới với DNA kế thừa đầy đủ." position="top" maxWidth={300}>
              <button
                onClick={() => form.new_name.trim() && onRebirth(form)}
                disabled={loading || !form.new_name.trim()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: 'linear-gradient(135deg, #7c3aed, #4c1d95)' }}>
                {loading
                  ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Đang khai sinh...</>
                  : <><Sparkles size={14} /> ✨ Khởi Đầu Lại</>}
              </button>
            </Tooltip>
            <button onClick={onClose} className={BTN_GHOST}>Hủy</button>
          </div>
        </div>
      </motion.div>
    </div>
  )
}

// ─── MAIN PAGE ─────────────────────────────────────────────────────────────────
export default function ArcPage() {
  const [universes, setUniverses]               = useState([])
  const [universeId, setUniverseId]             = useState('')
  const [arcState, setArcState]                 = useState(null)
  const [loading, setLoading]                   = useState(false)
  const [selectedStageKey, setSelectedStageKey] = useState(null)
  const [tab, setTab]                           = useState('timeline')
  const [showCreateSeason, setShowCreateSeason] = useState(false)
  const [showEditSeason, setShowEditSeason]     = useState(null)   // season object | null
  const [showCompleteSeason, setShowCompleteSeason] = useState(false)
  const [showRebirth, setShowRebirth]           = useState(false)
  const [actionLoading, setActionLoading]       = useState(false)
  const [copied, setCopied]                     = useState(false)

  useEffect(() => {
    universeApi.listUniverses().then(r => {
      const list = r.data || []
      setUniverses(list)
      if (list.length > 0 && !universeId) setUniverseId(String(list[0].id))
    }).catch(() => {})
  }, [])

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const r = await arcApi.getState(parseInt(universeId))
      if (!r.data) return
      setArcState(r.data)
      setSelectedStageKey(r.data.macro_arc.current_stage)
    } catch { toast.error('Không thể tải Dòng Thời Gian') }
    finally { setLoading(false) }
  }, [universeId])

  useEffect(() => { load() }, [load])

  const macro           = arcState?.macro_arc
  const activeSeason    = arcState?.active_season
  const allSeasons      = arcState?.all_seasons || []
  const currentUniverse = universes.find(u => String(u.id) === universeId)

  const selectedStage      = macro?.stages?.find(s => s.key === selectedStageKey)
  const isCurrentSelected  = selectedStageKey === macro?.current_stage
  const isAtKhaiHuyen      = macro?.current_stage === 'khai_huyen'

  const handleSaveNotes = async (notes) => {
    setActionLoading(true)
    try {
      await arcApi.updateNotes(parseInt(universeId), { stage_notes: notes })
      toast.success('Đã lưu ghi chú')
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi lưu ghi chú') }
    finally { setActionLoading(false) }
  }

  const handleAdvanceStage = async () => {
    setActionLoading(true)
    try {
      const r = await arcApi.advanceStage(parseInt(universeId), {})
      toast.success(`Đã chuyển sang ${r.data.new_stage_label}!`)
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi chuyển giai đoạn') }
    finally { setActionLoading(false) }
  }

  const handleCreateSeason = async (body) => {
    setActionLoading(true)
    try {
      await arcApi.createSeason(parseInt(universeId), body)
      toast.success('Đã tạo Season mới')
      setShowCreateSeason(false)
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi tạo season') }
    finally { setActionLoading(false) }
  }

  const handleEditSeason = async (seasonId, body) => {
    setActionLoading(true)
    try {
      await arcApi.updateSeason(parseInt(universeId), seasonId, body)
      toast.success('Đã cập nhật Season')
      setShowEditSeason(null)
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi cập nhật season') }
    finally { setActionLoading(false) }
  }

  const handleCompleteSeason = async (resolution) => {
    setActionLoading(true)
    try {
      await arcApi.completeSeason(parseInt(universeId), { resolution })
      toast.success('Season đã kết thúc')
      setShowCompleteSeason(false)
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi kết thúc season') }
    finally { setActionLoading(false) }
  }

  const handleRebirth = async (body) => {
    setActionLoading(true)
    try {
      const r = await arcApi.rebirth(parseInt(universeId), body)
      const newId = r.data?.new_universe?.id
      toast.success(`Universe mới "${body.new_name}" đã được khai sinh! 🌱`, { duration: 5000 })
      setShowRebirth(false)
      const list = (await universeApi.listUniverses()).data || []
      setUniverses(list)
      if (newId) setUniverseId(String(newId))
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi Rebirth') }
    finally { setActionLoading(false) }
  }

  const handleCopyPreview = () => {
    const text = arcState?.stage_block_preview
    if (!text) return
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      toast.success('Đã copy Orchestrator block vào clipboard')
      setTimeout(() => setCopied(false), 2500)
    }).catch(() => toast.error('Không thể copy — thử thủ công'))
  }

  const INNER_TABS = [
    { key: 'timeline', label: 'Dòng Thời Gian',      icon: GitBranch, tooltip: '6 giai đoạn MacroArc — xem và quản lý hành trình vũ trụ từ Khai Sinh → Khải Huyền' },
    { key: 'seasons',  label: 'Seasons',               icon: BookOpen,  tooltip: 'Quản lý SeasonArc — câu chuyện theo mùa 30–50 tập, mỗi mùa có 1 boss conflict rõ ràng' },
    { key: 'preview',  label: 'Orchestrator Block',    icon: Eye,       tooltip: 'Xem đoạn text THỰC TẾ được inject vào User Message của Orchestrator trước khi sinh kịch bản' },
  ]

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-gray-950">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between px-3 sm:px-6 py-2.5 sm:py-4 border-b border-gray-800 flex-shrink-0 gap-2 sm:gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center flex-shrink-0">
            <GitBranch size={18} className="text-violet-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-white leading-tight truncate">Dòng Thời Gian</h1>
            <p className="hidden sm:block text-xs text-gray-500 mt-0.5">MacroArc (6 giai đoạn Biblical) + SeasonArc — tầng thứ 1 của Orchestrator</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3">
          {/* Rebirth button — glowing, only visible at khai_huyen */}
          {isAtKhaiHuyen && (
            <Tooltip text="Universe đã hoàn thành Khải Huyền. Archive và khai sinh Universe mới kế thừa toàn bộ DNA." position="bottom" maxWidth={300}>
              <button onClick={() => setShowRebirth(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-xl text-xs min-h-[40px] sm:min-h-[44px] font-semibold text-purple-300 border border-purple-500/50 hover:bg-purple-500/15 transition-all flex-shrink-0"
                style={{ animation: 'pulse 2s cubic-bezier(0.4,0,0.6,1) infinite' }}>
                <Sparkles size={12} /> ✨ Khởi Đầu Lại
              </button>
            </Tooltip>
          )}
          <Tooltip text="Chọn vũ trụ để xem dòng thời gian của nó." position="bottom" maxWidth={200} className="flex-1 sm:flex-none min-w-0">
            <select className={`${SELECT} w-full sm:max-w-[200px]`} value={universeId} onChange={e => setUniverseId(e.target.value)}>
              <option value="" style={{ background: '#030712' }}>Chọn vũ trụ...</option>
              {universes.map(u => <option key={u.id} value={u.id} style={{ background: '#030712' }}>{u.name}</option>)}
            </select>
          </Tooltip>
          <Tooltip text="Tải lại dữ liệu Dòng Thời Gian." position="bottom">
            <button onClick={load} disabled={loading} className={`${BTN_GHOST} p-2 flex-shrink-0`}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>
      </div>

      {!universeId ? (
        <div className="flex-1 flex items-center justify-center text-gray-500">
          <div className="text-center">
            <GitBranch size={48} className="mx-auto mb-4 opacity-30" />
            <p className="text-sm">Chọn một vũ trụ để xem Dòng Thời Gian</p>
          </div>
        </div>
      ) : loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="animate-spin w-8 h-8 border-2 border-violet-500/30 border-t-violet-500 rounded-full" />
        </div>
      ) : arcState ? (
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-6">
        <div className="space-y-4 2xl:max-w-[1600px] 2xl:mx-auto">
          {/* Universe summary */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm text-gray-500">
            <span className="text-gray-200 font-semibold break-words">{arcState.universe_name}</span>
            <span>·</span>
            <Tooltip text="Tổng số tập đã phát hành của Universe này." position="bottom">
              <span className="cursor-help">{arcState.episode_count} tập</span>
            </Tooltip>
            {macro && (
              <>
                <span>·</span>
                <Tooltip text={`Giai đoạn ${macro.stage_index}/6 trong cung bậc Biblical arc.`} position="bottom" maxWidth={240}>
                  <span className={`font-semibold cursor-help ${getCfg(macro.current_stage).text}`}>
                    {getCfg(macro.current_stage).emoji} {macro.stage_label}
                  </span>
                </Tooltip>
                <span>·</span>
                <Tooltip text="Tiến độ trong giai đoạn hiện tại — tính theo số tập." position="bottom">
                  <span className="cursor-help">{Math.round((macro.stage_progress || 0) * 100)}% tiến độ</span>
                </Tooltip>
              </>
            )}
          </div>

          {/* Overall arc progress bar */}
          {asArray(macro?.stages).length > 0 && (
            <OverallArcBar
              stages={asArray(macro.stages)}
              currentStage={macro.current_stage}
              stageProgress={macro.stage_progress}
            />
          )}

          {/* Tabs */}
          <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-0.5">
            {INNER_TABS.map(({ key, label, icon: Icon, tooltip }) => (
              <Tooltip key={key} text={tooltip} position="bottom" maxWidth={280}>
                <button onClick={() => setTab(key)}
                  className={`text-xs px-3 py-1.5 rounded-xl font-medium flex items-center gap-1.5 transition-colors min-h-[40px] flex-shrink-0 whitespace-nowrap ${
                    tab === key ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white' : BTN_GHOST
                  }`}>
                  <Icon size={12} /> {label}
                </button>
              </Tooltip>
            ))}
          </div>

          {/* ── Tab: Timeline ── */}
          {tab === 'timeline' && macro && (
            <div className="space-y-3">
              <StageTimeline
                stages={asArray(macro.stages)}
                currentStage={macro.current_stage}
                onSelectStage={setSelectedStageKey}
                selectedStage={selectedStageKey}
              />
              <AnimatePresence mode="wait">
                {selectedStage && (
                  <motion.div key={selectedStage.key}
                    initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                    <StageDetail
                      stage={selectedStage}
                      isCurrent={isCurrentSelected}
                      progress={macro.stage_progress}
                      stageStartedEp={macro.stage_started_ep}
                      episodeCount={arcState.episode_count}
                      stageNotes={macro.stage_notes}
                      onSaveNotes={handleSaveNotes}
                      onAdvance={handleAdvanceStage}
                      loading={actionLoading}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* ── Tab: Seasons ── */}
          {tab === 'seasons' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    {allSeasons.length} Season{allSeasons.length !== 1 ? 's' : ''}
                  </h2>
                  {activeSeason && !activeSeason.is_complete && (
                    <p className="text-xs text-gray-500 mt-0.5 break-words">
                      Đang chạy: S{activeSeason.season_number} — {activeSeason.title}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  {activeSeason && !activeSeason.is_complete && (
                    <Tooltip text="Kết thúc Season đang chạy — cần điền resolution của boss conflict. Không thể hoàn tác." position="bottom" maxWidth={280}>
                      <button onClick={() => setShowCompleteSeason(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs min-h-[40px] sm:min-h-[44px] text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/10 transition-all">
                        <Flag size={12} /> Kết thúc S{activeSeason.season_number}
                      </button>
                    </Tooltip>
                  )}
                  <Tooltip text="Tạo Season mới — mỗi Season kéo dài 30–50 tập với 1 boss conflict cụ thể để vượt qua." position="bottom" maxWidth={280}>
                    <button onClick={() => setShowCreateSeason(true)} className={`${BTN_PRIMARY} text-xs`}>
                      <Plus size={12} /> Season mới
                    </button>
                  </Tooltip>
                </div>
              </div>
              {allSeasons.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <BookOpen size={40} className="mx-auto mb-3 opacity-30" />
                  <p className="text-sm">Chưa có Season nào. Bắt đầu Season 1!</p>
                  <p className="text-xs mt-1 text-gray-600">Mỗi Season kéo dài 30–50 tập, có 1 boss conflict rõ ràng cần vượt qua.</p>
                  <button onClick={() => setShowCreateSeason(true)} className={`mt-4 ${BTN_PRIMARY}`}>
                    <Plus size={14} /> Tạo Season 1
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {[...allSeasons].reverse().map(s => (
                    <SeasonCard key={s.id} season={s} isActive={s.id === activeSeason?.id}
                      onEdit={setShowEditSeason} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Tab: Orchestrator Block Preview ── */}
          {tab === 'preview' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-gray-500 min-w-0">
                  <Shield size={12} className="flex-shrink-0" />
                  <span>Đoạn text THỰC TẾ được inject vào Orchestrator trước khi sinh kịch bản (preview 600 ký tự)</span>
                </div>
                <Tooltip text="Copy toàn bộ Arc Block vào clipboard để dán vào prompt thủ công nếu cần." position="left" maxWidth={240}>
                  <button onClick={handleCopyPreview}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs border transition-all flex-shrink-0 min-h-[40px] sm:min-h-[44px] ${
                      copied ? 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10' : BTN_GHOST
                    }`}>
                    {copied ? <ClipboardCheck size={12} /> : <Clipboard size={12} />}
                    {copied ? 'Đã copy!' : 'Copy'}
                  </button>
                </Tooltip>
              </div>
              <pre className="bg-gray-900 border border-gray-800 rounded-xl p-3 sm:p-4 md:p-5 text-xs text-green-300 font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto max-h-[500px] overflow-y-auto">
                {arcState.stage_block_preview}
                {'\n\n[... full block injected to Orchestrator on generation]'}
              </pre>
              <p className="text-[10px] text-gray-600 text-right">{arcState.stage_block_preview?.length || 0} ký tự (preview)</p>
            </div>
          )}
        </div>
        </div>
      ) : null}

      {/* Modals */}
      <AnimatePresence>
        {showCreateSeason && (
          <CreateSeasonModal onClose={() => setShowCreateSeason(false)} onCreate={handleCreateSeason} loading={actionLoading} />
        )}
        {showEditSeason && (
          <EditSeasonModal season={showEditSeason} onClose={() => setShowEditSeason(null)} onSave={handleEditSeason} loading={actionLoading} />
        )}
        {showCompleteSeason && (
          <CompleteSeasonModal season={activeSeason} onClose={() => setShowCompleteSeason(false)} onComplete={handleCompleteSeason} loading={actionLoading} />
        )}
        {showRebirth && (
          <RebirthModal universeName={currentUniverse?.name || arcState?.universe_name} onClose={() => setShowRebirth(false)} onRebirth={handleRebirth} loading={actionLoading} />
        )}
      </AnimatePresence>
    </div>
  )
}



