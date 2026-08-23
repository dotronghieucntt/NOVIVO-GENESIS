/**
 * Audience Demographics — Nhân Khẩu Học (Module 18)
 *
 * "Nội dung không chỉ hay về mặt kỹ thuật
 *  mà phải hay đúng với người sẽ xem nó."
 *
 * Fix:
 *  - Toàn bộ legacy CSS → Tailwind tokens chuẩn
 *  - Tooltip mọi nút & label quan trọng
 *  - audienceApi.tables() → tab Reference (was completely unused)
 *  - audienceApi.autoUpdate() → nút Auto-sync từ performance metrics (was missing)
 *  - TrainModal → proper styling + ConfirmModal pattern
 *  - audienceApi.profile() → pre-check trước khi load
 */

import { useState, useEffect, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Users, Brain, Activity, Globe2, Loader2, Save, Zap,
  AlertTriangle, RefreshCw, ChevronDown, ChevronUp,
  Mic, X, Shield, TrendingUp, Smartphone,
  Info, Database, Eye, Trash2, FileText, Check,
} from 'lucide-react'
import { audienceApi, universeApi } from '@/lib/api'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, TEXTAREA, SELECT, BTN_PRIMARY, BTN_GHOST, LABEL } from '@/lib/uiTokens'

// ─── Tailwind tokens — import từ @/lib/uiTokens ───

const TAG_FIELDS = [
  'occupations', 'locations', 'platforms', 'peak_hours', 'devices',
  'biggest_fears', 'deepest_desires', 'shame_triggers', 'pride_triggers',
  'watch_context', 'watch_environment', 'share_triggers', 'comment_triggers',
  'subcultures', 'cultural_refs', 'meme_language', 'idols', 'hated_things',
  'local_references', 'local_slang', 'cultural_taboos',
]

function normalizeTagValue(value) {
  if (Array.isArray(value)) {
    return value
      .map(v => String(v ?? '').trim())
      .filter(Boolean)
  }
  if (value === null || value === undefined || value === '') return []
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return []
    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) return normalizeTagValue(parsed)
    } catch {
      // Plain comma/newline-separated input from older saved data.
    }
    return trimmed.split(/[\n,]+/).map(v => v.trim()).filter(Boolean)
  }
  return []
}

function normalizeAudienceProfile(profile = {}) {
  const normalized = { ...profile }
  TAG_FIELDS.forEach(field => {
    normalized[field] = normalizeTagValue(profile?.[field])
  })
  return normalized
}

function normalizeAudienceMap(data) {
  if (!data) return data
  return {
    ...data,
    profile: data.profile ? normalizeAudienceProfile(data.profile) : data.profile,
  }
}

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── Tier completion helper ───────────────────────────────────────────────────
function getTierCompletion(data, tier) {
  const fields = {
    tier1: ['target_country_code', 'target_market', 'primary_language', 'local_references', 'cultural_taboos', 'age_range_min', 'gender', 'occupations', 'locations', 'income_level', 'platforms', 'peak_hours', 'devices'],
    tier2: ['biggest_fears', 'deepest_desires', 'self_image', 'desired_image', 'shame_triggers', 'pride_triggers', 'watch_motivation'],
    tier3: ['watch_context', 'watch_environment', 'share_triggers', 'comment_triggers', 'post_watch_action', 'binge_pattern'],
    tier4: ['subcultures', 'cultural_refs', 'meme_language', 'idols', 'hated_things', 'aspiration'],
  }
  const tierFields = fields[tier] || []
  const filled = tierFields.filter(f => {
    const v = data[f]
    return v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)
  })
  return { filled: filled.length, total: tierFields.length }
}

// ─── Confirm Modal ────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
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
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={BTN_GHOST + ' flex-1'}>Hủy</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Tier tab config ──────────────────────────────────────────────────────────
const TIER_TABS = [
  { id: 'tier1', label: 'Tầng 1', sub: 'Dữ liệu cứng', icon: Users,    color: 'text-blue-400',   dotColor: 'bg-blue-500'   },
  { id: 'tier2', label: 'Tầng 2', sub: 'Tâm lý',        icon: Brain,    color: 'text-rose-400',   dotColor: 'bg-rose-500'   },
  { id: 'tier3', label: 'Tầng 3', sub: 'Hành vi',       icon: Activity, color: 'text-amber-400',  dotColor: 'bg-amber-500'  },
  { id: 'tier4', label: 'Tầng 4', sub: 'Văn hóa',       icon: Globe2,   color: 'text-violet-400', dotColor: 'bg-violet-500' },
]

// ─── Confidence Bar ───────────────────────────────────────────────────────────
function ConfidenceBar({ score = 0 }) {
  const color    = score >= 70 ? 'bg-green-500'  : score >= 40 ? 'bg-amber-500' : score >= 10 ? 'bg-blue-500' : 'bg-gray-600'
  const txtColor = score >= 70 ? 'text-green-400': score >= 40 ? 'text-amber-400': score >= 10 ? 'text-blue-400' : 'text-gray-600'
  const label    = score >= 70 ? 'Hồ sơ đầy đủ' : score >= 40 ? 'Cơ bản — dùng được' : score >= 10 ? 'Mới bắt đầu' : 'Chưa có dữ liệu'
  return (
    <div className="flex items-center gap-2 sm:gap-3 md:gap-4">
      <Tooltip text={`Độ hoàn thiện: ${score}%\n• ≥40%: Agent có thể dùng\n• ≥70%: Tối ưu tốt nhất`} position="right" maxWidth={220}>
        <div className={`w-9 h-9 rounded-full bg-gray-900 border-2 flex items-center justify-center flex-shrink-0 cursor-help`}
          style={{ borderColor: score >= 70 ? '#4ade80' : score >= 40 ? '#fbbf24' : score >= 10 ? '#60a5fa' : '#374151' }}>
          <span className={`text-xs font-bold ${txtColor}`}>{score}%</span>
        </div>
      </Tooltip>
      <div className="flex-1">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-gray-500">{label}</span>
          {score < 10  && <span className="text-xs text-amber-500/80">⚠ Cần ≥40% để Agent dùng được</span>}
          {score >= 40 && score < 70 && <span className="text-xs text-green-500/70">✓ Đủ để Agent dùng</span>}
          {score >= 70 && <span className="text-xs text-green-400">✓ Hồ sơ đầy đủ</span>}
        </div>
        <div className="h-1.5 rounded-full bg-gray-800 overflow-hidden">
          <motion.div
            className={`h-full rounded-full ${color}`}
            initial={{ width: 0 }}
            animate={{ width: `${score}%` }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
          />
        </div>
      </div>
    </div>
  )
}

// ─── Tag Input ────────────────────────────────────────────────────────────────
function TagInput({ value = [], onChange, placeholder = 'Nhập rồi Enter để thêm...' }) {
  const tags = normalizeTagValue(value)
  const [input, setInput] = useState('')
  function add(e) {
    if ((e.key === 'Enter' || e.key === ',') && input.trim()) {
      e.preventDefault()
      const tag = input.trim().replace(/,+$/, '')
      if (tag && !tags.includes(tag)) onChange([...tags, tag])
      setInput('')
    }
  }
  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      <div className="flex flex-wrap gap-1.5 p-2 rounded-xl border border-gray-700 bg-gray-950 min-h-[42px]">
        {tags.map(tag => (
          <span key={tag} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gray-800 text-xs text-gray-300 border border-gray-700 max-w-full">
            <span className="break-words">{tag}</span>
            <button onClick={() => onChange(tags.filter(t => t !== tag))} className="p-1 -m-1 text-gray-600 hover:text-gray-200 transition-colors">
              <X size={10} />
            </button>
          </span>
        ))}
        <input
          className="flex-1 min-w-[120px] bg-transparent outline-none text-xs text-gray-200 placeholder-gray-700"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={add}
          placeholder={tags.length === 0 ? placeholder : '+ thêm'}
        />
      </div>
    </div>
  )
}

