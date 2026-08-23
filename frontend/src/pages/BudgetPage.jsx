/**
 * BudgetPage — Ngân Sách & ROI
 *
 * Theo dõi chi phí, ước tính doanh thu (views × CPM), tính ROI per Universe.
 * Tự động cảnh báo ROI âm, đề xuất tái phân bổ ngân sách, phân tích AI.
 *
 * Tabs: Tổng Quan · Chi Phí · Xu Hướng · AI Phân Tích · Toàn Cục
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  DollarSign, PlusCircle, Trash2, RefreshCw, Loader2,
  TrendingUp, TrendingDown, AlertTriangle, BarChart2,
  CheckCircle2, Globe, Edit2, X, Activity,
  ArrowUpRight, ArrowDownRight, Minus, Wallet,
  Brain, Target, ShieldAlert,
} from 'lucide-react'
import { budgetApi, universeApi } from '@/lib/api'
import { asArray, asObject } from '@/lib/normalize'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { useAuth } from '@/contexts/AuthContext'
import { INPUT_LG, SELECT_LG, BTN_PRIMARY, BTN_GHOST, ICON_BTN, LABEL, CARD, cn } from '@/lib/uiTokens'

// ─── Tokens — import từ @/lib/uiTokens ───

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3 mb-2 sm:mb-3 md:mb-4">
          <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', danger ? 'bg-red-500/15' : 'bg-violet-500/15')}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button onClick={onConfirm}
            className={cn('flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] transition-all',
              danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white')}>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Category Config ──────────────────────────────────────────────────────────
const CAT = {
  production:   { label: 'Sản xuất',  color: 'text-blue-400',   bg: 'bg-blue-500/15',   bar: 'bg-blue-500' },
  ai_tools:     { label: 'AI Tools',  color: 'text-violet-400', bg: 'bg-violet-500/15', bar: 'bg-violet-500' },
  marketing:    { label: 'Marketing', color: 'text-pink-400',   bg: 'bg-pink-500/15',   bar: 'bg-pink-500' },
  distribution: { label: 'Phân phối', color: 'text-amber-400',  bg: 'bg-amber-500/15',  bar: 'bg-amber-500' },
  staff:        { label: 'Nhân sự',   color: 'text-green-400',  bg: 'bg-green-500/15',  bar: 'bg-green-500' },
  equipment:    { label: 'Thiết bị',  color: 'text-orange-400', bg: 'bg-orange-500/15', bar: 'bg-orange-500' },
  other:        { label: 'Khác',      color: 'text-gray-400',   bg: 'bg-gray-800/50',   bar: 'bg-gray-500' },
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtVnd(v) {
  if (v == null) return '—'
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`
  if (v >= 1_000_000)     return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000)         return `${(v / 1_000).toFixed(0)}K`
  return String(Math.round(v))
}
function roiColor(roi) {
  if (roi == null) return 'text-gray-500'
  if (roi >= 100) return 'text-emerald-400'
  if (roi >= 50)  return 'text-green-400'
  if (roi >= 0)   return 'text-amber-400'
  if (roi >= -30) return 'text-orange-400'
  return 'text-red-400'
}
function roiBg(roi) {
  if (roi == null) return 'bg-gray-700'
  if (roi >= 50) return 'bg-green-500'
  if (roi >= 0)  return 'bg-amber-500'
  return 'bg-red-500'
}
function roiLabel(roi) {
  if (roi == null) return { icon: Minus,         text: 'Chưa có dữ liệu', color: 'text-gray-500' }
  if (roi >= 100)  return { icon: ArrowUpRight,   text: 'Xuất sắc',        color: 'text-emerald-400' }
  if (roi >= 50)   return { icon: TrendingUp,     text: 'Tốt',             color: 'text-green-400' }
  if (roi >= 0)    return { icon: TrendingUp,     text: 'Hòa vốn',         color: 'text-amber-400' }
  if (roi >= -30)  return { icon: TrendingDown,   text: 'Âm nhẹ',          color: 'text-orange-400' }
  return           { icon: ArrowDownRight, text: 'Thua lỗ',         color: 'text-red-400' }
}

// ─── ROI Bar ──────────────────────────────────────────────────────────────────
function ROIBar({ roi, showLabel = true }) {
  if (roi == null) return <div className="text-xs text-gray-600 italic">Chưa có dữ liệu views để tính ROI</div>
  const clamped = Math.max(-100, Math.min(roi, 500))
  const pct = ((clamped + 100) / 600) * 100
  return (
    <div className="flex items-center gap-2 sm:gap-3 md:gap-4">
      <div className="flex-1 h-2.5 rounded-full bg-gray-800 overflow-hidden">
        <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: 'easeOut' }}
          className={cn('h-full rounded-full', roiBg(roi))} />
      </div>
      {showLabel && (
        <span className={cn('text-xs font-bold w-16 text-right shrink-0', roiColor(roi))}>
          {roi > 0 ? '+' : ''}{roi.toFixed(1)}%
        </span>
      )}
    </div>
  )
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({ label, value, sub, icon: Icon, iconColor, tooltip }) {
  const bgColor = iconColor
    ? iconColor.replace('text-', 'bg-').replace(/-\d{3}$/, '-500/15')
    : 'bg-gray-800'
  return (
    <Tooltip text={tooltip} position="bottom" maxWidth={240} className="w-full">
      <div className={cn(CARD, 'p-4 cursor-default w-full hover:bg-gray-900/70 transition-colors')}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-gray-500 font-medium mb-1">{label}</p>
            <p className={cn('text-xl font-black tracking-tight', iconColor || 'text-gray-200')}>{value}</p>
            {sub && <p className="text-xs text-gray-600 mt-1">{sub}</p>}
          </div>
          {Icon && (
            <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center shrink-0', bgColor)}>
              <Icon size={16} className={iconColor || 'text-gray-400'} />
            </div>
          )}
        </div>
      </div>
    </Tooltip>
  )
}

// ─── Category Breakdown ───────────────────────────────────────────────────────
function CategoryBreakdown({ costByCategory, total }) {
  if (!costByCategory || total === 0) return null
  const items = Object.entries(costByCategory).sort((a, b) => b[1] - a[1])
  return (
    <div className="space-y-2.5">
      {items.map(([cat, amt]) => {
        const cfg = CAT[cat] || CAT.other
        const pct = total > 0 ? (amt / total * 100) : 0
        return (
          <Tooltip key={cat} text={`${cfg.label}: ${fmtVnd(amt)} ₫ (${pct.toFixed(1)}% tổng chi phí)`} position="right" maxWidth={240} className="w-full">
            <div className="flex items-center gap-2.5 w-full">
              <span className={cn('text-xs font-medium w-20 shrink-0', cfg.color)}>{cfg.label}</span>
              <div className="flex-1 h-2 rounded-full bg-gray-800 overflow-hidden">
                <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.6, delay: 0.05 }}
                  className={cn('h-full rounded-full', cfg.bar)} />
              </div>
              <span className="text-xs text-gray-500 w-24 text-right shrink-0">
                {fmtVnd(amt)} ₫ <span className="text-gray-700">({pct.toFixed(0)}%)</span>
              </span>
            </div>
          </Tooltip>
        )
      })}
    </div>
  )
}

// ─── Overview Tab ─────────────────────────────────────────────────────────────
function OverviewTab({ report, onRefresh, loading }) {
  if (loading) return <LoadingState text="Đang tải báo cáo..." />
  if (!report) return <EmptyState icon={DollarSign} text="Chọn Universe để xem báo cáo ngân sách" />

  const roi       = report.roi_percent ?? null
  const rl        = roiLabel(roi)
  const RoiIcon   = rl.icon
  const totalCost = report.total_cost_vnd ?? report.total_cost ?? 0
  const estRev    = report.estimated_revenue_vnd ?? report.estimated_revenue ?? 0
  const byCat     = report.cost_by_category ?? report.by_category ?? {}
  const profit    = estRev - totalCost

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
        <KpiCard
          label="Tổng chi phí"
          value={`${fmtVnd(totalCost)} ₫`}
          sub={`${report.episode_count ?? 0} tập · ${report.metric_count ?? 0} records`}
          icon={Wallet} iconColor="text-red-400"
          tooltip="Tổng tất cả khoản chi đã nhập cho Universe này (production, AI, marketing, nhân sự...)."
        />
        <KpiCard
          label="Doanh thu ước tính"
          value={`${fmtVnd(estRev)} ₫`}
          sub={`${(report.total_views || 0).toLocaleString()} views × CPM`}
          icon={TrendingUp} iconColor="text-green-400"
          tooltip="Ước tính từ views × CPM: YouTube 50K₫/1K, Facebook 25K₫/1K, TikTok 10K₫/1K views."
        />
        <KpiCard
          label="ROI hiện tại"
          value={roi != null ? `${roi > 0 ? '+' : ''}${roi.toFixed(1)}%` : '—'}
          sub={rl.text}
          icon={RoiIcon} iconColor={rl.color}
          tooltip="ROI = (Doanh thu - Chi phí) / Chi phí × 100%. >100% xuất sắc, >50% tốt, <0% đang lỗ."
        />
        <KpiCard
          label={profit >= 0 ? 'Lợi nhuận ước tính' : 'Thiếu để hòa vốn'}
          value={`${fmtVnd(Math.abs(profit))} ₫`}
          sub={profit >= 0 ? 'đang có lợi nhuận' : 'cần thêm doanh thu'}
          icon={profit >= 0 ? CheckCircle2 : ShieldAlert}
          iconColor={profit >= 0 ? 'text-emerald-400' : 'text-orange-400'}
          tooltip={profit >= 0
            ? 'Lợi nhuận ước tính = doanh thu ước tính - tổng chi phí.'
            : 'Cần thêm doanh thu này để đạt điểm hòa vốn (ROI = 0%).'}
        />
      </div>

      {/* ROI Gauge */}
      <div className={CARD + ' p-4'}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Activity size={13} className="text-violet-400" />
            <span className="text-xs font-bold text-gray-400">Biểu đồ ROI</span>
          </div>
          <Tooltip text="Thang đo ROI: -100% (thảm họa) → 0% (hòa vốn) → +500% (xuất sắc)." maxWidth={260} position="left">
            <span className="text-xs text-gray-600 cursor-help">Cách đọc ℹ️</span>
          </Tooltip>
        </div>
        <ROIBar roi={roi} />
        {roi != null && (
          <div className="flex justify-between text-xs text-gray-700 mt-1 px-0.5">
            <span>-100%</span><span className="text-gray-600">0% (hòa vốn)</span><span>+500%</span>
          </div>
        )}
        {report.recommendation && (
          <p className="text-xs text-gray-400 mt-3 italic border-l-2 border-violet-500/40 pl-3 leading-relaxed break-words">
            {report.recommendation}
          </p>
        )}
      </div>

      {/* Category breakdown */}
      {Object.keys(byCat).length > 0 && (
        <div className={CARD + ' p-4'}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <BarChart2 size={13} className="text-cyan-400" />
              <span className="text-xs font-bold text-gray-400">Phân bổ chi phí theo danh mục</span>
            </div>
            <Tooltip text="Tỷ lệ % mỗi danh mục. Giúp biết đang đầu tư nhiều nhất vào đâu." maxWidth={240} position="left">
              <span className="text-xs text-gray-600 cursor-help">ℹ️</span>
            </Tooltip>
          </div>
          <CategoryBreakdown costByCategory={byCat} total={totalCost} />
        </div>
      )}

      <div className="flex justify-end">
        <Tooltip text="Làm mới toàn bộ báo cáo từ server." position="left" maxWidth={180}>
          <button onClick={onRefresh} disabled={loading} className={BTN_GHOST + ' text-xs'}>
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>
        </Tooltip>
      </div>
    </div>
  )
}

