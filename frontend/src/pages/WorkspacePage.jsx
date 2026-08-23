import { useState, useEffect, useRef } from 'react'
import { MessageSquare, LayoutGrid, Globe, ChevronDown, Sparkles, Info } from 'lucide-react'
import ChatInterface from '@/components/Chat/ChatInterface'
import KanbanBoard from '@/components/Kanban/KanbanBoard'
import { cn } from '@/lib/utils'
import { universeApi } from '@/lib/api'
import { Tooltip } from '@/components/Tooltip'

// ── Tooltip ──────────────────────────────────────────────────────────────────

const TABS = [
  {
    id: 'chat',
    label: 'AI Agent',
    icon: MessageSquare,
    tooltip: 'Chat trực tiếp với AI — lên ý tưởng, viết kịch bản, tìm trend, quản lý Kanban bằng ngôn ngữ tự nhiên. AI có quyền đọc và ghi dữ liệu thật vào hệ thống.',
  },
  {
    id: 'kanban',
    label: 'Kanban Board',
    icon: LayoutGrid,
    tooltip: 'Xem và kéo thả các kịch bản theo trạng thái sản xuất — Ý tưởng → Đang tạo AI → Hoàn thiện → Đã đăng.',
  },
]

const STAGE_COLORS = {
  khai_sinh:  'text-blue-400 bg-blue-500/10 border-blue-500/30',
  tang_truong:'text-green-400 bg-green-500/10 border-green-500/30',
  dinh_cao:   'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
  suy_tan:    'text-orange-400 bg-orange-500/10 border-orange-500/30',
  tan_cuoc:   'text-red-400 bg-red-500/10 border-red-500/30',
}

const STAGE_LABELS = {
  khai_sinh:  'Khai Sinh',
  tang_truong:'Tăng Trưởng',
  dinh_cao:   'Đỉnh Cao',
  suy_tan:    'Suy Tàn',
  tan_cuoc:   'Tàn Cuộc',
}

