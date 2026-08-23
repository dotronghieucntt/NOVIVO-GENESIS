/**
 * Kỹ Xảo — Cinematic Technique Library (Module 6)
 *
 * Two sub-layers:
 *   Tầng A (ke_chuyen): Storytelling techniques — the Agent uses these when writing scenes
 *   Tầng B (hau_ky):   Post-production techniques — FFmpeg commands & staff instructions
 *
 * Right-panel — 3 tabs:
 *   1. AI Nhập  (Bot)        — free-text → AI parse → draft → confirm → save
 *   2. Layer 6 Test (Flask)  — simulate what Layer 6 block Orchestrator builds
 *   3. Tạo Thủ Công (Plus)  — admin form, all fields, no AI parse
 *
 * Backend endpoints (all real, 0 demo stubs):
 *   GET  /technique/              list
 *   POST /technique/              create (admin)
 *   GET  /technique/stats         stats
 *   GET  /technique/{id}          get
 *   PATCH /technique/{id}         update
 *   DELETE /technique/{id}        soft-delete
 *   POST /technique/{id}/result   record performance
 *   POST /technique/chatbot/parse AI parse
 *   POST /technique/chatbot/confirm save draft
 *   POST /technique/query         Layer-6 query preview (returns { block, techniques })
 *   POST /technique/reindex       rebuild ChromaDB
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Film, Trash2, RefreshCw, Send, Edit2, X, Check,
  ChevronDown, ChevronRight, Zap, Link, Code, Mic, Palette, Type,
  Search, RotateCcw, TrendingUp, AlertTriangle, Bot,
  Plus, FlaskConical, Copy, PlusCircle, ToggleLeft, ToggleRight,
  Layers, Target, Filter, Hash, Clock, Activity,
  EyeOff, Eye, Timer, Scissors, Sparkles, ArrowUpDown,
  Globe, Circle, Settings,
} from 'lucide-react'
import { techniqueApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import ReactMarkdown from 'react-markdown'
import { asArray, normalizeTextDeep } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, TEXTAREA, SELECT, BTN_PRIMARY, BTN_GHOST, BTN_AMBER, ICON_BTN, LABEL } from '@/lib/uiTokens'

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xóa', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-4 sm:p-6 w-full max-w-sm shadow-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3 mb-2 sm:mb-4 md:mb-5">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Constants ─────────────────────────────────────────────────────────────────
const TANG_CONFIG = {
  ke_chuyen: { label: 'Kể chuyện (A)',  color: 'text-violet-400 bg-violet-500/10 border-violet-500/20', dot: 'bg-violet-400', desc: 'Kỹ thuật kể chuyện — AI dùng khi viết cảnh quay và cấu trúc nội dung' },
  hau_ky:    { label: 'Hậu kỳ (B)',     color: 'text-purple-400 bg-purple-500/10 border-purple-500/20', dot: 'bg-purple-400', desc: 'Kỹ thuật hậu kỳ — FFmpeg, dựng phim, hướng dẫn editor kỹ thuật' },
}
const NHOM_CONFIG = {
  slow_reveal:         { label: 'Slow Reveal',    icon: EyeOff,   color: 'text-blue-400',   desc: 'Tiết lộ thông tin từ từ, tạo tension tích lũy — che giấu để rồi mở ra đúng lúc' },
  false_ending:        { label: 'False Ending',   icon: Zap,      color: 'text-orange-400', desc: 'Kết thúc giả — đỉnh điểm không thật, twist thật đến sau khi khán giả đã hạ phòng thủ' },
  pov_shift:           { label: 'POV Shift',      icon: Eye,      color: 'text-yellow-400', desc: 'Chuyển góc nhìn đột ngột — khiến khán giả nhìn lại tình huống từ góc hoàn toàn khác' },
  time_compression:    { label: 'Time Compress',  icon: Timer,    color: 'text-green-400',  desc: 'Nén thời gian — timelapse, before/after, jump cut có chủ ý, ellipsis cảm xúc' },
  contrast_cut:        { label: 'Contrast Cut',   icon: Scissors, color: 'text-red-400',    desc: 'Cắt cảnh tương phản — trước/sau, giàu/nghèo, sáng/tối, shock bằng đối lập' },
  callback:            { label: 'Callback',       icon: Link,     color: 'text-pink-400',   desc: 'Nhắc lại chi tiết cũ ở thời điểm bất ngờ — tạo vòng khép kín, cảm giác hoàn chỉnh' },
  cliffhanger_noi_tap: { label: 'Cliffhanger',   icon: Zap,      color: 'text-red-500',    desc: 'Kết thúc lửng — buộc khán giả click xem tiếp, tạo FOMO nội dung' },
  chuyen_canh:         { label: 'Chuyển cảnh',   icon: Film,    color: 'text-indigo-400', desc: 'Kỹ thuật chuyển cảnh mượt mà: match cut, whip pan, dissolve' },
  am_thanh:            { label: 'Âm thanh',      icon: Mic,     color: 'text-cyan-400',   desc: 'Thiết kế âm thanh: im lặng đột ngột, sound effect, music drop' },
  mau_sac:             { label: 'Màu sắc',       icon: Palette, color: 'text-rose-400',   desc: 'Color grading, LUT, tông màu nhân vật theo cảm xúc' },
  chu_do_hoa:          { label: 'Chữ & đồ họa', icon: Type,    color: 'text-amber-400',   desc: 'Subtitle động, motion graphic, callout text theo nhịp' },
}

const normalizeTechniqueData = (value) => normalizeTextDeep(value)

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function SkeletonCard() {
  return (
    <div className="rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5 animate-pulse space-y-2 sm:space-y-3 md:space-y-4">
      <div className="flex gap-2 sm:gap-3 md:gap-4">
        <div className="h-5 w-24 bg-gray-800 rounded-full" />
        <div className="h-5 w-20 bg-gray-800 rounded-full" />
      </div>
      <div className="h-4 w-2/3 bg-gray-800 rounded-lg" />
      <div className="h-3 w-full bg-gray-800 rounded-lg" />
    </div>
  )
}

// ─── TechniqueCard ─────────────────────────────────────────────────────────────
function TechniqueCard({ technique, allTechniques, onDelete, onEdit, onRecordResult, isAdmin }) {
  const [expanded, setExpanded] = useState(false)
  const [copiedCmd, setCopiedCmd] = useState(null)
  const tangCfg  = TANG_CONFIG[technique.tang]  || TANG_CONFIG.ke_chuyen
  const nhomCfg  = NHOM_CONFIG[technique.nhom]  || {}
  const NhomIcon = nhomCfg.icon || Film

  const triggeredTechs = (technique.triggers_hau_ky || [])
    .map(name => allTechniques.find(t => t.name === name))
    .filter(Boolean)

  const usedEntries = (technique.episodes_used || []).filter(e => e.episode_id || e.date).slice(-5).reverse()

  const copyFfmpeg = (cmd, key) => {
    navigator.clipboard.writeText(cmd)
    setCopiedCmd(key)
    setTimeout(() => setCopiedCmd(p => (p === key ? null : p)), 2000)
    toast.success('Đã copy lệnh FFmpeg!')
  }

  return (
    <motion.div layout className="rounded-xl border border-gray-800 bg-gray-900/60 p-3 sm:p-4 md:p-5 hover:border-gray-700 transition-colors">
      <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap mb-1.5">
            <Tooltip text={tangCfg.desc} position="right" maxWidth={240}>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${tangCfg.color}`}>
                {tangCfg.label}
              </span>
            </Tooltip>
            <Tooltip text={nhomCfg.desc || nhomCfg.label || technique.nhom} position="right" maxWidth={220}>
              <span className={`text-xs inline-flex items-center gap-1 cursor-default whitespace-nowrap ${nhomCfg.color || 'text-gray-400'}`}>
                <NhomIcon size={11} className="flex-shrink-0" /> {nhomCfg.label || technique.nhom}
              </span>
            </Tooltip>
            {technique.use_count > 0 && (
              <Tooltip text={`Đã được sử dụng ${technique.use_count} lần trong các tập thực tế.`} position="right" maxWidth={200}>
                <span className="text-xs text-gray-500 cursor-default whitespace-nowrap">{technique.use_count}×</span>
              </Tooltip>
            )}
            {technique.actual_retention_delta != null && (
              <Tooltip text="Trung bình delta retention thực tế từ tất cả lần sử dụng. Dương = tăng retention." position="right" maxWidth={260}>
                <span className={`text-xs font-semibold cursor-default whitespace-nowrap ${technique.actual_retention_delta >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {technique.actual_retention_delta >= 0 ? '+' : ''}{(technique.actual_retention_delta * 100).toFixed(0)}% ret
                </span>
              </Tooltip>
            )}
            {technique.universe_id == null && (
              <Tooltip text="Kỹ xảo toàn cục — áp dụng cho tất cả vũ trụ nội dung" position="right">
                <span className="text-xs text-violet-400/70 cursor-default inline-flex items-center gap-1">
                  <Globe size={11} /> Toàn cục
                </span>
              </Tooltip>
            )}
            {technique.is_active === false && (
              <Tooltip text="Kỹ xảo đang bị tắt — AI sẽ không sử dụng" position="right">
                <span className="text-xs text-gray-600 cursor-default inline-flex items-center gap-1">
                  <Circle size={8} fill="currentColor" className="text-gray-600" /> Tắt
                </span>
              </Tooltip>
            )}
          </div>
          <h3 className="font-bold text-gray-200 text-sm leading-snug break-words">{technique.name}</h3>
          <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">{technique.co_che}</p>
        </div>
        <div className="flex gap-1 flex-shrink-0">
          <Tooltip text={expanded ? 'Thu gọn chi tiết' : 'Xem chi tiết cơ chế, cảm xúc, FFmpeg, và hậu kỳ liên kết'} position="left" maxWidth={240}>
            <button onClick={() => setExpanded(p => !p)} className={ICON_BTN}>
              {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          </Tooltip>
          {isAdmin && (
            <>
              <Tooltip text="Nhập kết quả retention thực tế sau khi sử dụng kỹ xảo này. Hệ thống tính rolling average tự động." position="left" maxWidth={260}>
                <button onClick={() => onRecordResult(technique)} className={ICON_BTN}>
                  <TrendingUp size={12} className="text-yellow-400" />
                </button>
              </Tooltip>
              <Tooltip text="Chỉnh sửa toàn bộ thông tin kỹ xảo: tầng, nhóm, cơ chế, FFmpeg, kết hợp, trạng thái" position="left" maxWidth={280}>
                <button onClick={() => onEdit(technique)} className={ICON_BTN}><Edit2 size={12} /></button>
              </Tooltip>
              <Tooltip text="Xóa kỹ xảo khỏi thư viện (soft delete)" position="left">
                <button onClick={() => onDelete(technique.id)} className={ICON_BTN + ' hover:text-red-400'}>
                  <Trash2 size={12} />
                </button>
              </Tooltip>
            </>
          )}
        </div>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden">
            <div className="mt-3 pt-3 border-t border-gray-800 flex flex-col gap-2.5 text-xs">
              {technique.cam_xuc && (
                <div>
                  <Tooltip text="Loại cảm xúc kỹ xảo này tạo ra trong khán giả" position="right" maxWidth={200}>
                    <span className="text-gray-500 font-semibold cursor-default">Cảm xúc tạo ra: </span>
                  </Tooltip>
                  <span className="text-violet-300">{technique.cam_xuc}</span>
                </div>
              )}
              {technique.khi_nao_dung && (
                <div>
                  <span className="text-gray-500 font-semibold">Khi nào dùng: </span>
                  <span className="text-gray-300">{technique.khi_nao_dung}</span>
                </div>
              )}
              {asArray(technique.ket_hop_tot_voi).length > 0 && (
                <div className="flex items-start gap-1.5">
                  <span className="text-gray-500 font-semibold flex-shrink-0">Kết hợp tốt: </span>
                  <div className="flex flex-wrap gap-1">
                    {asArray(technique.ket_hop_tot_voi).map(n => (
                      <Tooltip key={n} text={`Kết hợp hiệu quả với "${n}"`} position="top" maxWidth={180}>
                        <span className="text-xs px-1.5 py-0.5 rounded-lg bg-violet-500/10 text-violet-400 cursor-default break-words">{n}</span>
                      </Tooltip>
                    ))}
                  </div>
                </div>
              )}
              {asArray(technique.khong_dung_voi).length > 0 && (
                <div className="flex items-start gap-1.5">
                  <span className="text-gray-500 font-semibold flex-shrink-0">Tránh dùng khi: </span>
                  <div className="flex flex-wrap gap-1">
                    {asArray(technique.khong_dung_voi).map(n => (
                      <span key={n} className="text-xs px-1.5 py-0.5 rounded-lg bg-red-500/10 text-red-400 break-words">{n}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* A→B auto-triggers */}
              {triggeredTechs.length > 0 && (
                <div className="mt-1 pt-2 border-t border-purple-500/20">
                  <Tooltip text="Các kỹ xảo hậu kỳ (Tầng B) sẽ tự động được gợi ý khi áp dụng kỹ xảo kể chuyện (Tầng A) này" position="top" maxWidth={280}>
                    <p className="text-purple-400 font-semibold mb-1.5 flex items-center gap-1 cursor-default">
                      <Link size={11} /> Hậu kỳ tự kích hoạt (Tầng B):
                    </p>
                  </Tooltip>
                  {triggeredTechs.map(h => {
                    const hNhomCfg = NHOM_CONFIG[h.nhom] || {}
                    const HIcon = hNhomCfg.icon || Film
                    return (
                      <div key={h.id} className="ml-2 mb-1.5 p-3 rounded-lg bg-purple-500/5 border border-purple-500/20">
                        <p className="font-semibold text-purple-300 flex items-center flex-wrap gap-1.5">
                          <HIcon size={11} className={hNhomCfg.color || 'text-gray-400'} />
                          <span className="break-words">{h.name}</span>
                          <span className="text-xs text-gray-500">({hNhomCfg.label || h.nhom})</span>
                        </p>
                        <p className="text-gray-400 mt-0.5">{h.co_che}</p>
                        {h.ffmpeg_command && (
                          <div className="mt-1.5 bg-gray-900 rounded px-2 py-1.5 flex items-center gap-1.5">
                            <Code size={10} className="text-cyan-500 flex-shrink-0" />
                            <code className="font-mono text-xs text-cyan-400 flex-1 min-w-0 truncate">{h.ffmpeg_command}</code>
                            <Tooltip text="Copy lệnh FFmpeg vào clipboard" position="left">
                              <button
                                onClick={() => copyFfmpeg(h.ffmpeg_command, `trigger-${h.id}`)}
                                className="p-1.5 rounded text-gray-600 hover:text-cyan-400 transition-colors flex-shrink-0">
                                {copiedCmd === `trigger-${h.id}` ? <Check size={10} className="text-green-400" /> : <Copy size={10} />}
                              </button>
                            </Tooltip>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {/* FFmpeg (hau_ky direct display) */}
              {technique.ffmpeg_command && triggeredTechs.length === 0 && (
                <div>
                  <Tooltip text="Lệnh FFmpeg tương ứng cho kỹ thuật hậu kỳ này — dán trực tiếp vào terminal" position="top" maxWidth={260}>
                    <span className="text-gray-500 font-semibold cursor-default flex items-center gap-1 mb-1">
                      <Code size={11} /> FFmpeg:
                    </span>
                  </Tooltip>
                  <div className="bg-gray-900 rounded-lg px-3 py-2 flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
                    <code className="text-cyan-400 text-xs font-mono flex-1 min-w-0 break-all">
                      {technique.ffmpeg_command}
                    </code>
                    <Tooltip text="Copy lệnh FFmpeg vào clipboard" position="left">
                      <button
                        onClick={() => copyFfmpeg(technique.ffmpeg_command, `direct-${technique.id}`)}
                        className="p-2 rounded text-gray-600 hover:text-cyan-400 transition-colors flex-shrink-0">
                        {copiedCmd === `direct-${technique.id}` ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
                      </button>
                    </Tooltip>
                  </div>
                  {technique.ffmpeg_notes && (
                    <p className="text-gray-500 mt-1 leading-relaxed">{technique.ffmpeg_notes}</p>
                  )}
                </div>
              )}

              {/* Comment reaction */}
              {technique.comment_reaction && (
                <div>
                  <span className="text-gray-500 font-semibold">Phản ứng bình luận: </span>
                  <span className={
                    technique.comment_reaction === 'cao' ? 'text-green-400' :
                    technique.comment_reaction === 'thap' ? 'text-red-400' : 'text-yellow-400'
                  }>{technique.comment_reaction}</span>
                </div>
              )}

              {/* Episodes used history */}
              {usedEntries.length > 0 && (
                <div>
                  <span className="text-gray-500 font-semibold flex items-center gap-1 mb-1.5">
                    <Clock size={11} /> {usedEntries.length} kết quả gần nhất
                  </span>
                  <div className="space-y-1">
                    {usedEntries.map((e, i) => (
                      <div key={i} className="flex gap-2 sm:gap-3 md:gap-4 text-xs text-gray-400">
                        <span className="text-gray-600 w-12 flex-shrink-0">Ep #{e.episode_id || '?'}</span>
                        <span className={e.retention_delta >= 0 ? 'text-green-400' : 'text-red-400'}>
                          {e.retention_delta != null ? `${e.retention_delta >= 0 ? '+' : ''}${(e.retention_delta * 100).toFixed(0)}% ret` : '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─── TechniqueBot (AI Chatbot Intake) ─────────────────────────────────────────
const SAMPLE_PROMPTS = [
  'Video đang nhạc vui bỗng dưng im lặng đột ngột, zoom vào mặt nhân vật — rất sốc. Retention tăng 18%.',
  'Cut từ cảnh giàu sang về cảnh nghèo khổ, không lời thoại — chỉ nhạc nền thay đổi. Khán giả bình luận rất nhiều.',
  'Tiết lộ thông tin dần dần qua 5 cảnh, mỗi cảnh chỉ thêm một chi tiết nhỏ — tension cực kỳ tốt.',
  'Kết tập bằng câu hỏi bỏ lửng, không trả lời — buộc xem tập tiếp. Retention tập sau tăng 40%.',
  'Match cut từ cảnh đêm sang cảnh ngày, cùng góc máy — chuyển cảnh mượt như phim điện ảnh.',
  'Fade to black kèm im lặng 1.5 giây trước khi reveal quan trọng — khán giả dừng cuộn rất cao.',
]

function TechniqueBot({ onSaved, universes }) {
  const [msgs, setMsgs] = useState([{
    role: 'ai',
    content: '**Nhập liệu Kỹ Xảo bằng AI**\n\nMô tả kỹ xảo bạn vừa quan sát — từ video hay, phim ngắn, hay thực nghiệm.\n\n**Ví dụ:**\n"Video nó đang nhạc vui bỗng dưng im lặng đột ngột rồi zoom vào mặt nhân vật, cảm giác rất sốc. Retention ở đoạn đó 87%."\n\nAI sẽ phân tích, tạo draft, bạn review và lưu.',
  }])
  const [input,            setInput]            = useState('')
  const [loading,          setLoading]          = useState(false)
  const [draft,            setDraft]            = useState(null)
  const [selectedUniverse, setSelectedUniverse] = useState('')
  const bottomRef = useRef(null)

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs])

  const send = async () => {
    if (!input.trim() || loading) return
    const text = input.trim()
    setInput('')
    setMsgs(p => [...p, { role: 'user', content: text }])
    setLoading(true)
    try {
      const r = await techniqueApi.parse(text)
      const d = normalizeTechniqueData(r.data.draft)
      setDraft(d)
      setMsgs(p => [...p, {
        role: 'ai',
        content: `**Phân tích xong!**\n\n**${d.name}** [${TANG_CONFIG[d.tang]?.label || d.tang} / ${NHOM_CONFIG[d.nhom]?.label || d.nhom}]\n\n*Cơ chế:* ${d.co_che}\n\nXem draft bên dưới, chỉnh sửa nếu cần rồi nhấn **Lưu**.`,
      }])
    } catch (e) {
      setMsgs(p => [...p, { role: 'ai', content: `**Lỗi phân tích:** ${e?.response?.data?.detail || e.message}\n\nThử mô tả rõ hơn.` }])
    } finally { setLoading(false) }
  }

  const confirmDraft = async () => {
    try {
      await techniqueApi.confirm(normalizeTechniqueData(draft), selectedUniverse ? parseInt(selectedUniverse) : null)
      toast.success('Đã lưu kỹ xảo vào kho!')
      setDraft(null)
      setMsgs(p => [...p, {
        role: 'ai',
        content: '**Đã lưu kỹ xảo vào Kỹ Xảo Library.**\n\nAI sẽ tự động inject vào Layer 6 khi viết cảnh phù hợp.',
      }])
      onSaved()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi lưu kỹ xảo') }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto flex flex-col gap-3 p-3 sm:p-4 md:p-5 min-h-0">
        {msgs.map((m, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            className={`flex gap-2 sm:gap-3 md:gap-4 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold mt-0.5
              ${m.role === 'user' ? 'bg-amber-500/30 text-amber-300' : 'bg-violet-500/20 text-violet-300'}`}>
              {m.role === 'user' ? 'M' : <Bot size={11} />}
            </div>
            <div className={`max-w-[82%] min-w-0 rounded-2xl px-3 py-2 text-xs leading-relaxed break-words
              ${m.role === 'user' ? 'bg-amber-500/15 rounded-tr-sm' : 'bg-gray-800/60 rounded-tl-sm'}`}>
              <ReactMarkdown components={{
                p:      ({ children }) => <span className="block mb-1 last:mb-0">{children}</span>,
                strong: ({ children }) => <strong className="text-violet-400">{children}</strong>,
                em:     ({ children }) => <em className="text-gray-400">{children}</em>,
              }}>{m.content}</ReactMarkdown>
            </div>
          </motion.div>
        ))}
        {loading && (
          <div className="flex gap-2 sm:gap-3 md:gap-4">
            <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center">
              <Bot size={11} className="text-violet-300" />
            </div>
            <div className="bg-gray-800/60 rounded-2xl rounded-tl-sm px-3 py-2 text-xs text-gray-500 animate-pulse">
              Đang phân tích kỹ xảo…
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Draft review */}
      <AnimatePresence>
        {draft && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="border-t border-purple-500/20 bg-purple-500/5 overflow-hidden flex-shrink-0">
            <div className="p-3">
              <p className="text-xs font-bold text-purple-300 mb-2 flex items-center gap-1">
                <Zap size={12} /> Draft AI — Chỉnh sửa trước khi lưu
              </p>
              <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 mb-3 max-h-56 overflow-y-auto pr-1">
                <div>
                  <label className={LABEL}>Tên kỹ xảo</label>
                  <input className={INPUT + ' text-xs py-1.5'} value={draft.name || ''}
                    onChange={e => setDraft(p => ({ ...p, name: e.target.value }))} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                  <div className="flex-1">
                    <label className={LABEL}>Tầng</label>
                    <select className={SELECT + ' text-xs py-1.5'} value={draft.tang || 'ke_chuyen'}
                      onChange={e => setDraft(p => ({ ...p, tang: e.target.value }))}>
                      <option value="ke_chuyen">A — Kể chuyện</option>
                      <option value="hau_ky">B — Hậu kỳ</option>
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className={LABEL}>Nhóm</label>
                    <select className={SELECT + ' text-xs py-1.5'} value={draft.nhom || 'slow_reveal'}
                      onChange={e => setDraft(p => ({ ...p, nhom: e.target.value }))}>
                      {Object.entries(NHOM_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className={LABEL}>Cơ chế</label>
                  <textarea className={TEXTAREA + ' text-xs'} rows={2} value={draft.co_che || ''}
                    onChange={e => setDraft(p => ({ ...p, co_che: e.target.value }))} />
                </div>
                {Object.entries(draft).filter(([k]) => !['name','tang','nhom','co_che'].includes(k)).map(([k, v]) =>
                  v != null && v !== '' && (
                    <div key={k} className="flex gap-2 sm:gap-3 md:gap-4 text-xs">
                      <span className="text-gray-500 w-28 flex-shrink-0">{k}:</span>
                      <span className="text-gray-300 min-w-0 flex-1 break-words">{Array.isArray(v) ? v.join(', ') : String(v)}</span>
                    </div>
                  )
                )}
              </div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
                <Tooltip text="Gán kỹ xảo vào vũ trụ cụ thể. Để trống = toàn cục (áp dụng cho tất cả)." position="top" maxWidth={240} className="w-full sm:flex-1">
                  <select className={SELECT + ' text-xs flex-1 py-1.5'} value={selectedUniverse}
                    onChange={e => setSelectedUniverse(e.target.value)}>
                    <option value="">Toàn cầu</option>
                    {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </Tooltip>
                <Tooltip text="Xác nhận và lưu kỹ xảo — AI dùng ngay trong Layer 6" position="top">
                  <button onClick={confirmDraft} className={BTN_PRIMARY + ' text-xs px-3 py-1.5 flex-shrink-0'}>
                    <Check size={12} /> Lưu
                  </button>
                </Tooltip>
                <Tooltip text="Hủy draft, nhập lại mô tả khác" position="top">
                  <button onClick={() => setDraft(null)} className={BTN_GHOST + ' text-xs px-2 py-1.5'}>
                    <X size={12} />
                  </button>
                </Tooltip>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sample prompts */}
      {msgs.length <= 2 && !draft && (
        <div className="px-3 pt-2 pb-2 flex-shrink-0 border-t border-gray-900/80 max-[620px]:hidden [@media(max-height:760px)]:hidden">
          <p className="text-xs text-gray-600 mb-2 flex items-center gap-1">
            <Sparkles size={10} /> Thử nhanh (click để điền):
          </p>
          <div className="flex gap-2 overflow-x-auto overflow-y-hidden pb-1 pr-1 scrollbar-thin">
            {SAMPLE_PROMPTS.map((p, i) => (
              <button key={i} onClick={() => setInput(p)}
                className="h-10 max-w-[230px] flex-shrink-0 truncate rounded-lg border border-gray-800 bg-gray-900/60 px-2.5 text-left text-xs leading-none text-gray-500 transition-colors hover:border-violet-500/30 hover:bg-gray-800/70 hover:text-gray-200">
                {p}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <div className="border-t border-gray-800 bg-gray-950 px-3 pt-3 pb-6 lg:pb-7 flex gap-2 flex-shrink-0 shadow-[0_-18px_30px_rgba(0,0,0,0.35)]">
        <textarea
          className={TEXTAREA + ' text-xs flex-1 min-h-[44px] max-h-[88px]'}
          rows={2}
          placeholder="Mô tả kỹ xảo bạn vừa quan sát…"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
        />
        <Tooltip text="Gửi mô tả để AI phân tích và tạo draft (Enter để gửi nhanh)" position="left" maxWidth={200}>
          <button
            onClick={send}
            disabled={loading || !input.trim()}
            className="h-[44px] w-[44px] self-end flex-shrink-0 inline-flex items-center justify-center rounded-xl border border-violet-500/25 bg-violet-600/15 text-violet-300 hover:bg-violet-600/25 hover:text-white transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
            aria-label="Gửi mô tả kỹ xảo"
          >
            <Send size={14} />
          </button>
        </Tooltip>
      </div>
    </div>
  )
}

// ─── Query Simulator ──────────────────────────────────────────────────────────
function QuerySimulator({ universes }) {
  const [universeId,   setUniverseId]   = useState('')
  const [tang,         setTang]         = useState('')
  const [nhom,         setNhom]         = useState('')
  const [hint,         setHint]         = useState('')
  const [sceneContext, setSceneContext] = useState('')
  const [topK,         setTopK]         = useState(3)
  const [result,       setResult]       = useState(null)
  const [loading,      setLoading]      = useState(false)
  const [copied,       setCopied]       = useState(false)

  const run = async () => {
    setLoading(true)
    setResult(null)
    try {
      const r = await techniqueApi.query({
        universe_id:   universeId   ? parseInt(universeId) : null,
        tang:          tang         || null,
        nhom:          nhom         || null,
        hint:          hint         || null,
        scene_context: sceneContext || null,
        top_k:         topK,
      })
      setResult(normalizeTechniqueData(r.data))
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi query simulation')
    } finally { setLoading(false) }
  }

  const copyBlock = () => {
    if (!result?.block) return
    navigator.clipboard.writeText(result.block)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
    toast.success('Đã copy Layer 6 block!')
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3 sm:p-4 md:p-5 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
      <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-xl p-3 flex-shrink-0">
        <p className="text-xs text-cyan-300 font-semibold flex items-center gap-1.5 mb-1">
          <FlaskConical size={12} /> Mô phỏng Layer 6 — Orchestrator Query
        </p>
        <p className="text-xs text-gray-500 leading-relaxed">
          Nhập ngữ cảnh cảnh quay, Xem AI sẽ chọn kỹ xảo nào và inject vào Layer 6 prompt. Dùng để kiểm tra chiến lược kỹ xảo trước khi sản xuất.
        </p>
      </div>

      <div className="space-y-3">
        <div>
          <label className={LABEL + ' flex items-center gap-1'}>
            <Layers size={10} /> Vũ trụ nội dung
            <Tooltip text="Lọc theo vũ trụ. Kỹ xảo toàn cục luôn được bao gồm." position="right" maxWidth={220}>
              <span className="text-gray-600 cursor-help ml-1">(?)</span>
            </Tooltip>
          </label>
          <select className={SELECT + ' text-xs py-1.5'} value={universeId} onChange={e => setUniverseId(e.target.value)}>
            <option value="">Tất cả vũ trụ</option>
            {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              <Film size={10} /> Tầng
              <Tooltip text="Lọc theo tầng: A=kể chuyện, B=hậu kỳ. Để trống = cả hai." position="right" maxWidth={220}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <select className={SELECT + ' text-xs py-1.5'} value={tang} onChange={e => setTang(e.target.value)}>
              <option value="">Cả hai</option>
              <option value="ke_chuyen">A — Kể chuyện</option>
              <option value="hau_ky">B — Hậu kỳ</option>
            </select>
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              <Hash size={10} /> Nhóm
              <Tooltip text="Lọc theo nhóm kỹ thuật cụ thể." position="right" maxWidth={200}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <select className={SELECT + ' text-xs py-1.5'} value={nhom} onChange={e => setNhom(e.target.value)}>
              <option value="">Tất cả nhóm</option>
              {Object.entries(NHOM_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className={LABEL + ' flex items-center gap-1'}>
            <Target size={10} /> Hint — mô tả ngữ cảnh tập phim
            <Tooltip text="Mô tả chủ đề, tone, kịch bản. AI tìm kiếm semantic trong ChromaDB để chọn kỹ xảo phù hợp nhất." position="right" maxWidth={240}>
              <span className="text-gray-600 cursor-help ml-1">(?)</span>
            </Tooltip>
          </label>
          <textarea className={TEXTAREA + ' text-xs'} rows={2}
            placeholder="Ví dụ: Cảnh dọn phòng timelapse, cần hook 3s mạnh, tone căng thẳng…"
            value={hint} onChange={e => setHint(e.target.value)} />
        </div>

        <div>
          <label className={LABEL + ' flex items-center gap-1'}>
            <Activity size={10} /> Scene context (tùy chọn)
            <Tooltip text="Bổ sung bối cảnh cảnh quay cụ thể — AI phân biệt kỹ xảo theo ngữ cảnh cảnh quay." position="right" maxWidth={240}>
              <span className="text-gray-600 cursor-help ml-1">(?)</span>
            </Tooltip>
          </label>
          <input className={INPUT + ' text-xs py-1.5'}
            placeholder="Ví dụ: cảnh đỉnh điểm tập 5, nhân vật phát hiện bí mật"
            value={sceneContext} onChange={e => setSceneContext(e.target.value)} />
        </div>

        <div>
          <label className={LABEL + ' flex items-center gap-1'}>
            <Filter size={10} /> Top K kết quả
            <Tooltip text="Số kỹ xảo tối đa trả về. Orchestrator thường dùng 3." position="right" maxWidth={200}>
              <span className="text-gray-600 cursor-help ml-1">(?)</span>
            </Tooltip>
          </label>
          <input type="number" min={1} max={10} className={INPUT + ' text-xs py-1.5'}
            value={topK} onChange={e => setTopK(parseInt(e.target.value) || 3)} />
        </div>
      </div>

      <Tooltip text="Chạy query mô phỏng — xem AI sẽ chọn kỹ xảo nào và Layer 6 block được inject ra sao" position="top" maxWidth={260} className="w-full">
        <button onClick={run} disabled={loading} className={BTN_PRIMARY + ' w-full'}>
          {loading ? <RefreshCw size={14} className="animate-spin" /> : <FlaskConical size={14} />}
          {loading ? 'Đang query…' : 'Chạy Layer 6 Simulation'}
        </button>
      </Tooltip>

      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
            <p className="text-xs font-bold text-green-400 flex items-center gap-1.5">
              <Check size={13} /> {(result.techniques || []).length} kỹ xảo được chọn
            </p>

            {(result.techniques || []).map((t, i) => {
              const tangCfg = TANG_CONFIG[t.tang] || TANG_CONFIG.ke_chuyen
              const nhomCfg = NHOM_CONFIG[t.nhom] || {}
              const NhomIcon = nhomCfg.icon || Film
              return (
                <div key={t.id} className="bg-gray-800/50 border border-gray-700 rounded-xl p-3">
                  <div className="flex items-center gap-1.5 sm:gap-2 mb-1.5 flex-wrap">
                    <span className="text-xs font-bold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-full whitespace-nowrap">#{i+1}</span>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${tangCfg.color}`}>
                      {tangCfg.label}
                    </span>
                    <span className={`text-xs inline-flex items-center gap-1 whitespace-nowrap ${nhomCfg.color || 'text-gray-400'}`}>
                      <NhomIcon size={10} className="flex-shrink-0" /> {nhomCfg.label || t.nhom}
                    </span>
                    {t.actual_retention_delta != null && (
                      <span className={`text-xs font-semibold ml-auto whitespace-nowrap ${t.actual_retention_delta >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {t.actual_retention_delta >= 0 ? '+' : ''}{(t.actual_retention_delta * 100).toFixed(0)}% ret
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-gray-100 mb-0.5">{t.name}</p>
                  <p className="text-xs text-gray-500 leading-relaxed">{t.co_che}</p>
                  {asArray(t.triggers_hau_ky).length > 0 && (
                    <p className="text-xs text-purple-400 mt-1 flex items-start gap-1">
                      <Link size={10} className="flex-shrink-0 mt-0.5" />
                      <span className="min-w-0 break-words">Trigger hậu kỳ: {t.triggers_hau_ky.join(', ')}</span>
                    </p>
                  )}
                </div>
              )
            })}

            {(result.techniques || []).length === 0 && (
              <div className="text-center py-4 text-gray-600 text-xs">
                Không tìm được kỹ xảo phù hợp. Thử bỏ bớt filter hoặc thêm kỹ xảo mới.
              </div>
            )}

            {result.block && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs text-gray-500 font-semibold">Layer 6 Block inject vào Orchestrator:</span>
                  <Tooltip text="Copy toàn bộ Layer 6 block để paste vào prompt thử nghiệm" position="left">
                    <button onClick={copyBlock} className={ICON_BTN + ' shrink-0' + (copied ? ' text-green-400' : '')}>
                      {copied ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                  </Tooltip>
                </div>
                <pre className="text-xs text-gray-400 bg-gray-900 border border-gray-800 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                  {result.block}
                </pre>
              </div>
            )}

            {/* Timeline JSON Preview — shows how techniques map to video frames */}
            {(result.techniques || []).some(t => t.tang === 'hau_ky' || (t.triggers_hau_ky || []).length > 0) && (
              <div>
                <Tooltip text="Timeline.json là file dữ liệu AI tạo ra để hướng dẫn editor — chứa frame offset, loại chuyển cảnh, âm thanh, màu sắc cho từng cảnh hậu kỳ. Đây là preview mô phỏng dựa trên kỹ xảo được chọn." position="top" maxWidth={300}>
                  <p className="text-xs text-gray-500 font-semibold mb-1.5 flex items-center gap-1.5 cursor-default">
                    <Code size={11} className="text-amber-400" /> Mô phỏng timeline.json output:
                  </p>
                </Tooltip>
                <pre className="text-xs text-amber-400/80 bg-gray-900/80 border border-amber-500/10 rounded-xl p-3 overflow-x-auto leading-relaxed font-mono max-h-40 overflow-y-auto">
{JSON.stringify(
  (result.techniques || []).flatMap((t, i) => {
    const entries = []
    const baseFrame = (i + 1) * 180  // ~6s intervals at 30fps
    if (t.tang === 'ke_chuyen') {
      entries.push({
        frame: baseFrame,
        technique: t.name,
        tang: 'ke_chuyen',
        nhom: t.nhom,
        cam_xuc: t.cam_xuc || null,
      })
    }
    if (t.tang === 'hau_ky' && t.ffmpeg_command) {
      entries.push({
        frame: baseFrame,
        technique: t.name,
        tang: 'hau_ky',
        nhom: t.nhom,
        ffmpeg: t.ffmpeg_command,
      })
    }
    if ((t.triggers_hau_ky || []).length > 0) {
      entries.push({
        frame: baseFrame + 15,
        auto_triggered_from: t.name,
        triggers: t.triggers_hau_ky,
        note: 'hau_ky auto-inject',
      })
    }
    return entries
  }),
  null, 2
)}
                </pre>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Manual Create Panel (Admin) ──────────────────────────────────────────────
function ManualCreatePanel({ universes, onSaved }) {
  const empty = {
    name: '', tang: 'ke_chuyen', nhom: 'slow_reveal',
    co_che: '', cam_xuc: '', khi_nao_dung: '',
    ket_hop_tot_voi: '', khong_dung_voi: '', triggers_hau_ky: '',
    ffmpeg_command: '', ffmpeg_notes: '',
    universe_id: '',
  }
  const [form,   setForm]   = useState(empty)
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const save = async () => {
    if (!form.name.trim())  { toast.error('Nhập tên kỹ xảo'); return }
    if (!form.co_che.trim()) { toast.error('Nhập cơ chế'); return }
    setSaving(true)
    try {
      const payload = {
        name:            form.name.trim(),
        tang:            form.tang,
        nhom:            form.nhom,
        co_che:          form.co_che.trim(),
        cam_xuc:         form.cam_xuc         || null,
        khi_nao_dung:    form.khi_nao_dung    || null,
        ket_hop_tot_voi: form.ket_hop_tot_voi ? form.ket_hop_tot_voi.split(',').map(s => s.trim()).filter(Boolean) : [],
        khong_dung_voi:  form.khong_dung_voi  ? form.khong_dung_voi.split(',').map(s => s.trim()).filter(Boolean)  : [],
        triggers_hau_ky: form.triggers_hau_ky ? form.triggers_hau_ky.split(',').map(s => s.trim()).filter(Boolean) : [],
        ffmpeg_command:  form.ffmpeg_command  || null,
        ffmpeg_notes:    form.ffmpeg_notes    || null,
        universe_id:     form.universe_id ? parseInt(form.universe_id) : null,
      }
      await techniqueApi.create(normalizeTechniqueData(payload))
      toast.success('Đã tạo kỹ xảo mới!')
      setForm(empty)
      onSaved()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi tạo kỹ xảo')
    } finally { setSaving(false) }
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3 sm:p-4 md:p-5 gap-2 sm:gap-3 md:gap-4">
      <div className="bg-violet-500/5 border border-violet-500/20 rounded-xl p-3 flex-shrink-0">
        <p className="text-xs text-violet-300 font-semibold flex items-center gap-1.5 mb-1">
          <PlusCircle size={12} /> Tạo kỹ xảo thủ công (Admin)
        </p>
        <p className="text-xs text-gray-500 leading-relaxed">
          Điền đầy đủ thông tin để tạo kỹ xảo trực tiếp — không qua AI parse. Phù hợp khi đã có sẵn dữ liệu từ nghiên cứu hoặc phân tích đối thủ.
        </p>
      </div>

      {/* Tang + Nhom */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <div className="flex-1">
          <label className={LABEL}>Tầng *</label>
          <select className={SELECT + ' text-xs py-1.5'} value={form.tang}
            onChange={e => set('tang', e.target.value)}>
            <option value="ke_chuyen">A — Kể chuyện</option>
            <option value="hau_ky">B — Hậu kỳ</option>
          </select>
        </div>
        <div className="flex-1">
          <label className={LABEL}>Nhóm *</label>
          <select className={SELECT + ' text-xs py-1.5'} value={form.nhom}
            onChange={e => set('nhom', e.target.value)}>
            {Object.entries(NHOM_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className={LABEL + ' flex items-center gap-1'}>
          Tên kỹ xảo *
          <Tooltip text="Tên ngắn gọn, mô tả kỹ thuật cốt lõi" position="right" maxWidth={200}>
            <span className="text-gray-600 cursor-help ml-1">(?)</span>
          </Tooltip>
        </label>
        <input className={INPUT + ' text-xs py-1.5'} placeholder="Ví dụ: Im lặng đột ngột trước reveal"
          value={form.name} onChange={e => set('name', e.target.value)} />
      </div>

      <div>
        <label className={LABEL + ' flex items-center gap-1'}>
          Cơ chế tâm lý *
          <Tooltip text="Giải thích TẠI SAO kỹ thuật này hoạt động — cơ chế tâm lý đằng sau" position="right" maxWidth={240}>
            <span className="text-gray-600 cursor-help ml-1">(?)</span>
          </Tooltip>
        </label>
        <textarea className={TEXTAREA + ' text-xs'} rows={2}
          placeholder="Giải thích tại sao kỹ thuật này hiệu quả về mặt tâm lý và cảm xúc…"
          value={form.co_che} onChange={e => set('co_che', e.target.value)} />
      </div>

      <div>
        <label className={LABEL + ' flex items-center gap-1'}>
          Cảm xúc tạo ra
          <Tooltip text="Loại cảm xúc kỹ xảo này kích hoạt trong khán giả" position="right" maxWidth={200}>
            <span className="text-gray-600 cursor-help ml-1">(?)</span>
          </Tooltip>
        </label>
        <input className={INPUT + ' text-xs py-1.5'} placeholder="Shock, tò mò, hồi hộp…"
          value={form.cam_xuc} onChange={e => set('cam_xuc', e.target.value)} />
      </div>

      <div>
        <label className={LABEL + ' flex items-center gap-1'}>
          Khi nào dùng
          <Tooltip text="Ngữ cảnh phù hợp để áp dụng kỹ xảo này trong cảnh quay" position="right" maxWidth={220}>
            <span className="text-gray-600 cursor-help ml-1">(?)</span>
          </Tooltip>
        </label>
        <input className={INPUT + ' text-xs py-1.5'} placeholder="Ở cảnh đỉnh điểm, trước reveal lớn…"
          value={form.khi_nao_dung} onChange={e => set('khi_nao_dung', e.target.value)} />
      </div>

      <div>
        <label className={LABEL + ' flex items-center gap-1'}>
          Kết hợp tốt với (phân cách bởi phẩy)
          <Tooltip text="Các kỹ xảo khác kết hợp hiệu quả — AI sẽ nhóm chúng trong Layer 6" position="right" maxWidth={240}>
            <span className="text-gray-600 cursor-help ml-1">(?)</span>
          </Tooltip>
        </label>
        <input className={INPUT + ' text-xs py-1.5'} placeholder="Slow Reveal, Contrast Cut"
          value={form.ket_hop_tot_voi} onChange={e => set('ket_hop_tot_voi', e.target.value)} />
      </div>

      <div>
        <label className={LABEL + ' flex items-center gap-1'}>
          Tránh dùng khi (phân cách bởi phẩy)
          <Tooltip text="Ngữ cảnh KHÔNG nên dùng kỹ xảo này" position="right" maxWidth={200}>
            <span className="text-gray-600 cursor-help ml-1">(?)</span>
          </Tooltip>
        </label>
        <input className={INPUT + ' text-xs py-1.5'} placeholder="Cảnh vui vẻ, intro nhẹ nhàng"
          value={form.khong_dung_voi} onChange={e => set('khong_dung_voi', e.target.value)} />
      </div>

      <div>
        <label className={LABEL + ' flex items-center gap-1'}>
          Kích hoạt hậu kỳ (tên kỹ xảo, phân cách bởi phẩy)
          <Tooltip text="Tên các kỹ xảo Tầng B (hậu kỳ) tự động được suggest khi dùng kỹ xảo kể chuyện này" position="right" maxWidth={260}>
            <span className="text-gray-600 cursor-help ml-1">(?)</span>
          </Tooltip>
        </label>
        <input className={INPUT + ' text-xs py-1.5'} placeholder="Im lặng đột ngột, Zoom tốc độ chậm"
          value={form.triggers_hau_ky} onChange={e => set('triggers_hau_ky', e.target.value)} />
      </div>

      {/* FFmpeg — chỉ hiện với hau_ky */}
      {form.tang === 'hau_ky' && (
        <>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Lệnh FFmpeg
              <Tooltip text="Lệnh FFmpeg cụ thể — editor paste trực tiếp vào terminal" position="right" maxWidth={220}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <input className={INPUT + ' text-xs py-1.5 font-mono'}
              placeholder="ffmpeg -i input.mp4 -vf 'scale=1920:1080' output.mp4"
              value={form.ffmpeg_command} onChange={e => set('ffmpeg_command', e.target.value)} />
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Ghi chú FFmpeg
              <Tooltip text="Lưu ý khi chạy lệnh FFmpeg — platform-specific, exception cases" position="right" maxWidth={220}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <textarea className={TEXTAREA + ' text-xs'} rows={2}
              placeholder="Điều chỉnh bitrate theo platform, cẩn thận với…"
              value={form.ffmpeg_notes} onChange={e => set('ffmpeg_notes', e.target.value)} />
          </div>
        </>
      )}

      <div>
        <label className={LABEL + ' flex items-center gap-1'}>
          Vũ trụ
          <Tooltip text="Gán kỹ xảo vào vũ trụ cụ thể. Để trống = toàn cục (áp dụng cho tất cả vũ trụ)." position="right" maxWidth={240}>
            <span className="text-gray-600 cursor-help ml-1">(?)</span>
          </Tooltip>
        </label>
        <select className={SELECT + ' text-xs py-1.5'} value={form.universe_id}
          onChange={e => set('universe_id', e.target.value)}>
          <option value="">Toàn cầu (tất cả vũ trụ)</option>
          {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </div>

      <Tooltip text="Lưu kỹ xảo vào DB và đồng bộ ChromaDB để AI có thể inject vào Layer 6 ngay" position="top" maxWidth={240} className="w-full">
        <button onClick={save} disabled={saving} className={BTN_AMBER + ' w-full mt-1'}>
          {saving ? <RefreshCw size={14} className="animate-spin" /> : <PlusCircle size={14} />}
          {saving ? 'Đang lưu…' : 'Tạo Kỹ Xảo'}
        </button>
      </Tooltip>
    </div>
  )
}

// ─── Record Result Modal ───────────────────────────────────────────────────────
function RecordResultModal({ technique, onClose, onSaved }) {
  const [retentionDelta,  setRD]     = useState('')
  const [episodeId,       setEpId]   = useState('')
  const [commentReaction, setCR]     = useState('')
  const [saving,          setSaving] = useState(false)

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const save = async () => {
    if (!retentionDelta) { toast.error('Nhập % retention delta'); return }
    setSaving(true)
    try {
      const payload = { retention_delta: parseFloat(retentionDelta) / 100 }
      if (episodeId)       payload.episode_id        = parseInt(episodeId)
      if (commentReaction) payload.comment_reaction  = commentReaction
      const r = await techniqueApi.recordResult(technique.id, payload)
      toast.success('Đã cập nhật kết quả thực tế!')
      onSaved(normalizeTechniqueData(r.data))
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi cập nhật')
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 md:p-5" onClick={onClose}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-4 sm:p-5 w-full max-w-sm max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 sm:mb-4 md:mb-5">
          <h3 className="font-bold text-sm flex items-center gap-2 sm:gap-3 md:gap-4 min-w-0 truncate">
            <TrendingUp size={14} className="text-yellow-400 shrink-0" /> Kết Quả Thực Tế
          </h3>
          <button onClick={onClose} className={ICON_BTN + ' shrink-0'}><X size={14} /></button>
        </div>
        <p className="text-xs text-gray-500 mb-2 sm:mb-4 md:mb-5">
          Kỹ xảo: <strong className="text-gray-100">{technique.name}</strong>
          {(technique.use_count || 0) > 0 && (
            <span className="ml-1 text-gray-600">· {technique.use_count} lần đã ghi</span>
          )}
        </p>
        <div className="space-y-3 mb-2 sm:mb-4 md:mb-5">
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Retention delta (%) *
              <Tooltip text="Thay đổi retention thực tế: +12 = tăng 12%, -5 = giảm 5%. Hệ thống tính rolling average." position="right" maxWidth={240}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <input type="number" className={INPUT} placeholder="Ví dụ: +12 hoặc -5"
              value={retentionDelta} onChange={e => setRD(e.target.value)} />
            <p className="text-xs text-gray-600 mt-0.5">Dương = tăng retention, âm = giảm</p>
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              ID tập phim — không bắt buộc
              <Tooltip text="Gán kết quả với tập phim cụ thể để có lịch sử chi tiết theo tập." position="right" maxWidth={220}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <input type="number" className={INPUT} placeholder="Episode ID (tùy chọn)"
              value={episodeId} onChange={e => setEpId(e.target.value)} />
          </div>
          <div>
            <label className={LABEL}>Phản ứng bình luận</label>
            <select className={SELECT} value={commentReaction} onChange={e => setCR(e.target.value)}>
              <option value="">— chưa đánh giá —</option>
              <option value="cao">Cao</option>
              <option value="trung_binh">Trung bình</option>
              <option value="thap">Thấp</option>
            </select>
          </div>
          <div className="bg-gray-800/50 rounded-xl p-3 text-xs text-gray-500 leading-relaxed flex items-start gap-2">
            <Settings size={12} className="text-gray-600 flex-shrink-0 mt-0.5" />
            <span>Hệ thống tính rolling average tự động. Dữ liệu thực tế dùng để AI ưu tiên kỹ xảo có retention cao nhất khi query Layer 6.</span>
          </div>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <Tooltip text="Lưu kết quả — hệ thống tự cập nhật điểm hiệu quả và re-index ChromaDB" position="top" maxWidth={240}>
            <button onClick={save} disabled={saving} className={BTN_PRIMARY + ' flex-1'}>
              {saving ? <RefreshCw size={13} className="animate-spin" /> : <Check size={13} />}
              {saving ? 'Đang lưu…' : 'Lưu kết quả'}
            </button>
          </Tooltip>
          <button onClick={onClose} className={BTN_GHOST + ' flex-1'}>Hủy</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Edit Modal ───────────────────────────────────────────────────────────────
function EditTechniqueModal({ technique, onClose, onSaved }) {
  const [form, setForm] = useState({
    name:            technique.name,
    tang:            technique.tang,
    nhom:            technique.nhom,
    co_che:          technique.co_che,
    cam_xuc:         technique.cam_xuc || '',
    khi_nao_dung:    technique.khi_nao_dung || '',
    ket_hop_tot_voi: (technique.ket_hop_tot_voi || []).join(', '),
    khong_dung_voi:  (technique.khong_dung_voi  || []).join(', '),
    triggers_hau_ky: (technique.triggers_hau_ky || []).join(', '),
    ffmpeg_command:  technique.ffmpeg_command || '',
    ffmpeg_notes:    technique.ffmpeg_notes || '',
    is_active:       technique.is_active !== false,
    actual_retention_delta: technique.actual_retention_delta != null
      ? (technique.actual_retention_delta * 100).toFixed(1) : '',
    comment_reaction: technique.comment_reaction || '',
  })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const save = async () => {
    if (!form.name.trim()) { toast.error('Tên không được trống'); return }
    setSaving(true)
    try {
      const payload = {
        name:            form.name,
        tang:            form.tang,
        nhom:            form.nhom,
        co_che:          form.co_che,
        cam_xuc:         form.cam_xuc         || null,
        khi_nao_dung:    form.khi_nao_dung    || null,
        ket_hop_tot_voi: form.ket_hop_tot_voi ? form.ket_hop_tot_voi.split(',').map(s => s.trim()).filter(Boolean) : [],
        khong_dung_voi:  form.khong_dung_voi  ? form.khong_dung_voi.split(',').map(s => s.trim()).filter(Boolean)  : [],
        triggers_hau_ky: form.triggers_hau_ky ? form.triggers_hau_ky.split(',').map(s => s.trim()).filter(Boolean) : [],
        ffmpeg_command:  form.ffmpeg_command  || null,
        ffmpeg_notes:    form.ffmpeg_notes    || null,
        is_active:       form.is_active,
        actual_retention_delta: form.actual_retention_delta ? parseFloat(form.actual_retention_delta) / 100 : null,
        comment_reaction: form.comment_reaction || null,
      }
      const r = await techniqueApi.update(technique.id, normalizeTechniqueData(payload))
      onSaved(normalizeTechniqueData(r.data))
    } catch { toast.error('Lỗi cập nhật') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 md:p-5" onClick={onClose}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]"
        onClick={e => e.stopPropagation()}>

        <div className="flex flex-wrap items-center justify-between gap-2 p-4 sm:p-5 border-b border-gray-800 flex-shrink-0">
          <h3 className="font-bold text-sm flex items-center gap-2 sm:gap-3 md:gap-4 min-w-0 truncate">
            <Edit2 size={14} className="text-amber-400 shrink-0" /> Chỉnh sửa Kỹ Xảo
          </h3>
          <button onClick={onClose} className={ICON_BTN + ' shrink-0'}><X size={14} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {/* Tang + Nhom + is_active */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 md:gap-4 items-end">
            <div className="flex-1">
              <label className={LABEL}>Tầng</label>
              <select className={SELECT + ' text-xs py-1.5'} value={form.tang} onChange={e => set('tang', e.target.value)}>
                <option value="ke_chuyen">A — Kể chuyện</option>
                <option value="hau_ky">B — Hậu kỳ</option>
              </select>
            </div>
            <div className="flex-1">
              <label className={LABEL}>Nhóm</label>
              <select className={SELECT + ' text-xs py-1.5'} value={form.nhom} onChange={e => set('nhom', e.target.value)}>
                {Object.entries(NHOM_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div className="flex-shrink-0">
              <label className={LABEL}>Kích hoạt</label>
              <Tooltip text={form.is_active ? 'Đang bật — AI inject kỹ xảo này vào Layer 6. Tắt để vô hiệu hóa.' : 'Đang tắt — AI bỏ qua. Bật lại để AI dùng trở lại.'} position="left" maxWidth={260}>
                <button onClick={() => set('is_active', !form.is_active)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${form.is_active ? 'bg-green-500/15 border-green-500/30 text-green-400' : 'bg-gray-800 border-gray-700 text-gray-500'}`}>
                  {form.is_active ? <ToggleRight size={14} /> : <ToggleLeft size={14} />}
                  {form.is_active ? 'Bật' : 'Tắt'}
                </button>
              </Tooltip>
            </div>
          </div>

          <div>
            <label className={LABEL}>Tên kỹ xảo *</label>
            <input className={INPUT + ' text-xs py-1.5'} value={form.name} onChange={e => set('name', e.target.value)} />
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Cơ chế tâm lý *
              <Tooltip text="Giải thích tâm lý học đằng sau kỹ xảo" position="right" maxWidth={200}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <textarea className={TEXTAREA + ' text-xs'} rows={2} value={form.co_che} onChange={e => set('co_che', e.target.value)} />
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Cảm xúc tạo ra
              <Tooltip text="Loại cảm xúc kỹ xảo tạo ra trong khán giả" position="right" maxWidth={200}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <input className={INPUT + ' text-xs py-1.5'} value={form.cam_xuc} onChange={e => set('cam_xuc', e.target.value)} />
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Khi nào dùng
              <Tooltip text="Ngữ cảnh phù hợp để áp dụng" position="right" maxWidth={180}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <input className={INPUT + ' text-xs py-1.5'} value={form.khi_nao_dung} onChange={e => set('khi_nao_dung', e.target.value)} />
          </div>
          <div>
            <label className={LABEL}>Kết hợp tốt với (phân cách bởi phẩy)</label>
            <input className={INPUT + ' text-xs py-1.5'} value={form.ket_hop_tot_voi} onChange={e => set('ket_hop_tot_voi', e.target.value)} />
          </div>
          <div>
            <label className={LABEL}>Tránh dùng khi (phân cách bởi phẩy)</label>
            <input className={INPUT + ' text-xs py-1.5'} value={form.khong_dung_voi} onChange={e => set('khong_dung_voi', e.target.value)} />
          </div>
          <div>
            <label className={LABEL + ' flex items-center gap-1'}>
              Kích hoạt hậu kỳ (phân cách bởi phẩy)
              <Tooltip text="Tên kỹ xảo Tầng B tự động được gợi ý khi áp dụng kỹ xảo kể chuyện này" position="right" maxWidth={260}>
                <span className="text-gray-600 cursor-help ml-1">(?)</span>
              </Tooltip>
            </label>
            <input className={INPUT + ' text-xs py-1.5'} value={form.triggers_hau_ky} onChange={e => set('triggers_hau_ky', e.target.value)} />
          </div>
          <div>
            <label className={LABEL}>Lệnh FFmpeg</label>
            <input className={INPUT + ' text-xs py-1.5 font-mono'} value={form.ffmpeg_command} onChange={e => set('ffmpeg_command', e.target.value)} />
          </div>
          <div>
            <label className={LABEL}>Ghi chú FFmpeg</label>
            <textarea className={TEXTAREA + ' text-xs'} rows={2} value={form.ffmpeg_notes} onChange={e => set('ffmpeg_notes', e.target.value)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <label className={LABEL + ' flex items-center gap-1'}>
                Retention delta trung bình (%)
                <Tooltip text="Override thủ công giá trị rolling average. Thường nên để hệ thống tự tính." position="right" maxWidth={240}>
                  <span className="text-gray-600 cursor-help ml-1">(?)</span>
                </Tooltip>
              </label>
              <input className={INPUT + ' text-xs py-1.5'} placeholder="+12 hoặc -5"
                value={form.actual_retention_delta} onChange={e => set('actual_retention_delta', e.target.value)} />
            </div>
            <div>
              <label className={LABEL}>Phản ứng bình luận</label>
              <select className={SELECT + ' text-xs py-1.5'} value={form.comment_reaction}
                onChange={e => set('comment_reaction', e.target.value)}>
                <option value="">— chưa đánh giá —</option>
                <option value="cao">Cao</option>
                <option value="trung_binh">Trung bình</option>
                <option value="thap">Thấp</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex gap-3 p-4 sm:p-5 border-t border-gray-800 flex-shrink-0">
          <Tooltip text="Lưu tất cả thay đổi và re-index ChromaDB" position="top">
            <button onClick={save} disabled={saving} className={BTN_PRIMARY + ' flex-1'}>
              {saving ? <RefreshCw size={13} className="animate-spin" /> : <Check size={13} />}
              {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
            </button>
          </Tooltip>
          <button onClick={onClose} className={BTN_GHOST + ' flex-1'}>Hủy</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function TechniquePage() {
  const { user }                            = useAuth()
  const isAdmin                             = ['admin','superadmin','manager'].includes(user?.role)
  const [techniques,     setTechniques]     = useState([])
  const [stats,          setStats]          = useState(null)
  const [universes,      setUniverses]      = useState([])
  const [loading,        setLoading]        = useState(true)
  const [filterTang,     setFilterTang]     = useState('')
  const [filterNhom,     setFilterNhom]     = useState('')
  const [filterUniverse, setFilterUniverse] = useState('')
  const [search,         setSearch]         = useState('')
  const [editTechnique,  setEditTechnique]  = useState(null)
  const [recordTarget,   setRecordTarget]   = useState(null)
  const [reindexing,     setReindexing]     = useState(false)
  const [deleteTarget,   setDeleteTarget]   = useState(null)
  // 'bot' (AI Nhập) and 'create' both hit require_admin endpoints on the backend
  // (/technique/chatbot/* and POST /technique/) — default staff to 'query', the
  // one tab they can actually use, instead of landing on a tab that will 403.
  const [rightTab,       setRightTab]       = useState(isAdmin ? 'bot' : 'query')  // 'bot' | 'query' | 'create'
  const [sortBy,         setSortBy]         = useState('default')  // 'default'|'name'|'retention'|'use_count'|'newest'
  const [activeOnly,     setActiveOnly]     = useState(true)
  const [showRightPanel, setShowRightPanel] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const [tl, st, ul] = await Promise.all([
        techniqueApi.list({
          tang:        filterTang     || undefined,
          nhom:        filterNhom     || undefined,
          universe_id: filterUniverse || undefined,
          active_only: activeOnly,
        }),
        techniqueApi.stats(),
        universeApi.listUniverses(),
      ])
      setTechniques((tl.data ?? []).map(normalizeTechniqueData))
      if (st.data) setStats(st.data)
      setUniverses((ul.data ?? []).map(normalizeTechniqueData))
    } catch { toast.error('Không thể tải dữ liệu') }
    finally { setLoading(false) }
  }, [filterTang, filterNhom, filterUniverse, activeOnly])

  useEffect(() => { reload() }, [reload])

  const deleteTechnique = async (id) => {
    try {
      await techniqueApi.remove(id)
      setTechniques(p => p.filter(t => t.id !== id))
      toast.success('Đã xóa kỹ xảo')
    } catch { toast.error('Lỗi xóa') } finally { setDeleteTarget(null) }
  }

  const handleReindex = async () => {
    setReindexing(true)
    try {
      await techniqueApi.reindex()
      toast.success('Đã reindex toàn bộ kỹ xảo vào ChromaDB!')
    } catch { toast.error('Lỗi reindex') }
    finally { setReindexing(false) }
  }

  const sq = search.toLowerCase().trim()
  const searched = sq
    ? techniques.filter(t =>
        t.name.toLowerCase().includes(sq) ||
        (t.co_che     || '').toLowerCase().includes(sq) ||
        (t.cam_xuc    || '').toLowerCase().includes(sq))
    : techniques

  const filtered = [...searched].sort((a, b) => {
    if (sortBy === 'name')      return a.name.localeCompare(b.name, 'vi')
    if (sortBy === 'retention') return (b.actual_retention_delta ?? -99) - (a.actual_retention_delta ?? -99)
    if (sortBy === 'use_count') return (b.use_count ?? 0) - (a.use_count ?? 0)
    if (sortBy === 'newest')    return new Date(b.created_at || 0) - new Date(a.created_at || 0)
    return 0  // default: server order (tang → nhom → id)
  })

  const keChuyenList = filtered.filter(t => t.tang === 'ke_chuyen')
  const hauKyList    = filtered.filter(t => t.tang === 'hau_ky')

  const statItems = stats ? [
    { label: 'Tổng',       val: stats.total,          color: 'text-gray-100',   icon: Layers,    tooltip: 'Tổng số kỹ xảo trong kho thư viện' },
    { label: 'Kể chuyện', val: stats.ke_chuyen,      color: 'text-violet-400', icon: Bot,       tooltip: 'Kỹ xảo Tầng A — dùng khi viết cảnh quay' },
    { label: 'Hậu kỳ',   val: stats.hau_ky,         color: 'text-purple-400', icon: Scissors,  tooltip: 'Kỹ xảo Tầng B — hướng dẫn dựng phim và FFmpeg' },
    { label: 'Đã index',  val: stats.chroma_indexed, color: 'text-green-400',  icon: Check,     tooltip: 'Số kỹ xảo đã được đồng bộ vào ChromaDB vector search' },
  ] : []

  const RIGHT_TABS = [
    {
      // Backend /technique/chatbot/parse + /confirm are both require_admin —
      // gate the tab the same way as 'create' so staff don't hit a silent 403.
      id: 'bot',
      icon: <Bot size={12} />,
      label: 'AI Nhập',
      adminOnly: true,
      tooltip: isAdmin
        ? 'Mô tả kỹ xảo bằng ngôn ngữ tự nhiên — AI parse thành JSON cấu trúc để lưu vào kho'
        : 'Chỉ Admin mới có quyền nhập kỹ xảo bằng AI',
    },
    {
      id: 'query',
      icon: <FlaskConical size={12} />,
      label: 'Layer 6 Test',
      tooltip: 'Mô phỏng query Layer 6 của Orchestrator — kiểm tra AI sẽ chọn kỹ xảo nào cho ngữ cảnh cảnh quay cụ thể',
    },
    {
      id: 'create',
      icon: <Plus size={12} />,
      label: 'Tạo Thủ Công',
      adminOnly: true,
      tooltip: isAdmin
        ? 'Điền form đầy đủ để tạo kỹ xảo trực tiếp — không qua AI parse'
        : 'Chỉ Admin mới có quyền tạo thủ công',
    },
  ]

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* ─── LEFT — Library ─── */}
      <div className={`flex-1 flex flex-col overflow-hidden border-r border-gray-800 ${showRightPanel ? "hidden lg:flex" : "flex"}`}>
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 sm:py-5 border-b border-gray-800 flex-shrink-0">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2 sm:mb-4 md:mb-5">
            <div>
              <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-0.5">
                <h1 className="text-lg sm:text-xl font-bold flex items-center gap-2 sm:gap-3 md:gap-4">
                  <span className="bg-gradient-to-r from-violet-400 to-purple-400 bg-clip-text text-transparent flex items-center gap-2 sm:gap-3 md:gap-4">
                    <Film size={20} /> Kỹ Xảo
                  </span>
                </h1>
                <Tooltip text="Layer 6 trong kiến trúc 6 lớp của Orchestrator: System Prompt > Layer 1 (Timeline) > Layer 2 (Society) > Layer 3 (RAG) > Layer 4 (Character) > Layer 5 (Formula) > Layer 6 (Technique — Đây)" position="bottom" maxWidth={340}>
                  <span className="text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full cursor-default">
                    Layer 6 / 6
                  </span>
                </Tooltip>
              </div>
              <p className="text-xs text-gray-500">Thư viện kỹ xảo điện ảnh — kể chuyện (A) + hậu kỳ (B)</p>
            </div>
            <div className="flex gap-1">
              {isAdmin && (
                <Tooltip text="Reindex ChromaDB — đồng bộ toàn bộ kỹ xảo vào vector search. Chạy sau khi thêm nhiều kỹ xảo cùng lúc." position="bottom" maxWidth={280}>
                  <button onClick={handleReindex} disabled={reindexing} className={ICON_BTN}>
                    <RotateCcw size={13} className={reindexing ? 'animate-spin text-yellow-400' : ''} />
                  </button>
                </Tooltip>
              )}
              <Tooltip text="Tải lại danh sách kỹ xảo từ server" position="bottom">
                <button onClick={reload} className={ICON_BTN}>
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                </button>
              </Tooltip>
              <button onClick={() => setShowRightPanel(v => !v)} className="lg:hidden p-1.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 text-violet-400 transition-colors">
                <ChevronRight size={14} className={showRightPanel ? 'rotate-180' : ''} />
              </button>
            </div>
          </div>

          {/* Stats row — full-bleed strip, tràn viền edge-to-edge */}
          {statItems.length > 0 && (
            <div className="-mx-4 sm:-mx-5 mb-3 sm:mb-4 grid grid-cols-2 sm:grid-cols-4 gap-px bg-gray-800 border-y border-gray-800">
              {statItems.map(s => {
                const SIcon = s.icon
                return (
                  <div key={s.label} title={s.tooltip}
                    className="flex items-center gap-2 px-3 sm:px-4 py-3.5 sm:py-4 bg-gray-950 hover:bg-gray-900 cursor-default transition-colors min-w-0">
                    <SIcon size={16} className={`${s.color} opacity-60 flex-shrink-0`} />
                    <span className={`text-2xl lg:text-[28px] font-bold tabular-nums leading-none flex-shrink-0 ${s.color}`}>{s.val}</span>
                    <span className="text-xs sm:text-sm text-gray-400 font-medium leading-tight min-w-0 break-words">{s.label}</span>
                  </div>
                )
              })}
            </div>
          )}

          {/* Search */}
          <div className="relative mb-2">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
            <Tooltip text="Tìm kiếm theo tên kỹ xảo, cơ chế tâm lý, hoặc cảm xúc tạo ra" position="bottom" maxWidth={240} className="w-full">
              <input className={INPUT + ' pl-8'} placeholder="Tìm theo tên, cơ chế, cảm xúc…"
                value={search} onChange={e => setSearch(e.target.value)} />
            </Tooltip>
          </div>

          {/* Filters — grid 2 cột (mobile) / 3 cột (PC) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-2">
            <Tooltip text="Lọc theo tầng: Tầng A (kể chuyện) hoặc Tầng B (hậu kỳ). AI dùng cả 2 khi build Layer 6." position="bottom" maxWidth={260} className="w-full">
              <select className={SELECT} value={filterTang} onChange={e => setFilterTang(e.target.value)}>
                <option value="">Tất cả tầng</option>
                <option value="ke_chuyen">Tầng A — Kể chuyện</option>
                <option value="hau_ky">Tầng B — Hậu kỳ</option>
              </select>
            </Tooltip>
            <Tooltip text="Lọc theo nhóm kỹ thuật cụ thể — Slow Reveal, POV Shift, Âm thanh, Màu sắc…" position="bottom" maxWidth={260} className="w-full">
              <select className={SELECT} value={filterNhom} onChange={e => setFilterNhom(e.target.value)}>
                <option value="">Tất cả nhóm</option>
                <optgroup label="Tầng A — Kể chuyện">
                  {['slow_reveal','false_ending','pov_shift','time_compression','contrast_cut','callback','cliffhanger_noi_tap'].map(k => (
                    <option key={k} value={k}>{NHOM_CONFIG[k]?.label || k}</option>
                  ))}
                </optgroup>
                <optgroup label="Tầng B — Hậu kỳ">
                  {['chuyen_canh','am_thanh','mau_sac','chu_do_hoa'].map(k => (
                    <option key={k} value={k}>{NHOM_CONFIG[k]?.label || k}</option>
                  ))}
                </optgroup>
              </select>
            </Tooltip>
            <div className="col-span-2 sm:col-span-1">
              <Tooltip text="Lọc kỹ xảo theo vũ trụ nội dung. Kỹ xảo toàn cục luôn hiện ở mọi vũ trụ." position="bottom" maxWidth={260} className="w-full">
                <select className={SELECT} value={filterUniverse} onChange={e => setFilterUniverse(e.target.value)}>
                  <option value="">Tất cả vũ trụ</option>
                  {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </Tooltip>
            </div>
          </div>

          {/* Sort + Active-only */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3 md:gap-4 mt-2">
            <Tooltip text="Sắp xếp danh sách kỹ xảo theo tiêu chí khác nhau" position="bottom" maxWidth={220} className="w-full sm:flex-1">
              <div className="flex items-center gap-1.5 w-full">
                <ArrowUpDown size={12} className="text-gray-600 flex-shrink-0" />
                <select className={SELECT + ' text-xs py-1 min-w-0'} value={sortBy} onChange={e => setSortBy(e.target.value)}>
                  <option value="default">Mặc định (tầng, nhóm)</option>
                  <option value="name">Tên A–Z</option>
                  <option value="retention">Retention cao nhất</option>
                  <option value="use_count">Dùng nhiều nhất</option>
                  <option value="newest">Mới nhất</option>
                </select>
              </div>
            </Tooltip>
            {isAdmin && (
              <Tooltip text={activeOnly ? 'Chỉ hiện kỹ xảo đang bật — nhấn để xem cả kỹ xảo đã tắt' : 'Đang hiện tất cả kể cả đã tắt — nhấn để chỉ xem đang bật'} position="bottom" maxWidth={280} className="w-full sm:w-auto">
                <button
                  onClick={() => setActiveOnly(p => !p)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all justify-center w-full sm:w-auto flex-shrink-0
                    ${activeOnly
                      ? 'border-gray-700 text-gray-500 hover:text-gray-300'
                      : 'border-amber-500/40 text-amber-400 bg-amber-500/5 hover:bg-amber-500/10'
                    }`}
                >
                  {activeOnly ? <ToggleLeft size={13} /> : <ToggleRight size={13} />}
                  {activeOnly ? 'Đang bật' : 'Tất cả'}
                </button>
              </Tooltip>
            )}
          </div>

          {!loading && (
            <p className="text-xs text-gray-600 mt-2 break-words">
              {filtered.length} kỹ xảo{search ? ` khớp với "${search}"` : ''}{!activeOnly ? ' (gồm đã tắt)' : ''}
            </p>
          )}
        </div>

        {/* Technique list */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-5">
          {loading ? (
            <div className="flex flex-col gap-2 sm:gap-3 md:gap-4">
              {[1,2,3,4].map(i => <SkeletonCard key={i} />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 text-gray-600">
              <Film size={40} className="mx-auto mb-3 opacity-20" />
              <p className="text-sm break-words">{search ? `Không tìm thấy "${search}"` : 'Chưa có kỹ xảo nào.'}</p>
              {!search && (
                <p className="text-xs mt-1">
                  Dùng <span className="text-amber-400 font-semibold">AI Nhập</span> hoặc
                  {isAdmin && <span className="text-violet-400 font-semibold"> Tạo Thủ Công</span>} ở panel bên phải.
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {/* Section A */}
              {(filterTang === '' || filterTang === 'ke_chuyen') && keChuyenList.length > 0 && (
                <div>
                  <Tooltip text="Kỹ xảo kể chuyện — AI dùng khi viết cảnh quay trong Layer 6 của Orchestrator" position="right" maxWidth={240}>
                    <p className="text-xs font-bold text-violet-400 mb-2.5 flex items-center gap-1.5 cursor-default">
                      <span className="w-2 h-2 rounded-full bg-violet-400 inline-block" />
                      TẦNG A — KỂ CHUYỆN ({keChuyenList.length})
                    </p>
                  </Tooltip>
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-2 sm:gap-3 md:gap-4 items-start">
                    {keChuyenList.map(t => (
                      <TechniqueCard key={t.id} technique={t} allTechniques={techniques}
                        onDelete={id => setDeleteTarget(id)} onEdit={setEditTechnique}
                        onRecordResult={setRecordTarget} isAdmin={isAdmin} />
                    ))}
                  </div>
                </div>
              )}
              {/* Section B */}
              {(filterTang === '' || filterTang === 'hau_ky') && hauKyList.length > 0 && (
                <div>
                  <Tooltip text="Kỹ xảo hậu kỳ — hướng dẫn editor dựng phim, FFmpeg commands. Tự kích hoạt từ kỹ xảo Tầng A." position="right" maxWidth={260}>
                    <p className="text-xs font-bold text-purple-400 mb-2.5 flex items-center gap-1.5 cursor-default">
                      <span className="w-2 h-2 rounded-full bg-purple-400 inline-block" />
                      TẦNG B — HẬU KỲ ({hauKyList.length})
                    </p>
                  </Tooltip>
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-2 sm:gap-3 md:gap-4 items-start">
                    {hauKyList.map(t => (
                      <TechniqueCard key={t.id} technique={t} allTechniques={techniques}
                        onDelete={id => setDeleteTarget(id)} onEdit={setEditTechnique}
                        onRecordResult={setRecordTarget} isAdmin={isAdmin} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ─── RIGHT — 3-tab panel ─── */}
      <div className={`${showRightPanel ? "flex" : "hidden"} lg:flex w-full lg:w-[440px] flex-col bg-gray-950 lg:flex-shrink-0`}>
        <div className="lg:hidden flex items-center justify-between border-b border-gray-800 px-3 py-2 flex-shrink-0">
          <button
            onClick={() => setShowRightPanel(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-800 bg-gray-900/70 px-2.5 py-1.5 text-xs font-semibold text-gray-300 hover:text-white hover:border-violet-500/40 transition-colors"
          >
            <ChevronRight size={13} className="rotate-180 text-violet-400" />
            Thư viện
          </button>
          <span className="text-xs font-bold uppercase tracking-wide text-violet-300">Layer 6 Tools</span>
        </div>
        {/* Tab bar */}
        <div className="flex border-b border-gray-800 flex-shrink-0 overflow-x-auto scrollbar-hide">
          {RIGHT_TABS.map(tab => (
            <Tooltip key={tab.id} text={tab.tooltip} position="bottom" maxWidth={260} className="flex-1 min-w-[125px]">
              <button
                onClick={() => { if (!tab.adminOnly || isAdmin) setRightTab(tab.id) }}
                className={`min-w-[125px] flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-semibold transition-colors border-b-2 whitespace-nowrap ${
                  rightTab === tab.id
                    ? 'text-violet-400 border-violet-400 bg-violet-500/5'
                    : 'text-gray-500 border-transparent hover:text-gray-300 hover:bg-gray-900'
                } ${tab.adminOnly && !isAdmin ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
                {tab.icon} {tab.label}
              </button>
            </Tooltip>
          ))}
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-hidden flex flex-col min-h-0">
          {rightTab === 'bot'    && (isAdmin ? <TechniqueBot onSaved={reload} universes={universes} /> : (
            <div className="flex-1 flex items-center justify-center text-gray-600 text-sm p-8 text-center">
              <div>
                <Bot size={40} className="mx-auto mb-3 opacity-20" />
                <p>Chức năng này chỉ dành cho Admin.</p>
              </div>
            </div>
          ))}
          {rightTab === 'query'  && <QuerySimulator universes={universes} />}
          {rightTab === 'create' && isAdmin  && <ManualCreatePanel universes={universes} onSaved={reload} />}
          {rightTab === 'create' && !isAdmin && (
            <div className="flex-1 flex items-center justify-center text-gray-600 text-sm p-8 text-center">
              <div>
                <Plus size={40} className="mx-auto mb-3 opacity-20" />
                <p>Chức năng này chỉ dành cho Admin.</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─── Modals ─── */}
      <AnimatePresence>
        {deleteTarget && (
          <ConfirmModal
            title="Xóa kỹ xảo này?"
            message="Kỹ xảo sẽ bị xóa khỏi thư viện. AI sẽ không còn inject nó vào Layer 6."
            onConfirm={() => deleteTechnique(deleteTarget)}
            onCancel={() => setDeleteTarget(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editTechnique && (
          <EditTechniqueModal technique={editTechnique} onClose={() => setEditTechnique(null)}
            onSaved={(updated) => {
              const normalized = normalizeTechniqueData(updated)
              setTechniques(p => p.map(t => t.id === normalized.id ? normalized : t))
              setEditTechnique(null)
              toast.success('Đã cập nhật kỹ xảo')
            }} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {recordTarget && (
          <RecordResultModal technique={recordTarget} onClose={() => setRecordTarget(null)}
            onSaved={(updated) => {
              const normalized = normalizeTechniqueData(updated)
              setTechniques(p => p.map(t => t.id === normalized.id ? normalized : t))
              setRecordTarget(null)
            }} />
        )}
      </AnimatePresence>
    </div>
  )
}