// ─── Edit Entry Modal ─────────────────────────────────────────────────────────
function EditEntryModal({ entry, onSaved, onCancel }) {
  const [form, setForm] = useState({
    category:     entry.category || 'production',
    amount_vnd:   String(entry.amount_vnd || ''),
    description:  entry.description || '',
    period_month: entry.period_month || '',
  })
  const [loading, setLoading] = useState(false)

  async function submit(e) {
    e.preventDefault()
    const amt = parseFloat(form.amount_vnd)
    if (!amt || amt <= 0) { toast.error('Nhập số tiền hợp lệ'); return }
    setLoading(true)
    try {
      await budgetApi.updateEntry(entry.id, {
        category:     form.category,
        amount_vnd:   Math.round(amt),
        description:  form.description || undefined,
        period_month: form.period_month || undefined,
      })
      toast.success('Đã cập nhật khoản chi!')
      onSaved()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Cập nhật thất bại')
    } finally { setLoading(false) }
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)' }}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-5 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between mb-2 sm:mb-3 md:mb-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Edit2 size={14} className="text-violet-400" /> Chỉnh sửa khoản chi
          </h3>
          <button onClick={onCancel} className={ICON_BTN}><X size={14} /></button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className={LABEL}>Danh mục</label>
              <Tooltip text="Loại chi phí: sản xuất, AI tools, marketing, nhân sự..." position="top" maxWidth={200} className="w-full">
                <select className={SELECT_LG} value={form.category}
                  onChange={e => setForm(p => ({ ...p, category: e.target.value }))}>
                  {Object.entries(CAT).map(([k, v]) => (
                    <option key={k} value={k} style={{ background: '#030712' }}>{v.label}</option>
                  ))}
                </select>
              </Tooltip>
            </div>
            <div>
              <label className={LABEL}>Tháng</label>
              <Tooltip text="Tháng phát sinh chi phí (YYYY-MM)." position="top" maxWidth={180} className="w-full">
                <input type="month" className={INPUT_LG} value={form.period_month}
                  onChange={e => setForm(p => ({ ...p, period_month: e.target.value }))} />
              </Tooltip>
            </div>
          </div>
          <div>
            <label className={LABEL}>Số tiền (VNĐ)</label>
            <Tooltip text="Nhập lại số tiền (VNĐ). Ảnh hưởng đến tổng chi phí và ROI." position="right" maxWidth={220} className="w-full">
              <input type="number" min="0" step="1000" className={INPUT_LG}
                value={form.amount_vnd} onChange={e => setForm(p => ({ ...p, amount_vnd: e.target.value }))}
                placeholder="Số tiền VNĐ" />
            </Tooltip>
          </div>
          <div>
            <label className={LABEL}>Mô tả</label>
            <Tooltip text="Mô tả chi tiết khoản chi này." position="right" maxWidth={200} className="w-full">
              <input className={INPUT_LG} value={form.description}
                onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                placeholder="Mô tả khoản chi (tuỳ chọn)" />
            </Tooltip>
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onCancel} className={`flex-1 ${BTN_GHOST} text-xs`}>Hủy</button>
            <Tooltip text="Lưu thay đổi. ROI sẽ được tính lại." position="top" maxWidth={200} className="flex-1">
              <button type="submit" disabled={loading} className={`w-full ${BTN_PRIMARY} text-xs`}>
                {loading ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />} Lưu
              </button>
            </Tooltip>
          </div>
        </form>
      </motion.div>
    </div>
  )
}

