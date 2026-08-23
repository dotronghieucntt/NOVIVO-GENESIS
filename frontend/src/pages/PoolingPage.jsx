import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Layers, Plus, Play, Zap, FileText, Lightbulb, ChevronDown, ChevronUp,
  CheckCircle, XCircle, AlertTriangle, Clock, Archive, Loader2,
  RefreshCw, BarChart2, Tag, Send, Eye, ThumbsUp, ThumbsDown, Cpu,
  Copy, Search, Trash2, CheckSquare, Square, SlidersHorizontal,
  TrendingUp, Sparkles, Info, ExternalLink, Database, Filter,
  Edit2, Activity, Bell, Music, Hash, Mic, Wand2, Bot, X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '@/contexts/AuthContext'
import { poolApi, universeApi } from '../lib/api'
import { asArray, asStringArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { useSettings } from '@/components/Layout/RightPanel'
import { INPUT, TEXTAREA, SELECT, BTN_PRIMARY, BTN_GHOST, ICON_BTN, LABEL } from '@/lib/uiTokens'

function parseEpisodeNumber(value) {
  const match = String(value || '').match(/\d+/)
  return match ? Number(match[0]) : undefined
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
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-2 sm:mb-4 md:mb-5">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center break-words">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed break-words">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── useClipboard ──────────────────────────────────────────────────────────────
function useCopyToClipboard() {
  const [copied, setCopied] = useState(false)
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success('Đã sao chép vào clipboard')
      setTimeout(() => setCopied(false), 2000)
    } catch { toast.error('Không thể sao chép') }
  }
  return { copied, copy }
}

const TABS = [
  { id: 'dashboard', label: 'Dashboard',         icon: BarChart2 },
  { id: 'pool',      label: 'Hồ Tín Hiệu',       icon: Layers },
  { id: 'push',      label: 'Đẩy Tín Hiệu',      icon: Send },
  { id: 'prompts',   label: 'Master Prompts',     icon: FileText },
  { id: 'ideas',     label: 'Ý Tưởng',            icon: Lightbulb },
]

