/**
 * Mạng Lưới Sống — Living Timeline
 * Node tree, power balance, Chekhov's seeds, AI branching.
 * Fixed: correct API keys, real status/type enums, full modals, working buttons.
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  GitBranch, Plus, RefreshCw, Loader2, Sparkles, CheckCircle2,
  Circle, Leaf, Flame, Zap, ChevronDown, ChevronUp, Trash2,
  Scale, Navigation, TreePine, AlertTriangle, Pencil, X,
  Eye, Brain, Copy, Hash,
} from 'lucide-react'
import { timelineApi, universeApi } from '@/lib/api'
import toast from 'react-hot-toast'
import { asArray } from '@/lib/normalize'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, SELECT, BTN_GHOST, ICON_BTN, cn } from '@/lib/uiTokens'

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── Real backend enums ───────────────────────────────────────────────────────
const STATUS_CFG = {
  happened:  { label: 'Đã Xảy Ra', color: 'text-green-400',  bg: 'bg-green-500/10',  border: 'border-green-500/30',  icon: CheckCircle2 },
  potential: { label: 'Tiềm Năng', color: 'text-blue-400',   bg: 'bg-blue-500/10',   border: 'border-blue-500/20',   icon: Sparkles },
  skipped:   { label: 'Bỏ Qua',   color: 'text-white/30',   bg: 'bg-white/5',        border: 'border-white/[0.07]',  icon: Circle },
}
const TYPE_CFG = {
  root:      { label: 'Gốc',       emoji: '🔴', color: 'text-red-400',    bg: 'bg-red-500/10'    },
  main:      { label: 'Chính',     emoji: '🟡', color: 'text-amber-400',  bg: 'bg-amber-500/10'  },
  secondary: { label: 'Phụ',       emoji: '🔵', color: 'text-sky-400',    bg: 'bg-sky-500/10'    },
  potential: { label: 'Tiềm năng', emoji: '⚪', color: 'text-white/50',   bg: 'bg-white/5'       },
  branch:    { label: 'Nhánh',     emoji: '🟢', color: 'text-green-400',  bg: 'bg-green-500/10'  },
}
// 6 giai đoạn thật của MacroArc (models/universe.py). Danh sách cũ ở đây là bản
// 5 giai đoạn đã bỏ ('troi_day', 'bien_co'), nên Sa Ngã / Đồng Hoang / Khải Huyền
// không bao giờ hiện ra dù Vũ trụ đang đứng ở đó.
const PHASES = [
  { key: 'khai_sinh',  label: 'Khai Sinh',  emoji: '🌱', desc: 'Vườn Địa Đàng — hoang sơ, thuần khiết, hỗn loạn' },
  { key: 'sa_nga',     label: 'Sa Ngã',     emoji: '🐍', desc: 'Con rắn xuất hiện — trật tự cũ sụp đổ' },
  { key: 'dong_hoang', label: 'Đồng Hoang', emoji: '🏜️', desc: '40 năm sa mạc — đau thật, xây lại từ đầu' },
  { key: 'phuc_sinh',  label: 'Phục Sinh',  emoji: '✨', desc: 'Từ tro tàn vươn lên, mạnh hơn trước' },
  { key: 'cuc_thinh',  label: 'Vương Quốc', emoji: '👑', desc: 'Đỉnh cao sau phục sinh — giai cấp cứng, mầm cách mạng' },
  { key: 'khai_huyen', label: 'Khải Huyền', emoji: '🌠', desc: 'Hoàn thành sứ mệnh — chuyển hóa sang tầm mới' },
  // Hai giai đoạn cũ, giữ lại để Vũ trụ chưa migrate vẫn có nhãn.
  { key: 'troi_day',   label: 'Trỗi Dậy ⚠', emoji: '⚡', desc: 'Giai đoạn cũ — nay tách thành Sa Ngã + Đồng Hoang', legacy: true },
  { key: 'bien_co',    label: 'Biến Cố ⚠',  emoji: '🌊', desc: 'Giai đoạn cũ — nay tách thành Sa Ngã + Đồng Hoang', legacy: true },
]
const TABS = ['Tổng Quan', 'Cây Nodes', 'Hạt Giống', 'Prompt Block']

// ─── Badges ───────────────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const cfg = STATUS_CFG[status] ?? { label: status, color: 'text-white/40', bg: 'bg-white/5', icon: Circle }
  const Icon = cfg.icon
  return (
    <span className={cn('flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full flex-shrink-0', cfg.color, cfg.bg)}>
      <Icon size={9} /> {cfg.label}
    </span>
  )
}
function TypeBadge({ type }) {
  const cfg = TYPE_CFG[type] ?? { label: type, emoji: '⚫', color: 'text-white/40', bg: 'bg-white/5' }
  return (
    <span className={cn('flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full flex-shrink-0', cfg.color, cfg.bg)}>
      {cfg.emoji} {cfg.label}
    </span>
  )
}

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel }) {
  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-red-500/15">
            <AlertTriangle size={20} className="text-red-400" />
          </div>
          <h3 className="text-sm font-semibold text-white text-center break-words">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed break-words">{message}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button onClick={onConfirm} className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-red-600 hover:bg-red-500 text-white transition-all">
            Xóa
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── BaseModal wrapper ─────────────────────────────────────────────────────────
function Modal({ title, icon: Icon, iconBg = 'bg-violet-500/15', onClose, children, maxW = 'max-w-md' }) {
  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[9999] flex items-start justify-center p-4 overflow-y-auto"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.95, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        className={cn('bg-gray-900 border border-gray-700/80 rounded-2xl p-6 w-full shadow-2xl my-8', maxW)}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
            {Icon && <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center', iconBg)}><Icon size={18} className="text-violet-400" /></div>}
            <h2 className="text-sm font-semibold text-white">{title}</h2>
          </div>
          <button onClick={onClose} className={cn(ICON_BTN, 'min-w-[40px] min-h-[40px] inline-flex items-center justify-center')}><X size={15} /></button>
        </div>
        {children}
      </motion.div>
    </div>
  )
}

// ─── CompleteNodeModal ─────────────────────────────────────────────────────────
function CompleteNodeModal({ node, onClose, onDone }) {
  const [form, setForm] = useState({
    episode_from:        node.episode_from ?? '',
    episode_to:          node.episode_to ?? '',
    power_balance_after: node.power_balance_after ?? '',
    consequences:        node.consequences ?? '',
    auto_generate:       true,
  })
  const [loading, setLoading] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  async function submit(e) {
    e.preventDefault()
    if (!form.episode_from || !form.episode_to) return toast.error('Cần nhập số tập bắt đầu và kết thúc.')
    setLoading(true)
    try {
      const res = await timelineApi.completeNode(node.id, {
        episode_from:        Number(form.episode_from),
        episode_to:          Number(form.episode_to),
        power_balance_after: form.power_balance_after || undefined,
        consequences:        form.consequences || undefined,
        auto_generate:       form.auto_generate,
      })
      const gen = res.data?.generated_potentials?.length ?? 0
      toast.success(`✅ Hoàn thành!${gen ? ` AI sinh ${gen} hướng mới.` : ''}`)
      onDone()
    } catch (err) { toast.error(err?.response?.data?.detail ?? 'Thất bại.') }
    finally { setLoading(false) }
  }

  return (
    <Modal title="Hoàn thành Node" icon={CheckCircle2} iconBg="bg-green-500/15" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div className="rounded-xl bg-gray-800/50 px-3 py-2.5 text-xs text-gray-400 leading-relaxed">
          <span className="text-white font-medium break-words">{node.emoji ?? '⚪'} {node.title}</span>
          <br />Đánh dấu sự kiện đã xảy ra, cập nhật số tập và cán cân quyền lực.
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">Tập bắt đầu *</label>
            <Tooltip text="Số tập đầu tiên của sự kiện này trong series." position="top" className="w-full">
              <input type="number" min={1} required className={INPUT + ' text-xs'} placeholder="1"
                value={form.episode_from} onChange={e => set('episode_from', e.target.value)} />
            </Tooltip>
          </div>
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">Tập kết thúc *</label>
            <Tooltip text="Số tập cuối cùng của sự kiện này." position="top" className="w-full">
              <input type="number" min={1} required className={INPUT + ' text-xs'} placeholder="3"
                value={form.episode_to} onChange={e => set('episode_to', e.target.value)} />
            </Tooltip>
          </div>
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Cán cân quyền lực sau sự kiện</label>
          <Tooltip text='Ví dụ: "60-40 nghiêng về Phe A". Cán cân luôn phải dịch chuyển, không bao giờ 100-0.' position="top" maxWidth={280} className="w-full">
            <input className={INPUT + ' text-xs'} placeholder='VD: "60-40 nghiêng về Phe A"'
              value={form.power_balance_after} onChange={e => set('power_balance_after', e.target.value)} />
          </Tooltip>
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Hệ quả (tạo mầm xung đột mới)</label>
          <Tooltip text="Quy tắc 1: Mỗi kết thúc là một đầu mới — hệ quả này là lý do các node con tồn tại." position="top" maxWidth={280} className="w-full">
            <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder="Hệ quả dẫn đến xung đột mới…"
              value={form.consequences} onChange={e => set('consequences', e.target.value)} />
          </Tooltip>
        </div>
        <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer select-none">
          <input type="checkbox" checked={form.auto_generate} onChange={e => set('auto_generate', e.target.checked)} className="accent-violet-500" />
          <Tooltip text="AI sẽ tự sinh 2-3 hướng tiềm năng tiếp theo ngay sau khi hoàn thành (Vòng Lặp Sinh)." position="right" maxWidth={260}>
            <span>Tự sinh hướng tiếp theo bằng AI</span>
          </Tooltip>
        </label>
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className={`flex-1 ${BTN_GHOST} text-xs`}>Huỷ</button>
          <button type="submit" disabled={loading}
            className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs bg-green-600 hover:bg-green-500 text-white font-semibold disabled:opacity-50 transition-all">
            {loading ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />} Xác nhận
          </button>
        </div>
      </form>
    </Modal>
  )
}

// ─── GenerateModal ─────────────────────────────────────────────────────────────
function GenerateModal({ universeId, happenedNodes, onClose, onDone }) {
  const [parentId, setParentId] = useState(happenedNodes[0]?.id ?? '')
  const [count, setCount]       = useState(3)
  const [loading, setLoading]   = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!parentId) return toast.error('Chọn node cha.')
    setLoading(true)
    try {
      const res = await timelineApi.generatePotentials(universeId, { parent_node_id: Number(parentId), count })
      const gen = res.data?.count ?? 0
      toast.success(`AI đã sinh ${gen} hướng tiềm năng!`)
      onDone()
    } catch (err) { toast.error(err?.response?.data?.detail ?? 'AI sinh thất bại.') }
    finally { setLoading(false) }
  }

  return (
    <Modal title="AI Sinh Hướng Tiếp Theo" icon={Sparkles} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-xs text-gray-500 leading-relaxed">
          AI phân tích lịch sử câu chuyện và sinh 2-5 hướng phát triển tiềm năng có xác suất, cảm xúc, và hạt giống.
          Bạn chọn 1 hướng — các hướng còn lại tự động bị bỏ qua.
        </p>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Node cha (đã xảy ra) *</label>
          <Tooltip text="AI sinh hướng tiếp theo từ node này — dựa trên hệ quả và lịch sử." position="top" className="w-full">
            <select required className={SELECT + ' text-xs'} value={parentId} onChange={e => setParentId(e.target.value)}>
              <option value="">Chọn node cha…</option>
              {happenedNodes.map(n => (
                <option key={n.id} value={n.id}>
                  {n.emoji ?? '⚪'} {n.title}{n.ep_label && n.ep_label !== 'Chưa xác định tập' ? ` (${n.ep_label})` : ''}
                </option>
              ))}
            </select>
          </Tooltip>
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Số hướng sinh ra: <span className="text-violet-400 font-medium">{count}</span></label>
          <Tooltip text="2-3 hướng: đủ dùng. 4-5 hướng: đa dạng hơn nhưng AI cần nhiều thời gian hơn." position="top" className="w-full">
            <input type="range" min={2} max={5} value={count} onChange={e => setCount(Number(e.target.value))} className="w-full accent-violet-500" />
          </Tooltip>
          <div className="flex justify-between text-[10px] text-gray-600 mt-0.5"><span>2</span><span>5</span></div>
        </div>
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className={`flex-1 ${BTN_GHOST} text-xs`}>Huỷ</button>
          <button type="submit" disabled={loading || happenedNodes.length === 0}
            className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs bg-violet-600 hover:bg-violet-500 text-white font-semibold disabled:opacity-50 transition-all">
            {loading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Sinh hướng
          </button>
        </div>
        {happenedNodes.length === 0 && <p className="text-xs text-amber-400/70 text-center">Cần ít nhất 1 node "Đã Xảy Ra" để sinh hướng.</p>}
      </form>
    </Modal>
  )
}

// ─── AddNodeModal ──────────────────────────────────────────────────────────────
function AddNodeModal({ universeId, allNodes, onClose, onDone }) {
  const [form, setForm] = useState({ title: '', node_type: 'potential', description: '', parent_id: '', status: 'potential', probability_pct: 50, primary_emotion: '' })
  const [loading, setLoading] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  async function submit(e) {
    e.preventDefault()
    if (!form.title.trim()) return toast.error('Cần nhập tên node.')
    setLoading(true)
    try {
      await timelineApi.createNode(universeId, {
        title:           form.title.trim(),
        node_type:       form.node_type,
        description:     form.description || undefined,
        parent_id:       form.parent_id ? Number(form.parent_id) : undefined,
        status:          form.status,
        probability_pct: Number(form.probability_pct),
        primary_emotion: form.primary_emotion || undefined,
      })
      toast.success('Đã tạo node!')
      onDone()
    } catch (err) { toast.error(err?.response?.data?.detail ?? 'Tạo thất bại.') }
    finally { setLoading(false) }
  }

  const happenedNodes = allNodes.filter(n => n.status === 'happened')

  return (
    <Modal title="Thêm Node Thủ Công" icon={Plus} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Tên sự kiện *</label>
          <input required className={INPUT + ' text-xs'} placeholder="VD: Cuộc Nổi Dậy Đầu Tiên"
            value={form.title} onChange={e => set('title', e.target.value)} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">Loại node *</label>
            <Tooltip text="root=Gốc (chỉ 1), main=Chính, secondary=Phụ, potential=Tiềm năng, branch=Phân nhánh." position="top" maxWidth={260} className="w-full">
              <select className={SELECT + ' text-xs'} value={form.node_type} onChange={e => set('node_type', e.target.value)}>
                {Object.entries(TYPE_CFG).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
              </select>
            </Tooltip>
          </div>
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">Trạng thái</label>
            <Tooltip text="happened=Đã xảy ra (điền số tập sau), potential=Tiềm năng chưa xảy ra." position="top" className="w-full">
              <select className={SELECT + ' text-xs'} value={form.status} onChange={e => set('status', e.target.value)}>
                <option value="potential">⚪ Tiềm Năng</option>
                <option value="happened">✅ Đã Xảy Ra</option>
              </select>
            </Tooltip>
          </div>
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Node cha</label>
          <Tooltip text="Node này xuất phát từ node nào? Để trống nếu là node gốc của toàn bộ vũ trụ." position="top" maxWidth={260} className="w-full">
            <select className={SELECT + ' text-xs'} value={form.parent_id} onChange={e => set('parent_id', e.target.value)}>
              <option value="">Không có cha (gốc)</option>
              {happenedNodes.map(n => <option key={n.id} value={n.id}>{n.emoji ?? '⚪'} {n.title}</option>)}
            </select>
          </Tooltip>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">Cảm xúc chủ đạo</label>
            <Tooltip text='Cảm xúc nổi bật của sự kiện. VD: "Phẫn nộ", "Bàng hoàng", "Hy vọng".' position="top" maxWidth={260} className="w-full">
              <input className={INPUT + ' text-xs'} placeholder="Phẫn nộ / Tò mò…"
                value={form.primary_emotion} onChange={e => set('primary_emotion', e.target.value)} />
            </Tooltip>
          </div>
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">Xác suất: <span className="text-blue-400">{form.probability_pct}%</span></label>
            <Tooltip text="Xác suất AI đề xuất hướng này xảy ra. Tổng các hướng cùng cha nên = 100%." position="top" className="w-full">
              <input type="range" min={0} max={100} value={form.probability_pct}
                onChange={e => set('probability_pct', e.target.value)} className="w-full accent-violet-500 mt-2" />
            </Tooltip>
          </div>
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Mô tả</label>
          <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder="Mô tả sự kiện…"
            value={form.description} onChange={e => set('description', e.target.value)} />
        </div>
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className={`flex-1 ${BTN_GHOST} text-xs`}>Huỷ</button>
          <button type="submit" disabled={loading}
            className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs bg-green-600 hover:bg-green-500 text-white font-semibold disabled:opacity-50 transition-all">
            {loading ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Tạo Node
          </button>
        </div>
      </form>
    </Modal>
  )
}

// ─── EditNodeModal ──────────────────────────────────────────────────────────────
function EditNodeModal({ node, onClose, onDone }) {
  const [form, setForm] = useState({
    title:               node.title ?? '',
    description:         node.description ?? '',
    primary_emotion:     node.primary_emotion ?? '',
    probability_pct:     node.probability_pct ?? 50,
    agent_reasoning:     node.agent_reasoning ?? '',
    power_balance_after: node.power_balance_after ?? '',
    consequences:        node.consequences ?? '',
  })
  const [loading, setLoading] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  async function submit(e) {
    e.preventDefault()
    setLoading(true)
    try {
      await timelineApi.updateNode(node.id, {
        title:               form.title.trim() || undefined,
        description:         form.description || undefined,
        primary_emotion:     form.primary_emotion || undefined,
        probability_pct:     Number(form.probability_pct),
        agent_reasoning:     form.agent_reasoning || undefined,
        power_balance_after: form.power_balance_after || undefined,
        consequences:        form.consequences || undefined,
      })
      toast.success('Đã cập nhật node!')
      onDone()
    } catch (err) { toast.error(err?.response?.data?.detail ?? 'Cập nhật thất bại.') }
    finally { setLoading(false) }
  }

  return (
    <Modal title="Chỉnh Sửa Node" icon={Pencil} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Tên sự kiện</label>
          <input className={INPUT + ' text-xs'} value={form.title} onChange={e => set('title', e.target.value)} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">Cảm xúc chủ đạo</label>
            <input className={INPUT + ' text-xs'} placeholder="Phẫn nộ / Tò mò…"
              value={form.primary_emotion} onChange={e => set('primary_emotion', e.target.value)} />
          </div>
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">Xác suất: <span className="text-blue-400">{form.probability_pct}%</span></label>
            <input type="range" min={0} max={100} value={form.probability_pct}
              onChange={e => set('probability_pct', e.target.value)} className="w-full accent-violet-500 mt-2" />
          </div>
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Mô tả</label>
          <textarea className={INPUT + ' text-xs resize-none'} rows={2}
            value={form.description} onChange={e => set('description', e.target.value)} />
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Lý do AI đề xuất</label>
          <Tooltip text="Giải thích tại sao AI đề xuất hướng này — Founder đọc để đánh giá." position="top" maxWidth={260} className="w-full">
            <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder="Vì cán cân đang lệch, nên có phản công…"
              value={form.agent_reasoning} onChange={e => set('agent_reasoning', e.target.value)} />
          </Tooltip>
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Cán cân quyền lực sau</label>
          <Tooltip text='Format: "60-40 nghiêng về Phe A". Câu chuyện cần luôn có tension — không bao giờ 100-0.' position="top" maxWidth={280} className="w-full">
            <input className={INPUT + ' text-xs'} placeholder="60-40 nghiêng về Phe A"
              value={form.power_balance_after} onChange={e => set('power_balance_after', e.target.value)} />
          </Tooltip>
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Hệ quả</label>
          <textarea className={INPUT + ' text-xs resize-none'} rows={2} placeholder="Hệ quả tạo mầm xung đột mới…"
            value={form.consequences} onChange={e => set('consequences', e.target.value)} />
        </div>
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className={`flex-1 ${BTN_GHOST} text-xs`}>Huỷ</button>
          <button type="submit" disabled={loading}
            className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs bg-violet-600 hover:bg-violet-500 text-white font-semibold disabled:opacity-50 transition-all">
            {loading ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />} Lưu
          </button>
        </div>
      </form>
    </Modal>
  )
}

// ─── NodeCard ──────────────────────────────────────────────────────────────────
function NodeCard({ node, onRefresh, onComplete, onEdit }) {
  const [choosing, setChoosing]     = useState(false)
  const [deleting, setDeleting]     = useState(false)
  const [expanded, setExpanded]     = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)

  const status = node.status    ?? 'potential'
  const type   = node.node_type ?? 'potential'
  const tCfg   = TYPE_CFG[type] ?? {}

  async function doChoose() {
    setChoosing(true)
    try {
      await timelineApi.chooseNode(node.id, { new_type: 'main' })
      toast.success('Đã chọn hướng phát triển này!')
      onRefresh()
    } catch (err) { toast.error(err?.response?.data?.detail ?? 'Thất bại.') }
    finally { setChoosing(false) }
  }

  async function doDelete() {
    setDeleting(true)
    try {
      await timelineApi.deleteNode(node.id)
      toast.success('Đã xóa node.')
      onRefresh()
    } catch (err) { toast.error(err?.response?.data?.detail ?? 'Xóa thất bại.') }
    finally { setDeleting(false); setConfirmDel(false) }
  }

  const borderCls = status === 'happened' ? 'border-green-500/25' : status === 'skipped' ? 'border-white/[0.04]' : 'border-blue-500/15'

  return (
    <>
      <div className={cn('rounded-xl border bg-white/[0.03] overflow-hidden', borderCls)}>
        <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/[0.04] text-left transition-colors"
          onClick={() => setExpanded(p => !p)}>
          <span className="text-base leading-none flex-shrink-0">{node.emoji ?? tCfg.emoji ?? '⚫'}</span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-white/90 truncate min-w-0">{node.title}</span>
              {node.ep_label && node.ep_label !== 'Chưa xác định tập' && (
                <span className="text-[10px] text-white/25 bg-white/5 px-1.5 py-0.5 rounded">{node.ep_label}</span>
              )}
            </div>
            {node.primary_emotion && <div className="text-[10px] text-white/30 mt-0.5">{node.primary_emotion}</div>}
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
            <TypeBadge type={type} />
            <StatusBadge status={status} />
          </div>
          {expanded ? <ChevronUp size={13} className="text-white/30 flex-shrink-0" /> : <ChevronDown size={13} className="text-white/30 flex-shrink-0" />}
        </button>

        <AnimatePresence>
          {expanded && (
            <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
              <div className="px-4 pb-4 space-y-3 border-t border-white/[0.05]">
                {/* Probability bar */}
                {node.probability_pct != null && status !== 'happened' && (
                  <Tooltip text={`AI đánh giá xác suất xảy ra: ${node.probability_pct}%. Tổng các hướng cùng cha nên = 100%.`} position="top" maxWidth={280}>
                    <div className="mt-3 w-full">
                      <div className="flex justify-between text-[10px] text-white/40 mb-1">
                        <span>Xác suất AI đề xuất</span>
                        <span className="text-blue-400 font-medium">{node.probability_pct}%</span>
                      </div>
                      <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500/60 rounded-full" style={{ width: `${node.probability_pct}%` }} />
                      </div>
                    </div>
                  </Tooltip>
                )}

                {node.description && <p className="text-xs text-white/50 mt-2 leading-relaxed break-words max-w-3xl">{node.description}</p>}

                {node.agent_reasoning && (
                  <div className="rounded-lg bg-violet-500/5 border border-violet-500/15 px-3 py-2">
                    <div className="text-[10px] text-violet-400/70 font-medium mb-1 flex items-center gap-1"><Brain size={9} /> Lý do AI đề xuất</div>
                    <p className="text-xs text-white/50 leading-relaxed break-words max-w-3xl">{node.agent_reasoning}</p>
                  </div>
                )}

                {node.consequences && (
                  <div className="rounded-lg bg-amber-500/5 border border-amber-500/15 px-3 py-2">
                    <div className="text-[10px] text-amber-400/70 font-medium mb-1 flex items-center gap-1"><Zap size={9} /> Hệ quả</div>
                    <p className="text-xs text-white/50 leading-relaxed break-words max-w-3xl">{node.consequences}</p>
                  </div>
                )}

                {(node.power_balance_before || node.power_balance_after) && (
                  <div className="flex items-center gap-2 text-[10px] text-white/40 flex-wrap">
                    <Scale size={10} className="text-violet-400 flex-shrink-0" />
                    {node.power_balance_before && <span>Trước: <span className="text-white/60">{node.power_balance_before}</span></span>}
                    {node.power_balance_before && node.power_balance_after && <span className="text-white/20">→</span>}
                    {node.power_balance_after && <span>Sau: <span className="text-white/60">{node.power_balance_after}</span></span>}
                  </div>
                )}

                {Array.isArray(node.seeds_planted) && node.seeds_planted.length > 0 && (
                  <div>
                    <div className="text-[10px] text-amber-400/70 flex items-center gap-1 mb-1.5">
                      <Leaf size={9} /> Hạt giống đã gieo ({node.seeds_planted.length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {node.seeds_planted.map((s, i) => (
                        <Tooltip key={i} text={s.target_episode ? `Dự kiến reveal ở tập ${s.target_episode}` : 'Chưa xác định tập reveal'} position="top">
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300/70 border border-amber-500/15 cursor-default break-words">
                            {typeof s === 'string' ? s : (s.detail ?? JSON.stringify(s))}
                            {s.target_episode && <span className="text-amber-500/50 ml-1">(t.{s.target_episode})</span>}
                          </span>
                        </Tooltip>
                      ))}
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="flex flex-wrap gap-2 pt-1 border-t border-white/[0.05]">
                  {status === 'potential' && (
                    <>
                      <Tooltip text="Đánh dấu sự kiện này đã thực sự xảy ra — nhập số tập và hệ quả." position="top">
                        <button onClick={() => onComplete(node)}
                          className="flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg text-xs bg-green-600/20 hover:bg-green-600/40 text-green-300 transition-colors">
                          <CheckCircle2 size={11} /> Hoàn thành
                        </button>
                      </Tooltip>
                      <Tooltip text="Chọn đây là hướng câu chuyện chính — các hướng cùng cha sẽ bị bỏ qua." position="top" maxWidth={240}>
                        <button onClick={doChoose} disabled={choosing}
                          className="flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg text-xs bg-violet-600/20 hover:bg-violet-600/40 text-violet-300 disabled:opacity-50 transition-colors">
                          {choosing ? <Loader2 size={11} className="animate-spin" /> : <Navigation size={11} />} Chọn hướng này
                        </button>
                      </Tooltip>
                    </>
                  )}
                  <Tooltip text="Chỉnh sửa thông tin node (tiêu đề, mô tả, hệ quả, cán cân)." position="top">
                    <button onClick={() => onEdit(node)}
                      className="flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg text-xs bg-white/5 hover:bg-white/10 text-white/50 transition-colors">
                      <Pencil size={11} /> Sửa
                    </button>
                  </Tooltip>
                  <Tooltip text="Xóa vĩnh viễn node này. Các node con cũng bị xóa theo (admin)." position="top" maxWidth={240}>
                    <button onClick={() => setConfirmDel(true)} disabled={deleting}
                      className="flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg text-xs bg-rose-600/10 hover:bg-rose-600/25 text-rose-400/60 disabled:opacity-50 transition-colors ml-auto">
                      {deleting ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />} Xóa
                    </button>
                  </Tooltip>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {confirmDel && (
          <ConfirmModal
            title="Xóa node này?"
            message={`"${node.title}" sẽ bị xóa vĩnh viễn. Node con (nếu có) cũng bị xóa theo.`}
            onConfirm={doDelete}
            onCancel={() => setConfirmDel(false)}
          />
        )}
      </AnimatePresence>
    </>
  )
}

// ─── PowerBalanceBar ───────────────────────────────────────────────────────────
function PowerBalanceBar({ pb }) {
  if (!pb) return null
  const a = pb.faction_a_pct ?? 50
  const b = pb.faction_b_pct ?? 50
  const statusBg   = pb.status === 'critical' ? 'bg-red-500' : pb.status === 'warning' ? 'bg-amber-500' : 'bg-green-500'
  const statusText = pb.status === 'critical' ? '⚠ NGUY HIỂM' : pb.status === 'warning' ? '⚠ CẦN ĐIỀU CHỈNH' : '✅ KHỎE MẠNH'

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
          <Scale size={14} className="text-violet-400" />
          <span className="text-xs font-semibold text-white/70">Cán Cân Quyền Lực</span>
        </div>
        <Tooltip text="Healthy: < 70-30. Warning: 70-80%. Critical: > 80% — câu chuyện mất tension, cần cân bằng lại ngay." position="left" maxWidth={280}>
          <span className={cn('text-[10px] px-2 py-0.5 rounded-full font-medium text-white/70 bg-opacity-15', statusBg)}>
            {statusText}
          </span>
        </Tooltip>
      </div>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-white/40 w-14 text-right flex-shrink-0">Phe A</span>
          <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500/70 rounded-full transition-all duration-500" style={{ width: `${a}%` }} />
          </div>
          <span className="text-[10px] text-blue-400 font-semibold w-8 text-right">{a}%</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-white/40 w-14 text-right flex-shrink-0">Phe B</span>
          <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-rose-500/70 rounded-full transition-all duration-500" style={{ width: `${b}%` }} />
          </div>
          <span className="text-[10px] text-rose-400 font-semibold w-8 text-right">{b}%</span>
        </div>
      </div>
      {pb.recommendation && <p className="text-xs text-white/40 leading-relaxed break-words max-w-3xl border-t border-white/5 pt-2">{pb.recommendation}</p>}
      <p className="text-[10px] text-white/20">Vùng lý tưởng: {pb.ideal_range ?? '55-45 đến 65-35'}</p>
    </div>
  )
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function TimelinePage() {
  const [universes, setUniverses]       = useState([])
  const [universeId, setUniverseId]     = useState('')
  const [tab, setTab]                   = useState(0)
  const [loading, setLoading]           = useState(false)
  const [currentEpisode, setCurrentEpisode] = useState(1)

  // Backend data
  const [treeData, setTreeData]         = useState(null)
  const [currentData, setCurrentData]   = useState(null)
  const [powerBalance, setPowerBalance] = useState(null)
  const [seedsData, setSeedsData]       = useState(null)
  const [blockData, setBlockData]       = useState(null)

  // Cây Nodes filters
  const [filterStatus, setFilterStatus] = useState('all')
  const [filterType, setFilterType]     = useState('all')
  const [searchQ, setSearchQ]           = useState('')

  // Modals: 'add' | 'generate' | 'complete' | 'edit' | null
  const [modal, setModal]     = useState(null)
  const [modalNode, setModalNode] = useState(null)

  useEffect(() => {
    universeApi.listUniverses({ status: 'active' }).then(r => {
      const list = r.data?.universes ?? r.data ?? []
      setUniverses(list)
      if (list.length) setUniverseId(String(list[0].id))
    }).catch(() => {})
  }, [])

  const load = useCallback(async () => {
    if (!universeId) return
    setLoading(true)
    try {
      const [tree, curr, pb, sd] = await Promise.allSettled([
        timelineApi.getTree(universeId),
        timelineApi.getCurrent(universeId),
        timelineApi.powerBalance(universeId),
        timelineApi.getSeeds(universeId, currentEpisode),
      ])
      if (tree.status === 'fulfilled') setTreeData(tree.value.data)
      if (curr.status === 'fulfilled') setCurrentData(curr.value.data)
      if (pb.status === 'fulfilled')   setPowerBalance(pb.value.data)
      if (sd.status === 'fulfilled')   setSeedsData(sd.value.data)
    } finally { setLoading(false) }
  }, [universeId, currentEpisode])

  useEffect(() => { load() }, [load])

  async function loadBlock() {
    if (!universeId) return
    try {
      const r = await timelineApi.block(universeId, currentEpisode)
      setBlockData(r.data)
    } catch { toast.error('Không tải được prompt block.') }
  }

  useEffect(() => { if (tab === 3 && universeId) loadBlock() }, [tab, universeId, currentEpisode])

  function openComplete(node) { setModalNode(node); setModal('complete') }
  function openEdit(node)     { setModalNode(node); setModal('edit')     }
  function closeModal()       { setModal(null); setModalNode(null)       }
  function afterModal()       { closeModal(); load()                     }

  // Derived data
  const allNodes      = treeData?.flat ?? []
  const happenedNodes = allNodes.filter(n => n.status === 'happened')
  const potentials    = currentData?.next_potentials ?? treeData?.pending_potentials ?? []
  const currentNode   = currentData?.current_node    ?? treeData?.current_node ?? null
  const total         = treeData?.total_nodes ?? 0
  // Giai đoạn arc thật, do power-balance trả về. Trước đây dải giai đoạn tô cứng
  // ô đầu tiên nên luôn báo "Khai Sinh" kể cả khi Vũ trụ đã đi xa hơn nhiều.
  const arcStage      = powerBalance?.arc_stage ?? null
  // Chỉ hiện giai đoạn cũ khi Vũ trụ thật sự đang đứng ở đó.
  const visiblePhases = PHASES.filter(p => !p.legacy || p.key === arcStage)
  const byStatus      = treeData?.stats?.by_status ?? {}

  const visibleNodes = allNodes.filter(n => {
    if (filterStatus !== 'all' && n.status !== filterStatus)    return false
    if (filterType   !== 'all' && n.node_type !== filterType)   return false
    if (searchQ && !n.title?.toLowerCase().includes(searchQ.toLowerCase())) return false
    return true
  })

  return (
    <div className="flex flex-col h-full">
      {/* ── Header ── */}
      <div className="flex-shrink-0 px-4 sm:px-6 pt-6 pb-4 border-b border-white/[0.06]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2">
              <GitBranch size={22} className="text-green-400" /> Mạng Lưới Sống
            </h1>
            <p className="text-xs text-white/40 mt-1">Cây quyết định · Hạt giống · Phân nhánh · Cán cân quyền lực</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {universes.length > 0 && (
              <Tooltip text="Chọn Universe để xem timeline của nó." position="bottom">
                <select className="min-w-[180px] px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 focus:outline-none focus:border-violet-500/50 cursor-pointer"
                  value={universeId} onChange={e => setUniverseId(e.target.value)}>
                  {universes.map(u => <option key={u.id} value={u.id}>{u.name ?? u.title ?? `Universe #${u.id}`}</option>)}
                </select>
              </Tooltip>
            )}
            <Tooltip text="Tập video hiện tại — dùng để tính hạt giống cần gieo và sắp chín trong tab Hạt Giống." position="bottom" maxWidth={260}>
              <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-900 border border-gray-700 cursor-text">
                <Hash size={12} className="text-gray-500 flex-shrink-0" />
                <input type="number" min={1} value={currentEpisode}
                  onChange={e => setCurrentEpisode(Math.max(1, Number(e.target.value)))}
                  className="w-12 bg-transparent text-sm text-gray-200 outline-none" />
                <span className="text-xs text-gray-600">tập</span>
              </div>
            </Tooltip>
            <Tooltip text="Làm mới tất cả dữ liệu." position="bottom">
              <button onClick={load} disabled={loading} className={cn(ICON_BTN, 'min-w-[40px] min-h-[40px] inline-flex items-center justify-center')}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
            {universeId && (
              <>
                <Tooltip text="Thêm node sự kiện thủ công vào timeline." position="bottom">
                  <button onClick={() => setModal('add')}
                    className="flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-green-600/20 hover:bg-green-600/40 text-xs text-green-300 transition-colors">
                    <Plus size={12} /> Thêm Node
                  </button>
                </Tooltip>
                <Tooltip text="AI phân tích lịch sử và sinh 2-5 hướng phát triển tiềm năng tiếp theo. Cần có node đã hoàn thành." position="bottom" maxWidth={280}>
                  <button onClick={() => setModal('generate')} disabled={happenedNodes.length === 0}
                    className="flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-violet-600/20 hover:bg-violet-600/40 text-xs text-violet-300 disabled:opacity-40 transition-colors">
                    <Sparkles size={12} /> AI Sinh Hướng
                  </button>
                </Tooltip>
              </>
            )}
          </div>
        </div>

        {/* Phase track */}
        {total > 0 && (
          <div className="flex items-center gap-1 mt-4 overflow-x-auto pb-1 no-scrollbar">
            {visiblePhases.map((ph) => {
              const active = ph.key === arcStage
              return (
                <Tooltip key={ph.key} text={ph.desc} position="bottom">
                  <div className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] whitespace-nowrap cursor-default',
                    active
                      ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30'
                      : 'bg-white/[0.03] text-white/20 border border-white/[0.05]')}>
                    <span>{ph.emoji}</span>
                    <span className="font-medium">{ph.label}</span>
                    {active && <span className="text-[9px] text-violet-400/60">● Hiện tại</span>}
                  </div>
                </Tooltip>
              )
            })}
          </div>
        )}
      </div>

      {!universeId ? (
        <div className="flex-1 flex items-center justify-center text-white/25">
          <div className="text-center">
            <GitBranch size={40} className="mx-auto opacity-20 mb-3" />
            <p className="text-sm">Chưa có Universe nào. Hãy tạo Universe trước.</p>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-auto">
          {/* Stats */}
          {total > 0 && (
            <div className="px-4 sm:px-6 pt-3 sm:pt-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
              {[
                { label: 'Tổng Nodes',  value: total,                  color: 'text-white/70',  icon: GitBranch,    tip: 'Tổng số sự kiện trong mạng lưới timeline.' },
                { label: 'Đã Xảy Ra',   value: byStatus.happened ?? 0,  color: 'text-green-400', icon: CheckCircle2, tip: 'Số sự kiện đã thực sự diễn ra và được ghi nhận.' },
                { label: 'Tiềm Năng',   value: byStatus.potential ?? 0, color: 'text-blue-400',  icon: Sparkles,     tip: 'Các hướng phát triển chưa được chọn — AI đề xuất.' },
                { label: 'Bỏ Qua',      value: byStatus.skipped  ?? 0,  color: 'text-white/30',  icon: Circle,       tip: 'Hướng đã bị bỏ qua khi Founder chọn nhánh khác.' },
              ].map(s => {
                const Icon = s.icon
                return (
                  <Tooltip key={s.label} text={s.tip} position="bottom" className="w-full h-full">
                    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 flex items-center gap-3 cursor-default w-full h-full">
                      <Icon size={16} className={s.color} />
                      <div>
                        <div className={cn('text-lg font-bold leading-none', s.color)}>{s.value}</div>
                        <div className="text-[10px] text-white/30 mt-0.5">{s.label}</div>
                      </div>
                    </div>
                  </Tooltip>
                )
              })}
            </div>
          )}

          {/* Tabs */}
          <div className="px-4 sm:px-6 mt-4 flex gap-0.5 border-b border-white/[0.06] overflow-x-auto">
            {TABS.map((t, i) => (
              <button key={t} onClick={() => setTab(i)}
                className={cn('px-4 py-2 min-h-[40px] text-xs font-medium rounded-t-lg transition-all whitespace-nowrap flex-shrink-0',
                  tab === i ? 'text-violet-400 border-b-2 border-violet-500 bg-violet-500/5' : 'text-white/40 hover:text-white/70')}>
                {t}
              </button>
            ))}
          </div>

          <div className="px-4 sm:px-6 py-4 space-y-3">

            {/* ═══ TAB 0: Tổng Quan ═══ */}
            {tab === 0 && (
              <>
                <PowerBalanceBar pb={powerBalance} />

                {currentNode ? (
                  <div className="rounded-xl border border-green-500/25 bg-green-500/5 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-green-400 mb-3">
                      <Navigation size={14} /> Node Hiện Tại (Đã Xảy Ra Gần Nhất)
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-xl leading-none">{currentNode.emoji ?? '⚫'}</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-white/90 break-words">{currentNode.title}</div>
                        {currentNode.ep_label && currentNode.ep_label !== 'Chưa xác định tập' && (
                          <div className="text-[10px] text-white/30 mt-0.5">{currentNode.ep_label}</div>
                        )}
                        {currentNode.description && <p className="text-xs text-white/50 mt-1.5 leading-relaxed break-words max-w-3xl">{currentNode.description}</p>}
                        {currentNode.consequences && (
                          <div className="mt-2 rounded-lg bg-amber-500/5 border border-amber-500/15 px-3 py-2">
                            <div className="text-[10px] text-amber-400/60 font-medium mb-0.5 flex items-center gap-1"><Zap size={9} /> Hệ quả →</div>
                            <p className="text-xs text-white/40 leading-relaxed break-words max-w-3xl">{currentNode.consequences}</p>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                        <TypeBadge type={currentNode.node_type} />
                        <StatusBadge status={currentNode.status} />
                      </div>
                    </div>
                  </div>
                ) : !loading && (
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-8 text-center">
                    <TreePine size={28} className="mx-auto text-white/10 mb-3" />
                    <p className="text-sm text-white/30">Chưa có node nào đã xảy ra.</p>
                    <p className="text-xs text-white/15 mt-1">Thêm node gốc và hoàn thành nó để bắt đầu câu chuyện.</p>
                    <button onClick={() => setModal('add')}
                      className="mt-4 flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs bg-violet-600/20 hover:bg-violet-600/40 text-violet-300 mx-auto transition-colors">
                      <Plus size={12} /> Thêm Node Gốc
                    </button>
                  </div>
                )}

                {potentials.length > 0 && (
                  <div className="space-y-3">
                    <div className="text-xs font-semibold text-blue-400 flex items-center gap-2">
                      <Sparkles size={13} /> Hướng Tiếp Theo Đang Chờ ({potentials.length})
                      <Tooltip text="Các hướng do AI đề xuất. Chọn 1 hướng để tiếp tục — các hướng còn lại bị bỏ qua tự động." position="right" maxWidth={260}>
                        <span className="text-[10px] text-white/20 font-normal cursor-default">ⓘ</span>
                      </Tooltip>
                    </div>
                    {potentials.map((p, i) => (
                      <NodeCard key={p.id ?? i} node={p} onRefresh={load} onComplete={openComplete} onEdit={openEdit} />
                    ))}
                  </div>
                )}

                {loading && <div className="flex justify-center py-6"><Loader2 size={20} className="animate-spin text-white/30" /></div>}
              </>
            )}

            {/* ═══ TAB 1: Cây Nodes ═══ */}
            {tab === 1 && (
              <>
                <div className="flex flex-wrap gap-2">
                  <Tooltip text="Lọc theo trạng thái: đã xảy ra, tiềm năng, bỏ qua." position="bottom" className="w-full">
                    <select className="px-3 py-1.5 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-violet-500/50 cursor-pointer"
                      value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                      <option value="all">Tất cả trạng thái</option>
                      <option value="happened">✅ Đã xảy ra</option>
                      <option value="potential">⚪ Tiềm năng</option>
                      <option value="skipped">— Bỏ qua</option>
                    </select>
                  </Tooltip>
                  <Tooltip text="Lọc theo loại node: gốc, chính, phụ, tiềm năng, phân nhánh." position="bottom" className="w-full">
                    <select className="px-3 py-1.5 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-violet-500/50 cursor-pointer"
                      value={filterType} onChange={e => setFilterType(e.target.value)}>
                      <option value="all">Tất cả loại</option>
                      {Object.entries(TYPE_CFG).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
                    </select>
                  </Tooltip>
                  <Tooltip text="Tìm kiếm node theo tên sự kiện." position="bottom" className="w-full">
                    <input className="px-3 py-1.5 bg-gray-950 border border-gray-700 rounded-xl text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 min-w-[160px]"
                      placeholder="Tìm kiếm node…" value={searchQ} onChange={e => setSearchQ(e.target.value)} />
                  </Tooltip>
                  {(filterStatus !== 'all' || filterType !== 'all' || searchQ) && (
                    <Tooltip text="Xóa tất cả bộ lọc." position="bottom">
                      <button onClick={() => { setFilterStatus('all'); setFilterType('all'); setSearchQ('') }} className={cn(ICON_BTN, 'min-w-[40px] min-h-[40px] inline-flex items-center justify-center')}>
                        <X size={13} />
                      </button>
                    </Tooltip>
                  )}
                  <span className="ml-auto text-[10px] text-white/30 self-center">{visibleNodes.length}/{allNodes.length} node</span>
                </div>

                {loading ? (
                  <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-white/30" /></div>
                ) : visibleNodes.length === 0 ? (
                  <div className="text-center py-10 text-white/25 text-sm">
                    {allNodes.length === 0 ? 'Chưa có nodes. Nhấn "Thêm Node" để bắt đầu.' : 'Không có node nào khớp bộ lọc.'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visibleNodes.map((n, i) => (
                      <div key={n.id ?? i} style={{ marginLeft: n.parent_id ? 20 : 0 }}>
                        {n.parent_id && <div className="w-px h-2 bg-white/10 ml-2.5 mb-0.5" />}
                        <NodeCard node={n} onRefresh={load} onComplete={openComplete} onEdit={openEdit} />
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* ═══ TAB 2: Hạt Giống ═══ */}
            {tab === 2 && (
              <>
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                    <Leaf size={14} className="text-amber-400" />
                    <span className="text-xs font-semibold text-amber-400">Hạt Giống Chekhov</span>
                    <span className="text-xs text-white/30">— Tập {currentEpisode}</span>
                  </div>
                  <Tooltip text="Quy tắc 2: Mọi chi tiết nhỏ cần được gieo trước 10-20 tập. Khán giả cần ngạc nhiên nhưng cảm thấy 'đáng lẽ phải biết rồi'." position="right" maxWidth={300}>
                    <span className="text-[10px] text-white/20 cursor-default">ⓘ Hạt giống là gì?</span>
                  </Tooltip>
                  {seedsData && <span className="ml-auto text-[10px] text-white/30">{seedsData.total_unresolved ?? 0} hạt chưa thu hoạch</span>}
                </div>

                {seedsData ? (
                  <>
                    {asArray(seedsData.about_to_ripen).length > 0 && (
                      <div className="space-y-3">
                        <div className="text-[11px] font-semibold text-rose-400 flex items-center gap-1.5">
                          <Flame size={12} /> Sắp Chín — Thu Hoạch Ngay ({seedsData.about_to_ripen.length})
                          <Tooltip text="Những hạt giống này đến ngưỡng reveal trong 5 tập tới. Phải đưa vào kịch bản sớm." position="right" maxWidth={260}>
                            <span className="text-[10px] text-white/20 font-normal cursor-default">ⓘ</span>
                          </Tooltip>
                        </div>
                        {seedsData.about_to_ripen.map((s, i) => (
                          <div key={i} className="rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-white/80 leading-relaxed break-words max-w-3xl">{typeof s === 'string' ? s : s.detail ?? '?'}</p>
                              {s.planted_by_title && <p className="text-[10px] text-white/30 mt-1">Gieo bởi: {s.planted_by_title}</p>}
                            </div>
                            {s.target_episode && (
                              <Tooltip text="Số tập dự kiến reveal hạt giống này." position="left">
                                <span className="text-[10px] text-rose-400 bg-rose-500/15 px-2 py-0.5 rounded-full font-medium flex-shrink-0">Tập {s.target_episode}</span>
                              </Tooltip>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {asArray(seedsData.plant_now).length > 0 && (
                      <div className="space-y-3">
                        <div className="text-[11px] font-semibold text-amber-400 flex items-center gap-1.5">
                          <Leaf size={12} /> Cần Gieo Trong Tập Này ({seedsData.plant_now.length})
                          <Tooltip text="Những hạt giống cần được đặt vào kịch bản tập hiện tại để chuẩn bị reveal 10-20 tập sau." position="right" maxWidth={260}>
                            <span className="text-[10px] text-white/20 font-normal cursor-default">ⓘ</span>
                          </Tooltip>
                        </div>
                        {seedsData.plant_now.map((s, i) => (
                          <div key={i} className="rounded-xl border border-amber-500/15 bg-amber-500/5 px-4 py-3 flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-white/80 leading-relaxed break-words max-w-3xl">{typeof s === 'string' ? s : s.detail ?? '?'}</p>
                              {s.planted_by_title && <p className="text-[10px] text-white/30 mt-1">Từ node: {s.planted_by_title}</p>}
                            </div>
                            {s.target_episode && (
                              <Tooltip text="Tập dự kiến reveal hạt giống này." position="left">
                                <span className="text-[10px] text-amber-400 bg-amber-500/15 px-2 py-0.5 rounded-full font-medium flex-shrink-0">→ Tập {s.target_episode}</span>
                              </Tooltip>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {!seedsData.about_to_ripen?.length && !seedsData.plant_now?.length && (
                      <div className="text-center py-10 text-white/25">
                        <Leaf size={28} className="mx-auto opacity-20 mb-3" />
                        <p className="text-sm">Không có hạt giống cần gieo hoặc thu hoạch ở tập {currentEpisode}.</p>
                        <p className="text-xs mt-1 text-white/15">Thêm seeds_planted khi hoàn thành một node.</p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex justify-center py-8"><Loader2 size={18} className="animate-spin text-white/30" /></div>
                )}
              </>
            )}

            {/* ═══ TAB 3: Prompt Block ═══ */}
            {tab === 3 && (
              <>
                <div className="flex items-start gap-2">
                  <p className="text-xs text-white/40 leading-relaxed flex-1 max-w-3xl">
                    Đoạn text này được inject vào prompt của Orchestrator — AI đọc phần này để biết trạng thái timeline trước khi sinh kịch bản.
                    Dùng để debug và kiểm tra AI nhận được thông tin gì.
                  </p>
                  <div className="flex gap-2 flex-shrink-0">
                    <Tooltip text="Tải lại prompt block." position="bottom">
                      <button onClick={loadBlock} className={cn(ICON_BTN, 'min-w-[40px] min-h-[40px] inline-flex items-center justify-center')}><RefreshCw size={13} /></button>
                    </Tooltip>
                    {blockData?.block_text && (
                      <Tooltip text="Sao chép toàn bộ prompt block vào clipboard." position="bottom">
                        <button onClick={() => { navigator.clipboard.writeText(blockData.block_text); toast.success('Đã sao chép!') }} className={cn(ICON_BTN, 'min-w-[40px] min-h-[40px] inline-flex items-center justify-center')}>
                          <Copy size={13} />
                        </button>
                      </Tooltip>
                    )}
                  </div>
                </div>

                {blockData ? (
                  blockData.is_empty ? (
                    <div className="text-center py-10 text-white/25">
                      <Eye size={24} className="mx-auto opacity-20 mb-2" />
                      <p className="text-sm">Prompt block trống — chưa có node nào để inject.</p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-white/10 bg-gray-950/60">
                      <div className="flex items-center justify-between px-4 py-2 border-b border-white/5">
                        <span className="text-[10px] text-white/30 font-mono">timeline_block.txt</span>
                        <span className="text-[10px] text-white/20">{blockData.char_count ?? 0} ký tự</span>
                      </div>
                      <pre className="text-[11px] text-green-300/70 font-mono leading-relaxed whitespace-pre-wrap break-words max-h-[500px] overflow-auto p-4">
                        {blockData.block_text}
                      </pre>
                    </div>
                  )
                ) : (
                  <div className="flex justify-center py-8"><Loader2 size={18} className="animate-spin text-white/30" /></div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Modals ── */}
      <AnimatePresence>
        {modal === 'add'      && <AddNodeModal      universeId={universeId} allNodes={allNodes} onClose={closeModal} onDone={afterModal} />}
        {modal === 'generate' && <GenerateModal     universeId={universeId} happenedNodes={happenedNodes} onClose={closeModal} onDone={afterModal} />}
        {modal === 'complete' && modalNode && <CompleteNodeModal node={modalNode} onClose={closeModal} onDone={afterModal} />}
        {modal === 'edit'     && modalNode && <EditNodeModal     node={modalNode} onClose={closeModal} onDone={afterModal} />}
      </AnimatePresence>
    </div>
  )
}



