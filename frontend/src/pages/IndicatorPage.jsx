/**
 * Chỉ Báo Hoạt Động — Mission Control.
 *
 * Visual: phòng điều khiển — gauge tròn + radar quét tròn cho modules,
 * đèn LED neon, font mono. Logic data/polling giữ như cũ (orchestrator blocking).
 *
 * 3 tab:
 *  - Radar:        radar tròn quét modules đang chạy + live state machine
 *  - Module Grid:  LED card mỗi module (count/calls_24h/avg/success_rate)
 *  - Recent Runs:  10 run gần nhất + bar chart section char-contribution
 */
import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Play, Loader2, RefreshCw, X, Zap, AlertCircle,
  ChevronDown, ChevronRight, Clock, Box, Crosshair, Radio, ArrowUpRight,
} from 'lucide-react'
import { indicatorApi, orchestratorApi, universeApi } from '@/lib/api'
import { asArray } from '@/lib/normalize'
import { useAuth } from '@/contexts/AuthContext'
import { BTN_PRIMARY, BTN_GHOST } from '@/lib/uiTokens'
import Tooltip from '@/components/Tooltip'
import toast from 'react-hot-toast'

// Node/section → section_sizes key (cho activity light từ indicators.modules)
const NODE_SECTION = {
  memory:    'library_context',
  lore:      'arc_state',
  formula:   'formula',
  technique: 'technique',
  platform:  'platform',
  founder:   'voice',
}

// Module key → route để "nhảy nhanh" tới trang cấu hình khi phát hiện module
// chưa setup. Các key không có trang cấu hình riêng (rules, rag, emotion...) bị
// bỏ qua → nút "Đi đến module" sẽ ẩn, không dẫn link chết.
const MODULE_ROUTE = {
  // core
  formula:   '/formula',
  technique: '/technique',
  platform:  '/platform',
  voice:     '/voice',
  failure:   '/failure',
  universe:  '/universe',
  // supplemental (những kho Founder tự cấu hình — đích nhảy chính)
  drama:       '/drama',
  sociology:   '/sociology',
  truth:       '/truth',
  audience:    '/audience',
  power:       '/power',
  evolution:   '/evolution',
  open_system: '/open',
  event:       '/events',
  ext_library: '/library',
  community:   '/community',
  society:     '/society',
  // narrative sections
  canvas:       '/canvas',
  arc_state:    '/arc',
  lore_history: '/arc',
}

function routeForModule(mod) {
  if (!mod) return null
  return MODULE_ROUTE[mod.key] || MODULE_ROUTE[mod.section_key] || null
}

// Live state machine: episode status → tập node đang "running"
const STATUS_ORDER = ['queued', 'generating', 'scripted', 'assembling', 'rough_cut', 'approved', 'published']
const RUNNING_SET_BY_STATUS = {
  queued:      ['trigger', 'guard'],
  generating:  ['trigger', 'guard', 'rules', 'memory', 'lore', 'formula', 'technique', 'platform', 'founder', 'gemini'],
  scripted:    ['trigger', 'guard', 'rules', 'memory', 'lore', 'formula', 'technique', 'platform', 'founder', 'gemini', 'save'],
  assembling:  ['trigger', 'guard', 'rules', 'memory', 'lore', 'formula', 'technique', 'platform', 'founder', 'gemini', 'save', 'stageA', 'stageB'],
  rough_cut:   ['trigger', 'guard', 'rules', 'memory', 'lore', 'formula', 'technique', 'platform', 'founder', 'gemini', 'save', 'stageA', 'stageB', 'qc'],
  approved:    ['trigger', 'guard', 'rules', 'memory', 'lore', 'formula', 'technique', 'platform', 'founder', 'gemini', 'save', 'stageA', 'stageB', 'qc', 'thumbnail', 'distribution'],
  published:   ['trigger', 'guard', 'rules', 'memory', 'lore', 'formula', 'technique', 'platform', 'founder', 'gemini', 'save', 'stageA', 'stageB', 'qc', 'thumbnail', 'distribution', 'analytics'],
}
// ─── LED states ───────────────────────────────────────────────────────────────
const LED = {
  active:  { hex: '#34d399', rgb: '52,211,153',  label: 'Hoạt động (24h)' },
  running: { hex: '#38bdf8', rgb: '56,189,248',  label: 'Đang chạy' },
  idle:    { hex: '#fbbf24', rgb: '251,191,36',  label: 'Nghỉ (có data)' },
  empty:   { hex: '#f87171', rgb: '248,113,113', label: 'Trống / critical' },
  off:     { hex: '#4b5563', rgb: '75,85,99',    label: 'Tắt' },
}

function Led({ state, size = 11, pulse }) {
  const c = LED[state] || LED.off
  const shouldPulse = pulse ?? (state === 'active' || state === 'running')
  return (
    <span
      className={`inline-block rounded-full ${shouldPulse ? 'animate-pulse' : ''}`}
      style={{
        width: size, height: size, background: c.hex,
        boxShadow: `0 0 ${size}px rgba(${c.rgb},0.9), 0 0 ${size * 2}px rgba(${c.rgb},0.45)`,
      }}
    />
  )
}

