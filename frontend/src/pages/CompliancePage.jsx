import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ShieldCheck, ClipboardList, RefreshCw, Search, Trash2, Plus, X, Check,
  AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Zap, Edit2,
  Copy, Download, Scan, BarChart3, AlertCircle, XCircle, CheckCircle,
  Loader2, FileText, Shield, Info, Tag, Globe, ChevronUp, Eye, EyeOff,
} from 'lucide-react'
import { complianceApi } from '../lib/api'
import { asArray, asObject, unwrapList } from '@/lib/normalize'
import { useAuth } from '../contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { BTN_PRIMARY_EMERALD as BTN_PRIMARY, BTN_GHOST, ICON_BTN, LABEL } from '@/lib/uiTokens'

// ─── Style tokens — INPUT/TEXTAREA/SELECT giữ local (emerald focus) ───────────
const INPUT    = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-emerald-500/50 transition-colors'
const TEXTAREA = `${INPUT} resize-none`
const SELECT   = `${INPUT} cursor-pointer`

// ─── Tooltip ─────────────────────────────────────────────────────────────────

// Simpler tooltip that actually works inline
function TT({ text, children, pos = 'top', w = 220 }) {
  const posMap = {
    top:    'bottom-full mb-2 left-1/2 -translate-x-1/2',
    bottom: 'top-full mt-2 left-1/2 -translate-x-1/2',
    left:   'right-full mr-2 top-1/2 -translate-y-1/2',
    right:  'left-full ml-2 top-1/2 -translate-y-1/2',
  }
  return (
    <div className="relative group/ttt inline-flex">
      {children}
      <div
        className={`absolute ${posMap[pos]} z-[9999] px-2.5 py-1.5 rounded-lg text-[11px] leading-relaxed pointer-events-none bg-gray-900 text-gray-200 border border-gray-700 opacity-0 group-hover/ttt:opacity-100 transition-opacity duration-150 whitespace-normal`}
        style={{ width: w, minWidth: 120 }}
      >
        {text}
      </div>
    </div>
  )
}

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }} onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-emerald-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-emerald-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-400 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'} text-white`}>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Constants ────────────────────────────────────────────────────────────────
const PLATFORMS = [
  { value: '',               label: '🌐 Tất cả platform' },
  { value: 'youtube_shorts', label: '▶ YouTube Shorts' },
  { value: 'facebook_reels', label: 'f Facebook Reels' },
  { value: 'tiktok',         label: '♪ TikTok' },
  { value: 'instagram',      label: '◈ Instagram' },
]

const CATEGORY_META = {
  copyright:       { label: 'Bản quyền',             color: 'text-red-400',    bg: 'bg-red-500/10 border-red-500/30',      icon: '©' },
  ai_asset:        { label: 'AI Asset',               color: 'text-violet-400', bg: 'bg-violet-500/10 border-violet-500/30', icon: '🤖' },
  style_risk:      { label: 'Rủi ro Style',           color: 'text-orange-400', bg: 'bg-orange-500/10 border-orange-500/30', icon: '🎨' },
  platform_policy: { label: 'Chính sách nền tảng',   color: 'text-blue-400',   bg: 'bg-blue-500/10 border-blue-500/30',    icon: '📋' },
  channel_safety:  { label: 'An toàn kênh',           color: 'text-emerald-400',bg: 'bg-emerald-500/10 border-emerald-500/30', icon: '🛡' },
  custom:          { label: 'Tùy chỉnh',             color: 'text-gray-400',   bg: 'bg-gray-500/10 border-gray-500/30',    icon: '⚙' },
}

const SEVERITY_META = {
  critical: { label: 'Nghiêm trọng', color: 'text-red-400',    bg: 'bg-red-500/10',    dot: 'bg-red-500',    border: 'border-red-500/40',    order: 0 },
  high:     { label: 'Cao',          color: 'text-orange-400', bg: 'bg-orange-500/10', dot: 'bg-orange-500', border: 'border-orange-500/40', order: 1 },
  medium:   { label: 'Trung bình',   color: 'text-yellow-400', bg: 'bg-yellow-500/10', dot: 'bg-yellow-400', border: 'border-yellow-500/40', order: 2 },
  low:      { label: 'Thấp',         color: 'text-green-400',  bg: 'bg-green-500/10',  dot: 'bg-green-400',  border: 'border-green-500/40',  order: 3 },
}

const CONTENT_TYPES = [
  { value: 'script',      label: 'Kịch bản / Script' },
  { value: 'title',       label: 'Tiêu đề' },
  { value: 'description', label: 'Mô tả / Caption' },
  { value: 'caption',     label: 'Caption mạng xã hội' },
]

const TABS = [
  { id: 'rules',     label: 'Kho Luật',          icon: Shield },
  { id: 'checklist', label: 'Checklist Pháp Lý', icon: ClipboardList },
  { id: 'scan',      label: 'Quét Nội Dung',     icon: Scan },
]

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function SkeletonCard() {
  return (
    <div className="rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5 animate-pulse space-y-2 sm:space-y-3 md:space-y-4">
      <div className="flex gap-2 sm:gap-3 md:gap-4">
        <div className="h-4 w-20 bg-gray-800 rounded-full" />
        <div className="h-4 w-16 bg-gray-800 rounded-full" />
        <div className="h-4 w-14 bg-gray-800 rounded-full ml-auto" />
      </div>
      <div className="h-4 w-3/4 bg-gray-800 rounded-lg" />
      <div className="h-3 w-full bg-gray-800 rounded-lg" />
      <div className="h-3 w-5/6 bg-gray-800 rounded-lg" />
    </div>
  )
}

