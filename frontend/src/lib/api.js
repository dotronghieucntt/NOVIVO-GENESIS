import axios from 'axios'
import toast from 'react-hot-toast'

// Debounce 403 toasts — a batched action can fire several at once
let _last403 = 0
function _notifyForbidden(detail) {
  const now = Date.now()
  if (now - _last403 < 2000) return
  _last403 = now
  toast.error(detail || 'Bạn không có quyền thực hiện thao tác này.', { duration: 3500 })
}

// Detect Electron production (file:// protocol) vs dev (Vite proxy)
const IS_ELECTRON_FILE = window.location.protocol === 'file:'
const BACKEND = IS_ELECTRON_FILE ? 'http://127.0.0.1:8001' : ''
const API_BASE = IS_ELECTRON_FILE ? `${BACKEND}/api` : '/api'

// Build correct login URL regardless of protocol (file:// or http://)
// file:// example: file:///C:/Users/.../dist/index.html  -> file:///C:/Users/.../dist/index.html#/login
export function goToLogin() {
  if (window.location.protocol === 'file:') {
    const base = window.location.href.split('#')[0]
    window.location.href = base + '#/login'
  } else {
    window.location.href = '/#/login'
  }
}

// ─── Backend offline guard ────────────────────────────────────────────────────
// Strategy: fire ONE health-check on the first request. All concurrent requests
// wait for that promise. If offline → inject a custom axios adapter that returns
// a fake response WITHOUT making an HTTP request, so the browser never logs
// ERR_CONNECTION_REFUSED for those calls (only the health-check itself shows).
let _offlineUntil = 0
let _healthGate = null  // shared Promise<boolean> — null means "needs a new check"

function _makeOfflineError(config) {
  const err = new Error('Backend offline')
  err.code = 'NOVIVO_GENESIS_BACKEND_OFFLINE'
  err.isOffline = true
  err.config = config
  err.response = {
    status: 503,
    statusText: 'Backend Offline',
    data: { detail: 'Backend offline' },
    headers: {},
    config,
  }
  return err
}

// Fake adapter: axios calls this instead of XHR. No network request is made.
const _offlineAdapter = (config) => Promise.reject(_makeOfflineError(config))

function _markOffline(retryMs = 30_000) {
  _offlineUntil = Date.now() + retryMs
  // Reset gate after the window so next request triggers a fresh health check
  setTimeout(() => { _healthGate = null }, retryMs)
}

function _markOnline() {
  _offlineUntil = 0
}

export function isBackendOnline() {
  return Date.now() >= _offlineUntil
}

// Force a fresh health check on the next request (use before user-initiated actions)
export function resetBackendCheck() {
  _offlineUntil = 0
  _healthGate = null
}

// In the Vite dev server (http://), route the health probe through the Vite
// middleware at /novivo-genesis-health so that Node.js (not the browser) makes the
// TCP connection to port 8001. This eliminates ERR_CONNECTION_REFUSED from
// the browser console entirely.
// In Electron (file://), there is no Vite server, so probe directly.
const _HEALTH_URL = IS_ELECTRON_FILE ? `${BACKEND}/health` : '/novivo-genesis-health'

// Returns a promise that resolves to true (online) or false (offline).
// Only fires one real HTTP request per offline window.
function _initHealthGate() {
  if (_healthGate) return _healthGate
  _healthGate = axios.get(_HEALTH_URL, { timeout: 3000 })
    .then((r) => {
      // Direct ping (Electron): any 2xx = online
      // Vite proxy: response body carries { online: true/false }
      const online = r.data?.online !== undefined ? r.data.online : true
      if (online) { _markOnline(); return true }
      _markOffline(30_000); return false
    })
    .catch(() => { _markOffline(30_000); return false })
  return _healthGate
}

// ─── Local backend instance ──────────────────────────────────────────────────
const api = axios.create({
  baseURL: API_BASE,
  timeout: 60000,
})

api.interceptors.request.use(async (config) => {
  // Wait for the health gate — if offline, override adapter so no HTTP request fires
  const online = await _initHealthGate()
  if (!online) {
    config.adapter = _offlineAdapter
  }
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => {
    _markOnline()
    return res
  },
  (err) => {
    // Mark backend as offline, but keep this as an error so callers use catch/fallback paths.
    if (!err.response && (err.code === 'ERR_NETWORK' || err.code === 'ERR_CONNECTION_REFUSED' || err.message === 'Network Error')) {
      _markOffline(30_000)
      err.isOffline = true
      return Promise.reject(err)
    }
    if (err.response?.status === 500) {
      console.error('[API 500]', err.config?.url, err.response?.data)
    }
    if (err.response?.status === 401) {
      localStorage.removeItem('token')
      setTimeout(() => goToLogin(), 300)
    } else if (err.response?.status === 403) {
      // Backend denied — staff lacks menu/feature permission
      _notifyForbidden(err.response?.data?.detail)
    }
    return Promise.reject(err)
  },
)

// ─── NOVIVO GENESIS external auth instance ──────────────────────────────────────────
// In Electron (file://) call the external URL directly (no Vite proxy).
// In dev/browser, proxy through Vite so Node.js makes the request — avoids CORS.
const NOVIVO_GENESIS_API = window.location.protocol === 'file:'
  ? 'https://api.novivo.net/api'
  : '/novivo-genesis-api'

const novivoApi = axios.create({
  baseURL: NOVIVO_GENESIS_API,
  timeout: 15000,
})

novivoApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

novivoApi.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token')
      // AuthContext handles redirect on /auth/me 401; interceptor handles all other routes
      if (!err.config?.url?.includes('/auth/me')) {
        setTimeout(() => goToLogin(), 300)
      }
    }
    return Promise.reject(err)
  },
)

// ─── Auth (via NOVIVO GENESIS API) ───────────────────────────────────────────────────
export const authApi = {
  login: (username, password) =>
    novivoApi.post('/auth/login', { username, password }),
  me: (config) => novivoApi.get('/auth/me', config),
  changePassword: (data) => novivoApi.put('/auth/change-password', data),
  updateProfile: (data) => novivoApi.put('/auth/profile', data),
  // Users management (NOVIVO GENESIS)
  listUsers: () => novivoApi.get('/auth/users'),
  register: (data) => novivoApi.post('/auth/register', data),
  // Local shadow user — gộp company_tier + permissions (NOVIVO GENESIS vẫn là nguồn role/full_name)
  localMe: () => api.get('/auth/me'),
}

// ─── Planning ────────────────────────────────────────────────────────────────
export const planningApi = {
  generateTopics: (data) => api.post('/planning/topics', data),
  createScript: (data) => api.post('/planning/script', data),
  getHistory: (params) => api.get('/planning/history', { params }),
  // Ideas CRUD
  listIdeas: (params) => api.get('/planning/ideas', { params }),
  createIdea: (data) => api.post('/planning/ideas', data),
  updateIdea: (id, data) => api.patch(`/planning/ideas/${id}`, data),
  deleteIdea: (id) => api.delete(`/planning/ideas/${id}`),
}

// ─── Content / Kanban ────────────────────────────────────────────────────────
export const contentApi = {
  listScripts: (params) => api.get('/content/scripts', { params }),
  getScript: (id) => api.get(`/content/scripts/${id}`),
  updateScript: (id, data) => api.patch(`/content/scripts/${id}`, data),
  deleteScript: (id) => api.delete(`/content/scripts/${id}`),
  getKanban: () => api.get('/content/kanban'),
}