// ─── Field wrapper ────────────────────────────────────────────────────────────
function Field({ label, hint, tooltip, children }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline gap-2 sm:gap-3 md:gap-4">
        <Tooltip text={tooltip} position="right" maxWidth={260}>
          <label className={LABEL + (tooltip ? ' cursor-help' : '')}>{label}</label>
        </Tooltip>
        {hint && <span className="text-xs text-gray-700">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

const DEFAULT_MARKET_PRESETS = {
  VN: { country_name: 'Việt Nam', language: 'vi' },
  US: { country_name: 'United States', language: 'en-US' },
  GB: { country_name: 'United Kingdom', language: 'en-GB' },
  JP: { country_name: 'Japan', language: 'ja' },
  KR: { country_name: 'South Korea', language: 'ko' },
  TH: { country_name: 'Thailand', language: 'th' },
  ID: { country_name: 'Indonesia', language: 'id' },
  PH: { country_name: 'Philippines', language: 'en-PH / Filipino' },
  GLOBAL: { country_name: 'Global', language: 'en' },
}

function MarketFitEditor({ data, onChange, marketPresets = DEFAULT_MARKET_PRESETS }) {
  const set = (k, v) => onChange({ [k]: v })
  const presets = Object.keys(marketPresets || {}).length ? marketPresets : DEFAULT_MARKET_PRESETS
  const selectCountry = (code) => {
    const preset = presets[code]
    const previousPreset = presets[data.target_country_code]
    const shouldUsePresetLanguage = !data.primary_language || data.primary_language === previousPreset?.language
    onChange({
      target_country_code: code || '',
      target_country_name: preset?.country_name || '',
      primary_language: shouldUsePresetLanguage ? (preset?.language || '') : data.primary_language,
    })
  }
  return (
    <div className="space-y-3 rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-3 sm:p-4">
      <div className="flex items-start gap-2">
        <Globe2 size={15} className="text-cyan-400 mt-0.5" />
        <div>
          <p className="text-xs font-bold text-cyan-300 uppercase tracking-wide">Market Fit — Quốc gia / thị trường mục tiêu</p>
          <p className="text-xs text-cyan-100/60 mt-1 leading-relaxed">Lớp này thắng generic location/culture. Dùng để tránh bê câu chuyện Việt Nam sang Mỹ/Nhật/Hàn khi khán giả không cùng văn hóa.</p>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <Field label="Target country" tooltip="Quốc gia/thị trường chính mà nội dung phải tối ưu giọng văn và reference. Đây không nhất thiết trùng với địa điểm city/region bên dưới.">
          <select className={SELECT} value={data.target_country_code ?? ''} onChange={e => selectCountry(e.target.value)}>
            <option value="">-- Chưa chọn --</option>
            {Object.entries(presets).map(([code, preset]) => (
              <option key={code} value={code}>{code} — {preset.country_name || code}</option>
            ))}
          </select>
        </Field>
        <Field label="Primary language" tooltip="Biến thể ngôn ngữ phải viết ra. VD: vi, en-US, en-GB, ja, ko. Giúp tránh văn dịch máy hoặc sai thị trường.">
          <input value={data.primary_language ?? ''} onChange={e => set('primary_language', e.target.value)} placeholder="vi, en-US, ja..." className={INPUT} />
        </Field>
      </div>
      <Field label="Target market cụ thể" tooltip="Mô tả đúng tệp người xem thực tế hơn country. VD: Vietnam Gen Z, US Vietnamese diaspora, SEA English-speaking moms.">
        <input value={data.target_market ?? ''} onChange={e => set('target_market', e.target.value)} placeholder="Vietnam Gen Z / US Vietnamese diaspora / SEA English-speaking..." className={INPUT} />
      </Field>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
        <Field label="Local references nên dùng" tooltip="Reference địa phương khán giả hiểu ngay: ngày lễ, nhân vật, bối cảnh xã hội, đời sống, meme local.">
          <TagInput value={data.local_references ?? []} onChange={v => set('local_references', v)} placeholder="Tết, văn phòng, Super Bowl..." />
        </Field>
        <Field label="Local slang / meme" tooltip="Slang/cụm từ/meme hợp thị trường. Chỉ nhập những cái chắc chắn hợp tệp khách hàng.">
          <TagInput value={data.local_slang ?? []} onChange={v => set('local_slang', v)} placeholder="keo, flex, no cap..." />
        </Field>
        <Field label="Taboo / cần tránh" tooltip="Chủ đề, cách đùa, reference hoặc tone dễ làm khán giả thị trường này khó chịu.">
          <TagInput value={data.cultural_taboos ?? []} onChange={v => set('cultural_taboos', v)} placeholder="đùa vùng miền, hard-sell, chính trị..." />
        </Field>
      </div>
      <Field label="Localization notes" tooltip="Ghi chú tự do về cách hành văn thị trường này: gần gũi, trực diện, tinh tế, hài, soft CTA, trust signal...">
        <textarea value={data.localization_notes ?? ''} onChange={e => set('localization_notes', e.target.value)} rows={2} placeholder="VD: Viết như creator bản địa, CTA mềm, dùng social proof, tránh ví dụ quá Mỹ hóa..." className={TEXTAREA} />
      </Field>
    </div>
  )
}

// ─── Tier 1: Dữ liệu cứng ────────────────────────────────────────────────────
function Tier1Editor({ data, onChange, marketPresets }) {
  const set = (k, v) => onChange({ [k]: v })
  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      <p className="text-xs text-blue-400/80 leading-relaxed bg-blue-500/5 border border-blue-500/15 rounded-xl px-3 py-2">
        <strong className="text-blue-400">Tầng 1 — Dữ liệu cứng:</strong> Ai họ là, ở đâu, dùng gì, khi nào xem. Điền đầy đủ để Agent biết context người xem trước khi viết kịch bản.
      </p>
      <MarketFitEditor data={data} onChange={onChange} marketPresets={marketPresets} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        <Field label="Tuổi từ" hint="năm" tooltip="Giới hạn tuổi dưới của nhóm khán giả chính. VD: 18">
          <input type="number" min={10} max={80} value={data.age_range_min ?? ''} onChange={e => set('age_range_min', e.target.value ? Number(e.target.value) : null)} placeholder="18" className={INPUT} />
        </Field>
        <Field label="Tuổi đến" hint="năm" tooltip="Giới hạn tuổi trên. Kết hợp với tuổi từ để Agent biết nhắm đúng cảm xúc phù hợp độ tuổi.">
          <input type="number" min={10} max={80} value={data.age_range_max ?? ''} onChange={e => set('age_range_max', e.target.value ? Number(e.target.value) : null)} placeholder="35" className={INPUT} />
        </Field>
      </div>
      <Field label="Giới tính" tooltip="Đặc điểm giới tính chủ đạo. Agent dùng để chọn kiểu cảm xúc phù hợp: Nữ → drama cảm xúc; Nam trẻ → social currency; Hỗn hợp → cân bằng.">
        <select className={SELECT} value={data.gender ?? ''} onChange={e => set('gender', e.target.value)}>
          <option value="">-- Chọn --</option>
          <option value="Nữ">Nữ</option>
          <option value="Nam">Nam</option>
          <option value="Hỗn hợp">Hỗn hợp</option>
          <option value="Nữ (chủ đạo)">Nữ (chủ đạo)</option>
          <option value="Nam (chủ đạo)">Nam (chủ đạo)</option>
        </select>
      </Field>
      <Field label="Trình độ học vấn" tooltip="Ảnh hưởng đến độ phức tạp ngôn ngữ và loại reference văn hóa Agent sử dụng. Khán giả ít học hơn → ngôn ngữ đơn giản hơn.">
        <select className={SELECT} value={data.education ?? ''} onChange={e => set('education', e.target.value)}>
          <option value="">-- Chọn (tùy chọn) --</option>
          <option value="THPT">Học sinh THPT</option>
          <option value="Đại học">Sinh viên / Đại học</option>
          <option value="Cao đẳng">Cao đẳng / Trung cấp</option>
          <option value="Đã đi làm">Đã đi làm (đa dạng)</option>
          <option value="Sau đại học">Sau đại học</option>
        </select>
      </Field>
      <Field label="Nghề nghiệp" tooltip="Nghề nghiệp chính của nhóm khán giả. Agent dùng để thiết kế pain points phù hợp với áp lực công việc thực tế.">
        <TagInput value={data.occupations ?? []} onChange={v => set('occupations', v)} placeholder="Nhân viên văn phòng, sinh viên... (Enter)" />
      </Field>
      <Field label="Địa điểm" tooltip="Khu vực địa lý chính. Ảnh hưởng đến cultural reference và thời gian đăng.">
        <TagInput value={data.locations ?? []} onChange={v => set('locations', v)} placeholder="TP.HCM, Hà Nội, Đà Nẵng... (Enter)" />
      </Field>
      <Field label="Thu nhập" tooltip="Ước tính thu nhập. Ảnh hưởng đến loại sản phẩm/dịch vụ khán giả quan tâm và khả năng chuyển đổi.">
        <input value={data.income_level ?? ''} onChange={e => set('income_level', e.target.value)} placeholder="VD: 5-15 triệu/tháng" className={INPUT} />
      </Field>
      <Field label="Nền tảng chính" tooltip="TikTok, YouTube, Facebook... Agent dùng để format nội dung đúng cho từng platform.">
        <TagInput value={data.platforms ?? []} onChange={v => set('platforms', v)} placeholder="TikTok, YouTube, Facebook... (Enter)" />
      </Field>
      <Field label="Khung giờ xem" tooltip="Giờ vàng khán giả xem nhiều nhất. Quan trọng cho lịch đăng bài và algorithm optimization.">
        <TagInput value={data.peak_hours ?? []} onChange={v => set('peak_hours', v)} placeholder="21:00-23:00, 07:00-08:00... (Enter)" />
      </Field>
      <Field label="Thiết bị" tooltip="Điện thoại, máy tính... Ảnh hưởng đến format nội dung, tỷ lệ khung hình và trải nghiệm xem.">
        <TagInput value={data.devices ?? []} onChange={v => set('devices', v)} placeholder="Điện thoại, Máy tính bảng... (Enter)" />
      </Field>
    </div>
  )
}

// ─── Tier 2: Tâm lý ──────────────────────────────────────────────────────────
function Tier2Editor({ data, onChange }) {
  const set = (k, v) => onChange({ [k]: v })
  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      <p className="text-xs text-rose-400/80 leading-relaxed bg-rose-500/5 border border-rose-500/15 rounded-xl px-3 py-2">
        <strong className="text-rose-400">Tầng 2 — Tâm lý:</strong> Lớp <strong>quan trọng nhất</strong> để thiết kế hook và emotional resolution. Nỗi sợ = điểm hook mạnh nhất. Khao khát = điểm kết thỏa mãn nhất.
      </p>
      <Field label="Nỗi sợ lớn nhất" tooltip="Điểm hook mạnh nhất. Khi nội dung chạm đúng nỗi sợ → khán giả không thể nhìn đi chỗ khác (Cortisol mechanic).">
        <TagInput value={data.biggest_fears ?? []} onChange={v => set('biggest_fears', v)} placeholder="Sợ thất bại, sợ bị bỏ lại, sợ tầm thường... (Enter)" />
      </Field>
      <Field label="Khao khát sâu nhất" tooltip="Điểm resolution của nội dung. Khi khán giả thấy khao khát được thỏa mãn → Dopamine → share.">
        <TagInput value={data.deepest_desires ?? []} onChange={v => set('deepest_desires', v)} placeholder="Được công nhận, tự do tài chính, có địa vị... (Enter)" />
      </Field>
      <Field label="Tự nhìn nhận bản thân" tooltip="Họ đang thấy mình là ai? Nội dung phải gặp họ ở đúng điểm xuất phát này.">
        <textarea value={data.self_image ?? ''} onChange={e => set('self_image', e.target.value)} rows={2} placeholder="Người bình thường đang cố gắng..." className={TEXTAREA} />
      </Field>
      <Field label="Muốn người khác thấy mình là" tooltip="Aspiration identity — nơi họ muốn đến. Nội dung giúp họ đến gần điểm này → tạo engagement.">
        <textarea value={data.desired_image ?? ''} onChange={e => set('desired_image', e.target.value)} rows={2} placeholder="Thành công, sành điệu, hiểu biết..." className={TEXTAREA} />
      </Field>
      <Field label="Trigger xấu hổ" tooltip="Kích hoạt cơ chế tự bảo vệ. Nội dung chạm trigger xấu hổ đúng cách → giữ chân khán giả để biết kết quả.">
        <TagInput value={data.shame_triggers ?? []} onChange={v => set('shame_triggers', v)} placeholder="Bị so sánh, thất bại công khai... (Enter)" />
      </Field>
      <Field label="Trigger tự hào" tooltip="Kích hoạt hành động share. Khán giả share khi nội dung giúp họ thể hiện điều họ tự hào với bạn bè.">
        <TagInput value={data.pride_triggers ?? []} onChange={v => set('pride_triggers', v)} placeholder="Hoàn thành mục tiêu, được khen... (Enter)" />
      </Field>
      <Field label="Lý do xem nội dung này" tooltip="Tại sao họ chọn xem loại nội dung này? Giải trí / học hỏi / FOMO / tò mò?">
        <textarea value={data.watch_motivation ?? ''} onChange={e => set('watch_motivation', e.target.value)} rows={2} placeholder="Giải trí sau giờ làm / muốn thoát khỏi thực tại / FOMO..." className={TEXTAREA} />
      </Field>
    </div>
  )
}

