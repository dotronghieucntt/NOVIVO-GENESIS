import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  CalendarPlus, MessageSquare, Video, PanelRight, Brain,
  ChevronRight, GraduationCap, Globe, Bot, Clapperboard, BarChart2,
  Network, AlertOctagon, BookOpen, Footprints, Image, Calendar,
  Wifi, WifiOff, RefreshCw, CheckCircle2, Clock, Flame, Activity,
  ArrowUpRight, LayoutDashboard,
} from 'lucide-react'
import { useOutletContext } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import {
  planningApi, learningApi, academyApi,
  universeApi, orchestratorApi, observabilityApi, isBackendOnline,
} from '@/lib/api'
import { formatDate } from '@/lib/utils'
import { asString } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'

// ─── Episode status metadata ──────────────────────────────────────────────────
const EP_STATUS = {
  queued:      { label: 'Chờ xử lý',    color: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  generating:  { label: 'Đang tạo AI',  color: 'bg-blue-500/20 text-blue-300 border-blue-500/30' },
  scripted:    { label: 'Có kịch bản',  color: 'bg-violet-500/20 text-violet-300 border-violet-500/30' },
  assembling:  { label: 'Đang lắp ráp', color: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30' },
  rough_cut:   { label: 'Bản nháp',     color: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  approved:    { label: 'Đã duyệt',     color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  published:   { label: 'Đã đăng',      color: 'bg-green-500/20 text-green-300 border-green-500/30' },
}

const PIPELINE_STAGES = ['queued', 'generating', 'scripted', 'assembling', 'rough_cut', 'approved', 'published']

// ─── Tooltip helper ───────────────────────────────────────────────────────────

// ─── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({ label, value, icon: Icon, gradient, tip, onClick, loading }) {
  const card = (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={onClick ? { scale: 1.02 } : {}}
      onClick={onClick}
      className={`relative overflow-hidden bg-gradient-to-br from-gray-900 to-gray-900/40 border border-gray-800 rounded-2xl p-4 sm:p-5 h-[136px] w-full flex flex-col group/kpi ${onClick ? 'cursor-pointer hover:border-gray-700' : ''} transition-all`}
    >
      <div className={`absolute -top-10 -right-10 w-28 h-28 rounded-full bg-gradient-to-br ${gradient} opacity-[0.12] blur-2xl group-hover/kpi:opacity-[0.22] transition-opacity duration-300`} />
      <div className="relative flex items-start justify-between gap-2 mb-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 leading-snug line-clamp-2">{label}</p>
        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center shadow-lg flex-shrink-0`}>
          <Icon size={18} className="text-white" />
        </div>
      </div>
      <p className="relative text-2xl sm:text-3xl font-bold text-white mt-auto tabular-nums truncate">{loading ? <span className="text-gray-500">—</span> : value}</p>
    </motion.div>
  )
  return tip ? <Tooltip text={tip} className="w-full h-full">{card}</Tooltip> : card
}

// ─── Pipeline bar ─────────────────────────────────────────────────────────────
function PipelineBar({ episodes, loading, onStatusClick }) {
  if (loading) return (
    <div className="bg-gradient-to-br from-gray-900 to-gray-900/40 border border-gray-800 rounded-2xl p-3 sm:p-4 md:p-5 animate-pulse">
      <div className="h-4 bg-white/5 rounded mb-3 w-32" />
      <div className="flex gap-1 sm:gap-1.5 md:gap-3">
        {PIPELINE_STAGES.map(s => <div key={s} className="flex-1 h-16 bg-white/5 rounded-lg" />)}
      </div>
    </div>
  )

  const counts = {}
  PIPELINE_STAGES.forEach(s => { counts[s] = episodes.filter(e => e.status === s).length })
  const max = Math.max(1, ...Object.values(counts))

  return (
    <div className="bg-gradient-to-br from-gray-900 to-gray-900/40 border border-gray-800 rounded-2xl p-3 sm:p-4 md:p-5">
      <div className="flex items-center justify-between mb-2 sm:mb-3 md:mb-5">
        <h3 className="text-sm font-semibold text-white">Pipeline Tập Phim</h3>
        <span className="text-xs text-gray-400">{episodes.length} tổng</span>
      </div>
      <div className="flex gap-1 sm:gap-1.5 md:gap-3 items-end h-28">
        {PIPELINE_STAGES.map(s => {
          const n = counts[s]
          const pct = Math.round((n / max) * 100)
          const meta = EP_STATUS[s]
          return (
            <Tooltip key={s} text={`${meta.label}: ${n} tập`}>
              <button
                onClick={() => onStatusClick(s)}
                className="flex-1 min-w-0 flex flex-col items-center gap-1 group/bar"
              >
                <span className="text-xs text-gray-400 group-hover/bar:text-white transition-colors font-medium">{n}</span>
                <div className="w-full rounded-t-md transition-all duration-300 group-hover/bar:opacity-80"
                  style={{
                    height: `${Math.max(4, pct * 0.56)}px`,
                    background: s === 'published'  ? 'linear-gradient(to top, #22c55e, #16a34a)' :
                                s === 'approved'   ? 'linear-gradient(to top, #10b981, #059669)' :
                                s === 'rough_cut'  ? 'linear-gradient(to top, #f97316, #ea580c)' :
                                s === 'assembling' ? 'linear-gradient(to top, #eab308, #ca8a04)' :
                                s === 'scripted'   ? 'linear-gradient(to top, #8b5cf6, #7c3aed)' :
                                s === 'generating' ? 'linear-gradient(to top, #3b82f6, #2563eb)' :
                                'linear-gradient(to top, #64748b, #475569)',
                  }}
                />
                <span className="text-xs text-gray-400 truncate w-full text-center">{meta.label.split(' ')[0]}</span>
              </button>
            </Tooltip>
          )
        })}
      </div>
    </div>
  )
}

// ─── Universe mini-card ───────────────────────────────────────────────────────
function UniverseChip({ u, onClick }) {
  const arcColors = {
    khai_sinh: 'from-sky-500 to-blue-600',
    sa_nga:    'from-red-500 to-rose-600',
    dong_hoang:'from-orange-500 to-amber-600',
    cuc_thinh: 'from-yellow-500 to-orange-500',
    phuc_sinh: 'from-violet-500 to-purple-600',
    khai_huyen:'from-pink-500 to-rose-600',
  }
  const arcLabel = {
    khai_sinh: 'Khai Sinh', sa_nga: 'Sa Ngã', dong_hoang: 'Đông Hoang',
    cuc_thinh: 'Cực Thịnh', phuc_sinh: 'Phục Sinh', khai_huyen: 'Khải Huyền',
  }
  const stage = u.macro_arc_stage || 'khai_sinh'
  return (
    <Tooltip text={`${u.niche || 'Chưa có ngách'} — Giai đoạn: ${arcLabel[stage] || stage}`}>
      <button
        onClick={onClick}
        className="bg-gray-900 border border-gray-800 rounded-2xl p-3 text-left hover:border-gray-600 transition-all group/uni w-full"
      >
        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 mb-1.5">
          <div className={`w-6 h-6 rounded-md bg-gradient-to-br ${arcColors[stage] || 'from-violet-500 to-purple-600'} flex items-center justify-center flex-shrink-0`}>
            <Globe size={11} className="text-white" />
          </div>
          <p className="text-xs font-semibold text-white truncate flex-1 min-w-0">{u.name}</p>
          <ArrowUpRight size={11} className="text-gray-500 opacity-40 group-hover/uni:opacity-100 transition-opacity flex-shrink-0" />
        </div>
        <div className="flex flex-row flex-wrap items-center gap-1.5">
          <span className={`text-xs px-1.5 py-0.5 rounded-full border bg-gradient-to-r ${arcColors[stage] || 'from-violet-500 to-purple-600'} bg-opacity-10 border-white/10 text-white/70`}>
            {arcLabel[stage] || stage}
          </span>
          {u.episode_count != null && (
            <span className="text-xs text-gray-400">{u.episode_count} tập</span>
          )}
        </div>
      </button>
    </Tooltip>
  )
}

// ─── Quick action button ───────────────────────────────────────────────────────
function QuickAction({ icon: Icon, label, desc, gradient, onClick }) {
  return (
    <Tooltip text={desc} className="w-full h-full">
      <motion.button
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
        onClick={onClick}
        className="relative overflow-hidden bg-gradient-to-br from-gray-900 to-gray-900/40 border border-gray-800 rounded-2xl p-4 text-left flex flex-col gap-3 hover:border-gray-600 transition-all w-full h-[116px] group/qa"
      >
        <div className={`absolute -top-8 -right-8 w-24 h-24 rounded-full bg-gradient-to-br ${gradient} opacity-[0.10] blur-2xl group-hover/qa:opacity-[0.24] transition-opacity duration-300`} />
        <div className={`relative w-9 h-9 rounded-lg bg-gradient-to-br ${gradient} flex items-center justify-center shadow-md flex-shrink-0`}>
          <Icon size={16} className="text-white" />
        </div>
        <span className="relative text-xs font-semibold text-white leading-snug line-clamp-2">{label}</span>
      </motion.button>
    </Tooltip>
  )
}

// ─── Alert banner ─────────────────────────────────────────────────────────────
function AlertBanner({ icon: Icon, iconGradient, title, subtitle, tags, borderColor, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`w-full bg-gradient-to-br from-gray-900 to-gray-900/40 border border-gray-800 rounded-2xl p-3 sm:p-4 md:p-5 text-left hover:${borderColor} transition-all group`}
    >
      <div className="flex flex-row items-center gap-2 sm:gap-3 md:gap-4">
        <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${iconGradient} flex items-center justify-center shadow-lg flex-shrink-0`}>
          <Icon size={16} className="text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-white">{title}</p>
          <p className="text-xs text-white/50 mt-0.5 truncate">{subtitle}</p>
        </div>
        <ChevronRight size={14} className="text-gray-500 group-hover:translate-x-1 transition-transform flex-shrink-0" />
      </div>
      {tags.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {tags.map((t, i) => (
            <span key={i} className={`text-xs px-2 py-0.5 rounded-full border ${t.color}`}>{t.label}</span>
          ))}
        </div>
      )}
    </button>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { setRightPanelOpen } = useOutletContext()

  const [loading, setLoading]           = useState(true)
  const [refreshing, setRefreshing]     = useState(false)
  const [pulse, setPulse]               = useState(null)
  const [universes, setUniverses]       = useState([])
  const [episodes, setEpisodes]         = useState([])
  const [history, setHistory]           = useState([])
  const [pendingCheckins, setPendingCheckins] = useState([])
  const [pendingExercises, setPendingExercises] = useState([])
  const [backendOnline, setBackendOnline] = useState(true)

  const loadData = (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    setBackendOnline(isBackendOnline())
    Promise.allSettled([
      observabilityApi.pulse(),
      universeApi.listUniverses(),
      orchestratorApi.listEpisodes({ limit: 100 }),
      planningApi.getHistory({ limit: 6 }),
      learningApi.pendingCheckins(),
      academyApi.myExercises({ status: 'pending' }),
    ]).then(([pulseR, univR, epsR, histR, checkinsR, exsR]) => {
      if (pulseR.status === 'fulfilled' && pulseR.value?.data) {
        setPulse(pulseR.value.data)
        setBackendOnline(true)
      }
      if (univR.status === 'fulfilled') {
        const list = univR.value?.data
        setUniverses(Array.isArray(list) ? list : [])
      }
      if (epsR.status === 'fulfilled') {
        const raw = epsR.value?.data
        const list = Array.isArray(raw) ? raw : (raw?.items || [])
        setEpisodes(list)
      }
      if (histR.status === 'fulfilled') setHistory(histR.value?.data?.items || [])
      if (checkinsR.status === 'fulfilled') setPendingCheckins(Array.isArray(checkinsR.value?.data) ? checkinsR.value.data : [])
      if (exsR.status === 'fulfilled') setPendingExercises(Array.isArray(exsR.value?.data) ? exsR.value.data : [])
      // Re-sync with the shared health gate: if every call failed on a network error the
      // axios interceptor already flipped it offline, but backendOnline was only ever set
      // to `true` above — never back to `false` — so a fully-failed refresh used to leave
      // the Online badge stuck showing the pre-refresh state.
      if (pulseR.status !== 'fulfilled') setBackendOnline(isBackendOnline())
    }).finally(() => { setLoading(false); setRefreshing(false) })
  }

  useEffect(() => { loadData() }, [])

  // Derived stats
  const totalEps     = episodes.length
  const published    = episodes.filter(e => e.status === 'published').length
  const inProd       = episodes.filter(e => ['scripted', 'assembling', 'rough_cut'].includes(e.status)).length
  const pendingAppr  = episodes.filter(e => e.status === 'approved').length

  // Time-aware greeting
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Chào buổi sáng' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'

  const QUICK_ACTIONS = [
    { icon: CalendarPlus, label: 'Lên kế hoạch', gradient: 'from-violet-500 to-purple-700', path: '/planning',
      desc: 'AI tự động sinh 2-3 ý tưởng video mới dựa trên trend và kho kiến thức của bạn' },
    { icon: Bot, label: 'Bộ Não Điều Phối', gradient: 'from-fuchsia-500 to-pink-600', path: '/orchestrator',
      desc: 'Chọn Universe → AI tạo kịch bản hoàn chỉnh + JSON metadata sẵn sàng sản xuất' },
    { icon: Clapperboard, label: 'Nhà Máy Lắp Ráp', gradient: 'from-blue-500 to-cyan-600', path: '/production',
      desc: 'Xem bản nháp rough-cut, duyệt nội dung, xuất xưởng tập phim' },
    { icon: BarChart2, label: 'Vòng Lặp Tiến Hóa', gradient: 'from-emerald-500 to-green-600', path: '/analytics',
      desc: 'Phân tích hiệu suất tập phim, hệ thống tự rút bài học và nâng cấp quy tắc' },
    { icon: Globe, label: 'Tàng Kinh Các', gradient: 'from-amber-500 to-orange-600', path: '/universe',
      desc: 'Quản lý Universe, nhân vật, lore và bộ luật định hình content' },
    { icon: Network, label: 'Knowledge Graph', gradient: 'from-sky-500 to-blue-600', path: '/graph',
      desc: 'Bản đồ trực quan toàn bộ kiến thức của hệ thống — xem đâu còn lỗ hổng' },
    { icon: Image, label: 'Thumbnail & Tiêu Đề', gradient: 'from-rose-500 to-pink-600', path: '/thumbnail',
      desc: 'A/B test thumbnail, AI chọn winner tự động dựa trên CTR dự đoán' },
    { icon: Calendar, label: 'Lịch Đăng Bài', gradient: 'from-teal-500 to-cyan-600', path: '/distribution',
      desc: 'Lên lịch đăng tự động theo khung giờ vàng của từng nền tảng' },
    { icon: MessageSquare, label: 'Chat với AI', gradient: 'from-pink-500 to-rose-600', path: '/workspace',
      desc: 'Brainstorm ý tưởng, hỏi về trend, viết thử hook hoặc CTA mới' },
    { icon: BookOpen, label: 'Vòng Lặp Học Tập', gradient: 'from-indigo-500 to-violet-600', path: '/learning',
      desc: 'Trả lời check-in → hệ thống rút bài học → tự động cải thiện kịch bản lần sau' },
    { icon: AlertOctagon, label: 'Thư Viện Thất Bại', gradient: 'from-red-500 to-orange-600', path: '/failure',
      desc: 'Lưu và học từ các video kém hiệu suất — đây là dữ liệu quý nhất' },
    { icon: Footprints, label: 'Activity Trail', gradient: 'from-slate-500 to-gray-600', path: '/trail',
      desc: 'Xem toàn bộ lịch sử hành động trong hệ thống — ai làm gì, lúc nào' },
  ]

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 md:px-8 py-4 sm:py-6 space-y-4 md:space-y-5 lg:space-y-6">

      {/* ── Header ── */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center flex-shrink-0">
            <LayoutDashboard size={18} className="text-violet-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-white truncate">
              {greeting}, <span className="bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">{user?.full_name || user?.username}</span> 👋
            </h1>
            <div className="flex items-center gap-3 mt-1 min-w-0">
              <p className="text-xs text-gray-400 truncate">{new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
              <Tooltip text={backendOnline ? 'Hệ thống backend đang chạy bình thường' : 'Backend offline — các tính năng AI tạm ngừng'}>
                <div className={`flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border cursor-help shrink-0
                  ${backendOnline
                    ? 'bg-green-500/10 border-green-500/20 text-green-400'
                    : 'bg-red-500/10 border-red-500/20 text-red-400'}`}>
                  {backendOnline ? <Wifi size={10} /> : <WifiOff size={10} />}
                  {backendOnline ? 'Online' : 'Offline'}
                </div>
              </Tooltip>
            </div>
          </div>
        </div>
        <div className="flex flex-row flex-wrap items-center gap-2 shrink-0">
          <Tooltip text="Tải lại toàn bộ dữ liệu dashboard">
            <button
              onClick={() => loadData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs min-h-[40px] sm:min-h-[44px] text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              <span className="hidden md:block">Làm mới</span>
            </button>
          </Tooltip>
          <Tooltip text="Mở panel thống kê chi tiết bên phải">
            <button onClick={() => setRightPanelOpen(v => !v)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs min-h-[40px] sm:min-h-[44px] text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all">
              <PanelRight size={13} />
              <span className="hidden md:block">Thông số</span>
            </button>
          </Tooltip>
        </div>
      </motion.div>

      {/* ── KPI Row ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
        <KpiCard
          label="Tổng Vũ Trụ" value={universes.length}
          icon={Globe} gradient="from-amber-500 to-orange-600"
          tip="Số Universe (ngách nội dung) đang hoạt động trong hệ thống"
          loading={loading} onClick={() => navigate('/universe')}
        />
        <KpiCard
          label="Tổng Tập Phim" value={totalEps}
          icon={Video} gradient="from-violet-500 to-purple-700"
          tip="Tổng số tập phim đã được tạo ra (mọi trạng thái)"
          loading={loading} onClick={() => navigate('/orchestrator')}
        />
        <KpiCard
          label="Đang Sản Xuất" value={inProd}
          icon={Flame} gradient="from-yellow-500 to-orange-500"
          tip="Số tập đang trong pipeline sản xuất (có kịch bản → lắp ráp → bản nháp)"
          loading={loading} onClick={() => navigate('/production')}
        />
        <KpiCard
          label="Đã Xuất Bản" value={published}
          icon={CheckCircle2} gradient="from-emerald-500 to-green-600"
          tip="Số tập đã đăng lên nền tảng — đây là KPI quan trọng nhất"
          loading={loading} onClick={() => navigate('/distribution')}
        />
      </div>

      {/* ── Alerts ── */}
      <AnimatePresence>
        {(pendingCheckins.length > 0 || pendingExercises.length > 0 || pendingAppr > 0) && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="space-y-2 sm:space-y-3 md:space-y-4"
          >
            <p className="text-xs font-bold uppercase tracking-widest text-gray-500">Cần xử lý ngay</p>
            <div className="grid grid-cols-1 gap-2 sm:gap-3 md:gap-4 md:grid-cols-3">
              {pendingCheckins.length > 0 && (
                <AlertBanner
                  icon={Brain} iconGradient="from-violet-500 to-purple-700"
                  title={`🔔 ${pendingCheckins.length} check-in chờ trả lời`}
                  subtitle="Trả lời → hệ thống rút bài học → kịch bản tốt hơn"
                  borderColor="border-violet-500/40"
                  tags={pendingCheckins.slice(0, 2).map(ci => ({
                    label: ci.timing === 'post' ? '📮 Ngay sau đăng' : ci.timing === 'day_1' ? '📅 Sau 24h' : '📆 Sau 7 ngày',
                    color: ci.timing === 'post' ? 'bg-green-500/10 border-green-500/20 text-green-300'
                         : ci.timing === 'day_1' ? 'bg-blue-500/10 border-blue-500/20 text-blue-300'
                         : 'bg-violet-500/10 border-violet-500/20 text-violet-300',
                  }))}
                  onClick={() => navigate('/learning')}
                />
              )}
              {pendingExercises.length > 0 && (
                <AlertBanner
                  icon={GraduationCap} iconGradient="from-amber-500 to-orange-600"
                  title={`🏋 ${pendingExercises.length} bài tập chưa làm`}
                  subtitle="Làm bài → AI chấm → điểm kỹ năng tăng"
                  borderColor="border-amber-500/40"
                  tags={pendingExercises.slice(0, 2).map(ex => ({
                    label: asString(ex.title, 'Bài tập').slice(0, 28) || 'Bài tập',
                    color: 'bg-amber-500/10 border-amber-500/20 text-amber-300',
                  }))}
                  onClick={() => navigate('/academy')}
                />
              )}
              {pendingAppr > 0 && (
                <AlertBanner
                  icon={CheckCircle2} iconGradient="from-emerald-500 to-green-600"
                  title={`✅ ${pendingAppr} tập chờ xuất bản`}
                  subtitle="Tập đã được duyệt — sẵn sàng đăng lên nền tảng"
                  borderColor="border-emerald-500/40"
                  tags={[{ label: 'Đã duyệt', color: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' }]}
                  onClick={() => navigate('/production')}
                />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Pipeline + Universes ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
        <PipelineBar
          episodes={episodes}
          loading={loading}
          onStatusClick={s => navigate(`/orchestrator?status=${s}`)}
        />

        {/* Universe list */}
        <div className="bg-gradient-to-br from-gray-900 to-gray-900/40 border border-gray-800 rounded-2xl p-3 sm:p-4 md:p-5">
          <div className="flex items-center justify-between mb-2 sm:mb-3 md:mb-5">
            <h3 className="text-sm font-semibold text-white">Vũ Trụ Đang Hoạt Động</h3>
            <Tooltip text="Mở Tàng Kinh Các để quản lý Universe">
              <button onClick={() => navigate('/universe')} className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1 py-2 -my-2 px-1 -mx-1">
                Xem tất cả <ChevronRight size={11} />
              </button>
            </Tooltip>
          </div>
          {loading ? (
            <div className="space-y-2 sm:space-y-3 md:space-y-4">
              {[1,2,3].map(i => <div key={i} className="h-14 bg-white/5 rounded-lg animate-pulse" />)}
            </div>
          ) : universes.length === 0 ? (
            <div className="text-center py-6">
              <Globe size={28} className="text-gray-500 mx-auto mb-2 opacity-40" />
              <p className="text-xs text-gray-400">Chưa có Universe nào</p>
              <button onClick={() => navigate('/universe')} className="mt-2 text-xs text-violet-400 hover:underline py-2 px-1">
                Tạo Universe đầu tiên →
              </button>
            </div>
          ) : (
            <div className="space-y-2 sm:space-y-3 md:space-y-4 max-h-48 overflow-y-auto scrollbar-thin">
              {universes.map(u => (
                <UniverseChip key={u.id} u={u} onClick={() => navigate(`/universe`)} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Quick Actions ── */}
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-gray-500 mb-3">Truy cập nhanh</p>
        <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 sm:gap-3 md:gap-4">
          {QUICK_ACTIONS.map(a => (
            <QuickAction key={a.path} {...a} onClick={() => navigate(a.path)} />
          ))}
        </div>
      </div>

      {/* ── System Pulse (from Observability) ── */}
      {pulse && (
        <div className="bg-gradient-to-br from-gray-900 to-gray-900/40 border border-gray-800 rounded-2xl p-3 sm:p-4 md:p-5">
          <div className="flex items-center justify-between mb-2 sm:mb-3 md:mb-5">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2 sm:gap-3 md:gap-4">
              <Activity size={14} className="text-green-400" />
              Trạng thái hệ thống
            </h3>
            <Tooltip text="Xem toàn bộ metrics hệ thống trong Observability">
              <button onClick={() => navigate('/observe')} className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1 py-2 -my-2 px-1 -mx-1">
                Chi tiết <ChevronRight size={11} />
              </button>
            </Tooltip>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
            {[
              { label: 'Tập phim (7 ngày)', value: pulse.episodes_7d ?? '—', tip: 'Số tập phim được tạo trong 7 ngày gần nhất' },
              { label: 'Tỉ lệ duyệt', value: pulse.approval_rate != null ? `${Math.round(pulse.approval_rate * 100)}%` : '—', tip: 'Tỉ lệ tập phim đi qua QC và được phê duyệt' },
              { label: 'Prompts đã dùng', value: pulse.total_prompts ?? '—', tip: 'Tổng số lần gọi AI trong toàn bộ hệ thống' },
              { label: 'Bài học rút ra', value: pulse.total_lessons ?? '—', tip: 'Số bài học hệ thống đã tự rút ra từ check-in và phân tích' },
            ].map(({ label, value, tip }) => (
              <Tooltip key={label} text={tip} className="w-full h-full">
                <div className="relative overflow-hidden bg-gradient-to-br from-white/[0.05] to-white/[0.01] border border-white/[0.08] rounded-2xl p-4 sm:p-5 h-[136px] w-full flex flex-col cursor-help transition-colors hover:border-white/[0.16]">
                  <div className="absolute -top-8 -right-8 w-20 h-20 rounded-full bg-violet-500/10 blur-2xl" />
                  <p className="relative text-xs text-gray-400 uppercase tracking-wide mb-3 leading-snug line-clamp-2">{label}</p>
                  <p className="relative text-xl sm:text-2xl font-bold text-white mt-auto tabular-nums truncate">{value}</p>
                </div>
              </Tooltip>
            ))}
          </div>
        </div>
      )}

      {/* ── Recent planning history ── */}
      {history.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-bold uppercase tracking-widest text-gray-500">Ý tưởng gần đây</p>
            <Tooltip text="Xem toàn bộ lịch sử ý tưởng và kế hoạch">
              <button onClick={() => navigate('/planning')} className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1 py-2 -my-2 px-1 -mx-1">
                Xem tất cả <ChevronRight size={11} />
              </button>
            </Tooltip>
          </div>
          <div className="bg-gray-900 border border-gray-800 rounded-2xl divide-y divide-gray-800">
            {history.map((h, i) => (
              <motion.div
                key={h.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                className="flex items-center gap-4 px-5 py-3 hover:bg-white/[0.02] transition-colors"
              >
                <Clock size={12} className="text-gray-500 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white font-medium truncate">{h.topic}</p>
                  {h.angle && <p className="text-xs text-gray-400 truncate mt-0.5">{h.angle}</p>}
                </div>
                <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-shrink-0">
                  <span className="text-xs px-2 py-0.5 rounded-full border bg-gray-800 border-gray-700 text-gray-400 truncate max-w-[100px] sm:max-w-[140px] inline-block">
                    {h.status || 'Ý tưởng'}
                  </span>
                  <span className="text-xs text-gray-400 hidden md:block">{formatDate(h.created_at)}</span>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      )}

    </div>
  )
}