// ─── Admin ───────────────────────────────────────────────────────────────────
export const adminApi = {
  listUsers: () => api.get('/admin/users'),
  createUser: (data) => api.post('/admin/users', data),
  updateUser: (id, data) => api.patch(`/admin/users/${id}`, data),
  getStats: () => api.get('/admin/stats'),
  createBackup: () => api.post('/admin/backup'),
  listBackups: () => api.get('/admin/backups'),
  // Dữ liệu mồ côi — dòng của vũ trụ đã xóa nhưng còn sót lại trong DB.
  // Trạng thái tìm kiếm ngữ nghĩa (RAG) — số dòng trong DB so với số vector đã index.
  ragStatus: () => api.get('/admin/rag-status'),
  ragReindexAll: () => api.post('/admin/rag-status/reindex-all', null, { timeout: 600000 }),
  scanOrphans: () => api.get('/admin/orphans'),
  purgeOrphans: () => api.post('/admin/orphans/purge'),
  // Tải file backup về. Endpoint yêu cầu JWT nên phải đi qua axios (một thẻ <a href>
  // sẽ không mang theo header Authorization) rồi mới bung ra blob.
  downloadBackup: async (filename) => {
    const r = await api.get(`/admin/backups/${encodeURIComponent(filename)}`, { responseType: 'blob' })
    const url = URL.createObjectURL(r.data)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  },
}

// ─── System Settings ─────────────────────────────────────────────────────────
export const settingsApi = {
  get: () => api.get('/settings'),
  update: (data) => api.patch('/settings', data),
  testGemini: (key, model) => api.post('/settings/test-gemini', { key: key || null, model: model || null }),
  testTavily: (key) => api.post('/settings/test-tavily', { key: key || null }),
  testTelegram: (token, chatId) => api.post('/settings/test-telegram', { token: token || null, chat_id: chatId || null }),
  testClaude: (key, model, provider, baseUrl, genzMode) => api.post('/settings/test-claude', { key: key || null, model: model || null, provider: provider || null, base_url: baseUrl || null, genz_mode: genzMode || null }),
  listAnthropicModels: (key, provider, baseUrl, genzMode) => api.post('/settings/test-anthropic-models', { key: key || null, provider: provider || null, base_url: baseUrl || null, genz_mode: genzMode || null }),
  testAllAnthropicModels: (key, provider, baseUrl, genzMode) => api.post('/settings/test-anthropic-models-all', { key: key || null, provider: provider || null, base_url: baseUrl || null, genz_mode: genzMode || null }, { timeout: 120000 }),
  // Phân quyền per-user (admin)
  listPermissionUsers:  ()            => api.get('/settings/permissions/users'),
  getPermissionSchema:  ()            => api.get('/settings/permissions/schema'),
  getPermissionUser:    (userId)      => api.get(`/settings/permissions/${userId}`),
  updatePermissionUser: (userId, body)=> api.patch(`/settings/permissions/${userId}`, body),
}

