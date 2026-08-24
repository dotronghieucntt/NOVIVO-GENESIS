import { useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Globe, Plus, Flame, BookOpen, Users, Trash2,
  X, Check, Zap, RefreshCw,
  Layers, Eye, AlertTriangle, Clock, Copy, Sparkles, Loader2,
  Search, CheckCircle2, XCircle, Activity, Brain,
  Info, Target, Lock, Save,
} from 'lucide-react'
import { universeApi, graphApi, resetBackendCheck } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { asArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, SELECT, BTN_PRIMARY, BTN_GHOST, ICON_BTN, CARD } from '@/lib/uiTokens'

// ─── Tooltip ─────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center break-words">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Constants ───────────────────────────────────────────────────────────────
const RULE_CATEGORY_LABELS = {
  hook: 'Hook 3s', retention: 'Giữ chân', pacing: 'Nhịp độ',
  visual: 'Hình ảnh', audio: 'Âm thanh', structure: 'Cấu trúc', engagement: 'Tương tác',
}
const RULE_CATEGORY_COLORS = {
  hook: 'text-red-400 bg-red-500/10', retention: 'text-yellow-400 bg-yellow-500/10',
  pacing: 'text-orange-400 bg-orange-500/10', visual: 'text-blue-400 bg-blue-500/10',
  audio: 'text-purple-400 bg-purple-500/10', structure: 'text-green-400 bg-green-500/10',
  engagement: 'text-pink-400 bg-pink-500/10',
}
const UNIVERSE_STATUS_COLORS = {
  active:   'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  paused:   'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  archived: 'text-gray-400 bg-gray-500/10 border-gray-500/20',
}
const TARGET_PLATFORMS = [
  { value: 'youtube_shorts', label: 'YouTube Shorts' },
  { value: 'facebook_reels', label: 'Facebook Reels' },
  { value: 'tiktok',         label: 'TikTok' },
  { value: 'instagram',      label: 'Instagram' },
]
// Matches backend MACRO_STAGE_ORDER (models/universe.py) — canonical 6-stage Biblical arc.
// Legacy values (troi_day, bien_co) can still appear on old records; falls back to raw slug via `|| stage`.
const STAGES       = ['khai_sinh', 'sa_nga', 'dong_hoang', 'phuc_sinh', 'cuc_thinh', 'khai_huyen']
const STAGE_LABELS = {
  khai_sinh: 'Khai Sinh', sa_nga: 'Sa Ngã', dong_hoang: 'Đồng Hoang',
  phuc_sinh: 'Phục Sinh', cuc_thinh: 'Vương Quốc', khai_huyen: 'Khải Huyền',
  troi_day: 'Trỗi Dậy', bien_co: 'Biến Cố',
}
const STAGE_COLORS = {
  khai_sinh: 'text-green-400', sa_nga: 'text-red-400', dong_hoang: 'text-orange-400',
  phuc_sinh: 'text-violet-400', cuc_thinh: 'text-amber-400', khai_huyen: 'text-cyan-400',
  troi_day: 'text-green-400', bien_co: 'text-red-400',
}
const STAGE_BG = {
  khai_sinh: 'bg-green-500/15', sa_nga: 'bg-red-500/15', dong_hoang: 'bg-orange-500/15',
  phuc_sinh: 'bg-violet-500/15', cuc_thinh: 'bg-amber-500/15', khai_huyen: 'bg-cyan-500/15',
  troi_day: 'bg-green-500/15', bien_co: 'bg-red-500/15',
}

function targetPlatformLabel(v) {
  return TARGET_PLATFORMS.find(p => p.value === v)?.label || v || 'Chưa xác định'
}
function normalizeUniverseList(data) {
  if (!Array.isArray(data)) return []
  return data.filter(Boolean)
}

// ─── InlineEdit ──────────────────────────────────────────────────────────────
function InlineEdit({ value, onSave, multiline = false }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft]     = useState(value)
  const save = () => { onSave(draft); setEditing(false) }
  if (!editing) return (
    <Tooltip text="Click để chỉnh sửa nội dung này." position="right" maxWidth={180}>
      <span onClick={() => { setDraft(value); setEditing(true) }}
        className="cursor-pointer hover:text-violet-400 transition-colors">
        {value || <span className="text-gray-500 italic text-xs">Click để sửa…</span>}
      </span>
    </Tooltip>
  )
  return (
    <span className="flex items-start gap-1 w-full">
      {multiline
        ? <textarea value={draft} onChange={e => setDraft(e.target.value)} className={INPUT + ' min-h-[60px] flex-1'} autoFocus />
        : <input value={draft} onChange={e => setDraft(e.target.value)} className={INPUT + ' flex-1'}
            onKeyDown={e => e.key === 'Enter' && save()} autoFocus />
      }
      <Tooltip text="Lưu thay đổi."><button onClick={save} className={BTN_PRIMARY + ' !px-2 !py-1 flex-shrink-0'}><Check size={13} /></button></Tooltip>
      <Tooltip text="Hủy chỉnh sửa."><button onClick={() => setEditing(false)} className={ICON_BTN + ' flex-shrink-0'}><X size={13} /></button></Tooltip>
    </span>
  )
}

// ─── History input hook ───────────────────────────────────────────────────────
const HISTORY_KEY = 'novivo_universe_form_history'
function useFormHistory() {
  const load = () => { try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]') } catch { return [] } }
  const save = (form, society) => {
    const prev = load()
    const entry = { ts: Date.now(), form, society }
    const next = [entry, ...prev.filter(e => e.form.name !== form.name)].slice(0, 5)
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
  }
  return { load, save }
}

