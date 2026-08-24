/**
 * Library — Thư Viện 2 Kho
 *
 * KHO NỘI BỘ  (7 ngăn):  Biên niên sử | Nhân vật | Địa điểm | Vật phẩm | Luật lệ | Bí ẩn | Ký ức CĐ
 * KHO TƯ LIỆU (6 loại):  Khoa học | Đối thủ | Hình ảnh | Âm thanh | Tâm lý | Trend
 */

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Library, BookOpen, Globe, FlaskConical, Users, MapPin, Sword, Scale,
  HelpCircle, MessageSquare, Microscope, Target, Image, Music, Brain,
  TrendingUp, Plus, Trash2, RefreshCw, Search, Loader2, ChevronDown,
  AlertTriangle, CheckCircle2, Clock, Zap, Database, RotateCcw,
} from 'lucide-react'
import { universeApi, extLibraryApi, intLibraryApi } from '@/lib/api'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { BTN_GHOST, INPUT_LG, cn } from '@/lib/uiTokens'

// ─── Ext: 6 loại tài liệu bên ngoài ─────────────────────────────────────────

const EXT_TYPES = [
  { id: 'science',    label: 'Khoa Học',     icon: Microscope,  color: 'text-cyan-400',    bg: 'bg-cyan-500/10',    border: 'border-cyan-500/30',   tooltip: 'Nghiên cứu khoa học, công nghệ, lý thuyết — cơ sở thực tế cho nội dung.' },
  { id: 'competitor', label: 'Đối Thủ',      icon: Target,      color: 'text-rose-400',    bg: 'bg-rose-500/10',    border: 'border-rose-500/30',   tooltip: 'Phân tích đối thủ cạnh tranh — học hỏi & tránh trùng lặp phong cách.' },
  { id: 'image_ref',  label: 'Hình Ảnh',     icon: Image,       color: 'text-violet-400',  bg: 'bg-violet-500/10',  border: 'border-violet-500/30', tooltip: 'Ảnh tham khảo mood/visual — gây cảm hứng cho thiết kế và sản xuất.' },
  { id: 'sound_ref',  label: 'Âm Thanh',     icon: Music,       color: 'text-indigo-400',  bg: 'bg-indigo-500/10',  border: 'border-indigo-500/30', tooltip: 'Âm nhạc, âm thanh tham khảo — định hướng âm điệu và cảm xúc tập phim.' },
  { id: 'research',   label: 'Tâm Lý Học',   icon: Brain,       color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-amber-500/30',  tooltip: 'Nghiên cứu tâm lý & xã hội học — hiểu động lực nhân vật và khán giả.' },
  { id: 'trend',      label: 'Trend',         icon: TrendingUp,  color: 'text-green-400',   bg: 'bg-green-500/10',   border: 'border-green-500/30',  tooltip: 'Xu hướng văn hóa, mạng xã hội — bắt sóng zeitgeist, tăng độ liên quan.' },
]

const STATUS_CONFIG = {
  raw:       { label: 'Thô',        color: 'text-white/40',   bg: 'bg-white/5' },
  processed: { label: 'Đã xử lý',  color: 'text-blue-400',   bg: 'bg-blue-500/10' },
  embedded:  { label: 'Đã nhúng',  color: 'text-green-400',  bg: 'bg-green-500/10' },
  rejected:  { label: 'Bị từ chối', color: 'text-rose-400',  bg: 'bg-rose-500/10' },
}

// ─── Int: 7 ngăn nội bộ ──────────────────────────────────────────────────────

const INT_SECTIONS = [
  { id: 'chronicle',  label: 'Biên Niên Sử',    icon: BookOpen,       color: 'text-amber-400',  readonly: false, statKey: 'bien_nien_su',    tooltip: 'Dòng thời gian sự kiện của Universe — tập phim, cột mốc, biến cố lịch sử.' },
  { id: 'characters', label: 'Nhân Vật',         icon: Users,          color: 'text-blue-400',   readonly: true,  statKey: 'ho_so_nhan_vat',  tooltip: 'Hồ sơ nhân vật từ Universe. Chỉ đọc — thêm/sửa qua trang Xã Hội.' },
  { id: 'locations',  label: 'Địa Điểm',         icon: MapPin,         color: 'text-green-400',  readonly: false, statKey: 'ban_do_the_gioi', tooltip: 'Bản đồ thế giới — địa danh, địa điểm quan trọng đã xuất hiện.' },
  { id: 'artifacts',  label: 'Vật Phẩm',         icon: Sword,          color: 'text-violet-400', readonly: false, statKey: 'kho_vat_pham',    tooltip: 'Vật phẩm, hiện vật đặc trưng — prop quan trọng hoặc mang tính biểu tượng.' },
  { id: 'laws',       label: 'Luật Lệ & Cấm Kỵ', icon: Scale,         color: 'text-rose-400',   readonly: true,  statKey: 'luat_le_cam_ky',  tooltip: 'Luật bất thành văn và điều cấm kỵ. Nguồn từ Universe unspoken_laws.' },
  { id: 'mysteries',  label: 'Bí Ẩn Chưa Giải', icon: HelpCircle,     color: 'text-cyan-400',   readonly: false, statKey: 'bi_an_chua_giai', tooltip: 'Các câu hỏi chưa có lời giải — tạo retention và hook khán giả.' },
  { id: 'community',  label: 'Ký Ức Cộng Đồng',  icon: MessageSquare, color: 'text-indigo-400', readonly: true,  statKey: 'ky_uc_cong_dong', tooltip: 'Tín hiệu cộng đồng — phản hồi, ký ức tập thể từ người xem.' },
]

// ─── Helpers ──────────────────────────────────────────────────────────────────

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xóa' }) {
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
          <div className='w-10 h-10 rounded-xl flex items-center justify-center bg-red-500/15'>
            <AlertTriangle size={20} className='text-red-400' />
          </div>
          <h3 className='text-sm font-semibold text-white text-center break-words'>{title}</h3>
          <p className='text-xs text-gray-500 text-center leading-relaxed break-words'>{message}</p>
        </div>
        <div className='flex gap-2'>
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button onClick={onConfirm} className='flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-red-600 hover:bg-red-500 text-white transition-all'>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

function TextInput({ value = '', onChange, placeholder, multiline, rows = 3 }) {
  const cls = 'w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white/90 placeholder:text-white/30 outline-none focus:border-white/25 transition-colors resize-none'
  if (multiline) return <textarea className={cn(cls, `h-${rows * 8}`)} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={rows} />
  return <input className={cn(cls, 'min-h-[44px]')} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
}

function Field({ label, children }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-white/60">{label}</label>
      {children}
    </div>
  )
}

