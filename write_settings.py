import pathlib

NEW = """\
import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  Settings, Key, Bot, FlaskConical, CheckCircle, XCircle,
  Eye, EyeOff, Loader2, Save, RefreshCw, Zap, Info, AlertTriangle,
} from 'lucide-react'
import { settingsApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'

// ─── Tokens ───────────────────────────────────────────────────────────────────
const INPUT       = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors'
const SELECT      = `${INPUT} cursor-pointer`
const BTN_PRIMARY = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'
const BTN_GHOST   = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all disabled:opacity-40'
const LABEL       = 'block text-xs font-medium text-gray-400 mb-1.5'
const CARD        = 'bg-gray-900 rounded-2xl border border-gray-800 p-5'

// ─── Tooltip ──────────────────────────────────────────────────────────────────
function Tooltip({ text, children, position = 'top', maxWidth = 240 }) {
  if (!text) return children
  const posMap = {
    top:    'bottom-full mb-2 left-1/2 -translate-x-1/2',
    bottom: 'top-full mt-2 left-1/2 -translate-x-1/2',
    left:   'right-full mr-2 top-1/2 -translate-y-1/2',
    right:  'left-full ml-2 top-1/2 -translate-y-1/2',
  }
  return (
    <div className="relative group/tt inline-flex">
      {children}
      <div
        className={`absolute ${posMap[position]} z-[9999] px-2.5 py-1.5 rounded-xl text-[11px] leading-relaxed shadow-2xl pointer-events-none bg-gray-900 text-gray-200 border border-gray-700 opacity-0 group-hover/tt:opacity-100 scale-95 group-hover/tt:scale-100 transition-all duration-150`}
        style={{ width: maxWidth, whiteSpace: 'normal', textAlign: 'center' }}
      >{text}</div>
    </div>
  )
}

const GEMINI_MODELS = [
  { value: 'gemini-2.5-flash',      label: 'Gemini 2.5 Flash',      badge: 'Khuyên dùng' },
  { value: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite', badge: 'Tiết kiệm'  },
  { value: 'gemini-2.5-pro',        label: 'Gemini 2.5 Pro',        badge: 'Mạnh nhất'  },
]

export default function SettingsPage() {
  const { user } = useAuth()
  const isAdmin  = ['admin', 'superadmin', 'manager'].includes(user?.role)

  const [loading, setLoading]               = useState(true)
  const [saving, setSaving]                 = useState(false)
  const [testing, setTesting]               = useState(false)
  const [testResult, setTestResult]         = useState(null)
  const [testingTavily, setTestingTavily]   = useState(false)
  const [tavilyTestResult, setTavilyTestResult] = useState(null)
  const [geminiKey, setGeminiKey]           = useState('')
  const [geminiModel, setGeminiModel]       = useState('gemini-2.5-flash')
  const [tavilyKey, setTavilyKey]           = useState('')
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
      setGeminiModel(d.gemini_model || 'gemini-2.5-flash')
      setTavilyKey(isAdmin ? (d.tavily_api_key || '') : '')
    } catch { toast.error('Không tải được cài đặt') } finally { setLoading(false) }
  }

  useEffect(() => { load() }, []) // eslint-disable-line

  const save = async () => {
    if (!isAdmin) return
    setSaving(true)
    setTestResult(null)
    try {
      const payload = {}
      if (geminiKey !== remote.gemini_api_key) payload.gemini_api_key = geminiKey
      if (geminiModel !== remote.gemini_model) payload.gemini_model = geminiModel
      if (tavilyKey !== remote.tavily_api_key) payload.tavily_api_key = tavilyKey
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
      <div className='flex items-center gap-3 px-6 py-4 border-b border-gray-800 flex-shrink-0'>
        <div className='w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center'>
          <Settings size={18} className='text-violet-400' />
        </div>
        <div>
          <h1 className='font-bold text-lg text-white'>Cài đặt hệ thống</h1>
          <p className='text-xs text-gray-500'>API keys và cấu hình AI</p>
        </div>
        {!isAdmin && (
          <span className='ml-2 text-xs px-2 py-1 rounded-xl text-yellow-400 bg-yellow-500/10 border border-yellow-500/20'>
            Chỉ Admin mới có thể chỉnh sửa
          </span>
        )}
      </div>

      <div className='flex-1 overflow-y-auto p-6 max-w-2xl w-full mx-auto'>
        <div className='space-y-5'>

          {/* ── Gemini AI ──────────────────────────────── */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
            <div className='flex items-center gap-2 mb-4'>
              <Bot size={18} className='text-violet-400' />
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
            <div className='mb-4'>
              <label className={LABEL}>
                Gemini API Key
                {remote.gemini_key_set
                  ? <span className='ml-2 text-emerald-400'>✓ Đã cấu hình</span>
                  : <span className='ml-2 text-yellow-400'>⚠ Chưa cấu hình</span>
                }
              </label>
              <div className='relative'>
                <Tooltip text={isAdmin ? 'Nhập Gemini API Key (bắt đầu bằng AIza...).' : 'Chỉ Admin có thể xem và sửa API key.'} position='top' maxWidth={240}>
                  <input
                    type={showGemini ? 'text' : 'password'}
                    className={INPUT + ' pr-10 disabled:opacity-50'}
                    placeholder={isAdmin ? 'AIza...' : '(chỉ admin xem được)'}
                    value={geminiKey}
                    onChange={e => setGeminiKey(e.target.value)}
                    disabled={!isAdmin}
                  />
                </Tooltip>
                {isAdmin && (
                  <Tooltip text={showGemini ? 'Ẩn API key.' : 'Hiện API key.'} position='left'>
                    <button type='button' onClick={() => setShowGemini(v => !v)}
                      className='absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors'>
                      {showGemini ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </Tooltip>
                )}
              </div>
              <p className='text-[11px] text-gray-500 mt-1.5 flex items-start gap-1'>
                <Info size={11} className='flex-shrink-0 mt-0.5' />
                Nếu để trống, hệ thống dùng giá trị trong file <code className='text-violet-300'>.env</code>
              </p>
            </div>

            {/* Model selector */}
            <div className='mb-4'>
              <label className={LABEL}>Model AI</label>
              <div className='grid grid-cols-2 gap-2'>
                {GEMINI_MODELS.map(m => (
                  <Tooltip key={m.value} text={`Chọn ${m.label} — ${m.badge}.`} position='bottom' maxWidth={200}>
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
                      <span className='text-[10px] text-violet-300'>{m.badge}</span>
                    </button>
                  </Tooltip>
                ))}
              </div>
            </div>

            {/* Test result */}
            {testResult && (
              <div className={`rounded-xl p-3 flex items-start gap-2 mb-4 text-sm ${
                testResult.ok ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/20' : 'text-red-300 bg-red-500/10 border border-red-500/20'
              }`}>
                {testResult.ok
                  ? <CheckCircle size={16} className='flex-shrink-0 mt-0.5' />
                  : <XCircle size={16} className='flex-shrink-0 mt-0.5' />
                }
                <div>
                  {testResult.ok
                    ? <><span className='font-semibold'>Kết nối thành công!</span> Model: <code>{testResult.model}</code> — phản hồi: "{testResult.response}"</>
                    : <><span className='font-semibold'>Thất bại:</span> {testResult.error}</>
                  }
                </div>
              </div>
            )}

            {/* Actions */}
            {isAdmin && (
              <div className='flex gap-2'>
                <Tooltip text='Gửi request thử nghiệm để kiểm tra API key Gemini.' position='top' maxWidth={240}>
                  <button type='button' onClick={testGemini} disabled={testing}
                    className='flex items-center gap-2 px-4 py-2 rounded-xl text-sm text-cyan-400 border border-cyan-400/30 hover:bg-cyan-400/10 transition-colors disabled:opacity-40'>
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
            <div className='flex items-center gap-2 mb-4'>
              <Zap size={18} className='text-yellow-400' />
              <h2 className='font-semibold text-white'>Tavily Search API</h2>
              <span className='text-[11px] text-gray-500 ml-1'>(tuỳ chọn — tìm kiếm xu hướng)</span>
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
                <Tooltip text={isAdmin ? 'Nhập Tavily API Key (bắt đầu bằng tvly-...).' : 'Chỉ Admin có thể xem và sửa API key.'} position='top' maxWidth={240}>
                  <input
                    type={showTavily ? 'text' : 'password'}
                    className={INPUT + ' pr-10 disabled:opacity-50'}
                    placeholder={isAdmin ? 'tvly-...' : '(chỉ admin xem được)'}
                    value={tavilyKey}
                    onChange={e => setTavilyKey(e.target.value)}
                    disabled={!isAdmin}
                  />
                </Tooltip>
                {isAdmin && (
                  <Tooltip text={showTavily ? 'Ẩn API key.' : 'Hiện API key.'} position='left'>
                    <button type='button' onClick={() => setShowTavily(v => !v)}
                      className='absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors'>
                      {showTavily ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </Tooltip>
                )}
              </div>
              <p className='text-[11px] text-gray-500 mt-1.5 flex items-start gap-1'>
                <Info size={11} className='flex-shrink-0 mt-0.5' />
                Nếu không cấu hình, tính năng tìm kiếm xu hướng sẽ bị tắt.
              </p>
            </div>

            {tavilyTestResult && (
              <div className={`rounded-xl p-3 flex items-start gap-2 mt-3 text-sm ${
                tavilyTestResult.ok ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/20' : 'text-red-300 bg-red-500/10 border border-red-500/20'
              }`}>
                {tavilyTestResult.ok
                  ? <CheckCircle size={16} className='flex-shrink-0 mt-0.5' />
                  : <XCircle size={16} className='flex-shrink-0 mt-0.5' />
                }
                <span>{tavilyTestResult.ok ? tavilyTestResult.message : <><span className='font-semibold'>Thất bại:</span> {tavilyTestResult.error}</>}</span>
              </div>
            )}

            {isAdmin && (
              <div className='mt-3'>
                <Tooltip text='Gửi request thử nghiệm để kiểm tra API key Tavily.' position='top' maxWidth={240}>
                  <button type='button' onClick={testTavily} disabled={testingTavily}
                    className='flex items-center gap-2 px-4 py-2 rounded-xl text-sm text-yellow-400 border border-yellow-400/30 hover:bg-yellow-400/10 transition-colors disabled:opacity-40'>
                    {testingTavily ? <Loader2 size={14} className='animate-spin' /> : <FlaskConical size={14} />}
                    Kiểm tra kết nối
                  </button>
                </Tooltip>
              </div>
            )}
          </motion.div>

          {/* ── Save button ────────────────────────────── */}
          {isAdmin && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              <Tooltip text='Lưu tất cả thay đổi API key và model vào database.' position='top' maxWidth={260}>
                <button onClick={save} disabled={saving} className={BTN_PRIMARY + ' w-full py-3 text-sm'}>
                  {saving ? <Loader2 size={16} className='animate-spin' /> : <Save size={16} />}
                  Lưu cài đặt
                </button>
              </Tooltip>
              <p className='text-[11px] text-gray-500 text-center mt-2'>
                Key được lưu trong database — không cần khởi động lại server.
              </p>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  )
}
"""

pathlib.Path(r'c:\\Users\\HIEU\\Desktop\\NOVIVO GENESIS\\frontend\\src\\pages\\SettingsPage.jsx').write_text(NEW, encoding='utf-8')
print('Done', len(NEW.splitlines()), 'lines')