export default function WorkspacePage() {
  const [tab, setTab] = useState('chat')
  const [universes, setUniverses] = useState([])
  const [selectedUniverse, setSelectedUniverse] = useState(null) // null = all system
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const dropdownRef = useRef(null)

  // Load universe list
  useEffect(() => {
    universeApi.listUniverses({ limit: 50 })
      .then(r => {
        const list = r.data?.items || r.data || []
        setUniverses(Array.isArray(list) ? list : [])
      })
      .catch(() => {})
  }, [])

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  return (
    <div className="flex flex-col h-full">
      {/* ── Header ── */}
      <div
        className="hidden md:flex items-center gap-3 px-4 sm:px-6 py-3 border-b flex-shrink-0"
        style={{ borderColor: 'var(--border)', background: 'var(--bg-secondary)' }}
      >
        <div className="w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center flex-shrink-0">
          <LayoutGrid size={18} className="text-violet-400" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-white leading-tight">Workspace</h1>
          <p className="text-xs text-gray-500">Không gian làm việc — Chat, kịch bản và ý tưởng</p>
        </div>
      </div>

      {/* ── Top bar ───────────────────────────────────────────── */}
      <div
        className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2 sm:py-2.5 border-b flex-shrink-0"
        style={{ borderColor: 'var(--border)', background: 'var(--bg-secondary)' }}
      >
        {/* Left: Tab switcher */}
        <div className="flex items-center gap-1 p-0.5 rounded-xl flex-1 sm:flex-none min-w-0" style={{ background: 'var(--bg-card)' }}>
          {TABS.map(({ id, label, icon: Icon, tooltip }) => (
            <Tooltip key={id} text={tooltip} maxWidth={300}>
              <button
                onClick={() => setTab(id)}
                className={cn(
                  'flex flex-1 sm:flex-none min-w-0 items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-all select-none whitespace-nowrap',
                  tab === id
                    ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-md shadow-violet-600/30'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                )}
              >
                <Icon size={13} className="flex-shrink-0" />
                <span className="truncate min-w-0">{label}</span>
              </button>
            </Tooltip>
          ))}
        </div>

        {/* Center: Current tab label */}
        <div className="hidden md:flex items-center gap-2">
          {tab === 'chat' && (
            <div className="flex items-center gap-1.5 text-xs text-gray-400">
              <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
              <span>AI Online</span>
            </div>
          )}
        </div>

        {/* Right: Universe context selector */}
        <div className="relative flex-shrink-0" ref={dropdownRef}>
          <Tooltip
            text={
              selectedUniverse
                ? `AI đang tập trung vào vũ trụ "${selectedUniverse.name}". Click để đổi hoặc hủy chọn.`
                : 'Chọn vũ trụ để AI hiểu bối cảnh, nhân vật và luật lệ khi viết kịch bản. Mặc định là toàn hệ thống.'
            }
            position="bottom"
            maxWidth={280}
          >
            <button
              onClick={() => setDropdownOpen(v => !v)}
              className={cn(
                'flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 rounded-xl text-xs min-h-[40px] sm:min-h-[44px] font-medium transition-all border select-none',
                selectedUniverse
                  ? 'text-violet-300 bg-violet-500/10 border-violet-500/40 hover:bg-violet-500/15'
                  : 'text-gray-400 border-transparent hover:border-gray-700 hover:text-white hover:bg-gray-800'
              )}
            >
              <Globe size={13} className={cn('flex-shrink-0', selectedUniverse ? 'text-violet-400' : 'text-gray-500')} />
              <span className="hidden md:inline max-w-[140px] truncate">
                {selectedUniverse ? selectedUniverse.name : 'Toàn bộ hệ thống'}
              </span>
              <ChevronDown size={11} className={cn('transition-transform duration-200 flex-shrink-0', dropdownOpen && 'rotate-180')} />
            </button>
          </Tooltip>

          {/* Dropdown */}
          {dropdownOpen && (
            <div
              className="absolute right-0 top-full mt-2 z-50 w-[min(300px,calc(100vw-1.5rem))] sm:w-auto sm:min-w-[240px] rounded-2xl border shadow-2xl overflow-hidden"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}
            >
              {/* Header */}
              <div className="px-3 pt-3 pb-2 border-b" style={{ borderColor: 'var(--border)' }}>
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Info size={10} />
                  Bối cảnh AI — Chọn vũ trụ
                </p>
                <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">
                  AI sẽ ưu tiên thông tin vũ trụ này khi tạo nội dung
                </p>
              </div>

              <div className="p-1.5 max-h-64 overflow-y-auto">
                {/* All system option */}
                <button
                  onClick={() => { setSelectedUniverse(null); setDropdownOpen(false) }}
                  className={cn(
                    'w-full text-left px-3 py-2.5 min-h-[40px] rounded-xl text-xs transition-all flex items-center gap-2.5 mb-1',
                    !selectedUniverse
                      ? 'text-violet-300 bg-violet-500/10 border border-violet-500/20'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800 border border-transparent'
                  )}
                >
                  <Globe size={13} className={!selectedUniverse ? 'text-violet-400' : 'text-gray-500'} />
                  <div>
                    <p className="font-medium">Toàn bộ hệ thống</p>
                    <p className="text-xs opacity-70 mt-0.5">AI không bị giới hạn vũ trụ nào</p>
                  </div>
                  {!selectedUniverse && <Sparkles size={11} className="ml-auto text-violet-400 flex-shrink-0" />}
                </button>

                {universes.length > 0 && (
                  <div className="border-t mb-1" style={{ borderColor: 'var(--border)' }} />
                )}

                {universes.map(u => {
                  const stage = u.macro_arc_stage || 'khai_sinh'
                  const stageColor = STAGE_COLORS[stage] || STAGE_COLORS.khai_sinh
                  const isSelected = selectedUniverse?.id === u.id
                  return (
                    <button
                      key={u.id}
                      onClick={() => { setSelectedUniverse(u); setDropdownOpen(false) }}
                      className={cn(
                        'w-full text-left px-3 py-2.5 min-h-[40px] rounded-xl text-xs transition-all flex items-center gap-2.5 mb-0.5',
                        isSelected
                          ? 'text-violet-300 bg-violet-500/10 border border-violet-500/20'
                          : 'text-gray-400 hover:text-white hover:bg-gray-800 border border-transparent'
                      )}
                    >
                      <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center flex-shrink-0 text-[10px] text-white font-bold">
                        {u.name.charAt(0)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{u.name}</p>
                        {u.genre && <p className="text-[10px] opacity-60 truncate mt-0.5">{u.genre}</p>}
                      </div>
                      <span className={cn('text-[10px] px-1.5 py-0.5 rounded-md border flex-shrink-0', stageColor)}>
                        {STAGE_LABELS[stage] || stage}
                      </span>
                    </button>
                  )
                })}

                {universes.length === 0 && (
                  <p className="text-center text-[11px] text-gray-500 py-4">
                    Chưa có vũ trụ nào. Tạo vũ trụ tại trang Vũ Trụ.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Content area ─────────────────────────────────────── */}
      <div className="flex-1 overflow-hidden">
        {tab === 'chat'   && <ChatInterface selectedUniverse={selectedUniverse} />}
        {tab === 'kanban' && <KanbanBoard />}
      </div>
    </div>
  )
}