const URGENCY_CONFIG = {
  khan_cap:   { label: '🔴 Khẩn cấp',  dot: 'bg-red-500',    badge: 'bg-red-500/20 text-red-300 border-red-500/30' },
  quan_trong: { label: '🟡 Quan trọng', dot: 'bg-yellow-500', badge: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30' },
  tham_khao:  { label: '🟢 Tham khảo', dot: 'bg-green-500',  badge: 'bg-green-500/20 text-green-300 border-green-500/30' },
}

const SIGNAL_TYPE_CONFIG = {
  co_hoi:    { label: 'Cơ Hội',     color: 'text-emerald-400',  bg: 'bg-emerald-500/10 border-emerald-500/30' },
  canh_bao:  { label: 'Cảnh Báo',   color: 'text-red-400',     bg: 'bg-red-500/10 border-red-500/30' },
  yeu_cau:   { label: 'Yêu Cầu',   color: 'text-sky-400',     bg: 'bg-sky-500/10 border-sky-500/30' },
  ghi_nhan:  { label: 'Ghi Nhận',   color: 'text-violet-400',  bg: 'bg-violet-500/10 border-violet-500/30' },
  mau_thuan: { label: 'Mâu Thuẫn',  color: 'text-orange-400',  bg: 'bg-orange-500/10 border-orange-500/30' },
  tiem_nang: { label: 'Tiềm Năng',  color: 'text-amber-400',   bg: 'bg-amber-500/10 border-amber-500/30' },
}

const STATUS_CONFIG = {
  pending:   { label: 'Chờ xử lý', color: 'text-yellow-400' },
  processed: { label: 'Đã tổng hợp', color: 'text-blue-400' },
  used:      { label: 'Đã dùng',   color: 'text-emerald-400' },
  archived:  { label: 'Lưu trữ',   color: 'text-gray-400' },
  failed:    { label: 'Thất bại',  color: 'text-red-400' },
}

export default function PoolingPage() {
  const { setRightPanelOpen } = useOutletContext()
  const navigate = useNavigate()

  // Open the planning panel on mount, close on unmount
  useEffect(() => {
    setRightPanelOpen(true)
    return () => setRightPanelOpen(false)
  }, [setRightPanelOpen])

  const [activeTab, setActiveTab] = useState('dashboard')
  const [universes, setUniverses] = useState([])
  const [selectedUniverseId, setSelectedUniverseId] = useState(null)
  const [modules, setModules] = useState({})
  const [pendingCount, setPendingCount] = useState(0)
  const [draftCount, setDraftCount] = useState(0)

  useEffect(() => {
    universeApi.listUniverses().then(r => {
      const list = r.data || []
      setUniverses(list)
      if (list.length > 0) setSelectedUniverseId(list[0].id)
    }).catch(() => {})
    poolApi.getModules().then(r => setModules(r.data?.modules || {})).catch(() => {})
  }, [])

  // Load badge counts when universe changes
  useEffect(() => {
    if (!selectedUniverseId) return
    poolApi.getStats(selectedUniverseId).then(r => {
      setPendingCount(r.data?.pending || 0)
    }).catch(() => {})
    poolApi.listIdeas({ universe_id: selectedUniverseId, status: 'draft', limit: 200 }).then(r => {
      setDraftCount((r.data || []).length)
    }).catch(() => {})
  }, [selectedUniverseId])

  const TAB_BADGES = {
    pool: pendingCount,
    ideas: draftCount,
  }
  const selectedUniverse = universes.find(u => u.id === selectedUniverseId) || null

  return (
    <div className="flex flex-col h-full bg-gray-950 text-white overflow-y-auto">
    <div className="px-4 sm:px-6 py-4 sm:py-6">
      {/* Header */}
      <div className="mb-3 sm:mb-4 md:mb-5 lg:mb-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 flex items-center justify-center flex-shrink-0">
            <Layers size={22} className="text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-white truncate">Pooling Idea — Hồ Tổng Hợp</h1>
            <p className="text-xs sm:text-sm text-gray-400 line-clamp-2 sm:line-clamp-none">Siêu não của NOVIVO GENESIS — nơi mọi tín hiệu hội tụ trước khi thành sáng tạo</p>
          </div>
        </div>

        {universes.length > 0 && (
          <div className="flex items-center gap-2 sm:gap-3 mt-4">
            <Tooltip text="Chọn vũ trụ để xem Pool và chạy Engine cho vũ trụ đó." position="bottom" maxWidth={240} className="flex-shrink-0">
              <span className="text-sm text-gray-400 whitespace-nowrap">Vũ Trụ:</span>
            </Tooltip>
            <select
              value={selectedUniverseId || ''}
              onChange={e => setSelectedUniverseId(Number(e.target.value))}
              className={`${SELECT} flex-1 min-w-0 sm:flex-none sm:max-w-xs truncate`}
            >
              {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
        )}
      </div>

      {/* Architecture Banner */}
      <div className="mb-5 p-3 sm:p-4 md:p-5 rounded-xl bg-violet-500/10 border border-violet-500/30">
        <p className="text-xs font-semibold text-violet-400 uppercase tracking-wider mb-2 sm:mb-3">Kiến Trúc Pooling Idea — 4 Bước</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {[
            { n: '1', label: 'THU THẬP', desc: 'Mọi module đẩy vào Hồ' },
            { n: '2', label: 'LỌC & NÉN', desc: 'AI loại trùng lặp, xếp nhóm' },
            { n: '3', label: 'TỔNG HỢP', desc: 'AI tạo Master Prompt' },
            { n: '4', label: 'SINH Ý TƯỞNG', desc: 'Multi-agent Phòng Sáng Tạo' },
          ].map((step) => (
            <div key={step.n} className="flex items-center gap-2 px-2.5 py-1.5 bg-violet-500/10 rounded-lg border border-violet-500/20 min-w-0">
              <span className="flex-shrink-0 w-5 h-5 rounded-full bg-violet-500/25 text-violet-300 text-[10px] font-bold flex items-center justify-center">{step.n}</span>
              <span className="text-xs text-violet-300 min-w-0 truncate"><span className="font-semibold">{step.label}</span> — {step.desc}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-900 rounded-xl p-1 overflow-x-auto scrollbar-hide">
        {TABS.map(tab => {
          const TOOLTIPS = {
            dashboard: 'Thống kê Pool và chạy toàn bộ Engine 4 bước',
            pool:      'Xem và quản lý tất cả tín hiệu đang chờ xử lý',
            push:      'Đẩy tín hiệu mới vào Pool từ bất kỳ module nào',
            prompts:   'Tổng hợp và xem Master Prompts được tạo ra',
            ideas:     'Ý tưởng đã sinh từ Master Prompt — chọn hoặc từ chối',
          }
          const badgeCount = TAB_BADGES[tab.id] || 0
          return (
            <Tooltip key={tab.id} text={TOOLTIPS[tab.id]} position="bottom" maxWidth={220}>
              <button
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex-shrink-0 flex items-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-gradient-to-r from-violet-600 to-cyan-600 text-white shadow'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                <tab.icon size={14} className="flex-shrink-0" />
                {tab.label}
                {badgeCount > 0 && (
                  <span className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center ${
                    tab.id === 'pool' ? 'bg-yellow-500 text-yellow-950' : 'bg-violet-500 text-white'
                  }`}>
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </button>
            </Tooltip>
          )
        })}
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.2 }}
        >
          {activeTab === 'dashboard' && <DashboardTab universeId={selectedUniverseId} universe={selectedUniverse} onNavigate={setActiveTab} />}
          {activeTab === 'pool'      && <PoolTab universeId={selectedUniverseId} modules={modules} />}
          {activeTab === 'push'      && <PushTab universeId={selectedUniverseId} modules={modules} />}
          {activeTab === 'prompts'   && <PromptsTab universeId={selectedUniverseId} universe={selectedUniverse} />}
          {activeTab === 'ideas'     && <IdeasTab universeId={selectedUniverseId} onOpenOrchestrator={(episodeId) => {
            const query = episodeId
              ? `universe_id=${selectedUniverseId}&episode_id=${episodeId}&status=scripted`
              : `universe_id=${selectedUniverseId}&status=scripted`
            navigate(`/orchestrator?${query}`)
          }} />}
        </motion.div>
      </AnimatePresence>
    </div>
    </div>
  )
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
function DashboardTab({ universeId, universe, onNavigate }) {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(false)
  const [running, setRunning] = useState(false)
  const [collecting, setCollecting] = useState(false)
  const [engineResult, setEngineResult] = useState(null)
  const [episodeRef, setEpisodeRef] = useState('')
  const [confirmRun, setConfirmRun] = useState(false)
  const [recentActivity, setRecentActivity] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [statsRes, activityRes] = await Promise.all([
        poolApi.getStats(universeId),
        poolApi.getRecentActivity(universeId, 10),
      ])
      setStats(statsRes.data)
      setRecentActivity(activityRes.data)
    } catch { toast.error('Không thể tải thống kê') }
    setLoading(false)
  }, [universeId])

  useEffect(() => { if (universeId) load() }, [load, universeId])

  const collectNow = async () => {
    if (!universeId) return toast.error('Chưa chọn vũ trụ')
    setCollecting(true)
    try {
      const r = await poolApi.collect({ universe_id: universeId, force: false })
      const d = r.data || {}
      const n = d.collected ?? 0
      const mods = d.by_module ? Object.keys(d.by_module).length : 0
      if (n > 0) toast.success(`Đã thu thập ${n} tín hiệu từ ${mods} module`)
      else toast(`Không có tín hiệu mới (đã thu thập trước đó) — ${d.skipped ?? 0} đã có trong Pool`)
      load()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi khi thu thập')
    }
    setCollecting(false)
  }

  const runEngine = async () => {
    if (!universeId) return toast.error('Chưa chọn vũ trụ')
    setConfirmRun(false)
    setRunning(true)
    setEngineResult(null)
    try {
      const targetEpisodeRef = episodeRef.trim() || `Tập ${(universe?.episode_count || 0) + 1}`
      const r = await poolApi.runEngine({ universe_id: universeId, episode_ref: targetEpisodeRef })
      setEngineResult(r.data)
      const ep = r.data?.episode_ref || (r.data?.target_episode_number ? `Tap ${r.data.target_episode_number}` : 'tap muc tieu')
      if (r.data?.already_prepared) {
        toast(`${ep} da co y tuong chua dung. Hay chon hoac tu choi/tao lai.`, { duration: 6000 })
      } else {
        const c = r.data?.collected
        const suffix = c?.collected > 0 ? ` + thu thap ${c.collected} tin hieu` : ''
        toast.success(`Da chuan bi ${r.data?.ideas?.length || 4} y tuong cho ${ep}${suffix}.`)
      }
      load()
    } catch (e) {
      // Timeout → backend vẫn có thể đang chạy (6 lời gọi AI liên tiếp rất chậm).
      if (e?.code === 'ECONNABORTED' || /timeout/i.test(e?.message || '')) {
        toast.error('Hết thời gian chờ (frontend) — engine có thể vẫn đang chạy ở backend. Đợi ~1-2 phút rồi bấm Làm mới.', { duration: 8000 })
      } else {
        const detail = e?.response?.data?.detail || e?.response?.data?.error || e?.response?.data?.message
        toast.error(typeof detail === 'string' && detail ? detail : 'Lỗi khi chạy Engine')
      }
    }
    setRunning(false)
  }

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 size={28} className="animate-spin text-violet-400" /></div>
  if (!universeId) return <EmptySelect />

  const total     = stats?.total ?? 0
  const pending   = stats?.pending ?? 0
  const processed = stats?.processed ?? 0
  const used      = stats?.used ?? 0
  const archived  = stats?.archived ?? 0
  const failed    = stats?.failed ?? 0

  return (
    <div className="space-y-3 sm:space-y-4 md:space-y-5 lg:space-y-6">
      {/* Row 1 – Primary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
        {[
          { label: 'Tổng Pool', value: total, icon: Database, color: 'text-violet-400', bg: 'from-violet-500/10 to-violet-500/5', tooltip: 'Tổng số tín hiệu trong Pool — kể cả đã xử lý và lưu trữ' },
          { label: '🔴 Khẩn cấp', value: stats?.khan_cap ?? 0, icon: AlertTriangle, color: 'text-red-400', bg: 'from-red-500/10 to-red-500/5', tooltip: 'Tín hiệu pending mức khẩn cấp — cần xử lý ngay hôm nay' },
          { label: '🟡 Quan trọng', value: stats?.quan_trong ?? 0, icon: Clock, color: 'text-yellow-400', bg: 'from-yellow-500/10 to-yellow-500/5', tooltip: 'Tín hiệu pending mức quan trọng — cần xử lý trong tuần' },
          { label: '🟢 Tham khảo', value: stats?.tham_khao ?? 0, icon: Eye, color: 'text-green-400', bg: 'from-green-500/10 to-green-500/5', tooltip: 'Tín hiệu pending mức tham khảo — có thể bỏ qua lần này' },
        ].map((card) => (
          <Tooltip key={card.label} text={card.tooltip} position="bottom" maxWidth={220} className="w-full h-full">
            <div className={`w-full h-full bg-gradient-to-b ${card.bg} rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5 cursor-default`}>
              <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-2">
                <card.icon size={14} className={card.color} />
                <p className="text-xs text-gray-400">{card.label}</p>
              </div>
              <p className={`text-3xl font-bold ${card.color}`}>{card.value}</p>
            </div>
          </Tooltip>
        ))}
      </div>

      {/* Quick nav links (per spec dashboard) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 md:gap-4 mt-3">
        <Tooltip text="Chuyển sang tab Hồ Tín Hiệu để xem và quản lý tín hiệu đang pending." position="top" maxWidth={260}>
          <button
            onClick={() => onNavigate('pool')}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-yellow-500/10 hover:bg-yellow-500/20 border border-yellow-500/20 text-yellow-400 text-xs font-medium transition-colors"
          >
            <Layers size={12} /> Xem Pool ({pending} pending)
          </button>
        </Tooltip>
        <Tooltip text="Chuyển sang tab Master Prompts để tổng hợp tín hiệu hoặc sinh ý tưởng." position="top" maxWidth={260}>
          <button
            onClick={() => onNavigate('prompts')}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-violet-500/10 hover:bg-violet-500/20 border border-violet-500/20 text-violet-400 text-xs font-medium transition-colors"
          >
            <FileText size={12} /> Xem Master Prompts
          </button>
        </Tooltip>
        <Tooltip text="Chuyển sang tab Ý Tưởng để xem và quyết định các ý tưởng được sinh ra." position="top" maxWidth={260}>
          <button
            onClick={() => onNavigate('ideas')}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-400 text-xs font-medium transition-colors"
          >
            <Lightbulb size={12} /> Xem Ý Tưởng
          </button>
        </Tooltip>
      </div>

      {/* Signal Lifecycle Bar */}
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <TrendingUp size={12} /> Vòng Đời Tín Hiệu
          </p>
          <Tooltip text="Làm mới thống kê." position="left">
            <button onClick={load} disabled={loading} className={ICON_BTN}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-3 md:gap-4 mb-3">
          {[
            { label: 'Đang chờ', value: pending, color: 'text-yellow-400', dot: 'bg-yellow-500', tooltip: 'Tín hiệu chưa được xử lý — chờ Engine chạy' },
            { label: 'Đã tổng hợp', value: processed, color: 'text-blue-400', dot: 'bg-blue-500', tooltip: 'Đã đưa vào Master Prompt nhưng chưa sinh ý tưởng' },
            { label: 'Đã dùng', value: used, color: 'text-emerald-400', dot: 'bg-emerald-500', tooltip: 'Đã sinh ý tưởng thành công từ tín hiệu này' },
            { label: 'Lưu trữ', value: archived, color: 'text-gray-400', dot: 'bg-gray-500', tooltip: 'Đã xử lý và lưu trữ — không còn active' },
            { label: 'Thất bại', value: failed, color: 'text-red-400', dot: 'bg-red-500', tooltip: 'Tín hiệu được đánh dấu không hiệu quả' },
          ].map(item => (
            <Tooltip key={item.label} text={item.tooltip} position="bottom" maxWidth={220} className="w-full h-full">
              <div className="w-full h-full flex flex-col items-center p-3 bg-gray-950 rounded-lg border border-gray-800 cursor-default">
                <div className={`w-2 h-2 rounded-full mb-1.5 ${item.dot}`} />
                <p className={`text-xl font-bold ${item.color}`}>{item.value}</p>
                <p className="text-xs text-gray-500 mt-0.5 text-center">{item.label}</p>
              </div>
            </Tooltip>
          ))}
        </div>
        {total > 0 && (
          <div className="h-2 rounded-full overflow-hidden flex bg-gray-800">
            {pending > 0   && <div title={`Pending: ${pending}`} style={{ width: `${(pending/total)*100}%` }} className="bg-yellow-500 h-full" />}
            {processed > 0 && <div title={`Processed: ${processed}`} style={{ width: `${(processed/total)*100}%` }} className="bg-blue-500 h-full" />}
            {used > 0      && <div title={`Used: ${used}`} style={{ width: `${(used/total)*100}%` }} className="bg-emerald-500 h-full" />}
            {archived > 0  && <div title={`Archived: ${archived}`} style={{ width: `${(archived/total)*100}%` }} className="bg-gray-500 h-full" />}
            {failed > 0    && <div title={`Failed: ${failed}`} style={{ width: `${(failed/total)*100}%` }} className="bg-red-500 h-full" />}
          </div>
        )}
      </div>

      {/* Module breakdown + Last MP side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
        {stats?.module_breakdown && Object.keys(stats.module_breakdown).length > 0 && (
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Filter size={12} /> Nguồn Module (Pending)
            </p>
            <div className="space-y-2 sm:space-y-3 md:space-y-4">
              {Object.entries(stats.module_breakdown).map(([label, count]) => {
                const maxCount = Math.max(...Object.values(stats.module_breakdown))
                return (
                  <div key={label} className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
                    <span className="text-xs text-gray-400 w-full sm:w-32 truncate">{label}</span>
                    <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-violet-500 to-cyan-500 rounded-full" style={{ width: `${(count/maxCount)*100}%` }} />
                    </div>
                    <span className="text-xs text-gray-300 w-6 text-right">{count}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
        {stats?.last_master_prompt && (
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Sparkles size={12} /> Master Prompt Cuối
            </p>
            <div className="space-y-2 sm:space-y-3 md:space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-400">Tạo lúc</span>
                <span className="text-gray-200">{new Date(stats.last_master_prompt.created_at).toLocaleString('vi-VN')}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-400">Token count</span>
                <span className={`font-medium ${stats.last_master_prompt.token_count > 1000 ? 'text-red-400' : stats.last_master_prompt.token_count > 500 ? 'text-yellow-400' : 'text-cyan-400'}`}>
                  ~{stats.last_master_prompt.token_count?.toLocaleString()} tokens
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-400">Ý tưởng đã sinh</span>
                <span className="text-violet-400 font-medium">{stats.last_master_prompt.ideas_generated} ideas</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Run Engine Panel */}
      <div className="bg-gray-900 rounded-xl border border-violet-500/30 p-5">
        <h3 className="text-sm font-semibold text-violet-300 mb-1 flex items-center gap-2 sm:gap-3 md:gap-4">
          <Cpu size={16} /> Chạy Toàn Bộ Engine (4 Bước)
        </h3>
        <p className="text-xs text-gray-500 mb-2 sm:mb-4 md:mb-5">Thu thập → Lọc &amp; Nén → Tổng hợp Master Prompt → Multi-agent sinh ý tưởng</p>
        <div className="mb-2 sm:mb-4 md:mb-5 flex flex-col sm:flex-row gap-2">
          <Tooltip text="Nhập tên tập tham chiếu nếu muốn ghi đè. Để trống hệ thống sẽ tự dùng tập kế tiếp của vũ trụ." position="top" maxWidth={300} className="flex-1">
            <input
              value={episodeRef}
              onChange={e => setEpisodeRef(e.target.value)}
              placeholder={`Để trống = Tập ${(universe?.episode_count || 0) + 1}`}
              className={INPUT}
            />
          </Tooltip>
          <Tooltip text="Bước 1 THU THẬP — quét các module đã setup (Bộ Luật Máu, Thư Viện Thất Bại, Sự kiện, Cộng đồng, Hệ Thống Mở, Quyền Lực, Nhân Khẩu, Xã Hội Vạn Vật) rồi đẩy tự động vào Pool. Nút 'Chạy Engine' cũng tự làm bước này trước khi chạy." position="top" maxWidth={340}>
            <button
              onClick={collectNow}
              disabled={collecting || !universeId}
              className={`${BTN_GHOST} whitespace-nowrap`}
            >
              {collecting ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              Thu thập tự động
            </button>
          </Tooltip>
        </div>
        <Tooltip text={`Chạy toàn bộ 4 bước: Tự thu thập từ các module → Lọc & Nén (AI loại trùng lặp) → Tổng hợp Master Prompt → 3 agents song song sinh ý tưởng. Có thể mất 1-3 phút.`} position="top" maxWidth={360} className="w-full">
          <button
            onClick={() => setConfirmRun(true)}
            disabled={running || !universeId}
            className={`w-full flex items-center justify-center gap-2 sm:gap-3 md:gap-4 py-3 ${BTN_PRIMARY}`}
          >
            {running ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
            {running ? 'Đang chạy Engine...' : `Chạy Engine Đầy Đủ (${pending} pending)`}
          </button>
        </Tooltip>
        {pending === 0 && !running && (
          <p className="text-xs text-gray-500 text-center mt-2">Pool đang rỗng — bấm <span className="text-violet-400 font-medium">Thu thập tự động</span> để fill Pool, hoặc bấm <span className="text-violet-400 font-medium">Chạy Engine</span> (sẽ tự thu thập trước khi chạy).</p>
        )}
        <AnimatePresence>
          {confirmRun && (
            <ConfirmModal
              title="Chạy Engine Pooling?"
              message={`Tự thu thập từ các module → lọc/nén bằng AI (hiện có ${pending} pending) → tổng hợp Master Prompt → sinh ý tưởng qua 3 agents song song. Có thể mất 1-3 phút.`}
              onConfirm={runEngine} onCancel={() => setConfirmRun(false)}
              confirmLabel="Chạy Engine" danger={false}
            />
          )}
        </AnimatePresence>
      </div>

      {/* Engine Result */}
      {engineResult && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-2 sm:space-y-3 md:space-y-4">
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 sm:p-4 md:p-5">
            <p className="text-sm font-semibold text-emerald-300 mb-1">✓ Engine hoàn thành</p>
            <p className="text-xs text-gray-400">
              MasterPrompt #{engineResult.master_prompt?.id} •{' '}
              {engineResult.master_prompt?.signal_count} signals •{' '}
              {engineResult.ideas?.length} ý tưởng được sinh
            </p>
          </div>
          {/* Show idea briefs grouped by concept_label */}
          {['Concept', 'Trend', 'Character'].map(label => {
            const group = (engineResult.ideas || []).filter(i => i.concept_label === label)
            if (!group.length) return null
            const borderMap = { Concept: 'border-blue-500/30', Trend: 'border-amber-500/30', Character: 'border-fuchsia-500/30' }
            const headerMap = { Concept: 'text-blue-400', Trend: 'text-amber-400', Character: 'text-fuchsia-400' }
            const headerLabel = { Concept: 'Concept chính', Trend: 'Trend angle', Character: 'Character twist' }
            return group.map(idea => (
              <div key={idea.id} className={`bg-gray-900 rounded-xl border ${borderMap[label]} p-5`}>
                <p className={`text-xs font-semibold ${headerMap[label]} mb-2`}>{headerLabel[label]}</p>
                <p className="text-sm font-semibold text-white mb-1 break-words">{idea.title}</p>
                <p className="text-xs text-gray-500 mb-3 break-words">{idea.agent_role}</p>
                <pre className="text-xs text-gray-300 whitespace-pre-wrap break-words font-sans leading-relaxed max-h-48 overflow-y-auto">
                  {idea.body}
                </pre>
                {idea.qc_notes && (
                  <div className={`mt-3 flex items-start gap-2 sm:gap-3 md:gap-4 text-xs ${idea.qc_passed ? 'text-emerald-400' : 'text-red-400'}`}>
                    {idea.qc_passed ? <CheckCircle size={14} className="mt-0.5" /> : <XCircle size={14} className="mt-0.5" />}
                    <span className="min-w-0 break-words">QC: {idea.qc_notes}</span>
                  </div>
                )}
              </div>
            ))
          })}
        </motion.div>
      )}

      {/* Recent Activity Feed */}
      {recentActivity && (asArray(recentActivity.signals).length > 0 || asArray(recentActivity.ideas).length > 0) && (
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-3 sm:p-4 md:p-5">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Activity size={12} /> Hoạt Động Gần Đây
          </p>
          <div className="space-y-1.5">
            {asArray(recentActivity.signals).slice(0, 8).map(s => {
              const urgency = URGENCY_CONFIG[s.do_khan_cap]
              const typeConf = SIGNAL_TYPE_CONFIG[s.loai_tin_hieu]
              return (
                <div key={`sig-${s.id}`} className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-800 transition-colors">
                  <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${urgency?.dot || 'bg-gray-500'}`} />
                  <span className={`text-xs px-1.5 py-0.5 rounded border flex-shrink-0 ${typeConf?.bg || 'bg-gray-700 border-gray-600'} ${typeConf?.color || 'text-gray-400'}`}>
                    {typeConf?.label || s.loai_tin_hieu}
                  </span>
                  <p className="text-xs text-gray-300 flex-1 min-w-0 truncate">{s.noi_dung}</p>
                  <span className="text-xs text-gray-600 flex-shrink-0">{s.created_at ? new Date(s.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                </div>
              )
            })}
            {asArray(recentActivity.ideas).slice(0, 3).map(i => (
              <div key={`idea-${i.id}`} className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-800 transition-colors">
                <Lightbulb size={10} className="text-violet-400 flex-shrink-0" />
                <span className="text-xs px-1.5 py-0.5 rounded border bg-violet-500/10 border-violet-500/30 text-violet-300 flex-shrink-0">
                  {i.concept_label || 'Idea'}
                </span>
                <p className="text-xs text-gray-300 flex-1 min-w-0 truncate">{i.title}</p>
                <span className="text-xs text-gray-600 flex-shrink-0">{i.created_at ? new Date(i.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Pool Tab ──────────────────────────────────────────────────────────────────
function PoolTab({ universeId, modules = {} }) {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [signals, setSignals] = useState([])
  const [loading, setLoading] = useState(false)
  const [filterStatus, setFilterStatus] = useState('')
  const [filterLoai, setFilterLoai] = useState('')
  const [filterUrgency, setFilterUrgency] = useState('')
  const [filterModule, setFilterModule] = useState('')
  const [search, setSearch] = useState('')          // live input display value
  const [committedSearch, setCommittedSearch] = useState('') // only updated on Enter
  const [expandedId, setExpandedId] = useState(null)
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [batching, setBatching] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [confirmCleanup, setConfirmCleanup] = useState(false)
  const [editTarget, setEditTarget] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = { universe_id: universeId || undefined, limit: 200 }
      if (filterStatus)          params.status = filterStatus
      if (filterLoai)            params.loai = filterLoai
      if (filterUrgency)         params.do_khan_cap = filterUrgency
      if (filterModule)          params.nguon_module = filterModule
      if (committedSearch.trim()) params.search = committedSearch.trim()
      const r = await poolApi.listSignals(params)
      setSignals(r.data || [])
      setSelectedIds(new Set())
    } catch { toast.error('Không thể tải tín hiệu') }
    setLoading(false)
  }, [universeId, filterStatus, filterLoai, filterUrgency, filterModule, committedSearch])

  useEffect(() => { load() }, [load])

  const updateStatus = async (id, newStatus) => {
    try {
      await poolApi.updateSignalStatus(id, { status: newStatus })
      toast.success('Đã cập nhật trạng thái')
      load()
    } catch { toast.error('Lỗi cập nhật') }
  }

  const deleteSignal = async (id) => {
    try {
      await poolApi.deleteSignal(id)
      toast.success('Đã xóa tín hiệu')
      setDeleteTarget(null)
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi khi xóa') }
  }

  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const selectAll = () => {
    setSelectedIds(new Set(signals.map(s => s.id)))
  }

  const clearSelection = () => setSelectedIds(new Set())

  const batchUpdate = async (newStatus) => {
    if (!selectedIds.size) return
    setBatching(true)
    try {
      await poolApi.batchStatus({ signal_ids: Array.from(selectedIds), status: newStatus })
      toast.success(`Đã cập nhật ${selectedIds.size} tín hiệu → ${newStatus}`)
      setSelectedIds(new Set())
      load()
    } catch { toast.error('Lỗi batch update') }
    setBatching(false)
  }

  const cleanupArchived = async () => {
    setConfirmCleanup(false)
    try {
      const r = await poolApi.cleanupArchived(universeId)
      toast.success(`Đã xóa ${r.data.deleted} tín hiệu lưu trữ`)
      load()
    } catch { toast.error('Lỗi dọn rác') }
  }

  const pendingSignals = signals.filter(s => s.status === 'pending')

  // Type stats for pending signals
  const typeStats = Object.entries(SIGNAL_TYPE_CONFIG).map(([k, v]) => ({
    key: k, label: v.label, color: v.color, bg: v.bg,
    count: pendingSignals.filter(s => s.loai_tin_hieu === k).length,
  })).filter(t => t.count > 0)

  return (
    <div>
      {/* Type quick-stats for pending */}
      {typeStats.length > 0 && (
        <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4 mb-2 sm:mb-4 md:mb-5">
          {typeStats.map(t => (
            <Tooltip key={t.key} text={`${t.count} tín hiệu pending loại ${t.label}. Nhấn để lọc.`} position="bottom" maxWidth={220}>
              <button
                onClick={() => setFilterLoai(filterLoai === t.key ? '' : t.key)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                  filterLoai === t.key ? `${t.bg} ${t.color} ring-1 ring-offset-0` : `bg-gray-900 border-gray-700 text-gray-400 hover:${t.color}`
                }`}
              >
                <span className={t.color}>{t.label}</span>
                <span className="font-bold">{t.count}</span>
              </button>
            </Tooltip>
          ))}
          {filterLoai && (
            <button onClick={() => setFilterLoai('')} className="text-xs text-gray-500 hover:text-white flex items-center gap-1 py-1.5 px-1">
              <XCircle size={12} /> Xóa lọc
            </button>
          )}
        </div>
      )}
      {/* Search + Filters */}
      <div className="space-y-3 mb-2 sm:mb-4 md:mb-5">
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <Tooltip text="Tìm kiếm trong nội dung tín hiệu, đề xuất hành động, hoặc Pool ID. Nhấn Enter để tìm." position="bottom" maxWidth={280}>
            <div className="flex-1 relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') setCommittedSearch(e.target.value) }}
                placeholder="Tìm kiếm tín hiệu... (Enter để tìm)"
                className={`${INPUT} pl-8`}
              />
            </div>
          </Tooltip>
          <Tooltip text="Làm mới danh sách tín hiệu." position="bottom">
            <button onClick={load} className={ICON_BTN}><RefreshCw size={14} /></button>
          </Tooltip>
        </div>
        <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4">
          <Tooltip text="Lọc theo trạng thái tín hiệu." position="bottom" maxWidth={200}>
            <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className={`${SELECT} w-auto text-xs py-1.5`}>
              <option value="">Tất cả TT</option>
              {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </Tooltip>
          <Tooltip text="Lọc theo loại tín hiệu." position="bottom" maxWidth={200}>
            <select value={filterLoai} onChange={e => setFilterLoai(e.target.value)} className={`${SELECT} w-auto text-xs py-1.5`}>
              <option value="">Tất cả loại</option>
              {Object.entries(SIGNAL_TYPE_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </Tooltip>
          <Tooltip text="Lọc theo độ khẩn cấp." position="bottom" maxWidth={200}>
            <select value={filterUrgency} onChange={e => setFilterUrgency(e.target.value)} className={`${SELECT} w-auto text-xs py-1.5`}>
              <option value="">Tất cả ưu tiên</option>
              {Object.entries(URGENCY_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </Tooltip>
          <Tooltip text="Lọc theo module nguồn — xem tín hiệu từ module cụ thể." position="bottom" maxWidth={240}>
            <select value={filterModule} onChange={e => setFilterModule(e.target.value)} className={`${SELECT} w-auto text-xs py-1.5`}>
              <option value="">Tất cả module</option>
              {Object.keys(modules).length > 0
                ? Object.entries(modules).map(([k, v]) => <option key={k} value={k}>{v}</option>)
                : [
                    ['manual',          'Founder (Thủ công)'],
                    ['quy_tac',         'Bộ Luật Máu'],
                    ['thu_vien',        'Thư Viện 2 Kho'],
                    ['dong_thoi_gian',  'Dòng Thời Gian'],
                    ['xa_hoi_van_vat',  'Xã Hội Vạn Vật'],
                    ['cong_nghe_loi',   'Công Nghệ Lõi'],
                    ['ky_xao',          'Kỹ Xảo'],
                    ['he_tu_tuong',     'Hệ Tư Tưởng'],
                    ['cam_xuc',         'Cảm Xúc'],
                    ['su_kien',         'Sự Kiện Thực Tế'],
                    ['nhan_khau',       'Nhân Khẩu Học'],
                    ['chinh_tri',       'Quyền Lực & Giai Cấp'],
                    ['tien_hoa',        'Cơ Cấu Tiến Hóa'],
                    ['drama',           'Drama & Âu'],
                    ['xa_hoi_hoc',      'Xã Hội Học'],
                    ['he_thong_mo',     'Hệ Thống Mở'],
                    ['gia_tri',         'Giá Trị & Chân Lý'],
                    ['knowledge_graph', 'Knowledge Graph'],
                    ['failure_lib',     'Thư Viện Thất Bại'],
                    ['canvas',          'Canvas Intelligence'],
                    ['activity_trail',  'Activity Trail'],
                    ['nguoi_thay',      'Người Thầy (Learning)'],
                    ['timeline_node',   'Mạng Lưới Sống'],
                    ['code_review',     'AI Code Review'],
                    ['self_optim',      'Self Optimization'],
                  ].map(([k, v]) => <option key={k} value={k}>{v}</option>)
              }
            </select>
          </Tooltip>
          <span className="ml-auto text-xs text-gray-500 self-center">{signals.length} tín hiệu</span>
        </div>
      </div>

      {/* Batch action bar */}
      <AnimatePresence>
        {selectedIds.size > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="mb-3 p-3 bg-violet-500/10 border border-violet-500/30 rounded-xl flex flex-wrap gap-2 sm:gap-3 md:gap-4 items-center"
          >
            <span className="text-sm text-violet-300 font-medium">Đã chọn {selectedIds.size} tín hiệu</span>
            <Tooltip text="Lưu trữ tất cả tín hiệu đã chọn." position="top" maxWidth={200}>
              <button onClick={() => batchUpdate('archived')} disabled={batching} className={BTN_GHOST + ' text-xs py-1'}>
                {batching ? <Loader2 size={11} className="animate-spin" /> : <Archive size={11} />} Lưu trữ tất cả
              </button>
            </Tooltip>
            <Tooltip text="Đặt lại tất cả về trạng thái pending." position="top" maxWidth={200}>
              <button onClick={() => batchUpdate('pending')} disabled={batching} className={BTN_GHOST + ' text-xs py-1'}>
                <RefreshCw size={11} /> Reset pending
              </button>
            </Tooltip>
            <button onClick={clearSelection} className="ml-auto text-xs text-gray-500 hover:text-white transition-colors p-1.5">
              <XCircle size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toolbar: select all + cleanup */}
      {signals.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-3">
          <Tooltip text="Chọn tất cả tín hiệu hiện tại." position="bottom" maxWidth={200}>
            <button onClick={selectedIds.size === signals.length ? clearSelection : selectAll}
              className={BTN_GHOST + ' text-xs py-1 whitespace-nowrap'}>
              {selectedIds.size === signals.length ? <CheckSquare size={12} /> : <Square size={12} />}
              {selectedIds.size === signals.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
            </button>
          </Tooltip>
          {isAdmin && (
          <Tooltip text="Xóa sạch tất cả tín hiệu đã lưu trữ (dọn rác). Chỉ admin." position="bottom" maxWidth={240}>
            <button onClick={() => setConfirmCleanup(true)} className={BTN_GHOST + ' text-xs py-1 text-red-400 border-red-500/30 hover:bg-red-500/10 whitespace-nowrap'}>
              <Trash2 size={12} /> Dọn rác (archived)
            </button>
          </Tooltip>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16"><Loader2 size={28} className="animate-spin text-violet-400" /></div>
      ) : signals.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <Layers size={32} className="mx-auto mb-3 opacity-30" />
          <p className="mb-2">Pool trống — hãy đẩy tín hiệu đầu tiên vào</p>
          <p className="text-xs text-gray-600">Hoặc thay đổi bộ lọc để xem các tín hiệu khác</p>
        </div>
      ) : (
        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          {signals.map(s => (
            <SignalCard
              key={s.id}
              signal={s}
              expanded={expandedId === s.id}
              selected={selectedIds.has(s.id)}
              onToggle={() => setExpandedId(expandedId === s.id ? null : s.id)}
              onSelect={() => toggleSelect(s.id)}
              onStatusChange={(newStatus) => updateStatus(s.id, newStatus)}
              onDelete={() => setDeleteTarget(s)}
              onEdit={() => setEditTarget(s)}
            />
          ))}
        </div>
      )}

      {/* Edit Signal Modal */}
      <AnimatePresence>
        {editTarget && (
          <EditSignalModal
            signal={editTarget}
            onClose={() => setEditTarget(null)}
            onSaved={() => { setEditTarget(null); load() }}
          />
        )}
      </AnimatePresence>

      {/* Confirm delete signal */}
      <AnimatePresence>
        {deleteTarget && (
          <ConfirmModal
            title={`Xóa tín hiệu ${deleteTarget.pool_id}?`}
            message="Tín hiệu sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác."
            onConfirm={() => deleteSignal(deleteTarget.id)}
            onCancel={() => setDeleteTarget(null)}
            confirmLabel="Xóa"
            danger={true}
          />
        )}
        {confirmCleanup && (
          <ConfirmModal
            title="Dọn rác Pool?"
            message="Xóa tất cả tín hiệu có trạng thái 'lưu trữ'. Thao tác không thể hoàn tác."
            onConfirm={cleanupArchived}
            onCancel={() => setConfirmCleanup(false)}
            confirmLabel="Dọn sạch"
            danger={true}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function SignalCard({ signal: s, expanded, selected, onToggle, onSelect, onStatusChange, onDelete, onEdit }) {
  const { user } = useAuth()
  const canEdit = user?.role === 'admin' || (user?.company_tier ?? 4) <= 2
  const urgency = URGENCY_CONFIG[s.do_khan_cap] || URGENCY_CONFIG.tham_khao
  const typeConf = SIGNAL_TYPE_CONFIG[s.loai_tin_hieu] || {}
  const statusConf = STATUS_CONFIG[s.status] || {}
  const { copied, copy } = useCopyToClipboard()

  return (
    <div className={`bg-gray-900 rounded-xl border transition-colors ${selected ? 'border-violet-500/60' : expanded ? 'border-violet-500/40' : 'border-gray-800'} overflow-hidden`}>
      <div className="p-4">
        <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
          {/* Checkbox */}
          <Tooltip text="Chọn tín hiệu này để thực hiện hành động hàng loạt." position="right" maxWidth={200}>
            <button
              onClick={e => { e.stopPropagation(); onSelect() }}
              className="mt-0.5 flex-shrink-0 p-1.5 -m-1.5 text-gray-600 hover:text-violet-400 transition-colors"
            >
              {selected ? <CheckSquare size={14} className="text-violet-400" /> : <Square size={14} />}
            </button>
          </Tooltip>
          {/* Urgency dot */}
          <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${urgency.dot}`} />
          {/* Content */}
          <div className="flex-1 min-w-0 cursor-pointer" onClick={onToggle}>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4 mb-1">
              <span className="text-xs font-mono text-gray-500">{s.pool_id}</span>
              <span className={`text-xs px-1.5 py-0.5 rounded border ${typeConf.bg || 'bg-gray-800 border-gray-700'} ${typeConf.color || 'text-gray-400'}`}>
                {typeConf.label || s.loai_tin_hieu}
              </span>
              <span className="text-xs px-1.5 py-0.5 rounded border border-gray-700 text-gray-400">
                {s.nguon_label || s.nguon_module}
              </span>
              {s.is_real_time && (
                <span className="text-xs px-1.5 py-0.5 rounded border border-cyan-500/40 bg-cyan-500/10 text-cyan-400 animate-pulse">
                  ⚡ Real-time
                </span>
              )}
              {s.master_prompt_id && (
                <Tooltip text={`Đã đưa vào Master Prompt #${s.master_prompt_id}`} position="top" maxWidth={200}>
                  <span className="text-xs px-1.5 py-0.5 rounded border border-violet-500/30 bg-violet-500/10 text-violet-400">
                    MP #{s.master_prompt_id}
                  </span>
                </Tooltip>
              )}
              <span className={`text-xs ml-auto ${statusConf.color || 'text-gray-400'}`}>{statusConf.label || s.status}</span>
            </div>
            <p className="text-sm text-gray-200 line-clamp-2 break-words">{s.noi_dung}</p>
          </div>
          {/* Actions */}
          <div className="flex items-center gap-1 flex-shrink-0">
            <Tooltip text="Chỉnh sửa nội dung, loại và độ khẩn cấp của tín hiệu." position="left" maxWidth={240}>
              <button
                onClick={e => { e.stopPropagation(); onEdit && onEdit() }}
                className={ICON_BTN}
              >
                <Edit2 size={12} />
              </button>
            </Tooltip>
            {canEdit && (
            <Tooltip text="Xóa tín hiệu này vĩnh viễn (chỉ admin/editor)." position="left" maxWidth={200}>
              <button
                onClick={e => { e.stopPropagation(); onDelete() }}
                className={ICON_BTN + ' text-red-500/50 hover:text-red-400 hover:bg-red-500/10'}
              >
                <Trash2 size={12} />
              </button>
            </Tooltip>
            )}
            <button onClick={onToggle} className={ICON_BTN}>
              {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          </div>
        </div>
      </div>
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 border-t border-gray-800 pt-4 space-y-3">
              <div className="flex items-start justify-between gap-2 sm:gap-3 md:gap-4">
                <p className="text-sm text-gray-200 leading-relaxed flex-1 min-w-0 break-words">{s.noi_dung}</p>
                <Tooltip text="Sao chép nội dung tín hiệu vào clipboard." position="left" maxWidth={220}>
                  <button onClick={() => copy(`[${s.pool_id}] ${s.noi_dung}${s.de_xuat_hanh_dong ? '\n\n→ ' + s.de_xuat_hanh_dong : ''}`)} className={ICON_BTN}>
                    {copied ? <CheckCircle size={13} className="text-emerald-400" /> : <Copy size={13} />}
                  </button>
                </Tooltip>
              </div>
              {s.de_xuat_hanh_dong && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 mb-1">→ Đề xuất hành động</p>
                  <p className="text-sm text-gray-300 bg-gray-950 rounded-lg p-3 break-words">{s.de_xuat_hanh_dong}</p>
                </div>
              )}
              {Object.keys(s.du_lieu_ho_tro || {}).length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 mb-1">Dữ liệu hỗ trợ</p>
                  <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4">
                    {Object.entries(s.du_lieu_ho_tro).map(([k, v]) => (
                      <span key={k} className="text-xs px-2 py-0.5 bg-gray-800 rounded text-gray-300 break-all">{k}: {String(v)}</span>
                    ))}
                  </div>
                </div>
              )}
              {(s.tags || []).length > 0 && (
                <div className="flex gap-1 flex-wrap">
                  {s.tags.map(t => (
                    <span key={t} className="text-xs px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-300 border border-violet-500/20 max-w-full break-all">
                      <Tag size={9} className="inline mr-1" />{t}
                    </span>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4 pt-1 items-center">
                {s.status === 'pending' && (
                  <>
                    <Tooltip text="Lưu trữ tín hiệu — không xoá, chỉ ẩn khỏi queue active." position="top" maxWidth={230}>
                      <button onClick={() => onStatusChange('archived')} className="text-xs px-2.5 py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg border border-gray-700 transition-colors flex items-center gap-1">
                        <Archive size={10} /> Lưu trữ
                      </button>
                    </Tooltip>
                    <Tooltip text="Đánh dấu tín hiệu này không hiệu quả / không hợp lệ." position="top" maxWidth={230}>
                      <button onClick={() => onStatusChange('failed')} className="text-xs px-2.5 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg border border-red-500/30 transition-colors flex items-center gap-1">
                        <XCircle size={10} /> Đánh dấu thất bại
                      </button>
                    </Tooltip>
                  </>
                )}
                {s.status !== 'pending' && (
                  <Tooltip text="Đặt lại tín hiệu về trạng thái chờ xử lý." position="top" maxWidth={220}>
                    <button onClick={() => onStatusChange('pending')} className="text-xs px-2.5 py-1 bg-yellow-500/10 hover:bg-yellow-500/20 text-yellow-400 rounded-lg border border-yellow-500/30 transition-colors flex items-center gap-1">
                      <RefreshCw size={10} /> Đặt lại Pending
                    </button>
                  </Tooltip>
                )}
                <span className="ml-auto text-xs text-gray-600">
                  {s.created_at ? new Date(s.created_at).toLocaleString('vi-VN') : ''}
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── Edit Signal Modal ─────────────────────────────────────────────────────────
function EditSignalModal({ signal, onClose, onSaved }) {
  const [form, setForm] = useState({
    noi_dung: signal.noi_dung || '',
    de_xuat_hanh_dong: signal.de_xuat_hanh_dong || '',
    do_khan_cap: signal.do_khan_cap || 'tham_khao',
    loai_tin_hieu: signal.loai_tin_hieu || 'co_hoi',
    tags: (signal.tags || []).join(', '),
    is_real_time: signal.is_real_time || false,
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const handleSave = async () => {
    if (!form.noi_dung.trim()) return toast.error('Nội dung không được để trống')
    setSaving(true)
    try {
      await poolApi.updateSignal(signal.id, {
        noi_dung: form.noi_dung,
        de_xuat_hanh_dong: form.de_xuat_hanh_dong || null,
        do_khan_cap: form.do_khan_cap,
        loai_tin_hieu: form.loai_tin_hieu,
        tags: form.tags ? form.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
        is_real_time: form.is_real_time,
      })
      toast.success('Đã cập nhật tín hiệu')
      onSaved()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi khi cập nhật')
    }
    setSaving(false)
  }

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2 sm:mb-4 md:mb-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
            <Edit2 size={15} className="text-violet-400" />
            Chỉnh sửa tín hiệu <span className="text-violet-400 font-mono">{signal.pool_id}</span>
          </h3>
          <button onClick={onClose} className={ICON_BTN}><XCircle size={16} /></button>
        </div>

        <div className="space-y-2 sm:space-y-3 md:space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <Tooltip text="Loại tín hiệu quyết định cách Engine ưu tiên và phân nhóm." position="top" maxWidth={250}>
                <label className={LABEL}>Loại tín hiệu</label>
              </Tooltip>
              <select value={form.loai_tin_hieu} onChange={e => setForm(p => ({ ...p, loai_tin_hieu: e.target.value }))} className={SELECT}>
                {Object.entries(SIGNAL_TYPE_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <Tooltip text="Khẩn cấp = hôm nay | Quan trọng = tuần này | Tham khảo = tùy." position="top" maxWidth={250}>
                <label className={LABEL}>Độ khẩn cấp</label>
              </Tooltip>
              <select value={form.do_khan_cap} onChange={e => setForm(p => ({ ...p, do_khan_cap: e.target.value }))} className={SELECT}>
                {Object.entries(URGENCY_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          </div>

          <div>
            <Tooltip text="Nội dung chính của tín hiệu — AI đọc phần này để phân tích và tổng hợp." position="top" maxWidth={300}>
              <label className={LABEL}>Nội dung tín hiệu *</label>
            </Tooltip>
            <textarea
              value={form.noi_dung}
              onChange={e => setForm(p => ({ ...p, noi_dung: e.target.value }))}
              rows={4}
              placeholder="Mô tả chi tiết tín hiệu..."
              className={TEXTAREA}
            />
            <div className="flex justify-end mt-1">
              <span className={`text-xs ${form.noi_dung.length > 500 ? 'text-yellow-400' : 'text-gray-600'}`}>{form.noi_dung.length} ký tự</span>
            </div>
          </div>

          <div>
            <Tooltip text="Gợi ý hành động cụ thể — AI dùng để tạo Master Prompt súc tích hơn." position="top" maxWidth={280}>
              <label className={LABEL}>Đề xuất hành động (tùy chọn)</label>
            </Tooltip>
            <input
              value={form.de_xuat_hanh_dong}
              onChange={e => setForm(p => ({ ...p, de_xuat_hanh_dong: e.target.value }))}
              placeholder="Cần làm gì để phản hồi?"
              className={INPUT}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
            <div>
              <Tooltip text="Tags phân loại — phân cách bằng dấu phẩy. VD: retention, gap, xu_huong" position="top" maxWidth={250}>
                <label className={LABEL}>Tags</label>
              </Tooltip>
              <input
                value={form.tags}
                onChange={e => setForm(p => ({ ...p, tags: e.target.value }))}
                placeholder="tag1, tag2, tag3"
                className={INPUT}
              />
            </div>
            <div className="flex items-end pb-2">
              <Tooltip text="Real-time = tín hiệu khẩn cấp, AI ưu tiên ngay lần tổng hợp sắp nhất." position="top" maxWidth={260}>
                <label className="flex items-center gap-2 sm:gap-3 md:gap-4 cursor-pointer p-3 rounded-xl border border-gray-700 hover:border-violet-500/50 transition-colors bg-gray-950 w-full">
                  <input
                    type="checkbox"
                    checked={form.is_real_time}
                    onChange={e => setForm(p => ({ ...p, is_real_time: e.target.checked }))}
                    className="rounded accent-violet-500"
                  />
                  <span className="text-sm text-gray-300">⚡ Real-time</span>
                </label>
              </Tooltip>
            </div>
          </div>
        </div>

        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <Tooltip text="Lưu thay đổi — không thay đổi trạng thái tín hiệu." position="top" maxWidth={250}>
            <button onClick={handleSave} disabled={saving || !form.noi_dung.trim()} className={`flex-1 ${BTN_PRIMARY}`}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
              Lưu thay đổi
            </button>
          </Tooltip>
        </div>
      </motion.div>
    </div>
  )
}

// ── Push Signal Tab ───────────────────────────────────────────────────────────
function PushTab({ universeId, modules }) {
  const [form, setForm] = useState({
    nguon_module: 'manual',
    loai_tin_hieu: 'co_hoi',
    do_khan_cap: 'tham_khao',
    noi_dung: '',
    de_xuat_hanh_dong: '',
    tags: '',
    is_real_time: false,
  })
  const [saving, setSaving] = useState(false)

  if (!universeId) return <EmptySelect />

  const setField = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const handlePush = async () => {
    if (!form.noi_dung.trim()) return toast.error('Hãy mô tả tín hiệu')
    setSaving(true)
    try {
      await poolApi.pushSignal({
        universe_id: universeId,
        nguon_module: form.nguon_module,
        loai_tin_hieu: form.loai_tin_hieu,
        do_khan_cap: form.do_khan_cap,
        noi_dung: form.noi_dung,
        de_xuat_hanh_dong: form.de_xuat_hanh_dong || undefined,
        tags: form.tags ? form.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
        is_real_time: form.is_real_time,
      })
      toast.success('Tín hiệu đã vào Pool!')
      setForm(p => ({ ...p, noi_dung: '', de_xuat_hanh_dong: '', tags: '' }))
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Lỗi khi đẩy tín hiệu')
    }
    setSaving(false)
  }

  return (
    <div className="max-w-sm sm:max-w-md md:max-w-lg lg:max-w-2xl mx-auto space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5">
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
        <h3 className="text-sm font-semibold text-white mb-3 sm:mb-4 md:mb-5 flex items-center gap-2 sm:gap-3 md:gap-4">
          <Send size={16} className="text-violet-400" /> Đẩy Tín Hiệu Mới Vào Pool
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-2 sm:mb-3 md:mb-5">
          <div>
            <Tooltip text="Chọn module NOVIVO GENESIS mà tín hiệu này xuất phát từ. Ảnh hưởng đến cách AI phân loại và ưu tiên." position="top" maxWidth={260}>
              <label className={LABEL}>Module nguồn</label>
            </Tooltip>
            <select value={form.nguon_module} onChange={e => setField('nguon_module', e.target.value)} className={SELECT}>
              {Object.entries(modules).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              {Object.keys(modules).length === 0 && <option value="manual">Founder (Thủ công)</option>}
            </select>
          </div>
          <div>
            <Tooltip text="Loại tín hiệu quyết định cách Engine xử lý: Cơ Hội=ưu tiên cao, Cảnh Báo=cần xử lý ngay, Tiềm Năng=lưu dài hạn." position="top" maxWidth={280}>
              <label className={LABEL}>Loại tín hiệu</label>
            </Tooltip>
            <select value={form.loai_tin_hieu} onChange={e => setField('loai_tin_hieu', e.target.value)} className={SELECT}>
              {Object.entries(SIGNAL_TYPE_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div>
            <Tooltip text="Khẩn cấp = xử lý ngay hôm nay | Quan trọng = trong tuần này | Tham khảo = có thể bỏ qua" position="top" maxWidth={280}>
              <label className={LABEL}>Độ khẩn cấp</label>
            </Tooltip>
            <select value={form.do_khan_cap} onChange={e => setField('do_khan_cap', e.target.value)} className={SELECT}>
              {Object.entries(URGENCY_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
        </div>

        <div className="mb-3">
          <Tooltip text="Mô tả càng chi tiết càng tốt — số liệu, bối cảnh, quan sát. AI sử dụng mô tả này để phân nhóm và tổng hợp." position="top" maxWidth={300}>
            <label className={LABEL}>Nội dung tín hiệu *</label>
          </Tooltip>
          <textarea
            value={form.noi_dung}
            onChange={e => setField('noi_dung', e.target.value)}
            rows={4}
            placeholder="Mô tả chi tiết tín hiệu — điều gì đang xảy ra, số liệu nếu có..."
            className={TEXTAREA}
          />
          <div className="flex justify-end mt-1">
            <span className={`text-xs ${form.noi_dung.length > 600 ? 'text-yellow-400' : form.noi_dung.length > 400 ? 'text-gray-400' : 'text-gray-600'}`}>
              {form.noi_dung.length} / 800 ký tự
            </span>
          </div>
        </div>

        <div className="mb-3">
          <Tooltip text="Gợi ý cụ thể về việc cần làm ngay sau khi nhận tín hiệu. AI sử dụng để tạo Master Prompt súc tích hơn." position="top" maxWidth={300}>
            <label className={LABEL}>Đề xuất hành động (tùy chọn)</label>
          </Tooltip>
          <input
            value={form.de_xuat_hanh_dong}
            onChange={e => setField('de_xuat_hanh_dong', e.target.value)}
            placeholder="Cần làm gì để phản hồi tín hiệu này?"
            className={INPUT}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-2 sm:mb-3 md:mb-5">
          <div>
            <Tooltip text="Tags giúp phân loại và tìm kiếm tín hiệu sau này. VD: retention, gap, cam_xuc, xu_huong" position="top" maxWidth={280}>
              <label className={LABEL}>Tags (phân cách bằng dấu phẩy)</label>
            </Tooltip>
            <input
              value={form.tags}
              onChange={e => setField('tags', e.target.value)}
              placeholder="cam_xuc, retention, gap"
              className={INPUT}
            />
          </div>
          <div className="flex items-end pb-2">
            <Tooltip text="Real-time = tín hiệu khẩn cấp cần phản ứng ngay trong vài giờ. AI sử dụng để ưu tiên khi lọc tín hiệu." position="top" maxWidth={280}>
              <label className="flex items-center gap-2 sm:gap-3 md:gap-4 cursor-pointer p-3 rounded-xl border border-gray-700 hover:border-violet-500/50 transition-colors bg-gray-950">
                <input
                  type="checkbox"
                  checked={form.is_real_time}
                  onChange={e => setField('is_real_time', e.target.checked)}
                  className="rounded accent-violet-500"
                />
                <span className="text-sm text-gray-300">⚡ Real-time</span>
              </label>
            </Tooltip>
          </div>
        </div>

        {/* Signal preview */}
        {form.noi_dung.trim() && (
          <div className="mb-3 sm:mb-4 md:mb-5 p-3 bg-gray-950 rounded-xl border border-gray-700">
            <p className="text-xs font-semibold text-gray-500 mb-2">Xem trước tín hiệu</p>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4 mb-1">
              <div className={`w-2 h-2 rounded-full ${URGENCY_CONFIG[form.do_khan_cap]?.dot || 'bg-gray-500'}`} />
              <span className={`text-xs px-1.5 py-0.5 rounded border ${SIGNAL_TYPE_CONFIG[form.loai_tin_hieu]?.bg} ${SIGNAL_TYPE_CONFIG[form.loai_tin_hieu]?.color}`}>
                {SIGNAL_TYPE_CONFIG[form.loai_tin_hieu]?.label}
              </span>
              <span className="text-xs text-gray-500">{modules[form.nguon_module] || form.nguon_module}</span>
              {form.is_real_time && <span className="text-xs text-cyan-400">⚡ Real-time</span>}
            </div>
            <p className="text-xs text-gray-300 line-clamp-3 break-words">{form.noi_dung}</p>
          </div>
        )}

        <Tooltip text="Đẩy tín hiệu vào Pool — AI sẽ sử dụng trong lần chạy Engine tiếp theo. Nếu đánh dấu Real-time, AI sử dụng ngay lần tổng hợp sắp nhất." position="top" maxWidth={340}>
          <button
            onClick={handlePush}
            disabled={saving || !form.noi_dung.trim()}
            className={`w-full flex items-center justify-center gap-2 sm:gap-3 md:gap-4 py-3 ${BTN_PRIMARY}`}
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            Đẩy Vào Pool
          </button>
        </Tooltip>
      </div>

      {/* Signal type guide */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 md:gap-4">
        {Object.entries(SIGNAL_TYPE_CONFIG).map(([k, v]) => (
          <div key={k} className={`p-3 rounded-xl border ${v.bg}`}>
            <p className={`text-xs font-semibold mb-1 ${v.color}`}>{v.label}</p>
            <p className="text-xs text-gray-400">
              {k === 'co_hoi'    ? '"Có thể làm điều gì đó hay ở đây" — từ: Hệ thống Mở, Sự kiện, Trend' :
               k === 'canh_bao' ? '"Có gì đó đang sai hoặc sắp sai" — từ: Failure Lib, Code Review, Trail' :
               k === 'yeu_cau'  ? '"Khán giả / hệ thống đang cần điều này" — từ: Cộng đồng, Cảm xúc' :
               k === 'ghi_nhan' ? '"Điều này đang hoạt động tốt" — từ: Canvas, Feedback Loop' :
               k === 'mau_thuan'? '"Điều này xung đột với điều kia" — từ: Knowledge Graph, Quy tắc' :
                                  '"Chưa ai làm nhưng có thể rất hay" — từ: Nghiên cứu, Xã hội học'}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Master Prompts Tab ────────────────────────────────────────────────────────
function PromptsTab({ universeId, universe }) {
  const { user } = useAuth()
  const canEdit = user?.role === 'admin' || (user?.company_tier ?? 4) <= 2
  const [prompts, setPrompts] = useState([])
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [synthesizing, setSynthesizing] = useState(false)
  const [episodeRef, setEpisodeRef] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const { copied, copy } = useCopyToClipboard()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await poolApi.listMasterPrompts(universeId)
      setPrompts(r.data || [])
    } catch { toast.error('Không thể tải Master Prompts') }
    setLoading(false)
  }, [universeId])

  useEffect(() => { load() }, [load])

  const deleteMp = async (id) => {
    setDeleteTarget(null)
    try {
      await poolApi.deleteMasterPrompt(id)
      toast.success('Đã xóa Master Prompt và các ý tưởng liên quan')
      if (selected?.id === id) setSelected(null)
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Lỗi khi xóa') }
  }

  const synthesize = async () => {
    if (!universeId) return toast.error('Chưa chọn vũ trụ')
    setSynthesizing(true)
    try {
      const targetEpisodeRef = episodeRef.trim() || `Tập ${(universe?.episode_count || 0) + 1}`
      const r = await poolApi.synthesize({ universe_id: universeId, episode_ref: targetEpisodeRef })
      toast.success('Master Prompt đã được tạo!')
      load()
      setSelected(r.data)
    } catch (e) {
      // Tổng hợp gọi AI trực tiếp (blocking) — timeout phía client không có nghĩa
      // là backend thất bại, có thể vẫn đang chạy xong ở server.
      if (e?.code === 'ECONNABORTED' || /timeout/i.test(e?.message || '')) {
        toast('⏳ Hết thời gian chờ — có thể vẫn đang tổng hợp ở backend. Đợi rồi bấm Làm mới.', { duration: 8000 })
      } else {
        toast.error(e?.response?.data?.detail || 'Lỗi khi tổng hợp')
      }
    }
    setSynthesizing(false)
  }

  const generateIdeas = async (mpId) => {
    setGenerating(true)
    try {
      await poolApi.generateIdeas(mpId)
      toast.success('Đã sinh ý tưởng! Xem tab Ý Tưởng.')
      // Reload prompt list to update ideas_generated count
      const r = await poolApi.listMasterPrompts(universeId)
      const updatedPrompts = r.data || []
      setPrompts(updatedPrompts)
      // Update selected with fresh data
      const updated = updatedPrompts.find(p => p.id === mpId)
      if (updated) setSelected(updated)
    } catch (e) {
      // Sinh ý tưởng chạy 3 agent AI song song (blocking) — timeout phía client
      // không có nghĩa là backend thất bại, có thể vẫn đang chạy xong ở server.
      if (e?.code === 'ECONNABORTED' || /timeout/i.test(e?.message || '')) {
        toast('⏳ Hết thời gian chờ — có thể vẫn đang sinh ý tưởng ở backend. Đợi rồi bấm Làm mới.', { duration: 8000 })
      } else {
        toast.error(e?.response?.data?.detail || 'Lỗi khi sinh ý tưởng')
      }
    }
    setGenerating(false)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
      {/* List */}
      <div>
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 md:gap-4 mb-2 sm:mb-4 md:mb-5">
          <Tooltip text="Nhập tên tập tham chiếu nếu muốn ghi đè. Để trống hệ thống sẽ tự dùng tập kế tiếp của vũ trụ." position="top" maxWidth={280} className="w-full sm:flex-1">
            <input
              value={episodeRef}
              onChange={e => setEpisodeRef(e.target.value)}
              placeholder={`Để trống = Tập ${(universe?.episode_count || 0) + 1}`}
              className={INPUT}
            />
          </Tooltip>
          <div className="flex gap-2 sm:gap-3 md:gap-4">
            <Tooltip text="AI đọc tất cả tín hiệu pending rồi tổng hợp thành 1 Master Prompt đầy đủ ngữ cảnh. Các tín hiệu sử dụng sẽ chuyển sang trạng thái 'processed'." position="bottom" maxWidth={300} className="flex-1 sm:flex-none">
              <button onClick={synthesize} disabled={synthesizing || !universeId} className={BTN_PRIMARY + ' whitespace-nowrap w-full'}>
                {synthesizing ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                Tổng Hợp
              </button>
            </Tooltip>
            <Tooltip text="Làm mới danh sách Master Prompts." position="bottom">
              <button onClick={load} className={ICON_BTN + ' shrink-0'}><RefreshCw size={14} /></button>
            </Tooltip>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-8"><Loader2 size={24} className="animate-spin text-violet-400" /></div>
        ) : (
          <div className="space-y-2 sm:space-y-3 md:space-y-4">
            {prompts.map(mp => (
              <div
                key={mp.id}
                onClick={() => setSelected(mp)}
                className={`p-4 rounded-xl border cursor-pointer transition-colors ${selected?.id === mp.id ? 'border-violet-500 bg-violet-500/10' : 'border-gray-800 bg-gray-900 hover:border-gray-700'}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-mono text-gray-500">MP #{mp.id}</span>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 md:gap-4">
                    <span className={`text-xs font-medium ${mp.token_count > 1000 ? 'text-red-400' : mp.token_count > 500 ? 'text-yellow-400' : 'text-gray-400'}`}>
                      {mp.token_count > 1000 && '⚠️ '}{mp.token_count?.toLocaleString()} tokens
                    </span>
                    {canEdit && (
                    <Tooltip text="Xóa Master Prompt này và tất cả ý tưởng liên quan (chỉ admin/editor)." position="left" maxWidth={240}>
                      <button
                        onClick={e => { e.stopPropagation(); setDeleteTarget(mp) }}
                        className={ICON_BTN + ' text-red-500/50 hover:text-red-400 hover:bg-red-500/10'}
                      >
                        <Trash2 size={11} />
                      </button>
                    </Tooltip>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4 text-xs">
                  <span className="text-red-400">🔴 {mp.urgent_count}</span>
                  <span className="text-yellow-400">🟡 {mp.important_count}</span>
                  <span className="text-gray-400">{mp.signal_count} signals</span>
                  <span className="text-violet-400 ml-auto">{mp.ideas_generated} ideas</span>
                </div>
                {mp.episode_ref && <p className="text-xs text-cyan-400 mt-1">Tập: {mp.episode_ref}</p>}
                <p className="text-xs text-gray-500 mt-1">{mp.created_at ? new Date(mp.created_at).toLocaleString('vi-VN') : ''}</p>
              </div>
            ))}
            {prompts.length === 0 && !loading && (
              <div className="text-center py-10 text-gray-500 text-sm">Chưa có Master Prompt nào — hãy tổng hợp</div>
            )}
          </div>
        )}
      </div>

      {/* Detail */}
      <div>
        {selected ? (
          <div className="bg-gray-900 rounded-xl border border-violet-500/30 p-5">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-semibold text-white">Master Prompt #{selected.id}</p>
              <div className="flex gap-2 sm:gap-3 md:gap-4">
                <Tooltip text="Sao chép toàn bộ nội dung Master Prompt vào clipboard." position="left" maxWidth={230}>
                  <button onClick={() => copy(selected.body)} className={ICON_BTN}>
                    {copied ? <CheckCircle size={14} className="text-emerald-400" /> : <Copy size={14} />}
                  </button>
                </Tooltip>
                <Tooltip text="Multi-agent sinh ý tưởng từ Master Prompt này: Script Concepter + Trend Researcher + Opportunity Analyzer chạy song song. Kết quả xuất hiện ở tab Ý Tưởng." position="left" maxWidth={320}>
                  <button
                    onClick={() => generateIdeas(selected.id)}
                    disabled={generating}
                    className={BTN_PRIMARY + ' text-xs py-1.5 px-3'}
                  >
                    {generating ? <Loader2 size={12} className="animate-spin" /> : <Lightbulb size={12} />}
                    Sinh Ý Tưởng
                  </button>
                </Tooltip>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 text-xs mb-3">
              <span className="text-red-400">🔴 {selected.urgent_count} khẩn</span>
              <span className="text-yellow-400">🟡 {selected.important_count} QT</span>
              <span className="text-gray-400">{selected.signal_count} signals</span>
              <span className={`font-medium ${selected.token_count > 1000 ? 'text-red-400' : selected.token_count > 500 ? 'text-yellow-400' : 'text-cyan-400'}`}>
                ~{selected.token_count?.toLocaleString()} tokens
                {selected.token_count > 1000 && ' ⚠️ quá dài'}
              </span>
              <span className="text-violet-400 ml-auto">{selected.ideas_generated} ideas đã sinh</span>
            </div>
            {selected.synthesis_notes && (
              <div className="p-2 bg-violet-500/5 border border-violet-500/20 rounded-lg mb-3">
                <p className="text-xs text-violet-300 italic">{selected.synthesis_notes}</p>
              </div>
            )}
            <pre className="text-xs text-gray-300 whitespace-pre-wrap break-words font-sans leading-relaxed max-h-96 overflow-y-auto bg-gray-950 rounded-lg p-3 sm:p-4 md:p-5">
              {selected.body}
            </pre>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-48 text-gray-500">
            <FileText size={32} className="mb-3 opacity-30" />
            <p className="text-sm">Chọn một Master Prompt để xem chi tiết</p>
          </div>
        )}
      </div>

      {/* Confirm delete MP */}
      <AnimatePresence>
        {deleteTarget && (
          <ConfirmModal
            title={`Xóa Master Prompt #${deleteTarget.id}?`}
            message={`Sẽ xóa vĩnh viễn Master Prompt này và ${deleteTarget.ideas_generated || 0} ý tưởng liên quan. Các tín hiệu sẽ được khôi phục về trạng thái pending.`}
            onConfirm={() => deleteMp(deleteTarget.id)}
            onCancel={() => setDeleteTarget(null)}
            confirmLabel="Xóa"
            danger={true}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ── Ideas Tab ─────────────────────────────────────────────────────────────────

// ─── ScriptPanel (Quick Script Viewer) ────────────────────────────────────────
function CopyBtn({ text, label = 'Copy' }) {
  const { copied, copy } = useCopyToClipboard()
  return (
    <button
      onClick={() => copy(text)}
      className="flex items-center gap-1 text-xs px-2 py-1 bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 rounded-lg border border-violet-500/30 transition-colors flex-shrink-0"
    >
      {copied ? <CheckCircle size={11} /> : <Copy size={11} />} {label}
    </button>
  )
}

function ScriptPanel({ script, onClose }) {
  const isNew = Boolean(script.full_story || script.video_prompt)
  const shots = asArray(script.shot_list)
  const segments = asArray(script.segments)
  return (
    <div className="mt-3 rounded-xl border border-violet-500/30 bg-gray-950 p-4 space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <FileText size={14} className="text-violet-400 flex-shrink-0" />
        <h3 className="font-bold text-sm text-white flex-1 min-w-0 break-words">{script.title || 'K\u1ecbch b\u1ea3n'}</h3>
        {isNew && script.target_model && (
          <span className="text-xs px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 flex items-center gap-1"><Cpu size={10} /> {script.target_model}</span>
        )}
        {script.total_duration && (
          <span className="text-xs text-gray-500 flex items-center gap-1"><Clock size={10} />{script.total_duration}s</span>
        )}
        <button onClick={onClose} className={ICON_BTN}><X size={13} /></button>
      </div>

      {/* NEW FORMAT \u2014 Full Story (tr\u1ee5c ch\u00ednh) */}
      {isNew && script.full_story && (
        <div className="rounded-xl px-3 py-2.5 bg-amber-500/8 border border-amber-500/20 space-y-1">
          <p className="text-xs font-semibold text-amber-300 mb-1 flex items-center gap-1.5"><Zap size={11} /> Full Story \u2014 c\u00e2u chuy\u1ec7n \u0111\u1ea7y \u0111\u1ee7 c\u1ee7a \u00fd t\u01b0\u1edfng</p>
          <p className="text-sm text-gray-200 whitespace-pre-wrap break-words leading-relaxed">{script.full_story}</p>
        </div>
      )}

      {/* NEW FORMAT \u2014 Video Prompt (deliverable ch\u00ednh, c\u00f3 Copy) */}
      {isNew && script.video_prompt && (
        <div className="rounded-xl p-3 bg-gray-900 border border-violet-500/30 space-y-2">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold text-violet-300 flex items-center gap-1.5 flex-1 min-w-0 truncate"><Wand2 size={11} className="flex-shrink-0" /> Prompt cho {script.target_model || 'AI Video'} (copy & d\u00e1n v\u00e0o tool)</p>
            <CopyBtn text={script.video_prompt} label="Copy prompt" />
          </div>
          <pre className="text-xs text-emerald-100 whitespace-pre-wrap break-words font-mono leading-relaxed bg-gray-950 rounded-lg p-2.5 border border-gray-800 max-h-60 overflow-y-auto">{script.video_prompt}</pre>
        </div>
      )}

      {isNew && script.seedance_prompt_zh && (
        <div className="rounded-xl p-3 bg-red-950/20 border border-red-500/30 space-y-2">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold text-red-300 flex items-center gap-1.5 flex-1"><Wand2 size={11} /> Seedance Prompt \u4e2d\u6587</p>
            <CopyBtn text={script.seedance_prompt_zh} label="Copy \u4e2d\u6587" />
          </div>
          <pre className="text-xs text-red-50 whitespace-pre-wrap break-words font-mono leading-relaxed bg-gray-950 rounded-lg p-2.5 border border-gray-800 max-h-60 overflow-y-auto">{script.seedance_prompt_zh}</pre>
        </div>
      )}

      {/* NEW FORMAT \u2014 Shot list */}
      {isNew && shots.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{shots.length} shot</p>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {shots.map((sh, i) => (
              <div key={i} className="bg-gray-900 rounded-xl p-3 space-y-1 border border-gray-800">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-violet-500/20 text-violet-300">Shot {sh.shot || i + 1}</span>
                  {sh.duration && <span className="ml-auto text-xs text-gray-500">{sh.duration}s</span>}
                </div>
                {sh.visual && <p className="text-xs text-gray-300 break-words"><span className="text-amber-300/80">Visual:</span> {sh.visual}</p>}
                {sh.camera && <p className="text-xs text-gray-400 break-words"><span className="text-cyan-300/80">Camera:</span> {sh.camera}</p>}
                {sh.motion && <p className="text-xs text-gray-400 break-words"><span className="text-cyan-300/80">Motion:</span> {sh.motion}</p>}
                {sh.dialogue && <p className="text-xs text-violet-200 break-words"><span className="text-violet-400">Dialogue:</span> {sh.dialogue}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* NEW FORMAT \u2014 Voiceover / Visual style / Negative prompt */}
      {isNew && script.voiceover_script && (
        <div className="rounded-xl p-3 bg-gray-900 border border-gray-800 space-y-1.5">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold text-violet-300 flex items-center gap-1.5 flex-1"><Mic size={11} /> Voiceover / Narration</p>
            <CopyBtn text={script.voiceover_script} />
          </div>
          <p className="text-sm text-gray-200 whitespace-pre-wrap break-words">{script.voiceover_script}</p>
        </div>
      )}
      {isNew && script.visual_style && (
        <div className="rounded-xl p-3 bg-gray-900 border border-gray-800">
          <p className="text-xs text-gray-500 mb-1 flex items-center gap-1.5"><Eye size={11} /> Visual style</p>
          <p className="text-xs text-white break-words">{script.visual_style}</p>
        </div>
      )}
      {isNew && script.negative_prompt && (
        <div className="rounded-xl p-3 bg-gray-900 border border-gray-800">
          <p className="text-xs text-gray-500 mb-1">Negative prompt</p>
          <p className="text-xs text-red-200/80 break-words">{script.negative_prompt}</p>
        </div>
      )}

      {/* LEGACY FALLBACK \u2014 k\u1ecbch b\u1ea3n c\u0169 d\u1ea1ng segments trong DB */}
      {!isNew && script.hook && (
        <div className="rounded-xl px-3 py-2.5 bg-amber-500/8 border border-amber-500/20">
          <p className="text-xs font-semibold text-amber-300 mb-1 flex items-center gap-1.5"><Zap size={11} /> Hook (3 gi\u00e2y \u0111\u1ea7u)</p>
          <p className="text-sm text-white italic break-words">"{script.hook}"</p>
        </div>
      )}
      {!isNew && segments.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{segments.length} ph\u00e2n \u0111o\u1ea1n</p>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {segments.map((seg, i) => (
              <div key={i} className="bg-gray-900 rounded-xl p-3 space-y-2 border border-gray-800">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-violet-500/20 text-violet-300">\u0110o\u1ea1n {seg.segment_number}</span>
                  <span className="ml-auto text-xs text-gray-500">{seg.duration}s</span>
                </div>
                {seg.voiceover && (
                  <p className="text-sm break-words">
                    <span className="text-violet-400 text-xs flex items-center gap-1 mb-0.5"><Mic size={10} /> L\u1eddi tho\u1ea1i AI</span>
                    <span className="text-gray-200">"{seg.voiceover}"</span>
                  </p>
                )}
                {seg.on_screen_text && (
                  <p className="text-sm break-words">
                    <span className="text-emerald-400 text-xs flex items-center gap-1 mb-0.5"><Eye size={10} /> Text m\u00e0n h\u00ecnh</span>
                    <span className="text-emerald-200">{seg.on_screen_text}</span>
                  </p>
                )}
                {seg.visual_prompt && (
                  <p className="text-xs italic text-amber-200/70 flex items-start gap-1 break-words">
                    <Wand2 size={10} className="mt-0.5 flex-shrink-0 text-amber-400" /><span className="min-w-0">{seg.visual_prompt}</span>
                  </p>
                )}
                {seg.transition && <p className="text-xs text-gray-600 break-words">Chuy\u1ec3n c\u1ea3nh: {seg.transition}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {script.background_music && (
          <div className="bg-gray-900 rounded-xl p-3 border border-gray-800">
            <p className="text-xs text-gray-500 mb-1 flex items-center gap-1.5"><Music size={11} /> Nh\u1ea1c n\u1ec1n</p>
            <p className="text-xs text-white break-words">{script.background_music}</p>
          </div>
        )}
        {asStringArray(script.hashtags).length > 0 && (
          <div className="bg-gray-900 rounded-xl p-3 border border-gray-800">
            <p className="text-xs text-gray-500 mb-1 flex items-center gap-1.5"><Hash size={11} /> Hashtags</p>
            <div className="flex flex-wrap gap-1">
              {asStringArray(script.hashtags).map(h => <span key={h} className="text-xs text-violet-300 break-all">{h}</span>)}
            </div>
          </div>
        )}
      </div>

      {script.ai_tools && (
        <div className="rounded-xl p-3 text-xs bg-violet-500/8 border border-violet-500/20">
          <p className="font-semibold text-violet-300 mb-1 flex items-center gap-1.5"><Bot size={11} /> Pipeline AI g\u1ee3i \u00fd</p>
          <p className="text-gray-400 break-words">{script.ai_tools}</p>
        </div>
      )}

      <p className="text-xs text-gray-600 text-center">
        \u2713 \u0110\u00e3 l\u01b0u v\u00e0o Kanban S\u1ea3n Xu\u1ea5t \u2014 xem l\u1ea1i t\u1ea1i trang <span className="text-violet-400">L\u00ean K\u1ebf Ho\u1ea1ch</span>
      </p>
    </div>
  )
}

function IdeasTab({ universeId, onOpenOrchestrator }) {
  const { user } = useAuth()
  const canEdit = user?.role === 'admin' || (user?.company_tier ?? 4) <= 2
  const [ideas, setIdeas] = useState([])
  const [loading, setLoading] = useState(false)
  const [expandedId, setExpandedId] = useState(null)
  const [filterStatus, setFilterStatus] = useState('')
  const [filterLabel, setFilterLabel] = useState('')
  const [searchText, setSearchText] = useState('')
  const [createdMap, setCreatedMap] = useState({})
  const [loadingScriptId, setLoadingScriptId] = useState(null)
  const { duration, aiStyle, voiceTone } = useSettings()
  const { copy } = useCopyToClipboard()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = { universe_id: universeId || undefined, limit: 200 }
      if (filterStatus)  params.status = filterStatus
      if (filterLabel)   params.concept_label = filterLabel
      const r = await poolApi.listIdeas(params)
      setIdeas(r.data || [])
    } catch { toast.error('Không thể tải ý tưởng') }
    setLoading(false)
  }, [universeId, filterStatus, filterLabel])

  useEffect(() => { load() }, [load])

  const updateStatus = async (id, newStatus, why) => {
    try {
      await poolApi.setIdeaStatus(id, { status: newStatus, why })
      toast.success('Đã cập nhật')
      load()
    } catch { toast.error('Lỗi cập nhật') }
  }

  const deleteIdea = async (id) => {
    try {
      await poolApi.deleteIdea(id)
      toast.success('Đã xóa ý tưởng')
      load()
    } catch (e) { toast.error(e?.response?.data?.detail || 'Không thể xóa — chỉ admin/editor') }
  }

  const handleGenScript = async (idea) => {
    if (!universeId) {
      toast.error('Hãy chọn Universe trước khi tạo tập')
      return
    }
    const targetEpisodeNumber = parseEpisodeNumber(idea.episode_ref)
    if (!targetEpisodeNumber) {
      toast.error('Ý tưởng này chưa gắn Tập tham chiếu. Hãy tạo Master Prompt có episode_ref rồi sinh lại idea.')
      return
    }
    setLoadingScriptId(idea.id)
    try {
      const res = await poolApi.generateIdeaScript(idea.id, {
        duration_seconds: duration,
        channel: 'series',
        target_model: aiStyle,
        target_episode_number: targetEpisodeNumber,
        style_notes: [
          voiceTone,
          targetEpisodeNumber ? `Tạo đúng Tập ${targetEpisodeNumber}` : '',
          idea.episode_ref ? `Tập tham chiếu: ${idea.episode_ref}` : '',
          'Luồng Pool tạo production script cho series dài hạn; Planning chỉ dùng cho video rời rạc.',
        ].filter(Boolean).join(' | '),
      })
      setCreatedMap(prev => ({ ...prev, [idea.id]: res.data.script || res.data }))
      setExpandedId(idea.id)
      toast.success(`Đã tạo bản nháp Tập ${res.data?.episode_number ?? targetEpisodeNumber ?? '?'} và gửi Bộ Não Điều Phối duyệt!`)
      onOpenOrchestrator?.(res.data?.episode_id)
      load()
    } catch (e) {
      // write_script() có thể chạy lâu — timeout phía client không có nghĩa là
      // backend thất bại, tập có thể vẫn được tạo xong ở server.
      if (e?.code === 'ECONNABORTED' || /timeout/i.test(e?.message || '')) {
        toast('⏳ Hết thời gian chờ — tập có thể vẫn đang được tạo ở backend. Đợi rồi bấm Làm mới.', { duration: 8000 })
      } else {
        toast.error(e?.response?.data?.detail?.message || e?.response?.data?.detail || 'Không thể tạo tập từ Pool')
      }
    } finally {
      setLoadingScriptId(null)
    }
  }

  const IDEA_STATUS = {
    draft:    { label: 'Bản nháp',       color: 'text-gray-400',    badge: 'bg-gray-500/10 border-gray-500/30' },
    selected: { label: '✓ Đã chọn',     color: 'text-emerald-400', badge: 'bg-emerald-500/10 border-emerald-500/30' },
    rejected: { label: '✗ Từ chối',     color: 'text-red-400',     badge: 'bg-red-500/10 border-red-500/30' },
    used:     { label: '▶ Đã sản xuất', color: 'text-cyan-400',    badge: 'bg-cyan-500/10 border-cyan-500/30' },
  }

  const CONCEPT_COLORS = {
    'Concept': { border: 'border-l-blue-500',   badge: 'bg-blue-500/10 text-blue-300 border-blue-500/30' },
    'Trend':   { border: 'border-l-amber-500',  badge: 'bg-amber-500/10 text-amber-300 border-amber-500/30' },
    'Character': { border: 'border-l-fuchsia-500', badge: 'bg-fuchsia-500/10 text-fuchsia-300 border-fuchsia-500/30' },
  }

  const visibleIdeas = ideas.filter(i => !['Full Story', 'Final'].includes(i.concept_label))
  const filtered = searchText.trim()
    ? visibleIdeas.filter(i => {
        const q = searchText.toLowerCase()
        return i.title?.toLowerCase().includes(q) || i.body?.toLowerCase().includes(q)
      })
    : visibleIdeas

  const draftCount = visibleIdeas.filter(i => i.status === 'draft').length

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 size={28} className="animate-spin text-violet-400" /></div>

  return (
    <div>
      {/* Filters */}
      <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4 mb-3 sm:mb-4 md:mb-5 items-center">
        <Tooltip text="Tìm kiếm trong tiêu đề và nội dung ý tưởng." position="bottom" maxWidth={240} className="w-full sm:w-auto">
          <div className="relative w-full sm:w-44">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
            <input
              value={searchText}
              onChange={e => setSearchText(e.target.value)}
              placeholder="Tìm ý tưởng..."
              className={`${INPUT} pl-8 text-xs py-1.5 w-full`}
            />
          </div>
        </Tooltip>
        <Tooltip text="Lọc ý tưởng theo trạng thái." position="bottom" maxWidth={200}>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className={`${SELECT} w-auto text-xs py-1.5`}>
            <option value="">Tất cả TT</option>
            {Object.entries(IDEA_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </Tooltip>
        <Tooltip text="Lọc theo loại agent sinh ra ý tưởng." position="bottom" maxWidth={200}>
          <select value={filterLabel} onChange={e => setFilterLabel(e.target.value)} className={`${SELECT} w-auto text-xs py-1.5`}>
            <option value="">Tất cả loại</option>
            <option value="Concept">Concept (Script Concepter)</option>
            <option value="Trend">Trend (Trend Researcher)</option>
            <option value="Character">Character twist</option>
          </select>
        </Tooltip>
        <Tooltip text="Làm mới danh sách ý tưởng." position="bottom">
          <button onClick={load} className={ICON_BTN}><RefreshCw size={14} /></button>
        </Tooltip>
        <span className="text-xs text-gray-500 self-center ml-1">{filtered.length} / {ideas.length} ý tưởng</span>
        {draftCount > 0 && (
          <Tooltip text="Từ chối tất cả ý tưởng nháp đang hiển thị." position="bottom" maxWidth={220}>
            <button
              onClick={async () => {
                const drafts = filtered.filter(i => i.status === 'draft')
                try {
                  await Promise.all(drafts.map(i => poolApi.setIdeaStatus(i.id, { status: 'rejected' })))
                  toast.success(`Đã từ chối ${drafts.length} ý tưởng nháp`)
                  load()
                } catch { toast.error('Lỗi từ chối hàng loạt') }
              }}
              className={BTN_GHOST + ' text-xs py-1 text-red-400 border-red-500/30 hover:bg-red-500/10 ml-auto whitespace-nowrap'}
            >
              <XCircle size={11} /> Từ chối tất cả nháp ({draftCount})
            </button>
          </Tooltip>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <Lightbulb size={32} className="mx-auto mb-3 opacity-30" />
          <p>Chưa có ý tưởng nào{filterStatus || filterLabel ? ' khớp bộ lọc' : ''} — hãy chạy Engine hoặc sinh ý tưởng từ Master Prompt</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(idea => {
            const statusConf = IDEA_STATUS[idea.status] || IDEA_STATUS.draft
            const conceptConf = CONCEPT_COLORS[idea.concept_label] || { border: 'border-l-violet-500', badge: 'bg-violet-500/10 text-violet-300 border-violet-500/30' }
            const isUsed = idea.status === 'used'
            return (
              <div key={idea.id} className={`bg-gray-900 rounded-xl border border-gray-800 border-l-4 ${conceptConf.border} overflow-hidden transition-opacity ${isUsed ? 'opacity-45 grayscale' : 'opacity-100'}`}>
                <div className="p-4 cursor-pointer" onClick={() => setExpandedId(expandedId === idea.id ? null : idea.id)}>
                  <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4 mb-1">
                        <Tooltip text={`Trạng thái: ${statusConf.label}`} position="top" maxWidth={180}>
                          <span className={`text-xs px-1.5 py-0.5 rounded border ${statusConf.badge} cursor-default`}>{statusConf.label}</span>
                        </Tooltip>
                        <Tooltip text={`Loại: ${idea.concept_label} — Sinh bởi: ${idea.agent_role}`} position="top" maxWidth={250}>
                          <span className={`text-xs px-1.5 py-0.5 rounded border ${conceptConf.badge} cursor-default`}>{idea.concept_label}</span>
                        </Tooltip>
                        {idea.episode_ref ? (
                          <span className="text-xs px-1.5 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-300 font-semibold">
                            {/tap|ep|episode/i.test(String(idea.episode_ref)) ? idea.episode_ref : `Tap ${idea.episode_ref}`}
                          </span>
                        ) : (
                          <span className="text-xs px-1.5 py-0.5 rounded border border-red-500/30 bg-red-500/10 text-red-300 font-semibold">Chua gan tap</span>
                        )}
                        {idea.status === 'selected' && (
                          <span className="text-xs px-1.5 py-0.5 rounded border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 font-semibold">
                            Sẽ tạo {duration}s
                          </span>
                        )}
                        <span className="text-xs text-gray-600 ml-auto">Master Prompt #{idea.master_prompt_id}</span>
                      </div>
                      <p className="text-sm font-medium text-white break-words">{idea.title}</p>
                      <p className="text-xs text-gray-500 mt-0.5 truncate">{idea.agent_role}</p>
                    </div>
                    <button className={ICON_BTN}>
                      {expandedId === idea.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  </div>
                </div>
                <AnimatePresence>
                  {expandedId === idea.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="px-4 pb-4 border-t border-gray-800 pt-4 space-y-3">
                        <div className="flex justify-end">
                          <Tooltip text="Sao chép nội dung ý tưởng này." position="left" maxWidth={200}>
                            <button onClick={() => copy(idea.body)} className={ICON_BTN}><Copy size={13} /></button>
                          </Tooltip>
                        </div>
                        <pre className="text-xs text-gray-300 whitespace-pre-wrap break-words font-sans leading-relaxed max-h-64 overflow-y-auto bg-gray-950 rounded-lg p-3">
                          {idea.body}
                        </pre>
                        {idea.qc_notes && (
                          <div className={`flex items-start gap-2 sm:gap-3 md:gap-4 text-xs p-2 rounded-lg ${idea.qc_passed ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                            {idea.qc_passed ? <CheckCircle size={12} className="mt-0.5 flex-shrink-0" /> : <XCircle size={12} className="mt-0.5 flex-shrink-0" />}
                            <span className="min-w-0 break-words">QC Haiku: {idea.qc_notes}</span>
                          </div>
                        )}
                        {idea.why_chosen && (
                          <p className="text-xs text-violet-300 italic bg-violet-500/5 p-2 rounded-lg break-words">Lý do chọn: {idea.why_chosen}</p>
                        )}
                        {createdMap[idea.id] && (
                          <div className="bg-gray-950 rounded-xl border border-cyan-500/20 p-3 text-xs space-y-1">
                            <div className="flex items-center gap-2 text-cyan-300 font-semibold">
                              <CheckCircle size={13} /> Đã tạo bản nháp {duration}s chờ duyệt
                            </div>
                            <p className="text-white font-medium break-words">{createdMap[idea.id].title}</p>
                            {createdMap[idea.id].hook_text && <p className="text-gray-400 break-words">Hook: {createdMap[idea.id].hook_text}</p>}
                          </div>
                        )}
                        {asArray(idea.signals_addressed).length > 0 && (
                          <Tooltip text={`Idea này giải quyết ${asArray(idea.signals_addressed).length} tín hiệu: ${asArray(idea.signals_addressed).slice(0, 3).join(', ')}${asArray(idea.signals_addressed).length > 3 ? '...' : ''}`} position="top" maxWidth={320}>
                            <div className="flex items-center gap-1.5 flex-wrap cursor-help">
                              <span className="text-xs text-gray-600 font-medium">Giải quyết:</span>
                              {idea.signals_addressed.map((pid, i) => (
                                <span key={i} className="text-xs px-1.5 py-0.5 bg-gray-800 border border-gray-700 rounded font-mono text-gray-400">{pid}</span>
                              ))}
                            </div>
                          </Tooltip>
                        )}
                        <div className="flex flex-wrap gap-2 sm:gap-3 md:gap-4 pt-1">
                          {idea.status === 'draft' && (
                            <>
                              <Tooltip text="Đánh dấu ý tưởng này đã được chọn để đưa vào sản xuất." position="top" maxWidth={240}>
                                <button onClick={() => updateStatus(idea.id, 'selected', 'Được chọn thủ công')}
                                  className="flex items-center gap-1 text-xs px-2.5 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-lg border border-emerald-500/30 transition-colors">
                                  <ThumbsUp size={11} /> Chọn sản xuất
                                </button>
                              </Tooltip>
                              <Tooltip text="Từ chối ý tưởng này — không sản xuất lần này." position="top" maxWidth={230}>
                                <button onClick={() => updateStatus(idea.id, 'rejected')}
                                  className="flex items-center gap-1 text-xs px-2.5 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg border border-red-500/30 transition-colors">
                                  <ThumbsDown size={11} /> Từ chối
                                </button>
                              </Tooltip>
                            </>
                          )}
                          {idea.status === 'rejected' && (
                            <Tooltip text="Khôi phục ý tưởng về trạng thái nháp." position="top" maxWidth={200}>
                              <button onClick={() => updateStatus(idea.id, 'draft')}
                                className="flex items-center gap-1 text-xs px-2.5 py-1 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded-lg transition-colors">
                                <RefreshCw size={11} /> Khôi phục
                              </button>
                            </Tooltip>
                          )}
                          {idea.status === 'used' && (
                            <Tooltip text="Khôi phục ý tưởng đã sản xuất để tạo lại tập sau khi bạn đã xóa bản cũ." position="top" maxWidth={280}>
                              <button onClick={() => updateStatus(idea.id, 'selected', 'Khôi phục để tạo lại sau khi xóa tập')}
                                className="flex items-center gap-1 text-xs px-2.5 py-1 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 rounded-lg border border-cyan-500/30 transition-colors">
                                <RefreshCw size={11} /> Khôi phục để tạo lại
                              </button>
                            </Tooltip>
                          )}
                          {idea.status === 'selected' && (() => {
                            const targetEpisodeNumber = parseEpisodeNumber(idea.episode_ref)
                            const canGenerate = Boolean(targetEpisodeNumber)
                            return (
                            <Tooltip text={canGenerate ? `Tạo bản nháp Full Story + Production ${duration}s từ ý tưởng này trong Pool.` : 'Idea này chưa gắn Tập tham chiếu. Hãy tạo Master Prompt có episode_ref rồi sinh lại idea.'} position="top" maxWidth={300}>
                              <button
                                onClick={() => handleGenScript(idea)}
                                disabled={loadingScriptId === idea.id || !canGenerate}
                                className="flex items-center gap-1 text-xs px-2.5 py-1 bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 rounded-lg border border-violet-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                                {loadingScriptId === idea.id
                                  ? <><Loader2 size={11} className="animate-spin" /> Đang tạo {duration}s...</>
                                  : <><Sparkles size={11} /> Tạo Full Story &amp; Production ({duration}s)</>}
                              </button>
                            </Tooltip>
                            )
                          })()}
                          {canEdit && (
                          <Tooltip text="Xóa ý tưởng này vĩnh viễn (chỉ admin/editor). Dùng khi ý tưởng sai hoặc không còn phù hợp." position="top" maxWidth={280}>
                            <button
                              onClick={() => deleteIdea(idea.id)}
                              className="flex items-center gap-1 text-xs px-2 py-1 text-red-500/50 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                            >
                              <Trash2 size={10} />
                            </button>
                          </Tooltip>
                          )}
                          <span className="ml-auto text-xs text-gray-600">
                            {idea.created_at ? new Date(idea.created_at).toLocaleString('vi-VN') : ''}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// Helpers
function EmptySelect() {
  return (
    <div className="text-center py-20 text-gray-500">
      <Layers size={32} className="mx-auto mb-3 opacity-30" />
      <p>Chọn một vũ trụ ở trên để bắt đầu</p>
    </div>
  )
}



