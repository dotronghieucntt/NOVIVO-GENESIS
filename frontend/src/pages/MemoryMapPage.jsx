/**
 * MemoryMapPage — Bản Đồ Ký Ức
 *
 * Hiển thị đồ thị các sự kiện đã diễn ra trong từng tập của 1 Vũ trụ,
 * cùng các liên kết giữa chúng (nhân quả, nối tiếp, hé lộ, mâu thuẫn...).
 *
 * Mỗi khi 1 ý tưởng trong Hồ Tổng Hợp được DUYỆT (selected), hệ thống tự trích xuất
 * sự kiện vào đây. Các tập sau tham chiếu ký ức để không mâu thuẫn + sáng tạo tiếp.
 *
 * Layout:
 *  - Header: chọn vũ trụ + reload + AI relink + thêm sự kiện thủ công
 *  - Cột trái: đồ thị SVG (node theo cột tập, cạnh nối)
 *  - Cột phải: chi tiết node đang chọn + panel thêm/sửa
 */

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Network, RefreshCw, Loader2, Sparkles, Plus, Trash2, Edit2, X,
  Brain, Link2, Film, Users, MapPin, Package, AlertTriangle, Zap, Info,
} from 'lucide-react'
import { memoryMapApi, universeApi } from '@/lib/api'
import toast from 'react-hot-toast'
import { asArray } from '@/lib/normalize'
import { INPUT, INPUT_LG, TEXTAREA, SELECT, BTN_PRIMARY, BTN_GHOST, BTN_AMBER, ICON_BTN, LABEL, CARD, cn } from '@/lib/uiTokens'

// Màu cho các loại quan hệ
const RELATION_COLOR = {
  causes: '#f87171',      // đỏ
  continues: '#60a5fa',   // xanh dương
  reveals: '#fbbf24',     // vàng
  contradicts: '#f472b6', // hồng
  parallels: '#34d399',   // xanh lá
  resolves: '#a78bfa',    // tím
  escalates: '#fb923c',   // cam
}
const RELATION_LABEL = {
  causes: '→ gây ra', continues: '↪ nối tiếp', reveals: '💡 làm lộ',
  contradicts: '⚡ mâu thuẫn', parallels: '≡ song song',
  resolves: '✓ giải quyết', escalates: '⬆ leo thang',
}

// Màu node theo độ quan trọng
function nodeColor(importance = 5) {
  if (importance >= 8) return '#ef4444' // đỏ — thay đổi lớn
  if (importance >= 6) return '#f59e0b' // cam
  if (importance >= 4) return '#8b5cf6' // tím
  return '#3b82f6' // xanh dương
}

