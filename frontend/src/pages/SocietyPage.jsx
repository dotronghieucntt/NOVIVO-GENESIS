/**
 * SocietyPage — Xã Hội Vạn Vật (Layer 2 of 4 in Orchestrator prompt)
 * 7-tier universal society blueprint applied to any universe.
 */

import { useState, useEffect, useCallback, useRef, forwardRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Crown, Swords, Users, Scale, Eye, Skull,
  Plus, Pencil, Trash2, RefreshCw, Shield,
  BookOpen, CheckCircle2, XCircle, Sparkles, Wand2,
  Copy, Check, Search, X, Info,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { societyApi, universeApi } from '@/lib/api'
import { asArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, TEXTAREA, BTN_PRIMARY, BTN_GHOST, LABEL } from '@/lib/uiTokens'

// ── Tooltip ───────────────────────────────────────────────────────────────────

// ── Confirm Modal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 8 }}
        transition={{ duration: 0.15 }}
        className="bg-gray-950 border border-gray-800 rounded-2xl p-4 sm:p-6 w-full max-w-sm shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-3">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${danger ? 'bg-red-500/10 border border-red-500/20' : 'bg-amber-500/10 border border-amber-500/20'}`}>
            <Trash2 size={15} className={danger ? 'text-red-400' : 'text-amber-400'} />
          </div>
          <h3 className="font-bold text-white text-sm">{title}</h3>
        </div>
        <p className="text-xs text-gray-400 leading-relaxed mb-5">{message}</p>
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-2.5 justify-start sm:justify-end">
          <button onClick={onCancel} className={BTN_GHOST}>Hủy</button>
          <button onClick={onConfirm}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-amber-600 hover:bg-amber-500 text-white'}`}>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ── Copy button ───────────────────────────────────────────────────────────────
function CopyBtn({ text, className = '' }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }
  return (
    <button onClick={copy} className={`flex items-center gap-1.5 text-xs px-2 py-1 min-h-[40px] sm:min-h-0 rounded-lg transition-all ${copied ? 'text-emerald-400' : 'text-gray-500 hover:text-white hover:bg-gray-800'} ${className}`}>
      {copied ? <Check size={11} /> : <Copy size={11} />}
      {copied ? 'Đã sao chép' : 'Sao chép'}
    </button>
  )
}

// ── Tier config ───────────────────────────────────────────────────────────────
const TIERS = [
  { key: 1, label: 'Thượng Đế',  icon: Crown,    color: 'text-yellow-400',  bg: 'bg-yellow-500/8',   border: 'border-yellow-500/25', desc: 'Nguồn quyền lực tối cao — ẩn mình, chỉ cảm nhận qua mệnh lệnh', tooltip: 'Quyền lực tối thượng của vũ trụ. Không cần xuất hiện trực tiếp — tạo drama qua tác động gián tiếp.' },
  { key: 2, label: 'Thiên Thần', icon: Shield,   color: 'text-blue-400',    bg: 'bg-blue-500/8',     border: 'border-blue-500/25',   desc: 'Tầng thừa hành trung thành — có cá tính riêng, nguồn drama chính', tooltip: 'Những kẻ thừa hành có ý chí riêng. Drama xảy ra khi họ mâu thuẫn lệnh trên vs lương tâm.' },
  { key: 3, label: 'Con Người',  icon: Users,    color: 'text-emerald-400', bg: 'bg-emerald-500/8',  border: 'border-emerald-500/25',desc: 'Nhân vật chính — có ý chí tự do, lựa chọn tạo xung đột', tooltip: 'Nhân vật có ý chí tự do. Sự lựa chọn của họ đẩy arc tiến lên.' },
  { key: 4, label: 'Giai Cấp',  icon: BookOpen, color: 'text-purple-400',  bg: 'bg-purple-500/8',   border: 'border-purple-500/25', desc: 'Phân tầng xã hội — ai muốn lên, ai sợ xuống, ai bị kẹt giữa', tooltip: 'Hệ thống phân cấp tạo ra conflict tự nhiên. Ai muốn leo lên và ai bảo vệ vị trí?' },
  { key: 5, label: 'Luật Lệ',   icon: Scale,    color: 'text-orange-400',  bg: 'bg-orange-500/8',   border: 'border-orange-500/25', desc: 'Luật thành văn + bất thành văn + điều cấm kỵ tối thượng', tooltip: 'Luật tạo ranh giới — vi phạm luật = drama. Điều cấm kỵ là vũ khí drama mạnh nhất.' },
  { key: 6, label: 'Kẻ Thù',    icon: Swords,   color: 'text-red-400',     bg: 'bg-red-500/8',      border: 'border-red-500/25',    desc: '3 loại kẻ thù bắt buộc: ngoài / trong / vô hình', tooltip: '3 tầng kẻ thù: bên ngoài (lãnh thổ), bên trong (phản bội), vô hình (thiên nhiên/thời gian).' },
  { key: 7, label: 'Tiên Tri',  icon: Eye,      color: 'text-violet-400',  bg: 'bg-violet-500/8',   border: 'border-violet-500/25', desc: 'Nhân vật nhìn thấy tương lai — giữ tension dài hạn, không ai tin', tooltip: 'Oracle bí ẩn luôn đúng nhưng không ai tin. Giữ viewer xem tiếp để xem tiên tri có đúng không.' },
]

const ROLE_TIER = {
  supreme:     1,
  angel:       2,
  protagonist: 3,
  antagonist:  6,
  supporting:  3,
  prophet:     7,
  location:    null,
  item:        null,
}

const ROLE_LABELS = {
  supreme:     'Thượng Đế',
  angel:       'Thiên Thần',
  protagonist: 'Nhân vật chính',
  antagonist:  'Kẻ phản diện',
  supporting:  'Phụ trợ',
  prophet:     'Tiên Tri',
  location:    'Địa điểm',
  item:        'Vật phẩm',
}

const ROLE_COLORS = {
  supreme:     'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
  angel:       'text-blue-400 bg-blue-500/10 border-blue-500/30',
  protagonist: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
  antagonist:  'text-red-400 bg-red-500/10 border-red-500/30',
  supporting:  'text-gray-300 bg-gray-700/30 border-gray-600/30',
  prophet:     'text-violet-400 bg-violet-500/10 border-violet-500/30',
  location:    'text-sky-400 bg-sky-500/10 border-sky-500/30',
  item:        'text-amber-400 bg-amber-500/10 border-amber-500/30',
}

