/**
 * Power Map — Chính Trị / Quyền Lực / Giai Cấp (Module 19)
 *
 * "Kỹ thuật có thể copy. Công thức có thể học.
 *  Triết lý chính trị và quyền lực được thể hiện nhất quán — không thể copy.
 *  Vì nó là DNA của chính mày."
 *
 * 3 tầng:
 *   Tầng 1 — Vũ trụ:   4 cấp quyền lực · Hệ thống giai cấp · Loại xung đột
 *   Tầng 2 — Công ty:   4 tầng tổ chức + 4 luật chính trị nội bộ
 *   Tầng 3 — Giao thoa: Triết lý Founder → Universe expression → Content angle (DNA)
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Swords, Crown, Layers, Brain, Zap, Save, Loader2,
  RefreshCw, X, PlusCircle, Trash2, Shield, TrendingUp,
  AlertTriangle, BookOpen, Sparkles, Scale, Info, CheckCircle,
  ArrowRight, Edit3, Lightbulb, Target, Compass, Star,
  ChevronDown, ChevronUp,
} from 'lucide-react'
import { powerMapApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { asArray, asString } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, TEXTAREA, SELECT, BTN_PRIMARY, BTN_GHOST, ICON_BTN, CARD } from '@/lib/uiTokens'

// ─── Conflict Config ──────────────────────────────────────────────────────────
const CONFLICT_CONFIG = {
  vertical:   { label: 'Xung đột dọc',     icon: TrendingUp, color: 'text-blue-400',   bg: 'bg-blue-500/10',   border: 'border-blue-500/30',   desc: 'Giai cấp thấp vs cao — bản năng công bằng bùng nổ' },
  horizontal: { label: 'Xung đột ngang',   icon: Scale,      color: 'text-amber-400',  bg: 'bg-amber-500/10',  border: 'border-amber-500/30',  desc: '2 thế lực ngang sức — khán giả chia phe, comment bùng nổ' },
  internal:   { label: 'Xung đột nội tâm', icon: Brain,      color: 'text-rose-400',   bg: 'bg-rose-500/10',   border: 'border-rose-500/30',   desc: 'Quyền lực vs lương tâm — emotional investment sâu nhất' },
  multi:      { label: 'Đa tuyến',         icon: Layers,     color: 'text-violet-400', bg: 'bg-violet-500/10', border: 'border-violet-500/30', desc: 'Nhiều loại đồng thời — khán giả nâng cao, theory-crafting' },
}

const MOBILITY_OPTIONS = [
  { value: 'easy',       label: 'Dễ di chuyển',   desc: 'Transformation arc — ai cũng có cơ hội lên' },
  { value: 'hard',       label: 'Cực kỳ khó',      desc: 'Underdog arc — mỗi bước tiến là chiến thắng lớn' },
  { value: 'impossible', label: 'Bất khả thi',     desc: 'Rebellion arc — chống lại cả hệ thống' },
]

const ARC_STAGES = [
  { value: 'khai_sinh',  label: 'Khai Sinh',  emoji: '🌱' },
  { value: 'sa_nga',     label: 'Sa Ngã',     emoji: '🔥' },
  { value: 'dong_hoang', label: 'Đồng Hoang', emoji: '🏜' },
  { value: 'phuc_sinh',  label: 'Phục Sinh',  emoji: '⚡' },
  { value: 'cuc_thinh',  label: 'Vương Quốc', emoji: '👑' },
  { value: 'khai_huyen', label: 'Khải Huyền', emoji: '🌌' },
]

const MAIN_TABS = [
  { id: 'universe',  label: 'Tầng 1', sub: 'Vũ Trụ',    icon: Crown,  color: 'text-amber-400',  activeBorder: 'border-amber-500',  activeBg: 'bg-amber-500/10'  },
  { id: 'company',   label: 'Tầng 2', sub: 'Công Ty',   icon: Shield, color: 'text-blue-400',   activeBorder: 'border-blue-500',   activeBg: 'bg-blue-500/10'   },
  { id: 'giao_thoa', label: 'Tầng 3', sub: 'Giao Thoa', icon: Brain,  color: 'text-violet-400', activeBorder: 'border-violet-500', activeBg: 'bg-violet-500/10' },
]

const UNIVERSE_SUBTABS = [
  { id: 'hierarchy', label: 'Cấu trúc quyền lực', icon: Crown   },
  { id: 'class',     label: 'Hệ thống giai cấp',  icon: Layers  },
  { id: 'conflict',  label: 'Xung đột hiện tại',   icon: Swords  },
]

// ─── Tooltip ──────────────────────────────────────────────────────────────────
// Render qua portal ra <body> với position:fixed để không bị overflow-hidden /
// transform (framer-motion) của container cha cắt — tooltip luôn hiện trọn.

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div
      className='fixed inset-0 z-[9999] flex items-center justify-center p-4'
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className='bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl'
        onClick={e => e.stopPropagation()}
      >
        <div className='flex flex-col items-center gap-3 mb-2 sm:mb-3 md:mb-4'>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className='text-sm font-semibold text-white text-center'>{title}</h3>
          <p className='text-xs text-gray-500 text-center leading-relaxed'>{message}</p>
        </div>
        <div className='flex gap-2 sm:gap-3 md:gap-4'>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Field Label Helper ───────────────────────────────────────────────────────
function FieldLabel({ label, tooltip, hint }) {
  return (
    <div className='flex items-center gap-1.5 mb-1.5'>
      <span className='text-xs font-medium text-gray-300'>{label}</span>
      {hint && <span className='text-[10px] text-gray-600'>{hint}</span>}
      {tooltip && (
        <Tooltip text={tooltip} position='right' maxWidth={260}>
          <Info size={11} className='text-gray-600 cursor-help flex-shrink-0' />
        </Tooltip>
      )}
    </div>
  )
}

// ─── Confidence Bar ───────────────────────────────────────────────────────────
function ConfidenceBar({ score = 0 }) {
  const { gradientClass, label } =
    score >= 70 ? { gradientClass: 'from-amber-500 to-yellow-400', label: 'Vũ trụ chính trị đầy đủ — Agent thiết kế xung đột chính xác nhất' } :
    score >= 40 ? { gradientClass: 'from-blue-500 to-cyan-500',    label: 'Cơ bản — Agent có thể dùng, thiếu sắc thái sâu' } :
    score >= 10 ? { gradientClass: 'from-violet-500 to-purple-500', label: 'Mới bắt đầu — thêm xung đột và triết lý để đủ mạnh' } :
                  { gradientClass: 'from-gray-700 to-gray-600',     label: 'Chưa có cấu trúc — Agent dùng template xung đột mặc định' }
  return (
    <div className='space-y-2 sm:space-y-3 md:space-y-4'>
      <div className='flex items-center justify-between'>
        <div className='flex items-center gap-2'>
          <span className='text-xs font-medium text-gray-400'>Độ hoàn thiện Power Map</span>
          <Tooltip text='Điểm hoàn thiện tổng 100đ: cấu trúc quyền lực (20đ) + giai cấp (15đ) + xung đột (20đ) + luật (10đ) + triết lý (35đ). Đạt ≥40đ để Agent sử dụng.' position='right' maxWidth={280}>
            <Info size={12} className='text-gray-600 cursor-help' />
          </Tooltip>
        </div>
        <div className='flex items-center gap-2'>
          <span className='text-sm font-bold text-white'>{score}<span className='text-gray-500 text-xs font-normal'>/100</span></span>
          {score >= 40 && (
            <span className='text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'>Đủ để Agent dùng</span>
          )}
        </div>
      </div>
      <div className='w-full h-2.5 rounded-full bg-gray-800 overflow-hidden'>
        <motion.div
          className={`h-full rounded-full bg-gradient-to-r ${gradientClass}`}
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
      </div>
      <p className='text-[11px] text-gray-500'>{label}</p>
    </div>
  )
}

// ─── Tag Input ────────────────────────────────────────────────────────────────
function TagInput({ value = [], onChange, placeholder }) {
  const [input, setInput] = useState('')
  function add(e) {
    if ((e.key === 'Enter' || e.key === ',') && input.trim()) {
      e.preventDefault()
      const t = input.trim().replace(/,$/, '')
      if (t && !value.includes(t)) onChange([...value, t])
      setInput('')
    }
  }
  return (
    <div className='flex flex-wrap gap-1.5 p-2 rounded-xl border border-gray-700 bg-gray-950 min-h-[44px] focus-within:border-violet-500/50 transition-colors'>
      {value.map(tag => (
        <span key={tag} className='flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-violet-500/15 text-xs text-violet-300 border border-violet-500/20 max-w-full break-words'>
          {tag}
          <Tooltip text='Xoá luật này.' position='top' maxWidth={120}>
            <button onClick={() => onChange(value.filter(t => t !== tag))} className='text-violet-400/50 hover:text-red-400 transition-colors p-1.5 -m-1 rounded-lg'>
              <X size={10} />
            </button>
          </Tooltip>
        </span>
      ))}
      <input
        className='flex-1 min-w-[120px] bg-transparent outline-none text-sm text-gray-200 placeholder-gray-600'
        value={input}
        onChange={e => setInput(e.target.value)}
        onKeyDown={add}
        placeholder={value.length === 0 ? placeholder : '+ thêm, Enter để xác nhận'}
      />
    </div>
  )
}

// ─── Info Banner ──────────────────────────────────────────────────────────────
function InfoBanner({ icon: Icon, color, bgColor, borderColor, text }) {
  return (
    <div className={`flex items-start gap-2 sm:gap-3 md:gap-4 p-3 rounded-xl ${bgColor} border ${borderColor}`}>
      <Icon size={13} className={`${color} flex-shrink-0 mt-0.5`} />
      <p className='text-[11px] leading-relaxed' style={{ color: 'rgba(255,255,255,0.55)' }}>{text}</p>
    </div>
  )
}

// ─── Power Hierarchy Editor ───────────────────────────────────────────────────

function PowerHierarchyEditor({ data, onChange }) {
  const TIERS = [
    { key: 'power_absolute',  emoji: '🔱', label: 'Tầng Tuyệt Đối',  hint: 'Vô hình — không ai thấy mặt, chỉ cảm nhận qua hậu quả',       color: 'border-amber-500/30 bg-amber-500/[0.04]', tooltip: 'Thực thể/lực lượng có quyền lực tối cao — không hiện diện trực tiếp nhưng mọi thứ đều bị ảnh hưởng. Ví dụ: Hội đồng bóng tối, Prophecy, Thần linh ẩn danh.' },
    { key: 'power_indirect',  emoji: '🏛', label: 'Tầng Gián Tiếp',  hint: 'Hội đồng — quyền lực thật nhưng bị ràng buộc bởi luật',        color: 'border-blue-500/30 bg-blue-500/[0.04]',   tooltip: 'Có quyền lực hợp pháp nhưng bị giới hạn bởi quy tắc. Ví dụ: Hội đồng nguyên lão, Quốc hội. Họ "thấy" và "biết" nhưng không thể hành động tùy tiện.' },
    { key: 'power_executive', emoji: '⚔️', label: 'Tầng Thực Thi',   hint: 'Tướng lĩnh — quyền lực hữu hình, thi hành lệnh hàng ngày',    color: 'border-rose-500/30 bg-rose-500/[0.04]',   tooltip: 'Những người thực thi quyền lực trực tiếp — mặt người người thấy. Ví dụ: Đội quân, Cảnh sát, Trưởng phòng. Có quyền hữu hình nhưng chịu rủi ro nhiều nhất.' },
    { key: 'power_commons',   emoji: '👥', label: 'Tầng Đại Chúng',  hint: 'Không có quyền nhưng có sức mạnh số đông — nguy hiểm khi đoàn kết', color: 'border-green-500/30 bg-green-500/[0.04]',  tooltip: 'Quần chúng — không có quyền cá nhân nhưng khi đoàn kết có thể lật đổ hệ thống. Đây là tầng khán giả tự nhận mình thuộc về.' },
  ]

  function setTierField(tierKey, field, val) {
    const current = data[tierKey] || {}
    onChange({ ...data, [tierKey]: { ...current, [field]: val } })
  }

  return (
    <div className='space-y-2 sm:space-y-3 md:space-y-4'>
      <InfoBanner
        icon={Info} color='text-amber-400' bgColor='bg-amber-500/5' borderColor='border-amber-500/20'
        text='4 tầng quyền lực tạo ra drama tự nhiên — mỗi tầng có mục tiêu riêng và xung đột với tầng khác. AI Agent dùng cấu trúc này để đặt nhân vật đúng vị thế xã hội.'
      />
      {TIERS.map(tier => {
        const val = data[tier.key] || {}
        const filled = !!(val.entity_name || val.description)
        return (
          <div key={tier.key} className={`rounded-xl border p-3 sm:p-4 md:p-5 space-y-3 ${tier.color}`}>
            <div className='flex items-start gap-2'>
              <span className='text-xl leading-none mt-0.5'>{tier.emoji}</span>
              <div className='flex-1'>
                <div className='flex items-center gap-2'>
                  <span className='text-xs font-semibold text-white'>{tier.label}</span>
                  {filled && <CheckCircle size={11} className='text-emerald-400' />}
                  <Tooltip text={tier.tooltip} position='right' maxWidth={300}>
                    <Info size={11} className='text-gray-600 cursor-help' />
                  </Tooltip>
                </div>
                <p className='text-[10px] text-gray-500 mt-0.5'>{tier.hint}</p>
              </div>
            </div>
            <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4'>
              <div>
                <FieldLabel label='Tên thực thể' tooltip='Tên cụ thể trong Vũ trụ — ví dụ: "Hội Đồng 7", "Liên Minh Ngầm", "Ban Quản Trị Bí Mật"' />
                <input className={INPUT} value={val.entity_name || ''} onChange={e => setTierField(tier.key, 'entity_name', e.target.value)} placeholder='Hội Đồng 7 Ngọn Lửa...' />
              </div>
              <div>
                <FieldLabel label='Label ngắn' tooltip='Nhãn ngắn để nhận biết nhanh — dùng trong script. Ví dụ: "The Council", "The Elites"' />
                <input className={INPUT} value={val.label || ''} onChange={e => setTierField(tier.key, 'label', e.target.value)} placeholder='The Council...' />
              </div>
            </div>
            <div>
              <FieldLabel label='Mô tả chi tiết' tooltip='Họ là ai, quyền lực đến từ đâu, mục tiêu, ai biết/không biết về họ, cách duy trì quyền lực.' />
              <textarea className={`${TEXTAREA} h-16`} value={val.description || ''} onChange={e => setTierField(tier.key, 'description', e.target.value)} placeholder='Mô tả đầy đủ về tầng quyền lực này...' />
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ─── Class System Editor ──────────────────────────────────────────────────────
function ClassSystemEditor({ data, onChange }) {
  const classes = data.class_definitions || []
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState(null)

  function addClass() {
    onChange({ ...data, class_definitions: [...classes, { level: classes.length + 1, name: '', description: '', symbol: '' }] })
  }
  function updateClass(idx, field, val) {
    onChange({ ...data, class_definitions: classes.map((c, i) => i === idx ? { ...c, [field]: val } : c) })
  }
  function removeClass(idx) {
    onChange({ ...data, class_definitions: classes.filter((_, i) => i !== idx) })
    setConfirmDeleteIdx(null)
  }

  return (
    <div className='space-y-2 sm:space-y-3 md:space-y-4'>
      <InfoBanner
        icon={Layers} color='text-blue-400' bgColor='bg-blue-500/5' borderColor='border-blue-500/20'
        text='Hệ thống giai cấp quyết định khả năng di chuyển xã hội — nền tảng của mọi character arc. Khán giả luôn về phe kẻ yếu muốn vươn lên.'
      />
      <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4 lg:gap-5'>
        <div>
          <FieldLabel label='Số tầng giai cấp' hint='2-10' tooltip='3-5 tầng là tối ưu cho drama — đủ phức tạp mà không loãng xung đột.' />
          <input type='number' min={2} max={10} className={INPUT} value={data.class_count || 5} onChange={e => onChange({ ...data, class_count: Math.min(10, Math.max(2, Number(e.target.value))) })} />
        </div>
        <div>
          <FieldLabel label='Khả năng di chuyển giai cấp' tooltip='Dễ → transformation arc · Khó → underdog arc · Bất khả thi → rebellion arc. Chọn theo triết lý Founder.' />
          <select className={SELECT} value={data.class_mobility || 'hard'} onChange={e => onChange({ ...data, class_mobility: e.target.value })}>
            {MOBILITY_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label} — {opt.desc}</option>)}
          </select>
        </div>
      </div>
      <div>
        <FieldLabel label='Ký hiệu nhận biết giai cấp' hint='màu sắc, vật phẩm, ngôn ngữ' tooltip='Cách khán giả nhận ra giai cấp qua hình ảnh — không cần giải thích bằng lời. Ví dụ: tầng cao mặc trắng / tầng thấp đeo vòng sắt.' />
        <textarea className={`${TEXTAREA} h-16`} value={data.class_symbols?.description || ''} onChange={e => onChange({ ...data, class_symbols: { description: e.target.value } })} placeholder='Tầng cao đội mũ vàng, đi vùng ánh sáng / Tầng thấp đeo vòng sắt...' />
      </div>
      <div className='space-y-3'>
        <div className='flex items-center justify-between'>
          <FieldLabel label='Định nghĩa từng giai cấp' tooltip='Ai thuộc, sống thế nào, quyền lợi và giới hạn. Agent dùng để đặt nhân vật đúng vị trí.' />
          <Tooltip text='Thêm tầng giai cấp mới. Khuyến nghị 3-5 tầng.' position='left' maxWidth={200}>
            <button onClick={addClass} className={BTN_GHOST + ' text-xs py-1.5'}><PlusCircle size={12} /> Thêm giai cấp</button>
          </Tooltip>
        </div>
        {classes.length === 0 && (
          <div className='text-center py-8 border-2 border-dashed border-gray-800 rounded-xl text-gray-600'>
            <Layers size={24} className='mx-auto mb-2 opacity-40' />
            <p className='text-xs'>Chưa có giai cấp. Nhấn "Thêm giai cấp" hoặc dùng Generate AI.</p>
          </div>
        )}
        {classes.map((cls, idx) => (
          <div key={idx} className='rounded-xl border border-gray-800 bg-gray-900/60 p-3 space-y-3'>
            <div className='flex flex-col sm:flex-row sm:items-center gap-2'>
              <div className='flex sm:hidden items-center justify-between'>
                <span className='text-[10px] font-bold text-gray-500 bg-gray-800 px-2 py-0.5 rounded-lg'>GC {idx+1}</span>
                <Tooltip text='Xoá giai cấp này. Có hiệu lực sau khi Lưu.' position='left' maxWidth={200}>
                  <button onClick={() => setConfirmDeleteIdx(idx)} className={ICON_BTN + ' text-red-400/50 hover:text-red-400'}><Trash2 size={13} /></button>
                </Tooltip>
              </div>
              <span className='hidden sm:inline text-[10px] font-bold text-gray-500 bg-gray-800 px-2 py-0.5 rounded-lg flex-shrink-0'>GC {idx+1}</span>
              <div className='grid grid-cols-1 sm:grid-cols-[1fr_90px_60px] gap-2 sm:gap-3 md:gap-4 lg:gap-5 flex-1 min-w-0'>
                <div>
                  <FieldLabel label='Tên giai cấp' />
                  <input className={INPUT} value={cls.name || ''} onChange={e => updateClass(idx, 'name', e.target.value)} placeholder='Tầng Quý Tộc...' />
                </div>
                <div>
                  <FieldLabel label='Ký hiệu' tooltip='Biểu tượng nhận dạng — emoji hoặc từ ngắn.' />
                  <input className={INPUT} value={cls.symbol || ''} onChange={e => updateClass(idx, 'symbol', e.target.value)} placeholder='👑 Vàng' />
                </div>
                <div>
                  <FieldLabel label='Cấp' tooltip='1 = cao nhất.' />
                  <input type='number' min={1} max={10} className={INPUT + ' text-center'} value={cls.level || idx+1} onChange={e => updateClass(idx, 'level', Number(e.target.value))} />
                </div>
              </div>
              <Tooltip text='Xoá giai cấp này. Có hiệu lực sau khi Lưu.' position='left' maxWidth={200}>
                <button onClick={() => setConfirmDeleteIdx(idx)} className={ICON_BTN + ' hidden sm:inline-flex text-red-400/50 hover:text-red-400 sm:mt-5 flex-shrink-0'}><Trash2 size={13} /></button>
              </Tooltip>
            </div>
            <div>
              <FieldLabel label='Mô tả giai cấp' tooltip='Ai thuộc tầng này, sống thế nào, quyền lợi và giới hạn trong xã hội.' />
              <textarea className={`${TEXTAREA} h-14`} value={cls.description || ''} onChange={e => updateClass(idx, 'description', e.target.value)} placeholder='Mô tả giai cấp này — ai thuộc, quyền lợi gì, giới hạn nào...' />
            </div>
          </div>
        ))}
      </div>
      <AnimatePresence>
        {confirmDeleteIdx !== null && (
          <ConfirmModal
            title='Xoá giai cấp này?'
            message={`Giai cấp "${classes[confirmDeleteIdx]?.name || `#${confirmDeleteIdx+1}`}" sẽ bị xoá. Có hiệu lực sau khi nhấn Lưu.`}
            onConfirm={() => removeClass(confirmDeleteIdx)}
            onCancel={() => setConfirmDeleteIdx(null)}
            confirmLabel='Xoá giai cấp'
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Conflict Editor ──────────────────────────────────────────────────────────
function ConflictEditor({ data, onChange, conflictDynamics }) {
  function set(key, val) { onChange({ ...data, [key]: val }) }
  const ct  = data.conflict_type || 'horizontal'
  const cfg = CONFLICT_CONFIG[ct] || CONFLICT_CONFIG.horizontal
  const dynamics = (conflictDynamics || {})[ct]

  return (
    <div className='space-y-2 sm:space-y-3 md:space-y-4'>
      <InfoBanner
        icon={Swords} color='text-rose-400' bgColor='bg-rose-500/5' borderColor='border-rose-500/20'
        text='Loại xung đột quyết định kiểu engagement của khán giả và cách Agent thiết kế tension. Mỗi loại tạo ra phản ứng tâm lý khác nhau.'
      />
      <div>
        <FieldLabel label='Loại xung đột chủ đạo' tooltip='Chọn loại phù hợp nhất với triết lý Vũ trụ. Agent thiết kế dramatic tension dựa trên lựa chọn này.' />
        <div className='grid grid-cols-1 sm:grid-cols-2 gap-2'>
          {Object.entries(CONFLICT_CONFIG).map(([val, c]) => {
            const Icon = c.icon
            const active = ct === val
            return (
              <Tooltip key={val} text={c.desc} position='bottom' maxWidth={220} className="w-full h-full">
                <button
                  onClick={() => set('conflict_type', val)}
                  className={`w-full flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all ${active ? `${c.border} ${c.bg}` : 'border-gray-800 bg-gray-900/50 hover:bg-gray-900'}`}
                >
                  <Icon size={13} className={active ? c.color : 'text-gray-600'} />
                  <div className='flex-1 min-w-0'>
                    <div className={`text-xs font-medium ${active ? c.color : 'text-gray-400'}`}>{c.label}</div>
                    <div className='text-[10px] text-gray-600 mt-0.5 leading-snug line-clamp-2'>{c.desc}</div>
                  </div>
                  {active && <CheckCircle size={12} className={`${c.color} flex-shrink-0 mt-0.5`} />}
                </button>
              </Tooltip>
            )
          })}
        </div>
      </div>
      {dynamics && (
        <div className={`rounded-xl p-3 border ${cfg.border} ${cfg.bg} space-y-1.5`}>
          <div className='flex items-center gap-1.5 mb-1'>
            <Zap size={11} className={cfg.color} />
            <span className={`text-[11px] font-semibold ${cfg.color}`}>Content Strategy tự động</span>
          </div>
          <p className='text-[11px] text-gray-400'><span className='text-gray-600'>Khán giả:</span> {dynamics.audience_behavior}</p>
          <p className='text-[11px] text-gray-400'><span className='text-gray-600'>Strategy:</span> {dynamics.content_strategy}</p>
          <p className={`text-[11px] italic ${cfg.color}`}>Hook: {dynamics.hook_formula}</p>
        </div>
      )}
      <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4 lg:gap-5'>
        <div>
          <FieldLabel label='Phe A' tooltip='Phe bảo vệ trật tự hiện tại. Không cần hoàn toàn ác — hãy cho họ có điểm đúng để tạo moral ambiguity.' />
          <textarea className={`${TEXTAREA} h-20`} value={data.conflict_faction_a || ''} onChange={e => set('conflict_faction_a', e.target.value)} placeholder='Phe bảo thủ giữ trật tự cũ — họ có lý do...' />
        </div>
        <div>
          <FieldLabel label='Phe B' tooltip='Phe muốn thay đổi. Không cần hoàn toàn thiện — hãy cho họ có điểm sai để câu chuyện không trắng đen.' />
          <textarea className={`${TEXTAREA} h-20`} value={data.conflict_faction_b || ''} onChange={e => set('conflict_faction_b', e.target.value)} placeholder='Phe cải cách muốn thay đổi — nhưng phương pháp...' />
        </div>
      </div>
      <div>
        <FieldLabel label='Cân bằng quyền lực' hint='ví dụ: 60-40 nghiêng về phe A' tooltip='Tỷ lệ cân bằng hiện tại. Sự chênh lệch tạo tension: 50-50 = bình đẳng, 70-30 = rõ kẻ yếu.' />
        <input className={INPUT} value={data.conflict_balance || ''} onChange={e => set('conflict_balance', e.target.value)} placeholder='60-40 nghiêng về phe A — đang thay đổi' />
      </div>
      <div>
        <FieldLabel label='Stakes — điều gì đang bị đe dọa' tooltip='Phải đủ lớn để khán giả cảm thấy việc thua/thắng có ý nghĩa. Không phải "chiến thắng" mà là "quyền tồn tại", "tương lai".' />
        <textarea className={`${TEXTAREA} h-16`} value={data.conflict_stakes || ''} onChange={e => set('conflict_stakes', e.target.value)} placeholder='Quyền kiểm soát nguồn năng lượng / Sự tồn tại của cả tầng dưới...' />
      </div>
      <div>
        <FieldLabel label='Trigger — cái gì châm ngòi xung đột' tooltip='Sự kiện phá vỡ cân bằng quyền lực hiện tại — catalyst moment, điểm bắt đầu của câu chuyện.' />
        <textarea className={`${TEXTAREA} h-16`} value={data.conflict_trigger || ''} onChange={e => set('conflict_trigger', e.target.value)} placeholder='Sự xuất hiện của một nhân vật không thuộc bất kỳ phe nào...' />
      </div>
      <div>
        <FieldLabel label='Luật quyền lực trong Vũ trụ' hint='Enter để xác nhận từng luật' tooltip='Nguyên tắc bất thành văn — Agent đảm bảo mọi nhân vật hành động đúng theo các luật này, tạo tính nhất quán.' />
        <TagInput value={data.power_laws || []} onChange={v => set('power_laws', v)} placeholder='Kẻ nắm thông tin nắm quyền lực thực sự...' />
        {(data.power_laws || []).length === 0 && (
          <p className='text-[10px] text-gray-700 mt-1.5'>Gợi ý: "Kẻ im lặng nhiều nhất thường biết nhiều nhất" · "Quyền lực không biến mất, chỉ đổi tay"</p>
        )}
      </div>
    </div>
  )
}

// ─── Company Power Tab ────────────────────────────────────────────────────────
// ─── Tầng 3 — bảng Giao Thoa thật ────────────────────────────────────────────
// Endpoint /power/{id}/giao-thoa chấm điểm mức khớp giữa 4 luật công ty và các
// niềm tin Founder đã khai trong Vũ trụ. Trước đây tab "Giao Thoa" chỉ là form
// nhập niềm tin — kết quả đối chiếu chưa bao giờ được hiển thị.
function GiaoThoaPanel({ universeId, refreshKey }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!universeId) return
    let alive = true
    setLoading(true)
    powerMapApi.giaoThoa(universeId)
      .then(r => { if (alive) setData(r.data) })
      .catch(() => { if (alive) setData(null) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [universeId, refreshKey])

  if (loading) {
    return <div className='flex justify-center py-4'><Loader2 size={16} className='animate-spin text-white/30' /></div>
  }
  if (!data) return null

  const score = data.giao_thoa_score ?? 0
  const tone = score >= 75 ? 'text-emerald-400' : score >= 50 ? 'text-amber-400' : 'text-rose-400'
  const gaps = (data.mapping || []).filter(m => !m.is_aligned)

  return (
    <div className='rounded-xl border border-violet-500/20 bg-violet-500/5 p-4 space-y-3'>
      <div className='flex items-center justify-between gap-3'>
        <div className='min-w-0'>
          <div className='text-xs font-semibold text-white/90'>Độ giao thoa hiện tại</div>
          <div className='text-[10px] text-white/40 mt-0.5 break-words'>
            Bao nhiêu luật vận hành của công ty đã được phản chiếu vào triết lý Vũ trụ.
          </div>
        </div>
        <div className={`text-2xl font-bold shrink-0 ${tone}`}>{score}%</div>
      </div>

      <div className='h-1.5 rounded-full bg-white/[0.06] overflow-hidden'>
        <div className={`h-full rounded-full transition-all ${score >= 75 ? 'bg-emerald-500' : score >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}
          style={{ width: `${score}%` }} />
      </div>

      {data.philosophy_brand && (
        <div className='text-[10px] text-white/45 break-words'>
          <span className='text-white/30'>Thương hiệu triết lý: </span>{data.philosophy_brand}
        </div>
      )}

      {gaps.length === 0 ? (
        <div className='text-[10px] text-emerald-300/80'>Cả 4 luật đều đã có biểu hiện trong Vũ trụ.</div>
      ) : (
        <div className='space-y-1.5'>
          <div className='text-[10px] text-white/40 font-medium'>Còn thiếu ({gaps.length})</div>
          {gaps.map((m, i) => (
            <div key={i} className='text-[10px] text-white/55 break-words'>
              <span className='text-rose-400/80'>{m.company_law?.icon} {m.company_law?.name}</span>
              {' — '}{m.gap_note}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Mỗi dòng bảng xếp hạng: xem đã đủ tiêu chuẩn lên tầng chưa, và (Founder) xác nhận.
// Hai endpoint tier-check / promote có sẵn từ đầu nhưng chưa từng có nút nào gọi.
function LeaderboardRow({ row, rank, onChanged }) {
  const { user } = useAuth()
  const isFounder = user?.role === 'admin' || (user?.company_tier ?? 4) <= 1
  const [check, setCheck] = useState(null)
  const [checking, setChecking] = useState(false)
  const [promoting, setPromoting] = useState(false)

  async function runCheck() {
    setChecking(true)
    try {
      const r = await powerMapApi.tierCheck(row.user_id)
      setCheck(r.data)
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Không kiểm tra được điều kiện lên tầng')
    } finally { setChecking(false) }
  }

  async function promote() {
    setPromoting(true)
    try {
      const r = await powerMapApi.promoteUser(row.user_id)
      if (r.data?.success === false) toast.error(r.data.reason || 'Chưa đủ điều kiện')
      else { toast.success(`Đã nâng ${row.full_name || row.username} lên Tầng ${r.data?.new_tier ?? '?'}`); setCheck(null); onChanged?.() }
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Nâng tầng thất bại')
    } finally { setPromoting(false) }
  }

  const CHECK_LABEL = {
    min_trail_events: 'Số việc đã làm',
    min_win_rate:     'Tỷ lệ kết quả tốt',
    min_days_active:  'Số ngày hoạt động',
    required_actions: 'Loại việc bắt buộc',
  }

  return (
    <div className='rounded-lg bg-white/[0.02] px-2 py-1.5'>
      <div className='flex items-center gap-2 text-[11px]'>
        <span className='w-5 text-white/30 shrink-0'>#{rank}</span>
        <span className='flex-1 min-w-0 truncate text-white/80'>{row.full_name || row.username || `User ${row.user_id}`}</span>
        <span className='shrink-0 text-white/25'>Tầng {row.company_tier ?? 4}</span>
        {typeof row.win_rate === 'number' && (
          <span className={`shrink-0 ${row.win_rate >= 75 ? 'text-emerald-400' : row.win_rate >= 60 ? 'text-amber-400' : 'text-white/45'}`}>
            {row.win_rate}%
          </span>
        )}
        {typeof row.total_actions === 'number' && <span className='shrink-0 text-white/25'>· {row.total_actions} việc</span>}
        <button onClick={runCheck} disabled={checking}
          className='shrink-0 px-2 py-1 rounded-md text-[10px] bg-white/[0.06] hover:bg-white/[0.12] text-white/60 disabled:opacity-40 transition-colors'>
          {checking ? '…' : 'Kiểm tra tầng'}
        </button>
      </div>

      {check && (
        <div className='mt-1.5 pl-7 space-y-0.5'>
          <div className={`text-[10px] ${check.can_advance ? 'text-emerald-400' : 'text-white/45'}`}>
            {check.message}
          </div>
          {Object.entries(check.checks || {}).map(([key, c]) => (
            <div key={key} className='text-[10px] text-white/40 break-words'>
              <span className={c.passed ? 'text-emerald-400/70' : 'text-rose-400/70'}>{c.passed ? '✓' : '✗'}</span>{' '}
              {CHECK_LABEL[key] ?? key}:{' '}
              {key === 'required_actions'
                ? (c.missing?.length ? `còn thiếu ${c.missing.join(', ')}` : 'đủ')
                : `${c.actual} / ${c.required}`}
            </div>
          ))}
          {check.can_advance && isFounder && (
            <button onClick={promote} disabled={promoting}
              className='mt-1 px-2.5 py-1 rounded-md text-[10px] font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white transition-colors'>
              {promoting ? 'Đang nâng…' : `Xác nhận lên ${check.target_label}`}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Tầng 2 — bảng xếp hạng theo kết quả thật ────────────────────────────────
// LUẬT 2 "Quyền lực theo kết quả" có endpoint riêng tính win_rate từ Activity
// Trail, nhưng tab Công Ty trước giờ chỉ hiện 4 tầng tĩnh do người dùng tự gõ.
function CompanyLeaderboardPanel() {
  const [days, setDays] = useState(30)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)

  const [reloadKey, setReloadKey] = useState(0)
  const reload = useCallback(() => setReloadKey(k => k + 1), [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    powerMapApi.companyLeaderboard(days)
      .then(r => { if (alive) setData(r.data) })
      .catch(() => { if (alive) setData(null) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [days, reloadKey])

  const rows = data?.leaderboard ?? []

  return (
    <div className='rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='min-w-0'>
          <div className='text-xs font-semibold text-white/90'>Xếp hạng theo kết quả thật</div>
          <div className='text-[10px] text-white/40 mt-0.5 break-words'>{data?.law ?? 'Tính từ Activity Trail — không phải thâm niên.'}</div>
        </div>
        <select value={days} onChange={e => setDays(Number(e.target.value))}
          className='px-2 py-1 rounded-lg bg-gray-950 border border-gray-700 text-[11px] text-gray-200 shrink-0'>
          <option value={7}>7 ngày</option>
          <option value={30}>30 ngày</option>
          <option value={90}>90 ngày</option>
        </select>
      </div>

      {loading ? (
        <div className='flex justify-center py-3'><Loader2 size={16} className='animate-spin text-white/30' /></div>
      ) : rows.length === 0 ? (
        <div className='text-[10px] text-white/30'>
          Chưa đủ dữ liệu Activity Trail trong {days} ngày qua để xếp hạng.
        </div>
      ) : (
        <div className='space-y-1'>
          {rows.map((r, i) => (
            <LeaderboardRow key={r.user_id ?? i} row={r} rank={r.rank ?? i + 1} onChanged={reload} />
          ))}
        </div>
      )}

      {data?.tier_requirements && (
        <div className='pt-2 border-t border-white/[0.06] space-y-1'>
          <div className='text-[10px] text-white/40 font-medium'>Điều kiện lên tầng</div>
          {Object.entries(data.tier_requirements).map(([tier, req]) => (
            <div key={tier} className='text-[10px] text-white/45 break-words'>
              Tầng {tier} — {req.label}: ≥{req.min_trail_events} việc · win rate ≥{req.min_win_rate}% · ≥{req.min_days_active} ngày
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function CompanyPowerTab({ data, onChange, defaultTiers, defaultLaws }) {
  const tiers = (asArray(data.company_tiers).length > 0 ? asArray(data.company_tiers) : asArray(defaultTiers))
  const laws  = (asArray(data.company_laws).length > 0 ? asArray(data.company_laws) : asArray(defaultLaws))
  const [editingTierIdx, setEditingTierIdx] = useState(null)

  function updateTier(idx, field, val) {
    const updated = tiers.map((t, i) => i === idx ? { ...t, [field]: val } : t)
    onChange({ ...data, company_tiers: updated })
  }

  return (
    <div className='space-y-3 sm:space-y-4 md:space-y-5 lg:space-y-6'>
      <InfoBanner
        icon={Shield} color='text-blue-400' bgColor='bg-blue-500/5' borderColor='border-blue-500/20'
        text='Cấu trúc quyền lực nội bộ — áp dụng cùng triết lý quyền lực vào quản lý. Tầng 3 (Giao thoa) quan trọng hơn vì định nghĩa DNA. Nhấn ✏ để chỉnh sửa từng tầng.'
      />
      <CompanyLeaderboardPanel />
      <div className='space-y-3'>
        <div className='flex items-center gap-2'>
          <span className='text-xs font-semibold text-white'>4 Tầng quyền lực nội bộ</span>
          <Tooltip text='Phân cấp quyền lực trong tổ chức. Click ✏ để chỉnh sửa mô tả cho phù hợp với tổ chức của bạn.' position='right' maxWidth={240}>
            <Info size={11} className='text-gray-600 cursor-help' />
          </Tooltip>
        </div>
        {tiers.map((tier, i) => (
          <div key={i} className={CARD + ' space-y-0'}>
            <div className='flex items-center gap-2'>
              <span className='text-xl leading-none flex-shrink-0'>{tier.symbol}</span>
              <span className='text-xs font-semibold text-white flex-1 min-w-0'>{tier.name}</span>
              <Tooltip text={editingTierIdx === i ? 'Thu gọn.' : 'Chỉnh sửa mô tả tầng này.'} position='left' maxWidth={160}>
                <button onClick={() => setEditingTierIdx(editingTierIdx === i ? null : i)} className={`${ICON_BTN} ${editingTierIdx === i ? 'text-violet-400 bg-violet-500/10' : ''}`}>
                  <Edit3 size={12} />
                </button>
              </Tooltip>
            </div>
            <AnimatePresence>
              {editingTierIdx === i ? (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className='overflow-hidden'>
                  <div className='mt-3 space-y-2 sm:space-y-3 md:space-y-4 pt-3 border-t border-gray-800'>
                    <div>
                      <FieldLabel label='Quyền hạn' tooltip='Những hành động tầng này được phép thực hiện.' />
                      <input className={INPUT + ' text-xs'} value={tier.rights || ''} onChange={e => updateTier(i, 'rights', e.target.value)} />
                    </div>
                    <div>
                      <FieldLabel label='Trách nhiệm' />
                      <input className={INPUT + ' text-xs'} value={tier.responsibilities || ''} onChange={e => updateTier(i, 'responsibilities', e.target.value)} />
                    </div>
                    <div>
                      <FieldLabel label='Giới hạn cứng' tooltip='Những điều tầng này tuyệt đối KHÔNG được làm — bảo vệ hệ thống.' />
                      <input className={INPUT + ' text-xs'} value={tier.limits || ''} onChange={e => updateTier(i, 'limits', e.target.value)} />
                    </div>
                  </div>
                </motion.div>
              ) : (
                <div className='mt-2 space-y-1 text-[11px] text-gray-500'>
                  <div><span className='text-gray-600'>Quyền:</span> {tier.rights}</div>
                  <div><span className='text-gray-600'>Trách nhiệm:</span> {tier.responsibilities}</div>
                  <div><span className='text-gray-600'>Giới hạn:</span> {tier.limits}</div>
                </div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
      <div className='space-y-3'>
        <div className='flex items-center gap-2'>
          <span className='text-xs font-semibold text-white'>4 Luật chính trị nội bộ</span>
          <Tooltip text='4 luật cứng đảm bảo hệ thống vận hành sạch — loại bỏ chính trị ngầm và thiên vị cá nhân.' position='right' maxWidth={260}>
            <Info size={11} className='text-gray-600 cursor-help' />
          </Tooltip>
        </div>
        {laws.map((law, i) => (
          <div key={i} className={CARD}>
            <div className='flex items-center gap-2 sm:gap-3 md:gap-4 mb-2'>
              <span className='text-base leading-none'>{law.icon}</span>
              <Tooltip text={`Luật ${law.law_id}: ${law.description}`} position='right' maxWidth={260}>
                <span className='text-xs font-semibold text-amber-400/90 cursor-default'>LUẬT {law.law_id}: {law.name}</span>
              </Tooltip>
            </div>
            <p className='text-[11px] text-gray-400 leading-relaxed'>{law.description}</p>
            <div className='flex items-start gap-1.5 mt-1.5'>
              <ArrowRight size={9} className='text-gray-600 flex-shrink-0 mt-0.5' />
              <p className='text-[10px] text-gray-600 italic leading-relaxed min-w-0'>{law.mechanism}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Philosophy Tab ───────────────────────────────────────────────────────────
function PhilosophyTab({ data, onChange, universeId, refreshKey }) {
  const beliefs = data.founder_beliefs || []
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState(null)

  function set(key, val) { onChange({ ...data, [key]: val }) }

  function addBelief() {
    onChange({ ...data, founder_beliefs: [...beliefs, { belief: '', universe_expression: '', content_angle: '' }] })
  }

  function updateBelief(idx, field, val) {
    onChange({ ...data, founder_beliefs: beliefs.map((b, i) => i === idx ? { ...b, [field]: val } : b) })
  }
  function removeBelief(idx) {
    onChange({ ...data, founder_beliefs: beliefs.filter((_, i) => i !== idx) })
    setConfirmDeleteIdx(null)
  }

  return (
    <div className='space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5'>
      <GiaoThoaPanel universeId={universeId} refreshKey={refreshKey} />
      <div className='rounded-xl border border-amber-500/20 bg-amber-500/5 p-4'>
        <div className='flex items-center gap-2 sm:gap-3 md:gap-4 mb-2'>
          <Star size={13} className='text-amber-400' />
          <span className='text-xs font-semibold text-amber-400'>Tầng quan trọng nhất — DNA không thể copy</span>
        </div>
        <p className='text-[11px] text-amber-200/70 leading-relaxed'>
          Điều Founder tin trong vận hành công ty <strong>phải được phản chiếu trong cốt truyện Vũ trụ</strong>.
          Khán giả vô thức hấp thụ triết lý — trung thành vì cùng triết lý sống.
        </p>
      </div>
      <div>
        <FieldLabel label='Philosophy Summary' hint='1-2 câu' tooltip='Câu tóm tắt triết lý quyền lực. Ví dụ: "Quyền lực phải đi kèm trách nhiệm — kẻ mạnh nhất gánh hậu quả nặng nhất khi sai."' />
        <textarea className={`${TEXTAREA} h-16`} value={data.philosophy_summary || ''} onChange={e => set('philosophy_summary', e.target.value)} placeholder='Quyền lực phải đi kèm trách nhiệm...' />
      </div>
      <div>
        <FieldLabel label='Philosophy Brand' hint='slogan ngắn' tooltip='Câu slogan ngắn gọn đại diện toàn bộ triết lý — khán giả nhớ mãi. Ví dụ: "Hệ thống quan trọng hơn cá nhân"' />
        <input className={INPUT} value={data.philosophy_brand || ''} onChange={e => set('philosophy_brand', e.target.value)} placeholder='[CHANNEL]: Hệ thống quan trọng hơn cá nhân' />
      </div>
      <div className='space-y-3'>
        <div className='flex items-center justify-between'>
          <FieldLabel label='Niềm tin Founder → Phản chiếu vào Vũ trụ' tooltip='Mỗi belief được hiện thực hoá trong Vũ trụ. Khán giả hấp thụ nhân sinh quan mà không biết.' />
          <Tooltip text='Thêm niềm tin mới. Cần 3 thành phần: niềm tin cốt lõi, cách Vũ trụ thể hiện, và góc độ nội dung cụ thể.' position='left' maxWidth={260}>
            <button onClick={addBelief} className={BTN_GHOST + ' text-xs py-1.5'}><PlusCircle size={12} /> Thêm belief</button>
          </Tooltip>
        </div>
        {beliefs.length === 0 && (
          <div className='text-center py-8 border-2 border-dashed border-gray-800 rounded-xl text-gray-600'>
            <Lightbulb size={24} className='mx-auto mb-2 opacity-40' />
            <p className='text-xs'>Chưa có belief. Nhấn "Thêm belief" hoặc dùng Generate AI.</p>
          </div>
        )}
        {beliefs.map((belief, idx) => (
          <div key={idx} className='rounded-xl border border-violet-500/20 bg-violet-500/[0.04] p-3 sm:p-4 md:p-5 space-y-3'>
            <div className='flex items-center justify-between'>
              <span className='text-[10px] text-violet-400/70 font-bold uppercase tracking-wide'>Belief #{idx+1}</span>
              <Tooltip text='Xoá belief này. Có hiệu lực sau khi nhấn Lưu.' position='left' maxWidth={180}>
                <button onClick={() => setConfirmDeleteIdx(idx)} className={ICON_BTN + ' text-red-400/40 hover:text-red-400'}><Trash2 size={12} /></button>
              </Tooltip>
            </div>
            <div>
              <FieldLabel label='Founder tin rằng' tooltip='Điều Founder thực sự tin — xuất phát từ kinh nghiệm sống.' />
              <input className={INPUT} value={belief.belief || ''} onChange={e => updateBelief(idx, 'belief', e.target.value)} placeholder='Quyền lực phải đi kèm trách nhiệm...' />
            </div>
            <div>
              <FieldLabel label='Vũ trụ thể hiện điều đó như thế nào' hint='concrete' tooltip='Belief được hiện thực hoá trong Vũ trụ ra sao — qua cấu trúc xã hội, luật lệ, hay số phận nhân vật.' />
              <textarea className={`${TEXTAREA} h-14`} value={belief.universe_expression || ''} onChange={e => updateBelief(idx, 'universe_expression', e.target.value)} placeholder='Kẻ có quyền lực nhất gánh hậu quả nặng nhất khi sai...' />
            </div>
            <div>
              <FieldLabel label='Góc độ nội dung cụ thể' hint='cảnh / khoảnh khắc' tooltip='Cảnh cụ thể trong video thể hiện belief này — khoảnh khắc khán giả vô thức hấp thụ triết lý.' />
              <textarea className={`${TEXTAREA} h-14`} value={belief.content_angle || ''} onChange={e => updateBelief(idx, 'content_angle', e.target.value)} placeholder='Cảnh nhân vật X đứng một mình đối mặt hậu quả trực tiếp...' />
            </div>
          </div>
        ))}
      </div>
      <AnimatePresence>
        {confirmDeleteIdx !== null && (
          <ConfirmModal
            title='Xoá belief này?'
            message={`Belief "${asString(beliefs[confirmDeleteIdx]?.belief, `#${confirmDeleteIdx + 1}`).slice(0, 40)}..." sẽ bị xoá.`}
            onConfirm={() => removeBelief(confirmDeleteIdx)}
            onCancel={() => setConfirmDeleteIdx(null)}
            confirmLabel='Xoá belief'
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Implications Panel ──────────────────────────────────────────────────────
function ImplicationsPanel({ implications, philosophyGuide }) {
  const [open, setOpen] = useState({ conflict: true, class: true, brand: true, rules: false })
  function toggle(k) { setOpen(s => ({ ...s, [k]: !s[k] })) }
  const { conflict_dynamics, hook_formula, engagement_type, class_tension, philosophy_power } = implications || {}

  if (!conflict_dynamics) {
    return (
      <div className='flex flex-col items-center justify-center py-10 gap-3 text-gray-700'>
        <Swords size={28} className='opacity-30' />
        <p className='text-xs text-center leading-relaxed'>
          Chọn loại xung đột trong tab<br />
          <strong className='text-gray-500'>Tầng 1 → Xung đột</strong><br />
          để xem content strategy tự động
        </p>
      </div>
    )
  }

  const ImplSection = ({ sectionKey, icon: Icon, iconColor, title, borderClass, children }) => (
    <div className={`rounded-xl border ${borderClass || 'border-gray-800'} overflow-hidden`}>
      <button className='w-full flex items-center justify-between px-3 py-2.5 hover:bg-gray-800/40 transition-colors' onClick={() => toggle(sectionKey)}>
        <div className='flex items-center gap-2'>
          <Icon size={12} className={iconColor} />
          <span className='text-xs font-medium text-white'>{title}</span>
        </div>
        {open[sectionKey] ? <ChevronUp size={12} className='text-gray-600' /> : <ChevronDown size={12} className='text-gray-600' />}
      </button>
      {open[sectionKey] && <div className='px-3 pb-3 pt-1 border-t border-gray-800/50'>{children}</div>}
    </div>
  )

  return (
    <div className='space-y-2 sm:space-y-3 md:space-y-4'>
      <ImplSection sectionKey='conflict' icon={Swords} iconColor='text-amber-400' title='Conflict Strategy'>
        <div className='space-y-1.5 text-[11px] mt-1.5'>
          <div className='font-medium text-gray-300'>{conflict_dynamics.label}</div>
          <div className='text-gray-500'><span className='text-gray-600'>Khán giả:</span> {conflict_dynamics.audience_behavior}</div>
          <div className='text-gray-500'><span className='text-gray-600'>Strategy:</span> {conflict_dynamics.content_strategy}</div>
          {hook_formula && <div className='text-amber-300/80 italic'>Hook: {hook_formula}</div>}
          {engagement_type && <div className='text-gray-600'>{engagement_type}</div>}
        </div>
      </ImplSection>
      {class_tension && (
        <ImplSection sectionKey='class' icon={Layers} iconColor='text-blue-400' title='Class Tension'>
          <p className='text-[11px] text-gray-500 mt-1.5'>{class_tension}</p>
        </ImplSection>
      )}
      {philosophy_power && (
        <ImplSection sectionKey='brand' icon={Star} iconColor='text-amber-400' title='Triết lý Founder' borderClass='border-amber-500/20'>
          <p className='text-[11px] text-amber-200/70 italic mt-1.5 leading-relaxed'>{philosophy_power}</p>
        </ImplSection>
      )}
      {philosophyGuide && philosophyGuide.status !== 'no_philosophy' && (
        <ImplSection sectionKey='rules' icon={BookOpen} iconColor='text-violet-400' title='Writing Rules' borderClass='border-violet-500/20'>
          <div className='space-y-1.5 mt-1.5 text-[11px]'>
            {(philosophyGuide.writing_rules || []).map((r, i) => (
              <div key={i} className='flex items-start gap-1.5 text-gray-400'>
                <ArrowRight size={9} className='text-violet-400/60 mt-0.5 flex-shrink-0' />
                <span>{r}</span>
              </div>
            ))}
            {(philosophyGuide.red_flags || []).length > 0 && (
              <div className='mt-2 pt-2 border-t border-gray-800 space-y-1'>
                <span className='text-[10px] text-red-400/70 font-semibold uppercase'>Tuyệt đối KHÔNG:</span>
                {philosophyGuide.red_flags.map((f, i) => (
                  <div key={i} className='flex items-start gap-1.5 text-red-400/60'>
                    <span className='flex-shrink-0'>✗</span><span>{f}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </ImplSection>
      )}
    </div>
  )
}

// ─── Arc Guide Panel ──────────────────────────────────────────────────────────
function ArcGuidePanel({ arcStage, onArcChange, arcGuidance }) {
  return (
    <div className='space-y-3'>
      <div className='flex items-center gap-2'>
        <Compass size={13} className='text-cyan-400' />
        <span className='text-xs font-semibold text-gray-300'>Giai đoạn Arc hiện tại</span>
        <Tooltip text='Chọn giai đoạn arc đang triển khai để xem hướng dẫn quyền lực cụ thể. Agent điều chỉnh tension theo đây.' position='right' maxWidth={260}>
          <Info size={11} className='text-gray-600 cursor-help' />
        </Tooltip>
      </div>
      <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5'>
        {ARC_STAGES.map(s => (
          <Tooltip key={s.value} text={`Giai đoạn ${s.label} — xem cách quyền lực vận hành`} position='top' maxWidth={180} className="w-full h-full">
            <button
              onClick={() => onArcChange(arcStage === s.value ? '' : s.value)}
              className={`w-full flex flex-col items-center gap-1 p-2 rounded-lg border text-center transition-all ${arcStage === s.value ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300' : 'border-gray-800 text-gray-600 hover:border-gray-700 hover:text-gray-400'}`}
            >
              <span className='text-sm'>{s.emoji}</span>
              <span className='text-[9px] leading-tight font-medium'>{s.label}</span>
            </button>
          </Tooltip>
        ))}
      </div>
      <AnimatePresence>
        {arcStage && arcGuidance && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className='overflow-hidden'>
            <div className='rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 space-y-2 sm:space-y-3 md:space-y-4'>
              <p className='text-[11px] text-cyan-200/70 leading-relaxed'>{arcGuidance.hint}</p>
              {arcGuidance.focus && (
                <div className='flex items-start gap-1.5'>
                  <Target size={10} className='text-cyan-400 mt-0.5 flex-shrink-0' />
                  <p className='text-[11px] text-cyan-300/80'><strong>Trọng tâm:</strong> {arcGuidance.focus}</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {!arcStage && <p className='text-[10px] text-gray-700 text-center'>Chọn giai đoạn để xem hướng dẫn quyền lực</p>}
    </div>
  )
}

// ─── Generate Modal ───────────────────────────────────────────────────────────
function GenerateModal({ universeId, onClose, onSuccess }) {
  const [text, setText]       = useState('')
  const [aspect, setAspect]   = useState('all')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  async function handleGenerate() {
    if (text.trim().length < 10) { toast.error('Cần ít nhất 10 ký tự mô tả'); return }
    setLoading(true)
    try {
      const r = await powerMapApi.generate(universeId, text.trim(), aspect)
      const count = r.data?.parsed ? Object.keys(r.data.parsed).length : 0
      toast.success(`AI đã phân tích Power Map!${count > 0 ? ` (${count} trường được điền)` : ''}`)
      onSuccess()
      onClose()
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Lỗi phân tích — thử lại')
    } finally {
      setLoading(false)
    }
  }

  const ASPECTS = [
    { val: 'all',        label: 'Tất cả',         desc: 'Xung đột + giai cấp + luật + triết lý' },
    { val: 'conflict',   label: 'Xung đột',       desc: 'Phe phái, stakes, trigger, loại xung đột' },
    { val: 'philosophy', label: 'Triết lý',       desc: 'Beliefs, philosophy summary, brand slogan' },
    { val: 'laws',       label: 'Luật quyền lực', desc: '3-5 luật bất thành văn trong Vũ trụ' },
  ]

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4' onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <motion.div className='w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-gray-700 bg-gray-900 p-5 sm:p-6 space-y-4 shadow-2xl' initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.94, opacity: 0 }}>
        <div className='flex items-center gap-2 sm:gap-3 md:gap-4'>
          <div className='w-9 h-9 rounded-xl bg-amber-500/15 flex items-center justify-center flex-shrink-0'>
            <Sparkles size={16} className='text-amber-400' />
          </div>
          <div className='flex-1 min-w-0'>
            <h3 className='text-sm font-semibold text-white'>Generate Power Map với AI</h3>
            <p className='text-[11px] text-gray-500'>Mô tả tự nhiên — AI phân tích và tự động điền cấu trúc</p>
          </div>
          <Tooltip text='Đóng (Esc).' position='left' maxWidth={100}>
            <button onClick={onClose} className={ICON_BTN}><X size={16} /></button>
          </Tooltip>
        </div>
        <div>
          <p className='text-xs text-gray-500 mb-2'>Phân tích trọng tâm:</p>
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-2'>
            {ASPECTS.map(opt => (
              <Tooltip key={opt.val} text={opt.desc} position='top' maxWidth={200} className="w-full h-full">
                <button onClick={() => setAspect(opt.val)}
                  className={`w-full flex items-center gap-2 sm:gap-3 md:gap-4 px-3 py-2 rounded-lg border text-left transition-all ${aspect === opt.val ? 'border-amber-500/40 bg-amber-500/15 text-amber-300' : 'border-gray-800 text-gray-500 hover:bg-gray-800 hover:text-gray-300'}`}
                >
                  <span className='text-xs font-medium flex-1'>{opt.label}</span>
                  {aspect === opt.val && <CheckCircle size={11} className='text-amber-400 flex-shrink-0' />}
                </button>
              </Tooltip>
            ))}
          </div>
        </div>
        <div>
          <FieldLabel label='Mô tả cấu trúc quyền lực Vũ trụ' tooltip='Càng chi tiết, AI càng chính xác. Mô tả: tầng giai cấp, phe phái, triết lý Founder, luật xã hội...' />
          <textarea className={`${TEXTAREA} h-40`}
            placeholder={'Ví dụ: "Vũ trụ có 4 tầng giai cấp — tầng trên cùng là Hội Đồng 7 thành viên không ai biết mặt. Xung đột là giữa phe bảo thủ và phe cải cách. Tôi tin kẻ nắm thông tin mới nắm quyền lực..."'}
            value={text} onChange={e => setText(e.target.value)}
          />
          <p className='text-[10px] text-gray-600 mt-1'>{text.length} ký tự (tối thiểu 10)</p>
        </div>
        <div className='flex gap-2 sm:gap-3 md:gap-4'>
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <Tooltip text={text.trim().length < 10 ? 'Cần ít nhất 10 ký tự.' : 'AI sẽ phân tích và điền Power Map tự động.'} position='top' maxWidth={220}>
            <button onClick={handleGenerate} disabled={loading || text.trim().length < 10} className={`flex-1 ${BTN_PRIMARY}`}>
              {loading ? <Loader2 size={13} className='animate-spin' /> : <Zap size={13} />}
              {loading ? 'Đang phân tích...' : 'Phân tích với AI'}
            </button>
          </Tooltip>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function PowerMapPage() {
  const [universes, setUniverses]           = useState([])
  const [universeId, setUniverseId]         = useState('')
  // Bump after a save so the Giao Thoa panel re-scores with the new beliefs.
  const [giaoThoaKey, setGiaoThoaKey]       = useState(0)
  const [mapData, setMapData]               = useState(null)
  const [formData, setFormData]             = useState({})
  const [philoGuide, setPhiloGuide]         = useState(null)
  const [refTables, setRefTables]           = useState(null)
  const [activeTab, setActiveTab]           = useState('universe')
  const [universeSubTab, setUniverseSubTab] = useState('hierarchy')
  const [saving, setSaving]                 = useState(false)
  const [loading, setLoading]               = useState(false)
  const [showGenerate, setShowGenerate]     = useState(false)
  const [dirty, setDirty]                   = useState(false)
  const [arcStage, setArcStage]             = useState('')
  const saveRef                             = useRef(null)

  useEffect(() => {
    universeApi.listUniverses({ status: 'active' })
      .then(r => setUniverses(r.data ?? []))
      .catch(() => {})
  }, [])

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const [mapRes, refRes] = await Promise.all([
        powerMapApi.map(universeId),
        powerMapApi.reference(),
      ])
      setMapData(mapRes.data)
      setFormData(mapRes.data.map || {})
      setRefTables(refRes.data)
      setDirty(false)
      if (mapRes.data.has_map) {
        try {
          const pgRes = await powerMapApi.philosophy(universeId)
          setPhiloGuide(pgRes.data)
        } catch (_) {}
      } else {
        setPhiloGuide(null)
      }
    } catch {
      toast.error('Không tải được Power Map')
    } finally {
      setLoading(false)
    }
  }, [universeId])

  useEffect(() => {
    setMapData(null)
    setFormData({})
    setPhiloGuide(null)
    setDirty(false)
    load()
  }, [load])

  useEffect(() => {
    const h = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault()
        if (dirty && universeId && !saving) saveRef.current?.()
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [dirty, universeId, saving])

  function handleFormChange(patch) {
    setFormData(f => ({ ...f, ...patch }))
    setDirty(true)
  }

  async function handleSave() {
    if (!universeId) return
    setSaving(true)
    try {
      await powerMapApi.update(universeId, formData)
      toast.success('Đã lưu Power Map ✓')
      setGiaoThoaKey(k => k + 1)
      await load()
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Lỗi lưu Power Map')
    } finally {
      setSaving(false)
    }
  }

  saveRef.current = handleSave

  const confidence       = mapData?.confidence ?? 0
  const implications     = mapData?.implications ?? {}
  const defaultTiers     = refTables?.default_company_tiers ?? []
  const defaultLaws      = refTables?.default_company_laws  ?? []
  const conflictDynamics = refTables?.conflict_dynamics     ?? {}
  const arcGuidance      = refTables?.arc_conflict_guide?.[arcStage] ?? null

  const hasHierarchy  = !!(formData.power_absolute?.entity_name || formData.power_indirect?.entity_name || formData.power_executive?.entity_name)
  const hasClasses    = (formData.class_definitions || []).length > 0
  const hasConflict   = !!(formData.conflict_type && (formData.conflict_faction_a || formData.conflict_stakes))
  const hasPhilosophy = (formData.founder_beliefs || []).length > 0 || !!formData.philosophy_summary
  const t1Count       = [hasHierarchy, hasClasses, hasConflict].filter(Boolean).length

  return (
    <div className='flex-1 flex flex-col overflow-hidden bg-gray-950'>
      {/* ─── Header ─── */}
      <div className='flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-800 flex-shrink-0 flex-wrap gap-3'>
        <div className='flex items-center gap-2 sm:gap-3 min-w-0'>
          <div className='w-8 sm:w-9 h-8 sm:h-9 rounded-xl bg-amber-500/15 flex items-center justify-center flex-shrink-0'>
            <Crown size={16} className='sm:size-[18px] text-amber-400' />
          </div>
          <div className='min-w-0'>
            <h1 className='text-base sm:text-lg font-bold text-white flex items-center flex-wrap gap-2'>
              <span className='truncate min-w-0'>Chính Trị / Quyền Lực / Giai Cấp</span>
              <span className='text-xs text-gray-600 font-normal bg-gray-800/80 px-2 py-0.5 rounded-lg flex-shrink-0'>Module 19</span>
            </h1>
            <p className='hidden sm:block text-xs text-gray-500'>Quyền lực không bao giờ đứng yên — luôn có kẻ muốn lên, luôn có kẻ sợ xuống.</p>
          </div>
        </div>
        <div className='flex items-center gap-2 w-full sm:w-auto'>
          <Tooltip text='Chọn vũ trụ nội dung để xem và chỉnh sửa Power Map.' position='bottom' maxWidth={200} className="flex-1 min-w-0 sm:flex-none">
            <select className={`${SELECT} w-full sm:max-w-[200px] truncate`} value={universeId} onChange={e => setUniverseId(e.target.value)}>
              <option value=''>-- Chọn vũ trụ --</option>
              {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </Tooltip>
          <Tooltip text='Generate Power Map với AI — mô tả Vũ trụ tự nhiên, AI phân tích và điền cấu trúc.' position='bottom' maxWidth={240} className="flex-shrink-0">
            <button onClick={() => setShowGenerate(true)} disabled={!universeId}
              className='flex-shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-sm font-medium text-amber-300 min-h-[44px] transition-all disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap'
            >
              <Sparkles size={14} className='flex-shrink-0' />
              <span className='hidden sm:inline'>Generate AI</span>
              <span className='sm:hidden'>AI</span>
            </button>
          </Tooltip>
          <Tooltip text='Làm mới dữ liệu từ server.' position='bottom' maxWidth={160} className="flex-shrink-0">
            <button onClick={load} disabled={!universeId || loading} className={ICON_BTN + ' flex-shrink-0'}>
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* ─── Body ─── */}
      <div className='flex-1 overflow-y-auto'>
        {!universeId && (
          <div className='flex flex-col items-center justify-center h-full gap-5 text-gray-600 p-8'>
            <div className='w-16 h-16 rounded-2xl bg-amber-500/10 flex items-center justify-center'>
              <Crown size={30} className='text-amber-500/40' />
            </div>
            <div className='text-center'>
              <p className='text-base font-medium text-gray-400 mb-1'>Chọn vũ trụ để bắt đầu</p>
              <p className='text-sm text-gray-600 max-w-xs'>Chọn một vũ trụ đang hoạt động từ menu phía trên để xem và chỉnh sửa Power Map</p>
            </div>
            <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-2 max-w-3xl w-full'>
              {[
                { t: 'T1', label: 'Vũ Trụ',    desc: 'Cấu trúc quyền lực, giai cấp, xung đột — nguồn dramatic tension vô tận', color: 'border-amber-500/20 bg-amber-500/5',  badge: 'text-amber-400'  },
                { t: 'T2', label: 'Công Ty',   desc: '4 tầng + 4 luật chính trị nội bộ — thiết kế luật chơi trước khi người khác tự tạo', color: 'border-blue-500/20 bg-blue-500/5', badge: 'text-blue-400' },
                { t: 'T3', label: 'Giao Thoa', desc: 'Triết lý Founder phản chiếu nhất quán — DNA không thể copy vì là con người thật', color: 'border-violet-500/20 bg-violet-500/5', badge: 'text-violet-400' },
              ].map(item => (
                <div key={item.t} className={`rounded-xl border p-3 ${item.color}`}>
                  <div className='flex items-center gap-2 sm:gap-3 md:gap-4 mb-1'>
                    <span className={`text-[10px] font-bold ${item.badge}`}>{item.t}</span>
                    <span className='text-xs font-medium text-gray-400'>{item.label}</span>
                  </div>
                  <p className='text-[10px] text-gray-600 leading-relaxed'>{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {universeId && (
          <div className='p-4 sm:p-6 space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5'>
            <div className={CARD}>
              <ConfidenceBar score={confidence} />
              {confidence < 10 && !loading && (
                <div className='mt-3 flex items-center gap-2 sm:gap-3 md:gap-4 p-2.5 rounded-lg bg-amber-500/5 border border-amber-500/20'>
                  <AlertTriangle size={12} className='text-amber-400 flex-shrink-0' />
                  <p className='text-[11px] text-amber-300/80'>
                    Chưa có cấu trúc. Điền vào form hoặc{' '}
                    <button onClick={() => setShowGenerate(true)} className='underline text-amber-400 hover:text-amber-300 transition-colors'>Generate với AI</button>.
                  </p>
                </div>
              )}
            </div>

            {loading && (
              <div className='flex items-center justify-center h-48 gap-3 text-gray-500'>
                <Loader2 size={20} className='animate-spin' />
                <span className='text-sm'>Đang tải...</span>
              </div>
            )}

            {!loading && (
              <div className='grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-5'>
                {/* ── Left: Editor ── */}
                <div className='rounded-2xl border border-gray-800 bg-gray-900 flex flex-col overflow-hidden'>
                  {/* Main tab bar */}
                  <div className='flex border-b border-gray-800 flex-shrink-0'>
                    {MAIN_TABS.map(tab => {
                      const Icon   = tab.icon
                      const active = activeTab === tab.id
                      const badge  = tab.id === 'universe' ? t1Count : tab.id === 'giao_thoa' ? (hasPhilosophy ? 1 : 0) : null
                      return (
                        <Tooltip key={tab.id}
                          text={tab.id === 'universe' ? 'Tầng 1 — Cấu trúc quyền lực, giai cấp, xung đột' : tab.id === 'company' ? 'Tầng 2 — 4 tầng + 4 luật chính trị nội bộ' : 'Tầng 3 — Triết lý Founder → Vũ trụ (quan trọng nhất)'}
                          position='bottom' maxWidth={240}
                        >
                          <button onClick={() => setActiveTab(tab.id)}
                            className={`flex-1 flex flex-col items-center py-3 px-2 border-b-2 transition-all ${active ? `${tab.activeBorder} ${tab.activeBg} ${tab.color}` : 'border-transparent text-gray-500 hover:text-gray-300 hover:bg-gray-800/30'}`}
                          >
                            <div className='relative'>
                              <Icon size={15} />
                              {badge !== null && badge > 0 && (
                                <span className='absolute -top-1.5 -right-2 text-[8px] bg-emerald-500 text-white rounded-full w-3.5 h-3.5 flex items-center justify-center font-bold'>{badge}</span>
                              )}
                            </div>
                            <span className='text-[11px] font-semibold mt-1'>{tab.label}</span>
                            <span className='text-[9px] opacity-60'>{tab.sub}</span>
                          </button>
                        </Tooltip>
                      )
                    })}
                  </div>

                  {/* Tab content */}
                  <div className='flex-1 overflow-y-auto p-5 min-h-0'>
                    <AnimatePresence mode='wait'>
                      <motion.div key={activeTab} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.15 }}>
                        {activeTab === 'universe' && (
                          <div>
                            <div className='flex gap-1.5 mb-5 flex-wrap'>
                              {UNIVERSE_SUBTABS.map(st => {
                                const Icon = st.icon
                                const stActive = universeSubTab === st.id
                                return (
                                  <Tooltip key={st.id} text={`Chỉnh sửa phần ${st.label}`} position='bottom' maxWidth={160}>
                                    <button onClick={() => setUniverseSubTab(st.id)}
                                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] border transition-all ${stActive ? 'border-amber-500/40 bg-amber-500/15 text-amber-300' : 'border-gray-800 text-gray-500 hover:text-gray-300 hover:border-gray-700'}`}
                                    >
                                      <Icon size={11} /> {st.label}
                                    </button>
                                  </Tooltip>
                                )
                              })}
                            </div>
                            <AnimatePresence mode='wait'>
                              <motion.div key={universeSubTab} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.12 }}>
                                {universeSubTab === 'hierarchy' && <PowerHierarchyEditor data={formData} onChange={handleFormChange} />}
                                {universeSubTab === 'class'     && <ClassSystemEditor    data={formData} onChange={handleFormChange} />}
                                {universeSubTab === 'conflict'  && <ConflictEditor       data={formData} onChange={handleFormChange} conflictDynamics={conflictDynamics} />}
                              </motion.div>
                            </AnimatePresence>
                          </div>
                        )}
                        {activeTab === 'company'    && <CompanyPowerTab  data={formData} onChange={handleFormChange} defaultTiers={defaultTiers} defaultLaws={defaultLaws} />}
                        {activeTab === 'giao_thoa'  && <PhilosophyTab    data={formData} onChange={handleFormChange} universeId={universeId} refreshKey={giaoThoaKey} />}
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  {/* Footer */}
                  <div className='px-4 sm:px-5 py-3 sm:py-3.5 border-t border-gray-800 flex items-center justify-between gap-2 flex-shrink-0'>
                    <div className='flex items-center gap-2 min-w-0'>
                      {dirty ? (
                        <span className='text-xs text-amber-400 flex items-center gap-1.5 min-w-0'>
                          <span className='w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse flex-shrink-0' />
                          <span className='truncate'>Có thay đổi chưa lưu</span>
                        </span>
                      ) : (
                        <span className='text-xs text-gray-600 flex items-center gap-1.5 min-w-0'>
                          <CheckCircle size={11} className='text-emerald-500/50 flex-shrink-0' /> <span className='truncate'>Đã đồng bộ</span>
                        </span>
                      )}
                      <Tooltip text='Phím tắt: Ctrl+S để lưu nhanh.' position='top' maxWidth={180} className="flex-shrink-0">
                        <span className='hidden sm:inline-block text-[10px] text-gray-700 bg-gray-800 px-1.5 py-0.5 rounded font-mono'>Ctrl+S</span>
                      </Tooltip>
                    </div>
                    <Tooltip text={!dirty ? 'Không có thay đổi để lưu.' : 'Lưu toàn bộ Power Map. Confidence tính lại tự động.'} position='top' maxWidth={240} className="flex-shrink-0">
                      <button onClick={handleSave} disabled={saving || !dirty} className={BTN_PRIMARY + ' flex-shrink-0 whitespace-nowrap px-3 sm:px-4'}>
                        {saving ? <Loader2 size={13} className='animate-spin' /> : <Save size={13} />}
                        <span className='hidden sm:inline'>{saving ? 'Đang lưu...' : 'Lưu Power Map'}</span>
                        <span className='sm:hidden'>{saving ? 'Lưu...' : 'Lưu'}</span>
                      </button>
                    </Tooltip>
                  </div>
                </div>

                {/* ── Right panel ── */}
                <div className='space-y-2 sm:space-y-3 md:space-y-4'>
                  <div className={CARD + ' space-y-3'}>
                    <div className='flex items-center justify-between'>
                      <div className='flex items-center gap-2'>
                        <TrendingUp size={13} className='text-gray-500' />
                        <span className='text-xs font-semibold text-gray-300'>Content Strategy</span>
                      </div>
                      <Tooltip text='Tự động cập nhật dựa trên loại xung đột. Đây là gì AI Agent dùng để thiết kế drama.' position='left' maxWidth={260}>
                        <Info size={11} className='text-gray-600 cursor-help' />
                      </Tooltip>
                    </div>
                    <ImplicationsPanel implications={implications} philosophyGuide={philoGuide} />
                  </div>
                  <div className={CARD + ' space-y-3'}>
                    <ArcGuidePanel arcStage={arcStage} onArcChange={setArcStage} arcGuidance={arcGuidance} />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─── Modals ─── */}
      <AnimatePresence>
        {showGenerate && (
          <GenerateModal universeId={universeId} onClose={() => setShowGenerate(false)} onSuccess={load} />
        )}
      </AnimatePresence>
    </div>
  )
}