// ─── Tier 3: Hành vi ─────────────────────────────────────────────────────────
function Tier3Editor({ data, onChange }) {
  const set = (k, v) => onChange({ [k]: v })
  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      <p className="text-xs text-amber-400/80 leading-relaxed bg-amber-500/5 border border-amber-500/15 rounded-xl px-3 py-2">
        <strong className="text-amber-400">Tầng 3 — Hành vi:</strong> Họ làm gì trong thực tế. Context xem ảnh hưởng trực tiếp đến độ tập trung và thời lượng chú ý — nội dung phải phù hợp hoàn cảnh thực tế.
      </p>
      <Field label="Xem trong hoàn cảnh nào" tooltip="Context xem ảnh hưởng đến độ tập trung và thời lượng chú ý. Nằm trên giường khác với đi xe buýt.">
        <TagInput value={data.watch_context ?? []} onChange={v => set('watch_context', v)} placeholder="Nằm trên giường, đi xe buýt, giờ ăn trưa... (Enter)" />
      </Field>
      <Field label="Môi trường xem" tooltip="Một mình hay có người khác bên cạnh ảnh hưởng đến loại nội dung họ thoải mái xem.">
        <TagInput value={data.watch_environment ?? []} onChange={v => set('watch_environment', v)} placeholder="Một mình, cùng bạn bè, cùng gia đình... (Enter)" />
      </Field>
      <Field label="Share khi nào" tooltip="Hiểu trigger share để thiết kế social moment trong kịch bản — điểm nào trong video khiến họ bấm share?">
        <TagInput value={data.share_triggers ?? []} onChange={v => set('share_triggers', v)} placeholder="Quá đúng với mình, muốn khoe, thấy bạn cần biết... (Enter)" />
      </Field>
      <Field label="Comment khi nào" tooltip="Trigger comment giúp thiết kế controversy moment — khi nào khán giả cảm thấy cần phải nói điều gì đó?">
        <TagInput value={data.comment_triggers ?? []} onChange={v => set('comment_triggers', v)} placeholder="Có ý kiến phản đối, quá đồng ý, có câu hỏi... (Enter)" />
      </Field>
      <Field label="Thời gian xem TB / buổi" tooltip="Biết họ xem bao lâu mỗi buổi giúp thiết kế độ dài episode phù hợp và quyết định khi nào đặt cliffhanger để kéo sang tập tiếp.">
        <input value={data.avg_watch_session ?? ''} onChange={e => set('avg_watch_session', e.target.value)} placeholder="VD: 15–30 phút / buổi, thường xem 2–3 tập liên tiếp" className={INPUT} />
      </Field>
      <Field label="Hành động sau khi xem" tooltip="Lưu lại, search thêm, mua hàng, follow... Đây là conversion path quan trọng để đo ROI nội dung.">
        <textarea value={data.post_watch_action ?? ''} onChange={e => set('post_watch_action', e.target.value)} rows={2} placeholder="Lưu lại để xem sau / search thêm về nhân vật X..." className={TEXTAREA} />
      </Field>
      <Field label="Pattern xem nhiều tập liên tiếp" tooltip="Binge pattern giúp thiết kế cliffhanger và hook đầu tập để giữ khán giả xem tiếp không dừng.">
        <textarea value={data.binge_pattern ?? ''} onChange={e => set('binge_pattern', e.target.value)} rows={2} placeholder="Xem 3-5 tập rồi dừng / xem hết series rồi mới nghỉ..." className={TEXTAREA} />
      </Field>
    </div>
  )
}