// ── Character Card ────────────────────────────────────────────────────────────
// forwardRef bắt buộc: thẻ này nằm trong <AnimatePresence mode="popLayout">, mà
// popLayout cần ref tới DOM node để đo kích thước. Khi còn là function component
// thường, React báo "Function components cannot be given refs", ref bị bỏ qua và
// hiệu ứng exit / giữ chỗ khi xóa nhân vật không chạy đúng.
const CharacterCard = forwardRef(function CharacterCard({ char, onEdit, onDelete }, ref) {
  const tier = TIERS.find(t => t.key === ROLE_TIER[char.role])
  const roleColor = ROLE_COLORS[char.role] || 'text-gray-400 bg-gray-700/30 border-gray-600/30'
  return (
    <motion.div
      ref={ref}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      className={`group rounded-xl border p-3.5 flex items-start gap-3 transition-all hover:border-white/15 ${tier ? tier.bg + ' ' + tier.border : 'bg-gray-900/50 border-gray-800'}`}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <span className={`text-xs font-bold px-2 py-0.5 rounded-full border max-w-full truncate ${roleColor}`}>
            {ROLE_LABELS[char.role] || char.role}
          </span>
          {!char.is_alive && (
            <span className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
              <Skull size={9} /> Đã chết
            </span>
          )}
        </div>
        <p className="text-sm font-bold text-white truncate">{char.name}</p>
        {char.description && (
          <p className="text-xs text-gray-400 mt-0.5 line-clamp-2 leading-relaxed">{char.description}</p>
        )}
        {char.metadata?.power && (
          <p className="text-xs text-blue-400/80 mt-1 line-clamp-1">{`?`} {char.metadata.power}</p>
        )}
        {char.metadata?.weakness && (
          <p className="text-xs text-orange-400/70 mt-0.5 line-clamp-1">{`?`} {char.metadata.weakness}</p>
        )}
        {char.metadata?.key_quote && (
          <p className="text-xs text-gray-500 mt-0.5 italic line-clamp-1">"{char.metadata.key_quote}"</p>
        )}
        {char.last_status && (
          <p className="text-xs text-gray-500 mt-1 italic line-clamp-1">● {char.last_status}</p>
        )}
        {char.first_ep && (
          <p className="text-xs text-gray-600 mt-0.5">Xuất hiện Tập {char.first_ep}</p>
        )}
      </div>
      <div className="flex gap-1 flex-shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
        <Tooltip text="Chỉnh sửa thông tin nhân vật" position="left">
          <button onClick={() => onEdit(char)}
            className="p-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center hover:bg-white/10 rounded-lg text-gray-500 hover:text-white transition-colors">
            <Pencil size={12} />
          </button>
        </Tooltip>
        <Tooltip text="Xóa nhân vật này vĩnh viễn" position="left">
          <button onClick={() => onDelete(char)}
            className="p-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center hover:bg-red-500/20 rounded-lg text-gray-500 hover:text-red-400 transition-colors">
            <Trash2 size={12} />
          </button>
        </Tooltip>
      </div>
    </motion.div>
  )
})