function Badge({ children, color = 'text-white/40', bg = 'bg-white/5' }) {
  return <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full max-w-full truncate', color, bg)}>{children}</span>
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 flex items-center gap-2 w-full">
      <div className={cn('p-2 rounded-lg bg-white/[0.06]', color)}><Icon size={16} /></div>
      <div className="min-w-0">
        <div className="text-lg font-bold text-white leading-none truncate">{value ?? '—'}</div>
        <div className="text-xs text-white/40 mt-0.5 truncate">{label}</div>
      </div>
    </div>
  )
}

// ─── Ext: Add Item Form ───────────────────────────────────────────────────────

function AddExtItemForm({ universeId, onAdded }) {
  const [form, setForm] = useState({ doc_type: 'science', title: '', source_url: '', raw_content: '' })
  const [loading, setLoading] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!form.title.trim()) return toast.error('Cần nhập tiêu đề.')
    setLoading(true)
    try {
      await extLibraryApi.add(universeId, form)
      toast.success('Đã thêm tài liệu!')
      setForm({ doc_type: 'science', title: '', source_url: '', raw_content: '' })
      onAdded()
    } catch { toast.error('Thêm thất bại.') }
    finally { setLoading(false) }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
      <div className="text-xs font-semibold text-white/70 mb-2 flex items-center gap-2"><Plus size={14} /> Thêm tài liệu thủ công</div>
      <Field label="Loại tài liệu">
        <select className="w-full px-3 py-2.5 bg-gray-950 border min-h-[44px] border-gray-700 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-violet-500/50 transition-colors cursor-pointer" value={form.doc_type} onChange={e => setForm(p => ({ ...p, doc_type: e.target.value }))}>
          {EXT_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </Field>
      <Field label="Tiêu đề">
        <TextInput value={form.title} onChange={v => setForm(p => ({ ...p, title: v }))} placeholder="Tên tài liệu..." />
      </Field>
      <Field label="URL nguồn (tùy chọn)">
        <TextInput value={form.source_url} onChange={v => setForm(p => ({ ...p, source_url: v }))} placeholder="https://..." />
      </Field>
      <Field label="Nội dung (tùy chọn)">
        <TextInput multiline rows={3} value={form.raw_content} onChange={v => setForm(p => ({ ...p, raw_content: v }))} placeholder="Dán nội dung vào đây..." />
      </Field>
      <button type="submit" disabled={loading} className="flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white transition-colors">
        {loading ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Thêm
      </button>
    </form>
  )
}

// ─── Ext: Item Row ────────────────────────────────────────────────────────────