// ─── Add Entry Form ───────────────────────────────────────────────────────────
function AddEntryForm({ universeId, onCreated }) {
  const [form, setForm] = useState({
    category:     'production',
    amount_vnd:   '',
    description:  '',
    period_month: new Date().toISOString().slice(0, 7),
  })
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    const amount = parseFloat(form.amount_vnd)
    if (!amount || amount <= 0) { toast.error('Nhập số tiền hợp lệ'); return }
    setLoading(true)
    try {
      await budgetApi.addEntry({
        universe_id:  universeId,
        category:     form.category,
        amount_vnd:   Math.round(amount),
        description:  form.description || undefined,
        period_month: form.period_month || undefined,
      })
      toast.success('Đã ghi nhận chi phí!')
      onCreated?.()
      setForm(f => ({ ...f, amount_vnd: '', description: '' }))
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Không thể ghi nhận chi phí')
    } finally { setLoading(false) }
  }

  return (
    <form onSubmit={submit} className={CARD + ' p-4 space-y-3'}>
      <h3 className="text-sm font-bold text-white flex items-center gap-2">
        <PlusCircle size={14} className="text-green-400" /> Ghi nhận chi phí
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Tooltip text="Chọn loại chi phí để phân bổ đúng danh mục trong báo cáo ROI." position="top" maxWidth={220} className="w-full">
          <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
            className={SELECT_LG}>
            {Object.entries(CAT).map(([k, v]) => (
              <option key={k} value={k} style={{ background: '#030712' }}>{v.label}</option>
            ))}
          </select>
        </Tooltip>
        <Tooltip text="Tháng phát sinh chi phí (YYYY-MM). Dùng để vẽ biểu đồ xu hướng theo tháng." position="top" maxWidth={220} className="w-full">
          <input type="month" className={INPUT_LG} value={form.period_month}
            onChange={e => setForm(f => ({ ...f, period_month: e.target.value }))} />
        </Tooltip>
      </div>

      <Tooltip text="Số tiền VNĐ. Ví dụ: 500000 = 500 nghìn đồng. Đây là con số tính vào ROI." position="right" maxWidth={240} className="w-full">
        <input type="number" min="0" step="1000" className={INPUT_LG}
          value={form.amount_vnd} onChange={e => setForm(f => ({ ...f, amount_vnd: e.target.value }))}
          placeholder="Số tiền VNĐ *" />
      </Tooltip>

      <Tooltip text="Ghi chú về khoản chi: 'Thuê diễn viên tập 3', 'Boost post Facebook tháng 4'..." position="right" maxWidth={240} className="w-full">
        <input className={INPUT_LG} value={form.description}
          onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          placeholder="Mô tả (tuỳ chọn)" />
      </Tooltip>

      <Tooltip text="Lưu khoản chi vào hệ thống. Sẽ được tính ngay vào ROI Universe." position="top" maxWidth={220}>
        <button type="submit" disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold min-h-[44px] bg-green-500/15 text-green-400 hover:bg-green-500/25 transition-all disabled:opacity-50">
          {loading ? <Loader2 size={12} className="animate-spin" /> : <DollarSign size={12} />}
          {loading ? 'Đang ghi...' : 'Ghi nhận chi phí'}
        </button>
      </Tooltip>
    </form>
  )
}

