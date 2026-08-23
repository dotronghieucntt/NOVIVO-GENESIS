import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Gem, BookOpen, Target, LayoutGrid, FlaskConical, BarChart2, ChevronDown, ChevronUp, CheckCircle, XCircle, AlertTriangle, Plus, Save, Loader2, RefreshCw, Search, Scroll, Copy, Info, Trash2, Pencil } from 'lucide-react'
import { BTN_PRIMARY, BTN_GHOST } from '@/lib/uiTokens'

// ── Style tokens ──────────────────────────────────────────────────────────────
// EXCEPTION: local INPUT kept — uses amber focus, not violet (shared token is violet).
const INPUT = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-amber-500/50 transition-colors'

// ── Tooltip ───────────────────────────────────────────────────────────────────

// ── ConfirmModal ──────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm max-h-[85vh] overflow-y-auto shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-amber-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-amber-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed break-words">{message}</p>
        </div>
      <div className="flex gap-2">
          <button onClick={onCancel} className={BTN_GHOST + ' flex-1 min-h-[40px]'}>Hủy</button>
          <button onClick={onConfirm} className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm transition-all min-h-[40px] ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-amber-600 hover:bg-amber-500 text-white'}`}>{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}
import toast from 'react-hot-toast'
import { truthApi } from '../lib/api'
import { universeApi } from '../lib/api'
import { Tooltip } from '@/components/Tooltip'

const TABS = [
  { id: 'biblical', label: '7 Giao Thoa Kinh Thánh', icon: Scroll },
  { id: 'truths',   label: 'Kho Chân Lý',             icon: BookOpen },
  { id: 'values',   label: 'Giá Trị Vũ Trụ',          icon: Target },
  { id: 'matrix',   label: 'Ma Trận',                  icon: LayoutGrid },
  { id: 'validate', label: 'Kiểm Tra Kịch Bản',       icon: FlaskConical },
  { id: 'analyze',  label: 'Phân Tích Hiệu Quả',      icon: BarChart2 },
]

// ── 7 Giao Thoa Kinh Thánh → Nội Dung Hiện Đại ─────────────────────────────
const BIBLICAL_PATTERNS = [
  {
    id: 'sa_nga',
    title: 'Sa Ngã',
    subtitle: 'Cancel Culture',
    icon: '🐍',
    gradient: 'from-red-900/40 to-rose-900/20',
    border: 'border-red-700/40',
    badge: 'bg-red-500/20 text-red-300 border-red-500/30',
    scripture: 'Adam & Eve — khoảnh khắc vi phạm quy tắc thiêng liêng nhất',
    mechanism: 'Nhân vật vi phạm luật ngầm → cộng đồng tự xử → khán giả chia phe',
    cortisol: 'Xung đột + bất công → não tiết cortisol → không thể nhìn đi chỗ khác → phải biết kết quả',
    use_when: ['Nhân vật phản bội niềm tin cộng đồng', 'Controversy có moral dilemma', 'Phe A vs phe B không ai hoàn toàn đúng'],
    example: 'Tập phát hiện nhân vật hero từng làm điều xấu trong quá khứ → cộng đồng chia đôi: tha thứ hay huỷ?',
    arc_stage: 'sa_nga',
    expected_metrics: 'Comment bùng nổ + Share cao + Watch time kéo dài vì muốn biết kết cục',
  },
  {
    id: 'phuc_sinh',
    title: 'Phục Sinh',
    subtitle: 'Comeback Story',
    icon: '✨',
    gradient: 'from-emerald-900/40 to-teal-900/20',
    border: 'border-emerald-700/40',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    scripture: 'Resurrection — từ chết chóc tối tăm vươn lên ánh sáng',
    mechanism: 'Từ điểm thấp nhất vươn lên — transformation phải RÕ RÀNG bằng hình ảnh',
    cortisol: 'Dopamine spike khi thấy người thắng vượt nghịch cảnh → truyền cảm hứng → share',
    use_when: ['Nhân vật vượt qua điểm thấp nhất', 'Before/After transformation', 'Màn comeback sau thất bại lớn'],
    example: 'Tập nhân vật từ bị mọi người bỏ rơi → tìm lại bản thân → xuất hiện lại mạnh hơn trước',
    arc_stage: 'phuc_sinh',
    expected_metrics: 'Save cao + Share cao + Subscribe spike + Positive comments',
  },
  {
    id: 'tien_tri',
    title: 'Tiên Tri',
    subtitle: 'Prediction Content',
    icon: '🔮',
    gradient: 'from-purple-900/40 to-indigo-900/20',
    border: 'border-purple-700/40',
    badge: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    scripture: 'Prophets — những người thấy điều người khác chưa thấy, nói điều người khác chưa hiểu',
    mechanism: 'Gieo 1 câu hỏi mỗi tập → comment tranh luận → thuật toán tự đẩy',
    cortisol: 'Uncertainty + curiosity gap → não muốn đóng vòng lặp → phải xem tập tiếp theo',
    use_when: ['Cliffhanger dự đoán', 'Conspiracy-style reveal', 'Câu hỏi mở không có đáp án rõ'],
    example: 'Kết tập nhân vật nhìn xa xăm nói "họ không biết điều gì sắp đến" → comment tranh luận ngập tràn',
    arc_stage: 'khai_sinh',
    expected_metrics: 'Comment/View ratio cao + Watch next episode rate cao + Notification click-through',
  },
  {
    id: 'muoi_dieu_ran',
    title: 'Mười Điều Răn',
    subtitle: 'Community Rules',
    icon: '📜',
    gradient: 'from-amber-900/40 to-yellow-900/20',
    border: 'border-amber-700/40',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    scripture: 'Ten Commandments — luật thiêng liêng không được phá vỡ, cộng đồng tự vận hành theo',
    mechanism: 'Luật bất thành văn → cộng đồng tự vận hành, tự xử vi phạm',
    cortisol: 'Belonging + social order → người xem cảm thấy là THÀNH VIÊN, không phải khán giả',
    use_when: ['Xây dựng lore cộng đồng', 'Giới thiệu luật ngầm của vũ trụ', 'Nhân vật vi phạm quy tắc bất thành văn'],
    example: 'Tập reveal "trong vũ trụ này, kẻ nào phản bội sư phụ sẽ không bao giờ được tha" → fan tự apply vào thực tế',
    arc_stage: 'cuc_thinh',
    expected_metrics: 'Community posts tăng + Fan art/theory + Organic hashtag creation',
  },
  {
    id: 'cam_do',
    title: 'Cám Dỗ',
    subtitle: 'Temptation Arc',
    icon: '⚖️',
    gradient: 'from-orange-900/40 to-amber-900/20',
    border: 'border-orange-700/40',
    badge: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
    scripture: 'Temptation of Christ — lựa chọn khó nhất, không có đường dễ',
    mechanism: 'Lựa chọn khó, không có đáp án rõ → phe A vs phe B → comment bùng nổ',
    cortisol: 'Moral ambiguity → người xem tự đặt mình vào hoàn cảnh → cảm xúc thật',
    use_when: ['Moral dilemma không có đáp án đúng', 'Nhân vật phải chọn giữa 2 điều đều có giá', 'Power vs integrity'],
    example: 'Nhân vật được offer thứ họ muốn nhất đời nhưng phải phản bội người thân → comment: "tôi sẽ chọn..." bùng nổ',
    arc_stage: 'sa_nga',
    expected_metrics: 'Comment diversity cao + Re-watch để chú ý detail + Fan theory explosion',
  },
  {
    id: 'cong_dong_dau_tien',
    title: 'Cộng Đồng Đầu Tiên',
    subtitle: 'Founding Story',
    icon: '🕊️',
    gradient: 'from-sky-900/40 to-blue-900/20',
    border: 'border-sky-700/40',
    badge: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
    scripture: 'Twelve Apostles — những người đầu tiên tin tưởng khi chưa có gì để tin',
    mechanism: 'Callback cho fan cũ → "tôi ở đây từ đầu" → tự nguyện share',
    cortisol: 'Identity + belonging → fan cảm thấy được công nhận → trở thành tông đồ, không phải khán giả',
    use_when: ['Milestone content (ep 100, 1M views)', 'Throwback về ngày đầu', 'Gọi tên/cảm ơn early supporters'],
    example: 'Tập nhắc lại hành trình từ ep 1, call out fan xem từ đầu → họ share vì "đây là lịch sử của tôi"',
    arc_stage: 'khai_sinh',
    expected_metrics: 'Share spike + Old viewers return + New subscriber từ share organic',
  },
  {
    id: 'ngay_tan_the',
    title: 'Ngày Tận Thế',
    subtitle: 'FOMO Mechanic',
    icon: '⏳',
    gradient: 'from-slate-900/40 to-gray-900/20',
    border: 'border-slate-700/40',
    badge: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
    scripture: 'Apocalypse/Revelation — sự kiện không thể bỏ lỡ, ai không có mặt sẽ không hiểu tương lai',
    mechanism: 'Mỗi tập là mảnh ghép không thể thiếu → notification click tăng',
    cortisol: 'FOMO + incompleteness → não muốn close the loop → notification on + binge watch',
    use_when: ['Season finale / Major event', 'Lore drop quan trọng', 'Sự kiện không thể xem lại sau'],
    example: 'Tập kết season: "Sau tập này, vũ trụ sẽ không bao giờ như cũ nữa" → notification ON bùng nổ',
    arc_stage: 'khai_huyen',
    expected_metrics: 'Notification click-through cao nhất + Binge rate tăng + Real-time comment flood',
  },
]