// ─── Tier 4: Văn hóa ─────────────────────────────────────────────────────────
function Tier4Editor({ data, onChange }) {
  const set = (k, v) => onChange({ [k]: v })
  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      <p className="text-xs text-violet-400/80 leading-relaxed bg-violet-500/5 border border-violet-500/15 rounded-xl px-3 py-2">
        <strong className="text-violet-400">Tầng 4 — Văn hóa:</strong> Lớp tạo cảm giác “channel này hiểu tao”. Dùng đúng ngôn ngữ subculture → khán giả cảm thấy thuộc về, là thành viên cộng đồng chứ không phải người xem thụ động.
      </p>
      <Field label="Subculture / cộng đồng" tooltip="Họ thuộc cộng đồng nào? Nội dung dùng ngôn ngữ của subculture đó → cảm giác thân thuộc, insider.">
        <TagInput value={data.subcultures ?? []} onChange={v => set('subcultures', v)} placeholder="Game thủ, nhà đầu tư, fan K-pop, bookworm... (Enter)" />
      </Field>
      <Field label="Cultural reference thường dùng" tooltip="Phim, nhạc, meme, nhân vật mà nhóm này hay nhắc đến. Dùng đúng reference → khán giả cảm thấy được hiểu.">
        <TagInput value={data.cultural_refs ?? []} onChange={v => set('cultural_refs', v)} placeholder="Avengers, Doraemon, nhạc Sơn Tùng... (Enter)" />
      </Field>
      <Field label="Ngôn ngữ meme / tiếng lóng" tooltip="Từ slang, meme language của cộng đồng. Dùng đúng ngôn ngữ của họ → authentic, không giả tạo.">
        <TagInput value={data.meme_language ?? []} onChange={v => set('meme_language', v)} placeholder="gg ez, no cap, slay, ngl, lowkey... (Enter)" />
      </Field>
      <Field label="Idol / người họ ngưỡng mộ" tooltip="Người họ theo dõi và ngưỡng mộ. Reference đến idol đúng lúc tạo instant connection.">
        <TagInput value={data.idols ?? []} onChange={v => set('idols', v)} placeholder="Elon Musk, BTS, Sơn Tùng, Warren Buffett... (Enter)" />
      </Field>
      <Field label="Thứ họ ghét / tránh né" tooltip="Nội dung / chủ đề / phong cách họ allergic với. Tránh tuyệt đối để không mất subscriber.">
        <TagInput value={data.hated_things ?? []} onChange={v => set('hated_things', v)} placeholder="Chính trị, drama nhạt, nội dung fake... (Enter)" />
      </Field>
      <Field label="Aspiration — họ muốn trở thành ai" tooltip="Ai là ideal self của họ? Nội dung giúp họ tiến gần đến ideal self → loyalty cao nhất.">
        <textarea value={data.aspiration ?? ''} onChange={e => set('aspiration', e.target.value)} rows={2} placeholder="Freelancer thành công / streamer nổi tiếng / nhà đầu tư thông minh..." className={TEXTAREA} />
      </Field>
    </div>
  )
}

// ─── Implications Panel ───────────────────────────────────────────────────────
function ImplicationCard({ icon: Icon, title, color, children }) {
  const [open, setOpen] = useState(true)
  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900 overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-800/50 transition-colors"
      >
        <div className="flex items-center gap-2 sm:gap-3 md:gap-4">
          <Icon size={14} className={color} />
          <span className="text-xs font-medium text-gray-300">{title}</span>
        </div>
        {open ? <ChevronUp size={12} className="text-gray-700" /> : <ChevronDown size={12} className="text-gray-700" />}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-1 space-y-1.5 text-xs text-gray-500 leading-relaxed border-t border-gray-800">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Auto-insights panel ─────────────────────────────────────────────────────
function AutoInsightsPanel({ insights }) {
  if (!insights || Object.keys(insights).length === 0) return null
  return (
    <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 mb-2">
      <div className="flex items-center gap-1.5 mb-2">
        <Database size={11} className="text-cyan-400" />
        <span className="text-xs font-bold text-cyan-400 uppercase tracking-wide">Data thực tế từ Analytics</span>
      </div>
      <div className="space-y-1">
        {insights.avg_watch_seconds != null && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-500">Thời gian xem TB:</span>
            <span className="text-cyan-300 font-medium">{insights.avg_watch_seconds}s</span>
          </div>
        )}
        {insights.common_drop_second != null && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-500">Hay bỏ xem ở giây:</span>
            <Tooltip text="Đặt hook hoặc twist trước giây này để giữ khán giả" position="left" maxWidth={220}>
              <span className="text-amber-300 font-medium cursor-help">{insights.common_drop_second}s ⚠</span>
            </Tooltip>
          </div>
        )}
        {insights.top_resonating_archetype && (
          <div className="flex items-start justify-between gap-2 text-xs">
            <span className="text-gray-500 shrink-0">Archetype resonating:</span>
            <span className="text-violet-300 font-medium min-w-0 break-words text-right">{insights.top_resonating_archetype}</span>
          </div>
        )}
        {normalizeTagValue(insights.top_topic_tags).length > 0 && (
          <div className="text-xs">
            <span className="text-gray-500">Chủ đề hay comment: </span>
            <span className="text-emerald-300">{normalizeTagValue(insights.top_topic_tags).slice(0, 3).join(', ')}</span>
          </div>
        )}
      </div>
    </div>
  )
}

