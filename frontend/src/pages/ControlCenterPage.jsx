/**
 * Control Center — Trung Tâm Điều Khiển Anti-Hardcore
 * Founder / Tier 1-2 only.
 *
 * 6 tabs:
 *   1. Tổng Quan   — Overview dashboard + quick actions
 *   2. Quy Tắc     — Toggle/add/edit/search rules
 *   3. Công Thức   — Status lifecycle + saturation + add
 *   4. Dòng TG     — Arc stage + progress + conflict per universe
 *   5. Nhân Viên   — Tier + per-permission toggles for all staff
 *   6. Lịch Sử     — Filterable changelog with undo + value diff
 *
 * Every button has a tooltip explaining what it does.
 * All actions are real API calls — no demo/fake data.
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Sliders, ToggleLeft, ToggleRight, RotateCcw, RefreshCw,
  Loader2, AlertTriangle, Clock, Shield, ChevronDown, ChevronUp,
  Plus, Zap, Ban, Play, Pause, Flame, CheckCircle2,
  BookOpen, Filter, Search, Edit2, Save, X, Users, Globe,
  BarChart3, ChevronRight,
  Info, Lock, Crown, Star, GitBranch,
  Eye, EyeOff, Settings2, AlertCircle,
} from 'lucide-react'
import { controlCenterApi, universeApi, adminApi } from '@/lib/api'
import { asArray, asObject, unwrapList } from '@/lib/normalize'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'

import { BTN_PRIMARY_ORANGE as BTN_PRIMARY, BTN_GHOST, ICON_BTN, cn } from '@/lib/uiTokens'

// ─── Style tokens — INPUT/TEXTAREA giữ local (orange focus) ───────────────────
const INPUT    = 'w-full min-h-[40px] px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-orange-500/50 transition-colors'
const TEXTAREA = `${INPUT} resize-none`
// Local touch-target augmentation for ICON_BTN (base token has no min-h) — keeps
// icon-only buttons tappable (~40px) on mobile without touching the shared token.
const ICON_BTN_TOUCH = cn(ICON_BTN, 'min-h-[40px] min-w-[40px] inline-flex items-center justify-center')

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true, children }) {
  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[85vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3 mb-2 sm:mb-4 md:mb-5">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-orange-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-orange-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed break-words">{message}</p>
          {children}
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-orange-600 hover:bg-orange-500 text-white'}`}>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── ImpactBanner ─────────────────────────────────────────────────────────────
function ImpactBanner({ description, universeId, onDismiss }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!description) return
    setLoading(true)
    const params = { change_description: description }
    if (universeId) params.universe_id = universeId
    controlCenterApi.preview(params)
      .then(r => setData(asObject(r.data)))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [description, universeId])

  if (!description) return null
  return (
    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className="rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-3 flex items-start gap-2 sm:gap-3 md:gap-4">
      <AlertCircle size={14} className="text-amber-400 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0 text-xs text-amber-300/80 leading-relaxed break-words">
        {loading ? 'Đang tính tác động...' : data ? (
          <>
            <span className="font-semibold text-amber-300">Tác động trước khi lưu:</span>{' '}
            {data.summary}
            {data.warning && <><br /><span className="text-amber-400">{data.warning}</span></>}
          </>
        ) : 'Không tính được tác động.'}
      </div>
      <button onClick={onDismiss} className="shrink-0 min-h-[40px] min-w-[40px] -my-2 -mr-2 flex items-center justify-center text-amber-500/60 hover:text-amber-400"><X size={13} /></button>
    </motion.div>
  )
}

// ─── Category badge ───────────────────────────────────────────────────────────
const CAT_COLORS = {
  general: 'text-gray-400 bg-gray-700/50', pacing: 'text-blue-400 bg-blue-500/10',
  quality: 'text-emerald-400 bg-emerald-500/10', wellness: 'text-pink-400 bg-pink-500/10',
  safety: 'text-red-400 bg-red-500/10', content: 'text-violet-400 bg-violet-500/10',
  production: 'text-amber-400 bg-amber-500/10',
}
function CatBadge({ cat }) {
  const cls = CAT_COLORS[cat] ?? CAT_COLORS.general
  return <span className={cn('text-[10px] px-2 py-0.5 rounded-full font-medium', cls)}>{cat || 'general'}</span>
}

// ─── Formula status badge ─────────────────────────────────────────────────────
const FSTATUS = {
  dang_dung: { label: 'Đang dùng', color: 'text-green-400 bg-green-500/10', icon: CheckCircle2 },
  bao_hoa:   { label: 'Bão hoà',  color: 'text-amber-400 bg-amber-500/10', icon: Flame },
  khai_tu:   { label: 'Khai tử',  color: 'text-red-400 bg-red-500/10',     icon: Ban },
  tam_nghi:  { label: 'Tạm nghỉ', color: 'text-gray-400 bg-gray-700/50',   icon: Pause },
}
function FStatusBadge({ statusLabel, isActive }) {
  const key = !isActive ? 'khai_tu' : (statusLabel === 'bao_hoa' ? 'bao_hoa' : 'dang_dung')
  const cfg = FSTATUS[key] ?? FSTATUS.dang_dung
  const Icon = cfg.icon
  return (
    <span className={cn('flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium', cfg.color)}>
      <Icon size={10} />{cfg.label}
    </span>
  )
}

// ─── Tier badge ───────────────────────────────────────────────────────────────
const TIERS = {
  1: { label: 'Founder',   color: 'text-amber-400 bg-amber-500/15 border border-amber-500/30', icon: Crown },
  2: { label: 'Chủ chốt', color: 'text-violet-400 bg-violet-500/10 border border-violet-500/25', icon: Star },
  3: { label: 'Cao cấp',  color: 'text-blue-400 bg-blue-500/10 border border-blue-500/25',   icon: Shield },
  4: { label: 'Phổ thông',color: 'text-gray-400 bg-gray-700/50 border border-gray-700',      icon: Users },
}
function TierBadge({ tier }) {
  const cfg = TIERS[tier] ?? TIERS[4]
  const Icon = cfg.icon
  return (
    <span className={cn('flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium', cfg.color)}>
      <Icon size={10} />{cfg.label}
    </span>
  )
}

// ─── Stat card ────────────────────────────────────────────────────────────────
function StatCard({ label, value, total, color, tooltip, icon: Icon }) {
  return (
    <Tooltip text={tooltip} position="bottom" maxWidth={200} className="w-full h-full">
      <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-center cursor-default w-full h-full">
        {Icon && <Icon size={16} className={cn('mx-auto mb-1', color)} />}
        <div className={cn('text-xl sm:text-2xl font-bold', color)}>{value}</div>
        {total != null && <div className="text-[9px] text-white/30">/ {total}</div>}
        <div className="text-[10px] text-white/40 mt-0.5">{label}</div>
      </div>
    </Tooltip>
  )
}

// ─── Progress bar ─────────────────────────────────────────────────────────────
function ProgressBar({ pct = 0, color = 'bg-orange-500', className = '' }) {
  return (
    <div className={cn('w-full h-1.5 bg-white/10 rounded-full overflow-hidden', className)}>
      <div className={cn('h-full rounded-full transition-all', color)} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 1 — OVERVIEW
// ═══════════════════════════════════════════════════════════════════════════════
function OverviewTab({ onSwitchTab }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await controlCenterApi.overview()
      setData(asObject(r.data))
    } catch { toast.error('Không tải được tổng quan.') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  if (loading) return <div className="flex justify-center py-16"><Loader2 size={22} className="animate-spin text-white/30" /></div>
  if (!data) return <div className="text-center py-12 text-white/30 text-sm">Không có dữ liệu.</div>

  const stats = [
    { label: 'Quy tắc bật', value: data.rules?.active, total: data.rules?.total, color: 'text-green-400', icon: CheckCircle2, tooltip: 'Số quy tắc đang được kích hoạt trong hệ thống. Quy tắc tắt sẽ không áp vào kịch bản mới.' },
    { label: 'CT đang dùng', value: data.formulas?.active, total: data.formulas?.total, color: 'text-orange-400', icon: Zap, tooltip: 'Số công thức viral đang hoạt động. Công thức bão hoà hoặc khai tử sẽ không được chọn cho video mới.' },
    { label: 'Vũ trụ active', value: data.universes?.active, total: null, color: 'text-violet-400', icon: Globe, tooltip: 'Số Universe đang hoạt động — mỗi Universe là một thế giới nội dung độc lập.' },
    { label: 'Nhân sự active', value: data.users?.active, total: null, color: 'text-cyan-400', icon: Users, tooltip: 'Tổng số tài khoản nhân viên đang hoạt động trong hệ thống.' },
  ]

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
        {stats.map(s => <StatCard key={s.label} {...s} />)}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        {/* Quick Actions */}
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 sm:p-4 md:p-5 space-y-3">
          <p className="text-xs font-bold text-white/60 uppercase tracking-wider">Truy cập nhanh</p>
          {[
            { label: 'Quản lý Quy tắc', desc: 'Bật/tắt quy tắc hệ thống', tab: 'rules', icon: Sliders, color: 'text-green-400' },
            { label: 'Quản lý Công thức', desc: 'Khai tử / hồi sinh công thức viral', tab: 'formulas', icon: Zap, color: 'text-orange-400' },
            { label: 'Dòng Thời Gian', desc: 'Điều chỉnh giai đoạn + conflict level', tab: 'arc', icon: GitBranch, color: 'text-violet-400' },
            { label: 'Phân quyền Nhân viên', desc: 'Cấp/thu quyền từng người', tab: 'employee', icon: Users, color: 'text-cyan-400' },
          ].map(item => {
            const Icon = item.icon
            return (
              <button key={item.tab} onClick={() => onSwitchTab(item.tab)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.06] text-left transition-colors group">
                <div className={cn('w-8 h-8 rounded-lg bg-white/[0.06] flex items-center justify-center shrink-0', item.color)}>
                  <Icon size={15} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-white/80 group-hover:text-white">{item.label}</div>
                  <div className="text-[10px] text-white/35">{item.desc}</div>
                </div>
                <ChevronRight size={13} className="text-white/20 group-hover:text-white/50" />
              </button>
            )
          })}
        </div>

        {/* Recent changes */}
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 sm:p-4 md:p-5 space-y-2 sm:space-y-3 md:space-y-4">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-bold text-white/60 uppercase tracking-wider">Thay đổi gần đây</p>
            <button onClick={() => onSwitchTab('history')} className="min-h-[40px] px-2 -mx-2 inline-flex items-center text-[10px] text-orange-400 hover:text-orange-300 transition-colors">Xem tất cả →</button>
          </div>
          {(data.recent_changes ?? []).length === 0
            ? <p className="text-xs text-white/25 py-4 text-center">Chưa có thay đổi nào.</p>
            : (data.recent_changes ?? []).map((c, i) => (
              <div key={i} className="flex items-start gap-2 sm:gap-3 md:gap-4 py-1.5 border-b border-white/[0.06] last:border-0">
                <Clock size={11} className="text-white/25 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-white/70 truncate">{c.entity_title}</div>
                  <div className="text-[10px] text-white/30">{c.author} · {c.created_at ? new Date(c.created_at).toLocaleString('vi-VN') : ''}</div>
                </div>
                <span className={cn('text-[10px] shrink-0', {
                  added: 'text-green-400', updated: 'text-blue-400',
                  deprecated: 'text-amber-400', reactivated: 'text-emerald-400',
                  removed: 'text-red-400',
                }[c.change_type] ?? 'text-gray-400')}>{c.change_type}</span>
              </div>
            ))
          }
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 2 — RULES
// ═══════════════════════════════════════════════════════════════════════════════
function RuleRow({ rule, onRefresh, isAdmin }) {
  const [toggling, setToggling]   = useState(false)
  const [editing, setEditing]     = useState(false)
  const [confirmToggle, setConfirmToggle] = useState(false)
  const [impactDesc, setImpactDesc] = useState('')
  const [form, setForm]           = useState({ name: rule.name, description: rule.description || '', category: rule.category || 'general' })
  const [saving, setSaving]       = useState(false)
  const enabled = rule.is_active ?? false

  async function doToggle() {
    setToggling(true)
    try {
      const r = await controlCenterApi.toggleRule(rule.id, { is_active: !enabled })
      if (r?.data?.ok === false) {
        toast.error(r.data.message || 'Toggle thất bại.')
      } else {
        toast.success(`"${rule.name}" đã ${!enabled ? 'bật' : 'tắt'}!`)
        onRefresh()
      }
    } catch { toast.error('Toggle thất bại.') }
    finally { setToggling(false); setConfirmToggle(false); setImpactDesc('') }
  }

  async function saveEdit() {
    setSaving(true)
    try {
      const r = await controlCenterApi.updateRule(rule.id, { fields: form })
      if (r?.data?.ok === false) {
        toast.error(r.data.message || 'Lưu thất bại.')
      } else {
        toast.success('Đã lưu thay đổi!')
        setEditing(false)
        onRefresh()
      }
    } catch { toast.error('Lưu thất bại.') }
    finally { setSaving(false) }
  }

  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] overflow-hidden">
      <div className="px-4 py-3 flex items-center gap-3 hover:bg-white/[0.02] transition-colors">
        <Tooltip text={enabled ? 'Quy tắc đang BẬT — đang áp dụng vào mọi kịch bản' : 'Quy tắc đang TẮT — không được áp dụng'} position="right">
          <div className={cn('w-2 h-2 rounded-full shrink-0', enabled ? 'bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.6)]' : 'bg-white/20')} />
        </Tooltip>

        {editing ? (
          <div className="flex-1 space-y-2 sm:space-y-3 md:space-y-4">
            <input className={INPUT + ' text-xs'} value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Tên quy tắc" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
              <select className={INPUT + ' text-xs cursor-pointer'} value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))}>
                {Object.keys(CAT_COLORS).map(c => <option key={c} value={c} style={{ background: '#030712' }}>{c}</option>)}
              </select>
              <input className={INPUT + ' text-xs'} value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} placeholder="Mô tả" />
            </div>
          </div>
        ) : (
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
              <span className="text-xs font-medium text-white/90 break-words">{rule.name}</span>
              <CatBadge cat={rule.category} />
            </div>
            {rule.description && <p className="text-[11px] text-white/40 mt-0.5 line-clamp-1">{rule.description}</p>}
          </div>
        )}

        {isAdmin && (
          <div className="flex items-center gap-1 shrink-0">
            {editing ? (
              <>
                <Tooltip text="Huỷ chỉnh sửa" position="left">
                  <button onClick={() => setEditing(false)} className={ICON_BTN_TOUCH}><X size={13} /></button>
                </Tooltip>
                <Tooltip text="Lưu thay đổi tên/mô tả/danh mục của quy tắc này" position="left" maxWidth={220}>
                  <button onClick={saveEdit} disabled={saving} className={ICON_BTN_TOUCH}>
                    {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} className="text-green-400" />}
                  </button>
                </Tooltip>
              </>
            ) : (
              <Tooltip text="Chỉnh sửa tên, mô tả, danh mục của quy tắc này" position="left" maxWidth={220}>
                <button onClick={() => setEditing(true)} className={ICON_BTN_TOUCH}><Edit2 size={13} /></button>
              </Tooltip>
            )}
            <Tooltip text={enabled ? 'TẮT quy tắc — quy tắc sẽ không được áp dụng vào kịch bản mới (có thể hoàn tác)' : 'BẬT quy tắc — áp dụng trở lại cho mọi kịch bản mới'} position="left" maxWidth={250}>
              <button onClick={() => { setImpactDesc(`Toggle quy tắc: ${rule.name}`); setConfirmToggle(true) }} disabled={toggling}
                className={cn('flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 transition-all min-h-[40px]',
                  enabled ? 'bg-rose-600/20 hover:bg-rose-600/40 text-rose-300' : 'bg-green-600/20 hover:bg-green-600/40 text-green-300')}>
                {toggling ? <Loader2 size={11} className="animate-spin" /> : enabled ? <ToggleRight size={11} /> : <ToggleLeft size={11} />}
                {enabled ? 'Tắt' : 'Bật'}
              </button>
            </Tooltip>
          </div>
        )}
      </div>

      <AnimatePresence>
        {confirmToggle && (
          <ConfirmModal
            title={enabled ? 'Tắt quy tắc?' : 'Bật quy tắc?'}
            message={`"${rule.name}" sẽ ${enabled ? 'bị tắt — không áp dụng vào kịch bản mới' : 'được bật lại'}. Có thể hoàn tác qua tab Lịch Sử.`}
            onConfirm={doToggle} onCancel={() => { setConfirmToggle(false); setImpactDesc('') }}
            confirmLabel={enabled ? 'Tắt' : 'Bật'} danger={enabled}>
            <ImpactBanner description={impactDesc} onDismiss={() => setImpactDesc('')} />
          </ConfirmModal>
        )}
      </AnimatePresence>
    </div>
  )
}