// ─── RuleCard ─────────────────────────────────────────────────────────────────
function RuleCard({ rule, isAdmin, onDelete, onEdit }) {
  const [expanded, setExpanded] = useState(false)
  const sev  = SEVERITY_META[rule.severity] || SEVERITY_META.medium
  const cat  = CATEGORY_META[rule.category] || CATEGORY_META.custom
  const plat = PLATFORMS.find(p => p.value === rule.platform)

  return (
    <motion.div layout className={`rounded-xl border bg-gray-900 overflow-hidden transition-colors ${sev.border}`}>
      <div className="p-3.5">
        <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
          {/* Severity dot */}
          <div className="flex-shrink-0 mt-1.5">
            <TT text={`Mức độ nghiêm trọng: ${sev.label} — ${rule.severity === 'critical' ? 'Vi phạm ngay lập tức' : rule.severity === 'high' ? 'Rủi ro lớn' : rule.severity === 'medium' ? 'Cần chú ý' : 'Ít ảnh hưởng'}`} pos="right" w={200}>
              <div className={`w-2 h-2 rounded-full ${sev.dot}`} />
            </TT>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap mb-1">
              <TT text={`Danh mục: ${cat.label} — loại vi phạm phổ biến nhất của nhóm này`} pos="bottom" w={230}>
                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border cursor-default ${cat.bg} ${cat.color}`}>
                  {cat.icon} {cat.label}
                </span>
              </TT>
              <TT text={`Mức độ: ${sev.label}`} pos="bottom" w={150}>
                <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${sev.bg} ${sev.color} cursor-default`}>
                  {sev.label}
                </span>
              </TT>
              {rule.platform && (
                <TT text={`Áp dụng riêng cho: ${plat ? plat.label : rule.platform}`} pos="bottom" w={180}>
                  <span className="text-[10px] text-blue-400 cursor-default">{plat ? plat.label : rule.platform}</span>
                </TT>
              )}
              {!rule.platform && (
                <TT text="Luật này áp dụng cho tất cả platform" pos="bottom" w={200}>
                  <span className="text-[10px] text-gray-600 flex items-center gap-0.5 cursor-default"><Globe size={9} /> Tất cả</span>
                </TT>
              )}
              {rule.source && rule.source !== 'default' && (
                <TT text={`Nguồn: ${rule.source} — thêm bởi người dùng`} pos="bottom" w={200}>
                  <span className="text-[10px] text-gray-600 ml-auto cursor-default break-all">{rule.source}</span>
                </TT>
              )}
            </div>
            <p className="text-sm font-semibold text-white leading-snug break-words">{rule.title}</p>
          </div>
          <div className="flex gap-0.5 flex-shrink-0">
            <TT text={expanded ? 'Thu gọn mô tả chi tiết' : 'Xem mô tả chi tiết và nguồn tham chiếu'} pos="left" w={200}>
              <button onClick={() => setExpanded(p => !p)} className={`${ICON_BTN} min-w-[44px] min-h-[44px] flex items-center justify-center`}>
                {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            </TT>
            {isAdmin && (
              <>
                <TT text="Chỉnh sửa luật này (chỉ admin)" pos="left" w={180}>
                  <button onClick={() => onEdit(rule)} className={`${ICON_BTN} text-blue-500/60 hover:text-blue-400 hover:bg-blue-500/10 min-w-[44px] min-h-[44px] flex items-center justify-center`}>
                    <Edit2 size={12} />
                  </button>
                </TT>
                <TT text="Xóa luật vĩnh viễn khỏi hệ thống (chỉ admin)" pos="left" w={200}>
                  <button onClick={() => onDelete(rule.id)} className={`${ICON_BTN} text-red-500/50 hover:text-red-400 hover:bg-red-500/10 min-w-[44px] min-h-[44px] flex items-center justify-center`}>
                    <Trash2 size={12} />
                  </button>
                </TT>
              </>
            )}
          </div>
        </div>
      </div>
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="px-4 pb-3.5 border-t border-gray-800 pt-3 space-y-2 sm:space-y-3 md:space-y-4">
              <p className="text-xs text-gray-400 leading-relaxed break-words">{rule.description}</p>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-gray-600">
                {rule.source && <span className="break-all">Nguồn: {rule.source}</span>}
                {rule.created_at && <span className="flex-shrink-0">Thêm: {new Date(rule.created_at).toLocaleDateString('vi-VN')}</span>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ─── Add/Edit Rule Modal ──────────────────────────────────────────────────────
function RuleModal({ rule, platform, onClose, onSaved }) {
  const isEdit = !!rule
  const [form, setForm] = useState({
    title: rule?.title || '',
    category: rule?.category || 'copyright',
    description: rule?.description || '',
    severity: rule?.severity || 'medium',
    platform: rule?.platform || platform || '',
    source: rule?.source || 'manual',
  })
  const [saving, setSaving] = useState(false)
  const f = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }))

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const save = async () => {
    if (!form.title.trim() || !form.description.trim()) {
      toast.error('Điền đầy đủ tiêu đề và mô tả')
      return
    }
    setSaving(true)
    try {
      const payload = {
        title: form.title.trim(),
        category: form.category,
        description: form.description.trim(),
        severity: form.severity,
        platform: form.platform || null,
        source: form.source || 'manual',
      }
      if (isEdit) {
        await complianceApi.updateRule(rule.id, payload)
        toast.success('Đã cập nhật luật compliance')
      } else {
        await complianceApi.createRule(payload)
        toast.success('Đã thêm luật compliance mới!')
      }
      onSaved()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi lưu luật')
    }
    setSaving(false)
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-3 sm:p-4 md:p-5 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2 sm:mb-4 md:mb-5">
          <h3 className="font-bold text-sm flex items-center gap-2 sm:gap-3 md:gap-4">
            {isEdit
              ? <><Edit2 size={14} className="text-blue-400" /> Chỉnh sửa Luật Compliance</>
              : <><Plus size={14} className="text-emerald-400" /> Thêm Luật Compliance</>}
          </h3>
          <button onClick={onClose} className={`${ICON_BTN} min-w-[44px] min-h-[44px] flex items-center justify-center`}><X size={14} /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label className={LABEL}>Tiêu đề *</label>
            <input className={INPUT} value={form.title} onChange={f('title')}
              placeholder="Ví dụ: Không sử dụng nhạc có bản quyền" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <label className={LABEL}>Danh mục</label>
              <select className={SELECT} value={form.category} onChange={f('category')}>
                {Object.entries(CATEGORY_META).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL}>Mức độ nghiêm trọng</label>
              <select className={SELECT} value={form.severity} onChange={f('severity')}>
                {Object.entries(SEVERITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <label className={LABEL}>Platform áp dụng</label>
              <select className={SELECT} value={form.platform} onChange={f('platform')}>
                {PLATFORMS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL}>Nguồn tham chiếu</label>
              <input className={INPUT} value={form.source} onChange={f('source')}
                placeholder="manual / platform-docs / ..." />
            </div>
          </div>
          <div>
            <label className={LABEL}>Mô tả chi tiết *</label>
            <textarea className={TEXTAREA} rows={4} value={form.description} onChange={f('description')}
              placeholder="Giải thích luật và hậu quả cụ thể nếu vi phạm..." />
            <p className={`text-right text-[10px] mt-0.5 ${form.description.length > 400 ? 'text-yellow-400' : 'text-gray-600'}`}>
              {form.description.length} ký tự
            </p>
          </div>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4 mt-4">
          <button onClick={save} disabled={saving || !form.title.trim() || !form.description.trim()}
            className={`${BTN_PRIMARY} flex-1`}>
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
            {isEdit ? 'Lưu thay đổi' : 'Thêm luật'}
          </button>
          <button onClick={onClose} className={`${BTN_GHOST} flex-1`}>Hủy</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Stats Bar ────────────────────────────────────────────────────────────────
function StatsBar({ stats }) {
  if (!stats) return null
  const total = stats.total || 0
  const sevEntries = [
    { key: 'critical', count: stats.by_severity?.critical || 0 },
    { key: 'high',     count: stats.by_severity?.high     || 0 },
    { key: 'medium',   count: stats.by_severity?.medium   || 0 },
    { key: 'low',      count: stats.by_severity?.low      || 0 },
  ]
  return (
    <div className="flex gap-2 sm:gap-3 md:gap-4">
      {sevEntries.map(({ key, count }) => {
        const m = SEVERITY_META[key]
        return (
          <TT key={key} text={`${m.label}: ${count} luật compliance. ${key === 'critical' ? 'Vi phạm = bị phạt ngay.' : key === 'high' ? 'Rủi ro cao, cần ưu tiên.' : key === 'medium' ? 'Cần chú ý.' : 'Ít ảnh hưởng.'}`} pos="bottom" w={200}>
            <div className={`flex-1 text-center rounded-lg p-1.5 cursor-default ${m.bg} border ${m.border}`}>
              <p className={`text-base font-bold ${m.color}`}>{count}</p>
              <p className="text-[9px] text-gray-500">{m.label}</p>
            </div>
          </TT>
        )
      })}
      <TT text={`Tổng cộng ${total} luật compliance đang hoạt động trong hệ thống.`} pos="bottom" w={220}>
        <div className="flex-1 text-center rounded-lg p-1.5 bg-gray-800 border border-gray-700 cursor-default">
          <p className="text-base font-bold text-white">{total}</p>
          <p className="text-[9px] text-gray-500">Tổng</p>
        </div>
      </TT>
    </div>
  )
}

// ─── Rules Tab ────────────────────────────────────────────────────────────────
function RulesTab({ isAdmin }) {
  const [rules, setRules]             = useState([])
  const [stats, setStats]             = useState(null)
  const [loading, setLoading]         = useState(true)
  const [filterPlatform, setFPlat]    = useState('')
  const [filterCategory, setFCat]     = useState('')
  const [filterSeverity, setFSev]     = useState('')
  const [search, setSearch]           = useState('')
  const [showAdd, setShowAdd]         = useState(false)
  const [editTarget, setEditTarget]   = useState(null)
  const [deleteTarget, setDelTarget]  = useState(null)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const [rRes, sRes] = await Promise.all([
        complianceApi.listRules(filterPlatform ? { platform: filterPlatform } : {}),
        complianceApi.getStats(),
      ])
      setRules(unwrapList(rRes.data))
      setStats(asObject(sRes.data))
    } catch { toast.error('Không thể tải luật compliance') }
    setLoading(false)
  }, [filterPlatform])

  useEffect(() => { reload() }, [reload])

  const doDelete = async () => {
    const id = deleteTarget
    setDelTarget(null)
    try {
      await complianceApi.deleteRule(id)
      setRules(p => p.filter(r => r.id !== id))
      toast.success('Đã xóa luật')
      complianceApi.getStats().then(r => setStats(asObject(r.data))).catch(() => {})
    } catch { toast.error('Lỗi xóa luật') }
  }

  const sq = search.toLowerCase().trim()
  const displayed = rules
    .filter(r => {
      if (filterCategory && r.category !== filterCategory) return false
      if (filterSeverity && r.severity !== filterSeverity) return false
      if (sq && !r.title.toLowerCase().includes(sq) && !r.description.toLowerCase().includes(sq)) return false
      return true
    })
    .sort((a, b) => (SEVERITY_META[a.severity]?.order ?? 9) - (SEVERITY_META[b.severity]?.order ?? 9))

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Stats bar */}
      <StatsBar stats={stats} />

      {/* Filters row */}
      <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4 items-center">
        <TT text="Tìm kiếm theo tiêu đề hoặc mô tả của luật" pos="bottom" w={220}>
          <div className="relative flex-1 min-w-[140px]">
            <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
            <input className={`${INPUT} pl-8 text-xs py-1.5`} placeholder="Tìm luật…"
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        </TT>
        <TT text="Lọc luật theo nền tảng. Luật 'Tất cả' áp dụng cho mọi platform." pos="bottom" w={240}>
          <select className={`${SELECT} text-xs py-1.5 w-auto min-w-[130px]`} value={filterPlatform}
            onChange={e => setFPlat(e.target.value)}>
            {PLATFORMS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </TT>
        <TT text="Lọc theo danh mục — mỗi danh mục tương ứng với loại rủi ro pháp lý khác nhau." pos="bottom" w={270}>
          <select className={`${SELECT} text-xs py-1.5 w-auto min-w-[140px]`} value={filterCategory}
            onChange={e => setFCat(e.target.value)}>
            <option value="">Tất cả danh mục</option>
            {Object.entries(CATEGORY_META).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}
          </select>
        </TT>
        <TT text="Lọc theo mức độ nghiêm trọng. 'Nghiêm trọng' = vi phạm dẫn đến phạt tức thì hoặc xóa kênh." pos="bottom" w={280}>
          <select className={`${SELECT} text-xs py-1.5 w-auto min-w-[130px]`} value={filterSeverity}
            onChange={e => setFSev(e.target.value)}>
            <option value="">Tất cả mức độ</option>
            {Object.entries(SEVERITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </TT>
        <TT text="Làm mới danh sách luật từ server" pos="bottom" w={200}>
          <button onClick={reload} className={`${ICON_BTN} min-w-[44px] min-h-[44px] flex items-center justify-center`}><RefreshCw size={14} /></button>
        </TT>
        {isAdmin && (
          <TT text="Thêm luật compliance mới vào hệ thống (chỉ admin)" pos="bottom" w={230}>
            <button onClick={() => setShowAdd(true)} className={`${BTN_PRIMARY} py-1.5 text-xs`}>
              <Plus size={13} /> Thêm luật
            </button>
          </TT>
        )}
        <span className="text-xs text-gray-600 ml-auto">{displayed.length} / {rules.length} luật</span>
      </div>

      {/* Category overview chips */}
      {stats && (
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(CATEGORY_META).map(([k, v]) => {
            const count = stats.by_category?.[k] || 0
            if (!count) return null
            return (
              <TT key={k} text={`${v.label}: ${count} luật. Nhấn để lọc theo danh mục này.`} pos="bottom" w={200}>
                <button
                  onClick={() => setFCat(filterCategory === k ? '' : k)}
                  className={`text-[10px] px-2.5 py-1.5 rounded-full border transition-all ${filterCategory === k ? `${v.bg} ${v.color}` : 'border-gray-700 text-gray-500 hover:border-gray-600'}`}
                >
                  {v.icon} {v.label} ({count})
                </button>
              </TT>
            )
          })}
        </div>
      )}

      {/* Rule list */}
      <div className="flex-1 overflow-y-auto space-y-2 sm:space-y-3 md:space-y-4 pr-1 min-h-0">
        {loading ? (
          [1,2,3,4,5].map(i => <SkeletonCard key={i} />)
        ) : displayed.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <ShieldCheck size={40} className="mx-auto mb-3 opacity-20" />
            <p className="text-sm">{search || filterCategory || filterSeverity ? 'Không tìm thấy luật khớp bộ lọc.' : 'Chưa có luật compliance.'}</p>
            {!search && !filterCategory && !filterSeverity && (
              <p className="text-xs mt-1 text-gray-600">Khởi động lại backend để seed luật mặc định.</p>
            )}
          </div>
        ) : (
          displayed.map(rule => (
            <RuleCard key={rule.id} rule={rule} isAdmin={isAdmin}
              onDelete={id => setDelTarget(id)}
              onEdit={r => setEditTarget(r)} />
          ))
        )}
      </div>

      {/* Modals */}
      <AnimatePresence>
        {showAdd && (
          <RuleModal platform={filterPlatform} onClose={() => setShowAdd(false)} onSaved={() => { setShowAdd(false); reload() }} />
        )}
        {editTarget && (
          <RuleModal rule={editTarget} onClose={() => setEditTarget(null)} onSaved={() => { setEditTarget(null); reload() }} />
        )}
        {deleteTarget && (
          <ConfirmModal
            title="Xóa luật compliance?"
            message="Luật này sẽ bị xóa vĩnh viễn khỏi hệ thống. Không thể khôi phục."
            onConfirm={doDelete}
            onCancel={() => setDelTarget(null)}
            confirmLabel="Xóa luật"
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Checklist Tab ────────────────────────────────────────────────────────────
function ChecklistTab() {
  const [platform, setPlatform]         = useState('youtube_shorts')
  const [episodeTitle, setTitle]        = useState('')
  const [episodeSummary, setSummary]    = useState('')
  const [checklist, setChecklist]       = useState([])
  const [checked, setChecked]           = useState({})
  const [generating, setGenerating]     = useState(false)

  const generate = async () => {
    if (!episodeTitle.trim()) { toast.error('Nhập tiêu đề tập trước'); return }
    setGenerating(true)
    setChecklist([])
    setChecked({})
    try {
      const r = await complianceApi.getChecklist({
        platform: platform || undefined,
        episode_title: episodeTitle,
        episode_summary: episodeSummary || undefined,
      })
      const items = asArray(r.data?.checklist)
      setChecklist(items)
      toast.success(`Đã tạo ${items.length} mục checklist pháp lý`)
    } catch { toast.error('Không thể tạo checklist') }
    setGenerating(false)
  }

  const toggleCheck = (i) => setChecked(p => ({ ...p, [i]: !p[i] }))
  const checkedCount = Object.values(checked).filter(Boolean).length
  const progress = checklist.length ? Math.round(checkedCount / checklist.length * 100) : 0

  const copyAll = () => {
    if (!checklist.length) return
    const text = checklist.map((item, i) => `${checked[i] ? '✓' : '○'} ${item}`).join('\n')
    navigator.clipboard.writeText(`Checklist Pháp Lý — ${episodeTitle}\nPlatform: ${PLATFORMS.find(p => p.value === platform)?.label || platform}\n\n${text}`)
    toast.success('Đã sao chép checklist')
  }

  const downloadTxt = () => {
    if (!checklist.length) return
    const text = `CHECKLIST PHÁP LÝ NOVIVO GENESIS\nTập: ${episodeTitle}\nPlatform: ${PLATFORMS.find(p => p.value === platform)?.label || platform}\nNgày: ${new Date().toLocaleDateString('vi-VN')}\n\n${checklist.map((item, i) => `${checked[i] ? '✓' : '○'} ${item}`).join('\n')}`
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `checklist_${episodeTitle.replace(/\s+/g, '_').slice(0, 30)}.txt`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Đã tải xuống checklist')
  }

  const resetChecks = () => setChecked({})

  const platLabel = PLATFORMS.find(p => p.value === platform)?.label || 'Platform'

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-3 sm:gap-4 md:gap-5 lg:h-full">
      {/* Left — Form */}
      <div className="space-y-2 sm:space-y-3 md:space-y-4">
        <div className="rounded-2xl border border-gray-800 p-3 sm:p-4 md:p-5 bg-gray-900/50">
          <h2 className="text-sm font-semibold text-white mb-3 sm:mb-4 md:mb-5 flex items-center gap-2 sm:gap-3 md:gap-4">
            <ClipboardList size={15} className="text-emerald-400" /> Thông Tin Tập Phim
          </h2>
          <div className="space-y-3">
            <div>
              <TT text="Chọn platform sẽ đăng tập này. Mỗi platform có luật riêng — checklist sẽ được tối ưu cho platform đó." pos="right" w={260}>
                <label className={LABEL}>Platform đăng *</label>
              </TT>
              <select value={platform} onChange={e => setPlatform(e.target.value)} className={SELECT}>
                {PLATFORMS.filter(p => p.value).map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
            <div>
              <TT text="Tiêu đề tập phim. AI sẽ kiểm tra tiêu đề có chứa tên thương hiệu, tên người nổi tiếng, hoặc từ khóa nhạy cảm không." pos="right" w={280}>
                <label className={LABEL}>Tiêu đề tập *</label>
              </TT>
              <input value={episodeTitle} onChange={e => setTitle(e.target.value)}
                className={INPUT} placeholder="Ví dụ: Bí Mật Trong Căn Nhà Bỏ Hoang..."
                onKeyDown={e => e.key === 'Enter' && generate()} />
            </div>
            <div>
              <TT text="Mô tả nội dung tập — AI dùng để phát hiện rủi ro về chủ đề, nhân vật, âm nhạc, hoặc hình ảnh có thể vi phạm." pos="right" w={290}>
                <label className={LABEL}>Tóm tắt nội dung (tùy chọn)</label>
              </TT>
              <textarea value={episodeSummary} onChange={e => setSummary(e.target.value)}
                rows={4} className={TEXTAREA}
                placeholder="Mô tả sơ lược nội dung: nhân vật, âm nhạc, hình ảnh sử dụng, chủ đề chính..." />
            </div>
            <TT text="AI đọc toàn bộ luật compliance rồi tạo checklist cụ thể cho tập này. Mỗi mục là 1 hành động kiểm tra trước khi đăng." pos="top" w={300}>
              <button onClick={generate} disabled={generating || !episodeTitle.trim()}
                className={`${BTN_PRIMARY} w-full py-2.5`}>
                {generating
                  ? <><Loader2 size={14} className="animate-spin" /> Đang tạo checklist AI…</>
                  : <><Zap size={14} /> Tạo Checklist Pháp Lý</>}
              </button>
            </TT>
          </div>
        </div>

        {/* Tips card */}
        <div className="rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5 bg-gray-900/30 space-y-2 sm:space-y-3 md:space-y-4">
          <p className="text-xs font-semibold text-gray-400 flex items-center gap-1.5"><Info size={12} className="text-blue-400" /> Mẹo sử dụng</p>
          <ul className="text-xs text-gray-500 space-y-1">
            <li>• Tick ✓ mỗi mục khi đã kiểm tra xong</li>
            <li>• Đạt 100% mới nên bấm đăng nội dung</li>
            <li>• Tải xuống checklist để lưu hồ sơ pháp lý</li>
            <li>• Mô tả nội dung càng chi tiết → checklist càng chính xác</li>
          </ul>
        </div>
      </div>

      {/* Right — Checklist results */}
      <div className="rounded-2xl border border-gray-800 p-3 sm:p-4 md:p-5 bg-gray-900/50 flex flex-col gap-3 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2 sm:gap-3 md:gap-4 min-w-0 truncate">
            <CheckCircle2 size={15} className="text-emerald-400 flex-shrink-0" />
            Checklist {checklist.length > 0 && `— ${platLabel}`}
          </h2>
          {checklist.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <TT text="Bỏ tick tất cả mục để làm lại từ đầu" pos="bottom" w={180}>
                <button onClick={resetChecks} className={`${BTN_GHOST} text-xs py-1 px-2`}>
                  <RefreshCw size={11} /> Reset
                </button>
              </TT>
              <TT text="Sao chép toàn bộ checklist (có đánh dấu tick) vào clipboard" pos="bottom" w={230}>
                <button onClick={copyAll} className={`${BTN_GHOST} text-xs py-1 px-2`}>
                  <Copy size={11} /> Sao chép
                </button>
              </TT>
              <TT text="Tải xuống checklist dưới dạng file .txt để lưu hồ sơ pháp lý" pos="bottom" w={250}>
                <button onClick={downloadTxt} className={`${BTN_GHOST} text-xs py-1 px-2`}>
                  <Download size={11} /> Tải xuống
                </button>
              </TT>
            </div>
          )}
        </div>

        {/* Progress bar */}
        {checklist.length > 0 && (
          <div className="flex-shrink-0">
            <div className="flex justify-between text-xs mb-1">
              <TT text={`Đã kiểm tra ${checkedCount} / ${checklist.length} mục. Tick tất cả trước khi đăng.`} pos="bottom" w={240}>
                <span className="text-gray-400 cursor-default">{checkedCount} / {checklist.length} đã kiểm tra</span>
              </TT>
              <span className={`font-semibold ${progress === 100 ? 'text-emerald-400' : progress >= 70 ? 'text-yellow-400' : 'text-gray-400'}`}>
                {progress}%
              </span>
            </div>
            <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${progress === 100 ? 'bg-emerald-500' : progress >= 70 ? 'bg-yellow-500' : 'bg-emerald-600'}`}
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.4 }}
              />
            </div>
            {progress === 100 && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="mt-2 flex items-center gap-2 sm:gap-3 md:gap-4 p-2 bg-emerald-500/10 border border-emerald-500/30 rounded-lg">
                <CheckCircle size={14} className="text-emerald-400" />
                <p className="text-xs text-emerald-400 font-medium">Đã kiểm tra đủ — có thể đăng nội dung!</p>
              </motion.div>
            )}
          </div>
        )}

        {/* Checklist items */}
        <div className="flex-1 overflow-y-auto space-y-2 sm:space-y-3 md:space-y-4 min-h-0">
          {generating && (
            <div className="flex flex-col items-center justify-center py-16 gap-2 sm:gap-3 md:gap-4">
              <div className="w-10 h-10 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
              <p className="text-xs text-gray-500">AI đang phân tích và tạo checklist pháp lý…</p>
            </div>
          )}
          {!generating && checklist.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-gray-500">
              <ClipboardList size={40} className="opacity-20 mb-3" />
              <p className="text-sm">Chưa có checklist</p>
              <p className="text-xs mt-1">Nhập thông tin tập và bấm "Tạo Checklist"</p>
            </div>
          )}
          {!generating && checklist.map((item, index) => (
            <motion.div key={index}
              initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.03 }}
              onClick={() => toggleCheck(index)}
              className={`rounded-xl border p-3 flex items-start gap-3 cursor-pointer transition-all ${checked[index]
                ? 'border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10'
                : 'border-gray-800 bg-gray-900 hover:border-gray-700'
              }`}
            >
              <div className={`w-5 h-5 rounded-md border flex-shrink-0 flex items-center justify-center mt-0.5 transition-all ${checked[index]
                ? 'bg-emerald-500 border-emerald-500'
                : 'border-gray-600 hover:border-emerald-500/60'
              }`}>
                {checked[index] && <Check size={11} className="text-white" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className={`text-xs leading-relaxed transition-colors break-words ${checked[index] ? 'text-gray-500 line-through' : 'text-gray-300'}`}>
                  {item}
                </p>
              </div>
              <TT text={checked[index] ? 'Bỏ đánh dấu mục này' : 'Đánh dấu đã kiểm tra xong'} pos="left" w={180}>
                <span className={`text-[10px] flex-shrink-0 mt-0.5 ${checked[index] ? 'text-emerald-400' : 'text-gray-600'}`}>
                  {checked[index] ? '✓' : (index + 1)}
                </span>
              </TT>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── Scan Tab ─────────────────────────────────────────────────────────────────
function ScanTab() {
  const [platform, setPlatform]     = useState('youtube_shorts')
  const [contentType, setType]      = useState('script')
  const [content, setContent]       = useState('')
  const [result, setResult]         = useState(null)
  const [scanning, setScanning]     = useState(false)
  const [showContent, setShowContent] = useState(false)

  const scan = async () => {
    if (!content.trim()) { toast.error('Nhập nội dung cần quét'); return }
    setScanning(true)
    setResult(null)
    try {
      const r = await complianceApi.scanContent({
        content: content.trim(),
        platform: platform || undefined,
        content_type: contentType,
      })
      setResult(asObject(r.data))
    } catch { toast.error('Không thể quét — thử lại sau') }
    setScanning(false)
  }

  const riskColors = {
    critical: { color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/30',    label: 'Cực kỳ rủi ro' },
    high:     { color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/30', label: 'Rủi ro cao' },
    medium:   { color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/30', label: 'Rủi ro trung bình' },
    low:      { color: 'text-green-400',  bg: 'bg-green-500/10',  border: 'border-green-500/30',  label: 'Rủi ro thấp' },
  }

  const riskConf = riskColors[result?.risk_level] || riskColors.low

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-3 sm:gap-4 md:gap-5 lg:h-full">
      {/* Left — Input */}
      <div className="space-y-2 sm:space-y-3 md:space-y-4">
        <div className="rounded-2xl border border-gray-800 p-3 sm:p-4 md:p-5 bg-gray-900/50">
          <h2 className="text-sm font-semibold text-white mb-3 sm:mb-4 md:mb-5 flex items-center gap-2 sm:gap-3 md:gap-4">
            <Scan size={15} className="text-violet-400" /> Quét Nội Dung
          </h2>
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
              <div>
                <TT text="Platform bạn sẽ đăng nội dung này. Mỗi platform có luật riêng và AI sẽ quét theo đúng luật đó." pos="right" w={260}>
                  <label className={LABEL}>Platform</label>
                </TT>
                <select value={platform} onChange={e => setPlatform(e.target.value)} className={`${SELECT} text-xs`}>
                  {PLATFORMS.filter(p => p.value).map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </div>
              <div>
                <TT text="Loại nội dung: Kịch bản = toàn bộ script, Tiêu đề = tên video, Mô tả = caption bên dưới." pos="right" w={260}>
                  <label className={LABEL}>Loại nội dung</label>
                </TT>
                <select value={contentType} onChange={e => setType(e.target.value)} className={`${SELECT} text-xs`}>
                  {CONTENT_TYPES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
            </div>
            <div>
              <TT text="Dán nội dung cần kiểm tra vào đây. AI sẽ đọc từng đoạn và tìm vi phạm cụ thể — không chỉ cảnh báo chung chung." pos="right" w={280}>
                <label className={LABEL}>Nội dung cần quét *</label>
              </TT>
              <textarea
                value={content}
                onChange={e => setContent(e.target.value)}
                rows={10}
                className={TEXTAREA}
                placeholder={`Dán ${CONTENT_TYPES.find(c => c.value === contentType)?.label.toLowerCase() || 'nội dung'} vào đây...\n\nAI sẽ quét:\n• Tên nhạc/âm thanh có bản quyền\n• Tên thương hiệu không được phép\n• Ngôn ngữ nhạy cảm/vi phạm\n• Rủi ro chính sách platform\n• Nội dung AI cần ghi nhãn`}
              />
              <div className="flex justify-between mt-1">
                <span className="text-[10px] text-gray-600">{content.length} ký tự{content.length > 3000 && ' (sẽ cắt bớt ở 3000)'}</span>
                {content && (
                  <button onClick={() => setContent('')} className="text-[10px] text-gray-600 hover:text-gray-400 -m-2 p-2">Xóa</button>
                )}
              </div>
            </div>
            <TT text="AI đọc nội dung và so sánh với toàn bộ luật compliance, trả về điểm rủi ro, danh sách vi phạm và gợi ý khắc phục." pos="top" w={300}>
              <button onClick={scan} disabled={scanning || !content.trim()}
                className={`${BTN_PRIMARY} w-full py-2.5`}
                style={{ background: scanning ? undefined : 'linear-gradient(135deg, #7c3aed, #6366f1)' }}>
                {scanning
                  ? <><Loader2 size={14} className="animate-spin" /> AI đang quét…</>
                  : <><Scan size={14} /> Quét Compliance</>}
              </button>
            </TT>
          </div>
        </div>

        {/* What AI checks */}
        <div className="rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5 space-y-2 sm:space-y-3 md:space-y-4 bg-gray-900/30">
          <p className="text-xs font-semibold text-gray-400 flex items-center gap-1.5"><Eye size={12} className="text-violet-400" /> AI kiểm tra những gì?</p>
          <ul className="text-xs text-gray-500 space-y-1">
            <li>• Tên nhạc/âm thanh có bản quyền</li>
            <li>• Tên thương hiệu, logo không được phép</li>
            <li>• Ngôn ngữ vi phạm chính sách platform</li>
            <li>• Nội dung AI cần ghi nhãn theo quy định</li>
            <li>• Rủi ro deepfake / giả mạo người thật</li>
            <li>• Nội dung có thể bị hạn chế phân phối</li>
          </ul>
        </div>
      </div>

      {/* Right — Results */}
      <div className="rounded-2xl border border-gray-800 p-3 sm:p-4 md:p-5 bg-gray-900/50 flex flex-col gap-4 overflow-hidden">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2 sm:gap-3 md:gap-4 flex-shrink-0">
          <BarChart3 size={15} className="text-violet-400" /> Kết Quả Phân Tích
        </h2>

        {scanning && (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 sm:gap-3 md:gap-4">
            <div className="relative">
              <div className="w-16 h-16 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
              <Scan size={20} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-violet-400" />
            </div>
            <div className="text-center">
              <p className="text-sm text-gray-400">AI đang phân tích nội dung…</p>
              <p className="text-xs text-gray-600 mt-1">Đang so sánh với toàn bộ luật compliance</p>
            </div>
          </div>
        )}

        {!scanning && !result && (
          <div className="flex-1 flex flex-col items-center justify-center text-gray-500">
            <Scan size={48} className="opacity-20 mb-2 sm:mb-4 md:mb-5" />
            <p className="text-sm">Chưa có kết quả</p>
            <p className="text-xs mt-1">Dán nội dung vào bên trái và bấm "Quét Compliance"</p>
          </div>
        )}

        {!scanning && result && (
          <div className="flex-1 overflow-y-auto space-y-4 min-h-0">
            {/* Risk Score Card */}
            <div className={`rounded-xl border p-3 sm:p-4 md:p-5 ${riskConf.bg} ${riskConf.border}`}>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">Điểm rủi ro compliance</p>
                  <p className={`text-4xl font-black ${riskConf.color}`}>{result.risk_score}<span className="text-lg font-normal text-gray-500">/100</span></p>
                </div>
                <div className="text-right">
                  <TT text={`Mức ${riskConf.label}: ${result.risk_score < 20 ? 'Nội dung an toàn để đăng' : result.risk_score < 40 ? 'Cần kiểm tra một số điểm nhỏ' : result.risk_score < 70 ? 'Cần khắc phục trước khi đăng' : 'Nguy hiểm — không nên đăng ngay'}`} pos="left" w={240}>
                    <span className={`text-sm font-semibold px-3 py-1.5 rounded-xl border cursor-default ${riskConf.bg} ${riskConf.border} ${riskConf.color}`}>
                      {riskConf.label}
                    </span>
                  </TT>
                  <div className="mt-2">
                    <TT text={result.safe_to_publish ? 'Điểm rủi ro thấp — có thể đăng nhưng cần xem qua các vấn đề nhỏ' : 'Rủi ro quá cao — cần khắc phục các vấn đề trước khi đăng'} pos="left" w={270}>
                      <span className={`text-xs px-2.5 py-1 rounded-lg flex items-center gap-1.5 cursor-default ${result.safe_to_publish ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-red-500/15 text-red-400 border border-red-500/30'}`}>
                        {result.safe_to_publish ? <CheckCircle size={11} /> : <XCircle size={11} />}
                        {result.safe_to_publish ? 'An toàn đăng' : 'Chưa an toàn'}
                      </span>
                    </TT>
                  </div>
                </div>
              </div>
              {/* Risk meter */}
              <div className="h-2 bg-gray-900 rounded-full overflow-hidden">
                <motion.div
                  className={`h-full rounded-full ${result.risk_score < 30 ? 'bg-green-500' : result.risk_score < 60 ? 'bg-yellow-500' : result.risk_score < 80 ? 'bg-orange-500' : 'bg-red-500'}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${result.risk_score}%` }}
                  transition={{ duration: 0.6, ease: 'easeOut' }}
                />
              </div>
              {result.summary && (
                <p className="text-xs text-gray-400 mt-3 leading-relaxed italic break-words">{result.summary}</p>
              )}
            </div>

            {/* Issues list */}
            {asArray(result.issues).length > 0 ? (
              <div>
                <p className="text-xs font-semibold text-gray-400 mb-2 flex items-center gap-1.5">
                  <AlertTriangle size={12} className="text-yellow-400" />
                  {result.issues.length} vấn đề phát hiện
                </p>
                <div className="space-y-2 sm:space-y-3 md:space-y-4">
                  {asArray(result.issues).map((issue, i) => {
                    const sev = SEVERITY_META[issue.severity] || SEVERITY_META.medium
                    const cat = CATEGORY_META[issue.category] || CATEGORY_META.custom
                    return (
                      <motion.div key={i}
                        initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.06 }}
                        className={`rounded-xl border p-3.5 ${sev.bg} ${sev.border}`}
                      >
                        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-1.5 flex-wrap">
                          <TT text={`Mức độ: ${sev.label}`} pos="bottom" w={150}>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border cursor-default ${sev.bg} ${sev.border} ${sev.color}`}>
                              {sev.label}
                            </span>
                          </TT>
                          <TT text={`Danh mục vi phạm: ${cat.label}`} pos="bottom" w={180}>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded border cursor-default ${cat.bg} ${cat.color}`}>
                              {cat.icon} {cat.label}
                            </span>
                          </TT>
                        </div>
                        <p className="text-xs text-gray-200 font-medium mb-1.5 break-words">{issue.issue}</p>
                        {issue.text_reference && (
                          <div className="mb-1.5 px-2.5 py-1.5 bg-gray-900 rounded-lg border border-gray-700">
                            <p className="text-[10px] text-gray-500 mb-0.5">Đoạn văn bản:</p>
                            <p className="text-[11px] text-gray-400 italic break-words">"{issue.text_reference}"</p>
                          </div>
                        )}
                        {issue.suggestion && (
                          <div className="flex items-start gap-1.5 mt-1.5">
                            <CheckCircle size={11} className="text-emerald-400 flex-shrink-0 mt-0.5" />
                            <p className="text-[11px] text-emerald-300 leading-relaxed break-words min-w-0 flex-1">{issue.suggestion}</p>
                          </div>
                        )}
                      </motion.div>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 p-3 sm:p-4 md:p-5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl">
                <CheckCircle size={20} className="text-emerald-400 flex-shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-emerald-400">Không phát hiện vi phạm!</p>
                  <p className="text-xs text-gray-400 mt-0.5">Nội dung qua kiểm tra compliance cơ bản. Vẫn nên tự kiểm tra thêm trước khi đăng.</p>
                </div>
              </div>
            )}

            {/* Content preview toggle */}
            {content && (
              <div>
                <button onClick={() => setShowContent(p => !p)}
                  className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 transition-colors min-h-[40px]">
                  {showContent ? <EyeOff size={12} /> : <Eye size={12} />}
                  {showContent ? 'Ẩn' : 'Xem'} nội dung đã quét
                </button>
                <AnimatePresence>
                  {showContent && (
                    <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                      <pre className="mt-2 text-[11px] text-gray-500 whitespace-pre-wrap break-words leading-relaxed bg-gray-950 border border-gray-800 rounded-xl p-3 max-h-40 overflow-y-auto font-sans">
                        {content}
                      </pre>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function CompliancePage() {
  const { user } = useAuth()
  const isAdmin  = ['admin', 'superadmin', 'manager'].includes(user?.role)
  const [tab, setTab] = useState('rules')

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Page Header */}
      <div className="px-4 sm:px-5 pt-4 pb-0 border-b border-gray-800 flex-shrink-0">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <ShieldCheck size={18} className="text-emerald-400" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">Legal & Compliance</h1>
              <p className="text-xs text-gray-500">Kiểm soát bản quyền · AI asset · Chính sách platform · Quét nội dung vi phạm</p>
            </div>
          </div>
          {!isAdmin && (
            <TT text="Chế độ xem — chỉ admin mới có thể thêm/sửa/xóa luật compliance" pos="left" w={250}>
              <span className="text-xs text-gray-600 flex items-center gap-1 cursor-default">
                <EyeOff size={11} /> Chế độ xem
              </span>
            </TT>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-0 overflow-x-auto">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-all flex-shrink-0 whitespace-nowrap ${tab === id
                ? 'text-emerald-400 border-emerald-500'
                : 'text-gray-500 border-transparent hover:text-gray-300 hover:border-gray-700'
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto lg:overflow-hidden p-3 sm:p-4 md:p-5">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
            className="h-full"
          >
            {tab === 'rules'     && <RulesTab isAdmin={isAdmin} />}
            {tab === 'checklist' && <ChecklistTab />}
            {tab === 'scan'      && <ScanTab />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}