function ImplicationsPanel({ implications = {}, autoInsights = null }) {
  const { emotion, technique, platform, event_filter } = implications
  if (!emotion && !technique && !platform) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-2 sm:gap-3 md:gap-4 text-gray-700 text-center">
        <Brain size={28} className="opacity-30" />
        <p className="text-xs">Điền Tầng 1 (giới tính, tuổi) + Tầng 2 để xem ảnh hưởng chéo</p>
      </div>
    )
  }
  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      <AutoInsightsPanel insights={autoInsights} />
      {emotion && (
        <ImplicationCard icon={Brain} title="Thiết kế cảm xúc" color="text-rose-400">
          <div className="font-medium text-gray-300 mb-1">{emotion.label}</div>
          {emotion.fear_design && <div><span className="text-gray-700">Hook nỗi sợ:</span> <span className="text-rose-300/80">{emotion.fear_design}</span></div>}
          {emotion.desire_design && <div><span className="text-gray-700">Resolution:</span> <span className="text-emerald-300/80">{emotion.desire_design}</span></div>}
          {(emotion.emotion_amplifiers ?? []).map((a, i) => (
            <div key={i} className="text-rose-400/60 before:content-['▸'] before:mr-1">{a}</div>
          ))}
          {emotion.avoid && <div className="text-amber-400/70">⚠ Tránh: {emotion.avoid}</div>}
        </ImplicationCard>
      )}
      {technique && (
        <ImplicationCard icon={Activity} title="Kỹ xảo phù hợp" color="text-blue-400">
          <div className="font-medium text-gray-300 mb-1">{technique.label}</div>
          {technique.cut_speed && <div><span className="text-gray-700">Tốc độ cắt:</span> {technique.cut_speed}</div>}
          {technique.music && <div><span className="text-gray-700">Nhạc:</span> {technique.music}</div>}
          {technique.text_style && <div><span className="text-gray-700">Text:</span> {technique.text_style}</div>}
          {technique.pacing_note && <div className="text-blue-300/70 italic mt-1">{technique.pacing_note}</div>}
        </ImplicationCard>
      )}
      {platform && (
        <ImplicationCard icon={Smartphone} title="Platform strategy" color="text-violet-400">
          <div className="font-medium text-gray-300 mb-1">{platform.label}</div>
          {normalizeTagValue(platform.primary_platforms).length > 0 && <div><span className="text-gray-700">Nền tảng:</span> {normalizeTagValue(platform.primary_platforms).join(', ')}</div>}
          {platform.format && <div><span className="text-gray-700">Format:</span> {platform.format}</div>}
          {platform.peak_hours && <div><span className="text-gray-700">Giờ vàng:</span> {platform.peak_hours}</div>}
          {platform.algorithm_note && <div className="text-violet-300/70 italic mt-1">{platform.algorithm_note}</div>}
        </ImplicationCard>
      )}
      {event_filter && (
        <ImplicationCard icon={Globe2} title="Bộ lọc sự kiện" color="text-amber-400">
          <div className="font-medium text-gray-300 mb-1">{event_filter.label}</div>
          {normalizeTagValue(event_filter.high_relevance_events).length > 0 && (
            <div className="text-green-400/70">✅ Phù hợp: {normalizeTagValue(event_filter.high_relevance_events).join(', ')}</div>
          )}
          {normalizeTagValue(event_filter.low_relevance_events).length > 0 && (
            <div className="text-red-400/70">⚠ Ít liên quan: {normalizeTagValue(event_filter.low_relevance_events).join(', ')}</div>
          )}
          {event_filter.emotional_lens && <div className="italic text-gray-600">Lens: {event_filter.emotional_lens}</div>}
        </ImplicationCard>
      )}
      <ImplicationCard icon={Shield} title="Quy tắc viết kịch bản" color="text-emerald-400">
        {[
          'Mỗi từ ngữ qua bộ lọc: "Nhóm này có hiểu không?"',
          'Hook 3 giây phải chạm NỖI SỢ hoặc KHAO KHÁT cụ thể',
          'Dùng subculture reference 1 lần/tập đúng chỗ',
          'Thiết kế 1 social moment "phải share" theo trigger của nhóm',
          'Tránh reference văn hóa không thuộc subculture của nhóm',
        ].map((r, i) => (
          <div key={i} className="text-emerald-400/50 before:content-['→'] before:mr-1">{r}</div>
        ))}
      </ImplicationCard>
    </div>
  )
}