function ExtItemRow({ item, universeId, onDeleted }) {
  const [deleting, setDeleting] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const cfg = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.raw
  const typeCfg = EXT_TYPES.find(t => t.id === item.doc_type) ?? EXT_TYPES[0]

  async function doDelete() {
    setDeleting(true)
    try {
      await extLibraryApi.delete(universeId, item.id)
      toast.success('Đã xóa.')
      onDeleted()
    } catch { toast.error('Xóa thất bại.') }
    finally { setDeleting(false) }
  }

  return (
    <>
      <div className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 flex items-start gap-3 hover:bg-white/[0.05] transition-colors">
        <typeCfg.icon size={14} className={cn('mt-0.5 shrink-0', typeCfg.color)} />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-medium text-white/90 truncate">{item.title}</div>
          {item.source_url && (
            <a href={item.source_url} target="_blank" rel="noopener noreferrer"
              className="text-xs text-violet-400/60 hover:text-violet-400 truncate mt-0.5 block transition-colors"
              title={item.source_url}>
              {item.source_url}
            </a>
          )}
          <div className="flex flex-wrap gap-1 mt-1">
            <Badge color={cfg.color} bg={cfg.bg}>{cfg.label}</Badge>
            {item.priority && <Badge>{item.priority}</Badge>}
            {(item.tags ?? []).slice(0, 3).map(t => <Badge key={t}>#{t}</Badge>)}
          </div>
        </div>
        <Tooltip text="Xóa tài liệu này." position="left">
          <button onClick={() => setConfirmDel(true)} disabled={deleting} className="shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-white/20 hover:text-rose-400 hover:bg-white/5 transition-colors">
            {deleting ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
          </button>
        </Tooltip>
      </div>
      <AnimatePresence>
        {confirmDel && (
          <ConfirmModal
            title="Xóa tài liệu này?"
            message={`"${item.title}" sẽ bị xóa vĩnh viễn.`}
            onConfirm={doDelete}
            onCancel={() => setConfirmDel(false)}
          />
        )}
      </AnimatePresence>
    </>
  )
}

// ─── Ext: Type Panel ─────────────────────────────────────────────────────────

function ExtTypePanel({ universeId, type }) {
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [crawling, setCrawling] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [offset, setOffset] = useState(0)
  const LIMIT = 30

  const load = useCallback(async (off = 0) => {
    setLoading(true)
    try {
      const res = await extLibraryApi.list(universeId, { doc_type: type.id, limit: LIMIT, offset: off })
      setItems(off === 0 ? (res.data?.items ?? []) : (prev => [...prev, ...(res.data?.items ?? [])]))
      setTotal(res.data?.total ?? 0)
      setOffset(off)
    } catch { /* silent */ }
    finally { setLoading(false) }
  }, [universeId, type.id])

  useEffect(() => { load(0) }, [load])

  async function doCrawl() {
    setCrawling(true)
    try {
      await extLibraryApi.triggerCrawl(universeId, { doc_types: type.id })
      toast.success(`Đã bắt đầu crawl ${type.label}…`)
    } catch { toast.error('Crawl thất bại.') }
    finally { setCrawling(false) }
  }

  async function doProcess() {
    setProcessing(true)
    try {
      await extLibraryApi.triggerProcess(universeId)
      toast.success('Đã bắt đầu xử lý AI…')
    } catch { toast.error('Xử lý thất bại.') }
    finally { setProcessing(false) }
  }

  const filtered = search
    ? items.filter(i => i.title?.toLowerCase().includes(search.toLowerCase()))
    : items

  return (
    <div className="space-y-3">
      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <Tooltip text="Thu thập tài liệu tự động từ web cho loại tài liệu này." position="bottom">
          <button onClick={doCrawl} disabled={crawling} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs bg-white/[0.07] hover:bg-white/[0.12] disabled:opacity-50 text-white/80 transition-colors">
            {crawling ? <Loader2 size={12} className="animate-spin" /> : <Globe size={12} />} Crawl
          </button>
        </Tooltip>
        <Tooltip text="Dùng AI phân tích & cấu trúc hóa các tài liệu thô. Chạy nền, không chặn." position="bottom">
          <button onClick={doProcess} disabled={processing} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs bg-white/[0.07] hover:bg-white/[0.12] disabled:opacity-50 text-white/80 transition-colors">
            {processing ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />} AI Xử lý
          </button>
        </Tooltip>
        <Tooltip text="Làm mới danh sách tài liệu từ server." position="bottom">
          <button onClick={() => load(0)} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs bg-white/[0.07] hover:bg-white/[0.12] text-white/80 transition-colors">
            <RefreshCw size={12} /> Tải lại
          </button>
        </Tooltip>
        <Tooltip text="Thêm tài liệu thủ công bằng cách dán nội dung hoặc nhập URL." position="bottom">
          <button onClick={() => setShowAdd(p => !p)} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs bg-violet-600/30 hover:bg-violet-600/50 text-violet-300 transition-colors ml-auto">
            <Plus size={12} /> Thêm thủ công
          </button>
        </Tooltip>
      </div>

      {/* Add form */}
      <AnimatePresence>
        {showAdd && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <AddExtItemForm universeId={universeId} onAdded={() => { load(0); setShowAdd(false) }} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search */}
      <div className="relative">
        <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
        <input
          className="w-full pl-8 pr-3 py-2 min-h-[44px] rounded-lg border border-white/10 bg-white/[0.04] text-xs text-white/90 placeholder:text-white/30 outline-none focus:border-white/25"
          placeholder={`Tìm trong ${type.label}…`}
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Count */}
      <div className="text-xs text-white/30">{total} tài liệu{search ? ` (lọc: ${filtered.length})` : ''}</div>

      {/* List */}
      {loading && items.length === 0 ? (
        <div className="flex justify-center py-6"><Loader2 size={20} className="animate-spin text-white/30" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-8 text-white/25 text-xs">Chưa có tài liệu nào. Crawl hoặc thêm thủ công.</div>
      ) : (
        <div className="space-y-1.5">
          {filtered.map(item => (
            <ExtItemRow key={item.id} item={item} universeId={universeId} onDeleted={() => load(0)} />
          ))}
          {!search && offset + LIMIT < total && (
            <button onClick={() => load(offset + LIMIT)} className="w-full text-center text-xs text-white/30 hover:text-white/60 py-2 transition-colors">
              Tải thêm ({total - offset - LIMIT} còn lại)
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Int: Section Panel ───────────────────────────────────────────────────────

function IntSectionPanel({ universeId, section }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [formTitle, setFormTitle] = useState('')
  const [formDesc, setFormDesc] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)

  const loadFn = {
    chronicle:  () => intLibraryApi.listChronicle(universeId),
    characters: () => intLibraryApi.listCharacters(universeId),
    locations:  () => intLibraryApi.listLocations(universeId),
    artifacts:  () => intLibraryApi.listArtifacts(universeId),
    laws:       () => intLibraryApi.listLaws(universeId),
    mysteries:  () => intLibraryApi.listMysteries(universeId),
    community:  () => intLibraryApi.listCommunity(universeId),
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const fn = loadFn[section.id]
      if (!fn) return
      const res = await fn()
      // APIs return different shapes — normalize to array
      const data = res.data
      if (Array.isArray(data)) setItems(data)
      else if (data?.items) setItems(data.items)
      else if (data?.events) setItems(data.events)
      else if (data?.characters) setItems(data.characters)
      else if (data?.locations) setItems(data.locations)
      else if (data?.artifacts) setItems(data.artifacts)
      else if (data?.laws) setItems(data.laws)
      else if (data?.mysteries) setItems(data.mysteries)
      else if (data?.signals) setItems(data.signals)
      else setItems([])
    } catch { /* silent */ }
    finally { setLoading(false) }
  }, [universeId, section.id])

  useEffect(() => { load() }, [load])

  async function addItem() {
    if (!formTitle.trim()) return toast.error('Cần nhập tiêu đề/tên.')
    setSaving(true)
    const body = { title: formTitle, description: formDesc, name: formTitle }
    try {
      if (section.id === 'chronicle') await intLibraryApi.addChronicle(universeId, { ...body, event_type: 'world_event' })
      else if (section.id === 'locations') await intLibraryApi.addLocation(universeId, { ...body, name: formTitle })
      else if (section.id === 'artifacts') await intLibraryApi.addArtifact(universeId, { ...body, name: formTitle })
      else if (section.id === 'mysteries') await intLibraryApi.addMystery(universeId, { ...body, first_appeared_ep: 1 })
      toast.success('Đã thêm!')
      setFormTitle(''); setFormDesc(''); setShowForm(false)
      load()
    } catch { toast.error('Thêm thất bại.') }
    finally { setSaving(false) }
  }

  async function deleteItem(id) {
    try {
      if (section.id === 'chronicle') await intLibraryApi.deleteChronicle(universeId, id)
      else if (section.id === 'locations') await intLibraryApi.deleteLocation(universeId, id)
      else if (section.id === 'artifacts') await intLibraryApi.deleteArtifact(universeId, id)
      else if (section.id === 'mysteries') await intLibraryApi.deleteMystery(universeId, id)
      toast.success('Đã xóa.')
      load()
    } catch { toast.error('Xóa thất bại.') }
  }

  const getName = item => item.title ?? item.name ?? item.law ?? item.signal_type ?? item.law_text ?? item.signal_text ?? '(không có tên)'
  const getDesc = item => item.description ?? item.content ?? item.summary ?? item.significance ?? ''

  const filtered = search
    ? items.filter(i => getName(i).toLowerCase().includes(search.toLowerCase()))
    : items

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Tooltip text="Tải lại dữ liệu mới nhất từ server." position="bottom">
          <button onClick={load} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs bg-white/[0.07] hover:bg-white/[0.12] text-white/80 transition-colors">
            <RefreshCw size={12} /> Tải lại
          </button>
        </Tooltip>
        {!section.readonly && (
          <Tooltip text={`Thêm mục mới vào ${section.label}.`} position="bottom">
            <button onClick={() => setShowForm(p => !p)} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs bg-violet-600/30 hover:bg-violet-600/50 text-violet-300 transition-colors ml-auto">
              <Plus size={12} /> Thêm
            </button>
          </Tooltip>
        )}
        {section.readonly && <span className="text-xs text-white/25 ml-auto">Chỉ đọc — dữ liệu từ Universe</span>}
      </div>

      <AnimatePresence>
        {showForm && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            className="rounded-xl border border-white/10 bg-white/[0.04] p-3 space-y-3">
            <Field label="Tiêu đề / Tên">
              <TextInput value={formTitle} onChange={setFormTitle} placeholder="Nhập tên..." />
            </Field>
            <Field label="Mô tả (tùy chọn)">
              <TextInput multiline rows={2} value={formDesc} onChange={setFormDesc} placeholder="Mô tả ngắn..." />
            </Field>
            <button onClick={addItem} disabled={saving} className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white transition-colors">
              {saving ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Lưu
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative">
        <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
        <input
          className="w-full pl-8 pr-3 py-2 min-h-[44px] rounded-lg border border-white/10 bg-white/[0.04] text-xs text-white/90 placeholder:text-white/30 outline-none focus:border-white/25"
          placeholder={`Tìm trong ${section.label}…`}
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      <div className="text-xs text-white/30">{items.length} mục</div>

      {loading ? (
        <div className="flex justify-center py-6"><Loader2 size={20} className="animate-spin text-white/30" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-8 text-white/25 text-xs">Chưa có dữ liệu nào.</div>
      ) : (
        <div className="space-y-1.5">
          {filtered.map(item => (
            section.id === 'mysteries' ? (
              <MysteryRow key={item.id} mystery={item} universeId={universeId}
                onRefresh={load} onDelete={() => setConfirmDeleteId(item.id)} />
            ) :
            <div key={item.id} className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 flex items-start gap-3 hover:bg-white/[0.05] transition-colors">
              <section.icon size={14} className={cn('mt-0.5 shrink-0', section.color)} />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-white/90 truncate">{getName(item)}</div>
                {getDesc(item) && <div className="text-xs text-white/40 mt-0.5 line-clamp-2">{getDesc(item)}</div>}
              </div>
              {!section.readonly && (
                <Tooltip text="Xóa mục này." position="left">
                  <button onClick={() => setConfirmDeleteId(item.id)} className="shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-white/20 hover:text-rose-400 hover:bg-white/5 transition-colors">
                    <Trash2 size={12} />
                  </button>
                </Tooltip>
              )}
            </div>
          ))}
        </div>
      )}
      <AnimatePresence>
        {confirmDeleteId != null && (
          <ConfirmModal
            title="Xóa mục này?"
            message="Mục sẽ bị xóa vĩnh viễn khỏi thư viện."
            onConfirm={() => { deleteItem(confirmDeleteId); setConfirmDeleteId(null) }}
            onCancel={() => setConfirmDeleteId(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Bí Ẩn Chưa Giải — hàng mở rộng ──────────────────────────────────────────
// Backend đã có sẵn "thêm manh mối" và "đánh dấu đã giải" ngay từ đầu, nhưng
// giao diện chỉ liệt kê được tên bí ẩn nên hai thao tác đó không dùng được.
function MysteryRow({ mystery, universeId, onRefresh, onDelete }) {
  const [open, setOpen]       = useState(false)
  const [clueEp, setClueEp]   = useState('')
  const [clueText, setClue]   = useState('')
  const [saving, setSaving]   = useState(false)
  const [solveEp, setSolveEp] = useState('')
  const [solveText, setSolve] = useState('')
  const [solving, setSolving] = useState(false)

  const solved = mystery.status === 'solved'
  const clues  = Array.isArray(mystery.clues) ? mystery.clues.filter(c => c && typeof c === 'object') : []

  async function addClue() {
    const ep = Number(clueEp)
    if (!clueText.trim()) return toast.error('Cần nhập nội dung manh mối.')
    if (!Number.isInteger(ep) || ep < 1) return toast.error('Tập phải là số nguyên ≥ 1.')
    setSaving(true)
    try {
      await intLibraryApi.addMysteryClue(universeId, mystery.id, { ep, clue: clueText.trim() })
      toast.success('Đã thêm manh mối!')
      setClue(''); setClueEp('')
      onRefresh()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Thêm manh mối thất bại.')
    } finally { setSaving(false) }
  }

  async function doSolve() {
    const ep = Number(solveEp)
    if (!solveText.trim()) return toast.error('Cần nhập lời giải.')
    if (!Number.isInteger(ep) || ep < 1) return toast.error('Tập tiết lộ phải là số nguyên ≥ 1.')
    setSolving(true)
    try {
      await intLibraryApi.solveMystery(universeId, mystery.id, { revealed_ep: ep, resolution: solveText.trim() })
      toast.success('Đã đánh dấu bí ẩn được giải!')
      setSolve(''); setSolveEp('')
      onRefresh()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Đánh dấu thất bại.')
    } finally { setSolving(false) }
  }

  return (
    <div className="rounded-lg border border-white/[0.07] bg-white/[0.03] overflow-hidden">
      <div className="flex items-start gap-3 px-3 py-2.5">
        <HelpCircle size={14} className={cn('mt-0.5 shrink-0', solved ? 'text-green-400' : 'text-cyan-400')} />
        <button onClick={() => setOpen(p => !p)} className="flex-1 min-w-0 text-left">
          <div className="text-xs font-medium text-white/90 break-words">{mystery.title ?? '(không có tên)'}</div>
          <div className="text-[10px] text-white/35 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>{clues.length} manh mối</span>
            {mystery.first_appeared_ep ? <span>· Xuất hiện tập {mystery.first_appeared_ep}</span> : null}
            {typeof mystery.tension_level === 'number' ? <span>· Căng thẳng {mystery.tension_level}/10</span> : null}
            {solved
              ? <span className="text-green-400">· Đã giải ở tập {mystery.revealed_ep ?? '?'}</span>
              : <span className="text-amber-400">· Chưa giải</span>}
          </div>
        </button>
        <button onClick={() => setOpen(p => !p)}
          className="shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-white/25 hover:text-white/70 hover:bg-white/5 transition-colors">
          <ChevronDown size={13} className={cn('transition-transform', open && 'rotate-180')} />
        </button>
        <Tooltip text="Xóa bí ẩn này." position="left">
          <button onClick={onDelete}
            className="shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-white/20 hover:text-rose-400 hover:bg-white/5 transition-colors">
            <Trash2 size={12} />
          </button>
        </Tooltip>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden">
            <div className="px-3 pb-3 pt-1 space-y-3 border-t border-white/[0.05]">
              {mystery.description && (
                <p className="text-[11px] text-white/50 leading-relaxed break-words whitespace-pre-wrap">{mystery.description}</p>
              )}

              {/* Manh mối đã gieo */}
              <div className="space-y-1.5">
                <div className="text-[10px] text-white/40 font-medium">Manh mối đã gieo</div>
                {clues.length === 0
                  ? <div className="text-[10px] text-white/25">Chưa có manh mối nào.</div>
                  : (
                    <ul className="space-y-1">
                      {clues.map((c, i) => (
                        <li key={i} className="text-[11px] text-white/60 break-words">
                          <span className="text-cyan-400/70">Tập {c.ep ?? '?'}:</span> {c.clue ?? ''}
                        </li>
                      ))}
                    </ul>
                  )}
              </div>

              {!solved && (
                <>
                  {/* Thêm manh mối */}
                  <div className="grid grid-cols-1 sm:grid-cols-[90px_1fr_auto] gap-2">
                    <input type="number" min={1} className={INPUT_LG + ' text-xs'} placeholder="Tập"
                      value={clueEp} onChange={e => setClueEp(e.target.value)} />
                    <input className={INPUT_LG + ' text-xs'} placeholder="Manh mối gieo ở tập này…"
                      value={clueText} onChange={e => setClue(e.target.value)} />
                    <button onClick={addClue} disabled={saving}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs bg-cyan-600/25 hover:bg-cyan-600/45 disabled:opacity-40 text-cyan-200 transition-colors min-h-[40px]">
                      {saving ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />} Thêm
                    </button>
                  </div>

                  {/* Đánh dấu đã giải */}
                  <div className="pt-2 border-t border-white/[0.05] space-y-2">
                    <div className="text-[10px] text-white/40 font-medium">Đánh dấu đã giải</div>
                    <div className="grid grid-cols-1 sm:grid-cols-[90px_1fr_auto] gap-2">
                      <input type="number" min={1} className={INPUT_LG + ' text-xs'} placeholder="Tập"
                        value={solveEp} onChange={e => setSolveEp(e.target.value)} />
                      <input className={INPUT_LG + ' text-xs'} placeholder="Lời giải là gì…"
                        value={solveText} onChange={e => setSolve(e.target.value)} />
                      <button onClick={doSolve} disabled={solving}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs bg-green-600/25 hover:bg-green-600/45 disabled:opacity-40 text-green-200 transition-colors min-h-[40px]">
                        {solving ? <Loader2 size={11} className="animate-spin" /> : <CheckCircle2 size={11} />} Đã giải
                      </button>
                    </div>
                  </div>
                </>
              )}

              {solved && mystery.resolution && (
                <div className="rounded-lg border border-green-500/25 bg-green-500/[0.07] px-3 py-2">
                  <div className="text-[10px] text-green-300/70 mb-0.5">Lời giải (tập {mystery.revealed_ep ?? '?'})</div>
                  <div className="text-[11px] text-white/70 break-words whitespace-pre-wrap">{mystery.resolution}</div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function LibraryPage() {
  const [universes, setUniverses] = useState([])
  const [universeId, setUniverseId] = useState('')
  const [mainTab, setMainTab] = useState('ext')  // 'ext' | 'int'
  const [extType, setExtType] = useState('science')
  const [intSection, setIntSection] = useState('chronicle')
  const [extStats, setExtStats] = useState(null)
  const [intStats, setIntStats] = useState(null)
  const [statsLoading, setStatsLoading] = useState(false)
  const [reindexing, setReindexing] = useState(false)

  // Load universes
  useEffect(() => {
    universeApi.listUniverses({ status: 'active' }).then(res => {
      const list = res.data?.universes ?? res.data ?? []
      setUniverses(list)
      if (list.length > 0 && !universeId) setUniverseId(String(list[0].id))
    }).catch(() => {})
  }, [])

  // Load stats when universe changes
  useEffect(() => {
    if (!universeId) return
    setStatsLoading(true)
    Promise.all([
      extLibraryApi.stats(universeId).then(r => setExtStats(r.data)).catch(() => {}),
      intLibraryApi.stats(universeId).then(r => setIntStats(r.data)).catch(() => {}),
    ]).finally(() => setStatsLoading(false))
  }, [universeId])

  const selectedExtType = EXT_TYPES.find(t => t.id === extType) ?? EXT_TYPES[0]
  const selectedIntSection = INT_SECTIONS.find(s => s.id === intSection) ?? INT_SECTIONS[0]

  async function doReindex() {
    setReindexing(true)
    try {
      await intLibraryApi.reindex(universeId)
      toast.success('Đã gửi lệnh reindex ChromaDB cho Kho Nội Bộ!')
    } catch { toast.error('Reindex thất bại.') }
    finally { setReindexing(false) }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex-shrink-0 px-4 sm:px-6 pt-4 sm:pt-6 pb-3 sm:pb-4 border-b border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2">
              <Library size={18} className="sm:size-[22px] text-violet-400" />
              Thư Viện 2 Kho
            </h1>
            <p className="text-xs text-white/40 mt-1">KHO NỘI BỘ · KHO TƯ LIỆU THỰC TẾ</p>
          </div>

          {/* Universe selector */}
          {universes.length > 0 && (
            <Tooltip text="Chọn Universe để xem và quản lý thư viện tương ứng." position="bottom">
              <select
                className="w-full sm:w-auto sm:min-w-[200px] px-3 py-2 min-h-[44px] bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 focus:outline-none focus:border-violet-500/50 transition-colors cursor-pointer"
                value={universeId}
                onChange={e => setUniverseId(e.target.value)}
              >
                {universes.map(u => (
                  <option key={u.id} value={u.id}>{u.name ?? u.title ?? `Universe #${u.id}`}</option>
                ))}
              </select>
            </Tooltip>
          )}
        </div>
      </div>

      {!universeId ? (
        <div className="flex-1 flex items-center justify-center text-white/25 text-sm">
          <div className="text-center space-y-3">
            <Database size={40} className="mx-auto opacity-20" />
            <div>Chưa có Universe nào. Tạo Universe trước.</div>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-auto px-4 sm:px-6 py-4 space-y-3">

          {/* Stats bar */}
          {!statsLoading && mainTab === 'ext' && extStats && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {EXT_TYPES.map(t => (
                <Tooltip key={t.id} text={t.tooltip} position="bottom" className="w-full h-full">
                  <StatCard icon={t.icon} label={t.label}
                    value={extStats.counts?.[t.id]?.total ?? 0}
                    color={t.color} />
                </Tooltip>
              ))}
            </div>
          )}
          {!statsLoading && mainTab === 'ext' && extStats?.pending_ai_processing > 0 && (
            <div className="flex items-start gap-2 text-xs text-amber-400/80 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
              <Zap size={12} className="shrink-0 mt-0.5" />
              <span className="min-w-0 break-words">{extStats.pending_ai_processing} tài liệu thô chờ AI xử lý — nhấn <strong className="font-semibold">"AI Xử lý"</strong> để phân tích.</span>
            </div>
          )}
          {!statsLoading && mainTab === 'int' && intStats && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2">
              {INT_SECTIONS.map(s => (
                <Tooltip key={s.id} text={s.tooltip} position="bottom" className="w-full h-full">
                  <StatCard icon={s.icon} label={s.label}
                    value={intStats.counts?.[s.statKey]?.total ?? 0}
                    color={s.color} />
                </Tooltip>
              ))}
            </div>
          )}

          {/* Main tab switcher */}
          <div className="flex gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 w-fit max-w-full overflow-x-auto">
            {[
              { id: 'ext', label: 'Kho Tư Liệu Thực Tế', icon: Globe, tooltip: 'Tài liệu thu thập từ bên ngoài: khoa học, đối thủ, trend, hình ảnh, âm thanh, tâm lý.' },
              { id: 'int', label: 'Kho Nội Bộ', icon: BookOpen, tooltip: 'Lore nội bộ Universe: biên niên sử, nhân vật, địa điểm, vật phẩm, luật lệ, bí ẩn, ký ức cộng đồng.' },
            ].map(tab => {
              const Icon = tab.icon
              const active = mainTab === tab.id
              return (
                <Tooltip key={tab.id} text={tab.tooltip} position="bottom">
                  <button onClick={() => setMainTab(tab.id)}
                    className={cn('flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all shrink-0 whitespace-nowrap',
                      active ? 'bg-violet-600 text-white shadow-lg' : 'text-white/50 hover:text-white/80')}>
                    <Icon size={14} /> {tab.label}
                  </button>
                </Tooltip>
              )
            })}
          </div>

          {/* Ext Library */}
          {mainTab === 'ext' && (
            <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-2">
              {/* Type sidebar */}
              <div className="space-y-1">
                {EXT_TYPES.map(t => {
                  const Icon = t.icon
                  const active = extType === t.id
                  return (
                    <Tooltip key={t.id} text={t.tooltip} position="right" maxWidth={200}>
                      <button onClick={() => setExtType(t.id)}
                        className={cn('w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all',
                          active ? cn('bg-white/[0.1]', t.border, 'border') : 'text-white/50 hover:text-white/80 hover:bg-white/[0.04]')}>
                        <Icon size={14} className={cn('shrink-0', active ? t.color : '')} />
                        <span className={cn('min-w-0 truncate', active ? 'text-white/90' : '')}>{t.label}</span>
                      </button>
                    </Tooltip>
                  )
                })}
              </div>
              {/* Content */}
              <div className="min-w-0">
                <AnimatePresence mode="wait">
                  <motion.div key={extType} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.15 }}>
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
                      <div className={cn('flex items-center gap-2 text-sm font-semibold min-w-0', selectedExtType.color)}>
                        <selectedExtType.icon size={16} className="shrink-0" /> <span className="min-w-0 truncate">{selectedExtType.label}</span>
                      </div>
                      <ExtTypePanel universeId={universeId} type={selectedExtType} />
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          )}

          {/* Int Library */}
          {mainTab === 'int' && (
            <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-2">
              {/* Section sidebar */}
              <div className="space-y-1">
                {INT_SECTIONS.map(s => {
                  const Icon = s.icon
                  const active = intSection === s.id
                  return (
                    <Tooltip key={s.id} text={s.tooltip} position="right" maxWidth={200}>
                      <button onClick={() => setIntSection(s.id)}
                        className={cn('w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all',
                          active ? 'bg-white/[0.1] border border-white/15' : 'text-white/50 hover:text-white/80 hover:bg-white/[0.04]')}>
                        <Icon size={14} className={active ? s.color : ''} />
                        <span className={cn('min-w-0 truncate', active ? 'text-white/90' : '')}>{s.label}</span>
                        {s.readonly && <span className="ml-auto shrink-0 text-xs text-white/20">Chỉ đọc</span>}
                      </button>
                    </Tooltip>
                  )
                })}
              </div>
              {/* Content */}
              <div className="min-w-0">
                <AnimatePresence mode="wait">
                  <motion.div key={intSection} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.15 }}>
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className={cn('flex items-center gap-2 text-sm font-semibold min-w-0', selectedIntSection.color)}>
                          <selectedIntSection.icon size={16} className="shrink-0" /> <span className="min-w-0 truncate">{selectedIntSection.label}</span>
                        </div>
                        <Tooltip text="Xây lại toàn bộ ChromaDB vector index cho Kho Nội Bộ. Dùng khi dữ liệu bị lệch hoặc sau khi import hàng loạt." position="left" maxWidth={240} className="shrink-0">
                          <button onClick={doReindex} disabled={reindexing} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs bg-white/[0.05] hover:bg-white/[0.10] disabled:opacity-40 text-white/40 hover:text-white/70 transition-colors border border-white/[0.06] whitespace-nowrap">
                            {reindexing ? <Loader2 size={11} className="animate-spin" /> : <RotateCcw size={11} />} Reindex
                          </button>
                        </Tooltip>
                      </div>
                      <IntSectionPanel universeId={universeId} section={selectedIntSection} />
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          )}

        </div>
      )}
    </div>
  )
}