// ─── Time-ago ─────────────────────────────────────────────────────────────────
function timeAgo(iso) {
  if (!iso) return '—'
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return '—'
  const s = Math.max(0, Math.floor((Date.now() - then) / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}p`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  return `${Math.floor(s / 86400)}d`
}

function statusRank(s) {
  const i = STATUS_ORDER.indexOf(s)
  return i < 0 ? -1 : i
}

// ══════════════════════════════════════════════════════════════════════════════
// Radial gauge (analog HUD)
// ══════════════════════════════════════════════════════════════════════════════
function RadialGauge({ value, label }) {
  const v = Math.max(0, Math.min(100, value || 0))
  const r = 70, stroke = 10, c = 2 * Math.PI * r
  const offset = c * (1 - v / 100)
  const colorHex = v >= 70 ? LED.active.hex : v >= 40 ? LED.idle.hex : LED.empty.hex
  const colorRgb = v >= 70 ? LED.active.rgb : v >= 40 ? LED.idle.rgb : LED.empty.rgb
  return (
    <div className="relative flex-shrink-0 w-[104px] h-[104px] sm:w-[140px] sm:h-[140px] lg:w-[168px] lg:h-[168px]">
      <svg width="100%" height="100%" viewBox="0 0 168 168" className="-rotate-90">
        {/* outer tick ring (rotating, decorative) */}
        <circle cx="84" cy="84" r="80" fill="none" stroke="rgba(56,189,248,0.08)" strokeWidth="1"
          strokeDasharray="2 6" />
        {/* track */}
        <circle cx="84" cy="84" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
        {/* value arc */}
        <circle cx="84" cy="84" r={r} fill="none" stroke={colorHex} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={offset}
          style={{ filter: `drop-shadow(0 0 6px rgba(${colorRgb},0.8))`, transition: 'stroke-dashoffset 0.8s ease' }} />
      </svg>
      {/* center readout */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono font-bold text-lg sm:text-2xl lg:text-3xl" style={{ color: colorHex, textShadow: `0 0 12px rgba(${colorRgb},0.6)` }}>
          {Math.round(v)}<span className="text-[10px] sm:text-xs lg:text-base">%</span>
        </span>
        <span className="text-[7px] sm:text-[8px] lg:text-[9px] uppercase tracking-widest text-gray-500 mt-0.5">{label}</span>
      </div>
      {/* rotating scan tick */}
      <motion.div className="absolute inset-0 pointer-events-none"
        animate={{ rotate: 360 }} transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
        style={{
          background: `conic-gradient(from 0deg, rgba(${colorRgb},0) 0deg, rgba(${colorRgb},0) 340deg, rgba(${colorRgb},0.18) 358deg, rgba(${colorRgb},0) 360deg)`,
          borderRadius: '50%',
        }} />
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// Radar — modules trên vòng tròn + sweep quét
// ══════════════════════════════════════════════════════════════════════════════
const RADAR_SIZE = 460
const RADAR_CENTER = RADAR_SIZE / 2
const RADAR_RADIUS = 178

// Vùng bán kính theo trạng thái (center ± spread). Các band KHÔNG chồng nhau →
// vẫn giữ tương quan "ngoài = chưa cấu hình, giữa = đã cấu hình, trong = đang chạy",
// nhưng mỗi blip được jitter ổn định trong band → trông như radar thật, không dập 1 vòng.
const RADAR_BANDS = {
  running: { center: 50,  spread: 12 },
  active:  { center: 55,  spread: 14 },
  idle:    { center: 115, spread: 20 },
  empty:   { center: 162, spread: 16 },
  off:     { center: 162, spread: 16 },
}

// FNV-1a hash → 0..1 ổn định theo string. Dùng cho jitter bán kính/góc của mỗi
// module: vị trí tản ra nhưng KHÔNG nhảy mỗi lần re-render (Math.random sẽ gây flicker).
function hash01(s) {
  let h = 2166136261
  for (let i = 0; i < (s || '').length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967295
}

function Radar({ modules, runningSections, liveStatus, selectedKey, onSelect, onGoToModule }) {
  const count = modules.length
  const canvasWrapRef = useRef(null)
  const [canvasScale, setCanvasScale] = useState(1)

  useLayoutEffect(() => {
    const el = canvasWrapRef.current
    if (!el) return
    const update = () => {
      const w = el.getBoundingClientRect().width
      if (w) setCanvasScale(Math.min(1, w / RADAR_SIZE))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Vị trí mỗi module: bán kính theo BAND trạng thái + jitter ổn định (hash key),
  // góc chia đều theo index + jitter nhỏ. Kết quả: blip tản ra nhiều vị trí như
  // radar thật, nhưng vẫn giữ tương quan tầng (trong=chạy, giữa=cấu hình, ngoài=trống)
  // và không chồng nhau (góc gốc phân biệt, jitter ≤ 30% khoảng cách góc).
  const positioned = useMemo(() => {
    const spacingDeg = count > 1 ? 360 / count : 360
    const angleJitterMag = Math.min(5, spacingDeg * 0.3)
    return modules.map((mod, i) => {
      const isRunning = runningSections.has(mod.section_key)
      let light = 'off'
      if (isRunning) light = 'running'
      else if (mod.calls > 0) light = 'active'
      else if ((mod.count || 0) > 0) light = 'idle'
      else light = 'empty'
      const band = RADAR_BANDS[light] || RADAR_BANDS.off
      const keySeed = mod.key || mod.section_key || `m${i}`
      const r = band.center + (hash01(keySeed) - 0.5) * 2 * band.spread
      const baseAngle = -90 + (count > 1 ? (i / count) * 360 : 0)
      const angle = (baseAngle + (hash01(keySeed + '~a') - 0.5) * 2 * angleJitterMag) * (Math.PI / 180)
      const x = RADAR_CENTER + r * Math.cos(angle)
      const y = RADAR_CENTER + r * Math.sin(angle)
      return { mod, x, y, light, isRunning }
    })
  }, [modules, runningSections, count])

  return (
    <div className="flex flex-col items-center gap-4">
      {/* live banner */}
      <div className="flex items-center gap-2 flex-wrap justify-center">
        {liveStatus ? (
          <span className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-cyan-300 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-400/40"
            style={{ boxShadow: '0 0 16px rgba(56,189,248,0.25)' }}>
            <Radio size={13} className="animate-pulse" />
            PHASE: <span className="text-white">{liveStatus.toUpperCase()}</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-gray-400 px-3 py-1.5 rounded-full bg-gray-900/60 border border-gray-800">
            <Crosshair size={13} /> STANDBY — quét chỉ báo 24h
          </span>
        )}
      </div>

      {/* radar canvas — wrapper scales the fixed-460 coordinate space down to fit narrow viewports */}
      <div ref={canvasWrapRef} className="relative w-full mx-auto" style={{ maxWidth: RADAR_SIZE, aspectRatio: '1 / 1' }}>
      <div className="absolute top-0 left-0" style={{ width: RADAR_SIZE, height: RADAR_SIZE, transform: `scale(${canvasScale})`, transformOrigin: 'top left' }}>
        {/* glow ring when live */}
        {liveStatus && (
          <motion.div className="absolute inset-8 rounded-full pointer-events-none"
            animate={{ opacity: [0.15, 0.4, 0.15] }} transition={{ duration: 2, repeat: Infinity }}
            style={{ boxShadow: '0 0 60px rgba(56,189,248,0.5) inset' }} />
        )}

        {/* rings + crosshair */}
        <svg width={RADAR_SIZE} height={RADAR_SIZE} className="absolute inset-0">
          <defs>
            <radialGradient id="radar-bg" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(56,189,248,0.06)" />
              <stop offset="70%" stopColor="rgba(56,189,248,0.02)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0)" />
            </radialGradient>
          </defs>
          <circle cx={RADAR_CENTER} cy={RADAR_CENTER} r={RADAR_RADIUS + 16} fill="url(#radar-bg)" />
          {[60, 120, RADAR_RADIUS].map((r, i) => (
            <circle key={i} cx={RADAR_CENTER} cy={RADAR_CENTER} r={r} fill="none"
              stroke="rgba(56,189,248,0.14)" strokeWidth="1" />
          ))}
          {/* crosshair */}
          <line x1={RADAR_CENTER} y1={RADAR_CENTER - RADAR_RADIUS - 12} x2={RADAR_CENTER} y2={RADAR_CENTER + RADAR_RADIUS + 12}
            stroke="rgba(56,189,248,0.1)" strokeWidth="1" />
          <line x1={RADAR_CENTER - RADAR_RADIUS - 12} y1={RADAR_CENTER} x2={RADAR_CENTER + RADAR_RADIUS + 12} y2={RADAR_CENTER}
            stroke="rgba(56,189,248,0.1)" strokeWidth="1" />
          <line x1={RADAR_CENTER - 130} y1={RADAR_CENTER - 130} x2={RADAR_CENTER + 130} y2={RADAR_CENTER + 130}
            stroke="rgba(56,189,248,0.06)" strokeWidth="1" />
          <line x1={RADAR_CENTER + 130} y1={RADAR_CENTER - 130} x2={RADAR_CENTER - 130} y2={RADAR_CENTER + 130}
            stroke="rgba(56,189,248,0.06)" strokeWidth="1" />
        </svg>

        {/* rotating sweep */}
        <motion.div className="absolute inset-0 pointer-events-none"
          animate={{ rotate: 360 }} transition={{ duration: 4.5, repeat: Infinity, ease: 'linear' }}
          style={{
            borderRadius: '50%',
            background: 'conic-gradient(from 0deg, rgba(52,211,153,0) 0deg, rgba(52,211,153,0) 300deg, rgba(52,211,153,0.28) 355deg, rgba(52,211,153,0) 360deg)',
            maskImage: 'radial-gradient(circle, black 0%, black 88%, transparent 89%)',
            WebkitMaskImage: 'radial-gradient(circle, black 0%, black 88%, transparent 89%)',
          }} />

        {/* center core */}
        <div className="absolute" style={{ left: RADAR_CENTER, top: RADAR_CENTER, transform: 'translate(-50%,-50%)' }}>
          <div className="relative flex items-center justify-center" style={{ width: 56, height: 56 }}>
            <motion.div className="absolute inset-0 rounded-full border"
              animate={{ scale: [1, 1.6], opacity: [0.6, 0] }} transition={{ duration: 2, repeat: Infinity }}
              style={{ borderColor: liveStatus ? 'rgba(56,189,248,0.6)' : 'rgba(52,211,153,0.5)' }} />
            <div className="rounded-full flex items-center justify-center"
              style={{
                width: 44, height: 44,
                background: liveStatus ? 'rgba(56,189,248,0.12)' : 'rgba(52,211,153,0.1)',
                border: `1px solid ${liveStatus ? 'rgba(56,189,248,0.5)' : 'rgba(52,211,153,0.4)'}`,
              }}>
              <span className="font-mono text-[10px] font-bold text-white">
                {liveStatus ? liveStatus.slice(0, 4).toUpperCase() : `${count}`}
              </span>
            </div>
          </div>
        </div>

        {/* blips */}
        {positioned.map(({ mod, x, y, light, isRunning }) => {
          const c = LED[light]
          const isSel = mod.key === selectedKey
          return (
            <button key={mod.key}
              onClick={() => onSelect(mod.key === selectedKey ? null : mod.key)}
              className="absolute group flex items-center justify-center"
              style={{ left: x, top: y, transform: 'translate(-50%,-50%)', width: 40, height: 40 }}
            >
              {/* selection / running ring */}
              {(isSel || isRunning) && (
                <motion.div className="absolute rounded-full"
                  animate={{ scale: [1, 1.5], opacity: [0.7, 0] }} transition={{ duration: 1.6, repeat: Infinity }}
                  style={{ width: 22, height: 22, border: `1px solid rgba(${c.rgb},0.7)` }} />
              )}
              <Tooltip text={`${mod.label} · ${c.label}${mod.calls ? ` · ${mod.calls} lượt` : ''}`} position="top" delay={120}>
                <span className="rounded-full transition-transform group-hover:scale-150"
                  style={{
                    width: isRunning ? 12 : 10, height: isRunning ? 12 : 10,
                    background: c.hex,
                    boxShadow: `0 0 8px rgba(${c.rgb},0.95), 0 0 18px rgba(${c.rgb},0.5)`,
                  }} />
              </Tooltip>
            </button>
          )
        })}
      </div>
      </div>

      {/* legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 justify-center">
        {Object.entries(LED).map(([k, c]) => (
          <div key={k} className="inline-flex items-center gap-1.5">
            <Led state={k} size={8} pulse={false} />
            <span className="text-[10px] font-mono text-gray-500">{c.label}</span>
          </div>
        ))}
      </div>
      <p className="text-[10px] font-mono text-gray-600 text-center max-w-xl leading-relaxed">
        Khoảng cách tâm = mức cấu hình:&nbsp;
        <span className="text-emerald-400">gần</span> = đang chạy ·&nbsp;
        <span className="text-amber-400">giữa</span> = đã cấu hình ·&nbsp;
        <span className="text-red-400">ngoài</span> = chưa cấu hình (cần setup)
      </p>

      {/* selected blip detail */}
      <AnimatePresence>
        {selectedKey && (() => {
          const mod = modules.find(m => m.key === selectedKey)
          if (!mod) return null
          const light = runningSections.has(mod.section_key) ? 'running'
            : mod.calls > 0 ? 'active' : (mod.count > 0 ? 'idle' : 'empty')
          const route = routeForModule(mod)
          const needsSetup = light === 'empty' || light === 'idle'
          return (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
              className="w-full max-w-xl rounded-2xl border p-4 flex items-start gap-3"
              style={{ borderColor: `rgba(${LED[light].rgb},0.35)`, background: `rgba(${LED[light].rgb},0.05)` }}>
              <span className="mt-1.5"><Led state={light} size={14} /></span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <p className="text-sm font-bold text-white">{mod.label}</p>
                  <span className="text-[10px] font-mono text-gray-500">{mod.section_key || mod.key}</span>
                  <span className="text-[10px] font-mono font-semibold" style={{ color: LED[light].hex }}>{LED[light].label}</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  <Stat k="Bản ghi" v={(mod.count || 0).toLocaleString()} />
                  <Stat k="Calls 24h" v={(mod.calls || 0).toLocaleString()} />
                  <Stat k="TB ký tự" v={mod.avg_chars ? mod.avg_chars.toLocaleString() : '—'} />
                  <Stat k="Thành công" v={mod.success_rate != null ? `${mod.success_rate}%` : '—'} />
                  <Stat k="Cuối" v={timeAgo(mod.last_activity_at)} />
                </div>
                {route && (
                  <button onClick={() => onGoToModule?.(mod)}
                    className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-mono font-bold px-3 py-1.5 rounded-lg transition-all"
                    style={{
                      color: needsSetup ? '#fff' : LED[light].hex,
                      background: needsSetup
                        ? `rgba(${LED[light].rgb},0.85)`
                        : `rgba(${LED[light].rgb},0.12)`,
                      border: `1px solid rgba(${LED[light].rgb},0.5)`,
                      boxShadow: needsSetup ? `0 0 14px rgba(${LED[light].rgb},0.45)` : 'none',
                    }}>
                    <ArrowUpRight size={13} />
                    {needsSetup ? 'CẤU HÌNH NGAY' : 'Mở module'}
                  </button>
                )}
              </div>
              <button onClick={() => onSelect(null)} className="btn-icon flex-shrink-0 max-lg:min-w-[44px] max-lg:min-h-[44px] max-lg:flex max-lg:items-center max-lg:justify-center"><X size={15} /></button>
            </motion.div>
          )
        })()}
      </AnimatePresence>
    </div>
  )
}

function Stat({ k, v }) {
  return (
    <div className="rounded-lg bg-black/40 border border-gray-800 px-2 py-1">
      <p className="text-[9px] text-gray-600 uppercase tracking-wider">{k}</p>
      <p className="text-[11px] text-gray-200 font-mono font-semibold">{v}</p>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// Tab 2 — Module Grid (LED panels)
// ══════════════════════════════════════════════════════════════════════════════
function ModulePanel({ mod, onOpen }) {
  const light = mod.active ? 'active' : (mod.count > 0 ? 'idle' : 'empty')
  const c = LED[light]
  const route = routeForModule(mod)
  return (
    <button onClick={onOpen} disabled={!route}
      className="text-left rounded-xl border bg-black/40 hover:bg-black/60 p-3 transition-colors flex flex-col gap-2 relative overflow-hidden disabled:cursor-default disabled:hover:bg-black/40"
      style={{ borderColor: `rgba(${c.rgb},0.25)` }}>
      {/* top accent strip */}
      <span className="absolute top-0 left-0 right-0 h-px" style={{ background: c.hex, opacity: 0.6 }} />
      <div className="flex items-start gap-2">
        <span className="mt-1"><Led state={light} size={10} /></span>
        <div className="flex-1 min-w-0">
          <p className="text-[12px] font-semibold text-gray-100 leading-tight truncate">{mod.label}</p>
          <p className="text-[9px] text-gray-600 font-mono truncate">{mod.section_key || mod.key}</p>
        </div>
        {route ? (
          <ArrowUpRight size={14} className="text-gray-500 flex-shrink-0" />
        ) : (
          <span className="text-[9px] font-mono font-bold uppercase" style={{ color: c.hex }}>{mod.status}</span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-1">
        <Stat k="Bản ghi" v={(mod.count || 0).toLocaleString()} />
        <Stat k="Calls 24h" v={(mod.calls || 0).toLocaleString()} />
        <Stat k="TB ký tự" v={mod.avg_chars ? mod.avg_chars.toLocaleString() : '—'} />
        <Stat k="Thành công" v={mod.success_rate != null ? `${mod.success_rate}%` : '—'} />
      </div>
    </button>
  )
}

function ModuleGrid({ indicators, onGoToModule }) {
  const modules = asArray(indicators?.modules)
  if (!modules.length) return <EmptyState icon={Box} text="Chưa có dữ liệu module. Chạy Full Flow để thu chỉ báo." />
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
      {modules.map(mod => (
        <ModulePanel key={mod.key} mod={mod}
          onOpen={() => { const r = routeForModule(mod); if (r) onGoToModule?.(mod) }} />
      ))}
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// Tab 3 — Recent Runs (neon bars)
// ══════════════════════════════════════════════════════════════════════════════
function RunCard({ run }) {
  const [open, setOpen] = useState(false)
  const sections = asArray(run.sections)
  const maxChars = sections.reduce((mx, s) => Math.max(mx, s.chars || 0), 0)
  return (
    <div className="rounded-xl border border-gray-800 bg-black/40 overflow-hidden">
      <button onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-3.5 py-2.5 hover:bg-black/40 transition-colors text-left">
        {open ? <ChevronDown size={14} className="text-gray-500 flex-shrink-0" /> : <ChevronRight size={14} className="text-gray-500 flex-shrink-0" />}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex-1 min-w-0 text-[12px] font-semibold text-gray-100 truncate font-mono">
              {run.universe_name || '—'}{run.episode_number ? ` · E${run.episode_number}` : ''}
            </span>
            {run.schema_valid === false && (
              <span className="inline-flex items-center gap-1 text-[9px] font-mono text-red-400 px-1.5 py-0.5 rounded bg-red-500/10 border border-red-500/30 flex-shrink-0">
                <AlertCircle size={9} /> FAIL
              </span>
            )}
          </div>
          <p className="text-[10px] text-gray-600 font-mono">
            {run.model_name || '—'} · {run.duration_ms ? `${run.duration_ms}ms` : '—'} · {timeAgo(run.created_at)}
          </p>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-[12px] font-bold text-cyan-300 font-mono" style={{ textShadow: '0 0 8px rgba(56,189,248,0.5)' }}>
            {(run.total_chars || 0).toLocaleString()}
          </p>
          <p className="text-[9px] text-gray-600 font-mono">chars · {sections.length} mod</p>
        </div>
      </button>
      <AnimatePresence>
        {open && sections.length > 0 && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-gray-800">
            <div className="px-3.5 py-2.5 flex flex-col gap-1.5">
              {sections.map((s, i) => {
                const pct = maxChars > 0 ? Math.max(2, Math.round((s.chars / maxChars) * 100)) : 0
                return (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-gray-400 w-16 sm:w-32 truncate flex-shrink-0">{s.label}</span>
                    <div className="flex-1 h-3 rounded-sm bg-black/60 border border-gray-800 overflow-hidden">
                      <div className="h-full"
                        style={{
                          width: `${pct}%`,
                          background: 'linear-gradient(90deg, rgba(167,139,250,0.85), rgba(56,189,248,0.85))',
                          boxShadow: '0 0 6px rgba(56,189,248,0.5)',
                        }} />
                    </div>
                    <span className="text-[10px] text-gray-300 font-mono w-12 text-right flex-shrink-0">{(s.chars || 0).toLocaleString()}</span>
                  </div>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function RecentRuns({ indicators }) {
  const runs = asArray(indicators?.recent_runs)
  if (!runs.length) return <EmptyState icon={Clock} text="Chưa có run nào được ghi lại." />
  return (
    <div className="flex flex-col gap-2 max-w-3xl">
      <p className="text-[11px] text-gray-500 font-mono px-1">
        ▸ 10 run gần nhất — bấm để xem module nào đóng góp bao nhiêu ký tự
      </p>
      {runs.map(r => <RunCard key={r.id} run={r} />)}
    </div>
  )
}

// ─── Empty state ──────────────────────────────────────────────────────────────
function EmptyState({ icon: Icon, text }) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-2 py-16">
      <Icon size={28} className="text-gray-600" />
      <p className="text-xs text-gray-500 font-mono">{text}</p>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// Run modal
// ══════════════════════════════════════════════════════════════════════════════
function RunModal({ open, onClose, onStarted }) {
  const [universes, setUniverses] = useState([])
  const [universeId, setUniverseId] = useState('')
  const [hint, setHint] = useState('')
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState(null)

  useEffect(() => {
    if (!open) return
    setErr(null)
    universeApi.listUniverses()
      .then(r => {
        const items = asArray(r?.data)
        const active = items.filter(u => !u.status || u.status === 'active')
        setUniverses(active.length ? active : items)
        setUniverseId(active[0]?.id || items[0]?.id || '')
      })
      .catch(() => { setUniverses([]); setErr('Không tải được danh sách vũ trụ') })
  }, [open])

  const submit = () => {
    if (!universeId) { setErr('Chọn vũ trụ trước'); return }
    // Backend OrchestratorRunRequest expects `extra_instructions` (không phải `hint`).
    const body = { extra_instructions: hint.trim() }
    // Bắt đầu radar NGAY LẬP TỨC, không chờ blocking run — chạy lâu / timeout
    // vẫn không giết được radar vì watchRun chạy song song và tự dò episode.
    onStarted?.(universeId, orchestratorApi.run(universeId, body))
    onClose?.()
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 bg-black/70 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="pointer-events-auto w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-cyan-500/30 bg-gray-950 p-5 flex flex-col gap-3"
              style={{ boxShadow: '0 0 40px rgba(56,189,248,0.15)' }}>
              <div className="flex items-center gap-2">
                <Zap size={16} className="text-cyan-400" />
                <h3 className="text-sm font-bold text-white font-mono tracking-wide">CHẠY FULL FLOW</h3>
                <button onClick={onClose} className="btn-icon ml-auto max-lg:min-w-[44px] max-lg:min-h-[44px] max-lg:flex max-lg:items-center max-lg:justify-center"><X size={15} /></button>
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-gray-500 mb-1.5">Vũ trụ đích</label>
                <select value={universeId} onChange={e => setUniverseId(e.target.value)}
                  className="w-full px-3 py-2 min-h-[44px] bg-black border border-gray-700 rounded-xl text-sm text-gray-200 font-mono focus:outline-none focus:border-cyan-500/50">
                  {universes.length === 0 && <option value="">— không có vũ trụ —</option>}
                  {universes.map(u => <option key={u.id} value={u.id}>{u.name || `Universe #${u.id}`}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-gray-500 mb-1.5">Chỉ dẫn thêm (tuỳ chọn)</label>
                <textarea value={hint} onChange={e => setHint(e.target.value)} rows={3} placeholder="VD: tập này cần nhấn mạnh drama gia đình…"
                  className="w-full px-3 py-2 bg-black border border-gray-700 rounded-xl text-sm text-gray-200 resize-none focus:outline-none focus:border-cyan-500/50" />
              </div>
              {err && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-red-400 px-2 py-1 rounded-lg bg-red-500/10 border border-red-500/30">
                  <AlertCircle size={11} /> {err}
                </span>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button onClick={onClose} className={BTN_GHOST}>Huỷ</button>
                <button onClick={submit} disabled={loading || !universeId} className={BTN_PRIMARY}>
                  {loading ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
                  {loading ? 'Đang chạy...' : 'Chạy'}
                </button>
              </div>
              <p className="text-[10px] text-gray-600 font-mono leading-relaxed">
                ▸ Orchestrator chạy blocking (tối đa 2 phút). Radar sẽ sáng blip theo tiến trình episode.
              </p>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// PAGE
// ══════════════════════════════════════════════════════════════════════════════
const TABS = [
  { id: 'radar', label: 'Radar' },
  { id: 'grid',  label: 'Module Grid' },
  { id: 'runs',  label: 'Recent Runs' },
]

export default function IndicatorPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const navigate = useNavigate()
  const [tab, setTab] = useState('radar')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [lastRefresh, setLastRefresh] = useState(null)
  const [runModal, setRunModal] = useState(false)
  const [running, setRunning] = useState(false)
  const [liveStatus, setLiveStatus] = useState(null)
  const [selectedKey, setSelectedKey] = useState(null)
  const pollRef = useRef(null)
  const watchCheckRef = useRef(null)

  const goToModule = useCallback((mod) => {
    const route = routeForModule(mod)
    if (route) navigate(route)
  }, [navigate])

  const fetchIndicators = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const r = await indicatorApi.get(24)
      setData(r?.data || null)
      setLastRefresh(new Date().toISOString())
    } catch {
      // silent — empty states
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => { fetchIndicators() }, [fetchIndicators])

  const derivedLiveStatus = useMemo(() => {
    if (running) return liveStatus
    const eps = asArray(data?.running)
    if (!eps.length) return null
    let best = -1, bestStatus = null
    for (const ep of eps) {
      const r = statusRank(ep.status)
      if (r > best) { best = r; bestStatus = ep.status }
    }
    return bestStatus
  }, [data, running, liveStatus])

  const startPolling = useCallback(() => {
    if (pollRef.current) return
    pollRef.current = setInterval(async () => {
      try {
        const r = await orchestratorApi.listEpisodes({ limit: 5 })
        const items = asArray(r?.data?.items || r?.data)
        if (!items.length) return
        const newest = items[0]
        if (newest?.status && STATUS_ORDER.includes(newest.status)) setLiveStatus(newest.status)
      } catch { /* ignore */ }
    }, 2000)
  }, [])

  const stopPolling = useCallback(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
  }, [])

  useEffect(() => () => {
    stopPolling()
    // watchRun()'s own interval is separate from pollRef/stopPolling() — clear it
    // too, or it keeps firing listEpisodes() every 2s for up to 5 minutes after
    // the user navigates away from /indicator mid-run.
    if (watchCheckRef.current) { clearInterval(watchCheckRef.current); watchCheckRef.current = null }
  }, [stopPolling])

  const watchRun = useCallback(async (runPromise) => {
    setRunning(true)
    setLiveStatus('queued')
    setTab('radar')
    setSelectedKey(null)
    startPolling()
    const deadline = Date.now() + 300000
    const stop = () => { clearInterval(watchCheckRef.current); watchCheckRef.current = null; stopPolling(); setRunning(false) }
    watchCheckRef.current = setInterval(async () => {
      try {
        const r = await orchestratorApi.listEpisodes({ limit: 5 })
        const items = asArray(r?.data?.items || r?.data)
        const st = items[0]?.status
        if (['scripted', 'approved', 'published', 'assembling', 'rough_cut'].includes(st) || Date.now() > deadline) {
          if (st) setLiveStatus(st)
          stop()
          await fetchIndicators(true)
          setTimeout(() => setLiveStatus(null), 6000)
        }
      } catch { /* ignore */ }
    }, 2000)
    // Blocking run chạy ở background — timeout không được phép giết radar.
    try {
      await runPromise
    } catch (e) {
      const detail = e?.response?.data?.detail
      if (e?.code === 'ECONNABORTED' || /timeout/i.test(e?.message || '')) {
        // Server vẫn có thể đang xử lý → radar tiếp tục dò, chỉ thông báo nhẹ.
        toast('⏳ Orchestrator chạy lâu hơn dự kiến — radar vẫn theo dõi…')
      } else {
        // Lỗi cứng (blocked / 500…) → dừng radar, báo rõ.
        stop()
        setLiveStatus(null)
        if (detail?.blocked) toast.error(`🔴 Bị chặn: ${asArray(detail.blockers).map(b => b.label).join(', ')}`)
        else toast.error(typeof detail === 'string' ? detail : (detail?.message || 'Orchestrator thất bại'))
        await fetchIndicators(true)
      }
    }
  }, [startPolling, stopPolling, fetchIndicators])

  // radar data prep
  const modules = asArray(data?.modules)
  const activeCount = data?.summary?.active_modules || 0
  const totalModules = data?.summary?.total_modules || 0
  const healthPct = totalModules > 0 ? (activeCount / totalModules) * 100 : 0

  const runningSections = useMemo(() => {
    const set = new Set()
    const st = derivedLiveStatus
    if (st) {
      const nodes = RUNNING_SET_BY_STATUS[st] || []
      for (const node of nodes) {
        const sec = NODE_SECTION[node]
        if (sec) set.add(sec)
      }
    }
    return set
  }, [derivedLiveStatus])

  const systemStatus = data?.system_status || '—'
  const sysBadge = {
    healthy:  { txt: 'NOMINAL',   cls: 'text-emerald-400', rgb: LED.active.rgb },
    warning:  { txt: 'WARNING',   cls: 'text-amber-400',   rgb: LED.idle.rgb },
    critical: { txt: 'CRITICAL',  cls: 'text-red-400',     rgb: LED.empty.rgb },
  }[systemStatus] || { txt: systemStatus.toUpperCase(), cls: 'text-gray-400', rgb: LED.off.rgb }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Hero band — mission control */}
      <div className="flex-shrink-0 px-4 sm:px-6 pt-4 pb-3">
        <div className="rounded-2xl border border-cyan-500/15 bg-gradient-to-br from-black via-gray-950 to-black p-4 relative overflow-hidden"
          style={{ boxShadow: 'inset 0 0 60px rgba(56,189,248,0.04)' }}>
          {/* scanline bg */}
          <div className="absolute inset-0 pointer-events-none opacity-30"
            style={{ backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(56,189,248,0.025) 2px, rgba(56,189,248,0.025) 3px)' }} />
          <div className="relative flex flex-col lg:flex-row items-center gap-4">
            {/* gauge */}
            <RadialGauge value={healthPct} label="SYSTEM HEALTH" />

            {/* center stats */}
            <div className="flex-1 min-w-0 flex flex-col gap-2 w-full">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono font-bold text-base text-white tracking-wide">CHỈ BÁO HOẠT ĐỘNG</span>
                <span className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${sysBadge.cls}`}
                  style={{ borderColor: `rgba(${sysBadge.rgb},0.4)`, background: `rgba(${sysBadge.rgb},0.08)`, textShadow: `0 0 8px rgba(${sysBadge.rgb},0.5)` }}>
                  ● {sysBadge.txt}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <HeroStat k="Module hoạt động" v={`${activeCount}/${totalModules}`} accent />
                <HeroStat k="Episode đang chạy" v={data?.summary?.running_episodes || 0} />
                <HeroStat k="Log 24h" v={(data?.summary?.total_logs || 0).toLocaleString()} />
                <HeroStat k="Run cuối" v={timeAgo(data?.summary?.last_run_at)} />
              </div>
              <div className="flex items-center flex-wrap gap-2">
                {isAdmin && (
                <button onClick={() => setRunModal(true)} disabled={running}
                  title="Chạy Orchestrator full flow (yêu cầu quyền Admin)"
                  className="inline-flex items-center gap-2 text-xs font-mono font-bold px-4 py-2 rounded-xl text-white disabled:opacity-50 min-h-[40px] transition-all"
                  style={{
                    background: 'linear-gradient(90deg, rgba(56,189,248,0.9), rgba(52,211,153,0.9))',
                    boxShadow: running ? '0 0 16px rgba(56,189,248,0.5)' : '0 0 12px rgba(56,189,248,0.25)',
                  }}>
                  {running ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                  {running ? 'EXECUTING…' : 'CHẠY FULL FLOW'}
                </button>
                )}
                <button onClick={() => fetchIndicators()} disabled={loading} className="btn-icon max-lg:min-w-[44px] max-lg:min-h-[44px] max-lg:flex max-lg:items-center max-lg:justify-center" title="Làm mới">
                  <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                </button>
                <span className="text-[10px] font-mono text-gray-600 sm:ml-auto">REFRESH {timeAgo(lastRefresh)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex-shrink-0 px-4 sm:px-6 pb-2 overflow-x-auto scrollbar-thin">
        <div className="inline-flex gap-1 p-1 rounded-xl bg-black/50 border border-gray-800">
          {TABS.map(t => {
            const active = t.id === tab
            return (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg text-xs font-mono font-semibold uppercase tracking-wider transition-colors whitespace-nowrap ${active ? 'text-cyan-300 bg-cyan-500/10' : 'text-gray-500 hover:text-gray-300'}`}
                style={active ? { boxShadow: 'inset 0 0 10px rgba(56,189,248,0.1)' } : undefined}>
                {t.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 px-4 sm:px-6 pb-5 overflow-y-auto scrollbar-thin">
        {tab === 'radar' && (
          <Radar modules={modules} runningSections={runningSections} liveStatus={derivedLiveStatus}
            selectedKey={selectedKey} onSelect={setSelectedKey} onGoToModule={goToModule} />
        )}
        {tab === 'grid' && <ModuleGrid indicators={data} onGoToModule={goToModule} />}
        {tab === 'runs' && <RecentRuns indicators={data} />}
      </div>

      <RunModal open={runModal} onClose={() => setRunModal(false)} onStarted={(_uid, runPromise) => watchRun(runPromise)} />
    </div>
  )
}

function HeroStat({ k, v, accent }) {
  return (
    <div className="rounded-lg border border-gray-800 bg-black/50 px-2.5 py-1.5">
      <p className="text-[9px] font-mono text-gray-600 uppercase tracking-wider">{k}</p>
      <p className={`text-sm font-mono font-bold ${accent ? 'text-cyan-300' : 'text-gray-200'}`}
        style={accent ? { textShadow: '0 0 8px rgba(56,189,248,0.4)' } : undefined}>{v}</p>
    </div>
  )
}