// ── Character Modal ────────────────────────────────────────────────────────────
function CharacterModal({ initial, onClose, onSave, loading }) {
  const meta = initial?.metadata || {}
  const [form, setForm] = useState({
    name:        initial?.name        || '',
    role:        initial?.role        || 'protagonist',
    description: initial?.description || '',
    first_ep:    initial?.first_ep    || '',
    last_status: initial?.last_status || '',
    is_alive:    initial?.is_alive    ?? true,
    key_quote:   meta.key_quote       || '',
    power:       meta.power           || '',
    weakness:    meta.weakness        || '',
  })
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  // Escape to close
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [onClose])

  const submit = () => {
    if (!form.name.trim()) { toast.error('Nhập tên nhân vật'); return }
    const { key_quote, power, weakness, ...rest } = form
    // Start from existing metadata (preserves any other keys), then sync these
    // 3 managed keys with the current form state — including clearing them
    // when the user empties the field (backend replaces metadata wholesale,
    // so a stale truthy-only merge would silently keep the old value).
    const metadata = { ...(initial?.metadata || {}) }
    if (key_quote) metadata.key_quote = key_quote; else delete metadata.key_quote
    if (power)     metadata.power     = power;     else delete metadata.power
    if (weakness)  metadata.weakness  = weakness;  else delete metadata.weakness
    onSave({
      ...rest,
      first_ep: form.first_ep ? parseInt(form.first_ep) : undefined,
      metadata,
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}>
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 8 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0 }}
        transition={{ duration: 0.15 }}
        className="bg-gray-950 border border-gray-800 rounded-2xl p-4 sm:p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center">
            <Users size={15} className="text-violet-400" />
          </div>
          <h3 className="text-base font-bold text-white">
            {initial?.id ? 'Chỉnh sửa nhân vật' : 'Thêm nhân vật mới'}
          </h3>
          <button onClick={onClose} className="ml-auto p-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg hover:bg-gray-800 text-gray-500 hover:text-white transition-colors">
            <X size={15} />
          </button>
        </div>
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <label className={LABEL}>Tên nhân vật *</label>
              <input className={INPUT} placeholder="VD: Nữ hoàng Aria"
                value={form.name} onChange={e => set('name', e.target.value)}
                autoFocus />
            </div>
            <div>
              <label className={LABEL}>Vai trò</label>
              <select className={INPUT} value={form.role} onChange={e => set('role', e.target.value)}>
                {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className={LABEL}>Mô tả nhân vật</label>
            <textarea className={TEXTAREA} rows={3}
              placeholder="Đặc điểm, cá tính, năng lực, bí ẩn cần giữ..."
              value={form.description} onChange={e => set('description', e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <label className={LABEL}>Trạng thái hiện tại</label>
              <input className={INPUT} placeholder="VD: Đang trốn chạy, bị thương"
                value={form.last_status} onChange={e => set('last_status', e.target.value)} />
            </div>
            <div>
              <label className={LABEL}>Xuất hiện Tập</label>
              <input type="number" min="1" className={INPUT}
                placeholder="Số tập"
                value={form.first_ep} onChange={e => set('first_ep', e.target.value)} />
            </div>
          </div>
          <div className="space-y-2.5">
            <div>
              <label className={LABEL}>Power / Strength</label>
              <input className={INPUT} placeholder="VD: Control fire, photographic memory..."
                value={form.power} onChange={e => set('power', e.target.value)} />
            </div>
            <div>
              <label className={LABEL}>Weakness / Flaw</label>
              <input className={INPUT} placeholder="VD: Cannot refuse pleas from children..."
                value={form.weakness} onChange={e => set('weakness', e.target.value)} />
            </div>
            <div>
              <label className={LABEL}>Key Quote (tagline)</label>
              <input className={INPUT} placeholder='VD: "No sin is unforgivable — only those who dare not ask"'
                value={form.key_quote} onChange={e => set('key_quote', e.target.value)} />
            </div>
          </div>
          <div>
            <Tooltip text="Nhân vật đã chết hoặc mất tích ảnh hưởng đến cách AI sử dụng nhân vật đó trong kịch bản" position="right" maxWidth={260}>
              <button type="button" onClick={() => set('is_alive', !form.is_alive)}
                className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl border transition-colors ${
                  form.is_alive
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-red-500/10 border-red-500/30 text-red-400'
                }`}
              >
                {form.is_alive ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                {form.is_alive ? 'Còn sống' : 'Đã chết / Mất tích'}
              </button>
            </Tooltip>
          </div>
        </div>
        <div className="flex gap-2.5 mt-5">
          <button onClick={submit} disabled={loading} className={`${BTN_PRIMARY} flex-1`}>
            {loading ? <><RefreshCw size={13} className="animate-spin" /> Đang lưu...</> : (initial?.id ? 'Cập nhật' : 'Thêm nhân vật')}
          </button>
          <button onClick={onClose} className={BTN_GHOST}>Hủy</button>
        </div>
      </motion.div>
    </div>
  )
}

// ── Hierarchy tier editor ──────────────────────────────────────────────────────
function HierarchyEditor({ tiers, onChange }) {
  const add = () => onChange([...tiers, { tier: tiers.length + 1, name: '', description: '', count: '' }])
  const remove = i => onChange(tiers.filter((_, idx) => idx !== i))
  const update = (i, k, v) => {
    const next = [...tiers]; next[i] = { ...next[i], [k]: v }; onChange(next)
  }
  return (
    <div className="space-y-2">
      {tiers.length === 0 && (
        <p className="text-xs text-gray-600 italic text-center py-3">Chưa có tầng nào. Thêm để mô tả phân cấp xã hội.</p>
      )}
      {tiers.map((t, i) => (
        <div key={i} className="flex flex-col sm:flex-row items-start sm:items-center gap-2 bg-gray-900/60 rounded-xl p-2.5 border border-gray-800">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-xs text-gray-500 sm:mt-2 w-5 text-center flex-shrink-0 font-mono">{i + 1}</span>
            <input className="w-20 px-2 py-2.5 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none sm:hidden" placeholder="SL" value={t.count || ''} onChange={e => update(i, 'count', e.target.value)} />
          </div>
          <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            <input className={INPUT} placeholder="Tên tầng" value={t.name} onChange={e => update(i, 'name', e.target.value)} />
            <input className={`${INPUT} col-span-2`} placeholder="Mô tả" value={t.description || ''} onChange={e => update(i, 'description', e.target.value)} />
          </div>
          <input className="w-20 px-2 py-2.5 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none hidden sm:block" placeholder="Số lượng" value={t.count || ''} onChange={e => update(i, 'count', e.target.value)} />
          <Tooltip text="Xóa tầng này">
            <button onClick={() => remove(i)} className="p-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 sm:mt-0.5 flex items-center justify-center hover:bg-red-500/20 rounded-lg text-gray-600 hover:text-red-400 transition-colors flex-shrink-0 self-end sm:self-auto">
              <Trash2 size={11} />
            </button>
          </Tooltip>
        </div>
      ))}
      <button onClick={add} className={`${BTN_GHOST} w-full justify-center text-xs`}>
        <Plus size={11} /> Thêm tầng
      </button>
    </div>
  )
}

// ── Laws editor ────────────────────────────────────────────────────────────────
function LawsEditor({ laws, onChange }) {
  const add = () => onChange([...laws, ''])
  const remove = i => onChange(laws.filter((_, idx) => idx !== i))
  const update = (i, v) => { const next = [...laws]; next[i] = v; onChange(next) }
  return (
    <div className="space-y-2">
      {laws.length === 0 && (
        <p className="text-xs text-gray-600 italic">Chưa có luật nào.</p>
      )}
      {laws.map((law, i) => (
        <div key={i} className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
          <span className="text-xs text-gray-600 w-5 text-center font-mono">{i + 1}.</span>
          <input className={INPUT} placeholder="VD: Cấm đào hầm sang lãnh thổ tộc khác" value={law} onChange={e => update(i, e.target.value)} />
          <button onClick={() => remove(i)} className="p-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center hover:bg-red-500/20 rounded-lg text-gray-600 hover:text-red-400 transition-colors flex-shrink-0">
            <Trash2 size={11} />
          </button>
        </div>
      ))}
      <button onClick={add} className={`${BTN_GHOST} text-xs`}>
        <Plus size={11} /> Thêm luật
      </button>
    </div>
  )
}

// ── MAIN PAGE ─────────────────────────────────────────────────────────────────
export default function SocietyPage() {
  const [universes, setUniverses]         = useState([])
  const [universeId, setUniverseId]       = useState('')
  const [state, setState]                 = useState(null)
  const [loading, setLoading]             = useState(false)
  const [saving, setSaving]               = useState(false)
  const [tab, setTab]                     = useState('overview')
  const [editForm, setEditForm]           = useState(null)
  const [charModal, setCharModal]         = useState(null)
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [aiTemplate, setAiTemplate]       = useState(null)
  const [generating, setGenerating]       = useState(false)
  const [charSearch, setCharSearch]       = useState('')
  const [charRoleFilter, setCharRoleFilter] = useState(null)
  const [applyingTemplate, setApplyingTemplate] = useState(false)

  const selectedUniverseMeta = universes.find(u => String(u.id) === universeId) || null

  // Load universes
  useEffect(() => {
    universeApi.listUniverses({ status: 'active' })
      .then(r => {
        const list = r.data?.items ?? (Array.isArray(r.data) ? r.data : [])
        setUniverses(list)
        if (list.length > 0 && !universeId) setUniverseId(String(list[0].id))
      })
      .catch(() => {})
  }, [])

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const r = await societyApi.getState(parseInt(universeId))
      setState(r.data)
      setEditForm({ ...r.data.society })
    } catch { toast.error('Không thể tải Xã Hội Vạn Vật') }
    finally { setLoading(false) }
  }, [universeId])

  useEffect(() => { load() }, [load])

  const soc = state?.society
  const chars = state?.characters || []
  const byRole = state?.characters_by_role || {}

  // ── Filtered characters ──
  const filteredChars = chars.filter(c => {
    if (charRoleFilter && c.role !== charRoleFilter) return false
    if (charSearch) {
      const q = charSearch.toLowerCase()
      return c.name.toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q) ||
        (c.last_status || '').toLowerCase().includes(q)
    }
    return true
  })

  // ── Save society config ──
  const handleSaveSociety = async () => {
    setSaving(true)
    try {
      await societyApi.upsertSociety(parseInt(universeId), editForm)
      toast.success('Đã lưu cấu hình xã hội')
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi lưu') }
    finally { setSaving(false) }
  }

  // ── Character CRUD ──
  const handleSaveChar = async (body) => {
    setSaving(true)
    try {
      if (charModal?.id) {
        await societyApi.updateCharacter(parseInt(universeId), charModal.id, body)
        toast.success('Đã cập nhật nhân vật')
      } else {
        await societyApi.addCharacter(parseInt(universeId), body)
        toast.success('Đã thêm nhân vật')
      }
      setCharModal(null)
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi lưu nhân vật') }
    finally { setSaving(false) }
  }

  const handleDeleteChar = async (char) => {
    setSaving(true)
    try {
      await societyApi.deleteCharacter(parseInt(universeId), char.id)
      toast.success(`Đã xóa ${char.name}`)
      setDeleteConfirm(null)
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi xóa') }
    finally { setSaving(false) }
  }

  const setEdit = (k, v) => setEditForm(f => ({ ...f, [k]: v }))

  // ── AI template generator ──
  const handleGenerateTemplate = async () => {
    setGenerating(true)
    try {
      const r = await societyApi.generateTemplate(parseInt(universeId))
      setAiTemplate(r.data.template)
      toast.success('AI đã gợi ý khuôn mẫu — xem lại trước khi áp dụng')
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi tạo khuôn mẫu') }
    finally { setGenerating(false) }
  }

  const handleApplyTemplate = async (createChars = false) => {
    if (!aiTemplate) return
    setApplyingTemplate(true)
    try {
      const { suggested_characters, ...societyFields } = aiTemplate
      const r = await societyApi.applyTemplate(parseInt(universeId), {
        society: societyFields,
        characters: createChars ? (suggested_characters || []) : [],
        create_characters: createChars,
      })
      const created = r.data?.characters_created ?? 0
      if (createChars && created > 0) {
        toast.success(`Đã lưu xã hội + tạo ${created} nhân vật mới`)
      } else {
        toast.success('Đã áp dụng khuôn mẫu vào xã hội')
      }
      setAiTemplate(null)
      setTab('config')
      load()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi áp dụng khuôn mẫu')
    } finally { setApplyingTemplate(false) }
  }

  // ── Tier fill status ──
  const getTierStatus = (tierNum) => {
    let filled = false, content = null
    if (tierNum === 1) { content = soc?.supreme_name; filled = !!content }
    else if (tierNum === 2) { const a = byRole['angel'] || []; content = a.length ? `${a.length} nhân vật` : soc?.angel_tier_notes; filled = !!(a.length || soc?.angel_tier_notes) }
    else if (tierNum === 3) { const p = (byRole['protagonist'] || []).concat(byRole['supporting'] || []); content = p.length ? `${p.length} nhân vật` : soc?.protagonist_tier_notes; filled = !!(p.length || soc?.protagonist_tier_notes) }
    else if (tierNum === 4) { const h = soc?.social_hierarchy || []; content = h.length ? `${h.length} tầng lớp` : null; filled = h.length > 0 }
    else if (tierNum === 5) { const l = soc?.laws_normal || []; content = l.length ? `${l.length} luật${soc?.laws_supreme_taboo ? ' + điều cấm kỵ' : ''}` : soc?.laws_supreme_taboo ? 'Có điều cấm kỵ' : null; filled = !!(l.length || soc?.laws_supreme_taboo) }
    else if (tierNum === 6) { const e = [soc?.enemy_external, soc?.enemy_internal, soc?.enemy_invisible].filter(Boolean); content = e.length ? `${e.length}/3 loại kẻ thù` : null; filled = e.length > 0 }
    else if (tierNum === 7) { const pr = byRole['prophet'] || []; content = pr.length ? `${pr.length} nhân vật` : soc?.prophet_description; filled = !!(pr.length || soc?.prophet_description) }
    return { filled, content }
  }

  const filledCount = TIERS.filter(t => getTierStatus(t.key).filled).length

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Sticky Header */}
      <div className="sticky top-0 z-30 bg-gray-950/95 backdrop-blur-sm border-b border-gray-800/80 px-3 sm:px-6 py-2.5 sm:py-4">
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="w-8 sm:w-9 h-8 sm:h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center flex-shrink-0 shadow-lg shadow-violet-500/20">
            <Crown size={15} className="sm:size-[17px] text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-sm sm:text-base font-bold text-white truncate">Xã Hội Vạn Vật</h1>
            <p className="hidden sm:block text-xs text-gray-500 truncate">Khuôn mẫu 7 tầng phổ quát — Layer 2 trong Orchestrator prompt</p>
          </div>
          {selectedUniverseMeta && (
            <div className="hidden md:flex items-center gap-3 text-xs text-gray-500 flex-shrink-0">
              <span className="flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 rounded-full bg-violet-400" />
                <span className="text-white font-semibold">{chars.length}</span> nhân vật
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 size={11} className="text-emerald-400" />
                <span className="text-emerald-400 font-semibold">{filledCount}/7</span> tầng
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 mt-2.5 sm:mt-3">
          <select
            className="flex-1 min-w-0 sm:flex-none sm:min-w-[200px] px-3 py-2 bg-gray-900 border border-gray-700 rounded-xl text-sm text-white focus:outline-none focus:border-violet-500/50 transition-colors"
            value={universeId}
            onChange={e => setUniverseId(e.target.value)}
            title="Chọn vũ trụ để quản lý xã hội"
          >
            <option value="">— Chọn vũ trụ —</option>
            {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          {universeId && (
            <>
              <Tooltip text="Dùng AI tạo toàn bộ khuôn mẫu 7 tầng dựa trên thông tin vũ trụ. Bạn xem lại và quyết định áp dụng." position="bottom" maxWidth={260}>
                <button onClick={handleGenerateTemplate} disabled={generating}
                  className="flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-0 font-medium border border-violet-500/30 text-violet-400 hover:bg-violet-500/10 transition-all disabled:opacity-40 flex-shrink-0 whitespace-nowrap">
                  {generating
                    ? <><RefreshCw size={12} className="animate-spin flex-shrink-0" /> <span className="hidden sm:inline">Đang tạo...</span></>
                    : <><Wand2 size={12} className="flex-shrink-0" /> <span className="hidden sm:inline">AI Khai sinh</span></>}
                </button>
              </Tooltip>
              <Tooltip text="Tải lại dữ liệu từ server" position="bottom">
                <button onClick={load} disabled={loading}
                  className="p-2 min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-xl border border-gray-700 text-gray-400 hover:text-white hover:bg-gray-800 transition-all flex-shrink-0">
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                </button>
              </Tooltip>
            </>
          )}
        </div>
        {selectedUniverseMeta && (
          <div className="md:hidden flex items-center gap-3 text-xs text-gray-500 mt-2">
            <span className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400" />
              <span className="text-white font-semibold">{chars.length}</span> nhân vật
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 size={11} className="text-emerald-400" />
              <span className="text-emerald-400 font-semibold">{filledCount}/7</span> tầng
            </span>
          </div>
        )}
      </div>

      {!universeId ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-gray-800 to-gray-900 border border-gray-700 flex items-center justify-center mb-2 sm:mb-3 md:mb-4">
            <Crown size={28} className="text-gray-600" />
          </div>
          <h3 className="text-base font-semibold text-gray-400 mb-2">Chọn Vũ Trụ</h3>
          <p className="text-xs text-gray-600 max-w-xs leading-relaxed">
            Mỗi vũ trụ có 7 tầng xã hội riêng. Chọn vũ trụ để bắt đầu cấu hình.
          </p>
        </div>
      ) : loading ? (
        <div className="flex items-center justify-center py-24">
          <div className="w-8 h-8 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
        </div>
      ) : state ? (
        <div className="p-3 sm:p-4 md:p-6 space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
          {/* AI Template Banner */}
          <AnimatePresence>
            {aiTemplate && (
              <motion.div
                initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                className="rounded-2xl border border-violet-500/30 bg-violet-500/5 p-4 sm:p-5"
              >
                <div className="flex items-start justify-between gap-4 mb-2 sm:mb-3 md:mb-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-violet-300 flex items-center gap-2 min-w-0">
                      <Sparkles size={14} className="flex-shrink-0" /> <span className="min-w-0 truncate">AI đã tạo khuôn mẫu cho "{state.universe_name}"</span>
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">Xem lại bên dưới. Bạn có thể áp dụng chỉ cấu hình hoặc áp dụng cả nhân vật gợi ý.</p>
                  </div>
                  <button onClick={() => setAiTemplate(null)} className="p-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg hover:bg-gray-800 text-gray-500 hover:text-white transition-colors flex-shrink-0">
                    <X size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4 max-h-48 overflow-y-auto">
                  {[
                    { label: '① Thượng Đế', value: aiTemplate.supreme_name, color: 'text-yellow-400' },
                    { label: '② Thiên Thần', value: aiTemplate.angel_tier_notes, color: 'text-blue-400' },
                    { label: '③ Con Người', value: aiTemplate.protagonist_tier_notes, color: 'text-emerald-400' },
                    { label: '④ Giai Cấp', value: asArray(aiTemplate.social_hierarchy).map(t => t.name).join(' → '), color: 'text-purple-400' },
                    { label: '⑤ Cấm kỵ', value: aiTemplate.laws_supreme_taboo, color: 'text-orange-400' },
                    { label: '⑥ Kẻ thù', value: [aiTemplate.enemy_external, aiTemplate.enemy_internal, aiTemplate.enemy_invisible].filter(Boolean).join(' | '), color: 'text-red-400' },
                    { label: '⑦ Tiên Tri', value: aiTemplate.prophet_description, color: 'text-violet-400' },
                  ].filter(r => r.value).map(({ label, value, color }) => (
                    <div key={label} className="bg-gray-900 rounded-xl p-2.5 border border-gray-800">
                    <p className={`text-xs font-bold mb-1 ${color}`}>{label}</p>
                      <p className="text-xs text-gray-300 line-clamp-2 leading-relaxed">{value}</p>
                    </div>
                  ))}
                </div>

                {asArray(aiTemplate.suggested_characters).length > 0 && (
                  <div className="mb-2 sm:mb-3 md:mb-4">
                    <p className="text-xs font-semibold text-gray-400 mb-2">
                      {aiTemplate.suggested_characters.length} nhân vật gợi ý:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {asArray(aiTemplate.suggested_characters).map((c, i) => {
                        const rc = ROLE_COLORS[c.role] || 'text-gray-400 bg-gray-700/30 border-gray-600/30'
                        return (
                          <span key={i} className={`text-xs px-2 py-1 rounded-full border font-medium max-w-full truncate ${rc}`}>
                            {c.name}
                          </span>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div className="flex gap-2 flex-wrap">
                  <button onClick={() => handleApplyTemplate(true)} disabled={applyingTemplate}
                    className={`${BTN_PRIMARY} bg-violet-600 hover:bg-violet-500`}>
                    {applyingTemplate ? <RefreshCw size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                    Áp dụng + tạo {aiTemplate.suggested_characters?.length || 0} nhân vật
                  </button>
                  <button onClick={() => handleApplyTemplate(false)} disabled={applyingTemplate}
                    className={BTN_GHOST}>
                    Chỉ áp dụng cấu hình
                  </button>
                  <button onClick={() => setAiTemplate(null)} className={BTN_GHOST}>Bỏ qua</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Tab bar */}
          <div className="flex gap-1 overflow-x-auto scrollbar-thin -mx-3 px-3 sm:mx-0 sm:px-0 sm:flex-wrap">
            {[
              { key: 'overview',    label: '7 Tầng tổng quan',          icon: Crown,  badge: `${filledCount}/7` , tooltip: 'View all 7 tiers — click to jump to config' },
              { key: 'characters',  label: `Nhân vật`,                  icon: Users,  badge: chars.length , tooltip: 'All characters grouped by tier — add, edit, delete' },
              { key: 'config',      label: 'Cấu hình xã hội',           icon: Scale,  badge: null , tooltip: 'Fill in 7 tiers: Supreme, Angels, People, Classes, Laws, Enemies, Prophet' },
              { key: 'preview',     label: 'Orchestrator Preview',       icon: Eye,    badge: null , tooltip: 'See the exact text block sent to Orchestrator as Layer 2 of 4' },
            ].map(({ key, label, icon: Icon, badge, tooltip }) => (
              <Tooltip key={key} text={tooltip} position="bottom" maxWidth={300}>
                <button onClick={() => setTab(key)}
                  className={`flex items-center gap-1.5 text-xs px-3 py-2 min-h-[40px] rounded-xl font-medium transition-all flex-shrink-0 whitespace-nowrap ${tab === key ? 'bg-violet-500/15 text-violet-300 border border-violet-500/30' : 'text-gray-500 hover:text-gray-300 border border-transparent hover:border-gray-700 hover:bg-gray-900/60'}`}
                >
                  <Icon size={12} className="flex-shrink-0" />
                  {label}
                  {badge !== null && badge !== undefined && (
                    <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold ml-0.5 ${tab === key ? 'bg-violet-500/20 text-violet-400' : 'bg-gray-800 text-gray-500'}`}>{badge}</span>
                  )}
                </button>
              </Tooltip>
            ))}
          </div>

          {/* ── Tab: Overview ── */}
          {tab === 'overview' && (
            <div className="space-y-2 sm:space-y-3 md:space-y-4">
              {chars.length === 0 && !soc?.supreme_name && !soc?.social_hierarchy?.length && (
                <div className="rounded-2xl border border-dashed border-violet-500/30 bg-violet-500/5 p-5 sm:p-8 text-center">
                  <Wand2 size={32} className="mx-auto mb-3 text-violet-400 opacity-70" />
                  <p className="text-sm font-semibold text-violet-300 mb-1">Vũ trụ này chưa có xã hội</p>
                  <p className="text-xs text-gray-500 mb-2 sm:mb-3 md:mb-4">AI Khai sinh sẽ điền tất cả 7 tầng dựa trên mô tả vũ trụ</p>
                  <button onClick={handleGenerateTemplate} disabled={generating}
                    className={`${BTN_PRIMARY} mx-auto`}>
                    {generating
                      ? <><RefreshCw size={13} className="animate-spin" /> Đang tạo khuôn mẫu...</>
                      : <><Sparkles size={13} /> AI Khai sinh khuôn mẫu 7 tầng</>}
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
                {TIERS.map(tier => {
                  const { filled, content } = getTierStatus(tier.key)
                  const Icon = tier.icon
                  return (
                    <Tooltip key={tier.key} text={tier.tooltip} position="top" maxWidth={260} className="w-full h-full">
                      <button
                        onClick={() => setTab('config')}
                        className={`w-full flex items-start gap-3 p-4 rounded-xl border cursor-pointer hover:border-white/20 transition-all text-left ${tier.bg} ${tier.border} ${!filled ? 'opacity-45 hover:opacity-70' : ''}`}
                      >
                        <Icon size={16} className={`${tier.color} flex-shrink-0 mt-0.5`} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <p className={`text-xs font-bold ${tier.color}`}>Tầng {tier.key} — {tier.label}</p>
                            {filled
                              ? <CheckCircle2 size={11} className="text-emerald-400 flex-shrink-0" />
                              : <XCircle size={11} className="text-gray-600 flex-shrink-0" />}
                          </div>
                          <p className="text-xs text-gray-400 line-clamp-1">{content || tier.desc}</p>
                        </div>
                        <div className={`w-2 h-2 rounded-full flex-shrink-0 mt-1.5 ${filled ? 'bg-emerald-400' : 'bg-gray-700'}`} />
                      </button>
                    </Tooltip>
                  )
                })}
              </div>

              {/* Overall progress */}
              <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs sm:text-xs md:text-sm font-medium text-gray-400">Tiến độ xây dựng xã hội</span>
                  <span className={`text-xs font-bold ${filledCount === 7 ? 'text-emerald-400' : filledCount >= 4 ? 'text-amber-400' : 'text-gray-500'}`}>
                    {filledCount}/7 tầng
                  </span>
                </div>
                <div className="flex gap-1">
                  {TIERS.map(t => {
                    const { filled } = getTierStatus(t.key)
                    return (
                      <Tooltip key={t.key} text={`Tầng ${t.key}: ${t.label}`}>
                        <div className={`flex-1 h-2 rounded-full transition-all ${filled ? '' : 'bg-gray-800'}`}
                          style={{ backgroundColor: filled ? (t.color.includes('yellow') ? '#eab308' : t.color.includes('blue') ? '#60a5fa' : t.color.includes('emerald') ? '#34d399' : t.color.includes('purple') ? '#c084fc' : t.color.includes('orange') ? '#fb923c' : t.color.includes('red') ? '#f87171' : '#a78bfa') + '60' : undefined }}
                        />
                      </Tooltip>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ── Tab: Characters ── */}
          {tab === 'characters' && (
            <div className="space-y-2 sm:space-y-3 md:space-y-4">
              {/* Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input
                    type="text"
                    value={charSearch}
                    onChange={e => setCharSearch(e.target.value)}
                    placeholder="Tìm nhân vật..."
                    className="w-full pl-9 pr-8 py-2 bg-gray-900 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors"
                  />
                  {charSearch && (
                    <button onClick={() => setCharSearch('')} className="absolute inset-y-0 right-0 px-3 flex items-center justify-center text-gray-500 hover:text-white">
                      <X size={13} />
                    </button>
                  )}
                </div>
                {/* Role filter */}
                <div className="flex gap-1 overflow-x-auto scrollbar-thin -mx-3 px-3 sm:mx-0 sm:px-0 sm:flex-wrap">
                  <button onClick={() => setCharRoleFilter(null)}
                    className={`text-xs px-2.5 py-1.5 min-h-[40px] flex items-center rounded-lg border transition-all flex-shrink-0 whitespace-nowrap ${!charRoleFilter ? 'bg-violet-500/15 text-violet-300 border-violet-500/30' : 'text-gray-500 border-gray-700 hover:text-gray-300'}`}>
                    Tất cả
                  </button>
                  {Object.entries(ROLE_LABELS).map(([k, v]) => {
                    const count = (byRole[k] || []).length
                    if (!count) return null
                    return (
                      <button key={k} onClick={() => setCharRoleFilter(charRoleFilter === k ? null : k)}
                        className={`text-xs px-2.5 py-1.5 min-h-[40px] flex items-center rounded-lg border transition-all flex-shrink-0 whitespace-nowrap ${charRoleFilter === k ? 'bg-violet-500/15 text-violet-300 border-violet-500/30' : 'text-gray-500 border-gray-700 hover:text-gray-300'}`}>
                        {v} <span className="opacity-60">({count})</span>
                      </button>
                    )
                  })}
                </div>
                <Tooltip text="Thêm nhân vật mới vào vũ trụ" position="bottom">
                  <button onClick={() => setCharModal({})} className={`${BTN_PRIMARY} w-full sm:w-auto flex-shrink-0`}>
                    <Plus size={13} /> Thêm nhân vật
                  </button>
                </Tooltip>
              </div>

              {filteredChars.length === 0 && chars.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-gray-900 border border-gray-800 flex items-center justify-center mb-2 sm:mb-3 md:mb-4">
                    <Users size={22} className="text-gray-600" />
                  </div>
                  <p className="text-sm font-medium text-gray-500 mb-1">Chưa có nhân vật nào</p>
                  <p className="text-xs text-gray-700">Thêm nhân vật để AI biết ai là ai trong vũ trụ</p>
                  <button onClick={() => setCharModal({})} className={`${BTN_PRIMARY} mt-4`}>
                    <Plus size={13} /> Thêm nhân vật đầu tiên
                  </button>
                </div>
              ) : filteredChars.length === 0 ? (
                <div className="text-center py-12 text-gray-600">
                  <Search size={28} className="mx-auto mb-2 opacity-30" />
                  <p className="text-sm">Không tìm thấy nhân vật phù hợp</p>
                </div>
              ) : (
                // Group by tier
                TIERS.map(tier => {
                  const tierChars = filteredChars.filter(c => ROLE_TIER[c.role] === tier.key)
                  if (!tierChars.length) return null
                  const Icon = tier.icon
                  return (
                    <div key={tier.key}>
                      <div className="flex items-center gap-2 mb-2.5">
                        <Icon size={13} className={tier.color} />
                        <h3 className={`text-xs font-bold uppercase tracking-wider ${tier.color}`}>
                          Tầng {tier.key} — {tier.label}
                        </h3>
                        <span className="text-xs text-gray-600">({tierChars.length})</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                        <AnimatePresence mode="popLayout">
                          {tierChars.map(c => (
                            <CharacterCard key={c.id} char={c}
                              onEdit={char => setCharModal(char)}
                              onDelete={char => setDeleteConfirm(char)}
                            />
                          ))}
                        </AnimatePresence>
                      </div>
                    </div>
                  )
                }).concat(
                  (() => {
                    const others = filteredChars.filter(c => ROLE_TIER[c.role] === null)
                    if (!others.length) return null
                    return (
                      <div key="others">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2.5">Địa điểm / Vật phẩm</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                          <AnimatePresence mode="popLayout">
                            {others.map(c => (
                              <CharacterCard key={c.id} char={c}
                                onEdit={char => setCharModal(char)}
                                onDelete={char => setDeleteConfirm(char)}
                              />
                            ))}
                          </AnimatePresence>
                        </div>
                      </div>
                    )
                  })()
                )
              )}
            </div>
          )}

          {/* ── Tab: Config ── */}
          {tab === 'config' && editForm && (
            <div className="space-y-4 max-w-sm sm:max-w-md md:max-w-lg lg:max-w-2xl xl:max-w-3xl 2xl:max-w-4xl">
              {/* Tier 1 */}
              <section className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-4 sm:p-5">
                <h3 className="text-sm font-bold text-yellow-400 mb-3 flex items-center gap-2">
                  <Crown size={14} /> Tầng 1 — Thượng Đế
                  <Tooltip text="Quyền lực tối cao ẩn mình. Có thể là một AI, một vị vua không ai gặp, một lực lượng thiên nhiên…" position="right" maxWidth={220}>
                    <Info size={12} className="text-gray-600 cursor-help" />
                  </Tooltip>
                </h3>
                <div className="space-y-2.5">
                  <input className={INPUT} placeholder="Tên Thượng Đế (VD: Nữ hoàng, Ngai Sắt, Ánh sáng Vĩnh cửu)"
                    value={editForm.supreme_name || ''} onChange={e => setEdit('supreme_name', e.target.value)} />
                  <textarea className={TEXTAREA} rows={2}
                    placeholder="Mô tả — ẩn mình như thế nào, ai có thể tiếp cận, mệnh lệnh đến qua ai..."
                    value={editForm.supreme_description || ''} onChange={e => setEdit('supreme_description', e.target.value)} />
                </div>
              </section>

              {/* Tier 2 */}
              <section className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4 sm:p-5">
                <h3 className="text-sm font-bold text-blue-400 mb-1 flex items-center gap-2">
                  <Shield size={14} /> Tầng 2 — Thiên Thần
                  <Tooltip text="Quản lý từng nhân vật Thiên Thần ở tab Nhân vật. Ở đây chỉ mô tả tổng quát cả tầng." position="right" maxWidth={220}>
                    <Info size={12} className="text-gray-600 cursor-help" />
                  </Tooltip>
                </h3>
                <p className="text-xs text-gray-500 mb-3">Quản lý nhân vật tầng này ở tab "Nhân vật" (role = Thiên Thần)</p>
                <textarea className={TEXTAREA} rows={2}
                  placeholder="VD: 5 vị tướng lĩnh — mỗi người cai quản 1 khu vực, tuyệt đối trung thành nhưng có tham vọng riêng"
                  value={editForm.angel_tier_notes || ''} onChange={e => setEdit('angel_tier_notes', e.target.value)} />
              </section>

              {/* Tier 3 */}
              <section className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 sm:p-5">
                <h3 className="text-sm font-bold text-emerald-400 mb-1 flex items-center gap-2">
                  <Users size={14} /> Tầng 3 — Con Người
                  <Tooltip text="Quản lý từng nhân vật ở tab Nhân vật. Ở đây mô tả tổng quát cả tầng." position="right" maxWidth={220}>
                    <Info size={12} className="text-gray-600 cursor-help" />
                  </Tooltip>
                </h3>
                <p className="text-xs text-gray-500 mb-3">Quản lý nhân vật ở tab "Nhân vật" (role = Nhân vật chính / Phụ trợ)</p>
                <textarea className={TEXTAREA} rows={2}
                  placeholder="VD: Kiến thợ và kiến lính — có ý chí riêng, có thể chọn tuân theo hoặc phản kháng"
                  value={editForm.protagonist_tier_notes || ''} onChange={e => setEdit('protagonist_tier_notes', e.target.value)} />
              </section>

              {/* Tier 4 */}
              <section className="rounded-2xl border border-purple-500/20 bg-purple-500/5 p-4 sm:p-5">
                <h3 className="text-sm font-bold text-purple-400 mb-3 flex items-center gap-2">
                  <BookOpen size={14} /> Tầng 4 — Giai Cấp
                  <Tooltip text="Phân tầng xã hội tạo ra drama tự nhiên: ai muốn leo lên, ai sợ rớt xuống. Thêm ít nhất 3-5 tầng." position="right" maxWidth={240}>
                    <Info size={12} className="text-gray-600 cursor-help" />
                  </Tooltip>
                </h3>
                <HierarchyEditor tiers={editForm.social_hierarchy || []} onChange={v => setEdit('social_hierarchy', v)} />
              </section>

              {/* Tier 5 */}
              <section className="rounded-2xl border border-orange-500/20 bg-orange-500/5 p-4 sm:p-5">
                <h3 className="text-sm font-bold text-orange-400 mb-3 flex items-center gap-2">
                  <Scale size={14} /> Tầng 5 — Luật Lệ
                  <Tooltip text="Luật tạo ra drama: vi phạm = conflict. Điều cấm kỵ tối thượng là vũ khí drama mạnh nhất — nên được vi phạm đúng lúc." position="right" maxWidth={240}>
                    <Info size={12} className="text-gray-600 cursor-help" />
                  </Tooltip>
                </h3>
                <div className="mb-2 sm:mb-3 md:mb-4">
                  <p className="text-xs text-gray-400 font-medium mb-2">Luật thông thường:</p>
                  <LawsEditor laws={editForm.laws_normal || []} onChange={v => setEdit('laws_normal', v)} />
                </div>
                <div>
                  <div className="text-xs font-bold text-red-400 mb-2 flex items-center gap-1.5">
                    🔴 Điều cấm kỵ tối thượng
                    <Tooltip text="Vi phạm điều cấm kỵ = drama lớn nhất tập đó. Cần đủ nghiêm trọng để tạo shock." position="right" maxWidth={220}>
                      <Info size={11} className="text-gray-600 cursor-help" />
                    </Tooltip>
                  </div>
                  <input
                    className={`${INPUT} border-red-500/30 bg-red-500/5 focus:border-red-500/50`}
                    placeholder="VD: Không được nhìn thẳng vào Nữ hoàng"
                    value={editForm.laws_supreme_taboo || ''}
                    onChange={e => setEdit('laws_supreme_taboo', e.target.value)} />
                </div>
              </section>

              {/* Tier 6 */}
              <section className="rounded-2xl border border-red-500/20 bg-red-500/5 p-4 sm:p-5">
                <h3 className="text-sm font-bold text-red-400 mb-3 flex items-center gap-2">
                  <Swords size={14} /> Tầng 6 — Kẻ Thù
                  <Tooltip text="3 tầng kẻ thù tạo drama đa chiều: bên ngoài (conflict vũ trang), bên trong (phản bội), vô hình (định mệnh/thiên nhiên)." position="right" maxWidth={240}>
                    <Info size={12} className="text-gray-600 cursor-help" />
                  </Tooltip>
                </h3>
                <div className="space-y-3">
                  {[
                    { key: 'enemy_external', label: '🗡️ Kẻ thù bên ngoài', placeholder: 'VD: Đàn kiến lửa láng giềng' },
                    { key: 'enemy_internal', label: '🗡️ Kẻ thù bên trong', placeholder: 'VD: Phe muốn liên minh với Con Người' },
                    { key: 'enemy_invisible', label: '🗡️ Kẻ thù vô hình', placeholder: 'VD: Mùa đông và mầm bệnh' },
                  ].map(({ key, label, placeholder }) => (
                    <div key={key}>
                      <label className={LABEL}>{label}</label>
                      <input className={INPUT} placeholder={placeholder}
                        value={editForm[key] || ''} onChange={e => setEdit(key, e.target.value)} />
                    </div>
                  ))}
                </div>
              </section>

              {/* Tier 7 */}
              <section className="rounded-2xl border border-violet-500/20 bg-violet-500/5 p-4 sm:p-5">
                <h3 className="text-sm font-bold text-violet-400 mb-1 flex items-center gap-2">
                  <Eye size={14} /> Tầng 7 — Tiên Tri
                  <Tooltip text="Nhân vật bí ẩn luôn đúng nhưng không ai tin. Duy trì mystery dài hạn và kéo viewer xem tiếp." position="right" maxWidth={220}>
                    <Info size={12} className="text-gray-600 cursor-help" />
                  </Tooltip>
                </h3>
                <p className="text-xs text-gray-500 mb-3">Quản lý nhân vật ở tab "Nhân vật" (role = Tiên Tri)</p>
                <textarea className={TEXTAREA} rows={2}
                  placeholder="VD: Kiến già mù — đã sống 3 thế hệ, hay nói điều khó hiểu, luôn đúng nhưng không ai nghe"
                  value={editForm.prophet_description || ''} onChange={e => setEdit('prophet_description', e.target.value)} />
              </section>

              <div className="flex gap-3 pb-4">
                <Tooltip text="Lưu toàn bộ cấu hình 7 tầng xã hội vào database. AI sẽ dùng dữ liệu này trong Orchestrator." position="top" maxWidth={280}>
                  <button onClick={handleSaveSociety} disabled={saving} className={BTN_PRIMARY}>
                    {saving ? <><RefreshCw size={13} className="animate-spin" /> Đang lưu...</> : 'Lưu toàn bộ cấu hình'}
                  </button>
                </Tooltip>
                <Tooltip text="Đặt lại form về dữ liệu hiện tại từ server">
                  <button onClick={load} disabled={loading} className={BTN_GHOST}>Đặt lại</button>
                </Tooltip>
              </div>
            </div>
          )}

          {/* ── Tab: Preview ── */}
          {tab === 'preview' && (
            <OrchestratorPreview universeId={parseInt(universeId)} />
          )}
        </div>
      ) : null}

      {/* Modals */}
      <AnimatePresence>
        {charModal !== null && (
          <CharacterModal
            initial={charModal?.id ? charModal : {}}
            onClose={() => setCharModal(null)}
            onSave={handleSaveChar}
            loading={saving}
          />
        )}
        {deleteConfirm && (
          <ConfirmModal
            title={`Xóa nhân vật?`}
            message={`"${deleteConfirm.name}" sẽ bị xóa vĩnh viễn khỏi vũ trụ. Hành động này không thể hoàn tác.`}
            confirmLabel="Xóa vĩnh viễn"
            onConfirm={() => handleDeleteChar(deleteConfirm)}
            onCancel={() => setDeleteConfirm(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// Helper — get selected universe meta

// ── Orchestrator Preview ───────────────────────────────────────────────────────
function OrchestratorPreview({ universeId }) {
  const [block, setBlock] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setLoading(true)
    societyApi.previewBlock(universeId)
      .then(r => setBlock(r.data))
      .catch(() => toast.error('Không tải được preview'))
      .finally(() => setLoading(false))
  }, [universeId])

  if (loading) return (
    <div className="flex items-center justify-center py-16">
      <div className="w-7 h-7 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
    </div>
  )

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-gray-500 flex-1 min-w-0">
          <Shield size={12} className="flex-shrink-0" />
          <span className="min-w-0">Text THỰC TẾ được inject vào User Message của Orchestrator (sau Dòng Thời Gian, trước Thư Viện)</span>
        </div>
        <div className="flex items-center flex-wrap gap-2">
          {block && !block.is_empty && (
            <>
              <span className="text-xs text-gray-600">{block.length?.toLocaleString()} ký tự</span>
              <CopyBtn text={block.block || ''} />
            </>
          )}
          <Tooltip text="Tải lại preview từ server">
            <button onClick={() => {
              setLoading(true)
              societyApi.previewBlock(universeId).then(r => setBlock(r.data)).finally(() => setLoading(false))
            }} className="p-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg hover:bg-gray-800 text-gray-500 hover:text-white transition-colors">
              <RefreshCw size={12} />
            </button>
          </Tooltip>
        </div>
      </div>

      {block?.is_empty ? (
        <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-5 sm:p-8 text-center text-gray-600">
          <Eye size={24} className="mx-auto mb-2 opacity-30" />
          <p className="text-sm">Block trống — điền cấu hình xã hội ở tab "Cấu hình" để AI nhận được dữ liệu này</p>
        </div>
      ) : (
        <pre className="bg-gray-950 border border-gray-800 rounded-xl p-4 text-xs text-emerald-300 font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto max-h-[60vh]">
          {block?.block}
        </pre>
      )}
    </div>
  )
}