const ARC_STAGE_LABEL = {
  khai_sinh: 'Khai Sinh',
  sa_nga: 'Sa Ngã',
  dong_hoang: 'Đồng Hoang',
  cuc_thinh: 'Cực Thịnh',
  phuc_sinh: 'Phục Sinh',
  khai_huyen: 'Khai Huyền',
}

const CATEGORY_LABELS = {
  thoi_gian:   'Về Thời Gian',
  quyen_luc:   'Về Quyền Lực',
  su_thay_doi: 'Về Sự Thay Đổi',
  mat_mat:     'Về Mất Mát',
  con_nguoi:   'Về Con Người',
  he_thong:    'Về Hệ Thống',
  y_nghia:     'Về Ý Nghĩa',
}

const CATEGORY_COLORS = {
  thoi_gian:   'bg-sky-500/20 text-sky-300 border-sky-500/30',
  quyen_luc:   'bg-purple-500/20 text-purple-300 border-purple-500/30',
  su_thay_doi: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  mat_mat:     'bg-rose-500/20 text-rose-300 border-rose-500/30',
  con_nguoi:   'bg-amber-500/20 text-amber-300 border-amber-500/30',
  he_thong:    'bg-slate-500/20 text-slate-300 border-slate-500/30',
  y_nghia:     'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
}

const SCORE_LABEL = { 3: '●●●', 2: '●●', 1: '●', 0: '○' }
const SCORE_COLOR = {
  3: 'text-emerald-400',
  2: 'text-yellow-400',
  1: 'text-orange-400',
  0: 'text-slate-500',
}
const PHASES = ['khai_sinh', 'troi_day', 'cuc_thinh', 'bien_co', 'phuc_sinh']
const PHASE_LABELS = {
  khai_sinh: 'Khai Sinh', troi_day: 'Trỗi Dậy',
  cuc_thinh: 'Cực Thịnh', bien_co: 'Biến Cố', phuc_sinh: 'Phục Sinh',
}

