/**
 * Workflow Hệ Thống — Bản đồ luồng dữ liệu của toàn bộ platform (kiểu n8n).
 * Trực quan hóa 5 pipeline thật của backend để hiểu + tinh chỉnh từng node.
 *
 * Nguồn sự thật (đối chiếu backend):
 *  - Pipeline Vũ Trụ: orchestrator_service.run_orchestrator (L280)
 *  - Kế Hoạch:        agent_service.generate_daily_topics / write_script (L725/887)
 *  - Phòng Ban AI:    department_service (6 persona)
 *  - Review 3-Tầng:   review_worker/aggregator/judge_service + scheduler main.py:489
 *  - Hồ Tổng Hợp:     pool_service.run_full_engine (L765)
 */

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import {
  Workflow as WorkflowIcon, X, ExternalLink, Sliders, Activity, Info,
  Play, Loader2, ZoomIn, ZoomOut, Maximize2, AlertCircle, Check,
} from 'lucide-react'
import { orchestratorApi, reviewApi, settingsApi, planningApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { BTN_PRIMARY, BTN_GHOST } from '@/lib/uiTokens'
import { NODE_W, NODE_H, NODE_TYPES, PIPELINES, edgePath } from '@/lib/pipelineData'

// ─── Node card ────────────────────────────────────────────────────────────────
function NodeCard({ node, active, hasFlow, dimmed, onClick }) {
  const t = NODE_TYPES[node.type] || NODE_TYPES.data
  const [tip, setTip] = useState(null) // {x, y} window coords, null = ẩn
  const btnRef = useRef(null)
  const show = () => {
    const r = btnRef.current?.getBoundingClientRect()
    if (r) {
      // Kẹp x trong viewport để tooltip 260px không tràn mép trái/phải trên màn hình hẹp
      const half = 130
      const x = Math.min(Math.max(r.left + r.width / 2, half + 8), window.innerWidth - half - 8)
      setTip({ x, y: r.top })
    }
  }
  return (
    <>
      <motion.button
        ref={btnRef}
        initial={false}
        animate={{ scale: active ? 1.04 : 1, opacity: dimmed ? 0.28 : 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        onClick={() => onClick(node)}
        onMouseEnter={show}
        onMouseLeave={() => setTip(null)}
        onFocus={show}
        onBlur={() => setTip(null)}
        className={`absolute text-left rounded-2xl border backdrop-blur-sm transition-colors hover:bg-gray-800/80 ${t.border} ${active ? t.chip : 'bg-gray-900/80'}`}
        style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H, zIndex: active ? 30 : 10 }}
      >
        {/* anchor dots */}
        <span className={`absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full ${t.dot}`} />
        <span className={`absolute -right-1 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full ${t.dot}`} />
        <div className="flex items-center gap-2 px-2.5 h-full">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${t.chip} border ${t.border}`}>
            <node.icon size={17} className={t.color} />
          </div>
          <div className="min-w-0 flex-1">
            <p className={`text-[12px] font-semibold leading-tight truncate ${active ? 'text-white' : 'text-gray-200'}`}>{node.label}</p>
            <p className="text-[10px] text-gray-500 leading-tight truncate">{node.sub}</p>
          </div>
          {hasFlow && <span className="w-1.5 h-1.5 rounded-full bg-green-400 flex-shrink-0 animate-pulse" title="có dữ liệu" />}
        </div>
      </motion.button>

      {/* Tooltip chi tiết — portal fixed để không bị scale theo canvas */}
      {tip && createPortal(
        <div
          className="fixed z-[100] pointer-events-none"
          style={{ left: tip.x, top: tip.y, transform: 'translate(-50%, calc(-100% - 10px))' }}
        >
          <div className="w-[260px] rounded-xl border border-gray-700 bg-gray-950/95 backdrop-blur-md shadow-2xl shadow-black/60 p-3 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${t.chip} border ${t.border}`}>
                <node.icon size={14} className={t.color} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white leading-tight truncate">{node.label}</p>
                <p className="text-[10px] text-gray-500 leading-tight truncate">{node.sub}</p>
              </div>
              <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full ${t.chip} ${t.color} border ${t.border} flex-shrink-0`}>{t.label}</span>
            </div>
            {node.desc && <p className="text-[11px] text-gray-300 leading-relaxed">{node.desc}</p>}
            {(node.inputs?.length > 0 || node.outputs?.length > 0) && (
              <div className="flex flex-col gap-1">
                {node.inputs?.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-gray-600">Vào</span>
                    {node.inputs.map(s => <span key={s} className="text-[9px] px-1.5 py-0.5 rounded bg-gray-800 text-gray-300 border border-gray-700">{s}</span>)}
                  </div>
                )}
                {node.outputs?.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-gray-600">Ra</span>
                    {node.outputs.map(s => <span key={s} className="text-[9px] px-1.5 py-0.5 rounded bg-gray-800 text-cyan-300 border border-cyan-800/50">{s}</span>)}
                  </div>
                )}
              </div>
            )}
            {node.params?.length > 0 && (
              <div className="flex flex-col gap-0.5 pt-1 border-t border-gray-800">
                {node.params.map(p => (
                  <div key={p.k} className="flex items-start justify-between gap-2 text-[10px]">
                    <span className="text-gray-500 font-mono shrink-0">{p.k}</span>
                    <span className="text-gray-300 text-right break-words min-w-0">{p.v}</span>
                  </div>
                ))}
              </div>
            )}
            <p className="text-[9px] text-gray-600 italic pt-0.5">Click để mở chi tiết & tinh chỉnh →</p>
          </div>
          {/* mũi tên chỉ xuống node */}
          <div className="absolute left-1/2 -translate-x-1/2 -bottom-1 w-2 h-2 rotate-45 bg-gray-950 border-r border-b border-gray-700" />
        </div>,
        document.body
      )}
    </>
  )
}

// ─── Reachable node set (upstream + downstream of a selected node) ────────────
function computeReachable(edges, startId) {
  if (!startId) return null
  const fwd = new Map(), bwd = new Map()
  for (const e of edges) {
    if (!fwd.has(e.from)) fwd.set(e.from, [])
    if (!bwd.has(e.to)) bwd.set(e.to, [])
    fwd.get(e.from).push(e.to)
    bwd.get(e.to).push(e.from)
  }
  const out = new Set([startId])
  const walk = (start, graph) => {
    const stack = [start]
    while (stack.length) {
      const cur = stack.pop()
      for (const nxt of graph.get(cur) || []) {
        if (!out.has(nxt)) { out.add(nxt); stack.push(nxt) }
      }
    }
  }
  walk(startId, fwd)
  walk(startId, bwd)
  return out
}

// ─── Pipeline graph (canvas + svg edges + nodes) ──────────────────────────────
const RULER = 18 // chiều rộng thước đo (px)
function PipelineGraph({ pipeline, selectedId, reachable, onSelect, flowByNode }) {
  const byId = useMemo(() => Object.fromEntries(pipeline.nodes.map(n => [n.id, n])), [pipeline])
  const hasLoop = pipeline.edges.some(e => e.loop)
  const baseW = Math.max(...pipeline.nodes.map(n => n.x + NODE_W)) + 56
  const baseH = Math.max(...pipeline.nodes.map(n => n.y + NODE_H)) + (hasLoop ? 120 : 40)

  const viewportRef = useRef(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const dragRef = useRef({ active: false, startX: 0, startY: 0, baseX: 0, baseY: 0 })

  useEffect(() => {
    // Dưới lg: canvas thường hẹp hơn baseW → auto zoom-to-fit thay vì luôn 100% (đỡ phải pan mù tìm node đầu)
    const isSmallScreen = typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches
    const vpW = viewportRef.current?.clientWidth
    const fit = isSmallScreen && vpW ? Math.min(1, Math.max(0.4, (vpW - 16) / baseW)) : 1
    setZoom(fit)
    setPan({ x: 0, y: 0 })
  }, [pipeline.id, baseW])

  const onPointerDown = (e) => {
    if (e.target.closest('[data-node="1"]')) return
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, baseX: pan.x, baseY: pan.y }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = (e) => {
    if (!dragRef.current.active) return
    setPan({ x: dragRef.current.baseX + (e.clientX - dragRef.current.startX), y: dragRef.current.baseY + (e.clientY - dragRef.current.startY) })
  }
  const onPointerUp = (e) => {
    dragRef.current.active = false
    e.currentTarget.releasePointerCapture?.(e.pointerId)
  }
  const onWheel = (e) => {
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault()
    const delta = e.deltaY > 0 ? 0.9 : 1.1
    setZoom(z => Math.min(2.5, Math.max(0.4, z * delta)))
  }

  const clampZoom = (z) => Math.min(2.5, Math.max(0.4, z))
  const zoomIn = () => setZoom(z => clampZoom(z * 1.2))
  const zoomOut = () => setZoom(z => clampZoom(z / 1.2))
  const resetView = () => { setZoom(1); setPan({ x: 0, y: 0 }) }

  const edgeHot = useCallback((e) => {
    if (!reachable) return false
    return reachable.has(e.from) && reachable.has(e.to)
  }, [reachable])

  return (
    <div className="relative rounded-2xl border border-gray-800 bg-[#0b0b12] overflow-hidden flex flex-col" style={{ minHeight: 320 }}>
      {/* toolbar */}
      <div className="absolute top-2 right-2 z-50 flex items-center gap-1 rounded-xl border border-gray-800 bg-gray-900/90 backdrop-blur px-1.5 py-1">
        <button onClick={zoomOut} title="Thu nhỏ" className="btn-icon max-lg:min-w-[44px] max-lg:min-h-[44px] max-lg:flex max-lg:items-center max-lg:justify-center"><ZoomOut size={15} /></button>
        <span className="text-[10px] text-gray-400 font-mono w-10 text-center select-none">{Math.round(zoom * 100)}%</span>
        <button onClick={zoomIn} title="Phóng to" className="btn-icon max-lg:min-w-[44px] max-lg:min-h-[44px] max-lg:flex max-lg:items-center max-lg:justify-center"><ZoomIn size={15} /></button>
        <button onClick={resetView} title="Vừa khung" className="btn-icon max-lg:min-w-[44px] max-lg:min-h-[44px] max-lg:flex max-lg:items-center max-lg:justify-center"><Maximize2 size={14} /></button>
      </div>

      {/* góc trên-trái che gap giữa 2 ruler — chỉ có ruler ở desktop nên chỉ hiện từ lg */}
      <div className="hidden lg:block absolute top-0 left-0 z-30 bg-[#0e0e16] border-r border-b border-gray-800" style={{ width: RULER, height: RULER }} />

      {/* body: rulers + canvas */}
      <div className="flex-1 min-h-0 flex">
        {/* left ruler */}
        <Ruler orientation="vertical" pan={pan} zoom={zoom} size={RULER} length={baseH} viewportRef={viewportRef} />
        <div className="flex-1 min-w-0 flex flex-col">
          {/* top ruler */}
          <Ruler orientation="horizontal" pan={pan} zoom={zoom} size={RULER} length={baseW} viewportRef={viewportRef} />
          {/* canvas (pan/zoom) */}
          <div
            ref={viewportRef}
            className="relative flex-1 overflow-hidden cursor-grab active:cursor-grabbing"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
            onWheel={onWheel}
          >
        <div className="relative" style={{ width: baseW, height: baseH, transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: '0 0' }}>
          {/* grid bg — lưới ô vuông 2 lớp (minor 20px + major 100px) */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundColor: '#0b0b12',
              backgroundImage: `
                linear-gradient(to right, rgba(255,255,255,0.045) 1px, transparent 1px),
                linear-gradient(to bottom, rgba(255,255,255,0.045) 1px, transparent 1px),
                linear-gradient(to right, rgba(129,140,248,0.10) 1px, transparent 1px),
                linear-gradient(to bottom, rgba(129,140,248,0.10) 1px, transparent 1px)
              `,
              backgroundSize: '20px 20px, 20px 20px, 100px 100px, 100px 100px',
              backgroundPosition: '0 0',
            }}
          />
          {/* edges */}
          <svg className="absolute inset-0 pointer-events-none" width={baseW} height={baseH} style={{ overflow: 'visible' }}>
            <defs>
              <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto" markerUnits="userSpaceOnUse">
                <path d="M0,0 L6,3 L0,6 Z" fill="rgba(180,180,200,0.55)" />
              </marker>
              <marker id="arrow-hot" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto" markerUnits="userSpaceOnUse">
                <path d="M0,0 L6,3 L0,6 Z" fill="rgba(167,139,250,0.95)" />
              </marker>
              <marker id="arrow-loop" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto" markerUnits="userSpaceOnUse">
                <path d="M0,0 L6,3 L0,6 Z" fill="rgba(251,146,60,0.8)" />
              </marker>
            </defs>
            {pipeline.edges.map((e, i) => {
              const from = byId[e.from], to = byId[e.to]
              if (!from || !to) return null
              const d = edgePath(from, to, { loop: e.loop })
              const hot = selectedId === e.from || selectedId === e.to
              const onPath = edgeHot(e)
              const dimmed = selectedId && !onPath
              return (
                <g key={i}>
                  <path
                    d={d}
                    fill="none"
                    stroke={e.loop ? 'rgba(251,146,60,0.7)' : onPath ? 'rgba(167,139,250,0.95)' : hot ? 'rgba(167,139,250,0.9)' : 'rgba(180,180,200,0.32)'}
                    strokeWidth={onPath || hot ? 2 : 1.5}
                    strokeOpacity={dimmed ? 0.15 : 1}
                    strokeDasharray={e.loop ? '6 5' : undefined}
                    markerEnd={e.loop ? 'url(#arrow-loop)' : onPath ? 'url(#arrow-hot)' : 'url(#arrow)'}
                  />
                  {e.label && e.loop && (
                    <text x={(from.x + to.x + NODE_W) / 2} y={baseH - 16} fill="rgba(251,146,60,0.9)" fontSize="11" textAnchor="middle">
                      {e.label}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
          {/* nodes */}
          {pipeline.nodes.map(n => (
            <div key={n.id} data-node="1">
              <NodeCard
                node={n}
                active={selectedId === n.id}
                hasFlow={!!flowByNode?.[n.id]}
                dimmed={!!selectedId && !!reachable && !reachable.has(n.id)}
                onClick={onSelect}
              />
            </div>
          ))}
        </div>
        </div>
        </div>
      </div>

      {/* minimap */}
      <Minimap pipeline={pipeline} baseW={baseW} baseH={baseH} zoom={zoom} pan={pan} viewportRef={viewportRef} />
    </div>
  )
}

// ─── Ruler (thước đo top/left, cố định trên viewport, phản ánh pan/zoom) ──────
function Ruler({ orientation, pan, zoom, size, length, viewportRef }) {
  const [vp, setVp] = useState(0)
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const update = () => setVp(orientation === 'horizontal' ? el.clientWidth : el.clientHeight)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [viewportRef, orientation])

  const horizontal = orientation === 'horizontal'
  // bước tick (px nội dung) — chọn đẹp theo zoom: 50 / 100 / 200 / 500
  const targetPx = 70 // khoảng cách label mong muốn trên màn hình
  const rawStep = targetPx / zoom
  const step = [50, 100, 200, 250, 500, 1000].reduce((best, s) =>
    Math.abs(s - rawStep) < Math.abs(best - rawStep) ? s : best, 100)

  // nội dung tọa độ hiển thị: từ (-pan/zoom) đến (-pan/zoom + vp/zoom)
  const startC = -pan[horizontal ? 'x' : 'y'] / zoom
  const endC = startC + vp / zoom
  const firstTick = Math.floor(startC / step) * step
  const ticks = []
  for (let c = firstTick; c <= endC + step; c += step) {
    // vị trí màn hình (px viewport) = (c * zoom + pan) — nhưng ruler cố định, không có offset canvas
    const screen = c * zoom + pan[horizontal ? 'x' : 'y']
    if (screen < -20 || screen > vp + 20) continue
    ticks.push({ screen, label: Math.round(c) })
  }

  const W = horizontal ? vp : size
  const H = horizontal ? size : vp
  return (
    <div
      className="hidden lg:block flex-shrink-0 bg-[#0e0e16] border-gray-800 select-none pointer-events-none relative overflow-hidden"
      style={{
        width: W, height: H,
        borderBottom: horizontal ? '1px solid rgba(255,255,255,0.06)' : undefined,
        borderRight: !horizontal ? '1px solid rgba(255,255,255,0.06)' : undefined,
      }}
    >
      <svg width={W} height={H} className="block">
        {ticks.map((tk, i) => {
          const major = tk.label % (step * 2) === 0
          return horizontal ? (
            <g key={i}>
              <line x1={tk.screen} y1={size * (major ? 0.35 : 0.6)} x2={tk.screen} y2={size} stroke="rgba(129,140,248,0.5)" strokeWidth={1} />
              {major && tk.label !== 0 && (
                <text x={tk.screen + 3} y={9} fill="rgba(148,163,184,0.75)" fontSize="8.5" fontFamily="monospace">{tk.label}</text>
              )}
            </g>
          ) : (
            <g key={i}>
              <line x1={size * (major ? 0.35 : 0.6)} y1={tk.screen} x2={size} y2={tk.screen} stroke="rgba(129,140,248,0.5)" strokeWidth={1} />
              {major && tk.label !== 0 && (
                <text x={2} y={tk.screen + 9} fill="rgba(148,163,184,0.75)" fontSize="8.5" fontFamily="monospace">{tk.label}</text>
              )}
            </g>
          )
        })}
        {/* origin 0 label */}
        {ticks.some(t => t.label === 0) && (
          horizontal
            ? <text x={3} y={9} fill="rgba(129,140,248,0.9)" fontSize="8.5" fontFamily="monospace">0</text>
            : <text x={2} y={9} fill="rgba(129,140,248,0.9)" fontSize="8.5" fontFamily="monospace">0</text>
        )}
      </svg>
    </div>
  )
}

// ─── Minimap (thumbnail của toàn graph + khung viewport hiện tại) ─────────────
function Minimap({ pipeline, baseW, baseH, zoom, pan, viewportRef }) {
  const [vp, setVp] = useState({ w: 800, h: 320 })
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const update = () => setVp({ w: el.clientWidth, h: el.clientHeight })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [viewportRef])

  const MW = 140, MH = 70
  const scale = Math.min(MW / baseW, MH / baseH)
  const viewX = (-pan.x / zoom) * scale
  const viewY = (-pan.y / zoom) * scale
  const viewW = (vp.w / zoom) * scale
  const viewH = (vp.h / zoom) * scale

  return (
    <div className="hidden lg:block absolute bottom-2 left-2 z-50 rounded-lg border border-gray-800 bg-gray-950/80 backdrop-blur p-1 pointer-events-none">
      <svg width={MW} height={MH} className="block">
        {pipeline.edges.map((e, i) => {
          const f = pipeline.nodes.find(n => n.id === e.from)
          const t = pipeline.nodes.find(n => n.id === e.to)
          if (!f || !t) return null
          return <line key={i}
            x1={(f.x + NODE_W) * scale} y1={(f.y + NODE_H / 2) * scale}
            x2={t.x * scale} y2={(t.y + NODE_H / 2) * scale}
            stroke="rgba(180,180,200,0.35)" strokeWidth={0.8} />
        })}
        {pipeline.nodes.map(n => {
          const t = NODE_TYPES[n.type] || NODE_TYPES.data
          return (
            <rect key={n.id}
              x={n.x * scale} y={n.y * scale}
              width={NODE_W * scale} height={NODE_H * scale}
              rx={2} fill={t.mini || 'rgba(120,120,140,0.5)'}
            />
          )
        })}
        <rect x={viewX} y={viewY} width={viewW} height={viewH}
          fill="rgba(99,102,241,0.12)" stroke="rgba(129,140,248,0.9)" strokeWidth={1} />
      </svg>
    </div>
  )
}

// ─── Detail panel (drawer) ────────────────────────────────────────────────────
function DetailPanel({ node, pipelineAccent, onClose }) {
  const navigate = useNavigate()
  const t = NODE_TYPES[node.type] || NODE_TYPES.data
  return (
    <motion.div
      initial={{ x: 40, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 40, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      className="w-full sm:w-[360px] flex-shrink-0 rounded-2xl border border-gray-800 bg-gray-900/95 backdrop-blur p-4 flex flex-col gap-3 max-h-full overflow-y-auto scrollbar-thin"
    >
      <div className="flex items-start gap-3">
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${t.chip} border ${t.border}`}>
          <node.icon size={20} className={t.color} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white leading-tight">{node.label}</p>
          <p className="text-xs text-gray-500 leading-tight">{node.sub}</p>
        </div>
        <button onClick={onClose} className="btn-icon flex-shrink-0 max-lg:min-w-[44px] max-lg:min-h-[44px] max-lg:flex max-lg:items-center max-lg:justify-center" title="Đóng"><X size={16} /></button>
      </div>

      <span className={`inline-flex items-center gap-1.5 self-start text-[10px] font-semibold px-2 py-0.5 rounded-full ${t.chip} ${t.color} border ${t.border}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${t.dot}`} /> {t.label}
      </span>

      <p className="text-xs text-gray-300 leading-relaxed">{node.desc}</p>

      {node.inputs?.length > 0 && (
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">Đầu vào</p>
          <div className="flex flex-wrap gap-1">
            {node.inputs.map(s => <span key={s} className="text-[10px] px-1.5 py-0.5 rounded bg-gray-800 text-gray-300 border border-gray-700">{s}</span>)}
          </div>
        </div>
      )}
      {node.outputs?.length > 0 && (
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">Đầu ra</p>
          <div className="flex flex-wrap gap-1">
            {node.outputs.map(s => <span key={s} className="text-[10px] px-1.5 py-0.5 rounded bg-gray-800 text-cyan-300 border border-cyan-800/50">{s}</span>)}
          </div>
        </div>
      )}
      {node.params?.length > 0 && (
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">Tham số</p>
          <div className="flex flex-col gap-1">
            {node.params.map(p => (
              <div key={p.k} className="flex items-start justify-between gap-2 text-[11px] px-2 py-1 rounded bg-gray-800/60 border border-gray-700/60">
                <span className="text-gray-400 font-mono shrink-0">{p.k}</span>
                <span className="text-gray-200 text-right break-words min-w-0">{p.v}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-auto pt-2 flex flex-col gap-2">
        {node.tunePath && (
          <button onClick={() => navigate(node.tunePath)} className={BTN_PRIMARY}>
            <Sliders size={15} /> {node.tuneLabel || 'Tinh chỉnh'}
          </button>
        )}
        {node.modulePath && node.modulePath !== node.tunePath && (
          <button onClick={() => navigate(node.modulePath)} className={BTN_GHOST}>
            <ExternalLink size={14} /> Mở module
          </button>
        )}
      </div>
    </motion.div>
  )
}

// ─── Live data hook (graceful) ────────────────────────────────────────────────
function useLiveData(pipelineId) {
  const [data, setData] = useState(null)
  useEffect(() => {
    let alive = true
    setData(null)
    if (pipelineId === 'universe') {
      orchestratorApi.listEpisodes({ limit: 200 })
        .then(r => {
          const items = r?.data?.items || r?.data || []
          const counts = {}
          ;(Array.isArray(items) ? items : []).forEach(e => {
            const s = e?.status || 'unknown'
            counts[s] = (counts[s] || 0) + 1
          })
          if (alive) setData({ episodeCounts: counts })
        })
        .catch(() => {})
    } else if (pipelineId === 'review') {
      reviewApi.cycles({ limit: 1 })
        .then(r => {
          const items = r?.data?.items || r?.data || []
          const last = (Array.isArray(items) ? items : [])[0]
          if (alive) setData({ lastCycle: last || null })
        })
        .catch(() => {})
    }
    return () => { alive = false }
  }, [pipelineId])
  return data
}

// ─── Active AI provider hook (để label node AI theo provider thật, ko hardcode gemini) ──
function useProvider() {
  const [p, setP] = useState(null)
  useEffect(() => {
    let alive = true
    settingsApi.get()
      .then(r => {
        const d = r?.data || {}
        const isClaude = d.ai_provider === 'claude'
        if (alive) setP({
          provider: isClaude ? 'claude' : 'gemini',
          model: isClaude ? (d.ai_model || 'claude-sonnet-4-6') : (d.gemini_model || 'gemini-3.5-flash'),
        })
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])
  return p
}

// ══════════════════════════════════════════════════════════════════════════════
// PAGE
// ══════════════════════════════════════════════════════════════════════════════
export default function WorkflowPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [activeId, setActiveId] = useState('universe')
  const [selectedId, setSelectedId] = useState(null)
  const [mobilePanel, setMobilePanel] = useState(false)
  const [runState, setRunState] = useState({ status: 'idle', msg: null })
  const provider = useProvider()
  const navigate = useNavigate()
  const providerLabel = provider?.provider === 'claude' ? 'Claude' : 'Gemini'
  const modelLabel = provider?.model || 'gemini-3.5-flash'
  const pipeline = useMemo(() => {
    const base = PIPELINES.find(p => p.id === activeId) || PIPELINES[0]
    if (!provider) return base
    const fb = 'auto'
    // Pool dùng 2 tier: filter = fast (haiku), synth = strong (sonnet)
    const filterModel = provider.provider === 'claude' ? 'claude-haiku-4-5' : (provider.model || 'gemini-3.5-flash')
    const synthModel = provider.provider === 'claude' ? 'claude-sonnet-4-6' : (provider.model || 'gemini-3.5-flash')
    return {
      ...base,
      nodes: base.nodes.map(n => {
        if (base.id === 'universe' && n.id === 'gemini') {
          return {
            ...n,
            label: `${providerLabel} Generate`,
            desc: `Một lời gọi ${providerLabel} duy nhất, ghép toàn bộ system + user prompt → trả JSON nghiêm ngặt (title, hook, scenes[], cliffhanger...). Fallback tự động khi thiếu key.`,
            params: [
              { k: 'model', v: modelLabel },
              { k: 'fallback', v: fb },
              { k: 'output', v: 'strict JSON' },
            ],
          }
        }
        if (base.id === 'planning' && n.id === 'gen') {
          return {
            ...n,
            sub: providerLabel,
            desc: `${providerLabel} sinh JSON mảng topics (title, angle, hook, duration, tags).`,
            params: [{ k: 'model', v: modelLabel }],
          }
        }
        if (base.id === 'pool' && n.id === 'filter') {
          return {
            ...n,
            sub: providerLabel,
            desc: `${providerLabel} (fast tier) lọc + nhóm tín hiệu thừa. Fallback tự động khi thiếu key.`,
            params: [{ k: 'model', v: filterModel }, { k: 'fallback', v: fb }],
          }
        }
        if (base.id === 'pool' && n.id === 'synth') {
          return {
            ...n,
            sub: providerLabel,
            desc: `${providerLabel} (strong tier) đúc kết thành 1 MasterPrompt định hướng. Fallback tự động khi thiếu key.`,
            params: [{ k: 'model', v: synthModel }, { k: 'fallback', v: fb }],
          }
        }
        return n
      }),
    }
  }, [activeId, provider, providerLabel, modelLabel])
  const live = useLiveData(activeId)

  // flow badges: which nodes have live signal
  const flowByNode = useMemo(() => {
    const m = {}
    if (activeId === 'universe' && live?.episodeCounts) {
      const c = live.episodeCounts
      if ((c.scripted || 0) + (c.generating || 0) + (c.queued || 0)) m.trigger = m.guard = m.gemini = m.save = true
      if (c.assembling || c.rough_cut) m.stageA = m.stageB = true
      if (c.approved || c.published) m.qc = true
      if (c.published) m.thumbnail = m.distribution = m.analytics = true
    }
    if (activeId === 'review' && live?.lastCycle) m.scheduler = m.collect = m.worker = m.aggregator = m.judge = m.output = true
    return m
  }, [activeId, live])

  // Review 3-Tầng gọi POST /api/review/run — backend yêu cầu admin (require_admin).
  // Các pipeline khác hoặc chỉ điều hướng sang trang riêng, hoặc không cần quyền admin.
  const reviewNeedsAdmin = activeId === 'review' && !isAdmin
  const selectedNode = pipeline.nodes.find(n => n.id === selectedId) || null
  const reachable = useMemo(
    () => computeReachable(pipeline.edges, selectedId),
    [pipeline.edges, selectedId]
  )

  const handleSelect = useCallback((node) => {
    setSelectedId(node.id)
    setMobilePanel(true)
  }, [])

  // Run pipeline thật qua API backend (low-risk: chỉ trigger, không mutate graph)
  const handleRun = useCallback(async () => {
    setRunState({ status: 'running', msg: null })
    try {
      let res
      if (activeId === 'review') {
        res = await reviewApi.run()
      } else if (activeId === 'planning') {
        res = await planningApi.generateTopics({})
      } else if (activeId === 'universe') {
        setRunState({ status: 'idle', msg: null })
        navigate('/orchestrator')
        return
      } else if (activeId === 'department') {
        setRunState({ status: 'idle', msg: null })
        navigate('/department')
        return
      } else if (activeId === 'pool') {
        // Hồ Tổng Hợp cần universe_id — trang này không có state chọn vũ trụ,
        // nên mở thẳng module Pool để chọn vũ trụ rồi chạy (giống 'universe'/'department').
        setRunState({ status: 'idle', msg: null })
        navigate('/pool')
        return
      }
      const ok = res?.status >= 200 && res?.status < 300
      const detail = res?.data?.message || res?.data?.cycle_id || res?.data?.master_prompt_id || 'đã kích hoạt'
      setRunState({ status: ok ? 'ok' : 'err', msg: typeof detail === 'string' ? detail : 'đã kích hoạt' })
    } catch (e) {
      setRunState({ status: 'err', msg: e?.response?.data?.detail || e?.message || 'lỗi kết nối' })
    }
    setTimeout(() => setRunState(s => (s.status === 'running' ? s : { status: 'idle', msg: null })), 4000)
  }, [activeId, navigate])

  // reset selection khi đổi pipeline
  useEffect(() => { setSelectedId(null); setMobilePanel(false); setRunState({ status: 'idle', msg: null }) }, [activeId])

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex-shrink-0 px-4 sm:px-6 pt-5 pb-3">
        <div className="flex items-center gap-2.5 mb-1">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-cyan-600 flex items-center justify-center">
            <WorkflowIcon size={18} className="text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white leading-tight">Workflow Hệ Thống</h1>
            <p className="text-[11px] text-gray-500 leading-tight">Bản đồ luồng dữ liệu — xem & tinh chỉnh từng node</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex-shrink-0 px-4 sm:px-6 pb-3 overflow-x-auto scrollbar-thin">
        <div className="inline-flex gap-1.5 p-1 rounded-2xl bg-gray-900/70 border border-gray-800">
          {PIPELINES.map(p => {
            const active = p.id === activeId
            return (
              <button
                key={p.id}
                onClick={() => setActiveId(p.id)}
                className={`relative inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${active ? 'text-white' : 'text-gray-400 hover:text-white'}`}
                style={active ? { background: `${p.accent}22` } : undefined}
              >
                <p.icon size={14} style={{ color: active ? p.accent : undefined }} />
                {p.label}
                {active && <span className="absolute -bottom-0.5 left-3 right-3 h-0.5 rounded-full" style={{ background: p.accent }} />}
              </button>
            )
          })}
        </div>
      </div>

      {/* Description + live summary */}
      <div className="flex-shrink-0 px-4 sm:px-6 pb-3">
        <div className="rounded-2xl border border-gray-800 bg-gray-900/50 p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <Info size={15} className="text-gray-500 flex-shrink-0 hidden sm:block" />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-gray-300 leading-relaxed">{pipeline.description}</p>
            <p className="text-[10px] text-gray-600 font-mono mt-0.5 break-words">src: {pipeline.source}</p>
          </div>
          {/* Run button + status */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto flex-shrink-0">
            {runState.status === 'ok' && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-green-400 px-2 py-1 rounded-lg bg-green-500/10 border border-green-500/30 sm:max-w-[180px] truncate" title={runState.msg}>
                <Check size={11} /> {runState.msg}
              </span>
            )}
            {runState.status === 'err' && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-400 px-2 py-1 rounded-lg bg-red-500/10 border border-red-500/30 sm:max-w-[200px] truncate" title={runState.msg}>
                <AlertCircle size={11} /> {runState.msg}
              </span>
            )}
            <button
              onClick={handleRun}
              disabled={runState.status === 'running' || reviewNeedsAdmin}
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-3 min-h-[44px] lg:min-h-0 lg:py-1.5 rounded-xl text-white disabled:opacity-60 transition-transform active:scale-95 w-full sm:w-auto"
              style={{ background: pipeline.accent }}
              title={reviewNeedsAdmin ? 'Chỉ admin mới có thể chạy Review 3-Tầng' : (pipeline.runHint || 'Kích hoạt pipeline')}
            >
              {runState.status === 'running'
                ? <Loader2 size={13} className="animate-spin" />
                : <Play size={13} />}
              {runState.status === 'running' ? 'Đang chạy...' : 'Run'}
            </button>
          </div>
          {/* live chips */}
          {activeId === 'universe' && live?.episodeCounts && (
            <div className="flex flex-wrap gap-1.5 flex-shrink-0">
              {['scripted', 'rough_cut', 'approved', 'published'].map(s => (
                <span key={s} className="text-[10px] px-2 py-1 rounded-lg bg-gray-800 border border-gray-700 text-gray-300">
                  <span className="font-bold text-white">{live.episodeCounts[s] || 0}</span> {s}
                </span>
              ))}
            </div>
          )}
          {activeId === 'review' && live?.lastCycle && (
            <span className="text-[10px] px-2 py-1 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 flex-shrink-0">
              Cycle gần nhất: <span className="font-bold text-white">#{live.lastCycle.id}</span>
            </span>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex-shrink-0 px-4 sm:px-6 pb-3">
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {Object.values(NODE_TYPES).map(t => (
            <div key={t.label} className="inline-flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${t.dot}`} />
              <span className="text-[10px] text-gray-500">{t.label}</span>
            </div>
          ))}
          <div className="inline-flex items-center gap-1.5">
            <span className="w-3 h-px bg-orange-400/70" style={{ borderTop: '1px dashed rgba(251,146,60,0.7)' }} />
            <span className="text-[10px] text-gray-500">vòng lặp feedback</span>
          </div>
        </div>
      </div>

      {/* Main: graph + panel */}
      <div className="flex-1 min-h-0 px-4 sm:px-6 pb-5 flex gap-4 relative">
        <div className="flex-1 min-w-0 min-h-0">
          <PipelineGraph
            pipeline={pipeline}
            selectedId={selectedId}
            reachable={reachable}
            onSelect={handleSelect}
            flowByNode={flowByNode}
          />
        </div>

        {/* Desktop panel */}
        <div className="hidden lg:block">
          <AnimatePresence mode="wait">
            {selectedNode && (
              <DetailPanel key={selectedNode.id} node={selectedNode} pipelineAccent={pipeline.accent} onClose={() => setSelectedId(null)} />
            )}
          </AnimatePresence>
          {!selectedNode && (
            <div className="w-[360px] rounded-2xl border border-dashed border-gray-800 bg-gray-900/30 p-4 flex flex-col items-center justify-center text-center gap-2 h-full min-h-[200px]">
              <Activity size={20} className="text-gray-600" />
              <p className="text-xs text-gray-500">Chọn một node bất kỳ để xem chi tiết & tinh chỉnh tham số.</p>
            </div>
          )}
        </div>

        {/* Mobile drawer */}
        <AnimatePresence>
          {selectedNode && mobilePanel && (
            <>
              <motion.div
                className="lg:hidden fixed inset-0 bg-black/60 z-40"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                onClick={() => setMobilePanel(false)}
              />
              <motion.div
                className="lg:hidden fixed bottom-0 left-0 right-0 z-50 p-3 max-h-[85vh] overflow-y-auto"
                style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
                initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
                transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              >
                <DetailPanel node={selectedNode} pipelineAccent={pipeline.accent} onClose={() => setMobilePanel(false)} />
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
