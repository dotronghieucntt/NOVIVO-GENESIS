/**
 * Hệ Thống Mở — Module 16
 * External signals + AI-generated creative proposals.
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Rss, Lightbulb, Plus, Trash2, RefreshCw, Loader2, Sparkles,
  CheckCircle2, XCircle, Clock, Link2, Filter, ThumbsUp, ThumbsDown, Pause, AlertTriangle,
  Shuffle, RefreshCcwDot, CalendarClock, Radar, Wand2,
} from 'lucide-react'
import { openSystemApi, universeApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, INPUT_LG, SELECT, BTN_GHOST, ICON_BTN, cn } from '@/lib/uiTokens'

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xóa', danger = true }) {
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
        className='bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl'
        onClick={e => e.stopPropagation()}>
        <div className='flex flex-col items-center gap-3 mb-2 sm:mb-3 md:mb-4'>
          <div className='w-10 h-10 rounded-xl flex items-center justify-center bg-red-500/15'>
            <AlertTriangle size={20} className='text-red-400' />
          </div>
          <h3 className='text-sm font-semibold text-white text-center break-words'>{title}</h3>
          <p className='text-xs text-gray-500 text-center leading-relaxed break-words'>{message}</p>
        </div>
        <div className='flex gap-2 sm:gap-3 md:gap-4'>
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button onClick={onConfirm} className='flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] bg-red-600 hover:bg-red-500 text-white transition-all'>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

const VERDICT_CFG = {
  PENDING:        { label: 'Chờ duyệt',      icon: Clock,         color: 'text-white/50',   bg: 'bg-white/5' },
  HAY:            { label: 'Hay!',             icon: ThumbsUp,      color: 'text-green-400',  bg: 'bg-green-500/10' },
  KHONG_HAY:      { label: 'Không hay',        icon: ThumbsDown,    color: 'text-rose-400',   bg: 'bg-rose-500/10' },
  CHUA_PHAI_LUC:  { label: 'Chưa phải lúc',   icon: Pause,         color: 'text-amber-400',  bg: 'bg-amber-500/10' },
}

function VerdictBadge({ verdict }) {
  const cfg = VERDICT_CFG[verdict] ?? VERDICT_CFG.PENDING
  const Icon = cfg.icon
  return <span className={cn('flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full shrink-0', cfg.color, cfg.bg)}><Icon size={10} />{cfg.label}</span>
}

// ─── Signal Card ──────────────────────────────────────────────────────────────
function SignalCard({ signal, onDelete }) {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [deleting, setDeleting] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)

  async function doDelete() {
    setDeleting(true)
    try {
      await openSystemApi.deleteSignal(signal.id)
      toast.success('Đã xóa.')
      onDelete()
    } catch { toast.error('Xóa thất bại.') }
    finally { setDeleting(false); setConfirmDel(false) }
  }

  return (
    <div className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 flex items-start gap-3 hover:bg-white/[0.05] transition-colors">
      <Rss size={14} className="text-cyan-400 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-xs font-medium text-white/90 truncate">{signal.title ?? signal.content ?? 'Signal'}</div>
        {signal.source_domain && <div className="text-[10px] text-white/30 mt-0.5 break-words">{signal.source_domain}</div>}
        {(signal.tags || []).length > 0 && <span className="text-[10px] text-white/40 italic break-words">{signal.tags.join(', ')}</span>}
      </div>
      {isAdmin && (
        <Tooltip text="Xóa signal này." position="left">
          <button onClick={() => setConfirmDel(true)} disabled={deleting} className="text-white/20 hover:text-rose-400 transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg shrink-0">
            {deleting ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
          </button>
        </Tooltip>
      )}
      <AnimatePresence>
        {confirmDel && (
          <ConfirmModal
            title="Xóa signal này?"
            message={`Signal "${signal.title ?? signal.content}" sẽ bị xóa.`}
            onConfirm={doDelete}
            onCancel={() => setConfirmDel(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Proposal Card ────────────────────────────────────────────────────────────
function ProposalCard({ proposal, universes, onRefresh }) {
  const [judging, setJudging] = useState(false)

  async function judge(verdict) {
    setJudging(true)
    try {
      await openSystemApi.judgeProposal(proposal.id, { verdict })
      toast.success(`Đã đánh giá: ${VERDICT_CFG[verdict]?.label}`)
      onRefresh()
    } catch { toast.error('Đánh giá thất bại.') }
    finally { setJudging(false) }
  }

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 sm:p-4 md:p-5 space-y-3">
      <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-white/90 break-words">{proposal.title ?? 'Ý tưởng'}</div>
          {proposal.description && <div className="text-xs text-white/50 mt-1 break-words">{proposal.description}</div>}
        </div>
        <VerdictBadge verdict={proposal.founder_verdict} />
      </div>
      {proposal.inspiration_chain && (
        <div className="text-[10px] text-white/30 border-l-2 border-cyan-500/30 pl-2 break-words">
          Cảm hứng từ: {proposal.inspiration_chain}
        </div>
      )}
      {proposal.founder_verdict === 'PENDING' && (
        <div className="flex flex-wrap gap-2 sm:gap-3">
          <Tooltip text="Đánh giá ý tưởng này là hay." position="top" className="flex-1 min-w-[30%] sm:flex-none sm:min-w-0">
            <button onClick={() => judge('HAY')} disabled={judging} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg text-xs bg-green-600/30 hover:bg-green-600/50 text-green-300 disabled:opacity-50 transition-colors min-h-[40px] sm:min-h-0">
              <ThumbsUp size={12} /> Hay!
            </button>
          </Tooltip>
          <Tooltip text="Ý tưởng này không phù hợp." position="top" className="flex-1 min-w-[30%] sm:flex-none sm:min-w-0">
            <button onClick={() => judge('KHONG_HAY')} disabled={judging} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg text-xs bg-rose-600/30 hover:bg-rose-600/50 text-rose-300 disabled:opacity-50 transition-colors min-h-[40px] sm:min-h-0">
              <ThumbsDown size={12} /> Không hay
            </button>
          </Tooltip>
          <Tooltip text="Ý tưởng chưa phù hợp thời điểm này." position="top" maxWidth={200} className="flex-1 min-w-[30%] sm:flex-none sm:min-w-0">
            <button onClick={() => judge('CHUA_PHAI_LUC')} disabled={judging} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg text-xs bg-amber-600/30 hover:bg-amber-600/50 text-amber-300 disabled:opacity-50 transition-colors min-h-[40px] sm:min-h-0">
              <Pause size={12} /> Chưa phải lúc
            </button>
          </Tooltip>
        </div>
      )}
    </div>
  )
}

// ─── 5 Nguồn Sáng Tạo ─────────────────────────────────────────────────────────
// Backend đã có 4 generator + 2 catalog từ đầu nhưng chưa có giao diện nào gọi tới.
// Mỗi generator vừa trả kết quả để đọc ngay, vừa lưu thành Proposal chờ Founder duyệt.

function SourceResult({ result }) {
  if (!result) return null
  if (result.error) {
    return (
      <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300 break-words">
        AI lỗi: {result.error}
      </div>
    )
  }
  const extras = []
  if (result.why_surprising)    extras.push(['Vì sao bất ngờ', result.why_surprising])
  if (result.intersection)      extras.push(['Giao điểm', result.intersection])
  if (result.potential_angle)   extras.push(['Góc khai thác', result.potential_angle])
  if (result.inspiration_chain) extras.push(['Chuỗi cảm hứng', result.inspiration_chain])

  return (
    <div className="rounded-lg border border-cyan-500/25 bg-cyan-500/[0.06] px-3 py-2.5 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-semibold text-cyan-200 break-words min-w-0">{result.title ?? 'Kết quả'}</div>
        {typeof result.ai_confidence === 'number' && (
          <span className="text-[10px] text-white/40 shrink-0">Tự tin {result.ai_confidence}/10</span>
        )}
      </div>
      {result.description && (
        <p className="text-[11px] text-white/60 leading-relaxed break-words whitespace-pre-wrap">{result.description}</p>
      )}
      {extras.map(([label, val]) => (
        <div key={label} className="text-[10px] text-white/45 break-words">
          <span className="text-white/30">{label}: </span>{typeof val === 'string' ? val : JSON.stringify(val)}
        </div>
      ))}
      {Array.isArray(result.inversions) && result.inversions.length > 0 && (
        <ul className="space-y-1 pt-1">
          {result.inversions.map((inv, i) => (
            <li key={i} className="text-[10px] text-white/50 break-words">
              • {typeof inv === 'string' ? inv : (inv.inversion ?? JSON.stringify(inv))}
            </li>
          ))}
        </ul>
      )}
      {result.id && (
        <div className="text-[10px] text-green-400/70 pt-1">
          Đã lưu thành ý tưởng chờ duyệt (#{result.id}) — xem tab "Ý Tưởng AI".
        </div>
      )}
    </div>
  )
}

function PeripheralResult({ result }) {
  if (!result) return null
  if (result.error) {
    return (
      <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300 break-words">
        AI lỗi: {result.error}
      </div>
    )
  }
  const opportunities = result.opportunities ?? []
  if (opportunities.length === 0) {
    return <div className="text-[11px] text-white/30 px-1">AI không tìm được vùng ngoại vi nào — thử lại hoặc chọn vùng khác.</div>
  }
  const COMPETITION = { low: 'text-green-400', medium: 'text-amber-400', high: 'text-rose-400' }
  return (
    <div className="space-y-2">
      {opportunities.map((o, i) => (
        <div key={i} className="rounded-lg border border-cyan-500/25 bg-cyan-500/[0.06] px-3 py-2.5 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-semibold text-cyan-200 break-words min-w-0">{o.zone}</div>
            {o.competition && (
              <span className={cn('text-[10px] shrink-0', COMPETITION[o.competition] ?? 'text-white/40')}>
                Cạnh tranh: {o.competition}
              </span>
            )}
          </div>
          {o.latent_need       && <div className="text-[10px] text-white/50 break-words"><span className="text-white/30">Nhu cầu tiềm ẩn: </span>{o.latent_need}</div>}
          {o.why_empty         && <div className="text-[10px] text-white/50 break-words"><span className="text-white/30">Vì sao còn trống: </span>{o.why_empty}</div>}
          {o.content_angle     && <div className="text-[10px] text-white/60 break-words"><span className="text-white/30">Content có thể làm: </span>{o.content_angle}</div>}
          {o.audience_estimate && <div className="text-[10px] text-white/40 break-words">Ước lượng khán giả: {o.audience_estimate}</div>}
        </div>
      ))}
      {(result.saved_proposals ?? []).length > 0 && (
        <div className="text-[10px] text-green-400/70 px-1">
          Đã lưu {result.saved_proposals.length} ý tưởng chờ duyệt — xem tab "Ý Tưởng AI".
        </div>
      )}
    </div>
  )
}

function SourceCard({ title, subtitle, icon: Icon, accent, children }) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 sm:p-4 space-y-3">
      <div className="flex items-start gap-2.5">
        <Icon size={15} className={cn('mt-0.5 shrink-0', accent)} />
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white/90 break-words">{title}</div>
          <div className="text-[10px] text-white/35 mt-0.5 break-words">{subtitle}</div>
        </div>
      </div>
      {children}
    </div>
  )
}

function CreativeSourcesTab({ universeId, onRefresh }) {
  const [domains, setDomains] = useState({})
  const [zones, setZones]     = useState([])
  const [busy, setBusy]       = useState('')   // key of the generator currently running
  const [results, setResults] = useState({})   // key -> last result

  const [combine, setCombine]       = useState({ element_a: '', element_b: '' })
  const [paradox, setParadox]       = useState('')
  const [future, setFuture]         = useState({ topic: '', target_year: 2034 })
  const [scanDomain, setScanDomain] = useState('')

  useEffect(() => {
    openSystemApi.domains().then(r => setDomains(r.data ?? {})).catch(() => {})
    openSystemApi.peripheralZones().then(r => setZones(r.data ?? [])).catch(() => {})
  }, [])

  const run = useCallback(async (key, fn) => {
    setBusy(key)
    try {
      const r = await fn()
      setResults(p => ({ ...p, [key]: r.data }))
      if (r.data?.error) toast.error('AI không trả về kết quả dùng được.')
      else {
        toast.success('Xong! Ý tưởng đã được lưu vào danh sách chờ duyệt.')
        onRefresh?.()
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Gọi AI thất bại.')
    } finally {
      setBusy('')
    }
  }, [onRefresh])

  const uid = universeId || undefined
  const domainKeys = Object.keys(domains)

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-white/35 px-1 leading-relaxed">
        Bốn kỹ thuật sinh ý tưởng có chủ đích. Mỗi lần chạy, AI vừa trả kết quả đọc ngay,
        vừa lưu thành ý tưởng chờ Founder duyệt ở tab "Ý Tưởng AI".
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Nguồn 3 — Kết hợp không tưởng */}
        <SourceCard title="Nguồn 3 — Kết Hợp Không Tưởng" subtitle="[A] + [B] = thứ chưa ai nghĩ đến" icon={Shuffle} accent="text-violet-400">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input className={INPUT_LG + ' text-xs'} placeholder="Yếu tố A *" value={combine.element_a}
              onChange={e => setCombine(p => ({ ...p, element_a: e.target.value }))} />
            <input className={INPUT_LG + ' text-xs'} placeholder="Yếu tố B *" value={combine.element_b}
              onChange={e => setCombine(p => ({ ...p, element_b: e.target.value }))} />
          </div>
          {domainKeys.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {domainKeys.slice(0, 8).map(k => (
                <button key={k} type="button"
                  onClick={() => setCombine(p => (p.element_a ? { ...p, element_b: domains[k].label } : { ...p, element_a: domains[k].label }))}
                  className="text-[10px] px-2 py-1 rounded-md bg-white/[0.04] hover:bg-violet-500/20 text-white/45 hover:text-violet-300 transition-colors break-words">
                  {domains[k].label}
                </button>
              ))}
            </div>
          )}
          <button disabled={busy === 'combine' || !combine.element_a.trim() || !combine.element_b.trim()}
            onClick={() => run('combine', () => openSystemApi.crossCombine({ ...combine, universe_id: uid }))}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-violet-600/25 hover:bg-violet-600/45 disabled:opacity-40 text-xs text-violet-200 transition-colors min-h-[40px]">
            {busy === 'combine' ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Kết hợp
          </button>
          <SourceResult result={results.combine} />
        </SourceCard>

        {/* Nguồn 2 — Nghịch lý có chủ đích */}
        <SourceCard title="Nguồn 2 — Nghịch Lý Có Chủ Đích" subtitle="Đảo ngược hoàn toàn thứ đang làm" icon={RefreshCcwDot} accent="text-amber-400">
          <input className={INPUT_LG + ' text-xs'} placeholder="Thứ muốn đảo ngược *  (vd: video càng ngắn càng tốt)"
            value={paradox} onChange={e => setParadox(e.target.value)} />
          <button disabled={busy === 'paradox' || !paradox.trim()}
            onClick={() => run('paradox', () => openSystemApi.paradox({ element: paradox, universe_id: uid }))}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600/25 hover:bg-amber-600/45 disabled:opacity-40 text-xs text-amber-200 transition-colors min-h-[40px]">
            {busy === 'paradox' ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Đảo ngược
          </button>
          <SourceResult result={results.paradox} />
        </SourceCard>

        {/* Nguồn 5 — Tương lai ngược */}
        <SourceCard title="Nguồn 5 — Tương Lai Ngược" subtitle="Đứng ở tương lai nhìn lại hiện tại" icon={CalendarClock} accent="text-sky-400">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_120px] gap-2">
            <input className={INPUT_LG + ' text-xs'} placeholder="Chủ đề *  (vd: nghề content creator)"
              value={future.topic} onChange={e => setFuture(p => ({ ...p, topic: e.target.value }))} />
            <input type="number" min={2027} className={INPUT_LG + ' text-xs'} placeholder="Năm"
              value={future.target_year} onChange={e => setFuture(p => ({ ...p, target_year: Number(e.target.value) }))} />
          </div>
          <p className="text-[10px] text-white/25">Năm đích phải sau 2026.</p>
          <button disabled={busy === 'future' || !future.topic.trim() || future.target_year <= 2026}
            onClick={() => run('future', () => openSystemApi.futureBackward({ ...future, universe_id: uid }))}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600/25 hover:bg-sky-600/45 disabled:opacity-40 text-xs text-sky-200 transition-colors min-h-[40px]">
            {busy === 'future' ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Nhìn ngược từ {future.target_year}
          </button>
          <SourceResult result={results.future} />
        </SourceCard>

        {/* Nguồn 4 — Lắng nghe vùng ngoại vi */}
        <SourceCard title="Nguồn 4 — Lắng Nghe Vùng Ngoại Vi" subtitle="Chỗ nào chưa ai làm content → chỗ đó là cơ hội" icon={Radar} accent="text-emerald-400">
          <select className={SELECT + ' text-xs'} value={scanDomain} onChange={e => setScanDomain(e.target.value)}>
            <option value="">Quét toàn bộ vùng ngoại vi</option>
            {zones.map((z, i) => <option key={i} value={z.zone}>{z.zone}</option>)}
          </select>
          <button disabled={busy === 'scan'}
            onClick={() => run('scan', () => openSystemApi.peripheralScan({ domain: scanDomain || undefined, universe_id: uid }))}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/45 disabled:opacity-40 text-xs text-emerald-200 transition-colors min-h-[40px]">
            {busy === 'scan' ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Quét cơ hội
          </button>
          <PeripheralResult result={results.scan} />
        </SourceCard>
      </div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function OpenSystemPage() {
  const [universes, setUniverses] = useState([])
  const [tab, setTab] = useState('proposals')
  const [signals, setSignals] = useState([])
  const [proposals, setProposals] = useState([])
  const [pendingCount, setPendingCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [filterVerdict, setFilterVerdict] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [newSignal, setNewSignal] = useState({ title: '', source: '', category: '', content: '' })
  const [addLoading, setAddLoading] = useState(false)
  // Which universe the 5-source generators attach their output to (optional).
  const [sourceUniverseId, setSourceUniverseId] = useState('')

  useEffect(() => {
    universeApi.listUniverses({ status: 'active' }).then(r => {
      setUniverses(r.data?.universes ?? r.data ?? [])
    }).catch(() => {})
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [s, p, pc] = await Promise.allSettled([
        openSystemApi.listSignals(),
        openSystemApi.listProposals({ verdict: filterVerdict || undefined }),
        openSystemApi.pendingCount(),
      ])
      if (s.status === 'fulfilled') setSignals(s.value.data?.signals ?? s.value.data ?? [])
      if (p.status === 'fulfilled') setProposals(p.value.data?.proposals ?? p.value.data ?? [])
      if (pc.status === 'fulfilled') setPendingCount(pc.value.data?.pending ?? 0)
    } finally { setLoading(false) }
  }, [filterVerdict])

  useEffect(() => { load() }, [load])

  async function doGenerate() {
    setGenerating(true)
    try {
      await openSystemApi.generate()
      toast.success('AI đang sinh ý tưởng sáng tạo…')
      setTimeout(load, 2000)
    } catch { toast.error('Sinh thất bại.') }
    finally { setGenerating(false) }
  }

  async function addSignal(e) {
    e.preventDefault()
    if (!newSignal.title.trim()) return toast.error('Cần nhập tiêu đề.')
    setAddLoading(true)
    try {
      await openSystemApi.addSignal({
        title: newSignal.title,
        content: newSignal.content,
        source_domain: newSignal.source || undefined,
        tags: newSignal.category ? [newSignal.category] : [],
      })
      toast.success('Đã thêm signal!')
      setNewSignal({ title: '', source: '', category: '', content: '' })
      setShowAdd(false)
      load()
    } catch { toast.error('Thêm thất bại.') }
    finally { setAddLoading(false) }
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex-shrink-0 px-4 sm:px-6 pt-4 sm:pt-6 pb-3 sm:pb-4 border-b border-white/[0.06]">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 lg:gap-4">
          <div className="w-full lg:w-auto min-w-0">
            <h1 className="text-lg sm:text-xl font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2 sm:gap-3 truncate">
              <Rss size={18} className="sm:size-[22px] text-cyan-400 flex-shrink-0" /> Hệ Thống Mở — Module 16
            </h1>
            <p className="text-[10px] sm:text-xs text-white/40 mt-1">Tín hiệu bên ngoài · AI sinh ý tưởng · Founder duyệt</p>
          </div>
          <div className="flex items-center gap-2 w-full lg:w-auto">
            <Tooltip text="Làm mới dữ liệu." position="bottom">
              <button onClick={load} disabled={loading} className={cn(ICON_BTN, 'shrink-0 w-11 h-11 flex items-center justify-center')}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
            <Tooltip text="AI sinh ý tưởng sáng tạo mới từ các tín hiệu bên ngoài." position="bottom" maxWidth={240} className="flex-1 lg:flex-none">
              <button onClick={doGenerate} disabled={generating} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 text-xs text-cyan-300 transition-colors min-h-[44px] lg:min-h-0">
                {generating ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} AI Sinh Ý Tưởng
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-4 sm:px-6 py-3 sm:py-4 space-y-2 sm:space-y-3 md:space-y-4">
        {/* Tab switcher */}
        <div className="grid grid-cols-1 sm:inline-grid sm:grid-flow-col gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 w-full sm:w-fit">
          {[
            { id: 'proposals', label: `Ý Tưởng AI${pendingCount > 0 ? ` (${pendingCount} chờ)` : ''}`, icon: Lightbulb },
            { id: 'signals',   label: `Tín Hiệu (${signals.length})`, icon: Rss },
            { id: 'sources',   label: '5 Nguồn Sáng Tạo', icon: Wand2 },
          ].map(t => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <Tooltip key={t.id} text={t.label} position="bottom" className="w-full sm:w-auto min-w-0">
                <button onClick={() => setTab(t.id)}
                  className={cn('w-full min-w-0 flex items-center justify-center sm:justify-start gap-1.5 px-4 py-2.5 sm:py-2 rounded-lg text-xs font-medium transition-all',
                    active ? 'bg-cyan-600 text-white' : 'text-white/50 hover:text-white/80')}>
                  <Icon size={12} className="shrink-0" /> <span className="truncate min-w-0">{t.label}</span>
                </button>
              </Tooltip>
            )
          })}
        </div>

        {tab === 'proposals' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 sm:gap-3 md:gap-4">
              <Filter size={12} className="text-white/30 shrink-0" />
              <Tooltip text="Lọc ý tưởng theo kết quả đánh giá." position="right" maxWidth={200} className="w-full sm:w-40">
                <select className="w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-violet-500/50 transition-colors cursor-pointer" value={filterVerdict} onChange={e => setFilterVerdict(e.target.value)}>
                  <option value="">Tất cả</option>
                  {Object.keys(VERDICT_CFG).map(v => <option key={v} value={v}>{VERDICT_CFG[v].label}</option>)}
                </select>
              </Tooltip>
            </div>
            {loading ? <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-white/30" /></div>
              : proposals.length === 0 ? <div className="text-center py-8 text-white/25 text-xs">Chưa có ý tưởng. Nhấn "AI Sinh Ý Tưởng".</div>
              : <div className="space-y-3">{proposals.map(p => <ProposalCard key={p.id} proposal={p} universes={universes} onRefresh={load} />)}</div>}
          </div>
        )}

        {tab === 'signals' && (
          <div className="space-y-3">
            <Tooltip text="Thêm tín hiệu bên ngoài thủ công." position="right" maxWidth={200} className="w-full sm:w-auto">
              <button onClick={() => setShowAdd(p => !p)} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/40 text-xs text-cyan-300 transition-colors min-h-[44px] sm:min-h-0">
                <Plus size={12} /> Thêm tín hiệu thủ công
              </button>
            </Tooltip>
            <AnimatePresence>
              {showAdd && (
                <motion.form onSubmit={addSignal} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="rounded-xl border border-white/10 bg-white/[0.04] p-3 sm:p-4 md:p-5 space-y-2 sm:space-y-3 md:space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
                    <input className={INPUT_LG + ' text-xs'} placeholder="Tiêu đề *" value={newSignal.title} onChange={e => setNewSignal(p => ({ ...p, title: e.target.value }))} />
                    <input className={INPUT_LG + ' text-xs'} placeholder="Nguồn" value={newSignal.source} onChange={e => setNewSignal(p => ({ ...p, source: e.target.value }))} />
                  </div>
                  <input className={INPUT_LG + ' text-xs'} placeholder="Danh mục" value={newSignal.category} onChange={e => setNewSignal(p => ({ ...p, category: e.target.value }))} />
                  <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder="Nội dung chi tiết..." value={newSignal.content} onChange={e => setNewSignal(p => ({ ...p, content: e.target.value }))} />
                  <div className="flex gap-2 sm:gap-3 md:gap-4">
                    <Tooltip text="Lưu tín hiệu mới." position="top" className="flex-1 sm:flex-none">
                      <button type="submit" disabled={addLoading} className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-cyan-600/30 hover:bg-cyan-600/50 text-cyan-300 disabled:opacity-50 min-h-[44px]">
                        {addLoading ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />} Thêm
                      </button>
                    </Tooltip>
                    <button type="button" onClick={() => setShowAdd(false)} className={BTN_GHOST + ' text-xs flex-1 sm:flex-none'}>Huỷ</button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
            {loading ? <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-white/30" /></div>
              : signals.length === 0 ? <div className="text-center py-8 text-white/25 text-xs">Chưa có tín hiệu nào.</div>
              : <div className="space-y-2 sm:space-y-3 md:space-y-4">{signals.map(s => <SignalCard key={s.id} signal={s} onDelete={load} />)}</div>}
          </div>
        )}

        {tab === 'sources' && (
          <div className="space-y-3">
            <Tooltip text="Chọn vũ trụ để ý tưởng sinh ra được gắn vào — để trống nếu muốn ý tưởng tự do." position="right" maxWidth={260} className="w-full sm:w-72">
              <select className={SELECT + ' text-xs'} value={sourceUniverseId} onChange={e => setSourceUniverseId(e.target.value)}>
                <option value="">Không gắn vũ trụ nào</option>
                {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </Tooltip>
            <CreativeSourcesTab universeId={sourceUniverseId ? Number(sourceUniverseId) : undefined} onRefresh={load} />
          </div>
        )}
      </div>
    </div>
  )
}