// ─── Entries Tab ──────────────────────────────────────────────────────────────
function EntriesTab({ universeId, onCostChange, isAdmin }) {
  const [entries, setEntries]         = useState([])
  const [loading, setLoading]         = useState(false)
  const [filterCat, setFilterCat]     = useState('')
  const [filterMonth, setFilterMonth] = useState('')
  const [editEntry, setEditEntry]     = useState(null)
  const [confirmDel, setConfirmDel]   = useState(null)

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const params = { universe_id: universeId, limit: 200 }
      if (filterCat)   params.category     = filterCat
      if (filterMonth) params.period_month = filterMonth
      const r = await budgetApi.listEntries(params)
      setEntries(Array.isArray(r.data) ? r.data : [])
    } catch { toast.error('Không thể tải danh sách chi phí') }
    finally { setLoading(false) }
  }, [universeId, filterCat, filterMonth])

  useEffect(() => { load() }, [load])

  const handleDelete = async () => {
    if (!confirmDel) return
    try {
      await budgetApi.deleteEntry(confirmDel)
      toast.success('Đã xoá khoản chi')
      setConfirmDel(null)
      load()
      onCostChange?.()
    } catch { toast.error('Không thể xoá') }
  }

  const totalFiltered = entries.reduce((s, e) => s + (e.amount_vnd || 0), 0)
  const months = [...new Set(entries.map(e => e.period_month).filter(Boolean))].sort().reverse()

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
      <div className="lg:col-span-1">
        <AddEntryForm universeId={universeId} onCreated={() => { load(); onCostChange?.() }} />
      </div>

      <div className="lg:col-span-2 space-y-3">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <Tooltip text="Lọc danh sách theo loại danh mục chi phí." position="bottom" maxWidth={200}>
            <select className="px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 cursor-pointer focus:outline-none focus:border-violet-500/50"
              value={filterCat} onChange={e => setFilterCat(e.target.value)}>
              <option value="" style={{ background: '#030712' }}>Tất cả danh mục</option>
              {Object.entries(CAT).map(([k, v]) => (
                <option key={k} value={k} style={{ background: '#030712' }}>{v.label}</option>
              ))}
            </select>
          </Tooltip>
          <Tooltip text="Lọc theo tháng phát sinh chi phí." position="bottom" maxWidth={180}>
            <select className="px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 cursor-pointer focus:outline-none focus:border-violet-500/50"
              value={filterMonth} onChange={e => setFilterMonth(e.target.value)}>
              <option value="" style={{ background: '#030712' }}>Tất cả tháng</option>
              {months.map(m => <option key={m} value={m} style={{ background: '#030712' }}>{m}</option>)}
            </select>
          </Tooltip>
          <span className="ml-auto text-xs text-gray-600">
            {entries.length} khoản · tổng {fmtVnd(totalFiltered)} ₫
          </span>
          <Tooltip text="Làm mới danh sách." position="left">
            <button onClick={load} disabled={loading} className={ICON_BTN}>
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>

        {loading ? (
          <LoadingState text="Đang tải..." />
        ) : entries.length === 0 ? (
          <EmptyState icon={DollarSign} text="Chưa có khoản chi. Dùng form bên trái để ghi nhận." />
        ) : (
          <div className="space-y-1.5">
            {entries.map(e => {
              const cfg = CAT[e.category] || CAT.other
              return (
                <motion.div key={e.id} layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                  className={CARD + ' px-3 py-2.5 flex flex-wrap items-center gap-2 sm:gap-3 hover:bg-gray-800/50 transition-colors'}>
                  <Tooltip text={`Danh mục: ${cfg.label}. Click để lọc.`} position="right" maxWidth={160}>
                    <span className={cn('text-xs font-bold px-1.5 py-0.5 rounded shrink-0', cfg.bg, cfg.color)}>
                      {cfg.label}
                    </span>
                  </Tooltip>
                  <Tooltip text="Tháng phát sinh chi phí này." position="top" maxWidth={160}>
                    <span className="text-xs text-gray-600 shrink-0 w-14">{e.period_month || '—'}</span>
                  </Tooltip>
                  <span className="text-xs text-gray-300 flex-1 min-w-0 truncate" title={e.description || ''}>
                    {e.description || '(không có mô tả)'}
                  </span>
                  <Tooltip text="Số tiền khoản chi (VNĐ). Được tính vào tổng chi phí và ROI." position="top" maxWidth={200}>
                    <span className="text-xs font-bold text-gray-200 shrink-0">{fmtVnd(e.amount_vnd)} ₫</span>
                  </Tooltip>
                  <div className="flex items-center gap-1 shrink-0">
                    <Tooltip text="Chỉnh sửa khoản chi này (số tiền, danh mục, mô tả, tháng)." position="left" maxWidth={220}>
                      <button onClick={() => setEditEntry(e)}
                        className={cn(ICON_BTN, 'hover:text-violet-400 hover:bg-violet-500/10')}>
                        <Edit2 size={13} />
                      </button>
                    </Tooltip>
                    {isAdmin && (
                      <Tooltip text="Xoá vĩnh viễn khoản chi này. ROI sẽ được tính lại. (Chỉ admin)" position="left" maxWidth={220}>
                        <button onClick={() => setConfirmDel(e.id)}
                          className={cn(ICON_BTN, 'hover:text-red-400 hover:bg-red-500/10')}>
                          <Trash2 size={13} />
                        </button>
                      </Tooltip>
                    )}
                  </div>
                </motion.div>
              )
            })}
          </div>
        )}
      </div>

      <AnimatePresence>
        {editEntry && (
          <EditEntryModal
            entry={editEntry}
            onSaved={() => { setEditEntry(null); load(); onCostChange?.() }}
            onCancel={() => setEditEntry(null)}
          />
        )}
        {confirmDel && (
          <ConfirmModal
            title="Xoá khoản chi?"
            message="Khoản chi sẽ bị xoá vĩnh viễn và ROI sẽ được tính lại. Không thể hoàn tác."
            confirmLabel="Xoá"
            onConfirm={handleDelete}
            onCancel={() => setConfirmDel(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Trend Tab ────────────────────────────────────────────────────────────────
function TrendTab({ universeId }) {
  const [trend, setTrend]   = useState([])
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const r = await budgetApi.universeTrend(universeId)
      setTrend(Array.isArray(r.data) ? r.data : [])
    } catch { toast.error('Không thể tải dữ liệu xu hướng') }
    finally { setLoading(false) }
  }, [universeId])

  useEffect(() => { load() }, [load])

  if (loading) return <LoadingState text="Đang tải xu hướng..." />
  if (trend.length === 0) return (
    <EmptyState icon={BarChart2}
      text="Chưa có dữ liệu xu hướng. Khi ghi nhận chi phí, hãy nhập Tháng để hệ thống vẽ biểu đồ." />
  )

  const maxVal = Math.max(...trend.map(t => t.total), 1)

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity size={14} className="text-violet-400" />
          <span className="text-sm font-bold text-gray-300">Chi phí theo tháng</span>
        </div>
        <Tooltip text="Làm mới biểu đồ xu hướng." position="left">
          <button onClick={load} disabled={loading} className={ICON_BTN}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
      </div>

      {/* Bar chart */}
      <div className={CARD + ' p-5'}>
        <Tooltip text="Mỗi cột đại diện cho tổng chi phí 1 tháng. Cao hơn = chi nhiều hơn. Di chuột để xem chi tiết." maxWidth={280} position="bottom" className="w-full">
          <div className="flex items-end gap-2 h-48 w-full">
            {trend.map((t, i) => {
              const pct = maxVal > 0 ? (t.total / maxVal * 100) : 0
              return (
                <div key={t.month} className="relative flex-1 flex flex-col items-center gap-1 group/bar h-full justify-end">
                  <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 px-2 py-1 bg-gray-800 border border-gray-600 rounded-lg text-xs text-gray-200 whitespace-nowrap opacity-0 group-hover/bar:opacity-100 group-active/bar:opacity-100 transition-opacity pointer-events-none">
                    {t.month}<br />{fmtVnd(t.total)} ₫
                  </div>
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${Math.max(pct, 2)}%` }}
                    transition={{ duration: 0.5, delay: i * 0.05 }}
                    className="w-full rounded-t-lg bg-gradient-to-t from-violet-600 to-cyan-500 cursor-pointer hover:from-violet-500 hover:to-cyan-400 transition-colors"
                  />
                  <span className="text-xs text-gray-600 mt-1">{t.month.slice(5)}</span>
                </div>
              )
            })}
          </div>
        </Tooltip>
        <div className="text-xs text-gray-600 mt-2 text-center">Tháng (MM)</div>
      </div>

      {/* Monthly breakdown table */}
      <div className={CARD + ' p-4'}>
        <p className="text-xs font-bold text-gray-500 mb-3">Chi tiết từng tháng</p>
        <div className="space-y-2">
          {[...trend].reverse().map(t => (
            <div key={t.month} className="border border-white/[0.05] rounded-xl p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-gray-300">Tháng {t.month}</span>
                <Tooltip text="Tổng chi phí tháng này." maxWidth={160} position="left">
                  <span className="text-xs font-black text-violet-400">{fmtVnd(t.total)} ₫</span>
                </Tooltip>
              </div>
              {t.by_category && Object.keys(t.by_category).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(t.by_category).sort((a, b) => b[1] - a[1]).map(([cat, amt]) => {
                    const cfg = CAT[cat] || CAT.other
                    return (
                      <Tooltip key={cat} text={`${cfg.label}: ${fmtVnd(amt)} ₫`} position="top" maxWidth={180}>
                        <span className={cn('text-xs px-1.5 py-0.5 rounded cursor-default', cfg.bg, cfg.color)}>
                          {cfg.label} · {fmtVnd(amt)}₫
                        </span>
                      </Tooltip>
                    )
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── AI Analysis Tab ──────────────────────────────────────────────────────────
const VERDICT_CONFIG = {
  invest: { label: 'Tăng đầu tư',      color: 'text-emerald-400', bg: 'bg-emerald-500/15', icon: TrendingUp },
  hold:   { label: 'Giữ nguyên',       color: 'text-amber-400',   bg: 'bg-amber-500/15',   icon: Minus },
  pivot:  { label: 'Pivot chiến lược', color: 'text-orange-400',  bg: 'bg-orange-500/15',  icon: Target },
  stop:   { label: 'Xem xét dừng',    color: 'text-red-400',     bg: 'bg-red-500/15',     icon: ShieldAlert },
}

function AIAnalysisTab({ universeId }) {
  const [analysis, setAnalysis] = useState(null)
  const [loading, setLoading]   = useState(false)

  const run = async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const r = await budgetApi.analyzeUniverse(universeId)
      setAnalysis(r.data)
      toast.success('AI phân tích hoàn tất!')
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'AI phân tích thất bại')
    } finally { setLoading(false) }
  }

  if (!analysis && !loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-5">
        <div className="w-16 h-16 rounded-2xl bg-violet-500/15 flex items-center justify-center">
          <Brain size={32} className="text-violet-400" />
        </div>
        <div className="text-center max-w-sm">
          <p className="text-sm font-bold text-gray-300 mb-2">AI CFO Phân Tích Ngân Sách</p>
          <p className="text-xs text-gray-600 leading-relaxed">
            AI đóng vai CFO chuyên nghiệp: phân tích chi phí theo danh mục, đề xuất cắt giảm/tăng đầu tư,
            dự báo ROI 3 tháng, chiến lược pivot nếu ROI âm kéo dài.
          </p>
        </div>
        <Tooltip text="Gọi AI phân tích tài chính. Cần có dữ liệu chi phí và views để cho kết quả chính xác." maxWidth={280} position="bottom">
          <button onClick={run} className={BTN_PRIMARY}>
            <Brain size={14} /> Chạy AI Phân Tích
          </button>
        </Tooltip>
      </div>
    )
  }

  if (loading) return <LoadingState text="AI đang phân tích ngân sách (15-30 giây)..." />

  const a = analysis?.analysis || {}
  const verdictCfg = VERDICT_CONFIG[a.verdict] || VERDICT_CONFIG.hold
  const VerdictIcon = verdictCfg.icon
  const snap = analysis?.report_snapshot || {}

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Brain size={14} className="text-violet-400 shrink-0" />
          <span className="text-sm font-bold text-gray-300 flex-1 min-w-0 truncate">
            Kết quả AI — {analysis?.universe_name}
          </span>
        </div>
        <Tooltip text="Chạy lại phân tích với dữ liệu mới nhất." position="left" maxWidth={200} className="shrink-0">
          <button onClick={run} disabled={loading} className={BTN_GHOST + ' text-xs'}>
            <RefreshCw size={12} /> Phân tích lại
          </button>
        </Tooltip>
      </div>

      {/* Verdict + Score */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <Tooltip text="Quyết định chiến lược của AI: invest (tăng đầu tư), hold (giữ), pivot (đổi hướng), stop (dừng)." position="bottom" maxWidth={280} className="w-full">
          <div className={CARD + ' p-4 w-full cursor-default'}>
            <p className="text-xs text-gray-600 mb-2">Quyết định chiến lược</p>
            <div className={cn('flex items-center gap-2.5 px-3 py-2.5 rounded-xl', verdictCfg.bg)}>
              <VerdictIcon size={18} className={verdictCfg.color} />
              <span className={cn('text-sm font-black', verdictCfg.color)}>{verdictCfg.label}</span>
            </div>
          </div>
        </Tooltip>
        <Tooltip text="Điểm hiệu quả tài chính 0-100: ≥80 xuất sắc, 50-79 tốt, <50 cần cải thiện." position="bottom" maxWidth={260} className="w-full">
          <div className={CARD + ' p-4 w-full cursor-default'}>
            <p className="text-xs text-gray-600 mb-2">Điểm hiệu quả tài chính</p>
            <div className="flex items-end gap-2">
              <span className={cn('text-3xl font-black',
                (a.score ?? 0) >= 80 ? 'text-emerald-400' : (a.score ?? 0) >= 50 ? 'text-amber-400' : 'text-red-400')}>
                {a.score ?? '—'}
              </span>
              <span className="text-gray-600 text-sm mb-0.5">/ 100</span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-gray-800 overflow-hidden">
              <motion.div initial={{ width: 0 }} animate={{ width: `${a.score ?? 0}%` }} transition={{ duration: 0.8 }}
                className={cn('h-full rounded-full',
                  (a.score ?? 0) >= 80 ? 'bg-emerald-500' : (a.score ?? 0) >= 50 ? 'bg-amber-500' : 'bg-red-500')} />
            </div>
          </div>
        </Tooltip>
      </div>

      {/* Summary */}
      {a.summary && (
        <div className={CARD + ' p-4'}>
          <p className="text-xs text-gray-500 font-bold mb-2 flex items-center gap-1.5">
            <Brain size={11} className="text-violet-400" /> Tóm tắt tình hình
          </p>
          <p className="text-xs text-gray-300 leading-relaxed break-words">{a.summary}</p>
        </div>
      )}

      {/* ROI diagnosis */}
      {a.roi_diagnosis && (
        <div className={CARD + ' p-4'}>
          <p className="text-xs text-gray-500 font-bold mb-2">Chẩn đoán ROI</p>
          <p className="text-xs text-gray-300 leading-relaxed mb-2 break-words">{a.roi_diagnosis}</p>
          {snap.roi_percent != null && <ROIBar roi={snap.roi_percent} />}
        </div>
      )}

      {/* Category insights */}
      {asArray(a.category_insights).length > 0 && (
        <div className={CARD + ' p-4'}>
          <p className="text-xs text-gray-500 font-bold mb-3">Nhận xét theo danh mục</p>
          <div className="space-y-2">
            {a.category_insights.map((ci, i) => {
              const cfg = CAT[ci.category] || CAT.other
              return (
                <div key={i} className="rounded-xl border border-white/[0.06] p-3">
                  <span className={cn('text-xs font-bold px-1.5 py-0.5 rounded inline-block mb-1.5', cfg.bg, cfg.color)}>
                    {cfg.label}
                  </span>
                  <p className="text-xs text-gray-400 leading-relaxed break-words">{ci.insight}</p>
                  {ci.action && <p className="text-xs text-violet-400 mt-1.5 leading-relaxed break-words">→ {ci.action}</p>}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Recommendations grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        {asArray(a.cost_reduction).length > 0 && (
          <div className={CARD + ' p-4'}>
            <p className="text-xs text-gray-500 font-bold mb-2 flex items-center gap-1.5">
              <TrendingDown size={11} className="text-red-400" /> Cắt giảm chi phí
            </p>
            <ul className="space-y-1.5">
              {a.cost_reduction.map((tip, i) => (
                <li key={i} className="text-xs text-gray-400 flex items-start gap-1.5">
                  <span className="text-red-500 mt-0.5 shrink-0">↓</span>
                  <span className="min-w-0 break-words leading-relaxed">{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {asArray(a.revenue_boost).length > 0 && (
          <div className={CARD + ' p-4'}>
            <p className="text-xs text-gray-500 font-bold mb-2 flex items-center gap-1.5">
              <TrendingUp size={11} className="text-green-400" /> Tăng doanh thu
            </p>
            <ul className="space-y-1.5">
              {a.revenue_boost.map((tip, i) => (
                <li key={i} className="text-xs text-gray-400 flex items-start gap-1.5">
                  <span className="text-green-500 mt-0.5 shrink-0">↑</span>
                  <span className="min-w-0 break-words leading-relaxed">{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Forecast + Pivot */}
      {(a.roi_forecast_3m || a.pivot_strategy) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
          {a.roi_forecast_3m && (
            <div className={CARD + ' p-4'}>
              <p className="text-xs text-gray-500 font-bold mb-2 flex items-center gap-1.5">
                <Target size={11} className="text-cyan-400" /> Dự báo ROI 3 tháng
              </p>
              <p className="text-xs text-gray-300 leading-relaxed break-words">{a.roi_forecast_3m}</p>
            </div>
          )}
          {a.pivot_strategy && (
            <div className={CARD + ' p-4'}>
              <p className="text-xs text-gray-500 font-bold mb-2 flex items-center gap-1.5">
                <ShieldAlert size={11} className="text-orange-400" /> Chiến lược pivot
              </p>
              <p className="text-xs text-gray-300 leading-relaxed break-words">{a.pivot_strategy}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Global Report Tab ────────────────────────────────────────────────────────
function GlobalReportTab() {
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = asObject((await budgetApi.globalReport()).data)
      setReport({ ...data, alerts: asArray(data.alerts), universes: asArray(data.universes) })
    } catch { toast.error('Không thể tải báo cáo toàn cục') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  if (loading) return <LoadingState text="Đang tải báo cáo toàn cục..." />
  if (!report) return (
    <div className="text-center text-gray-600 py-16 rounded-xl border border-dashed border-gray-800">
      <Globe size={28} className="mx-auto mb-2 opacity-30" />
      <p className="text-sm">Không thể tải báo cáo toàn cục.</p>
      <Tooltip text="Thử tải lại báo cáo toàn cục." position="top">
        <button onClick={load} className={`${BTN_GHOST} text-xs mt-3 mx-auto`}>
          <RefreshCw size={12} /> Thử lại
        </button>
      </Tooltip>
    </div>
  )

  const totalInvested = report.total_invested_vnd ?? 0
  const totalRevenue  = report.total_revenue_vnd ?? 0
  const globalRoi     = report.global_roi_percent ?? null

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
      {/* Global KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
        <KpiCard
          label="Tổng đầu tư (tất cả Universe)"
          value={`${fmtVnd(totalInvested)} ₫`}
          icon={Wallet} iconColor="text-red-400"
          tooltip="Tổng chi phí của tất cả Universe trong hệ thống."
        />
        <KpiCard
          label="Tổng doanh thu ước tính"
          value={`${fmtVnd(totalRevenue)} ₫`}
          icon={TrendingUp} iconColor="text-green-400"
          tooltip="Tổng doanh thu ước tính từ views × CPM của toàn bộ Universe."
        />
        <KpiCard
          label="ROI toàn hệ thống"
          value={globalRoi != null ? `${globalRoi > 0 ? '+' : ''}${globalRoi.toFixed(1)}%` : '—'}
          icon={Activity} iconColor={roiColor(globalRoi)}
          tooltip="ROI tổng hợp toàn hệ thống = (Doanh thu - Chi phí) / Chi phí × 100%."
        />
      </div>

      {/* Global ROI bar */}
      <div className={CARD + ' p-4'}>
        <p className="text-xs font-bold text-gray-500 mb-2 flex items-center gap-2">
          <Activity size={11} className="text-violet-400" /> ROI toàn hệ thống
        </p>
        <ROIBar roi={globalRoi} />
      </div>

      {/* Alerts */}
      {asArray(report.alerts).length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-gray-500 flex items-center gap-2">
            <ShieldAlert size={12} className="text-amber-400" /> Cảnh báo hệ thống
          </p>
          {asArray(report.alerts).map((a, i) => {
            const isWarning = a.type === 'negative_roi' || a.type === 'warning'
            return (
              <div key={i} className={cn('text-xs rounded-xl border px-3 py-2.5 flex items-start gap-2',
                isWarning
                  ? 'bg-red-500/10 border-red-500/30 text-red-300'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300')}>
                {isWarning
                  ? <AlertTriangle size={12} className="flex-shrink-0 mt-0.5" />
                  : <CheckCircle2 size={12} className="flex-shrink-0 mt-0.5" />}
                <span className="min-w-0 break-words">{a.message}</span>
              </div>
            )
          })}
        </div>
      )}

      {/* Universe Ranking */}
      {asArray(report.universes).length > 0 ? (
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-gray-500 flex items-center gap-2">
              <BarChart2 size={12} className="text-violet-400" /> Xếp hạng Universe theo ROI
            </p>
            <Tooltip text="Làm mới bảng xếp hạng." position="left">
              <button onClick={load} disabled={loading} className={ICON_BTN}>
                <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
          </div>
          <div className="space-y-2.5">
            {asArray(report.universes).map((u, i) => {
              const roi = u.roi_percent ?? null
              const rl  = roiLabel(roi)
              const RoiIcon = rl.icon
              const uCost = u.total_cost_vnd ?? u.total_cost ?? 0
              const uRev  = u.estimated_revenue_vnd ?? u.estimated_revenue ?? 0
              return (
                <div key={u.universe_id} className={CARD + ' p-4'}>
                  <div className="flex items-center gap-3 mb-2">
                    <Tooltip text={`Hạng #${i + 1} xếp theo ROI giảm dần.`} position="right" maxWidth={180}>
                      <span className="text-xs font-black text-gray-600 w-6 shrink-0">#{i + 1}</span>
                    </Tooltip>
                    <span className="text-sm font-bold text-gray-200 flex-1 min-w-0 truncate">{u.universe_name}</span>
                    <Tooltip text={`ROI: ${roi != null ? `${roi > 0 ? '+' : ''}${roi.toFixed(1)}%` : '—'}. Trạng thái: ${rl.text}`} position="left" maxWidth={220}>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <RoiIcon size={13} className={rl.color} />
                        <span className={cn('text-sm font-black', roiColor(roi))}>
                          {roi != null ? `${roi > 0 ? '+' : ''}${roi.toFixed(1)}%` : '—'}
                        </span>
                      </div>
                    </Tooltip>
                  </div>
                  <ROIBar roi={roi} />
                  <div className="flex flex-wrap gap-4 mt-2.5 text-xs text-gray-600">
                    <Tooltip text="Tổng chi phí đã nhập cho Universe này." maxWidth={200}>
                      <span>Chi: {fmtVnd(uCost)} ₫</span>
                    </Tooltip>
                    <Tooltip text="Doanh thu ước tính từ views × CPM." maxWidth={200}>
                      <span>Thu: {fmtVnd(uRev)} ₫</span>
                    </Tooltip>
                    <Tooltip text="Tổng lượt xem từ performance metrics." maxWidth={200}>
                      <span>{(u.total_views || 0).toLocaleString()} views</span>
                    </Tooltip>
                  </div>
                  {u.recommendation && (
                    <p className="text-xs italic text-gray-600 mt-2 border-l-2 border-gray-700 pl-2.5 leading-relaxed break-words">
                      {u.recommendation}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <EmptyState icon={Globe} text="Chưa có dữ liệu ngân sách Universe nào trong hệ thống." />
      )}
    </div>
  )
}

// ─── Shared Utilities ─────────────────────────────────────────────────────────
function LoadingState({ text }) {
  return (
    <div className="flex items-center gap-2 text-gray-500 py-16 justify-center text-sm">
      <Loader2 size={16} className="animate-spin" /> {text}
    </div>
  )
}
function EmptyState({ icon: Icon, text }) {
  return (
    <div className="text-center text-gray-600 py-16 rounded-xl border border-dashed border-gray-800">
      <Icon size={28} className="mx-auto mb-2 opacity-30" />
      <p className="text-sm">{text}</p>
    </div>
  )
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function BudgetPage() {
  const { user }                          = useAuth()
  const isAdmin                           = ['admin', 'superadmin', 'manager'].includes(user?.role)
  const [universes, setUniverses]         = useState([])
  const [universeId, setUniverseId]       = useState('')
  const [tab, setTab]                     = useState('overview')
  const [report, setReport]               = useState(null)
  const [reportLoading, setReportLoading] = useState(false)
  const [reportKey, setReportKey]         = useState(0)

  useEffect(() => {
    universeApi.listUniverses().then(r => {
      const list = r.data || []
      setUniverses(list)
      if (list.length > 0) setUniverseId(String(list[0].id))
    }).catch(() => {})
  }, [])

  const loadReport = useCallback(async () => {
    if (!universeId) return
    setReportLoading(true)
    try {
      const r = await budgetApi.universeReport(parseInt(universeId))
      setReport(r.data)
    } catch { toast.error('Không thể tải báo cáo') }
    finally { setReportLoading(false) }
  }, [universeId])

  useEffect(() => { loadReport() }, [loadReport, reportKey])

  const TABS = [
    { id: 'overview', label: 'Tổng Quan',   icon: Activity,
      tip: 'KPI tổng quan: tổng chi, doanh thu ước tính, ROI, phân bổ danh mục.' },
    { id: 'entries',  label: 'Chi Phí',      icon: DollarSign,
      tip: 'Danh sách chi phí: thêm mới, chỉnh sửa, xoá, lọc theo tháng và danh mục.' },
    { id: 'trend',    label: 'Xu Hướng',     icon: BarChart2,
      tip: 'Biểu đồ cột chi phí theo từng tháng. Cần nhập Tháng khi ghi chi phí.' },
    { id: 'ai',       label: 'AI Phân Tích', icon: Brain,
      tip: 'AI CFO phân tích chuyên sâu: cắt giảm, tăng doanh thu, dự báo ROI 3 tháng, chiến lược pivot.' },
    ...(isAdmin ? [{ id: 'global', label: 'Toàn Cục', icon: Globe,
      tip: 'Tổng hợp tất cả Universe: xếp hạng theo ROI, cảnh báo lỗ, tổng đầu tư & doanh thu toàn hệ thống. (Chỉ admin)' }] : []),
  ]

  const needsUniverse = tab !== 'global'

  return (
    <div className="flex flex-col h-full overflow-hidden bg-gray-950">
      {/* Header */}
      <div className="px-4 sm:px-6 pt-4 sm:pt-5 pb-4 border-b border-gray-800/80">
        <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3 md:gap-4 lg:gap-5">
          <div>
            <h1 className="text-lg font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2">
              <Wallet size={20} className="text-violet-400" /> Ngân Sách & ROI
            </h1>
            <p className="text-xs text-gray-600 mt-0.5">
              Ghi nhận chi phí · Doanh thu ước tính (views × CPM) · ROI per Universe · Cảnh báo lỗ · AI phân tích
            </p>
          </div>

          {needsUniverse && (
            <Tooltip text="Chọn Universe để xem báo cáo ngân sách riêng. Mỗi Universe có ROI và chi phí độc lập." position="bottom" maxWidth={280} className="w-full sm:w-auto min-w-0">
              <select value={universeId} onChange={e => { setUniverseId(e.target.value); setReport(null) }}
                className="px-3 py-2 bg-gray-900 border border-gray-700 rounded-xl text-xs text-gray-200 cursor-pointer focus:outline-none focus:border-violet-500/50 w-full sm:w-auto sm:min-w-[180px] max-w-full">
                <option value="" style={{ background: '#030712' }}>— Chọn Universe —</option>
                {universes.map(u => <option key={u.id} value={u.id} style={{ background: '#030712' }}>{u.name}</option>)}
              </select>
            </Tooltip>
          )}
        </div>

        {/* Tab bar */}
        <div className="flex gap-1 mt-4 overflow-x-auto pb-1">
          {TABS.map(t => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <Tooltip key={t.id} text={t.tip} position="bottom" maxWidth={240} className="shrink-0">
                <button onClick={() => setTab(t.id)}
                  className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0',
                    active
                      ? 'bg-gradient-to-r from-violet-600 to-cyan-600 text-white shadow'
                      : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/60')}>
                  <Icon size={12} /> {t.label}
                </button>
              </Tooltip>
            )
          })}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5">
        {needsUniverse && !universeId ? (
          <EmptyState icon={Wallet} text="Chọn Universe từ menu trên để xem báo cáo ngân sách." />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
              {tab === 'overview' && (
                <OverviewTab
                  report={report}
                  loading={reportLoading}
                  onRefresh={() => setReportKey(k => k + 1)}
                />
              )}
              {tab === 'entries' && universeId && (
                <EntriesTab
                  universeId={parseInt(universeId)}
                  onCostChange={() => setReportKey(k => k + 1)}
                  isAdmin={isAdmin}
                />
              )}
              {tab === 'trend' && universeId && (
                <TrendTab universeId={parseInt(universeId)} key={universeId} />
              )}
              {tab === 'ai' && universeId && (
                <AIAnalysisTab universeId={parseInt(universeId)} key={universeId} />
              )}
              {tab === 'global' && isAdmin && <GlobalReportTab />}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </div>
  )
}
