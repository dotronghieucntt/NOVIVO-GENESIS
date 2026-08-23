/**
 * Failure Library — Thư Viện Thất Bại (Module 16)
 *
 * "Tao đốt tiền để mày không phải đốt nữa."
 * Mỗi post-mortem được RAG-indexed → Orchestrator biết TRÁNH pattern nào
 * trước khi viết từng tập mới. Càng nhiều entries, AI càng khó tạo nội dung tệ.
 *
 * Features:
 *  - Failure Log: CRUD entries theo 10 loại thất bại, filter, search
 *  - FailureBot: AI parse ngôn ngữ tự nhiên → structured post-mortem
 *  - Quick Add: form thêm trực tiếp không qua chatbot
 *  - RAG Query: semantic search tìm thất bại tương tự
 *  - Stats Bar: biểu đồ phân bố + retention trung bình + auto-flag count
 *  - Edit Modal: chỉnh sửa entry bất kỳ in-place
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AlertOctagon, ChevronDown, ChevronUp, ChevronRight, Trash2, Edit2, Plus, X,
  Bot, User, Send, Loader2, CheckCircle, RefreshCw,
  TrendingDown, Eye, Share2, Clock, Search, RotateCcw, AlertTriangle,
  Info, Tag, BarChart2, Sparkles, Check, Copy, Globe, Zap,
} from 'lucide-react'
import { failureApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { SELECT, TEXTAREA, BTN_GHOST, ICON_BTN, LABEL } from '@/lib/uiTokens'

// ─── Style tokens ───────────────────────────────────────────────────────────
// INPUT & BTN_PRIMARY giữ local — accent cam/đỏ đặc trưng của Failure Library
const INPUT    = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-orange-500/50 transition-colors'
const BTN_PRIMARY = 'inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'

// ─── Tooltip ─────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xóa' }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-red-500/15">
            <AlertTriangle size={20} className="text-red-400" />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button onClick={onConfirm} className="flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] bg-red-600 hover:bg-red-500 text-white transition-all">
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Failure type config ──────────────────────────────────────────────────────
const FAILURE_TYPES = [
  { value: 'hook_failed',       label: 'Hook thất bại',    color: 'text-red-400',    bg: 'bg-red-500/10',     border: 'border-red-500/20',     tip: 'Video không thu hút được người xem ngay từ giây đầu — hook yếu, thiếu pattern interrupt hoặc không đặt câu hỏi đúng trước 3 giây' },
  { value: 'retention_drop',    label: 'Drop retention',    color: 'text-orange-400', bg: 'bg-orange-500/10',  border: 'border-orange-500/20',  tip: 'Người xem thoát ra giữa chừng — retention drop đột ngột tại một điểm cụ thể, thường do nhịp chậm, thoại dài hoặc thiếu visual change' },
  { value: 'no_share',          label: 'Không viral',       color: 'text-yellow-400', bg: 'bg-yellow-500/10',  border: 'border-yellow-500/20',  tip: 'Video đạt view nhưng không được chia sẻ — thiếu emotional trigger mạnh, không có "aha moment" hoặc không đủ cảm xúc để người xem muốn tag bạn bè' },
  { value: 'wrong_timing',      label: 'Sai thời điểm',    color: 'text-blue-400',   bg: 'bg-blue-500/10',    border: 'border-blue-500/20',    tip: 'Nội dung tốt nhưng đăng sai thời điểm — sai giờ vàng, sai ngày trong tuần, hoặc bị trend khác lấn át cùng lúc' },
  { value: 'audience_mismatch', label: 'Sai audience',      color: 'text-purple-400', bg: 'bg-purple-500/10',  border: 'border-purple-500/20',  tip: 'Nội dung không match với demographic đang theo dõi kênh — sai độ tuổi, sai sở thích, sai cultural context khiến algorithm đẩy sai người' },
  { value: 'formula_saturated', label: 'Công thức bão hòa', color: 'text-pink-400',   bg: 'bg-pink-500/10',    border: 'border-pink-500/20',    tip: 'Công thức đã được dùng quá nhiều lần — khán giả quen pattern và không còn bị kéo nữa, cần biến thể hoặc công thức mới hoàn toàn' },
  { value: 'technical_issue',   label: 'Lỗi kỹ thuật',     color: 'text-slate-400',  bg: 'bg-slate-500/10',   border: 'border-slate-500/20',   tip: 'Âm thanh, hình ảnh hoặc kỹ thuật biên tập có vấn đề — tiếng ồn, lip-sync lệch, màu sắc sai, transition giật cục khiến người xem thoát' },
  { value: 'narrative_broken',  label: 'Narrative vỡ',      color: 'text-red-300',    bg: 'bg-red-400/10',     border: 'border-red-400/20',     tip: 'Cấu trúc câu chuyện mất logic — mâu thuẫn nội tâm, timeline lộn xộn, character arc không nhất quán khiến người xem mất theo dõi' },
  { value: 'platform_penalty',  label: 'Bị phạt platform',  color: 'text-gray-400',   bg: 'bg-gray-500/10',    border: 'border-gray-500/20',    tip: 'Algorithm giảm phân phối hoặc vi phạm chính sách — nội dung nhạy cảm, từ khóa bị cấm, âm nhạc có bản quyền hoặc dạng nội dung bị giới hạn reach' },
  { value: 'custom',            label: 'Khác',              color: 'text-gray-500',   bg: 'bg-gray-800',       border: 'border-gray-700',       tip: 'Loại thất bại không thuộc 9 nhóm trên — ghi lại để hệ thống học từ pattern mới và phân loại lại sau' },
]

function typeMeta(value) {
  return FAILURE_TYPES.find(t => t.value === value) || FAILURE_TYPES[FAILURE_TYPES.length - 1]
}

function retentionColor(r) {
  if (r == null) return 'text-gray-500'
  if (r >= 50) return 'text-green-400'
  if (r >= 30) return 'text-yellow-400'
  return 'text-red-400'
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function SkeletonCard() {
  return (
    <div className="rounded-xl border border-gray-800 p-3 animate-pulse space-y-2 sm:space-y-3 md:space-y-4">
      <div className="flex gap-2 sm:gap-3 md:gap-4">
        <div className="h-4 w-4 bg-gray-800 rounded" />
        <div className="h-4 w-24 bg-gray-800 rounded-full" />
        <div className="h-4 w-16 bg-gray-800 rounded-full ml-auto" />
      </div>
      <div className="h-3 w-2/3 bg-gray-800 rounded-lg" />
      <div className="h-3 w-full bg-gray-800 rounded-lg" />
      <div className="h-3 w-4/5 bg-gray-800 rounded-lg" />
    </div>
  )
}

// ─── FailureEntryCard ─────────────────────────────────────────────────────────
function FailureEntryCard({ entry, onDelete, onEdit, isAdmin }) {
  const [expanded, setExpanded] = useState(false)
  const [copied,   setCopied]   = useState(false)
  const meta = typeMeta(entry.failure_type)
  const isAuto = entry.title?.startsWith('[AUTO]')

  const copy = async () => {
    const text = [
      `[${meta.label}] ${entry.title}`,
      entry.what_happened && `Chuyện gì xảy ra: ${entry.what_happened}`,
      entry.root_cause    && `Nguyên nhân: ${entry.root_cause}`,
      entry.lesson        && `Bài học: ${entry.lesson}`,
      entry.never_again   && `Never again: ${entry.never_again}`,
    ].filter(Boolean).join('\n')
    await navigator.clipboard.writeText(text).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const hasDetail = entry.root_cause || entry.lesson || entry.never_again

  return (
    <div className={`rounded-xl border ${meta.border} ${meta.bg} overflow-hidden`}>
      <div className="p-3">
        <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
          <span className="text-sm flex-shrink-0 mt-0.5">⛔</span>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
              <Tooltip text={meta.tip} position="right" maxWidth={280}>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium cursor-help ${meta.bg} ${meta.color} border ${meta.border}`}>
                  {meta.label}
                </span>
              </Tooltip>
              {isAuto && (
                <Tooltip text="Entry được hệ thống tự động tạo từ dữ liệu metric — view thấp, retention drop hoặc dislike rate cao được phát hiện tự động" position="top" maxWidth={280}>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 font-medium cursor-help flex items-center gap-0.5">
                    <Zap size={8} /> auto
                  </span>
                </Tooltip>
              )}
              {entry.platform && (
                <Tooltip text={`Platform: ${entry.platform}`} position="top" maxWidth={160}>
                  <span className="text-[10px] text-gray-500 cursor-help break-words">{entry.platform}</span>
                </Tooltip>
              )}
              {entry.universe_id == null && (
                <Tooltip text="Áp dụng toàn cục — Orchestrator sẽ check thất bại này khi sinh kịch bản cho mọi vũ trụ" position="top" maxWidth={260}>
                  <span className="text-[9px] text-orange-400/60 flex items-center gap-0.5 cursor-help">
                    <Globe size={8} /> Global
                  </span>
                </Tooltip>
              )}
              {entry.retention_rate != null && (
                <Tooltip text={`Retention rate: ${entry.retention_rate.toFixed(0)}% — ${entry.retention_rate >= 50 ? 'Tương đối ổn' : entry.retention_rate >= 30 ? 'Trung bình' : 'Rất thấp — cần tìm điểm drop cụ thể'}`} position="top" maxWidth={240}>
                  <span className={`text-[10px] ml-auto font-mono flex-shrink-0 cursor-help ${retentionColor(entry.retention_rate)}`}>
                    {entry.retention_rate.toFixed(0)}% ret.
                  </span>
                </Tooltip>
              )}
            </div>

            <p className="text-xs font-semibold text-white break-words">{entry.title?.replace('[AUTO] ', '')}</p>
            <p className="text-xs text-gray-500 mt-0.5 leading-relaxed line-clamp-2 break-words">{entry.what_happened}</p>

            {(entry.view_count || entry.share_count || entry.genre) && (
              <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1.5">
                {entry.view_count != null && (
                  <Tooltip text={`Lượt xem: ${entry.view_count.toLocaleString()}`} position="bottom" maxWidth={160}>
                    <span className="flex items-center gap-1 text-[10px] text-gray-600 cursor-help">
                      <Eye size={9} />{entry.view_count.toLocaleString()}
                    </span>
                  </Tooltip>
                )}
                {entry.share_count != null && (
                  <Tooltip text={`Lượt share: ${entry.share_count.toLocaleString()}`} position="bottom" maxWidth={160}>
                    <span className="flex items-center gap-1 text-[10px] text-gray-600 cursor-help">
                      <Share2 size={9} />{entry.share_count.toLocaleString()}
                    </span>
                  </Tooltip>
                )}
                {entry.genre && (
                  <Tooltip text={`Thể loại: ${entry.genre}`} position="bottom" maxWidth={160}>
                    <span className="text-[10px] text-gray-600 flex items-center gap-0.5 cursor-help break-words">
                      <Tag size={8} />#{entry.genre}
                    </span>
                  </Tooltip>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-0.5 flex-shrink-0 ml-1">
            <Tooltip text="Sao chép nội dung thất bại vào clipboard" position="left" maxWidth={200}>
              <button onClick={copy} className={ICON_BTN}>
                {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
              </button>
            </Tooltip>
            {isAdmin && onEdit && (
              <Tooltip text="Chỉnh sửa entry — cập nhật tiêu đề, nguyên nhân, bài học và các metric" position="left" maxWidth={240}>
                <button onClick={() => onEdit(entry)} className={ICON_BTN}><Edit2 size={11} /></button>
              </Tooltip>
            )}
            {isAdmin && onDelete && (
              <Tooltip text="Xóa entry này vĩnh viễn khỏi Failure Library và ChromaDB RAG index" position="left" maxWidth={240}>
                <button onClick={() => onDelete(entry.id)} className="p-1.5 rounded-lg text-red-500/50 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                  <Trash2 size={11} />
                </button>
              </Tooltip>
            )}
            {hasDetail && (
              <Tooltip text={expanded ? 'Thu gọn chi tiết' : 'Xem nguyên nhân gốc, bài học và điều never again'} position="left" maxWidth={240}>
                <button onClick={() => setExpanded(p => !p)} className={ICON_BTN}>
                  {expanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                </button>
              </Tooltip>
            )}
          </div>
        </div>

        {entry.created_at && (
          <div className="flex items-center gap-1 mt-1 pl-5">
            <Clock size={9} className="text-gray-700" />
            <span className="text-[10px] text-gray-700">{new Date(entry.created_at).toLocaleDateString('vi-VN')}</span>
          </div>
        )}
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-gray-800/40"
          >
            <div className="px-3 py-2.5 pl-8 flex flex-col gap-2 sm:gap-3 md:gap-4 text-xs bg-gray-950/30">
              {entry.root_cause && (
                <div>
                  <p className="text-yellow-400/80 font-semibold mb-0.5 flex items-center gap-1">
                    🔍 Nguyên nhân gốc rễ
                  </p>
                  <p className="text-gray-500 leading-relaxed break-words">{entry.root_cause}</p>
                </div>
              )}
              {entry.lesson && (
                <div>
                  <p className="text-green-400/80 font-semibold mb-0.5">💡 Bài học rút ra</p>
                  <p className="text-gray-500 leading-relaxed break-words">{entry.lesson}</p>
                </div>
              )}
              {entry.never_again && (
                <div>
                  <p className="text-red-400/80 font-semibold mb-0.5">⛔ Never again</p>
                  <p className="text-red-300/70 leading-relaxed break-words">{entry.never_again}</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Reusable Entry Form (Add & Edit) ─────────────────────────────────────────
function EntryForm({ initial, onSave, onCancel, saveLabel = 'Lưu', saving }) {
  const BLANK = {
    failure_type: 'retention_drop', title: '', what_happened: '',
    root_cause: '', lesson: '', never_again: '',
    retention_rate: '', view_count: '', share_count: '',
    genre: '', platform: '', is_active: true,
  }
  const [form, setForm] = useState({ ...BLANK, ...initial })
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const submit = () => {
    if (!form.title.trim())         return toast.error('Tiêu đề không được để trống')
    if (!form.what_happened.trim()) return toast.error('Mô tả sự việc không được để trống')
    if (!form.lesson.trim())        return toast.error('Bài học không được để trống')
    onSave({
      ...form,
      retention_rate: form.retention_rate !== '' ? parseFloat(form.retention_rate) : null,
      view_count:     form.view_count     !== '' ? parseInt(form.view_count)       : null,
      share_count:    form.share_count    !== '' ? parseInt(form.share_count)      : null,
    })
  }

  return (
    <div className="space-y-3">
      <div>
        <Tooltip text="Chọn loại thất bại — AI phân nhóm để tìm pattern và inject đúng ngữ cảnh trong Orchestrator khi tránh lỗi" position="top" maxWidth={300} className="w-full">
          <label className={LABEL}>Loại thất bại *</label>
        </Tooltip>
        <select value={form.failure_type} onChange={e => set('failure_type', e.target.value)} className={SELECT}>
          {FAILURE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      <div>
        <Tooltip text="Tóm tắt ngắn gọn thất bại — AI dùng để index và semantic search. Không cần prefix [AUTO] khi tự thêm." position="top" maxWidth={300} className="w-full">
          <label className={LABEL}>Tiêu đề *</label>
        </Tooltip>
        <input value={form.title} onChange={e => set('title', e.target.value)}
          placeholder="VD: Hook 3 giây không đủ mạnh — khán giả thoát trước giây thứ 5" className={INPUT} />
      </div>

      <div>
        <Tooltip text="Mô tả chi tiết chuyện gì xảy ra — view bao nhiêu, thoát ở đâu, comment tiêu cực nói gì. Càng cụ thể AI càng nhận diện pattern tốt hơn." position="top" maxWidth={310} className="w-full">
          <label className={LABEL}>Chuyện gì xảy ra? *</label>
        </Tooltip>
        <textarea value={form.what_happened} onChange={e => set('what_happened', e.target.value)} rows={3}
          placeholder="Mô tả cụ thể: đăng lúc mấy giờ, view sau 24h bao nhiêu, retention drop ở giây nào, comment tiêu cực nói gì..." className={TEXTAREA} />
      </div>

      <div>
        <Tooltip text="Phân tích sâu TẠI SAO thất bại xảy ra — không phải triệu chứng mà là nguyên nhân gốc. AI dùng để tránh tạo ra cùng điều kiện đó trong kịch bản mới." position="top" maxWidth={310} className="w-full">
          <label className={LABEL}>🔍 Nguyên nhân gốc rễ (tùy chọn)</label>
        </Tooltip>
        <input value={form.root_cause} onChange={e => set('root_cause', e.target.value)}
          placeholder="Tại sao thực sự? — hook quá generic, thoại dài ở đoạn giữa, format lạ với audience..." className={INPUT} />
      </div>

      <div>
        <Tooltip text="Bài học rút ra để không lặp lại — phrasing tích cực và actionable. AI sẽ dùng bài học này để inject vào Layer negative constraints trước khi sinh kịch bản." position="top" maxWidth={310} className="w-full">
          <label className={LABEL}>💡 Bài học rút ra *</label>
        </Tooltip>
        <textarea value={form.lesson} onChange={e => set('lesson', e.target.value)} rows={2}
          placeholder="Bài học cụ thể và actionable — không nói chung chung..." className={TEXTAREA} />
      </div>

      <div>
        <Tooltip text="Cam kết cụ thể KHÔNG BAO GIỜ làm lại — AI kiểm tra mỗi kịch bản xem có vi phạm điều này không trước khi xuất." position="top" maxWidth={300} className="w-full">
          <label className={LABEL}>⛔ Never again (tùy chọn)</label>
        </Tooltip>
        <input value={form.never_again} onChange={e => set('never_again', e.target.value)}
          placeholder="VD: Không bao giờ dùng background nhạc tự động khi có thoại quan trọng" className={INPUT} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
        <div>
          <Tooltip text="Retention rate (%): tỷ lệ người xem còn lại ở phút cuối. Dưới 30% = nghiêm trọng, 30-50% = trung bình, trên 50% = tốt." position="top" maxWidth={260} className="w-full">
            <label className={LABEL}>Retention (%)</label>
          </Tooltip>
          <input type="number" min={0} max={100} step={0.1} value={form.retention_rate}
            onChange={e => set('retention_rate', e.target.value)} placeholder="VD: 28.5" className={INPUT} />
        </div>
        <div>
          <Tooltip text="Tổng lượt xem — AI dùng để đánh giá mức độ nghiêm trọng (1M view fail khác 1K view fail)" position="top" maxWidth={240} className="w-full">
            <label className={LABEL}>Views</label>
          </Tooltip>
          <input type="number" min={0} value={form.view_count}
            onChange={e => set('view_count', e.target.value)} placeholder="VD: 12500" className={INPUT} />
        </div>
        <div>
          <Tooltip text="Lượt share — thấp so với view cho thấy nội dung không đủ trigger để người xem muốn lan truyền" position="top" maxWidth={240} className="w-full">
            <label className={LABEL}>Shares</label>
          </Tooltip>
          <input type="number" min={0} value={form.share_count}
            onChange={e => set('share_count', e.target.value)} placeholder="VD: 45" className={INPUT} />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <div>
          <Tooltip text="Thể loại video — AI dùng để giới hạn injection: thất bại này chỉ relevant cho thể loại này" position="top" maxWidth={260} className="w-full">
            <label className={LABEL}>Thể loại (tùy chọn)</label>
          </Tooltip>
          <input value={form.genre} onChange={e => set('genre', e.target.value)}
            placeholder="VD: romance, thriller..." className={INPUT} />
        </div>
        <div>
          <Tooltip text="Platform đăng — TikTok, YouTube Shorts, Instagram Reels có thuật toán khác nhau" position="top" maxWidth={240} className="w-full">
            <label className={LABEL}>Platform (tùy chọn)</label>
          </Tooltip>
          <input value={form.platform} onChange={e => set('platform', e.target.value)}
            placeholder="VD: TikTok, YouTube..." className={INPUT} />
        </div>
      </div>

      <div className="flex gap-3 pt-1">
        <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
        <Tooltip text="Lưu vào SQLite + tự động index vào ChromaDB RAG để AI tìm kiếm ngữ nghĩa khi sinh kịch bản" position="top" maxWidth={290} className="flex-1">
          <button
            onClick={submit}
            disabled={saving || !form.title.trim() || !form.what_happened.trim() || !form.lesson.trim()}
            className={`w-full ${BTN_PRIMARY}`}
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
            {saveLabel}
          </button>
        </Tooltip>
      </div>
    </div>
  )
}

// ─── Add Entry Modal ──────────────────────────────────────────────────────────
function AddModal({ onClose, onSaved, universes }) {
  const [saving,     setSaving] = useState(false)
  const [universeId, setUni]    = useState('')

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const handleSave = async (data) => {
    setSaving(true)
    try {
      await failureApi.createEntry({ ...data, universe_id: universeId ? parseInt(universeId) : null })
      toast.success('Đã thêm vào Failure Library!')
      onSaved()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi khi thêm entry') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }} onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2 sm:mb-4 md:mb-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Plus size={15} className="text-red-400" /> Thêm Thất Bại Mới
          </h3>
          <Tooltip text="Đóng (ESC)" position="left">
            <button onClick={onClose} className={ICON_BTN}><X size={16} /></button>
          </Tooltip>
        </div>
        <div className="mb-2 sm:mb-4 md:mb-5">
          <Tooltip text="Gắn vào vũ trụ cụ thể — Orchestrator chỉ dùng thất bại này khi sinh kịch bản trong vũ trụ đó. Để trống = áp dụng toàn cầu (mọi vũ trụ đều nhận)." position="top" maxWidth={300} className="w-full">
            <label className={LABEL}>Vũ trụ áp dụng</label>
          </Tooltip>
          <select value={universeId} onChange={e => setUni(e.target.value)} className={SELECT}>
            <option value="">🌐 Toàn cầu (tất cả vũ trụ)</option>
            {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <EntryForm onSave={handleSave} onCancel={onClose} saveLabel="Thêm vào Library" saving={saving} />
      </motion.div>
    </div>
  )
}

// ─── Edit Entry Modal ─────────────────────────────────────────────────────────
function EditModal({ entry, onClose, onSaved }) {
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const handleSave = async (data) => {
    setSaving(true)
    try {
      await failureApi.updateEntry(entry.id, data)
      toast.success('Đã cập nhật entry!')
      onSaved()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi khi cập nhật') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }} onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2 sm:mb-4 md:mb-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Edit2 size={15} className="text-orange-400" /> Chỉnh Sửa Thất Bại
          </h3>
          <Tooltip text="Đóng (ESC)" position="left">
            <button onClick={onClose} className={ICON_BTN}><X size={16} /></button>
          </Tooltip>
        </div>
        <EntryForm initial={entry} onSave={handleSave} onCancel={onClose} saveLabel="Lưu thay đổi" saving={saving} />
      </motion.div>
    </div>
  )
}

// ─── Stats Bar ────────────────────────────────────────────────────────────────
function StatsBar({ stats }) {
  if (!stats || !stats.total) return null
  const total = stats.total
  return (
    <div className="px-4 sm:px-5 py-2.5 border-b border-gray-800/50 flex-shrink-0">
      <div className="flex items-center flex-wrap gap-x-4 gap-y-1 mb-2">
        <Tooltip text="Tổng số thất bại được ghi lại — càng nhiều, Agent càng khó tạo nội dung tệ" position="bottom" maxWidth={260}>
          <span className="text-xs text-gray-500 flex items-center gap-1 cursor-help">
            <TrendingDown size={11} className="text-red-400" />
            <span className="text-white font-semibold">{total}</span> thất bại đã ghi
          </span>
        </Tooltip>
        {stats.avg_retention != null && (
          <Tooltip text={`Retention trung bình của các video thất bại: ${stats.avg_retention}%. Dưới 30% nghiêm trọng cần điều tra ngay.`} position="bottom" maxWidth={280}>
            <span className="text-xs text-gray-500 cursor-help">
              Ret. TB: <span className={retentionColor(stats.avg_retention)}>{stats.avg_retention}%</span>
            </span>
          </Tooltip>
        )}
        {stats.auto_flagged > 0 && (
          <Tooltip text={`${stats.auto_flagged} entries được hệ thống tự động tạo từ metric xấu — cần review để bổ sung nguyên nhân và bài học`} position="bottom" maxWidth={290}>
            <span className="text-xs text-gray-500 flex items-center gap-1 cursor-help">
              <Zap size={9} className="text-yellow-400" />
              <span className="text-yellow-400">{stats.auto_flagged}</span> auto-flagged
            </span>
          </Tooltip>
        )}
      </div>
      <Tooltip text="Phân bố thất bại theo loại — bar rộng hơn = nhiều entries hơn trong loại đó" position="bottom" maxWidth={260} className="w-full">
        <div className="w-full h-1.5 rounded-full overflow-hidden flex bg-gray-900 cursor-help">
          {FAILURE_TYPES.map(t => {
            const count = stats.by_type?.[t.value] || 0
            if (!count) return null
            const pct = (count / total) * 100
            const bgMap = {
              hook_failed: 'bg-red-500', retention_drop: 'bg-orange-500', no_share: 'bg-yellow-500',
              wrong_timing: 'bg-blue-500', audience_mismatch: 'bg-purple-500', formula_saturated: 'bg-pink-500',
              technical_issue: 'bg-slate-500', narrative_broken: 'bg-red-300', platform_penalty: 'bg-gray-500', custom: 'bg-gray-600',
            }
            return <div key={t.value} className={`h-full ${bgMap[t.value] || 'bg-gray-500'}`} style={{ width: `${pct}%`, minWidth: '2px' }} />
          })}
        </div>
      </Tooltip>
    </div>
  )
}

// ─── RAG Semantic Search Panel ────────────────────────────────────────────────
function RagQueryPanel({ filterUniverse }) {
  const [query,   setQuery]   = useState('')
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)

  const search = async () => {
    if (!query.trim()) return
    setLoading(true)
    try {
      const params = {}
      if (filterUniverse) params.universe_id = parseInt(filterUniverse)
      const r = await failureApi.queryFailures(query.trim(), params)
      setResults(r.data || [])
    } catch { toast.error('Lỗi RAG search') }
    finally { setLoading(false) }
  }

  return (
    <div className="border-t border-gray-800 p-3 flex-shrink-0">
      <div className="flex items-center gap-1.5 mb-2">
        <Sparkles size={11} className="text-orange-400" />
        <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">RAG Similarity Search</p>
        <Tooltip text="Tìm kiếm ngữ nghĩa (vector similarity) — nhập mô tả kịch bản hoặc ngữ cảnh, AI tìm các thất bại tương tự nhất từ ChromaDB. Dùng để preview trước khi Orchestrator tự inject." position="top" maxWidth={320}>
          <Info size={10} className="text-gray-600 cursor-help" />
        </Tooltip>
      </div>
      <div className="flex gap-2 sm:gap-3 md:gap-4 mb-2">
        <Tooltip text="Nhập mô tả tập kịch bản hoặc ngữ cảnh — AI tìm thất bại tương tự để bạn biết cần tránh gì. Nhấn Enter để tìm." position="top" maxWidth={300} className="flex-1">
          <input
            value={query} onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && search()}
            placeholder="VD: cảnh chia tay cảm xúc cao trào..."
            className={`${INPUT} text-xs py-1.5`}
          />
        </Tooltip>
        <Tooltip text="Chạy tìm kiếm AI trong ChromaDB — tìm các thất bại có vector gần nhất với ngữ cảnh bạn nhập" position="left" maxWidth={240}>
          <button onClick={search} disabled={loading || !query.trim()} className={`${BTN_PRIMARY} px-2.5 py-1.5`}>
            {loading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
          </button>
        </Tooltip>
        {results !== null && (
          <Tooltip text="Xóa kết quả tìm kiếm" position="left" maxWidth={160}>
            <button onClick={() => { setResults(null); setQuery('') }} className={ICON_BTN}><X size={12} /></button>
          </Tooltip>
        )}
      </div>
      {results !== null && (
        <div className="space-y-1.5 max-h-44 overflow-y-auto">
          {results.length === 0 ? (
            <p className="text-xs text-gray-600 text-center py-2">Không tìm thấy thất bại tương tự</p>
          ) : results.map((r, i) => {
            const meta = typeMeta(r.failure_type)
            return (
              <div key={i} className={`p-2 rounded-lg ${meta.bg} border ${meta.border}`}>
                <div className="flex items-center gap-1.5 mb-0.5 min-w-0">
                  <span className="text-[9px] flex-shrink-0">⛔</span>
                  <span className={`text-[9px] font-medium flex-shrink-0 ${meta.color}`}>{meta.label}</span>
                  <span className="text-[10px] font-semibold text-white truncate min-w-0 flex-1 ml-1">{r.title}</span>
                </div>
                {r.lesson && (
                  <p className="text-xs text-gray-500 pl-3 leading-relaxed line-clamp-2 break-words">💡 {r.lesson}</p>
                )}
                {r.never_again && (
                  <p className="text-xs text-red-400/60 pl-3 leading-relaxed line-clamp-1 break-words">⛔ {r.never_again}</p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Quick Add Panel (right panel Tab 2) ─────────────────────────────────────
function QuickAddPanel({ onSaved, onCancel, universes }) {
  const [saving,     setSaving] = useState(false)
  const [universeId, setUni]    = useState('')

  const handleSave = async (data) => {
    setSaving(true)
    try {
      await failureApi.createEntry({ ...data, universe_id: universeId ? parseInt(universeId) : null })
      toast.success('Đã thêm vào Failure Library!')
      onSaved()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi khi thêm') }
    finally { setSaving(false) }
  }

  return (
    <div className="p-3 flex-1 overflow-y-auto min-h-0">
      <div className="mb-3">
        <Tooltip text="Gắn vào vũ trụ cụ thể hoặc để trống để áp dụng toàn cầu — tất cả vũ trụ đều nhận thất bại này" position="top" maxWidth={270} className="w-full">
          <label className={LABEL}>Vũ trụ áp dụng</label>
        </Tooltip>
        <select value={universeId} onChange={e => setUni(e.target.value)} className={SELECT}>
          <option value="">🌐 Toàn cầu</option>
          {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </div>
      <EntryForm onSave={handleSave} onCancel={onCancel} saveLabel="Thêm vào Library" saving={saving} />
    </div>
  )
}

// ─── FailureBot ───────────────────────────────────────────────────────────────
function FailureBot({ onSaved, universes }) {
  const [messages, setMessages] = useState([{
    role: 'assistant',
    content: `Tao là FailureBot — tao lưu lại thất bại của mày thành bài học có hệ thống.\n\nKhông phải để dằn vặt — mà để Agent biết TRÁNH gì trước khi viết tập mới.\n\nMô tả một video chết của mày: chuyện gì xảy ra, tại sao mày nghĩ nó fail?`,
  }])
  const [input,          setInput]      = useState('')
  const [loading,        setLoading]    = useState(false)
  const [draft,          setDraft]      = useState(null)
  const [selUni,         setSelUni]     = useState('')
  const [pendingContext, setPendingCtx] = useState(null)
  const bottomRef                       = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading, draft])

  const send = async () => {
    if (!input.trim() || loading) return
    const userMsg = input.trim()
    setInput('')
    setMessages(p => [...p, { role: 'user', content: userMsg }])
    setLoading(true)
    const followUpCtx = pendingContext
    setPendingCtx(null)
    try {
      const r = await failureApi.chatbotParse({
        description:       userMsg,
        follow_up_context: followUpCtx || undefined,
      })
      const d = r.data
      if (!d) return
      if (d.follow_up) {
        setPendingCtx(followUpCtx ? `${followUpCtx}\nBổ sung: ${userMsg}` : userMsg)
        setMessages(p => [...p, { role: 'assistant', content: d.follow_up }])
      } else {
        setDraft(d.draft)
        const meta = typeMeta(d.draft.failure_type)
        const lines = [
          `Tao parse ra:\n\n**[${meta.label}]** ${d.draft.title}`,
          d.draft.what_happened && `Chuyện gì xảy ra: "${d.draft.what_happened}"`,
          d.draft.root_cause    && `Nguyên nhân gốc: ${d.draft.root_cause}`,
          d.draft.lesson        && `→ Bài học: ${d.draft.lesson}`,
          d.draft.never_again   && `⛔ Never again: ${d.draft.never_again}`,
          '\nChỉnh sửa bên dưới nếu cần, rồi lưu vào Library.',
        ].filter(Boolean).join('\n')
        setMessages(p => [...p, { role: 'assistant', content: lines }])
      }
    } catch { toast.error('FailureBot lỗi — hãy thử lại') }
    finally { setLoading(false) }
  }

  const confirm = async () => {
    if (!draft) return
    setLoading(true)
    try {
      await failureApi.chatbotConfirm({
        draft,
        universe_id: selUni ? parseInt(selUni) : null,
      })
      toast.success('Đã lưu vào Failure Library!')
      setDraft(null)
      setSelUni('')
      setMessages(p => [...p, {
        role: 'assistant',
        content: '✅ Lưu rồi. Pattern này sẽ được Agent check trước mỗi tập.\n\nMày còn video nào muốn tao phân tích không?',
      }])
      onSaved?.()
    } catch { toast.error('Lưu thất bại') }
    finally { setLoading(false) }
  }

  const clearChat = () => {
    setMessages([{ role: 'assistant', content: 'Bắt đầu lại — mô tả video nào chết và tại sao mày nghĩ nó fail?' }])
    setDraft(null)
    setInput('')
    setPendingCtx(null)
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3 min-h-0">
        {messages.map((m, i) => (
          <div key={i} className={`flex gap-2 sm:gap-3 md:gap-4 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${m.role === 'user' ? 'bg-red-500/20' : 'bg-gray-800'}`}>
              {m.role === 'user' ? <User size={11} className="text-red-400" /> : <Bot size={11} className="text-gray-500" />}
            </div>
            <div className={`rounded-xl p-2.5 text-xs leading-relaxed max-w-[85%] whitespace-pre-line break-words ${m.role === 'user' ? 'bg-red-500/15 text-white' : 'bg-gray-900 text-gray-400'}`}>
              {m.content}
            </div>
          </div>
        ))}
        {loading && !draft && (
          <div className="flex gap-2 sm:gap-3 md:gap-4">
            <div className="w-6 h-6 rounded-full bg-gray-800 flex items-center justify-center flex-shrink-0">
              <Loader2 size={11} className="text-gray-500 animate-spin" />
            </div>
            <div className="bg-gray-900 rounded-xl p-2.5 text-xs text-gray-500 flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-gray-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 bg-gray-600 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-1.5 h-1.5 bg-gray-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Draft editor */}
      <AnimatePresence>
        {draft && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="mx-3 mb-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 overflow-hidden flex-shrink-0"
          >
            <p className="text-[10px] font-bold text-red-300 mb-2 flex items-center gap-1">
              <CheckCircle size={11} /> Draft — Chỉnh sửa trước khi lưu
            </p>
            <div className="space-y-2 sm:space-y-3 md:space-y-4 mb-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                <div>
                  <label className="text-[9px] text-gray-500 block mb-0.5">Loại thất bại</label>
                  <select className={SELECT + ' py-2 text-xs'} value={draft.failure_type || 'custom'}
                    onChange={e => setDraft(p => ({ ...p, failure_type: e.target.value }))}>
                    {FAILURE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[9px] text-gray-500 block mb-0.5">Retention (%)</label>
                  <input type="number" min={0} max={100} className={INPUT + ' py-2 text-xs'}
                    value={draft.retention_rate ?? ''} onChange={e => setDraft(p => ({ ...p, retention_rate: e.target.value ? parseFloat(e.target.value) : null }))} />
                </div>
              </div>
              <div>
                <label className="text-[9px] text-gray-500 block mb-0.5">Tiêu đề</label>
                <input className={INPUT + ' py-2 text-xs'} value={draft.title || ''}
                  onChange={e => setDraft(p => ({ ...p, title: e.target.value }))} />
              </div>
              <div>
                <label className="text-[9px] text-gray-500 block mb-0.5">Chuyện gì xảy ra?</label>
                <textarea rows={2} className={TEXTAREA + ' py-2 text-xs'} value={draft.what_happened || ''}
                  onChange={e => setDraft(p => ({ ...p, what_happened: e.target.value }))} />
              </div>
              <div>
                <label className="text-[9px] text-gray-500 block mb-0.5">🔍 Nguyên nhân gốc</label>
                <input className={INPUT + ' py-2 text-xs'} value={draft.root_cause || ''}
                  onChange={e => setDraft(p => ({ ...p, root_cause: e.target.value }))} />
              </div>
              <div>
                <label className="text-[9px] text-gray-500 block mb-0.5">💡 Bài học</label>
                <textarea rows={2} className={TEXTAREA + ' py-2 text-xs'} value={draft.lesson || ''}
                  onChange={e => setDraft(p => ({ ...p, lesson: e.target.value }))} />
              </div>
              <div>
                <label className="text-[9px] text-red-400/70 block mb-0.5">⛔ Never again</label>
                <input className={INPUT + ' py-2 text-xs'} value={draft.never_again || ''}
                  onChange={e => setDraft(p => ({ ...p, never_again: e.target.value }))} />
              </div>
              <Tooltip text="Gắn vào vũ trụ cụ thể — hoặc để trống để áp dụng toàn cầu" position="top" maxWidth={250} className="w-full">
                <select className={SELECT + ' py-2 text-xs'} value={selUni} onChange={e => setSelUni(e.target.value)}>
                  <option value="">🌐 Toàn cầu (tất cả vũ trụ)</option>
                  {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </Tooltip>
            </div>
            <div className="flex gap-2 sm:gap-3 md:gap-4">
              <Tooltip text="Lưu post-mortem vào Failure Library và tự động index vào ChromaDB RAG" position="top" maxWidth={280} className="flex-1">
                <button onClick={confirm} disabled={loading} className={`${BTN_PRIMARY} text-xs px-3 py-1.5 w-full`}>
                  <CheckCircle size={11} /> {loading ? 'Đang lưu…' : 'Lưu vào Library'}
                </button>
              </Tooltip>
              <Tooltip text="Bỏ draft — không lưu" position="top" maxWidth={160}>
                <button onClick={() => setDraft(null)} className={ICON_BTN}><X size={12} /></button>
              </Tooltip>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Input area */}
      <div className="p-3 border-t border-gray-800 flex-shrink-0">
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <Tooltip
            text={pendingContext
              ? 'Trả lời câu hỏi của FailureBot để bổ sung thêm thông tin cho phân tích'
              : 'Mô tả video chết — view bao nhiêu, thoát ở đâu, comment tiêu cực nói gì. Nhấn Enter để gửi, Shift+Enter xuống dòng.'}
            position="top" maxWidth={320} className="flex-1"
          >
            <textarea
              value={input} onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), send())}
              placeholder={pendingContext ? 'Trả lời câu hỏi của FailureBot...' : 'Video nào chết? Mô tả chi tiết... (Enter gửi)'}
              className={`${TEXTAREA} flex-1 text-xs ${pendingContext ? 'border-orange-500/30' : ''}`}
              rows={2}
            />
          </Tooltip>
          <div className="flex flex-col gap-1">
            <Tooltip text="Gửi để FailureBot phân tích và tạo post-mortem có cấu trúc (Enter)" position="left" maxWidth={240}>
              <button onClick={send} disabled={loading || !input.trim()} className={`${BTN_PRIMARY} px-2.5 py-2`}>
                <Send size={13} />
              </button>
            </Tooltip>
            <Tooltip text="Xóa lịch sử chat và bắt đầu phân tích thất bại mới" position="left" maxWidth={220}>
              <button onClick={clearChat} className={ICON_BTN}><RotateCcw size={12} /></button>
            </Tooltip>
          </div>
        </div>
        {pendingContext && (
          <p className="text-[10px] text-orange-400/70 mt-1.5 flex items-center gap-1">
            <Info size={9} /> FailureBot đang hỏi thêm thông tin — hãy trả lời để hoàn thiện phân tích
          </p>
        )}
      </div>
    </div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function FailureLibraryPage() {
  const { user }                            = useAuth()
  const isAdmin                             = ['admin', 'superadmin', 'manager'].includes(user?.role)
  const [entries,        setEntries]        = useState([])
  const [loading,        setLoading]        = useState(true)
  const [universes,      setUniverses]      = useState([])
  const [activeType,     setActiveType]     = useState(null)
  const [filterUniverse, setFilterUniverse] = useState('')
  const [search,         setSearch]         = useState('')
  const [stats,          setStats]          = useState(null)
  const [reindexing,     setReindexing]     = useState(false)
  const [deleteTarget,   setDeleteTarget]   = useState(null)
  const [editTarget,     setEditTarget]     = useState(null)
  const [showAddModal,   setShowAddModal]   = useState(false)
  const [rightTab,       setRightTab]       = useState('bot')
  const [showRightPanel, setShowRightPanel] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const [eRes, sRes, uRes] = await Promise.all([
        failureApi.listEntries({
          ...(activeType     ? { failure_type: activeType }              : {}),
          ...(filterUniverse ? { universe_id: parseInt(filterUniverse) } : {}),
        }),
        failureApi.stats(),
        universeApi.listUniverses(),
      ])
      setEntries(eRes.data ?? [])
      setStats(sRes.data)
      const uList = uRes.data?.items ?? uRes.data ?? []
      setUniverses(Array.isArray(uList) ? uList : [])
    } catch { toast.error('Không thể tải Failure Library') }
    finally { setLoading(false) }
  }, [activeType, filterUniverse])

  useEffect(() => { reload() }, [reload])

  const confirmDelete = async () => {
    const id = deleteTarget
    setDeleteTarget(null)
    try {
      await failureApi.deleteEntry(id)
      toast.success('Đã xóa')
      setEntries(p => p.filter(e => e.id !== id))
      reload()
    } catch { toast.error('Xóa thất bại') }
  }

  const handleReindex = async () => {
    setReindexing(true)
    try {
      const r = await failureApi.reindex()
      toast.success(`Đã reindex ${r.data?.indexed ?? '?'} entries vào ChromaDB!`)
    } catch { toast.error('Lỗi reindex') }
    finally { setReindexing(false) }
  }

  const sq = search.toLowerCase().trim()
  const filtered = sq
    ? entries.filter(e =>
        e.title?.toLowerCase().includes(sq) ||
        (e.what_happened || '').toLowerCase().includes(sq) ||
        (e.root_cause    || '').toLowerCase().includes(sq) ||
        (e.lesson        || '').toLowerCase().includes(sq)
      )
    : entries

  const byType = {}
  for (const e of filtered) {
    byType[e.failure_type] = byType[e.failure_type] || []
    byType[e.failure_type].push(e)
  }

  const RIGHT_TABS = [
    { id: 'bot', label: 'FailureBot', icon: Bot,  tip: 'Chat với AI — mô tả video chết bằng ngôn ngữ tự nhiên, FailureBot phân tích và tạo post-mortem có cấu trúc tự động' },
    { id: 'add', label: 'Thêm Nhanh', icon: Plus, tip: 'Điền form trực tiếp để thêm thất bại không qua chatbot — nhanh hơn khi bạn đã có đủ dữ liệu' },
  ]

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* ── LEFT — Failure Log ───────────────────────────── */}
      <div className={`flex-1 flex flex-col overflow-hidden border-r border-gray-800 min-w-0 ${showRightPanel ? 'hidden lg:flex' : 'flex'}`}>
        <div className="p-4 sm:p-5 pb-3 border-b border-gray-800 flex-shrink-0">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold bg-gradient-to-r from-red-400 to-orange-400 bg-clip-text text-transparent flex items-center gap-2 sm:gap-3 md:gap-4">
                <AlertOctagon size={20} className="text-red-400" /> Thư Viện Thất Bại
              </h1>
              <p className="text-xs text-gray-500 mt-0.5">
                "Tao đốt tiền để mày không phải đốt nữa" — Agent check trước mỗi tập
              </p>
            </div>
            <div className="flex gap-1 items-center">
              {isAdmin && (
                <>
                  <Tooltip text="Thêm post-mortem mới bằng form trực tiếp — nhập đầy đủ loại thất bại, mô tả, nguyên nhân, bài học và metric" position="bottom" maxWidth={290}>
                    <button
                      onClick={() => setShowAddModal(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-medium transition-colors"
                    >
                      <Plus size={12} /> Thêm
                    </button>
                  </Tooltip>
                  <Tooltip text="Reindex toàn bộ Failure Library vào ChromaDB — chạy khi RAG search trả kết quả không chính xác hoặc sau khi import nhiều entries cùng lúc" position="bottom" maxWidth={310}>
                    <button onClick={handleReindex} disabled={reindexing} className={ICON_BTN}>
                      <RotateCcw size={13} className={reindexing ? 'animate-spin text-yellow-400' : ''} />
                    </button>
                  </Tooltip>
                </>
              )}
              <Tooltip text="Tải lại danh sách từ server" position="bottom" maxWidth={200}>
                <button onClick={reload} disabled={loading} className={ICON_BTN}>
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                </button>
              </Tooltip>
              <button
                onClick={() => setShowRightPanel(v => !v)}
                className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/30 text-orange-300 transition-all"
              >
                <ChevronRight size={14} className={showRightPanel ? 'rotate-180' : ''} />
              </button>
            </div>
          </div>

          {/* Search */}
          <div className="relative mb-2">
            <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
            <Tooltip text="Tìm kiếm text trong tiêu đề, mô tả, nguyên nhân và bài học. Dùng RAG Search ở dưới để tìm bằng AI ngữ nghĩa." position="bottom" maxWidth={290} className="w-full">
              <input
                className={INPUT + ' pl-8 pr-8'}
                placeholder="Tìm theo tiêu đề, mô tả, nguyên nhân…"
                value={search} onChange={e => setSearch(e.target.value)}
              />
            </Tooltip>
            {search && (
              <Tooltip text="Xóa tìm kiếm" position="right" maxWidth={130}>
                <button onClick={() => setSearch('')} className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-gray-600 hover:text-white hover:bg-gray-800 transition-colors">
                  <X size={12} />
                </button>
              </Tooltip>
            )}
          </div>

          {/* Universe filter */}
          <div className="mb-2">
            <Tooltip text="Lọc theo vũ trụ — hiển thị cả entries toàn cầu (global) + entries riêng của vũ trụ đó" position="bottom" maxWidth={270} className="w-full">
              <select className={SELECT + ' text-sm'} value={filterUniverse} onChange={e => setFilterUniverse(e.target.value)}>
                <option value="">🌐 Tất cả vũ trụ</option>
                {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </Tooltip>
          </div>

          {/* Type filter chips */}
          <div className="flex flex-nowrap sm:flex-wrap gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 sm:mx-0 sm:px-0 sm:overflow-visible">
            <Tooltip text="Hiển thị tất cả thất bại từ mọi loại" position="bottom" maxWidth={200} className="flex-shrink-0">
              <button
                onClick={() => setActiveType(null)}
                className={`text-xs px-3 py-1.5 rounded-full border transition-all whitespace-nowrap ${!activeType ? 'border-gray-600 text-white bg-gray-800' : 'border-gray-700 text-gray-500 hover:text-gray-300'}`}
              >
                Tất cả {filtered.length > 0 ? `(${filtered.length})` : ''}
              </button>
            </Tooltip>
            {FAILURE_TYPES.map(t => {
              const count = stats?.by_type?.[t.value] || 0
              return (
                <Tooltip key={t.value} text={`${t.tip}${count > 0 ? ` — ${count} entries` : ' — chưa có entry'}`} position="bottom" maxWidth={270} className="flex-shrink-0">
                  <button
                    onClick={() => setActiveType(activeType === t.value ? null : t.value)}
                    className={`text-xs px-2.5 py-1.5 rounded-full border transition-all whitespace-nowrap ${activeType === t.value ? `${t.bg} ${t.border} ${t.color}` : 'border-gray-700 text-gray-500 hover:text-gray-300'}`}
                  >
                    {t.label} {count > 0 && `(${count})`}
                  </button>
                </Tooltip>
              )
            })}
          </div>
        </div>

        {/* Stats bar */}
        <StatsBar stats={stats} />

        {/* Entry list */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 pb-5">
          {loading ? (
            <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 pt-2">
              {[1, 2, 3, 4, 5].map(i => <SkeletonCard key={i} />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20 text-gray-500">
              <AlertOctagon size={40} className="mx-auto mb-3 sm:mb-4 md:mb-5 opacity-20" />
              <p className="font-semibold text-sm break-words">
                {search ? `Không tìm thấy "${search}"` : 'Failure Library còn trống.'}
              </p>
              {!search && (
                <p className="text-xs mt-1.5 text-gray-600">
                  {isAdmin ? 'Đây là điều tốt — nhưng mọi thất bại đều đáng ghi lại. Mô tả với FailureBot bên phải.' : 'Chưa có thất bại nào được ghi lại.'}
                </p>
              )}
            </div>
          ) : activeType ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-2 sm:gap-3 md:gap-4 pt-2">
              {filtered.map(e => (
                <FailureEntryCard key={e.id} entry={e} isAdmin={isAdmin}
                  onDelete={id => setDeleteTarget(id)} onEdit={setEditTarget} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-6 pt-2">
              {FAILURE_TYPES.map(t => {
                const typeEntries = byType[t.value]
                if (!typeEntries?.length) return null
                return (
                  <div key={t.value}>
                    <Tooltip text={t.tip} position="right" maxWidth={260}>
                      <div
                        className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-2 cursor-pointer"
                        onClick={() => setActiveType(t.value)}
                      >
                        <span className={`text-xs font-bold uppercase tracking-wider ${t.color}`}>{t.label}</span>
                        <span className="text-[10px] bg-gray-800 rounded-full px-1.5 py-0.5 text-gray-500">{typeEntries.length}</span>
                      </div>
                    </Tooltip>
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                      {typeEntries.map(e => (
                        <FailureEntryCard key={e.id} entry={e} isAdmin={isAdmin}
                          onDelete={id => setDeleteTarget(id)} onEdit={setEditTarget} />
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── RIGHT — FailureBot / Quick Add + RAG ─────────── */}
      <div className={`${showRightPanel ? 'flex' : 'hidden'} lg:flex w-full lg:w-[380px] lg:flex-shrink-0 flex-col overflow-hidden`}>
        {isAdmin ? (
          <>
            {/* Tab switcher */}
            <div className="p-3 border-b border-gray-800 flex-shrink-0">
              <div className="flex gap-1 p-0.5 bg-gray-900 rounded-xl">
                {RIGHT_TABS.map(tab => {
                  const Icon = tab.icon
                  return (
                    <Tooltip key={tab.id} text={tab.tip} position="bottom" maxWidth={270} className="flex-1">
                      <button
                        onClick={() => setRightTab(tab.id)}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                          rightTab === tab.id
                            ? 'bg-gradient-to-r from-red-600 to-orange-600 text-white shadow'
                            : 'text-gray-400 hover:text-white hover:bg-gray-800'
                        }`}
                      >
                        <Icon size={12} />{tab.label}
                      </button>
                    </Tooltip>
                  )
                })}
              </div>
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-hidden flex flex-col min-h-0">
              <AnimatePresence mode="wait">
                <motion.div
                  key={rightTab}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15 }}
                  className="flex-1 flex flex-col overflow-hidden min-h-0"
                >
                  {rightTab === 'bot'
                    ? <FailureBot onSaved={reload} universes={universes} />
                    : <QuickAddPanel onSaved={() => { reload(); setRightTab('bot') }} onCancel={() => setRightTab('bot')} universes={universes} />
                  }
                </motion.div>
              </AnimatePresence>
            </div>
          </>
        ) : (
          <div className="p-5 border-b border-gray-800 flex-shrink-0 flex flex-col items-center text-center gap-2">
            <Bot size={22} className="text-gray-700" />
            <p className="text-xs text-gray-500">Chỉ admin mới có thể thêm thất bại mới qua FailureBot hoặc form nhanh.</p>
          </div>
        )}

        {/* RAG Semantic Search always at bottom */}
        <RagQueryPanel filterUniverse={filterUniverse} />
      </div>

      {/* ── Modals ────────────────────────────────────────── */}
      <AnimatePresence>
        {showAddModal && (
          <AddModal
            onClose={() => setShowAddModal(false)}
            onSaved={() => { setShowAddModal(false); reload() }}
            universes={universes}
          />
        )}
        {editTarget && (
          <EditModal
            entry={editTarget}
            onClose={() => setEditTarget(null)}
            onSaved={() => { setEditTarget(null); reload() }}
          />
        )}
        {deleteTarget && (
          <ConfirmModal
            title="Xóa Failure Entry?"
            message="Post-mortem này sẽ bị xóa vĩnh viễn khỏi Failure Library và ChromaDB RAG index. Thao tác không thể hoàn tác."
            onConfirm={confirmDelete}
            onCancel={() => setDeleteTarget(null)}
            confirmLabel="Xóa entry"
          />
        )}
      </AnimatePresence>
    </div>
  )
}