// ─── HistorySuggest — dropdown gợi ý lịch sử nhập ────────────────────────────
function HistorySuggest({ history, onSelect, onClear }) {
  if (!history.length) return null
  return (
    <div className="mb-4 p-3 rounded-xl border border-violet-500/20 bg-violet-500/5">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] text-violet-400 font-semibold uppercase tracking-wide">Lịch sử nhập gần đây</span>
        <button onClick={onClear} className="text-[10px] text-gray-600 hover:text-gray-400 transition-colors py-1.5 -my-1.5">Xóa lịch sử</button>
      </div>
      <div className="flex flex-col gap-1">
        {history.map((entry, i) => (
          <button key={i} onClick={() => onSelect(entry)}
            className="text-left px-3 py-2 rounded-lg text-xs text-gray-300 hover:bg-white/8 hover:text-white transition-all flex items-center gap-2 group">
            <Clock size={11} className="text-gray-600 flex-shrink-0" />
            <span className="font-medium text-violet-300 min-w-0 truncate">{entry.form.name}</span>
            <span className="text-gray-600 min-w-0 truncate">— {entry.form.genre}</span>
            <span className="ml-auto text-[10px] text-gray-700 group-hover:text-gray-500 flex-shrink-0">
              {new Date(entry.ts).toLocaleDateString('vi-VN')}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── CreateUniverseModal ─────────────────────────────────────────────────────
function CreateUniverseModal({ onClose, onCreated }) {
  const [step, setStep] = useState(1)
  const [form, setForm] = useState({
    name: '', description: '', genre: '', platform: 'YouTube Shorts',
    target_platform: 'youtube_shorts',
    library_source: 'external',
  })
  const [society, setSociety] = useState({
    supreme_name: '', supreme_description: '',
    angel_tier_notes: '', protagonist_tier_notes: '',
    laws_supreme_taboo: '', enemy_external: '', enemy_internal: '', enemy_invisible: '',
  })
  const [saving, setSaving] = useState(false)
  const { load: loadHistory, save: saveHistory } = useFormHistory()
  const [history, setHistory] = useState(() => loadHistory())
  const canStep1 = form.name.trim() && form.description.trim() && form.genre.trim()

  const applyHistory = (entry) => {
    setForm(entry.form)
    setSociety(entry.society)
  }
  const clearHistory = () => {
    localStorage.removeItem(HISTORY_KEY)
    setHistory([])
  }

  // Khởi tạo nhanh — bỏ qua wizard, tạo thẳng bộ khung chạy được ngay.
  const [qsName, setQsName] = useState('')
  const [qsNiche, setQsNiche] = useState('')
  const [qsLoading, setQsLoading] = useState(false)
  const runQuickStart = async () => {
    if (!qsName.trim()) { toast.error('Nhập tên vũ trụ để khởi tạo nhanh'); return }
    setQsLoading(true)
    try {
      const r = await universeApi.quickStartUniverse({
        name: qsName.trim(),
        niche: qsNiche.trim() || undefined,
        target_platform: form.target_platform,
        platform: form.target_platform,
      })
      const created = r?.data
      if (!created?.universe_id) throw new Error('Server không trả về vũ trụ vừa tạo')
      const n = created.created ?? {}
      toast.success(
        `Đã dựng "${created.universe_name}" — ${(n.rules || []).length} luật, ` +
        `${(n.formulas || []).length} công thức, sẵn sàng sinh kịch bản.`
      )
      onCreated({ id: created.universe_id, name: created.universe_name, slug: created.universe_slug })
    } catch (e) {
      toast.error(e?.response?.data?.detail || e?.message || 'Khởi tạo nhanh thất bại')
    } finally { setQsLoading(false) }
  }

  const [aiDesc, setAiDesc] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const runAiGenerate = async () => {
    if (!aiDesc.trim()) { toast.error('Nhập mô tả ý tưởng để AI điền giúp bạn'); return }
    setAiLoading(true)
    try {
      const r = await universeApi.generateUniverseDraft({
        description: aiDesc.trim(),
        target_platform: form.target_platform,
      })
      const draft = r?.data
      if (!draft?.form || !draft?.society) throw new Error('AI trả về thiếu dữ liệu')
      setForm(prev => ({
        ...prev,
        name: draft.form.name || prev.name,
        genre: draft.form.genre || prev.genre,
        description: draft.form.description || prev.description,
        platform: draft.form.platform || prev.platform,
        target_platform: draft.form.target_platform || prev.target_platform,
        library_source: draft.form.library_source || prev.library_source,
      }))
      setSociety(prev => ({
        ...prev,
        supreme_name: draft.society.supreme_name || prev.supreme_name,
        supreme_description: draft.society.supreme_description || prev.supreme_description,
        angel_tier_notes: draft.society.angel_tier_notes || prev.angel_tier_notes,
        protagonist_tier_notes: draft.society.protagonist_tier_notes || prev.protagonist_tier_notes,
        laws_supreme_taboo: draft.society.laws_supreme_taboo || prev.laws_supreme_taboo,
        enemy_external: draft.society.enemy_external || prev.enemy_external,
        enemy_internal: draft.society.enemy_internal || prev.enemy_internal,
        enemy_invisible: draft.society.enemy_invisible || prev.enemy_invisible,
      }))
      toast.success('AI đã điền xong! Xem & chỉnh sửa rồi ấn Tạo.')
    } catch (e) {
      toast.error(e?.response?.data?.detail || e?.message || 'AI không thể sinh — thử lại')
    } finally { setAiLoading(false) }
  }

  const submit = async () => {
    if (step === 1) {
      if (!canStep1) { toast.error('Điền đầy đủ thông tin cơ bản'); return }
      setStep(2); return
    }
    if (!society.supreme_name.trim()) { toast.error('Tên Thượng Đế không được để trống'); return }
    setSaving(true)
    let createdUniverse = null
    try {
      resetBackendCheck()
      const r = await universeApi.createUniverse(form)
      if (r?._offline || r?.data === null) throw new Error('Backend đang offline — vui lòng khởi động server và thử lại')
      if (!r?.data?.id) throw new Error('Server không trả về dữ liệu hợp lệ')
      createdUniverse = r.data
      await universeApi.upsertSociety(r.data.id, society)
      saveHistory(form, society)
      toast.success('Đã tạo vũ trụ + Xã Hội Vạn Vật!')
      onCreated(r.data)
    } catch (e) {
      if (createdUniverse) {
        // Universe was created but society upsert failed — don't strand it silently.
        // Surface it in the list so the founder can finish setup from SocietyWizard instead of retrying and creating a duplicate.
        toast.error('Đã tạo vũ trụ nhưng lưu Xã Hội Vạn Vật thất bại — mở lại vũ trụ để thiết lập Xã Hội Vạn Vật.')
        onCreated(createdUniverse)
      } else {
        toast.error(e?.response?.data?.detail || e?.message || 'Không thể tạo vũ trụ')
      }
    } finally { setSaving(false) }
  }

  const F = ({ label, tip, required, children }) => (
    <div>
      <label className="text-xs text-gray-400 mb-1.5 flex items-center gap-1 font-medium">
        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
        {tip && <Tooltip text={tip} position="top" maxWidth={220}><Info size={10} className="text-gray-600 cursor-default" /></Tooltip>}
      </label>
      {children}
    </div>
  )

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-stretch md:items-center justify-center md:p-4" onClick={onClose}>
      <motion.div initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.18 }}
        className="bg-gray-900 border-0 md:border md:border-gray-700 rounded-none md:rounded-2xl w-full md:max-w-3xl h-full md:h-auto md:max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}>

        <div className="md:hidden shrink-0 safe-area-top" />

        {/* Header */}
        <div className="px-4 sm:px-7 pt-6 pb-4 border-b border-gray-800 flex-shrink-0">
          <div className="flex items-start justify-between mb-3">
            <div>
              <h3 className="text-xl font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">
                {step === 1 ? '🌌 Thông Tin Cơ Bản' : '🏛️ Xã Hội Vạn Vật'}
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Bước {step}/2 — {step === 1 ? 'Nhập thông tin cơ bản về vũ trụ của bạn' : 'Thiết lập cấu trúc xã hội 7 tầng'}
              </p>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg text-gray-500 hover:text-gray-300 hover:bg-white/8 transition-all flex-shrink-0 mt-0.5">
              <X size={16} />
            </button>
          </div>
          <div className="flex gap-1.5">
            <div className={`flex-1 h-1 rounded-full transition-colors duration-300 ${step >= 1 ? 'bg-violet-500' : 'bg-gray-800'}`} />
            <div className={`flex-1 h-1 rounded-full transition-colors duration-300 ${step >= 2 ? 'bg-violet-500' : 'bg-gray-800'}`} />
          </div>
        </div>

        {/* Body — scrollable */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-7 py-5">

          {step === 1 && (
            <>
              <HistorySuggest history={history} onSelect={applyHistory} onClear={clearHistory} />

              {/* Khởi tạo nhanh — không gọi AI, dựng sẵn khung chạy được */}
              <div className="mb-4 p-3 sm:p-4 rounded-xl border border-emerald-500/25 bg-emerald-500/5">
                <div className="flex items-center justify-between mb-2 gap-2">
                  <span className="text-[11px] text-emerald-300 font-semibold uppercase tracking-wide flex items-center gap-1.5">
                    <Zap size={12} /> Khởi tạo nhanh
                  </span>
                  <span className="text-[10px] text-gray-600 text-right">Bỏ qua wizard — dựng khung chạy được ngay</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input className={INPUT} placeholder="Tên vũ trụ *" value={qsName}
                    onChange={e => setQsName(e.target.value)} disabled={qsLoading} />
                  <input className={INPUT} placeholder="Ngách (tuỳ chọn) — VD: dọn nhà, trồng rau" value={qsNiche}
                    onChange={e => setQsNiche(e.target.value)} disabled={qsLoading} />
                </div>
                <div className="flex justify-end mt-2">
                  <button onClick={runQuickStart} disabled={qsLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed">
                    {qsLoading
                      ? <><Loader2 size={12} className="animate-spin" /> Đang dựng…</>
                      : <><Zap size={12} /> Dựng ngay</>}
                  </button>
                </div>
                <p className="text-[10px] text-gray-600 mt-1.5">
                  Tạo luôn Vũ trụ + Macro Arc (Khai Sinh) + Mùa 1 + 5 luật máu + 3 công thức khởi đầu.
                  Xã Hội Vạn Vật và nhân vật có thể bổ sung sau.
                </p>
              </div>

              {/* Tạo nhanh bằng AI */}
              <div className="mb-4 p-3 sm:p-4 rounded-xl border border-cyan-500/25 bg-cyan-500/5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] text-cyan-300 font-semibold uppercase tracking-wide flex items-center gap-1.5">
                    <Sparkles size={12} /> Tạo nhanh bằng AI
                  </span>
                  <span className="text-[10px] text-gray-600">Nhập ý tưởng → AI điền hết cho bạn</span>
                </div>
                <textarea className={INPUT + ' resize-none'} rows={2}
                  placeholder="VD: Kiến tạo thế giới loài kiến, xã hội phân tầng, nữ hoàng tuyệt đối, kẻ phản loạn nổi dậy…"
                  value={aiDesc} onChange={e => setAiDesc(e.target.value)}
                  disabled={aiLoading} />
                <div className="flex justify-end mt-2">
                  <button onClick={runAiGenerate} disabled={aiLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-cyan-600 to-violet-600 hover:from-cyan-500 hover:to-violet-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed">
                    {aiLoading
                      ? <><Loader2 size={12} className="animate-spin" /> AI đang điền…</>
                      : <><Sparkles size={12} /> Tự điền bằng AI</>}
                  </button>
                </div>
                <p className="text-[10px] text-gray-600 mt-1.5">AI sẽ điền cả Bước 1 & Bước 2 — bạn có thể xem & chỉnh sửa trước khi ấn Tạo.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
                {/* Col 1 */}
                <F label="Tên Vũ Trụ" required tip="Tên duy nhất cho vũ trụ nội dung này. VD: Vũ Trụ Kiến, Thế Giới Đại Dương.">
                  <input className={INPUT} placeholder="VD: Mái Nhà Hai Mặt" value={form.name}
                    onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
                </F>
                <F label="Thể Loại" required tip="Thể loại nội dung giúp AI chọn đúng archetype và cung cấp bối cảnh.">
                  <input className={INPUT} placeholder="Drama, Nature, Khoa học, Timelapse…" value={form.genre}
                    onChange={e => setForm(p => ({ ...p, genre: e.target.value }))} />
                </F>

                {/* Mô tả — full width */}
                <div className="col-span-2">
                  <F label="Mô Tả Cốt Truyện" required tip="Tóm tắt thế giới này về ai, ở đâu, xung đột chính là gì.">
                    <textarea className={INPUT + ' resize-none'} rows={5}
                      placeholder="Khai thác về cuộc chiến ngầm giữa mẹ chồng và nàng dâu — nơi mỗi bữa cơm là một ván cờ, mỗi câu nói đều có hai nghĩa…"
                      value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
                  </F>
                </div>

                <F label="Nền Tảng Đích" tip="Platform chính để phân phối — ảnh hưởng đến thuật toán luật nền tảng được áp dụng.">
                  <select className={SELECT} value={form.target_platform}
                    onChange={e => setForm(p => ({ ...p, target_platform: e.target.value }))}>
                    {TARGET_PLATFORMS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </F>

                <F label="Mô Tả Nền Tảng">
                  <input className={INPUT} placeholder="VD: Short-form drama 60–90s" value={form.platform}
                    onChange={e => setForm(p => ({ ...p, platform: e.target.value }))} />
                </F>

                <div className="col-span-2">
                  <F label="Nguồn Thư Viện AI" tip="Thư viện nào AI sẽ đọc khi lên kế hoạch và viết kịch bản cho vũ trụ này.">
                    <select className={SELECT} value={form.library_source}
                      onChange={e => setForm(p => ({ ...p, library_source: e.target.value }))}>
                      <option value="external">🌐 Kho tư liệu thực tế</option>
                      <option value="none">🚫 Không dùng thư viện</option>
                    </select>
                  </F>
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <div className="flex flex-col gap-4">
              <div className="text-xs text-gray-400 p-3 rounded-xl bg-violet-500/8 border border-violet-500/20 leading-relaxed">
                ℹ️ Thiết lập xã hội 7 tầng — AI dùng để tạo xung đột tự nhiên. Bắt buộc: <span className="text-red-400 font-semibold">Thượng Đế</span> + <span className="text-red-400 font-semibold">Điều Cấm Kỵ</span>.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
                {/* Thượng Đế — full width */}
                <div className="col-span-2 p-4 rounded-xl border border-red-500/20 bg-red-500/5">
                  <label className="text-xs text-red-400 font-semibold mb-3 block">🔴 Thượng Đế — Quyền lực tối cao *</label>
                  <div className="flex flex-col gap-2.5">
                    <input className={INPUT} placeholder="Tên (VD: Danh Dự Gia Đình, Nữ Hoàng Kiến…)"
                      value={society.supreme_name} onChange={e => setSociety(p => ({ ...p, supreme_name: e.target.value }))} />
                    <textarea className={INPUT + ' resize-none'} rows={3}
                      placeholder="Cách thức vận hành quyền lực — ai nắm giữ, cơ chế áp đặt như thế nào…"
                      value={society.supreme_description} onChange={e => setSociety(p => ({ ...p, supreme_description: e.target.value }))} />
                  </div>
                </div>

                {/* Điều Cấm Kỵ — full width */}
                <div className="col-span-2 p-4 rounded-xl border border-red-500/20 bg-red-500/5">
                  <label className="text-xs text-red-400 font-semibold mb-2 block">🔴 Điều Cấm Kỵ Tối Thượng *</label>
                  <textarea className={INPUT + ' resize-none'} rows={3}
                    placeholder="Điều tuyệt đối cấm — vi phạm = drama lớn nhất, toàn hệ thống phản ứng…"
                    value={society.laws_supreme_taboo} onChange={e => setSociety(p => ({ ...p, laws_supreme_taboo: e.target.value }))} />
                </div>

                {/* Thiên Thần */}
                <div className="p-3.5 rounded-xl border border-orange-500/20 bg-orange-500/5">
                  <label className="text-xs text-orange-400 font-semibold mb-2 block">🟠 Tầng Thiên Thần</label>
                  <textarea className={INPUT + ' resize-none'} rows={3}
                    placeholder="Ai là tầng lớp thừa hành trung thành — vai trò, cách họ phục vụ quyền lực…"
                    value={society.angel_tier_notes} onChange={e => setSociety(p => ({ ...p, angel_tier_notes: e.target.value }))} />
                </div>

                {/* Nhân Vật */}
                <div className="p-3.5 rounded-xl border border-green-500/20 bg-green-500/5">
                  <label className="text-xs text-green-400 font-semibold mb-2 block">🟢 Tầng Nhân Vật</label>
                  <textarea className={INPUT + ' resize-none'} rows={3}
                    placeholder="Ai là nhân vật chính với ý chí tự do — động lực, mâu thuẫn nội tâm…"
                    value={society.protagonist_tier_notes} onChange={e => setSociety(p => ({ ...p, protagonist_tier_notes: e.target.value }))} />
                </div>

                {/* Kẻ thù */}
                <div className="col-span-2 p-3.5 rounded-xl border border-gray-700/60 bg-gray-800/30">
                  <label className="text-xs text-gray-400 font-semibold mb-2.5 block">⚔️ Tam Kẻ Thù</label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <p className="text-[10px] text-gray-600 mb-1">Bên ngoài</p>
                      <input className={INPUT} placeholder="VD: Gia đình vợ, thiên tai…"
                        value={society.enemy_external} onChange={e => setSociety(p => ({ ...p, enemy_external: e.target.value }))} />
                    </div>
                    <div>
                      <p className="text-[10px] text-gray-600 mb-1">Bên trong</p>
                      <input className={INPUT} placeholder="VD: Kẻ phản bội, phe đối lập…"
                        value={society.enemy_internal} onChange={e => setSociety(p => ({ ...p, enemy_internal: e.target.value }))} />
                    </div>
                    <div>
                      <p className="text-[10px] text-gray-600 mb-1">Vô hình</p>
                      <input className={INPUT} placeholder="VD: Định kiến xã hội, thời gian…"
                        value={society.enemy_invisible} onChange={e => setSociety(p => ({ ...p, enemy_invisible: e.target.value }))} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-7 py-4 border-t border-gray-800 flex gap-3 flex-shrink-0">
          {step === 2 && (
            <button onClick={() => setStep(1)} className={`${BTN_GHOST} px-5`}>← Quay lại</button>
          )}
          <button onClick={submit} disabled={saving || (step === 1 && !canStep1)}
            className={`flex-1 ${BTN_PRIMARY}`}>
            {saving
              ? <><Loader2 size={14} className="animate-spin" /> Đang tạo…</>
              : step === 1 ? 'Tiếp Theo →' : '🌌 Tạo Vũ Trụ'}
          </button>
        </div>

        <div className="md:hidden shrink-0 safe-area-bottom" />
      </motion.div>
    </div>
  )
}

// ─── AddRuleForm ─────────────────────────────────────────────────────────────
function AddRuleForm({ onAdded }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    category: 'hook', title: '', description: '', priority: 5, is_active: true,
  })
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!form.title.trim() || !form.description.trim()) { toast.error('Nhập tiêu đề và mô tả'); return }
    setSaving(true)
    try {
      const r = await universeApi.createRule(form)
      toast.success(`Đã thêm luật "${r.data.title}"`)
      setForm({ category: 'hook', title: '', description: '', priority: 5, is_active: true })
      setOpen(false)
      onAdded(r.data)
    } catch (e) { toast.error(e?.response?.data?.detail || 'Không thể thêm luật') }
    finally { setSaving(false) }
  }

  return (
    <div>
      <Tooltip text="Tạo luật máu mới — Admin only. Luật được nạp vào System Prompt cho mọi lần gọi AI." position="bottom" maxWidth={240}>
        <button onClick={() => setOpen(p => !p)} className={BTN_PRIMARY + ' text-xs'}>
          <Plus size={13} /> Thêm Luật
        </button>
      </Tooltip>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden mt-3">
            <div className={CARD + ' space-y-3'}>
              <p className="text-xs font-bold text-violet-400 uppercase tracking-wider">Thêm Luật Máu Mới</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                <div>
                  <label className="text-[11px] text-gray-500 mb-1 block">Danh mục</label>
                  <select className={SELECT + ' text-xs'} value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))}>
                    {Object.entries(RULE_CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-gray-500 mb-1 flex items-center gap-1">
                    Độ ưu tiên
                    <Tooltip text="Luật có priority cao hơn được xử lý trước (1-10). Hook thường 10." position="top">
                      <Info size={10} className="text-gray-600" />
                    </Tooltip>
                  </label>
                  <input type="number" min={1} max={10} className={INPUT + ' text-xs'} value={form.priority} onChange={e => setForm(p => ({ ...p, priority: parseInt(e.target.value) || 5 }))} />
                </div>
              </div>
              <input className={INPUT + ' text-xs'} placeholder="Tiêu đề luật (VD: Quy tắc Hook 3 giây)…" value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} />
              <textarea className={INPUT + ' text-xs min-h-[60px] resize-none'} placeholder="Mô tả chi tiết — AI phải thực hiện điều gì? Tại sao?" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
              <div className="flex gap-2 sm:gap-3 md:gap-4 justify-end">
                <button onClick={() => setOpen(false)} className={BTN_GHOST + ' text-xs'}>Hủy</button>
                <button onClick={submit} disabled={saving} className={BTN_PRIMARY + ' text-xs'}>
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                  {saving ? 'Đang lưu…' : 'Thêm Luật'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── RuleCard ────────────────────────────────────────────────────────────────
function RuleCard({ rule, onToggle, onDelete, isAdmin }) {
  return (
    <div className={`bg-gray-900 border border-gray-700 rounded-2xl p-3 flex items-start gap-3 ${!rule.is_active ? 'opacity-50' : ''}`}>
      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${RULE_CATEGORY_COLORS[rule.category] || 'text-gray-400 bg-gray-500/10'}`}>
        {RULE_CATEGORY_LABELS[rule.category] || rule.category}
      </span>
      <div className="flex-1 min-w-0 break-words">
        <p className="text-sm font-semibold text-white">{rule.title}</p>
        <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{rule.description}</p>
        {rule.constraint && (
          <pre className="text-[10px] text-violet-400 bg-gray-900/50 rounded px-2 py-1 mt-1 overflow-x-auto">
            {JSON.stringify(rule.constraint, null, 2)}
          </pre>
        )}
        <p className="text-[10px] text-gray-600 mt-1">Ưu tiên: {rule.priority}</p>
      </div>
      {isAdmin && (
      <div className="flex flex-col gap-1 flex-shrink-0">
        <Tooltip text={rule.is_active ? 'Tắt luật này — AI sẽ bỏ qua luật khi sinh kịch bản.' : 'Bật luật — AI sẽ áp dụng luật này.'} position="left" maxWidth={220}>
          <button onClick={onToggle}
            className={`text-xs px-2 py-1.5 rounded-lg font-semibold transition-colors ${rule.is_active ? 'text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20' : 'text-gray-400 bg-gray-500/10 hover:bg-gray-500/20'}`}>
            {rule.is_active ? 'Bật' : 'Tắt'}
          </button>
        </Tooltip>
        <Tooltip text="Xóa luật này vĩnh viễn — không thể hoàn tác." position="left" maxWidth={200}>
          <button onClick={onDelete} className="text-red-400 hover:text-red-300 p-1.5 rounded-lg hover:bg-red-500/10 transition-colors">
            <Trash2 size={12} />
          </button>
        </Tooltip>
      </div>
      )}
    </div>
  )
}

// ─── UniverseCard ────────────────────────────────────────────────────────────
function UniverseCard({ universe, onClick }) {
  const stage = universe.macro_arc_stage || 'khai_sinh'
  return (
    <motion.div whileHover={{ scale: 1.01 }} onClick={onClick}
      className="bg-gray-900 border border-gray-800 rounded-2xl p-5 cursor-pointer hover:border-violet-500/40 transition-colors group">
      <div className="flex items-start justify-between mb-2">
        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-white group-hover:text-violet-300 transition-colors truncate">{universe.name}</h3>
          <p className="text-xs text-gray-500 mt-0.5 break-words">{universe.genre || 'Chưa rõ thể loại'} · {targetPlatformLabel(universe.target_platform)}</p>
        </div>
        <div className="flex flex-col items-end gap-1 ml-2 flex-shrink-0">
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${UNIVERSE_STATUS_COLORS[universe.status] || 'text-gray-400 bg-gray-500/10 border-gray-500/20'}`}>
            {universe.status}
          </span>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STAGE_BG[stage] || 'bg-gray-500/15'} ${STAGE_COLORS[stage] || 'text-gray-400'}`}>
            {STAGE_LABELS[stage] || stage}
          </span>
        </div>
      </div>
      <p className="text-xs text-gray-500 line-clamp-2 mb-3">{universe.description || 'Chưa có mô tả'}</p>
      <div className="flex gap-3 text-xs text-gray-500">
        <span><strong className="text-white">{universe.episode_count}</strong> tập</span>
        <span>Mâu thuẫn: <strong className="text-orange-400">{universe.conflict_level}/10</strong></span>
      </div>
    </motion.div>
  )
}

// ─── SocietyWizard ────────────────────────────────────────────────────────────
function SocietyWizard({ universeId }) {
  const EMPTY = {
    supreme_name: '', supreme_description: '',
    angel_tier_notes: '', protagonist_tier_notes: '',
    social_hierarchy: [],
    laws_normal: [], laws_supreme_taboo: '',
    enemy_external: '', enemy_internal: '', enemy_invisible: '',
    prophet_description: '',
  }
  const [soc, setSoc]       = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [newLaw, setNewLaw] = useState('')
  const [newTier, setNewTier] = useState({ tier: '', name: '', description: '', count: '' })
  const [preview, setPreview] = useState('')
  const [showPreview, setShowPreview] = useState(false)

  useEffect(() => {
    universeApi.getSociety(universeId)
      .then(r => {
        const data = r.data || {}
        setSoc({ ...EMPTY, ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v ?? EMPTY[k]])) })
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [universeId])

  const set = (k, v) => setSoc(p => ({ ...p, [k]: v }))
  const addLaw = () => {
    if (!newLaw.trim()) return
    setSoc(p => ({ ...p, laws_normal: [...(p.laws_normal || []), newLaw.trim()] }))
    setNewLaw('')
  }
  const removeLaw = (i) => setSoc(p => ({ ...p, laws_normal: p.laws_normal.filter((_, idx) => idx !== i) }))
  const addTier = () => {
    if (!newTier.name.trim()) return
    const entry = { tier: parseInt(newTier.tier) || (soc.social_hierarchy.length + 1), name: newTier.name, description: newTier.description, count: newTier.count ? parseInt(newTier.count) : undefined }
    setSoc(p => ({ ...p, social_hierarchy: [...(p.social_hierarchy || []), entry].sort((a, b) => a.tier - b.tier) }))
    setNewTier({ tier: '', name: '', description: '', count: '' })
  }
  const removeTierEntry = (i) => setSoc(p => ({ ...p, social_hierarchy: p.social_hierarchy.filter((_, idx) => idx !== i) }))

  const save = async () => {
    setSaving(true)
    try {
      const r = await universeApi.upsertSociety(universeId, soc)
      const data = r.data || {}
      setSoc({ ...EMPTY, ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v ?? EMPTY[k]])) })
      toast.success('Đã lưu Xã Hội Vạn Vật!')
    } catch { toast.error('Lỗi lưu society') }
    finally { setSaving(false) }
  }

  const loadPreview = async () => {
    try {
      const r = await universeApi.previewSociety(universeId)
      setPreview(r.data.prompt_block || '(Trống — chưa đủ dữ liệu)')
      setShowPreview(true)
    } catch { toast.error('Lỗi xem trước') }
  }

  if (loading) return <p className="text-xs text-gray-500 py-4 text-center animate-pulse">Đang tải…</p>

  return (
    <div className="flex flex-col gap-5">
      {/* Tier 1 */}
      <div className="rounded-xl bg-gray-900/50 p-3 sm:p-4 md:p-5 border border-yellow-500/20">
        <p className="text-xs font-bold text-yellow-400 uppercase tracking-widest mb-1">TẦNG 1 — THƯỢNG ĐẾ</p>
        <p className="text-[11px] text-gray-500 mb-3">Quyền lực tối cao ẩn mình. Không ai được tiếp cận trực tiếp. AI không bao giờ để Thượng Đế trực tiếp ra lệnh — chỉ thông qua trung gian.</p>
        <input className={INPUT + ' mb-2'} placeholder="Tên (VD: Nữ hoàng, Thần tự nhiên, Đấng sáng tạo…)" value={soc.supreme_name} onChange={e => set('supreme_name', e.target.value)} />
        <textarea className={INPUT + ' resize-none'} placeholder="Cách vận hành quyền lực (VD: Ẩn mình trong tổ, lệnh qua pheromone…)" value={soc.supreme_description} onChange={e => set('supreme_description', e.target.value)} />
      </div>

      {/* Tier 2 */}
      <div className="rounded-xl bg-gray-900/50 p-3 sm:p-4 md:p-5 border border-blue-500/20">
        <p className="text-xs font-bold text-blue-400 uppercase tracking-widest mb-1">TẦNG 2 — THIÊN THẦN</p>
        <p className="text-[11px] text-gray-500 mb-3">Tầng lớp thừa hành trung thành — nhưng mỗi cá nhân có cá tính riêng. Drama phát sinh khi Thiên Thần bị buộc chọn giữa lệnh Thượng Đế và lương tâm. Thêm nhân vật role=angel ở tab Nhân Vật.</p>
        <textarea className={INPUT + ' resize-none'} placeholder="Mô tả tổng quát tầng thiên thần (VD: 5 vị tướng lĩnh, đội cận vệ Nữ hoàng…)" value={soc.angel_tier_notes} onChange={e => set('angel_tier_notes', e.target.value)} />
      </div>

      {/* Tier 3 */}
      <div className="rounded-xl bg-gray-900/50 p-3 sm:p-4 md:p-5 border border-green-500/20">
        <p className="text-xs font-bold text-green-400 uppercase tracking-widest mb-1">TẦNG 3 — CON NGƯỜI (Ý chí tự do)</p>
        <p className="text-[11px] text-gray-500 mb-3">Nhân vật chính — có khả năng chọn lựa, phạm sai lầm, tạo ra xung đột. Thêm nhân vật role=protagonist ở tab Nhân Vật.</p>
        <textarea className={INPUT + ' resize-none'} placeholder="Ai là 'con người/nhân vật có ý chí tự do' và điều gì tạo ra drama của họ…" value={soc.protagonist_tier_notes} onChange={e => set('protagonist_tier_notes', e.target.value)} />
      </div>

      {/* Tier 4 */}
      <div className="rounded-xl bg-gray-900/50 p-3 sm:p-4 md:p-5 border border-purple-500/20">
        <p className="text-xs font-bold text-purple-400 uppercase tracking-widest mb-1">TẦNG 4 — GIAI CẤP XÃ HỘI</p>
        <p className="text-[11px] text-gray-500 mb-3">Phân tầng xã hội từ cao xuống thấp — nguồn xung đột vô tận khi ranh giới bị xâm phạm.</p>
        {(soc.social_hierarchy || []).map((tier, i) => (
          <div key={i} className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-1 text-xs">
            <span className="w-6 text-center text-gray-500 font-bold">{tier.tier}</span>
            <span className="flex-1 min-w-0 truncate font-semibold text-white">{tier.name}</span>
            <span className="text-gray-500 flex-1 min-w-0 truncate">{tier.description}</span>
            {tier.count && <span className="text-yellow-400 text-[10px]">~{tier.count}</span>}
            <Tooltip text="Xóa giai cấp này."><button onClick={() => removeTierEntry(i)} className="text-red-400 hover:text-red-300 p-1.5 -m-1.5 rounded-lg hover:bg-red-500/10 transition-colors flex-shrink-0"><X size={10} /></button></Tooltip>
          </div>
        ))}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1 mt-2">
          <input className={INPUT + ' text-xs'} placeholder="Bậc" value={newTier.tier} onChange={e => setNewTier(p => ({ ...p, tier: e.target.value }))} />
          <input className={INPUT + ' text-xs'} placeholder="Tên giai cấp" value={newTier.name} onChange={e => setNewTier(p => ({ ...p, name: e.target.value }))} />
          <input className={INPUT + ' text-xs'} placeholder="Mô tả…" value={newTier.description} onChange={e => setNewTier(p => ({ ...p, description: e.target.value }))} />
          <input className={INPUT + ' text-xs'} placeholder="Số lượng" value={newTier.count} onChange={e => setNewTier(p => ({ ...p, count: e.target.value }))} />
        </div>
        <Tooltip text="Thêm một giai cấp mới vào hệ thống phân tầng." position="right">
          <button onClick={addTier} className={BTN_GHOST + ' text-xs mt-2'}><Plus size={10} /> Thêm giai cấp</button>
        </Tooltip>
      </div>

      {/* Tier 5 */}
      <div className="rounded-xl bg-gray-900/50 p-3 sm:p-4 md:p-5 border border-orange-500/20">
        <p className="text-xs font-bold text-orange-400 uppercase tracking-widest mb-1">TẦNG 5 — LUẬT LỆ & ĐIỀU CẤM KỴ</p>
        <p className="text-[11px] text-gray-500 mb-3">Điều cấm kỵ tối thượng là nguồn drama lớn nhất — ai vi phạm sẽ kéo theo hệ quả nghiêm trọng nhất tập.</p>
        <div className="flex flex-col gap-1 mb-2">
          {(soc.laws_normal || []).map((law, i) => (
            <div key={i} className="flex items-center gap-2 sm:gap-3 md:gap-4 text-xs bg-gray-900/50 rounded-lg px-2 py-1.5">
              <span className="flex-1 min-w-0 text-gray-300 break-words">{law}</span>
              <Tooltip text="Xóa luật này."><button onClick={() => removeLaw(i)} className="text-red-400 hover:text-red-300 p-1.5 -m-1.5 rounded-lg hover:bg-red-500/10 transition-colors flex-shrink-0"><X size={10} /></button></Tooltip>
            </div>
          ))}
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4 mb-3">
          <input className={INPUT + ' text-xs flex-1'} placeholder="Thêm luật thông thường…" value={newLaw} onChange={e => setNewLaw(e.target.value)} onKeyDown={e => e.key === 'Enter' && addLaw()} />
          <Tooltip text="Thêm luật mới vào danh sách."><button onClick={addLaw} className={ICON_BTN}><Plus size={12} /></button></Tooltip>
        </div>
        <p className="text-[11px] text-red-400 font-semibold mb-1">🔴 Điều Cấm Kỵ Tối Thượng — vi phạm = drama lớn nhất tập</p>
        <textarea className={INPUT + ' border-red-500/30 resize-none'} placeholder="Điều tuyệt đối cấm. Ai vi phạm gây ra hậu quả nghiêm trọng nhất…" value={soc.laws_supreme_taboo} onChange={e => set('laws_supreme_taboo', e.target.value)} />
      </div>

      {/* Tier 6 */}
      <div className="rounded-xl bg-gray-900/50 p-3 sm:p-4 md:p-5 border border-red-500/20">
        <p className="text-xs font-bold text-red-400 uppercase tracking-widest mb-1">TẦNG 6 — KẺ THÙ</p>
        <p className="text-[11px] text-gray-500 mb-3">Luôn hiện diện ngầm — ít nhất 1 kẻ thù phải tác động mỗi tập. Cần đủ 3 loại: ngoài, trong, vô hình.</p>
        <textarea className={INPUT + ' mb-2 resize-none'} placeholder="🗡️ Kẻ thù BÊN NGOÀI (VD: tộc kiến đỏ, thiên tai, kẻ xâm lăng…)" value={soc.enemy_external} onChange={e => set('enemy_external', e.target.value)} />
        <textarea className={INPUT + ' mb-2 resize-none'} placeholder="🗡️ Kẻ thù BÊN TRONG (VD: kẻ phản bội, phe đối lập nội bộ, tham nhũng…)" value={soc.enemy_internal} onChange={e => set('enemy_internal', e.target.value)} />
        <textarea className={INPUT + ' resize-none'} placeholder="🗡️ Kẻ thù VÔ HÌNH (VD: bệnh dịch, hạn hán, entropy…)" value={soc.enemy_invisible} onChange={e => set('enemy_invisible', e.target.value)} />
      </div>

      {/* Tier 7 */}
      <div className="rounded-xl bg-gray-900/50 p-3 sm:p-4 md:p-5 border border-pink-500/20">
        <p className="text-xs font-bold text-pink-400 uppercase tracking-widest mb-1">TẦNG 7 — TIÊN TRI</p>
        <p className="text-[11px] text-gray-500 mb-3">Biết trước tương lai nhưng không ai tin — đây là tension dài hạn. Thêm nhân vật role=prophet ở tab Nhân Vật.</p>
        <textarea className={INPUT + ' resize-none'} placeholder="Mô tả tiên tri và cách họ biết trước tương lai trong vũ trụ này…" value={soc.prophet_description} onChange={e => set('prophet_description', e.target.value)} />
      </div>

      {/* Actions */}
      <div className="flex gap-2 sm:gap-3 md:gap-4">
        <Tooltip text="Lưu toàn bộ cấu trúc xã hội 7 tầng vào hệ thống — AI sẽ dùng khi sinh kịch bản." position="top" maxWidth={260}>
          <button onClick={save} disabled={saving} className={BTN_PRIMARY}>
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {saving ? 'Đang lưu…' : 'Lưu Xã Hội'}
          </button>
        </Tooltip>
        <Tooltip text="Xem thử block prompt xã hội sẽ được đưa vào AI — giúp kiểm tra trước khi chạy Orchestrator." position="top" maxWidth={280}>
          <button onClick={loadPreview} className={BTN_GHOST}><Eye size={14} /> Xem prompt block</button>
        </Tooltip>
      </div>

      <AnimatePresence>
        {showPreview && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden">
            <div className="rounded-xl bg-gray-950 p-3 sm:p-4 md:p-5 border border-violet-500/20">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-violet-400">Preview — Prompt block gửi vào AI:</p>
                <Tooltip text="Đóng preview."><button onClick={() => setShowPreview(false)} className={ICON_BTN}><X size={12} /></button></Tooltip>
              </div>
              <pre className="text-[10px] text-gray-500 whitespace-pre-wrap break-words font-mono max-h-64 overflow-y-auto">{preview}</pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── ArcPanel ────────────────────────────────────────────────────────────────
function ArcPanel({ universeId, isAdmin }) {
  const [macro, setMacro]         = useState(null)
  const [seasons, setSeasons]     = useState([])
  const [loading, setLoading]     = useState(true)
  const [advancing, setAdvancing] = useState(false)
  const [showNewSeason, setShowNewSeason] = useState(false)
  const [newSeason, setNewSeason] = useState({ title: '', premise: '', boss_conflict: '' })
  const [pendingAdvance, setPendingAdvance] = useState(false)
  const [completingSeasonId, setCompletingSeasonId] = useState(null)
  const [seasonResolution, setSeasonResolution] = useState('')
  const [showArcState, setShowArcState] = useState(false)
  const [arcState, setArcState]   = useState(null)

  const reload = useCallback(async () => {
    try {
      const [m, s] = await Promise.all([
        universeApi.getMacroArc(universeId),
        universeApi.listSeasons(universeId),
      ])
      setMacro(m.data)
      setSeasons(s.data ?? [])
    } catch {}
    finally { setLoading(false) }
  }, [universeId])

  useEffect(() => { reload() }, [reload])

  const advanceStage = async () => {
    setAdvancing(true)
    try {
      await universeApi.advanceMacroStage(universeId, {})
      await reload()
      toast.success('Đã chuyển giai đoạn!')
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi chuyển giai đoạn') }
    finally { setAdvancing(false); setPendingAdvance(false) }
  }

  const startSeason = async () => {
    if (!newSeason.title.trim()) { toast.error('Nhập tên season'); return }
    try {
      await universeApi.createSeason(universeId, newSeason)
      setNewSeason({ title: '', premise: '', boss_conflict: '' })
      setShowNewSeason(false)
      await reload()
      toast.success('Đã tạo season mới!')
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi tạo season') }
  }

  const confirmCompleteSeason = async () => {
    try {
      await universeApi.completeSeason(universeId, { resolution: seasonResolution })
      await reload()
      toast.success('Đã đóng season!')
    } catch { toast.error('Lỗi đóng season') }
    finally { setCompletingSeasonId(null); setSeasonResolution('') }
  }

  const loadArcState = async () => {
    if (arcState) { setShowArcState(p => !p); return }
    try {
      const r = await universeApi.getArcState(universeId)
      setArcState(r.data)
      setShowArcState(true)
    } catch { toast.error('Không thể tải Arc State') }
  }

  if (loading) return <p className="text-xs text-gray-500 py-4 text-center animate-pulse">Đang tải…</p>

  const stageIdx = macro ? STAGES.indexOf(macro.current_stage) : 0
  const progress = macro ? Math.round((macro.stage_progress || 0) * 100) : 0

  return (
    <div className="flex flex-col gap-5">
      {/* MacroArc */}
      <div className="rounded-xl bg-gray-900/50 p-3 sm:p-4 md:p-5 border border-violet-500/20">
        <p className="text-xs font-bold text-violet-400 uppercase tracking-widest mb-3 flex items-center gap-2 sm:gap-3 md:gap-4">
          <Clock size={12} /> DÒNG THỜI GIAN — MACRO ARC
        </p>
        {macro ? (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1 mb-3 sm:mb-4 md:mb-5">
              {STAGES.map((s, i) => (
                <Tooltip key={s} text={`Giai đoạn ${i + 1}: ${STAGE_LABELS[s]}`} position="bottom" maxWidth={140}>
                  <div className={`text-center rounded-lg py-1.5 text-[10px] font-semibold cursor-default transition-colors w-full
                    ${i === stageIdx ? `${STAGE_COLORS[s]} ${STAGE_BG[s]} ring-1 ring-violet-400/40` : i < stageIdx ? 'text-gray-600 bg-gray-900/50 opacity-60' : 'text-gray-500 bg-gray-900/30'}`}>
                    {STAGE_LABELS[s]}
                  </div>
                </Tooltip>
              ))}
            </div>
            <div className="flex items-center gap-3 mb-3">
              <div className="flex-1 h-2 bg-gray-800 rounded-full overflow-hidden">
                <motion.div animate={{ width: `${progress}%` }} transition={{ duration: 0.5 }}
                  className="h-full bg-gradient-to-r from-violet-500 to-cyan-500 rounded-full" />
              </div>
              <span className="text-xs text-violet-400 font-bold w-10">{progress}%</span>
            </div>
            <p className="text-xs text-gray-500 mb-1">
              Giai đoạn hiện tại: <strong className={STAGE_COLORS[macro.current_stage]}>{STAGE_LABELS[macro.current_stage] || macro.current_stage}</strong>
              {' · '}Bắt đầu từ tập: <strong className="text-white">{macro.stage_started_ep}</strong>
            </p>
            {macro.stage_notes && <p className="text-xs text-yellow-400 mt-1 break-words">📌 {macro.stage_notes}</p>}
            {progress >= 85 && (
              <div className="mt-2 text-xs text-orange-400 bg-orange-500/10 rounded-lg px-3 py-2">
                ⚠️ Giai đoạn này sắp hoàn thành. Chuẩn bị chuyển sang giai đoạn tiếp theo.
              </div>
            )}
            <div className="flex gap-2 sm:gap-3 md:gap-4 mt-3 flex-wrap">
              {stageIdx < STAGES.length - 1 && isAdmin && (
                <Tooltip text={`Chuyển vũ trụ sang giai đoạn "${STAGE_LABELS[STAGES[stageIdx + 1]]}" — Admin only. Thao tác không thể hoàn tác.`} position="top" maxWidth={280}>
                  <button onClick={() => setPendingAdvance(true)} disabled={advancing}
                    className={BTN_GHOST + ' text-xs text-orange-400 border-orange-500/30 hover:bg-orange-500/10'}>
                    <Zap size={12} /> {advancing ? 'Đang chuyển…' : `Chuyển → ${STAGE_LABELS[STAGES[stageIdx + 1]]}`}
                  </button>
                </Tooltip>
              )}
              <Tooltip text="Xem toàn bộ Arc State block — đây là dữ liệu thực tế Orchestrator nhận được." position="top" maxWidth={260}>
                <button onClick={loadArcState} className={BTN_GHOST + ' text-xs'}>
                  <Eye size={11} /> {showArcState ? 'Ẩn Arc State' : 'Xem Arc State'}
                </button>
              </Tooltip>
            </div>
          </>
        ) : (
          <p className="text-xs text-gray-500">Chưa có MacroArc. Hệ thống sẽ tự tạo khi chạy Orchestrator.</p>
        )}
      </div>

      {/* Arc State preview */}
      <AnimatePresence>
        {showArcState && arcState && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="rounded-xl bg-gray-950 p-3 sm:p-4 md:p-5 border border-violet-500/20">
              <p className="text-xs font-semibold text-violet-400 mb-2">Arc State — Input thực tế của Orchestrator:</p>
              <pre className="text-[10px] text-gray-400 font-mono whitespace-pre-wrap break-words max-h-48 overflow-y-auto">{arcState.prompt_block || JSON.stringify(arcState, null, 2)}</pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Seasons */}
      <div className="rounded-xl bg-gray-900/50 p-3 sm:p-4 md:p-5 border border-violet-500/10">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-bold text-violet-400 uppercase tracking-widest flex items-center gap-2 sm:gap-3 md:gap-4">
            <Layers size={12} /> SEASON ARCS
          </p>
          {isAdmin && (
          <Tooltip text="Tạo Season mới — một chapter mới trong vũ trụ này với boss conflict riêng." position="left" maxWidth={240}>
            <button onClick={() => setShowNewSeason(p => !p)} className={BTN_GHOST + ' text-xs'}>
              <Plus size={10} /> Season mới
            </button>
          </Tooltip>
          )}
        </div>
        <AnimatePresence>
          {showNewSeason && isAdmin && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden">
              <div className="bg-gray-900 border border-gray-700 rounded-2xl p-3 mb-3 flex flex-col gap-2 sm:gap-3 md:gap-4">
                <input className={INPUT + ' text-xs'} placeholder="Tên Season (VD: Season 1 — Khởi Nguyên)" value={newSeason.title} onChange={e => setNewSeason(p => ({ ...p, title: e.target.value }))} />
                <textarea className={INPUT + ' text-xs resize-none'} placeholder="Premise — câu chuyện trung tâm của season này…" value={newSeason.premise} onChange={e => setNewSeason(p => ({ ...p, premise: e.target.value }))} />
                <textarea className={INPUT + ' text-xs resize-none'} placeholder="Boss conflict — kẻ thù/xung đột lớn nhất season này…" value={newSeason.boss_conflict} onChange={e => setNewSeason(p => ({ ...p, boss_conflict: e.target.value }))} />
                <div className="flex gap-2 sm:gap-3 md:gap-4 justify-end">
                  <button onClick={() => setShowNewSeason(false)} className={BTN_GHOST + ' text-xs'}>Hủy</button>
                  <button onClick={startSeason} className={BTN_PRIMARY + ' text-xs'}>Bắt đầu season</button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="flex flex-col gap-2 sm:gap-3 md:gap-4">
          {seasons.map(s => {
            const arcPct = Math.round((s.arc_progress || 0) * 100)
            return (
              <div key={s.id} className={`rounded-xl p-3 text-xs ${!s.is_complete ? 'border border-violet-500/30 bg-violet-500/5' : 'bg-gray-900/50 border border-gray-800 opacity-70'}`}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-bold text-white break-words min-w-0">Season {s.season_number}: {s.title}</span>
                  {!s.is_complete
                    ? <span className="text-emerald-400 text-[10px] flex items-center gap-0.5 flex-shrink-0"><span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" /> Đang chạy</span>
                    : <span className="text-gray-400 text-[10px] flex-shrink-0">✓ Hoàn thành</span>}
                </div>
                {s.premise && <p className="text-gray-400 mb-1 leading-relaxed break-words">{s.premise}</p>}
                {s.boss_conflict && <p className="text-orange-400 break-words">⚔️ {s.boss_conflict}</p>}
                {!s.is_complete && arcPct > 0 && (
                  <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mt-2">
                    <div className="flex-1 h-1 bg-gray-800 rounded-full overflow-hidden">
                      <div className="h-full bg-violet-500 rounded-full" style={{ width: `${arcPct}%` }} />
                    </div>
                    <span className="text-[10px] text-gray-500">{arcPct}%</span>
                  </div>
                )}
                {s.is_complete && s.resolution && <p className="text-emerald-400 mt-1 break-words">→ {s.resolution}</p>}
                {!s.is_complete && isAdmin && (
                  <Tooltip text="Đóng season này và ghi nhận cách giải quyết — Admin only." position="top" maxWidth={220}>
                    <button onClick={() => { setCompletingSeasonId(s.id); setSeasonResolution('') }}
                      className={BTN_GHOST + ' text-[10px] mt-2 text-red-400 border-red-500/30'}>
                      Đóng season
                    </button>
                  </Tooltip>
                )}
              </div>
            )
          })}
          {seasons.length === 0 && <p className="text-gray-500 text-center py-2 text-xs">Chưa có season nào</p>}
        </div>
      </div>

      {/* Confirm advance stage */}
      <AnimatePresence>
        {pendingAdvance && (
          <ConfirmModal
            title={`Chuyển sang "${STAGE_LABELS[STAGES[Math.min(stageIdx + 1, STAGES.length - 1)]]}"?`}
            message="Giai đoạn vũ trụ sẽ tiến lên bước tiếp theo. Hành động này không thể hoàn tác và ảnh hưởng đến tất cả kịch bản tiếp theo."
            confirmLabel="Chuyển giai đoạn"
            onConfirm={advanceStage}
            onCancel={() => setPendingAdvance(false)}
          />
        )}
      </AnimatePresence>

      {/* Complete season modal */}
      <AnimatePresence>
        {completingSeasonId && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
            style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
            onClick={() => setCompletingSeasonId(null)}>
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl"
              onClick={e => e.stopPropagation()}>
              <h3 className="text-sm font-semibold text-white mb-1">Đóng Season</h3>
              <p className="text-xs text-gray-500 mb-3">Ghi lại cách giải quyết season này (để trống nếu không cần):</p>
              <textarea className={INPUT + ' resize-none mb-3'} rows={3}
                placeholder="Cách giải quyết season này…"
                value={seasonResolution} onChange={e => setSeasonResolution(e.target.value)} />
              <div className="flex gap-2 sm:gap-3 md:gap-4">
                <button onClick={() => setCompletingSeasonId(null)} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
                <button onClick={confirmCompleteSeason} className="flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm bg-red-600 hover:bg-red-500 text-white">Đóng season</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── ReadinessPanel ───────────────────────────────────────────────────────────
function ReadinessPanel({ universeId }) {
  const [readiness, setReadiness] = useState(null)
  const [archetypes, setArchetypes] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('ready')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [r, a] = await Promise.all([
        graphApi.checkReady(universeId),
        universeApi.archetypes(universeId),
      ])
      setReadiness(r.data)
      setArchetypes(a.data)
    } catch { toast.error('Không thể tải dữ liệu kiểm tra') }
    finally { setLoading(false) }
  }, [universeId])

  useEffect(() => { load() }, [load])

  if (loading) return (
    <div className="space-y-3 pt-2">
      {[1, 2, 3].map(i => <div key={i} className={CARD + ' animate-pulse h-12'} />)}
    </div>
  )

  const readPct = readiness ? Math.round((readiness.readiness || 0) * 100) : 0

  return (
    <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 lg:gap-5">
      {/* Sub-tabs */}
      <div className="flex gap-1 border-b border-gray-800 pb-2">
        {[
          { k: 'ready', icon: <CheckCircle2 size={11} />, label: 'Sẵn sàng' },
          { k: 'archetypes', icon: <Brain size={11} />, label: `Archetype (${archetypes?.all?.length || 0})` },
        ].map(({ k, icon, label }) => (
          <button key={k} onClick={() => setTab(k)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
              ${tab === k ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30' : 'text-gray-500 hover:text-gray-300'}`}>
            {icon}{label}
          </button>
        ))}
        <Tooltip text="Làm mới kiểm tra sẵn sàng và danh sách archetype." position="bottom">
          <button onClick={load} className={ICON_BTN + ' ml-auto'}><RefreshCw size={12} /></button>
        </Tooltip>
      </div>

      {tab === 'ready' && readiness && (
        <div className="space-y-3">
          {/* Overall readiness */}
          <div className={`rounded-xl p-3 sm:p-4 md:p-5 border ${readiness.ready ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-red-500/5 border-red-500/20'}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={`font-bold text-sm flex items-center gap-2 sm:gap-3 md:gap-4 ${readiness.ready ? 'text-emerald-400' : 'text-red-400'}`}>
                {readiness.ready ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                {readiness.ready ? 'Sẵn sàng chạy Orchestrator' : 'Chưa sẵn sàng — có lỗi cần khắc phục'}
              </span>
              <span className={`text-lg font-bold ${readPct >= 80 ? 'text-emerald-400' : readPct >= 50 ? 'text-yellow-400' : 'text-red-400'}`}>
                {readPct}%
              </span>
            </div>
            <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
              <motion.div animate={{ width: `${readPct}%` }} transition={{ duration: 0.5 }}
                className={`h-full rounded-full ${readPct >= 80 ? 'bg-emerald-500' : readPct >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`} />
            </div>
          </div>

          {/* Blockers */}
          {asArray(readiness.blockers).length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-red-400 uppercase tracking-wide">❌ Blockers — phải sửa trước</p>
              {asArray(readiness.blockers).map((b, i) => (
                <Tooltip key={i} text={b.detail || ''} position="right" maxWidth={280}>
                  <div className="flex items-start gap-2 sm:gap-3 md:gap-4 bg-red-500/5 border border-red-500/20 rounded-xl px-3 py-2 text-xs cursor-default w-full">
                    <XCircle size={12} className="text-red-400 flex-shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1 break-words">
                      <span className="font-semibold text-red-300">{b.label}</span>
                      {b.detail && <p className="text-red-400/70 mt-0.5">{b.detail}</p>}
                    </div>
                  </div>
                </Tooltip>
              ))}
            </div>
          )}

          {/* Warnings */}
          {asArray(readiness.warnings).length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-yellow-400 uppercase tracking-wide">⚠️ Warnings — nên bổ sung</p>
              {asArray(readiness.warnings).map((w, i) => (
                <Tooltip key={i} text={w.detail || ''} position="right" maxWidth={280}>
                  <div className="flex items-start gap-2 sm:gap-3 md:gap-4 bg-yellow-500/5 border border-yellow-500/20 rounded-xl px-3 py-2 text-xs cursor-default w-full">
                    <AlertTriangle size={12} className="text-yellow-400 flex-shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1 break-words">
                      <span className="font-semibold text-yellow-300">{w.label}</span>
                      {w.detail && <p className="text-yellow-400/70 mt-0.5">{w.detail}</p>}
                    </div>
                  </div>
                </Tooltip>
              ))}
            </div>
          )}

          {readiness.ready && readiness.blockers?.length === 0 && (
            <p className="text-xs text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 size={12} /> Vũ trụ đã đầy đủ — có thể chạy Orchestrator để sinh kịch bản.
            </p>
          )}
        </div>
      )}

      {tab === 'archetypes' && archetypes && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 text-xs text-gray-500 mb-2">
            <Activity size={11} />
            <span>Giai đoạn <strong className={STAGE_COLORS[archetypes.stage] || 'text-white'}>{STAGE_LABELS[archetypes.stage] || archetypes.stage}</strong></span>
            <span>·</span>
            <span>Conflict <strong className="text-orange-400">{archetypes.conflict_level}/10</strong></span>
            <span>·</span>
            <span><strong className="text-violet-400">{archetypes.active_keys?.length || 0}</strong> archetype active</span>
          </div>
          {(archetypes.all || []).map(arch => (
            <Tooltip key={arch.key}
              text={arch.is_active
                ? `Đang kích hoạt — ${arch.primal_need || ''}\n${arch.engagement || ''}`
                : `Không active — ${arch.reason_inactive || 'không phù hợp hiện tại'}`}
              position="right" maxWidth={280}>
              <div className={`flex items-center gap-3 rounded-xl px-3 py-2.5 cursor-default w-full ${arch.is_active ? 'bg-violet-500/8 border border-violet-500/20' : 'bg-gray-900/50 border border-gray-800 opacity-50'}`}>
                <span className="text-base flex-shrink-0">{arch.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-bold ${arch.is_active ? 'text-white' : 'text-gray-500'}`}>{arch.label}</p>
                  <p className="text-[11px] text-gray-500 truncate">{arch.modern}</p>
                </div>
                {arch.is_active
                  ? <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-0.5"><span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" /> Active</span>
                  : <Lock size={10} className="text-gray-600 flex-shrink-0" />
                }
              </div>
            </Tooltip>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── CloneModal ───────────────────────────────────────────────────────────────
function CloneModal({ universe, onClose, onCreated }) {
  const [form, setForm] = useState({
    new_name: `${universe.name} (Bản sao)`,
    new_description: '',
    new_genre: universe.genre || '',
    new_platform: universe.platform || '',
  })
  const [loading, setLoading]         = useState(false)
  const [suggestions, setSuggestions] = useState(null)
  const [loadingSugg, setLoadingSugg] = useState(false)

  const loadSuggestions = async () => {
    setLoadingSugg(true)
    try {
      const r = await universeApi.cloneSuggestions(universe.id)
      setSuggestions(r.data?.suggestions || [])
    } catch { toast.error('Không thể tải gợi ý AI') }
    finally { setLoadingSugg(false) }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.new_name.trim()) { toast.error('Nhập tên Universe mới'); return }
    setLoading(true)
    try {
      const r = await universeApi.cloneUniverse(universe.id, {
        new_name: form.new_name,
        new_description: form.new_description || undefined,
        new_genre: form.new_genre || undefined,
        new_platform: form.new_platform || undefined,
      })
      onCreated(r.data)
    } catch (err) { toast.error(err.response?.data?.detail || 'Không thể nhân bản') }
    finally { setLoading(false) }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 md:p-5 overflow-y-auto" style={{ background: 'rgba(0,0,0,0.7)' }} onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-gray-900 border border-gray-700 rounded-2xl p-6 shadow-2xl my-auto"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2 sm:mb-4 md:mb-5">
          <h2 className="text-base font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Copy size={16} className="text-violet-400" /> Nhân Bản Universe
          </h2>
          <button onClick={onClose} className={ICON_BTN}><X size={16} /></button>
        </div>
        <p className="text-xs text-gray-400 mb-2 sm:mb-4 md:mb-5 break-words">
          Sao chép cấu trúc, nhân vật, society, arc template từ <strong className="text-white">"{universe.name}"</strong> sang ngách mới.
          Không sao chép episodes hay metrics.
        </p>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="block text-xs text-gray-400 mb-1">Tên Universe mới *</label>
            <input value={form.new_name} onChange={e => setForm(f => ({ ...f, new_name: e.target.value }))} className={INPUT} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <label className="block text-xs text-gray-400 mb-1">Thể loại</label>
              <input value={form.new_genre} onChange={e => setForm(f => ({ ...f, new_genre: e.target.value }))} placeholder="Horror, Drama…" className={INPUT} />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Nền tảng</label>
              <input value={form.new_platform} onChange={e => setForm(f => ({ ...f, new_platform: e.target.value }))} placeholder="TikTok, YouTube…" className={INPUT} />
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">Mô tả ngách mới</label>
            <textarea value={form.new_description} onChange={e => setForm(f => ({ ...f, new_description: e.target.value }))}
              placeholder="Mô tả tóm tắt ngách mới…" rows={2} className={INPUT + ' resize-none'} />
          </div>
          <div className="flex gap-2 sm:gap-3 md:gap-4 pt-2">
            <Tooltip text="Dùng AI gợi ý 3 ngách phù hợp có thể áp dụng công thức của vũ trụ gốc." position="top" maxWidth={240}>
              <button type="button" onClick={loadSuggestions} disabled={loadingSugg}
                className="text-xs px-3 py-2 rounded-xl bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 flex items-center gap-1.5 border border-amber-500/20 disabled:opacity-50">
                {loadingSugg ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                Gợi ý AI
              </button>
            </Tooltip>
            <Tooltip text="Hủy nhân bản."><button onClick={onClose} type="button" className={`flex-1 ${BTN_GHOST}`}>Hủy</button></Tooltip>
            <button type="submit" disabled={loading} className={`flex-1 ${BTN_PRIMARY}`}>
              {loading ? <><Loader2 size={14} className="animate-spin" /> Đang clone…</> : <><Copy size={14} /> Nhân bản</>}
            </button>
          </div>
        </form>
        {suggestions && suggestions.length > 0 && (
          <div className="mt-4 border-t border-gray-800 pt-4">
            <p className="text-xs font-bold text-amber-400 mb-2">💡 Ngách AI gợi ý</p>
            <div className="space-y-2">
              {suggestions.map((s, i) => (
                <div key={i} className="rounded-xl border border-gray-700 bg-gray-800/50 p-3 text-xs">
                  <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
                    <div className="min-w-0 flex-1 break-words">
                      <p className="font-bold text-white">{s.suggested_name || s.name || s.niche}</p>
                      <p className="text-gray-500 mt-0.5">{s.reasoning || s.description || s.reason}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        {s.genre && <span className="text-amber-400">{s.genre}</span>}
                        {s.dna_match_percent != null && <span className="text-violet-400">DNA khớp {s.dna_match_percent}%</span>}
                      </div>
                    </div>
                    <Tooltip text="Áp dụng gợi ý này vào form bên trên." position="left">
                      <button type="button"
                        onClick={() => setForm(f => ({
                          ...f,
                          new_name: s.suggested_name || s.name || s.niche || f.new_name,
                          new_genre: s.genre || f.new_genre,
                          new_description: s.reasoning || s.description || s.reason || f.new_description,
                        }))}
                        className="text-[10px] px-2 py-1 rounded-lg bg-violet-500/15 text-violet-400 hover:bg-violet-500/25 flex-shrink-0">
                        Dùng
                      </button>
                    </Tooltip>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  )
}

// ─── UniverseDetail ───────────────────────────────────────────────────────────
function UniverseDetail({ universe, onClose, onUpdated, onCloneCreated, onDelete }) {
  const { user }               = useAuth()
  const [detailTab, setDetailTab] = useState('lore')
  const [chars, setChars]      = useState([])
  const [showAddChar, setShowAddChar] = useState(false)
  const [newChar, setNewChar]  = useState({ name: '', role: 'protagonist', description: '' })
  const [showCloneModal, setShowCloneModal] = useState(false)
  const [confirmDeleteChar, setConfirmDeleteChar] = useState(null)
  const [confirmDeleteUni, setConfirmDeleteUni]   = useState(false)
  const [deletingUni, setDeletingUni] = useState(false)
  const isAdmin = user?.role === 'admin'

  useEffect(() => {
    universeApi.listCharacters(universe.id).then(r => setChars(r.data ?? [])).catch(() => {})
  }, [universe.id])

  const updateField = async (field, value) => {
    try {
      const r = await universeApi.updateUniverse(universe.id, { [field]: value })
      onUpdated(r.data)
      toast.success('Đã cập nhật')
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi cập nhật — có thể cần quyền Admin') }
  }

  const addChar = async () => {
    if (!newChar.name.trim()) return
    try {
      const r = await universeApi.addCharacter(universe.id, newChar)
      setChars(p => [...p, r.data])
      setNewChar({ name: '', role: 'protagonist', description: '' })
      setShowAddChar(false)
      toast.success('Đã thêm nhân vật')
    } catch { toast.error('Lỗi thêm nhân vật') }
  }

  const deleteChar = async (charId) => {
    await universeApi.deleteCharacter(universe.id, charId)
    setChars(p => p.filter(c => c.id !== charId))
    setConfirmDeleteChar(null)
    toast.success('Đã xóa nhân vật')
  }

  const deleteUniverse = async () => {
    setDeletingUni(true)
    try {
      await universeApi.deleteUniverse(universe.id)
      toast.success(`Đã xóa vũ trụ "${universe.name}"`)
      onDelete(universe.id)
      onClose()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Không thể xóa vũ trụ') }
    finally { setDeletingUni(false); setConfirmDeleteUni(false) }
  }

  const DETAIL_TABS = [
    { k: 'lore',     icon: <BookOpen size={11} />, label: 'Lore' },
    { k: 'chars',    icon: <Users size={11} />,    label: 'Nhân Vật' },
    { k: 'society',  icon: <Layers size={11} />,   label: 'Xã Hội' },
    { k: 'arc',      icon: <Clock size={11} />,    label: 'Arc' },
    { k: 'readiness',icon: <Target size={11} />,   label: 'Kiểm Tra' },
  ]

  const ROLE_LABELS = {
    protagonist: 'Nhân chính', angel: 'Thiên thần', supreme: 'Thượng đế',
    prophet: 'Tiên tri', antagonist: 'Phản diện', supporting: 'Phụ',
    location: 'Địa điểm', item: 'Vật phẩm',
  }
  const ROLE_COLORS = {
    protagonist: 'text-green-400 bg-green-500/10', angel: 'text-blue-400 bg-blue-500/10',
    supreme: 'text-yellow-400 bg-yellow-500/10', prophet: 'text-pink-400 bg-pink-500/10',
    antagonist: 'text-red-400 bg-red-500/10', supporting: 'text-gray-400 bg-gray-500/10',
    location: 'text-purple-400 bg-purple-500/10', item: 'text-orange-400 bg-orange-500/10',
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-start justify-end md:p-4 lg:p-5" onClick={onClose}>
      <motion.div initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }}
        className="bg-gray-900 border-0 md:border md:border-gray-700 rounded-none md:rounded-2xl w-full md:max-w-xl h-full md:h-[92vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}>

        {/* Safe-area spacer for notch phones — only needed edge-to-edge on mobile */}
        <div className="md:hidden shrink-0 safe-area-top" />

        {/* Header */}
        <div className="flex items-start justify-between px-4 sm:px-6 pt-5 pb-3 flex-shrink-0 border-b border-gray-800">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent truncate">{universe.name}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-gray-500">
              <span>{universe.genre || 'Chưa rõ'}</span>
              <span>·</span>
              <span>{universe.platform || '—'}</span>
              <span>·</span>
              <span><strong className="text-white">{universe.episode_count}</strong> tập</span>
              <span>·</span>
              <span className={`font-semibold ${STAGE_COLORS[universe.macro_arc_stage] || 'text-gray-400'}`}>
                {STAGE_LABELS[universe.macro_arc_stage] || universe.macro_arc_stage}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2 sm:gap-3 md:gap-4">
              <span className="text-[11px] text-gray-400">Nền tảng:</span>
              <Tooltip text={isAdmin ? "Nền tảng đích ảnh hưởng đến bộ quy tắc thuật toán được áp dụng khi sinh kịch bản." : "Chỉ Admin mới được đổi nền tảng đích."} position="bottom" maxWidth={240} className="w-full">
                <select value={universe.target_platform || 'youtube_shorts'}
                  onChange={e => updateField('target_platform', e.target.value)}
                  disabled={!isAdmin}
                  className="px-2 py-0.5 bg-gray-800 border border-gray-700 rounded-lg text-xs text-gray-200 cursor-pointer focus:outline-none focus:border-violet-500/50 disabled:opacity-50 disabled:cursor-not-allowed">
                  {TARGET_PLATFORMS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </Tooltip>
            </div>
          </div>
          <div className="flex items-center gap-1.5 ml-2 flex-shrink-0">
            <Tooltip text="Nhân bản vũ trụ này sang ngách mới — sao chép nhân vật, society, arc template." position="bottom" maxWidth={240}>
              <button onClick={() => setShowCloneModal(true)}
                className="text-xs px-2.5 py-1.5 rounded-xl bg-violet-500/15 text-violet-400 hover:bg-violet-500/25 flex items-center gap-1.5 border border-violet-500/20 transition-colors">
                <Copy size={12} /> Clone
              </button>
            </Tooltip>
            {isAdmin && (
              <Tooltip text="Xóa toàn bộ vũ trụ này — Admin only. Không thể hoàn tác." position="bottom" maxWidth={220}>
                <button onClick={() => setConfirmDeleteUni(true)}
                  className="p-1.5 rounded-xl text-red-500/60 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                  <Trash2 size={14} />
                </button>
              </Tooltip>
            )}
            <Tooltip text="Đóng panel này."><button onClick={onClose} className={ICON_BTN}><X size={16} /></button></Tooltip>
          </div>
        </div>

        {/* Inner tabs */}
        <div className="flex gap-0.5 px-4 sm:px-6 pt-2 pb-0 flex-shrink-0 overflow-x-auto">
          {DETAIL_TABS.map(({ k, icon, label }) => (
            <button key={k} onClick={() => setDetailTab(k)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-t-xl text-xs font-medium transition-colors whitespace-nowrap border-b-2 -mb-px
                ${detailTab === k ? 'border-violet-500 text-violet-300 bg-violet-500/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}>
              {icon}{label}
            </button>
          ))}
        </div>
        <div className="border-b border-gray-800 flex-shrink-0" />

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">

          {/* ── Lore tab ── */}
          {detailTab === 'lore' && (
            <div className="flex flex-col gap-5">
              <section>
                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                  Tóm tắt Lore
                  <Tooltip text="Lore tóm tắt được AI đọc khi sinh kịch bản — click vào nội dung để sửa." position="right" maxWidth={220}>
                    <Info size={10} className="text-gray-600 cursor-default" />
                  </Tooltip>
                </div>
                <div className="text-sm text-white bg-gray-900/50 rounded-xl p-3 min-h-[60px]">
                  {isAdmin
                    ? <InlineEdit value={universe.lore_summary || ''} onSave={v => updateField('lore_summary', v)} multiline />
                    : (universe.lore_summary || <span className="text-gray-500 italic text-xs">Chưa có mô tả — chỉ Admin mới sửa được.</span>)}
                </div>
              </section>
              <section>
                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                  Mức độ mâu thuẫn: <span className="text-orange-400">{universe.conflict_level}/10</span>
                  <Tooltip text="Mức độ xung đột ảnh hưởng đến archetype nào được kích hoạt và cường độ drama của kịch bản." position="right" maxWidth={260}>
                    <Info size={10} className="text-gray-600 cursor-default" />
                  </Tooltip>
                </div>
                <input type="range" min={0} max={10} value={universe.conflict_level}
                  onChange={e => updateField('conflict_level', parseInt(e.target.value))}
                  disabled={!isAdmin}
                  className="w-full accent-orange-400 disabled:opacity-50 disabled:cursor-not-allowed" />
                <div className="flex justify-between text-[10px] text-gray-600 mt-1">
                  <span>Nhẹ nhàng</span><span>Trung bình</span><span>Kịch tính cao</span>
                </div>
              </section>
              <section>
                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                  Trạng thái
                  <Tooltip text="Trạng thái hiện tại của vũ trụ — Active: đang sản xuất. Paused: tạm dừng. Archived: lưu trữ." position="right" maxWidth={250}>
                    <Info size={10} className="text-gray-600 cursor-default" />
                  </Tooltip>
                </div>
                <div className="flex gap-2 sm:gap-3 md:gap-4">
                  {['active', 'paused', 'archived'].map(s => (
                    <Tooltip key={s} text={`Chuyển trạng thái sang "${s}" — Admin only.`} position="bottom">
                      <button onClick={() => updateField('status', s)} disabled={!isAdmin}
                        className={`text-xs px-3 py-1.5 rounded-xl font-medium border transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                          ${universe.status === s ? UNIVERSE_STATUS_COLORS[s] : 'text-gray-500 border-gray-700 hover:border-gray-600'}`}>
                        {s}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </section>
              <section>
                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                  Nguồn Thư Viện
                  <Tooltip text="Chọn thư viện nào AI sẽ đọc khi lên kế hoạch và viết kịch bản cho vũ trụ này." position="right" maxWidth={260}>
                    <Info size={10} className="text-gray-600 cursor-default" />
                  </Tooltip>
                </div>
                <div className="flex flex-wrap gap-2 mb-3">
                  {[
                    { v: 'external', label: '🌐 Kho tư liệu', desc: 'Dùng Kho tư liệu thực tế (ext library)' },
                    { v: 'none',     label: '🚫 Không dùng', desc: 'Bỏ qua thư viện — AI dùng kiến thức chung' },
                  ].map(opt => (
                    <Tooltip key={opt.v} text={isAdmin ? opt.desc : 'Chỉ Admin mới đổi được nguồn thư viện.'} position="bottom" maxWidth={220}>
                      <button
                        onClick={() => updateField('library_source', opt.v)} disabled={!isAdmin}
                        className={`text-xs px-3 py-1.5 rounded-xl font-medium border transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                          ${(universe.library_source || 'external') === opt.v
                            ? 'text-violet-300 bg-violet-500/15 border-violet-500/40'
                            : 'text-gray-500 border-gray-700 hover:border-gray-600 hover:text-gray-400'}`}>
                        {opt.label}
                      </button>
                    </Tooltip>
                  ))}
                </div>

              </section>
              <section>
                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                  Voice Profile
                  <Tooltip text="Cấu hình giọng đọc được AI dùng khi sinh audio script. Thay đổi qua backend hoặc Admin." position="right" maxWidth={240}>
                    <Info size={10} className="text-gray-600 cursor-default" />
                  </Tooltip>
                </div>
                <pre className="text-xs bg-gray-900/50 rounded-xl p-3 text-violet-400 overflow-x-auto">
                  {JSON.stringify(universe.voice_profile || { speed: 1.0, voice: 'neutral', model: 'default' }, null, 2)}
                </pre>
              </section>
            </div>
          )}

          {/* ── Characters tab ── */}
          {detailTab === 'chars' && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-xs font-semibold text-gray-400">Nhân vật theo 7 tầng xã hội</p>
                  <p className="text-[11px] text-gray-600">{chars.length} nhân vật</p>
                </div>
                <Tooltip text="Thêm nhân vật mới vào vũ trụ — Thiên thần, Nhân chính, Phản diện, Tiên tri…" position="left" maxWidth={240}>
                  <button onClick={() => setShowAddChar(p => !p)} className={BTN_PRIMARY + ' text-xs'}>
                    <Plus size={12} /> Thêm nhân vật
                  </button>
                </Tooltip>
              </div>
              <AnimatePresence>
                {showAddChar && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden mb-3">
                    <div className="bg-gray-900/80 border border-gray-700 rounded-2xl p-3 flex flex-col gap-2 sm:gap-3 md:gap-4">
                      <input className={INPUT + ' text-sm'} placeholder="Tên nhân vật…" value={newChar.name} onChange={e => setNewChar(p => ({ ...p, name: e.target.value }))} autoFocus />
                      <select className={SELECT + ' text-sm'} value={newChar.role} onChange={e => setNewChar(p => ({ ...p, role: e.target.value }))}>
                        <option value="supreme">🔴 Thượng đế (Tầng 1 — Quyền lực tối cao)</option>
                        <option value="angel">🔵 Thiên thần (Tầng 2 — Thừa hành)</option>
                        <option value="protagonist">🟢 Nhân vật chính (Tầng 3 — Ý chí tự do)</option>
                        <option value="prophet">🩷 Tiên tri (Tầng 7 — Nhìn thấy tương lai)</option>
                        <option value="antagonist">🔴 Phản diện</option>
                        <option value="supporting">⚪ Phụ</option>
                        <option value="location">🟣 Địa điểm</option>
                        <option value="item">🟠 Vật phẩm</option>
                      </select>
                      <textarea className={INPUT + ' text-sm resize-none'} placeholder="Mô tả đặc điểm, vai trò, năng lực…" value={newChar.description} onChange={e => setNewChar(p => ({ ...p, description: e.target.value }))} />
                      <div className="flex gap-2 sm:gap-3 md:gap-4 justify-end">
                        <button onClick={() => setShowAddChar(false)} className={BTN_GHOST + ' text-xs'}>Hủy</button>
                        <button onClick={addChar} className={BTN_PRIMARY + ' text-xs'}><Check size={12} /> Thêm</button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="flex flex-col gap-2 sm:gap-3 md:gap-4">
                {chars.map(c => (
                  <div key={c.id} className="flex items-start gap-2.5 p-3 rounded-xl bg-gray-900/50 border border-gray-800 hover:border-gray-700 transition-colors">
                    <Tooltip text={`Vai trò: ${ROLE_LABELS[c.role] || c.role}`} position="right">
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0 cursor-default ${ROLE_COLORS[c.role] || 'text-gray-400 bg-gray-500/10'}`}>
                        {ROLE_LABELS[c.role] || c.role}
                      </span>
                    </Tooltip>
                    <div className="flex-1 min-w-0 break-words">
                      <p className="text-sm font-semibold text-white">{c.name}</p>
                      {c.description && <p className="text-xs text-gray-500 mt-0.5">{c.description}</p>}
                      {c.last_status && <p className="text-xs text-yellow-400 mt-0.5">↳ {c.last_status}</p>}
                      {c.is_alive === false && <p className="text-xs text-red-400 mt-0.5">⚠️ Đã mất/chết</p>}
                    </div>
                    {isAdmin && (
                    <Tooltip text={`Xóa nhân vật "${c.name}" — không thể hoàn tác. Admin only.`} position="left" maxWidth={200}>
                      <button onClick={() => setConfirmDeleteChar(c)} className="p-1.5 text-red-400/60 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors flex-shrink-0">
                        <Trash2 size={12} />
                      </button>
                    </Tooltip>
                    )}
                  </div>
                ))}
                {chars.length === 0 && (
                  <div className="text-center py-8 text-gray-600">
                    <Users size={32} className="mx-auto mb-2 opacity-30" />
                    <p className="text-xs">Chưa có nhân vật nào. Thêm nhân vật để AI có thể xây dựng câu chuyện.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Society tab ── */}
          {detailTab === 'society' && <SocietyWizard universeId={universe.id} />}

          {/* ── Arc tab ── */}
          {detailTab === 'arc' && <ArcPanel universeId={universe.id} isAdmin={isAdmin} />}

          {/* ── Readiness tab ── */}
          {detailTab === 'readiness' && <ReadinessPanel universeId={universe.id} />}
        </div>

        {/* Safe-area spacer — keeps content clear of the home indicator on mobile */}
        <div className="md:hidden shrink-0 safe-area-bottom" />
      </motion.div>

      {/* Clone Modal */}
      <AnimatePresence>
        {showCloneModal && (
          <CloneModal universe={universe} onClose={() => setShowCloneModal(false)}
            onCreated={(newUni) => {
              setShowCloneModal(false)
              onCloneCreated?.(newUni)
              toast.success(`Đã nhân bản → ${newUni.name}`)
            }} />
        )}
      </AnimatePresence>

      {/* Confirm delete char */}
      <AnimatePresence>
        {confirmDeleteChar && (
          <ConfirmModal
            title={`Xóa nhân vật "${confirmDeleteChar.name}"?`}
            message="Nhân vật sẽ bị xóa vĩnh viễn khỏi vũ trụ này. AI sẽ không còn tham chiếu đến nhân vật này."
            confirmLabel="Xóa nhân vật"
            onConfirm={() => deleteChar(confirmDeleteChar.id)}
            onCancel={() => setConfirmDeleteChar(null)}
          />
        )}
      </AnimatePresence>

      {/* Confirm delete universe */}
      <AnimatePresence>
        {confirmDeleteUni && (
          <ConfirmModal
            title={`Xóa vũ trụ "${universe.name}"?`}
            message="Toàn bộ nhân vật, society, arc, và lịch sử sản xuất sẽ bị xóa vĩnh viễn. Hành động này KHÔNG THỂ hoàn tác."
            confirmLabel={deletingUni ? 'Đang xóa…' : 'Xóa vĩnh viễn'}
            onConfirm={deleteUniverse}
            onCancel={() => setConfirmDeleteUni(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function UniversePage() {
  const { user }           = useAuth()
  const [tab, setTab]      = useState('universes')
  const [universes, setUniverses] = useState([])
  const [rules, setRules]  = useState([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [selected, setSelected]     = useState(null)
  const [deleteRuleTarget, setDeleteRuleTarget] = useState(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const isAdmin = user?.role === 'admin'

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const [u, r] = await Promise.all([universeApi.listUniverses(), universeApi.listRules()])
      setUniverses(normalizeUniverseList(u.data))
      setRules(Array.isArray(r.data) ? r.data.filter(Boolean) : [])
    } catch { toast.error('Không thể tải dữ liệu') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { reload() }, [reload])

  const toggleRule = async (rule) => {
    try {
      await universeApi.updateRule(rule.id, { is_active: !rule.is_active })
      setRules(p => p.map(r => r.id === rule.id ? { ...r, is_active: !r.is_active } : r))
    } catch { toast.error('Lỗi cập nhật') }
  }

  const filteredUniverses = universes
    .filter(u => !search || u.name?.toLowerCase().includes(search.toLowerCase()) || u.genre?.toLowerCase().includes(search.toLowerCase()))
    .filter(u => !statusFilter || u.status === statusFilter)

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-800">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2 sm:gap-3 truncate">
            <Globe size={16} className="shrink-0 sm:size-[20px]" /> Tàng Kinh Các
          </h1>
          <p className="hidden xs:block text-xs text-gray-500 mt-0.5 truncate">Quản lý Vũ trụ nội dung · Bộ Luật Máu · Dòng thời gian</p>
        </div>
        <div className="flex flex-row items-center gap-2 shrink-0">
          <Tooltip text="Tải lại dữ liệu từ server." position="bottom">
            <button onClick={reload} className={ICON_BTN}><RefreshCw size={12} className={`${loading ? 'animate-spin' : ''} sm:size-[14px]`} /></button>
          </Tooltip>
          {tab === 'universes' && (
            <Tooltip text="Tạo vũ trụ nội dung mới — wizard 2 bước: thông tin cơ bản + xã hội 7 tầng." position="bottom" maxWidth={240}>
              <button onClick={() => setShowCreate(true)} className={BTN_PRIMARY}>
                <Plus size={16} /> <span className="hidden xs:inline">Vũ trụ mới</span>
              </button>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-0 px-4 sm:px-6 pt-3 border-b border-gray-800">
        {[
          { k: 'universes', icon: <Globe size={13} />, label: `Vũ Trụ (${universes.length})` },
          { k: 'rules',     icon: <Flame size={13} />, label: `Bộ Luật Máu (${rules.length})` },
        ].map(({ k, icon, label }) => (
          <button key={k} onClick={() => setTab(k)}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px
              ${tab === k ? 'border-violet-500 text-violet-400' : 'border-transparent text-gray-500 hover:text-white'}`}>
            {icon}{label}
          </button>
        ))}
      </div>

      <div className="px-4 sm:px-6 py-4 sm:py-6">
        {/* Search & filter — only for universes tab */}
        {tab === 'universes' && (
          <div className="flex gap-2 sm:gap-3 md:gap-4 mb-5 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
              <input
                className={INPUT + ' pl-9'}
                placeholder="Tìm vũ trụ theo tên, thể loại…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {['', 'active', 'paused', 'archived'].map(s => (
                <Tooltip key={s} text={s ? `Lọc: ${s}` : 'Tất cả trạng thái'} position="bottom">
                  <button onClick={() => setStatusFilter(s)}
                    className={`text-xs px-3 py-2 rounded-xl font-medium border transition-colors
                      ${statusFilter === s
                        ? s ? UNIVERSE_STATUS_COLORS[s] + ' border-current' : 'bg-violet-600 text-white border-violet-600'
                        : 'text-gray-500 border-gray-700 hover:border-gray-600 hover:text-gray-300'}`}>
                    {s || 'Tất cả'}
                  </button>
                </Tooltip>
              ))}
            </div>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
            {[1, 2, 3].map(i => <div key={i} className={CARD + ' animate-pulse h-36'} />)}
          </div>
        ) : tab === 'universes' ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
              {filteredUniverses.map(u => (
                <UniverseCard key={u.id} universe={u} onClick={() => setSelected(u)} />
              ))}
            </div>
            {filteredUniverses.length === 0 && (
              <div className="text-center text-gray-600 py-20">
                <Globe size={48} className="mx-auto mb-3 sm:mb-4 md:mb-5 opacity-20" />
                {search || statusFilter
                  ? <p className="text-sm">Không tìm thấy vũ trụ nào với bộ lọc hiện tại.</p>
                  : <p className="text-sm">Chưa có vũ trụ nào. Hãy tạo vũ trụ đầu tiên!</p>
                }
              </div>
            )}
          </>
        ) : (
          /* Rules tab */
          <div className="flex flex-col gap-2 sm:gap-3 md:gap-4">
            {isAdmin && (
              <div className="flex justify-end mb-1">
                <AddRuleForm onAdded={(r) => setRules(p => [r, ...p])} />
              </div>
            )}
            {rules.length > 0 && (
              <div className="flex gap-1.5 flex-wrap mb-2">
                <p className="text-xs text-gray-500 self-center mr-1">
                  {rules.filter(r => r.is_active).length}/{rules.length} luật đang bật
                </p>
              </div>
            )}
            {rules.map(r => (
              <RuleCard key={r.id} rule={r} onToggle={() => toggleRule(r)} onDelete={() => setDeleteRuleTarget(r)} isAdmin={isAdmin} />
            ))}
            {rules.length === 0 && (
              <div className="text-center py-20 text-gray-600">
                <Flame size={48} className="mx-auto mb-3 sm:mb-4 md:mb-5 opacity-20" />
                <p className="text-sm mb-2">Chưa có luật nào.</p>
                {isAdmin
                  ? <p className="text-xs">Dùng nút "Thêm Luật" để tạo luật máu đầu tiên, hoặc chạy seed script để nạp bộ luật mẫu.</p>
                  : <p className="text-xs">Liên hệ Admin để thêm luật.</p>
                }
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <AnimatePresence>
        {deleteRuleTarget && (
          <ConfirmModal
            title={`Xóa luật "${deleteRuleTarget.title}"?`}
            message="Luật này sẽ bị xóa khỏi Bộ Luật Máu. AI sẽ không còn áp dụng luật này. Hành động không thể hoàn tác."
            confirmLabel="Xóa luật"
            onConfirm={async () => {
              try {
                await universeApi.deleteRule(deleteRuleTarget.id)
                setRules(p => p.filter(r => r.id !== deleteRuleTarget.id))
                toast.success('Đã xóa luật')
              } catch { toast.error('Không thể xóa') }
              finally { setDeleteRuleTarget(null) }
            }}
            onCancel={() => setDeleteRuleTarget(null)}
          />
        )}
      </AnimatePresence>

      {showCreate && (
        <CreateUniverseModal
          onClose={() => setShowCreate(false)}
          onCreated={(u) => {
            if (u) setUniverses(p => [u, ...p].filter(Boolean))
            setShowCreate(false)
          }}
        />
      )}

      {selected && (
        <UniverseDetail
          universe={selected}
          onClose={() => setSelected(null)}
          onUpdated={(updated) => {
            if (!updated) return
            setUniverses(p => p.map(u => (u && u.id === updated.id ? updated : u)).filter(Boolean))
            setSelected(updated)
          }}
          onCloneCreated={(newUni) => {
            if (newUni) setUniverses(p => [...p, newUni].filter(Boolean))
          }}
          onDelete={(id) => {
            setUniverses(p => p.filter(u => u.id !== id))
          }}
        />
      )}
    </div>
  )
}


