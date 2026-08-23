import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  Settings, Key, Bot, FlaskConical, CheckCircle, XCircle,
  Eye, EyeOff, Loader2, Save, RefreshCw, Zap, Info,
  Send, Shield, ToggleLeft, ToggleRight, Clock,
} from 'lucide-react'
import { settingsApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import PermissionsTab from '@/components/settings/PermissionsTab'
import AiTab from '@/components/settings/AiTab'
import AutomationTab from '@/components/settings/AutomationTab'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, SELECT, BTN_PRIMARY, BTN_GHOST, LABEL, CARD } from '@/lib/uiTokens'

// ─── Tokens — import từ @/lib/uiTokens (single source of truth) ────────────────

// ─── Tooltip ──────────────────────────────────────────────────────────────────

const GEMINI_MODELS = [
  { value: 'gemini-3.5-flash',       label: 'Gemini 3.5 Flash',      badge: 'Mới nhất ✦' },
  { value: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview', badge: 'Preview'    },
  { value: 'gemini-2.5-pro',         label: 'Gemini 2.5 Pro',        badge: 'Mạnh'        },
  { value: 'gemini-2.5-flash',       label: 'Gemini 2.5 Flash',      badge: 'Ổn định'     },
  { value: 'gemini-2.5-flash-lite',  label: 'Gemini 2.5 Flash Lite', badge: 'Tiết kiệm'   },
]

// Provider AI mặc định — model cho từng provider (dùng ở card "Provider AI mặc định")
const CLAUDE_MODELS = [
  { value: 'claude-sonnet-4-6',        label: 'Claude Sonnet 4.6',        badge: 'Cân bằng'  },
  { value: 'claude-opus-4-8',          label: 'Claude Opus 4.8',          badge: 'Mạnh nhất' },
  { value: 'claude-opus-4-8-thinking', label: 'Claude Opus 4.8 Thinking', badge: 'Reasoning' },
  { value: 'claude-haiku-4-5',         label: 'Claude Haiku 4.5',         badge: 'Nhanh/Rẻ'  },
  { value: 'claude-opus-4-7',          label: 'Claude Opus 4.7',          badge: 'Legacy'    },
  { value: 'claude-sonnet-4-5',        label: 'Claude Sonnet 4.5',        badge: 'Legacy'    },
]

const REVIEW_MODELS = [
  // OpusMax / Anthropic-compatible models (confirmed via /v1/models)
  { value: 'claude-opus-4-8',          label: 'Claude Opus 4.8',          badge: 'Mạnh nhất' },
  { value: 'claude-opus-4-8-thinking', label: 'Claude Opus 4.8 Thinking', badge: 'Reasoning' },
  { value: 'claude-sonnet-4-6',        label: 'Claude Sonnet 4.6',        badge: 'Cân bằng'  },
  { value: 'claude-haiku-4-5',         label: 'Claude Haiku 4.5',         badge: 'Nhanh/Rẻ'  },
  { value: 'claude-opus-4-7',          label: 'Claude Opus 4.7',          badge: 'Legacy'    },
  { value: 'claude-opus-4-7-thinking', label: 'Claude Opus 4.7 Thinking', badge: 'Legacy'    },
  { value: 'claude-opus-4-6',          label: 'Claude Opus 4.6',          badge: 'Legacy'    },
  { value: 'claude-opus-4-6-thinking', label: 'Claude Opus 4.6 Thinking', badge: 'Legacy'    },
  { value: 'claude-sonnet-4-5',        label: 'Claude Sonnet 4.5',        badge: 'Legacy'    },
  // Gemini fallback — dùng khi chưa có Anthropic/OpusMax key hoặc chọn thủ công
  { value: 'gemini-3.5-flash',         label: 'Gemini 3.5 Flash',         badge: 'Gemini'    },
  { value: 'gemini-2.5-flash',         label: 'Gemini 2.5 Flash',         badge: 'Gemini'    },
]

const REVIEW_MODEL_VALUES = new Set(REVIEW_MODELS.map(m => m.value))

// Coerce giá trị model đã lưu trong DB về 1 model còn hợp lệ với OpusMax/proxy.
// Tránh trường hợp DB còn model chính hãng (vd claude-fable-5) → chọn Proxy sẽ không chạy được.
function coerceReviewModel(saved, fallback) {
  if (saved && REVIEW_MODEL_VALUES.has(saved)) return saved
  return fallback
}

// Phòng Ban AI — model riêng từng vai. Default khớp backend (smart default).
const DEPT_ROLE_DEFS = [
  { key: 'dept_director_model',      label: 'Creative Director',            desc: 'Giám đốc sáng tạo — quyết định chiến lược, ít gọi nhưng quan trọng.', def: 'claude-sonnet-4-6' },
  { key: 'dept_manager_model',       label: 'Content Manager',              desc: 'Trưởng phòng — workhorse tổng hợp brief hàng ngày.',                  def: 'claude-sonnet-4-6' },
  { key: 'dept_writer_model',        label: 'Senior Writer (Concepter)',    desc: 'Biên kịch / Script Concepter — sáng tạo kịch bản chính.',              def: 'claude-sonnet-4-6' },
  { key: 'dept_researcher_model',    label: 'Research Analyst',             desc: 'Nghiên cứu — chạy song song, nhiều lần gọi → nên rẻ.',                def: 'gemini-3.5-flash' },
  { key: 'dept_trend_spotter_model', label: 'Trend Spotter',                desc: 'Quét xu hướng chạy nền 24/7 → cần rẻ & nhanh nhất.',                  def: 'gemini-3.5-flash' },
  { key: 'dept_qc_model',            label: 'QC Agent',                     desc: 'Kiểm tra chất lượng pass/fail — cần suy luận chặt chẽ.',              def: 'claude-sonnet-4-6' },
]

// Màu ô model theo provider đang chọn: Direct = cam (Anthropic), Proxy = cyan (OpusMax), Genz = emerald.
// Để người dùng nhìn vào là biết model đang chạy qua đâu.
function modelAccentClasses(provider) {
  if (provider === 'proxy') {
    return {
      selectedBorder: 'border-cyan-500',
      selectedBg: 'bg-cyan-500/10',
      selectedText: 'text-cyan-300',
      label: 'OpusMax',
    }
  }
  if (provider === 'genz') {
    return {
      selectedBorder: 'border-emerald-500',
      selectedBg: 'bg-emerald-500/10',
      selectedText: 'text-emerald-300',
      label: 'Genz',
    }
  }
  return {
    selectedBorder: 'border-orange-500',
    selectedBg: 'bg-orange-500/10',
    selectedText: 'text-orange-300',
    label: 'Anthropic',
  }
}

// Base URL mặc định theo provider — để auto-fill khi đổi provider.
const PROVIDER_DEFAULT_URLS = {
  proxy: 'https://opusmax.shop',
  genz: 'https://1gw.gwai.cloud',
}
const PROVIDER_DEFAULT_URL_LIST = Object.values(PROVIDER_DEFAULT_URLS)

// Model nào mỗi provider THỰC SỰ phục vụ — đồng bộ backend
// (OPUSMAX_SUPPORTED_MODELS + _GENZ_AVAILABLE trong claude_service.py).
// Để khi chọn Direct/Proxy/Genz, dropdown chỉ hiện model thuộc provider đó.
const MODELS_BY_PROVIDER = {
  direct: new Set([
    'claude-sonnet-4-6', 'claude-opus-4-8', 'claude-opus-4-8-thinking',
    'claude-haiku-4-5', 'claude-opus-4-7', 'claude-opus-4-7-thinking',
    'claude-opus-4-6', 'claude-opus-4-6-thinking', 'claude-sonnet-4-5',
  ]),
  proxy: new Set([
    'claude-haiku-4-5', 'claude-opus-4-6', 'claude-opus-4-6-thinking',
    'claude-opus-4-7', 'claude-opus-4-7-thinking', 'claude-opus-4-8',
    'claude-opus-4-8-thinking', 'claude-sonnet-4-5', 'claude-sonnet-4-6',
  ]),
  genz_default: new Set(['claude-haiku-4-5', 'claude-sonnet-4-6', 'claude-opus-4-7', 'claude-opus-4-6']),
  genz_max:     new Set(['claude-haiku-4-5', 'claude-sonnet-4-6', 'claude-opus-4-8', 'claude-opus-4-7', 'claude-opus-4-6']),
}

// Gemini luôn hiện (fallback độc lập với Claude provider).
function providerSupportsModel(value, provider, genzMode) {
  if (!value || value.startsWith('gemini-')) return true
  const set = provider === 'genz'
    ? (genzMode === 'max' ? MODELS_BY_PROVIDER.genz_max : MODELS_BY_PROVIDER.genz_default)
    : (MODELS_BY_PROVIDER[provider] || MODELS_BY_PROVIDER.direct)
  return set.has(value)
}

function filterModelsByProvider(models, provider, genzMode) {
  return models.filter(m => providerSupportsModel(m.value, provider, genzMode))
}

export default function SettingsPage() {
  const { user } = useAuth()
  const isAdmin  = ['admin', 'superadmin', 'manager'].includes(user?.role)
  const [tab, setTab] = useState('api') // 'api' | 'ai' | 'auto' | 'perms'

  const [loading, setLoading]               = useState(true)
  const [saving, setSaving]                 = useState(false)
  const [testing, setTesting]               = useState(false)
  const [testResult, setTestResult]         = useState(null)
  const [testingTavily, setTestingTavily]   = useState(false)
  const [tavilyTestResult, setTavilyTestResult] = useState(null)
  const [testingTelegram, setTestingTelegram]   = useState(false)
  const [telegramTestResult, setTelegramTestResult] = useState(null)
  const [testingClaude, setTestingClaude]       = useState(false)
  const [claudeTestResult, setClaudeTestResult] = useState(null)
  const [testingClaudeModels, setTestingClaudeModels] = useState(false)
  const [claudeModelsResult, setClaudeModelsResult]   = useState(null)
  const [testingAllModels, setTestingAllModels]        = useState(false)
  const [allModelsResult, setAllModelsResult]          = useState(null)
  const _DEAD_LS_KEY = 'novivo_dead_models'
  const [deadModels, setDeadModels]                    = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(_DEAD_LS_KEY) || '[]')) }
    catch { return new Set() }
  })
  const [erroredModels, setErroredModels]              = useState(() => new Set())
  const [geminiKey, setGeminiKey]           = useState('')
  const [geminiModel, setGeminiModel]       = useState('gemini-3.5-flash')
  const [aiProvider, setAiProvider]         = useState('gemini')
  const [aiModel, setAiModel]               = useState('')
  const [tavilyKey, setTavilyKey]           = useState('')
  const [anthropicKey, setAnthropicKey]     = useState('')
  const [anthropicProvider, setAnthropicProvider] = useState('proxy')
  const [anthropicBaseUrl, setAnthropicBaseUrl]   = useState('https://opusmax.shop')
  const [genzMode, setGenzMode]                   = useState('default')
  const [showAnthropic, setShowAnthropic]   = useState(false)
  const [telegramToken, setTelegramToken]   = useState('')
  const [telegramChatId, setTelegramChatId] = useState('')
  const [showTelegram, setShowTelegram]     = useState(false)
  const [reviewWorkerModel, setReviewWorkerModel]       = useState('claude-haiku-4-5')
  const [reviewAggModel, setReviewAggModel]             = useState('claude-sonnet-4-6')
  const [reviewJudgeModel, setReviewJudgeModel]         = useState('claude-opus-4-8')
  const [reviewCycleHours, setReviewCycleHours]         = useState('6')
  const [reviewEnabled, setReviewEnabled]               = useState(true)
  const [deptEnabled, setDeptEnabled]                   = useState(true)
  const [deptTrendHours, setDeptTrendHours]             = useState('6')
  const [deptRoleModels, setDeptRoleModels]             = useState(
    Object.fromEntries(DEPT_ROLE_DEFS.map(r => [r.key, r.def]))
  )
  const [showGemini, setShowGemini]         = useState(false)
  const [showTavily, setShowTavily]         = useState(false)
  const [remote, setRemote]                 = useState({})

  const load = async () => {
    setLoading(true)
    try {
      const r = await settingsApi.get()
      const d = r.data
      if (!d) return
      setRemote(d)
      setGeminiKey(isAdmin ? (d.gemini_api_key || '') : '')
      setGeminiModel(d.gemini_model || 'gemini-3.5-flash')
      setAiProvider(d.ai_provider === 'claude' ? 'claude' : 'gemini')
      setAiModel(d.ai_model || (d.ai_provider === 'claude' ? 'claude-sonnet-4-6' : 'gemini-3.5-flash'))
      setTavilyKey(isAdmin ? (d.tavily_api_key || '') : '')
      setAnthropicKey(isAdmin ? (d.anthropic_api_key || '') : '')
      setAnthropicProvider(d.anthropic_provider || 'proxy')
      setAnthropicBaseUrl(d.anthropic_base_url || 'https://opusmax.shop')
      setGenzMode(d.genz_mode === 'max' ? 'max' : 'default')
      setTelegramToken(isAdmin ? (d.telegram_bot_token || '') : '')
      setTelegramChatId(d.telegram_chat_id || '')
      setReviewWorkerModel(coerceReviewModel(d.review_worker_model, 'claude-haiku-4-5'))
      setReviewAggModel(coerceReviewModel(d.review_aggregator_model, 'claude-sonnet-4-6'))
      setReviewJudgeModel(coerceReviewModel(d.review_judge_model, 'claude-opus-4-8'))
      setReviewCycleHours(d.review_cycle_hours || '6')
      setReviewEnabled(d.review_enabled !== 'false')
      setDeptEnabled(d.dept_enabled !== 'false')
      setDeptTrendHours(d.dept_trend_check_hours || '6')
      setDeptRoleModels(Object.fromEntries(
        DEPT_ROLE_DEFS.map(r => [r.key, coerceReviewModel(d[r.key], r.def)])
      ))
    } catch { toast.error('Không tải được cài đặt') } finally { setLoading(false) }
  }

  useEffect(() => { load() }, []) // eslint-disable-line

  // Khi đổi Claude provider (direct/proxy/genz) hoặc Genz mode → ép model đang chọn
  // về 1 model mà provider đó phục vụ. Tránh chọn Opus-4-8 rồi chuyển sang Genz default
  // (không có Opus-4-8) → dropdown hiện trống / lưu model provider không hỗ trợ.
  useEffect(() => {
    const pick = (v, fallback) => providerSupportsModel(v, anthropicProvider, genzMode) ? v : fallback
    if (aiProvider === 'claude') {
      setAiModel(prev => pick(prev, 'claude-sonnet-4-6'))
    }
    setReviewWorkerModel(prev => pick(prev, 'claude-haiku-4-5'))
    setReviewAggModel(prev => pick(prev, 'claude-sonnet-4-6'))
    setReviewJudgeModel(prev => pick(prev,
      (anthropicProvider === 'genz' && genzMode === 'default') ? 'claude-opus-4-7' : 'claude-opus-4-8'))
    setDeptRoleModels(prev => {
      let changed = false
      const next = { ...prev }
      for (const role of DEPT_ROLE_DEFS) {
        if (!providerSupportsModel(next[role.key], anthropicProvider, genzMode)) {
          next[role.key] = providerSupportsModel(role.def, anthropicProvider, genzMode) ? role.def : 'claude-sonnet-4-6'
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [anthropicProvider, genzMode]) // eslint-disable-line

  const save = async () => {
    if (!isAdmin) return
    setSaving(true)
    setTestResult(null)
    try {
      const payload = {}
      if (geminiKey !== remote.gemini_api_key) payload.gemini_api_key = geminiKey
      if (geminiModel !== remote.gemini_model) payload.gemini_model = geminiModel
      if (aiProvider !== (remote.ai_provider || 'gemini')) payload.ai_provider = aiProvider
      if (aiModel !== (remote.ai_model || '')) payload.ai_model = aiModel
      if (tavilyKey !== remote.tavily_api_key) payload.tavily_api_key = tavilyKey
      if (anthropicKey !== remote.anthropic_api_key) payload.anthropic_api_key = anthropicKey
      if (anthropicProvider !== (remote.anthropic_provider || 'proxy')) payload.anthropic_provider = anthropicProvider
      if (anthropicBaseUrl !== (remote.anthropic_base_url || 'https://opusmax.shop')) payload.anthropic_base_url = anthropicBaseUrl
      if (genzMode !== (remote.genz_mode || 'default')) payload.genz_mode = genzMode
      if (telegramToken !== remote.telegram_bot_token) payload.telegram_bot_token = telegramToken
      if (telegramChatId !== remote.telegram_chat_id) payload.telegram_chat_id = telegramChatId
      if (reviewWorkerModel !== (remote.review_worker_model || 'claude-haiku-4-5')) payload.review_worker_model = reviewWorkerModel
      if (reviewAggModel !== (remote.review_aggregator_model || 'claude-sonnet-4-6')) payload.review_aggregator_model = reviewAggModel
      if (reviewJudgeModel !== (remote.review_judge_model || 'claude-opus-4-8')) payload.review_judge_model = reviewJudgeModel
      if (reviewCycleHours !== (remote.review_cycle_hours || '6')) payload.review_cycle_hours = reviewCycleHours
      if (String(reviewEnabled) !== (remote.review_enabled ?? 'true')) payload.review_enabled = String(reviewEnabled)
      if (String(deptEnabled) !== (remote.dept_enabled ?? 'true')) payload.dept_enabled = String(deptEnabled)
      if (deptTrendHours !== (remote.dept_trend_check_hours || '6')) payload.dept_trend_check_hours = deptTrendHours
      DEPT_ROLE_DEFS.forEach(({ key, def }) => {
        if (deptRoleModels[key] !== (remote[key] || def)) payload[key] = deptRoleModels[key]
      })
      if (Object.keys(payload).length === 0) { toast('Không có thay đổi nào', { icon: 'ℹ️' }); return }
      await settingsApi.update(payload)
      toast.success('Đã lưu cài đặt!')
      await load()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Lỗi khi lưu cài đặt')
    } finally { setSaving(false) }
  }

  const testGemini = async () => {
    setTesting(true); setTestResult(null)
    try {
      const r = await settingsApi.testGemini(geminiKey, geminiModel)
      setTestResult(r.data)
      toast.success('Gemini API Key hợp lệ!')
    } catch (err) {
      const detail = err.response?.data?.detail || 'Kết nối thất bại'
      setTestResult({ error: detail })
      toast.error(detail)
    } finally { setTesting(false) }
  }

  const testTavily = async () => {
    setTestingTavily(true); setTavilyTestResult(null)
    try {
      const r = await settingsApi.testTavily(tavilyKey)
      setTavilyTestResult(r.data)
      toast.success('Tavily API Key hợp lệ!')
    } catch (err) {
      const detail = err.response?.data?.detail || 'Kết nối thất bại'
      setTavilyTestResult({ error: detail })
      toast.error(detail)
    } finally { setTestingTavily(false) }
  }

  const testTelegram = async () => {
    setTestingTelegram(true); setTelegramTestResult(null)
    try {
      const r = await settingsApi.testTelegram(telegramToken, telegramChatId)
      setTelegramTestResult(r.data)
      toast.success('Telegram gửi thành công!')
    } catch (err) {
      const detail = err.response?.data?.detail || 'Kết nối thất bại'
      setTelegramTestResult({ error: detail })
      toast.error(detail)
    } finally { setTestingTelegram(false) }
  }

  const testClaude = async () => {
    setTestingClaude(true); setClaudeTestResult(null)
    try {
      const r = await settingsApi.testClaude(anthropicKey, 'claude-haiku-4-5', anthropicProvider, anthropicBaseUrl, genzMode)
      setClaudeTestResult(r.data)
      toast.success('Anthropic/OpusMax API Key hợp lệ!')
    } catch (err) {
      const detail = err.response?.data?.detail || 'Kết nối thất bại'
      setClaudeTestResult({ error: detail })
      toast.error(detail)
    } finally { setTestingClaude(false) }
  }

  const listAnthropicModels = async () => {
    setTestingClaudeModels(true); setClaudeModelsResult(null)
    try {
      const r = await settingsApi.listAnthropicModels(anthropicKey, anthropicProvider, anthropicBaseUrl, genzMode)
      setClaudeModelsResult(r.data)
      toast.success(`Lấy được ${r.data?.count || 0} model`)
    } catch (err) {
      const detail = err.response?.data?.detail || 'Không lấy được danh sách model'
      setClaudeModelsResult({ error: detail })
      toast.error(detail)
    } finally { setTestingClaudeModels(false) }
  }

  const testAllModels = async () => {
    setTestingAllModels(true); setAllModelsResult(null)
    try {
      const r = await settingsApi.testAllAnthropicModels(anthropicKey, anthropicProvider, anthropicBaseUrl, genzMode)
      const data = r.data || {}
      setDeadModels(prev => {
        const next = new Set(prev)
        for (const m of (data.dead || [])) next.add(m)        // chết chắc → ĐỎ (lưu localStorage)
        for (const m of (data.alive || [])) next.delete(m)    // sống lại → bỏ ĐỎ
        persistDead(next)
        return next
      })
      setErroredModels(() => new Set(data.errored || []))      // lỗi tạm thời → VÀNG (không lưu, tự mất)
      setAllModelsResult(data)
      toast.success(`Test xong: ${data.alive_count ?? 0} sống, ${data.dead_count ?? 0} chết, ${data.errored_count ?? 0} lỗi tạm thời`)
    } catch (err) {
      const detail = err.response?.data?.detail || 'Test thất bại'
      setAllModelsResult({ error: detail })
      toast.error(detail)
    } finally { setTestingAllModels(false) }
  }

  const isModelDead = (value) => deadModels.has(value)
  const isModelErrored = (value) => erroredModels.has(value)
  const persistDead = (next) => { try { localStorage.setItem(_DEAD_LS_KEY, JSON.stringify([...next])) } catch {} }
  const clearDeadMarks = () => {
    const empty = new Set()
    setDeadModels(empty); persistDead(empty); setErroredModels(new Set())
    toast('Đã xóa toàn bộ đánh dấu đỏ/vàng', { icon: 'ℹ️' })
  }

  if (loading) {
    return (
      <div className='flex h-full items-center justify-center'>
        <Loader2 size={24} className='animate-spin text-violet-400' />
      </div>
    )
  }

  return (
    <div className='flex flex-col h-full overflow-hidden bg-gray-950'>
      {/* Header */}
      <div className='flex items-center gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-800 flex-shrink-0 flex-wrap'>
        <div className='w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center shrink-0'>
          <Settings size={18} className='text-violet-400' />
        </div>
        <div className='min-w-0'>
          <h1 className='font-bold text-base sm:text-lg text-white'>Cài đặt hệ thống</h1>
          <p className='text-xs text-gray-500'>API keys và cấu hình AI</p>
        </div>
        {!isAdmin && (
          <span className='ml-2 text-xs px-2 py-1 rounded-xl text-yellow-400 bg-yellow-500/10 border border-yellow-500/20'>
            Chỉ Admin mới có thể chỉnh sửa
          </span>
        )}
        {/* Tab nav */}
        <div className='ml-auto flex items-center gap-1 p-1 rounded-xl bg-gray-900 border border-gray-800 flex-wrap'>
          {[
            { id: 'api',   label: 'API',          icon: Key },
            { id: 'ai',    label: 'AI',           icon: Zap,    adminOnly: true },
            { id: 'auto',  label: 'Tự động hoá',  icon: Clock,  adminOnly: true },
            { id: 'perms', label: 'Phân quyền',   icon: Shield, adminOnly: true },
          ].filter(t => !t.adminOnly || isAdmin).map(t => {
            const Icon = t.icon
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 min-h-[40px]',
                  tab === t.id ? 'bg-violet-600 text-white' : 'text-gray-400 hover:text-white',
                )}
              >
                <Icon size={13} /> {t.label}
              </button>
            )
          })}
        </div>
      </div>

      {tab === 'perms' ? (
        <PermissionsTab />
      ) : tab === 'ai' ? (
        <AiTab />
      ) : tab === 'auto' ? (
        <AutomationTab />
      ) : (
      <div className='flex-1 overflow-y-auto px-4 sm:px-6 py-6 max-w-md sm:max-w-lg md:max-w-2xl lg:max-w-3xl w-full mx-auto'>
        <div className='space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5'>

          {/* ── Provider AI mặc định ─────────────────────── */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
            <div className='flex items-center gap-2 sm:gap-3 md:gap-4 mb-2 sm:mb-3 md:mb-4'>
              <Zap size={18} className='text-cyan-400' />
              <h2 className='font-semibold text-white'>Provider AI mặc định</h2>
              <Tooltip text='Bật provider nào thì toàn bộ chỗ sinh AI chung (Train AI, Tạo Vũ Trụ, Society, Power Map...) sẽ dùng thằng đó. AI Review 3-tầng & Phòng Ban AI giữ cấu hình model riêng.' position='bottom' maxWidth={300}>
                <Info size={13} className='ml-auto text-gray-500 hover:text-gray-300 cursor-help' />
              </Tooltip>
            </div>
            <p className='text-xs text-gray-500 mb-3 leading-relaxed'>
              Chọn Gemini hoặc Claude/Anthropic làm model sinh AI toàn cục. Bật Claude mà chưa có Anthropic key → tự dùng Gemini (fallback).
            </p>
            <div className='flex gap-2 mb-3'>
              {[
                { id: 'gemini', label: 'Gemini' },
                { id: 'claude', label: 'Claude / Anthropic' },
              ].map(opt => (
                <button
                  key={opt.id}
                  onClick={() => {
                    setAiProvider(opt.id)
                    const list = opt.id === 'claude'
                      ? filterModelsByProvider(CLAUDE_MODELS, anthropicProvider, genzMode)
                      : GEMINI_MODELS
                    if (!list.some(m => m.value === aiModel)) {
                      setAiModel(opt.id === 'claude' ? 'claude-sonnet-4-6' : 'gemini-3.5-flash')
                    }
                  }}
                  className={aiProvider === opt.id
                    ? 'flex-1 px-3 py-2 rounded-xl text-sm font-medium bg-gradient-to-r from-violet-600 to-cyan-600 text-white min-h-[40px]'
                    : 'flex-1 px-3 py-2 rounded-xl text-sm font-medium text-gray-400 border border-gray-700 hover:bg-gray-800 transition-colors min-h-[40px]'}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div>
              <label className={LABEL}>Model dùng mặc định</label>
              <select
                value={aiModel}
                onChange={e => setAiModel(e.target.value)}
                className={SELECT + ' min-h-[40px]'}
              >
                {(aiProvider === 'claude'
                  ? filterModelsByProvider(CLAUDE_MODELS, anthropicProvider, genzMode)
                  : GEMINI_MODELS).map(m => (
                  <option key={m.value} value={m.value} style={{ background: '#030712' }}>
                    {m.label}{m.badge ? ` · ${m.badge}` : ''}
                  </option>
                ))}
              </select>
            </div>
          </motion.div>

          {/* ── Gemini AI ──────────────────────────────── */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
            <div className='flex items-center gap-2 sm:gap-3 md:gap-4 mb-2 sm:mb-3 md:mb-4 flex-wrap gap-y-1'>
              <Bot size={18} className='text-violet-400 shrink-0' />
              <h2 className='font-semibold text-white'>Google Gemini AI</h2>
              <Tooltip text='Mở trang lấy Gemini API Key.' position='bottom' maxWidth={200}>
                <a
                  href='https://aistudio.google.com/app/apikey'
                  target='_blank'
                  rel='noreferrer'
                  className='ml-auto text-xs text-violet-400 hover:underline flex items-center gap-1'
                >
                  <Key size={11} /> Lấy API Key
                </a>
              </Tooltip>
            </div>

            {/* Key field */}
            <div className='mb-2 sm:mb-3 md:mb-4'>
              <label className={LABEL}>
                Gemini API Key
                {remote.gemini_key_set
                  ? <span className='ml-2 text-emerald-400'>✓ Đã cấu hình</span>
                  : <span className='ml-2 text-yellow-400'>⚠ Chưa cấu hình</span>
                }
              </label>
              <div className='relative'>
                <Tooltip text={isAdmin ? 'Nhập Gemini API Key (bắt đầu bằng AIza...).' : 'Chỉ Admin có thể xem và sửa API key.'} position='top' maxWidth={240} className="w-full">
                  <input
                    type={showGemini ? 'text' : 'password'}
                    className={INPUT + ' pr-10 min-h-[40px] disabled:opacity-50'}
                    placeholder={isAdmin ? 'AIza...' : '(chỉ admin xem được)'}
                    value={geminiKey}
                    onChange={e => setGeminiKey(e.target.value)}
                    disabled={!isAdmin}
                  />
                </Tooltip>
                {isAdmin && (
                  <Tooltip text={showGemini ? 'Ẩn API key.' : 'Hiện API key.'} position='left'>
                    <button type='button' onClick={() => setShowGemini(v => !v)}
                      className='absolute inset-y-0 right-0 px-3 flex items-center justify-center text-gray-500 hover:text-white transition-colors'>
                      {showGemini ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </Tooltip>
                )}
              </div>
              <p className='text-xs text-gray-500 mt-1.5 flex items-start gap-1'>
                <Info size={11} className='flex-shrink-0 mt-0.5' />
                Nếu để trống, hệ thống dùng giá trị trong file <code className='text-violet-300'>.env</code>
              </p>
            </div>

            {/* Model selector */}
            <div className='mb-2 sm:mb-3 md:mb-4'>
              <label className={LABEL}>Model AI</label>
              <div className='grid grid-cols-1 sm:grid-cols-2 gap-2'>
                {GEMINI_MODELS.map(m => (
                  <Tooltip key={m.value} text={`Chọn ${m.label} — ${m.badge}.`} position='bottom' maxWidth={200} className="w-full h-full">
                    <button
                      type='button'
                      disabled={!isAdmin}
                      onClick={() => isAdmin && setGeminiModel(m.value)}
                      className={`w-full p-3 rounded-xl text-left transition-all border ${
                        geminiModel === m.value
                          ? 'border-violet-500 bg-violet-500/10'
                          : 'border-gray-700 bg-gray-950 hover:border-gray-600'
                      } disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                      <p className='text-xs font-medium text-white'>{m.label}</p>
                      <span className='text-xs text-violet-300'>{m.badge}</span>
                    </button>
                  </Tooltip>
                ))}
              </div>
            </div>

            {/* Test result */}
            {testResult && (
              <div className={`rounded-xl p-3 flex items-start gap-2 sm:gap-3 md:gap-4 mb-3 sm:mb-4 md:mb-5 text-sm ${
                testResult.ok ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/20' : 'text-red-300 bg-red-500/10 border border-red-500/20'
              }`}>
                {testResult.ok
                  ? <CheckCircle size={16} className='flex-shrink-0 mt-0.5' />
                  : <XCircle size={16} className='flex-shrink-0 mt-0.5' />
                }
                <div className='min-w-0 break-words'>
                  {testResult.ok
                    ? <><span className='font-semibold'>Kết nối thành công!</span> Model: <code>{testResult.model}</code> — phản hồi: "{testResult.response}"</>
                    : <><span className='font-semibold'>Thất bại:</span> {testResult.error}</>
                  }
                </div>
              </div>
            )}

            {/* Actions */}
            {isAdmin && (
              <div className='flex flex-wrap gap-2'>
                <Tooltip text='Gửi request thử nghiệm để kiểm tra API key Gemini.' position='top' maxWidth={240}>
                  <button type='button' onClick={testGemini} disabled={testing}
                    className='flex items-center gap-2 sm:gap-3 md:gap-4 px-4 py-2.5 rounded-xl text-sm min-h-[44px] text-cyan-400 border border-cyan-400/30 hover:bg-cyan-400/10 transition-colors disabled:opacity-40'>
                    {testing ? <Loader2 size={14} className='animate-spin' /> : <FlaskConical size={14} />}
                    Kiểm tra kết nối
                  </button>
                </Tooltip>
                <Tooltip text='Xóa API key khỏi database — hệ thống sẽ dùng giá trị từ file .env.' position='top' maxWidth={260}>
                  <button type='button' onClick={() => { setGeminiKey(''); setShowGemini(false) }}
                    className={BTN_GHOST + ' text-xs py-2'}>
                    <RefreshCw size={13} /> Dùng .env
                  </button>
                </Tooltip>
              </div>
            )}
          </motion.div>

          {/* ── Tavily Search ──────────────────────────── */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className={CARD}>
            <div className='flex items-center gap-2 sm:gap-3 md:gap-4 mb-2 sm:mb-3 md:mb-4 flex-wrap gap-y-1'>
              <Zap size={18} className='text-yellow-400 shrink-0' />
              <h2 className='font-semibold text-white'>Tavily Search API</h2>
              <span className='text-xs text-gray-500 ml-1'>(tuỳ chọn — tìm kiếm xu hướng)</span>
              <Tooltip text='Mở trang app.tavily.com để lấy API key.' position='bottom' maxWidth={220}>
                <a
                  href='https://app.tavily.com'
                  target='_blank'
                  rel='noreferrer'
                  className='ml-auto text-xs text-violet-400 hover:underline flex items-center gap-1'
                >
                  <Key size={11} /> Lấy API Key
                </a>
              </Tooltip>
            </div>

            <div className='mb-3'>
              <label className={LABEL}>
                Tavily API Key
                {remote.tavily_key_set
                  ? <span className='ml-2 text-emerald-400'>✓ Đã cấu hình</span>
                  : <span className='ml-2 text-gray-500'>— Chưa cấu hình</span>
                }
              </label>
              <div className='relative'>
                <Tooltip text={isAdmin ? 'Nhập Tavily API Key (bắt đầu bằng tvly-...).' : 'Chỉ Admin có thể xem và sửa API key.'} position='top' maxWidth={240} className="w-full">
                  <input
                    type={showTavily ? 'text' : 'password'}
                    className={INPUT + ' pr-10 min-h-[40px] disabled:opacity-50'}
                    placeholder={isAdmin ? 'tvly-...' : '(chỉ admin xem được)'}
                    value={tavilyKey}
                    onChange={e => setTavilyKey(e.target.value)}
                    disabled={!isAdmin}
                  />
                </Tooltip>
                {isAdmin && (
                  <Tooltip text={showTavily ? 'Ẩn API key.' : 'Hiện API key.'} position='left'>
                    <button type='button' onClick={() => setShowTavily(v => !v)}
                      className='absolute inset-y-0 right-0 px-3 flex items-center justify-center text-gray-500 hover:text-white transition-colors'>
                      {showTavily ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </Tooltip>
                )}
              </div>
              <p className='text-xs text-gray-500 mt-1.5 flex items-start gap-1'>
                <Info size={11} className='flex-shrink-0 mt-0.5' />
                Nếu không cấu hình, tính năng tìm kiếm xu hướng sẽ bị tắt.
              </p>
            </div>

            {tavilyTestResult && (
              <div className={`rounded-xl p-3 flex items-start gap-2 sm:gap-3 md:gap-4 mt-3 text-sm ${
                tavilyTestResult.ok ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/20' : 'text-red-300 bg-red-500/10 border border-red-500/20'
              }`}>
                {tavilyTestResult.ok
                  ? <CheckCircle size={16} className='flex-shrink-0 mt-0.5' />
                  : <XCircle size={16} className='flex-shrink-0 mt-0.5' />
                }
                <span className='min-w-0 break-words'>{tavilyTestResult.ok ? tavilyTestResult.message : <><span className='font-semibold'>Thất bại:</span> {tavilyTestResult.error}</>}</span>
              </div>
            )}

            {isAdmin && (
              <div className='mt-3'>
                <Tooltip text='Gửi request thử nghiệm để kiểm tra API key Tavily.' position='top' maxWidth={240}>
                  <button type='button' onClick={testTavily} disabled={testingTavily}
                    className='flex items-center gap-2 sm:gap-3 md:gap-4 px-4 py-2.5 rounded-xl text-sm min-h-[44px] text-yellow-400 border border-yellow-400/30 hover:bg-yellow-400/10 transition-colors disabled:opacity-40'>
                    {testingTavily ? <Loader2 size={14} className='animate-spin' /> : <FlaskConical size={14} />}
                    Kiểm tra kết nối
                  </button>
                </Tooltip>
              </div>
            )}
          </motion.div>

          {/* ── Anthropic (Claude) API Key ───────────────── */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className={CARD}>
            <div className='flex items-center gap-2 sm:gap-3 mb-2 sm:mb-3 md:mb-4 flex-wrap gap-y-1'>
              <Key size={18} className='text-orange-400 shrink-0' />
              <h2 className='font-semibold text-white'>Anthropic — Claude API Key</h2>
              <span className='text-xs px-1.5 py-0.5 rounded-lg bg-gray-800 text-gray-400 ml-1'>Tùy chọn</span>
              {remote.anthropic_key_set
                ? <span className='ml-auto text-xs text-emerald-400 flex items-center gap-1'><CheckCircle size={11} /> Claude đang dùng</span>
                : <span className='ml-auto text-xs text-gray-500 flex items-center gap-1'><Info size={11} /> Gemini fallback</span>
              }
            </div>

            {/* Provider selector */}
            <div className='grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3'>
              {[
                { value: 'direct', label: 'Direct Anthropic', tip: 'Gọi thẳng api.anthropic.com bằng Anthropic key.', sub: 'Chính hãng' },
                { value: 'proxy', label: 'Proxy OpusMax', tip: 'Gọi Claude qua OpusMax bằng Anthropic-compatible API.', sub: 'Đại lý phân phối' },
                { value: 'genz', label: 'Proxy Genz', tip: 'Gọi Claude qua Genz (gwai.cloud). Hỗ trợ mode default/max (max = extended thinking + 1M context).', sub: 'Đại lý phân phối' },
              ].map(p => {
                const active = anthropicProvider === p.value
                const accent = p.value === 'genz' ? 'border-emerald-500 bg-emerald-500/10'
                  : p.value === 'proxy' ? 'border-cyan-500 bg-cyan-500/10'
                  : 'border-orange-500 bg-orange-500/10'
                const subColor = p.value === 'genz' ? 'text-emerald-300'
                  : p.value === 'proxy' ? 'text-cyan-300'
                  : 'text-orange-300'
                return (
                <Tooltip key={p.value} text={p.tip} position='bottom' maxWidth={260} className="w-full h-full">
                  <button type='button' disabled={!isAdmin} onClick={() => {
                      setAnthropicProvider(p.value)
                      // Auto-fill base URL mặc định khi đổi provider (chỉ khi URL rỗng hoặc là default khác)
                      const def = PROVIDER_DEFAULT_URLS[p.value]
                      if (def && (anthropicBaseUrl === '' || PROVIDER_DEFAULT_URL_LIST.includes(anthropicBaseUrl))) {
                        setAnthropicBaseUrl(def)
                      }
                    }}
                    className={`w-full rounded-xl border px-3 py-2 text-left transition-all ${active ? accent : 'border-gray-700 bg-gray-950 hover:border-gray-600'} disabled:opacity-50`}>
                    <p className='text-xs font-medium text-white'>{p.label}</p>
                    <span className={`text-xs ${subColor}`}>{p.sub}</span>
                  </button>
                </Tooltip>
                )
              })}
            </div>

            {/* Fallback notice */}
            <div className={`rounded-xl px-3 py-2.5 mb-4 flex items-start gap-2 text-xs ${
              remote.anthropic_key_set
                ? 'bg-emerald-500/8 border border-emerald-500/15 text-emerald-300'
                : 'bg-blue-500/8 border border-blue-500/15 text-blue-300'
            }`}>
              <Info size={12} className='flex-shrink-0 mt-0.5' />
              {remote.anthropic_key_set
                ? `Claude đang dùng qua ${anthropicProvider === 'proxy' ? 'OpusMax proxy' : anthropicProvider === 'genz' ? `Genz proxy (mode ${genzMode === 'max' ? 'Max' : 'Default'})` : 'Direct Anthropic'}.`
                : 'Chưa có key hợp lệ → các luồng Claude tự fallback sang Gemini. Hệ thống vẫn chạy đầy đủ.'
              }
            </div>

            <div className='relative mb-3'>
              <Tooltip text={isAdmin ? (anthropicProvider === 'proxy' ? 'Nhập OpusMax key dạng sk-...' : anthropicProvider === 'genz' ? 'Nhập Genz key dạng sk-ant-api03-...' : 'Nhập Anthropic key dạng sk-ant-api03-...') : 'Chỉ Admin có thể xem.'} position='top' maxWidth={280} className='w-full'>
                <input
                  type={showAnthropic ? 'text' : 'password'}
                  className={INPUT + ' pr-10 min-h-[40px] disabled:opacity-50'}
                  placeholder={isAdmin ? (anthropicProvider === 'proxy' ? 'sk-... (OpusMax)' : anthropicProvider === 'genz' ? 'sk-ant-api03-... (Genz)' : 'sk-ant-api03-...') : '(chỉ admin xem được)'}
                  value={anthropicKey}
                  onChange={e => setAnthropicKey(e.target.value)}
                  disabled={!isAdmin}
                />
              </Tooltip>
              {isAdmin && (
                <button type='button' onClick={() => setShowAnthropic(v => !v)}
                  className='absolute inset-y-0 right-0 px-3 flex items-center justify-center text-gray-500 hover:text-white transition-colors'>
                  {showAnthropic ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              )}
            </div>

            {(anthropicProvider === 'proxy' || anthropicProvider === 'genz') && (
              <div className='mb-3'>
                <Tooltip text={`Base URL ${anthropicProvider === 'genz' ? 'Genz (gwai.cloud)' : 'OpusMax'}. SDK Anthropic sẽ gọi {base_url}/v1/messages và {base_url}/v1/models.`} position='top' maxWidth={300}>
                  <label className={LABEL}>Proxy Base URL</label>
                </Tooltip>
                <input
                  type='text'
                  className={INPUT + ' min-h-[40px] disabled:opacity-50'}
                  value={anthropicBaseUrl}
                  onChange={e => setAnthropicBaseUrl(e.target.value)}
                  disabled={!isAdmin}
                  placeholder={anthropicProvider === 'genz' ? 'https://1gw.gwai.cloud' : 'https://opusmax.shop'}
                />
              </div>
            )}

            {anthropicProvider === 'genz' && (
              <div className='mb-3'>
                <Tooltip text='Default = phản hồi nhanh, model thường. Max = extended thinking (model suy nghĩ trước), hỗ trợ 1M context cho Sonnet/Opus — chậm & tốn token hơn. Theo docx Genz.' position='top' maxWidth={340}>
                  <label className={LABEL}>Genz Mode</label>
                </Tooltip>
                <div className='grid grid-cols-2 gap-2'>
                  {[
                    { value: 'default', label: 'Default', desc: 'Nhanh, tiết kiệm' },
                    { value: 'max', label: 'Max', desc: 'Thinking + 1M context' },
                  ].map(m => (
                    <button key={m.value} type='button' disabled={!isAdmin} onClick={() => setGenzMode(m.value)}
                      className={`w-full rounded-xl border px-3 py-2 text-left transition-all ${genzMode === m.value ? 'border-emerald-500 bg-emerald-500/10' : 'border-gray-700 bg-gray-950 hover:border-gray-600'} disabled:opacity-50`}>
                      <p className='text-xs font-medium text-white'>{m.label}</p>
                      <span className='text-xs text-emerald-300/80'>{m.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {claudeTestResult && (
              <div className={`rounded-xl p-3 flex items-start gap-2 mb-3 text-sm ${
                claudeTestResult.ok ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/20' : 'text-red-300 bg-red-500/10 border border-red-500/20'
              }`}>
                {claudeTestResult.ok
                  ? <CheckCircle size={16} className='flex-shrink-0 mt-0.5' />
                  : <XCircle size={16} className='flex-shrink-0 mt-0.5' />
                }
                <span className='min-w-0 break-words'>{claudeTestResult.ok ? `${claudeTestResult.message} (${claudeTestResult.provider || anthropicProvider})` : <><span className='font-semibold'>Thất bại:</span> {claudeTestResult.error}</>}</span>
              </div>
            )}

            {claudeModelsResult && (
              <div className={`rounded-xl p-3 mb-3 text-xs ${claudeModelsResult.error ? 'text-red-300 bg-red-500/10 border border-red-500/20' : 'text-gray-300 bg-gray-950 border border-gray-800'}`}>
                {claudeModelsResult.error ? (
                  <><span className='font-semibold'>Không lấy được model:</span> {claudeModelsResult.error}</>
                ) : (
                  <>
                    <div className='font-semibold text-emerald-300 mb-1'>Models ({claudeModelsResult.count || 0}) — {claudeModelsResult.provider}</div>
                    <div className='flex flex-wrap gap-1'>
                      {(claudeModelsResult.models || []).slice(0, 20).map(m => <code key={m.id} className='px-1.5 py-0.5 rounded bg-gray-800 text-xs break-all'>{m.id}</code>)}
                    </div>
                  </>
                )}
              </div>
            )}

            {allModelsResult && (
              <div className={`rounded-xl p-3 mb-3 text-xs ${allModelsResult.error ? 'text-red-300 bg-red-500/10 border border-red-500/20' : 'text-gray-300 bg-gray-950 border border-gray-800'}`}>
                {allModelsResult.error ? (
                  <><span className='font-semibold text-red-300'>Test thất bại:</span> {allModelsResult.error}</>
                ) : (
                  <>
                    <div className='font-semibold mb-1'>
                      <span className='text-emerald-300'>{allModelsResult.alive_count ?? 0} sống</span>
                      <span className='text-gray-500'> · </span>
                      <span className='text-red-300'>{allModelsResult.dead_count ?? 0} chết</span>
                      <span className='text-gray-500'> · </span>
                      <span className='text-amber-300'>{allModelsResult.errored_count ?? 0} lỗi tạm thời</span>
                      <span className='text-gray-500'> qua {allModelsResult.provider}</span>
                    </div>
                    {(allModelsResult.dead || []).length > 0 && (
                      <div className='mb-1'>
                        <span className='text-red-300'>Chết chắc (503/404): </span>
                        <span className='flex flex-wrap gap-1 mt-1'>
                          {allModelsResult.dead.map(m => <code key={m} className='px-1.5 py-0.5 rounded bg-red-500/10 border border-red-500/30 text-red-300 text-xs break-all'>{m}</code>)}
                        </span>
                      </div>
                    )}
                    {(allModelsResult.errored || []).length > 0 && (
                      <div className='mb-1'>
                        <span className='text-amber-300'>Lỗi tạm thời (throttle/timeout — test lại): </span>
                        <span className='flex flex-wrap gap-1 mt-1'>
                          {allModelsResult.errored.map(m => <code key={m} className='px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs break-all'>{m}</code>)}
                        </span>
                      </div>
                    )}
                    {(allModelsResult.alive || []).length > 0 && (
                      <div>
                        <span className='text-emerald-300'>Sống: </span>
                        <span className='flex flex-wrap gap-1 mt-1'>
                          {allModelsResult.alive.map(m => <code key={m} className='px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs break-all'>{m}</code>)}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {isAdmin && (
              <div className='flex flex-wrap gap-2'>
                <Tooltip text='Gọi thử Claude Haiku với cấu hình Direct/Proxy/Genz hiện tại.' position='top' maxWidth={280}>
                  <button type='button' onClick={testClaude} disabled={testingClaude || !anthropicKey}
                    className='flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm min-h-[44px] text-orange-400 border border-orange-400/30 hover:bg-orange-400/10 transition-colors disabled:opacity-40'>
                    {testingClaude ? <Loader2 size={14} className='animate-spin' /> : <FlaskConical size={14} />}
                    Kiểm tra kết nối
                  </button>
                </Tooltip>
                <Tooltip text='Gọi /v1/models qua Direct/Proxy/Genz để xem provider hỗ trợ model nào.' position='top' maxWidth={300}>
                  <button type='button' onClick={listAnthropicModels} disabled={testingClaudeModels || !anthropicKey}
                    className='flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm min-h-[44px] text-cyan-400 border border-cyan-400/30 hover:bg-cyan-400/10 transition-colors disabled:opacity-40'>
                    {testingClaudeModels ? <Loader2 size={14} className='animate-spin' /> : <RefreshCw size={14} />}
                    Liệt kê model
                  </button>
                </Tooltip>
                <Tooltip text='Test từng model Claude bằng 1 request nhỏ. Chỉ model CHẾT chắc (503/404) mới bị đánh dấu ĐỎ và lưu; throttle/timeout chỉ đánh dấu VÀNG (tự mất). Đỏ giữ qua reload.' position='top' maxWidth={360}>
                  <button type='button' onClick={testAllModels} disabled={testingAllModels || !anthropicKey}
                    className='flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm min-h-[44px] text-rose-400 border border-rose-400/30 hover:bg-rose-400/10 transition-colors disabled:opacity-40'>
                    {testingAllModels ? <Loader2 size={14} className='animate-spin' /> : <Zap size={14} />}
                    Test tất cả model
                  </button>
                </Tooltip>
                <Tooltip text='Xóa toàn bộ đánh dấu ĐỎ/VÀNG (dùng khi biết model còn sống nhưng đang bị đỏ do test hụt).' position='top' maxWidth={300}>
                  <button type='button' onClick={clearDeadMarks} disabled={testingAllModels || (deadModels.size === 0 && erroredModels.size === 0)}
                    className='flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm min-h-[44px] text-gray-400 border border-gray-600/40 hover:bg-gray-700/20 transition-colors disabled:opacity-40'>
                    <XCircle size={14} />
                    Xóa đánh dấu
                  </button>
                </Tooltip>
              </div>
            )}
          </motion.div>

          {/* ── Telegram Notifications ──────────────────── */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className={CARD}>
            <div className='flex items-center gap-2 sm:gap-3 mb-2 sm:mb-3 md:mb-4 flex-wrap gap-y-1'>
              <Send size={18} className='text-sky-400 shrink-0' />
              <h2 className='font-semibold text-white'>Telegram Notifications</h2>
              <span className='text-xs text-gray-500 ml-1'>(thông báo cho Founder)</span>
              {remote.telegram_configured
                ? <span className='ml-auto text-xs text-emerald-400 flex items-center gap-1'><CheckCircle size={11} /> Đã kết nối</span>
                : <span className='ml-auto text-xs text-gray-500'>— Chưa cấu hình</span>
              }
            </div>

            <p className='text-xs text-gray-500 mb-4 flex items-start gap-1.5'>
              <Info size={11} className='flex-shrink-0 mt-0.5' />
              Khi AI Code Review phát hiện vấn đề nghiêm trọng, hệ thống sẽ tự động gửi cảnh báo qua Telegram.
              Tạo bot tại <a href='https://t.me/BotFather' target='_blank' rel='noreferrer' className='text-sky-400 hover:underline'>@BotFather</a>, lấy Chat ID tại <a href='https://t.me/userinfobot' target='_blank' rel='noreferrer' className='text-sky-400 hover:underline'>@userinfobot</a>.
            </p>

            <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3'>
              <div>
                <label className={LABEL}>
                  Bot Token
                </label>
                <div className='relative'>
                  <Tooltip text={isAdmin ? 'Token từ @BotFather, dạng 123456:ABC-DEF...' : 'Chỉ Admin có thể xem.'} position='top' maxWidth={240} className="w-full">
                    <input
                      type={showTelegram ? 'text' : 'password'}
                      className={INPUT + ' pr-10 min-h-[40px] disabled:opacity-50'}
                      placeholder={isAdmin ? '123456:ABC-DEF...' : '(chỉ admin xem được)'}
                      value={telegramToken}
                      onChange={e => setTelegramToken(e.target.value)}
                      disabled={!isAdmin}
                    />
                  </Tooltip>
                  {isAdmin && (
                    <button type='button' onClick={() => setShowTelegram(v => !v)}
                      className='absolute inset-y-0 right-0 px-3 flex items-center justify-center text-gray-500 hover:text-white transition-colors'>
                      {showTelegram ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  )}
                </div>
              </div>
              <div>
                <Tooltip text='Chat ID cá nhân hoặc group ID — lấy từ @userinfobot. Dạng số âm nếu là group.' position='top' maxWidth={280}>
                  <label className={LABEL}>Chat ID</label>
                </Tooltip>
                <input
                  type='text'
                  className={INPUT + ' min-h-[40px] disabled:opacity-50'}
                  placeholder='-1001234567890'
                  value={telegramChatId}
                  onChange={e => setTelegramChatId(e.target.value)}
                  disabled={!isAdmin}
                />
              </div>
            </div>

            {telegramTestResult && (
              <div className={`rounded-xl p-3 flex items-start gap-2 mb-3 text-sm ${
                telegramTestResult.ok ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/20' : 'text-red-300 bg-red-500/10 border border-red-500/20'
              }`}>
                {telegramTestResult.ok
                  ? <CheckCircle size={16} className='flex-shrink-0 mt-0.5' />
                  : <XCircle size={16} className='flex-shrink-0 mt-0.5' />
                }
                <span className='min-w-0 break-words'>{telegramTestResult.ok ? telegramTestResult.message : <><span className='font-semibold'>Thất bại:</span> {telegramTestResult.error}</>}</span>
              </div>
            )}

            {isAdmin && (
              <Tooltip text='Gửi tin nhắn thử nghiệm tới Telegram — xác nhận bot và chat_id hoạt động.' position='top' maxWidth={280}>
                <button type='button' onClick={testTelegram} disabled={testingTelegram || !telegramToken || !telegramChatId}
                  className='flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm min-h-[44px] text-sky-400 border border-sky-400/30 hover:bg-sky-400/10 transition-colors disabled:opacity-40'>
                  {testingTelegram ? <Loader2 size={14} className='animate-spin' /> : <FlaskConical size={14} />}
                  Gửi tin nhắn thử
                </button>
              </Tooltip>
            )}
          </motion.div>

          {/* ── AI Code Review ──────────────────────────── */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className={CARD}>
            <div className='flex items-center gap-2 sm:gap-3 mb-2 sm:mb-3 md:mb-4 flex-wrap gap-y-1'>
              <Shield size={18} className='text-violet-400 shrink-0' />
              <h2 className='font-semibold text-white'>AI Code Review — 3 Tầng</h2>
              {isAdmin && (
                <Tooltip text={reviewEnabled ? 'Nhấn để tắt hệ thống review' : 'Nhấn để bật hệ thống review'} position='bottom' maxWidth={220}>
                  <button type='button' onClick={() => setReviewEnabled(v => !v)} className='ml-auto flex items-center gap-1.5 text-xs py-2.5 px-1.5 min-h-[40px]'>
                    {reviewEnabled
                      ? <><ToggleRight size={20} className='text-emerald-400' /><span className='text-emerald-400'>Đang bật</span></>
                      : <><ToggleLeft size={20} className='text-gray-500' /><span className='text-gray-500'>Đang tắt</span></>
                    }
                  </button>
                </Tooltip>
              )}
            </div>

            <p className='text-xs text-gray-500 mb-4'>
              3 tầng AI tự kiểm tra code: Worker (scan nhanh) → Aggregator (tổng hợp) → Judge (phán quyết cuối).
              {remote.anthropic_key_set
                ? ' Đang dùng Claude (Haiku/Sonnet/Opus) theo spec.'
                : ' Đang dùng Gemini fallback — thêm Anthropic key ở trên để chuyển sang Claude.'
              }
            </p>

            <div className='space-y-3 mb-4'>
              {(() => {
                const accent = modelAccentClasses(anthropicProvider)
                return [
                { label: 'Tầng 1 — Worker', tooltip: 'Scan từng file nhanh — dùng model nhẹ để tiết kiệm chi phí.', value: reviewWorkerModel, setValue: setReviewWorkerModel, badge: 'Nhanh/Rẻ' },
                { label: 'Tầng 2 — Aggregator', tooltip: 'Tổng hợp findings từ Worker — cần model có ngữ cảnh tốt hơn.', value: reviewAggModel, setValue: setReviewAggModel, badge: 'Cân bằng' },
                { label: 'Tầng 3 — Judge', tooltip: 'Ra phán quyết cuối + gửi Telegram — cần model mạnh nhất.', value: reviewJudgeModel, setValue: setReviewJudgeModel, badge: 'Mạnh nhất' },
              ].map(tier => (
                <div key={tier.label}>
                  <Tooltip text={tier.tooltip} position='top' maxWidth={260}>
                    <label className={LABEL + ' cursor-help'}>{tier.label} <span className={accent.selectedText}>{tier.badge}</span></label>
                  </Tooltip>
                  <div className='grid grid-cols-2 sm:grid-cols-4 gap-1.5'>
                    {filterModelsByProvider(REVIEW_MODELS, anthropicProvider, genzMode).map(m => {
                      const dead = isModelDead(m.value)
                      const errored = isModelErrored(m.value)
                      const mark = dead ? 'dead' : (errored ? 'errored' : 'normal')
                      return (
                      <button
                        key={m.value}
                        type='button'
                        disabled={!isAdmin}
                        onClick={() => isAdmin && tier.setValue(m.value)}
                        className={`p-2 rounded-xl text-left transition-all border text-xs ${
                          mark === 'dead'
                            ? 'border-red-500 bg-red-500/10'
                            : mark === 'errored'
                              ? 'border-amber-500 bg-amber-500/10'
                              : tier.value === m.value
                                ? `${accent.selectedBorder} ${accent.selectedBg}`
                                : 'border-gray-700 bg-gray-950 hover:border-gray-600'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                        title={mark === 'dead' ? 'Model CHẾT chắc (test lại để kiểm tra)' : mark === 'errored' ? 'Lỗi tạm thời (throttle/timeout) — test lại' : undefined}
                      >
                        <p className={`font-medium truncate ${mark === 'dead' ? 'text-red-300' : mark === 'errored' ? 'text-amber-300' : 'text-white'}`}>{m.label}</p>
                        <span className={mark === 'dead' ? 'text-red-400' : mark === 'errored' ? 'text-amber-400' : accent.selectedText}>{mark === 'dead' ? '⚠ Chết' : mark === 'errored' ? '⚠ Lỗi TT' : m.badge}</span>
                      </button>
                      )
                    })}
                  </div>
                </div>
              ))
              })()}
            </div>

            <div className='flex items-center gap-3 flex-wrap gap-y-2'>
              <Tooltip text='Khoảng thời gian giữa các chu trình review tự động. Mặc định 6 giờ.' position='top' maxWidth={260}>
                <label className={LABEL + ' mb-0 whitespace-nowrap'}>Chu kỳ tự động</label>
              </Tooltip>
              <div className='flex items-center gap-2'>
                <Clock size={14} className='text-gray-500' />
                <input
                  type='number'
                  min='1'
                  max='168'
                  value={reviewCycleHours}
                  onChange={e => setReviewCycleHours(e.target.value)}
                  disabled={!isAdmin}
                  className={INPUT + ' w-20 text-center min-h-[40px] disabled:opacity-50'}
                />
                <span className='text-sm text-gray-400'>giờ/lần</span>
              </div>
            </div>
          </motion.div>

          {/* ── AI Department ──────────────────────────── */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }} className={CARD}>
            <div className='flex items-center gap-2 sm:gap-3 mb-2 sm:mb-3 md:mb-4 flex-wrap gap-y-1'>
              <Bot size={18} className='text-cyan-400 shrink-0' />
              <h2 className='font-semibold text-white'>Phòng Ban AI (Multi-Agent)</h2>
              {isAdmin && (
                <Tooltip text={deptEnabled ? 'Nhấn để tắt Phòng Ban AI' : 'Nhấn để bật Phòng Ban AI'} position='bottom' maxWidth={220}>
                  <button type='button' onClick={() => setDeptEnabled(v => !v)} className='ml-auto flex items-center gap-1.5 text-xs py-2.5 px-1.5 min-h-[40px]'>
                    {deptEnabled
                      ? <><ToggleRight size={20} className='text-emerald-400' /><span className='text-emerald-400'>Đang bật</span></>
                      : <><ToggleLeft size={20} className='text-gray-500' /><span className='text-gray-500'>Đang tắt</span></>
                    }
                  </button>
                </Tooltip>
              )}
            </div>

            <p className='text-xs text-gray-500 mb-4'>
              Nhân sự AI tự động: Script Concepter, Trend Researcher, QC Agent, Trend Spotter (chạy nền).
              Cần Gemini API Key và Tavily Key để hoạt động đầy đủ.
            </p>

            {/* Model theo từng vị trí — mỗi persona 1 model riêng */}
            <div className='mb-4'>
              {(() => {
                const accent = modelAccentClasses(anthropicProvider)
                return (
              <>
              <Tooltip text='Mỗi vị trí nên dùng model phù hợp: Writer/Director/QC → Claude (sáng tạo, suy luận); Researcher/Trend Spotter → Gemini Flash (rẻ, nhanh, chạy nền). Claude là chính; Gemini tự fallback khi thiếu Anthropic key.' position='top' maxWidth={340}>
                <label className={LABEL + ' cursor-help'}>Model theo vị trí <span className={accent.selectedText}>({accent.label})</span></label>
              </Tooltip>
              <div className='space-y-2'>
                {DEPT_ROLE_DEFS.map(role => {
                  const val = deptRoleModels[role.key] || role.def
                  return (
                    <div key={role.key} className='flex flex-col sm:flex-row items-start sm:items-center gap-2'>
                      <div className='flex-shrink-0 w-full sm:w-48'>
                        <p className='text-xs font-medium text-white leading-tight'>{role.label}</p>
                      </div>
                      <select
                        value={val}
                        disabled={!isAdmin}
                        onChange={e => isAdmin && setDeptRoleModels(p => ({ ...p, [role.key]: e.target.value }))}
                        className={INPUT + ' flex-1 min-h-[40px] disabled:opacity-50'}
                      >
                        {filterModelsByProvider(REVIEW_MODELS, anthropicProvider, genzMode).map(m => {
                          const dead = isModelDead(m.value)
                          const errored = isModelErrored(m.value)
                          const prefix = dead ? '⚠ Chết — ' : (errored ? '⚠ Lỗi — ' : '')
                          return <option key={m.value} value={m.value}>{prefix}{m.label} ({m.badge})</option>
                        })}
                      </select>
                      <Tooltip text={role.desc} position='top' maxWidth={240}>
                        <Info size={13} className='text-gray-500 flex-shrink-0 cursor-help' />
                      </Tooltip>
                    </div>
                  )
                })}
              </div>
              <p className='text-xs text-gray-500 flex items-start gap-1 mt-2'>
                <Info size={11} className='flex-shrink-0 mt-0.5' />
                <>Claude tự fallback sang Gemini khi thiếu key. Đổi model áp dụng cho lần chạy Phòng Ban AI tiếp theo.</>
              </p>
              </>
                )
              })()}
            </div>

            <div className='flex items-center gap-3 flex-wrap gap-y-2'>
              <Tooltip text='Trend Spotter tự động cập nhật xu hướng định kỳ theo giờ này. Mặc định 6 giờ.' position='top' maxWidth={280}>
                <label className={LABEL + ' mb-0 whitespace-nowrap'}>Trend Spotter</label>
              </Tooltip>
              <div className='flex items-center gap-2'>
                <Clock size={14} className='text-gray-500' />
                <input
                  type='number'
                  min='1'
                  max='72'
                  value={deptTrendHours}
                  onChange={e => setDeptTrendHours(e.target.value)}
                  disabled={!isAdmin}
                  className={INPUT + ' w-20 text-center min-h-[40px] disabled:opacity-50'}
                />
                <span className='text-sm text-gray-400'>giờ/lần</span>
              </div>
            </div>
          </motion.div>

          {/* ── Save button ────────────────────────────── */}
          {isAdmin && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
              <Tooltip text='Lưu tất cả thay đổi vào database.' position='top' maxWidth={260} className="w-full">
                <button onClick={save} disabled={saving} className={BTN_PRIMARY + ' w-full py-3 text-sm'}>
                  {saving ? <Loader2 size={16} className='animate-spin' /> : <Save size={16} />}
                  Lưu tất cả cài đặt
                </button>
              </Tooltip>
              <p className='text-xs text-gray-500 text-center mt-2'>
                Key được lưu trong database — không cần khởi động lại server.
              </p>
            </motion.div>
          )}
        </div>
      </div>
      )}
    </div>
  )
}