const EVENT_TYPE_LABEL = {
  episode_event: 'Sự kiện tập',
  world_event: 'Sự kiện thế giới',
  background: 'Lịch sử nền',
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function MemoryMapPage() {
  const [universes, setUniverses] = useState([])
  const [universeId, setUniverseId] = useState(null)
  const [map, setMap] = useState({ nodes: [], edges: [], stats: {} })
  const [loading, setLoading] = useState(false)
  const [relinking, setRelinking] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  const [editing, setEditing] = useState(null) // null | 'new' | node object
  const [linkMode, setLinkMode] = useState(null) // null | { from_id }
  const svgRef = useRef(null)

  // Load universes
  useEffect(() => {
    universeApi.listUniverses().then(r => {
      const list = r.data || []
      setUniverses(list)
      if (list.length > 0) setUniverseId(list[0].id)
    }).catch(() => {})
  }, [])

  const loadMap = useCallback(() => {
    if (!universeId) return
    setLoading(true)
    memoryMapApi.getMap(universeId).then(r => {
      setMap(r.data || { nodes: [], edges: [], stats: {} })
    }).catch(() => toast.error('Không tải được bản đồ ký ức'))
    .finally(() => setLoading(false))
  }, [universeId])

  useEffect(() => { loadMap() }, [loadMap])

  // Layout: nhóm node theo episode_number thành các cột
  const layout = useMemo(() => computeLayout(map.nodes), [map.nodes])
  const selectedNode = map.nodes.find(n => n.id === selectedId) || null

  // ── Actions
  const handleRelink = async () => {
    if (!universeId) return
    setRelinking(true)
    try {
      const r = await memoryMapApi.relink(universeId)
      toast.success(`AI đã phát hiện ${r.data?.edges ?? 0} liên kết`)
      loadMap()
    } catch {
      toast.error('AI phát hiện liên kết thất bại')
    } finally { setRelinking(false) }
  }

  const handleDelete = async (id) => {
    if (!universeId || !id) return
    if (!confirm('Xoá sự kiện này khỏi bản đồ ký ức?')) return
    try {
      await memoryMapApi.deleteEvent(universeId, id)
      toast.success('Đã xoá sự kiện')
      setSelectedId(null)
      loadMap()
    } catch { toast.error('Xoá thất bại') }
  }

  const handleSaveEvent = async (form) => {
    try {
      if (form.id) {
        await memoryMapApi.updateEvent(universeId, form.id, form)
        toast.success('Đã cập nhật sự kiện')
      } else {
        await memoryMapApi.addEvent(universeId, form)
        toast.success('Đã thêm sự kiện')
      }
      setEditing(null)
      loadMap()
    } catch { toast.error('Lưu thất bại') }
  }

  // Click vào node: nếu đang ở linkMode → tạo cạnh, ngược lại chọn node
  const onNodeClick = (node) => {
    if (linkMode && linkMode.from_id !== node.id) {
      memoryMapApi.addLink(universeId, {
        from_id: linkMode.from_id, to_id: node.id,
        relation: linkMode.relation, note: '',
      }).then(() => {
        toast.success('Đã thêm liên kết')
        setLinkMode(null)
        loadMap()
      }).catch(() => toast.error('Thêm liên kết thất bại'))
      return
    }
    setSelectedId(node.id)
  }

  return (
    <div className="flex flex-col h-full bg-gray-950 text-white overflow-hidden">
      <div className="px-4 sm:px-6 py-4 overflow-y-auto flex-1">
        {/* Header */}
        <div className="mb-4 sm:mb-5 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-violet-500/15 flex items-center justify-center shrink-0">
              <Network size={22} className="text-violet-400" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold truncate">Bản Đồ Ký Ức</h1>
              <p className="text-xs text-gray-500 mobile-hide">Sự kiện đã diễn ra & liên kết giữa các tập</p>
            </div>
          </div>
          <div className="flex-1" />
          <select
            className={cn(SELECT, 'max-w-full sm:max-w-[220px] shrink-0')}
            value={universeId || ''}
            onChange={e => { setUniverseId(Number(e.target.value)); setSelectedId(null) }}
          >
            {universes.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <button className={cn(BTN_GHOST, 'shrink-0 whitespace-nowrap')} onClick={loadMap} disabled={loading || !universeId}>
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Tải lại
          </button>
          <button className={cn(BTN_AMBER, 'shrink-0 whitespace-nowrap')} onClick={handleRelink} disabled={relinking || !universeId || map.nodes.length < 2}>
            {relinking ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            AI phát hiện liên kết
          </button>
          <button className={cn(BTN_PRIMARY, 'shrink-0 whitespace-nowrap')} onClick={() => setEditing('new')} disabled={!universeId}>
            <Plus size={16} /> Thêm sự kiện
          </button>
        </div>

        {/* Stats row */}
        <StatsRow stats={map.stats} />

        {/* Link-mode banner */}
        <AnimatePresence>
          {linkMode && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
              className="mb-3 overflow-hidden">
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-3 text-sm">
                <Link2 size={16} className="text-amber-400 shrink-0" />
                <span className="text-amber-200">
                  Chọn node đích để tạo liên kết <b>{RELATION_LABEL[linkMode.relation]}</b> từ <b>#{linkMode.from_id}</b>
                </span>
                <button className="ml-auto shrink-0 whitespace-nowrap min-h-10 min-w-10 px-2 flex items-center justify-center text-xs text-amber-300 hover:text-white" onClick={() => setLinkMode(null)}>Huỷ</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main grid: graph + detail */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-4">
          {/* Graph */}
          <div className={CARD}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold flex items-center gap-2 shrink-0">
                <Network size={16} className="text-violet-400 shrink-0" /> Đồ thị ký ức
              </h2>
              <span className="text-xs text-gray-500">{map.nodes.length} sự kiện · {map.edges.length} liên kết</span>
            </div>
            {loading ? (
              <div className="h-[480px] flex items-center justify-center text-gray-500">
                <Loader2 className="animate-spin" />
              </div>
            ) : map.nodes.length === 0 ? (
              <EmptyState universeId={universeId} />
            ) : (
              <GraphView
                svgRef={svgRef}
                layout={layout}
                edges={map.edges}
                nodes={map.nodes}
                selectedId={selectedId}
                onNodeClick={onNodeClick}
              />
            )}
            {/* Legend */}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-gray-400">
              {Object.entries(RELATION_LABEL).map(([k, v]) => (
                <span key={k} className="flex items-center gap-1.5">
                  <span className="w-4 h-0.5 rounded" style={{ background: RELATION_COLOR[k] }} />
                  {v}
                </span>
              ))}
            </div>
          </div>

          {/* Detail panel */}
          <div className={CARD}>
            {selectedNode ? (
              <NodeDetail
                node={selectedNode}
                nodes={map.nodes}
                onEdit={() => setEditing(selectedNode)}
                onDelete={() => handleDelete(selectedNode.id)}
                onStartLink={(relation) => setLinkMode({ from_id: selectedNode.id, relation })}
                onSelectLinked={(id) => setSelectedId(id)}
              />
            ) : (
              <div className="text-center text-gray-500 py-12">
                <Info size={28} className="mx-auto mb-2 opacity-40" />
                <p className="text-sm">Chọn 1 sự kiện để xem chi tiết</p>
                <p className="text-xs mt-1 opacity-60">Hoặc duyệt ý tưởng trong Hồ Tổng Hợp để tự trích xuất ký ức</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit / create modal */}
      <AnimatePresence>
        {editing && (
          <EventModal
            node={editing === 'new' ? null : editing}
            onClose={() => setEditing(null)}
            onSave={handleSaveEvent}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Layout: xếp node theo cột tập ────────────────────────────────────────────

function computeLayout(nodes) {
  // Nhóm theo episode_number (null → "Trước T1")
  const groups = {}
  for (const n of nodes) {
    const key = n.episode_number == null ? 'pre' : n.episode_number
    if (!groups[key]) groups[key] = []
    groups[key].push(n)
  }
  const colKeys = Object.keys(groups).map(k => k === 'pre' ? -1 : Number(k)).sort((a, b) => a - b)

  const COL_W = 200
  const ROW_H = 110
  const PAD = 60
  const positions = {} // id -> {x, y}
  const columns = [] // [{key, label, x}]
  let maxY = 0
  colKeys.forEach((k, ci) => {
    const x = PAD + ci * COL_W
    const label = k === -1 ? 'Trước T1' : `Tập ${k}`
    columns.push({ key: k, label, x })
    const groupNodes = groups[k === -1 ? 'pre' : String(k)]
    groupNodes.forEach((n, ri) => {
      const y = PAD + ri * ROW_H
      positions[n.id] = { x, y }
      if (y > maxY) maxY = y
    })
  })
  const width = PAD * 2 + Math.max(0, colKeys.length - 1) * COL_W
  const height = PAD * 2 + maxY
  return { positions, columns, width: Math.max(width, 600), height: Math.max(height, 400) }
}

// ─── Graph SVG view ──────────────────────────────────────────────────────────

function GraphView({ svgRef, layout, edges, nodes, selectedId, onNodeClick }) {
  const { positions, columns, width, height } = layout
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const dragging = useRef(null)

  const startDrag = (e) => {
    dragging.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }
  }
  const onMove = (e) => {
    if (!dragging.current) return
    setPan({
      x: dragging.current.px + (e.clientX - dragging.current.x),
      y: dragging.current.py + (e.clientY - dragging.current.y),
    })
  }
  const endDrag = () => { dragging.current = null }

  return (
    <div className="relative h-[480px] w-full overflow-hidden rounded-xl bg-gray-950 border border-gray-800">
      <div
        className="h-full w-full overflow-auto overscroll-contain cursor-grab active:cursor-grabbing"
        onMouseDown={startDrag} onMouseMove={onMove} onMouseUp={endDrag} onMouseLeave={endDrag}
      >
        <div className="relative" style={{ width, height }}>
        <svg ref={svgRef} width={width} height={height} viewBox={`0 0 ${width} ${height}`}
          className="select-none block" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: '0 0' }}>
        {/* Arrow marker */}
        <defs>
          <marker id="mm-arrow" markerWidth="8" markerHeight="8" refX="20" refY="3" orient="auto" markerUnits="strokeWidth">
            <path d="M0,0 L0,6 L6,3 z" fill="#6b7280" />
          </marker>
        </defs>

        {/* Cột tập + header */}
        {columns.map(col => (
          <g key={col.key}>
            <line x1={col.x} y1="0" x2={col.x} y2={height} stroke="#1f2937" strokeWidth="1" strokeDasharray="4 6" />
            <text x={col.x} y="28" fill="#6b7280" fontSize="13" fontWeight="600" textAnchor="middle">{col.label}</text>
          </g>
        ))}

        {/* Edges */}
        {edges.map((e, i) => {
          const from = positions[e.source], to = positions[e.target]
          if (!from || !to) return null
          const isHi = selectedId === e.source || selectedId === e.target
          const color = RELATION_COLOR[e.relation] || '#6b7280'
          const mx = (from.x + to.x) / 2
          const my = (from.y + to.y) / 2
          return (
            <g key={i} opacity={selectedId && !isHi ? 0.2 : 1}>
              <path
                d={`M ${from.x} ${from.y} Q ${mx} ${(from.y + my) / 2} ${to.x} ${to.y}`}
                fill="none" stroke={color} strokeWidth={isHi ? 2.5 : 1.5}
                markerEnd="url(#mm-arrow)"
              />
              {isHi && (
                <text x={mx} y={my - 4} fill={color} fontSize="10" textAnchor="middle" className="pointer-events-none">
                  {RELATION_LABEL[e.relation] || e.relation}
                </text>
              )}
            </g>
          )
        })}
      </svg>

      {/* Nodes layer as absolutely positioned divs (crisper text than SVG <foreignObject>) */}
      <div className="absolute inset-0" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: '0 0' }}>
        {nodes.map(node => {
          const pos = positions[node.id]
          if (!pos) return null
          const sel = selectedId === node.id
          return (
            <button key={node.id}
              onClick={(e) => { e.stopPropagation(); onNodeClick(node) }}
              onMouseDown={(e) => e.stopPropagation()}
              className="absolute -translate-x-1/2 -translate-y-1/2 text-left transition-transform hover:scale-105"
              style={{ left: pos.x, top: pos.y, width: 168 }}
            >
              <div
                className={cn('rounded-xl border px-3 py-2 shadow-lg backdrop-blur-sm',
                  sel ? 'border-white ring-2 ring-white/40' : 'border-gray-700 hover:border-gray-500')}
                style={{ background: `linear-gradient(135deg, ${nodeColor(node.importance)}22, rgba(17,24,39,0.92))` }}
              >
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: nodeColor(node.importance) }} />
                  <span className="text-[10px] font-mono text-gray-500">#{node.id} · imp{node.importance}</span>
                  {node.source === 'auto' && <Sparkles size={9} className="text-violet-400 ml-auto" />}
                </div>
                <p className="text-xs font-medium text-gray-100 leading-snug line-clamp-2">{node.title}</p>
                {(asArray(node.characters).length > 0) && (
                  <p className="text-[10px] text-gray-500 mt-0.5 truncate">👤 {asArray(node.characters).slice(0, 2).join(', ')}</p>
                )}
              </div>
            </button>
          )
        })}
      </div>
      </div>
      </div>

      {/* Zoom controls */}
      <div className="absolute bottom-2 right-2 flex flex-col gap-1">
        <button className="w-10 h-10 flex items-center justify-center rounded-lg bg-gray-800/80 border border-gray-700 text-gray-300 hover:bg-gray-700"
          onClick={(e) => { e.stopPropagation(); setZoom(z => Math.min(2, z + 0.15)) }}>+</button>
        <button className="w-10 h-10 flex items-center justify-center rounded-lg bg-gray-800/80 border border-gray-700 text-gray-300 hover:bg-gray-700"
          onClick={(e) => { e.stopPropagation(); setZoom(z => Math.max(0.4, z - 0.15)) }}>−</button>
        <button className="w-10 h-10 flex items-center justify-center rounded-lg bg-gray-800/80 border border-gray-700 text-gray-300 hover:bg-gray-700 text-xs"
          onClick={(e) => { e.stopPropagation(); setPan({ x: 0, y: 0 }); setZoom(1) }}>↺</button>
      </div>
    </div>
  )
}

// ─── Stats row ───────────────────────────────────────────────────────────────

function StatsRow({ stats }) {
  const items = [
    { label: 'Sự kiện', value: stats?.total ?? 0, icon: Film, color: 'text-violet-400' },
    { label: 'Liên kết', value: stats?.edges ?? 0, icon: Link2, color: 'text-cyan-400' },
    { label: 'Tự động (AI)', value: stats?.auto ?? 0, icon: Sparkles, color: 'text-amber-400' },
    { label: 'Thủ công', value: stats?.manual ?? 0, icon: Edit2, color: 'text-gray-400' },
    { label: 'Chưa liên kết', value: stats?.unlinked ?? 0, icon: AlertTriangle, color: 'text-rose-400' },
  ]
  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-4">
      {items.map(it => (
        <div key={it.label} className="bg-gray-900 border border-gray-800 rounded-xl px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[11px] text-gray-500 mb-0.5">
            <it.icon size={12} className={it.color} /> {it.label}
          </div>
          <div className="text-lg font-bold">{it.value}</div>
        </div>
      ))}
    </div>
  )
}

// ─── Node detail ─────────────────────────────────────────────────────────────

function NodeDetail({ node, nodes, onEdit, onDelete, onStartLink, onSelectLinked }) {
  const linkedIds = asArray(node.linked_events)
  const [rel, setRel] = useState('continues')
  return (
    <div>
      <div className="flex items-start gap-2 mb-3">
        <span className="w-3 h-3 rounded-full mt-1.5 flex-shrink-0" style={{ background: nodeColor(node.importance) }} />
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold leading-snug break-words">{node.title}</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">
            #{node.id} · {EVENT_TYPE_LABEL[node.event_type] || node.event_type}
            {node.episode_number != null && ` · Tập ${node.episode_number}`}
            {' · '}imp {node.importance}/10
            {node.source === 'auto' && ' · 🤖 AI trích xuất'}
          </p>
        </div>
      </div>

      {node.description && (
        <p className="text-xs text-gray-300 leading-relaxed mb-3 whitespace-pre-wrap break-words">{node.description}</p>
      )}

      {/* Entities */}
      <div className="space-y-2 mb-3">
        <EntityRow icon={Users} label="Nhân vật" items={asArray(node.characters)} />
        <EntityRow icon={MapPin} label="Địa điểm" items={asArray(node.locations)} />
        <EntityRow icon={Package} label="Vật phẩm" items={asArray(node.artifacts)} />
      </div>

      {/* Linked events */}
      <div className="mb-3">
        <p className="text-[11px] text-gray-500 mb-1.5 flex items-center gap-1"><Link2 size={11} /> Sự kiện liên kết</p>
        {linkedIds.length === 0 ? (
          <p className="text-xs text-gray-600 italic">Chưa có liên kết</p>
        ) : (
          <div className="space-y-1">
            {linkedIds.map((l, i) => {
              const target = nodes.find(n => n.id === l.target_id)
              if (!target) return null
              return (
                <button key={i} onClick={() => onSelectLinked(target.id)}
                  className="w-full text-left text-xs px-2 py-1.5 rounded-lg bg-gray-800/50 hover:bg-gray-800 border border-gray-800 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ background: RELATION_COLOR[l.relation] || '#6b7280' }} />
                  <span className="text-gray-400 text-[10px] shrink-0">{RELATION_LABEL[l.relation] || l.relation}</span>
                  <span className="text-gray-200 truncate flex-1 min-w-0">{target.title}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Add link */}
      <div className="bg-gray-800/40 rounded-xl p-2.5 mb-3 border border-gray-800">
        <p className="text-[11px] text-gray-500 mb-1.5 flex items-center gap-1"><Zap size={11} /> Thêm liên kết tới node khác</p>
        <div className="flex gap-1.5">
          <select className={cn(SELECT, 'text-xs py-2 min-h-10 flex-1')} value={rel} onChange={e => setRel(e.target.value)}>
            {Object.entries(RELATION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button className={cn(BTN_PRIMARY, 'text-xs px-3 py-2 min-h-10')}
            onClick={() => onStartLink(rel)}>
            <Link2 size={13} /> Chọn
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        <button className={cn(BTN_GHOST, 'flex-1 text-xs')} onClick={onEdit}><Edit2 size={13} /> Sửa</button>
        <button className="flex-1 text-xs px-3 py-2 min-h-10 rounded-xl bg-red-600/15 hover:bg-red-600/25 text-red-400 border border-red-600/30"
          onClick={onDelete}><Trash2 size={13} /> Xoá</button>
      </div>
    </div>
  )
}

function EntityRow({ icon: Icon, label, items }) {
  if (!items || items.length === 0) return null
  return (
    <div className="flex items-start gap-2">
      <Icon size={13} className="text-gray-500 mt-0.5 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <span className="text-[10px] text-gray-500">{label}: </span>
        <div className="flex flex-wrap gap-1 mt-0.5">
          {items.map((it, i) => (
            <span key={i} className="text-[11px] px-1.5 py-0.5 rounded bg-gray-800 text-gray-300 max-w-full break-words">{it}</span>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── Empty state ─────────────────────────────────────────────────────────────

function EmptyState({ universeId }) {
  return (
    <div className="h-[480px] flex flex-col items-center justify-center text-center px-6">
      <div className="w-14 h-14 rounded-2xl bg-gray-800/60 flex items-center justify-center mb-3">
        <Brain size={26} className="text-gray-600" />
      </div>
      <p className="text-sm text-gray-400 font-medium">Chưa có sự kiện nào trong bản đồ ký ức</p>
      <p className="text-xs text-gray-600 mt-1.5 max-w-sm leading-relaxed">
        Khi bạn <b>duyệt 1 ý tưởng</b> trong <b>Hồ Tổng Hợp</b> (chọn làm nội dung),
        AI sẽ tự động trích xuất các sự kiện chính vào đây để các tập sau tham chiếu.
      </p>
      {universeId && (
        <p className="text-[11px] text-gray-700 mt-3">Hoặc bấm <b>Thêm sự kiện</b> để thêm thủ công.</p>
      )}
    </div>
  )
}

// ─── Event modal (create/edit) ───────────────────────────────────────────────

function EventModal({ node, onClose, onSave }) {
  const [form, setForm] = useState({
    id: node?.id || null,
    title: node?.title || '',
    description: node?.description || '',
    event_type: node?.event_type || 'world_event',
    episode_number: node?.episode_number ?? '',
    importance: node?.importance ?? 5,
    characters: (node?.characters || []).join(', '),
    locations: (node?.locations || []).join(', '),
    artifacts: (node?.artifacts || []).join(', '),
  })
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const submit = () => {
    if (!form.title.trim()) { toast.error('Cần tiêu đề sự kiện'); return }
    onSave({
      id: form.id,
      title: form.title.trim(),
      description: form.description,
      event_type: form.event_type,
      episode_number: form.episode_number === '' ? null : Number(form.episode_number),
      importance: Number(form.importance),
      characters_involved: splitList(form.characters),
      locations_involved: splitList(form.locations),
      artifacts_involved: splitList(form.artifacts),
    })
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-5 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold">{form.id ? 'Sửa sự kiện ký ức' : 'Thêm sự kiện ký ức'}</h3>
          <button onClick={onClose} className={ICON_BTN}><X size={16} /></button>
        </div>

        <div className="space-y-3">
          <div>
            <label className={LABEL}>Tiêu đề sự kiện *</label>
            <input className={INPUT_LG} value={form.title} onChange={e => set('title', e.target.value)}
              placeholder="VD: NV_008 phát hiện cuốn sổ đen" />
          </div>
          <div>
            <label className={LABEL}>Mô tả</label>
            <textarea className={TEXTAREA} rows={3} value={form.description}
              onChange={e => set('description', e.target.value)}
              placeholder="Chuyện gì đã thực sự diễn ra..." />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className={LABEL}>Loại</label>
              <select className={SELECT} value={form.event_type} onChange={e => set('event_type', e.target.value)}>
                <option value="episode_event">Sự kiện tập</option>
                <option value="world_event">Sự kiện thế giới</option>
                <option value="background">Lịch sử nền</option>
              </select>
            </div>
            <div>
              <label className={LABEL}>Tập</label>
              <input className={INPUT} type="number" min="0" value={form.episode_number}
                onChange={e => set('episode_number', e.target.value)} placeholder="—" />
            </div>
            <div>
              <label className={LABEL}>Quan trọng (1-10)</label>
              <input className={INPUT} type="number" min="1" max="10" value={form.importance}
                onChange={e => set('importance', e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2">
            <div>
              <label className={LABEL}>Nhân vật (phẩy ngăn cách)</label>
              <input className={INPUT} value={form.characters} onChange={e => set('characters', e.target.value)}
                placeholder="NV_008, NV_003" />
            </div>
            <div>
              <label className={LABEL}>Địa điểm</label>
              <input className={INPUT} value={form.locations} onChange={e => set('locations', e.target.value)}
                placeholder="Hầm ngầm, Căn phòng bí mật" />
            </div>
            <div>
              <label className={LABEL}>Vật phẩm</label>
              <input className={INPUT} value={form.artifacts} onChange={e => set('artifacts', e.target.value)}
                placeholder="Cuốn sổ đen, Chìa khóa cổ" />
            </div>
          </div>
        </div>

        <div className="flex gap-2 mt-5">
          <button className={cn(BTN_GHOST, 'flex-1')} onClick={onClose}>Huỷ</button>
          <button className={cn(BTN_PRIMARY, 'flex-1')} onClick={submit}>
            {form.id ? 'Lưu' : 'Thêm'}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function splitList(str) {
  if (!str) return []
  return String(str).split(/[,,\n]/).map(s => s.trim()).filter(Boolean)
}
