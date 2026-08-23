/**
 * Standard Operating Procedures — SOP  (Quy Trình Làm Việc Chuẩn)
 * Admin: tạo/sửa/xóa SOP, phân công cho nhân viên.
 * Staff: xem, bắt đầu, hoàn thành + tự đánh giá.
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ClipboardList, Plus, Trash2, RefreshCw, Loader2, CheckCircle2,
  PlayCircle, UserCheck, BarChart3, ChevronDown, ChevronUp, Users,
  AlertTriangle, Edit2, X, Clock, Star, BookOpen, Tag, Filter,
  Info, Zap, Award,
  TrendingUp, Calendar, Eye, ToggleRight, GripVertical,
} from 'lucide-react'
import { sopApi, adminApi } from '@/lib/api'
import { asArray, asObject, unwrapList } from '@/lib/normalize'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, BTN_PRIMARY, BTN_GHOST, ICON_BTN, cn } from '@/lib/uiTokens'

// ─── Tokens ───────────────────────────────────────────────────────────────────
const INPUT_SM    = 'w-full px-2.5 py-1.5 bg-gray-950 border border-gray-700 rounded-lg text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors'

// ─── Status/Category Config ───────────────────────────────────────────────────
const STATUS_CFG = {
  pending:     { label: 'Chờ thực hiện', color: 'text-gray-400',   bg: 'bg-gray-500/10',   border: 'border-gray-700',   dot: 'bg-gray-400'   },
  in_progress: { label: 'Đang thực hiện', color: 'text-amber-400', bg: 'bg-amber-500/10',  border: 'border-amber-700',  dot: 'bg-amber-400'  },
  completed:   { label: 'Hoàn thành',    color: 'text-green-400',  bg: 'bg-green-500/10',  border: 'border-green-700',  dot: 'bg-green-400'  },
  overdue:     { label: 'Quá hạn',       color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-700',    dot: 'bg-red-400'    },
}

const CATEGORY_CFG = {
  production:  { label: 'Sản xuất video',         color: 'text-violet-400', bg: 'bg-violet-500/10' },
  qc:          { label: 'Kiểm tra chất lượng',    color: 'text-cyan-400',   bg: 'bg-cyan-500/10'   },
  publishing:  { label: 'Đăng tải nội dung',      color: 'text-green-400',  bg: 'bg-green-500/10'  },
  analytics:   { label: 'Phân tích số liệu',      color: 'text-amber-400',  bg: 'bg-amber-500/10'  },
  planning:    { label: 'Lên kế hoạch',           color: 'text-blue-400',   bg: 'bg-blue-500/10'   },
  training:    { label: 'Đào tạo & Học tập',      color: 'text-pink-400',   bg: 'bg-pink-500/10'   },
  other:       { label: 'Khác',                   color: 'text-gray-400',   bg: 'bg-gray-500/10'   },
}

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className='fixed inset-0 z-[9999] flex items-center justify-center p-4'
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className='bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl'
        onClick={e => e.stopPropagation()}>
        <div className='flex flex-col items-center gap-3 mb-2 sm:mb-3 md:mb-4'>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className='text-sm font-semibold text-white text-center'>{title}</h3>
          <p className='text-xs text-gray-500 text-center leading-relaxed break-words'>{message}</p>
        </div>
        <div className='flex gap-2 sm:gap-3 md:gap-4'>
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── CategoryBadge ────────────────────────────────────────────────────────────
function CategoryBadge({ category, size = 'xs' }) {
  const cfg = CATEGORY_CFG[category] ?? CATEGORY_CFG.other
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium', cfg.color, cfg.bg,
      size === 'xs' ? 'text-xs' : 'text-xs')}>
      <Tag size={size === 'xs' ? 9 : 10} /> {cfg.label}
    </span>
  )
}

// ─── StatusBadge ──────────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const cfg = STATUS_CFG[status] ?? STATUS_CFG.pending
  return (
    <span className={cn('inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium', cfg.color, cfg.bg)}>
      <span className={cn('w-1.5 h-1.5 rounded-full', cfg.dot)} />
      {cfg.label}
    </span>
  )
}

// ─── StarRating ───────────────────────────────────────────────────────────────
function StarRating({ value, onChange, readonly = false }) {
  const [hover, setHover] = useState(0)
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} type="button"
          onClick={() => !readonly && onChange && onChange(n)}
          onMouseEnter={() => !readonly && setHover(n)}
          onMouseLeave={() => !readonly && setHover(0)}
          className={cn('p-1 -m-1 transition-colors', readonly ? 'cursor-default' : 'cursor-pointer')}>
          <Star size={16}
            className={cn(
              (hover || value) >= n ? 'text-amber-400 fill-amber-400' : 'text-gray-600',
              'transition-colors'
            )} />
        </button>
      ))}
    </div>
  )
}

// ─── StepBuilder ─────────────────────────────────────────────────────────────
function StepBuilder({ steps, onChange }) {
  function addStep() {
    onChange([...steps, { step_num: steps.length + 1, what: '', how: '', standard: '', duration_minutes: 5, tips: '' }])
  }

  function removeStep(i) {
    const next = steps.filter((_, idx) => idx !== i).map((s, idx) => ({ ...s, step_num: idx + 1 }))
    onChange(next)
  }

  function updateStep(i, field, value) {
    const next = steps.map((s, idx) => idx === i ? { ...s, [field]: field === 'duration_minutes' ? (parseInt(value) || 5) : value } : s)
    onChange(next)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs sm:text-xs md:text-sm font-medium text-gray-400 flex items-center gap-1.5">
          <BookOpen size={12} /> Các bước thực hiện
          <Tooltip text="Mỗi bước cần mô tả rõ: Làm gì — Làm thế nào — Tiêu chuẩn đầu ra." maxWidth={260}>
            <Info size={11} className="text-gray-600 hover:text-gray-400 cursor-help" />
          </Tooltip>
        </span>
        <Tooltip text="Thêm một bước mới vào quy trình." position="left">
          <button type="button" onClick={addStep}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600/20 hover:bg-violet-600/40 text-violet-300 text-xs transition-colors">
            <Plus size={11} /> Thêm bước
          </button>
        </Tooltip>
      </div>

      {steps.length === 0 && (
        <div className="text-center py-4 text-gray-600 text-xs border border-dashed border-gray-700 rounded-xl">
          Chưa có bước nào. Nhấn "Thêm bước" để bắt đầu.
        </div>
      )}

      <div className="space-y-2 sm:space-y-3 md:space-y-4">
        {steps.map((step, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-gray-700/70 bg-gray-900/60 overflow-hidden">
            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 px-3 py-2 bg-gray-800/40 border-b border-gray-700/50">
              <GripVertical size={12} className="text-gray-600" />
              <span className="text-xs font-bold text-violet-400">BƯỚC {i + 1}</span>
              <div className="flex-1" />
              <Tooltip text={`Xóa bước ${i + 1}.`} position="left">
                <button type="button" onClick={() => removeStep(i)} className="p-2.5 -m-1 rounded text-gray-600 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                  <X size={11} />
                </button>
              </Tooltip>
            </div>
            <div className="p-3 grid grid-cols-1 gap-2 sm:gap-3 md:gap-4">
              <Tooltip text="Mô tả ngắn gọn: bước này làm GÌ?" position="right" maxWidth={200} className="w-full">
                <input className={INPUT_SM} placeholder="Làm gì? (bắt buộc)" value={step.what}
                  onChange={e => updateStep(i, 'what', e.target.value)} />
              </Tooltip>
              <Tooltip text="Hướng dẫn chi tiết cách thực hiện bước này." position="right" maxWidth={220} className="w-full">
                <textarea className={INPUT_SM + ' resize-none'} rows={2} placeholder="Làm thế nào? (hướng dẫn chi tiết)" value={step.how}
                  onChange={e => updateStep(i, 'how', e.target.value)} />
              </Tooltip>
              <Tooltip text="Tiêu chuẩn đầu ra — bước này hoàn thành khi nào?" position="right" maxWidth={240} className="w-full">
                <input className={INPUT_SM} placeholder="Tiêu chuẩn đầu ra (bắt buộc)" value={step.standard}
                  onChange={e => updateStep(i, 'standard', e.target.value)} />
              </Tooltip>
              <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 md:gap-4">
                <div className="flex-1">
                  <Tooltip text="Thời gian ước tính để hoàn thành bước này (phút)." position="right" maxWidth={220}>
                    <div className="flex items-center gap-1.5">
                      <Clock size={10} className="text-gray-500 shrink-0" />
                      <input type="number" min={1} className={INPUT_SM} placeholder="Phút" value={step.duration_minutes}
                        onChange={e => updateStep(i, 'duration_minutes', e.target.value)} />
                    </div>
                  </Tooltip>
                </div>
                <div className="flex-[2]">
                  <Tooltip text="Mẹo hoặc lưu ý cho bước này (không bắt buộc)." position="left" maxWidth={220} className="w-full">
                    <input className={INPUT_SM} placeholder="Mẹo / ghi chú (tùy chọn)" value={step.tips ?? ''}
                      onChange={e => updateStep(i, 'tips', e.target.value)} />
                  </Tooltip>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

// ─── SopForm (shared by Create & Edit) ────────────────────────────────────────
function SopForm({ initial, onSave, onCancel, loading }) {
  const [form, setForm] = useState(initial)

  function set(k, v) { setForm(p => ({ ...p, [k]: v })) }

  async function submit(e) {
    e.preventDefault()
    if (!form.title.trim()) return toast.error('Cần nhập tên SOP.')
    if (!form.steps.length) return toast.error('Cần có ít nhất 1 bước.')
    if (form.steps.some(s => !s.what.trim() || !s.standard.trim())) return toast.error('Mỗi bước cần có "Làm gì" và "Tiêu chuẩn".')
    onSave(form)
  }

  const totalMinutes = form.steps.reduce((acc, s) => acc + (s.duration_minutes || 5), 0)

  return (
    <form onSubmit={submit} className="space-y-2 sm:space-y-3 md:space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <div>
          <label className="text-xs text-gray-500 mb-1 block">Tên SOP *</label>
          <Tooltip text="Tên ngắn gọn, rõ ràng cho quy trình này." position="right" maxWidth={220} className="w-full">
            <input className={INPUT} placeholder="Vd: Quy trình đăng video TikTok" value={form.title}
              onChange={e => set('title', e.target.value)} />
          </Tooltip>
        </div>
        <div>
          <label className="text-xs text-gray-500 mb-1 block">Danh mục *</label>
          <Tooltip text="Phân loại SOP theo lĩnh vực công việc." position="left" maxWidth={200} className="w-full">
            <select className={INPUT} value={form.category} onChange={e => set('category', e.target.value)}>
              {Object.entries(CATEGORY_CFG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </Tooltip>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <div>
          <label className="text-xs text-gray-500 mb-1 block">Phiên bản</label>
          <Tooltip text="Phiên bản của quy trình, vd: 1.0, 2.1" position="right" maxWidth={200} className="w-full">
            <input className={INPUT} placeholder="1.0" value={form.version}
              onChange={e => set('version', e.target.value)} />
          </Tooltip>
        </div>
        <div>
          <label className="text-xs text-gray-500 mb-1 block">Kỹ năng liên quan</label>
          <Tooltip text="Kỹ năng được rèn luyện khi hoàn thành SOP này (vd: editing, scripting)." position="left" maxWidth={240} className="w-full">
            <input className={INPUT} placeholder="vd: editing, scripting..." value={form.skill_domain ?? ''}
              onChange={e => set('skill_domain', e.target.value)} />
          </Tooltip>
        </div>
      </div>
      <div>
        <label className="text-xs text-gray-500 mb-1 block">Mô tả</label>
        <Tooltip text="Mô tả tổng quan về mục tiêu và phạm vi của quy trình." position="right" maxWidth={240} className="w-full">
          <textarea className={INPUT + ' resize-none'} rows={2} placeholder="Mô tả mục tiêu, phạm vi áp dụng..."
            value={form.description ?? ''} onChange={e => set('description', e.target.value)} />
        </Tooltip>
      </div>

      <StepBuilder steps={form.steps} onChange={steps => set('steps', steps)} />

      {form.steps.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 px-1">
          <span className="flex items-center gap-1"><BookOpen size={11} /> {form.steps.length} bước</span>
          <span className="flex items-center gap-1"><Clock size={11} /> ~{totalMinutes} phút</span>
        </div>
      )}

      <div className="flex gap-3 pt-2 border-t border-gray-800">
        <Tooltip text="Lưu quy trình SOP." position="top">
          <button type="submit" disabled={loading} className={BTN_PRIMARY}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Lưu SOP
          </button>
        </Tooltip>
        <button type="button" onClick={onCancel} className={BTN_GHOST}>Huỷ</button>
      </div>
    </form>
  )
}

// ─── EditSopModal ─────────────────────────────────────────────────────────────
function EditSopModal({ sop, onClose, onDone }) {
  const [loading, setLoading] = useState(false)

  const initial = {
    title:        sop.title ?? '',
    description:  sop.description ?? '',
    category:     sop.category ?? 'other',
    version:      sop.version ?? '1.0',
    skill_domain: sop.skill_domain ?? '',
    steps:        (sop.steps ?? []).map((s, i) => ({
      step_num:         s.step_num ?? i + 1,
      what:             s.what ?? '',
      how:              s.how ?? '',
      standard:         s.standard ?? '',
      duration_minutes: s.duration_minutes ?? 5,
      tips:             s.tips ?? '',
    })),
  }

  async function handleSave(form) {
    setLoading(true)
    try {
      await sopApi.update(sop.id, { ...form, steps: form.steps.map(s => ({ ...s, how: s.how || ' ', standard: s.standard || ' ' })) })
      toast.success('Đã cập nhật SOP!')
      onDone()
    } catch (err) {
      toast.error(err?.response?.data?.detail ?? 'Cập nhật thất bại.')
    } finally { setLoading(false) }
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-start justify-center p-3 sm:p-4 md:p-5 overflow-y-auto"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}>
      <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm sm:max-w-md md:max-w-lg lg:max-w-2xl shadow-2xl my-8"
        onClick={e => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Edit2 size={14} className="text-violet-400 shrink-0" /> Chỉnh sửa SOP
          </h3>
          <button onClick={onClose} className={ICON_BTN}><X size={16} /></button>
        </div>
        <SopForm initial={initial} onSave={handleSave} onCancel={onClose} loading={loading} />
      </motion.div>
    </div>
  )
}

// ─── AssignModal ──────────────────────────────────────────────────────────────
function AssignModal({ sop, onClose, onDone }) {
  const [users, setUsers]           = useState([])
  const [loadingUsers, setLUsers]   = useState(true)
  const [selectedIds, setSelected]  = useState([])
  const [dueHours, setDueHours]     = useState(48)
  const [submitting, setSubmitting] = useState(false)
  const [search, setSearch]         = useState('')

  useEffect(() => {
    adminApi.listUsers().then(r => {
      setUsers(unwrapList(r?.data))
    }).catch(() => setUsers([])).finally(() => setLUsers(false))
  }, [])

  function toggleUser(id) {
    setSelected(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id])
  }

  async function submit(e) {
    e.preventDefault()
    if (!selectedIds.length) return toast.error('Chọn ít nhất một nhân viên.')
    setSubmitting(true)
    try {
      const res = await sopApi.assign(sop.id, { user_ids: selectedIds, due_hours: dueHours })
      const assigned = res?.data?.assigned_to ?? selectedIds
      toast.success(`Đã phân công cho ${assigned.length} nhân viên!`)
      onDone()
    } catch (err) {
      toast.error(err?.response?.data?.detail ?? 'Phân công thất bại.')
    } finally { setSubmitting(false) }
  }

  const filtered = users.filter(u =>
    !search || u.username?.toLowerCase().includes(search.toLowerCase()) ||
    u.full_name?.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="fixed inset-0 z-[9999] flex items-start justify-center p-3 sm:p-4 md:p-5 overflow-y-auto"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-md shadow-2xl my-8"
        onClick={e => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 sm:mb-4 md:mb-5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <UserCheck size={14} className="text-blue-400 shrink-0" /> Phân Công SOP
          </h3>
          <button onClick={onClose} className={ICON_BTN}><X size={16} /></button>
        </div>

        <div className="mb-3 sm:mb-4 md:mb-5 rounded-xl bg-blue-500/10 border border-blue-500/20 px-3 py-2">
          <div className="text-xs font-medium text-blue-300 break-words">{sop.title}</div>
          <div className="text-xs text-gray-500 mt-0.5">{(sop.steps ?? []).length} bước · phiên bản {sop.version ?? '1.0'}</div>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="text-xs text-gray-500 mb-1 block">Deadline (giờ kể từ bây giờ)</label>
            <Tooltip text="Nhân viên phải hoàn thành trong bao nhiêu giờ? Mặc định 48h." position="top" maxWidth={240} className="w-full">
              <input type="number" min={1} className={INPUT} value={dueHours}
                onChange={e => setDueHours(parseInt(e.target.value) || 48)}
                placeholder="48" />
            </Tooltip>
          </div>

          <div>
            <label className="text-xs text-gray-500 mb-1.5 flex items-center gap-1">
              Chọn nhân viên
              {selectedIds.length > 0 && <span className="text-violet-400">({selectedIds.length} đã chọn)</span>}
            </label>
            <Tooltip text="Tìm kiếm nhân viên theo tên hoặc username." position="top" maxWidth={220} className="w-full">
              <input className={INPUT + ' mb-2'} placeholder="Tìm nhân viên..." value={search}
                onChange={e => setSearch(e.target.value)} />
            </Tooltip>

            {loadingUsers ? (
              <div className="flex justify-center py-4"><Loader2 size={16} className="animate-spin text-gray-500" /></div>
            ) : (
              <div className="max-h-40 overflow-y-auto rounded-xl border border-gray-700 divide-y divide-gray-800">
                {filtered.length === 0 && (
                  <div className="py-3 text-center text-xs text-gray-600">Không tìm thấy nhân viên.</div>
                )}
                {filtered.map(u => (
                  <Tooltip key={u.id} text={`ID: ${u.id} · ${u.role ?? 'user'}`} position="left" maxWidth={160}>
                    <button type="button" onClick={() => toggleUser(u.id)}
                      className={cn('w-full flex items-center gap-3 px-3 py-2 hover:bg-gray-800 transition-colors text-left',
                        selectedIds.includes(u.id) ? 'bg-violet-500/10' : '')}>
                      <div className={cn('w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors',
                        selectedIds.includes(u.id) ? 'bg-violet-600 border-violet-600' : 'border-gray-600')}>
                        {selectedIds.includes(u.id) && <CheckCircle2 size={10} className="text-white" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-gray-200 truncate">{u.full_name ?? u.username}</div>
                        <div className="text-xs text-gray-600 truncate">@{u.username}</div>
                      </div>
                    </button>
                  </Tooltip>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-2 sm:gap-3 md:gap-4 pt-1">
            <Tooltip text="Phân công SOP cho những nhân viên đã chọn." position="top">
              <button type="submit" disabled={submitting || !selectedIds.length} className={`flex-1 ${BTN_PRIMARY}`}>
                {submitting ? <Loader2 size={14} className="animate-spin" /> : <UserCheck size={14} />}
                Phân công ({selectedIds.length})
              </button>
            </Tooltip>
            <button type="button" onClick={onClose} className={BTN_GHOST}>Huỷ</button>
          </div>
        </form>
      </motion.div>
    </div>
  )
}

// ─── CompleteModal ─────────────────────────────────────────────────────────────
function CompleteModal({ assignment, onClose, onDone }) {
  const [rating, setRating] = useState(3)
  const [notes, setNotes]   = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setLoading(true)
    try {
      await sopApi.complete(assignment.id, { self_rating: rating, notes: notes.trim() || null })
      toast.success('Hoàn thành SOP! Kỹ năng đã được cập nhật.')
      onDone()
    } catch (err) {
      toast.error(err?.response?.data?.detail ?? 'Hoàn thành thất bại.')
    } finally { setLoading(false) }
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-start justify-center p-3 sm:p-4 md:p-5 overflow-y-auto"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl my-8"
        onClick={e => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 sm:mb-4 md:mb-5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Award size={14} className="text-green-400 shrink-0" /> Hoàn thành SOP
          </h3>
          <button onClick={onClose} className={ICON_BTN}><X size={16} /></button>
        </div>

        <div className="mb-3 sm:mb-4 md:mb-5 rounded-xl bg-green-500/10 border border-green-500/20 px-3 py-2">
          <div className="text-xs font-medium text-green-300 break-words">{assignment.sop_title ?? `Assignment #${assignment.id}`}</div>
          {assignment.skill_domain && (
            <div className="text-xs text-gray-500 mt-0.5 flex items-start gap-1">
              <Zap size={9} className="shrink-0 mt-0.5" /> <span>Cập nhật kỹ năng: <span className="text-amber-400 break-words">{assignment.skill_domain}</span></span>
            </div>
          )}
        </div>

        <form onSubmit={submit} className="space-y-2 sm:space-y-3 md:space-y-4">
          <div>
            <label className="text-xs text-gray-400 mb-2 block font-medium">Tự đánh giá mức độ thực hiện</label>
            <Tooltip text="1 sao = khó khăn, 3 sao = ổn, 5 sao = xuất sắc. Điểm này ảnh hưởng đến điểm kỹ năng." maxWidth={260} position="top">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-800/60 border border-gray-700">
                <StarRating value={rating} onChange={setRating} />
                <span className="text-xs text-gray-400">
                  {rating === 1 ? 'Còn khó khăn' : rating === 2 ? 'Cần cải thiện' : rating === 3 ? 'Đạt yêu cầu' : rating === 4 ? 'Tốt' : 'Xuất sắc!'}
                </span>
              </div>
            </Tooltip>
          </div>
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Ghi chú (không bắt buộc)</label>
            <Tooltip text="Ghi lại những điều học được hoặc khó khăn gặp phải." position="top" maxWidth={240} className="w-full">
              <textarea className={INPUT + ' resize-none text-sm'} rows={3}
                placeholder="Những điều học được, khó khăn gặp phải..."
                value={notes} onChange={e => setNotes(e.target.value)} />
            </Tooltip>
          </div>
          <div className="flex gap-2 sm:gap-3 md:gap-4">
            <Tooltip text="Xác nhận hoàn thành và cập nhật điểm kỹ năng." position="top">
              <button type="submit" disabled={loading} className={`flex-1 ${BTN_PRIMARY}`}>
                {loading ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Xác nhận hoàn thành
              </button>
            </Tooltip>
            <button type="button" onClick={onClose} className={BTN_GHOST}>Huỷ</button>
          </div>
        </form>
      </motion.div>
    </div>
  )
}

// ─── SopCard ──────────────────────────────────────────────────────────────────
function SopCard({ sop, onDelete, onAssign, onEdit, isAdmin }) {
  const [expanded, setExpanded]     = useState(false)
  const [loading, setLoading]       = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)

  const steps        = asArray(sop.steps)
  const totalMinutes = steps.reduce((acc, s) => acc + (s.duration_minutes || 5), 0)

  async function doDelete() {
    setLoading(true)
    try {
      await sopApi.delete(sop.id)
      toast.success('Đã xóa SOP.')
      onDelete()
    } catch { toast.error('Xóa thất bại.') }
    finally { setLoading(false); setConfirmDel(false) }
  }

  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] overflow-hidden hover:border-white/[0.12] transition-colors">
      {/* Header */}
      <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/[0.02] text-left" onClick={() => setExpanded(p => !p)}>
        <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
          CATEGORY_CFG[sop.category]?.bg ?? 'bg-blue-500/10')}>
          <ClipboardList size={14} className={CATEGORY_CFG[sop.category]?.color ?? 'text-blue-400'} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
            <span className="text-xs font-semibold text-white/90 truncate min-w-0">{sop.title}</span>
            {!sop.is_active && (
            <span className="text-xs px-1.5 py-0.5 rounded bg-gray-700 text-gray-500 shrink-0">Không hoạt động</span>
            )}
          </div>
          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mt-0.5 flex-wrap">
            <CategoryBadge category={sop.category} />
            <span className="text-xs text-white/25">v{sop.version ?? '1.0'}</span>
            <span className="text-xs text-white/25 flex items-center gap-0.5">
              <BookOpen size={9} /> {sop.step_count ?? steps.length} bước
            </span>
            {totalMinutes > 0 && (
              <span className="text-xs text-white/25 flex items-center gap-0.5">
                <Clock size={9} /> ~{totalMinutes}ph
              </span>
            )}
          </div>
        </div>
        {expanded ? <ChevronUp size={14} className="text-white/30 shrink-0" /> : <ChevronDown size={14} className="text-white/30 shrink-0" />}
      </button>

      {/* Expanded */}
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4 space-y-3 border-t border-white/[0.05]">
              {sop.description && (
                <p className="text-xs text-white/45 pt-3 leading-relaxed max-w-prose">{sop.description}</p>
              )}

              {/* Steps */}
              {steps.length > 0 && (
                <div className="space-y-2 sm:space-y-3 md:space-y-4 pt-1">
                  <span className="text-xs font-semibold text-white/30 uppercase tracking-wider">Các bước</span>
                  {steps.map((step, i) => (
                    <div key={i} className="rounded-lg border border-white/[0.05] bg-white/[0.02] p-3 space-y-1.5">
                      <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
                        <span className="text-xs font-bold text-violet-400/70 bg-violet-500/10 rounded px-1.5 py-0.5 shrink-0 mt-0.5">
                          B{step.step_num ?? i + 1}
                        </span>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="text-xs font-medium text-white/80 break-words">{step.what}</div>
                          {step.how && step.how.trim() && step.how.trim() !== ' ' && (
                            <div className="text-xs text-white/45 leading-relaxed break-words">{step.how}</div>
                          )}
                          {step.standard && step.standard.trim() && step.standard.trim() !== ' ' && (
                            <div className="flex items-start gap-1 text-xs text-green-400/70">
                              <CheckCircle2 size={10} className="mt-0.5 shrink-0" />
                              <span className="break-words">Đạt khi: {step.standard}</span>
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4">
                            {step.duration_minutes > 0 && (
                              <span className="text-xs text-white/25 flex items-center gap-0.5">
                                <Clock size={9} /> {step.duration_minutes}ph
                              </span>
                            )}
                            {step.tips && (
                              <span className="text-xs text-amber-400/60 flex items-center gap-0.5 break-words min-w-0">
                                <Zap size={9} className="shrink-0" /> {step.tips}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {sop.skill_domain && (
                <div className="flex items-start gap-1.5 text-xs text-amber-400/70">
                  <Award size={10} className="shrink-0 mt-0.5" /> <span className="break-words">Rèn luyện kỹ năng: {sop.skill_domain}</span>
                </div>
              )}

              {/* Actions — chỉ admin mới được phân công/sửa/xóa (require_admin server-side) */}
              {isAdmin && (
                <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4 pt-1">
                  <Tooltip text="Phân công SOP này cho nhân viên để thực hiện." position="top" maxWidth={220}>
                    <button onClick={() => onAssign(sop)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 transition-colors">
                      <Users size={11} /> Phân công
                    </button>
                  </Tooltip>
                  <Tooltip text="Chỉnh sửa nội dung SOP này." position="top" maxWidth={180}>
                    <button onClick={() => onEdit(sop)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-violet-600/20 hover:bg-violet-600/40 text-violet-300 transition-colors">
                      <Edit2 size={11} /> Sửa
                    </button>
                  </Tooltip>
                  <Tooltip text="Xóa vĩnh viễn SOP này và tất cả phân công liên quan." position="top" maxWidth={220}>
                    <button onClick={() => setConfirmDel(true)} disabled={loading}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 transition-colors disabled:opacity-50">
                      {loading ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />} Xóa
                    </button>
                  </Tooltip>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmDel && (
          <ConfirmModal
            title="Xóa SOP này?"
            message={`"${sop.title}" và tất cả phân công liên quan sẽ bị xóa vĩnh viễn.`}
            onConfirm={doDelete} onCancel={() => setConfirmDel(false)} confirmLabel="Xóa" />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── AssignmentCard ───────────────────────────────────────────────────────────
function AssignmentCard({ assignment, isMyView, onRefresh }) {
  const [starting,    setStarting]    = useState(false)
  const [showComplete, setShowComplete] = useState(false)

  async function doStart() {
    setStarting(true)
    try {
      await sopApi.start(assignment.id)
      toast.success('Đã bắt đầu! Chúc bạn thực hiện tốt.')
      onRefresh()
    } catch (err) {
      toast.error(err?.response?.data?.detail ?? 'Thất bại.')
    } finally { setStarting(false) }
  }

  const status   = assignment.status ?? 'pending'
  const cfg      = STATUS_CFG[status] ?? STATUS_CFG.pending
  const steps    = asArray(assignment.sop_steps)
  const overdue  = status === 'overdue' || (assignment.due_at && new Date(assignment.due_at) < new Date() && status !== 'completed')

  function formatDate(iso) {
    if (!iso) return null
    const d = new Date(iso)
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  }

  return (
    <>
      <div className={cn('rounded-xl border bg-white/[0.03] overflow-hidden transition-colors',
        overdue && status !== 'completed' ? 'border-red-700/40' : 'border-white/[0.07]')}>
        <div className="px-4 py-3 flex items-start gap-2 sm:gap-3 md:gap-4">
          <div className={cn('w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5', cfg.bg)}>
            {status === 'pending'     && <Clock size={13} className={cfg.color} />}
            {status === 'in_progress' && <PlayCircle size={13} className={cfg.color} />}
            {status === 'completed'   && <CheckCircle2 size={13} className={cfg.color} />}
            {status === 'overdue'     && <AlertTriangle size={13} className={cfg.color} />}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4 flex-wrap">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white/85 break-words">{assignment.sop_title ?? `Assignment #${assignment.id}`}</div>
                {assignment.sop_category && <CategoryBadge category={assignment.sop_category} />}
              </div>
              <StatusBadge status={status} />
            </div>

            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-white/30">
              {!isMyView && assignment.assigned_to && (
                <span className="flex items-center gap-1"><Users size={9} /> ID {assignment.assigned_to}</span>
              )}
              {assignment.assigned_at && (
                <span className="flex items-center gap-1"><Calendar size={9} /> Giao: {formatDate(assignment.assigned_at)}</span>
              )}
              {assignment.due_at && (
                <span className={cn('flex items-center gap-1', overdue && status !== 'completed' ? 'text-red-400' : '')}>
                  <Clock size={9} /> Hạn: {formatDate(assignment.due_at)}
                </span>
              )}
              {assignment.completed_at && (
                <span className="flex items-center gap-1 text-green-400/60"><CheckCircle2 size={9} /> {formatDate(assignment.completed_at)}</span>
              )}
              {steps.length > 0 && (
                <span className="flex items-center gap-1"><BookOpen size={9} /> {steps.length} bước</span>
              )}
              {assignment.skill_domain && (
                <span className="flex items-center gap-1 text-amber-400/60 break-words min-w-0"><Award size={9} className="shrink-0" /> {assignment.skill_domain}</span>
              )}
            </div>

            {assignment.self_rating > 0 && (
              <div className="mt-1.5 flex items-center gap-1.5">
                <StarRating value={assignment.self_rating} readonly />
                {assignment.notes && <span className="text-xs text-white/35 truncate min-w-0">{assignment.notes}</span>}
              </div>
            )}
          </div>

          {/* Actions */}
          {isMyView && (
            <div className="flex flex-col gap-1.5 shrink-0">
              {(status === 'pending' || status === 'overdue') && (
                <Tooltip text="Bắt đầu thực hiện SOP này." position="left" maxWidth={180}>
                  <button onClick={doStart} disabled={starting}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-amber-600/20 hover:bg-amber-600/40 text-amber-300 transition-colors disabled:opacity-50">
                    {starting ? <Loader2 size={10} className="animate-spin" /> : <PlayCircle size={10} />} Bắt đầu
                  </button>
                </Tooltip>
              )}
              {status === 'in_progress' && (
                <Tooltip text="Đánh dấu hoàn thành và tự đánh giá mức độ." position="left" maxWidth={220}>
                  <button onClick={() => setShowComplete(true)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-green-600/20 hover:bg-green-600/40 text-green-300 transition-colors">
                    <CheckCircle2 size={10} /> Hoàn thành
                  </button>
                </Tooltip>
              )}
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showComplete && (
          <CompleteModal assignment={assignment} onClose={() => setShowComplete(false)}
            onDone={() => { setShowComplete(false); onRefresh() }} />
        )}
      </AnimatePresence>
    </>
  )
}

// ─── Stats Tab ────────────────────────────────────────────────────────────────
function StatsTab({ stats, sops }) {
  if (!stats) return (
    <div className="text-center py-12 text-white/25 text-sm">Đang tải thống kê...</div>
  )

  const metrics = [
    { label: 'Tổng SOP',        value: stats.total_sops ?? 0,     color: 'text-blue-400',   bg: 'bg-blue-500/10',   icon: ClipboardList },
    { label: 'Đang hoạt động',  value: stats.active_sops ?? 0,    color: 'text-green-400',  bg: 'bg-green-500/10',  icon: ToggleRight },
    { label: 'Tổng phân công',  value: stats.total_assign ?? 0,   color: 'text-violet-400', bg: 'bg-violet-500/10', icon: Users },
    { label: 'Đang chờ',        value: stats.pending ?? 0,        color: 'text-gray-400',   bg: 'bg-gray-500/10',   icon: Clock },
    { label: 'Đang làm',        value: stats.in_progress ?? 0,    color: 'text-amber-400',  bg: 'bg-amber-500/10',  icon: PlayCircle },
    { label: 'Hoàn thành',      value: stats.completed ?? 0,      color: 'text-green-400',  bg: 'bg-green-500/10',  icon: CheckCircle2 },
  ]

  const completionRate = stats.completion_rate ?? 0

  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      {/* Metrics grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3 md:gap-4">
        {metrics.map(m => {
          const Icon = m.icon
          return (
            <div key={m.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:p-4 md:p-5">
              <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center mb-2', m.bg)}>
                <Icon size={15} className={m.color} />
              </div>
              <div className={cn('text-xl sm:text-2xl font-bold', m.color)}>{m.value}</div>
              <div className="text-xs text-white/40 mt-0.5">{m.label}</div>
            </div>
          )
        })}
      </div>

      {/* Completion rate bar */}
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:p-4 md:p-5 space-y-2 sm:space-y-3 md:space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-white/60 flex items-center gap-1.5">
            <TrendingUp size={12} className="text-green-400" /> Tỷ lệ hoàn thành tổng
          </span>
          <span className="text-sm font-bold text-green-400">{completionRate}%</span>
        </div>
        <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
          <motion.div className="h-full bg-gradient-to-r from-green-600 to-emerald-500 rounded-full"
            initial={{ width: 0 }} animate={{ width: `${Math.min(completionRate, 100)}%` }}
            transition={{ duration: 0.8, ease: 'easeOut' }} />
        </div>
      </div>

      {/* Category breakdown */}
      {sops.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:p-4 md:p-5">
          <h4 className="text-xs font-semibold text-white/50 mb-3 flex items-center gap-1.5">
            <Tag size={11} /> Phân bố theo danh mục
          </h4>
          <div className="space-y-2 sm:space-y-3 md:space-y-4">
            {Object.entries(
              sops.reduce((acc, s) => {
                acc[s.category ?? 'other'] = (acc[s.category ?? 'other'] || 0) + 1
                return acc
              }, {})
            ).sort((a, b) => b[1] - a[1]).map(([cat, count]) => {
              const cfg = CATEGORY_CFG[cat] ?? CATEGORY_CFG.other
              const pct = Math.round(count / sops.length * 100)
              return (
                <div key={cat} className="flex items-center gap-2 sm:gap-3 md:gap-4">
                  <span className={cn('text-xs font-medium w-20 sm:w-28 shrink-0 truncate', cfg.color)}>{cfg.label}</span>
                  <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                    <motion.div className={cn('h-full rounded-full', cfg.bg.replace('/10', '/60'))}
                      initial={{ width: 0 }} animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.6 }} />
                  </div>
                  <span className="text-xs text-white/35 w-8 text-right">{count}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function SopPage() {
  const { user } = useAuth()
  const isAdmin  = ['admin', 'superadmin', 'manager'].includes(user?.role)

  const [sops,           setSops]          = useState([])
  const [myAssignments,  setMyAssign]      = useState([])
  const [allAssignments, setAllAssign]     = useState([])
  const [stats,          setStats]         = useState(null)
  const [loading,        setLoading]       = useState(false)
  const [tab,            setTab]           = useState('admin')
  const [showCreate,     setShowCreate]    = useState(false)
  const [assignTarget,   setAssignTarget]  = useState(null)
  const [editTarget,     setEditTarget]    = useState(null)
  const [createLoading,  setCreateLoading] = useState(false)

  // Filters
  const [catFilter,      setCatFilter]     = useState('')
  const [statusFilter,   setStatusFilter]  = useState('')
  const [searchQ,        setSearchQ]       = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      // "Tất cả phân công" và "Thống kê" là require_admin server-side — staff gọi sẽ
      // luôn 403, nên chỉ gọi khi isAdmin để tránh request thừa + trạng thái loading giả.
      const [ss, ma, aa, st] = await Promise.allSettled([
        sopApi.list({ active_only: false }),
        sopApi.myAssignments(),
        isAdmin ? sopApi.allAssignments() : Promise.resolve(null),
        isAdmin ? sopApi.stats() : Promise.resolve(null),
      ])
      if (ss.status === 'fulfilled') {
        const raw = ss.value?.data
        setSops(Array.isArray(raw) ? raw : (raw?.sops ?? []))
      }
      if (ma.status === 'fulfilled') {
        const raw = ma.value?.data
        setMyAssign(Array.isArray(raw) ? raw : (raw?.assignments ?? []))
      }
      if (isAdmin && aa.status === 'fulfilled') {
        const raw = aa.value?.data
        setAllAssign(Array.isArray(raw) ? raw : (raw?.assignments ?? []))
      }
      if (isAdmin && st.status === 'fulfilled') setStats(st.value?.data ?? null)
    } finally { setLoading(false) }
  }, [isAdmin])

  useEffect(() => { load() }, [load])

  const initialCreate = {
    title: '', description: '', category: 'other', version: '1.0', skill_domain: '', steps: [],
  }

  async function handleCreate(form) {
    setCreateLoading(true)
    try {
      const steps = form.steps.map(s => ({
        step_num:         s.step_num,
        what:             s.what.trim(),
        how:              s.how.trim() || ' ',
        standard:         s.standard.trim() || ' ',
        duration_minutes: s.duration_minutes || 5,
        tips:             s.tips?.trim() || null,
      }))
      await sopApi.create({ ...form, steps })
      toast.success('Đã tạo SOP thành công!')
      setShowCreate(false)
      load()
    } catch (err) {
      toast.error(err?.response?.data?.detail ?? 'Tạo SOP thất bại.')
    } finally { setCreateLoading(false) }
  }

  // Filtered lists
  const filteredSops = sops.filter(s => {
    if (catFilter && s.category !== catFilter) return false
    if (searchQ && !s.title?.toLowerCase().includes(searchQ.toLowerCase())) return false
    return true
  })

  const filteredMine = myAssignments.filter(a => {
    if (statusFilter && a.status !== statusFilter) return false
    return true
  })

  const filteredAll = allAssignments.filter(a => {
    if (statusFilter && a.status !== statusFilter) return false
    return true
  })

  // Tabs config — "Tất Cả" và "Thống Kê" đọc endpoint require_admin server-side, nên ẩn với staff
  const TABS = [
    { id: 'admin',  label: 'Quản Lý SOP',    icon: ClipboardList, count: sops.length,           tooltip: 'Xem, tạo, sửa và phân công SOP.' },
    { id: 'my',     label: 'Của Tôi',         icon: UserCheck,     count: myAssignments.length,  tooltip: 'Xem và thực hiện các SOP được giao cho bạn.' },
    ...(isAdmin ? [
      { id: 'all',    label: 'Tất Cả',          icon: Eye,           count: allAssignments.length, tooltip: 'Xem toàn bộ phân công trong hệ thống (admin).' },
      { id: 'stats',  label: 'Thống Kê',        icon: BarChart3,     count: null,                  tooltip: 'Dashboard thống kê tổng quan SOP.' },
    ] : []),
  ]

  return (
    <div className="flex flex-col h-full">
      {/* ── Header ── */}
      <div className="flex-shrink-0 px-4 sm:px-6 pt-6 pb-4 border-b border-white/[0.06]">
        <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3 md:gap-4 lg:gap-5">
          <div className="min-w-0">
            <h1 className="text-xl font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2 sm:gap-3 md:gap-4">
              <ClipboardList size={22} className="text-blue-400 shrink-0" /> <span className="truncate min-w-0">Quy Trình Chuẩn — SOP</span>
            </h1>
            <p className="text-xs text-white/40 mt-1 mobile-hide">Standard Operating Procedures · Quản lý · Phân công · Theo dõi</p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 md:gap-4 shrink-0">
            <Tooltip text="Làm mới dữ liệu từ máy chủ." position="bottom">
              <button onClick={load} disabled={loading} className={ICON_BTN}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
            {tab === 'admin' && isAdmin && (
              <Tooltip text="Tạo quy trình SOP mới với các bước chi tiết." position="bottom" maxWidth={220}>
                <button onClick={() => setShowCreate(p => !p)}
                  className={cn(BTN_PRIMARY, 'text-xs py-1.5 whitespace-nowrap')}>
                  <Plus size={13} /> Tạo SOP
                </button>
              </Tooltip>
            )}
          </div>
        </div>

        {/* Stats mini bar */}
        {stats && (
          <div className="mt-3 flex flex-wrap gap-2 sm:gap-3 md:gap-4">
            {[
              { label: `${stats.total_sops ?? sops.length} SOP`, color: 'text-blue-400' },
              { label: `${stats.in_progress ?? 0} đang làm`, color: 'text-amber-400' },
              { label: `${stats.completed ?? 0} hoàn thành`, color: 'text-green-400' },
              { label: `${stats.completion_rate ?? 0}% tỷ lệ`, color: 'text-violet-400' },
            ].map(s => (
              <span key={s.label} className={cn('text-xs font-medium px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.06]', s.color)}>
                {s.label}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-auto px-4 sm:px-6 py-4 space-y-2 sm:space-y-3 md:space-y-4">
        {/* ── Tabs ── */}
        <div className="flex gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 overflow-x-auto">
          {TABS.map(t => {
            const Icon  = t.icon
            const active = tab === t.id
            return (
              <Tooltip key={t.id} text={t.tooltip} position="bottom" maxWidth={220}>
                <button onClick={() => setTab(t.id)}
                  className={cn('flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-all shrink-0 whitespace-nowrap',
                    active ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/30' : 'text-white/50 hover:text-white/80 hover:bg-white/[0.04]')}>
                  <Icon size={12} />
                  {t.label}
                  {t.count !== null && (
                    <span className={cn('text-xs font-bold px-1.5 py-0.5 rounded-full',
                      active ? 'bg-white/20' : 'bg-white/10')}>
                      {t.count}
                    </span>
                  )}
                </button>
              </Tooltip>
            )
          })}
        </div>

        {/* ── Tab: Admin ── */}
        {tab === 'admin' && (
          <div className="space-y-3">
            {/* Create form */}
            <AnimatePresence>
              {showCreate && isAdmin && (
                <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                  className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2 sm:mb-4 md:mb-5">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
                      <Plus size={14} className="text-violet-400 shrink-0" /> Tạo SOP Mới
                    </h3>
                    <button onClick={() => setShowCreate(false)} className={ICON_BTN}><X size={15} /></button>
                  </div>
                  <SopForm initial={initialCreate} onSave={handleCreate} onCancel={() => setShowCreate(false)} loading={createLoading} />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Filters */}
            <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4 items-center">
              <Tooltip text="Tìm kiếm SOP theo tên." position="bottom" maxWidth={180} className="w-full sm:w-auto">
                <div className="relative w-full sm:w-44">
                  <Filter size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input className="pl-7 pr-3 py-1.5 bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 w-full"
                    placeholder="Tìm SOP..." value={searchQ} onChange={e => setSearchQ(e.target.value)} />
                </div>
              </Tooltip>
              <Tooltip text="Lọc theo danh mục công việc." position="bottom" maxWidth={200} className="w-full sm:w-auto">
                <select className="w-full sm:w-auto px-2.5 py-1.5 bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 focus:outline-none focus:border-violet-500/50"
                  value={catFilter} onChange={e => setCatFilter(e.target.value)}>
                  <option value="">Tất cả danh mục</option>
                  {Object.entries(CATEGORY_CFG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </Tooltip>
              {(searchQ || catFilter) && (
                <Tooltip text="Xóa bộ lọc." position="bottom">
                  <button onClick={() => { setSearchQ(''); setCatFilter('') }}
                    className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-gray-500 hover:text-white border border-gray-700 hover:bg-gray-800 transition-colors">
                    <X size={10} /> Xóa lọc
                  </button>
                </Tooltip>
              )}
            </div>

            {/* SOP list */}
            {loading ? (
              <div className="flex justify-center py-12"><Loader2 size={22} className="animate-spin text-white/25" /></div>
            ) : filteredSops.length === 0 ? (
              <div className="text-center py-10 text-white/25 text-sm rounded-xl border border-dashed border-white/[0.07]">
                {searchQ || catFilter ? 'Không tìm thấy SOP phù hợp.' : 'Chưa có SOP nào. Nhấn "Tạo SOP" để bắt đầu.'}
              </div>
            ) : (
              <div className="space-y-2 sm:space-y-3 md:space-y-4">
                {filteredSops.map(s => (
                  <SopCard key={s.id} sop={s} onDelete={load} onAssign={setAssignTarget}
                    onEdit={setEditTarget} isAdmin={isAdmin} />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Tab: Của Tôi ── */}
        {tab === 'my' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
              <Tooltip text="Lọc theo trạng thái thực hiện." position="bottom" maxWidth={200} className="w-full sm:w-auto">
                <select className="w-full sm:w-auto px-2.5 py-1.5 bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 focus:outline-none focus:border-violet-500/50"
                  value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                  <option value="">Tất cả trạng thái</option>
                  {Object.entries(STATUS_CFG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </Tooltip>
            </div>

            {loading ? (
              <div className="flex justify-center py-12"><Loader2 size={22} className="animate-spin text-white/25" /></div>
            ) : filteredMine.length === 0 ? (
              <div className="text-center py-10 text-white/25 text-sm rounded-xl border border-dashed border-white/[0.07]">
                {statusFilter ? 'Không có phân công với trạng thái này.' : 'Bạn chưa được giao SOP nào.'}
              </div>
            ) : (
              <div className="space-y-2 sm:space-y-3 md:space-y-4">
                {filteredMine.map(a => (
                  <AssignmentCard key={a.id} assignment={a} isMyView={true} onRefresh={load} />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Tab: Tất Cả ── */}
        {tab === 'all' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
              <Tooltip text="Lọc tất cả phân công theo trạng thái." position="bottom" maxWidth={200} className="w-full sm:w-auto">
                <select className="w-full sm:w-auto px-2.5 py-1.5 bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 focus:outline-none focus:border-violet-500/50"
                  value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                  <option value="">Tất cả trạng thái</option>
                  {Object.entries(STATUS_CFG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </Tooltip>
            </div>

            {loading ? (
              <div className="flex justify-center py-12"><Loader2 size={22} className="animate-spin text-white/25" /></div>
            ) : filteredAll.length === 0 ? (
              <div className="text-center py-10 text-white/25 text-sm rounded-xl border border-dashed border-white/[0.07]">
                {statusFilter ? 'Không có phân công với trạng thái này.' : 'Chưa có phân công nào trong hệ thống.'}
              </div>
            ) : (
              <div className="space-y-2 sm:space-y-3 md:space-y-4">
                {filteredAll.map(a => (
                  <AssignmentCard key={a.id} assignment={a} isMyView={false} onRefresh={load} />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Tab: Stats ── */}
        {tab === 'stats' && <StatsTab stats={stats} sops={sops} />}
      </div>

      {/* ── Modals ── */}
      <AnimatePresence>
        {assignTarget && (
          <AssignModal sop={assignTarget} onClose={() => setAssignTarget(null)}
            onDone={() => { setAssignTarget(null); load() }} />
        )}
        {editTarget && (
          <EditSopModal sop={editTarget} onClose={() => setEditTarget(null)}
            onDone={() => { setEditTarget(null); load() }} />
        )}
      </AnimatePresence>
    </div>
  )
}