function AddRuleForm({ onCreated }) {
  const CATS = Object.keys(CAT_COLORS)
  const [form, setForm] = useState({ name: '', description: '', category: 'general' })
  const [loading, setLoading] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!form.name.trim()) { toast.error('Cần nhập tên quy tắc.'); return }
    setLoading(true)
    try {
      await controlCenterApi.createRule(form)
      toast.success('Đã thêm quy tắc mới!')
      setForm({ name: '', description: '', category: 'general' })
      onCreated()
    } catch (err) { toast.error(err?.response?.data?.detail || 'Thêm thất bại.') }
    finally { setLoading(false) }
  }

  return (
    <motion.form onSubmit={submit} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className="rounded-xl border border-orange-500/20 bg-orange-500/5 p-3 sm:p-4 md:p-5 space-y-3">
      <p className="text-xs font-bold text-orange-400 flex items-center gap-1.5"><Plus size={12} /> Thêm Quy Tắc Mới</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <Tooltip text="Tên ngắn gọn, rõ ràng của quy tắc — ví dụ: 'Hook 3 giây đầu bắt buộc'" position="top" maxWidth={240} className="w-full">
          <input className={INPUT + ' text-xs'} placeholder="Tên quy tắc *" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
        </Tooltip>
        <Tooltip text="Chọn danh mục để nhóm quy tắc lại — giúp lọc nhanh hơn" position="top" maxWidth={200} className="w-full">
          <select className={INPUT + ' text-xs cursor-pointer'} value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))}>
            {CATS.map(c => <option key={c} value={c} style={{ background: '#030712' }}>{c}</option>)}
          </select>
        </Tooltip>
      </div>
      <Tooltip text="Mô tả chi tiết quy tắc và mục đích của nó — nhân viên sẽ thấy mô tả này" position="top" maxWidth={260} className="w-full">
        <textarea className={TEXTAREA + ' text-xs'} rows={2} placeholder="Mô tả quy tắc..." value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
      </Tooltip>
      <Tooltip text="Lưu quy tắc mới. Quy tắc mới sẽ được BẬT ngay lập tức." position="top">
        <button type="submit" disabled={loading} className={BTN_PRIMARY + ' text-xs py-1.5'}>
          {loading ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Thêm quy tắc
        </button>
      </Tooltip>
    </motion.form>
  )
}