// ─── Reference Tables Tab (was completely unused) ─────────────────────────────
function ReferenceTab({ tables }) {
  if (!tables) return (
    <div className="flex items-center justify-center py-16 text-gray-700">
      <Loader2 size={18} className="animate-spin mr-2" /> Đang tải bảng tham chiếu...
    </div>
  )
  const sections = [
    { key: 'emotion_by_demo',   label: 'Cảm xúc theo nhân khẩu',  icon: Brain,     color: 'text-rose-400'   },
    { key: 'technique_by_demo', label: 'Kỹ xảo theo nhân khẩu',   icon: Activity,  color: 'text-blue-400'   },
    { key: 'platform_by_demo',  label: 'Platform theo nhân khẩu', icon: Smartphone, color: 'text-violet-400' },
    { key: 'event_filter',      label: 'Bộ lọc sự kiện',          icon: Globe2,    color: 'text-amber-400'  },
  ]
  return (
    <div className="space-y-2 sm:space-y-3 md:space-y-4">
      <div className="p-3 rounded-xl bg-violet-500/5 border border-violet-500/15">
        <p className="text-xs text-violet-400/80 leading-relaxed">
          Bảng tham chiếu tĩnh — cách nhân khẩu học ảnh hưởng đến thiết kế cảm xúc, kỹ xảo và platform strategy. Agent đọc bảng này để tự điều chỉnh kịch bản.
        </p>
      </div>
      {sections.map(sec => {
        const data = tables[sec.key]
        if (!data) return null
        return (
          <div key={sec.key} className="rounded-2xl border border-gray-800 bg-gray-900">
            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 px-4 py-3 border-b border-gray-800">
              <sec.icon size={14} className={sec.color} />
              <span className="text-sm font-semibold text-gray-300">{sec.label}</span>
            </div>
            <div className="p-4 space-y-3">
              {Object.entries(data).map(([group, entry]) => (
                <div key={group} className="p-3 rounded-xl bg-gray-800/40 border border-gray-700/50">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 break-words">{group}</p>
                  {typeof entry === 'object' && !Array.isArray(entry) ? (
                    <div className="space-y-1">
                      {Object.entries(entry).map(([k, v]) => (
                        <div key={k} className="flex items-start gap-2 sm:gap-3 md:gap-4 text-xs">
                          <span className="text-gray-600 shrink-0">{k.replace(/_/g, ' ')}:</span>
                          <span className="text-gray-400 min-w-0 break-words">{typeof v === 'string' ? v : Array.isArray(v) ? v.join(', ') : JSON.stringify(v)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-gray-400 break-words">{String(entry)}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ─── AI Preview Block ─────────────────────────────────────────────────────────
function AIPreviewBlock({ mapData }) {
  const [copied, setCopied] = useState(false)
  if (!mapData?.profile) {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-3 text-gray-600">
        <Eye size={28} className="opacity-30" />
        <p className="text-xs text-center leading-relaxed">Điền ít nhất Tầng 1 + Tầng 2 và lưu lại<br />để xem preview block AI</p>
      </div>
    )
  }
  const p = mapData.profile
  const impl = mapData.implications ?? {}
  const lines = []
  lines.push('══════════════════════════════════════════')
  lines.push('NHÂN KHẨU HỌC — WHO IS WATCHING THIS')
  lines.push('══════════════════════════════════════════')
  lines.push('')
  const marketParts = [p.target_country_code, p.target_country_name, p.target_market].filter(Boolean)
  const localRefs = normalizeTagValue(p.local_references)
  const localSlang = normalizeTagValue(p.local_slang)
  const culturalTaboos = normalizeTagValue(p.cultural_taboos)
  if (marketParts.length || p.primary_language || localRefs.length || localSlang.length || culturalTaboos.length || p.localization_notes) {
    lines.push('LOCALIZATION — TARGET COUNTRY / MARKET')
    if (marketParts.length) lines.push(`  Market: ${marketParts.join(' — ')}`)
    if (p.primary_language) lines.push(`  Language/style: ${p.primary_language}`)
    if (localRefs.length) lines.push(`  Local references: ${localRefs.slice(0, 5).join(', ')}`)
    if (localSlang.length) lines.push(`  Local slang/meme: ${localSlang.slice(0, 5).join(', ')}`)
    if (culturalTaboos.length) lines.push(`  Avoid/taboos: ${culturalTaboos.slice(0, 5).join(', ')}`)
    if (p.localization_notes) lines.push(`  Founder notes: ${p.localization_notes}`)
    lines.push('  Priority: target market thắng nếu mâu thuẫn với generic locations/culture.')
    lines.push('')
  }
  const t1parts = [
    p.gender,
    p.age_range_min ? `${p.age_range_min}–${p.age_range_max || '?'} tuổi` : null,
    normalizeTagValue(p.occupations).slice(0, 2).join(', '),
    normalizeTagValue(p.platforms).slice(0, 2).join(', '),
  ].filter(Boolean)
  if (t1parts.length) { lines.push(`TẦNG 1: ${t1parts.join(' | ')}`); lines.push('') }
  if (p.biggest_fears?.length || p.deepest_desires?.length || p.watch_motivation) {
    lines.push('TẦNG 2 — TÂM LÝ:')
    if (p.biggest_fears?.length)   lines.push(`  Nỗi sợ: ${p.biggest_fears.slice(0, 2).join(' / ')}`)
    if (p.deepest_desires?.length) lines.push(`  Khao khát: ${p.deepest_desires.slice(0, 2).join(' / ')}`)
    if (p.watch_motivation)        lines.push(`  Lý do xem: ${p.watch_motivation}`)
    lines.push('')
  }
  if (p.watch_context?.length || p.share_triggers?.length) {
    lines.push('TẦNG 3 — HÀNH VI:')
    if (p.watch_context?.length)   lines.push(`  Xem: ${p.watch_context.slice(0, 2).join(' / ')}`)
    if (p.share_triggers?.length)  lines.push(`  Share khi: ${p.share_triggers.slice(0, 2).join(' / ')}`)
    lines.push('')
  }
  if (p.subcultures?.length || p.cultural_refs?.length) {
    lines.push('TẦNG 4 — VĂN HÓA:')
    if (p.subcultures?.length)    lines.push(`  Subculture: ${p.subcultures.slice(0, 3).join(', ')}`)
    if (p.cultural_refs?.length)  lines.push(`  Reference: ${p.cultural_refs.slice(0, 3).join(', ')}`)
    if (p.idols?.length)          lines.push(`  Idol: ${p.idols.slice(0, 3).join(', ')}`)
    lines.push('')
  }
  lines.push('ÁP DỤNG VÀO KỊCH BẢN:')
  lines.push('  → Nỗi sợ = điểm hook mạnh nhất (Cortisol)')
  lines.push('  → Khao khát = điểm resolution thỏa mãn (Dopamine)')
  lines.push('  → Subculture reference = "channel này hiểu tao"')
  if (impl.emotion) {
    lines.push('')
    lines.push(`[CẢM XÚC] ${impl.emotion.label || ''}:`)
    if (impl.emotion.fear_design) lines.push(`  Hook: ${impl.emotion.fear_design}`)
    if (impl.emotion.avoid)       lines.push(`  Tránh: ${impl.emotion.avoid}`)
  }
  if (impl.technique) {
    lines.push('')
    lines.push(`[KỸ XẢO] ${impl.technique.label || ''}:`)
    if (impl.technique.cut_speed) lines.push(`  Cắt: ${impl.technique.cut_speed}`)
    if (impl.technique.music)     lines.push(`  Nhạc: ${impl.technique.music}`)
  }
  lines.push('══════════════════════════════════════════')
  const text = lines.join('\n')
  const copy = () => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
        <div>
          <p className="text-xs font-semibold text-gray-300">Block inject vào Orchestrator</p>
          <p className="text-xs text-gray-600 mt-0.5">Đây là đoạn text AI đọc mỗi khi viết kịch bản cho Universe này</p>
        </div>
        <Tooltip text="Copy toàn bộ block để dán vào prompt thủ công" position="left" maxWidth={220}>
          <button onClick={copy} className="p-2.5 -m-1 sm:p-1.5 sm:m-0 rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-colors flex-shrink-0">
            {copied ? <Check size={13} className="text-green-400" /> : <FileText size={13} />}
          </button>
        </Tooltip>
      </div>
      <pre className="text-xs text-emerald-300/80 bg-black/40 rounded-xl p-3 sm:p-4 md:p-5 overflow-x-auto whitespace-pre-wrap break-words font-mono leading-relaxed border border-gray-800 max-h-[480px] overflow-y-auto">
        {text}
      </pre>
    </div>
  )
}

// ─── Persona Card ─────────────────────────────────────────────────────────────
function PersonaCard({ profile }) {
  if (!profile) return null
  const ageStr = profile.age_range_min
    ? `${profile.age_range_min}–${profile.age_range_max || '?'} tuổi`
    : null
  const tags = [ageStr, profile.gender, profile.occupations?.[0], profile.platforms?.[0]].filter(Boolean)
  if (tags.length === 0 && !profile.founder_summary) return null
  return (
    <div className="mx-4 mt-3 mb-1 p-3 rounded-xl border border-gray-800 bg-gray-900/60 flex items-start gap-2 sm:gap-3 md:gap-4">
      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-600 to-cyan-600 flex items-center justify-center flex-shrink-0">
        <Users size={13} className="text-white" />
      </div>
      <div className="flex-1 min-w-0">
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-1">
            {tags.map((t, i) => (
              <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-gray-800 border border-gray-700 text-gray-300 max-w-full break-words">{t}</span>
            ))}
          </div>
        )}
        {profile.founder_summary && (
          <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">{profile.founder_summary}</p>
        )}
      </div>
    </div>
  )
}

// ─── Train Modal ──────────────────────────────────────────────────────────────
function TrainModal({ universeId, onClose, onSuccess }) {
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleTrain() {
    if (!text.trim()) { toast.error('Nhập mô tả trước'); return }
    if (text.trim().length < 30) { toast.error('Cần ít nhất 30 ký tự để AI phân tích chính xác'); return }
    setLoading(true)
    try {
      const res = await audienceApi.train(universeId, text.trim())
      const fieldCount = res.data?.parsed_fields?.length ?? 0
      toast.success(`✅ AI đã phân tích và điền ${fieldCount > 0 ? fieldCount + ' trường dữ liệu' : 'hồ sơ'}!`)
      onSuccess()
      onClose()
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Lỗi phân tích — thử mô tả chi tiết hơn')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-lg bg-gray-900 border border-gray-700 rounded-2xl p-6 max-h-[90vh] overflow-y-auto shadow-2xl"
      >
        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-3">
          <div className="w-8 h-8 rounded-lg bg-violet-600/20 flex items-center justify-center">
            <Mic size={14} className="text-violet-400" />
          </div>
          <h3 className="text-sm font-semibold text-white">Train từ mô tả tự do</h3>
          <button onClick={onClose} className="ml-auto p-2 -m-2 rounded-lg text-gray-600 hover:text-gray-300 transition-colors">
            <X size={16} />
          </button>
        </div>
        <p className="text-xs text-gray-500 leading-relaxed mb-2 sm:mb-4 md:mb-5">
          Mô tả khán giả theo cách tự nhiên của bạn. AI sẽ phân tích và tự động điền vào <strong className="text-gray-300">4 tầng nhân khẩu học</strong>.
        </p>
        <textarea
          className={`${TEXTAREA} h-48`}
          placeholder={`VD: "Khán giả của tôi chủ yếu là các bạn nữ 20-30 tuổi, nhân viên văn phòng TP.HCM. Họ xem vào tối muộn trên TikTok khi nằm trên giường. Nỗi sợ lớn nhất là sợ thất bại và bị so sánh. Thích nội dung inspirational nhưng thực tế, không sến..."`}
          value={text}
          onChange={e => setText(e.target.value)}
        />
        <div className="flex items-center justify-between mt-1 mb-2 sm:mb-4 md:mb-5">
          <span className={`text-xs ${text.length < 30 ? 'text-red-400/70' : text.length >= 100 ? 'text-green-400/70' : 'text-gray-600'}`}>
            {text.length} ký tự {text.length < 30 ? '(cần ≥30)' : text.length >= 100 ? '(tốt!)' : '(khuyến nghị ≥100 để AI chính xác)'}
          </span>
          <span className="text-xs text-gray-700">~10–20 giây</span>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <Tooltip text="AI sẽ đọc mô tả và tự động điền vào 4 tầng nhân khẩu học. Quá trình mất 10-20 giây." position="top" maxWidth={280}>
            <button
              onClick={handleTrain}
              disabled={loading || text.trim().length < 10}
              className={`flex-1 ${BTN_PRIMARY}`}
            >
              {loading ? <><Loader2 size={13} className="animate-spin" /> Đang phân tích...</> : <><Zap size={13} /> Phân tích với AI</>}
            </button>
          </Tooltip>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
const PAGE_TABS = [
  { id: 'edit',      label: 'Chỉnh sửa',    icon: Users,    tooltip: 'Chỉnh sửa 4 tầng nhân khẩu học của vũ trụ này' },
  { id: 'preview',   label: 'Xem trong AI', icon: Eye,      tooltip: 'Xem đoạn text AI đọc khi viết kịch bản — kiểm tra AI có hiểu đúng nhóm khán giả không' },
  { id: 'reference', label: 'Tham chiếu',   icon: Database, tooltip: 'Bảng tham chiếu: nhân khẩu ảnh hưởng đến cảm xúc, kỹ xảo, platform thế nào' },
]

export default function AudiencePage() {
  const [universes, setUniverses]     = useState([])
  const [universeId, setUniverseId]   = useState('')
  const [mapData, setMapData]         = useState(null)
  const [formData, setFormData]       = useState({})
  const [tables, setTables]           = useState(null)
  const [activeTier, setActiveTier]   = useState('tier1')
  const [pageTab, setPageTab]         = useState('edit')
  const [saving, setSaving]           = useState(false)
  const [loading, setLoading]         = useState(false)
  const [syncing, setSyncing]         = useState(false)
  const [showTrain, setShowTrain]     = useState(false)
  const [showReset, setShowReset]     = useState(false)
  const [dirty, setDirty]             = useState(false)

  useEffect(() => {
    universeApi.listUniverses({ status: 'active' })
      .then(r => {
        const list = Array.isArray(r.data) ? r.data : (r.data?.universes ?? r.data?.items ?? [])
        setUniverses(list)
        if (list.length) setUniverseId(prev => prev || String(list[0].id))
      })
      .catch(() => {})
    audienceApi.tables()
      .then(r => setTables(r.data))
      .catch(() => setTables({}))
  }, [])

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const res = await audienceApi.map(universeId)
      const normalized = normalizeAudienceMap(res.data)
      setMapData(normalized)
      setFormData(normalized?.profile ?? {})
      setDirty(false)
    } catch {
      // universe may not have audience profile yet
      setMapData(null)
      setFormData({})
    } finally {
      setLoading(false)
    }
  }, [universeId])

  useEffect(() => { load() }, [load])

  function handleChange(patch) {
    setFormData(f => ({ ...f, ...patch }))
    setDirty(true)
  }

  async function handleSave() {
    setSaving(true)
    try {
      await audienceApi.update(universeId, normalizeAudienceProfile(formData))
      toast.success('✅ Hồ sơ nhân khẩu học đã được lưu!')
      await load()
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Lỗi khi lưu')
    } finally {
      setSaving(false)
    }
  }

  async function handleAutoSync() {
    setSyncing(true)
    try {
      await audienceApi.autoUpdate(universeId)
      toast.success('✅ Đã sync từ Performance Metrics + Community Signals!')
      await load()
    } catch {
      toast.error('Chưa có dữ liệu analytics để sync — cần có tập đã đăng trước')
    } finally {
      setSyncing(false)
    }
  }

  async function handleReset() {
    setSaving(true)
    try {
      const emptyFields = {
        age_range_min: null, age_range_max: null, gender: null,
        target_country_code: null, target_country_name: null, target_market: null,
        primary_language: null, local_references: null, local_slang: null,
        cultural_taboos: null, localization_notes: null, locations: null,
        income_level: null, occupations: null, education: null, devices: null,
        peak_hours: null, platforms: null, biggest_fears: null, deepest_desires: null,
        self_image: null, desired_image: null, shame_triggers: null, pride_triggers: null,
        watch_motivation: null, watch_context: null, watch_environment: null,
        share_triggers: null, comment_triggers: null, post_watch_action: null,
        avg_watch_session: null, binge_pattern: null, subcultures: null,
        cultural_refs: null, meme_language: null, hated_things: null,
        idols: null, aspiration: null, founder_summary: null,
      }
      await audienceApi.update(universeId, emptyFields)
      toast.success('Đã xóa sạch hồ sơ nhân khẩu học')
      await load()
    } catch {
      toast.error('Lỗi khi xóa')
    } finally {
      setSaving(false)
      setShowReset(false)
    }
  }

  const tierCompletion = useMemo(() => ({
    tier1: getTierCompletion(formData, 'tier1'),
    tier2: getTierCompletion(formData, 'tier2'),
    tier3: getTierCompletion(formData, 'tier3'),
    tier4: getTierCompletion(formData, 'tier4'),
  }), [formData])

  const confidence   = mapData?.confidence ?? 0
  const implications = mapData?.implications ?? {}
  const autoInsights = mapData?.profile?.auto_insights ?? null

  return (
    <div className="flex flex-col h-full bg-gray-950">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="px-3 sm:px-6 py-2.5 sm:py-4 border-b border-gray-800 flex items-center justify-between shrink-0 flex-wrap gap-y-2 gap-x-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-7 sm:w-8 h-7 sm:h-8 rounded-xl bg-violet-600/20 border border-violet-500/20 flex items-center justify-center shrink-0">
            <Users size={13} className="sm:size-[15px] text-violet-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-bold text-white leading-none truncate">Nhân Khẩu Học</h1>
            <p className="text-xs text-gray-600 mt-0.5 truncate">4 tầng phân tích khán giả · Module 18</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 md:gap-4 shrink-0">
          {/* Universe selector */}
          <Tooltip text="Chọn vũ trụ để xem và chỉnh sửa hồ sơ nhân khẩu học" position="bottom" maxWidth={240}>
            <select
              value={universeId}
              onChange={e => setUniverseId(e.target.value)}
              className="px-2 sm:px-3 py-1.5 rounded-xl bg-gray-900 border border-gray-700 text-gray-200 text-xs sm:text-sm focus:outline-none focus:border-violet-500/60 cursor-pointer transition-colors max-w-[110px] sm:max-w-none"
              style={{ minWidth: 0 }}
            >
              <option value="" style={{ background: '#030712' }}>-- Chọn vũ trụ --</option>
              {universes.map(u => (
                <option key={u.id} value={u.id} style={{ background: '#030712' }}>{u.name}</option>
              ))}
            </select>
          </Tooltip>

          {/* Auto-sync */}
          {universeId && (
            <Tooltip text="Tự động cập nhật hồ sơ từ Performance Metrics và Community Signals — không cần điền tay." position="bottom" maxWidth={280}>
              <button
                onClick={handleAutoSync}
                disabled={syncing}
                aria-label="Auto-sync"
                className="inline-flex items-center gap-1.5 px-2 sm:px-3 py-2.5 sm:py-1.5 rounded-xl text-xs font-medium text-cyan-300 border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/15 transition-all shrink-0"
              >
                {syncing ? <Loader2 size={12} className="animate-spin" /> : <Database size={12} />}
                <span className="hidden sm:inline">Auto-sync</span>
              </button>
            </Tooltip>
          )}

          {/* Train AI */}
          {universeId && (
            <Tooltip text="Mô tả khán giả bằng ngôn ngữ tự nhiên — AI tự động điền vào 4 tầng." position="bottom" maxWidth={260}>
              <button
                onClick={() => setShowTrain(true)}
                aria-label="Train AI"
                className="inline-flex items-center gap-1.5 px-2 sm:px-3 py-2.5 sm:py-1.5 rounded-xl text-xs font-medium text-violet-300 border border-violet-500/30 bg-violet-500/10 hover:bg-violet-500/15 transition-all shrink-0"
              >
                <Mic size={12} /> <span className="hidden sm:inline">Train AI</span>
              </button>
            </Tooltip>
          )}

          {/* Refresh */}
          <Tooltip text="Tải lại dữ liệu mới nhất" position="bottom">
            <button
              onClick={load}
              disabled={loading || !universeId}
              className="p-2.5 sm:p-1.5 rounded-xl bg-gray-800/60 hover:bg-gray-800 text-gray-500 hover:text-gray-200 border border-gray-700 transition-all shrink-0"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>
      </div>

      {!universeId ? (
        <div className="flex-1 flex items-center justify-center text-gray-700">
          <div className="text-center">
            <Users size={40} className="mx-auto mb-3 opacity-15" />
            <p className="text-sm font-medium text-gray-600">Chọn một vũ trụ để bắt đầu</p>
            <p className="text-xs text-gray-700 mt-1">Mỗi vũ trụ có hồ sơ nhân khẩu học riêng biệt</p>
          </div>
        </div>
      ) : loading ? (
        <div className="flex-1 flex items-center justify-center gap-2 sm:gap-3 md:gap-4">
          <Loader2 size={20} className="animate-spin text-violet-400" />
          <span className="text-xs text-gray-500">Đang tải hồ sơ khán giả...</span>
        </div>
      ) : (
        <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">

          {/* ── Left: Editor or Reference ──────────────────────────────────── */}
          <div className="flex-1 flex flex-col min-w-0 md:border-r border-gray-800">

            {/* Persona snapshot card */}
            {mapData?.profile && <PersonaCard profile={mapData.profile} />}

            {/* Page Tabs */}
            <div className="flex items-center gap-1 px-3 sm:px-4 py-2 border-b border-gray-800/60 shrink-0 overflow-x-auto">
              {PAGE_TABS.map(t => (
                <Tooltip key={t.id} text={t.tooltip} position="bottom" maxWidth={280}>
                  <button
                    onClick={() => setPageTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                      pageTab === t.id
                        ? 'bg-violet-600/20 text-violet-300 border border-violet-600/30'
                        : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/60'
                    }`}
                  >
                    <t.icon size={11} />
                    {t.label}
                  </button>
                </Tooltip>
              ))}

              {/* Confidence chip */}
              <Tooltip text={`Độ hoàn thiện hồ sơ: ${confidence}%. Cần ≥40% để Agent dùng được.`} position="bottom" maxWidth={240}>
                <div className={`ml-auto px-2.5 py-1 rounded-lg text-xs font-medium cursor-help whitespace-nowrap shrink-0 ${
                  confidence >= 70 ? 'bg-green-500/15 text-green-400 border border-green-500/20' :
                  confidence >= 40 ? 'bg-amber-500/15 text-amber-400 border border-amber-500/20' :
                  'bg-gray-800/60 text-gray-500 border border-gray-700'
                }`}>
                  {confidence}% đầy đủ
                </div>
              </Tooltip>
            </div>

            {pageTab === 'reference' ? (
              <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-5">
                <ReferenceTab tables={tables} />
              </div>
            ) : pageTab === 'preview' ? (
              <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-5">
                <AIPreviewBlock mapData={mapData} />
              </div>
            ) : (
              <>
                {/* Confidence bar */}
                <div className="px-4 py-2.5 border-b border-gray-800/40 shrink-0">
                  <ConfidenceBar score={confidence} />
                </div>

                {/* Tier Tabs with completion dots */}
                <div className="flex border-b border-gray-800 shrink-0">
                  {TIER_TABS.map(tab => {
                    const comp = tierCompletion[tab.id]
                    const isActive = activeTier === tab.id
                    const Icon = tab.icon
                    return (
                      <Tooltip key={tab.id} text={`${tab.label} — ${tab.sub} (${comp.filled}/${comp.total} trường đã điền)`} position="bottom" maxWidth={180}>
                        <button
                          onClick={() => setActiveTier(tab.id)}
                          className={`flex-1 flex flex-col items-center py-2.5 px-2 transition-all border-b-2 text-center ${
                            isActive
                              ? `border-violet-500 ${tab.color}`
                              : 'border-transparent text-gray-600 hover:text-gray-400 hover:bg-gray-800/40'
                          }`}
                        >
                          <Icon size={13} />
                          <span className="text-xs font-medium mt-0.5">{tab.label}</span>
                          <span className="text-xs text-gray-700 hidden sm:block">{tab.sub}</span>
                          {/* Per-tier completion dots */}
                          <div className="flex flex-wrap justify-center gap-0.5 mt-1 max-w-full px-0.5">
                            {Array.from({ length: comp.total }).map((_, i) => (
                              <div
                                key={i}
                                className={`w-1 h-1 rounded-full transition-colors shrink-0 ${
                                  i < comp.filled
                                    ? (isActive ? tab.dotColor : 'bg-gray-500')
                                    : 'bg-gray-800'
                                }`}
                              />
                            ))}
                          </div>
                        </button>
                      </Tooltip>
                    )
                  })}
                </div>

                {/* Tier content */}
                <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-5">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeTier}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.15 }}
                    >
                      {activeTier === 'tier1' && <Tier1Editor data={formData} onChange={handleChange} marketPresets={tables?.market_presets} />}
                      {activeTier === 'tier2' && <Tier2Editor data={formData} onChange={handleChange} />}
                      {activeTier === 'tier3' && <Tier3Editor data={formData} onChange={handleChange} />}
                      {activeTier === 'tier4' && <Tier4Editor data={formData} onChange={handleChange} />}

                      {/* Founder summary */}
                      <div className="mt-5 pt-4 border-t border-gray-800">
                        <Field label="Founder Summary" tooltip="Tóm tắt tổng quan của bạn về nhóm khán giả — Agent đọc để hiểu context tổng thể trước khi xử lý 4 tầng chi tiết. Viết tự nhiên như mô tả cho một người mới.">
                          <textarea
                            value={formData.founder_summary ?? ''}
                            onChange={e => handleChange({ founder_summary: e.target.value })}
                            rows={3}
                            placeholder="Tóm tắt: đây là ai và tại sao họ theo dõi channel của bạn..."
                            className={TEXTAREA}
                          />
                        </Field>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Save footer */}
                <div className="px-4 py-3 border-t border-gray-800 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2 sm:gap-3 md:gap-4">
                    <span className={`text-xs transition-colors ${dirty ? 'text-amber-400' : 'text-gray-700'}`}>
                      {dirty ? '● Có thay đổi chưa lưu' : 'Đã lưu'}
                    </span>
                    {mapData?.has_profile && (
                      <Tooltip text="Xóa sạch toàn bộ hồ sơ nhân khẩu học — không thể hoàn tác" position="top" maxWidth={240}>
                        <button
                          onClick={() => setShowReset(true)}
                          className="p-2 -m-1 rounded-lg text-gray-700 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                          <Trash2 size={12} />
                        </button>
                      </Tooltip>
                    )}
                  </div>
                  <Tooltip text="Lưu toàn bộ thay đổi vào database. Agent dùng profile mới trong lần viết kịch bản tiếp theo." position="top" maxWidth={280}>
                    <button
                      onClick={handleSave}
                      disabled={saving || !dirty}
                      className={BTN_PRIMARY}
                    >
                      {saving ? <><Loader2 size={13} className="animate-spin" /> Đang lưu...</> : <><Save size={13} /> Lưu hồ sơ</>}
                    </button>
                  </Tooltip>
                </div>
              </>
            )}
          </div>

          {/* ── Right: Implications ─────────────────────────────────────────── */}
          <div className="w-full md:w-72 shrink-0 flex flex-col md:border-l border-gray-800 border-t md:border-t-0">
            <div className="px-4 py-3 border-b border-gray-800 shrink-0">
              <div className="flex items-center gap-1.5">
                <TrendingUp size={12} className="text-gray-600" />
                <span className="text-xs font-medium text-gray-500">Ảnh hưởng lên các module</span>
                <Tooltip text="Hệ thống tự tính: nhân khẩu học ảnh hưởng đến cảm xúc, kỹ xảo và platform thế nào. Cập nhật ngay khi bạn thay đổi giới tính / tuổi và save." position="left" maxWidth={280}>
                  <Info size={11} className="text-gray-700 cursor-help ml-auto" />
                </Tooltip>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <ImplicationsPanel implications={implications} autoInsights={autoInsights} />
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <AnimatePresence>
        {showTrain && (
          <TrainModal
            universeId={universeId}
            onClose={() => setShowTrain(false)}
            onSuccess={load}
          />
        )}
        {showReset && (
          <ConfirmModal
            title="Xóa sạch hồ sơ nhân khẩu học?"
            message="Toàn bộ dữ liệu 4 tầng sẽ bị xóa. AI sẽ không còn biết gì về nhóm khán giả này. Hành động này không thể hoàn tác."
            confirmLabel="Xóa sạch"
            onConfirm={handleReset}
            onCancel={() => setShowReset(false)}
            danger={true}
          />
        )}
      </AnimatePresence>
    </div>
  )
}