// ─── Chat (streaming) ────────────────────────────────────────────────────────
export async function* streamChat({ message, history = [], scriptId = null, scriptContext = '', universeId = null }) {
  const token = localStorage.getItem('token')
  const response = await fetch(`${API_BASE}/chat/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      message,
      history,
      script_id: scriptId,
      script_context: scriptContext,
      universe_id: universeId ?? null,
    }),
  })

  if (!response.ok) throw new Error('Chat request failed')
  if (!response.body) throw new Error('Chat response body is empty')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    const text = decoder.decode(value)
    const lines = text.split('\n')
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const chunk = line.slice(6)
        if (chunk === '[DONE]') return
        yield chunk
      }
    }
  }
}

// ─── Chat History ─────────────────────────────────────────────────────────────
export const chatApi = {
  getHistory: (limit = 200) => api.get('/chat/history', { params: { limit } }),
  clearHistory: () => api.delete('/chat/history'),
  deleteMessages: (ids) => api.post('/chat/messages/delete', { ids }),
}

// ─── Universe Engine: Tầng 1 — Tàng Kinh Các ────────────────────────────────
export const universeApi = {
  // Viral Rules
  listRules: (params) => api.get('/universe/rules', { params }),
  createRule: (data) => api.post('/universe/rules', data),
  updateRule: (id, data) => api.patch(`/universe/rules/${id}`, data),
  deleteRule: (id) => api.delete(`/universe/rules/${id}`),
  // Universes
  listUniverses: (params) => api.get('/universe/universes', { params }),
  getUniverse: (id) => api.get(`/universe/universes/${id}`),
  createUniverse: (data) => api.post('/universe/universes', data),
  generateUniverseDraft: (data) => api.post('/universe/universes/generate', data),
  // Bootstrap 1 phát: Universe + MacroArc + Mùa 1 + 5 luật + 3 công thức.
  // Endpoint có sẵn từ đầu nhưng chưa từng có nút nào gọi tới.
  quickStartUniverse: (data) => api.post('/universe/universes/quick-start', data),
  updateUniverse: (id, data) => api.patch(`/universe/universes/${id}`, data),
  deleteUniverse: (id) => api.delete(`/universe/universes/${id}`),
  // Characters
  listCharacters: (universeId) => api.get(`/universe/universes/${universeId}/characters`),
  addCharacter: (universeId, data) => api.post(`/universe/universes/${universeId}/characters`, data),
  updateCharacter: (universeId, charId, data) => api.patch(`/universe/universes/${universeId}/characters/${charId}`, data),
  deleteCharacter: (universeId, charId) => api.delete(`/universe/universes/${universeId}/characters/${charId}`),
  // World Arc — Dòng Thời Gian
  getMacroArc: (universeId) => api.get(`/universe/universes/${universeId}/arc/macro`),
  updateMacroArc: (universeId, data) => api.patch(`/universe/universes/${universeId}/arc/macro`, data),
  advanceMacroStage: (universeId, data) => api.post(`/universe/universes/${universeId}/arc/macro/advance`, data),
  getArcState: (universeId) => api.get(`/universe/universes/${universeId}/arc/state`),
  listSeasons: (universeId) => api.get(`/universe/universes/${universeId}/arc/seasons`),
  createSeason: (universeId, data) => api.post(`/universe/universes/${universeId}/arc/seasons`, data),
  completeSeason: (universeId, data) => api.post(`/universe/universes/${universeId}/arc/seasons/complete`, data),
  updateSeason: (universeId, seasonId, data) => api.patch(`/universe/universes/${universeId}/arc/seasons/${seasonId}`, data),  // Primal Archetypes — Linh hồn nguyên thủy (Module 15)
  archetypes: (id) => api.get(`/universe/universes/${id}/archetypes`),
  // Emotion Design Map — Bản đồ cảm xúc (Module 16)
  emotions: (id) => api.get(`/universe/universes/${id}/emotions`),  // Xã Hội Vạn Vật — Society (7 tiers)
  getSociety: (universeId) => api.get(`/universe/universes/${universeId}/society`),
  upsertSociety: (universeId, data) => api.put(`/universe/universes/${universeId}/society`, data),
  previewSociety: (universeId) => api.get(`/universe/universes/${universeId}/society/preview`),
  // Universe Cloning (Module Nhân Bản)
  cloneUniverse:    (universeId, body)  => api.post(`/universe/universes/${universeId}/clone`, body),
  cloneSuggestions: (universeId)        => api.get(`/universe/universes/${universeId}/clone/suggestions`),
}

// ─── Công Nghệ Lõi — Viral Formula DB (Module 5) ─────────────────────────────
export const formulaApi = {
  list:          (params)            => api.get('/formula/', { params }),
  get:           (id)                => api.get(`/formula/${id}`),
  create:        (data)              => api.post('/formula/', data),
  update:        (id, data)          => api.patch(`/formula/${id}`, data),
  remove:        (id)                => api.delete(`/formula/${id}`),
  recordResult:  (id, data)          => api.post(`/formula/${id}/result`, data),
  parse:         (description)       => api.post('/formula/chatbot/parse', { description }),
  confirm:       (draft, universeId) => api.post('/formula/chatbot/confirm', { draft, universe_id: universeId ?? null }),
  reindex:       ()                  => api.post('/formula/reindex'),
  stats:         ()                  => api.get('/formula/stats'),
  query:         (body)              => api.post('/formula/query', body),
}

// ─── Kỹ Xảo — Cinematic Technique Library (Module 6) ─────────────────────────
export const techniqueApi = {
  list:          (params)            => api.get('/technique/', { params }),
  get:           (id)                => api.get(`/technique/${id}`),
  create:        (data)              => api.post('/technique/', data),
  update:        (id, data)          => api.patch(`/technique/${id}`, data),
  remove:        (id)                => api.delete(`/technique/${id}`),
  recordResult:  (id, data)          => api.post(`/technique/${id}/result`, data),
  parse:         (description)       => api.post('/technique/chatbot/parse', { description }),
  confirm:       (draft, universeId) => api.post('/technique/chatbot/confirm', { draft, universe_id: universeId ?? null }),
  reindex:       ()                  => api.post('/technique/reindex'),
  stats:         ()                  => api.get('/technique/stats'),
  query:         (body)              => api.post('/technique/query', body),
}

// ─── Knowledge Graph — System Self-Map + Readiness Guard (Module 7) ───────────
export const graphApi = {
  overview:      ()   => api.get('/graph/overview'),
  auditUniverse: (id) => api.get(`/graph/universe/${id}`),
  checkReady:    (id) => api.get(`/graph/universe/${id}/ready`),
}

// ─── Thuật Toán Nền Tảng — Platform Algorithm Layer (Module 8) ───────────────
export const platformApi = {
  listRules:           (params)             => api.get('/platform/rules', { params }),
  getRule:             (id)                 => api.get(`/platform/rules/${id}`),
  createRule:          (body)               => api.post('/platform/rules', body),
  updateRule:          (id, body)           => api.patch(`/platform/rules/${id}`, body),
  deleteRule:          (id)                 => api.delete(`/platform/rules/${id}`),
  chatbotParse:        (body)               => api.post('/platform/chatbot/parse', body),
  chatbotConfirm:      (body)               => api.post('/platform/chatbot/confirm', body),
  getBlock:            (body)               => api.post('/platform/block', body),
  getDistribution:     (episodeId, platform)=> api.get(`/platform/distribution/${episodeId}`, { params: { platform } }),
  stats:               ()                   => api.get('/platform/stats'),
}

export const complianceApi = {
  listRules:      (params)             => api.get('/compliance/rules', { params }),
  createRule:     (body)               => api.post('/compliance/rules', body),
  updateRule:     (id, body)           => api.patch(`/compliance/rules/${id}`, body),
  deleteRule:     (id)                 => api.delete(`/compliance/rules/${id}`),
  getChecklist:   (params)             => api.get('/compliance/checklist', { params }),
  scanContent:    (body)               => api.post('/compliance/scan', body),
  getStats:       ()                   => api.get('/compliance/stats'),
}

// ─── Founder Voice — Triết lý thẩm mỹ của Founder ───────────────────────────
export const founderVoiceApi = {
  listEntries:   (params)           => api.get('/voice/entries', { params }),
  getEntry:      (id)               => api.get(`/voice/entries/${id}`),
  createEntry:   (body)             => api.post('/voice/entries', body),
  updateEntry:   (id, body)         => api.patch(`/voice/entries/${id}`, body),
  deleteEntry:   (id)               => api.delete(`/voice/entries/${id}`),
  chatbotParse:  (body)             => api.post('/voice/chatbot/parse', body),
  chatbotConfirm:(body)             => api.post('/voice/chatbot/confirm', body),
  reindex:       ()                 => api.post('/voice/reindex'),
  stats:         ()                 => api.get('/voice/stats'),
  queryVoice:    (hint, params={})  => api.get('/voice/query', { params: { hint, ...params } }),
}

// ─── Failure Library — Học từ thất bại có hệ thống ──────────────────────────
export const failureApi = {
  listEntries:    (params)           => api.get('/failure/entries', { params }),
  getEntry:       (id)               => api.get(`/failure/entries/${id}`),
  createEntry:    (body)             => api.post('/failure/entries', body),
  updateEntry:    (id, body)         => api.patch(`/failure/entries/${id}`, body),
  deleteEntry:    (id)               => api.delete(`/failure/entries/${id}`),
  chatbotParse:   (body)             => api.post('/failure/chatbot/parse', body),
  chatbotConfirm: (body)             => api.post('/failure/chatbot/confirm', body),
  reindex:        ()                 => api.post('/failure/reindex'),
  stats:          ()                 => api.get('/failure/stats'),
  queryFailures:  (hint, params={})  => api.get('/failure/query', { params: { hint, ...params } }),
}

// ─── Observability Layer — Kính hiển vi của hệ thống ─────────────────────────
export const observabilityApi = {
  health:            ()                                    => api.get('/observe/health'),
  metrics:           (days = 7)                            => api.get('/observe/metrics', { params: { days } }),
  pipeline:          ()                                    => api.get('/observe/pipeline'),
  evolution:         (days = 7)                            => api.get('/observe/evolution', { params: { days } }),
  dna:               (days = 7, limit = 50)                => api.get('/observe/dna', { params: { days, limit } }),
  proposals:         (params)                              => api.get('/observe/proposals', { params }),
  generateProposals: ()                                    => api.post('/observe/proposals/generate'),
  approveProposal:   (id, author = 'founder')              => api.post(`/observe/proposals/${id}/approve`, { author }),
  rejectProposal:    (id, reason = '', author = 'founder') => api.post(`/observe/proposals/${id}/reject`, { reason, author }),
  implementProposal: (id, data)                            => api.patch(`/observe/proposals/${id}/implement`, data),
  promptStats:       (days = 30)                           => api.get('/observe/prompt-stats', { params: { days } }),
  pulse:             ()                                    => api.get('/observe/pulse'),
  overrideParse:     (observation)                         => api.post('/observe/override/parse', { observation }),
  overrideApply:     (parsed, author = 'founder')          => api.post('/observe/override/apply', { parsed, author }),
}

// ─── Indicator — Chỉ Báo Hoạt Động (module activity dashboard) ────────────────
export const indicatorApi = {
  get: (hours = 24) => api.get('/observe/indicators', { params: { hours } }),
}

// ─── Canvas Intelligence — Bức tranh ghép ────────────────────────────────────
export const canvasApi = {
  getCanvas:     (universeId)               => api.get(`/canvas/state/${universeId}`),
  getGaps:       (universeId)               => api.get(`/canvas/gaps/${universeId}`),
  stats:         ()                         => api.get('/canvas/stats'),
  addPiece:      (body)                     => api.post('/canvas/pieces', body),
  dailyPulse:    ()                         => api.post('/canvas/daily-pulse'),
  submitConfirm: (body)                     => api.post('/canvas/confirm', body),
  getConfirm:    (episodeId)                => api.get(`/canvas/confirm/${episodeId}`),
}

// ─── Active Learning Loop — Vòng lặp học tập chủ động ─────────────────────
export const learningApi = {
  // Check-ins
  pendingCheckins:   (params)             => api.get('/learning/checkins/pending', { params }),
  dueCheckins:       ()                   => api.get('/learning/checkins/due'),
  checkinHistory:    (params)             => api.get('/learning/checkins/history', { params }),
  getCheckin:        (id)                 => api.get(`/learning/checkins/${id}`),
  generateQuestions: (id)                 => api.post(`/learning/checkins/${id}/generate-questions`),
  submitAnswers:     (id, answers)        => api.post(`/learning/checkins/${id}/answer`, { answers }),
  skipCheckin:       (id)                 => api.post(`/learning/checkins/${id}/skip`),
  // Lessons
  lessons:           (params)             => api.get('/learning/lessons', { params }),
  getLesson:         (id)                 => api.get(`/learning/lessons/${id}`),
  createLesson:      (body)               => api.post('/learning/lessons', body),
  updateLesson:      (id, body)           => api.patch(`/learning/lessons/${id}`, body),
  deleteLesson:      (id)                 => api.delete(`/learning/lessons/${id}`),
  // Admin
  scheduleCheckins:  (episodeId)          => api.post(`/learning/schedule/${episodeId}`),
  runPromotion:      ()                   => api.post('/learning/promote'),
  stats:             (params)             => api.get('/learning/stats', { params }),
}

export const orchestratorApi = {
  run: (universeId, data) => api.post(`/orchestrator/run/${universeId}`, data, { timeout: 300000 }),
  listEpisodes: (params) => api.get('/orchestrator/episodes', { params }),
  getEpisode: (id) => api.get(`/orchestrator/episodes/${id}`),
  updateEpisode: (id, data) => api.patch(`/orchestrator/episodes/${id}`, data),
  deleteEpisode: (id) => api.delete(`/orchestrator/episodes/${id}`),
  searchEpisodes: (params) => api.get('/orchestrator/episodes', { params }),
}

// ─── Universe Engine: Tầng 3 — Nhà Máy Lắp Ráp (Production) ─────────────────
export const productionApi = {
  startPipeline:  (episodeId, data)  => api.post(`/production/pipeline/${episodeId}`, data),
  listJobs:       (params)           => api.get('/production/jobs', { params }),
  getJob:         (id)               => api.get(`/production/jobs/${id}`),
  // Episodes — shared endpoint with orchestrator
  listEpisodes:   (params)           => api.get('/orchestrator/episodes', { params }),
  listAssets:     (episodeId)        => api.get(`/production/episodes/${episodeId}/assets`),
  getRoughCut:    (episodeId)        => api.get(`/production/rough-cut/${episodeId}`),
  // Stream / download rough-cut video (returns FileResponse from backend)
  getVideoUrl:    (episodeId)        => `${api.defaults.baseURL}/production/episodes/${episodeId}/video`,
  // Layer 1: QC checklist
  runQC:          (episodeId)        => api.get(`/production/episodes/${episodeId}/qc`),
  // Layer 2: comparison dashboard
  compareEpisode: (episodeId)        => api.get(`/production/episodes/${episodeId}/compare`),
  // Layer 3-4: approve (QC-gated, optionally force for admin)
  approveEpisode: (episodeId, data)  => api.post(`/production/episodes/${episodeId}/approve`, data),
  publishEpisode: (episodeId)        => api.post(`/production/episodes/${episodeId}/publish`),
  // Layer 5: staff performance report
  staffReport:    (days = 30)        => api.get('/production/staff/report', { params: { days } }),
}

// ─── Universe Engine: Tầng 4 — Vòng Lặp Tiến Hóa (Analytics) ────────────────
export const analyticsApi = {
  ingestMetric: (episodeId, data) => api.post(`/analytics/metrics/${episodeId}`, data),
  getMetrics: (episodeId) => api.get(`/analytics/metrics/${episodeId}`),
  universeAnalytics: (universeId) => api.get(`/analytics/universe/${universeId}`),
  globalAnalytics: () => api.get('/analytics/global'),
  listCorrections: (params) => api.get('/analytics/corrections', { params }),
  manualSelfCorrect: (episodeId) => api.post(`/analytics/self-correct/${episodeId}`),
  memoryStats: () => api.get('/analytics/memory/stats'),
  memoryReindex: (universeId) => api.post(`/analytics/memory/reindex/${universeId}`),
  memoryReindexAll: () => api.post('/analytics/memory/reindex-all'),
  memoryQuery: (query, universeId, docTypes, nResults) => api.post('/analytics/memory/query', null, {
    params: { query, ...(universeId ? { universe_id: universeId } : {}), ...(docTypes ? { doc_types: docTypes } : {}), n_results: nResults ?? 5 },
  }),
}

// ─── Link Tracker — dán link video, AI tự phân tích rút bài học ───────────────
export const linkTrackerApi = {
  create:     (body)         => api.post('/link-tracker', body, { timeout: 120000 }),
  list:       (params)       => api.get('/link-tracker', { params }),
  get:        (id)           => api.get(`/link-tracker/${id}`),
  update:     (id, body)     => api.patch(`/link-tracker/${id}`, body),
  remove:     (id)           => api.delete(`/link-tracker/${id}`),
  reanalyze:  (id)           => api.post(`/link-tracker/${id}/reanalyze`, null, { timeout: 120000 }),
}

export const trainingApi = {
  // Sessions
  createSession: (universeId) => api.post('/training/sessions', null, { params: universeId ? { universe_id: universeId } : {} }),
  listSessions: (params) => api.get('/training/sessions', { params }),
  getSession: (id) => api.get(`/training/sessions/${id}`),
  deleteSession: (id) => api.delete(`/training/sessions/${id}`),
  // Chat (multipart/form-data)
  sendMessage: (sessionId, message, imageFile) => {
    const fd = new FormData()
    fd.append('message', message)
    if (imageFile) fd.append('image', imageFile)
    return api.post(`/training/sessions/${sessionId}/chat`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    })
  },
  // Pha 3
  confirmSession: (sessionId, universeId) => api.post(
    `/training/sessions/${sessionId}/confirm`,
    null,
    { params: universeId ? { universe_id: universeId } : {} }
  ),
  discardSession: (sessionId) => api.post(`/training/sessions/${sessionId}/discard`),
  // Style Bank
  listStyles: (universeId) => api.get('/training/styles', { params: universeId ? { universe_id: universeId } : {} }),
  createStyle: (data) => api.post('/training/styles', null, { params: data }),
  updateStyle: (id, data) => api.patch(`/training/styles/${id}`, null, { params: data }),
  deleteStyle: (id) => api.delete(`/training/styles/${id}`),
}

// ─── Staff Training Academy — Học viện đào tạo nhân sự ───────────────────────
export const academyApi = {
  // Profile
  myProfile:       ()                         => api.get('/academy/profile/me'),
  staffProfile:    (userId)                   => api.get(`/academy/profile/${userId}`),
  observe:         (userId, body)             => api.post(`/academy/profile/${userId}/observe`, body),
  // Exercises
  myExercises:     (params)                   => api.get('/academy/exercises', { params }),
  getExercise:     (id)                       => api.get(`/academy/exercises/${id}`),
  generateExercise: (body)                    => api.post('/academy/exercises/generate', body),
  teamExercise:    (body)                     => api.post('/academy/exercises/team', body),
  submit:          (id, responseText)         => api.post(`/academy/exercises/${id}/submit`, { response_text: responseText }),
  grade:           (id)                       => api.post(`/academy/exercises/${id}/grade`),
  // Admin
  leaderboard:     ()                         => api.get('/academy/leaderboard'),
  stats:           ()                         => api.get('/academy/stats'),
  expireOverdue:   ()                         => api.post('/academy/expire-overdue'),
}

// ─── SOP — Standard Operating Procedures (Người Giao Việc) ───────────────────
export const sopApi = {
  // SOPs
  list:            (params)                => api.get('/sop/', { params }),
  get:             (id)                    => api.get(`/sop/${id}`),
  create:          (body)                  => api.post('/sop/', body),
  update:          (id, body)              => api.put(`/sop/${id}`, body),
  delete:          (id)                    => api.delete(`/sop/${id}`),
  assign:          (id, body)              => api.post(`/sop/${id}/assign`, body),
  stats:           ()                      => api.get('/sop/stats'),
  // Assignments
  myAssignments:   (params)               => api.get('/sop/assignments/me', { params }),
  allAssignments:  (params)               => api.get('/sop/assignments', { params }),
  start:           (assignId)             => api.post(`/sop/assignments/${assignId}/start`),
  complete:        (assignId, body)        => api.post(`/sop/assignments/${assignId}/complete`, body),
}

// ─── Activity Trail — Dấu vết hoạt động (Module 14) ──────────────────────────
// ─── Module 17: Real World Events ────────────────────────────────────────────
export const eventRadarApi = {
  active:         (universeId)       => api.get('/events/active', { params: universeId ? { universe_id: universeId } : {} }),
  list:           (params)           => api.get('/events/list', { params }),
  upcoming:       (daysAhead = 90)   => api.get('/events/upcoming', { params: { days_ahead: daysAhead } }),
  catalog:        ()                 => api.get('/events/catalog'),
  scan:           ()                 => api.post('/events/scan'),
  create:         (body)             => api.post('/events/create', body),
  approve:        (id)               => api.post(`/events/${id}/approve`),
  reject:         (id)               => api.post(`/events/${id}/reject`),
  byUniverse:     (universeId)       => api.get(`/events/universe/${universeId}`),
  // Trend Hijacking — generate script from approved viral event
  generateScript: (eventId, body)    => api.post(`/events/${eventId}/generate-script`, body),
}

export const trailApi = {
  // My trail
  myTrail:     (params)                 => api.get('/trail/my', { params }),
  myStats:     (days = 30)              => api.get('/trail/my/stats', { params: { days } }),
  // Actor (admin can see any)
  actorTrail:  (userId, params)         => api.get(`/trail/actor/${userId}`, { params }),
  actorStats:  (userId, days = 30)      => api.get(`/trail/actor/${userId}/stats`, { params: { days } }),
  overrideCheck: (userId, body)         => api.post(`/trail/actor/${userId}/override-check`, body),
  // System (admin)
  systemTrail: (params)                 => api.get('/trail/system', { params }),
  record:      (body)                   => api.post('/trail/record', body),
  linkOutcome: (eventId, body)          => api.post(`/trail/link-outcome/${eventId}`, body),
  autoLink:    ()                       => api.post('/trail/auto-link'),
  // Reports
  weekly:      (weeksBack = 0)          => api.get('/trail/weekly', { params: { weeks_back: weeksBack } }),
  stats:       ()                       => api.get('/trail/stats'),
  actionMeta:  ()                       => api.get('/trail/meta/actions'),
}

export const audienceApi = {
  tables:  ()                        => api.get('/audience/tables'),
  map:     (universeId)              => api.get(`/audience/${universeId}`),
  profile: (universeId)              => api.get(`/audience/${universeId}/profile`),
  update:  (universeId, body)        => api.put(`/audience/${universeId}`, body),
  train:      (universeId, text)     => api.post(`/audience/${universeId}/train`, { text }),
  autoUpdate: (universeId)           => api.post(`/audience/${universeId}/auto-update`),
}

export const powerMapApi = {
  reference: ()                          => api.get('/power/reference'),
  map:       (universeId)                => api.get(`/power/${universeId}`),
  profile:   (universeId)                => api.get(`/power/${universeId}/profile`),
  update:    (universeId, body)          => api.put(`/power/${universeId}`, body),
  philosophy:(universeId)                => api.get(`/power/${universeId}/philosophy`),
  generate:  (universeId, text, aspect)  => api.post(`/power/${universeId}/generate`, { text, aspect: aspect || 'all' }),
  // Tầng 2 & Tầng 3 — hai endpoint này có sẵn từ đầu nhưng chưa từng được gọi,
  // nên hai tab tương ứng chỉ hiện form nhập chứ không hiện kết quả tổng hợp.
  giaoThoa:          (universeId)        => api.get(`/power/${universeId}/giao-thoa`),
  companyLeaderboard:(days)              => api.get('/power/company/leaderboard', { params: { days } }),
  tierCheck:         (userId)            => api.get(`/power/company/tier-check/${userId}`),
  promoteUser:       (userId)            => api.post(`/power/company/promote/${userId}`),
}

export const evolutionApi = {
  reference:      ()                         => api.get('/evolution/reference'),
  map:            (universeId)               => api.get(`/evolution/${universeId}`),
  profile:        (universeId)               => api.get(`/evolution/${universeId}/profile`),
  update:         (universeId, body)         => api.put(`/evolution/${universeId}`, body),
  guide:          (universeId)               => api.get(`/evolution/${universeId}/guide`),
  signal:         (universeId, analytics)    => api.post(`/evolution/${universeId}/signal`, analytics),
  autoDetect:     (universeId)               => api.post(`/evolution/${universeId}/auto-detect`),
  advanceStage:   (universeId)               => api.post(`/evolution/${universeId}/advance`),
  nextGeneration: (universeId)               => api.post(`/evolution/${universeId}/next-generation`),
  addMemory:      (universeId, body)         => api.post(`/evolution/${universeId}/memory`, body),
  generate:       (universeId, text, aspect) => api.post(`/evolution/${universeId}/generate`, { text, aspect: aspect || 'all' }),
}

// ─── Distribution Scheduler ───────────────────────────────────────────────
export const distributionApi = {
  createSchedule:   (body)                  => api.post('/distribution/schedules', body),
  listSchedules:    (params)                => api.get('/distribution/schedules', { params }),
  updateSchedule:   (id, body)              => api.patch(`/distribution/schedules/${id}`, body),
  markPosted:       (id, body)              => api.post(`/distribution/schedules/${id}/posted`, body),
  markFailed:       (id)                    => api.post(`/distribution/schedules/${id}/failed`),
  cancelSchedule:   (id)                    => api.post(`/distribution/schedules/${id}/cancel`),
  retrySchedule:    (id)                    => api.post(`/distribution/schedules/${id}/retry`),
  generatePlan:     (episodeId, universeId) => api.post(`/distribution/episodes/${episodeId}/generate-plan`, null, { params: { universe_id: universeId } }),
  optimalTimes:     (platform)              => api.get(`/distribution/optimal-times/${platform}`),
}

// ─── Thumbnail & Title (A/B) ───────────────────────────────────────────────
export const thumbnailApi = {
  generateVariants: (episodeId)             => api.post(`/thumbnail/episodes/${episodeId}/generate`),
  getVariants:      (episodeId)             => api.get(`/thumbnail/episodes/${episodeId}`),
  selectVariant:    (episodeId, variant)    => api.post(`/thumbnail/episodes/${episodeId}/select/${variant}`),
  autoSelectWinner: (episodeId)             => api.post(`/thumbnail/episodes/${episodeId}/auto-select`),
  updateCTR:        (episodeId, body)       => api.patch(`/thumbnail/episodes/${episodeId}/ctr`, body),
  listAll:          (params)                => api.get('/thumbnail/list', { params }),
}

// ─── Community Signal ─────────────────────────────────────────────────────
export const communityApi = {
  ingest:           (body)                  => api.post('/community/ingest', body),
  ingestUrls:       (body)                  => api.post('/community/ingest-urls', body, { timeout: 300000 }),
  analyze:          (universeId)            => api.post(`/community/universe/${universeId}/analyze`),
  listSignals:      (params)                => api.get('/community/signals', { params }),
  stats:            (universeId)            => api.get(`/community/universe/${universeId}/stats`),
  getQueue:         (universeId)            => api.get(`/community/universe/${universeId}/queue`),
  promoteToQueue:   (signalId)              => api.post(`/community/signals/${signalId}/queue`),
  reject:           (signalId)              => api.post(`/community/signals/${signalId}/reject`),
  restore:          (signalId)              => api.post(`/community/signals/${signalId}/restore`),
}

// ─── Budget & ROI ─────────────────────────────────────────────────────────
export const budgetApi = {
  addEntry:         (body)                  => api.post('/budget/entries', body),
  listEntries:      (params)                => api.get('/budget/entries', { params }),
  deleteEntry:      (id)                    => api.delete(`/budget/entries/${id}`),
  updateEntry:      (id, body)              => api.patch(`/budget/entries/${id}`, body),
  universeReport:   (universeId)            => api.get(`/budget/universe/${universeId}`),
  universeTrend:    (universeId)            => api.get(`/budget/universe/${universeId}/trend`),
  analyzeUniverse:  (universeId)            => api.post(`/budget/universe/${universeId}/analyze`),
  globalReport:     ()                      => api.get('/budget/global'),
}

// ─── Dòng Thời Gian — MacroArc + SeasonArc (3rd Orchestrator prompt layer) ───
export const arcApi = {
  // State
  getState:         (universeId)       => api.get(`/arc/${universeId}`),
  sacrificeWarning: (universeId)       => api.get(`/arc/${universeId}/sacrifice-warning`),
  // MacroArc mutations (Founder only)
  updateNotes:      (universeId, body) => api.put(`/arc/${universeId}/macro/notes`, body),
  advanceStage:     (universeId, body) => api.post(`/arc/${universeId}/advance-stage`, body || {}),
  // Seasons
  listSeasons:      (universeId)       => api.get(`/arc/${universeId}/seasons`),
  createSeason:     (universeId, body)               => api.post(`/arc/${universeId}/seasons`, body),
  completeSeason:    (universeId, body)               => api.post(`/arc/${universeId}/seasons/complete`, body),
  updateSeason:      (universeId, seasonId, body)     => api.patch(`/arc/${universeId}/seasons/${seasonId}`, body),
  rebirth:           (universeId, body)               => api.post(`/arc/${universeId}/rebirth`, body),
}

// ─── Xã Hội Vạn Vật — 7-tier Society (4th Orchestrator prompt layer) ─────────
export const societyApi = {
  // Full state (society config + all characters)
  getState:         (universeId)              => api.get(`/society/${universeId}`),
  // Society config (7 tiers)
  upsertSociety:    (universeId, body)        => api.put(`/society/${universeId}`, body),
  // Orchestrator preview block
  previewBlock:     (universeId)              => api.get(`/society/${universeId}/preview`),
  // Characters
  listCharacters:   (universeId)              => api.get(`/society/${universeId}/characters`),
  addCharacter:     (universeId, body)        => api.post(`/society/${universeId}/characters`, body),
  updateCharacter:  (universeId, charId, body) => api.put(`/society/${universeId}/characters/${charId}`, body),
  deleteCharacter:  (universeId, charId)      => api.delete(`/society/${universeId}/characters/${charId}`),
  // AI khuôn mẫu — generates all 7 tiers from universe description (preview only, does not save)
  generateTemplate: (universeId)              => api.post(`/society/${universeId}/generate-template`),
  // Apply template: saves society config + optionally bulk-creates suggested characters (atomic)
  applyTemplate:    (universeId, body)        => api.post(`/society/${universeId}/apply-template`, body),
}

// ─── KHO TƯ LIỆU THỰC TẾ — External Library ──────────────────────────────────
export const extLibraryApi = {
  stats:            (universeId)               => api.get(`/ext-library/${universeId}/stats`),
  list:             (universeId, params)        => api.get(`/ext-library/${universeId}/items`, { params }),
  get:              (universeId, itemId)        => api.get(`/ext-library/${universeId}/items/${itemId}`),
  add:              (universeId, body)          => api.post(`/ext-library/${universeId}/items`, body),
  delete:           (universeId, itemId)        => api.delete(`/ext-library/${universeId}/items/${itemId}`),
  triggerProcess:   (universeId, params)        => api.post(`/ext-library/${universeId}/process`, null, { params }),
  triggerCrawl:     (universeId, params)        => api.post(`/ext-library/${universeId}/crawl`, null, { params }),
  getCrawlConfig:   (universeId)               => api.get(`/ext-library/${universeId}/crawl/config`),
  updateCrawlConfig:(universeId, body)          => api.put(`/ext-library/${universeId}/crawl/config`, body),
  crawlJobs:        (universeId, params)        => api.get(`/ext-library/${universeId}/jobs`, { params }),
  search:           (universeId, params)        => api.get(`/ext-library/${universeId}/search`, { params }),
}

// ─── KHO NỘI BỘ — Internal Library ──────────────────────────────────────────
export const intLibraryApi = {
  stats:            (universeId)               => api.get(`/int-library/${universeId}/stats`),
  search:           (universeId, params)        => api.get(`/int-library/${universeId}/search`, { params }),
  reindex:          (universeId)               => api.post(`/int-library/${universeId}/reindex`),
  // Chronicle (Biên niên sử)
  listChronicle:    (universeId)               => api.get(`/int-library/${universeId}/chronicle`),
  addChronicle:     (universeId, body)          => api.post(`/int-library/${universeId}/chronicle`, body),
  updateChronicle:  (universeId, id, body)      => api.patch(`/int-library/${universeId}/chronicle/${id}`, body),
  deleteChronicle:  (universeId, id)            => api.delete(`/int-library/${universeId}/chronicle/${id}`),
  // Characters (read-only)
  listCharacters:   (universeId)               => api.get(`/int-library/${universeId}/characters`),
  // Locations (Địa điểm)
  listLocations:    (universeId)               => api.get(`/int-library/${universeId}/locations`),
  addLocation:      (universeId, body)          => api.post(`/int-library/${universeId}/locations`, body),
  updateLocation:   (universeId, id, body)      => api.patch(`/int-library/${universeId}/locations/${id}`, body),
  deleteLocation:   (universeId, id)            => api.delete(`/int-library/${universeId}/locations/${id}`),
  // Artifacts (Vật phẩm)
  listArtifacts:    (universeId)               => api.get(`/int-library/${universeId}/artifacts`),
  addArtifact:      (universeId, body)          => api.post(`/int-library/${universeId}/artifacts`, body),
  updateArtifact:   (universeId, id, body)      => api.patch(`/int-library/${universeId}/artifacts/${id}`, body),
  deleteArtifact:   (universeId, id)            => api.delete(`/int-library/${universeId}/artifacts/${id}`),
  // Mysteries (Bí ẩn)
  listMysteries:    (universeId)               => api.get(`/int-library/${universeId}/mysteries`),
  addMystery:       (universeId, body)          => api.post(`/int-library/${universeId}/mysteries`, body),
  updateMystery:    (universeId, id, body)      => api.patch(`/int-library/${universeId}/mysteries/${id}`, body),
  deleteMystery:    (universeId, id)            => api.delete(`/int-library/${universeId}/mysteries/${id}`),
  getMystery:       (universeId, id)            => api.get(`/int-library/${universeId}/mysteries/${id}`),
  // Manh mối / giải đáp — backend đã có sẵn nhưng UI chưa bao giờ gọi tới.
  addMysteryClue:   (universeId, id, body)      => api.post(`/int-library/${universeId}/mysteries/${id}/clue`, body),
  solveMystery:     (universeId, id, params)    => api.post(`/int-library/${universeId}/mysteries/${id}/solve`, null, { params }),
  // Laws & Community (read-only)
  listLaws:         (universeId)               => api.get(`/int-library/${universeId}/laws`),
  listCommunity:    (universeId)               => api.get(`/int-library/${universeId}/community`),
}

// ─── Module 13 — Drama & Âu ───────────────────────────────────────────────────
export const dramaApi = {
  reference:        ()                          => api.get('/drama/reference'),
  get:              (universeId)               => api.get(`/drama/${universeId}`),
  profile:          (universeId)               => api.get(`/drama/${universeId}/profile`),
  upsert:           (universeId, body)          => api.put(`/drama/${universeId}`, body),
  guide:            (universeId)               => api.get(`/drama/${universeId}/guide`),
  generate:         (universeId, body)          => api.post(`/drama/${universeId}/generate`, body ?? {}),
  evaluate:         (universeId, body)          => api.post(`/drama/${universeId}/evaluate`, body),
  validateText:     (universeId, body)          => api.post(`/drama/${universeId}/validate-text`, body),
}

// ─── Module 14 — Nghiên Cứu Công Nghệ (Tech R&D) ─────────────────────────────
export const techResearchApi = {
  reference:        ()                          => api.get('/tech/reference'),
  stats:            ()                          => api.get('/tech/stats'),
  list:             (params)                    => api.get('/tech/entries', { params }),
  create:           (body)                      => api.post('/tech/entries', body),
  get:              (id)                        => api.get(`/tech/entries/${id}`),
  update:           (id, body)                  => api.patch(`/tech/entries/${id}`, body),
  delete:           (id)                        => api.delete(`/tech/entries/${id}`),
  evaluate:         (id)                        => api.post(`/tech/entries/${id}/evaluate`),
  testPlan:         (id)                        => api.post(`/tech/entries/${id}/test-plan`),
  impact:           (id)                        => api.post(`/tech/entries/${id}/impact`),
  testResult:       (id, body)                  => api.post(`/tech/entries/${id}/test-result`, body),
  integrate:        (id, body)                  => api.post(`/tech/entries/${id}/integrate`, body),
  // Chatbot workflow
  chatbotParse:     (body)                      => api.post('/tech/chatbot/parse', body),
  chatbotConfirm:   (body)                      => api.post('/tech/chatbot/confirm', body),
  // URL scan workflow
  scanUrl:          (body)                      => api.post('/tech/scan/url', body),
  scanConfirm:      (body)                      => api.post('/tech/scan/confirm', body),
  // Scan history
  listScans:        (params)                    => api.get('/tech/scans', { params }),
}

// ─── Module 15 — Xã Hội Học (Sociology) ──────────────────────────────────────
export const sociologyApi = {
  reference:        ()                          => api.get('/sociology/reference'),
  get:              (universeId)               => api.get(`/sociology/${universeId}`),
  upsert:           (universeId, body)          => api.put(`/sociology/${universeId}`, body),
  block:            (universeId)               => api.get(`/sociology/${universeId}/block`),
  analyze:          (universeId)               => api.post(`/sociology/${universeId}/analyze`),
  evaluate:         (universeId, body)          => api.post(`/sociology/${universeId}/evaluate`, body),
  evalLog:          (universeId)               => api.get(`/sociology/${universeId}/evaluation-log`),
}

// ─── Module 16 — Hệ Thống Mở (Open System) ───────────────────────────────────
export const openSystemApi = {
  // Signals (external input)
  listSignals:      (params)                    => api.get('/open/signals', { params }),
  addSignal:        (body)                      => api.post('/open/signals', body),
  updateSignal:     (id, body)                  => api.put(`/open/signals/${id}`, body),
  deleteSignal:     (id)                        => api.delete(`/open/signals/${id}`),
  getSignal:        (id)                        => api.get(`/open/signals/${id}`),
  // Proposals (AI-generated ideas)
  listProposals:    (params)                    => api.get('/open/proposals', { params }),
  getProposal:      (id)                        => api.get(`/open/proposals/${id}`),
  pendingCount:     ()                          => api.get('/open/pending-count'),
  generate:         (body = {})                 => api.post('/open/generate', body),
  judgeProposal:    (id, body)                  => api.put(`/open/proposals/${id}/judge`, body),
  linkProposal:     (id, body)                  => api.put(`/open/proposals/${id}/link`, body),
  // 5 Nguồn Sáng Tạo — the generators + their reference catalogs. These endpoints
  // existed on the backend from the start but nothing in the UI ever called them.
  domains:          ()                          => api.get('/open/domains'),
  peripheralZones:  ()                          => api.get('/open/peripheral-zones'),
  crossCombine:     (body)                      => api.post('/open/cross-combine', body),
  paradox:          (body)                      => api.post('/open/paradox', body),
  futureBackward:   (body)                      => api.post('/open/future-backward', body),
  peripheralScan:   (body)                      => api.post('/open/peripheral-scan', body),
}

// ─── Module 24 — Giao Diện Nhân Viên (Employee Workflow) ─────────────────────
export const employeeApi = {
  dashboard:        ()                          => api.get('/employee/dashboard'),
  todayTask:        ()                          => api.get('/employee/today-task'),
  getAssignment:    (id)                        => api.get(`/employee/assignments/${id}`),
  startAssignment:  (id)                        => api.post(`/employee/assignments/${id}/start`),
  completeStep:     (assignId, stepId, body)    => api.post(`/employee/assignments/${assignId}/steps/${stepId}/complete`, body),
  completeAssignment: (id)                      => api.post(`/employee/assignments/${id}/complete`),
  logAction:        (body)                      => api.post('/employee/log-action', body),
  streak:           ()                          => api.get('/employee/streak'),
  badges:           ()                          => api.get('/employee/badges'),
  stats:            ()                          => api.get('/employee/stats'),
  // Admin
  team:             ()                          => api.get('/employee/team'),
  templates:        ()                          => api.get('/employee/templates'),
  createTemplate:   (body)                      => api.post('/employee/templates', body),
  getTemplate:      (id)                        => api.get(`/employee/templates/${id}`),
  updateTemplate:   (id, body)                  => api.put(`/employee/templates/${id}`, body),
  deleteTemplate:   (id)                        => api.delete(`/employee/templates/${id}`),
  assignTask:       (body)                      => api.post('/employee/assign', body),
  allAssignments:   (params)                    => api.get('/employee/all-assignments', { params }),
  behaviorInsights:        ()                    => api.get('/employee/behavior-insights'),
  pendingReviews:          ()                    => api.get('/employee/pending-reviews'),
  dynamicOptions:          (assignId, stepId)    => api.get(`/employee/assignments/${assignId}/steps/${stepId}/dynamic-options`),
  seedBadges:              ()                    => api.post('/employee/seed-badges'),
  applyBehaviorSuggestions:(minSample = 5)       => api.post('/employee/apply-behavior-suggestions', null, { params: { min_sample: minSample } }),
  markOverdue:             ()                    => api.post('/employee/mark-overdue'),
}

// ─── Control Center — Anti-Hardcore Configuration ─────────────────────────────
export const controlCenterApi = {
  // Overview dashboard
  overview:                ()              => api.get('/control/overview'),
  // Rules (ViralRule)
  listRules:               (params)        => api.get('/control/rules', { params }),
  createRule:              (body)          => api.post('/control/rules', body),
  toggleRule:              (id, body)      => api.patch(`/control/rules/${id}/toggle`, body),
  updateRule:              (id, body)      => api.patch(`/control/rules/${id}`, body),
  // Formulas (ViralFormula)
  listFormulas:            (params)        => api.get('/control/formulas', { params }),
  createFormula:           (body)          => api.post('/control/formulas', body),
  setFormulaStatus:        (id, body)      => api.patch(`/control/formulas/${id}/status`, body),
  updateFormula:           (id, body)      => api.patch(`/control/formulas/${id}`, body),
  // Arc / Dòng Thời Gian
  getArc:                  (universeId)    => api.get(`/control/universe/${universeId}/arc`),
  updateArc:               (universeId, body) => api.patch(`/control/universe/${universeId}/arc`, body),
  scriptPreview:           (universeId)    => api.get(`/control/universe/${universeId}/script-preview`),
  // Employee permissions
  getEmployee:             (userId)        => api.get(`/control/employee/${userId}`),
  updateEmployeeTier:      (userId, body)  => api.patch(`/control/employee/${userId}/tier`, body),
  getEmployeePermissions:  (userId)        => api.get(`/control/employee/${userId}/permissions`),
  setEmployeePermissions:  (userId, body)  => api.patch(`/control/employee/${userId}/permissions`, body),
  // Change history & undo
  history:                 (params)        => api.get('/control/history', { params }),
  undo:                    (body)          => api.post('/control/undo', body),
  // Impact preview (requires change_description query param)
  preview:                 (params)        => api.get('/control/preview', { params }),
}

// ─── Living Timeline — Mạng Lưới Sống ────────────────────────────────────────
export const timelineApi = {
  getTree:            (universeId)                   => api.get(`/timeline/universe/${universeId}`),
  getCurrent:         (universeId)                   => api.get(`/timeline/universe/${universeId}/current`),
  powerBalance:       (universeId)                   => api.get(`/timeline/universe/${universeId}/power-balance`),
  getSeeds:           (universeId, currentEpisode = 1) => api.get(`/timeline/universe/${universeId}/seeds`, { params: { current_episode: currentEpisode } }),
  createNode:         (universeId, body)              => api.post(`/timeline/universe/${universeId}/nodes`, body),
  generatePotentials: (universeId, body)              => api.post(`/timeline/universe/${universeId}/generate-potentials`, body),
  completeNode:       (nodeId, body)                 => api.patch(`/timeline/nodes/${nodeId}/complete`, body),
  chooseNode:         (nodeId, body)                 => api.patch(`/timeline/nodes/${nodeId}/choose`, body),
  updateNode:         (nodeId, body)                 => api.patch(`/timeline/nodes/${nodeId}`, body),
  deleteNode:         (nodeId)                       => api.delete(`/timeline/nodes/${nodeId}`),
  block:              (universeId, episode = 1)       => api.get(`/timeline/universe/${universeId}/block`, { params: { current_episode: episode } }),
}

// ─── Department — Phòng Ban AI (Multi-Persona Sessions) ──────────────────────
export const departmentApi = {
  run:              (universeId, body)          => api.post(`/department/run/${universeId}`, body),
  sessions:         (params)                    => api.get('/department/sessions', { params }),
  getSession:       (id)                        => api.get(`/department/sessions/${id}`),
  sessionTasks:     (id)                        => api.get(`/department/sessions/${id}/tasks`),
  trends:           ()                          => api.get('/department/trends'),
  universeTrends:   (universeId)               => api.get(`/department/trends/${universeId}`),
  scanTrends:       ()                          => api.post('/department/trends/scan'),
  scanUniverseTrends: (universeId)             => api.post(`/department/trends/scan/${universeId}`),
  personas:         ()                          => api.get('/department/personas'),
}

// ─── AI Review — 3-Tầng Code Review System ────────────────────────────────────
export const reviewApi = {
  run:              ()                          => api.post('/review/run'),
  cycles:           (params)                    => api.get('/review/cycles', { params }),
  getCycle:         (id)                        => api.get(`/review/cycles/${id}`),
  findings:         (id)                        => api.get(`/review/cycles/${id}/findings`),
  summary:          (id)                        => api.get(`/review/cycles/${id}/summary`),
  verdict:          (id)                        => api.get(`/review/cycles/${id}/verdict`),
  status:           ()                          => api.get('/review/status'),
  learn:            (proposalId, body)          => api.post(`/review/proposals/${proposalId}/learn`, body),
}

// ── Giá Trị & Chân Lý (Values & Truth Layer) ─────────────────────────────────
export const truthApi = {
  reference:            ()                      => api.get('/truth/reference'),
  listTruths:           (params)                => api.get('/truth/truths', { params }),
  createTruth:          (body)                  => api.post('/truth/truths', body),
  getTruth:             (id)                    => api.get(`/truth/truths/${id}`),
  updateTruth:          (id, body)              => api.patch(`/truth/truths/${id}`, body),
  deleteTruth:          (id)                    => api.delete(`/truth/truths/${id}`),
  getUniverseValues:    (universeId)            => api.get(`/truth/universe/${universeId}`),
  upsertValues:         (universeId, body)      => api.put(`/truth/universe/${universeId}`, body),
  validate:             (universeId, body)      => api.post(`/truth/universe/${universeId}/validate`, body),
  analyzeVideo:         (universeId, body)      => api.post(`/truth/universe/${universeId}/analyze-video`, body),
  getBlock:             (universeId)            => api.get(`/truth/universe/${universeId}/block`),
}

// ─── Bản Đồ Ký Ức — Memory Map (graph sự kiện theo tập) ──────────────────────
export const memoryMapApi = {
  getMap:           (universeId)              => api.get(`/memory-map/${universeId}`),
  getEvent:         (universeId, eventId)     => api.get(`/memory-map/${universeId}/events/${eventId}`),
  addEvent:         (universeId, body)        => api.post(`/memory-map/${universeId}/events`, body),
  updateEvent:      (universeId, id, body)    => api.patch(`/memory-map/${universeId}/events/${id}`, body),
  deleteEvent:      (universeId, id)          => api.delete(`/memory-map/${universeId}/events/${id}`),
  addLink:          (universeId, body)        => api.post(`/memory-map/${universeId}/link`, body),
  relink:           (universeId)              => api.post(`/memory-map/${universeId}/relink`, null, { timeout: 120000 }),
  extractFromIdea:  (universeId, ideaId)      => api.post(`/memory-map/${universeId}/extract/${ideaId}`, null, { timeout: 120000 }),
}

export const poolApi = {
  getModules:           ()                      => api.get('/pool/modules'),
  getStats:             (universeId)            => api.get('/pool/stats', { params: universeId ? { universe_id: universeId } : {} }),
  getRecentActivity:    (universeId, limit)     => api.get('/pool/recent-activity', { params: { ...(universeId ? { universe_id: universeId } : {}), ...(limit ? { limit } : {}) } }),
  listSignals:          (params)                => api.get('/pool/signals', { params }),
  pushSignal:           (body)                  => api.post('/pool/signals', body),
  getSignal:            (id)                    => api.get(`/pool/signals/${id}`),
  updateSignalStatus:   (id, body)              => api.patch(`/pool/signals/${id}/status`, body),
  updateSignal:         (id, body)              => api.patch(`/pool/signals/${id}`, body),
  deleteSignal:         (id)                    => api.delete(`/pool/signals/${id}`),
  batchStatus:          (body)                  => api.post('/pool/signals/batch-status', body),
  cleanupArchived:      (universeId)            => api.delete('/pool/signals/archived/cleanup', { params: universeId ? { universe_id: universeId } : {} }),
  listMasterPrompts:    (universeId)            => api.get('/pool/master-prompts', { params: universeId ? { universe_id: universeId } : {} }),
  getMasterPrompt:      (id)                    => api.get(`/pool/master-prompts/${id}`),
  deleteMasterPrompt:   (id)                    => api.delete(`/pool/master-prompts/${id}`),
  synthesize:           (body)                  => api.post('/pool/synthesize', body, { timeout: 180000 }),
  generateIdeas:        (mpId)                  => api.post(`/pool/master-prompts/${mpId}/generate-ideas`, null, { timeout: 300000 }),
  runEngine:            (body)                  => api.post('/pool/run-engine', body, { timeout: 300000 }),
  collect:              (body)                  => api.post('/pool/collect', body),
  listIdeas:            (params)                => api.get('/pool/ideas', { params }),
  setIdeaStatus:        (id, body)              => api.patch(`/pool/ideas/${id}/status`, body),
  generateIdeaScript:    (id, body)              => api.post(`/pool/ideas/${id}/generate-script`, body, { timeout: 300000 }),
  deleteIdea:           (id)                    => api.delete(`/pool/ideas/${id}`),
}

// ─── Lịch Vũ Trụ — Universe Calendar (xương sống) ─────────────────────────────
export const calendarApi = {
  get:              (uid)               => api.get(`/calendar/${uid}`),
  upsert:           (uid, body)         => api.put(`/calendar/${uid}`, body),
  getContext:       (uid)               => api.get(`/calendar/${uid}/context`),
  getBlock:         (uid)               => api.get(`/calendar/${uid}/block`),
  // Milestones
  listMilestones:   (uid)               => api.get(`/calendar/${uid}/milestones`),
  addMilestone:     (uid, body)         => api.post(`/calendar/${uid}/milestones`, body),
  updateMilestone:  (uid, id, body)     => api.patch(`/calendar/${uid}/milestones/${id}`, body),
  deleteMilestone:  (uid, id)           => api.delete(`/calendar/${uid}/milestones/${id}`),
  reachMilestone:   (uid, id, body)     => api.post(`/calendar/${uid}/milestones/${id}/reach`, body),
  // Weekly plans
  listWeekly:       (uid)               => api.get(`/calendar/${uid}/weekly`),
  addWeekly:        (uid, body)         => api.post(`/calendar/${uid}/weekly`, body),
  updateWeekly:     (uid, id, body)     => api.patch(`/calendar/${uid}/weekly/${id}`, body),
  deleteWeekly:     (uid, id)           => api.delete(`/calendar/${uid}/weekly/${id}`),
  // Special events
  listEvents:       (uid)               => api.get(`/calendar/${uid}/events`),
  addEvent:         (uid, body)         => api.post(`/calendar/${uid}/events`, body),
  updateEvent:      (uid, id, body)     => api.patch(`/calendar/${uid}/events/${id}`, body),
  deleteEvent:      (uid, id)           => api.delete(`/calendar/${uid}/events/${id}`),
  // AI + Pool
  generate:         (uid)               => api.post(`/calendar/${uid}/generate`, null, { timeout: 180000 }),
  applyTemplate:    (uid, body)         => api.post(`/calendar/${uid}/apply-template`, body),
  pushPool:         (uid)               => api.post(`/calendar/${uid}/push-pool`),
}

export default api