export default function TruthPage() {
  const [activeTab, setActiveTab] = useState('biblical')
  const [universes, setUniverses] = useState([])
  const [selectedUniverseId, setSelectedUniverseId] = useState(null)
  const [reference, setReference] = useState(null)

  // Load universes + reference on mount
  useEffect(() => {
    universeApi.listUniverses().then(r => {
      const list = r.data?.universes || r.data || []
      setUniverses(list)
      if (list.length > 0 && !selectedUniverseId) setSelectedUniverseId(list[0].id)
    }).catch(() => {})
    truthApi.reference().then(r => setReference(r.data)).catch(() => {})
  }, [])

  return (
    <div className="min-h-screen bg-gray-950 text-white px-4 sm:px-6 py-4 sm:py-6">
      <div className="flex items-center gap-2 mb-1 sm:mb-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-rose-500 flex items-center justify-center shrink-0">
            <Gem size={18} className="sm:size-[22px] text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-white truncate">Giá Trị & Chân Lý</h1>
            <p className="text-xs sm:text-sm text-gray-400 truncate">Tầng lương tâm — nội dung không có giá trị thực sẽ bị từ chối</p>
          </div>
        </div>

        {/* Universe selector */}
        {universes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-4">
            <span className="text-sm text-gray-400 shrink-0">Vũ Trụ:</span>
            <Tooltip text="Chọn vũ trụ để xem và chỉnh sửa giá trị, chân lý, kiểm tra kịch bản" position="bottom" maxWidth={260} className="w-full sm:w-auto">
              <select
                value={selectedUniverseId || ''}
                onChange={e => setSelectedUniverseId(Number(e.target.value))}
                className="w-full sm:w-auto bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-amber-500 min-h-[40px]"
              >
              {universes.map(u => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
              </select>
            </Tooltip>
          </div>
        )}

      {/* 3 Mandatory Questions banner */}
      {reference && (
        <div className="mb-5 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30">
          <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider mb-2">3 Câu Hỏi Bắt Buộc Trước Khi Xuất Kịch Bản</p>
          <div className="flex flex-col sm:flex-row gap-2">
            {(reference.mandatory_questions || []).map((q, i) => (
              <div key={i} className="flex-1 min-w-0 flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-amber-500/30 text-amber-300 text-xs flex items-center justify-center font-bold flex-shrink-0 mt-0.5">{i + 1}</span>
                <p className="text-xs text-amber-200 break-words">{q}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-900 rounded-xl p-1 overflow-x-auto">
        {TABS.map(tab => (
          <Tooltip key={tab.id} text={`Chuyển sang tab: ${tab.label}`} position="bottom" maxWidth={200}>
            <button
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-amber-600 to-rose-600 text-white shadow'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800'
              }`}
            >
              <tab.icon size={14} />
              {tab.label}
            </button>
          </Tooltip>
        ))}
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
          {activeTab === 'biblical' && <BiblicalPatternsTab />}
          {activeTab === 'truths' && <TruthsTab />}
          {activeTab === 'values' && <ValuesTab universeId={selectedUniverseId} />}
          {activeTab === 'matrix' && <MatrixTab reference={reference} />}
          {activeTab === 'validate' && <ValidateTab universeId={selectedUniverseId} />}
          {activeTab === 'analyze' && <AnalyzeTab universeId={selectedUniverseId} />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

// ── Tab: 7 Giao Thoa Kinh Thánh ───────────────────────────────────────────────
function BiblicalPatternsTab() {
  const [expanded, setExpanded] = useState(null)

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).then(() => toast.success('Đã sao chép'))
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-6 p-4 rounded-xl bg-gradient-to-r from-rose-900/30 to-amber-900/20 border border-rose-700/30">
        <div className="flex items-start gap-2">
          <span className="text-xl sm:text-2xl">✝️</span>
          <div>
            <h3 className="text-base font-bold text-white mb-1">Kinh Thánh → Nội Dung Hiện Đại</h3>
            <p className="text-xs text-gray-400 leading-relaxed">
              Kinh Thánh vẫn còn sống sau 2000 năm không phải vì tôn giáo — mà vì nó chạm đúng 7 cơ chế thần kinh cơ bản của con người.
              Mỗi "Giao Thoa" là một cơ chế tâm lý cụ thể. Bạn không viết nội dung — bạn kích hoạt não bộ.
            </p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          {[
            { label: 'Chúa Trời', arrow: 'Founder/CEO/Idol' },
            { label: 'Nhà thờ', arrow: 'Community/Fandom' },
            { label: 'Kinh Thánh', arrow: 'Content (mỗi tập = 1 scripture)' },
            { label: 'Tín đồ', arrow: 'Subscriber/Fan cuồng' },
          ].map(item => (
            <div key={item.label} className="flex flex-col gap-0.5 bg-gray-900 rounded-lg px-2 py-1.5">
              <span className="text-amber-400 font-medium">{item.label}</span>
              <span className="text-gray-400">→ {item.arrow}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Pattern cards */}
      <div className="space-y-3">
        {BIBLICAL_PATTERNS.map((pattern, idx) => (
          <div
            key={pattern.id}
            className={`rounded-xl border bg-gradient-to-br ${pattern.gradient} ${pattern.border} overflow-hidden`}
          >
            {/* Header row */}
            <div
              className="flex items-center gap-3 p-4 cursor-pointer select-none"
              onClick={() => setExpanded(expanded === pattern.id ? null : pattern.id)}
            >
              <span className="text-xl sm:text-2xl w-8 text-center flex-shrink-0">{pattern.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base font-bold text-white">{pattern.title}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${pattern.badge}`}>
                    {pattern.subtitle}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded bg-gray-800/60 text-gray-400">
                    Arc: {ARC_STAGE_LABEL[pattern.arc_stage] || pattern.arc_stage}
                  </span>
                </div>
                <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{pattern.scripture}</p>
              </div>
              <span className="text-gray-500 flex-shrink-0 text-lg font-light">{expanded === pattern.id ? '↑' : '↓'}</span>
            </div>

            {/* Expanded content */}
            {expanded === pattern.id && (
              <div className="px-4 pb-4 border-t border-white/10 pt-4 space-y-3">
                {/* Scripture */}
                <div>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Nguồn Kinh Thánh</p>
                  <p className="text-sm text-gray-200 italic">"{pattern.scripture}"</p>
                </div>

                {/* Mechanism + Cortisol */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="bg-gray-900 rounded-lg p-3">
                    <p className="text-xs font-semibold text-amber-400 mb-1">⚙️ Cơ Chế</p>
                    <p className="text-xs text-gray-300 leading-relaxed">{pattern.mechanism}</p>
                  </div>
                  <div className="bg-gray-900 rounded-lg p-3">
                    <p className="text-xs font-semibold text-rose-400 mb-1">🧠 Tâm Lý Học</p>
                    <p className="text-xs text-gray-300 leading-relaxed">{pattern.cortisol}</p>
                  </div>
                </div>

                {/* Use when */}
                <div>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Dùng Khi Nào</p>
                  <div className="flex flex-wrap gap-2">
                    {pattern.use_when.map((w, i) => (
                      <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-gray-300">{w}</span>
                    ))}
                  </div>
                </div>

                {/* Example */}
                <div className="bg-gray-900 rounded-lg p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-sky-400 mb-1">💡 Ví Dụ Thực Tế</p>
                      <p className="text-xs text-gray-300 leading-relaxed">{pattern.example}</p>
                    </div>
                    <Tooltip text="Sao chép ví dụ này để dùng tham khảo" position="left">
                      <button
                        onClick={() => copyToClipboard(pattern.example)}
                        className="flex-shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-white/10 text-gray-500 hover:text-gray-300 transition-colors"
                      >
                        <Copy size={12} />
                      </button>
                    </Tooltip>
                  </div>
                </div>

                {/* Expected metrics */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-400 bg-gray-900 rounded-lg px-3 py-2">
                  <span className="text-green-400 shrink-0">📊</span>
                  <span className="font-medium text-gray-300 shrink-0">Metrics kỳ vọng:</span>
                  <span className="min-w-0">{pattern.expected_metrics}</span>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Footer note */}
      <div className="mt-6 p-3 rounded-xl bg-gray-900 border border-gray-800 text-center">
        <p className="text-xs text-gray-500">
          7 Giao Thoa này đã được nhúng vào <span className="text-amber-400 font-medium">Orchestrator System Prompt</span> —
          AI tự áp dụng khi viết kịch bản. Tab này giúp bạn chủ động chọn pattern phù hợp trước khi generate.
        </p>
      </div>
    </div>
  )
}

// ── Tab: Kho Chân Lý ──────────────────────────────────────────────────────────
function TruthsTab() {
  const [truths, setTruths] = useState([])
  const [loading, setLoading] = useState(true)
  const [filterCat, setFilterCat] = useState('')
  const [search, setSearch] = useState('')
  const [expandedId, setExpandedId] = useState(null)
  const [adding, setAdding] = useState(false)
  const [newTruth, setNewTruth] = useState({ truth_id: '', category: 'thoi_gian', statement: '', emotion_created: '', demographic: '' })
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await truthApi.listTruths(filterCat ? { category: filterCat } : {})
      setTruths(r.data || [])
    } catch { toast.error('Không thể tải kho chân lý') }
    setLoading(false)
  }, [filterCat])

  useEffect(() => { load() }, [load])

  const filtered = truths.filter(t =>
    !search || t.statement.toLowerCase().includes(search.toLowerCase()) || t.emotion_created?.toLowerCase().includes(search.toLowerCase())
  )

  const grouped = Object.keys(CATEGORY_LABELS).reduce((acc, cat) => {
    const items = filtered.filter(t => t.category === cat)
    if (items.length > 0 || filterCat === cat) acc[cat] = items
    return acc
  }, {})

  const handleAdd = async () => {
    if (!newTruth.statement.trim()) return toast.error('Cần nhập phát biểu chân lý')
    setSaving(true)
    try {
      await truthApi.createTruth(newTruth)
      toast.success('Đã thêm chân lý mới')
      setAdding(false)
      setNewTruth({ truth_id: '', category: 'thoi_gian', statement: '', emotion_created: '', demographic: '' })
      load()
    } catch { toast.error('Lỗi khi thêm') }
    setSaving(false)
  }

  return (
    <div>
      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-2 sm:mb-4 md:mb-5">
        <Tooltip text="Tìm kiếm chân lý theo phát biểu hoặc cảm xúc tạo ra" position="bottom" maxWidth={260} className="flex-1 min-w-48">
          <div className="relative w-full">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Tìm kiếm chân lý..."
              className="w-full pl-9 pr-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-amber-500"
            />
          </div>
        </Tooltip>
        <Tooltip text="Lọc chân lý theo một trong 7 danh mục chân lý phổ quát" position="bottom" maxWidth={240}>
          <select
            value={filterCat}
            onChange={e => setFilterCat(e.target.value)}
            className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
          >
            <option value="">Tất cả danh mục</option>
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </Tooltip>
        <Tooltip text="Thêm chân lý mới vào kho — AI sẽ tham chiếu khi validate kịch bản" position="bottom" maxWidth={240}>
          <button
            onClick={() => setAdding(!adding)}
            className="flex items-center gap-1.5 px-4 py-2 min-h-[40px] bg-amber-600 hover:bg-amber-500 text-white text-sm rounded-lg font-medium transition-colors"
          >
            <Plus size={14} /> Thêm
          </button>
        </Tooltip>
      </div>

      {/* Add form */}
      {adding && (
        <div className="mb-3 sm:mb-4 md:mb-5 p-4 bg-gray-900 border border-amber-500/30 rounded-xl">
          <h3 className="text-sm font-semibold text-amber-300 mb-3">Thêm Chân Lý Mới</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <input
              value={newTruth.truth_id}
              onChange={e => setNewTruth(p => ({ ...p, truth_id: e.target.value }))}
              placeholder="ID (VD: TRU_013)"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
            />
            <select
              value={newTruth.category}
              onChange={e => setNewTruth(p => ({ ...p, category: e.target.value }))}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <textarea
            value={newTruth.statement}
            onChange={e => setNewTruth(p => ({ ...p, statement: e.target.value }))}
            placeholder="Phát biểu chân lý..."
            rows={3}
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500 mb-3 resize-none"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <input
              value={newTruth.emotion_created}
              onChange={e => setNewTruth(p => ({ ...p, emotion_created: e.target.value }))}
              placeholder="Cảm xúc tạo ra..."
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
            />
            <input
              value={newTruth.demographic}
              onChange={e => setNewTruth(p => ({ ...p, demographic: e.target.value }))}
              placeholder="Đối tượng resonates nhất..."
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleAdd}
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-2 min-h-[40px] bg-amber-600 hover:bg-amber-500 text-white text-sm rounded-lg font-medium transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Lưu
            </button>
            <button onClick={() => setAdding(false)} className="px-4 py-2 min-h-[40px] bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded-lg transition-colors">
              Hủy
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16"><Loader2 size={28} className="animate-spin text-amber-400" /></div>
      ) : (
        <div className="space-y-3">
          {Object.entries(grouped).map(([cat, items]) => (
            <div key={cat} className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-800 flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded text-xs font-medium border ${CATEGORY_COLORS[cat]}`}>
                  {CATEGORY_LABELS[cat]}
                </span>
                <span className="text-xs text-gray-500">{items.length} chân lý</span>
              </div>
              <div className="divide-y divide-gray-800">
                {items.map(truth => (
                  <TruthCard
                      key={truth.id}
                      truth={truth}
                      expanded={expandedId === truth.id}
                      onToggle={() => setExpandedId(expandedId === truth.id ? null : truth.id)}
                      onDelete={(id) => setTruths(prev => prev.filter(t => t.id !== id))}
                      onUpdate={(updated) => setTruths(prev => prev.map(t => t.id === updated.id ? updated : t))}
                    />
                ))}
                {items.length === 0 && (
                  <p className="text-center text-gray-600 text-sm py-6">Không có chân lý nào trong danh mục này</p>
                )}
              </div>
            </div>
          ))}
          {filtered.length === 0 && !loading && (
            <div className="text-center py-16 text-gray-500">Không tìm thấy chân lý nào</div>
          )}
        </div>
      )}
    </div>
  )
}

function TruthCard({ truth, expanded, onToggle, onDelete, onUpdate }) {
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState({
    truth_id: truth.truth_id || '',
    category: truth.category || 'thoi_gian',
    statement: truth.statement || '',
    emotion_created: truth.emotion_created || '',
    demographic: truth.demographic || '',
  })
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const handleSave = async () => {
    if (!editForm.statement.trim()) return toast.error('Cần nhập phát biểu chân lý')
    setSaving(true)
    try {
      const r = await truthApi.updateTruth(truth.id, editForm)
      toast.success('Đã cập nhật chân lý')
      setEditing(false)
      onUpdate && onUpdate(r.data)
    } catch { toast.error('Lỗi khi cập nhật') }
    setSaving(false)
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await truthApi.deleteTruth(truth.id)
      toast.success('Đã xóa chân lý')
      onDelete && onDelete(truth.id)
    } catch { toast.error('Lỗi khi xóa') }
    setDeleting(false)
    setConfirm(false)
  }

  return (
    <div className="p-4">
      <AnimatePresence>
        {confirm && (
          <ConfirmModal
            title="Xóa chân lý này?"
            message={`"${truth.statement.slice(0, 80)}${truth.statement.length > 80 ? '…' : ''}" sẽ bị xóa vĩnh viễn.`}
            confirmLabel={deleting ? 'Đang xóa…' : 'Xóa'}
            onConfirm={handleDelete}
            onCancel={() => setConfirm(false)}
          />
        )}
      </AnimatePresence>

      {/* Header row */}
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0 cursor-pointer" onClick={() => !editing && onToggle()}>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-xs font-mono text-gray-500">{truth.truth_id}</span>
            {(truth.strongest_in_phases || []).map(p => (
              <span key={p} className="text-xs px-1.5 py-0.5 rounded bg-gray-800 text-gray-400">{PHASE_LABELS[p] || p}</span>
            ))}
          </div>
          <p className="text-sm text-gray-100 leading-relaxed break-words">{truth.statement}</p>
          {truth.emotion_created && (
            <p className="text-xs text-amber-400 mt-1">✦ {truth.emotion_created}</p>
          )}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0 mt-0.5">
          <Tooltip text="Chỉnh sửa chân lý này" position="left">
            <button
              onClick={e => { e.stopPropagation(); setEditing(v => !v) }}
              className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors ${editing ? 'text-amber-400 bg-amber-500/10' : 'text-gray-500 hover:text-amber-300'}`}
            >
              <Pencil size={13} />
            </button>
          </Tooltip>
          <Tooltip text="Xóa chân lý này (chỉ admin)" position="left">
            <button
              onClick={e => { e.stopPropagation(); setConfirm(true) }}
              disabled={deleting}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-white/10 text-gray-500 hover:text-rose-400 transition-colors disabled:opacity-40"
            >
              <Trash2 size={13} />
            </button>
          </Tooltip>
          <button
            onClick={e => { e.stopPropagation(); if (!editing) onToggle() }}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-gray-500 hover:text-gray-300 transition-colors"
          >
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </div>

      {/* Inline edit form */}
      <AnimatePresence>
        {editing && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-3 pt-3 border-t border-amber-500/20 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={editForm.truth_id}
                  onChange={e => setEditForm(p => ({ ...p, truth_id: e.target.value }))}
                  placeholder="ID (VD: TRU_013)"
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
                />
                <select
                  value={editForm.category}
                  onChange={e => setEditForm(p => ({ ...p, category: e.target.value }))}
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
              <textarea
                value={editForm.statement}
                onChange={e => setEditForm(p => ({ ...p, statement: e.target.value }))}
                rows={3}
                placeholder="Phát biểu chân lý..."
                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500 resize-none"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={editForm.emotion_created}
                  onChange={e => setEditForm(p => ({ ...p, emotion_created: e.target.value }))}
                  placeholder="Cảm xúc tạo ra..."
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
                />
                <input
                  value={editForm.demographic}
                  onChange={e => setEditForm(p => ({ ...p, demographic: e.target.value }))}
                  placeholder="Đối tượng resonates nhất..."
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="flex items-center gap-1.5 px-4 py-2 min-h-[40px] bg-amber-600 hover:bg-amber-500 text-white text-sm rounded-lg font-medium transition-colors disabled:opacity-50"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Lưu
                </button>
                <button onClick={() => setEditing(false)} className="px-4 py-2 min-h-[40px] bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded-lg transition-colors">
                  Hủy
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expanded details (hidden while editing) */}
      <AnimatePresence>
        {expanded && !editing && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-3 pt-3 border-t border-gray-800 space-y-3">
              {truth.demographic && (
                <div>
                  <p className="text-xs font-semibold text-gray-400 mb-1">Đối tượng</p>
                  <p className="text-xs text-gray-300">{truth.demographic}</p>
                </div>
              )}
              {(truth.origins || []).length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-400 mb-1">Nguồn gốc</p>
                  <ul className="space-y-0.5">
                    {truth.origins.map((o, i) => <li key={i} className="text-xs text-gray-400">• {o}</li>)}
                  </ul>
                </div>
              )}
              {(truth.life_manifestations || []).length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-400 mb-1">Biểu hiện trong cuộc sống</p>
                  <ul className="space-y-0.5">
                    {truth.life_manifestations.map((m, i) => <li key={i} className="text-xs text-gray-300">• {m}</li>)}
                  </ul>
                </div>
              )}
              {(truth.used_in_videos || []).length > 0 && (
                <p className="text-xs text-gray-500">Đã dùng trong {truth.used_in_videos.length} video</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── Tab: Giá Trị Vũ Trụ ──────────────────────────────────────────────────────
function ValuesTab({ universeId }) {
  const [data, setData] = useState(null)
  const [form, setForm] = useState({ core_values: [], central_truth: '', lesson_per_episode: '', forbidden: '' })
  const [valueInput, setValueInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(false)
  const [block, setBlock] = useState('')

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const r = await truthApi.getUniverseValues(universeId)
      setData(r.data)
      setForm({
        core_values: r.data.core_values || [],
        central_truth: r.data.central_truth || '',
        lesson_per_episode: r.data.lesson_per_episode || '',
        forbidden: r.data.forbidden || '',
      })
    } catch { toast.error('Không thể tải cấu hình') }
    setLoading(false)
  }, [universeId])

  const loadBlock = useCallback(async () => {
    if (!universeId) return
    try {
      const r = await truthApi.getBlock(universeId)
      setBlock(r.data.block || '')
    } catch {}
  }, [universeId])

  useEffect(() => { load(); loadBlock() }, [load, loadBlock])

  const addValue = () => {
    const v = valueInput.trim()
    if (!v || form.core_values.includes(v)) return
    setForm(p => ({ ...p, core_values: [...p.core_values, v] }))
    setValueInput('')
  }
  const removeValue = (v) => setForm(p => ({ ...p, core_values: p.core_values.filter(x => x !== v) }))

  const handleSave = async () => {
    if (!universeId) return toast.error('Chưa chọn vũ trụ')
    setSaving(true)
    try {
      await truthApi.upsertValues(universeId, form)
      toast.success('Đã lưu giá trị vũ trụ')
      loadBlock()
    } catch { toast.error('Lỗi khi lưu') }
    setSaving(false)
  }

  if (!universeId) return <EmptySelect />
  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 size={28} className="animate-spin text-amber-400" /></div>

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* Form */}
      <div className="space-y-3">
        {/* Core Values */}
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
          <h3 className="text-sm font-semibold text-white mb-3">Giá Trị Cốt Lõi</h3>
          <div className="flex flex-wrap gap-2 mb-3 min-h-8">
            {form.core_values.map(v => (
              <button
                key={v}
                onClick={() => removeValue(v)}
                className="px-2.5 py-1 min-h-[40px] rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-500/30 transition-colors"
              >
                {v} ×
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={valueInput}
              onChange={e => setValueInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addValue()}
              placeholder="Thêm giá trị (VD: Kiên nhẫn)"
              className="flex-1 px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
            />
            <button
              onClick={addValue}
              className="px-3 py-2 min-w-[40px] min-h-[40px] flex items-center justify-center bg-amber-600 hover:bg-amber-500 text-white rounded-lg transition-colors"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>

        {/* Central Truth */}
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
          <h3 className="text-sm font-semibold text-white mb-3">Chân Lý Trung Tâm</h3>
          <p className="text-xs text-gray-500 mb-2">Câu chân lý duy nhất mà vũ trụ này tồn tại để nói</p>
          <textarea
            value={form.central_truth}
            onChange={e => setForm(p => ({ ...p, central_truth: e.target.value }))}
            rows={3}
            placeholder="VD: Mỗi con người đều xứng đáng được thấu hiểu..."
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500 resize-none"
          />
        </div>

        {/* Lesson per episode */}
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
          <h3 className="text-sm font-semibold text-white mb-3">Bài Học Mỗi Tập</h3>
          <p className="text-xs text-gray-500 mb-2">Người xem sẽ rời đi với cảm giác gì?</p>
          <textarea
            value={form.lesson_per_episode}
            onChange={e => setForm(p => ({ ...p, lesson_per_episode: e.target.value }))}
            rows={2}
            placeholder="VD: Người xem rời đi với cảm giác được nhìn thấy..."
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500 resize-none"
          />
        </div>

        {/* Forbidden */}
        <div className="bg-gray-900 rounded-xl border border-rose-800/30 p-5">
          <h3 className="text-sm font-semibold text-rose-400 mb-3">⛔ Điều Cấm Kỵ</h3>
          <p className="text-xs text-gray-500 mb-2">Vũ trụ này tuyệt đối không được làm điều gì?</p>
          <textarea
            value={form.forbidden}
            onChange={e => setForm(p => ({ ...p, forbidden: e.target.value }))}
            rows={2}
            placeholder="VD: Không được thao túng cảm xúc người xem vì lợi nhuận..."
            className="w-full px-3 py-2 bg-gray-800 border border-rose-700/30 rounded-lg text-sm text-white focus:outline-none focus:border-rose-500 resize-none"
          />
        </div>

        <Tooltip text="Lưu cấu hình giá trị và chân lý của vũ trụ — block này sẽ được inject vào Orchestrator khi generate kịch bản" maxWidth={320}>
          <button
            onClick={handleSave}
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 text-white rounded-xl font-semibold transition-all disabled:opacity-50"
          >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Lưu Cấu Hình
          </button>
        </Tooltip>
      </div>

      {/* Orchestrator block preview */}
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-white">Preview Prompt Block</h3>
          <Tooltip text="Tải lại preview block — block này sẽ được inject vào Orchestrator" position="left" maxWidth={240}>
            <button onClick={loadBlock} className="text-gray-400 hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center rounded transition-colors">
              <RefreshCw size={14} />
            </button>
          </Tooltip>
        </div>
        <p className="text-xs text-gray-500 mb-3">Block này sẽ được inject vào Orchestrator khi generate kịch bản</p>
        {block ? (
          <pre className="text-xs text-gray-300 font-mono bg-gray-950 rounded-lg p-4 overflow-auto max-h-96 whitespace-pre-wrap">
            {block}
          </pre>
        ) : (
          <div className="text-center py-8 text-gray-600 text-sm">
            Lưu cấu hình trước để xem preview
          </div>
        )}
      </div>
    </div>
  )
}

// ── Tab: Ma Trận ──────────────────────────────────────────────────────────────
function MatrixTab({ reference }) {
  if (!reference) return <div className="flex items-center justify-center py-16"><Loader2 size={28} className="animate-spin text-amber-400" /></div>

  const matrix = reference.value_matrix?.matrix || {}
  const values = reference.value_matrix?.values || Object.keys(matrix)

  return (
    <div>
      <div className="mb-3 sm:mb-4 md:mb-5 p-4 bg-gray-900 rounded-xl border border-gray-800">
        <h3 className="text-sm font-semibold text-white mb-1">Ma Trận Giá Trị × Giai Đoạn</h3>
        <p className="text-xs text-gray-400">Mức độ phù hợp của từng giá trị với từng giai đoạn Dòng Thời Gian</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-gray-400">
          {Object.entries(SCORE_LABEL).sort((a, b) => b[0] - a[0]).map(([s, l]) => (
            <span key={s} className={`whitespace-nowrap ${SCORE_COLOR[parseInt(s)]}`}>
              {l} — {s === '3' ? 'Mạnh nhất' : s === '2' ? 'Tốt' : s === '1' ? 'Trung bình' : 'Không phù hợp'}
            </span>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs sm:text-sm md:text-base bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
          <thead>
            <tr className="bg-gray-800/50">
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 w-40">Giá Trị</th>
              {PHASES.map(p => (
                <th key={p} className="text-center px-4 py-3 text-xs font-semibold text-gray-400">{PHASE_LABELS[p]}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {values.map(value => (
              <tr key={value} className="hover:bg-gray-800/30 transition-colors">
                <td className="px-4 py-3 text-sm font-medium text-white break-words">{value}</td>
                {PHASES.map(phase => {
                  const score = matrix[value]?.[phase] ?? 0
                  return (
                    <td key={phase} className="text-center px-4 py-3">
                      <span className={`text-base font-mono ${SCORE_COLOR[score]}`}>
                        {SCORE_LABEL[score]}
                      </span>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Category descriptions */}
      {reference.categories && (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {Object.entries(reference.categories).map(([cat, desc]) => (
            <div key={cat} className={`p-3 rounded-xl border ${CATEGORY_COLORS[cat]}`}>
              <p className="text-xs font-semibold mb-1 break-words">{CATEGORY_LABELS[cat]}</p>
              <p className="text-xs opacity-80 break-words">{desc}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Tab: Kiểm Tra Kịch Bản ────────────────────────────────────────────────────
function ValidateTab({ universeId }) {
  const [script, setScript] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)

  const handleValidate = async () => {
    if (!universeId) return toast.error('Chưa chọn vũ trụ')
    if (!script.trim()) return toast.error('Hãy dán kịch bản vào ô bên dưới')
    setLoading(true)
    setResult(null)
    try {
      const r = await truthApi.validate(universeId, { script_text: script })
      setResult(r.data)
    } catch { toast.error('Không thể kiểm tra lúc này') }
    setLoading(false)
  }

  return (
    <div className="max-w-3xl mx-auto space-y-3">
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
        <h3 className="text-sm font-semibold text-white mb-3">Dán Kịch Bản Cần Kiểm Tra</h3>
        <textarea
          value={script}
          onChange={e => setScript(e.target.value)}
          rows={10}
          placeholder="Dán kịch bản, tập phim, hoặc mô tả ý tưởng tập vào đây..."
          className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500 resize-none font-mono"
        />
        <div className="flex flex-wrap justify-between items-center gap-2 mt-3">
          <p className="text-xs text-gray-500">{script.length.toLocaleString()} ký tự</p>
          <Tooltip text="Gửi kịch bản để AI kiểm tra 3 câu hỏi bắt buộc: người xem mang về điều gì, chân lý được thể hiện qua gì, và khoảnh khắc im lặng quan trọng nhất" maxWidth={320} position="top">
          <button
            onClick={handleValidate}
            disabled={loading || !script.trim()}
            className="flex items-center gap-2 px-5 py-2 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 text-white text-sm rounded-lg font-semibold transition-all disabled:opacity-50 min-h-[40px] whitespace-nowrap"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <FlaskConical size={14} />}
            Kiểm Tra 3 Câu Hỏi
          </button>
          </Tooltip>
        </div>
      </div>

      {result && <ValidationResult result={result} />}
    </div>
  )
}

function ValidationResult({ result }) {
  const overall = result.overall_score || 0
  const passed = result.passed

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
      {/* Overall verdict */}
      <div className={`p-5 rounded-xl border ${passed ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-rose-500/10 border-rose-500/30'}`}>
        <div className="flex items-center gap-3 mb-2">
          {passed
            ? <CheckCircle size={24} className="text-emerald-400" />
            : <XCircle size={24} className="text-rose-400" />
          }
          <div>
            <p className={`font-bold ${passed ? 'text-emerald-300' : 'text-rose-300'}`}>
              {passed ? 'Kịch Bản Có Linh Hồn ✓' : 'Kịch Bản Chưa Có Linh Hồn ✗'}
            </p>
            <p className="text-xs text-gray-400">Điểm tổng: {overall}/100</p>
          </div>
        </div>
        <p className="text-sm text-gray-300 break-words">{result.feedback}</p>
        {result.suggestion && (
          <p className="text-sm text-amber-300 mt-2 break-words">💡 {result.suggestion}</p>
        )}
        {result.violates_forbidden && (
          <div className="flex items-center gap-2 mt-2 text-rose-400 text-sm">
            <AlertTriangle size={14} />
            <span>VI PHẠM ĐIỀU CẤM KỴ của vũ trụ</span>
          </div>
        )}
      </div>

      {/* Q1 Q2 Q3 */}
      {[
        { key: 'q1', label: 'Q1. Người xem mang về điều gì?', answer: result.q1_answer, score: result.q1_score },
        { key: 'q2', label: 'Q2. Chân lý thể hiện qua gì?', answer: result.q2_answer, score: result.q2_score },
        { key: 'q3', label: 'Q3. Khoảnh khắc im lặng?', answer: result.q3_answer, score: result.q3_score },
      ].map(q => (
        <div key={q.key} className="bg-gray-900 rounded-xl border border-gray-800 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <p className="text-sm font-semibold text-white">{q.label}</p>
            <div className="flex items-center gap-2 shrink-0">
              <div className="h-1.5 w-20 bg-gray-700 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-amber-500 to-rose-500 rounded-full" style={{ width: `${q.score}%` }} />
              </div>
              <span className={`text-xs font-bold ${q.score >= 70 ? 'text-emerald-400' : q.score >= 40 ? 'text-yellow-400' : 'text-rose-400'}`}>{q.score}</span>
            </div>
          </div>
          <p className="text-sm text-gray-300 break-words">{q.answer}</p>
        </div>
      ))}
    </motion.div>
  )
}

// ── Tab: Phân Tích Hiệu Quả ───────────────────────────────────────────────────
function AnalyzeTab({ universeId }) {
  const [form, setForm] = useState({ video_id: '', views: '', watch_rate: '', share_rate: '', deep_comment_rate: '', save_rate: '', notes_from_team: '' })
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)

  const setField = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const handleAnalyze = async () => {
    if (!universeId) return toast.error('Chưa chọn vũ trụ')
    if (!form.video_id.trim()) return toast.error('Cần nhập ID video')
    setLoading(true)
    setResult(null)
    try {
      const payload = {
        video_id: form.video_id,
        views: form.views ? parseInt(form.views) : null,
        watch_rate: form.watch_rate ? parseFloat(form.watch_rate) : null,
        share_rate: form.share_rate ? parseFloat(form.share_rate) : null,
        deep_comment_rate: form.deep_comment_rate ? parseFloat(form.deep_comment_rate) : null,
        save_rate: form.save_rate ? parseFloat(form.save_rate) : null,
        notes_from_team: form.notes_from_team,
      }
      const r = await truthApi.analyzeVideo(universeId, payload)
      setResult(r.data)
    } catch { toast.error('Không thể phân tích lúc này') }
    setLoading(false)
  }

  return (
    <div className="max-w-3xl mx-auto space-y-3">
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
        <h3 className="text-sm font-semibold text-white mb-2 sm:mb-3 md:mb-4">Số Liệu Video Đã Xuất Bản</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div>
            <label className="text-xs text-gray-400 mb-1 block">ID Video *</label>
            <input value={form.video_id} onChange={e => setField('video_id', e.target.value)} placeholder="VD: ep_015 hoặc YouTube ID" className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Lượt xem</label>
            <input value={form.views} onChange={e => setField('views', e.target.value)} type="number" placeholder="0" className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Tỉ lệ xem hết (%)</label>
            <input value={form.watch_rate} onChange={e => setField('watch_rate', e.target.value)} type="number" step="0.1" placeholder="0" className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Tỉ lệ share (%)</label>
            <input value={form.share_rate} onChange={e => setField('share_rate', e.target.value)} type="number" step="0.1" placeholder="0" className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Comment sâu {'>'} 5 từ (%)</label>
            <input value={form.deep_comment_rate} onChange={e => setField('deep_comment_rate', e.target.value)} type="number" step="0.1" placeholder="0" className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Tỉ lệ lưu video (%)</label>
            <input value={form.save_rate} onChange={e => setField('save_rate', e.target.value)} type="number" step="0.1" placeholder="0" className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500" />
          </div>
        </div>
        <div className="mb-2 sm:mb-4 md:mb-5">
          <label className="text-xs text-gray-400 mb-1 block">Ghi chú từ team</label>
          <textarea value={form.notes_from_team} onChange={e => setField('notes_from_team', e.target.value)} rows={3} placeholder="Nhận xét của team về chất lượng video..." className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500 resize-none" />
        </div>
        <button
          onClick={handleAnalyze}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 text-white rounded-xl font-semibold transition-all disabled:opacity-50"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <BarChart2 size={16} />}
          Phân Tích Hiệu Quả Giá Trị
        </button>
      </div>

      {result && (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="bg-gray-900 rounded-xl border border-gray-800 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
            {result.value_delivered
              ? <CheckCircle size={22} className="text-emerald-400" />
              : <XCircle size={22} className="text-rose-400" />
            }
            <div>
              <p className={`font-bold ${result.value_delivered ? 'text-emerald-300' : 'text-rose-300'}`}>
                {result.value_delivered ? 'Video Có Giá Trị Thực' : 'Video Chưa Đủ Giá Trị'}
              </p>
              <p className="text-xs text-gray-400">Điểm giá trị: {result.value_score}/100</p>
            </div>
          </div>
          {(result.value_indicators || []).length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-400 mb-2">Chỉ số giá trị</p>
              <ul className="space-y-1">
                {result.value_indicators.map((v, i) => <li key={i} className="text-xs text-gray-300 break-words">• {v}</li>)}
              </ul>
            </div>
          )}
          {result.insights && <p className="text-sm text-gray-300 break-words">{result.insights}</p>}
          {(result.recommendations || []).length > 0 && (
            <div>
              <p className="text-xs font-semibold text-amber-400 mb-2">Đề xuất cho tập tiếp theo</p>
              <ul className="space-y-1">
                {result.recommendations.map((r, i) => <li key={i} className="text-xs text-amber-200 break-words">• {r}</li>)}
              </ul>
            </div>
          )}
        </motion.div>
      )}
    </div>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function EmptySelect() {
  return (
    <div className="text-center py-20 text-gray-500">
      <Gem size={32} className="mx-auto mb-3 opacity-30" />
      <p>Chọn một vũ trụ ở trên để bắt đầu</p>
    </div>
  )
}