function RulesTab({ isAdmin }) {
  const [rules, setRules]         = useState([])
  const [loading, setLoading]     = useState(false)
  const [showAdd, setShowAdd]     = useState(false)
  const [catFilter, setCatFilter] = useState('')
  const [search, setSearch]       = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await controlCenterApi.listRules()
      setRules(unwrapList(r.data, ['rules', 'items', 'data', 'results']))
    } catch {}
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const cats = [...new Set(rules.map(r => r.category).filter(Boolean))]
  const filtered = rules.filter(r => {
    const matchCat = !catFilter || r.category === catFilter
    const matchSearch = !search || r.name.toLowerCase().includes(search.toLowerCase()) || (r.description || '').toLowerCase().includes(search.toLowerCase())
    return matchCat && matchSearch
  })
  const active = filtered.filter(r => r.is_active).length

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4">
        {isAdmin && (
          <Tooltip text="Thêm quy tắc anti-hardcore mới vào hệ thống — không cần code" position="bottom" maxWidth={230}>
            <button onClick={() => setShowAdd(p => !p)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600/25 hover:bg-orange-600/45 text-xs text-orange-300 transition-colors min-h-[40px]">
              <Plus size={12} />{showAdd ? 'Đóng form' : 'Thêm quy tắc'}
            </button>
          </Tooltip>
        )}
        <div className="relative flex-1 min-w-[160px]">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
          <input className={INPUT + ' pl-7 text-xs'} placeholder="Tìm quy tắc..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {cats.length > 1 && (
          <Tooltip text="Lọc quy tắc theo danh mục" position="bottom" maxWidth={180} className="w-full">
            <select className="min-h-[40px] px-3 py-1.5 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-orange-500/50 cursor-pointer"
              value={catFilter} onChange={e => setCatFilter(e.target.value)}>
              <option value="" style={{ background: '#030712' }}>Tất cả danh mục</option>
              {cats.map(c => <option key={c} value={c} style={{ background: '#030712' }}>{c}</option>)}
            </select>
          </Tooltip>
        )}
        <span className="ml-auto text-[10px] text-white/30">{active}/{filtered.length} bật</span>
        <Tooltip text="Tải lại danh sách quy tắc" position="bottom">
          <button onClick={load} disabled={loading} className={ICON_BTN_TOUCH}><RefreshCw size={13} className={loading ? 'animate-spin' : ''} /></button>
        </Tooltip>
      </div>

      <AnimatePresence>{showAdd && isAdmin && <AddRuleForm onCreated={() => { setShowAdd(false); load() }} />}</AnimatePresence>

      {loading
        ? <div className="flex justify-center py-10"><Loader2 size={20} className="animate-spin text-white/30" /></div>
        : filtered.length === 0
          ? <div className="text-center py-10 text-white/25 text-sm rounded-xl border border-white/[0.06] border-dashed">
              {rules.length === 0 ? 'Chưa có quy tắc nào. Nhấn "Thêm quy tắc" để bắt đầu.' : 'Không có quy tắc phù hợp với bộ lọc.'}
            </div>
          : <div className="space-y-2 sm:space-y-3 md:space-y-4">
              {filtered.map(r => <RuleRow key={r.id} rule={r} onRefresh={load} isAdmin={isAdmin} />)}
            </div>
      }
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 3 — FORMULAS
// ═══════════════════════════════════════════════════════════════════════════════
function FormulaRow({ formula, onRefresh, isAdmin }) {
  const [loading, setLoading]   = useState(null)
  const [expanded, setExpanded] = useState(false)
  const [editSat, setEditSat]   = useState(false)
  const [satVal, setSatVal]     = useState(formula.saturation_level ?? 0)
  const [confirmKill, setConfirmKill] = useState(false)
  const [impactDesc, setImpactDesc] = useState('')

  const isActive    = formula.is_active
  const statusLabel = formula.status_label ?? (isActive ? 'dang_dung' : 'khai_tu')

  async function setStatus(action) {
    setLoading(action)
    try {
      const r = await controlCenterApi.setFormulaStatus(formula.id, { action })
      if (r?.data?.ok === false) {
        toast.error(r.data.message || 'Thao tác thất bại.')
      } else {
        toast.success(`Công thức "${formula.name}" → ${action === 'activate' ? 'kích hoạt' : action === 'pause' ? 'tạm nghỉ' : 'khai tử'}!`)
        onRefresh()
      }
    } catch { toast.error('Thao tác thất bại.') }
    finally { setLoading(null); setConfirmKill(false); setImpactDesc('') }
  }

  async function saveSaturation() {
    try {
      const r = await controlCenterApi.updateFormula(formula.id, { fields: { saturation_level: satVal } })
      if (r?.data?.ok === false) {
        toast.error(r.data.message || 'Lưu thất bại.')
      } else {
        toast.success('Đã cập nhật mức bão hoà!')
        setEditSat(false)
        onRefresh()
      }
    } catch { toast.error('Lưu thất bại.') }
  }

  const satPct = formula.saturation_level ?? 0
  const satColor = satPct >= 70 ? 'bg-red-500' : satPct >= 40 ? 'bg-amber-500' : 'bg-green-500'

  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] overflow-hidden">
      <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/[0.04] text-left transition-colors" onClick={() => setExpanded(p => !p)}>
        <BookOpen size={14} className={isActive ? 'text-orange-400' : 'text-white/20'} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
            <span className="text-xs font-medium text-white/90 break-words">{formula.name}</span>
            <FStatusBadge statusLabel={statusLabel} isActive={isActive} />
          </div>
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mt-0.5">
            {formula.content_type && <span className="text-[10px] text-white/30">{formula.content_type}</span>}
            {satPct > 0 && (
              <Tooltip text={`Mức bão hoà ${satPct}% — trên 70% hệ thống sẽ cảnh báo; 100% = khai tử`} position="right" maxWidth={220}>
                <div className="flex flex-row items-center gap-1">
                  <ProgressBar pct={satPct} color={satColor} className="w-16" />
                  <span className="text-[10px] text-white/40">{satPct}%</span>
                </div>
              </Tooltip>
            )}
          </div>
        </div>
        {formula.weight != null && (
          <Tooltip text={`Trọng số ưu tiên: ${formula.weight} — số cao hơn được chọn thường xuyên hơn`} position="left" maxWidth={220}>
            <span className="text-[10px] text-white/30 shrink-0">W{formula.weight}</span>
          </Tooltip>
        )}
        {expanded ? <ChevronUp size={13} className="text-white/30 shrink-0" /> : <ChevronDown size={13} className="text-white/30 shrink-0" />}
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4 space-y-3 border-t border-white/[0.05] pt-3">
              {formula.description && <p className="text-xs text-white/50 leading-relaxed break-words">{formula.description}</p>}

              {/* Saturation slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Tooltip text="Mức bão hoà: Khi nội dung dùng công thức này quá nhiều, khán giả sẽ chán. 0%=mới, 70%=bão hoà, 100%=khai tử." position="top" maxWidth={280}>
                    <span className="text-[10px] text-white/50 flex items-center gap-1 cursor-help"><Info size={10} /> Mức bão hoà</span>
                  </Tooltip>
                  {isAdmin && !editSat && (
                    <button onClick={() => setEditSat(true)} className="min-h-[40px] px-2 -mx-2 inline-flex items-center text-[10px] text-orange-400 hover:text-orange-300">Chỉnh</button>
                  )}
                  {isAdmin && editSat && (
                    <div className="flex flex-row items-center gap-1">
                      <button onClick={() => setEditSat(false)} className="min-h-[40px] px-2 inline-flex items-center text-[10px] text-white/40 hover:text-white/70">Huỷ</button>
                      <button onClick={saveSaturation} className="min-h-[40px] px-2 -mr-2 inline-flex items-center text-[10px] text-green-400 hover:text-green-300">Lưu</button>
                    </div>
                  )}
                </div>
                {editSat ? (
                  <input type="range" min={0} max={100} step={5} value={satVal}
                    onChange={e => setSatVal(Number(e.target.value))}
                    className="w-full accent-orange-500 cursor-pointer" />
                ) : (
                  <ProgressBar pct={satPct} color={satColor} />
                )}
                {editSat && <div className="text-xs text-white/60 text-center">{satVal}%</div>}
              </div>

              {isAdmin && (
                <div className="flex gap-2 sm:gap-3 md:gap-4 flex-wrap">
                  {!isActive ? (
                    <Tooltip text="Kích hoạt lại công thức này — hệ thống sẽ bắt đầu dùng lại cho kịch bản mới" position="top" maxWidth={260}>
                      <button onClick={() => setStatus('activate')} disabled={loading === 'activate'}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-green-600/20 hover:bg-green-600/40 text-green-300 disabled:opacity-50 min-h-[40px]">
                        {loading === 'activate' ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />} Kích hoạt
                      </button>
                    </Tooltip>
                  ) : (
                    <>
                      <Tooltip text="Tạm nghỉ: Công thức không được dùng tạm thời nhưng có thể kích hoạt lại bất kỳ lúc nào" position="top" maxWidth={260}>
                        <button onClick={() => setStatus('pause')} disabled={loading === 'pause'}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-amber-600/20 hover:bg-amber-600/40 text-amber-300 disabled:opacity-50 min-h-[40px]">
                          {loading === 'pause' ? <Loader2 size={11} className="animate-spin" /> : <Pause size={11} />} Tạm nghỉ
                        </button>
                      </Tooltip>
                      <Tooltip text="Khai tử: Đặt bão hoà 100% và vô hiệu hoá vĩnh viễn — rất khó hoàn tác" position="top" maxWidth={260}>
                        <button onClick={() => { setImpactDesc(`Khai tử công thức: ${formula.name}`); setConfirmKill(true) }} disabled={!!loading}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-red-600/20 hover:bg-red-600/40 text-red-300 disabled:opacity-50 min-h-[40px]">
                          {loading === 'kill' ? <Loader2 size={11} className="animate-spin" /> : <Ban size={11} />} Khai tử
                        </button>
                      </Tooltip>
                    </>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmKill && (
          <ConfirmModal
            title="Khai tử công thức?"
            message={`"${formula.name}" sẽ bị khai tử — saturation = 100%, không dùng nữa. Hành động này rất khó hoàn tác.`}
            onConfirm={() => setStatus('kill')} onCancel={() => { setConfirmKill(false); setImpactDesc('') }}
            confirmLabel="Khai tử" danger={true}>
            <ImpactBanner description={impactDesc} onDismiss={() => setImpactDesc('')} />
          </ConfirmModal>
        )}
      </AnimatePresence>
    </div>
  )
}

function AddFormulaForm({ onCreated }) {
  const [form, setForm] = useState({ name: '', description: '', content_type: '' })
  const [loading, setLoading] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!form.name.trim()) { toast.error('Cần nhập tên công thức.'); return }
    setLoading(true)
    try {
      await controlCenterApi.createFormula({ ...form, content_type: form.content_type || undefined })
      toast.success('Đã thêm công thức mới!')
      setForm({ name: '', description: '', content_type: '' })
      onCreated()
    } catch (err) { toast.error(err?.response?.data?.detail || 'Thêm thất bại.') }
    finally { setLoading(false) }
  }

  return (
    <motion.form onSubmit={submit} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className="rounded-xl border border-orange-500/20 bg-orange-500/5 p-3 sm:p-4 md:p-5 space-y-3">
      <p className="text-xs font-bold text-orange-400 flex items-center gap-1.5"><Plus size={12} /> Thêm Công Thức Mới</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <Tooltip text="Tên công thức viral — ví dụ: 'Giấu kết đến phút cuối', 'Tương phản cực đại'" position="top" maxWidth={250} className="w-full">
          <input className={INPUT + ' text-xs'} placeholder="Tên công thức *" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
        </Tooltip>
        <Tooltip text="Loại nội dung áp dụng — ví dụ: short_form, long_form, series" position="top" maxWidth={220} className="w-full">
          <input className={INPUT + ' text-xs'} placeholder="Loại nội dung (tuỳ chọn)" value={form.content_type} onChange={e => setForm(p => ({ ...p, content_type: e.target.value }))} />
        </Tooltip>
      </div>
      <Tooltip text="Mô tả cách thức hoạt động của công thức này" position="top" maxWidth={240} className="w-full">
        <textarea className={TEXTAREA + ' text-xs'} rows={2} placeholder="Mô tả công thức..." value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
      </Tooltip>
      <button type="submit" disabled={loading} className={BTN_PRIMARY + ' text-xs py-1.5'}>
        {loading ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Thêm công thức
      </button>
    </motion.form>
  )
}

function FormulasTab({ isAdmin }) {
  const [formulas, setFormulas] = useState([])
  const [loading, setLoading]   = useState(false)
  const [showAdd, setShowAdd]   = useState(false)
  const [filter, setFilter]     = useState('all') // all | active | inactive

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await controlCenterApi.listFormulas()
      setFormulas(unwrapList(r.data, ['formulas', 'items', 'data', 'results']))
    } catch {}
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const filtered = formulas.filter(f => {
    if (filter === 'active') return f.is_active
    if (filter === 'inactive') return !f.is_active
    return true
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4">
        {isAdmin && (
          <Tooltip text="Thêm công thức viral mới vào thư viện — công thức sẽ được BẬT ngay" position="bottom" maxWidth={240}>
            <button onClick={() => setShowAdd(p => !p)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600/25 hover:bg-orange-600/45 text-xs text-orange-300 transition-colors min-h-[40px]">
              <Plus size={12} />{showAdd ? 'Đóng' : 'Thêm công thức'}
            </button>
          </Tooltip>
        )}
        <div className="flex rounded-xl border border-white/10 overflow-hidden text-xs">
          {[['all', 'Tất cả'], ['active', 'Đang dùng'], ['inactive', 'Không dùng']].map(([v, l]) => (
            <button key={v} onClick={() => setFilter(v)}
              className={cn('min-h-[40px] px-3 py-1.5 inline-flex items-center transition-colors', filter === v ? 'bg-orange-600/30 text-orange-300' : 'text-white/40 hover:text-white/60 hover:bg-white/[0.04]')}>{l}</button>
          ))}
        </div>
        <span className="ml-auto text-[10px] text-white/30">{filtered.length} công thức</span>
        <Tooltip text="Tải lại danh sách" position="bottom">
          <button onClick={load} disabled={loading} className={ICON_BTN_TOUCH}><RefreshCw size={13} className={loading ? 'animate-spin' : ''} /></button>
        </Tooltip>
      </div>

      <AnimatePresence>{showAdd && isAdmin && <AddFormulaForm onCreated={() => { setShowAdd(false); load() }} />}</AnimatePresence>

      {loading
        ? <div className="flex justify-center py-10"><Loader2 size={20} className="animate-spin text-white/30" /></div>
        : filtered.length === 0
          ? <div className="text-center py-10 text-white/25 text-sm rounded-xl border border-white/[0.06] border-dashed">
              {formulas.length === 0 ? 'Chưa có công thức nào.' : 'Không có công thức phù hợp.'}
            </div>
          : <div className="space-y-2 sm:space-y-3 md:space-y-4">
              {filtered.map(f => <FormulaRow key={f.id} formula={f} onRefresh={load} isAdmin={isAdmin} />)}
            </div>
      }
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 4 — ARC (DÒNG THỜI GIAN)
// ═══════════════════════════════════════════════════════════════════════════════
// 6-stage biblical arc — must stay in sync with MACRO_STAGE_ORDER in
// backend/models/universe.py. This list used to be the obsolete 5-stage one
// ('troi_day'/'bien_co'), which meant Sa Ngã, Đồng Hoang and Khải Huyền were
// unreachable from this screen while two dead stages were offered instead.
const ARC_STAGES = [
  { value: 'khai_sinh',  label: 'Khai Sinh',  desc: 'Vườn Địa Đàng — nguyên thủy, thuần khiết, hỗn loạn', color: 'text-cyan-400' },
  { value: 'sa_nga',     label: 'Sa Ngã',     desc: 'Con rắn xuất hiện — trật tự cũ sụp đổ',            color: 'text-amber-400' },
  { value: 'dong_hoang', label: 'Đồng Hoang', desc: '40 năm sa mạc — xây lại từ đầu',                  color: 'text-orange-400' },
  { value: 'phuc_sinh',  label: 'Phục Sinh',  desc: 'Từ tro tàn vươn lên mạnh hơn',                     color: 'text-emerald-400' },
  { value: 'cuc_thinh',  label: 'Vương Quốc', desc: 'Đỉnh cao sau phục sinh — giai cấp cứng, mầm cách mạng',  color: 'text-violet-400' },
  { value: 'khai_huyen', label: 'Khải Huyền', desc: 'Hoàn thành sứ mệnh — chuyển hóa sang tầm mới',      color: 'text-fuchsia-400' },
]

function ArcCard({ universe, isAdmin }) {
  const [arc, setArc]     = useState(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving]   = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [form, setForm]   = useState({ stage: '', progress_pct: 0, conflict_level: 5 })
  const [dirty, setDirty] = useState(false)
  const [confirmSave, setConfirmSave] = useState(false)
  const [impactDesc, setImpactDesc] = useState('')

  const loadArc = useCallback(async () => {
    setLoading(true)
    try {
      const r = await controlCenterApi.getArc(universe.id)
      setArc(asObject(r.data))
      setForm({
        stage: r.data.current_stage ?? 'khai_sinh',
        progress_pct: r.data.stage_progress ?? 0,
        conflict_level: r.data.conflict_level ?? 5,
      })
    } catch {}
    finally { setLoading(false) }
  }, [universe.id])

  useEffect(() => { if (expanded) loadArc() }, [expanded, loadArc])

  function onChange(key, val) { setForm(p => ({ ...p, [key]: val })); setDirty(true) }

  async function doSave() {
    setSaving(true)
    try {
      const r = await controlCenterApi.updateArc(universe.id, form)
      if (r?.data?.ok === false) {
        toast.error(r.data.message || 'Lưu thất bại.')
      } else {
        toast.success(`Dòng thời gian "${universe.name}" đã cập nhật!`)
        setDirty(false)
        setConfirmSave(false)
        setImpactDesc('')
        loadArc()
      }
    } catch (err) { toast.error(err?.response?.data?.detail || 'Lưu thất bại.') }
    finally { setSaving(false) }
  }

  const stageInfo = ARC_STAGES.find(s => s.value === form.stage)
  const conflictColor = form.conflict_level >= 8 ? 'text-red-400' : form.conflict_level >= 5 ? 'text-amber-400' : 'text-green-400'

  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] overflow-hidden">
      <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/[0.04] text-left transition-colors" onClick={() => setExpanded(p => !p)}>
        <Globe size={14} className="text-violet-400 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-medium text-white/90 break-words">{universe.name}</div>
          {arc && (
            <div className="text-[10px] text-white/35 mt-0.5">
              {ARC_STAGES.find(s => s.value === arc.current_stage)?.label ?? arc.current_stage} · Conflict {arc.conflict_level}/10 · {arc.episode_count ?? '?'} tập
            </div>
          )}
        </div>
        {expanded ? <ChevronUp size={13} className="text-white/30" /> : <ChevronDown size={13} className="text-white/30" />}
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4 space-y-4 border-t border-white/[0.05] pt-3">
              {loading ? <div className="flex justify-center py-4"><Loader2 size={16} className="animate-spin text-white/30" /></div> : (
                <>
                  {/* Stage selector */}
                  <div className="space-y-2 sm:space-y-3 md:space-y-4">
                    <Tooltip text="Giai đoạn quyết định tone/drama/formula nào được ưu tiên. Thay đổi ngay lập tức ảnh hưởng kịch bản tiếp theo." position="top" maxWidth={280}>
                      <p className="text-[10px] text-white/50 font-medium flex items-center gap-1 cursor-help"><Info size={10} /> Giai đoạn hiện tại</p>
                    </Tooltip>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 sm:gap-1.5">
                      {ARC_STAGES.map(s => (
                        <Tooltip key={s.value} text={s.desc} position="bottom" maxWidth={160}>
                          <button onClick={() => isAdmin && onChange('stage', s.value)} disabled={!isAdmin}
                            className={cn('min-h-[40px] px-1 py-2 sm:px-2 rounded-lg text-[10px] font-medium border transition-all text-center flex items-center justify-center leading-snug',
                              form.stage === s.value
                                ? 'border-orange-500/60 bg-orange-500/20 text-orange-300'
                                : 'border-white/[0.07] bg-white/[0.03] text-white/40 hover:text-white/70 hover:bg-white/[0.06]',
                              !isAdmin && 'cursor-default')}>
                            {s.label}
                          </button>
                        </Tooltip>
                      ))}
                    </div>
                    {stageInfo && <p className="text-[10px] text-white/35 text-center">{stageInfo.desc}</p>}
                  </div>

                  {/* Progress */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Tooltip text="Tiến độ trong giai đoạn hiện tại (%). Ví dụ 60% = đang ở giữa giai đoạn Trỗi Dậy." position="top" maxWidth={260}>
                        <p className="text-[10px] text-white/50 cursor-help flex items-center gap-1"><Info size={10} /> Tiến độ giai đoạn</p>
                      </Tooltip>
                      <span className="text-[10px] text-white/60 font-medium">{form.progress_pct}%</span>
                    </div>
                    <input type="range" min={0} max={100} step={5} value={form.progress_pct}
                      onChange={e => isAdmin && onChange('progress_pct', Number(e.target.value))}
                      disabled={!isAdmin} className="w-full accent-orange-500 cursor-pointer disabled:cursor-default" />
                    <ProgressBar pct={form.progress_pct} color="bg-orange-500" />
                  </div>

                  {/* Conflict level */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Tooltip text="Mức độ xung đột (0-10). Cao hơn = drama mạnh hơn, twist nhiều hơn, nhân vật đối kháng quyết liệt hơn trong kịch bản." position="top" maxWidth={280}>
                        <p className="text-[10px] text-white/50 cursor-help flex items-center gap-1"><Info size={10} /> Conflict Level</p>
                      </Tooltip>
                      <span className={cn('text-sm font-bold', conflictColor)}>{form.conflict_level}/10</span>
                    </div>
                    <input type="range" min={0} max={10} step={1} value={form.conflict_level}
                      onChange={e => isAdmin && onChange('conflict_level', Number(e.target.value))}
                      disabled={!isAdmin} className="w-full accent-orange-500 cursor-pointer disabled:cursor-default" />
                    <div className="flex justify-between text-[9px] text-white/25">
                      <span>0 — Bình yên</span><span>5 — Căng thẳng</span><span>10 — Bùng nổ</span>
                    </div>
                  </div>

                  {isAdmin && dirty && (
                    <Tooltip text="Lưu thay đổi giai đoạn, tiến độ và conflict level — ảnh hưởng kịch bản tiếp theo ngay lập tức" position="top" maxWidth={280} className="w-full">
                      <button onClick={() => { setImpactDesc(`Cập nhật Dòng Thời Gian: ${universe.name} → ${stageInfo?.label ?? form.stage}`); setConfirmSave(true) }} disabled={saving} className={BTN_PRIMARY + ' w-full py-2'}>
                        {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Lưu Dòng Thời Gian
                      </button>
                    </Tooltip>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmSave && (
          <ConfirmModal
            title="Cập nhật Dòng Thời Gian?"
            message={`"${universe.name}" sẽ chuyển sang giai đoạn "${stageInfo?.label}" (${form.progress_pct}%), conflict ${form.conflict_level}/10. Kịch bản tiếp theo bị ảnh hưởng ngay.`}
            onConfirm={doSave} onCancel={() => { setConfirmSave(false); setImpactDesc('') }}
            confirmLabel="Lưu" danger={false}>
            <ImpactBanner description={impactDesc} universeId={universe.id} onDismiss={() => setImpactDesc('')} />
          </ConfirmModal>
        )}
      </AnimatePresence>
    </div>
  )
}

function ArcTab({ isAdmin }) {
  const [universes, setUniverses] = useState([])
  const [loading, setLoading]     = useState(false)

  useEffect(() => {
    setLoading(true)
    universeApi.listUniverses()
      .then(r => setUniverses(unwrapList(r.data, ['universes', 'items', 'data', 'results'])))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 px-4 py-2.5 text-[11px] text-blue-300/70 flex items-start gap-2 sm:gap-3 md:gap-4">
        <Info size={12} className="shrink-0 mt-0.5" />
        Dòng Thời Gian kiểm soát tone, drama và công thức nào được ưu tiên trong kịch bản. Mỗi Universe có timeline riêng. Nhấn vào Universe để chỉnh.
      </div>
      {loading
        ? <div className="flex justify-center py-10"><Loader2 size={20} className="animate-spin text-white/30" /></div>
        : universes.length === 0
          ? <div className="text-center py-10 text-white/25 text-sm rounded-xl border border-white/[0.06] border-dashed">Chưa có Universe nào.</div>
          : <div className="space-y-2 sm:space-y-3 md:space-y-4">{universes.map(u => <ArcCard key={u.id} universe={u} isAdmin={isAdmin} />)}</div>
      }
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 5 — EMPLOYEE
// ═══════════════════════════════════════════════════════════════════════════════
const PERMISSION_META = {
  caption:              { label: 'Caption',              desc: 'Chỉnh sửa caption/hashtag cho video' },
  thumbnail:            { label: 'Thumbnail',            desc: 'Chọn và chỉnh sửa thumbnail' },
  timeline:             { label: 'Timeline',             desc: 'Điều chỉnh lịch đăng bài' },
  schedule:             { label: 'Lịch đăng',           desc: 'Đặt/sửa thời gian đăng video' },
  rules:                { label: 'Quy tắc',             desc: 'Xem và thay đổi quy tắc hệ thống' },
  formulas:             { label: 'Công thức',           desc: 'Quản lý trạng thái công thức viral' },
  universe_assignment:  { label: 'Phân công Universe',  desc: 'Phân công nhân viên vào Universe' },
}

function EmployeeCard({ user, isAdmin }) {
  const [expanded, setExpanded]   = useState(false)
  const [data, setData]           = useState(null)
  const [perms, setPerms]         = useState(null)
  const [loading, setLoading]     = useState(false)
  const [saving, setSaving]       = useState(false)
  const [newTier, setNewTier]     = useState(user.company_tier ?? 4)
  const [dirtyTier, setDirtyTier] = useState(false)
  const [dirtyPerms, setDirtyPerms] = useState({})

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [dataRes, permsRes] = await Promise.allSettled([
        controlCenterApi.getEmployee(user.id),
        controlCenterApi.getEmployeePermissions(user.id),
      ])
      if (dataRes.status === 'fulfilled') setData(asObject(dataRes.value.data))
      if (permsRes.status === 'fulfilled') setPerms(asObject(permsRes.value.data))
    } catch {}
    finally { setLoading(false) }
  }, [user.id])

  useEffect(() => { if (expanded) loadData() }, [expanded, loadData])

  async function saveTier() {
    setSaving(true)
    try {
      const r = await controlCenterApi.updateEmployeeTier(user.id, { new_tier: newTier })
      if (r?.data?.ok === false) {
        toast.error(r.data.message || 'Lưu thất bại.')
      } else {
        toast.success(`Đã cập nhật cấp độ cho ${user.username}!`)
        setDirtyTier(false)
        loadData()
      }
    } catch { toast.error('Lưu thất bại.') }
    finally { setSaving(false) }
  }

  async function togglePermission(key, currentVal) {
    const newVal = !currentVal
    setDirtyPerms(p => ({ ...p, [key]: newVal }))
    try {
      const r = await controlCenterApi.setEmployeePermissions(user.id, { permissions: { [key]: newVal } })
      if (r?.data?.ok === false) {
        toast.error(r.data.message || 'Thất bại.')
        setDirtyPerms(p => { const n = { ...p }; delete n[key]; return n })
      } else {
        toast.success(`Quyền "${PERMISSION_META[key]?.label}" → ${newVal ? 'BẬT' : 'TẮT'}`)
        loadData()
      }
    } catch {
      toast.error('Thất bại.')
      setDirtyPerms(p => { const n = { ...p }; delete n[key]; return n })
    }
  }

  const effective = perms?.effective ?? {}
  const defaults  = perms?.tier_defaults ?? {}

  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] overflow-hidden">
      <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/[0.04] text-left transition-colors" onClick={() => setExpanded(p => !p)}>
        <div className="w-7 h-7 rounded-lg bg-white/[0.08] flex items-center justify-center shrink-0 text-[11px] font-bold text-white/70">
          {(user.full_name || user.username || '?').charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
            <span className="text-xs font-medium text-white/90 break-words">{user.full_name || user.username}</span>
            <TierBadge tier={user.company_tier ?? 4} />
          </div>
          <div className="text-[10px] text-white/35 mt-0.5 break-words">@{user.username} · {user.role}</div>
        </div>
        {expanded ? <ChevronUp size={13} className="text-white/30" /> : <ChevronDown size={13} className="text-white/30" />}
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4 space-y-4 border-t border-white/[0.05] pt-3">
              {loading ? <div className="flex justify-center py-4"><Loader2 size={16} className="animate-spin text-white/30" /></div> : (
                <>
                  {/* Stats */}
                  {data && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4 text-center">
                      {[
                        { label: 'Streak', value: data.streak_days + ' ngày', color: 'text-orange-400' },
                        { label: 'Hoàn thành', value: data.completion_rate + '%', color: 'text-green-400' },
                        { label: 'Level', value: data.level_score ?? 0, color: 'text-violet-400' },
                      ].map(s => (
                        <div key={s.label} className="rounded-xl bg-white/[0.04] border border-white/[0.06] py-2">
                          <div className={cn('text-lg font-bold', s.color)}>{s.value}</div>
                          <div className="text-[10px] text-white/35">{s.label}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Tier */}
                  {isAdmin && (
                    <div className="space-y-2 sm:space-y-3 md:space-y-4">
                      <Tooltip text="Cấp độ quyết định quyền mặc định. Tier 1=Founder, 2=Chủ chốt, 3=Cao cấp, 4=Phổ thông" position="top" maxWidth={270}>
                        <p className="text-[10px] text-white/50 font-medium flex items-center gap-1 cursor-help"><Shield size={10} /> Cấp độ (Tier)</p>
                      </Tooltip>
                      <div className="flex flex-row items-center gap-2">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 flex-1">
                          {[1, 2, 3, 4].map(t => (
                            <button key={t} onClick={() => { setNewTier(t); setDirtyTier(t !== (data?.company_tier ?? user.company_tier ?? 4)) }}
                              className={cn('min-h-[40px] py-1.5 rounded-lg text-[10px] font-medium border transition-all flex items-center justify-center',
                                newTier === t ? 'border-orange-500/50 bg-orange-500/20 text-orange-300' : 'border-white/[0.07] text-white/40 hover:text-white/70')}>
                              T{t} {TIERS[t]?.label}
                            </button>
                          ))}
                        </div>
                        {dirtyTier && (
                          <Tooltip text="Lưu thay đổi cấp độ" position="left">
                            <button onClick={saveTier} disabled={saving} className={ICON_BTN_TOUCH}>
                              {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} className="text-green-400" />}
                            </button>
                          </Tooltip>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Permissions */}
                  {isAdmin && perms && (
                    <div className="space-y-2 sm:space-y-3 md:space-y-4">
                      <Tooltip text="Quyền cụ thể của nhân viên. Toggle để override quyền mặc định của tier. Nhãn 'Mặc định' = theo tier." position="top" maxWidth={280}>
                        <p className="text-[10px] text-white/50 font-medium flex items-center gap-1 cursor-help"><Settings2 size={10} /> Phân quyền chi tiết</p>
                      </Tooltip>
                      <div className="space-y-1.5">
                        {Object.entries(PERMISSION_META).map(([key, meta]) => {
                          const val = key in dirtyPerms ? dirtyPerms[key] : (effective[key] ?? false)
                          const isDefault = !(key in (perms.overrides ?? {}))
                          return (
                            <div key={key} className="flex items-center gap-2 sm:gap-3 md:gap-4 py-1.5 rounded-lg hover:bg-white/[0.04] px-2 transition-colors">
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-row flex-wrap items-center gap-1.5">
                                  <span className="text-xs text-white/70">{meta.label}</span>
                                  {isDefault && <span className="text-[9px] text-white/25 bg-white/[0.06] px-1.5 py-0.5 rounded-full">Mặc định</span>}
                                </div>
                                <p className="text-[10px] text-white/30">{meta.desc}</p>
                              </div>
                              <Tooltip text={`${val ? 'TẮT' : 'BẬT'} quyền "${meta.label}" cho nhân viên này`} position="left" maxWidth={200}>
                                <button onClick={() => togglePermission(key, val)}
                                  className={cn('w-8 h-4 rounded-full transition-all relative shrink-0 before:content-[\'\'] before:absolute before:-inset-3',
                                    val ? 'bg-orange-500' : 'bg-white/20')}>
                                  <span className={cn('absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all', val ? 'left-[calc(100%-14px)]' : 'left-0.5')} />
                                </button>
                              </Tooltip>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function EmployeeTab({ isAdmin }) {
  const [users, setUsers]     = useState([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch]   = useState('')

  useEffect(() => {
    setLoading(true)
    adminApi.listUsers()
      .then(r => setUsers(unwrapList(r.data, ['users', 'items', 'data', 'results'])))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const filtered = users.filter(u =>
    !search || (u.username + ' ' + (u.full_name || '')).toLowerCase().includes(search.toLowerCase())
  )

  if (!isAdmin) return (
    <div className="flex flex-col items-center justify-center py-16 gap-3 text-white/30">
      <Lock size={24} />
      <p className="text-sm">Chỉ Founder / Tier 1 mới có quyền quản lý nhân viên.</p>
    </div>
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-row items-center gap-2">
        <div className="relative flex-1">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
          <input className={INPUT + ' pl-7 text-xs'} placeholder="Tìm nhân viên..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <span className="text-[10px] text-white/30">{filtered.length} người</span>
      </div>
      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-2.5 text-[11px] text-amber-300/70 flex items-start gap-2 sm:gap-3 md:gap-4">
        <Info size={12} className="shrink-0 mt-0.5" />
        Nhấn vào mỗi nhân viên để xem thống kê, đổi cấp độ (Tier), và bật/tắt quyền cụ thể. Tier quyết định quyền mặc định — override để tuỳ chỉnh từng người.
      </div>
      {loading
        ? <div className="flex justify-center py-10"><Loader2 size={20} className="animate-spin text-white/30" /></div>
        : filtered.length === 0
          ? <div className="text-center py-10 text-white/25 text-sm rounded-xl border border-white/[0.06] border-dashed">Không tìm thấy nhân viên.</div>
          : <div className="space-y-2 sm:space-y-3 md:space-y-4">{filtered.map(u => <EmployeeCard key={u.id} user={u} isAdmin={isAdmin} />)}</div>
      }
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 6 — HISTORY
// ═══════════════════════════════════════════════════════════════════════════════
const CHANGE_COLORS = {
  added: 'text-green-400 bg-green-500/10', updated: 'text-blue-400 bg-blue-500/10',
  deprecated: 'text-amber-400 bg-amber-500/10', reactivated: 'text-emerald-400 bg-emerald-500/10',
  removed: 'text-red-400 bg-red-500/10', deleted: 'text-red-400 bg-red-500/10',
}

function HistoryRow({ entry, onUndo, isAdmin }) {
  const [undoing, setUndoing]     = useState(false)
  const [confirmUndo, setConfirm] = useState(false)
  const [showDiff, setShowDiff]   = useState(false)
  const colorCls = CHANGE_COLORS[entry.change_type] ?? 'text-gray-400 bg-gray-700/50'

  async function doUndo() {
    setUndoing(true)
    try {
      const res = await controlCenterApi.undo({ entity_type: entry.entity_type, entity_id: entry.entity_id })
      if (res?.data?.ok === false) {
        toast.error(res.data.message || 'Hoàn tác thất bại.')
      } else {
        toast.success(res?.data?.message || 'Đã hoàn tác thành công!')
        onUndo()
      }
    } catch (err) { toast.error(err?.response?.data?.detail || 'Hoàn tác thất bại.') }
    finally { setUndoing(false); setConfirm(false) }
  }

  const hasDiff = entry.old_value || entry.new_value

  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] overflow-hidden">
      <div className="px-4 py-3 flex items-start gap-2 sm:gap-3 md:gap-4">
        <Clock size={12} className="text-white/25 shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
            <span className="flex-1 min-w-0 truncate text-xs text-white/80 font-medium">
              {entry.entity_title ?? `${entry.entity_type} #${entry.entity_id}`}
            </span>
            {entry.change_type && (
              <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full font-medium', colorCls)}>{entry.change_type}</span>
            )}
            {entry.module && <span className="text-[10px] text-white/25 bg-white/[0.06] px-1.5 py-0.5 rounded-full">{entry.module}</span>}
          </div>
          {entry.reason && <p className="text-[11px] text-white/40 mt-0.5 break-words">{entry.reason}</p>}
          <div className="flex items-center gap-3 mt-1 text-[10px] text-white/25">
            {entry.author && <span>bởi {entry.author}</span>}
            {entry.created_at && <span>{new Date(entry.created_at).toLocaleString('vi-VN')}</span>}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {hasDiff && (
            <Tooltip text="Xem chi tiết giá trị trước/sau thay đổi" position="left" maxWidth={200}>
              <button onClick={() => setShowDiff(p => !p)} className={ICON_BTN_TOUCH}>
                {showDiff ? <EyeOff size={12} /> : <Eye size={12} />}
              </button>
            </Tooltip>
          )}
          {isAdmin && entry.can_undo && (
            <Tooltip text="Hoàn tác thay đổi này — khôi phục trạng thái trước đó" position="left" maxWidth={220}>
              <button onClick={() => setConfirm(true)} disabled={undoing}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] bg-white/[0.07] hover:bg-white/[0.12] text-white/50 hover:text-white disabled:opacity-50 min-h-[40px]">
                {undoing ? <Loader2 size={10} className="animate-spin" /> : <RotateCcw size={10} />} Undo
              </button>
            </Tooltip>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showDiff && hasDiff && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 pb-3 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-white/[0.05] pt-3">
              {[['Trước', entry.old_value, 'border-red-500/20 bg-red-500/5'], ['Sau', entry.new_value, 'border-green-500/20 bg-green-500/5']].map(([label, val, cls]) => val && (
                <div key={label} className={cn('rounded-lg border p-2 text-[10px]', cls)}>
                  <div className="text-white/40 mb-1 font-medium">{label}</div>
                  <pre className="text-white/60 whitespace-pre-wrap break-all">{JSON.stringify(val, null, 2)}</pre>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmUndo && (
          <ConfirmModal
            title="Hoàn tác thay đổi?"
            message={`Khôi phục trạng thái trước đó của "${entry.entity_title ?? entry.entity_type}". Thao tác này không thể huỷ.`}
            onConfirm={doUndo} onCancel={() => setConfirm(false)}
            confirmLabel="Hoàn tác" danger={false} />
        )}
      </AnimatePresence>
    </div>
  )
}

function HistoryTab({ isAdmin }) {
  const [history, setHistory]       = useState([])
  const [total, setTotal]           = useState(0)
  const [loading, setLoading]       = useState(false)
  const [module, setModule]         = useState('')
  const [page, setPage]             = useState(0)
  const PER_PAGE = 20
  const MODULES = ['', 'rules', 'formula', 'arc', 'employee', 'universe']

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = { limit: PER_PAGE, offset: page * PER_PAGE }
      if (module) params.module = module
      const r = await controlCenterApi.history(params)
      const d = asObject(r.data)
      setHistory(d?.items ?? (Array.isArray(r.data) ? r.data : []))
      setTotal(d?.total ?? 0)
    } catch {}
    finally { setLoading(false) }
  }, [module, page])

  useEffect(() => { load() }, [load])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4">
        <div className="flex flex-row items-center gap-1.5">
          <Filter size={12} className="text-white/30" />
          <Tooltip text="Lọc lịch sử theo module hệ thống" position="bottom" maxWidth={200} className="w-full">
            <select className="min-h-[40px] px-3 py-1.5 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-orange-500/50 cursor-pointer"
              value={module} onChange={e => { setModule(e.target.value); setPage(0) }}>
              {MODULES.map(m => <option key={m} value={m} style={{ background: '#030712' }}>{m || 'Tất cả module'}</option>)}
            </select>
          </Tooltip>
        </div>
        <span className="ml-auto text-[10px] text-white/30">{total} thay đổi</span>
        <Tooltip text="Tải lại lịch sử" position="bottom">
          <button onClick={load} disabled={loading} className={ICON_BTN_TOUCH}><RefreshCw size={13} className={loading ? 'animate-spin' : ''} /></button>
        </Tooltip>
      </div>

      {loading
        ? <div className="flex justify-center py-10"><Loader2 size={20} className="animate-spin text-white/30" /></div>
        : history.length === 0
          ? <div className="text-center py-10 text-white/25 text-sm rounded-xl border border-white/[0.06] border-dashed">Chưa có lịch sử thay đổi nào.</div>
          : <div className="space-y-2 sm:space-y-3 md:space-y-4">{history.map((e, i) => <HistoryRow key={e.id ?? i} entry={e} onUndo={load} isAdmin={isAdmin} />)}</div>
      }

      {total > PER_PAGE && (
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 md:gap-4">
          <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0 || loading} className={BTN_GHOST + ' text-xs'}>← Trang trước</button>
          <span className="text-xs text-white/40">Trang {page + 1} / {Math.ceil(total / PER_PAGE)}</span>
          <button onClick={() => setPage(p => p + 1)} disabled={(page + 1) * PER_PAGE >= total || loading} className={BTN_GHOST + ' text-xs'}>Trang sau →</button>
        </div>
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════════════════════════════════════════
export default function ControlCenterPage() {
  const { user } = useAuth()
  const isAdmin  = ['admin', 'superadmin', 'manager'].includes(user?.role) || (user?.company_tier ?? 4) <= 2

  const [tab, setTab] = useState('overview')

  const TABS = [
    { id: 'overview',  label: 'Tổng Quan',    icon: BarChart3, tooltip: 'Dashboard tổng quan: thống kê hệ thống, thay đổi gần đây và truy cập nhanh.' },
    { id: 'rules',     label: 'Quy Tắc',      icon: Sliders,   tooltip: 'Bật/tắt quy tắc hệ thống — mỗi quy tắc ảnh hưởng cách kịch bản được tạo ra.' },
    { id: 'formulas',  label: 'Công Thức',    icon: Zap,       tooltip: 'Quản lý vòng đời công thức viral: đang dùng → bão hoà → khai tử.' },
    { id: 'arc',       label: 'Dòng TG',      icon: GitBranch, tooltip: 'Dòng Thời Gian: điều chỉnh giai đoạn (stage), tiến độ và mức conflict của từng Universe.' },
    { id: 'employee',  label: 'Nhân Viên',    icon: Users,     tooltip: 'Phân quyền: đổi Tier và bật/tắt từng quyền cụ thể cho nhân viên.' },
    { id: 'history',   label: 'Lịch Sử',      icon: Clock,     tooltip: 'Log mọi thay đổi: ai, khi nào, thay đổi gì. Có thể Undo từng thay đổi.' },
  ]

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex-shrink-0 px-4 sm:px-6 pt-4 sm:pt-6 pb-3 sm:pb-4 border-b border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 md:gap-4 lg:gap-5">
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-orange-400 to-amber-400 bg-clip-text text-transparent flex items-center gap-2 sm:gap-3 md:gap-4">
              <Sliders size={22} className="text-orange-400" /> Control Center
            </h1>
            <p className="text-xs text-white/40 mt-1">Trung tâm điều khiển anti-hardcore — chỉnh mọi thứ không cần code</p>
          </div>
          <Tooltip text="Chỉ Founder (Tier 1-2) mới có quyền truy cập và thay đổi cấu hình hệ thống." position="bottom" maxWidth={260}>
            <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-400 cursor-help">
              <Shield size={12} /> {isAdmin ? 'Admin / Founder' : 'Xem chỉ đọc'}
            </div>
          </Tooltip>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex-shrink-0 px-4 sm:px-6 pt-4">
        <div className="flex gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 overflow-x-auto">
          {TABS.map(t => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <Tooltip key={t.id} text={t.tooltip} position="bottom" maxWidth={240}>
                <button onClick={() => setTab(t.id)}
                  className={cn('flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 min-h-[40px]',
                    active ? 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-lg' : 'text-white/50 hover:text-white/80 hover:bg-white/[0.05]')}>
                  <Icon size={12} />{t.label}
                </button>
              </Tooltip>
            )
          })}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto px-4 sm:px-6 py-4">
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
            {tab === 'overview'  && <OverviewTab onSwitchTab={setTab} />}
            {tab === 'rules'     && <RulesTab isAdmin={isAdmin} />}
            {tab === 'formulas'  && <FormulasTab isAdmin={isAdmin} />}
            {tab === 'arc'       && <ArcTab isAdmin={isAdmin} />}
            {tab === 'employee'  && <EmployeeTab isAdmin={isAdmin} />}
            {tab === 'history'   && <HistoryTab isAdmin={isAdmin} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}



