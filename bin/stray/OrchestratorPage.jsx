?import { useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Bot, Play, Zap, Copy, Check, RefreshCw,
  AlertTriangle, XCircle, CheckCircle, Network,
  Trash2, ThumbsUp, ThumbsDown, Send,
  ChevronDown, ChevronUp, Clock, FileText, Film,
} from 'lucide-react'
import { universeApi, orchestratorApi, graphApi } from '@/lib/api'
import toast from 'react-hot-toast'

// --- Constants ---------------------------------------------------------------

const STATUS_META = {
  queued:     { label: 'H�ng ch?',   color: 'text-gray-400',    bg: 'bg-gray-500/10',    border: 'border-gray-500/20' },
  generating: { label: '�ang t?o',   color: 'text-yellow-400',  bg: 'bg-yellow-500/10',  border: 'border-yellow-500/20' },
  scripted:   { label: 'C� k?ch b?n',color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/20' },
  assembling: { label: 'L?p r�p',    color: 'text-orange-400',  bg: 'bg-orange-500/10',  border: 'border-orange-500/20' },
  rough_cut:  { label: 'C?n s?a',    color: 'text-purple-400',  bg: 'bg-purple-500/10',  border: 'border-purple-500/20' },
  approved:   { label: '�� duy?t',   color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
  published:  { label: '�� xu?t b?n',color: 'text-green-400',   bg: 'bg-green-500/10',   border: 'border-green-500/20' },
}

const STATUS_FILTERS = [
  { key: null,        label: 'T?t c?' },
  { key: 'scripted',  label: 'C� k?ch b?n' },
  { key: 'rough_cut', label: 'C?n s?a' },
  { key: 'approved',  label: '�� duy?t' },
  { key: 'published', label: '�� xu?t b?n' },
]

const GEN_STEPS = [
  '�?c B? Lu?t M�u & Lore�',
  'Truy v?n S? Sinh T?�',
  'T�nh to�n Arc & m�u thu?n�',
  'S�ng t�c k?ch b?n v?i Gemini�',
  'X�y d?ng timeline.json�',
]

// --- Sub-components ----------------------------------------------------------

function StatusBadge({ status, className = '' }) {
  const m = STATUS_META[status] || { label: status, color: 'text-gray-400', bg: 'bg-gray-500/10' }
  return (
    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${m.color} ${m.bg} ${className}`}>
      {m.label}
    </span>
  )
}

function JsonViewer({ data }) {
  const [copied, setCopied] = useState(false)
  const text = JSON.stringify(data, null, 2)
  const copy = () => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000) }
  return (
    <div className="relative">
      <button onClick={copy} className="absolute right-2 top-2 btn-ghost p-1 text-xs flex items-center gap-1 z-10">
        {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
        {copied ? '�� copy' : 'Copy'}
      </button>
      <pre className="text-xs text-brand-300 bg-black/30 rounded-xl p-4 pt-8 overflow-x-auto max-h-96 overflow-y-auto whitespace-pre-wrap">
        {text}
      </pre>
    </div>
  )
}

function RunningSteps({ step }) {
  return (
    <div className="mt-3 space-y-1.5">
      {GEN_STEPS.map((s, i) => (
        <div key={i} className={`flex items-center gap-2 text-xs transition-all duration-500 ${
          i < step ? 'text-emerald-400' : i === step ? 'text-yellow-400 animate-pulse' : 'text-white/20'
        }`}>
          {i < step
            ? <Check size={11} className="shrink-0" />
            : i === step
            ? <RefreshCw size={11} className="animate-spin shrink-0" />
            : <span className="w-[11px] shrink-0" />
          }
          {s}
        </div>
      ))}
    </div>
  )
}

function EpisodeCard({ ep, onClick, onDelete }) {
  const m = STATUS_META[ep.status] || STATUS_META.queued
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      whileHover={{ scale: 1.003 }}
      className={`card cursor-pointer hover:border-brand-500/40 transition-all group`}
      onClick={onClick}
    >
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-secondary font-mono">T?p {ep.episode_number}</span>
          <StatusBadge status={ep.status} />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-secondary">
            {ep.created_at ? new Date(ep.created_at).toLocaleDateString('vi-VN') : ''}
          </span>
          <button
            onClick={e => { e.stopPropagation(); onDelete(ep) }}
            className="opacity-0 group-hover:opacity-100 transition-opacity btn-ghost p-1 text-red-400 hover:text-red-300"
            title="Xo� t?p"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <h3 className="font-bold text-primary text-sm mb-1 line-clamp-2">
        {ep.title || '(Chua c� ti�u d?)'}
      </h3>

      {ep.hook_text && (
        <p className="text-xs text-brand-400 italic line-clamp-2 mb-2">"{ep.hook_text}"</p>
      )}

      <div className="flex flex-wrap gap-3 mt-1 text-xs text-secondary">
        {ep.conflict_delta !== undefined && ep.conflict_delta !== 0 && (
          <span className={ep.conflict_delta > 0 ? 'text-orange-400' : 'text-blue-400'}>
            {ep.conflict_delta > 0 ? '?' : '?'} M�u thu?n {ep.conflict_delta > 0 ? '+' : ''}{ep.conflict_delta}
          </span>
        )}
        {ep.voice_speed && ep.voice_speed !== 1.0 && (
          <span className="text-purple-400">Speed �{ep.voice_speed}</span>
        )}
        {ep.review_notes && (
          <span className="text-amber-400/70 flex items-center gap-1">
            <FileText size={10} /> C� ghi ch�
          </span>
        )}
        {ep.published_at && (
          <span className="text-green-400 flex items-center gap-1">
            <Film size={10} /> {new Date(ep.published_at).toLocaleDateString('vi-VN')}
          </span>
        )}
      </div>
    </motion.div>
  )
}

function EpisodeDetail({ ep: initialEp, onClose, onRefresh }) {
  const [ep, setEp] = useState(initialEp)
  const [tab, setTab] = useState('narrative')
  const [reviewNotes, setReviewNotes] = useState(initialEp.review_notes || '')
  const [saving, setSaving] = useState(false)

  const doUpdate = async (patch) => {
    setSaving(true)
    try {
      const r = await orchestratorApi.updateEpisode(ep.id, { ...patch, review_notes: reviewNotes })
      setEp(r.data)
      if (patch.status) toast.success(`�� c?p nh?t tr?ng th�i: ${STATUS_META[patch.status]?.label || patch.status}`)
      else toast.success('�� luu ghi ch�')
      onRefresh()
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'C?p nh?t th?t b?i')
    } finally { setSaving(false) }
  }

  const tabs = [
    { key: 'narrative', label: 'Narrative' },
    { key: 'script',    label: 'Script JSON' },
    { key: 'timeline',  label: 'Timeline JSON' },
    { key: 'actions',   label: 'H�nh �?ng' },
  ]

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="card w-full max-w-2xl max-h-[90vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal header */}
        <div className="flex items-start justify-between mb-4 flex-shrink-0">
          <div className="min-w-0 flex-1 pr-4">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="text-xs text-secondary font-mono">T?p {ep.episode_number}</span>
              <StatusBadge status={ep.status} />
              {ep.reviewed_at && (
                <span className="text-[10px] text-white/30">
                  Duy?t {new Date(ep.reviewed_at).toLocaleDateString('vi-VN')}
                </span>
              )}
              {ep.published_at && (
                <span className="text-[10px] text-green-400/60">
                  Xu?t b?n {new Date(ep.published_at).toLocaleDateString('vi-VN')}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-primary leading-snug">
              {ep.title || '(Chua c� ti�u d?)'}
            </h2>
            {ep.hook_text && (
              <p className="text-sm text-brand-400 italic mt-1 line-clamp-2">"{ep.hook_text}"</p>
            )}
          </div>
          <button onClick={onClose} className="btn-ghost text-xl px-2 flex-shrink-0">�</button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-4 flex-shrink-0 flex-wrap">
          {tabs.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                tab === t.key ? 'bg-brand-500 text-white' : 'btn-ghost'
              }`}
            >
              {t.label}
              {t.key === 'actions' && ep.status !== 'published' && (
                <span className="ml-1 w-1.5 h-1.5 rounded-full bg-yellow-400 inline-block align-middle" />
              )}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto">
          {tab === 'narrative' && (
            ep.narrative
              ? <div className="text-sm text-primary whitespace-pre-wrap bg-black/20 rounded-xl p-4 leading-relaxed">
                  {ep.narrative}
                </div>
              : <p className="text-secondary text-center py-12">Chua c� narrative</p>
          )}

          {tab === 'script' && (
            ep.script_json
              ? <JsonViewer data={ep.script_json} />
              : <p className="text-secondary text-center py-12">Chua c� script JSON</p>
          )}

          {tab === 'timeline' && (
            ep.timeline_json
              ? <JsonViewer data={ep.timeline_json} />
              : <p className="text-secondary text-center py-12">Chua c� timeline.json</p>
          )}

          {tab === 'actions' && (
            <div className="space-y-4">
              {/* Stats row */}
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-black/20 rounded-xl p-3">
                  <p className="text-xs text-secondary mb-0.5">M�u thu?n</p>
                  <p className={`font-bold ${ep.conflict_delta > 0 ? 'text-orange-400' : ep.conflict_delta < 0 ? 'text-blue-400' : 'text-primary'}`}>
                    {ep.conflict_delta > 0 ? '+' : ''}{ep.conflict_delta ?? 0}
                  </p>
                </div>
                <div className="bg-black/20 rounded-xl p-3">
                  <p className="text-xs text-secondary mb-0.5">Voice Speed</p>
                  <p className="font-bold text-primary">�{ep.voice_speed ?? 1.0}</p>
                </div>
                <div className="bg-black/20 rounded-xl p-3">
                  <p className="text-xs text-secondary mb-0.5">Tr?ng th�i</p>
                  <StatusBadge status={ep.status} />
                </div>
              </div>

              {/* Review notes */}
              <div>
                <label className="text-xs text-secondary block mb-1.5">Ghi ch� duy?t (reviewer notes)</label>
                <textarea
                  className="input-field w-full text-sm min-h-[80px]"
                  placeholder="Nh?p ghi ch� cho t?p n�y�"
                  value={reviewNotes}
                  onChange={e => setReviewNotes(e.target.value)}
                  disabled={ep.status === 'published'}
                />
                {ep.status !== 'published' && (
                  <button
                    onClick={() => doUpdate({})}
                    disabled={saving || reviewNotes === (ep.review_notes || '')}
                    className="btn-ghost text-xs mt-1.5 flex items-center gap-1 disabled:opacity-40"
                  >
                    <Check size={11} /> Luu ghi ch�
                  </button>
                )}
              </div>

              {/* Workflow actions */}
              {ep.status !== 'published' && (
                <div className="border-t border-white/5 pt-4">
                  <p className="text-xs text-secondary mb-3 font-medium uppercase tracking-wider">
                    H�nh d?ng duy?t
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(ep.status === 'scripted' || ep.status === 'rough_cut') && (
                      <>
                        <button
                          onClick={() => doUpdate({ status: 'approved' })}
                          disabled={saving}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 text-sm font-medium transition-colors disabled:opacity-40"
                        >
                          <ThumbsUp size={14} /> Duy?t
                        </button>
                        <button
                          onClick={() => doUpdate({ status: 'rough_cut' })}
                          disabled={saving || ep.status === 'rough_cut'}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400 hover:bg-purple-500/20 text-sm font-medium transition-colors disabled:opacity-40"
                        >
                          <ThumbsDown size={14} /> Y�u c?u s?a
                        </button>
                      </>
                    )}
                    {ep.status === 'approved' && (
                      <button
                        onClick={() => doUpdate({ status: 'published' })}
                        disabled={saving}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-500/10 border border-green-500/30 text-green-400 hover:bg-green-500/20 text-sm font-medium transition-colors disabled:opacity-40"
                      >
                        <Send size={14} /> Xu?t b?n ? K�ch ho?t Learning Loop
                      </button>
                    )}
                  </div>
                  {ep.status === 'approved' && (
                    <p className="text-[10px] text-white/30 mt-2">
                      Xu?t b?n s? t? d?ng t?o l?ch check-in h?c t?p v� c�u h?i T+0.
                    </p>
                  )}
                </div>
              )}

              {ep.status === 'published' && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-green-500/5 border border-green-500/20">
                  <CheckCircle size={14} className="text-green-400 shrink-0" />
                  <p className="text-xs text-green-400">
                    �� xu?t b?n {ep.published_at ? `l�c ${new Date(ep.published_at).toLocaleString('vi-VN')}` : ''}. Learning loop d� du?c k�ch ho?t.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  )
}

// --- Main page ----------------------------------------------------------------

export default function OrchestratorPage() {
  const [universes, setUniverses]         = useState([])
  const [selectedUniverse, setSelectedUniverse] = useState('')
  const [episodes, setEpisodes]           = useState([])
  const [loading, setLoading]             = useState(false)
  const [running, setRunning]             = useState(false)
  const [runStep, setRunStep]             = useState(0)
  const [extraInstructions, setExtraInstructions] = useState('')
  const [selectedEp, setSelectedEp]       = useState(null)
  const [episodesPage, setEpisodesPage]   = useState({ total: 0, skip: 0 })
  const [statusFilter, setStatusFilter]   = useState(null)
  const [sacrifice, setSacrifice]         = useState(null)
  const [archetypes, setArchetypes]       = useState(null)
  const [arcExpanded, setArcExpanded]     = useState(false)
  const [emotionMap, setEmotionMap]       = useState(null)
  const [emoExpanded, setEmoExpanded]     = useState(false)
  const [readiness, setReadiness]         = useState(null)

  // -- Load universes ----------------------------------------------------------
  useEffect(() => {
    universeApi.listUniverses({ status: 'active' })
      .then(r => setUniverses(r.data ?? []))
      .catch(() => {})
  }, [])

  // -- Load universe-specific data ---------------------------------------------
  useEffect(() => {
    if (!selectedUniverse) {
      setEpisodes([]); setSacrifice(null); setReadiness(null)
      setArchetypes(null); setEmotionMap(null)
      return
    }
    loadEpisodes(0)
    graphApi.checkReady(selectedUniverse)
      .then(r => setReadiness(r.data)).catch(() => setReadiness(null))
    universeApi.getArcState(selectedUniverse)
      .then(r => { if (r.data) setSacrifice(r.data.sacrifice || null) }).catch(() => setSacrifice(null))
    universeApi.archetypes(selectedUniverse)
      .then(r => setArchetypes(r.data)).catch(() => setArchetypes(null))
    universeApi.emotions(selectedUniverse)
      .then(r => setEmotionMap(r.data)).catch(() => setEmotionMap(null))
  }, [selectedUniverse])

  // -- Reload when filter changes ----------------------------------------------
  useEffect(() => {
    if (selectedUniverse) loadEpisodes(0)
  }, [statusFilter])

  const loadEpisodes = async (skip = 0) => {
    setLoading(true)
    try {
      const params = { universe_id: selectedUniverse, skip, limit: 10 }
      if (statusFilter) params.status = statusFilter
      const r = await orchestratorApi.listEpisodes(params)
      setEpisodes(r.data?.items ?? [])
      setEpisodesPage({ total: r.data?.total ?? 0, skip })
    } catch { toast.error('Kh�ng th? t?i t?p phim') }
    finally { setLoading(false) }
  }

  // -- Animated step ticker during generation ----------------------------------
  useEffect(() => {
    if (!running) { setRunStep(0); return }
    setRunStep(0)
    const interval = setInterval(() => {
      setRunStep(s => Math.min(s + 1, GEN_STEPS.length - 1))
    }, 18000 / GEN_STEPS.length)
    return () => clearInterval(interval)
  }, [running])

  const runOrchestrator = async () => {
    if (!selectedUniverse) { toast.error('Ch?n vu tr? tru?c'); return }
    setRunning(true)
    try {
      const r = await orchestratorApi.run(selectedUniverse, { extra_instructions: extraInstructions })
      toast.success(`? �� t?o T?p ${r.data.episode_number}: ${r.data.title || ''}`)
      setExtraInstructions('')
      await loadEpisodes(0)
      // Fetch full episode with timeline for the detail modal
      try {
        const full = await orchestratorApi.getEpisode(r.data.id)
        setSelectedEp(full.data)
      } catch { setSelectedEp(r.data) }
    } catch (e) {
      const detail = e?.response?.data?.detail
      if (detail?.blocked) {
        toast.error(`?? B? ch?n: ${detail.blockers?.map(b => b.label).join(', ')} chua d? di?u ki?n`)
        graphApi.checkReady(selectedUniverse).then(r => setReadiness(r.data)).catch(() => {})
      } else {
        toast.error(typeof detail === 'string' ? detail : (detail?.message || 'Orchestrator th?t b?i'))
      }
    } finally { setRunning(false) }
  }

  const handleDelete = async (ep) => {
    const confirmed = window.confirm(`Xo� T?p ${ep.episode_number} "${ep.title || ''}"?\nH�nh d?ng n�y kh�ng th? ho�n t�c.`)
    if (!confirmed) return
    try {
      await orchestratorApi.deleteEpisode(ep.id)
      toast.success(`�� xo� T?p ${ep.episode_number}`)
      loadEpisodes(episodesPage.skip)
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Xo� th?t b?i')
    }
  }

  const openEpisode = async (ep) => {
    try {
      const r = await orchestratorApi.getEpisode(ep.id)
      setSelectedEp(r.data)
    } catch { setSelectedEp(ep) }
  }

  const activeUniverse = universes.find(u => u.id === Number(selectedUniverse))

  // Status breakdown counts for the filter tabs
  const statusCounts = episodes.reduce((acc, ep) => {
    acc[ep.status] = (acc[ep.status] || 0) + 1
    return acc
  }, {})

  return (
    <div className="flex-1 overflow-y-auto p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold gradient-text flex items-center gap-2">
          <Bot size={24} /> B? N�o �i?u Ph?i
        </h1>
        <p className="text-sm text-secondary mt-1">
          Orchestrator Agent � T? d?ng t?o k?ch b?n & timeline.json
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* -- Left: Control Panel --------------------------------------------- */}
        <div className="flex flex-col gap-4">

          {/* Session launcher */}
          <div className="card">
            <h2 className="text-sm font-bold mb-3 flex items-center gap-2">
              <Zap size={14} className="text-yellow-400" /> Kh?i d?ng Phi�n
            </h2>

            {/* Universe picker */}
            <div className="mb-3">
              <label className="text-xs text-secondary mb-1 block">Ch?n Vu Tr?</label>
              <select
                className="input-field w-full"
                value={selectedUniverse}
                onChange={e => setSelectedUniverse(e.target.value)}
              >
                <option value="">-- Ch?n vu tr? --</option>
                {universes.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.name} (T?p {u.episode_count})
                  </option>
                ))}
              </select>
            </div>

            {/* Universe quick stats */}
            {activeUniverse && (
              <div className="mb-3 p-3 rounded-xl bg-black/20 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-secondary">Vu tr?</span>
                  <strong className="text-primary">{activeUniverse.name}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondary">�� ra</span>
                  <strong className="text-primary">{activeUniverse.episode_count} t?p</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondary">M�u thu?n</span>
                  <strong className="text-orange-400">{activeUniverse.conflict_level}/10</strong>
                </div>
                {activeUniverse.genre && (
                  <div className="flex justify-between">
                    <span className="text-secondary">Th? lo?i</span>
                    <span>{activeUniverse.genre}</span>
                  </div>
                )}
              </div>
            )}

            {/* Extra instructions */}
            <div className="mb-4">
              <label className="text-xs text-secondary mb-1 block">
                Ch? d?n th�m t? Founder <span className="text-white/30">(t�y ch?n)</span>
              </label>
              <textarea
                className="input-field w-full text-sm min-h-[80px] resize-none"
                placeholder="VD: T?p n�y c?n c� c?nh mua v� xung d?t gi?a Ki?n �? v� Ki?n �en leo thang�"
                value={extraInstructions}
                onChange={e => setExtraInstructions(e.target.value)}
                disabled={running}
              />
            </div>

            {/* Module 7 Readiness Gate */}
            <AnimatePresence>
              {readiness && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className={`mb-3 rounded-xl border p-2.5 text-xs overflow-hidden ${
                    readiness.ready
                      ? 'border-green-500/20 bg-green-500/5'
                      : readiness.readiness === 'warning'
                      ? 'border-yellow-500/20 bg-yellow-500/5'
                      : 'border-red-500/20 bg-red-500/5'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    {readiness.ready
                      ? <CheckCircle size={12} className="text-green-400" />
                      : readiness.readiness === 'warning'
                      ? <AlertTriangle size={12} className="text-yellow-400" />
                      : <XCircle size={12} className="text-red-400" />}
                    <span className={`font-bold ${
                      readiness.ready ? 'text-green-400' :
                      readiness.readiness === 'warning' ? 'text-yellow-400' : 'text-red-400'
                    }`}>
                      {readiness.ready ? 'Knowledge Graph s?n s�ng'
                        : readiness.readiness === 'warning' ? 'C?nh b�o � c� th? ch?y'
                        : 'B? ch?n � kh�ng th? ch?y'}
                    </span>
                  </div>
                  {readiness.blockers?.map((b, i) => (
                    <div key={i} className="text-red-300 flex items-start gap-1 mt-0.5">
                      <XCircle size={9} className="text-red-400 shrink-0 mt-0.5" />
                      <span>{b.label}: {b.detail}</span>
                    </div>
                  ))}
                  {readiness.warnings?.map((w, i) => (
                    <div key={i} className="text-yellow-300 flex items-start gap-1 mt-0.5">
                      <AlertTriangle size={9} className="text-yellow-400 shrink-0 mt-0.5" />
                      <span>{w.label}: {w.detail}</span>
                    </div>
                  ))}
                  {readiness.readiness === 'blocked' && (
                    <button
                      onClick={() => { window.location.hash = '#/graph' }}
                      className="mt-2 text-[10px] text-brand-400 hover:text-brand-300 flex items-center gap-1"
                    >
                      <Network size={9} /> Xem Knowledge Graph d? s?a ?
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Run button */}
            <button
              onClick={runOrchestrator}
              disabled={running || !selectedUniverse || readiness?.readiness === 'blocked'}
              className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {running ? (
                <><RefreshCw size={16} className="animate-spin" /> Agent dang s�ng t�c�</>
              ) : readiness?.readiness === 'blocked' ? (
                <><XCircle size={16} /> B? ch?n b?i Knowledge Graph</>
              ) : (
                <><Play size={16} /> Ch?y Orchestrator</>
              )}
            </button>

            {/* Animated step progress */}
            {running && <RunningSteps step={runStep} />}

            {/* Stage Sacrifice Warning */}
            <AnimatePresence>
              {sacrifice?.sacrifice_ok && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-3 p-3 rounded-xl border border-amber-500/40 bg-amber-500/[0.07]"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle size={13} className="text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[11px] font-semibold text-amber-400 mb-1">
                        {sacrifice.stage_label} � Giai do?n Hy sinh View
                      </p>
                      <p className="text-[10px] text-amber-300/70 leading-snug">{sacrifice.soul}</p>
                      <p className="text-[10px] text-white/40 mt-1.5 leading-snug">
                        View t?p n�y c� th? th?p hon b�nh thu?ng � d�y l� d�ng, kh�ng ph?i l?i. Agent du?c l?p tr�nh d? gi? d�ng arc d�i h?n.
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Primal Archetypes � collapsible */}
          {archetypes && (
            <div className="card">
              <button
                className="w-full flex items-center justify-between text-xs font-bold mb-1"
                onClick={() => setArcExpanded(v => !v)}
              >
                <span className="flex items-center gap-1.5">?? Linh H?n Nguy�n Thu?</span>
                {arcExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
              <p className="text-[10px] text-white/30 mb-2">Archetype k�ch ho?t cho t?p n�y</p>
              <AnimatePresence initial={false}>
                {arcExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-1.5 pt-1">
                      {archetypes.all.map(arch => (
                        <div
                          key={arch.key}
                          className={`p-2 rounded-xl border transition-all ${
                            arch.is_active
                              ? 'border-white/20 bg-white/[0.06]'
                              : 'border-white/[0.04] opacity-35'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm">{arch.emoji}</span>
                              <span
                                className="text-[11px] font-semibold"
                                style={{ color: arch.is_active ? arch.color : '#ffffff40' }}
                              >
                                {arch.label}
                              </span>
                            </div>
                            {arch.is_active && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/10 text-white/60">
                                ? Ho?t d?ng
                              </span>
                            )}
                          </div>
                          {arch.is_active && arch.soul && (
                            <p className="text-[10px] text-white/40 mt-0.5 leading-snug line-clamp-2">{arch.soul}</p>
                          )}
                          {!arch.is_active && arch.reason_inactive && (
                            <p className="text-[9px] text-white/25 mt-0.5">{arch.reason_inactive}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Emotion Map � collapsible */}
          {emotionMap && (
            <div className="card">
              <button
                className="w-full flex items-center justify-between text-xs font-bold mb-1"
                onClick={() => setEmoExpanded(v => !v)}
              >
                <span className="flex items-center gap-1.5">?? B?n �? C?m X�c</span>
                {emoExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
              <AnimatePresence initial={false}>
                {emoExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden space-y-3 pt-2"
                  >
                    <div>
                      <p className="text-[9px] text-white/30 uppercase tracking-wider mb-1.5">
                        Ch? d?o � {emotionMap.stage?.toUpperCase()}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {emotionMap.dominant_keys?.map(key => {
                          const em = emotionMap.emotions?.find(e => e.key === key)
                          if (!em) return null
                          return (
                            <div
                              key={key}
                              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border"
                              style={{ borderColor: em.color + '60', backgroundColor: em.color + '18', color: em.color }}
                              title={em.trigger}
                            >
                              <span>{em.emoji}</span><span>{em.label}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                    {emotionMap.avoid_keys?.length > 0 && (
                      <div>
                        <p className="text-[9px] text-white/30 uppercase tracking-wider mb-1.5">? C?n tr�nh</p>
                        <div className="flex flex-wrap gap-1">
                          {emotionMap.avoid_keys.map(key => {
                            const em = emotionMap.emotions?.find(e => e.key === key)
                            if (!em) return null
                            return (
                              <span key={key} className="text-[10px] text-white/25 px-1.5 py-0.5 rounded-full border border-white/10">
                                {em.emoji} {em.label}
                              </span>
                            )
                          })}
                        </div>
                      </div>
                    )}
                    <div>
                      <p className="text-[9px] text-white/30 uppercase tracking-wider mb-1.5">Timeline 60 gi�y</p>
                      <div className="space-y-1">
                        {emotionMap.video_timeline?.map(t => (
                          <div key={t.window} className="flex items-start gap-2">
                            <span
                              className="shrink-0 text-[9px] font-mono px-1 rounded"
                              style={{ backgroundColor: t.color + '25', color: t.color }}
                            >
                              {t.label}
                            </span>
                            <div className="min-w-0">
                              <span className="text-[10px] text-white/60">{t.shock_label}</span>
                              <span className="text-[9px] text-white/25 ml-1">� {t.goal}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    {emotionMap.stage_note && (
                      <p className="text-[10px] text-white/35 leading-snug border-t border-white/5 pt-2">
                        {emotionMap.stage_note}
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Universe lore summary */}
          {activeUniverse?.lore_summary && (
            <div className="card text-xs">
              <h3 className="font-bold mb-2 text-secondary">Lore g?n nh?t</h3>
              <p className="text-[11px] leading-relaxed line-clamp-5">
                {activeUniverse.lore_summary.split('\n').slice(-3).join('\n')}
              </p>
            </div>
          )}
        </div>

        {/* -- Right: Episodes List -------------------------------------------- */}
        <div className="lg:col-span-2">
          {/* Header row */}
          <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
            <h2 className="font-bold text-primary">
              {selectedUniverse
                ? `C�c t?p d� t?o (${episodesPage.total})`
                : 'Ch?n vu tr? d? xem t?p phim'}
            </h2>
            {selectedUniverse && (
              <button
                onClick={() => loadEpisodes(0)}
                className="btn-ghost text-xs flex items-center gap-1"
              >
                <RefreshCw size={12} /> L�m m?i
              </button>
            )}
          </div>

          {/* Status filter tabs */}
          {selectedUniverse && (
            <div className="flex gap-1 mb-4 flex-wrap">
              {STATUS_FILTERS.map(f => (
                <button
                  key={String(f.key)}
                  onClick={() => setStatusFilter(f.key)}
                  className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                    statusFilter === f.key ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30' : 'btn-ghost'
                  }`}
                >
                  {f.label}
                  {f.key && statusCounts[f.key] > 0 && (
                    <span className="ml-1.5 text-[10px] bg-white/10 px-1.5 py-0.5 rounded-full">
                      {statusCounts[f.key]}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Episode list */}
          {loading ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3].map(i => (
                <div key={i} className="card animate-pulse">
                  <div className="h-4 bg-white/5 rounded-lg w-1/3 mb-3" />
                  <div className="h-5 bg-white/5 rounded-lg w-2/3 mb-2" />
                  <div className="h-3 bg-white/5 rounded-lg w-full" />
                </div>
              ))}
            </div>
          ) : (
            <AnimatePresence mode="popLayout">
              <div className="flex flex-col gap-3">
                {episodes.map(ep => (
                  <EpisodeCard
                    key={ep.id}
                    ep={ep}
                    onClick={() => openEpisode(ep)}
                    onDelete={handleDelete}
                  />
                ))}
              </div>

              {episodes.length === 0 && selectedUniverse && (
                <motion.div
                  key="empty-selected"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-center text-secondary py-20"
                >
                  <Bot size={48} className="mx-auto mb-4 opacity-20" />
                  {statusFilter
                    ? <p>Kh�ng c� t?p n�o ? tr?ng th�i <strong>"{STATUS_META[statusFilter]?.label}"</strong></p>
                    : <p>Chua c� t?p n�o. B?m <strong>"Ch?y Orchestrator"</strong> d? t?o t?p d?u ti�n!</p>
                  }
                </motion.div>
              )}

              {!selectedUniverse && (
                <motion.div
                  key="empty-no-universe"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-center text-secondary py-20"
                >
                  <Bot size={56} className="mx-auto mb-4 opacity-20" />
                  <p className="text-base font-medium mb-1">Ch?n vu tr? d? b?t d?u</p>
                  <p className="text-sm text-white/30">Ch?n m?t vu tr? dang ho?t d?ng t? panel b�n tr�i</p>
                </motion.div>
              )}
            </AnimatePresence>
          )}

          {/* Pagination */}
          {episodesPage.total > 10 && (
            <div className="flex gap-2 mt-5 justify-center items-center">
              <button
                disabled={episodesPage.skip === 0}
                onClick={() => loadEpisodes(episodesPage.skip - 10)}
                className="btn-ghost text-sm disabled:opacity-30"
              >
                ? Tru?c
              </button>
              <span className="text-xs text-secondary">
                {episodesPage.skip + 1}�{Math.min(episodesPage.skip + 10, episodesPage.total)} / {episodesPage.total}
              </span>
              <button
                disabled={episodesPage.skip + 10 >= episodesPage.total}
                onClick={() => loadEpisodes(episodesPage.skip + 10)}
                className="btn-ghost text-sm disabled:opacity-30"
              >
                Sau ?
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Episode Detail Modal */}
      <AnimatePresence>
        {selectedEp && (
          <EpisodeDetail
            key={selectedEp.id}
            ep={selectedEp}
            onClose={() => setSelectedEp(null)}
            onRefresh={() => loadEpisodes(episodesPage.skip)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}


