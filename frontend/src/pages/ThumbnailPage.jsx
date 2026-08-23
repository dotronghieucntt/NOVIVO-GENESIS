/**
 * ThumbnailPage — Thumbnail & Tiêu Đề (Click Trigger)
 *
 * AI sinh 2 variant A/B cho mỗi tập:
 *  - Concept thumbnail (mô tả visual, màu sắc, psychology trigger)
 *  - Tiêu đề tâm lý: curiosity / fear / transform / social / identity
 *  - Chọn A hoặc B → ghi nhận CTR sau khi đăng
 *  - Mini analytics: A vs B performance
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Image, Sparkles, Loader2, CheckCircle2, RefreshCw,
  TrendingUp, Target, Zap, Eye, Heart, Brain, Users,
  BarChart2, MousePointerClick, Copy, AlertTriangle,
  ChevronDown, ChevronUp, Info, CheckCircle,
} from 'lucide-react'
import { thumbnailApi, universeApi, productionApi } from '@/lib/api'
import { asArray, normalizeTextDeep, unwrapList } from '@/lib/normalize'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { SELECT, BTN_GHOST, ICON_BTN, cn } from '@/lib/uiTokens'

// ─── Tokens — import từ @/lib/uiTokens ────────────────────────────────────────

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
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
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-2 sm:mb-4 md:mb-5">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 min-h-[44px] rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── useCopyToClipboard ───────────────────────────────────────────────────────
function useCopyToClipboard() {
  const [copied, setCopied] = useState(false)
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success('Đã sao chép!')
      setTimeout(() => setCopied(false), 2000)
    } catch { toast.error('Không thể sao chép') }
  }
  return { copied, copy }
}

// ─── Config ───────────────────────────────────────────────────────────────────
const TRIGGER_CONFIG = {
  curiosity:  { label: 'Tò mò',    icon: Brain,      color: 'text-violet-400', bg: 'bg-violet-500/15 border-violet-500/30', preview: 'from-violet-950 via-gray-950 to-cyan-950', swatches: ['bg-violet-500', 'bg-cyan-400', 'bg-white'] },
  fear:       { label: 'FOMO',     icon: Zap,        color: 'text-red-400',    bg: 'bg-red-500/15 border-red-500/30',       preview: 'from-red-950 via-gray-950 to-slate-950',    swatches: ['bg-red-500', 'bg-gray-950', 'bg-cyan-400'] },
  transform:  { label: 'Biến đổi', icon: TrendingUp, color: 'text-emerald-400', bg: 'bg-emerald-500/15 border-emerald-500/30', preview: 'from-emerald-950 via-gray-950 to-amber-950', swatches: ['bg-emerald-400', 'bg-amber-300', 'bg-slate-950'] },
  social:     { label: 'Xã hội',   icon: Users,      color: 'text-blue-400',   bg: 'bg-blue-500/15 border-blue-500/30',     preview: 'from-blue-950 via-gray-950 to-violet-950',  swatches: ['bg-blue-400', 'bg-violet-400', 'bg-white'] },
  identity:   { label: 'Bản sắc',  icon: Heart,      color: 'text-pink-400',   bg: 'bg-pink-500/15 border-pink-500/30',     preview: 'from-pink-950 via-gray-950 to-orange-950',  swatches: ['bg-pink-400', 'bg-orange-300', 'bg-slate-950'] },
}

const TRIGGER_DESCRIPTIONS = {
  curiosity:  'Kích thích sự tò mò — người xem không thể bỏ qua vì muốn biết đáp án.',
  fear:       'FOMO / nỗi sợ mất mát — tạo cảm giác phải xem ngay hoặc bỏ lỡ.',
  transform:  'Hứa hẹn sự thay đổi, cải thiện — khán giả muốn biết cách biến đổi.',
  social:     'Liên kết xã hội, cộng đồng — tạo cảm giác thuộc về nhóm.',
  identity:   'Bản sắc / giá trị cá nhân — khán giả thấy mình trong nội dung.',
}

const DEFAULT_PREVIEW = {
  preview: 'from-slate-950 via-gray-950 to-violet-950',
  swatches: ['bg-violet-400', 'bg-cyan-400', 'bg-white'],
}

const PANEL_ACTION =
  'inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed'

const PRIMARY_ACTION =
  `${PANEL_ACTION} border-violet-500/30 bg-violet-600/20 text-violet-200 hover:bg-violet-600/30 hover:text-white`

// Local touch-target augmentation for ICON_BTN (base token has no min-h) — keeps
// icon-only buttons tappable (~40px) on mobile without touching the shared token.
const ICON_BTN_TOUCH = cn(ICON_BTN, 'min-h-[40px] min-w-[40px] inline-flex items-center justify-center')

const normalizeThumbnailData = (value) => normalizeTextDeep(value)

// ─── Variant Card ─────────────────────────────────────────────────────────────
function VariantCard({ variant, label, isSelected, onSelect, onCTR }) {
  const [ctr, setCtr] = useState(variant.ctr != null ? String(variant.ctr) : '')
  const [savingCtr, setSavingCtr] = useState(false)
  const [expanded, setExpanded] = useState(true)
  const [confirmSelect, setConfirmSelect] = useState(false)
  const { copied, copy } = useCopyToClipboard()
  const trigger = TRIGGER_CONFIG[variant.psychology_trigger] || {}
  const TriggerIcon = trigger.icon || Zap
  const preview = trigger.preview ? trigger : DEFAULT_PREVIEW
  const overlayText = variant.text_overlay || (variant.title || '').split(' ').slice(0, 4).join(' ') || `Variant ${label}`

  const saveCTR = async () => {
    const val = parseFloat(ctr)
    if (isNaN(val) || val < 0 || val > 100) { toast.error('CTR phải từ 0–100%'); return }
    setSavingCtr(true)
    try {
      await onCTR(val)
      toast.success('Đã lưu CTR!')
    } catch { toast.error('Không thể lưu CTR') } finally { setSavingCtr(false) }
  }

  return (
    <>
      <motion.div
        layout
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className={`rounded-xl border overflow-hidden transition-all ${
          isSelected
            ? 'border-violet-500/70 shadow-lg shadow-violet-500/10'
            : 'border-gray-800 hover:border-gray-700'
        } bg-gray-900/95`}
      >
        {/* Card Header */}
        <div className={`px-3 sm:px-4 py-3 flex items-center justify-between gap-2 ${isSelected ? 'bg-violet-500/10' : 'bg-gray-900'}`}>
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-lg bg-violet-500/15 text-lg font-black text-violet-300">{label}</span>
            {isSelected && (
              <Tooltip text="Variant này đang được chọn để sử dụng cho bài đăng." position="right" maxWidth={220}>
                <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 cursor-default whitespace-nowrap">
                  <CheckCircle2 size={10} /> Đang dùng
                </span>
              </Tooltip>
            )}
          </div>
          <div className="flex items-center justify-end gap-1.5">
            {trigger.label && (
              <Tooltip text={TRIGGER_DESCRIPTIONS[variant.psychology_trigger] || trigger.label} position="bottom" maxWidth={240}>
                <span className={`hidden sm:inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border cursor-default whitespace-nowrap ${trigger.bg} ${trigger.color}`}>
                  <TriggerIcon size={10} />
                  {trigger.label}
                </span>
              </Tooltip>
            )}
            <Tooltip text="Sao chép tiêu đề này." position="left" maxWidth={180}>
              <button onClick={() => copy(variant.title || '')} className={ICON_BTN_TOUCH} aria-label={`Sao chép tiêu đề variant ${label}`}>
                {copied ? <CheckCircle size={13} className="text-emerald-400" /> : <Copy size={13} />}
              </button>
            </Tooltip>
            <Tooltip text={expanded ? 'Thu gọn chi tiết.' : 'Mở rộng chi tiết.'} position="left" maxWidth={180}>
              <button onClick={() => setExpanded(e => !e)} className={ICON_BTN_TOUCH} aria-label={expanded ? 'Thu gọn chi tiết' : 'Mở rộng chi tiết'}>
                {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </Tooltip>
          </div>
        </div>

        <div className="px-3 sm:px-4 pt-3">
          <div className={`relative flex h-32 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br ${preview.preview}`}>
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_28%_24%,rgba(255,255,255,0.20),transparent_28%),linear-gradient(110deg,rgba(255,255,255,0.13)_0_1px,transparent_1px_32px)]" />
            <div className="relative z-10 flex h-full w-full flex-col justify-between p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-white/80">Variant {label}</span>
                {trigger.label && (
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${trigger.bg} ${trigger.color}`}>{trigger.label}</span>
                )}
              </div>
              <div>
                <p className="max-w-[82%] text-lg font-black uppercase leading-tight text-white drop-shadow-lg break-words">
                  {overlayText}
                </p>
                <div className="mt-2 flex gap-1.5">
                  {preview.swatches.map((swatch) => (
                    <span key={swatch} className={`h-3 w-3 rounded-full border border-white/30 ${swatch}`} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Title — always visible */}
        <div className="px-3 sm:px-4 pt-3 pb-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Tiêu đề</p>
          <p className="text-base font-bold text-white leading-snug break-words">{variant.title}</p>
        </div>

        {/* Expandable details */}
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="px-3 sm:px-4 pb-4 space-y-3">
                {variant.thumbnail_concept && (
                  <div className="rounded-xl bg-gray-950 border border-gray-800 p-3">
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                      <Image size={11} /> Concept Visual
                    </p>
                    <p className="text-xs text-gray-300 leading-relaxed break-words">{variant.thumbnail_concept}</p>
                  </div>
                )}
                {variant.color_palette && (
                  <div className="rounded-xl bg-gray-950 border border-gray-800 p-3">
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Bảng màu</p>
                    <p className="text-xs text-gray-300 break-words">
                      {Array.isArray(variant.color_palette)
                        ? variant.color_palette.join(' · ')
                        : variant.color_palette}
                    </p>
                  </div>
                )}
                {variant.why_it_works && (
                  <div className="flex items-start gap-2 sm:gap-3 md:gap-4 p-2.5 bg-violet-500/5 border border-violet-500/20 rounded-xl">
                    <Info size={11} className="text-violet-400 mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-violet-300 italic leading-relaxed break-words">{variant.why_it_works}</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Actions footer */}
        <div className="px-3 sm:px-4 py-3 border-t border-gray-800 grid grid-cols-1 sm:grid-cols-[auto_minmax(0,1fr)] gap-2">
          {!isSelected && (
            <Tooltip text={`Chọn variant ${label} này — đây sẽ là thumbnail và tiêu đề chính thức cho tập này.`} position="top" maxWidth={260}>
              <button
                onClick={() => setConfirmSelect(true)}
                className={`${PANEL_ACTION} w-full border-violet-500/30 bg-violet-500/15 text-violet-300 hover:bg-violet-500/25 hover:text-white`}
              >
                <CheckCircle2 size={12} /> Chọn {label}
              </button>
            </Tooltip>
          )}
          <div className={`flex min-w-0 items-center gap-1.5 ${isSelected ? 'sm:col-span-2' : ''}`}>
            <Tooltip text="Nhập CTR (Click-Through Rate) thực tế sau khi đăng bài — dùng để so sánh hiệu quả A vs B và cải thiện AI." position="top" maxWidth={280}>
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                <MousePointerClick size={12} className="text-gray-500 flex-shrink-0" />
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={ctr}
                  onChange={e => setCtr(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && saveCTR()}
                  placeholder="CTR %"
                  className="h-10 w-full rounded-lg border border-gray-700 bg-gray-950 px-2 text-xs text-gray-200 placeholder-gray-600 transition-colors focus:outline-none focus:border-violet-500/50"
                />
              </div>
            </Tooltip>
            <Tooltip text="Lưu CTR thực tế — nhấn Enter để lưu nhanh." position="top" maxWidth={200}>
              <button
                onClick={saveCTR}
                disabled={savingCtr || !ctr}
                className="inline-flex h-10 min-w-12 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 text-xs font-semibold text-emerald-400 transition-colors hover:bg-emerald-500/25 disabled:opacity-40"
              >
                {savingCtr ? <Loader2 size={10} className="animate-spin" /> : 'Lưu'}
              </button>
            </Tooltip>
          </div>
        </div>
      </motion.div>

      <AnimatePresence>
        {confirmSelect && (
          <ConfirmModal
            title={`Chọn Variant ${label}?`}
            message={`Variant ${label} sẽ được chọn làm thumbnail và tiêu đề chính thức cho tập này. Bạn vẫn có thể thay đổi sau.`}
            onConfirm={() => { setConfirmSelect(false); onSelect() }}
            onCancel={() => setConfirmSelect(false)}
            confirmLabel={`Chọn ${label}`}
            danger={false}
          />
        )}
      </AnimatePresence>
    </>
  )
}

// ─── Episode Variants Panel ────────────────────────────────────────────────────
function EpisodeVariantsPanel({ episodeId }) {
  const [variants, setVariants] = useState([])
  const [generating, setGenerating] = useState(false)
  const [autoSelecting, setAutoSelecting] = useState(false)
  const [loading, setLoading] = useState(false)
  const [confirmAutoSelect, setConfirmAutoSelect] = useState(false)
  const [confirmRegenerate, setConfirmRegenerate] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await thumbnailApi.getVariants(episodeId)
      setVariants(normalizeThumbnailData(unwrapList(r.data)))
    } catch { } finally { setLoading(false) }
  }, [episodeId])

  useEffect(() => { load() }, [load])

  const generate = async () => {
    setConfirmRegenerate(false)
    setGenerating(true)
    try {
      const r = await thumbnailApi.generateVariants(episodeId)
      setVariants(normalizeThumbnailData(Array.isArray(r.data) ? r.data : (asArray(r.data?.variants))))
      toast.success('Đã sinh 2 variant A/B!')
    } catch { toast.error('Không thể sinh variants') } finally { setGenerating(false) }
  }

  const select = async (variant) => {
    try {
      await thumbnailApi.selectVariant(episodeId, variant)
      toast.success(`Đã chọn variant ${variant.toUpperCase()}`)
      load()
    } catch { toast.error('Không thể chọn variant') }
  }

  const updateCTR = async (variant, ctr) => {
    await thumbnailApi.updateCTR(episodeId, { variant, ctr })
    load()
  }

  const autoSelectWinner = async () => {
    setConfirmAutoSelect(false)
    setAutoSelecting(true)
    try {
      const r = await thumbnailApi.autoSelectWinner(episodeId)
      const winner = normalizeThumbnailData(r.data?.winner)
      toast.success(winner
        ? `Variant ${winner.variant?.toUpperCase()} thắng cuộc (CTR cao hơn)`
        : 'Đã chọn variant thắng cuộc')
      load()
    } catch { toast.error('Không thể tự chọn variant thắng cuộc') } finally { setAutoSelecting(false) }
  }

  const varA = variants.find(v => v.variant === 'A')
  const varB = variants.find(v => v.variant === 'B')
  const hasVariants = variants.length > 0

  return (
    <div>
      {/* Panel Header */}
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-xl border border-violet-500/20 bg-violet-500/10">
            <Image size={16} className="text-violet-400" />
          </span>
          <h2 className="min-w-0 text-sm font-bold text-white sm:text-base">A/B Thumbnail & Tiêu Đề</h2>
          {hasVariants && (
            <span className="flex-shrink-0 rounded-full bg-gray-800 px-2 py-0.5 text-xs text-gray-500">{variants.length} variants</span>
          )}
        </div>
        <div className="grid grid-cols-[40px_minmax(0,1fr)] gap-2 sm:flex sm:items-center sm:justify-end">
          <Tooltip text="Làm mới dữ liệu variants." position="bottom" className="w-10">
            <button onClick={load} disabled={loading} className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-gray-800 text-gray-500 transition-colors hover:bg-gray-800 hover:text-white disabled:opacity-40" aria-label="Làm mới variants">
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
          {hasVariants && (
            <Tooltip text="AI tự động phân tích CTR và chọn variant thắng cuộc — cần đã nhập CTR cho cả 2 variant." position="bottom" maxWidth={280} className="min-w-0">
              <button
                onClick={() => setConfirmAutoSelect(true)}
                disabled={autoSelecting}
                className={`${PANEL_ACTION} w-full border-gray-700 text-gray-400 hover:bg-gray-800 hover:text-white sm:w-auto`}
              >
                {autoSelecting ? <Loader2 size={12} className="animate-spin" /> : <Target size={12} />}
                Tự chọn thắng cuộc
              </button>
            </Tooltip>
          )}
          <Tooltip text={hasVariants
            ? 'Tạo lại 2 variant A/B mới — AI dùng dữ liệu tập, từ khóa xu hướng và 5 trigger tâm lý.'
            : 'AI sinh 2 variant A/B — dùng 5 trigger tâm lý: tò mò, FOMO, biến đổi, xã hội, bản sắc.'}
            position="bottom" maxWidth={300} className={hasVariants ? 'col-span-2 sm:col-span-1' : 'min-w-0'}>
            <button
              onClick={() => hasVariants ? setConfirmRegenerate(true) : generate()}
              disabled={generating}
              className={`${PRIMARY_ACTION} w-full sm:w-auto`}
            >
              {generating ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
              {generating ? 'Đang sinh...' : hasVariants ? 'Sinh lại A/B' : 'Sinh A/B'}
            </button>
          </Tooltip>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-10 gap-2 sm:gap-3 md:gap-4 text-gray-500">
          <Loader2 size={16} className="animate-spin" /> Đang tải...
        </div>
      )}

      {!loading && !hasVariants && (
        <div className="text-center py-16 rounded-xl border border-dashed border-gray-800">
          <Image size={32} className="mx-auto mb-3 opacity-20 text-gray-400" />
          <p className="text-sm text-gray-400 mb-1">Chưa có variant nào</p>
          <p className="text-xs text-gray-600">Bấm "Sinh A/B" để AI tạo 2 phiên bản thumbnail + tiêu đề tâm lý</p>
        </div>
      )}

      {!loading && hasVariants && (
        <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {varA && (
            <VariantCard
              variant={varA} label="A"
              isSelected={varA.selected}
              onSelect={() => select('A')}
              onCTR={(ctr) => updateCTR('A', ctr)}
            />
          )}
          {varB && (
            <VariantCard
              variant={varB} label="B"
              isSelected={varB.selected}
              onSelect={() => select('B')}
              onCTR={(ctr) => updateCTR('B', ctr)}
            />
          )}
        </div>
      )}

      {/* CTR Comparison */}
      {varA?.ctr != null && varB?.ctr != null && (
        <div className="rounded-xl border border-gray-800 bg-gray-900 p-3 sm:p-4 md:p-5">
          <p className="text-xs font-semibold text-gray-400 mb-3 flex items-center gap-1.5">
            <BarChart2 size={13} className="text-violet-400" /> So sánh CTR thực tế
          </p>
          <div className="space-y-2 sm:space-y-3 md:space-y-4">
            {[
              { l: 'A', v: varA.ctr, sel: varA.selected, color: 'bg-violet-500' },
              { l: 'B', v: varB.ctr, sel: varB.selected, color: 'bg-cyan-500' },
            ].map(item => (
              <div key={item.l} className="grid grid-cols-[1.25rem_minmax(0,1fr)_3rem_1rem] items-center gap-2 sm:gap-3">
                <span className={`text-xs font-black ${item.sel ? 'text-violet-400' : 'text-gray-500'}`}>{item.l}</span>
                <div className="flex-1 h-3 rounded-full bg-gray-800 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }} animate={{ width: `${Math.min(item.v, 100)}%` }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                    className={`h-full rounded-full ${item.sel ? item.color : 'bg-gray-600'}`}
                  />
                </div>
                <span className={`text-xs font-bold w-12 text-right ${item.sel ? 'text-white' : 'text-gray-500'}`}>
                  {item.v.toFixed(1)}%
                </span>
                <span className="text-xs text-violet-400 font-semibold">{item.sel ? '✓' : ''}</span>
              </div>
            ))}
          </div>
          {varA.ctr !== varB.ctr && (
            <p className="text-xs text-gray-500 mt-3">
              Variant {varA.ctr > varB.ctr ? 'A' : 'B'} hiệu quả hơn{' '}
              <span className="text-emerald-400 font-semibold">
                +{Math.abs(varA.ctr - varB.ctr).toFixed(1)}%
              </span>
            </p>
          )}
        </div>
      )}

      <AnimatePresence>
        {confirmAutoSelect && (
          <ConfirmModal
            title="Tự động chọn variant thắng cuộc?"
            message="AI sẽ so sánh CTR của cả 2 variant và tự động chọn variant có CTR cao hơn. Cần đã nhập CTR cho cả A và B."
            onConfirm={autoSelectWinner}
            onCancel={() => setConfirmAutoSelect(false)}
            confirmLabel="Tự chọn thắng cuộc"
            danger={false}
          />
        )}
        {confirmRegenerate && (
          <ConfirmModal
            title="Sinh lại variant A/B?"
            message="Tất cả variants hiện tại sẽ bị xóa và AI sẽ sinh 2 variant mới. Dữ liệu CTR đã nhập sẽ bị mất."
            onConfirm={generate}
            onCancel={() => setConfirmRegenerate(false)}
            confirmLabel="Sinh lại"
            danger={true}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── All Variants View ────────────────────────────────────────────────────────
function AllVariantsView({ universeId }) {
  const [allVariants, setAllVariants] = useState([])
  const [loading, setLoading] = useState(false)
  const [filterTrigger, setFilterTrigger] = useState('')
  const [filterSelected, setFilterSelected] = useState('')

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const r = await thumbnailApi.listAll({ universe_id: parseInt(universeId) })
      setAllVariants(normalizeThumbnailData(unwrapList(r.data)))
    } catch { toast.error('Không thể tải danh sách') } finally { setLoading(false) }
  }, [universeId])

  useEffect(() => { load() }, [load])

  const filtered = asArray(allVariants).filter(v => {
    if (filterTrigger && v.psychology_trigger !== filterTrigger) return false
    if (filterSelected === 'yes' && !v.is_selected && !v.selected) return false
    if (filterSelected === 'no' && (v.is_selected || v.selected)) return false
    return true
  })

  return (
    <div>
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,180px)_minmax(0,180px)_auto_1fr] sm:items-center">
        <Tooltip text="Lọc theo trigger tâm lý." position="bottom" maxWidth={200} className="w-full">
          <select value={filterTrigger} onChange={e => setFilterTrigger(e.target.value)} className={`${SELECT} h-10 w-full text-xs`}>
            <option value="">Tất cả trigger</option>
            {Object.entries(TRIGGER_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </Tooltip>
        <Tooltip text="Lọc theo trạng thái đã chọn." position="bottom" maxWidth={200} className="w-full">
          <select value={filterSelected} onChange={e => setFilterSelected(e.target.value)} className={`${SELECT} h-10 w-full text-xs`}>
            <option value="">Tất cả trạng thái</option>
            <option value="yes">Đã chọn</option>
            <option value="no">Chưa chọn</option>
          </select>
        </Tooltip>
        <Tooltip text="Làm mới danh sách." position="bottom">
          <button onClick={load} className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-gray-800 text-gray-500 transition-colors hover:bg-gray-800 hover:text-white" aria-label="Làm mới danh sách">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </Tooltip>
        <span className="text-xs text-gray-500 sm:justify-self-end">{filtered.length} / {allVariants.length} variants</span>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 size={24} className="animate-spin text-violet-400" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 rounded-xl border border-dashed border-gray-800 text-gray-500">
          <Image size={28} className="mx-auto mb-2 opacity-20" />
          <p className="text-sm">Chưa có variant nào trong universe này</p>
        </div>
      ) : (
        <div className="space-y-2 sm:space-y-3">
          {filtered.map(v => {
            const t = TRIGGER_CONFIG[v.psychology_trigger] || {}
            const TIcon = t.icon || Zap
            const sel = v.is_selected || v.selected
            return (
              <div key={v.id} className={`grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-xl border p-3 transition-colors sm:grid-cols-[auto_minmax(0,1fr)_auto] ${sel ? 'border-violet-500/30 bg-violet-500/5' : 'border-gray-800 bg-gray-900 hover:border-gray-700'}`}>
                <Tooltip text={`Variant ${v.variant}`} position="right" maxWidth={100}>
                  <span className={`text-xs font-black px-2 py-1 rounded-lg flex-shrink-0 cursor-default ${v.variant === 'A' ? 'bg-violet-500/15 text-violet-400' : 'bg-cyan-500/15 text-cyan-400'}`}>
                    {v.variant}
                  </span>
                </Tooltip>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white leading-snug line-clamp-2">{v.title}</p>
                  <div className="flex items-center gap-2 sm:gap-3 mt-1 flex-wrap">
                    <span className="text-xs text-gray-500">Tập #{v.episode_id}</span>
                    {t.label && (
                      <Tooltip text={TRIGGER_DESCRIPTIONS[v.psychology_trigger] || t.label} position="top" maxWidth={220}>
                        <span className={`inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-full border cursor-default ${t.bg} ${t.color}`}>
                          <TIcon size={10} /> {t.label}
                        </span>
                      </Tooltip>
                    )}
                  </div>
                </div>
                <div className="col-span-2 flex items-center justify-between gap-3 text-left sm:col-span-1 sm:flex-col sm:items-end sm:justify-start sm:text-right">
                  {sel && <p className="text-xs text-violet-400 font-semibold">✓ Đã chọn</p>}
                  {v.ctr != null && (
                    <Tooltip text="CTR thực tế đã ghi nhận sau khi đăng bài." position="left" maxWidth={200}>
                      <p className="text-xs text-gray-400 cursor-default">
                        <Eye size={9} className="inline mr-0.5" />CTR: <span className="text-emerald-400 font-semibold">{v.ctr.toFixed(1)}%</span>
                      </p>
                    </Tooltip>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function ThumbnailPage() {
  const [universes, setUniverses] = useState([])
  const [universeId, setUniverseId] = useState('')
  const [episodes, setEpisodes] = useState([])
  const [episodeId, setEpisodeId] = useState('')
  const [tab, setTab] = useState('episode')

  useEffect(() => {
    universeApi.listUniverses().then(r => {
      const list = normalizeThumbnailData(unwrapList(r.data))
      setUniverses(list)
      if (list.length > 0) setUniverseId(String(list[0].id))
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!universeId) { setEpisodes([]); setEpisodeId(''); return }
    productionApi.listEpisodes({ universe_id: parseInt(universeId), limit: 50 })
      .then(r => {
        const list = normalizeThumbnailData(Array.isArray(r.data) ? r.data : (asArray(r.data?.items).length ? r.data.items : (asArray(r.data?.episodes))))
        setEpisodes(list)
        // Always resolve from the fresh list — otherwise switching to a universe
        // with zero (or different) episodes leaves episodeId pointing at a
        // stale episode from the previously-selected universe.
        setEpisodeId(list.length > 0 ? String(list[0].id) : '')
      }).catch(() => { setEpisodes([]); setEpisodeId('') })
  }, [universeId])

  const TABS = [
    { k: 'episode', l: 'Theo tập' },
    { k: 'all',     l: 'Tất cả' },
  ]

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden bg-gray-950">
      {/* Header */}
      <div className="flex flex-shrink-0 items-center gap-3 border-b border-gray-800 px-3 py-3 sm:px-6 sm:py-4">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border border-violet-500/20 bg-violet-500/15">
          <Image size={18} className="text-violet-400" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-bold text-white sm:text-lg truncate">Thumbnail & Tiêu Đề</h1>
          <p className="line-clamp-2 text-xs leading-relaxed text-gray-500">AI sinh A/B variants tâm lý học — Theo dõi CTR thực tế</p>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="grid flex-shrink-0 grid-cols-1 gap-2 border-b border-gray-800 bg-gray-900/50 px-3 py-3 sm:grid-cols-2 sm:px-6 xl:grid-cols-[220px_minmax(260px,1fr)_auto]">
        <Tooltip text="Chọn vũ trụ nội dung để làm việc." position="bottom" maxWidth={220} className="w-full">
          <select
            value={universeId}
            onChange={e => setUniverseId(e.target.value)}
            className={`${SELECT} h-10 w-full text-xs sm:text-sm`}
          >
            <option value="">— Chọn Universe —</option>
            {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </Tooltip>

        {tab === 'episode' && (
          <Tooltip text="Chọn tập để sinh hoặc xem thumbnail A/B variants." position="bottom" maxWidth={240} className="w-full">
            <select
              value={episodeId}
              onChange={e => setEpisodeId(e.target.value)}
              className={`${SELECT} h-10 w-full text-xs sm:text-sm`}
            >
              <option value="">— Chọn tập —</option>
              {episodes.map(e => (
                <option key={e.id} value={e.id}>
                  Tập #{e.episode_number} — {e.title || 'Chưa đặt tên'}
                </option>
              ))}
            </select>
          </Tooltip>
        )}

        <div className={`${tab === 'episode' ? 'sm:col-span-2 xl:col-span-1' : 'sm:col-span-1 xl:col-span-1 xl:col-start-3'} grid grid-cols-2 gap-1 rounded-xl border border-gray-800 bg-gray-900 p-1 xl:ml-auto`}>
          {TABS.map(t => (
            <Tooltip key={t.k} text={t.k === 'episode' ? 'Xem và sinh A/B variant cho từng tập cụ thể.' : 'Xem tất cả thumbnail variants trong universe này.'} position="bottom" maxWidth={220} className="w-full">
              <button
                onClick={() => setTab(t.k)}
                className={`min-h-[40px] w-full whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-all ${tab === t.k ? 'bg-violet-600 text-white shadow' : 'text-gray-400 hover:bg-gray-800 hover:text-white'}`}
              >
                {t.l}
              </button>
            </Tooltip>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-5 xl:p-6">
        {tab === 'episode' && (
          episodeId ? (
            <EpisodeVariantsPanel key={episodeId} episodeId={parseInt(episodeId)} />
          ) : (
            <div className="text-center py-20 text-gray-500">
              <Image size={36} className="mx-auto mb-3 sm:mb-4 md:mb-5 opacity-20" />
              <p className="text-sm mb-1">Chọn Universe và Tập để sinh A/B thumbnail</p>
              <p className="text-xs text-gray-600">AI sử dụng 5 trigger tâm lý học để tối ưu CTR</p>
            </div>
          )
        )}

        {tab === 'all' && universeId && (
          <AllVariantsView key={universeId} universeId={universeId} />
        )}

        {tab === 'all' && !universeId && (
          <div className="text-center py-20 text-gray-500">
            <Image size={36} className="mx-auto mb-3 opacity-20" />
            <p className="text-sm">Chọn Universe để xem tất cả variants</p>
          </div>
        )}
      </div>
    </div>
  )
}



